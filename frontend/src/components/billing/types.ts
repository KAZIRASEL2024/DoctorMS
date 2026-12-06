import { InvoiceModalData, LineItem } from "./invoice-receipt-modal";

export type BillingLineItemDTO = LineItem;

export interface BillingInvoiceDTO extends InvoiceModalData {
  id: string;
  invoice_number: string;
  patient_id: string;
  patient_name: string;
  patient_mrn: string;
  patient_phone: string;
  patient_address?: string;
  doctor_name?: string;
  doctor_specialty?: string;
  chamber_location?: string;
  unit_code?: string;
  bill_type: string;
  description: string;
  amount_bdt: number;
  paid_amount_bdt: number;
  due_amount_bdt: number;
  payment_status: string;
  payment_method?: string;
  confirmed_by_name?: string;
  issue_date: string;
  created_at: string;
  paid_at?: string;
  notes?: string;
  change_returned?: number;
  line_items?: BillingLineItemDTO[];
  status?: string;
  discount_percent?: number;
  discount_approval_status?: string;
  due_amount?: number;
  net_total_amount?: number;
  refund_amount?: number;
  cancel_reason?: string;
}

export interface PendingUnitDTO {
  unit_id: string;
  unit_code: string;
  unit_name: string;
  category: string;
  floor: string;
  daily_price: number;
  patient_id: string;
  patient_name: string;
  patient_mrn: string;
  patient_phone: string;
  doctor_id: string;
  doctor_name: string;
  assigned_at: string;
  notes?: string;
  confirmation_status: string;
}

export interface EnrolledPatientOption {
  id: string;
  first_name?: string;
  last_name?: string;
  mrn?: string;
  phone?: string;
}

export interface SectorLineItemInput {
  description: string;
  quantity: number;
  unit_price: number;
}

export type BillingSector =
  | "Doctor Consultation"
  | "Diagnostic & Lab"
  | "Ward / Cabin / ICU"
  | "Home Care Nursing"
  | "Emergency / Procedure";

export type SectorPaymentStatus = "Paid" | "Due";

export type SectorPaymentMethod =
  | "Cash"
  | "bKash"
  | "Nagad"
  | "SSLCommerz Online"
  | "Card / POS";
