"""Public contact, complaint & suggestion inquiry model."""
import enum
from typing import Optional

from sqlalchemy import String, Text, Enum as SAEnum, Index
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, TenantMixin


class ContactCategory(str, enum.Enum):
    GENERAL_INQUIRY = "GENERAL_INQUIRY"
    SUGGESTION = "SUGGESTION"
    COMPLAINT = "COMPLAINT"
    BILLING_SUPPORT = "BILLING_SUPPORT"


class ContactStatus(str, enum.Enum):
    NEW = "NEW"
    IN_REVIEW = "IN_REVIEW"
    RESOLVED = "RESOLVED"


class ContactInquiry(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """A patient/visitor contact message, suggestion, complaint, or billing support ticket."""
    __tablename__ = "contact_inquiries"

    ticket_code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False, index=True)
    category: Mapped[ContactCategory] = mapped_column(
        SAEnum(ContactCategory, native_enum=True),
        default=ContactCategory.GENERAL_INQUIRY,
        nullable=False,
        index=True,
    )
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    department_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    subject: Mapped[str] = mapped_column(String(200), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[ContactStatus] = mapped_column(
        SAEnum(ContactStatus, native_enum=True),
        default=ContactStatus.NEW,
        nullable=False,
        index=True,
    )
    admin_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    __table_args__ = (
        Index("ix_contact_inquiries_clinic_status", "clinic_id", "status"),
        Index("ix_contact_inquiries_clinic_category", "clinic_id", "category"),
    )