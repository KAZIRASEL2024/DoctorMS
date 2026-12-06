"""add partial due discount approval and refund tracking

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-12-01 12:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'c3d4e5f6a7b8'
down_revision: Union[str, None] = 'b2c3d4e5f6a7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _enum_exists(insp, name):
    try:
        return name in {e["name"] for e in insp.get_enums()}
    except Exception:
        return False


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

    # Create discount approval enum type if missing (idempotent)
    _create_enum("discountapprovalstatus", ["NONE", "PENDING_ADMIN", "APPROVED", "REJECTED"])

    if insp.has_table("invoices"):
        existing = {c["name"] for c in insp.get_columns("invoices")}
        with op.batch_alter_table("invoices", schema=None) as batch_op:
            if "subtotal_amount" not in existing:
                batch_op.add_column(sa.Column("subtotal_amount", sa.Numeric(12, 2), server_default="0", nullable=False))
            if "discount_percent" not in existing:
                batch_op.add_column(sa.Column("discount_percent", sa.Numeric(5, 2), server_default="0", nullable=False))
            if "discount_approved_by" not in existing:
                batch_op.add_column(sa.Column("discount_approved_by", sa.UUID(), nullable=True))
                batch_op.create_foreign_key("fk_invoices_discount_approved_by", "users", ["discount_approved_by"], ["id"], ondelete="SET NULL")
            if "discount_approval_status" not in existing:
                batch_op.add_column(
                    sa.Column(
                        "discount_approval_status",
                        postgresql.ENUM("NONE", "PENDING_ADMIN", "APPROVED", "REJECTED", name="discountapprovalstatus", create_type=False),
                        server_default="NONE",
                        nullable=False,
                    )
                )
            if "net_total_amount" not in existing:
                batch_op.add_column(sa.Column("net_total_amount", sa.Numeric(12, 2), server_default="0", nullable=False))
            if "due_amount" not in existing:
                batch_op.add_column(sa.Column("due_amount", sa.Numeric(12, 2), server_default="0", nullable=False))
            if "cancelled_by" not in existing:
                batch_op.add_column(sa.Column("cancelled_by", sa.UUID(), nullable=True))
                batch_op.create_foreign_key("fk_invoices_cancelled_by", "users", ["cancelled_by"], ["id"], ondelete="SET NULL")
            if "cancelled_at" not in existing:
                batch_op.add_column(sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True))
            if "cancel_reason" not in existing:
                batch_op.add_column(sa.Column("cancel_reason", sa.Text(), nullable=True))
            if "refund_amount" not in existing:
                batch_op.add_column(sa.Column("refund_amount", sa.Numeric(12, 2), server_default="0", nullable=False))
            if "refund_method" not in existing:
                batch_op.add_column(sa.Column("refund_method", sa.String(length=50), nullable=True))
            if "refunded_by" not in existing:
                batch_op.add_column(sa.Column("refunded_by", sa.UUID(), nullable=True))
                batch_op.create_foreign_key("fk_invoices_refunded_by", "users", ["refunded_by"], ["id"], ondelete="SET NULL")
            if "refunded_at" not in existing:
                batch_op.add_column(sa.Column("refunded_at", sa.DateTime(timezone=True), nullable=True))

    # New enum values on the existing native invoice status enum
    if insp.has_table("invoices") and _enum_exists(insp, "invoicestatus"):
        op.execute("ALTER TYPE invoicestatus ADD VALUE IF NOT EXISTS 'UNPAID'")
        op.execute("ALTER TYPE invoicestatus ADD VALUE IF NOT EXISTS 'PARTIAL'")
        op.execute("ALTER TYPE invoicestatus ADD VALUE IF NOT EXISTS 'PENDING_DISCOUNT_APPROVAL'")
        op.execute("ALTER TYPE invoicestatus ADD VALUE IF NOT EXISTS 'CANCELLED'")

    if not insp.has_table("invoice_cancellation_logs"):
        op.create_table(
            "invoice_cancellation_logs",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("clinic_id", sa.UUID(), nullable=False),
            sa.Column("invoice_id", sa.UUID(), nullable=False),
            sa.Column("patient_id", sa.UUID(), nullable=True),
            sa.Column("cancelled_by", sa.UUID(), nullable=True),
            sa.Column("action", sa.String(length=20), nullable=False),
            sa.Column("reason", sa.Text(), nullable=False),
            sa.Column("refund_amount", sa.Numeric(12, 2), server_default="0", nullable=False),
            sa.Column("refund_method", sa.String(length=50), nullable=True),
            sa.Column("ip_address", sa.String(length=50), nullable=True),
            sa.Column("actor_name", sa.String(length=255), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True),
            sa.ForeignKeyConstraint(["invoice_id"], ["invoices.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["patient_id"], ["patients.id"], ondelete="SET NULL"),
            sa.ForeignKeyConstraint(["cancelled_by"], ["users.id"], ondelete="SET NULL"),
            sa.ForeignKeyConstraint(["clinic_id"], ["clinics.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_cancellation_logs_clinic_date", "invoice_cancellation_logs", ["clinic_id", "created_at"])
        op.create_index("ix_invoice_cancellation_logs_invoice_id", "invoice_cancellation_logs", ["invoice_id"])
        op.create_index("ix_invoice_cancellation_logs_patient_id", "invoice_cancellation_logs", ["patient_id"])
        op.create_index("ix_invoice_cancellation_logs_created_at", "invoice_cancellation_logs", ["created_at"])


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if insp.has_table("invoice_cancellation_logs"):
        op.drop_index("ix_invoice_cancellation_logs_created_at", table_name="invoice_cancellation_logs")
        op.drop_index("ix_invoice_cancellation_logs_patient_id", table_name="invoice_cancellation_logs")
        op.drop_index("ix_invoice_cancellation_logs_invoice_id", table_name="invoice_cancellation_logs")
        op.drop_index("ix_cancellation_logs_clinic_date", table_name="invoice_cancellation_logs")
        op.drop_table("invoice_cancellation_logs")

    if insp.has_table("invoices"):
        existing = {c["name"] for c in insp.get_columns("invoices")}
        with op.batch_alter_table("invoices", schema=None) as batch_op:
            for col in [
                "refunded_at", "refunded_by", "refund_method", "refund_amount",
                "cancel_reason", "cancelled_at", "cancelled_by", "due_amount",
                "net_total_amount", "discount_approval_status", "discount_approved_by",
                "discount_percent", "subtotal_amount",
            ]:
                if col in existing:
                    batch_op.drop_column(col)