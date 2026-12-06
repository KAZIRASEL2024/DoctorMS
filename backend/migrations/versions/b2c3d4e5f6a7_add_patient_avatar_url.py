"""add_patient_avatar_url

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-12-01 12:50:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b2c3d4e5f6a7'
down_revision: Union[str, None] = 'a1b2c3d4e5f6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table('patients'):
        return
    existing_cols = {c['name'] for c in inspector.get_columns('patients')}
    if 'avatar_url' not in existing_cols:
        with op.batch_alter_table('patients', schema=None) as batch_op:
            batch_op.add_column(
                sa.Column('avatar_url', sa.String(length=1000), nullable=True)
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table('patients'):
        return
    existing_cols = {c['name'] for c in inspector.get_columns('patients')}
    if 'avatar_url' in existing_cols:
        with op.batch_alter_table('patients', schema=None) as batch_op:
            batch_op.drop_column('avatar_url')