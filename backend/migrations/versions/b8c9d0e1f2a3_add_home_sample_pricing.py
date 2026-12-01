"""add home sample collection pricing + whatsapp columns

Revision ID: b8c9d0e1f2a3
Revises: a7b8c9d0e1f2
Create Date: 2026-12-01 16:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = 'b8c9d0e1f2a3'
down_revision: Union[str, None] = 'a7b8c9d0e1f2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_enum_values(name: str, values):
    """Idempotently add values to a PostgreSQL ENUM type.

    ``ALTER TYPE ... ADD VALUE IF NOT EXISTS`` runs directly (PostgreSQL 12+
    permits it inside the migration transaction; the new values are simply not
    referenced until a later statement/commit). It must NOT be wrapped in a
    ``DO $$`` block, which would fail with "cannot run inside a function".
    """
    for value in values:
        op.execute(sa.text(f"ALTER TYPE {name} ADD VALUE IF NOT EXISTS '{value}'"))


def _add_column(insp, table: str, name: str, column: sa.Column):
    if insp.has_table(table) and not any(col["name"] == name for col in insp.get_columns(table)):
        op.add_column(table, column)


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    _add_enum_values("samplerequeststatus", ["CONFIRMED", "COMPLETED"])

    _add_column(insp, "home_sample_requests", "selected_tests", sa.Column("selected_tests", sa.Text(), nullable=True))
    _add_column(insp, "home_sample_requests", "home_collection_fee", sa.Column("home_collection_fee", sa.Numeric(10, 2), server_default="0", nullable=False))
    _add_column(insp, "home_sample_requests", "estimated_total", sa.Column("estimated_total", sa.Numeric(10, 2), server_default="0", nullable=False))
    _add_column(insp, "home_sample_requests", "assigned_to", sa.Column("assigned_to", sa.String(length=120), nullable=True))
    _add_column(insp, "home_sample_requests", "whatsapp_sent_at", sa.Column("whatsapp_sent_at", sa.DateTime(timezone=True), nullable=True))

    # Widen pickup_time so slot ranges like "04:00 PM - 06:00 PM" fit.
    if insp.has_table("home_sample_requests"):
        op.execute(
            sa.text(
                "ALTER TABLE home_sample_requests "
                "ALTER COLUMN pickup_time TYPE VARCHAR(50)"
            )
        )


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if insp.has_table("home_sample_requests"):
        existing = {col["name"] for col in insp.get_columns("home_sample_requests")}
        for name in ("whatsapp_sent_at", "assigned_to", "estimated_total", "home_collection_fee", "selected_tests"):
            if name in existing:
                op.drop_column("home_sample_requests", name)