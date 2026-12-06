"""add doctor commission and referral tracking

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2026-12-01 12:45:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = 'd4e5f6a7b8c9'
down_revision: Union[str, None] = 'c3d4e5f6a7b8'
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

    if insp.has_table("doctor_profiles"):
        existing = {c["name"] for c in insp.get_columns("doctor_profiles")}
        with op.batch_alter_table("doctor_profiles", schema=None) as batch_op:
            if "lab_commission_percent" not in existing:
                batch_op.add_column(sa.Column("lab_commission_percent", sa.Numeric(5, 2), server_default="0", nullable=False))
            if "consultation_commission_percent" not in existing:
                batch_op.add_column(sa.Column("consultation_commission_percent", sa.Numeric(5, 2), server_default="0", nullable=False))

    if insp.has_table("invoices"):
        inv_cols = {c["name"] for c in insp.get_columns("invoices")}
        with op.batch_alter_table("invoices", schema=None) as batch_op:
            if "referred_by_doctor_id" not in inv_cols:
                batch_op.add_column(sa.Column("referred_by_doctor_id", sa.UUID(), nullable=True))
                batch_op.create_foreign_key("fk_invoices_referred_by_doctor", "doctor_profiles", ["referred_by_doctor_id"], ["id"], ondelete="SET NULL")
            if "referred_by_referral_doctor_id" not in inv_cols:
                batch_op.add_column(sa.Column("referred_by_referral_doctor_id", sa.UUID(), nullable=True))

    if not _enum_exists(insp, "commissionservicetype"):
        _create_enum("commissionservicetype", ["LAB_TEST", "CONSULTATION", "PROCEDURE"])
    if not _enum_exists(insp, "commissionstatus"):
        _create_enum("commissionstatus", ["ACCRUED", "PAID", "CANCELLED"])

    if not insp.has_table("referral_doctors"):
        op.create_table(
            "referral_doctors",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("clinic_id", sa.UUID(), nullable=False),
            sa.Column("name", sa.String(length=150), nullable=False),
            sa.Column("degree", sa.String(length=150), nullable=True),
            sa.Column("phone", sa.String(length=50), nullable=True),
            sa.Column("clinic_hospital_name", sa.String(length=200), nullable=True),
            sa.Column("default_lab_commission_percent", sa.Numeric(5, 2), server_default="0", nullable=False),
            sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True),
            sa.ForeignKeyConstraint(["clinic_id"], ["clinics.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_referral_doctors_clinic_name", "referral_doctors", ["clinic_id", "name"])

    if not insp.has_table("doctor_commission_ledger"):
        op.create_table(
            "doctor_commission_ledger",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("clinic_id", sa.UUID(), nullable=False),
            sa.Column("doctor_id", sa.UUID(), nullable=True),
            sa.Column("referral_doctor_id", sa.UUID(), nullable=True),
            sa.Column("invoice_id", sa.UUID(), nullable=True),
            sa.Column("patient_id", sa.UUID(), nullable=True),
            sa.Column("service_type", postgresql.ENUM("LAB_TEST", "CONSULTATION", "PROCEDURE", name="commissionservicetype", create_type=False), nullable=False),
            sa.Column("gross_amount", sa.Numeric(12, 2), server_default="0", nullable=False),
            sa.Column("net_bill_amount", sa.Numeric(12, 2), server_default="0", nullable=False),
            sa.Column("commission_percent", sa.Numeric(5, 2), server_default="0", nullable=False),
            sa.Column("commission_amount", sa.Numeric(12, 2), server_default="0", nullable=False),
            sa.Column("status", postgresql.ENUM("ACCRUED", "PAID", "CANCELLED", name="commissionstatus", create_type=False), server_default="ACCRUED", nullable=False),
            sa.Column("settled_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("settled_by", sa.UUID(), nullable=True),
            sa.Column("notes", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True),
            sa.ForeignKeyConstraint(["doctor_id"], ["doctor_profiles.id"], ondelete="SET NULL"),
            sa.ForeignKeyConstraint(["referral_doctor_id"], ["referral_doctors.id"], ondelete="SET NULL"),
            sa.ForeignKeyConstraint(["invoice_id"], ["invoices.id"], ondelete="SET NULL"),
            sa.ForeignKeyConstraint(["patient_id"], ["patients.id"], ondelete="SET NULL"),
            sa.ForeignKeyConstraint(["settled_by"], ["users.id"], ondelete="SET NULL"),
            sa.ForeignKeyConstraint(["clinic_id"], ["clinics.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_commission_ledger_clinic_status", "doctor_commission_ledger", ["clinic_id", "status"])
        op.create_index("ix_commission_ledger_doctor_status", "doctor_commission_ledger", ["doctor_id", "status"])
        op.create_index("ix_commission_ledger_referral_status", "doctor_commission_ledger", ["referral_doctor_id", "status"])


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if insp.has_table("doctor_commission_ledger"):
        op.drop_index("ix_commission_ledger_referral_status", table_name="doctor_commission_ledger")
        op.drop_index("ix_commission_ledger_doctor_status", table_name="doctor_commission_ledger")
        op.drop_index("ix_commission_ledger_clinic_status", table_name="doctor_commission_ledger")
        op.drop_table("doctor_commission_ledger")
    if insp.has_table("referral_doctors"):
        op.drop_index("ix_referral_doctors_clinic_name", table_name="referral_doctors")
        op.drop_table("referral_doctors")
    if insp.has_table("doctor_profiles"):
        existing = {c["name"] for c in insp.get_columns("doctor_profiles")}
        with op.batch_alter_table("doctor_profiles", schema=None) as batch_op:
            if "consultation_commission_percent" in existing:
                batch_op.drop_column("consultation_commission_percent")
            if "lab_commission_percent" in existing:
                batch_op.drop_column("lab_commission_percent")