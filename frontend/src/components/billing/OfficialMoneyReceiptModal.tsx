"use client";

import React from "react";
import { InvoiceReceiptModal } from "./invoice-receipt-modal";
import { BillingInvoiceDTO } from "./types";

export interface OfficialMoneyReceiptModalProps {
  invoice: BillingInvoiceDTO | null;
  initialMode?: "DETAILS" | "PRINT";
  onClose: () => void;
  clinicName?: string;
  clinicAddress?: string;
  clinicPhone?: string;
}

export function OfficialMoneyReceiptModal({
  invoice,
  initialMode = "DETAILS",
  onClose,
  clinicName,
  clinicAddress,
  clinicPhone,
}: OfficialMoneyReceiptModalProps) {
  if (!invoice) return null;

  return (
    <InvoiceReceiptModal
      invoice={invoice}
      initialMode={initialMode}
      onClose={onClose}
      clinicName={clinicName}
      clinicAddress={clinicAddress}
      clinicPhone={clinicPhone}
    />
  );
}
