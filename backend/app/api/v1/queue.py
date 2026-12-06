"""Live Waiting Room Queue Management API Endpoints."""
import uuid
from typing import List, Optional
from datetime import date, datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, and_, or_, func, desc
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.session import get_db
from app.core.deps import get_current_tenant, require_roles, TenantContext, get_current_user, get_optional_current_user
from app.models.appointment import QueueToken, Appointment, QueueStatus, AppointmentStatus
from app.models.patient import Patient
from app.models.doctor import DoctorProfile
from app.models.user import ClinicRole, ClinicStaff, SystemRole, User
from app.models.tenant import Clinic
from app.schemas.appointment import (
    LiveQueueItem,
    QueueTokenResponse,
    PublicDoctorSummary,
    PublicQueueToken,
    PublicDoctorQueueResponse,
    CallNextRequest,
    DoctorQueueToken,
    DoctorQueueResponse,
    PatientQueueAppointment,
    PatientQueueResponse,
)

router = APIRouter(prefix="/queue", tags=["Live Queue Engine"])


def _queue_status_to_public(status: QueueStatus) -> str:
    if status == QueueStatus.WITH_DOCTOR:
        return "IN_CONSULTATION"
    if status == QueueStatus.CALLED:
        return "NEXT"
    if status == QueueStatus.COMPLETED:
        return "COMPLETED"
    return "WAITING"


@router.get("/live", response_model=List[LiveQueueItem])
async def get_live_queue(
    doctor_id: uuid.UUID = Query(None, description="Filter live queue by specific doctor"),
    tenant: TenantContext = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db)
):
    """
    Live Queue Display:
    Returns the today's active waiting room queue for receptionists, TV monitors, and doctors.
    """
    today = date.today()
    stmt = (
        select(QueueToken)
        .where(
            and_(
                QueueToken.clinic_id == tenant.clinic_id,
                QueueToken.queue_date == today,
                QueueToken.status.notin_([QueueStatus.COMPLETED, QueueStatus.SKIPPED])
            )
        )
        .options(
            selectinload(QueueToken.appointment).selectinload(Appointment.patient).selectinload(Patient.user),
            selectinload(QueueToken.appointment).selectinload(Appointment.doctor).selectinload(DoctorProfile.staff).selectinload(ClinicStaff.user)
        )
        .order_by(QueueToken.token_number.asc())
    )
    if doctor_id:
        stmt = stmt.where(QueueToken.doctor_id == doctor_id)

    res = await db.execute(stmt)
    tokens = res.scalars().all()

    now = datetime.now(timezone.utc)
    queue_items = []
    for t in tokens:
        patient_name = "Patient"
        doctor_name = "Doctor"
        if t.appointment and t.appointment.patient:
            p = t.appointment.patient
            full = f"{p.first_name or ''} {p.last_name or ''}".strip()
            if not full and getattr(p, "user", None):
                u = p.user
                full = f"{u.first_name or ''} {u.last_name or ''}".strip()
            patient_name = full or "Patient"
        if t.appointment and t.appointment.doctor and t.appointment.doctor.staff and t.appointment.doctor.staff.user:
            u = t.appointment.doctor.staff.user
            full = f"{u.first_name} {u.last_name}".strip()
            doctor_name = full if full.lower().startswith(("dr.", "dr ", "prof.", "prof ")) else f"Dr. {full}"

        checkin = t.check_in_time if t.check_in_time.tzinfo else t.check_in_time.replace(tzinfo=timezone.utc)
        wait_minutes = max(0, int((now - checkin).total_seconds() / 60))

        queue_items.append(
            LiveQueueItem(
                token_id=t.id,
                token_code=t.token_code,
                token_number=t.token_number,
                appointment_id=t.appointment_id,
                patient_name=patient_name,
                doctor_name=doctor_name,
                status=t.status,
                wait_time_minutes=wait_minutes,
                check_in_time=t.check_in_time
            )
        )

    return queue_items


# ---------------------------------------------------------------------------
# Public Doctor-Specific Queue (GET /api/v1/public/queue)
# ---------------------------------------------------------------------------

async def _get_public_clinic(db: AsyncSession) -> Optional[Clinic]:
    res = await db.execute(select(Clinic).where(Clinic.is_active == True).limit(1))
    return res.scalar_one_or_none()


@router.get("/public", response_model=PublicDoctorQueueResponse, include_in_schema=False)
async def get_public_doctor_queue_router(
    doctor_id: Optional[uuid.UUID] = Query(None, description="Filter by specific doctor"),
    queue_date: Optional[str] = Query(None, description="Date in YYYY-MM-DD format, defaults to today"),
    db: AsyncSession = Depends(get_db)
):
    """Public doctor-specific queue (no auth). Returns doctors list + selected doctor's queue."""
    clinic = await _get_public_clinic(db)
    if not clinic:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No active clinic found")

    target_date = date.today()
    if queue_date:
        try:
            target_date = date.fromisoformat(queue_date)
        except ValueError:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid queue_date format. Use YYYY-MM-DD.")

    # Active doctors for the selector dropdown
    doctors_stmt = (
        select(DoctorProfile, User)
        .join(User, User.id == DoctorProfile.user_id)
        .where(
            DoctorProfile.clinic_id == clinic.id,
            DoctorProfile.is_available_for_booking == True,  # noqa: E712
            User.is_active == True
        )
        .order_by(User.first_name, User.last_name)
    )
    doctors_res = await db.execute(doctors_stmt)
    doctors_rows = doctors_res.all()

    doctors = []
    for dp, u in doctors_rows:
        chamber = dp.chamber_location or None
        visiting = dp.visiting_hours or None
        doctors.append(PublicDoctorSummary(
            id=dp.id,
            user_id=u.id,
            name=(f"Dr. {u.first_name} {u.last_name}").strip() if u.first_name or u.last_name else "Doctor",
            specialty=dp.specialization or "General Medicine",
            chamber_room=chamber,
            visiting_hours=visiting,
            consultation_fee=float(dp.consultation_fee or 0.0),
        ))

    selected_doctor = None
    now_serving_token = None
    total_queued = 0
    queue: List[PublicQueueToken] = []

    target_doctor_id = doctor_id
    if target_doctor_id is None and doctors:
        target_doctor_id = doctors[0].id

    if target_doctor_id:
        tok_stmt = (
            select(QueueToken, Appointment, Patient)
            .join(Appointment, Appointment.id == QueueToken.appointment_id)
            .join(Patient, Patient.id == Appointment.patient_id)
            .where(
                QueueToken.clinic_id == clinic.id,
                QueueToken.doctor_id == target_doctor_id,
                QueueToken.queue_date == target_date,
            )
            .order_by(QueueToken.token_number.asc())
        )
        tok_res = await db.execute(tok_stmt)
        tok_rows = tok_res.all()

        now_serving_row = None
        for t, appt, p in tok_rows:
            full = f"{p.first_name or ''} {p.last_name or ''}".strip() or "Patient"
            pub_status = _queue_status_to_public(t.status)
            queue.append(PublicQueueToken(
                token_id=t.id,
                token_code=t.token_code,
                token_number=t.token_number,
                appointment_id=appt.id,
                patient_display_name=full,
                time_slot=appt.time_slot,
                status=pub_status,
                wait_time_minutes=0,
            ))
            if t.status in (QueueStatus.WITH_DOCTOR, QueueStatus.CALLED) and now_serving_row is None:
                now_serving_row = t
            if t.status not in (QueueStatus.COMPLETED, QueueStatus.SKIPPED):
                total_queued += 1

        if now_serving_row:
            now_serving_token = now_serving_row.token_code

        # Selected doctor summary
        doc_stmt = select(DoctorProfile, User).join(User, User.id == DoctorProfile.user_id).where(DoctorProfile.id == target_doctor_id)
        doc_res = await db.execute(doc_stmt)
        doc_row = doc_res.first()
        if doc_row:
            dp, u = doc_row
            selected_doctor = PublicDoctorSummary(
                id=dp.id,
                user_id=u.id,
                name=(f"Dr. {u.first_name} {u.last_name}").strip() if u.first_name or u.last_name else "Doctor",
                specialty=dp.specialization or "General Medicine",
                chamber_room=dp.chamber_location or None,
                visiting_hours=dp.visiting_hours or None,
                consultation_fee=float(dp.consultation_fee or 0.0),
            )

    return PublicDoctorQueueResponse(
        doctors=doctors,
        selected_doctor=selected_doctor,
        now_serving_token=now_serving_token,
        total_queued=total_queued,
        queue_date=target_date.isoformat(),
        queue=queue,
    )


@router.get("/public/full", response_model=PublicDoctorQueueResponse)
async def get_public_doctor_queue_full(
    doctor_id: Optional[uuid.UUID] = Query(None, description="Filter by specific doctor"),
    queue_date: Optional[str] = Query(None, description="Date in YYYY-MM-DD format, defaults to today"),
    db: AsyncSession = Depends(get_db)
):
    """Public doctor-specific queue (no auth). Registered at /api/v1/public/queue."""
    return await get_public_doctor_queue_router(
        doctor_id=doctor_id, queue_date=queue_date, db=db
    )


# ---------------------------------------------------------------------------
# Doctor Portal Queue Endpoints
# ---------------------------------------------------------------------------

@router.get("/my-doctor-queue", response_model=DoctorQueueResponse)
async def get_my_doctor_queue(
    queue_date: Optional[str] = Query(None, description="Date in YYYY-MM-DD format, defaults to today"),
    tenant: TenantContext = Depends(get_current_tenant),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Returns the logged-in doctor's queue for the chosen date."""
    target_date = date.today()
    if queue_date:
        try:
            target_date = date.fromisoformat(queue_date)
        except ValueError:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid queue_date format. Use YYYY-MM-DD.")

    # Resolve the doctor profile linked to the current user
    doc_stmt = select(DoctorProfile).where(
        DoctorProfile.user_id == current_user.id,
        DoctorProfile.clinic_id == tenant.clinic_id,
    )
    doc_res = await db.execute(doc_stmt)
    doctor = doc_res.scalar_one_or_none()
    if not doctor:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor profile not found for current user")

    tok_stmt = (
        select(QueueToken, Appointment, Patient)
        .join(Appointment, Appointment.id == QueueToken.appointment_id)
        .join(Patient, Patient.id == Appointment.patient_id)
        .where(
            QueueToken.clinic_id == tenant.clinic_id,
            QueueToken.doctor_id == doctor.id,
            QueueToken.queue_date == target_date,
        )
        .order_by(QueueToken.token_number.asc())
    )
    tok_res = await db.execute(tok_stmt)
    tok_rows = tok_res.all()

    now = datetime.now(timezone.utc)
    queue: List[DoctorQueueToken] = []
    now_serving_token = None
    total_queued = 0

    for t, appt, p in tok_rows:
        full = f"{p.first_name or ''} {p.last_name or ''}".strip() or "Patient"
        checkin = t.check_in_time if t.check_in_time.tzinfo else t.check_in_time.replace(tzinfo=timezone.utc)
        wait_minutes = max(0, int((now - checkin).total_seconds() / 60))
        queue.append(DoctorQueueToken(
            token_id=t.id,
            token_code=t.token_code,
            token_number=t.token_number,
            appointment_id=appt.id,
            patient_display_name=full,
            patient_mrn=p.mrn,
            patient_phone=p.phone,
            time_slot=appt.time_slot,
            status=t.status.value,
            wait_time_minutes=wait_minutes,
            check_in_time=t.check_in_time,
        ))
        if t.status == QueueStatus.WITH_DOCTOR and now_serving_token is None:
            now_serving_token = t.token_code
        if t.status not in (QueueStatus.COMPLETED, QueueStatus.SKIPPED):
            total_queued += 1

    return DoctorQueueResponse(
        doctor_id=doctor.id,
        doctor_name=(f"Dr. {doctor.user.first_name} {doctor.user.last_name}" if doctor.user else "Doctor").strip(),
        chamber_room=doctor.chamber_location or None,
        queue_date=target_date.isoformat(),
        now_serving_token=now_serving_token,
        total_queued=total_queued,
        queue=queue,
    )


@router.post("/call-next", response_model=DoctorQueueToken)
async def call_next_token(
    request: CallNextRequest,
    tenant: TenantContext = Depends(require_roles([ClinicRole.DOCTOR, ClinicRole.CLINIC_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    """Calls the next waiting token for the doctor (advances the queue)."""
    target_date = request.queue_date or date.today()
    # Resolve doctor
    doc_stmt = select(DoctorProfile).where(
        DoctorProfile.id == request.doctor_id,
        DoctorProfile.clinic_id == tenant.clinic_id,
    )
    doc_res = await db.execute(doc_stmt)
    doctor = doc_res.scalar_one_or_none()
    if not doctor:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found")

    # Find the first WAITING token for this doctor on the date
    tok_stmt = select(QueueToken).where(
        and_(
            QueueToken.clinic_id == tenant.clinic_id,
            QueueToken.doctor_id == doctor.id,
            QueueToken.queue_date == target_date,
            QueueToken.status == QueueStatus.WAITING,
        )
    ).order_by(QueueToken.token_number.asc())
    tok_res = await db.execute(tok_stmt)
    token = tok_res.scalar_one_or_none()
    if not token:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No waiting tokens for this doctor")

    token.status = QueueStatus.CALLED
    token.called_time = datetime.now(timezone.utc)
    if token.appointment:
        token.appointment.status = AppointmentStatus.CONFIRMED
    await db.commit()
    await db.refresh(token)

    now = datetime.now(timezone.utc)
    checkin = token.check_in_time if token.check_in_time.tzinfo else token.check_in_time.replace(tzinfo=timezone.utc)
    wait_minutes = max(0, int((now - checkin).total_seconds() / 60))
    return DoctorQueueToken(
        token_id=token.id,
        token_code=token.token_code,
        token_number=token.token_number,
        appointment_id=token.appointment_id,
        patient_display_name="Patient",
        patient_mrn=None,
        patient_phone=None,
        time_slot=token.appointment.time_slot if token.appointment else None,
        status=token.status.value,
        wait_time_minutes=wait_minutes,
        check_in_time=token.check_in_time,
    )


@router.patch("/{appointment_id}/status", response_model=DoctorQueueToken)
async def update_queue_status_by_appointment(
    appointment_id: uuid.UUID,
    update_status: str = Query(..., description="New status: IN_CONSULTATION | NEXT | WAITING | COMPLETED | SKIPPED"),
    tenant: TenantContext = Depends(require_roles([ClinicRole.DOCTOR, ClinicRole.CLINIC_ADMIN])),
    db: AsyncSession = Depends(get_db)
):
    """Updates an appointment's queue token status (Start/Complete/Skip/No-Show)."""
    appt_stmt = select(Appointment).where(
        Appointment.id == appointment_id,
        Appointment.clinic_id == tenant.clinic_id,
    ).options(selectinload(Appointment.queue_token), selectinload(Appointment.patient))
    appt_res = await db.execute(appt_stmt)
    appointment = appt_res.scalar_one_or_none()
    if not appointment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")

    token = appointment.queue_token
    if not token:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Queue token not found for appointment")

    # Map public status to QueueStatus
    status_map = {
        "IN_CONSULTATION": QueueStatus.WITH_DOCTOR,
        "WITH_DOCTOR": QueueStatus.WITH_DOCTOR,
        "NEXT": QueueStatus.CALLED,
        "CALLED": QueueStatus.CALLED,
        "WAITING": QueueStatus.WAITING,
        "COMPLETED": QueueStatus.COMPLETED,
        "SKIPPED": QueueStatus.SKIPPED,
        "NO_SHOW": QueueStatus.SKIPPED,
    }
    new_qs = status_map.get(update_status.upper())
    if new_qs is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid status: {update_status}")

    now = datetime.now(timezone.utc)
    token.status = new_qs
    if new_qs == QueueStatus.CALLED:
        token.called_time = now
    if new_qs == QueueStatus.WITH_DOCTOR:
        token.consultation_start_time = now
        appointment.status = AppointmentStatus.IN_CONSULTATION
    if new_qs in (QueueStatus.COMPLETED, QueueStatus.SKIPPED):
        token.consultation_end_time = now
        appointment.status = AppointmentStatus.COMPLETED if new_qs == QueueStatus.COMPLETED else AppointmentStatus.CANCELLED
        # Post-visit billing: invoice is generated strictly on completion (idempotent).
        if new_qs == QueueStatus.COMPLETED:
            from app.services.appointment_service import auto_create_doctor_visit_invoice
            await auto_create_doctor_visit_invoice(db, appointment)

    await db.commit()
    await db.refresh(token)

    patient = appointment.patient
    full = f"{patient.first_name or ''} {patient.last_name or ''}".strip() or "Patient" if patient else "Patient"
    checkin = token.check_in_time if token.check_in_time.tzinfo else token.check_in_time.replace(tzinfo=timezone.utc)
    wait_minutes = max(0, int((now - checkin).total_seconds() / 60))
    return DoctorQueueToken(
        token_id=token.id,
        token_code=token.token_code,
        token_number=token.token_number,
        appointment_id=appointment.id,
        patient_display_name=full,
        patient_mrn=patient.mrn if patient else None,
        patient_phone=patient.phone if patient else None,
        time_slot=appointment.time_slot,
        status=token.status.value,
        wait_time_minutes=wait_minutes,
        check_in_time=token.check_in_time,
    )


# ---------------------------------------------------------------------------
# Patient Portal Queue Endpoint
# ---------------------------------------------------------------------------

@router.get("/my-patient-queue", response_model=PatientQueueResponse)
async def get_my_patient_queue(
    tenant: TenantContext = Depends(get_current_tenant),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Returns the logged-in patient's active/upcoming queue info."""
    if not tenant.is_patient and not current_user.system_role == SystemRole.PATIENT:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Patient access required")

    # Resolve patient record
    pat_stmt = select(Patient).where(Patient.user_id == current_user.id).limit(1)
    pat_res = await db.execute(pat_stmt)
    patient = pat_res.scalar_one_or_none()
    if not patient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient profile not found")

    today = date.today()
    appt_stmt = (
        select(Appointment, QueueToken, DoctorProfile, User)
        .join(QueueToken, QueueToken.appointment_id == Appointment.id)
        .join(DoctorProfile, DoctorProfile.id == Appointment.doctor_id)
        .join(User, User.id == DoctorProfile.user_id)
        .where(
            Appointment.clinic_id == tenant.clinic_id,
            Appointment.patient_id == patient.id,
            QueueToken.queue_date == today,
            QueueToken.status.notin_([QueueStatus.COMPLETED, QueueStatus.SKIPPED]),
        )
        .order_by(QueueToken.token_number.asc())
    )
    appt_res = await db.execute(appt_stmt)
    rows = appt_res.all()

    now = datetime.now(timezone.utc)
    appointments: List[PatientQueueAppointment] = []

    for appt, token, doctor, doc_user in rows:
        full = f"{doc_user.first_name or ''} {doc_user.last_name or ''}".strip() or "Doctor"
        pub_status = _queue_status_to_public(token.status)
        checkin = token.check_in_time if token.check_in_time.tzinfo else token.check_in_time.replace(tzinfo=timezone.utc)
        wait_minutes = max(0, int((now - checkin).total_seconds() / 60))

        # Count patients ahead (waiting/active tokens with lower token_number for this doctor)
        ahead_stmt = select(func.count(QueueToken.id)).where(
            and_(
                QueueToken.clinic_id == tenant.clinic_id,
                QueueToken.doctor_id == doctor.id,
                QueueToken.queue_date == today,
                QueueToken.token_number < token.token_number,
                QueueToken.status.notin_([QueueStatus.COMPLETED, QueueStatus.SKIPPED]),
            )
        )
        ahead_res = await db.execute(ahead_stmt)
        patients_ahead = ahead_res.scalar() or 0

        # Now serving token for this doctor
        serving_stmt = select(QueueToken).where(
            and_(
                QueueToken.clinic_id == tenant.clinic_id,
                QueueToken.doctor_id == doctor.id,
                QueueToken.queue_date == today,
                QueueToken.status.in_([QueueStatus.WITH_DOCTOR, QueueStatus.CALLED]),
            )
        ).order_by(QueueToken.token_number.asc()).limit(1)
        serving_res = await db.execute(serving_stmt)
        serving_token = serving_res.scalar_one_or_none()
        now_serving = serving_token.token_code if serving_token else None

        estimated_wait = patients_ahead * 15  # 15 min per patient estimate

        appointments.append(PatientQueueAppointment(
            appointment_id=appt.id,
            appointment_number=appt.appointment_number,
            doctor_id=doctor.id,
            doctor_name=full,
            doctor_specialty=doctor.specialization or None,
            chamber_room=doctor.chamber_location or None,
            queue_date=today.isoformat(),
            time_slot=appt.time_slot,
            status=pub_status,
            my_token_number=token.token_number,
            token_code=token.token_code,
            now_serving_token=now_serving,
            patients_ahead=patients_ahead,
            estimated_wait_minutes=estimated_wait,
            queue=[],  # populated below per doctor if needed
        ))

    return PatientQueueResponse(
        patient_id=patient.id,
        patient_name=(f"{patient.first_name} {patient.last_name}").strip() if patient.first_name or patient.last_name else "Patient",
        appointments=appointments,
    )
