"""Doctor profiles, schedules, leaves, and slot query schemas."""
import re
import uuid
from typing import Optional, List
from datetime import time, date, datetime
from pydantic import BaseModel, Field, field_validator
from app.models.doctor import LeaveStatus


# --- Shared doctor-profile field validators (enforced on create/update) ---
_NAME_ALPHA_RE = re.compile(r"[^\W\d_]", re.UNICODE)  # any letter (unicode-aware)
_PHONE_RE = re.compile(r"^01\d{9}$")
_LICENSE_RE = re.compile(r"^[A-Za-z0-9-]+$")


def _validate_person_name(value: Optional[str], field_label: str) -> Optional[str]:
    if value is None:
        return value
    cleaned = value.strip()
    non_ws = re.sub(r"\s", "", cleaned)
    if len(non_ws) < 2:
        raise ValueError(f"{field_label} must be at least 2 non-whitespace characters")
    if not _NAME_ALPHA_RE.search(cleaned):
        raise ValueError(f"{field_label} cannot be purely numeric or symbols; it must contain letters")
    return cleaned


def _validate_phone(value: Optional[str]) -> Optional[str]:
    if value is None:
        return value
    cleaned = re.sub(r"\s", "", value.strip())
    if not _PHONE_RE.match(cleaned):
        raise ValueError("Official phone must be exactly 11 digits and start with 01 (e.g., 01712345678)")
    return cleaned


def _validate_specialization(value: Optional[str]) -> Optional[str]:
    if value is None:
        return value
    cleaned = value.strip()
    if len(cleaned) < 2:
        raise ValueError("Clinical specialization must be at least 2 characters")
    return cleaned


def _validate_license(value: Optional[str]) -> Optional[str]:
    if value is None:
        return value
    cleaned = value.strip()
    if len(cleaned) < 4:
        raise ValueError("Medical license number must be at least 4 characters")
    if not _LICENSE_RE.match(cleaned):
        raise ValueError("Medical license number must be alphanumeric/hyphen format (e.g., BMDC-A-12345)")
    return cleaned


def _validate_qualifications(value: Optional[str]) -> Optional[str]:
    if value is None:
        return value
    cleaned = value.strip()
    if len(cleaned) < 2:
        raise ValueError("Degrees & qualifications must be at least 2 characters")
    return cleaned


def _validate_fee(value: Optional[float]) -> Optional[float]:
    if value is None:
        return value
    if value <= 0:
        raise ValueError("Consultation fee must be a valid positive number greater than 0")
    return value


class DoctorBreakBase(BaseModel):
    break_name: str = "Lunch Break"
    start_time: time
    end_time: time


class DoctorBreakResponse(DoctorBreakBase):
    id: uuid.UUID

    class Config:
        from_attributes = True


class DoctorScheduleCreate(BaseModel):
    day_of_week: int = Field(ge=0, le=6, description="0=Monday, 6=Sunday")
    shift_start_time: time
    shift_end_time: time
    slot_duration_minutes: int = Field(default=20, ge=5, le=120)
    buffer_time_minutes: int = Field(default=5, ge=0, le=30)
    breaks: List[DoctorBreakBase] = []


class DoctorScheduleResponse(BaseModel):
    id: uuid.UUID
    doctor_id: uuid.UUID
    day_of_week: int
    shift_start_time: time
    shift_end_time: time
    slot_duration_minutes: int
    buffer_time_minutes: int
    is_active: bool
    breaks: List[DoctorBreakResponse] = []

    class Config:
        from_attributes = True


class DayScheduleItem(BaseModel):
    day: int = Field(ge=0, le=6, description="0=Monday, 6=Sunday")
    name: Optional[str] = None
    is_active: bool = True
    start_time: str = "08:00"
    end_time: str = "17:00"
    lunch_start: Optional[str] = "12:00"
    lunch_end: Optional[str] = "13:00"


class DoctorScheduleUpdateRequest(BaseModel):
    current_status: Optional[str] = None
    available_from_time: Optional[str] = None
    status_note: Optional[str] = None
    slot_duration: Optional[int] = 20
    buffer_time: Optional[int] = 5
    weekly_schedule: Optional[List[DayScheduleItem]] = None


class DoctorScheduleOverviewResponse(BaseModel):
    doctor_id: uuid.UUID
    current_status: str = "Available"
    available_from_time: Optional[str] = None
    status_note: Optional[str] = None
    slot_duration: int = 20
    buffer_time: int = 5
    weekly_schedule: List[DayScheduleItem] = []


class DoctorLeaveCreate(BaseModel):
    start_date: date
    end_date: date
    reason: str


class DoctorLeaveResponse(BaseModel):
    id: uuid.UUID
    doctor_id: uuid.UUID
    doctor_name: Optional[str] = None
    doctor_specialization: Optional[str] = None
    doctor_avatar: Optional[str] = None
    start_date: date
    end_date: date
    reason: str
    status: str
    status_display: Optional[str] = None
    total_days: Optional[int] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class LeaveStatusUpdate(BaseModel):
    status: str  # "APPROVED" | "REJECTED" | "PENDING"


class DoctorProfileCreate(BaseModel):
    user_id: uuid.UUID
    specialization: str
    specialty: Optional[str] = None
    category: Optional[str] = None
    license_number: str
    qualifications: str
    degrees: Optional[str] = None
    chamber_location: Optional[str] = None
    visiting_days: Optional[str] = None
    visiting_hours: Optional[str] = None
    experience_years: int = 0
    consultation_fee: float = 0.00
    follow_up_fee: float = 0.00
    follow_up_validity_days: int = 14
    bio: Optional[str] = None


class DoctorProfileUpdate(BaseModel):
    specialization: Optional[str] = None
    specialty: Optional[str] = None
    category: Optional[str] = None
    qualifications: Optional[str] = None
    degrees: Optional[str] = None
    license_number: Optional[str] = None
    chamber_location: Optional[str] = None
    visiting_days: Optional[str] = None
    visiting_hours: Optional[str] = None
    consultation_fee: Optional[float] = None
    follow_up_fee: Optional[float] = None
    follow_up_validity_days: Optional[int] = None
    is_available_for_booking: Optional[bool] = None
    bio: Optional[str] = None

    @field_validator("specialization", "specialty", "category")
    @classmethod
    def _v_specialization(cls, v):
        return _validate_specialization(v)

    @field_validator("qualifications", "degrees")
    @classmethod
    def _v_qualifications(cls, v):
        return _validate_qualifications(v)

    @field_validator("license_number")
    @classmethod
    def _v_license(cls, v):
        return _validate_license(v)

    @field_validator("consultation_fee")
    @classmethod
    def _v_fee(cls, v):
        return _validate_fee(v)


class DoctorSelfProfileUpdate(BaseModel):
    """Full self-service doctor profile update (user identity + clinical credentials)."""
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    phone: Optional[str] = None
    avatar_url: Optional[str] = None
    specialization: Optional[str] = None
    qualifications: Optional[str] = None
    license_number: Optional[str] = None
    consultation_fee: Optional[float] = None
    bio: Optional[str] = None
    signature_image_url: Optional[str] = None

    @field_validator("first_name")
    @classmethod
    def _v_first(cls, v):
        return _validate_person_name(v, "First name")

    @field_validator("last_name")
    @classmethod
    def _v_last(cls, v):
        return _validate_person_name(v, "Last name")

    @field_validator("phone")
    @classmethod
    def _v_phone(cls, v):
        return _validate_phone(v)

    @field_validator("specialization")
    @classmethod
    def _v_specialization(cls, v):
        return _validate_specialization(v)

    @field_validator("qualifications")
    @classmethod
    def _v_qualifications(cls, v):
        return _validate_qualifications(v)

    @field_validator("license_number")
    @classmethod
    def _v_license(cls, v):
        return _validate_license(v)

    @field_validator("consultation_fee")
    @classmethod
    def _v_fee(cls, v):
        return _validate_fee(v)



class DoctorProfileResponse(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    clinic_id: uuid.UUID
    first_name: str
    last_name: str
    avatar_url: Optional[str] = None
    bio: Optional[str] = None
    specialization: str
    specialty: Optional[str] = None
    category: Optional[str] = None
    license_number: str
    qualifications: str
    degrees: Optional[str] = None
    chamber_location: Optional[str] = None
    visiting_days: Optional[str] = None
    visiting_hours: Optional[str] = None
    consultation_fee: float
    follow_up_fee: float
    is_available_for_booking: bool
    current_status: Optional[str] = "Available"
    status_note: Optional[str] = None
    available_from_time: Optional[str] = None
    confirmed_leaves: Optional[List[DoctorLeaveResponse]] = []
    weekly_schedule: Optional[List[dict]] = []

    class Config:
        from_attributes = True


class TimeSlot(BaseModel):
    start_time: datetime
    end_time: datetime
    is_available: bool
    is_past: bool = False
    reason: Optional[str] = None  # None, "BOOKED", "BREAK", "LEAVE", "PAST"


class AvailableSlotsResponse(BaseModel):
    doctor_id: uuid.UUID
    date: date
    slot_duration_minutes: int
    slots: List[TimeSlot]
