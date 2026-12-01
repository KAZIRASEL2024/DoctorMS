"""Daily cash closing & shift handover (cash drawer reconciliation) service."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone, timedelta
from typing import Any, Dict, List, Optional

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import TenantContext, log_audit_event
from app.models.billing import (
    PaymentTransaction,
    PaymentMode,
    Invoice,
    InvoiceStatus,
    CashShiftClosing,
    ShiftName,
    ShiftClosingStatus,
)
from app.models.user import User, AuditAction, ClinicRole, SystemRole


def _classify_mode(mode: Optional[PaymentMode]) -> str:
    if mode in (PaymentMode.CREDIT_CARD, PaymentMode.DEBIT_CARD):
        return "card"
    if mode == PaymentMode.MOBILE_BANKING:
        return "bkash"
    if mode == PaymentMode.BANK_TRANSFER:
        return "bank"
    return "cash"  # CASH, INSURANCE, OTHER default to cash drawer


def _shift_bounds(shift_name: str, reference: Optional[datetime] = None):
    ref = reference or datetime.now(timezone.utc)
    day = ref.replace(hour=0, minute=0, second=0, microsecond=0)
    sn = (shift_name or "FULL_DAY").upper()
    if sn == "MORNING":
        return day, day + timedelta(hours=12)
    if sn == "EVENING":
        return day + timedelta(hours=12), day + timedelta(hours=24)
    if sn == "NIGHT":
        return day, day + timedelta(hours=24)
    return day, day + timedelta(hours=24)


async def build_shift_preview(
    db: AsyncSession,
    tenant: TenantContext,
    current_user: User,
    shift_name: str = "FULL_DAY",
    date_str: Optional[str] = None,
) -> Dict[str, Any]:
    """Aggregates collections since last closed shift (or selected date/shift)."""
    # Determine window start: since last closed shift for this staff, else shift bounds.
    start_at: Optional[datetime] = None
    end_at: Optional[datetime] = None
    if date_str:
        try:
            base = datetime.fromisoformat(date_str).replace(tzinfo=timezone.utc)
        except Exception:
            base = datetime.now(timezone.utc)
        start_at, end_at = _shift_bounds(shift_name, base)
    else:
        last = (
            await db.execute(
                select(CashShiftClosing)
                .where(
                    CashShiftClosing.clinic_id == tenant.clinic_id,
                    CashShiftClosing.staff_user_id == current_user.id,
                )
                .order_by(CashShiftClosing.created_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        if last and last.shift_end_at:
            start_at = last.shift_end_at
        else:
            start_at, _ = _shift_bounds(shift_name)
        end_at = datetime.now(timezone.utc)

    # Scope: admins see whole clinic; staff see only their own collections.
    is_admin = (
        getattr(current_user, "system_role", None) == SystemRole.SUPER_ADMIN
        or any(
            getattr(m, "clinic_id", None) == tenant.clinic_id
            and m.role == ClinicRole.CLINIC_ADMIN
            for m in (getattr(current_user, "clinic_memberships", []) or [])
        )
    )

    stmt = select(PaymentTransaction).where(
        PaymentTransaction.clinic_id == tenant.clinic_id,
        PaymentTransaction.payment_date >= start_at,
        PaymentTransaction.payment_date <= end_at,
    )
    if not is_admin:
        stmt = stmt.where(PaymentTransaction.received_by_id == current_user.id)
    rows = (await db.execute(stmt)).scalars().all()

    expected = {"cash": 0.0, "bkash": 0.0, "card": 0.0, "bank": 0.0}
    for r in rows:
        expected[_classify_mode(r.payment_mode)] += float(r.amount or 0.0)

    # Cash refunds in window (deducted from expected cash)
    refund_stmt = select(Invoice).where(
        Invoice.clinic_id == tenant.clinic_id,
        Invoice.refunded_at.isnot(None),
        Invoice.refunded_at >= start_at,
        Invoice.refunded_at <= end_at,
        Invoice.refund_amount > 0,
    )
    if not is_admin:
        refund_stmt = refund_stmt.where(Invoice.refunded_by == current_user.id)
    refunds = (await db.execute(refund_stmt)).scalars().all()
    cash_refunds = sum(
        float(i.refund_amount or 0.0)
        for i in refunds
        if (i.refund_method or "").upper() in ("CASH", "")
    )

    expected["cash"] = round(expected["cash"] - cash_refunds, 2)
    net_expected = round(sum(expected.values()), 2)

    return {
        "shift_name": shift_name,
        "window_start": start_at.isoformat() if start_at else None,
        "window_end": end_at.isoformat() if end_at else None,
        "scope": "clinic" if is_admin else "staff",
        "expected_cash_amount": round(expected["cash"], 2),
        "expected_bkash_amount": round(expected["bkash"], 2),
        "expected_card_amount": round(expected["card"], 2),
        "expected_bank_amount": round(expected["bank"], 2),
        "total_refunds_deducted": round(cash_refunds, 2),
        "net_expected_total": net_expected,
        "transactions_count": len(rows),
    }


async def close_shift(
    db: AsyncSession,
    tenant: TenantContext,
    current_user: User,
    payload,
) -> Dict[str, Any]:
    """Saves an immutable shift closing record and returns a handover summary."""
    preview = await build_shift_preview(
        db, tenant, current_user, payload.shift_name
    )

    declared_total = round(
        float(payload.declared_cash_amount)
        + float(payload.declared_bkash_amount)
        + float(payload.declared_card_amount),
        2,
    )
    expected_total = float(preview["net_expected_total"])
    variance = round(declared_total - expected_total, 2)

    try:
        shift_enum = ShiftName((payload.shift_name or "FULL_DAY").upper())
    except Exception:
        shift_enum = ShiftName.FULL_DAY

    status = (
        ShiftClosingStatus.DISCREPANCY_FLAGGED
        if abs(variance) >= 1.0
        else ShiftClosingStatus.SUBMITTED
    )

    closing = CashShiftClosing(
        clinic_id=tenant.clinic_id,
        staff_user_id=current_user.id,
        shift_name=shift_enum,
        shift_start_at=datetime.fromisoformat(preview["window_start"]) if preview["window_start"] else None,
        shift_end_at=datetime.now(timezone.utc),
        opening_cash_float=round(float(payload.opening_cash_float), 2),
        expected_cash_amount=float(preview["expected_cash_amount"]),
        expected_bkash_amount=float(preview["expected_bkash_amount"]),
        expected_card_amount=float(preview["expected_card_amount"]),
        expected_bank_amount=float(preview["expected_bank_amount"]),
        total_refunds_deducted=float(preview["total_refunds_deducted"]),
        declared_cash_amount=round(float(payload.declared_cash_amount), 2),
        declared_bkash_amount=round(float(payload.declared_bkash_amount), 2),
        declared_card_amount=round(float(payload.declared_card_amount), 2),
        variance_amount=variance,
        notes=(payload.notes or "").strip() or None,
        status=status,
    )
    db.add(closing)

    await log_audit_event(
        db=db,
        action=AuditAction.CREATE,
        resource_type="CashShiftClosing",
        resource_id=str(closing.id),
        clinic_id=tenant.clinic_id,
        user_id=current_user.id,
        user=current_user,
        action_title="Shift Closing Submitted",
        details=f"{shift_enum.value} shift closed. Expected ৳{expected_total:,.2f}, declared ৳{declared_total:,.2f}, variance ৳{variance:,.2f}",
    )
    await db.commit()
    await db.refresh(closing)

    return {
        "id": str(closing.id),
        "shift_name": shift_enum.value,
        "expected_total": expected_total,
        "declared_total": declared_total,
        "variance_amount": variance,
        "status": status.value,
        "breakdown": {
            "cash": float(preview["expected_cash_amount"]),
            "bkash": float(preview["expected_bkash_amount"]),
            "card": float(preview["expected_card_amount"]),
            "bank": float(preview["expected_bank_amount"]),
            "refunds_deducted": float(preview["total_refunds_deducted"]),
        },
        "declared": {
            "cash": float(payload.declared_cash_amount),
            "bkash": float(payload.declared_bkash_amount),
            "card": float(payload.declared_card_amount),
        },
        "closed_at": closing.created_at.isoformat() if closing.created_at else None,
        "closed_by": f"{current_user.first_name} {current_user.last_name}".strip(),
    }


async def list_closings(db: AsyncSession, tenant: TenantContext) -> List[Dict[str, Any]]:
    stmt = (
        select(CashShiftClosing)
        .where(CashShiftClosing.clinic_id == tenant.clinic_id)
        .order_by(CashShiftClosing.created_at.desc())
        .limit(200)
    )
    rows = (await db.execute(stmt)).scalars().all()
    out = []
    for c in rows:
        staff = c.staff.first_name + " " + c.staff.last_name if c.staff else "Unknown"
        verifier = None
        if c.verifier:
            verifier = f"{c.verifier.first_name} {c.verifier.last_name}".strip()
        out.append(
            {
                "id": str(c.id),
                "staff_user_id": str(c.staff_user_id),
                "staff_name": staff.strip(),
                "shift_name": c.shift_name.value if hasattr(c.shift_name, "value") else str(c.shift_name),
                "expected_total": round(
                    float(c.expected_cash_amount) + float(c.expected_bkash_amount)
                    + float(c.expected_card_amount) + float(c.expected_bank_amount), 2
                ),
                "declared_total": round(
                    float(c.declared_cash_amount) + float(c.declared_bkash_amount)
                    + float(c.declared_card_amount), 2
                ),
                "variance_amount": float(c.variance_amount or 0.0),
                "status": c.status.value if hasattr(c.status, "value") else str(c.status),
                "notes": c.notes,
                "verified_by": verifier,
                "verified_at": c.verified_at.isoformat() if c.verified_at else None,
                "created_at": c.created_at.isoformat() if c.created_at else None,
            }
        )
    return out


async def verify_closing(
    db: AsyncSession,
    tenant: TenantContext,
    current_user: User,
    closing_id: uuid.UUID,
    payload,
) -> Dict[str, Any]:
    stmt = select(CashShiftClosing).where(
        CashShiftClosing.id == closing_id,
        CashShiftClosing.clinic_id == tenant.clinic_id,
    )
    closing = (await db.execute(stmt)).scalar_one_or_none()
    if not closing:
        from fastapi import HTTPException, status as http_status
        raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Shift closing not found")

    try:
        new_status = ShiftClosingStatus((payload.status or "VERIFIED").upper())
    except Exception:
        new_status = ShiftClosingStatus.VERIFIED
    closing.status = new_status
    closing.verified_by = current_user.id
    closing.verified_at = datetime.now(timezone.utc)
    if payload.notes:
        closing.notes = (closing.notes or "") + f" [Verify: {payload.notes}]"

    await log_audit_event(
        db=db,
        action=AuditAction.UPDATE,
        resource_type="CashShiftClosing",
        resource_id=str(closing.id),
        clinic_id=tenant.clinic_id,
        user_id=current_user.id,
        user=current_user,
        action_title="Shift Closing Verified",
        details=f"Shift closing {closing.id} marked {new_status.value} by {current_user.first_name} {current_user.last_name}",
    )
    await db.commit()
    return {"id": str(closing.id), "status": new_status.value}