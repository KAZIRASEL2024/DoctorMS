"""add home sample collection requests

Revision ID: a7b8c9d0e1f2
Revises: f6a7b8c9d0e1
Create Date: 2026-12-01 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = 'a7b8c9d0e1f2'
down_revision: Union[str, None] = 'f6a7b8c9d0e1'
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

    _create_enum("samplerequeststatus", ["PENDING", "ASSIGNED", "COLLECTED", "CANCELLED"])

    if not insp.has_table("home_sample_requests"):
        op.create_table(
            "home_sample_requests",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("clinic_id", sa.UUID(), nullable=False),
            sa.Column("request_code", sa.String(length=30), nullable=False),
            sa.Column("patient_name", sa.String(length=120), nullable=False),
            sa.Column("mobile", sa.String(length=20), nullable=False),
            sa.Column("address", sa.String(length=300), nullable=False),
            sa.Column("city", sa.String(length=120), nullable=False),
            sa.Column("branch", sa.String(length=150), nullable=False),
            sa.Column("pickup_date", sa.String(length=10), nullable=False),
            sa.Column("pickup_time", sa.String(length=10), nullable=False),
            sa.Column("requested_tests", sa.Text(), nullable=True),
            sa.Column("notes", sa.Text(), nullable=True),
            sa.Column("status", postgresql.ENUM("PENDING", "ASSIGNED", "COLLECTED", "CANCELLED", name="samplerequeststatus", create_type=False), server_default="PENDING", nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True),
            sa.ForeignKeyConstraint(["clinic_id"], ["clinics.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("request_code"),
        )
        op.create_index("ix_home_sample_requests_clinic_status", "home_sample_requests", ["clinic_id", "status"])
        op.create_index("ix_home_sample_requests_request_code", "home_sample_requests", ["request_code"], unique=True)
        op.create_index("ix_home_sample_requests_status", "home_sample_requests", ["status"])
        op.create_index("ix_home_sample_requests_created_at", "home_sample_requests", ["created_at"])


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if insp.has_table("home_sample_requests"):
        op.drop_index("ix_home_sample_requests_created_at", table_name="home_sample_requests")
        op.drop_index("ix_home_sample_requests_status", table_name="home_sample_requests")
        op.drop_index("ix_home_sample_requests_request_code", table_name="home_sample_requests")
        op.drop_index("ix_home_sample_requests_clinic_status", table_name="home_sample_requests")
        op.drop_table("home_sample_requests")