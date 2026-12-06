"""Hospital Website Settings, Logo Upload, and Public CMS API Endpoints."""
import base64
import os
import re
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.api.v1.public import (
    get_cached_clinic,
    set_cached_clinic,
    invalidate_clinic_cache,
    invalidate_departments_cache,
)
from app.core.deps import get_current_user, get_current_tenant, require_roles, TenantContext, log_audit_event
from app.models.settings import WebsiteSettings
from app.models.tenant import Clinic
from app.models.user import ClinicRole, SystemRole, User, AuditAction
from app.schemas.settings import (
    WebsiteSettingsUpdate, WebsiteSettingsResponse, LogoUploadResponse
)
router = APIRouter(prefix="/settings", tags=["Website Settings & CMS"])

# Persist uploaded logos on disk (never as raw Base64 in the database) and serve
# them statically under /uploads/logos/<filename> via the mount in app/main.py.
_BACKEND_ROOT = os.path.dirname(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
)
LOGO_UPLOAD_DIR = os.path.join(_BACKEND_ROOT, "uploads", "logos")

_ALLOWED_LOGO_EXTENSIONS = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/webp": ".webp",
    "image/svg+xml": ".svg",
}


def _save_logo_to_disk(content: bytes, extension: str) -> str:
    """Writes logo bytes to /app/uploads/logos and returns a clean relative URL."""
    os.makedirs(LOGO_UPLOAD_DIR, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{extension}"
    file_path = os.path.join(LOGO_UPLOAD_DIR, filename)
    with open(file_path, "wb") as handle:
        handle.write(content)
    return f"/uploads/logos/{filename}"


async def get_or_create_settings(db: AsyncSession, clinic_id: Optional[uuid.UUID] = None) -> WebsiteSettings:
    """Helper to retrieve or initialize default website settings."""
    stmt = select(WebsiteSettings)
    if clinic_id:
        stmt = stmt.where(WebsiteSettings.clinic_id == clinic_id)
    else:
        stmt = stmt.limit(1)

    res = await db.execute(stmt)
    settings_obj = res.scalar_one_or_none()

    if not settings_obj:
        # Check if any clinic exists
        clinic_res = await db.execute(select(Clinic).limit(1))
        first_clinic = clinic_res.scalar_one_or_none()

        settings_obj = WebsiteSettings(
            clinic_id=first_clinic.id if first_clinic else None,
            hospital_name=first_clinic.name if first_clinic else "Metro Health Polyclinic & Hospital",
            tagline="Excellence in Compassionate Care & Advanced Medicine",
            emergency_hotline="+880 1711-001122",
            contact_email=first_clinic.email if first_clinic else "care@metrohealth.com",
            address=f"{first_clinic.address_line1}, {first_clinic.city}" if first_clinic else "100 Medical Plaza, Suite 400, Dhaka",
            hero_title="World-Class Healthcare, Close to You",
            hero_subtitle="Experience seamless medical appointments, digital prescriptions, and expert diagnostics from top certified specialists.",
            logo_url=None,
            theme_preset="signature-green",
            primary_color="#059669",
            button_color="#047857",
            tint_color="#ECFDF5",
            background_color="#FFFFFF",
            text_color="#0F172A",
        )
        db.add(settings_obj)
        await db.commit()
        await db.refresh(settings_obj)

    # Safe fallback if fields are missing or null on existing db rows
    if not getattr(settings_obj, "primary_color", None):
        settings_obj.primary_color = "#059669"
    if not getattr(settings_obj, "button_color", None):
        settings_obj.button_color = "#047857"
    if not getattr(settings_obj, "tint_color", None):
        settings_obj.tint_color = "#ECFDF5"
    if not getattr(settings_obj, "background_color", None):
        settings_obj.background_color = "#FFFFFF"
    if not getattr(settings_obj, "text_color", None):
        settings_obj.text_color = "#0F172A"
    if not getattr(settings_obj, "theme_preset", None):
        settings_obj.theme_preset = "signature-green"

    return settings_obj


@router.get("/public", response_model=WebsiteSettingsResponse)
async def get_public_website_settings(db: AsyncSession = Depends(get_db)):
    """
    Public Endpoint:
    Returns the hospital name, logo URL, emergency hotline, and hero text.
    No authentication required — consumed by Landing Page, Navbar, and Login Screen.
    """
    # 1. Serve from Redis cache when available (short TTL, public read-only data).
    cached = await get_cached_clinic(None)
    if cached is not None:
        return cached

    settings_obj = await get_or_create_settings(db)
    payload = WebsiteSettingsResponse.model_validate(settings_obj).model_dump(mode="json")
    await set_cached_clinic(None, payload)
    return payload


@router.get("/website", response_model=WebsiteSettingsResponse)
async def get_admin_website_settings(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Retrieves CMS and hospital settings for administrators."""
    return await get_or_create_settings(db)


@router.put("/website", response_model=WebsiteSettingsResponse)
async def update_website_settings(
    request: WebsiteSettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Updates Hospital branding, emergency hotline, contact info, and hero banner.
    Restricted to Super Admin or Clinic Admins.
    """
    # Enforce role check
    is_admin = current_user.system_role == SystemRole.SUPER_ADMIN or any(
        m.role == ClinicRole.CLINIC_ADMIN for m in current_user.clinic_memberships if m.is_active
    )
    if not is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permission denied. Admin role required.")

    settings_obj = await get_or_create_settings(db)
    update_data = request.model_dump(exclude_unset=True)

    for field, val in update_data.items():
        if val is not None:
            setattr(settings_obj, field, val)

    # Sync with clinic table if hospital_name, logo_url, or primary_color changed
    if settings_obj.clinic_id:
        c_stmt = select(Clinic).where(Clinic.id == settings_obj.clinic_id)
        c_res = await db.execute(c_stmt)
        clinic = c_res.scalar_one_or_none()
        if clinic:
            if request.hospital_name:
                clinic.name = request.hospital_name
            if request.logo_url:
                clinic.logo_url = request.logo_url
            if request.primary_color and isinstance(clinic.letterhead_template, dict):
                tmpl = dict(clinic.letterhead_template)
                tmpl["primary_color"] = request.primary_color
                clinic.letterhead_template = tmpl

    await db.commit()
    await db.refresh(settings_obj)

    # Evict public clinic & departments caches (branding changed).
    await invalidate_clinic_cache()
    await invalidate_departments_cache()

    # HIPAA / Admin Audit Trail Logging
    try:
        await log_audit_event(
            db=db,
            action=AuditAction.UPDATE,
            action_title="Updated Clinic Theme & Profile",
            resource_type="Clinic Profile & Settings",
            resource_id=str(settings_obj.id),
            clinic_id=settings_obj.clinic_id,
            user=current_user,
            details=f"Updated hospital: '{settings_obj.hospital_name}', theme preset: '{settings_obj.theme_preset}', primary: '{settings_obj.primary_color}', logo: {'updated' if request.logo_url else 'unchanged'}",
        )
    except Exception as e:
        print(f"[Audit Log Warning] {e}")

    return settings_obj


@router.post("/upload-logo", response_model=LogoUploadResponse)
async def upload_hospital_logo(
    file: Optional[UploadFile] = File(None),
    logo_data_url: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Uploads or saves the hospital logo to disk under /app/uploads/logos and
    persists a clean relative URL (/uploads/logos/<filename>) in PostgreSQL.

    Supports direct multipart image upload or a base64 data URL (which is decoded
    to a file on disk). Raw Base64 is never stored in the database.
    """
    is_admin = current_user.system_role == SystemRole.SUPER_ADMIN or any(
        m.role == ClinicRole.CLINIC_ADMIN for m in current_user.clinic_memberships if m.is_active
    )
    if not is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permission denied. Admin role required.")

    resolved_logo_url: Optional[str] = None

    if file is not None:
        content = await file.read()
        if not content:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded logo file is empty")
        mime = (file.content_type or "").lower()
        extension = _ALLOWED_LOGO_EXTENSIONS.get(mime)
        if not extension:
            suffix = os.path.splitext(file.filename or "")[1].lower()
            if suffix in (".png", ".jpg", ".jpeg", ".svg", ".webp"):
                extension = ".jpg" if suffix == ".jpeg" else suffix
            else:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Unsupported logo format. Please use PNG, JPG, SVG, or WEBP.",
                )
        resolved_logo_url = _save_logo_to_disk(content, extension)
    elif logo_data_url:
        match = re.match(r"^data:(?P<mime>[^;]+);base64,(?P<data>.+)$", logo_data_url.strip(), re.DOTALL)
        if not match:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid logo data URL")
        mime = match.group("mime").lower()
        extension = _ALLOWED_LOGO_EXTENSIONS.get(mime, ".png")
        try:
            content = base64.b64decode(match.group("data"))
        except Exception:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid base64 logo data")
        resolved_logo_url = _save_logo_to_disk(content, extension)

    if not resolved_logo_url:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No logo file or data provided")

    settings_obj = await get_or_create_settings(db)
    settings_obj.logo_url = resolved_logo_url

    # Also update clinic table if associated
    if settings_obj.clinic_id:
        c_stmt = select(Clinic).where(Clinic.id == settings_obj.clinic_id)
        c_res = await db.execute(c_stmt)
        clinic = c_res.scalar_one_or_none()
    if clinic:
        clinic.logo_url = resolved_logo_url

    await db.commit()

    # Evict public clinic & departments caches (logo/branding changed).
    await invalidate_clinic_cache()
    await invalidate_departments_cache()

    # HIPAA / Admin Audit Trail Logging
    try:
        await log_audit_event(
            db=db,
            action=AuditAction.UPDATE,
            action_title="Uploaded Clinic Logo",
            resource_type="Clinic Profile & Settings",
            resource_id="logo",
            clinic_id=settings_obj.clinic_id,
            user=current_user,
            details=f"Uploaded new clinic logo emblem for '{settings_obj.hospital_name}'",
        )
    except Exception as e:
        print(f"[Audit Log Warning] {e}")

    return LogoUploadResponse(logo_url=resolved_logo_url)
