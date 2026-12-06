"""Domain service layer for Hospital Billing, Sector Invoices, Payment Settlement, and Receipts."""
import uuid
from typing import List, Optional
from datetime import date, datetime, timezone, timedelta
from pydantic import BaseModel, Field
from fastapi import HTTPException, status
from sqlalchemy import select, func, or_, inspect as sa_inspect
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.deps import TenantContext, log_audit_event
from app.models.appointment import Appointment, AppointmentStatus
from app.models.billing import Invoice, InvoiceItem, PaymentTransaction, InvoiceStatus, PaymentMode, InvoiceItemType, DiscountApprovalStatus, InvoiceCancellationLog
from app.models.patient import Patient
from app.models.unit import HospitalUnit
from app.models.doctor import DoctorProfile
from app.models.tenant import Clinic
from app.models.user import User, AuditAction
from app.models.nurse import NurseBooking, NurseReview
from app.models.emr import PatientLabReport
from app.schemas.billing import InvoiceResponse, ConfirmUnitBillRequest, ConfirmPaymentRequest, LineItemBreakdown
from app.services.appointment_service import expire_unpaid_cash_holds
from app.services import commission_service


class SectorInvoiceItemInput(BaseModel):
    description: str
    quantity: int = Field(default=1, ge=1)
    unit_price: float = Field(ge=0.0)


class SectorInvoiceCreateRequest(BaseModel):
    patient_id: uuid.UUID
    sector: str
    items: List[SectorInvoiceItemInput]
    discount_amount: float = Field(default=0.0, ge=0.0)
    payment_status: str = "Due"
    payment_method: Optional[str] = "Cash"
    transaction_ref: Optional[str] = None
    notes: Optional[str] = None
    referred_by_doctor_id: Optional[uuid.UUID] = None
    referred_by_referral_doctor_id: Optional[uuid.UUID] = None


_SECTOR_META = {
    "Doctor Consultation": ("Doctor Consultation", InvoiceItemType.CONSULTATION),
    "Diagnostic & Lab": ("Diagnostic & Lab", InvoiceItemType.LAB_TEST),
    "Ward / Cabin / ICU": ("Bed / ICU / CCU Admission", InvoiceItemType.ROOM_CHARGE),
    "Home Care Nursing": ("Home Care Nursing", InvoiceItemType.PROCEDURE),
    "Emergency / Procedure": ("Emergency / Procedure", InvoiceItemType.PROCEDURE),
}


async def generate_invoice_number(db: AsyncSession, clinic_id: uuid.UUID) -> str:
    """Generates tenant-scoped sequential invoice code e.g. INV-202611-0004."""
    month_str = datetime.now().strftime("%Y%m")
    prefix = f"INV-{month_str}-"
    count_stmt = select(func.count(Invoice.id)).where(
        Invoice.clinic_id == clinic_id,
        Invoice.invoice_number.like(f"{prefix}%"),
    )
    total_month = (await db.execute(count_stmt)).scalar() or 0
    return f"{prefix}{total_month + 1:04d}"


def resolve_payment_mode(payment_method: Optional[str]) -> PaymentMode:
    """Maps user-facing payment channel labels uniformly to PaymentMode enum."""
    m_low = (payment_method or "").lower()
    if any(k in m_low for k in ("bkash", "nagad", "ssl", "mobile", "rocket", "upay")):
        return PaymentMode.MOBILE_BANKING
    if "card" in m_low or "pos" in m_low:
        return PaymentMode.CREDIT_CARD
    return PaymentMode.CASH


def build_line_items(inv: Invoice, doc_prof: Optional[DoctorProfile] = None) -> List[LineItemBreakdown]:
    """Formats itemized hospital receipt breakdown lines."""
    amt = float(inv.amount_bdt if inv.amount_bdt is not None else inv.total_amount)
    items_list = list(inv.items) if ("items" in inv.__dict__ and inv.items) else []

    if items_list:
        res_items = []
        for it in items_list:
            loc = "Main Hospital Facility"
            desc = it.description
            if " • " in desc:
                service_title, loc = desc.split(" • ", 1)
            else:
                service_title = desc
                if inv.unit:
                    loc = f"Floor {inv.unit.floor or '1'}, {inv.unit.category} Ward • {inv.unit.unit_code}"
                elif doc_prof and doc_prof.chamber_location:
                    loc = f"{doc_prof.specialization or 'OPD'} • {doc_prof.chamber_location}"
                elif inv.doctor:
                    loc = "OPD Consultation Chamber 101"

            res_items.append(
                LineItemBreakdown(
                    service=service_title,
                    location=loc,
                    reason=inv.notes or f"Clinical Service: {service_title}",
                    unit_price=float(it.unit_price),
                    qty=it.quantity,
                    total=float(it.total_price),
                )
            )
        return res_items

    if (inv.bill_type and any(k in inv.bill_type.upper() for k in ("BED", "ICU", "CCU", "CABIN"))) or inv.unit_id or inv.unit:
        unit_code = inv.unit.unit_code if inv.unit else "BED-101"
        cat = inv.unit.category if inv.unit else "Inpatient Bed"
        floor = inv.unit.floor if inv.unit else "1st Floor"
        daily_rate = float(inv.unit.daily_price if (inv.unit and inv.unit.daily_price) else 2000.0)
        days = max(1, int(round(amt / daily_rate))) if daily_rate > 0 else 1
        unit_price = round(amt / days, 2) if days > 0 else amt

        return [
            LineItemBreakdown(
                service=f"{cat} Admission & Inpatient Care ({unit_code})",
                location=f"Floor {floor}, {cat} Unit • Bed {unit_code}",
                reason=inv.notes or f"Inpatient Bed Occupancy ({days} Day(s) @ ৳{unit_price:,.0f}/day)",
                unit_price=float(unit_price),
                qty=days,
                total=amt,
            )
        ]

    d_name = f"Dr. {inv.doctor.first_name} {inv.doctor.last_name}".strip() if inv.doctor else "Medical Specialist"
    spec = doc_prof.specialization if doc_prof else "General Consultation"
    chamber = doc_prof.chamber_location if (doc_prof and doc_prof.chamber_location) else "OPD Chamber 101, Main Block"

    return [
        LineItemBreakdown(
            service="Consultant Consultation Fee",
            location=f"{spec} • {chamber}",
            reason=inv.description or f"OPD Consultation with {d_name}",
            unit_price=amt,
            qty=1,
            total=amt,
        )
    ]


def map_invoice_response(
    inv: Invoice,
    doc_profile_map: Optional[dict] = None,
    review_map: Optional[dict] = None,
    booking_map: Optional[dict] = None,
    change_returned: float = 0.0,
) -> InvoiceResponse:
    """Maps ORM Invoice entity and related patient/doctor/appointment context into InvoiceResponse."""
    p_name = p_mrn = p_phone = p_address = None
    if inv.patient:
        p_name = f"{inv.patient.first_name} {inv.patient.last_name}".strip()
        p_mrn = inv.patient.mrn
        p_phone = inv.patient.phone
        addr_parts = [p for p in [inv.patient.address_line, inv.patient.city] if p]
        p_address = ", ".join(addr_parts) if addr_parts else "Registered Patient Address"

    doc_prof = doc_profile_map.get(inv.doctor_id) if (doc_profile_map and inv.doctor_id) else None
    d_name = d_specialty = chamber_loc = None
    if inv.doctor:
        d_name = f"Dr. {inv.doctor.first_name} {inv.doctor.last_name}".strip()
        d_specialty = doc_prof.specialization if doc_prof else "Consultant Physician"
        chamber_loc = doc_prof.chamber_location if (doc_prof and doc_prof.chamber_location) else "OPD Chamber 101, Main Block"
    elif doc_prof:
        d_specialty = doc_prof.specialization
        chamber_loc = doc_prof.chamber_location

    u_code = inv.unit.unit_code if inv.unit else None
    conf_name = f"{inv.confirmed_by.first_name} {inv.confirmed_by.last_name}".strip() if inv.confirmed_by else None

    amt = float(inv.amount_bdt if inv.amount_bdt is not None else inv.total_amount)
    paid = float(inv.paid_amount_bdt if inv.paid_amount_bdt is not None else inv.paid_amount)
    due = float(inv.due_amount_bdt if inv.due_amount_bdt is not None else inv.balance_amount)
    refund_amt = float(getattr(inv, "refund_amount_bdt", None) or 0.0)
    retained_amt = float(getattr(inv, "retained_fee_bdt", None) or 0.0)

    tx_ref = getattr(inv, "transaction_ref", None)
    unloaded = sa_inspect(inv).unloaded
    if not tx_ref and "payments" not in unloaded and getattr(inv, "payments", None):
        tx_ref = inv.payments[0].transaction_reference

    appt_status_str = None
    pay_expires_iso = None
    if "appointment" not in unloaded and getattr(inv, "appointment", None):
        appt_obj = inv.appointment
        appt_status_str = appt_obj.status.value if hasattr(appt_obj.status, "value") else str(appt_obj.status)
        if appt_obj.status == AppointmentStatus.PENDING_PAYMENT and getattr(appt_obj, "created_at", None):
            c_dt = appt_obj.created_at
            c_utc = c_dt.replace(tzinfo=timezone.utc) if c_dt.tzinfo is None else c_dt.astimezone(timezone.utc)
            pay_expires_iso = (c_utc + timedelta(hours=1)).isoformat()

    pay_status = inv.payment_status or ("Paid" if (inv.status == InvoiceStatus.PAID or due <= 0) else "Due")
    line_items = build_line_items(inv, doc_prof)

    nb_id = getattr(inv, "nurse_booking_id", None)
    if not nb_id and booking_map and inv.id in booking_map:
        nb_id = booking_map[inv.id]

    has_reviewed = bool(nb_id and review_map and nb_id in review_map)
    submitted_rating = review_map[nb_id].rating if has_reviewed else None

    return InvoiceResponse(
        id=inv.id,
        clinic_id=inv.clinic_id,
        patient_id=inv.patient_id,
        appointment_id=inv.appointment_id,
        doctor_id=inv.doctor_id,
        unit_id=inv.unit_id,
        appointment_status=appt_status_str,
        payment_expires_at=pay_expires_iso,
        invoice_number=inv.invoice_number,
        status=inv.status,
        bill_type=inv.bill_type or "Doctor Visit",
        description=inv.description or ("Doctor Consultation" if inv.appointment_id else "Hospital Medical Service"),
        amount_bdt=amt,
        paid_amount_bdt=paid,
        due_amount_bdt=due,
        refund_amount_bdt=refund_amt,
        retained_fee_bdt=retained_amt,
        payment_status=pay_status,
        payment_method=inv.payment_method,
        transaction_ref=tx_ref,
        confirmed_by_receptionist_id=inv.confirmed_by_receptionist_id,
        confirmed_by_name=conf_name,
        paid_at=inv.paid_at,
        issue_date=inv.issue_date,
        due_date=inv.due_date,
        subtotal=float(inv.subtotal),
        discount_amount=float(inv.discount_amount),
        tax_rate_percent=float(inv.tax_rate_percent),
        tax_amount=float(inv.tax_amount),
        total_amount=float(inv.total_amount),
        paid_amount=float(inv.paid_amount),
        balance_amount=float(inv.balance_amount),
        notes=inv.notes,
        created_at=inv.created_at,
        patient_name=p_name,
        patient_mrn=p_mrn,
        patient_phone=p_phone,
        patient_address=p_address,
        doctor_name=d_name,
        doctor_specialty=d_specialty,
        chamber_location=chamber_loc,
        unit_code=u_code,
        nurse_booking_id=nb_id,
        has_reviewed=has_reviewed,
        submitted_rating=submitted_rating,
        change_returned=change_returned,
        line_items=line_items,
        discount_percent=float(getattr(inv, "discount_percent", 0.0) or 0.0),
        discount_approval_status=(getattr(inv, "discount_approval_status", None).value if getattr(inv, "discount_approval_status", None) else "NONE"),
        discount_approved_by=getattr(inv, "discount_approved_by", None),
        net_total_amount=float(getattr(inv, "net_total_amount", None) or inv.total_amount),
        due_amount=due,
        refund_amount=float(getattr(inv, "refund_amount", None) or 0.0),
        refund_method=getattr(inv, "refund_method", None),
        cancelled_by=getattr(inv, "cancelled_by", None),
        cancelled_at=getattr(inv, "cancelled_at", None),
        cancel_reason=getattr(inv, "cancel_reason", None),
        refunded_by=getattr(inv, "refunded_by", None),
        refunded_at=getattr(inv, "refunded_at", None),
        referred_by_doctor_id=getattr(inv, "referred_by_doctor_id", None),
        referred_by_referral_doctor_id=getattr(inv, "referred_by_referral_doctor_id", None),
        items=[],
        payments=[],
    )


async def _load_doctor_map(db: AsyncSession, clinic_id: uuid.UUID) -> dict:
    dp_res = await db.execute(select(DoctorProfile).where(DoctorProfile.clinic_id == clinic_id))
    doc_map = {}
    for dp in dp_res.scalars().all():
        doc_map[dp.user_id] = dp
        doc_map[dp.id] = dp
    return doc_map


async def _resolve_current_patient(db: AsyncSession, current_user: User) -> Optional[Patient]:
    patient = (
        await db.execute(select(Patient).where(Patient.user_id == current_user.id, Patient.is_deleted == False))
    ).scalar_one_or_none()
    if not patient:
        patient = (
            await db.execute(
                select(Patient).where(
                    or_(Patient.email == current_user.email, Patient.phone == current_user.phone),
                    Patient.is_deleted == False,
                )
            )
        ).scalars().first()
    return patient


async def list_clinic_invoices(
    db: AsyncSession,
    tenant: TenantContext,
    patient_id: Optional[uuid.UUID],
    status_filter: Optional[str],
    bill_type: Optional[str],
    search: Optional[str],
) -> List[InvoiceResponse]:
    """Lists clinic billing invoices after expiring stale unpaid Cash Holds."""
    await expire_unpaid_cash_holds(db)
    doc_map = await _load_doctor_map(db, tenant.clinic_id)

    stmt = (
        select(Invoice)
        .where(Invoice.clinic_id == tenant.clinic_id)
        .options(
            selectinload(Invoice.patient),
            selectinload(Invoice.doctor),
            selectinload(Invoice.unit),
            selectinload(Invoice.appointment),
            selectinload(Invoice.confirmed_by),
            selectinload(Invoice.items),
            selectinload(Invoice.payments),
        )
        .order_by(Invoice.created_at.desc())
    )

    if patient_id:
        stmt = stmt.where(Invoice.patient_id == patient_id)
    if status_filter and status_filter.upper() != "ALL":
        if status_filter.upper() in ("PAID", "DUE"):
            stmt = stmt.where(Invoice.payment_status == status_filter.capitalize())
        else:
            try:
                stmt = stmt.where(Invoice.status == InvoiceStatus(status_filter.upper()))
            except ValueError:
                pass
    if bill_type and bill_type.upper() != "ALL":
        stmt = stmt.where(Invoice.bill_type.ilike(f"%{bill_type}%"))
    if search:
        s = f"%{search.strip()}%"
        stmt = stmt.outerjoin(Patient, Invoice.patient_id == Patient.id).where(
            or_(
                Invoice.invoice_number.ilike(s),
                Invoice.description.ilike(s),
                Patient.first_name.ilike(s),
                Patient.last_name.ilike(s),
                Patient.mrn.ilike(s),
                Patient.phone.ilike(s),
            )
        )

    invoices = (await db.execute(stmt)).scalars().all()
    return [map_invoice_response(inv, doc_map) for inv in invoices]


async def list_patient_invoices(db: AsyncSession, current_user: User, tenant: TenantContext) -> List[InvoiceResponse]:
    """Returns all invoices belonging to the authenticated patient."""
    patient = await _resolve_current_patient(db, current_user)
    if not patient:
        return []

    doc_map = await _load_doctor_map(db, tenant.clinic_id)
    stmt = (
        select(Invoice)
        .where(Invoice.patient_id == patient.id)
        .options(
            selectinload(Invoice.patient),
            selectinload(Invoice.doctor),
            selectinload(Invoice.unit),
            selectinload(Invoice.confirmed_by),
            selectinload(Invoice.items),
            selectinload(Invoice.payments),
        )
        .order_by(Invoice.created_at.desc())
    )
    invoices = (await db.execute(stmt)).scalars().all()

    booking_map = {}
    review_map = {}
    patient_bookings = (await db.execute(select(NurseBooking).where(NurseBooking.patient_id == patient.id))).scalars().all()
    b_ids = [b.id for b in patient_bookings]
    for b in patient_bookings:
        if b.invoice_id:
            booking_map[b.invoice_id] = b.id
        if b.overtime_invoice_id:
            booking_map[b.overtime_invoice_id] = b.id
    if b_ids:
        for rev in (await db.execute(select(NurseReview).where(NurseReview.booking_id.in_(b_ids)))).scalars().all():
            review_map[rev.booking_id] = rev

    return [map_invoice_response(inv, doc_map, review_map, booking_map) for inv in invoices]


async def build_patient_invoice_summary(db: AsyncSession, current_user: User) -> dict:
    """Computes aggregate due/paid totals for the authenticated patient."""
    patient = await _resolve_current_patient(db, current_user)
    if not patient:
        return {"total_due_bdt": 0.0, "total_paid_bdt": 0.0, "total_invoices": 0, "has_due_bills": False}

    stmt = select(
        func.coalesce(func.sum(Invoice.amount_bdt), 0.0),
        func.coalesce(func.sum(Invoice.paid_amount_bdt), 0.0),
        func.coalesce(func.sum(Invoice.due_amount_bdt), 0.0),
        func.count(Invoice.id),
    ).where(Invoice.patient_id == patient.id)
    _, tot_paid, tot_due, count_inv = (await db.execute(stmt)).one()
    return {
        "total_due_bdt": float(tot_due),
        "total_paid_bdt": float(tot_paid),
        "total_invoices": count_inv,
        "has_due_bills": float(tot_due) > 0.0,
    }


async def get_invoice_detail(db: AsyncSession, invoice_id: str, tenant: TenantContext) -> InvoiceResponse:
    try:
        inv_uuid = uuid.UUID(str(invoice_id)) if not isinstance(invoice_id, uuid.UUID) else invoice_id
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")

    doc_map = await _load_doctor_map(db, tenant.clinic_id)
    stmt = (
        select(Invoice)
        .where(Invoice.id == inv_uuid)
        .options(
            selectinload(Invoice.patient),
            selectinload(Invoice.doctor),
            selectinload(Invoice.unit),
            selectinload(Invoice.confirmed_by),
            selectinload(Invoice.items),
            selectinload(Invoice.payments),
        )
    )
    invoice = (await db.execute(stmt)).scalar_one_or_none()
    if not invoice:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")
    return map_invoice_response(invoice, doc_map)


async def get_pending_unit_bills(db: AsyncSession, tenant: TenantContext) -> list:
    """Lists booked hospital units awaiting reception/accounts admission bill generation."""
    stmt = (
        select(HospitalUnit)
        .where(
            HospitalUnit.clinic_id == tenant.clinic_id,
            HospitalUnit.status == "BOOKED",
            HospitalUnit.confirmation_status == "Pending Reception",
            HospitalUnit.is_deleted == False,
        )
        .options(selectinload(HospitalUnit.patient), selectinload(HospitalUnit.doctor))
        .order_by(HospitalUnit.assigned_at.desc())
    )
    units = (await db.execute(stmt)).scalars().all()
    return [
        {
            "unit_id": str(u.id),
            "unit_code": u.unit_code,
            "unit_name": u.unit_name,
            "category": u.category,
            "floor": u.floor,
            "daily_price": float(u.daily_price or 0.0),
            "patient_id": str(u.current_patient_id) if u.current_patient_id else None,
            "patient_name": f"{u.patient.first_name} {u.patient.last_name}".strip() if u.patient else "Patient",
            "patient_mrn": u.patient.mrn if u.patient else "MRN-N/A",
            "patient_phone": u.patient.phone if u.patient else "",
            "doctor_id": str(u.current_doctor_id) if u.current_doctor_id else None,
            "doctor_name": f"Dr. {u.doctor.first_name} {u.doctor.last_name}".strip() if u.doctor else "Doctor",
            "assigned_at": u.assigned_at.isoformat() if u.assigned_at else None,
            "notes": u.notes,
            "confirmation_status": u.confirmation_status,
        }
        for u in units
    ]


async def create_sector_wise_invoice(
    db: AsyncSession,
    payload: SectorInvoiceCreateRequest,
    current_user: User,
    tenant: TenantContext,
) -> InvoiceResponse:
    """Generates a sector-wise itemized hospital invoice with optional immediate settlement."""
    if not payload.items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add at least one billable line item before generating an invoice.",
        )

    patient = (
        await db.execute(
            select(Patient).where(
                Patient.id == payload.patient_id,
                Patient.clinic_id == tenant.clinic_id,
                Patient.is_deleted == False,
            )
        )
    ).scalar_one_or_none()
    if not patient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")

    bill_type_label, item_type_enum = _SECTOR_META.get(
        payload.sector.strip(),
        (payload.sector.strip() or "General / Procedure", InvoiceItemType.PROCEDURE),
    )

    subtotal = round(
        sum(float(it.unit_price) * int(it.quantity) for it in payload.items if it.description.strip()),
        2,
    )
    if subtotal <= 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invoice total must be greater than ৳0.")

    discount_val = min(subtotal, max(0.0, round(float(payload.discount_amount or 0.0), 2)))
    discount_percent = round((discount_val / subtotal) * 100, 2) if subtotal > 0 else 0.0
    total_bdt = round(max(0.0, subtotal - discount_val), 2)
    is_paid_now = (payload.payment_status or "").strip().lower() == "paid"
    clean_method = (payload.payment_method or "Cash").strip() or "Cash"
    clean_tx = (payload.transaction_ref or "").strip() or (
        f"CASH-{uuid.uuid4().hex[:6].upper()}"
        if is_paid_now and "cash" in clean_method.lower()
        else (f"TXN-{uuid.uuid4().hex[:8].upper()}" if is_paid_now else None)
    )

    # Discount approval rule: non-admin staff capped at 10%.
    user_role = getattr(current_user, "system_role", None)
    clinic_role = None
    for m in getattr(current_user, "clinic_memberships", []) or []:
        if getattr(m, "clinic_id", None) == tenant.clinic_id:
            clinic_role = m.role
            break
    is_admin = (
        user_role == SystemRole.SUPER_ADMIN
        or clinic_role == ClinicRole.CLINIC_ADMIN
    )
    discount_status = DiscountApprovalStatus.NONE
    needs_admin_approval = (not is_admin) and discount_percent > 10.0
    if needs_admin_approval:
        discount_status = DiscountApprovalStatus.PENDING_ADMIN
    elif discount_percent > 0 and is_admin:
        discount_status = DiscountApprovalStatus.APPROVED

    # Determine initial paid / due / status
    initial_paid = total_bdt if is_paid_now else 0.0
    initial_due = round(max(0.0, total_bdt - initial_paid), 2)
    if needs_admin_approval:
        inv_status = InvoiceStatus.PENDING_DISCOUNT_APPROVAL
    elif is_paid_now:
        inv_status = InvoiceStatus.PAID
    elif initial_paid > 0 and initial_due > 0:
        inv_status = InvoiceStatus.PARTIAL
    elif initial_paid > 0 and initial_due <= 0:
        inv_status = InvoiceStatus.PAID
    else:
        inv_status = InvoiceStatus.UNPAID

    inv_num = await generate_invoice_number(db, tenant.clinic_id)
    summary_desc = ", ".join(it.description.strip() for it in payload.items if it.description.strip())[:240]

    inv = Invoice(
        clinic_id=tenant.clinic_id,
        patient_id=patient.id,
        invoice_number=inv_num,
        status=inv_status,
        bill_type=bill_type_label,
        description=f"{bill_type_label}: {summary_desc}"[:250],
        amount_bdt=total_bdt,
        paid_amount_bdt=initial_paid,
        due_amount_bdt=initial_due,
        payment_status="Paid" if initial_due <= 0 else ("Due" if initial_paid <= 0 else "Partial"),
        payment_method=clean_method if initial_paid > 0 else None,
        transaction_ref=clean_tx if initial_paid > 0 else None,
        confirmed_by_receptionist_id=current_user.id if initial_paid > 0 else None,
        paid_at=datetime.now(timezone.utc) if initial_paid > 0 else None,
        issue_date=date.today(),
        due_date=date.today(),
        subtotal=subtotal,
        discount_amount=discount_val,
        tax_rate_percent=0.00,
        tax_amount=0.00,
        total_amount=total_bdt,
        paid_amount=initial_paid,
        balance_amount=initial_due,
        subtotal_amount=subtotal,
        discount_percent=discount_percent,
        discount_approval_status=discount_status,
        net_total_amount=total_bdt,
        due_amount=initial_due,
        referred_by_doctor_id=payload.referred_by_doctor_id,
        referred_by_referral_doctor_id=payload.referred_by_referral_doctor_id,
        notes=(payload.notes or "").strip() or f"{bill_type_label} invoice issued via Accounts & Billing Desk",
    )
    db.add(inv)
    await db.flush()

    for it in payload.items:
        desc_clean = it.description.strip()
        if not desc_clean:
            continue
        qty_val = int(it.quantity)
        unit_val = float(it.unit_price)
        db.add(
            InvoiceItem(
                invoice_id=inv.id,
                item_type=item_type_enum,
                description=f"{desc_clean} • {bill_type_label}"[:250],
                quantity=qty_val,
                unit_price=unit_val,
                total_price=round(qty_val * unit_val, 2),
            )
        )

    if is_paid_now and total_bdt > 0:
        db.add(
            PaymentTransaction(
                clinic_id=tenant.clinic_id,
                invoice_id=inv.id,
                patient_id=patient.id,
                received_by_id=current_user.id,
                transaction_reference=clean_tx or f"TXN-{uuid.uuid4().hex[:8].upper()}",
                payment_mode=resolve_payment_mode(clean_method),
                amount=total_bdt,
                payment_date=datetime.now(timezone.utc),
                notes=f"Settled at invoice creation via {clean_method} ({bill_type_label})",
            )
        )

    await log_audit_event(
        db=db,
        action=AuditAction.CREATE,
        resource_type="Invoice",
        resource_id=str(inv.id),
        clinic_id=tenant.clinic_id,
        user_id=current_user.id,
        patient_id=patient.id,
        user=current_user,
        action_title=f"Generated {bill_type_label} Invoice",
        details=f"Created Invoice #{inv_num} ({bill_type_label}) for {patient.first_name} {patient.last_name} — ৳{total_bdt:,.2f} ({inv.payment_status})",
    )
    if initial_paid > 0:
        await commission_service.accrue_commission_for_invoice(db, inv, tenant.clinic_id)
    await db.commit()

    full_stmt = (
        select(Invoice)
        .where(Invoice.id == inv.id)
        .options(
            selectinload(Invoice.patient),
            selectinload(Invoice.doctor),
            selectinload(Invoice.unit),
            selectinload(Invoice.confirmed_by),
            selectinload(Invoice.items),
            selectinload(Invoice.payments),
        )
    )
    return map_invoice_response((await db.execute(full_stmt)).scalar_one())


async def confirm_hospital_unit_bill(
    db: AsyncSession,
    payload: ConfirmUnitBillRequest,
    current_user: User,
    tenant: TenantContext,
) -> InvoiceResponse:
    """Confirms doctor Bed/ICU/CCU assignment and creates a unit admission invoice."""
    try:
        unit_uuid = uuid.UUID(str(payload.unit_id)) if not isinstance(payload.unit_id, uuid.UUID) else payload.unit_id
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital unit not found.")

    unit = (
        await db.execute(
            select(HospitalUnit)
            .where(HospitalUnit.id == unit_uuid, HospitalUnit.is_deleted == False)
            .options(selectinload(HospitalUnit.patient), selectinload(HospitalUnit.doctor))
        )
    ).scalar_one_or_none()
    if not unit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital unit not found.")

    target_patient_id = payload.patient_id or unit.current_patient_id
    if not target_patient_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No patient assigned to this unit.")

    try:
        pat_uuid = uuid.UUID(str(target_patient_id)) if not isinstance(target_patient_id, uuid.UUID) else target_patient_id
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")

    patient = (
        await db.execute(select(Patient).where(Patient.id == pat_uuid, Patient.is_deleted == False))
    ).scalar_one_or_none()
    if not patient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")

    days = max(1, payload.days)
    daily_rate = float(
        payload.daily_rate_bdt
        if payload.daily_rate_bdt is not None
        else (payload.daily_rate if payload.daily_rate is not None else (unit.daily_price or 0.0))
    )
    total_amount = round(days * daily_rate, 2)
    clinic_id = unit.clinic_id or tenant.clinic_id
    inv_num = await generate_invoice_number(db, clinic_id)
    today = date.today()
    desc = f"{unit.unit_code} Admission ({days} Day{'s' if days > 1 else ''} @ ৳{daily_rate:,.0f}/day)"

    clean_method = (payload.payment_method or "").strip() or None
    clean_tx_ref = (payload.transaction_ref or "").strip() or None
    paid_input = float(payload.paid_amount or 0.0)
    is_prepaid_deposit = bool(clean_tx_ref and clean_method) or (clean_method is not None and paid_input >= total_amount)
    unit_paid = min(max(paid_input, total_amount), total_amount) if is_prepaid_deposit else 0.0
    unit_due = round(max(0.0, total_amount - unit_paid), 2)

    invoice = Invoice(
        clinic_id=clinic_id,
        patient_id=patient.id,
        unit_id=unit.id,
        doctor_id=unit.current_doctor_id,
        invoice_number=inv_num,
        status=InvoiceStatus.PAID if unit_due <= 0 and is_prepaid_deposit else InvoiceStatus.ISSUED,
        bill_type="Bed / ICU / CCU",
        description=desc,
        amount_bdt=total_amount,
        paid_amount_bdt=unit_paid,
        due_amount_bdt=unit_due,
        payment_status="Paid" if unit_due <= 0 and is_prepaid_deposit else "Due",
        payment_method=clean_method if is_prepaid_deposit else None,
        transaction_ref=clean_tx_ref if is_prepaid_deposit else None,
        paid_at=datetime.now(timezone.utc) if is_prepaid_deposit else None,
        confirmed_by_receptionist_id=current_user.id if is_prepaid_deposit else None,
        issue_date=today,
        due_date=today,
        subtotal=total_amount,
        discount_amount=0.00,
        tax_rate_percent=0.00,
        tax_amount=0.00,
        total_amount=total_amount,
        paid_amount=unit_paid,
        balance_amount=unit_due,
        notes=payload.notes or (
            f"Unit admission deposit settled via {clean_method} (Ref: {clean_tx_ref})"
            if is_prepaid_deposit
            else f"Unit admission confirmed by receptionist: {unit.unit_code}"
        ),
    )
    db.add(invoice)
    await db.flush()

    if is_prepaid_deposit and unit_paid > 0:
        db.add(
            PaymentTransaction(
                clinic_id=clinic_id,
                invoice_id=invoice.id,
                patient_id=patient.id,
                received_by_id=current_user.id,
                transaction_reference=clean_tx_ref or f"TXN-{uuid.uuid4().hex[:10].upper()}",
                payment_mode=resolve_payment_mode(clean_method),
                amount=unit_paid,
                payment_date=datetime.now(timezone.utc),
                notes=f"Bed/Unit admission deposit paid via {clean_method}",
            )
        )

    db.add(
        InvoiceItem(
            invoice_id=invoice.id,
            item_type=InvoiceItemType.ROOM_CHARGE,
            description=desc,
            quantity=days,
            unit_price=daily_rate,
            total_price=total_amount,
        )
    )
    unit.confirmation_status = "Confirmed"

    await db.commit()
    await db.refresh(invoice)

    stmt = (
        select(Invoice)
        .where(Invoice.id == invoice.id)
        .options(
            selectinload(Invoice.patient),
            selectinload(Invoice.doctor),
            selectinload(Invoice.unit),
            selectinload(Invoice.items),
            selectinload(Invoice.payments),
            selectinload(Invoice.confirmed_by),
        )
    )
    return map_invoice_response((await db.execute(stmt)).scalar_one())


async def settle_invoice_payment(
    db: AsyncSession,
    invoice_id: str,
    payload: ConfirmPaymentRequest,
    current_user: User,
    enforce_patient_ownership: bool = False,
) -> InvoiceResponse:
    """
    Settles an invoice payment (staff Cash/POS/Sandbox collection or patient sandbox checkout):
    - Rejects voided/cancelled expired Cash Holds
    - Records PaymentTransaction & updates dual balance columns
    - Promotes linked PENDING_PAYMENT appointment -> SCHEDULED and activates NurseBooking / LabReport records
    """
    try:
        inv_uuid = uuid.UUID(str(invoice_id)) if not isinstance(invoice_id, uuid.UUID) else invoice_id
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found.")

    stmt = (
        select(Invoice)
        .where(Invoice.id == inv_uuid)
        .options(
            selectinload(Invoice.patient),
            selectinload(Invoice.doctor),
            selectinload(Invoice.unit),
            selectinload(Invoice.appointment),
            selectinload(Invoice.items),
            selectinload(Invoice.payments),
            selectinload(Invoice.confirmed_by),
        )
    )
    inv = (await db.execute(stmt)).scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found.")

    if inv.status == InvoiceStatus.VOID or (inv.payment_status or "").strip().lower() == "cancelled":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This invoice was cancelled or its 1-hour Cash Hold expired. Please create a new booking.",
        )

    if enforce_patient_ownership:
        sys_role_str = str(current_user.system_role.value if hasattr(current_user.system_role, "value") else current_user.system_role).upper()
        if sys_role_str == "PATIENT" and (not inv.patient or inv.patient.user_id != current_user.id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are only authorized to pay your own hospital bills.",
            )

    total_bill = float(inv.amount_bdt if inv.amount_bdt is not None else (inv.total_amount or 0.0))
    already_paid = float(inv.paid_amount_bdt if inv.paid_amount_bdt is not None else (inv.paid_amount or 0.0))
    current_due = round(max(0.0, total_bill - already_paid), 2)
    if current_due <= 0 and inv.payment_status == "Paid":
        return map_invoice_response(inv)

    amt_in = (
        payload.amount_received
        if payload.amount_received is not None
        else (payload.amount_paid if payload.amount_paid is not None else payload.amount_bdt)
    )
    if amt_in is None:
        amount_received = current_due if current_due > 0 else total_bill
    else:
        try:
            amount_received = round(float(amt_in), 2)
        except (ValueError, TypeError):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid payment amount.")

    if amount_received <= 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Amount received must be greater than 0.")

    applied_payment = round(min(amount_received, current_due), 2)
    change_returned = round(amount_received - current_due, 2) if (not enforce_patient_ownership and amount_received > current_due) else 0.00
    new_paid = round(already_paid + applied_payment, 2)
    new_due = round(max(0.0, total_bill - new_paid), 2)

    clean_method = (payload.payment_method or ("bKash" if enforce_patient_ownership else "Cash")).strip()
    clean_tx_ref = (getattr(payload, "transaction_ref", None) or "").strip() or (
        f"TXN-{uuid.uuid4().hex[:10].upper()}" if enforce_patient_ownership else None
    )

    inv.paid_amount_bdt = new_paid
    inv.paid_amount = new_paid
    inv.due_amount_bdt = new_due
    inv.balance_amount = new_due
    inv.payment_method = clean_method
    if clean_tx_ref:
        inv.transaction_ref = clean_tx_ref
    if not enforce_patient_ownership:
        inv.confirmed_by_receptionist_id = current_user.id

    if new_due <= 0:
        inv.status = InvoiceStatus.PAID
        inv.payment_status = "Paid"
        inv.paid_at = datetime.now(timezone.utc)
    else:
        inv.status = InvoiceStatus.PARTIALLY_PAID
        inv.payment_status = "Partial"

    txn_ref_val = clean_tx_ref or f"TXN-{uuid.uuid4().hex[:10].upper()}"
    txn_notes = payload.notes or (
        f"Paid ৳{applied_payment:,.2f} via {clean_method} Sandbox (Ref: {txn_ref_val})"
        if enforce_patient_ownership
        else f"Paid ৳{applied_payment:,.2f} via {clean_method} at Accounts Desk"
    )
    if not enforce_patient_ownership and clean_tx_ref and not payload.notes:
        txn_notes += f" (Ref: {clean_tx_ref})"
    if change_returned > 0 and not payload.notes:
        txn_notes += f" (Tendered: ৳{amount_received:,.2f}, Change Returned: ৳{change_returned:,.2f})"

    db.add(
        PaymentTransaction(
            clinic_id=inv.clinic_id,
            invoice_id=inv.id,
            patient_id=inv.patient_id,
            received_by_id=current_user.id,
            transaction_reference=txn_ref_val,
            payment_mode=resolve_payment_mode(clean_method),
            amount=applied_payment,
            payment_date=datetime.now(timezone.utc),
            notes=txn_notes,
        )
    )

    await log_audit_event(
        db=db,
        action=AuditAction.UPDATE,
        action_title="Online Sandbox Payment Completed" if enforce_patient_ownership else "Collected Invoice Payment",
        resource_type="Invoices & Billing",
        resource_id=str(inv.invoice_number),
        clinic_id=inv.clinic_id,
        user=current_user,
        patient_id=inv.patient_id,
        details=(
            f"Patient paid ৳{applied_payment:,.2f} via {clean_method} (TXN: {txn_ref_val}) for Invoice #{inv.invoice_number}."
            if enforce_patient_ownership
            else f"Received payment of ৳{applied_payment:,.2f} (Tendered: ৳{amount_received:,.2f}, Change: ৳{change_returned:,.2f}) via {clean_method} for Invoice #{inv.invoice_number} ({inv.bill_type}) — Balance: ৳{new_due:,.2f}"
        ),
        payload_diff=None if enforce_patient_ownership else {
            "invoice_number": inv.invoice_number,
            "bill_type": inv.bill_type,
            "amount_received": amount_received,
            "amount_applied": applied_payment,
            "change_returned": change_returned,
            "new_paid": new_paid,
            "new_due": new_due,
            "payment_status": inv.payment_status,
            "payment_method": clean_method,
        },
    )

    if new_due <= 0:
        if inv.appointment_id:
            linked_appt = (await db.execute(select(Appointment).where(Appointment.id == inv.appointment_id))).scalar_one_or_none()
            if linked_appt:
                if linked_appt.status == AppointmentStatus.PENDING_PAYMENT:
                    linked_appt.status = AppointmentStatus.SCHEDULED
                linked_appt.payment_status = "Paid"
                linked_appt.paid_amount = new_paid
                linked_appt.payment_method = inv.payment_method
                linked_appt.transaction_ref = txn_ref_val

        for nb in (await db.execute(select(NurseBooking).where(NurseBooking.invoice_id == inv.id))).scalars().all():
            nb.payment_status = "Paid"
            if nb.duty_status == "Awaiting Payment" or not nb.duty_status:
                nb.duty_status = "Ready to Start"

        for ob in (await db.execute(select(NurseBooking).where(NurseBooking.overtime_invoice_id == inv.id))).scalars().all():
            ob.overtime_due_bdt = 0.0

    for lr in (await db.execute(select(PatientLabReport).where(PatientLabReport.invoice_id == inv.id))).scalars().all():
        if lr.status == "Pending Payment / Sample" or (new_due <= 0 and not lr.status):
            lr.status = "Sample Collection Pending"

    paid_now = float(inv.paid_amount or 0.0)
    if paid_now > 0:
        await commission_service.accrue_commission_for_invoice(db, inv, tenant.clinic_id)
    await db.commit()
    fresh_inv = (await db.execute(stmt)).scalar_one()
    return map_invoice_response(fresh_inv, change_returned=change_returned)


async def render_printable_receipt_html(db: AsyncSession, invoice_id: str, tenant: TenantContext) -> str:
    """Formats a print-ready A4 Money Receipt HTML document for the requested invoice."""
    try:
        inv_uuid = uuid.UUID(str(invoice_id)) if not isinstance(invoice_id, uuid.UUID) else invoice_id
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")

    stmt = (
        select(Invoice)
        .where(Invoice.id == inv_uuid)
        .options(
            selectinload(Invoice.items),
            selectinload(Invoice.patient),
            selectinload(Invoice.doctor),
            selectinload(Invoice.unit),
            selectinload(Invoice.confirmed_by),
        )
    )
    inv = (await db.execute(stmt)).scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")

    target_clinic_id = inv.clinic_id or tenant.clinic_id
    clinic = (await db.execute(select(Clinic).where(Clinic.id == target_clinic_id))).scalar_one_or_none()
    if not clinic:
        clinic = (await db.execute(select(Clinic).where(Clinic.is_active == True).limit(1))).scalar_one()

    doc_prof = None
    if inv.doctor_id:
        doc_prof = (
            await db.execute(
                select(DoctorProfile).where(
                    DoctorProfile.clinic_id == tenant.clinic_id,
                    or_(DoctorProfile.user_id == inv.doctor_id, DoctorProfile.id == inv.doctor_id),
                )
            )
        ).scalar_one_or_none()

    p_name = f"{inv.patient.first_name} {inv.patient.last_name}".strip() if inv.patient else "Patient"
    p_mrn = inv.patient.mrn if inv.patient else "MRN-N/A"
    p_phone = inv.patient.phone if inv.patient else "N/A"
    addr_parts = [p for p in [inv.patient.address_line, inv.patient.city] if p] if inv.patient else []
    p_address = ", ".join(addr_parts) if addr_parts else "Registered Address"

    d_name = f"Dr. {inv.doctor.first_name} {inv.doctor.last_name}".strip() if inv.doctor else "Hospital Medical Staff"
    d_specialty = doc_prof.specialization if doc_prof else ("Inpatient Medicine" if inv.unit_id else "General OPD")
    chamber_loc = (
        doc_prof.chamber_location
        if (doc_prof and doc_prof.chamber_location)
        else ("OPD Chamber 101, Main Block" if not inv.unit_id else f"Floor {inv.unit.floor or '1'}, {inv.unit.category}")
    )

    amt = float(inv.amount_bdt if inv.amount_bdt is not None else inv.total_amount)
    paid = float(inv.paid_amount_bdt if inv.paid_amount_bdt is not None else inv.paid_amount)
    due = float(inv.due_amount_bdt if inv.due_amount_bdt is not None else inv.balance_amount)

    is_paid = (inv.payment_status or "").upper() == "PAID" or inv.status == InvoiceStatus.PAID or due <= 0
    is_partial = not is_paid and paid > 0 and due > 0
    primary_color = "#059669"
    if clinic.letterhead_template and isinstance(clinic.letterhead_template, dict):
        primary_color = clinic.letterhead_template.get("primary_color", "#059669")

    if is_paid:
        status_stamp = f'<div style="display:inline-block; border: 2.5px solid {primary_color}; color: {primary_color}; font-size: 15px; font-weight: 800; letter-spacing: 1.5px; padding: 6px 16px; border-radius: 6px; text-transform: uppercase;">✓ PAID IN FULL</div>'
    elif is_partial:
        status_stamp = '<div style="display:inline-block; border: 2.5px solid #d97706; color: #d97706; font-size: 15px; font-weight: 800; letter-spacing: 1.5px; padding: 6px 16px; border-radius: 6px; text-transform: uppercase;">⚡ PARTIALLY PAID</div>'
    else:
        status_stamp = '<div style="display:inline-block; border: 2.5px solid #e11d48; color: #e11d48; font-size: 15px; font-weight: 800; letter-spacing: 1.5px; padding: 6px 16px; border-radius: 6px; text-transform: uppercase;">⚠ PAYMENT DUE</div>'

    conf_name = f"{inv.confirmed_by.first_name} {inv.confirmed_by.last_name}".strip() if inv.confirmed_by else "Reception Billing Officer"
    line_items = build_line_items(inv, doc_prof)

    table_rows_html = ""
    for idx, it in enumerate(line_items):
        table_rows_html += f"""
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; text-align: center; font-weight: 600; color: #64748b;">{idx + 1}</td>
          <td style="padding: 10px; border-bottom: 1px solid #e2e8f0;">
            <div style="font-weight: 700; color: #0f172a;">{it.service}</div>
            <div style="font-size: 11px; color: #059669; font-weight: 600; margin-top: 2px;">📍 {it.location}</div>
          </td>
          <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; color: #334155;">{it.reason}</td>
          <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; text-align: right; font-family: monospace; font-weight: 600;">৳{it.unit_price:,.2f}</td>
          <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; text-align: center; font-weight: 600;">{it.qty}</td>
          <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; text-align: right; font-family: monospace; font-weight: 700; color: #0f172a;">৳{it.total:,.2f}</td>
        </tr>
        """

    clinic_address = clinic.address_line1 or "Hospital Central Road, Dhaka, Bangladesh"
    clinic_phone = clinic.phone or "+880 1800 000000"
    clinic_email = clinic.email or "billing@metrohealth.com"

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Hospital Money Receipt - {inv.invoice_number}</title>
  <style>
    @page {{ size: A4 portrait; margin: 14mm 16mm; }}
    * {{ box-sizing: border-box; }}
    body {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 24px; }}
    .receipt-container {{ max-width: 820px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 36px 40px; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05); }}
    .header {{ display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid {primary_color}; padding-bottom: 20px; margin-bottom: 24px; }}
    .brand-logo {{ width: 44px; height: 44px; border-radius: 10px; background: {primary_color}; color: #ffffff; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 24px; }}
    .hospital-title {{ font-size: 22px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px; }}
    .hospital-sub {{ font-size: 11.5px; color: #64748b; margin-top: 3px; }}
    .info-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px; font-size: 12.5px; }}
    .info-box {{ background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; }}
    .box-title {{ font-size: 11px; font-weight: 800; color: #059669; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }}
    .info-row {{ display: flex; justify-content: space-between; margin-bottom: 5px; }}
    .info-label {{ color: #64748b; }}
    .info-val {{ font-weight: 600; color: #0f172a; text-align: right; }}
    .table {{ width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 12.5px; }}
    .table th {{ background: #f1f5f9; border-top: 1px solid #cbd5e1; border-bottom: 2px solid #cbd5e1; padding: 10px; font-size: 11px; font-weight: 800; color: #475569; text-transform: uppercase; letter-spacing: 0.5px; }}
    .financial-section {{ display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 30px; gap: 20px; }}
    .totals-box {{ width: 320px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; font-size: 13px; }}
    .totals-row {{ display: flex; justify-content: space-between; padding: 5px 0; border-bottom: 1px solid #f1f5f9; }}
    .totals-total {{ border-top: 2px solid #e2e8f0; padding-top: 8px; margin-top: 4px; font-size: 15px; font-weight: 800; }}
    .footer-signatures {{ display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; border-top: 1px dashed #cbd5e1; padding-top: 28px; margin-top: 24px; text-align: center; font-size: 11px; color: #475569; }}
    .sig-line {{ width: 140px; border-bottom: 1px solid #94a3b8; margin: 0 auto 6px auto; }}
    .official-seal {{ width: 86px; height: 86px; border: 2px dashed #059669; border-radius: 50%; margin: 0 auto 4px auto; display: flex; align-items: center; justify-content: center; color: #059669; font-weight: 800; font-size: 9px; text-transform: uppercase; transform: rotate(-10deg); }}
    @media print {{ body {{ background: #ffffff !important; padding: 0 !important; }} .receipt-container {{ border: none !important; box-shadow: none !important; padding: 0 !important; width: 100% !important; max-width: 100% !important; }} .no-print {{ display: none !important; }} }}
  </style>
</head>
<body>
  <div class="no-print" style="max-width: 820px; margin: 0 auto 16px auto; display: flex; justify-content: space-between; align-items: center;">
    <a href="/dashboard/billing" style="color: #64748b; text-decoration: none; font-size: 13px; font-weight: 600;">← Back to Billing Desk</a>
    <button onclick="window.print()" style="background: #059669; color: #ffffff; border: none; padding: 10px 20px; border-radius: 8px; font-weight: 700; font-size: 13px; cursor: pointer; display: flex; align-items: center; gap: 8px; box-shadow: 0 2px 6px rgba(5, 150, 105, 0.3);">
      <span>🖨️ Print Receipt / Save PDF (A4)</span>
    </button>
  </div>
  <div class="receipt-container" id="printable-receipt">
    <div class="header">
      <div style="display: flex; align-items: center; gap: 14px;">
        <div class="brand-logo">✚</div>
        <div>
          <div class="hospital-title">{clinic.name}</div>
          <div class="hospital-sub">{clinic_address}</div>
          <div class="hospital-sub">Hotline: {clinic_phone} • Email: {clinic_email}</div>
          <div style="margin-top: 4px; font-size: 12px; font-weight: 800; color: #059669; text-transform: uppercase; letter-spacing: 0.5px;">Official Clinical Invoice &amp; Money Receipt</div>
        </div>
      </div>
      <div style="text-align: right;">
        <div style="font-size: 16px; font-weight: 800; font-family: monospace; color: #0f172a;">{inv.invoice_number}</div>
        <div style="font-size: 11.5px; color: #64748b; margin-top: 2px;">Issue Date: {inv.created_at.strftime('%d %B %Y')}</div>
        <div style="font-size: 11px; color: #64748b;">Time: {inv.created_at.strftime('%I:%M %p')}</div>
        <div style="margin-top: 10px;">{status_stamp}</div>
      </div>
    </div>
    <div class="info-grid">
      <div class="info-box">
        <div class="box-title">Patient Demographics</div>
        <div class="info-row"><span class="info-label">Patient Name:</span><span class="info-val">{p_name}</span></div>
        <div class="info-row"><span class="info-label">Hospital MRN:</span><span class="info-val font-mono">{p_mrn}</span></div>
        <div class="info-row"><span class="info-label">Contact Phone:</span><span class="info-val">{p_phone}</span></div>
        <div class="info-row"><span class="info-label">Registered Address:</span><span class="info-val">{p_address}</span></div>
      </div>
      <div class="info-box">
        <div class="box-title">Clinical &amp; Service Reference</div>
        <div class="info-row"><span class="info-label">Consulting Physician:</span><span class="info-val">{d_name}</span></div>
        <div class="info-row"><span class="info-label">Department / Specialty:</span><span class="info-val">{d_specialty}</span></div>
        <div class="info-row"><span class="info-label">Chamber / Ward Location:</span><span class="info-val">{chamber_loc}</span></div>
        <div class="info-row"><span class="info-label">Payment Channel:</span><span class="info-val font-bold text-slate-800">{inv.payment_method or "Pending Settlement"}</span></div>
      </div>
    </div>
    <table class="table">
      <thead>
        <tr>
          <th style="width: 35px; text-align: center;">#</th>
          <th style="width: 250px; text-align: left;">Service / Ward &amp; Location</th>
          <th style="text-align: left;">Clinical Reason / Description</th>
          <th style="width: 100px; text-align: right;">Rate (৳)</th>
          <th style="width: 60px; text-align: center;">Qty/Days</th>
          <th style="width: 110px; text-align: right;">Subtotal (৳)</th>
        </tr>
      </thead>
      <tbody>{table_rows_html}</tbody>
    </table>
    <div class="financial-section">
      <div style="font-size: 11.5px; color: #64748b; max-width: 360px; line-height: 1.5;">
        <p style="margin: 0 0 6px 0; font-weight: 700; color: #0f172a;">Official Billing Certification:</p>
        All charges are audited and documented in Bangladesh Taka (৳ BDT) under the National Healthcare Protocol.
        For queries or refunds, present this original receipt at the hospital reception within 7 days.
      </div>
      <div class="totals-box">
        <div class="totals-row"><span style="color: #64748b;">Subtotal / Total Billed:</span><span style="font-family: monospace; font-weight: 700;">৳{amt:,.2f}</span></div>
        <div class="totals-row" style="color: #059669;"><span>Amount Paid:</span><span style="font-family: monospace; font-weight: 700;">৳{paid:,.2f}</span></div>
        <div class="totals-row totals-total" style="color: {'#059669' if due <= 0 else '#e11d48'};"><span>Balance Outstanding Due:</span><span style="font-family: monospace;">৳{due:,.2f}</span></div>
      </div>
    </div>
    <div class="footer-signatures">
      <div>
        <div class="sig-line"></div>
        <div style="font-weight: 700; color: #0f172a;">Received By</div>
        <div style="font-size: 10px; color: #64748b;">{conf_name}</div>
        <div style="font-size: 10px; color: #94a3b8;">Reception Billing Desk</div>
      </div>
      <div>
        <div class="official-seal"><div>METRO<br>SEAL<br>VERIFIED</div></div>
        <div style="font-weight: 700; color: #0f172a;">Hospital Official Seal</div>
      </div>
      <div>
        <div style="font-family: monospace; font-size: 10px; border: 1px solid #cbd5e1; border-radius: 4px; padding: 6px; display: inline-block; background: #f8fafc; margin-bottom: 4px;">||| |||| || ||||| ||||||<br>{inv.invoice_number}</div>
        <div style="font-weight: 700; color: #0f172a;">Verification ID</div>
        <div style="font-size: 10px; color: #64748b;">Computer Generated Receipt</div>
      </div>
    </div>
  </div>
</body>
</html>"""


async def _reload_invoice(db: AsyncSession, invoice_id: uuid.UUID) -> Invoice:
    stmt = (
        select(Invoice)
        .where(Invoice.id == invoice_id)
        .options(
            selectinload(Invoice.patient),
            selectinload(Invoice.doctor),
            selectinload(Invoice.unit),
            selectinload(Invoice.confirmed_by),
            selectinload(Invoice.items),
            selectinload(Invoice.payments),
        )
    )
    return (await db.execute(stmt)).scalar_one()


async def collect_due_payment(
    db: AsyncSession,
    invoice_id: uuid.UUID,
    payload,
    current_user: User,
    tenant: TenantContext,
):
    """Collects a partial/due payment against an invoice and returns the updated invoice + receipt payload."""
    inv = (
        await db.execute(
            select(Invoice).where(
                Invoice.id == invoice_id,
                Invoice.clinic_id == tenant.clinic_id,
            )
        )
    ).scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")
    if inv.status in (InvoiceStatus.CANCELLED, InvoiceStatus.REFUNDED, InvoiceStatus.VOID):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cancelled/refunded invoices cannot collect payments.")

    due = float(inv.due_amount if inv.due_amount is not None else inv.balance_amount)
    amount = round(float(payload.amount), 2)
    if amount <= 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Amount must be greater than 0.")
    if amount > due:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Amount ৳{amount:.2f} exceeds due amount ৳{due:.2f}.",
        )

    method = (payload.payment_method or "CASH").strip().upper()
    tx_ref = (payload.transaction_ref or "").strip() or f"TXN-{uuid.uuid4().hex[:8].upper()}"

    inv.paid_amount = round(float(inv.paid_amount or 0.0) + amount, 2)
    inv.paid_amount_bdt = inv.paid_amount
    new_due = round(max(0.0, due - amount), 2)
    inv.due_amount = new_due
    inv.balance_amount = new_due
    inv.due_amount_bdt = new_due
    inv.net_total_amount = float(inv.net_total_amount or inv.total_amount)
    if new_due <= 0:
        inv.status = InvoiceStatus.PAID
        inv.payment_status = "Paid"
        inv.paid_at = datetime.now(timezone.utc)
    else:
        inv.status = InvoiceStatus.PARTIAL
        inv.payment_status = "Partial"
    inv.payment_method = method
    inv.transaction_ref = tx_ref
    inv.confirmed_by_receptionist_id = current_user.id

    db.add(
        PaymentTransaction(
            clinic_id=tenant.clinic_id,
            invoice_id=inv.id,
            patient_id=inv.patient_id,
            received_by_id=current_user.id,
            transaction_reference=tx_ref,
            payment_mode=resolve_payment_mode(method),
            amount=amount,
            payment_date=datetime.now(timezone.utc),
            notes=(payload.notes or "").strip() or f"Due collection via {method}",
        )
    )

    await log_audit_event(
        db=db,
        action=AuditAction.CREATE,
        resource_type="Invoice",
        resource_id=str(inv.id),
        clinic_id=tenant.clinic_id,
        user_id=current_user.id,
        patient_id=inv.patient_id,
        user=current_user,
        action_title="Collected Due Payment",
        details=f"Collected ৳{amount:,.2f} via {method} on Invoice #{inv.invoice_number}; remaining due ৳{new_due:,.2f}",
    )
    await commission_service.accrue_commission_for_invoice(db, inv, tenant.clinic_id)
    await db.commit()

    full = await _reload_invoice(db, inv.id)
    inv_resp = map_invoice_response(full)
    receipt = {
        "invoice_number": full.invoice_number,
        "amount_collected": amount,
        "payment_method": method,
        "transaction_ref": tx_ref,
        "total_paid": float(full.paid_amount),
        "remaining_due": new_due,
        "patient_name": inv_resp.patient_name,
        "patient_mrn": inv_resp.patient_mrn,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    return {"invoice": inv_resp, "receipt": receipt}


async def approve_discount(
    db: AsyncSession,
    invoice_id: uuid.UUID,
    payload,
    current_user: User,
    tenant: TenantContext,
):
    """Approves or rejects a pending discount by an admin."""
    inv = (
        await db.execute(
            select(Invoice).where(
                Invoice.id == invoice_id,
                Invoice.clinic_id == tenant.clinic_id,
            )
        )
    ).scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")

    user_role = getattr(current_user, "system_role", None)
    clinic_role = None
    for m in getattr(current_user, "clinic_memberships", []) or []:
        if getattr(m, "clinic_id", None) == tenant.clinic_id:
            clinic_role = m.role
            break
    is_admin = user_role == SystemRole.SUPER_ADMIN or clinic_role == ClinicRole.CLINIC_ADMIN
    if not is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only Clinic Admin or Super Admin can approve discounts.")

    if payload.approve:
        inv.discount_approval_status = DiscountApprovalStatus.APPROVED
        inv.discount_approved_by = current_user.id
        # Recompute status from payment state
        due = float(inv.due_amount if inv.due_amount is not None else inv.balance_amount)
        paid = float(inv.paid_amount or 0.0)
        if due <= 0:
            inv.status = InvoiceStatus.PAID
        elif paid > 0:
            inv.status = InvoiceStatus.PARTIAL
        else:
            inv.status = InvoiceStatus.UNPAID
    else:
        inv.discount_approval_status = DiscountApprovalStatus.REJECTED
        inv.discount_approved_by = current_user.id
        inv.status = InvoiceStatus.UNPAID

    await log_audit_event(
        db=db,
        action=AuditAction.UPDATE,
        resource_type="Invoice",
        resource_id=str(inv.id),
        clinic_id=tenant.clinic_id,
        user_id=current_user.id,
        patient_id=inv.patient_id,
        user=current_user,
        action_title="Discount Approval Decision",
        details=f"Discount {inv.discount_percent}% {'approved' if payload.approve else 'rejected'} by {current_user.first_name} {current_user.last_name}",
    )
    await db.commit()
    full = await _reload_invoice(db, inv.id)
    return map_invoice_response(full)


async def cancel_refund_invoice(
    db: AsyncSession,
    invoice_id: uuid.UUID,
    payload,
    current_user: User,
    tenant: TenantContext,
    ip_address: Optional[str] = None,
):
    """Cancels an invoice and optionally records a refund, writing an immutable log + audit entry."""
    inv = (
        await db.execute(
            select(Invoice).where(
                Invoice.id == invoice_id,
                Invoice.clinic_id == tenant.clinic_id,
            )
        )
    ).scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")
    if inv.status in (InvoiceStatus.CANCELLED, InvoiceStatus.REFUNDED):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invoice is already cancelled/refunded.")

    reason = (payload.reason or "").strip()
    if len(reason) < 3:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="A cancellation reason is mandatory.")

    paid = float(inv.paid_amount or 0.0)
    refund_amount = float(payload.refund_amount) if payload.refund_amount is not None else 0.0
    refund_method = (payload.refund_method or "").strip() or None
    now = datetime.now(timezone.utc)

    is_refund = refund_amount > 0 or paid > 0
    inv.cancelled_by = current_user.id
    inv.cancelled_at = now
    inv.cancel_reason = reason
    if is_refund:
        inv.refund_amount = round(refund_amount, 2)
        inv.refund_method = refund_method
        inv.refunded_by = current_user.id
        inv.refunded_at = now
        inv.status = InvoiceStatus.REFUNDED
    else:
        inv.status = InvoiceStatus.CANCELLED
    inv.payment_status = "Cancelled" if not is_refund else "Refunded"

    actor_name = f"{current_user.first_name} {current_user.last_name}".strip()
    db.add(
        InvoiceCancellationLog(
            clinic_id=tenant.clinic_id,
            invoice_id=inv.id,
            patient_id=inv.patient_id,
            cancelled_by=current_user.id,
            action="REFUNDED" if is_refund else "CANCELLED",
            reason=reason,
            refund_amount=round(refund_amount, 2),
            refund_method=refund_method,
            ip_address=ip_address,
            actor_name=actor_name,
        )
    )

    await log_audit_event(
        db=db,
        action=AuditAction.UPDATE,
        resource_type="Invoice",
        resource_id=str(inv.id),
        clinic_id=tenant.clinic_id,
        user_id=current_user.id,
        patient_id=inv.patient_id,
        user=current_user,
        action_title="Invoice Cancelled / Refunded",
        details=f"Invoice #{inv.invoice_number} {'refunded' if is_refund else 'cancelled'} by {actor_name}. Reason: {reason}. Refund: ৳{refund_amount:,.2f} via {refund_method or 'N/A'}",
    )
    await commission_service.cancel_commission_for_invoice(db, inv.id, tenant.clinic_id)
    await db.commit()
    full = await _reload_invoice(db, inv.id)
    return map_invoice_response(full)


async def list_cancellation_logs(db: AsyncSession, tenant: TenantContext) -> List[dict]:
    stmt = (
        select(InvoiceCancellationLog, Invoice, Patient)
        .join(Invoice, InvoiceCancellationLog.invoice_id == Invoice.id, isouter=True)
        .join(Patient, InvoiceCancellationLog.patient_id == Patient.id, isouter=True)
        .where(InvoiceCancellationLog.clinic_id == tenant.clinic_id)
        .order_by(InvoiceCancellationLog.created_at.desc())
    )
    res = await db.execute(stmt)
    out = []
    for log, inv, patient in res.all():
        p_name = f"{patient.first_name} {patient.last_name}".strip() if patient else None
        out.append(
            {
                "id": log.id,
                "clinic_id": log.clinic_id,
                "invoice_id": log.invoice_id,
                "invoice_number": inv.invoice_number if inv else None,
                "patient_id": log.patient_id,
                "patient_name": p_name,
                "cancelled_by": log.cancelled_by,
                "actor_name": log.actor_name,
                "action": log.action,
                "reason": log.reason,
                "refund_amount": float(log.refund_amount or 0.0),
                "refund_method": log.refund_method,
                "created_at": log.created_at,
            }
        )
    return out
