"""add_doctor_referral_fields

Revision ID: 62746ca05f7a
Revises: df02746557af
Create Date: 2026-11-30 12:12:01.912783

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '62746ca05f7a'
down_revision: Union[str, None] = 'df02746557af'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table('appointments'):
        return
    existing_cols = {c['name'] for c in inspector.get_columns('appointments')}
    existing_indexes = {idx['name'] for idx in inspector.get_indexes('appointments')}

    with op.batch_alter_table('appointments', schema=None) as batch_op:
        if 'is_referral' not in existing_cols:
            batch_op.add_column(
                sa.Column('is_referral', sa.Boolean(), server_default=sa.text('0'), nullable=False)
            )
        if 'referred_by_doctor_id' not in existing_cols:
            batch_op.add_column(
                sa.Column('referred_by_doctor_id', sa.UUID(), nullable=True)
            )
        if 'referred_by_doctor_name' not in existing_cols:
            batch_op.add_column(
                sa.Column('referred_by_doctor_name', sa.String(length=200), nullable=True)
            )
        if 'referral_reason' not in existing_cols:
            batch_op.add_column(
                sa.Column('referral_reason', sa.Text(), nullable=True)
            )
        if 'carried_forward_prescription_id' not in existing_cols:
            batch_op.add_column(
                sa.Column('carried_forward_prescription_id', sa.UUID(), nullable=True)
            )
        if 'patient_condition_badge' not in existing_cols:
            batch_op.add_column(
                sa.Column('patient_condition_badge', sa.String(length=100), nullable=True)
            )
        if 'referral_handover_data' not in existing_cols:
            batch_op.add_column(
                sa.Column('referral_handover_data', sa.Text(), nullable=True)
            )

        if 'ix_appointments_is_referral' not in existing_indexes:
            batch_op.create_index('ix_appointments_is_referral', ['is_referral'], unique=False)
        if 'ix_appointments_referred_by_doctor_id' not in existing_indexes:
            batch_op.create_index('ix_appointments_referred_by_doctor_id', ['referred_by_doctor_id'], unique=False)
        if 'ix_appointments_carried_forward_prescription_id' not in existing_indexes:
            batch_op.create_index('ix_appointments_carried_forward_prescription_id', ['carried_forward_prescription_id'], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table('appointments'):
        return
    existing_cols = {c['name'] for c in inspector.get_columns('appointments')}
    existing_indexes = {idx['name'] for idx in inspector.get_indexes('appointments')}

    with op.batch_alter_table('appointments', schema=None) as batch_op:
        if 'ix_appointments_carried_forward_prescription_id' in existing_indexes:
            batch_op.drop_index('ix_appointments_carried_forward_prescription_id')
        if 'ix_appointments_referred_by_doctor_id' in existing_indexes:
            batch_op.drop_index('ix_appointments_referred_by_doctor_id')
        if 'ix_appointments_is_referral' in existing_indexes:
            batch_op.drop_index('ix_appointments_is_referral')

        for col_name in [
            'referral_handover_data',
            'patient_condition_badge',
            'carried_forward_prescription_id',
            'referral_reason',
            'referred_by_doctor_name',
            'referred_by_doctor_id',
            'is_referral',
        ]:
            if col_name in existing_cols:
                batch_op.drop_column(col_name)
