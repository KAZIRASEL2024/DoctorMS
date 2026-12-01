"""sync_schema_indexes_and_pg_enums

Revision ID: a1b2c3d4e5f6
Revises: 62746ca05f7a
Create Date: 2026-11-30 16:55:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import ExcludeConstraint

import app.models  # noqa: F401
from app.models.base import Base


# revision identifiers, used by Alembic.
revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, None] = "62746ca05f7a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


_PG_ENUM_VALUES = {
    "appointmentstatus": [
        "PENDING_PAYMENT",
        "SCHEDULED",
        "CONFIRMED",
        "CHECKED_IN",
        "IN_CONSULTATION",
        "COMPLETED",
        "CANCELLED",
        "NO_SHOW",
    ],
    "systemrole": [
        "SUPER_ADMIN",
        "STAFF",
        "PATIENT",
        "NURSE",
        "LAB_ASSISTANT",
        "ACCOUNTANT",
    ],
    "clinicrole": [
        "CLINIC_ADMIN",
        "DOCTOR",
        "RECEPTIONIST",
        "NURSE",
        "LAB_ASSISTANT",
        "ACCOUNTANT",
    ],
    "invoicestatus": [
        "DRAFT",
        "ISSUED",
        "PARTIALLY_PAID",
        "PAID",
        "VOID",
        "REFUNDED",
    ],
}


def _normalize_column_for_dialect(col: sa.Column, dialect_name: str) -> sa.Column:
    """Clones a column definition with dialect-safe DateTime(timezone=True) and defaults."""
    col_type = col.type
    if isinstance(col_type, sa.DateTime) and not getattr(col_type, "timezone", False):
        col_type = sa.DateTime(timezone=True)

    server_default = col.server_default
    if dialect_name == "postgresql" and isinstance(col_type, sa.Boolean) and server_default is not None:
        raw_arg = str(getattr(server_default, "arg", "")).strip()
        if raw_arg in ("0", "'0'"):
            server_default = sa.text("false")
        elif raw_arg in ("1", "'1'"):
            server_default = sa.text("true")

    return sa.Column(
        col.name,
        col_type,
        nullable=col.nullable,
        server_default=server_default,
    )


def upgrade() -> None:
    bind = op.get_bind()
    dialect_name = bind.dialect.name
    inspector = sa.inspect(bind)

    # 1. PostgreSQL-specific extensions & native ENUM synchronization
    if dialect_name == "postgresql":
        op.execute(sa.text("CREATE EXTENSION IF NOT EXISTS btree_gist"))
        op.execute(sa.text("CREATE EXTENSION IF NOT EXISTS pgcrypto"))

        with op.get_context().autocommit_block():
            for enum_name, values in _PG_ENUM_VALUES.items():
                exists = bind.execute(
                    sa.text("SELECT 1 FROM pg_type WHERE typname = :t"),
                    {"t": enum_name},
                ).scalar()
                if exists:
                    for val in values:
                        op.execute(
                            sa.text(
                                f"ALTER TYPE {enum_name} ADD VALUE IF NOT EXISTS '{val}'"
                            )
                        )

    # 2. Ensure all baseline tables exist on fresh databases (SQLite & PostgreSQL)
    existing_tables = set(inspector.get_table_names())
    missing_tables = [t for t in Base.metadata.sorted_tables if t.name not in existing_tables]
    if missing_tables:
        saved_constraints = None
        saved_bool_defaults = []
        saved_indexes = []
        appt_table = Base.metadata.tables.get("appointments")
        if dialect_name == "sqlite" and appt_table is not None:
            saved_constraints = set(appt_table.constraints)
            appt_table.constraints = {
                c for c in appt_table.constraints if not isinstance(c, ExcludeConstraint)
            }
        for tbl in missing_tables:
            seen_idx_names = set()
            unique_indexes = set()
            has_dups = False
            for idx in tbl.indexes:
                if idx.name and idx.name in seen_idx_names:
                    has_dups = True
                    continue
                if idx.name:
                    seen_idx_names.add(idx.name)
                unique_indexes.add(idx)
            if has_dups:
                saved_indexes.append((tbl, set(tbl.indexes)))
                tbl.indexes = unique_indexes

            if dialect_name == "postgresql":
                for col in tbl.columns:
                    if isinstance(col.type, sa.Boolean) and col.server_default is not None:
                        raw_arg = str(getattr(col.server_default, "arg", "")).strip()
                        if raw_arg in ("0", "'0'"):
                            saved_bool_defaults.append((col, col.server_default))
                            col.server_default = sa.text("false")
                        elif raw_arg in ("1", "'1'"):
                            saved_bool_defaults.append((col, col.server_default))
                            col.server_default = sa.text("true")

        try:
            Base.metadata.create_all(bind=bind, tables=missing_tables, checkfirst=True)
        finally:
            if saved_constraints is not None and appt_table is not None:
                appt_table.constraints = saved_constraints
            for col, orig_default in saved_bool_defaults:
                col.server_default = orig_default
            for tbl, orig_indexes in saved_indexes:
                tbl.indexes = orig_indexes

    # 3. Synchronize any missing columns and indexes across all model tables
    inspector = sa.inspect(bind)
    for table in Base.metadata.sorted_tables:
        if not inspector.has_table(table.name):
            continue

        existing_cols = {c["name"] for c in inspector.get_columns(table.name)}
        missing_cols = [c for c in table.columns if c.name not in existing_cols]
        if missing_cols:
            if dialect_name == "sqlite":
                with op.batch_alter_table(table.name, schema=None) as batch_op:
                    for col in missing_cols:
                        batch_op.add_column(_normalize_column_for_dialect(col, dialect_name))
            else:
                for col in missing_cols:
                    op.add_column(table.name, _normalize_column_for_dialect(col, dialect_name))

        existing_indexes = {idx["name"] for idx in inspector.get_indexes(table.name)}
        for idx in table.indexes:
            if idx.name and idx.name not in existing_indexes:
                col_names = [c.name for c in idx.columns]
                if col_names:
                    op.create_index(
                        idx.name,
                        table.name,
                        col_names,
                        unique=bool(idx.unique),
                    )
                    existing_indexes.add(idx.name)

    # 4. Ensure deferred circular ForeignKeys (use_alter=True) exist on PostgreSQL upgrades
    if dialect_name == "postgresql":
        deferred_fk_specs = [
            ("invoices", "fk_invoices_nurse_booking_id", "nurse_bookings", ["nurse_booking_id"], ["id"], "SET NULL"),
            ("appointments", "fk_appointments_carried_forward_prescription_id", "prescriptions", ["carried_forward_prescription_id"], ["id"], "SET NULL"),
        ]
        for tbl_name, fk_name, ref_tbl, local_cols, remote_cols, ondelete in deferred_fk_specs:
            if inspector.has_table(tbl_name) and inspector.has_table(ref_tbl):
                existing_fks = {fk.get("name") for fk in inspector.get_foreign_keys(tbl_name)}
                if fk_name not in existing_fks:
                    op.create_foreign_key(
                        fk_name,
                        tbl_name,
                        ref_tbl,
                        local_cols,
                        remote_cols,
                        ondelete=ondelete,
                    )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    indexes_to_drop = [
        ("patient_lab_reports", "ix_patient_lab_reports_test_name"),
        ("patient_lab_reports", "ix_patient_lab_reports_patient_id"),
        ("patient_lab_reports", "ix_patient_lab_reports_patient"),
        ("patient_lab_reports", "ix_patient_lab_reports_lab_test_id"),
        ("patient_lab_reports", "ix_patient_lab_reports_invoice_id"),
        ("patient_lab_reports", "ix_patient_lab_reports_created_at"),
        ("patient_lab_reports", "ix_patient_lab_reports_clinic_id"),
        ("nurse_bookings", "ix_nurse_bookings_payment_status"),
        ("nurse_bookings", "ix_nurse_bookings_overtime_invoice_id"),
        ("nurse_bookings", "ix_nurse_bookings_duty_status"),
        ("invoices", "ix_invoices_unit_id"),
        ("invoices", "ix_invoices_payment_status"),
        ("invoices", "ix_invoices_nurse_booking_id"),
        ("invoices", "ix_invoices_doctor_id"),
        ("invoices", "ix_invoices_bill_type"),
        ("appointments", "ix_appointments_scheduled_date"),
        ("appointments", "ix_appointments_payment_status"),
    ]
    for table_name, index_name in indexes_to_drop:
        if not inspector.has_table(table_name):
            continue
        existing_indexes = {idx["name"] for idx in inspector.get_indexes(table_name)}
        if index_name in existing_indexes:
            op.drop_index(index_name, table_name=table_name)
