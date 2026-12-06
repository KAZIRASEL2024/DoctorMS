"""add contact inquiries (contact/complaint/suggestion portal)

Revision ID: f6a7b8c9d0e1
Revises: e5f6a7b8c9d0
Create Date: 2026-12-01 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = 'f6a7b8c9d0e1'
down_revision: Union[str, None] = 'e5f6a7b8c9d0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _create_enum(name, values):
    """Idempotently create a PostgreSQL ENUM type (no-op if it already exists)."""
    value_list = ", ".join("'" + v + "'" for v in values)
    op.execute(
        sa.text(
            f"DO $$ BEGIN "
            f"CREATE TYPE {name} AS ENUM ({value_list}); "
            f"EXCEPTION WHEN duplicate_object THEN null; END $$;"
        )
    )


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    _create_enum("contactcategory", ["GENERAL_INQUIRY", "SUGGESTION", "COMPLAINT", "BILLING_SUPPORT"])
    _create_enum("contactstatus", ["NEW", "IN_REVIEW", "RESOLVED"])

    if not insp.has_table("contact_inquiries"):
        op.create_table(
            "contact_inquiries",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("clinic_id", sa.UUID(), nullable=False),
            sa.Column("ticket_code", sa.String(length=30), nullable=False),
            sa.Column("category", postgresql.ENUM("GENERAL_INQUIRY", "SUGGESTION", "COMPLAINT", "BILLING_SUPPORT", name="contactcategory", create_type=False), nullable=False),
            sa.Column("full_name", sa.String(length=120), nullable=False),
            sa.Column("phone", sa.String(length=20), nullable=False),
            sa.Column("email", sa.String(length=200), nullable=True),
            sa.Column("department_name", sa.String(length=120), nullable=True),
            sa.Column("subject", sa.String(length=200), nullable=False),
            sa.Column("message", sa.Text(), nullable=False),
            sa.Column("status", postgresql.ENUM("NEW", "IN_REVIEW", "RESOLVED", name="contactstatus", create_type=False), server_default="NEW", nullable=False),
            sa.Column("admin_notes", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True),
            sa.ForeignKeyConstraint(["clinic_id"], ["clinics.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("ticket_code"),
        )
        op.create_index("ix_contact_inquiries_clinic_status", "contact_inquiries", ["clinic_id", "status"])
        op.create_index("ix_contact_inquiries_clinic_category", "contact_inquiries", ["clinic_id", "category"])
        op.create_index("ix_contact_inquiries_ticket_code", "contact_inquiries", ["ticket_code"], unique=True)
        op.create_index("ix_contact_inquiries_category", "contact_inquiries", ["category"])
        op.create_index("ix_contact_inquiries_status", "contact_inquiries", ["status"])
        op.create_index("ix_contact_inquiries_created_at", "contact_inquiries", ["created_at"])


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if insp.has_table("contact_inquiries"):
        op.drop_index("ix_contact_inquiries_created_at", table_name="contact_inquiries")
        op.drop_index("ix_contact_inquiries_status", table_name="contact_inquiries")
        op.drop_index("ix_contact_inquiries_category", table_name="contact_inquiries")
        op.drop_index("ix_contact_inquiries_ticket_code", table_name="contact_inquiries")
        op.drop_index("ix_contact_inquiries_clinic_category", table_name="contact_inquiries")
        op.drop_index("ix_contact_inquiries_clinic_status", table_name="contact_inquiries")
        op.drop_table("contact_inquiries")