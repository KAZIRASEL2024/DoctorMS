"""Patient management Pydantic v2 schemas."""
import re
import uuid
from typing import Optional, List
from datetime import date, datetime
from pydantic import BaseModel, EmailStr, Field, field_validator
from app.models.patient import Gender, BloodGroup

PHONE_REGEX = re.compile(r"^01\d{9}$")
EMAIL_REGEX = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


class PatientCreate(BaseModel):
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    date_of_birth: date
    gender: Gender
    blood_group: BloodGroup = BloodGroup.UNKNOWN
    phone: str = Field(min_length=11, max_length=11, pattern=r"^01\d{9}$")
    email: Optional[EmailStr] = None
    address_line: Optional[str] = None
    city: Optional[str] = None
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    emergency_contact_relation: Optional[str] = None
    allergies: List[str] = []
    chronic_conditions: List[str] = []
    notes: Optional[str] = None
    avatar_url: Optional[str] = None
    # Optional portal login credentials. When an email is supplied together with a
    # temporary password, a PATIENT User account is provisioned so the patient can
    # sign in to the portal immediately.
    temporary_password: Optional[str] = Field(default=None, min_length=8, max_length=128)

    @field_validator("first_name", "last_name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        v = (v or "").strip()
        if len(v) < 2:
            raise ValueError("Name must be at least 2 non-whitespace characters")
        if v.isdigit():
            raise ValueError("Name cannot be purely numeric")
        return v

    @field_validator("date_of_birth")
    @classmethod
    def validate_dob_not_future(cls, v: date) -> date:
        if v > date.today():
            raise ValueError("Date of birth cannot be in the future")
        return v

    @field_validator("phone", mode="before")
    @classmethod
    def normalize_phone(cls, v) -> str:
        v = (v or "").strip()
        if not PHONE_REGEX.match(v):
            raise ValueError("Phone number must be exactly 11 digits and start with 01 (e.g., 01712345678)")
        return v

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v):
        if v is None:
            return None
        v = str(v).strip()
        if v == "":
            return None
        if not EMAIL_REGEX.match(v):
            raise ValueError("Invalid email address format")
        return v

    @field_validator("temporary_password", mode="before")
    @classmethod
    def normalize_temporary_password(cls, v):
        if v is None:
            return None
        v = str(v).strip()
        return v or None


class PatientUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    date_of_birth: Optional[date] = None
    gender: Optional[Gender] = None
    blood_group: Optional[BloodGroup] = None
    phone: Optional[str] = None
    email: Optional[EmailStr] = None
    address_line: Optional[str] = None
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    allergies: Optional[List[str]] = None
    chronic_conditions: Optional[List[str]] = None
    notes: Optional[str] = None
    avatar_url: Optional[str] = None


class PatientResponse(BaseModel):
    id: uuid.UUID
    clinic_id: uuid.UUID
    user_id: Optional[uuid.UUID] = None
    mrn: str
    first_name: str
    last_name: str
    date_of_birth: date
    gender: Gender
    blood_group: BloodGroup
    phone: str
    email: Optional[str] = None
    address_line: Optional[str] = None
    city: Optional[str] = None
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    emergency_contact_relation: Optional[str] = None
    allergies: List[str] = []
    chronic_conditions: List[str] = []
    notes: Optional[str] = None
    avatar_url: Optional[str] = None
    created_at: datetime
    lab_reports_count: int = 0

    class Config:
        from_attributes = True
