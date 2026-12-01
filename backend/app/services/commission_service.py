"""Doctor commission & referral (PC) calculation, settlement, and reporting service.

Rule (explicit & consistent): commission accrues PROPORTIONALLY as payments are
collected. Each time a payment is recorded against an invoice, a ledger entry is
created/updated for the referring doctor with commission_amount =
net_bill_amount * commission_percent / 100, where net_bill_amount is the
proportional share of the net (post-discount) invoice total that has been paid.
On cancellation/refund the corresponding ledger entries are marked CANCELLED.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import TenantContext, log_audit_event
from app.models.billing import Invoice, InvoiceStatus
from app.models.doctor import DoctorProfile
from app.models.commission import (
    DoctorCommissionLedger,
    ReferralDoctor,
    CommissionServiceType,
    CommissionStatus,
)
from app.models.user import User, AuditAction


def _service_type_for_invoice(inv: Invoice) -> CommissionServiceType:
    bt = (inv.bill_type or "").lower()
    if "lab" in bt or "diagnostic" in bt:
        return CommissionServiceType.LAB_TEST
    if "nurse" in bt or "procedure" in bt or "emergency" in bt:
        return CommissionServiceType.PROCEDURE
    return CommissionServiceType.CONSULTATION


async def _resolve_referral(
    db: AsyncSession, inv: Invoice
) -> Optional[Dict[str, Any]]:
    """Returns {doctor_id, referral_doctor_id, percent} for the invoice's referrer."""
    if inv.referred_by_doctor_id:
        doc = (
            await db.execute(
                select(DoctorProfile).where(DoctorProfile.id == inv.referred_by_doctor_id)
            )
        ).scalar_one_or_none()
        if doc:
            st = _service_type_for_invoice(inv)
            pct = (
                doc.lab_commission_percent
                if st == CommissionServiceType.LAB_TEST
                else doc.consultation_commission_percent
            )
            return {
                "doctor_id": doc.id,
                "referral_doctor_id": None,
                "percent": float(pct or 0.0),
            }
    if inv.referred_by_referral_doctor_id:
        rd = (
            await db.execute(
                select(ReferralDoctor).where(
                    ReferralDoctor.id == inv.referred_by_referral_doctor_id
                )
            )
        ).scalar_one_or_none()
        if rd:
            return {
                "doctor_id": None,
                "referral_doctor_id": rd.id,
                "percent": float(rd.default_lab_commission_percent or 0.0),
            }
    return None


async def accrue_commission_for_invoice(
    db: AsyncSession, inv: Invoice, clinic_id: uuid.UUID
) -> Optional[DoctorCommissionLedger]:
    """Creates/updates the proportional commission ledger entry for an invoice.

    Must be called after paid_amount / net_total_amount are up to date.
    """
    referral = await _resolve_referral(db, inv)
    if not referral or referral["percent"] <= 0:
        return None

    net_total = float(inv.net_total_amount or inv.total_amount or 0.0)
    paid = float(inv.paid_amount or 0.0)
    if net_total <= 0 or paid <= 0:
        return None

    # Proportional net bill amount actually paid
    ratio = min(1.0, paid / net_total)
    net_bill_amount = round(net_total * ratio, 2)
    commission_amount = round(net_bill_amount * referral["percent"] / 100.0, 2)
    st = _service_type_for_invoice(inv)

    stmt = select(DoctorCommissionLedger).where(
        DoctorCommissionLedger.invoice_id == inv.id,
        DoctorCommissionLedger.clinic_id == clinic_id,
    )
    entry = (await db.execute(stmt)).scalar_one_or_none()
    if entry is None:
        entry = DoctorCommissionLedger(
            clinic_id=clinic_id,
            doctor_id=referral["doctor_id"],
            referral_doctor_id=referral["referral_doctor_id"],
            invoice_id=inv.id,
            patient_id=inv.patient_id,
            service_type=st,
            gross_amount=float(inv.total_amount or 0.0),
            net_bill_amount=net_bill_amount,
            commission_percent=referral["percent"],
            commission_amount=commission_amount,
            status=CommissionStatus.ACCRUED,
        )
        db.add(entry)
    else:
        entry.net_bill_amount = net_bill_amount
        entry.commission_percent = referral["percent"]
        entry.commission_amount = commission_amount
        entry.gross_amount = float(inv.total_amount or 0.0)
        if entry.status == CommissionStatus.CANCELLED:
            entry.status = CommissionStatus.ACCRUED
    return entry


async def cancel_commission_for_invoice(
    db: AsyncSession, invoice_id: uuid.UUID, clinic_id: uuid.UUID
) -> int:
    """Marks all ledger entries for an invoice as CANCELLED. Returns count affected."""
    stmt = select(DoctorCommissionLedger).where(
        DoctorCommissionLedger.invoice_id == invoice_id,
        DoctorCommissionLedger.clinic_id == clinic_id,
        DoctorCommissionLedger.status != CommissionStatus.CANCELLED,
    )
    entries = (await db.execute(stmt)).scalars().all()
    for e in entries:
        e.status = CommissionStatus.CANCELLED
        e.notes = (e.notes or "") + " [Reversed: invoice cancelled/refunded]"
    return len(entries)


async def build_summary(
    db: AsyncSession,
    tenant: TenantContext,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    doctor_id: Optional[uuid.UUID] = None,
    referral_doctor_id: Optional[uuid.UUID] = None,
) -> List[Dict[str, Any]]:
    """Returns per-doctor commission summary with totals and payable balance."""
    stmt = (
        select(DoctorCommissionLedger)
        .where(DoctorCommissionLedger.clinic_id == tenant.clinic_id)
    )
    if date_from:
        stmt = stmt.where(DoctorCommissionLedger.created_at >= date_from)
    if date_to:
        stmt = stmt.where(DoctorCommissionLedger.created_at <= date_to)
    if doctor_id:
        stmt = stmt.where(DoctorCommissionLedger.doctor_id == doctor_id)
    if referral_doctor_id:
        stmt = stmt.where(DoctorCommissionLedger.referral_doctor_id == referral_doctor_id)

    rows = (await db.execute(stmt)).scalars().all()

    # Group by doctor / referral doctor
    groups: Dict[str, Dict[str, Any]] = {}
    for e in rows:
        key = (
            f"doc:{e.doctor_id}"
            if e.doctor_id
            else (f"ref:{e.referral_doctor_id}" if e.referral_doctor_id else "unknown")
        )
        g = groups.setdefault(
            key,
            {
                "doctor_id": e.doctor_id,
                "referral_doctor_id": e.referral_doctor_id,
                "name": None,
                "total_referred_bills": 0,
                "total_test_revenue": 0.0,
                "total_commission": 0.0,
                "paid_commission": 0.0,
                "payable_balance": 0.0,
            },
        )
        if e.status == CommissionStatus.CANCELLED:
            continue
        g["total_referred_bills"] += 1
        g["total_test_revenue"] += float(e.net_bill_amount or 0.0)
        g["total_commission"] += float(e.commission_amount or 0.0)
        if e.status == CommissionStatus.PAID:
            g["paid_commission"] += float(e.commission_amount or 0.0)
        else:
            g["payable_balance"] += float(e.commission_amount or 0.0)

    # Resolve names
    for key, g in groups.items():
        if g["doctor_id"]:
            doc = (
                await db.execute(
                    select(DoctorProfile, User)
                    .join(User, DoctorProfile.user_id == User.id)
                    .where(DoctorProfile.id == g["doctor_id"])
                )
            ).first()
            if doc:
                dp, u = doc
                g["name"] = f"Dr. {u.first_name} {u.last_name}".strip()
        elif g["referral_doctor_id"]:
            rd = (
                await db.execute(
                    select(ReferralDoctor).where(
                        ReferralDoctor.id == g["referral_doctor_id"]
                    )
                )
            ).scalar_one_or_none()
            if rd:
                g["name"] = rd.name
        g["total_test_revenue"] = round(g["total_test_revenue"], 2)
        g["total_commission"] = round(g["total_commission"], 2)
        g["paid_commission"] = round(g["paid_commission"], 2)
        g["payable_balance"] = round(g["payable_balance"], 2)

    return list(groups.values())


async def settle_commissions(
    db: AsyncSession,
    tenant: TenantContext,
    current_user: User,
    doctor_id: Optional[uuid.UUID],
    referral_doctor_id: Optional[uuid.UUID],
    notes: Optional[str],
) -> Dict[str, Any]:
    """Marks accrued commissions as PAID for a doctor/referral and returns a voucher payload."""
    stmt = select(DoctorCommissionLedger).where(
        DoctorCommissionLedger.clinic_id == tenant.clinic_id,
        DoctorCommissionLedger.status == CommissionStatus.ACCRUED,
    )
    if doctor_id:
        stmt = stmt.where(DoctorCommissionLedger.doctor_id == doctor_id)
    if referral_doctor_id:
        stmt = stmt.where(DoctorCommissionLedger.referral_doctor_id == referral_doctor_id)
    entries = (await db.execute(stmt)).scalars().all()
    if not entries:
        return {"settled": 0, "total_amount": 0.0, "entries": []}

    now = datetime.now(timezone.utc)
    total = 0.0
    for e in entries:
        e.status = CommissionStatus.PAID
        e.settled_at = now
        e.settled_by = current_user.id
        if notes:
            e.notes = (e.notes or "") + f" [Settlement: {notes}]"
        total += float(e.commission_amount or 0.0)

    await log_audit_event(
        db=db,
        action=AuditAction.UPDATE,
        resource_type="DoctorCommissionLedger",
        resource_id=str(doctor_id or referral_doctor_id or "bulk"),
        clinic_id=tenant.clinic_id,
        user_id=current_user.id,
        user=current_user,
        action_title="Commission Settlement",
        details=f"Settled {len(entries)} commission entries totalling ৳{total:,.2f}",
    )
    await db.commit()
    return {
        "settled": len(entries),
        "total_amount": round(total, 2),
        "settled_at": now.isoformat(),
        "settled_by": f"{current_user.first_name} {current_user.last_name}".strip(),
        "entries": [str(e.id) for e in entries],
    }