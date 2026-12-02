"""add_patient_concurrent_booking_constraint

Revision ID: f7a8b9c0d1e2
Revises: a1b2c3d4e5f6
Create Date: 2026-12-02 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f7a8b9c0d1e2'
down_revision: Union[str, None] = 'b8c9d0e1f2a3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    dialect_name = bind.dialect.name

    if dialect_name == "postgresql":
        # Ensure btree_gist extension exists (idempotent)
        op.execute(sa.text("CREATE EXTENSION IF NOT EXISTS btree_gist"))

        # Add patient concurrent booking ExcludeConstraint if not already present
        exists = bind.execute(
            sa.text("""
                SELECT 1 FROM pg_constraint
                WHERE conname = 'prevent_patient_concurrent_appointment_overlap'
            """)
        ).scalar()

        if not exists:
            op.execute(sa.text("""
                ALTER TABLE appointments
                ADD CONSTRAINT prevent_patient_concurrent_appointment_overlap
                EXCLUDE USING gist (
                    clinic_id WITH =,
                    patient_id WITH =,
                    tstzrange(start_time, end_time) WITH &&
                )
                WHERE (status NOT IN ('CANCELLED', 'NO_SHOW'))
            """))


def downgrade() -> None:
    bind = op.get_bind()
    dialect_name = bind.dialect.name

    if dialect_name == "postgresql":
        exists = bind.execute(
            sa.text("""
                SELECT 1 FROM pg_constraint
                WHERE conname = 'prevent_patient_concurrent_appointment_overlap'
            """)
        ).scalar()

        if exists:
            op.execute(sa.text("""
                ALTER TABLE appointments
                DROP CONSTRAINT prevent_patient_concurrent_appointment_overlap
            """))
