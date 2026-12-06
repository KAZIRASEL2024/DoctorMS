"""add daily cash closing and shift handover

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
Create Date: 2026-12-01 13:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = 'e5f6a7b8c9d0'
down_revision: Union[str, None] = 'd4e5f6a7b8c9'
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

    _create_enum("shiftname", ["MORNING", "EVENING", "NIGHT", "FULL_DAY"])
    _create_enum("shiftclosingstatus", ["SUBMITTED", "VERIFIED", "DISCREPANCY_FLAGGED"])

    if not insp.has_table("cash_shift_closings"):
        op.create_table(
            "cash_shift_closings",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("clinic_id", sa.UUID(), nullable=False),
            sa.Column("staff_user_id", sa.UUID(), nullable=False),
            sa.Column("shift_name", postgresql.ENUM("MORNING", "EVENING", "NIGHT", "FULL_DAY", name="shiftname", create_type=False), nullable=False),
            sa.Column("shift_start_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("shift_end_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("opening_cash_float", sa.Numeric(12, 2), server_default="0", nullable=False),
            sa.Column("expected_cash_amount", sa.Numeric(12, 2), server_default="0", nullable=False),
            sa.Column("expected_bkash_amount", sa.Numeric(12, 2), server_default="0", nullable=False),
            sa.Column("expected_card_amount", sa.Numeric(12, 2), server_default="0", nullable=False),
            sa.Column("expected_bank_amount", sa.Numeric(12, 2), server_default="0", nullable=False),
            sa.Column("total_refunds_deducted", sa.Numeric(12, 2), server_default="0", nullable=False),
            sa.Column("declared_cash_amount", sa.Numeric(12, 2), server_default="0", nullable=False),
            sa.Column("declared_bkash_amount", sa.Numeric(12, 2), server_default="0", nullable=False),
            sa.Column("declared_card_amount", sa.Numeric(12, 2), server_default="0", nullable=False),
            sa.Column("variance_amount", sa.Numeric(12, 2), server_default="0", nullable=False),
            sa.Column("notes", sa.Text(), nullable=True),
            sa.Column("status", postgresql.ENUM("SUBMITTED", "VERIFIED", "DISCREPANCY_FLAGGED", name="shiftclosingstatus", create_type=False), server_default="SUBMITTED", nullable=False),
            sa.Column("verified_by", sa.UUID(), nullable=True),
            sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True),
            sa.ForeignKeyConstraint(["clinic_id"], ["clinics.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["staff_user_id"], ["users.id"], ondelete="SET NULL"),
            sa.ForeignKeyConstraint(["verified_by"], ["users.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_cash_shift_closings_clinic_date", "cash_shift_closings", ["clinic_id", "created_at"])
        op.create_index("ix_cash_shift_closings_staff", "cash_shift_closings", ["clinic_id", "staff_user_id"])


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if insp.has_table("cash_shift_closings"):
        op.drop_index("ix_cash_shift_closings_staff", table_name="cash_shift_closings")
        op.drop_index("ix_cash_shift_closings_clinic_date", table_name="cash_shift_closings")
        op.drop_table("cash_shift_closings")