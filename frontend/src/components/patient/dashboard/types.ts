/** Shared types for patient dashboard sub-components. */

export interface PatientProfile {
  id: string;
  mrn: string;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: string;
  blood_group: string;
  email: string;
  phone: string;
  address_line?: string;
  allergies: string[];
  chronic_conditions: string[];
  notes?: string;
}

export interface AuthUser {
  first_name?: string;
  last_name?: string;
  phone?: string;
  email?: string;
}

export interface BillingSummary {
  total_due_bdt: number;
  total_paid_bdt: number;
  total_invoices: number;
  has_due_bills: boolean;
}

export interface AssignedUnit {
  unit_code: string;
  unit_name: string;
  category: string;
  floor?: string;
  doctor_name?: string;
  daily_price: number;
}

export type AppointmentItem = any;
export type NurseBooking = any;