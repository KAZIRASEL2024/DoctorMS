"""Thin HTTP router for Appointments and Doctor-to-Doctor Referrals."""
import uuid
from datetime import date
from typing import List, Optional
from fastapi import APIRouter, Body, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.core.deps import get_current_tenant, get_current_user, require_roles, TenantContext
from app.models.appointment import AppointmentStatus
from app.models.user import User, ClinicRole, SystemRole
from app.schemas.appointment import (
    AppointmentCreate,
    AppointmentStatusUpdate,
    AppointmentCancelRequest,
    AppointmentResponse,
    AdminAppointmentBookRequest,
    AppointmentRescheduleRequest,
    AppointmentNoShowSwapRequest,
    DoctorReferralRequest,
)
from app.services import appointment_service
from app.services.appointment_service import (
    expire_unpaid_cash_holds,
    resolve_patient_display_name,
)

router = APIRouter(prefix="/appointments", tags=["Appointments"])
doctor_referral_router = APIRouter(prefix="/doctor", tags=["Doctor Referrals"])


@router.post("", response_model=AppointmentResponse, status_code=status.HTTP_201_CREATED)
async def book_appointment(
    request: AppointmentCreate,
    tenant: TenantContext = Depends(
        require_roles([ClinicRole.CLINIC_ADMIN, ClinicRole.RECEPTIONIST, ClinicRole.DOCTOR, SystemRole.PATIENT, SystemRole.SUPER_ADMIN])
    ),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Books an appointment atomically with 1-hour Cash Hold or immediate Prepaid confirmation."""
    return await appointment_service.create_appointment_booking(db, request, current_user, tenant)


@router.post("/admin-book", response_model=AppointmentResponse, status_code=status.HTTP_201_CREATED)
async def admin_book_appointment(
    request: AdminAppointmentBookRequest,
    tenant: TenantContext = Depends(
        require_roles([ClinicRole.CLINIC_ADMIN, ClinicRole.RECEPTIONIST, ClinicRole.DOCTOR, SystemRole.SUPER_ADMIN])
    ),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Administrative front-desk appointment booking with walk-in registration & serial assignment."""
    return await appointment_service.create_admin_appointment_booking(db, request, tenant)


@router.get("/booked-slots")
async def get_booked_slots_for_doctor_date(
    doctor_id: str = Query(..., description="Doctor profile UUID or user UUID"),
    target_date: str = Query(..., alias="date", description="Date in YYYY-MM-DD format"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Returns normalized active booked slots for (doctor_id, date) after expiring stale holds."""
    return await appointment_service.get_booked_slots(db, doctor_id, target_date)


@router.get("", response_model=List[AppointmentResponse])
async def list_appointments(
    doctor_id: Optional[uuid.UUID] = Query(None),
    patient_id: Optional[uuid.UUID] = Query(None),
    status_filter: Optional[AppointmentStatus] = Query(None, alias="status"),
    target_date: Optional[date] = Query(None, alias="date"),
    tenant: TenantContext = Depends(get_current_tenant),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Lists appointments with optional filters for doctor, patient, date, and status."""
    return await appointment_service.list_tenant_appointments(
        db, doctor_id, patient_id, status_filter, target_date, tenant, current_user
    )


@router.patch("/{appointment_id}/status", response_model=AppointmentResponse)
async def update_appointment_status(
    appointment_id: uuid.UUID,
    update: AppointmentStatusUpdate,
    tenant: TenantContext = Depends(require_roles([ClinicRole.CLINIC_ADMIN, ClinicRole.RECEPTIONIST, ClinicRole.DOCTOR])),
    db: AsyncSession = Depends(get_db),
):
    """Transitions appointment status and issues a waiting-room Queue Token on check-in."""
    return await appointment_service.change_appointment_status(db, appointment_id, update)


@router.post("/{appointment_id}/reschedule", response_model=AppointmentResponse)
async def reschedule_appointment(
    appointment_id: uuid.UUID,
    request: AppointmentRescheduleRequest,
    tenant: TenantContext = Depends(require_roles([ClinicRole.CLINIC_ADMIN, ClinicRole.RECEPTIONIST, ClinicRole.DOCTOR])),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Reschedules appointment start and end time cleanly."""
    return await appointment_service.reschedule_appointment_slot(db, appointment_id, request, current_user)


@router.post("/{appointment_id}/no-show-swap")
async def no_show_and_swap_slot(
    appointment_id: uuid.UUID,
    request: AppointmentNoShowSwapRequest,
    tenant: TenantContext = Depends(require_roles([ClinicRole.CLINIC_ADMIN, ClinicRole.RECEPTIONIST, ClinicRole.DOCTOR])),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Marks absent patient as No-Show and optionally swaps another patient into the slot."""
    return await appointment_service.mark_no_show_and_swap(db, appointment_id, request, current_user)


@router.post("/{appointment_id}/cancel")
@router.patch("/{appointment_id}/cancel")
async def cancel_appointment_with_policy(
    appointment_id: uuid.UUID,
    payload: Optional[AppointmentCancelRequest] = Body(default=None),
    tenant: TenantContext = Depends(get_current_tenant),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Cancels an appointment enforcing the 5-hour cutoff and 80%/20% refund policy."""
    return await appointment_service.cancel_appointment_with_policy(db, appointment_id, payload, tenant, current_user)


@doctor_referral_router.get("/patient-handover/{patient_identifier}")
async def get_patient_referral_handover_preview(
    patient_identifier: str,
    tenant: TenantContext = Depends(get_current_tenant),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Fetches a patient's latest medications, lab tests, vitals, and diagnosis for referral handover."""
    return await appointment_service.get_referral_handover_preview(db, patient_identifier, tenant, current_user)


@doctor_referral_router.post("/refer-patient", response_model=AppointmentResponse, status_code=status.HTTP_201_CREATED)
async def refer_patient_to_doctor(
    payload: DoctorReferralRequest,
    tenant: TenantContext = Depends(get_current_tenant),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Creates a priority doctor-to-doctor clinical referral with full handover snapshot."""
    return await appointment_service.create_doctor_referral(db, payload, tenant, current_user)
