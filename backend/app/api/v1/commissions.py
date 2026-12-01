"""Doctor Commission & Referral (PC) API endpoints."""
import uuid
from datetime import datetime, timezone, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.core.deps import get_current_user, require_roles, TenantContext
from app.models.user import User, ClinicRole, SystemRole
from app.services import commission_service

router = APIRouter(prefix="/commissions", tags=["Doctor Commissions & Referrals"])

_STAFF_ROLES = [
    ClinicRole.CLINIC_ADMIN,
    ClinicRole.ACCOUNTANT,
    SystemRole.ACCOUNTANT,
    SystemRole.SUPER_ADMIN,
]


class SettleRequest(BaseModel):
    doctor_id: Optional[uuid.UUID] = None
    referral_doctor_id: Optional[uuid.UUID] = None
    notes: Optional[str] = None


class ReferralDoctorCreate(BaseModel):
    name: str = Field(..., min_length=2)
    degree: Optional[str] = None
    phone: Optional[str] = None
    clinic_hospital_name: Optional[str] = None
    default_lab_commission_percent: float = Field(default=0.0, ge=0.0, le=100.0)


def _parse_range(period: Optional[str], date_from: Optional[str], date_to: Optional[str]):
    now = datetime.now(timezone.utc)
    if date_from:
        df = datetime.fromisoformat(date_from)
    elif period == "today":
        df = now.replace(hour=0, minute=0, second=0, microsecond=0)
    elif period == "month":
        df = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    else:
        df = None
    dt = datetime.fromisoformat(date_to) if date_to else None
    return df, dt


@router.get("/summary")
async def commissions_summary(
    period: Optional[str] = Query(None, description="today | month | custom"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    doctor_id: Optional[uuid.UUID] = Query(None),
    referral_doctor_id: Optional[uuid.UUID] = Query(None),
    tenant: TenantContext = Depends(require_roles(_STAFF_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    """Per-doctor commission summary: total referred bills, test revenue, commission earned, paid, payable."""
    df, dt = _parse_range(period, date_from, date_to)
    rows = await commission_service.build_summary(
        db, tenant, df, dt, doctor_id, referral_doctor_id
    )
    totals = {
        "total_referred_bills": sum(r["total_referred_bills"] for r in rows),
        "total_test_revenue": round(sum(r["total_test_revenue"] for r in rows), 2),
        "total_commission": round(sum(r["total_commission"] for r in rows), 2),
        "paid_commission": round(sum(r["paid_commission"] for r in rows), 2),
        "payable_balance": round(sum(r["payable_balance"] for r in rows), 2),
    }
    return {"period": period or "all", "date_from": df.isoformat() if df else None,
            "date_to": dt.isoformat() if dt else None, "totals": totals, "doctors": rows}


@router.post("/settle")
async def commissions_settle(
    payload: SettleRequest,
    current_user: User = Depends(get_current_user),
    tenant: TenantContext = Depends(require_roles(_STAFF_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    """Marks accrued commissions as PAID and returns a payout voucher payload."""
    if not payload.doctor_id and not payload.referral_doctor_id:
        from fastapi import HTTPException
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                            detail="Provide doctor_id or referral_doctor_id to settle.")
    return await commission_service.settle_commissions(
        db, tenant, current_user, payload.doctor_id, payload.referral_doctor_id, payload.notes
    )


@router.get("/referral-doctors")
async def list_referral_doctors(
    tenant: TenantContext = Depends(require_roles(_STAFF_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    from sqlalchemy import select
    from app.models.commission import ReferralDoctor
    res = await db.execute(
        select(ReferralDoctor)
        .where(ReferralDoctor.clinic_id == tenant.clinic_id, ReferralDoctor.is_active == True)
        .order_by(ReferralDoctor.name.asc())
    )
    return [
        {
            "id": str(r.id),
            "name": r.name,
            "degree": r.degree,
            "phone": r.phone,
            "clinic_hospital_name": r.clinic_hospital_name,
            "default_lab_commission_percent": float(r.default_lab_commission_percent or 0.0),
        }
        for r in res.scalars().all()
    ]


@router.post("/referral-doctors", status_code=status.HTTP_201_CREATED)
async def create_referral_doctor(
    payload: ReferralDoctorCreate,
    tenant: TenantContext = Depends(require_roles(_STAFF_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    from app.models.commission import ReferralDoctor
    rd = ReferralDoctor(
        clinic_id=tenant.clinic_id,
        name=payload.name.strip(),
        degree=payload.degree,
        phone=payload.phone,
        clinic_hospital_name=payload.clinic_hospital_name,
        default_lab_commission_percent=payload.default_lab_commission_percent,
    )
    db.add(rd)
    await db.commit()
    await db.refresh(rd)
    return {"id": str(rd.id), "name": rd.name}


@router.get("/ledger")
async def commission_ledger(
    doctor_id: Optional[uuid.UUID] = Query(None),
    referral_doctor_id: Optional[uuid.UUID] = Query(None),
    tenant: TenantContext = Depends(require_roles(_STAFF_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    from sqlalchemy import select
    from app.models.commission import DoctorCommissionLedger
    stmt = select(DoctorCommissionLedger).where(
        DoctorCommissionLedger.clinic_id == tenant.clinic_id
    )
    if doctor_id:
        stmt = stmt.where(DoctorCommissionLedger.doctor_id == doctor_id)
    if referral_doctor_id:
        stmt = stmt.where(DoctorCommissionLedger.referral_doctor_id == referral_doctor_id)
    res = await db.execute(stmt.order_by(DoctorCommissionLedger.created_at.desc()).limit(500))
    return [
        {
            "id": str(e.id),
            "invoice_id": str(e.invoice_id) if e.invoice_id else None,
            "doctor_id": str(e.doctor_id) if e.doctor_id else None,
            "referral_doctor_id": str(e.referral_doctor_id) if e.referral_doctor_id else None,
            "service_type": e.service_type.value if hasattr(e.service_type, "value") else str(e.service_type),
            "net_bill_amount": float(e.net_bill_amount or 0.0),
            "commission_percent": float(e.commission_percent or 0.0),
            "commission_amount": float(e.commission_amount or 0.0),
            "status": e.status.value if hasattr(e.status, "value") else str(e.status),
            "created_at": e.created_at.isoformat() if e.created_at else None,
            "settled_at": e.settled_at.isoformat() if e.settled_at else None,
        }
        for e in res.scalars().all()
    ]