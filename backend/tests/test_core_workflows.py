"""Automated async API integration tests for core DoctorMS clinical & billing workflows.

These tests reflect the current post-visit billing architecture:
  * Booking an appointment immediately yields a ``CONFIRMED`` appointment with a
    daily serial (``token_number`` / ``serial_number``) and creates ZERO invoices/dues.
  * Transitioning an appointment to ``COMPLETED`` auto-generates a single,
    idempotent consultation invoice (Due).
  * Unattended appointments (never checked-in) whose scheduled Asia/Dhaka time has
    passed are auto-cancelled.
"""
import os
import sys
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import AsyncGenerator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import ExcludeConstraint
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

# Ensure backend package imports work regardless of invocation directory
BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

# Set safe test environment defaults before importing app modules
os.environ.setdefault("ENVIRONMENT", "test")
os.environ.setdefault("SECRET_KEY", "test-secret-key-with-more-than-thirty-two-characters")

from app.core.security import create_access_token, hash_password  # noqa: E402
from app.db.session import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models.appointment import Appointment, AppointmentStatus  # noqa: E402
from app.models.base import Base  # noqa: E402
from app.models.billing import Invoice, InvoiceStatus  # noqa: E402
from app.models.doctor import DoctorProfile  # noqa: E402
from app.models.patient import BloodGroup, Gender, Patient  # noqa: E402
from app.models.tenant import (  # noqa: E402
    Clinic,
    ClinicSubscription,
    SubscriptionPlan,
    SubscriptionStatus,
)
from app.models.user import ClinicRole, ClinicStaff, SystemRole, User  # noqa: E402

DHAKA_TZ = timezone(timedelta(hours=6))


# Remove PostgreSQL-only GIST ExcludeConstraint & deduplicate duplicate Index names for SQLite DDL
Appointment.__table__.constraints = {
    c for c in Appointment.__table__.constraints if not isinstance(c, ExcludeConstraint)
}
for _tbl in Base.metadata.tables.values():
    _seen_idx: set[str] = set()
    _unique_indexes = set()
    for _idx in _tbl.indexes:
        if _idx.name not in _seen_idx:
            _seen_idx.add(_idx.name)
            _unique_indexes.add(_idx)
    _tbl.indexes.clear()
    _tbl.indexes.update(_unique_indexes)


@pytest_asyncio.fixture()
async def test_ctx(tmp_path):
    """Creates an isolated async SQLite DB, overrides get_db, and seeds core test actors."""
    db_file = tmp_path / "test_workflows.db"
    engine = create_async_engine(
        f"sqlite+aiosqlite:///{db_file}",
        echo=False,
        connect_args={"check_same_thread": False},
    )
    session_factory = async_sessionmaker(
        bind=engine,
        class_=AsyncSession,
        expire_on_commit=False,
        autoflush=False,
    )

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async def _override_get_db() -> AsyncGenerator[AsyncSession, None]:
        async with session_factory() as session:
            try:
                yield session
            except Exception:
                await session.rollback()
                raise

    app.dependency_overrides[get_db] = _override_get_db

    async with session_factory() as seed_db:
        clinic = Clinic(
            id=uuid.uuid4(),
            name="Metro Health Test Clinic",
            slug=f"metro-test-{uuid.uuid4().hex[:6]}",
            email="clinic@test.local",
            phone="01710000000",
            address_line1="Road 11, Banani",
            city="Dhaka",
            postal_code="1213",
            is_active=True,
        )
        seed_db.add(clinic)
        await seed_db.flush()

        now_utc = datetime.now(timezone.utc)
        seed_db.add(
            ClinicSubscription(
                clinic_id=clinic.id,
                plan=SubscriptionPlan.ENTERPRISE,
                status=SubscriptionStatus.ACTIVE,
                current_period_start=now_utc,
                current_period_end=now_utc + timedelta(days=30),
            )
        )

        # Doctor actor
        doc_user = User(
            id=uuid.uuid4(),
            email="doctor.test@doctorms.local",
            hashed_password=hash_password("TestPass123!"),
            first_name="Arefin",
            last_name="Rahman",
            phone="01711111111",
            system_role=SystemRole.STAFF,
            is_active=True,
            is_email_verified=True,
        )
        seed_db.add(doc_user)
        await seed_db.flush()

        doc_staff = ClinicStaff(
            id=uuid.uuid4(),
            clinic_id=clinic.id,
            user_id=doc_user.id,
            role=ClinicRole.DOCTOR,
            designation="Senior Cardiologist",
            is_active=True,
        )
        seed_db.add(doc_staff)
        await seed_db.flush()

        doctor = DoctorProfile(
            id=uuid.uuid4(),
            clinic_id=clinic.id,
            user_id=doc_user.id,
            staff_id=doc_staff.id,
            specialization="Cardiology",
            license_number="BMDC-TEST-1001",
            qualifications="MBBS, MD (Cardiology)",
            experience_years=10,
            consultation_fee=1200.00,
            follow_up_fee=600.00,
            chamber_location="Room 201, Level 2",
            is_available_for_booking=True,
        )
        seed_db.add(doctor)

        # Accountant actor
        acc_user = User(
            id=uuid.uuid4(),
            email="accountant.test@doctorms.local",
            hashed_password=hash_password("TestPass123!"),
            first_name="Farhana",
            last_name="Kabir",
            phone="01722222222",
            system_role=SystemRole.ACCOUNTANT,
            is_active=True,
            is_email_verified=True,
        )
        seed_db.add(acc_user)
        await seed_db.flush()

        seed_db.add(
            ClinicStaff(
                clinic_id=clinic.id,
                user_id=acc_user.id,
                role=ClinicRole.ACCOUNTANT,
                designation="Accounts Officer",
                is_active=True,
            )
        )

        # Patient A
        pat_a_user = User(
            id=uuid.uuid4(),
            email="patient.a@doctorms.local",
            hashed_password=hash_password("TestPass123!"),
            first_name="Rahim",
            last_name="Uddin",
            phone="01733333333",
            system_role=SystemRole.PATIENT,
            is_active=True,
            is_email_verified=True,
        )
        seed_db.add(pat_a_user)
        await seed_db.flush()

        patient_a = Patient(
            id=uuid.uuid4(),
            clinic_id=clinic.id,
            user_id=pat_a_user.id,
            mrn="MRN-TEST-0001",
            first_name="Rahim",
            last_name="Uddin",
            date_of_birth=date(1992, 5, 10),
            gender=Gender.MALE,
            blood_group=BloodGroup.O_POSITIVE,
            phone="01733333333",
            email="patient.a@doctorms.local",
            allergies=[],
            chronic_conditions=[],
            is_deleted=False,
        )
        seed_db.add(patient_a)

        # Patient B
        pat_b_user = User(
            id=uuid.uuid4(),
            email="patient.b@doctorms.local",
            hashed_password=hash_password("TestPass123!"),
            first_name="Nusrat",
            last_name="Jahan",
            phone="01744444444",
            system_role=SystemRole.PATIENT,
            is_active=True,
            is_email_verified=True,
        )
        seed_db.add(pat_b_user)
        await seed_db.flush()

        patient_b = Patient(
            id=uuid.uuid4(),
            clinic_id=clinic.id,
            user_id=pat_b_user.id,
            mrn="MRN-TEST-0002",
            first_name="Nusrat",
            last_name="Jahan",
            date_of_birth=date(1995, 8, 22),
            gender=Gender.FEMALE,
            blood_group=BloodGroup.A_POSITIVE,
            phone="01744444444",
            email="patient.b@doctorms.local",
            allergies=[],
            chronic_conditions=[],
            is_deleted=False,
        )
        seed_db.add(patient_b)

        await seed_db.commit()

        data = {
            "clinic_id": str(clinic.id),
            "doctor_id": str(doctor.id),
            "doctor_fee": 1200.00,
            "patient_a_id": str(patient_a.id),
            "patient_b_id": str(patient_b.id),
            "patient_a_headers": {
                "Authorization": f"Bearer {create_access_token(str(pat_a_user.id))}",
                "X-Clinic-ID": str(clinic.id),
            },
            "patient_b_headers": {
                "Authorization": f"Bearer {create_access_token(str(pat_b_user.id))}",
                "X-Clinic-ID": str(clinic.id),
            },
            "doctor_headers": {
                "Authorization": f"Bearer {create_access_token(str(doc_user.id))}",
                "X-Clinic-ID": str(clinic.id),
            },
            "accountant_headers": {
                "Authorization": f"Bearer {create_access_token(str(acc_user.id))}",
                "X-Clinic-ID": str(clinic.id),
            },
            "session_factory": session_factory,
        }

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client, data

    app.dependency_overrides.clear()
    await engine.dispose()


async def _book(client, headers, doctor_id, visit_date, slot, reason):
    """Helper: POST a clean serial booking (no payment fields)."""
    return await client.post(
        "/api/v1/appointments",
        headers=headers,
        json={
            "doctor_id": doctor_id,
            "scheduled_date": visit_date,
            "time_slot": slot,
            "reason_for_visit": reason,
        },
    )


@pytest.mark.asyncio
async def test_health_db_connectivity(test_ctx):
    """(a) Verifies GET /health confirms active async DB connectivity."""
    client, _ = test_ctx
    res = await client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "healthy"
    assert body["database"] == "connected"


@pytest.mark.asyncio
async def test_booking_confirms_serial_with_zero_invoice(test_ctx):
    """(b) Booking yields CONFIRMED + daily serial, ZERO invoices/dues, and locks the slot."""
    client, ctx = test_ctx
    session_factory = ctx["session_factory"]
    visit_date = (datetime.now(timezone.utc) + timedelta(days=3)).strftime("%Y-%m-%d")

    # 1. Patient A books 10:00 AM -> CONFIRMED with a serial number, no payment.
    res_a1 = await _book(client, ctx["patient_a_headers"], ctx["doctor_id"], visit_date, "10:00 AM", "Chest discomfort evaluation")
    assert res_a1.status_code == 201, res_a1.text
    appt_a1 = res_a1.json()
    assert appt_a1["status"] == "CONFIRMED"
    assert appt_a1["payment_status"] == "Unpaid"
    assert appt_a1["paid_amount"] == 0.0
    assert appt_a1["serial_number"] is not None
    assert str(appt_a1["serial_code"]).startswith("Serial #")
    assert appt_a1["time_slot"] == "10:00 AM"
    assert appt_a1["scheduled_date"] == visit_date

    # 2. Booking must create ZERO invoices / dues.
    async with session_factory() as db:
        inv_count = (
            await db.execute(
                select(Invoice).where(Invoice.appointment_id == uuid.UUID(appt_a1["id"]))
            )
        ).scalars().all()
        assert inv_count == []

    # 3. Booked-slots endpoint locks 10:00 AM for that doctor & date.
    slots_res = await client.get(
        "/api/v1/appointments/booked-slots",
        headers=ctx["patient_b_headers"],
        params={"doctor_id": ctx["doctor_id"], "date": visit_date},
    )
    assert slots_res.status_code == 200
    assert "10:00 AM" in slots_res.json()["booked_slots"]

    # 4. Single Active Appointment Guard: Patient A cannot book a second slot with same doctor.
    res_a2 = await _book(client, ctx["patient_a_headers"], ctx["doctor_id"], visit_date, "11:00 AM", "Duplicate consult attempt")
    assert res_a2.status_code == 400
    assert "already have an active appointment" in res_a2.json()["detail"].lower()

    # 5. Booked-Slot Locking: Patient B cannot book Patient A's occupied 10:00 AM slot.
    res_b_conflict = await _book(client, ctx["patient_b_headers"], ctx["doctor_id"], visit_date, "10:00 AM", "Slot collision check")
    assert res_b_conflict.status_code == 400
    assert "already booked" in res_b_conflict.json()["detail"].lower()


@pytest.mark.asyncio
async def test_completion_generates_single_idempotent_invoice(test_ctx):
    """(c) Marking an appointment COMPLETED auto-generates one idempotent Due invoice."""
    client, ctx = test_ctx
    session_factory = ctx["session_factory"]
    visit_date = (datetime.now(timezone.utc) + timedelta(days=4)).strftime("%Y-%m-%d")

    book_res = await _book(client, ctx["patient_a_headers"], ctx["doctor_id"], visit_date, "02:00 PM", "Post-visit billing check")
    assert book_res.status_code == 201, book_res.text
    appt = book_res.json()
    appt_id = uuid.UUID(appt["id"])
    assert appt["status"] == "CONFIRMED"

    # No invoice exists before completion.
    async with session_factory() as db:
        pre = (
            await db.execute(select(Invoice).where(Invoice.appointment_id == appt_id))
        ).scalars().all()
        assert pre == []

    # 1. Complete the visit -> exactly one Due invoice is generated.
    complete_res = await client.patch(
        f"/api/v1/appointments/{appt_id}/status",
        headers=ctx["doctor_headers"],
        json={"status": "COMPLETED"},
    )
    assert complete_res.status_code == 200, complete_res.text
    assert complete_res.json()["status"] == "COMPLETED"

    async with session_factory() as db:
        invs = (
            await db.execute(select(Invoice).where(Invoice.appointment_id == appt_id))
        ).scalars().all()
        assert len(invs) == 1
        inv = invs[0]
        assert inv.status == InvoiceStatus.ISSUED
        assert inv.payment_status == "Due"
        assert float(inv.due_amount_bdt) == ctx["doctor_fee"]
        assert float(inv.paid_amount_bdt) == 0.0

    # 2. Completing again must NOT duplicate the invoice (idempotent).
    again_res = await client.patch(
        f"/api/v1/appointments/{appt_id}/status",
        headers=ctx["doctor_headers"],
        json={"status": "COMPLETED"},
    )
    assert again_res.status_code == 200, again_res.text
    async with session_factory() as db:
        invs2 = (
            await db.execute(select(Invoice).where(Invoice.appointment_id == appt_id))
        ).scalars().all()
        assert len(invs2) == 1


@pytest.mark.asyncio
async def test_past_unattended_appointment_auto_cancelled(test_ctx):
    """(d) Unattended appointments past their Asia/Dhaka slot time are auto-cancelled."""
    client, ctx = test_ctx
    session_factory = ctx["session_factory"]
    visit_date = (datetime.now(timezone.utc) + timedelta(days=5)).strftime("%Y-%m-%d")

    book_res = await _book(client, ctx["patient_b_headers"], ctx["doctor_id"], visit_date, "04:00 PM", "Auto-cancel check")
    assert book_res.status_code == 201, book_res.text
    appt_id = uuid.UUID(book_res.json()["id"])
    assert book_res.json()["status"] == "CONFIRMED"

    # Age the appointment into the past (Asia/Dhaka) directly in the DB.
    past_dhaka = datetime.now(DHAKA_TZ) - timedelta(hours=2)
    past_utc = past_dhaka.astimezone(timezone.utc)
    async with session_factory() as db:
        row = (
            await db.execute(select(Appointment).where(Appointment.id == appt_id))
        ).scalar_one()
        row.start_time = past_utc
        row.end_time = past_utc + timedelta(minutes=30)
        row.scheduled_date = past_dhaka.strftime("%Y-%m-%d")
        row.time_slot = past_dhaka.strftime("%I:%M %p")
        await db.commit()

    # Listing appointments triggers the lazy auto-cancel sweep.
    list_res = await client.get(
        "/api/v1/appointments",
        headers=ctx["patient_b_headers"],
        params={"doctor_id": ctx["doctor_id"]},
    )
    assert list_res.status_code == 200, list_res.text

    async with session_factory() as db:
        cancelled = (
            await db.execute(select(Appointment).where(Appointment.id == appt_id))
        ).scalar_one()
        assert cancelled.status == AppointmentStatus.CANCELLED
        assert "passed" in (cancelled.cancellation_reason or "").lower()

    # The released slot is now free for another patient to book.
    rebook = await _book(client, ctx["patient_a_headers"], ctx["doctor_id"], visit_date, "04:00 PM", "Rebook released slot")
    assert rebook.status_code == 201, rebook.text
    assert rebook.json()["status"] == "CONFIRMED"


@pytest.mark.asyncio
async def test_five_hour_advance_cancellation_cutoff(test_ctx):
    """(e) Cancellation inside the 5-hour Asia/Dhaka cutoff is rejected; outside it succeeds."""
    client, ctx = test_ctx

    # 1. Appointment 2 hours from now -> cancellation MUST fail (< 5h).
    soon_dhaka = (datetime.now(DHAKA_TZ) + timedelta(hours=2)).replace(second=0, microsecond=0)
    res_soon = await _book(
        client, ctx["patient_b_headers"], ctx["doctor_id"],
        soon_dhaka.strftime("%Y-%m-%d"), soon_dhaka.strftime("%I:%M %p"), "Within 5h cutoff",
    )
    assert res_soon.status_code == 201, res_soon.text
    soon_appt_id = res_soon.json()["id"]

    cancel_soon_res = await client.post(
        f"/api/v1/appointments/{soon_appt_id}/cancel",
        headers=ctx["patient_b_headers"],
        json={"cancellation_reason": "Trying late cancel"},
    )
    assert cancel_soon_res.status_code == 400
    assert "5 hours" in cancel_soon_res.json()["detail"].lower()

    # 2. Appointment 10 hours from now -> cancellation succeeds (>= 5h).
    far_dhaka = (datetime.now(DHAKA_TZ) + timedelta(hours=10)).replace(second=0, microsecond=0)
    res_far = await _book(
        client, ctx["patient_a_headers"], ctx["doctor_id"],
        far_dhaka.strftime("%Y-%m-%d"), far_dhaka.strftime("%I:%M %p"), "Advance cancel verification",
    )
    assert res_far.status_code == 201, res_far.text
    far_appt_id = res_far.json()["id"]

    cancel_far_res = await client.post(
        f"/api/v1/appointments/{far_appt_id}/cancel",
        headers=ctx["patient_a_headers"],
        json={"cancellation_reason": "Schedule conflict 10h ahead"},
    )
    assert cancel_far_res.status_code == 200, cancel_far_res.text
    cancel_body = cancel_far_res.json()
    assert cancel_body["status"] == "Cancelled"
    # No payment was collected at booking, so there is nothing to refund.
    assert cancel_body["paid_amount"] == 0.0
    assert cancel_body["refund_amount"] == 0.0
    assert cancel_body["refunded_invoices"] == []