"""Hospital Assistant Chatbot service.

Queries live PostgreSQL data (clinics, doctor_profiles + users, lab_tests,
hospital_units) and produces structured, intent-aware answers with support for
English and Banglish / Bengali keywords. No external LLM is used; matching is
deterministic and grounded strictly in the database.
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.tenant import Clinic
from app.models.doctor import DoctorProfile
from app.models.user import User
from app.models.emr import LabTest
from app.models.unit import HospitalUnit


# ---------------------------------------------------------------------------
# Intent keyword maps (English + Banglish / Bengali transliteration)
# ---------------------------------------------------------------------------
INTENT_KEYWORDS: Dict[str, List[str]] = {
    "doctors": [
        "doctor", "doctors", "specialist", "consultant", "physician",
        "cardiologist", "cardiolog", "neurolog", "orthoped", "pediatric",
        "dermatolog", "gynec", "ent", "eye", "dental", "dentist",
        "doctor kobe", "doctor er", "doctor der", "doctor gulo", "doctor kemne",
        " Specialist", "chamber", "visit", "visiting",
    ],
    "fees": [
        "fee", "fees", "charge", "charges", "price", "pricing", "cost",
        "koto", "koto taka", "koto tk", "taka", "tk", "dam", "daam", "payment",
    ],
    "lab": [
        "lab", "laboratory", "test", "tests", "testing", "cbc", "blood",
        "x-ray", "xray", "ultrasound", "ecg", "ekg", "hba1c", "thyroid",
        "lipid", "creatinine", "glucose", "urine", "pathology", "biochemistry",
        "radiology", "microbiology", "report", "diagnostic",
    ],
    "facilities": [
        "facility", "facilities", "bed", "beds", "cabin", "cabins", "ward",
        "wards", "room", "rooms", "icu", "ccu", "emergency", "services",
        "nursing", "home care", "home nursing", "24/7", "24/7 emergency",
        "shobha", "suvidha", "bed ache", "cabin ache",
    ],
    "contact": [
        "hotline", "phone", "contact", "number", "call", "helpline",
        "address", "location", "where", "how to go", "kothay", "khotay",
        "timing", "hours", "open", "opening", "closing", "time", "kool",
        "email", "mail",
    ],
    "appointments": [
        "appointment", "book", "booking", "schedule", "serial", "queue",
        "apointment", "apointment kory", "book kory", "serial kivabe",
    ],
}


def _normalize(text: str) -> str:
    return (text or "").lower().strip()


def classify_intent(message: str) -> str:
    """Returns the best-matching intent key, or 'general'."""
    msg = _normalize(message)
    if not msg:
        return "general"

    best_intent = "general"
    best_score = 0
    for intent, keywords in INTENT_KEYWORDS.items():
        score = 0
        for kw in keywords:
            if kw and kw in msg:
                score += 1
        if score > best_score:
            best_score = score
            best_intent = intent

    # A few high-signal overrides
    if any(k in msg for k in ("koto", "fee", "charge", "price", "cost")) and best_intent in (
        "doctors",
        "general",
    ):
        return "fees"
    return best_intent


# ---------------------------------------------------------------------------
# Data loaders (live DB)
# ---------------------------------------------------------------------------
async def get_clinic_context(db: AsyncSession) -> Optional[Clinic]:
    res = await db.execute(select(Clinic).where(Clinic.is_active == True).limit(1))
    return res.scalar_one_or_none()


async def get_doctors(db: AsyncSession, limit: int = 20) -> List[Dict[str, Any]]:
    stmt = (
        select(DoctorProfile, User)
        .join(User, DoctorProfile.user_id == User.id)
        .where(DoctorProfile.is_available_for_booking == True)
        .limit(limit)
    )
    res = await db.execute(stmt)
    doctors: List[Dict[str, Any]] = []
    for doc, user in res.all():
        doctors.append(
            {
                "id": str(doc.id),
                "name": f"Dr. {user.first_name} {user.last_name}".strip(),
                "specialization": doc.specialization,
                "qualifications": doc.qualifications,
                "chamber_location": doc.chamber_location,
                "visiting_days": doc.visiting_days or "Sat - Thu",
                "visiting_hours": doc.visiting_hours or "5:00 PM - 9:00 PM",
                "consultation_fee_bdt": float(doc.consultation_fee or 0.0),
                "follow_up_fee_bdt": float(doc.follow_up_fee or 0.0),
                "current_status": doc.current_status,
                "avatar_url": doc.avatar_url or user.avatar_url,
            }
        )
    return doctors


async def get_lab_tests(db: AsyncSession, limit: int = 30) -> List[Dict[str, Any]]:
    stmt = (
        select(LabTest)
        .where(LabTest.is_active == True)
        .order_by(LabTest.test_code.asc())
        .limit(limit)
    )
    res = await db.execute(stmt)
    tests: List[Dict[str, Any]] = []
    for t in res.scalars().all():
        tests.append(
            {
                "id": str(t.id),
                "test_code": t.test_code,
                "test_name": t.test_name,
                "category": t.category,
                "price_bdt": float(t.price_bdt or 0.0),
                "room_number": t.room_number,
                "report_delivery_time": t.report_delivery_time,
            }
        )
    return tests


async def get_units(db: AsyncSession, limit: int = 30) -> List[Dict[str, Any]]:
    stmt = (
        select(HospitalUnit)
        .where(HospitalUnit.is_deleted == False)
        .order_by(HospitalUnit.category.asc())
        .limit(limit)
    )
    res = await db.execute(stmt)
    units: List[Dict[str, Any]] = []
    for u in res.scalars().all():
        units.append(
            {
                "id": str(u.id),
                "unit_code": u.unit_code,
                "unit_name": u.unit_name,
                "category": u.category,
                "floor": u.floor,
                "daily_price_bdt": float(u.daily_price or 0.0),
                "status": u.status,
            }
        )
    return units


# ---------------------------------------------------------------------------
# Answer builders
# ---------------------------------------------------------------------------
GENERAL_SERVICES = [
    "24/7 Emergency Care",
    "Online Appointment Booking",
    "Digital Lab Reports & EMR",
    "Home Nursing Care",
]

QUICK_SUGGESTIONS = [
    "Available Doctors & Fees",
    "Diagnostic Lab Tests",
    "Hospital Facilities & Units",
    "Hotline & Visiting Hours",
]


def _clinic_card(clinic: Optional[Clinic]) -> Dict[str, Any]:
    if not clinic:
        return {
            "name": "Our Hospital",
            "phone": "N/A",
            "email": "N/A",
            "address": "N/A",
            "hours": "Sat - Thu, 9:00 AM - 9:00 PM",
        }
    address = ", ".join(
        part for part in [clinic.address_line1, clinic.address_line2, clinic.city] if part
    )
    return {
        "name": clinic.name,
        "phone": clinic.phone,
        "email": clinic.email,
        "address": address or "N/A",
        "hours": "Sat - Thu, 9:00 AM - 9:00 PM (24/7 Emergency)",
    }


def _build_doctors_answer(clinic, doctors) -> Dict[str, Any]:
    if not doctors:
        return {
            "text": "No doctors are currently available for booking. Please call our hotline for assistance.",
            "doctors": [],
            "suggestions": QUICK_SUGGESTIONS,
        }
    lines = [f"Here are our available doctors and their consultation fees (BDT):"]
    for d in doctors[:8]:
        lines.append(
            f"• {d['name']} — {d['specialization']} • ৳{d['consultation_fee_bdt']:.0f} "
            f"(follow-up ৳{d['follow_up_fee_bdt']:.0f}) • {d['visiting_days']}, {d['visiting_hours']}"
        )
    return {
        "text": "\n".join(lines),
        "doctors": doctors,
        "suggestions": ["Book Appointment", "Diagnostic Lab Tests", "Hotline & Visiting Hours"],
    }


def _build_fees_answer(clinic, doctors) -> Dict[str, Any]:
    if not doctors:
        return {
            "text": "Fee information is unavailable right now. Please call our hotline.",
            "doctors": [],
            "suggestions": QUICK_SUGGESTIONS,
        }
    lines = ["Consultation & follow-up fees (in BDT):"]
    for d in doctors[:8]:
        lines.append(
            f"• {d['name']} ({d['specialization']}): ৳{d['consultation_fee_bdt']:.0f} / follow-up ৳{d['follow_up_fee_bdt']:.0f}"
        )
    lines.append("You can book an appointment online in seconds.")
    return {
        "text": "\n".join(lines),
        "doctors": doctors,
        "suggestions": ["Book Appointment", "Available Doctors & Fees", "Hotline & Visiting Hours"],
    }


def _build_lab_answer(clinic, tests) -> Dict[str, Any]:
    if not tests:
        return {
            "text": "Our lab test catalog is being updated. Please call our hotline for details.",
            "tests": [],
            "suggestions": QUICK_SUGGESTIONS,
        }
    lines = ["Here are our active diagnostic lab tests (fee in BDT):"]
    for t in tests[:10]:
        lines.append(
            f"• {t['test_name']} ({t['test_code']}) — {t['category']} • ৳{t['price_bdt']:.0f} • "
            f"{t['report_delivery_time']} • {t['room_number']}"
        )
    return {
        "text": "\n".join(lines),
        "tests": tests,
        "suggestions": ["Available Doctors & Fees", "Hospital Facilities & Units", "Hotline & Visiting Hours"],
    }


def _build_facilities_answer(clinic, units) -> Dict[str, Any]:
    lines = ["Our hospital facilities & services:"]
    lines.append("• " + " • ".join(GENERAL_SERVICES))
    if units:
        # Summarize by category with available counts
        by_cat: Dict[str, Dict[str, int]] = {}
        for u in units:
            cat = u["category"]
            bucket = by_cat.setdefault(cat, {"total": 0, "free": 0})
            bucket["total"] += 1
            if (u["status"] or "").upper() == "FREE":
                bucket["free"] += 1
        for cat, counts in by_cat.items():
            lines.append(
                f"• {cat}: {counts['free']} available / {counts['total']} total "
                f"(from ৳{min((u['daily_price_bdt'] for u in units if u['category'] == cat), default=0):.0f}/day)"
            )
    else:
        lines.append("• Wards, cabins & ICU/CCU units — call our hotline for live bed availability.")
    return {
        "text": "\n".join(lines),
        "units": units[:12],
        "general_services": GENERAL_SERVICES,
        "suggestions": ["Hotline & Visiting Hours", "Available Doctors & Fees", "Diagnostic Lab Tests"],
    }


def _build_contact_answer(clinic_info) -> Dict[str, Any]:
    c = clinic_info
    text = (
        f"Contact & visiting info for {c['name']}:\n"
        f"• Hotline: {c['phone']}\n"
        f"• Email: {c['email']}\n"
        f"• Address: {c['address']}\n"
        f"• Hours: {c['hours']}"
    )
    return {
        "text": text,
        "clinic": c,
        "suggestions": ["Available Doctors & Fees", "Diagnostic Lab Tests", "Hospital Facilities & Units"],
    }


def _build_appointments_answer(clinic_info) -> Dict[str, Any]:
    c = clinic_info
    text = (
        "You can book an appointment online in just a few clicks. "
        "Open the Appointments page, choose a doctor and an available slot, and confirm.\n"
        f"Prefer to talk? Call our hotline at {c['phone']}."
    )
    return {
        "text": text,
        "clinic": c,
        "suggestions": ["Available Doctors & Fees", "Hotline & Visiting Hours"],
    }


def _build_general_answer(clinic_info) -> Dict[str, Any]:
    c = clinic_info
    text = (
        f"Welcome to {c['name']}! I can help you with doctors & fees, lab tests, "
        "hospital facilities & beds, and contact / visiting hours. "
        "What would you like to know?"
    )
    return {
        "text": text,
        "clinic": c,
        "suggestions": QUICK_SUGGESTIONS,
    }


# ---------------------------------------------------------------------------
# Orchestration
# ---------------------------------------------------------------------------
async def build_context(db: AsyncSession) -> Dict[str, Any]:
    clinic = await get_clinic_context(db)
    doctors = await get_doctors(db)
    tests = await get_lab_tests(db)
    units = await get_units(db)
    return {
        "clinic": _clinic_card(clinic),
        "doctors": doctors,
        "lab_tests": tests,
        "units": units,
        "general_services": GENERAL_SERVICES,
        "quick_suggestions": QUICK_SUGGESTIONS,
    }


async def answer_query(db: AsyncSession, message: str) -> Dict[str, Any]:
    intent = classify_intent(message)
    clinic = await get_clinic_context(db)
    clinic_info = _clinic_card(clinic)

    if intent == "doctors":
        doctors = await get_doctors(db)
        return {"intent": intent, **_build_doctors_answer(clinic, doctors)}
    if intent == "fees":
        doctors = await get_doctors(db)
        return {"intent": intent, **_build_fees_answer(clinic, doctors)}
    if intent == "lab":
        tests = await get_lab_tests(db)
        return {"intent": intent, **_build_lab_answer(clinic, tests)}
    if intent == "facilities":
        units = await get_units(db)
        return {"intent": intent, **_build_facilities_answer(clinic, units)}
    if intent == "contact":
        return {"intent": intent, **_build_contact_answer(clinic_info)}
    if intent == "appointments":
        return {"intent": intent, **_build_appointments_answer(clinic_info)}
    return {"intent": "general", **_build_general_answer(clinic_info)}