import { Appointment, ReferralLabTestItem } from "@/types";
import type { WebsiteSettings } from "@/lib/branding-context";

export type MealTiming =
  | "BEFORE_MEAL"
  | "AFTER_MEAL"
  | "WITH_MEAL"
  | "BEDTIME"
  | "EMPTY_STOMACH";

export type BedAssignmentType = "OPD" | "BED" | "CABIN" | "ICU" | "CCU";

export type QueueTabKey = "TODAY" | "CHECKED_IN" | "COMPLETED" | "UPCOMING";

export interface MedicationItem {
  medicine_name: string;
  dosage: string;
  frequency: string;
  duration: string;
  meal_timing: MealTiming;
  instructions: string;
}

export interface DoctorAppointment extends Appointment {
  cancellation_reason?: string | null;
}

export interface HospitalUnitOption {
  id: string;
  unit_code: string;
  unit_name: string;
  category?: string | null;
  floor?: string | null;
  daily_price: number | string;
  status?: string;
}

export interface LabTestCatalogItem {
  id: string;
  test_name?: string;
  name?: string;
  test_code?: string | null;
  category?: string | null;
  price_bdt?: number | string;
  fee_bdt?: number | string;
}

export interface DoctorPrescriptionItem {
  medicine_name: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  meal_timing?: string;
  instructions?: string;
}

export interface DoctorPrescriptionRecord {
  id: string;
  appointment_id?: string | null;
  patient_id?: string | null;
  doctor_id?: string | null;
  prescription_code: string;
  created_at?: string;
  doctor_name?: string;
  doctor_specialization?: string;
  bed_assignment?: string;
  patient_name?: string;
  patient_mrn?: string;
  patient_age?: number | string;
  patient_gender?: string;
  patient_phone?: string;
  diagnosis?: string;
  general_advice?: string;
  follow_up_date?: string | null;
  verification_hash?: string;
  items?: DoctorPrescriptionItem[];
}

export interface ReferralVitalsSnapshot {
  systolic: string;
  diastolic: string;
  pulse: string;
  temp: string;
  weight: string;
  height: string;
}

export interface ReferralSuccessResult {
  doctor_name?: string;
  appointment_id?: string;
  appointment_number?: string;
  [key: string]: unknown;
}

export interface ClinicBrandingExtended extends Partial<WebsiteSettings> {
  phone_number?: string;
  dghs_license_number?: string;
}

export type LabOrderItem = ReferralLabTestItem;
