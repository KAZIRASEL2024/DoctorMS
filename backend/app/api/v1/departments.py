"""Public hospital departments & filtered doctors endpoint (no auth required)."""
import re
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.session import get_db
from app.api.v1.public import (
    get_cached_departments,
    set_cached_departments,
)
from app.models.doctor import DoctorProfile
from app.models.user import ClinicStaff

public_router = APIRouter(prefix="/public", tags=["Public Departments & Doctors"])


# Comprehensive standard hospital department catalog with match keywords.
# Each entry: (display name, [keywords used to match a doctor's specialization/department])
_STANDARD_DEPARTMENTS = [
    ("Accident & Emergency", ["accident", "emergency", "casualty", "trauma"]),
    ("Anaesthesiology", ["anaesth", "anesth", "anesthe"]),
    ("Cardiology", ["cardio", "cardiac", "heart"]),
    ("Dental", ["dental", "dentist", "dentistry", "oral"]),
    ("Dermatology", ["dermat", "skin"]),
    ("Diabetes & Endocrinology", ["diabet", "endocrin", "thyroid"]),
    ("ENT", ["ent", "otolaryng", "ear nose", "throat"]),
    ("Gastroenterology", ["gastro", "digestive", "hepat"]),
    ("General Surgery", ["general surgery", "surgeon", "surgical"]),
    ("Gynaecology & Obstetrics", ["gyn", "obstet", "obgyn", "women"]),
    ("Hematology", ["hemat", "haemat", "blood"]),
    ("ICU & Critical Care", ["icu", "critical care", "intensive"]),
    ("Medicine", ["medicine", "physician", "internal medicine"]),
    ("Nephrology", ["nephro", "kidney", "renal"]),
    ("Neurology", ["neuro", "brain", "nerve"]),
    ("Oncology", ["onco", "cancer", "tumor", "tumour"]),
    ("Ophthalmology", ["ophthal", "eye"]),
    ("Orthopaedics", ["ortho", "bone", "joint"]),
    ("Pediatrics", ["pediatric", "paediatric", "child", "neonat"]),
    ("Physical Medicine", ["physical medicine", "rehab", "physiother"]),
    ("Psychiatry", ["psychiatr", "psycholog", "mental"]),
    ("Pulmonology", ["pulmon", "chest", "respiratory", "lung"]),
    ("Radiology & Imaging", ["radiolog", "imaging", "radiograph"]),
    ("Urology", ["urolog", "urinary", "renal stone"]),
]


def _slugify(value: str) -> str:
    value = value.strip().lower()
    value = re.sub(r"[^a-z0-9]+", "-", value)
    value = re.sub(r"-{2,}", "-", value).strip("-")
    return value or "department"


def _doctor_dict(d: DoctorProfile) -> Dict[str, Any]:
    first_name = ""
    last_name = ""
    avatar_url = getattr(d, "avatar_url", None)
    if d.staff and d.staff.user:
        first_name = d.staff.user.first_name or ""
        last_name = d.staff.user.last_name or ""
        if not avatar_url:
            avatar_url = d.staff.user.avatar_url
    full_name = f"Dr. {first_name} {last_name}".strip()
    return {
        "id": str(d.id),
        "full_name": full_name,
        "degrees": d.qualifications,
        "specialization": d.specialization,
        "avatar_url": avatar_url,
        "room_number": d.chamber_location,
        "visiting_days": d.visiting_days,
        "visiting_hours": d.visiting_hours,
        "consultation_fee": float(d.consultation_fee or 0.0),
        "follow_up_fee": float(d.follow_up_fee or 0.0),
    }


def _matches(doctor: DoctorProfile, keywords: List[str]) -> bool:
    haystack = " ".join(
        filter(None, [doctor.specialization, getattr(doctor.staff, "department", None) if doctor.staff else None])
    ).lower()
    if not haystack.strip():
        return False
    for kw in keywords:
        if kw in haystack:
            return True
    return False


@public_router.get("/departments")
async def list_public_departments(
    clinic_id: Optional[uuid.UUID] = Query(None),
    db: AsyncSession = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Returns a unified, alphabetically sorted department catalog with matching active doctors.

    Combines the standard hospital department catalog with live specialties found in
    ``doctor_profiles`` and ``clinic_staff``. Each department includes ``name``,
    ``slug``, ``doctor_count`` and the list of matching active doctors.
    """
    # 1. Serve from Redis cache when available (short TTL, public read-only data).
    cached = await get_cached_departments(str(clinic_id) if clinic_id else None)
    if cached is not None:
        return cached

    stmt = (
        select(DoctorProfile)
        .where(DoctorProfile.is_available_for_booking == True)  # noqa: E712
        .options(selectinload(DoctorProfile.staff).selectinload(ClinicStaff.user))
    )
    if clinic_id:
        stmt = stmt.where(DoctorProfile.clinic_id == clinic_id)
    res = await db.execute(stmt)
    doctors = res.scalars().all()

    # Build the department map: standard catalog first (preserving keywords).
    departments: Dict[str, Dict[str, Any]] = {}
    used_slugs = set()
    for name, keywords in _STANDARD_DEPARTMENTS:
        slug = _slugify(name)
        used_slugs.add(slug)
        departments[slug] = {
            "name": name,
            "slug": slug,
            "keywords": keywords,
            "doctors": [],
        }

    # Add live specialties/departments not already covered by the catalog.
    live_names: List[str] = []
    for d in doctors:
        if d.specialization:
            live_names.append(d.specialization)
        if d.staff and d.staff.department:
            live_names.append(d.staff.department)
    for live in dict.fromkeys(live_names):  # de-dup, keep order
        live = live.strip()
        if not live:
            continue
        slug = _slugify(live)
        if slug in departments:
            continue
        departments[slug] = {
            "name": live,
            "slug": slug,
            "keywords": [live.lower()],
            "doctors": [],
        }
        used_slugs.add(slug)

    # Assign each doctor to every matching department.
    for d in doctors:
        for dept in departments.values():
            if _matches(d, dept["keywords"]):
                dept["doctors"].append(_doctor_dict(d))

    result = []
    for dept in departments.values():
        docs = dept["doctors"]
        result.append(
            {
                "name": dept["name"],
                "slug": dept["slug"],
                "doctor_count": len(docs),
                "doctors": docs,
            }
        )

    result.sort(key=lambda x: x["name"].lower())
    await set_cached_departments(str(clinic_id) if clinic_id else None, result)
    return result