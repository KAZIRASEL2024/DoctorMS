"""Appointment and Queue Token Pydantic v2 schemas."""
import uuid
from typing import Optional, List
from datetime import datetime, date
from pydantic import BaseModel, Field, field_validator
from app.models.appointment import AppointmentStatus, AppointmentType, QueueStatus


class AppointmentCreate(BaseModel):
    patient_id: Optional[str] = None
    doctor_id: str
    appointment_type: AppointmentType = AppointmentType.IN_PERSON
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    scheduled_date: Optional[str] = None
    time_slot: Optional[str] = None
    reason_for_visit: Optional[str] = None
    internal_notes: Optional[str] = None
    payment_method: Optional[str] = None
    paid_amount: Optional[float] = None
    transaction_ref: Optional[str] = None

    @field_validator("appointment_type", mode="before")
    @classmethod
    def normalize_appointment_type(cls, v):
        if v is None or v == "":
            return AppointmentType.IN_PERSON
        if isinstance(v, AppointmentType):
            return v
        val = str(v).strip().upper()
        if "FOLLOW" in val:
            return AppointmentType.FOLLOW_UP
        if "TELE" in val:
            return AppointmentType.TELECONSULTATION
        if "WALK" in val:
            return AppointmentType.WALK_IN
        if "EMERG" in val:
            return AppointmentType.EMERGENCY
        if val in ("NEW_CONSULTATION", "CONSULTATION", "IN_PERSON"):
            return AppointmentType.IN_PERSON
        try:
            return AppointmentType(val)
        except Exception:
            return AppointmentType.IN_PERSON


class AdminAppointmentBookRequest(BaseModel):
    # Patient Demographics
    patient_id: Optional[uuid.UUID] = None
    mrn: Optional[str] = None
    first_name: str = Field(min_length=1, max_length=100)
    middle_name: Optional[str] = None
    last_name: str = Field(min_length=1, max_length=100)
    gender: str = "MALE"
    date_of_birth: date
    blood_group: Optional[str] = "UNKNOWN"
    phone: str = Field(min_length=5, max_length=50)
    email: Optional[str] = None
    address_line: str = Field(min_length=1, max_length=255)

    # Medical History & Baseline
    chronic_conditions: Optional[List[str]] = Field(default_factory=list)
    current_medications: Optional[str] = None
    allergies: Optional[List[str]] = Field(default_factory=list)
    notes: Optional[str] = None

    # Emergency Contact
    emergency_contact_name: str = Field(min_length=1, max_length=100)
    emergency_contact_relation: str = Field(min_length=1, max_length=50)
    emergency_contact_phone: str = Field(min_length=5, max_length=50)

    # Doctor & Schedule
    doctor_id: uuid.UUID
    appointment_date: Optional[date] = None
    start_time: datetime
    end_time: datetime
    visit_type: Optional[str] = "NEW_CONSULTATION"
    reason_for_visit: str = Field(min_length=1)
    internal_notes: Optional[str] = None


class AppointmentStatusUpdate(BaseModel):
    status: AppointmentStatus
    cancellation_reason: Optional[str] = None
    force: Optional[bool] = False


class AppointmentCancelRequest(BaseModel):
    cancellation_reason: Optional[str] = None
    reason: Optional[str] = None


class AppointmentRescheduleRequest(BaseModel):
    new_start_time: datetime
    new_end_time: Optional[datetime] = None
    reason: Optional[str] = "Doctor rescheduled appointment slot"


class AppointmentNoShowSwapRequest(BaseModel):
    swap_with_appointment_id: Optional[uuid.UUID] = None
    cancellation_reason: Optional[str] = "Patient No-Show"


class ReferralMedicationItem(BaseModel):
    medicine_id: Optional[uuid.UUID] = None
    medicine_name: str
    generic_name: Optional[str] = None
    dosage: Optional[str] = "1 tab"
    frequency: Optional[str] = "1-0-1"
    duration: Optional[str] = "5 days"
    meal_timing: Optional[str] = "AFTER_MEAL"
    instructions: Optional[str] = None


class ReferralLabTestItem(BaseModel):
    lab_test_id: Optional[str] = None
    test_name: str
    test_code: Optional[str] = None
    category: Optional[str] = None
    fee_bdt: Optional[float] = 0.0
    notes: Optional[str] = None


class DoctorReferralRequest(BaseModel):
    patient_id: str
    target_doctor_id: str
    source_appointment_id: Optional[uuid.UUID] = None
    scheduled_date: Optional[str] = None
    time_slot: Optional[str] = None
    referral_reason: str = Field(..., min_length=2)
    diagnosis: Optional[str] = None
    symptoms: Optional[str] = None
    vitals: Optional[dict] = None
    bed_assignment: Optional[str] = None
    general_advice: Optional[str] = None
    carried_forward_prescription_id: Optional[uuid.UUID] = None
    medications: Optional[List[ReferralMedicationItem]] = None
    lab_tests: Optional[List[ReferralLabTestItem]] = None
    complete_source_appointment: bool = True


class QueueTokenResponse(BaseModel):
    id: uuid.UUID
    appointment_id: uuid.UUID
    doctor_id: uuid.UUID
    queue_date: date
    token_number: int
    token_code: str
    status: QueueStatus
    check_in_time: datetime
    called_time: Optional[datetime] = None
    consultation_start_time: Optional[datetime] = None

    class Config:
        from_attributes = True


class AppointmentResponse(BaseModel):
    id: uuid.UUID
    clinic_id: uuid.UUID
    patient_id: uuid.UUID
    doctor_id: uuid.UUID
    appointment_number: str
    appointment_type: AppointmentType
    status: AppointmentStatus
    scheduled_date: Optional[str] = None
    time_slot: Optional[str] = None
    start_time: datetime
    end_time: datetime
    reason_for_visit: Optional[str] = None
    patient_name: Optional[str] = None
    patient_mrn: Optional[str] = None
    patient_phone: Optional[str] = None
    patient_gender: Optional[str] = None
    patient_dob: Optional[date] = None
    patient_age: Optional[int] = None
    doctor_name: Optional[str] = None
    doctor_specialty: Optional[str] = None
    doctor_avatar: Optional[str] = None
    chamber_location: Optional[str] = None
    serial_number: Optional[int] = None
    serial_code: Optional[str] = None
    payment_status: Optional[str] = None
    paid_amount: float = 0.0
    payment_method: Optional[str] = None
    transaction_ref: Optional[str] = None
    payment_expires_at: Optional[str] = None
    consultation_fee_bdt: float = 0.0
    is_referral: bool = False
    referred_by_doctor_id: Optional[uuid.UUID] = None
    referred_by_doctor_name: Optional[str] = None
    referral_reason: Optional[str] = None
    carried_forward_prescription_id: Optional[uuid.UUID] = None
    patient_condition_badge: Optional[str] = None
    carried_forward_diagnosis: Optional[str] = None
    carried_forward_symptoms: Optional[str] = None
    carried_forward_vitals: Optional[dict] = None
    carried_forward_bed_assignment: Optional[str] = None
    carried_forward_advice: Optional[str] = None
    carried_forward_medications: List[ReferralMedicationItem] = Field(default_factory=list)
    carried_forward_lab_tests: List[ReferralLabTestItem] = Field(default_factory=list)
    queue_token: Optional[QueueTokenResponse] = None
    created_at: datetime

    class Config:
        from_attributes = True


class LiveQueueItem(BaseModel):
    token_id: uuid.UUID
    token_code: str
    token_number: int
    appointment_id: uuid.UUID
    patient_name: str
    doctor_name: str
    status: QueueStatus
    wait_time_minutes: int
    check_in_time: datetime


class PublicDoctorSummary(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    name: str
    specialty: str
    chamber_room: Optional[str] = None
    visiting_hours: Optional[str] = None
    consultation_fee: Optional[float] = None


class PublicQueueToken(BaseModel):
    token_id: uuid.UUID
    token_code: str
    token_number: int
    appointment_id: uuid.UUID
    patient_display_name: str
    time_slot: Optional[str] = None
    status: str  # IN_CONSULTATION | NEXT | WAITING | COMPLETED
    wait_time_minutes: int = 0


class PublicDoctorQueueResponse(BaseModel):
    doctors: List[PublicDoctorSummary]
    selected_doctor: Optional[PublicDoctorSummary] = None
    now_serving_token: Optional[str] = None
    total_queued: int = 0
    queue_date: str
    queue: List[PublicQueueToken] = []


class CallNextRequest(BaseModel):
    doctor_id: uuid.UUID
    queue_date: Optional[date] = None


class DoctorQueueToken(BaseModel):
    token_id: uuid.UUID
    token_code: str
    token_number: int
    appointment_id: uuid.UUID
    patient_display_name: str
    patient_mrn: Optional[str] = None
    patient_phone: Optional[str] = None
    time_slot: Optional[str] = None
    status: str
    wait_time_minutes: int = 0
    check_in_time: Optional[datetime] = None


class DoctorQueueResponse(BaseModel):
    doctor_id: uuid.UUID
    doctor_name: str
    chamber_room: Optional[str] = None
    queue_date: str
    now_serving_token: Optional[str] = None
    total_queued: int = 0
    queue: List[DoctorQueueToken] = []


class PatientQueueAppointment(BaseModel):
    appointment_id: uuid.UUID
    appointment_number: str
    doctor_id: uuid.UUID
    doctor_name: str
    doctor_specialty: Optional[str] = None
    chamber_room: Optional[str] = None
    queue_date: str
    time_slot: Optional[str] = None
    status: str
    my_token_number: Optional[int] = None
    token_code: Optional[str] = None
    now_serving_token: Optional[str] = None
    patients_ahead: int = 0
    estimated_wait_minutes: int = 0
    queue: List[DoctorQueueToken] = []


class PatientQueueResponse(BaseModel):
    patient_id: uuid.UUID
    patient_name: str
    appointments: List[PatientQueueAppointment] = []
