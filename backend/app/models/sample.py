"""Home sample collection request model."""
import enum
from datetime import datetime
from typing import Optional

from sqlalchemy import String, Text, Numeric, DateTime, Enum as SAEnum, Index
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, TenantMixin


class SampleRequestStatus(str, enum.Enum):
    PENDING = "PENDING"
    CONFIRMED = "CONFIRMED"
    ASSIGNED = "ASSIGNED"
    COLLECTED = "COLLECTED"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class HomeSampleRequest(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """A patient's request to have a lab sample collected at home."""
    __tablename__ = "home_sample_requests"

    request_code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False, index=True)
    patient_name: Mapped[str] = mapped_column(String(120), nullable=False)
    mobile: Mapped[str] = mapped_column(String(20), nullable=False)
    address: Mapped[str] = mapped_column(String(300), nullable=False)
    city: Mapped[str] = mapped_column(String(120), nullable=False)
    branch: Mapped[str] = mapped_column(String(150), nullable=False)
    pickup_date: Mapped[str] = mapped_column(String(10), nullable=False)
    pickup_time: Mapped[str] = mapped_column(String(50), nullable=False)
    requested_tests: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    selected_tests: Mapped[Optional[str]] = mapped_column(Text, nullable=True, comment="JSON list of {test_id, name, price}")
    home_collection_fee: Mapped[float] = mapped_column(Numeric(10, 2), default=0.00, nullable=False)
    estimated_total: Mapped[float] = mapped_column(Numeric(10, 2), default=0.00, nullable=False)
    assigned_to: Mapped[Optional[str]] = mapped_column(String(120), nullable=True, comment="Assigned collector/phlebotomist")
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[SampleRequestStatus] = mapped_column(
        SAEnum(SampleRequestStatus, native_enum=True),
        default=SampleRequestStatus.PENDING,
        nullable=False,
        index=True,
    )
    whatsapp_sent_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        Index("ix_home_sample_requests_clinic_status", "clinic_id", "status"),
    )