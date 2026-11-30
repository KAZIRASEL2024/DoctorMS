"""One-time script to populate clean local default avatars for existing users and profiles.

Preserves any non-empty custom avatar_url already present, synchronizes paired
User <-> DoctorProfile / NurseProfile photos when one side already has an avatar,
and deterministically assigns role- and gender-appropriate /avatars/*.svg portraits
for every remaining user, doctor, nurse, staff member, and patient.
"""

import asyncio
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.avatars import pick_default_avatar
from app.db.session import AsyncSessionLocal
from app.models.doctor import DoctorProfile
from app.models.nurse import NurseProfile
from app.models.patient import Patient
from app.models.user import SystemRole, User


def _has_avatar(val: str | None) -> bool:
    return bool(val and val.strip())


async def populate_avatars() -> None:
    doctors_updated = 0
    nurses_updated = 0
    patients_updated = 0
    staff_updated = 0
    patient_records_without_user = 0

    async with AsyncSessionLocal() as db:
        user_res = await db.execute(
            select(User).options(selectinload(User.clinic_memberships))
        )
        users = user_res.scalars().all()
        users_by_id = {u.id: u for u in users}

        # 1. Doctors (DoctorProfile + linked User)
        doc_res = await db.execute(select(DoctorProfile))
        doctors = doc_res.scalars().all()
        for doc in doctors:
            user = users_by_id.get(doc.user_id)
            full_name = (
                f"{user.first_name} {user.last_name}".strip() if user else "Doctor"
            )
            existing = (
                doc.avatar_url.strip()
                if _has_avatar(doc.avatar_url)
                else (user.avatar_url.strip() if user and _has_avatar(user.avatar_url) else None)
            )
            chosen = existing or pick_default_avatar(
                role="DOCTOR",
                full_name=full_name,
                seed=str(doc.id),
                is_doctor=True,
            )
            if not _has_avatar(doc.avatar_url):
                doc.avatar_url = chosen
                doctors_updated += 1
            if user and not _has_avatar(user.avatar_url):
                user.avatar_url = chosen

        # 2. Nurses (NurseProfile + linked User)
        nurse_res = await db.execute(select(NurseProfile))
        nurses = nurse_res.scalars().all()
        for nurse in nurses:
            user = users_by_id.get(nurse.user_id)
            existing = (
                nurse.avatar_url.strip()
                if _has_avatar(nurse.avatar_url)
                else (user.avatar_url.strip() if user and _has_avatar(user.avatar_url) else None)
            )
            chosen = existing or pick_default_avatar(
                role="NURSE",
                full_name=nurse.full_name,
                seed=str(nurse.id),
            )
            if not _has_avatar(nurse.avatar_url):
                nurse.avatar_url = chosen
                nurses_updated += 1
            if user and not _has_avatar(user.avatar_url):
                user.avatar_url = chosen

        # 3. Patients (linked User holds avatar_url)
        pat_res = await db.execute(select(Patient))
        patients = pat_res.scalars().all()
        for patient in patients:
            user = users_by_id.get(patient.user_id) if patient.user_id else None
            if not user:
                patient_records_without_user += 1
                continue
            if not _has_avatar(user.avatar_url):
                full_name = f"{patient.first_name} {patient.last_name}".strip()
                gender_str = patient.gender.value if patient.gender else None
                user.avatar_url = pick_default_avatar(
                    role="PATIENT",
                    gender=gender_str,
                    full_name=full_name,
                    seed=str(patient.id),
                )
                patients_updated += 1

        # 4. Remaining Users (Admin, Staff, Lab, Accounts, unlinked Doctors/Nurses/Patients)
        for user in users:
            if _has_avatar(user.avatar_url):
                continue

            full_name = f"{user.first_name} {user.last_name}".strip()
            staff_roles = [m.role.value for m in user.clinic_memberships if m.is_active]
            effective_role = staff_roles[0] if staff_roles else user.system_role.value
            is_doc = (
                "DOCTOR" in staff_roles
                or user.email.lower().startswith("dr")
                or full_name.lower().startswith("dr")
            )

            user.avatar_url = pick_default_avatar(
                role=effective_role,
                full_name=full_name,
                seed=str(user.id),
                is_doctor=is_doc,
            )

            if user.system_role == SystemRole.PATIENT:
                patients_updated += 1
            elif user.system_role == SystemRole.NURSE or "NURSE" in staff_roles:
                nurses_updated += 1
            else:
                staff_updated += 1

        await db.commit()

    print(
        f"Avatar population complete: "
        f"doctors_updated={doctors_updated}, "
        f"nurses_updated={nurses_updated}, "
        f"staff_updated={staff_updated}, "
        f"patients_updated={patients_updated}, "
        f"patient_records_without_user={patient_records_without_user}"
    )


if __name__ == "__main__":
    asyncio.run(populate_avatars())
