"""Public home sample collection requests + lab/admin management endpoints."""
import json
import logging
import re
import uuid
from datetime import date, datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.core.deps import require_roles, get_current_user, TenantContext, log_audit_event
from app.models.user import User, ClinicRole, SystemRole, AuditAction
from app.models.sample import HomeSampleRequest, SampleRequestStatus
from app.services.chatbot_service import get_clinic_context

public_router = APIRouter(prefix="/public", tags=["Public Home Sample Collection"])
lab_router = APIRouter(prefix="/lab/sample-collections", tags=["Lab Home Sample Collection"])

_PHONE_RE = re.compile(r"^01\d{9}$")
_LAB_ROLES = [ClinicRole.LAB_ASSISTANT, ClinicRole.CLINIC_ADMIN, ClinicRole.RECEPTIONIST, SystemRole.SUPER_ADMIN]

logger = logging.getLogger(__name__)

# Flat home collection charge (BDT) added to every booking's lab total.
_HOME_COLLECTION_FEE = 200.0


class SelectedTest(BaseModel):
    test_id: str = Field(..., min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=200)
    price: float = Field(..., ge=0, le=1_000_000)


class SampleCollectionRequest(BaseModel):
    patient_name: str = Field(..., min_length=2, max_length=120)
    mobile: str = Field(..., min_length=11, max_length=11)
    address: str = Field(..., min_length=1, max_length=300)
    city: str = Field(..., min_length=1, max_length=120)
    branch: str = Field(..., min_length=1, max_length=150)
    pickup_date: str = Field(..., min_length=1, max_length=10)
    pickup_time: str = Field(..., min_length=2, max_length=50)
    requested_tests: Optional[str] = Field(default=None, max_length=2000)
    selected_tests: Optional[List[SelectedTest]] = Field(default=None)
    notes: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("patient_name")
    @classmethod
    def _v_name(cls, v):
        v = v.strip()
        if len(re.sub(r"\s", "", v)) < 2:
            raise ValueError("Patient name must be at least 2 non-whitespace characters")
        return v

    @field_validator("mobile")
    @classmethod
    def _v_mobile(cls, v):
        v = re.sub(r"\s", "", v.strip())
        if not _PHONE_RE.match(v):
            raise ValueError("Mobile must be exactly 11 digits and start with 01 (e.g., 01712345678)")
        return v

    @field_validator("address", "city", "branch", "pickup_date", "pickup_time")
    @classmethod
    def _v_required(cls, v):
        if not v or not v.strip():
            raise ValueError("This field is required")
        return v.strip()


class SampleStatusUpdate(BaseModel):
    status: Optional[str] = None
    assigned_to: Optional[str] = Field(default=None, max_length=120)
    selected_tests: Optional[List[SelectedTest]] = None
    notes: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("status")
    @classmethod
    def _v_status(cls, v):
        if v is None:
            return v
        val = (v or "").upper()
        if val not in {s.value for s in SampleRequestStatus}:
            raise ValueError("Invalid status")
        return val


def _calc_totals(selected: Optional[List[SelectedTest]]):
    """Returns (fee, total) from the selected tests list."""
    fee = _HOME_COLLECTION_FEE
    labs = sum(t.price for t in selected) if selected else 0.0
    return round(fee, 2), round(fee + labs, 2)


def _parse_tests(raw: Optional[str]) -> List[dict]:
    if not raw:
        return []
    try:
        data = json.loads(raw)
        return data if isinstance(data, list) else []
    except Exception:
        return []


async def _next_request_code(db: AsyncSession, clinic_id: uuid.UUID) -> str:
    year = date.today().year
    prefix = f"HSC-{year}-"
    count = (
        await db.execute(
            select(func.count(HomeSampleRequest.id)).where(
                HomeSampleRequest.clinic_id == clinic_id,
                HomeSampleRequest.request_code.like(f"{prefix}%"),
            )
        )
    ).scalar_one()
    return f"{prefix}{(count or 0) + 1:04d}"


@public_router.post("/sample-collection", status_code=status.HTTP_201_CREATED)
async def submit_sample_collection(payload: SampleCollectionRequest, db: AsyncSession = Depends(get_db)):
    """Public (no login) home sample collection booking."""
    clinic = await get_clinic_context(db)
    if not clinic:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Hospital is not configured yet")

    request_code = await _next_request_code(db, clinic.id)
    fee, total = _calc_totals(payload.selected_tests)
    selected_json = json.dumps([t.model_dump() for t in payload.selected_tests]) if payload.selected_tests else None

    req = HomeSampleRequest(
        clinic_id=clinic.id,
        request_code=request_code,
        patient_name=payload.patient_name,
        mobile=payload.mobile,
        address=payload.address,
        city=payload.city,
        branch=payload.branch,
        pickup_date=payload.pickup_date,
        pickup_time=payload.pickup_time,
        requested_tests=(payload.requested_tests or "").strip() or None,
        selected_tests=selected_json,
        home_collection_fee=fee,
        estimated_total=total,
        notes=(payload.notes or "").strip() or None,
        status=SampleRequestStatus.PENDING,
    )
    db.add(req)
    try:
        await db.commit()
        await db.refresh(req)
    except Exception as exc:  # noqa: BLE001
        await db.rollback()
        logger.exception("Failed to create home sample request %s", request_code)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Could not save sample collection request: {exc}",
        ) from exc

    return {
        "request_code": req.request_code,
        "pickup_date": req.pickup_date,
        "pickup_time": req.pickup_time,
        "status": req.status.value,
        "estimated_total": float(req.estimated_total or 0),
        "created_at": req.created_at.isoformat() if req.created_at else None,
    }


def _serialize(r: HomeSampleRequest) -> dict:
    return {
        "id": str(r.id),
        "request_code": r.request_code,
        "patient_name": r.patient_name,
        "mobile": r.mobile,
        "address": r.address,
        "city": r.city,
        "branch": r.branch,
        "pickup_date": r.pickup_date,
        "pickup_time": r.pickup_time,
        "requested_tests": r.requested_tests,
        "selected_tests": _parse_tests(r.selected_tests),
        "home_collection_fee": float(r.home_collection_fee or 0),
        "estimated_total": float(r.estimated_total or 0),
        "assigned_to": r.assigned_to,
        "notes": r.notes,
        "status": r.status.value if hasattr(r.status, "value") else str(r.status),
        "whatsapp_sent_at": r.whatsapp_sent_at.isoformat() if r.whatsapp_sent_at else None,
        "created_at": r.created_at.isoformat() if r.created_at else None,
        "updated_at": r.updated_at.isoformat() if r.updated_at else None,
    }


@lab_router.get("")
async def list_sample_collections(
    status_filter: Optional[str] = Query(None, alias="status"),
    tenant: TenantContext = Depends(require_roles(_LAB_ROLES)),
    db: AsyncSession = Depends(get_db),
) -> List[dict]:
    """Lists home sample requests for the clinic, optionally filtered by status."""
    stmt = select(HomeSampleRequest).where(HomeSampleRequest.clinic_id == tenant.clinic_id)
    if status_filter:
        try:
            stmt = stmt.where(HomeSampleRequest.status == SampleRequestStatus(status_filter.upper()))
        except Exception:
            pass
    stmt = stmt.order_by(HomeSampleRequest.created_at.desc()).limit(500)
    rows = (await db.execute(stmt)).scalars().all()
    return [_serialize(r) for r in rows]


@lab_router.patch("/{request_id}")
async def update_sample_collection(
    request_id: uuid.UUID,
    payload: SampleStatusUpdate,
    current_user: User = Depends(get_current_user),
    tenant: TenantContext = Depends(require_roles(_LAB_ROLES)),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Updates a home sample request: status, assigned collector, and/or sample-wise tests."""
    stmt = select(HomeSampleRequest).where(
        HomeSampleRequest.id == request_id,
        HomeSampleRequest.clinic_id == tenant.clinic_id,
    )
    req = (await db.execute(stmt)).scalar_one_or_none()
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sample request not found")

    if payload.selected_tests is not None:
        req.selected_tests = json.dumps([t.model_dump() for t in payload.selected_tests]) if payload.selected_tests else None
        fee, total = _calc_totals(payload.selected_tests)
        req.home_collection_fee = fee
        req.estimated_total = total

    if payload.assigned_to is not None:
        req.assigned_to = payload.assigned_to.strip() or None
    if payload.notes is not None:
        req.notes = payload.notes.strip() or None

    if payload.status:
        req.status = SampleRequestStatus(payload.status)
        if req.status == SampleRequestStatus.CONFIRMED and req.whatsapp_sent_at is None:
            req.whatsapp_sent_at = datetime.now(timezone.utc)

    await log_audit_event(
        db=db,
        action=AuditAction.UPDATE,
        resource_type="HomeSampleRequest",
        resource_id=str(req.id),
        clinic_id=tenant.clinic_id,
        user_id=current_user.id,
        user=current_user,
        action_title="Home Sample Request Updated",
        details=f"{req.request_code} marked {req.status.value}",
    )
    await db.commit()
    await db.refresh(req)
    return _serialize(req)