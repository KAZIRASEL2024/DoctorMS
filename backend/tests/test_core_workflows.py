"""Automated async API integration tests for core DoctorMS clinical & billing workflows."""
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
async def test_single_active_appointment_and_booked_slot_locking(test_ctx):
    """(b) Verifies booked-slot locking across patients & single-active-booking guard per doctor."""
    client, ctx = test_ctx
    visit_date = (datetime.now(timezone.utc) + timedelta(days=3)).strftime("%Y-%m-%d")

    # 1. Patient A books 10:00 AM via Prepaid Digital Gateway (bKash)
    res_a1 = await client.post(
        "/api/v1/appointments",
        headers=ctx["patient_a_headers"],
        json={
            "doctor_id": ctx["doctor_id"],
            "scheduled_date": visit_date,
            "time_slot": "10:00 AM",
            "reason_for_visit": "Chest discomfort evaluation",
            "payment_method": "bKash",
            "paid_amount": ctx["doctor_fee"],
            "transaction_ref": "BKASH-TXN-TEST01",
        },
    )
    assert res_a1.status_code == 201, res_a1.text
    appt_a1 = res_a1.json()
    assert appt_a1["status"] == "SCHEDULED"
    assert appt_a1["payment_status"] == "Paid"
    assert appt_a1["time_slot"] == "10:00 AM"
    assert appt_a1["scheduled_date"] == visit_date

    # 2. Verify booked-slots endpoint locks 10:00 AM for that doctor & date
    slots_res = await client.get(
        "/api/v1/appointments/booked-slots",
        headers=ctx["patient_b_headers"],
        params={"doctor_id": ctx["doctor_id"], "date": visit_date},
    )
    assert slots_res.status_code == 200
    assert "10:00 AM" in slots_res.json()["booked_slots"]

    # 3. Single Active Appointment Guard: Patient A cannot book a second slot with the same doctor
    res_a2 = await client.post(
        "/api/v1/appointments",
        headers=ctx["patient_a_headers"],
        json={
            "doctor_id": ctx["doctor_id"],
            "scheduled_date": visit_date,
            "time_slot": "11:00 AM",
            "reason_for_visit": "Duplicate consult attempt",
            "payment_method": "bKash",
            "paid_amount": ctx["doctor_fee"],
            "transaction_ref": "BKASH-TXN-TEST02",
        },
    )
    assert res_a2.status_code == 400
    assert "already have an active appointment" in res_a2.json()["detail"].lower()

    # 4. Booked-Slot Locking: Patient B cannot book Patient A's occupied 10:00 AM slot
    res_b_conflict = await client.post(
        "/api/v1/appointments",
        headers=ctx["patient_b_headers"],
        json={
            "doctor_id": ctx["doctor_id"],
            "scheduled_date": visit_date,
            "time_slot": "10:00 AM",
            "reason_for_visit": "Slot collision check",
            "payment_method": "Nagad",
            "paid_amount": ctx["doctor_fee"],
            "transaction_ref": "NAGAD-TXN-TEST01",
        },
    )
    assert res_b_conflict.status_code == 400
    assert "already booked" in res_b_conflict.json()["detail"].lower()


@pytest.mark.asyncio
async def test_cash_hold_confirmation_and_auto_expiry_slot_release(test_ctx):
    """(c) Verifies 1-hour Cash Hold creation, Accounts confirmation, and >1h auto-expiry slot release."""
    client, ctx = test_ctx
    session_factory = ctx["session_factory"]
    visit_date = (datetime.now(timezone.utc) + timedelta(days=4)).strftime("%Y-%m-%d")

    # 1. Patient A creates a 1-Hour Cash Counter Hold for 02:00 PM
    hold_res = await client.post(
        "/api/v1/appointments",
        headers=ctx["patient_a_headers"],
        json={
            "doctor_id": ctx["doctor_id"],
            "scheduled_date": visit_date,
            "time_slot": "02:00 PM",
            "reason_for_visit": "Cash counter booking hold",
            "payment_method": "Cash",
            "paid_amount": 0,
        },
    )
    assert hold_res.status_code == 201, hold_res.text
    hold_appt = hold_res.json()
    assert hold_appt["status"] == "PENDING_PAYMENT"
    assert hold_appt["payment_status"] == "Due"
    assert hold_appt["payment_expires_at"] is not None

    # Fetch linked Cash Due invoice
    async with session_factory() as db:
        inv_res = await db.execute(
            select(Invoice).where(Invoice.appointment_id == uuid.UUID(hold_appt["id"]))
        )
        cash_inv = inv_res.scalar_one()
        assert cash_inv.payment_status == "Due"
        assert float(cash_inv.due_amount_bdt) == ctx["doctor_fee"]
        cash_inv_id = str(cash_inv.id)

    # 2. Accounts Desk confirms Cash receipt -> invoice Paid AND appointment promoted to SCHEDULED
    confirm_res = await client.patch(
        f"/api/v1/billing/invoices/{cash_inv_id}/confirm-payment",
        headers=ctx["accountant_headers"],
        json={
            "payment_method": "Cash",
            "amount_paid": ctx["doctor_fee"],
            "amount_received": ctx["doctor_fee"],
            "notes": "Confirmed Cash at Accounts Counter",
        },
    )
    assert confirm_res.status_code == 200, confirm_res.text
    confirmed_inv = confirm_res.json()
    assert confirmed_inv["payment_status"] == "Paid"
    assert confirmed_inv["due_amount_bdt"] == 0.0
    assert confirmed_inv["appointment_status"] == "SCHEDULED"

    # 3. Patient B books 03:00 PM as Cash Hold, then simulate >1 hour elapsed
    hold_b_res = await client.post(
        "/api/v1/appointments",
        headers=ctx["patient_b_headers"],
        json={
            "doctor_id": ctx["doctor_id"],
            "scheduled_date": visit_date,
            "time_slot": "03:00 PM",
            "reason_for_visit": "Expiry hold check",
            "payment_method": "Cash",
            "paid_amount": 0,
        },
    )
    assert hold_b_res.status_code == 201, hold_b_res.text
    hold_b_id = uuid.UUID(hold_b_res.json()["id"])

    # Age created_at by 65 minutes so 1-hour expiry window lapses
    async with session_factory() as db:
        appt_row = (
            await db.execute(select(Appointment).where(Appointment.id == hold_b_id))
        ).scalar_one()
        appt_row.created_at = datetime.now(timezone.utc) - timedelta(minutes=65)
        await db.commit()

    # Checking booked-slots triggers expire_unpaid_cash_holds(db) and frees 03:00 PM
    slots_after = await client.get(
        "/api/v1/appointments/booked-slots",
        headers=ctx["patient_b_headers"],
        params={"doctor_id": ctx["doctor_id"], "date": visit_date},
    )
    assert slots_after.status_code == 200
    booked_list = slots_after.json()["booked_slots"]
    assert "02:00 PM" in booked_list  # Confirmed appointment remains locked
    assert "03:00 PM" not in booked_list  # Expired unpaid hold released

    # Verify DB state of expired appointment and voided invoice
    async with session_factory() as db:
        expired_appt = (
            await db.execute(select(Appointment).where(Appointment.id == hold_b_id))
        ).scalar_one()
        expired_inv = (
            await db.execute(select(Invoice).where(Invoice.appointment_id == hold_b_id))
        ).scalar_one()
        assert expired_appt.status == AppointmentStatus.CANCELLED
        assert "expired" in (expired_appt.cancellation_reason or "").lower()
        assert expired_inv.status == InvoiceStatus.VOID
        assert expired_inv.payment_status == "Cancelled"
        assert float(expired_inv.due_amount_bdt) == 0.0

    # Patient B can now cleanly re-book the released 03:00 PM slot
    rebook_res = await client.post(
        "/api/v1/appointments",
        headers=ctx["patient_b_headers"],
        json={
            "doctor_id": ctx["doctor_id"],
            "scheduled_date": visit_date,
            "time_slot": "03:00 PM",
            "reason_for_visit": "Rebook released slot",
            "payment_method": "bKash",
            "paid_amount": ctx["doctor_fee"],
            "transaction_ref": "BKASH-REBOOK-01",
        },
    )
    assert rebook_res.status_code == 201, rebook_res.text
    assert rebook_res.json()["status"] == "SCHEDULED"


@pytest.mark.asyncio
async def test_five_hour_advance_cancellation_and_80_percent_refund(test_ctx):
    """(d) Verifies 5-hour advance cutoff rejection (<5h) and 80%/20% refund calculation (>=5h)."""
    client, ctx = test_ctx
    session_factory = ctx["session_factory"]
    dhaka_tz = timezone(timedelta(hours=6))

    # 1. Appointment 2 hours from now (Asia/Dhaka) -> Patient cancellation MUST fail (< 5h)
    soon_dhaka = (datetime.now(dhaka_tz) + timedelta(hours=2)).replace(second=0, microsecond=0)
    soon_date = soon_dhaka.strftime("%Y-%m-%d")
    soon_slot = soon_dhaka.strftime("%I:%M %p")

    res_soon = await client.post(
        "/api/v1/appointments",
        headers=ctx["patient_b_headers"],
        json={
            "doctor_id": ctx["doctor_id"],
            "scheduled_date": soon_date,
            "time_slot": soon_slot,
            "reason_for_visit": "Within 5h cutoff",
            "payment_method": "SSLCommerz Online",
            "paid_amount": ctx["doctor_fee"],
            "transaction_ref": "SSLCZ-SOON-01",
        },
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

    # 2. Appointment 10 hours from now (Asia/Dhaka) -> Eligible for 80% refund / 20% fee split
    far_dhaka = (datetime.now(dhaka_tz) + timedelta(hours=10)).replace(second=0, microsecond=0)
    far_date = far_dhaka.strftime("%Y-%m-%d")
    far_slot = far_dhaka.strftime("%I:%M %p")

    res_far = await client.post(
        "/api/v1/appointments",
        headers=ctx["patient_a_headers"],
        json={
            "doctor_id": ctx["doctor_id"],
            "scheduled_date": far_date,
            "time_slot": far_slot,
            "reason_for_visit": "Advance cancel refund verification",
            "payment_method": "Card / POS",
            "paid_amount": ctx["doctor_fee"],
            "transaction_ref": "CARD-FAR-01",
        },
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

    expected_paid = 1200.0
    expected_refund = 960.0  # 80% of 1200
    expected_fee = 240.0     # 20% retained

    assert cancel_body["status"] == "Cancelled"
    assert cancel_body["paid_amount"] == expected_paid
    assert cancel_body["refund_amount"] == expected_refund
    assert cancel_body["cancellation_fee"] == expected_fee
    assert len(cancel_body["refunded_invoices"]) == 1

    # Verify DB invoice & appointment ledger reflect exact 80%/20% split
    async with session_factory() as db:
        cancelled_appt = (
            await db.execute(select(Appointment).where(Appointment.id == uuid.UUID(far_appt_id)))
        ).scalar_one()
        refunded_inv = (
            await db.execute(select(Invoice).where(Invoice.appointment_id == uuid.UUID(far_appt_id)))
        ).scalar_one()
        assert cancelled_appt.status == AppointmentStatus.CANCELLED
        assert cancelled_appt.payment_status == "Refunded (80%)"
        assert refunded_inv.status == InvoiceStatus.REFUNDED
        assert refunded_inv.payment_status == "Refunded (80%)"
        assert float(refunded_inv.refund_amount_bdt) == expected_refund
        assert float(refunded_inv.retained_fee_bdt) == expected_fee
        assert float(refunded_inv.due_amount_bdt) == 0.0
