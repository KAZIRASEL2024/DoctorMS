"""Deterministic default avatar selection for users, doctors, nurses, and patients."""

import hashlib
from typing import Optional

_FEMALE_NAME_HINTS = {
    "farzana",
    "jannatul",
    "tahmina",
    "fatima",
    "ayesha",
    "tasnim",
    "nusrat",
    "sadia",
    "farhana",
    "mim",
    "sumaiya",
    "sharmin",
    "nadia",
    "sabina",
    "nasrin",
    "tanjina",
    "rabeya",
    "samira",
    "mahbuba",
    "rumana",
    "sultana",
    "parvin",
    "begum",
    "akhter",
    "khatun",
    "ferdous",
    "raya",
    "rhea",
    "sarah",
    "emily",
    "sophia",
    "olivia",
    "emma",
    "hannah",
    "maria",
    "priya",
    "ananya",
    "shreya",
    "neha",
    "puja",
    "lisa",
    "anna",
    "sanjida",
    "mehjabin",
    "lamia",
    "afsana",
}

_AVATAR_POOLS = {
    "DOCTOR_MALE": ["/avatars/doctor-male-1.svg", "/avatars/doctor-male-2.svg"],
    "DOCTOR_FEMALE": ["/avatars/doctor-female-1.svg", "/avatars/doctor-female-2.svg"],
    "NURSE_MALE": ["/avatars/nurse-male-1.svg"],
    "NURSE_FEMALE": ["/avatars/nurse-female-1.svg"],
    "PATIENT_MALE": ["/avatars/patient-male-1.svg", "/avatars/patient-male-2.svg"],
    "PATIENT_FEMALE": ["/avatars/patient-female-1.svg", "/avatars/patient-female-2.svg"],
    "STAFF_ADMIN": ["/avatars/staff-admin-1.svg"],
    "STAFF_LAB": ["/avatars/staff-lab-1.svg"],
    "STAFF_ACCOUNTS": ["/avatars/staff-accounts-1.svg"],
}


def infer_gender(gender: Optional[str] = None, full_name: Optional[str] = None) -> str:
    """Resolve normalized gender ('FEMALE' or 'MALE') from explicit value or name hints."""
    g = (gender or "").strip().upper()
    if g in {"FEMALE", "F", "WOMAN"}:
        return "FEMALE"
    if g in {"MALE", "M", "MAN"}:
        return "MALE"

    if full_name:
        cleaned = (
            full_name.lower()
            .replace("dr.", " ")
            .replace("nurse", " ")
            .replace("prof.", " ")
            .strip()
        )
        tokens = [t.strip("., ") for t in cleaned.split() if t.strip("., ")]
        if any(t in _FEMALE_NAME_HINTS for t in tokens):
            return "FEMALE"
    return "MALE"


def _deterministic_index(seed: str, length: int) -> int:
    if length <= 1:
        return 0
    digest = hashlib.sha256(seed.encode("utf-8")).digest()
    return int.from_bytes(digest[:4], "big") % length


def pick_default_avatar(
    role: Optional[str] = None,
    gender: Optional[str] = None,
    seed: Optional[str] = None,
    full_name: Optional[str] = None,
    is_doctor: bool = False,
) -> str:
    """Return a clean local static avatar path matching role and gender."""
    norm_role = (role or "PATIENT").strip().upper()
    norm_gender = infer_gender(gender=gender, full_name=full_name)
    stable_seed = seed or full_name or f"{norm_role}:{norm_gender}"

    if is_doctor or norm_role == "DOCTOR" or (
        full_name and full_name.strip().lower().startswith("dr")
    ):
        pool_key = f"DOCTOR_{norm_gender}"
    elif norm_role == "NURSE":
        pool_key = f"NURSE_{norm_gender}"
    elif norm_role == "LAB_ASSISTANT":
        pool_key = "STAFF_LAB"
    elif norm_role == "ACCOUNTANT":
        pool_key = "STAFF_ACCOUNTS"
    elif norm_role in {"SUPER_ADMIN", "ADMIN", "STAFF", "RECEPTION", "RECEPTIONIST"}:
        pool_key = "STAFF_ADMIN"
    else:
        pool_key = f"PATIENT_{norm_gender}"

    pool = _AVATAR_POOLS[pool_key]
    return pool[_deterministic_index(stable_seed, len(pool))]
