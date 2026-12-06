"""Doctor commission, referral (PC), and commission ledger models."""
import enum
import uuid
from typing import Optional
from datetime import datetime
from sqlalchemy import (
    String, Numeric, DateTime, Enum as SAEnum, ForeignKey, Index, Text, func
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, TenantMixin


class CommissionServiceType(str, enum.Enum):
    LAB_TEST = "LAB_TEST"
    CONSULTATION = "CONSULTATION"
    PROCEDURE = "PROCEDURE"


class CommissionStatus(str, enum.Enum):
    ACCRUED = "ACCRUED"
    PAID = "PAID"
    CANCELLED = "CANCELLED"


class ReferralDoctor(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """External referral physician (PC) who refers patients for diagnostics/consults."""
    __tablename__ = "referral_doctors"

    name: Mapped[str] = mapped_column(String(150), nullable=False)
    degree: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    clinic_hospital_name: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    default_lab_commission_percent: Mapped[float] = mapped_column(Numeric(5, 2), default=0.0, nullable=False)
    is_active: Mapped[bool] = mapped_column(default=True, nullable=False)

    __table_args__ = (
        Index("ix_referral_doctors_clinic_name", "clinic_id", "name"),
    )


class DoctorCommissionLedger(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Tracks every earned doctor / referral commission entry."""
    __tablename__ = "doctor_commission_ledger"

    doctor_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("doctor_profiles.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    referral_doctor_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("referral_doctors.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    invoice_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("invoices.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    patient_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("patients.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    service_type: Mapped[CommissionServiceType] = mapped_column(
        SAEnum(CommissionServiceType, native_enum=True),
        default=CommissionServiceType.LAB_TEST,
        nullable=False
    )
    gross_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.0, nullable=False)
    net_bill_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.0, nullable=False)
    commission_percent: Mapped[float] = mapped_column(Numeric(5, 2), default=0.0, nullable=False)
    commission_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.0, nullable=False)
    status: Mapped[CommissionStatus] = mapped_column(
        SAEnum(CommissionStatus, native_enum=True),
        default=CommissionStatus.ACCRUED,
        nullable=False,
        index=True
    )
    settled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    settled_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    doctor = relationship("DoctorProfile", foreign_keys=[doctor_id])
    referral_doctor = relationship("ReferralDoctor", foreign_keys=[referral_doctor_id])
    invoice = relationship("Invoice", foreign_keys=[invoice_id])
    settled_by_user = relationship("User", foreign_keys=[settled_by])

    __table_args__ = (
        Index("ix_commission_ledger_clinic_status", "clinic_id", "status"),
        Index("ix_commission_ledger_doctor_status", "doctor_id", "status"),
        Index("ix_commission_ledger_referral_status", "referral_doctor_id", "status"),
    )