"""Billing, Invoicing, and Payment models."""
import enum
import uuid
from typing import Optional, List
from datetime import date, datetime
from sqlalchemy import (
    String, Boolean, Integer, Numeric, DateTime, Date, Enum as SAEnum, ForeignKey, Index, Text, func
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, TenantMixin


class InvoiceStatus(str, enum.Enum):
    DRAFT = "DRAFT"
    ISSUED = "ISSUED"
    PARTIALLY_PAID = "PARTIALLY_PAID"
    PAID = "PAID"
    VOID = "VOID"
    REFUNDED = "REFUNDED"
    # Extended commercial statuses
    UNPAID = "UNPAID"
    PARTIAL = "PARTIAL"
    PENDING_DISCOUNT_APPROVAL = "PENDING_DISCOUNT_APPROVAL"
    CANCELLED = "CANCELLED"


class DiscountApprovalStatus(str, enum.Enum):
    NONE = "NONE"
    PENDING_ADMIN = "PENDING_ADMIN"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class PaymentMode(str, enum.Enum):
    CASH = "CASH"
    CREDIT_CARD = "CREDIT_CARD"
    DEBIT_CARD = "DEBIT_CARD"
    BANK_TRANSFER = "BANK_TRANSFER"
    MOBILE_BANKING = "MOBILE_BANKING"
    INSURANCE = "INSURANCE"
    OTHER = "OTHER"


class InvoiceItemType(str, enum.Enum):
    CONSULTATION = "CONSULTATION"
    PROCEDURE = "PROCEDURE"
    MEDICATION = "MEDICATION"
    LAB_TEST = "LAB_TEST"
    ROOM_CHARGE = "ROOM_CHARGE"
    OTHER = "OTHER"


class Invoice(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """
    Clinic billing invoice supporting multi-item breakdowns, tax, discount, and partial payments.
    """
    __tablename__ = "invoices"

    patient_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("patients.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    appointment_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("appointments.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )

    invoice_number: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        comment="Sequential code e.g. INV-202611-0004"
    )
    status: Mapped[InvoiceStatus] = mapped_column(
        SAEnum(InvoiceStatus, native_enum=True),
        default=InvoiceStatus.ISSUED,
        nullable=False,
        index=True
    )

    issue_date: Mapped[date] = mapped_column(Date, default=func.current_date(), nullable=False)
    due_date: Mapped[date] = mapped_column(Date, default=func.current_date(), nullable=False)

    # Financial Breakdown
    subtotal: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    discount_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    tax_rate_percent: Mapped[float] = mapped_column(Numeric(5, 2), default=0.00, nullable=False)
    tax_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    total_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    paid_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    balance_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)

    # Extended commercial / partial-due / discount-approval / refund fields
    subtotal_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    discount_percent: Mapped[float] = mapped_column(Numeric(5, 2), default=0.00, nullable=False)
    discount_approved_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    discount_approval_status: Mapped[DiscountApprovalStatus] = mapped_column(
        SAEnum(DiscountApprovalStatus, native_enum=True),
        default=DiscountApprovalStatus.NONE,
        nullable=False
    )
    net_total_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    due_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)

    # Cancellation / refund tracking
    cancelled_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    cancelled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    cancel_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    refund_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    refund_method: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    refunded_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    refunded_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    # Referral (PC) tracking
    referred_by_doctor_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("doctor_profiles.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    referred_by_referral_doctor_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("referral_doctors.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )

    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Extended Hospital Billing fields
    doctor_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    unit_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("hospital_units.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    nurse_booking_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey(
            "nurse_bookings.id",
            ondelete="SET NULL",
            use_alter=True,
            name="fk_invoices_nurse_booking_id",
        ),
        nullable=True,
        index=True
    )
    bill_type: Mapped[Optional[str]] = mapped_column(String(50), default="Doctor Visit", nullable=True, index=True)
    description: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    amount_bdt: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=True)
    paid_amount_bdt: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=True)
    due_amount_bdt: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=True)
    refund_amount_bdt: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=True)
    retained_fee_bdt: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=True)
    payment_status: Mapped[Optional[str]] = mapped_column(String(30), default="Due", nullable=True, index=True)
    payment_method: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    transaction_ref: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    confirmed_by_receptionist_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    paid_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    # Relationships
    patient: Mapped["Patient"] = relationship("Patient", back_populates="invoices")
    appointment: Mapped[Optional["Appointment"]] = relationship("Appointment", back_populates="invoice")
    doctor = relationship("User", foreign_keys=[doctor_id])
    unit = relationship("HospitalUnit", foreign_keys=[unit_id])
    confirmed_by = relationship("User", foreign_keys=[confirmed_by_receptionist_id])
    discount_approver = relationship("User", foreign_keys=[discount_approved_by])
    cancelled_by_user = relationship("User", foreign_keys=[cancelled_by])
    refunded_by_user = relationship("User", foreign_keys=[refunded_by])
    referred_by_doctor = relationship("DoctorProfile", foreign_keys=[referred_by_doctor_id])
    items: Mapped[List["InvoiceItem"]] = relationship(
        "InvoiceItem",
        back_populates="invoice",
        cascade="all, delete-orphan"
    )
    payments: Mapped[List["PaymentTransaction"]] = relationship(
        "PaymentTransaction",
        back_populates="invoice",
        cascade="all, delete-orphan"
    )

    __table_args__ = (
        Index("ix_invoices_clinic_number", "clinic_id", "invoice_number", unique=True),
        Index("ix_invoices_patient_status", "clinic_id", "patient_id", "status"),
        Index("ix_invoices_date_status", "clinic_id", "issue_date", "status"),
    )


class InvoiceItem(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Itemized billing line item."""
    __tablename__ = "invoice_items"

    invoice_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("invoices.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    item_type: Mapped[InvoiceItemType] = mapped_column(
        SAEnum(InvoiceItemType, native_enum=True),
        default=InvoiceItemType.CONSULTATION,
        nullable=False
    )
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    unit_price: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    total_price: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)

    # Relationships
    invoice: Mapped["Invoice"] = relationship("Invoice", back_populates="items")


class PaymentTransaction(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """
    Payment receipts supporting split-payments and various settlement channels.
    """
    __tablename__ = "payment_transactions"

    invoice_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("invoices.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    patient_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("patients.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    received_by_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        comment="Staff member who accepted the payment"
    )

    transaction_reference: Mapped[str] = mapped_column(
        String(100),
        unique=True,
        nullable=False,
        index=True,
        comment="Internal receipt code or gateway transaction ID"
    )
    payment_mode: Mapped[PaymentMode] = mapped_column(
        SAEnum(PaymentMode, native_enum=True),
        default=PaymentMode.CASH,
        nullable=False
    )
    amount: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    payment_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True
    )
    notes: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    # Relationships
    invoice: Mapped["Invoice"] = relationship("Invoice", back_populates="payments")
    received_by: Mapped["User"] = relationship("User")

    __table_args__ = (
        Index("ix_payments_clinic_date", "clinic_id", "payment_date"),
    )


class InvoiceCancellationLog(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Immutable audit log for invoice cancellations and refunds."""
    __tablename__ = "invoice_cancellation_logs"

    invoice_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("invoices.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    patient_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("patients.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    cancelled_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    action: Mapped[str] = mapped_column(String(20), default="CANCELLED", nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    refund_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    refund_method: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    ip_address: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    actor_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True
    )

    cancelled_by_user = relationship("User", foreign_keys=[cancelled_by])

    __table_args__ = (
        Index("ix_cancellation_logs_clinic_date", "clinic_id", "created_at"),
    )


class ShiftName(str, enum.Enum):
    MORNING = "MORNING"
    EVENING = "EVENING"
    NIGHT = "NIGHT"
    FULL_DAY = "FULL_DAY"


class ShiftClosingStatus(str, enum.Enum):
    SUBMITTED = "SUBMITTED"
    VERIFIED = "VERIFIED"
    DISCREPANCY_FLAGGED = "DISCREPANCY_FLAGGED"


class CashShiftClosing(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Immutable daily cash drawer reconciliation / shift handover record."""
    __tablename__ = "cash_shift_closings"

    staff_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=False,
        index=True
    )
    shift_name: Mapped[ShiftName] = mapped_column(
        SAEnum(ShiftName, native_enum=True),
        default=ShiftName.FULL_DAY,
        nullable=False
    )
    shift_start_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    shift_end_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    opening_cash_float: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    expected_cash_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    expected_bkash_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    expected_card_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    expected_bank_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    total_refunds_deducted: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)

    declared_cash_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    declared_bkash_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    declared_card_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    variance_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0.00, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    status: Mapped[ShiftClosingStatus] = mapped_column(
        SAEnum(ShiftClosingStatus, native_enum=True),
        default=ShiftClosingStatus.SUBMITTED,
        nullable=False,
        index=True
    )
    verified_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    verified_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    staff = relationship("User", foreign_keys=[staff_user_id])
    verifier = relationship("User", foreign_keys=[verified_by])

    __table_args__ = (
        Index("ix_cash_shift_closings_clinic_date", "clinic_id", "created_at"),
        Index("ix_cash_shift_closings_staff", "clinic_id", "staff_user_id"),
    )
