"""Public contact/complaint/suggestion portal + admin grievance inbox endpoints."""
import re
import uuid
from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.core.deps import require_roles, get_current_user, TenantContext, log_audit_event
from app.models.user import User, ClinicRole, SystemRole, AuditAction
from app.models.contact import ContactInquiry, ContactCategory, ContactStatus
from app.services.chatbot_service import get_clinic_context

public_router = APIRouter(prefix="/public", tags=["Public Contact & Grievance Desk"])
admin_router = APIRouter(prefix="/admin/contact-inquiries", tags=["Admin Inquiries & Complaints"])

_PHONE_RE = re.compile(r"^01\d{9}$")
_VALID_CATEGORIES = {c.value for c in ContactCategory}


class ContactSubmitRequest(BaseModel):
    category: str = Field(default="GENERAL_INQUIRY")
    full_name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=11, max_length=11)
    email: Optional[str] = Field(default=None, max_length=200)
    department_name: Optional[str] = Field(default=None, max_length=120)
    subject: str = Field(..., min_length=3, max_length=200)
    message: str = Field(..., min_length=10, max_length=5000)

    @field_validator("full_name")
    @classmethod
    def _v_name(cls, v):
        v = v.strip()
        if len(re.sub(r"\s", "", v)) < 2:
            raise ValueError("Full name must be at least 2 non-whitespace characters")
        return v

    @field_validator("phone")
    @classmethod
    def _v_phone(cls, v):
        v = re.sub(r"\s", "", v.strip())
        if not _PHONE_RE.match(v):
            raise ValueError("Phone must be exactly 11 digits and start with 01 (e.g., 01712345678)")
        return v

    @field_validator("category")
    @classmethod
    def _v_category(cls, v):
        val = (v or "GENERAL_INQUIRY").upper()
        if val not in _VALID_CATEGORIES:
            raise ValueError("Invalid category")
        return val

    @field_validator("subject")
    @classmethod
    def _v_subject(cls, v):
        if len(v.strip()) < 3:
            raise ValueError("Subject must be at least 3 characters")
        return v.strip()

    @field_validator("message")
    @classmethod
    def _v_message(cls, v):
        if len(v.strip()) < 10:
            raise ValueError("Message must be at least 10 characters")
        return v.strip()


class ContactUpdateRequest(BaseModel):
    status: Optional[str] = None
    admin_notes: Optional[str] = None

    @field_validator("status")
    @classmethod
    def _v_status(cls, v):
        if v is None:
            return v
        val = v.upper()
        if val not in {s.value for s in ContactStatus}:
            raise ValueError("Invalid status")
        return val


async def _next_ticket_code(db: AsyncSession, clinic_id: uuid.UUID) -> str:
    year = date.today().year
    prefix = f"TKT-{year}-"
    count = (
        await db.execute(
            select(func.count(ContactInquiry.id)).where(
                ContactInquiry.clinic_id == clinic_id,
                ContactInquiry.ticket_code.like(f"{prefix}%"),
            )
        )
    ).scalar_one()
    return f"{prefix}{(count or 0) + 1:04d}"


@public_router.post("/contact", status_code=status.HTTP_201_CREATED)
async def submit_contact(payload: ContactSubmitRequest, db: AsyncSession = Depends(get_db)):
    """Public (no login) submission of a general inquiry, suggestion, complaint, or billing support."""
    clinic = await get_clinic_context(db)
    if not clinic:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Hospital is not configured yet")

    ticket_code = await _next_ticket_code(db, clinic.id)
    inquiry = ContactInquiry(
        clinic_id=clinic.id,
        ticket_code=ticket_code,
        category=ContactCategory(payload.category),
        full_name=payload.full_name,
        phone=payload.phone,
        email=(payload.email or "").strip() or None,
        department_name=(payload.department_name or "").strip() or None,
        subject=payload.subject,
        message=payload.message,
        status=ContactStatus.NEW,
    )
    db.add(inquiry)
    await db.commit()
    await db.refresh(inquiry)

    return {
        "ticket_code": inquiry.ticket_code,
        "category": inquiry.category.value,
        "status": inquiry.status.value,
        "created_at": inquiry.created_at.isoformat() if inquiry.created_at else None,
    }


def _serialize(inq: ContactInquiry) -> dict:
    return {
        "id": str(inq.id),
        "ticket_code": inq.ticket_code,
        "category": inq.category.value if hasattr(inq.category, "value") else str(inq.category),
        "full_name": inq.full_name,
        "phone": inq.phone,
        "email": inq.email,
        "department_name": inq.department_name,
        "subject": inq.subject,
        "message": inq.message,
        "status": inq.status.value if hasattr(inq.status, "value") else str(inq.status),
        "admin_notes": inq.admin_notes,
        "created_at": inq.created_at.isoformat() if inq.created_at else None,
        "updated_at": inq.updated_at.isoformat() if inq.updated_at else None,
    }


@admin_router.get("")
async def list_inquiries(
    category: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    tenant: TenantContext = Depends(require_roles([ClinicRole.CLINIC_ADMIN, SystemRole.SUPER_ADMIN])),
    db: AsyncSession = Depends(get_db),
) -> List[dict]:
    """Lists contact inquiries/complaints for the clinic, optionally filtered by category/status."""
    stmt = select(ContactInquiry).where(ContactInquiry.clinic_id == tenant.clinic_id)
    if category:
        try:
            stmt = stmt.where(ContactInquiry.category == ContactCategory(category.upper()))
        except Exception:
            pass
    if status_filter:
        try:
            stmt = stmt.where(ContactInquiry.status == ContactStatus(status_filter.upper()))
        except Exception:
            pass
    stmt = stmt.order_by(ContactInquiry.created_at.desc()).limit(500)
    rows = (await db.execute(stmt)).scalars().all()
    return [_serialize(r) for r in rows]


@admin_router.patch("/{inquiry_id}")
async def update_inquiry(
    inquiry_id: uuid.UUID,
    payload: ContactUpdateRequest,
    current_user: User = Depends(get_current_user),
    tenant: TenantContext = Depends(require_roles([ClinicRole.CLINIC_ADMIN, SystemRole.SUPER_ADMIN])),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Updates an inquiry's status (NEW -> IN_REVIEW -> RESOLVED) and/or resolution notes."""
    stmt = select(ContactInquiry).where(
        ContactInquiry.id == inquiry_id,
        ContactInquiry.clinic_id == tenant.clinic_id,
    )
    inq = (await db.execute(stmt)).scalar_one_or_none()
    if not inq:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Inquiry not found")

    if payload.status is not None:
        inq.status = ContactStatus(payload.status)
    if payload.admin_notes is not None:
        inq.admin_notes = payload.admin_notes.strip() or None

    await log_audit_event(
        db=db,
        action=AuditAction.UPDATE,
        resource_type="ContactInquiry",
        resource_id=str(inq.id),
        clinic_id=tenant.clinic_id,
        user_id=current_user.id,
        user=current_user,
        action_title="Contact Inquiry Updated",
        details=f"{inq.ticket_code} marked {inq.status.value}",
    )
    await db.commit()
    await db.refresh(inq)
    return _serialize(inq)