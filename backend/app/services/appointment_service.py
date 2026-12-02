"""Domain service layer for Appointments, Cash Hold Expiry, Cancellations, and Referrals."""
import json
import uuid
from typing import List, Optional, Tuple
from datetime import datetime, date, time as dt_time, timezone, timedelta
from zoneinfo import ZoneInfo

DHAKA_TZ = timezone(timedelta(hours=6))
from fastapi import HTTPException, status
from sqlalchemy import select, and_, or_, func, inspect as sa_inspect
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.deps import TenantContext, log_audit_event
from app.core.security import hash_password
from app.core.avatars import pick_default_avatar
from app.models.appointment import Appointment, QueueToken, AppointmentStatus, AppointmentType, QueueStatus
from app.models.patient import Patient, Gender, BloodGroup
from app.models.doctor import DoctorProfile
from app.models.emr import Encounter, VitalSign, LabTest, PatientLabReport
from app.models.prescription import Prescription, PrescriptionItem, MealTiming
from app.models.billing import Invoice, InvoiceItem, InvoiceStatus, InvoiceItemType
from app.models.user import User, ClinicStaff, SystemRole, AuditAction
from app.schemas.appointment import (
    AppointmentCreate,
    AppointmentStatusUpdate,
    AppointmentCancelRequest,
    AppointmentResponse,
    QueueTokenResponse,
    AdminAppointmentBookRequest,
    AppointmentRescheduleRequest,
    AppointmentNoShowSwapRequest,
    DoctorReferralRequest,
    ReferralMedicationItem,
    ReferralLabTestItem,
)
from app.api.v1.patients import generate_mrn
from app.services.queue_service import issue_queue_token
from app.services.pdf_service import generate_verification_hash


def _ensure_utc(dt: datetime) -> datetime:
    """Normalizes naive or offset datetimes into UTC for consistent expiry math."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


async def expire_unpaid_cash_holds(db: AsyncSession) -> int:
    """
    Auto-cancels unpaid Cash appointment holds older than 1 hour and releases their time slots.
    Also marks linked unpaid invoices as Cancelled (VOID, due = 0).
    """
    cutoff_utc = datetime.now(timezone.utc) - timedelta(hours=1)
    expiry_note = "Auto-cancelled: 1-hour cash payment window expired"

    stmt = (
        select(Appointment)
        .where(
            or_(
                Appointment.status == AppointmentStatus.PENDING_PAYMENT,
                and_(
                    Appointment.status == AppointmentStatus.SCHEDULED,
                    func.lower(func.coalesce(Appointment.payment_method, "")) == "cash",
                    func.lower(func.coalesce(Appointment.payment_status, "")) == "due",
                ),
            )
        )
        .options(selectinload(Appointment.invoice))
    )
    res = await db.execute(stmt)
    candidates = res.scalars().all()

    expired_count = 0
    for appt in candidates:
        if not appt.created_at or _ensure_utc(appt.created_at) > cutoff_utc:
            continue

        appt.status = AppointmentStatus.CANCELLED
        appt.payment_status = "Cancelled"
        appt.cancellation_reason = expiry_note
        existing_notes = (appt.internal_notes or "").strip()
        if expiry_note not in existing_notes:
            appt.internal_notes = f"{existing_notes} | {expiry_note}".strip(" |")

        inv_res = await db.execute(select(Invoice).where(Invoice.appointment_id == appt.id))
        linked_invs = inv_res.scalars().all()
        for inv in linked_invs:
            paid_val = float(inv.paid_amount_bdt if inv.paid_amount_bdt is not None else (inv.paid_amount or 0.0))
            pay_st = (inv.payment_status or "").strip().lower()
            if paid_val <= 0 and pay_st not in ("paid", "cancelled", "refunded (80%)"):
                inv.status = InvoiceStatus.VOID
                inv.payment_status = "Cancelled"
                inv.due_amount_bdt = 0.0
                inv.balance_amount = 0.0
                inv_notes = (inv.notes or "").strip()
                if expiry_note not in inv_notes:
                    inv.notes = f"{inv_notes} | {expiry_note}".strip(" |")

        expired_count += 1

    if expired_count > 0:
        await db.commit()
    return expired_count


def parse_referral_handover_payload(a: Appointment) -> dict:
    """Safely decodes JSON handover snapshot attached to a referral appointment."""
    raw = getattr(a, "referral_handover_data", None)
    data = {}
    if raw and isinstance(raw, str):
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, dict):
                data = parsed
        except Exception:
            data = {}

    meds_out: List[ReferralMedicationItem] = []
    raw_meds = data.get("medications")
    if isinstance(raw_meds, list):
        for m in raw_meds:
            if isinstance(m, dict) and m.get("medicine_name"):
                try:
                    meds_out.append(ReferralMedicationItem(**m))
                except Exception:
                    meds_out.append(ReferralMedicationItem(medicine_name=str(m.get("medicine_name", ""))))

    labs_out: List[ReferralLabTestItem] = []
    raw_labs = data.get("lab_tests")
    if isinstance(raw_labs, list):
        for lt in raw_labs:
            if isinstance(lt, dict) and lt.get("test_name"):
                try:
                    labs_out.append(ReferralLabTestItem(**lt))
                except Exception:
                    labs_out.append(ReferralLabTestItem(test_name=str(lt.get("test_name", ""))))

    return {
        "diagnosis": data.get("diagnosis"),
        "symptoms": data.get("symptoms"),
        "vitals": data.get("vitals") if isinstance(data.get("vitals"), dict) else None,
        "bed_assignment": data.get("bed_assignment"),
        "general_advice": data.get("general_advice"),
        "medications": meds_out,
        "lab_tests": labs_out,
    }


def resolve_patient_display_name(patient: Optional[Patient]) -> str:
    """Accurately resolves registered patient full name, giving priority to user profile over fallback."""
    if not patient:
        return "Patient"
    u_full = ""
    try:
        state = sa_inspect(patient)
        if "user" not in state.unloaded and patient.user is not None:
            u = patient.user
            u_full = f"{u.first_name or ''} {u.last_name or ''}".strip()
    except Exception:
        u_full = ""
    pat_full = f"{patient.first_name or ''} {patient.last_name or ''}".strip()

    if u_full and (not pat_full or "test" in pat_full.lower()):
        return u_full
    if pat_full and "test" not in pat_full.lower():
        return pat_full
    if u_full:
        return u_full
    return pat_full or "Patient"


def build_appointment_response(
    a: Appointment,
    effective_serial: Optional[int] = None,
    serial_code: Optional[str] = None,
    d_name: Optional[str] = None,
    d_specialty: Optional[str] = None,
    d_avatar: Optional[str] = None,
    d_chamber: Optional[str] = None,
) -> AppointmentResponse:
    """Builds standardized AppointmentResponse including referral handover and cash-hold expiry."""
    if d_name is None and getattr(a, "doctor", None):
        d_specialty = a.doctor.specialization
        d_avatar = a.doctor.avatar_url
        d_chamber = getattr(a.doctor, "chamber_location", None)
        if getattr(a.doctor, "staff", None) and getattr(a.doctor.staff, "user", None):
            u = a.doctor.staff.user
            full = f"{u.first_name} {u.last_name}".strip()
            d_name = full if full.lower().startswith(("dr.", "dr ", "prof.", "prof ")) else f"Dr. {full}"
            if not d_avatar:
                d_avatar = u.avatar_url
        else:
            d_name = f"Dr. ({a.doctor.specialization})"

    serial_val = effective_serial if effective_serial is not None else a.serial_number
    code_val = serial_code if serial_code is not None else (f"Serial #{serial_val:02d}" if serial_val else None)

    p_age = None
    if getattr(a, "patient", None) and a.patient.date_of_birth:
        p_age = datetime.now().year - a.patient.date_of_birth.year

    p_gender = None
    if getattr(a, "patient", None) and a.patient.gender:
        p_gender = a.patient.gender.value if hasattr(a.patient.gender, "value") else str(a.patient.gender)

    p_name = resolve_patient_display_name(getattr(a, "patient", None))
    p_phone = a.patient.phone if getattr(a, "patient", None) else None
    if not p_phone and getattr(a, "patient", None) and getattr(a.patient, "user", None):
        p_phone = a.patient.user.phone

    handover = parse_referral_handover_payload(a)
    is_ref = bool(getattr(a, "is_referral", False))

    exact_date = getattr(a, "scheduled_date", None)
    if not exact_date and getattr(a, "start_time", None):
        exact_date = a.start_time.strftime("%Y-%m-%d")

    exact_slot = getattr(a, "time_slot", None)
    if not exact_slot and getattr(a, "start_time", None):
        exact_slot = a.start_time.strftime("%I:%M %p")

    unloaded = sa_inspect(a).unloaded
    inv_obj = getattr(a, "invoice", None) if "invoice" not in unloaded else None
    doc_obj = getattr(a, "doctor", None) if "doctor" not in unloaded else None

    doc_fee = float(
        getattr(doc_obj, "consultation_fee_bdt", None)
        or getattr(doc_obj, "consultation_fee", None)
        or (getattr(inv_obj, "amount_bdt", None) if inv_obj else None)
        or 0.0
    )
    appt_paid = float(getattr(a, "paid_amount", None) or 0.0)
    inv_paid = float(getattr(inv_obj, "paid_amount_bdt", None) or 0.0) if inv_obj else 0.0
    effective_paid = max(appt_paid, inv_paid)
    effective_pay_status = (
        getattr(a, "payment_status", None)
        or (getattr(inv_obj, "payment_status", None) if inv_obj else None)
        or ("Paid" if effective_paid > 0 else "Due")
    )
    effective_pay_method = getattr(a, "payment_method", None) or (
        getattr(inv_obj, "payment_method", None) if inv_obj else None
    )
    expires_at_iso = None
    if a.status == AppointmentStatus.PENDING_PAYMENT and getattr(a, "created_at", None):
        expires_at_iso = (_ensure_utc(a.created_at) + timedelta(hours=1)).isoformat()

    return AppointmentResponse(
        id=a.id,
        clinic_id=a.clinic_id,
        patient_id=a.patient_id,
        doctor_id=a.doctor_id,
        appointment_number=a.appointment_number,
        appointment_type=a.appointment_type,
        status=a.status,
        scheduled_date=exact_date,
        time_slot=exact_slot,
        start_time=a.start_time,
        end_time=a.end_time,
        reason_for_visit=a.reason_for_visit,
        patient_name=p_name,
        patient_mrn=a.patient.mrn if getattr(a, "patient", None) else None,
        patient_phone=p_phone,
        patient_gender=p_gender,
        patient_dob=a.patient.date_of_birth if getattr(a, "patient", None) else None,
        patient_age=p_age,
        doctor_name=d_name,
        doctor_specialty=d_specialty,
        doctor_avatar=d_avatar,
        chamber_location=d_chamber,
        serial_number=serial_val,
        serial_code=code_val,
        payment_status=effective_pay_status,
        paid_amount=effective_paid,
        payment_method=effective_pay_method,
        transaction_ref=getattr(a, "transaction_ref", None),
        payment_expires_at=expires_at_iso,
        consultation_fee_bdt=doc_fee,
        is_referral=is_ref,
        referred_by_doctor_id=getattr(a, "referred_by_doctor_id", None),
        referred_by_doctor_name=getattr(a, "referred_by_doctor_name", None),
        referral_reason=getattr(a, "referral_reason", None),
        carried_forward_prescription_id=getattr(a, "carried_forward_prescription_id", None),
        patient_condition_badge=getattr(a, "patient_condition_badge", None) or ("Referred Patient" if is_ref else None),
        carried_forward_diagnosis=handover["diagnosis"],
        carried_forward_symptoms=handover["symptoms"],
        carried_forward_vitals=handover["vitals"],
        carried_forward_bed_assignment=handover["bed_assignment"],
        carried_forward_advice=handover["general_advice"],
        carried_forward_medications=handover["medications"],
        carried_forward_lab_tests=handover["lab_tests"],
        queue_token=QueueTokenResponse.model_validate(a.queue_token) if getattr(a, "queue_token", None) else None,
        created_at=a.created_at,
    )


def parse_scheduled_date(raw_date: str) -> date:
    """Safely parses scheduled_date supporting YYYY-MM-DD, MM/DD/YYYY, DD/MM/YYYY, and ISO strings."""
    cleaned = raw_date.strip()
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%d/%m/%Y", "%Y/%m/%d"):
        try:
            return datetime.strptime(cleaned, fmt).date()
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(cleaned.replace("Z", "+00:00")).date()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid scheduled_date '{raw_date}'. Expected YYYY-MM-DD or MM/DD/YYYY."
        )


def parse_time_slot(raw_slot: str) -> dt_time:
    """Safely parses 12-hour ('05:00 PM') and 24-hour ('17:00') slot strings."""
    cleaned = raw_slot.strip()
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="time_slot cannot be empty."
        )
    for sep in (" - ", "–", "—", " to "):
        if sep in cleaned:
            cleaned = cleaned.split(sep, 1)[0].strip()
            break
    normalized = " ".join(cleaned.upper().split())
    for fmt in ("%I:%M %p", "%I:%M%p", "%I %p", "%H:%M", "%H:%M:%S"):
        try:
            return datetime.strptime(normalized, fmt).time()
        except ValueError:
            continue
    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail=f"Invalid time_slot '{raw_slot}'. Expected e.g. '05:00 PM' or '17:00'."
    )


def resolve_appointment_window(request: AppointmentCreate) -> Tuple[datetime, datetime, str, str]:
    """Resolves wall-clock (start_time, end_time, scheduled_date, time_slot) without timezone drift."""
    raw_slot = " ".join(request.time_slot.strip().split()) if request.time_slot else ""
    raw_date = request.scheduled_date.strip() if request.scheduled_date else ""

    if raw_slot:
        parsed_time = parse_time_slot(raw_slot)
        if raw_date:
            parsed_date = parse_scheduled_date(raw_date)
        elif request.start_time is not None:
            parsed_date = request.start_time.replace(tzinfo=None).date()
        else:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="scheduled_date is required when time_slot is provided."
            )
        start_dt = datetime.combine(parsed_date, parsed_time)
        end_dt = start_dt + timedelta(minutes=30)
        exact_date = parsed_date.strftime("%Y-%m-%d")
        exact_slot = parsed_time.strftime("%I:%M %p")
    elif request.start_time is not None:
        raw_start = request.start_time.replace(tzinfo=None)
        if raw_date:
            parsed_date = parse_scheduled_date(raw_date)
            start_dt = datetime.combine(parsed_date, raw_start.time())
        else:
            start_dt = raw_start
        if request.end_time is not None:
            end_dt = request.end_time.replace(tzinfo=None)
            if raw_date:
                end_dt = datetime.combine(start_dt.date(), end_dt.time())
        else:
            end_dt = start_dt + timedelta(minutes=30)
        if end_dt <= start_dt:
            end_dt = start_dt + timedelta(minutes=30)
        exact_date = start_dt.strftime("%Y-%m-%d")
        exact_slot = start_dt.strftime("%I:%M %p")
    else:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide scheduled_date and time_slot (or start_time)."
        )

    if start_dt >= end_dt:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Appointment start_time must be strictly before end_time."
        )
    return start_dt, end_dt, exact_date, exact_slot


async def resolve_doctor_profile(db: AsyncSession, raw_doctor_id: str) -> DoctorProfile:
    """Resolves DoctorProfile by id, user_id, or ClinicStaff linkage."""
    try:
        doc_uuid = uuid.UUID(str(raw_doctor_id).strip())
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid doctor_id format. Must be a valid UUID."
        )

    stmt = (
        select(DoctorProfile)
        .where(DoctorProfile.id == doc_uuid)
        .options(selectinload(DoctorProfile.staff).selectinload(ClinicStaff.user))
    )
    doctor = (await db.execute(stmt)).scalar_one_or_none()

    if not doctor:
        stmt_user = (
            select(DoctorProfile)
            .where(
                or_(
                    DoctorProfile.user_id == doc_uuid,
                    DoctorProfile.staff_id == doc_uuid,
                    DoctorProfile.staff_id.in_(
                        select(ClinicStaff.id).where(ClinicStaff.user_id == doc_uuid)
                    )
                )
            )
            .options(selectinload(DoctorProfile.staff).selectinload(ClinicStaff.user))
        )
        doctor = (await db.execute(stmt_user)).scalars().first()

    if not doctor:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor profile not found.")
    return doctor


async def generate_appointment_number(db: AsyncSession, clinic_id: uuid.UUID) -> str:
    """Generates tenant-scoped sequential appointment reference e.g. APT-20261122-0042."""
    today_str = datetime.now().strftime("%Y%m%d")
    prefix = f"APT-{today_str}-"

    count_stmt = select(func.count(Appointment.id)).where(
        Appointment.clinic_id == clinic_id,
        Appointment.appointment_number.like(f"{prefix}%")
    )
    seq = ((await db.execute(count_stmt)).scalar() or 0) + 1

    for _ in range(25):
        candidate = f"{prefix}{seq:04d}"
        exists = await db.execute(
            select(Appointment.id).where(
                Appointment.clinic_id == clinic_id,
                Appointment.appointment_number == candidate
            ).limit(1)
        )
        if not exists.scalar_one_or_none():
            return candidate
        seq += 1

    return f"{prefix}{uuid.uuid4().hex[:6].upper()}"


async def resolve_patient_for_booking(
    db: AsyncSession,
    raw_patient_id: Optional[str],
    clinic_id: uuid.UUID,
    current_user: User,
    tenant: TenantContext
) -> Patient:
    """Resolves Patient for booking (auto-provisioning Patient row for PATIENT users when missing)."""
    is_patient_role = (
        current_user.system_role == SystemRole.PATIENT
        or (tenant.is_patient and not tenant.staff and not tenant.is_super_admin)
    )

    if is_patient_role:
        stmt = (
            select(Patient)
            .where(Patient.user_id == current_user.id, Patient.is_deleted == False)
            .options(selectinload(Patient.user))
            .limit(1)
        )
        patient = (await db.execute(stmt)).scalar_one_or_none()
        if not patient and tenant.patient and not getattr(tenant.patient, "is_deleted", False):
            patient = tenant.patient
        if not patient:
            new_mrn = await generate_mrn(db, clinic_id)
            patient = Patient(
                clinic_id=clinic_id,
                user_id=current_user.id,
                mrn=new_mrn,
                first_name=(current_user.first_name or "Patient").strip() or "Patient",
                last_name=(current_user.last_name or "User").strip() or "User",
                date_of_birth=date(1990, 1, 1),
                gender=Gender.MALE,
                blood_group=BloodGroup.UNKNOWN,
                phone=(current_user.phone or "01700000000").strip() or "01700000000",
                email=current_user.email,
                allergies=[],
                chronic_conditions=[],
                is_deleted=False,
            )
            db.add(patient)
            await db.flush()
        return patient

    if not raw_patient_id or not str(raw_patient_id).strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="patient_id is required when staff books on behalf of a patient."
        )

    cleaned = str(raw_patient_id).strip()
    patient = None
    try:
        puuid = uuid.UUID(cleaned)
        res = await db.execute(
            select(Patient)
            .where(or_(Patient.id == puuid, Patient.user_id == puuid), Patient.is_deleted == False)
            .options(selectinload(Patient.user))
            .limit(1)
        )
        patient = res.scalar_one_or_none()
    except (ValueError, TypeError):
        res = await db.execute(
            select(Patient)
            .where(func.lower(Patient.mrn) == cleaned.lower(), Patient.is_deleted == False)
            .options(selectinload(Patient.user))
            .limit(1)
        )
        patient = res.scalar_one_or_none()

    if not patient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient record not found.")
    return patient


async def format_doctor_display_name(db: AsyncSession, doctor: DoctorProfile) -> Tuple[str, Optional[str]]:
    """Resolves formatted doctor display name ('Dr. ...') and avatar URL cleanly."""
    d_full = ""
    d_avatar = doctor.avatar_url if doctor else None
    if doctor.staff and doctor.staff.user:
        u = doctor.staff.user
        d_full = f"{u.first_name or ''} {u.last_name or ''}".strip()
        if not d_avatar:
            d_avatar = u.avatar_url
    elif doctor.user_id:
        u = (await db.execute(select(User).where(User.id == doctor.user_id))).scalar_one_or_none()
        if u:
            d_full = f"{u.first_name or ''} {u.last_name or ''}".strip()
            if not d_avatar:
                d_avatar = u.avatar_url

    if d_full:
        formatted = d_full if d_full.lower().startswith(("dr.", "dr ", "prof.", "prof ")) else f"Dr. {d_full}"
    else:
        formatted = f"Dr. ({doctor.specialization or 'Specialist'})"
    return formatted, d_avatar


async def auto_create_doctor_visit_invoice(
    db: AsyncSession,
    clinic_id: uuid.UUID,
    patient_id: uuid.UUID,
    appointment_id: uuid.UUID,
    doctor: Optional[DoctorProfile],
    doctor_name: Optional[str] = None,
    is_prepaid: bool = False,
    paid_amount: Optional[float] = None,
    payment_method: Optional[str] = None,
    transaction_ref: Optional[str] = None,
    custom_notes: Optional[str] = None,
) -> Optional[Invoice]:
    """Auto-generates Doctor Visit invoice (Prepaid 'Paid' or Cash Hold/Due) with strict idempotency."""
    existing_inv = (
        await db.execute(select(Invoice).where(Invoice.appointment_id == appointment_id).limit(1))
    ).scalar_one_or_none()
    if existing_inv:
        return existing_inv

    raw_fee = getattr(doctor, "consultation_fee_bdt", None) if doctor else None
    if raw_fee is None and doctor is not None:
        raw_fee = getattr(doctor, "consultation_fee", None)
    fee = float(raw_fee if raw_fee is not None else 0.0)

    month_str = datetime.now().strftime("%Y%m")
    prefix = f"INV-{month_str}-"
    cnt_res = await db.execute(
        select(func.count(Invoice.id)).where(
            Invoice.clinic_id == clinic_id,
            Invoice.invoice_number.like(f"{prefix}%")
        )
    )
    seq = (cnt_res.scalar() or 0) + 1
    inv_num = f"{prefix}{seq:04d}"
    for _ in range(25):
        inv_exists = await db.execute(
            select(Invoice.id).where(
                Invoice.clinic_id == clinic_id,
                Invoice.invoice_number == inv_num
            ).limit(1)
        )
        if not inv_exists.scalar_one_or_none():
            break
        seq += 1
        inv_num = f"{prefix}{seq:04d}"
    else:
        inv_num = f"{prefix}{uuid.uuid4().hex[:6].upper()}"

    if doctor_name and doctor_name.strip():
        doc_label = doctor_name.strip()
    elif doctor and getattr(doctor, "specialization", None):
        doc_label = f"Dr. ({doctor.specialization})"
    else:
        doc_label = "Consultation"
    desc = f"Consultation: {doc_label}"[:250] if doc_label != "Consultation" else "Consultation"

    settled_paid = float(paid_amount if (is_prepaid and paid_amount is not None) else (fee if is_prepaid else 0.0))
    if is_prepaid:
        settled_paid = max(settled_paid, fee)
        due_amt = 0.0
        inv_status_enum = InvoiceStatus.PAID
        pay_status_str = "Paid"
        paid_ts = datetime.now(timezone.utc)
        note_str = f"Prepaid appointment slot locked via {payment_method or 'Online'}"
        if transaction_ref:
            note_str += f" (Ref: {transaction_ref})"
    else:
        due_amt = fee
        inv_status_enum = InvoiceStatus.PAID if fee <= 0 else InvoiceStatus.ISSUED
        pay_status_str = "Due" if fee > 0 else "Paid"
        paid_ts = datetime.now(timezone.utc) if fee <= 0 else None
        note_str = custom_notes or "Auto-generated Doctor Visit consultation charge"

    inv = Invoice(
        clinic_id=clinic_id,
        patient_id=patient_id,
        appointment_id=appointment_id,
        doctor_id=doctor.user_id if doctor else None,
        invoice_number=inv_num,
        status=inv_status_enum,
        bill_type="Doctor Visit",
        description=desc,
        amount_bdt=fee,
        paid_amount_bdt=settled_paid,
        due_amount_bdt=due_amt,
        payment_status=pay_status_str,
        payment_method=payment_method,
        transaction_ref=transaction_ref,
        paid_at=paid_ts,
        issue_date=date.today(),
        due_date=date.today(),
        subtotal=fee,
        discount_amount=0.00,
        tax_rate_percent=0.00,
        tax_amount=0.00,
        total_amount=fee,
        paid_amount=settled_paid,
        balance_amount=due_amt,
        notes=note_str,
    )
    db.add(inv)
    await db.flush()

    db.add(
        InvoiceItem(
            invoice_id=inv.id,
            item_type=InvoiceItemType.CONSULTATION,
            description=desc,
            quantity=1,
            unit_price=fee,
            total_price=fee,
        )
    )
    return inv


async def validate_active_and_slot_conflicts(
    db: AsyncSession,
    doctor_id: uuid.UUID,
    patient_id: Optional[uuid.UUID],
    start_dt: datetime,
    end_dt: datetime,
    formatted_doc_name: str,
    exact_scheduled_date: Optional[str] = None,
    exact_time_slot: Optional[str] = None,
    check_active_guard: bool = True,
) -> None:
    """Validates single active booking per (patient, doctor) and prevents slot overlaps."""
    if check_active_guard and patient_id is not None:
        active_stmt = (
            select(Appointment)
            .where(
                Appointment.patient_id == patient_id,
                Appointment.doctor_id == doctor_id,
                Appointment.status.notin_([
                    AppointmentStatus.COMPLETED,
                    AppointmentStatus.CANCELLED,
                    AppointmentStatus.NO_SHOW,
                ]),
            )
            .order_by(Appointment.start_time.desc())
            .limit(1)
        )
        existing_active = (await db.execute(active_stmt)).scalar_one_or_none()
        if existing_active:
            existing_date = (
                getattr(existing_active, "scheduled_date", None)
                or (existing_active.start_time.strftime("%Y-%m-%d") if existing_active.start_time else "upcoming date")
            )
            existing_slot = (
                getattr(existing_active, "time_slot", None)
                or (existing_active.start_time.strftime("%I:%M %p") if existing_active.start_time else "scheduled slot")
            )
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"You already have an active appointment ({existing_active.appointment_number}) "
                    f"scheduled with {formatted_doc_name} on {existing_date} at {existing_slot}. "
                    f"Please complete or cancel it before booking again."
                ),
            )

    if exact_scheduled_date and exact_time_slot:
        exact_slot_stmt = select(Appointment).where(
            Appointment.doctor_id == doctor_id,
            Appointment.status.notin_([AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW]),
            or_(
                and_(
                    Appointment.scheduled_date == exact_scheduled_date,
                    func.lower(func.trim(Appointment.time_slot)) == exact_time_slot.lower(),
                ),
                Appointment.start_time == start_dt,
            ),
        ).limit(1)
        if (await db.execute(exact_slot_stmt)).scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This time slot is already booked by another patient. Please select a different slot."
            )

    collision_stmt = select(Appointment).where(
        and_(
            Appointment.doctor_id == doctor_id,
            Appointment.status.notin_([AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW]),
            or_(
                and_(Appointment.start_time <= start_dt, Appointment.end_time > start_dt),
                and_(Appointment.start_time < end_dt, Appointment.end_time >= end_dt),
                and_(Appointment.start_time >= start_dt, Appointment.end_time <= end_dt),
            )
        )
    )
    if (await db.execute(collision_stmt)).scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This time slot is already booked by another patient. Please select a different slot."
        )

    if patient_id is not None:
        dup_stmt = select(Appointment).where(
            Appointment.patient_id == patient_id,
            Appointment.doctor_id == doctor_id,
            Appointment.start_time == start_dt,
            Appointment.status.notin_([AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW]),
        )
        if (await db.execute(dup_stmt)).scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Duplicate booking prevented: An appointment already exists for this patient, doctor, and time slot."
            )

    # Cross-doctor patient concurrent booking prevention:
    # Same patient cannot have overlapping active appointments with any doctor.
    if patient_id is not None:
        patient_overlap_stmt = select(Appointment).where(
            and_(
                Appointment.patient_id == patient_id,
                Appointment.status.notin_([AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW]),
                Appointment.start_time < end_dt,
                Appointment.end_time > start_dt,
            )
        )
        existing_overlap = (await db.execute(patient_overlap_stmt)).scalar_one_or_none()
        if existing_overlap:
            overlap_date = (
                getattr(existing_overlap, "scheduled_date", None)
                or (existing_overlap.start_time.strftime("%Y-%m-%d") if existing_overlap.start_time else "upcoming date")
            )
            overlap_slot = (
                getattr(existing_overlap, "time_slot", None)
                or (existing_overlap.start_time.strftime("%I:%M %p") if existing_overlap.start_time else "scheduled slot")
            )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"You already have an active appointment ({existing_overlap.appointment_number}) "
                    f"scheduled at this time slot with another doctor on {overlap_date} at {overlap_slot}. "
                    f"Please complete or cancel it before booking again."
                ),
            )


async def create_appointment_booking(
    db: AsyncSession,
    request: AppointmentCreate,
    current_user: User,
    tenant: TenantContext,
) -> AppointmentResponse:
    """Books an appointment atomically with 1-hour Cash Hold or immediate Prepaid confirmation."""
    try:
        await expire_unpaid_cash_holds(db)

        start_dt, end_dt, exact_scheduled_date, exact_time_slot = resolve_appointment_window(request)

        # Reject past bookings: start_time must be strictly after now(Asia/Dhaka)
        start_dt_aware = start_dt.replace(tzinfo=DHAKA_TZ)
        if start_dt_aware <= datetime.now(DHAKA_TZ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot book an appointment for a past date or time."
            )

        doctor = await resolve_doctor_profile(db, request.doctor_id)
        effective_clinic_id = doctor.clinic_id or tenant.clinic_id

        patient = await resolve_patient_for_booking(
            db=db,
            raw_patient_id=request.patient_id,
            clinic_id=effective_clinic_id,
            current_user=current_user,
            tenant=tenant,
        )
        effective_clinic_id = doctor.clinic_id or patient.clinic_id or tenant.clinic_id

        resolved_doctor_id = doctor.id
        resolved_patient_id = patient.id
        formatted_doc_name, d_avatar = await format_doctor_display_name(db, doctor)

        await validate_active_and_slot_conflicts(
            db=db,
            doctor_id=resolved_doctor_id,
            patient_id=resolved_patient_id,
            start_dt=start_dt,
            end_dt=end_dt,
            formatted_doc_name=formatted_doc_name,
            exact_scheduled_date=exact_scheduled_date,
            exact_time_slot=exact_time_slot,
            check_active_guard=True,
        )

        booking_date = start_dt.date()
        start_of_day = datetime.combine(booking_date, datetime.min.time())
        end_of_day = datetime.combine(booking_date, datetime.max.time())
        serial_res = await db.execute(
            select(func.count(Appointment.id)).where(
                Appointment.doctor_id == resolved_doctor_id,
                Appointment.start_time >= start_of_day,
                Appointment.start_time <= end_of_day,
                Appointment.status != AppointmentStatus.CANCELLED,
            )
        )
        next_serial = (serial_res.scalar() or 0) + 1
        appointment_number = await generate_appointment_number(db, effective_clinic_id)

        patient_display_name = resolve_patient_display_name(patient)
        doc_specialty = doctor.specialization
        doc_chamber = doctor.chamber_location or "Room 101, Main Building"
        doc_fee = float(
            getattr(doctor, "consultation_fee_bdt", None)
            or getattr(doctor, "consultation_fee", None)
            or 0.0
        )

        clean_payment_method = (request.payment_method or "").strip()
        raw_paid = float(request.paid_amount) if request.paid_amount is not None else 0.0
        if not clean_payment_method or raw_paid < 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please select a payment method to proceed with booking."
            )

        is_cash_hold = clean_payment_method.lower() in ("cash", "cash counter") and doc_fee > 0
        if not is_cash_hold and doc_fee > 0 and raw_paid < doc_fee:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Full consultation fee payment is required to confirm and lock this appointment slot."
            )

        clean_tx_ref = (request.transaction_ref or "").strip() or None
        if is_cash_hold:
            appt_status_val = AppointmentStatus.PENDING_PAYMENT
            appt_pay_status = "Due"
            settled_amt = 0.0
            canonical_method = "Cash"
        else:
            appt_status_val = AppointmentStatus.SCHEDULED
            appt_pay_status = "Paid"
            settled_amt = max(raw_paid, doc_fee)
            canonical_method = clean_payment_method

        appointment = Appointment(
            clinic_id=effective_clinic_id,
            patient_id=resolved_patient_id,
            doctor_id=resolved_doctor_id,
            appointment_number=appointment_number,
            appointment_type=request.appointment_type,
            status=appt_status_val,
            scheduled_date=exact_scheduled_date,
            time_slot=exact_time_slot,
            start_time=start_dt,
            end_time=end_dt,
            reason_for_visit=request.reason_for_visit,
            internal_notes=request.internal_notes,
            serial_number=next_serial,
            payment_status=appt_pay_status,
            paid_amount=settled_amt,
            payment_method=canonical_method,
            transaction_ref=clean_tx_ref,
        )
        db.add(appointment)
        await db.flush()

        settled_inv = await auto_create_doctor_visit_invoice(
            db=db,
            clinic_id=effective_clinic_id,
            patient_id=resolved_patient_id,
            appointment_id=appointment.id,
            doctor=doctor,
            doctor_name=formatted_doc_name,
            is_prepaid=not is_cash_hold,
            paid_amount=settled_amt,
            payment_method=canonical_method,
            transaction_ref=clean_tx_ref,
            custom_notes="Cash Counter Hold — Pay within 1 hour before auto-cancellation" if is_cash_hold else None,
        )

        if is_cash_hold:
            audit_title = "1-Hour Cash Hold Appointment Created"
            audit_details = (
                f"{patient_display_name} created 1-hour Cash Hold for {appointment_number} "
                f"with {formatted_doc_name} on {exact_scheduled_date} at {exact_time_slot} "
                f"(Fee Due: ৳{doc_fee:,.2f}, Invoice: {settled_inv.invoice_number if settled_inv else 'N/A'})."
            )
        else:
            audit_title = "Prepaid Appointment Slot Confirmed"
            audit_details = (
                f"{patient_display_name} paid ৳{settled_amt:,.2f} via {canonical_method}"
                f"{f' (Ref: {clean_tx_ref})' if clean_tx_ref else ''} to lock {appointment_number} "
                f"with {formatted_doc_name} on {exact_scheduled_date} at {exact_time_slot} "
                f"(Invoice: {settled_inv.invoice_number if settled_inv else 'N/A'})."
            )

        await log_audit_event(
            db=db,
            action=AuditAction.CREATE,
            resource_type="Appointment",
            resource_id=str(appointment.id),
            clinic_id=effective_clinic_id,
            user_id=current_user.id,
            patient_id=resolved_patient_id,
            user=current_user,
            action_title=audit_title,
            details=audit_details,
        )

        await db.commit()
        await db.refresh(appointment)

        expires_iso = (
            (_ensure_utc(appointment.created_at) + timedelta(hours=1)).isoformat()
            if is_cash_hold and getattr(appointment, "created_at", None)
            else None
        )

        return AppointmentResponse(
            id=appointment.id,
            clinic_id=appointment.clinic_id,
            patient_id=appointment.patient_id,
            doctor_id=appointment.doctor_id,
            appointment_number=appointment.appointment_number,
            appointment_type=appointment.appointment_type,
            status=appointment.status,
            scheduled_date=appointment.scheduled_date or exact_scheduled_date,
            time_slot=appointment.time_slot or exact_time_slot,
            start_time=appointment.start_time,
            end_time=appointment.end_time,
            reason_for_visit=appointment.reason_for_visit,
            patient_name=patient_display_name,
            patient_mrn=patient.mrn,
            patient_phone=patient.phone,
            doctor_name=formatted_doc_name,
            doctor_specialty=doc_specialty,
            doctor_avatar=d_avatar,
            chamber_location=doc_chamber,
            serial_number=appointment.serial_number,
            serial_code=f"Serial #{appointment.serial_number:02d}" if appointment.serial_number else None,
            payment_status=appt_pay_status,
            paid_amount=settled_amt,
            payment_method=canonical_method,
            transaction_ref=clean_tx_ref,
            payment_expires_at=expires_iso,
            consultation_fee_bdt=doc_fee,
            created_at=appointment.created_at,
        )

    except HTTPException:
        await db.rollback()
        raise
    except IntegrityError as exc:
        await db.rollback()
        err_msg = str(exc.orig) if hasattr(exc, "orig") else str(exc)
        if "prevent_doctor_appointment_overlap" in err_msg:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Double-booking prevented: Doctor already has an active appointment in this time range."
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Could not complete appointment booking due to a data conflict: {err_msg}"
        )
    except Exception as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unable to create appointment: {str(exc)}"
        )


async def create_admin_appointment_booking(
    db: AsyncSession,
    request: AdminAppointmentBookRequest,
    tenant: TenantContext,
) -> AppointmentResponse:
    """Administrative front-desk appointment booking with walk-in registration & serial assignment."""
    if request.start_time >= request.end_time:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Appointment start_time must be strictly before end_time"
        )

    # Reject past bookings: start_time must be strictly after now(Asia/Dhaka)
    start_dt_aware = request.start_time
    if start_dt_aware.tzinfo is None:
        start_dt_aware = start_dt_aware.replace(tzinfo=DHAKA_TZ)
    if start_dt_aware <= datetime.now(DHAKA_TZ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot book an appointment for a past date or time."
        )

    doctor = await resolve_doctor_profile(db, str(request.doctor_id))
    resolved_doctor_id = doctor.id
    formatted_doc_name, _ = await format_doctor_display_name(db, doctor)

    await validate_active_and_slot_conflicts(
        db=db,
        doctor_id=resolved_doctor_id,
        patient_id=request.patient_id,
        start_dt=request.start_time,
        end_dt=request.end_time,
        formatted_doc_name=formatted_doc_name,
        check_active_guard=False,
    )

    effective_clinic_id = doctor.clinic_id or tenant.clinic_id
    clean_phone = "".join(filter(str.isdigit, request.phone))
    clean_first = request.first_name.strip()
    clean_last = f"{request.middle_name.strip() + ' ' if request.middle_name and request.middle_name.strip() else ''}{request.last_name.strip()}".strip()
    if not clean_last:
        clean_last = request.last_name.strip()

    patient = None
    if request.patient_id:
        patient = (await db.execute(select(Patient).where(Patient.id == request.patient_id))).scalar_one_or_none()
    if not patient and request.mrn and request.mrn.strip():
        patient = (
            await db.execute(
                select(Patient).where(
                    Patient.mrn == request.mrn.strip(),
                    Patient.clinic_id == effective_clinic_id,
                )
            )
        ).scalar_one_or_none()
    if not patient and clean_phone:
        patient = (
            await db.execute(
                select(Patient).where(
                    (Patient.phone == clean_phone) | (Patient.phone == request.phone.strip()),
                    Patient.clinic_id == effective_clinic_id,
                )
            )
        ).scalars().first()

    gender_map = {"MALE": Gender.MALE, "FEMALE": Gender.FEMALE, "OTHER": Gender.OTHER}
    gender_val = gender_map.get(request.gender.upper(), Gender.MALE)
    bg_map = {
        "A+": BloodGroup.A_POSITIVE, "A-": BloodGroup.A_NEGATIVE,
        "B+": BloodGroup.B_POSITIVE, "B-": BloodGroup.B_NEGATIVE,
        "AB+": BloodGroup.AB_POSITIVE, "AB-": BloodGroup.AB_NEGATIVE,
        "O+": BloodGroup.O_POSITIVE, "O-": BloodGroup.O_NEGATIVE,
        "UNKNOWN": BloodGroup.UNKNOWN,
    }
    bg_val = bg_map.get(request.blood_group.upper() if request.blood_group else "UNKNOWN", BloodGroup.UNKNOWN)

    combined_notes = request.notes or ""
    if request.current_medications and request.current_medications.strip():
        med_note = f"Current Meds: {request.current_medications.strip()}"
        combined_notes = f"{med_note}\n{combined_notes}".strip() if combined_notes else med_note

    if patient:
        await validate_active_and_slot_conflicts(
            db=db,
            doctor_id=resolved_doctor_id,
            patient_id=patient.id,
            start_dt=request.start_time,
            end_dt=request.end_time,
            formatted_doc_name=formatted_doc_name,
            check_active_guard=True,
        )
        if request.address_line:
            patient.address_line = request.address_line.strip()
        if request.emergency_contact_name:
            patient.emergency_contact_name = request.emergency_contact_name.strip()
        if request.emergency_contact_phone:
            patient.emergency_contact_phone = request.emergency_contact_phone.strip()
        if request.emergency_contact_relation:
            patient.emergency_contact_relation = request.emergency_contact_relation.strip()
        if request.allergies:
            patient.allergies = list(set(patient.allergies or []) | set(request.allergies))
        if request.chronic_conditions:
            patient.chronic_conditions = list(set(patient.chronic_conditions or []) | set(request.chronic_conditions))
        if combined_notes:
            patient.notes = f"{patient.notes}\n{combined_notes}".strip() if patient.notes else combined_notes
        db.add(patient)
    else:
        user_email = request.email.strip().lower() if request.email and request.email.strip() else None
        if not user_email:
            user_email = f"walkin_{clean_phone or uuid.uuid4().hex[:8]}@clinic.local"
        existing_u = (await db.execute(select(User).where(User.email == user_email))).scalar_one_or_none()
        if existing_u:
            new_user = existing_u
        else:
            new_user = User(
                email=user_email,
                phone=clean_phone or None,
                hashed_password=hash_password("Patient@123"),
                first_name=clean_first,
                last_name=clean_last,
                system_role=SystemRole.PATIENT,
                avatar_url=pick_default_avatar(
                    role="PATIENT",
                    gender=gender_val.value if gender_val else None,
                    full_name=f"{clean_first} {clean_last}".strip(),
                    seed=user_email,
                ),
                is_active=True,
                is_email_verified=False,
            )
            db.add(new_user)
            await db.flush()

        new_mrn = await generate_mrn(db, effective_clinic_id)
        patient = Patient(
            clinic_id=effective_clinic_id,
            user_id=new_user.id,
            mrn=new_mrn,
            first_name=clean_first,
            last_name=clean_last,
            date_of_birth=request.date_of_birth,
            gender=gender_val,
            blood_group=bg_val,
            phone=clean_phone or request.phone.strip(),
            email=request.email.strip() if request.email and request.email.strip() else None,
            address_line=request.address_line.strip(),
            emergency_contact_name=request.emergency_contact_name.strip(),
            emergency_contact_phone=request.emergency_contact_phone.strip(),
            emergency_contact_relation=request.emergency_contact_relation.strip(),
            allergies=request.allergies or [],
            chronic_conditions=request.chronic_conditions or [],
            notes=combined_notes,
        )
        db.add(patient)
        await db.flush()

    raw_admin_slot = " ".join(request.time_slot.strip().split()) if getattr(request, "time_slot", None) else ""
    raw_admin_date = request.scheduled_date.strip() if getattr(request, "scheduled_date", None) else ""
    if raw_admin_date:
        booking_date = parse_scheduled_date(raw_admin_date)
    elif request.appointment_date:
        booking_date = request.appointment_date
    elif request.start_time:
        booking_date = request.start_time.replace(tzinfo=None).date()
    else:
        booking_date = datetime.now().date()

    if raw_admin_slot:
        parsed_admin_time = parse_time_slot(raw_admin_slot)
        admin_start_dt = datetime.combine(booking_date, parsed_admin_time)
        admin_end_dt = admin_start_dt + timedelta(minutes=30)
        admin_time_slot = parsed_admin_time.strftime("%I:%M %p")
    elif request.start_time:
        raw_st = request.start_time.replace(tzinfo=None)
        admin_start_dt = datetime.combine(booking_date, raw_st.time())
        admin_end_dt = (
            datetime.combine(booking_date, request.end_time.replace(tzinfo=None).time())
            if request.end_time
            else (admin_start_dt + timedelta(minutes=30))
        )
        if admin_end_dt <= admin_start_dt:
            admin_end_dt = admin_start_dt + timedelta(minutes=30)
        admin_time_slot = admin_start_dt.strftime("%I:%M %p")
    else:
        admin_start_dt = datetime.now().replace(second=0, microsecond=0)
        admin_end_dt = admin_start_dt + timedelta(minutes=30)
        admin_time_slot = admin_start_dt.strftime("%I:%M %p")

    admin_scheduled_date = booking_date.strftime("%Y-%m-%d")
    start_of_day = datetime.combine(booking_date, datetime.min.time())
    end_of_day = datetime.combine(booking_date, datetime.max.time())
    serial_res = await db.execute(
        select(func.count(Appointment.id)).where(
            Appointment.doctor_id == resolved_doctor_id,
            Appointment.start_time >= start_of_day,
            Appointment.start_time <= end_of_day,
            Appointment.status != AppointmentStatus.CANCELLED,
        )
    )
    next_serial = (serial_res.scalar() or 0) + 1
    appointment_number = await generate_appointment_number(db, effective_clinic_id)

    appt_type = AppointmentType.IN_PERSON
    if request.visit_type:
        vt = request.visit_type.upper()
        if "FOLLOW" in vt:
            appt_type = AppointmentType.FOLLOW_UP
        elif "WALK" in vt:
            appt_type = AppointmentType.WALK_IN

    appointment = Appointment(
        clinic_id=effective_clinic_id,
        patient_id=patient.id,
        doctor_id=resolved_doctor_id,
        appointment_number=appointment_number,
        appointment_type=appt_type,
        status=AppointmentStatus.CONFIRMED,
        scheduled_date=admin_scheduled_date,
        time_slot=admin_time_slot,
        start_time=admin_start_dt,
        end_time=admin_end_dt,
        reason_for_visit=request.reason_for_visit,
        internal_notes=request.internal_notes,
        serial_number=next_serial,
    )
    db.add(appointment)
    await db.commit()
    await db.refresh(appointment)

    try:
        await auto_create_doctor_visit_invoice(
            db=db,
            clinic_id=effective_clinic_id,
            patient_id=patient.id,
            appointment_id=appointment.id,
            doctor=doctor,
            doctor_name=None,
        )
        await db.commit()
    except Exception:
        await db.rollback()

    if booking_date == date.today():
        try:
            await issue_queue_token(db, effective_clinic_id, appointment.id)
            await db.refresh(appointment)
        except Exception:
            pass

    formatted_doc_name, d_avatar = await format_doctor_display_name(db, doctor)
    return AppointmentResponse(
        id=appointment.id,
        clinic_id=appointment.clinic_id,
        patient_id=appointment.patient_id,
        doctor_id=appointment.doctor_id,
        appointment_number=appointment.appointment_number,
        appointment_type=appointment.appointment_type,
        status=appointment.status,
        scheduled_date=appointment.scheduled_date or (appointment.start_time.strftime("%Y-%m-%d") if appointment.start_time else None),
        time_slot=appointment.time_slot or (appointment.start_time.strftime("%I:%M %p") if appointment.start_time else None),
        start_time=appointment.start_time,
        end_time=appointment.end_time,
        reason_for_visit=appointment.reason_for_visit,
        patient_name=resolve_patient_display_name(patient),
        patient_mrn=patient.mrn,
        patient_phone=patient.phone,
        patient_gender=patient.gender.value if hasattr(patient.gender, "value") else str(patient.gender),
        patient_dob=patient.date_of_birth,
        doctor_name=formatted_doc_name,
        doctor_specialty=doctor.specialization if doctor else None,
        doctor_avatar=d_avatar,
        chamber_location=doctor.chamber_location or "Room 101, Main Building" if doctor else None,
        serial_number=appointment.serial_number,
        serial_code=f"Serial #{appointment.serial_number:02d}" if appointment.serial_number else None,
        created_at=appointment.created_at,
    )


async def get_booked_slots(db: AsyncSession, doctor_id: str, target_date: str) -> dict:
    """Returns active booked slots after expiring stale unpaid Cash Holds."""
    await expire_unpaid_cash_holds(db)
    doctor = await resolve_doctor_profile(db, doctor_id)
    parsed_date = parse_scheduled_date(target_date)
    date_str = parsed_date.strftime("%Y-%m-%d")
    day_start = datetime.combine(parsed_date, dt_time.min)
    day_end = datetime.combine(parsed_date, dt_time.max)

    stmt = select(Appointment).where(
        Appointment.doctor_id == doctor.id,
        Appointment.status.notin_([AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW]),
        or_(
            Appointment.scheduled_date == date_str,
            and_(Appointment.start_time >= day_start, Appointment.start_time <= day_end),
        ),
    )
    appts = (await db.execute(stmt)).scalars().all()

    booked_slots: List[str] = []
    seen = set()
    for a in appts:
        normalized_label = None
        raw_slot = getattr(a, "time_slot", None)
        if raw_slot and str(raw_slot).strip():
            try:
                t_val = parse_time_slot(str(raw_slot))
                normalized_label = datetime.combine(parsed_date, t_val).strftime("%I:%M %p")
            except Exception:
                normalized_label = " ".join(str(raw_slot).strip().split())
        if not normalized_label and getattr(a, "start_time", None):
            normalized_label = a.start_time.strftime("%I:%M %p")
        if normalized_label and normalized_label not in seen:
            seen.add(normalized_label)
            booked_slots.append(normalized_label)

    return {"booked_slots": booked_slots}


async def list_tenant_appointments(
    db: AsyncSession,
    doctor_id: Optional[uuid.UUID],
    patient_id: Optional[uuid.UUID],
    status_filter: Optional[AppointmentStatus],
    target_date: Optional[date],
    tenant: TenantContext,
    current_user: User,
) -> List[AppointmentResponse]:
    """Lists filtered appointments after releasing expired 1-hour Cash Holds."""
    await expire_unpaid_cash_holds(db)

    stmt = select(Appointment).options(
        selectinload(Appointment.patient).selectinload(Patient.user),
        selectinload(Appointment.doctor).selectinload(DoctorProfile.staff).selectinload(ClinicStaff.user),
        selectinload(Appointment.queue_token),
        selectinload(Appointment.invoice),
    )

    if tenant.is_patient or current_user.system_role == SystemRole.PATIENT:
        if not patient_id:
            if tenant.patient:
                patient_id = tenant.patient.id
            else:
                p_res = await db.execute(select(Patient.id).where(Patient.user_id == current_user.id).limit(1))
                patient_id = p_res.scalar_one_or_none()
        if patient_id:
            stmt = stmt.where(Appointment.patient_id == patient_id)
        else:
            return []
    else:
        stmt = stmt.where(Appointment.clinic_id == tenant.clinic_id)

    if not doctor_id and not tenant.is_patient and current_user.system_role != SystemRole.PATIENT:
        doc_stmt = select(DoctorProfile.id).where(
            (DoctorProfile.user_id == current_user.id)
            | (DoctorProfile.staff_id.in_(select(ClinicStaff.id).where(ClinicStaff.user_id == current_user.id)))
        )
        user_doc_id = (await db.execute(doc_stmt)).scalar_one_or_none()
        if user_doc_id:
            doctor_id = user_doc_id

    if doctor_id:
        stmt = stmt.where(Appointment.doctor_id == doctor_id)
    if patient_id:
        stmt = stmt.where(Appointment.patient_id == patient_id)
    if status_filter:
        stmt = stmt.where(Appointment.status == status_filter)
    if target_date:
        start_day = datetime.combine(target_date, datetime.min.time()).replace(tzinfo=timezone.utc)
        end_day = datetime.combine(target_date, datetime.max.time()).replace(tzinfo=timezone.utc)
        stmt = stmt.where(Appointment.start_time >= start_day, Appointment.start_time <= end_day)

    appts = (await db.execute(stmt.order_by(Appointment.start_time.asc()))).scalars().all()

    doc_date_counters = {}
    results = []
    for a in appts:
        appt_date_str = str(a.start_time.date()) if a.start_time else "today"
        counter_key = (str(a.doctor_id), appt_date_str)
        doc_date_counters[counter_key] = doc_date_counters.get(counter_key, 0) + 1
        effective_serial = a.serial_number if a.serial_number else doc_date_counters[counter_key]
        results.append(
            build_appointment_response(
                a,
                effective_serial=effective_serial,
                serial_code=f"Serial #{effective_serial:02d}",
            )
        )
    return results


async def change_appointment_status(
    db: AsyncSession,
    appointment_id: uuid.UUID,
    update: AppointmentStatusUpdate,
) -> AppointmentResponse:
    """Transitions appointment status with slot-lock enforcement and Queue Token issuance."""
    stmt = (
        select(Appointment)
        .where(Appointment.id == appointment_id)
        .options(
            selectinload(Appointment.patient).selectinload(Patient.user),
            selectinload(Appointment.doctor).selectinload(DoctorProfile.staff).selectinload(ClinicStaff.user),
            selectinload(Appointment.queue_token),
            selectinload(Appointment.invoice),
        )
    )
    appointment = (await db.execute(stmt)).scalar_one_or_none()
    if not appointment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")

    if update.status == AppointmentStatus.IN_CONSULTATION and not getattr(update, "force", False) and appointment.start_time:
        now_utc = datetime.now(timezone.utc)
        appt_time = _ensure_utc(appointment.start_time)
        if appt_time > now_utc + timedelta(minutes=5):
            slot_str = appt_time.strftime("%b %d, %Y • %I:%M %p")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Slot is locked until scheduled appointment time ({slot_str}). Please use 'Manage Slot / Swap' to reschedule if seeing the patient now."
            )

    appointment.status = update.status
    if update.cancellation_reason:
        appointment.cancellation_reason = update.cancellation_reason

    if update.status == AppointmentStatus.CHECKED_IN:
        if not appointment.queue_token:
            await issue_queue_token(db, appointment.clinic_id, appointment.id)
        else:
            appointment.queue_token.status = QueueStatus.WAITING
            appointment.queue_token.check_in_time = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(appointment)
    return build_appointment_response(appointment)


async def reschedule_appointment_slot(
    db: AsyncSession,
    appointment_id: uuid.UUID,
    request: AppointmentRescheduleRequest,
    current_user: User,
) -> AppointmentResponse:
    """Reschedules appointment start/end window cleanly and updates linked queue token."""
    stmt = (
        select(Appointment)
        .where(Appointment.id == appointment_id)
        .options(
            selectinload(Appointment.patient).selectinload(Patient.user),
            selectinload(Appointment.doctor).selectinload(DoctorProfile.staff).selectinload(ClinicStaff.user),
            selectinload(Appointment.queue_token),
            selectinload(Appointment.invoice),
        )
    )
    appointment = (await db.execute(stmt)).scalar_one_or_none()
    if not appointment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")

    old_start = appointment.start_time
    duration = (appointment.end_time - appointment.start_time) if (appointment.end_time and appointment.start_time) else timedelta(minutes=20)
    new_start = request.new_start_time
    new_end = request.new_end_time or (new_start + duration)
    if new_start >= new_end:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="New start time must be before end time")

    appointment.start_time = new_start
    appointment.end_time = new_end
    if appointment.queue_token:
        appointment.queue_token.estimated_call_time = new_start
    if appointment.status == AppointmentStatus.CANCELLED:
        appointment.status = AppointmentStatus.SCHEDULED
        appointment.cancellation_reason = None

    await log_audit_event(
        db=db,
        action=AuditAction.UPDATE,
        resource_type="Appointment",
        resource_id=str(appointment.id),
        clinic_id=appointment.clinic_id,
        user_id=current_user.id,
        patient_id=appointment.patient_id,
        details=f"Rescheduled slot from {old_start} to {new_start}. Reason: {request.reason}",
    )
    await db.commit()
    await db.refresh(appointment)
    return build_appointment_response(appointment)


async def mark_no_show_and_swap(
    db: AsyncSession,
    appointment_id: uuid.UUID,
    request: AppointmentNoShowSwapRequest,
    current_user: User,
) -> dict:
    """Cancels an absent patient as No-Show and optionally swaps another patient into their slot."""
    stmt = (
        select(Appointment)
        .where(Appointment.id == appointment_id)
        .options(
            selectinload(Appointment.patient).selectinload(Patient.user),
            selectinload(Appointment.doctor).selectinload(DoctorProfile.staff).selectinload(ClinicStaff.user),
            selectinload(Appointment.queue_token),
            selectinload(Appointment.invoice),
        )
    )
    curr_appt = (await db.execute(stmt)).scalar_one_or_none()
    if not curr_appt:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Current appointment not found")

    slot_start = curr_appt.start_time
    slot_end = curr_appt.end_time
    curr_appt.status = AppointmentStatus.CANCELLED
    curr_appt.cancellation_reason = request.cancellation_reason or "Patient No-Show"
    if curr_appt.queue_token:
        curr_appt.queue_token.status = QueueStatus.CANCELLED

    await log_audit_event(
        db=db,
        action=AuditAction.UPDATE,
        resource_type="Appointment",
        resource_id=str(curr_appt.id),
        clinic_id=curr_appt.clinic_id,
        user_id=current_user.id,
        patient_id=curr_appt.patient_id,
        details=f"Marked as No-Show ({curr_appt.cancellation_reason})",
    )

    swapped_appt = None
    if request.swap_with_appointment_id:
        swap_stmt = (
            select(Appointment)
            .where(Appointment.id == request.swap_with_appointment_id)
            .options(
                selectinload(Appointment.patient).selectinload(Patient.user),
                selectinload(Appointment.doctor).selectinload(DoctorProfile.staff).selectinload(ClinicStaff.user),
                selectinload(Appointment.queue_token),
            )
        )
        swapped_appt = (await db.execute(swap_stmt)).scalar_one_or_none()
        if not swapped_appt:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Swap target appointment not found")

        target_duration = (swapped_appt.end_time - swapped_appt.start_time) if (swapped_appt.end_time and swapped_appt.start_time) else timedelta(minutes=20)
        swapped_appt.start_time = slot_start
        swapped_appt.end_time = (slot_start + target_duration) if slot_start else slot_end
        if swapped_appt.queue_token:
            swapped_appt.queue_token.estimated_call_time = slot_start
        if swapped_appt.status == AppointmentStatus.SCHEDULED:
            swapped_appt.status = AppointmentStatus.CHECKED_IN

        await log_audit_event(
            db=db,
            action=AuditAction.UPDATE,
            resource_type="Appointment",
            resource_id=str(swapped_appt.id),
            clinic_id=swapped_appt.clinic_id,
            user_id=current_user.id,
            patient_id=swapped_appt.patient_id,
            details=f"Swapped into slot {slot_start} replacing cancelled No-Show appointment {curr_appt.id}",
        )

    await db.commit()
    await db.refresh(curr_appt)
    if swapped_appt:
        await db.refresh(swapped_appt)

    swapped_name = resolve_patient_display_name(swapped_appt.patient) if swapped_appt else None
    return {
        "success": True,
        "cancelled_appointment_id": str(curr_appt.id),
        "cancellation_reason": curr_appt.cancellation_reason,
        "swapped_appointment_id": str(swapped_appt.id) if swapped_appt else None,
        "swapped_patient_name": swapped_name,
        "message": f"Appointment cancelled as No-Show{f' and slot reassigned to {swapped_name}' if swapped_name else ''}.",
    }


def resolve_dhaka_scheduled_datetime(appt: Appointment) -> datetime:
    """Combines scheduled_date + time_slot (or wall-clock start_time) into Asia/Dhaka (UTC+6) datetime."""
    dhaka_tz = timezone(timedelta(hours=6))
    sched_date_str = getattr(appt, "scheduled_date", None)
    slot_str = getattr(appt, "time_slot", None)
    if sched_date_str and slot_str:
        try:
            d_val = parse_scheduled_date(sched_date_str)
            t_val = parse_time_slot(slot_str)
            return datetime.combine(d_val, t_val).replace(tzinfo=dhaka_tz)
        except Exception:
            pass

    st = appt.start_time
    if st is None:
        return datetime.now(dhaka_tz)
    if st.tzinfo is None:
        return st.replace(tzinfo=dhaka_tz)
    return st.astimezone(dhaka_tz)


async def cancel_appointment_with_policy(
    db: AsyncSession,
    appointment_id: uuid.UUID,
    payload: Optional[AppointmentCancelRequest],
    tenant: TenantContext,
    current_user: User,
) -> dict:
    """Enforces 5-hour advance cancellation cutoff, 80% refund / 20% fee split, and invoice updates."""
    stmt = (
        select(Appointment)
        .where(Appointment.id == appointment_id)
        .options(
            selectinload(Appointment.patient).selectinload(Patient.user),
            selectinload(Appointment.doctor).selectinload(DoctorProfile.staff).selectinload(ClinicStaff.user),
            selectinload(Appointment.queue_token),
            selectinload(Appointment.invoice),
        )
    )
    appointment = (await db.execute(stmt)).scalar_one_or_none()
    if not appointment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found.")

    role_str = str(tenant.role.value if hasattr(tenant.role, "value") else (tenant.role or "")).upper()
    sys_role_str = str(current_user.system_role.value if hasattr(current_user.system_role, "value") else current_user.system_role).upper()

    is_patient_caller = tenant.is_patient or sys_role_str == "PATIENT"
    is_admin_caller = sys_role_str == "SUPER_ADMIN" or role_str in ("SUPER_ADMIN", "CLINIC_ADMIN", "RECEPTIONIST")

    if is_patient_caller:
        patient_owner_ids = {current_user.id}
        p_check = (
            await db.execute(select(Patient.id).where(Patient.user_id == current_user.id))
        ).scalars().all()
        if appointment.patient_id not in set(p_check) and (
            not appointment.patient or appointment.patient.user_id not in patient_owner_ids
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are only authorized to cancel your own appointments."
            )
        cancelled_by_label = "Patient"
    elif is_admin_caller:
        cancelled_by_label = "Admin/Receptionist"
    elif role_str == "DOCTOR":
        doc_ids = set(
            (await db.execute(
                select(DoctorProfile.id).where(
                    or_(
                        DoctorProfile.user_id == current_user.id,
                        DoctorProfile.staff_id.in_(select(ClinicStaff.id).where(ClinicStaff.user_id == current_user.id))
                    )
                )
            )).scalars().all()
        )
        if appointment.doctor_id not in doc_ids:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Doctors can only cancel appointments assigned to their own schedule."
            )
        cancelled_by_label = "Doctor"
    else:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not authorized to cancel this appointment.")

    if appointment.status in (
        AppointmentStatus.COMPLETED,
        AppointmentStatus.IN_CONSULTATION,
        AppointmentStatus.CANCELLED,
    ):
        status_label = appointment.status.value if hasattr(appointment.status, "value") else str(appointment.status)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot cancel this appointment because its status is already '{status_label}'."
        )

    dhaka_tz = timezone(timedelta(hours=6))
    scheduled_dt = resolve_dhaka_scheduled_datetime(appointment)
    hours_remaining = (scheduled_dt - datetime.now(dhaka_tz)).total_seconds() / 3600.0

    if cancelled_by_label in ("Patient", "Doctor") and appointment.status != AppointmentStatus.PENDING_PAYMENT and hours_remaining < 5.0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cancellation window closed. Appointments can only be cancelled at least 5 hours prior to the scheduled visit time."
        )

    raw_reason = (payload.cancellation_reason or payload.reason or "").strip() if payload is not None else ""
    reason_text = raw_reason or f"Cancelled by {cancelled_by_label}"
    stored_reason = f"Cancelled by {cancelled_by_label}: {raw_reason}" if raw_reason else f"Cancelled by {cancelled_by_label}"

    appt_id_str = str(appointment.id)
    appt_number = appointment.appointment_number
    patient_id_val = appointment.patient_id
    clinic_id_val = appointment.clinic_id
    patient_name_str = resolve_patient_display_name(appointment.patient)
    sched_date_str = getattr(appointment, "scheduled_date", None) or scheduled_dt.strftime("%Y-%m-%d")
    slot_label_str = getattr(appointment, "time_slot", None) or scheduled_dt.strftime("%I:%M %p")

    linked_invoices = (
        await db.execute(select(Invoice).where(Invoice.appointment_id == appointment.id))
    ).scalars().all()
    appt_paid_amt = float(getattr(appointment, "paid_amount", None) or 0.0)
    inv_paid_amt = sum(
        float(getattr(inv, "paid_amount_bdt", None) or getattr(inv, "paid_amount", None) or 0.0)
        for inv in linked_invoices
    )
    paid_amount = round(max(appt_paid_amt, inv_paid_amt), 2)
    refund_amount = round(paid_amount * 0.80, 2) if paid_amount > 0 else 0.0
    cancellation_fee = round(paid_amount * 0.20, 2) if paid_amount > 0 else 0.0

    appointment.status = AppointmentStatus.CANCELLED
    appointment.cancellation_reason = stored_reason
    appointment.payment_status = "Refunded (80%)" if paid_amount > 0 else "Cancelled"
    if appointment.queue_token:
        appointment.queue_token.status = QueueStatus.CANCELLED

    voided_invoices: List[str] = []
    refunded_invoices: List[str] = []
    for inv in linked_invoices:
        inv_paid = float(getattr(inv, "paid_amount_bdt", None) or getattr(inv, "paid_amount", None) or 0.0)
        pay_st = str(getattr(inv, "payment_status", "") or "").lower()
        inv_st = getattr(inv, "status", None)
        if inv_paid > 0 or pay_st == "paid" or inv_st == InvoiceStatus.PAID or appt_paid_amt > 0:
            inv_base_paid = inv_paid if inv_paid > 0 else paid_amount
            inv_refund = round(inv_base_paid * 0.80, 2)
            inv_retained = round(inv_base_paid * 0.20, 2)
            inv.status = InvoiceStatus.REFUNDED
            inv.payment_status = "Refunded (80%)"
            inv.refund_amount_bdt = inv_refund
            inv.retained_fee_bdt = inv_retained
            inv.paid_amount_bdt = inv_retained
            inv.paid_amount = inv_retained
            inv.due_amount_bdt = 0.0
            inv.balance_amount = 0.0
            existing_notes = (inv.notes or "").strip()
            refund_note = (
                f"Cancelled by {cancelled_by_label} (>=5h notice). "
                f"Original Paid: ৳{inv_base_paid:,.2f} | 80% Refund Initiated: ৳{inv_refund:,.2f} | "
                f"20% Cancellation Fee Retained: ৳{inv_retained:,.2f}"
            )
            inv.notes = f"{existing_notes} | {refund_note}".strip(" |")
            refunded_invoices.append(inv.invoice_number)
        else:
            inv.status = InvoiceStatus.VOID
            inv.payment_status = "Cancelled"
            inv.due_amount_bdt = 0.0
            inv.balance_amount = 0.0
            existing_notes = (inv.notes or "").strip()
            inv.notes = f"{existing_notes} | Voided due to appointment cancellation ({cancelled_by_label})".strip(" |")
            voided_invoices.append(inv.invoice_number)

    await log_audit_event(
        db=db,
        action=AuditAction.UPDATE,
        resource_type="Appointment",
        resource_id=appt_id_str,
        clinic_id=clinic_id_val,
        user_id=current_user.id,
        patient_id=patient_id_val,
        user=current_user,
        action_title=f"Appointment Cancelled by {cancelled_by_label} (80% Refund)",
        details=(
            f"Appointment {appt_number} ({patient_name_str}, {sched_date_str} at {slot_label_str}) "
            f"cancelled by {cancelled_by_label} with {hours_remaining:.2f}h remaining. Reason: {reason_text}. "
            f"Paid: ৳{paid_amount:,.2f} | 80% Refund: ৳{refund_amount:,.2f} | 20% Retained Fee: ৳{cancellation_fee:,.2f}. "
            f"Invoices: {', '.join(refunded_invoices or voided_invoices) if (refunded_invoices or voided_invoices) else 'None'}."
        ),
    )

    await db.commit()
    return {
        "success": True,
        "id": appt_id_str,
        "appointment_number": appt_number,
        "status": "Cancelled",
        "paid_amount": paid_amount,
        "refund_amount": refund_amount,
        "cancellation_fee": cancellation_fee,
        "cancelled_by": cancelled_by_label,
        "cancellation_reason": stored_reason,
        "hours_remaining": round(hours_remaining, 2),
        "refunded_invoices": refunded_invoices,
        "voided_invoices": voided_invoices,
        "message": (
            f"Appointment cancelled. 80% refund (৳{refund_amount:,.2f}) initiated."
            if paid_amount > 0
            else f"Appointment {appt_number} cancelled successfully."
        ),
    }


async def resolve_referring_doctor(db: AsyncSession, current_user: User) -> Tuple[Optional[DoctorProfile], str]:
    """Resolves the logged-in doctor's DoctorProfile and formatted display name."""
    stmt = (
        select(DoctorProfile)
        .where(
            or_(
                DoctorProfile.user_id == current_user.id,
                DoctorProfile.staff_id.in_(select(ClinicStaff.id).where(ClinicStaff.user_id == current_user.id)),
            )
        )
        .options(selectinload(DoctorProfile.staff).selectinload(ClinicStaff.user))
    )
    doc = (await db.execute(stmt)).scalars().first()
    if doc:
        name, _ = await format_doctor_display_name(db, doc)
        if name == "Attending Physician":
            full = f"{current_user.first_name or ''} {current_user.last_name or ''}".strip() or current_user.email
            name = full if full.lower().startswith(("dr.", "dr ", "prof.", "prof ")) else f"Dr. {full}"
        return doc, name

    full = f"{current_user.first_name or ''} {current_user.last_name or ''}".strip() or current_user.email
    prefix_name = full if full.lower().startswith(("dr.", "dr ", "prof.", "prof ")) else f"Dr. {full}"
    return None, prefix_name


def ensure_referral_authorized(
    current_user: User,
    tenant: TenantContext,
    referring_doctor: Optional[DoctorProfile],
) -> None:
    role_str = str(tenant.role.value if hasattr(tenant.role, "value") else (tenant.role or "")).upper()
    sys_role_str = str(current_user.system_role.value if hasattr(current_user.system_role, "value") else current_user.system_role).upper()
    if sys_role_str == "SUPER_ADMIN" or role_str in ("DOCTOR", "CLINIC_ADMIN", "SUPER_ADMIN") or referring_doctor is not None:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Only authenticated Doctors or Super Admins can refer patients."
    )


async def gather_patient_handover(
    db: AsyncSession,
    patient_id: uuid.UUID,
    preferred_doctor_id: Optional[uuid.UUID] = None,
) -> dict:
    """Collects latest prescription medications, active/recent lab tests, encounter diagnosis, and vitals."""
    rx_stmt = (
        select(Prescription)
        .where(Prescription.patient_id == patient_id)
        .options(selectinload(Prescription.items), selectinload(Prescription.encounter))
        .order_by(Prescription.created_at.desc())
    )
    all_rx = (await db.execute(rx_stmt)).scalars().all()
    selected_rx = next((r for r in all_rx if r.doctor_id == preferred_doctor_id), None) if preferred_doctor_id else None
    if not selected_rx and all_rx:
        selected_rx = all_rx[0]

    meds = []
    diagnosis = None
    symptoms = None
    general_advice = None
    bed_assignment = None
    carried_rx_id = None

    if selected_rx:
        carried_rx_id = selected_rx.id
        general_advice = selected_rx.general_advice
        bed_assignment = selected_rx.diet_instructions
        if selected_rx.encounter:
            symptoms = selected_rx.encounter.chief_complaint
            summary = selected_rx.encounter.clinical_summary or ""
            if "Diagnosis:" in summary:
                diagnosis = summary.split("Diagnosis:", 1)[1].split("|", 1)[0].strip()
        for item in selected_rx.items or []:
            meds.append({
                "medicine_id": str(item.medicine_id) if item.medicine_id else None,
                "medicine_name": item.medicine_name,
                "generic_name": item.generic_name,
                "dosage": item.dosage,
                "frequency": item.frequency,
                "duration": item.duration,
                "meal_timing": item.meal_timing.value if hasattr(item.meal_timing, "value") else str(item.meal_timing),
                "instructions": item.instructions,
            })

    if not diagnosis or not symptoms:
        enc = (
            await db.execute(
                select(Encounter).where(Encounter.patient_id == patient_id).order_by(Encounter.created_at.desc()).limit(1)
            )
        ).scalar_one_or_none()
        if enc:
            symptoms = symptoms or enc.chief_complaint
            summary = enc.clinical_summary or ""
            if not diagnosis and "Diagnosis:" in summary:
                diagnosis = summary.split("Diagnosis:", 1)[1].split("|", 1)[0].strip()

    vitals_dict = None
    vital = (
        await db.execute(
            select(VitalSign).where(VitalSign.patient_id == patient_id).order_by(VitalSign.created_at.desc()).limit(1)
        )
    ).scalar_one_or_none()
    if vital:
        vitals_dict = {
            "systolic": str(vital.systolic_bp) if vital.systolic_bp is not None else "",
            "diastolic": str(vital.diastolic_bp) if vital.diastolic_bp is not None else "",
            "pulse": str(vital.pulse_rate) if vital.pulse_rate is not None else "",
            "temp": str(vital.temperature_celsius) if vital.temperature_celsius is not None else "",
            "weight": str(vital.weight_kg) if vital.weight_kg is not None else "",
            "height": str(vital.height_cm) if vital.height_cm is not None else "",
            "bmi": str(vital.bmi) if vital.bmi is not None else "",
        }

    lab_res = await db.execute(
        select(PatientLabReport)
        .where(PatientLabReport.patient_id == patient_id, PatientLabReport.status.notin_(["Cancelled"]))
        .order_by(PatientLabReport.created_at.desc())
        .limit(15)
    )
    labs = []
    seen_test_names = set()
    for lr in lab_res.scalars().all():
        key = (lr.test_name or "").strip().lower()
        if not key or key in seen_test_names:
            continue
        seen_test_names.add(key)
        labs.append({
            "lab_test_id": str(lr.lab_test_id) if lr.lab_test_id else None,
            "test_name": lr.test_name,
            "test_code": lr.test_code,
            "fee_bdt": float(lr.fee_bdt or 0.0),
            "notes": lr.result_summary if lr.status != "Report Ready" else None,
        })

    return {
        "carried_forward_prescription_id": carried_rx_id,
        "diagnosis": diagnosis,
        "symptoms": symptoms,
        "vitals": vitals_dict,
        "bed_assignment": bed_assignment,
        "general_advice": general_advice,
        "medications": meds,
        "lab_tests": labs,
    }


async def get_referral_handover_preview(
    db: AsyncSession,
    patient_identifier: str,
    tenant: TenantContext,
    current_user: User,
) -> dict:
    """Returns clinical snapshot (diagnosis, vitals, meds, labs) for doctor referral preview."""
    referring_doctor, _ = await resolve_referring_doctor(db, current_user)
    ensure_referral_authorized(current_user, tenant, referring_doctor)

    patient = await resolve_patient_for_booking(db, patient_identifier, tenant.clinic_id, current_user, tenant)
    handover = await gather_patient_handover(
        db,
        patient.id,
        preferred_doctor_id=referring_doctor.id if referring_doctor else None,
    )
    return {
        "patient_id": str(patient.id),
        "patient_name": resolve_patient_display_name(patient),
        "patient_mrn": patient.mrn,
        "carried_forward_prescription_id": str(handover["carried_forward_prescription_id"]) if handover["carried_forward_prescription_id"] else None,
        "diagnosis": handover["diagnosis"],
        "symptoms": handover["symptoms"],
        "vitals": handover["vitals"],
        "bed_assignment": handover["bed_assignment"],
        "general_advice": handover["general_advice"],
        "medications": handover["medications"],
        "lab_tests": handover["lab_tests"],
    }


async def create_doctor_referral(
    db: AsyncSession,
    payload: DoctorReferralRequest,
    tenant: TenantContext,
    current_user: User,
) -> AppointmentResponse:
    """Creates a priority Checked-In doctor-to-doctor clinical referral with full handover."""
    referring_doctor, referring_doctor_name = await resolve_referring_doctor(db, current_user)
    ensure_referral_authorized(current_user, tenant, referring_doctor)

    target_doctor = await resolve_doctor_profile(db, payload.target_doctor_id)
    if referring_doctor and target_doctor.id == referring_doctor.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot refer a patient to yourself. Please select another specialist doctor."
        )

    patient = await resolve_patient_for_booking(
        db,
        payload.patient_id,
        target_doctor.clinic_id or tenant.clinic_id,
        current_user,
        tenant,
    )
    clinic_id = target_doctor.clinic_id or patient.clinic_id or tenant.clinic_id
    patient_display = resolve_patient_display_name(patient)
    target_doctor_name, _ = await format_doctor_display_name(db, target_doctor)

    existing_target_appt = (
        await db.execute(
            select(Appointment).where(
                Appointment.patient_id == patient.id,
                Appointment.doctor_id == target_doctor.id,
                Appointment.status.notin_([
                    AppointmentStatus.COMPLETED,
                    AppointmentStatus.CANCELLED,
                    AppointmentStatus.NO_SHOW,
                ]),
            )
        )
    ).scalars().first()
    if existing_target_appt:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"{patient_display} already has an active appointment ({existing_target_appt.appointment_number}) "
                f"with {target_doctor_name}. Please complete or cancel that visit first."
            ),
        )

    baseline_handover = await gather_patient_handover(
        db,
        patient.id,
        preferred_doctor_id=referring_doctor.id if referring_doctor else None,
    )

    diagnosis = (payload.diagnosis or "").strip() or baseline_handover["diagnosis"]
    symptoms = (payload.symptoms or "").strip() or baseline_handover["symptoms"]
    vitals = payload.vitals if payload.vitals is not None else baseline_handover["vitals"]
    bed_assignment = (payload.bed_assignment or "").strip() or baseline_handover["bed_assignment"] or "OPD"
    general_advice = (payload.general_advice or "").strip() or baseline_handover["general_advice"]

    medications_list = (
        [m.model_dump(mode="json") for m in payload.medications if (m.medicine_name or "").strip()]
        if payload.medications is not None
        else baseline_handover["medications"]
    )
    lab_tests_list = (
        [lt.model_dump(mode="json") for lt in payload.lab_tests if (lt.test_name or "").strip()]
        if payload.lab_tests is not None
        else baseline_handover["lab_tests"]
    )
    carried_rx_id = payload.carried_forward_prescription_id or baseline_handover["carried_forward_prescription_id"]

    if payload.source_appointment_id:
        src_appt = (
            await db.execute(
                select(Appointment)
                .where(Appointment.id == payload.source_appointment_id)
                .options(selectinload(Appointment.encounter), selectinload(Appointment.queue_token))
            )
        ).scalar_one_or_none()
        if src_appt and src_appt.status not in (AppointmentStatus.COMPLETED, AppointmentStatus.CANCELLED):
            src_doc_id = referring_doctor.id if referring_doctor else src_appt.doctor_id
            src_clinic_id = src_appt.clinic_id or clinic_id
            chief = symptoms or src_appt.reason_for_visit or f"Referred to {target_doctor_name}"
            summary = f"Diagnosis: {diagnosis or 'Referred Assessment'} | Facility: {bed_assignment}"
            enc = src_appt.encounter
            if not enc:
                enc = Encounter(
                    clinic_id=src_clinic_id,
                    appointment_id=src_appt.id,
                    patient_id=patient.id,
                    doctor_id=src_doc_id,
                    encounter_date=datetime.now(timezone.utc),
                    chief_complaint=chief,
                    clinical_summary=summary,
                    is_finalized=True,
                )
                db.add(enc)
                await db.flush()
            else:
                enc.chief_complaint = chief
                enc.clinical_summary = summary
                enc.is_finalized = True

            if vitals and isinstance(vitals, dict):
                db.add(
                    VitalSign(
                        clinic_id=src_clinic_id,
                        encounter_id=enc.id,
                        patient_id=patient.id,
                        recorded_by_id=current_user.id,
                        systolic_bp=int(vitals["systolic"]) if str(vitals.get("systolic", "")).isdigit() else None,
                        diastolic_bp=int(vitals["diastolic"]) if str(vitals.get("diastolic", "")).isdigit() else None,
                        pulse_rate=int(vitals["pulse"]) if str(vitals.get("pulse", "")).isdigit() else None,
                        temperature_celsius=float(vitals["temp"]) if vitals.get("temp") not in (None, "") else None,
                        weight_kg=float(vitals["weight"]) if vitals.get("weight") not in (None, "") else None,
                        height_cm=float(vitals["height"]) if vitals.get("height") not in (None, "") else None,
                        bmi=float(vitals["bmi"]) if vitals.get("bmi") not in (None, "") else None,
                    )
                )

            if medications_list or diagnosis or symptoms:
                rx_date_str = datetime.now().strftime("%Y%m%d")
                rx_seq = (
                    (
                        await db.execute(
                            select(func.count(Prescription.id)).where(
                                Prescription.clinic_id == src_clinic_id,
                                Prescription.prescription_code.like(f"RX-{rx_date_str}-%"),
                            )
                        )
                    ).scalar()
                    or 0
                ) + 1
                rx_code = f"RX-{rx_date_str}-{rx_seq:04d}"
                v_hash = generate_verification_hash(
                    clinic_id=str(src_clinic_id),
                    doctor_license=referring_doctor.license_number if referring_doctor else "REFERRAL",
                    patient_mrn=patient.mrn,
                    prescription_code=rx_code,
                    created_at_iso=datetime.now(timezone.utc).isoformat(),
                )
                src_rx = Prescription(
                    clinic_id=src_clinic_id,
                    encounter_id=enc.id,
                    patient_id=patient.id,
                    doctor_id=src_doc_id,
                    prescription_code=rx_code,
                    general_advice=general_advice or f"Referred to {target_doctor_name}: {payload.referral_reason}",
                    diet_instructions=bed_assignment,
                    verification_hash=v_hash,
                    is_finalized=True,
                    signed_at=datetime.now(timezone.utc),
                )
                db.add(src_rx)
                await db.flush()
                carried_rx_id = src_rx.id

                for med in medications_list:
                    med_id = None
                    if med.get("medicine_id"):
                        try:
                            med_id = uuid.UUID(str(med["medicine_id"]))
                        except (ValueError, TypeError):
                            med_id = None
                    try:
                        timing_enum = MealTiming(str(med.get("meal_timing") or "AFTER_MEAL").upper())
                    except ValueError:
                        timing_enum = MealTiming.AFTER_MEAL
                    db.add(
                        PrescriptionItem(
                            prescription_id=src_rx.id,
                            medicine_id=med_id,
                            medicine_name=med["medicine_name"],
                            generic_name=med.get("generic_name"),
                            dosage=med.get("dosage") or "1 tab",
                            frequency=med.get("frequency") or "1-0-1",
                            duration=med.get("duration") or "5 days",
                            meal_timing=timing_enum,
                            instructions=med.get("instructions"),
                        )
                    )

            if payload.complete_source_appointment:
                src_appt.status = AppointmentStatus.COMPLETED
                if src_appt.queue_token:
                    src_appt.queue_token.status = QueueStatus.COMPLETED
                    src_appt.queue_token.consultation_end_time = datetime.now(timezone.utc)

    today_ymd = datetime.now().strftime("%Y%m%d")
    for lt in lab_tests_list:
        t_name = (lt.get("test_name") or "").strip()
        if not t_name:
            continue
        existing_lr = (
            await db.execute(
                select(PatientLabReport).where(
                    PatientLabReport.patient_id == patient.id,
                    func.lower(PatientLabReport.test_name) == t_name.lower(),
                    PatientLabReport.status.notin_(["Report Ready", "Completed", "Cancelled"]),
                ).limit(1)
            )
        ).scalar_one_or_none()
        if existing_lr:
            continue

        lab_uuid = None
        resolved_code = lt.get("test_code")
        resolved_fee = float(lt.get("fee_bdt") or 0.0)
        if lt.get("lab_test_id"):
            try:
                lab_uuid = uuid.UUID(str(lt["lab_test_id"]))
                lt_obj = (await db.execute(select(LabTest).where(LabTest.id == lab_uuid))).scalar_one_or_none()
                if lt_obj:
                    resolved_code = resolved_code or lt_obj.test_code
                    if not resolved_fee:
                        resolved_fee = float(lt_obj.price_bdt or 0.0)
            except (ValueError, TypeError):
                lab_uuid = None

        db.add(
            PatientLabReport(
                clinic_id=clinic_id,
                order_code=f"LAB-{today_ymd}-{str(uuid.uuid4())[:4].upper()}",
                patient_id=patient.id,
                patient_name=patient_display,
                patient_mrn=patient.mrn,
                lab_test_id=lab_uuid,
                test_name=t_name,
                test_code=resolved_code,
                fee_bdt=resolved_fee,
                ordered_by_doctor=referring_doctor_name,
                status="Sample Collected",
                result_summary=lt.get("notes") or f"Ordered via referral from {referring_doctor_name}",
            )
        )

    parsed_date = (
        parse_scheduled_date(payload.scheduled_date)
        if (payload.scheduled_date and payload.scheduled_date.strip())
        else datetime.now().date()
    )
    raw_slot = (payload.time_slot or "").strip()
    if raw_slot and raw_slot.lower() not in ("referral priority", "priority", "immediate", "next available"):
        start_dt = datetime.combine(parsed_date, parse_time_slot(raw_slot))
        ref_slot_label = raw_slot
    else:
        now_local = datetime.now()
        start_dt = now_local.replace(second=0, microsecond=0) if parsed_date == now_local.date() else datetime.combine(parsed_date, dt_time(9, 0))
        ref_slot_label = start_dt.strftime("%I:%M %p")
    end_dt = start_dt + timedelta(minutes=25)

    day_start = datetime.combine(start_dt.date(), dt_time.min)
    day_end = datetime.combine(start_dt.date(), dt_time.max)
    next_serial = (
        (
            await db.execute(
                select(func.coalesce(func.max(Appointment.serial_number), 0)).where(
                    Appointment.doctor_id == target_doctor.id,
                    Appointment.start_time >= day_start,
                    Appointment.start_time <= day_end,
                )
            )
        ).scalar()
        or 0
    ) + 1
    appt_number = await generate_appointment_number(db, clinic_id)

    handover_snapshot = {
        "diagnosis": diagnosis,
        "symptoms": symptoms,
        "vitals": vitals,
        "bed_assignment": bed_assignment,
        "general_advice": general_advice,
        "medications": medications_list,
        "lab_tests": lab_tests_list,
    }

    referral_appt = Appointment(
        clinic_id=clinic_id,
        patient_id=patient.id,
        doctor_id=target_doctor.id,
        appointment_number=appt_number,
        appointment_type=AppointmentType.FOLLOW_UP,
        status=AppointmentStatus.CHECKED_IN,
        scheduled_date=start_dt.strftime("%Y-%m-%d"),
        time_slot=ref_slot_label,
        start_time=start_dt,
        end_time=end_dt,
        reason_for_visit=f"Referred by {referring_doctor_name}: {payload.referral_reason.strip()}",
        internal_notes=f"Clinical referral from {referring_doctor_name} (Medications: {len(medications_list)}, Lab Tests: {len(lab_tests_list)})",
        serial_number=next_serial,
        is_referral=True,
        referred_by_doctor_id=referring_doctor.id if referring_doctor else None,
        referred_by_doctor_name=referring_doctor_name,
        referral_reason=payload.referral_reason.strip(),
        carried_forward_prescription_id=carried_rx_id,
        patient_condition_badge="Referred Patient",
        referral_handover_data=json.dumps(handover_snapshot),
    )
    db.add(referral_appt)
    await db.flush()

    next_token_num = (
        (
            await db.execute(
                select(func.coalesce(func.max(QueueToken.token_number), 0)).where(
                    QueueToken.clinic_id == clinic_id,
                    QueueToken.queue_date == start_dt.date(),
                )
            )
        ).scalar()
        or 0
    ) + 1
    db.add(
        QueueToken(
            clinic_id=clinic_id,
            appointment_id=referral_appt.id,
            doctor_id=target_doctor.id,
            queue_date=start_dt.date(),
            token_number=next_token_num,
            token_code=f"REF-{next_token_num:03d}",
            status=QueueStatus.WAITING,
            check_in_time=datetime.now(timezone.utc),
        )
    )

    await log_audit_event(
        db=db,
        action=AuditAction.CREATE,
        resource_type="DoctorReferral",
        resource_id=str(referral_appt.id),
        clinic_id=clinic_id,
        user_id=current_user.id,
        patient_id=patient.id,
        user=current_user,
        action_title="Doctor-to-Doctor Clinical Referral",
        details=(
            f"{referring_doctor_name} referred {patient_display} ({patient.mrn}) to {target_doctor_name} "
            f"[{target_doctor.specialization}]. Reason: {payload.referral_reason.strip()}. "
            f"Carried forward {len(medications_list)} medication(s) and {len(lab_tests_list)} lab test(s)."
        ),
    )

    await db.commit()
    reload_stmt = (
        select(Appointment)
        .where(Appointment.id == referral_appt.id)
        .options(
            selectinload(Appointment.patient).selectinload(Patient.user),
            selectinload(Appointment.doctor).selectinload(DoctorProfile.staff).selectinload(ClinicStaff.user),
            selectinload(Appointment.queue_token),
        )
    )
    created_appt = (await db.execute(reload_stmt)).scalar_one()
    return build_appointment_response(created_appt)
