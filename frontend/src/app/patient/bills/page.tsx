"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  CreditCard,
  Printer,
  FileText,
  CheckCircle2,
  AlertCircle,
  Clock,
  Bed,
  Stethoscope,
  Info,
  Calendar,
  Building2,
  Eye,
  HeartPulse,
  Star,
  FlaskConical,
  Loader2,
  Sparkles,
} from "lucide-react";
import { BackButton } from "@/components/ui/back-button";
import {
  InvoiceReceiptModal,
  InvoiceModalData,
} from "@/components/billing/invoice-receipt-modal";
import { NurseRatingModal } from "@/components/nurse/nurse-rating-modal";

interface PatientInvoice {
  id: string;
  invoice_number: string;
  patient_id?: string;
  patient_name?: string;
  patient_mrn?: string;
  patient_phone?: string;
  patient_address?: string;
  doctor_name?: string;
  doctor_specialty?: string;
  chamber_location?: string;
  unit_code?: string;
  nurse_booking_id?: string;
  has_reviewed?: boolean;
  submitted_rating?: number;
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
  line_items?: any[];
}

function PatientBillsContent() {
  const searchParams = useSearchParams();
  const paymentStatus = searchParams.get("payment");
  const paidInvoiceId = searchParams.get("invoice_id");

  const [filter, setFilter] = useState<"ALL" | "DUE" | "PAID">("ALL");
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [receiptModalMode, setReceiptModalMode] = useState<"DETAILS" | "PRINT">("DETAILS");
  const [ratingTargetInvoice, setRatingTargetInvoice] = useState<PatientInvoice | null>(null);
  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Fetch patient invoices
  const {
    data: invoices = [],
    isLoading,
    refetch,
  } = useQuery<PatientInvoice[]>({
    queryKey: ["my-invoices"],
    queryFn: () => apiClient<PatientInvoice[]>("/invoices/my"),
  });

  // Automatically trigger receipt modal when payment callback arrives
  useEffect(() => {
    if (paymentStatus === "success" && paidInvoiceId && invoices.length > 0) {
      const match = invoices.find((i) => i.id === paidInvoiceId);
      if (match) {
        setSelectedInvoice(match);
        setReceiptModalMode("PRINT");
      }
    }
  }, [paymentStatus, paidInvoiceId, invoices]);

  // Initiate SSLCommerz Online Payment
  const handleInitiateOnlinePayment = async (inv: PatientInvoice) => {
    setPayingInvoiceId(inv.id);
    setPaymentError(null);

    try {
      const res = await fetch("/api/v1/payments/sslcommerz/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoice_id: inv.id }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Payment initialization failed" }));
        throw new Error(err.detail || "Failed to initialize SSLCommerz payment");
      }

      const data = await res.json();
      if (data.gateway_url) {
        window.location.href = data.gateway_url;
      } else {
        throw new Error("Payment gateway session could not be established");
      }
    } catch (err: any) {
      setPaymentError(err.message || "Failed to start payment");
      setPayingInvoiceId(null);
    }
  };

  // Calculate summary metrics
  const totalBilled = invoices.reduce((acc, inv) => acc + Number(inv.amount_bdt || 0), 0);
  const totalPaid = invoices.reduce((acc, inv) => acc + Number(inv.paid_amount_bdt || 0), 0);
  const totalDue = invoices.reduce((acc, inv) => acc + Number(inv.due_amount_bdt || 0), 0);

  const filteredInvoices = invoices.filter((inv) => {
    if (filter === "DUE") return Number(inv.due_amount_bdt) > 0;
    if (filter === "PAID") return Number(inv.due_amount_bdt) <= 0;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <BackButton fallbackHref="/patient/dashboard" />
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Bills & Payment Receipts
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Review your hospital consultations, lab tests, nursing care, and pay dues online.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            href="/lab-facilities"
            className="px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
          >
            <FlaskConical className="w-4 h-4 text-emerald-600" />
            <span>Book Diagnostics</span>
          </Link>
          <Link
            href="/nurses"
            className="px-4 py-2 rounded-xl bg-purple-50 border border-purple-200 text-purple-800 hover:bg-purple-100 text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
          >
            <HeartPulse className="w-4 h-4 text-purple-600" />
            <span>Find Home Nurse</span>
          </Link>
        </div>
      </div>

      {/* Online Payment Callout Banners */}
      {paymentStatus === "success" && (
        <div className="bg-emerald-50 border border-emerald-300 p-4 rounded-2xl flex items-start justify-between gap-3 text-emerald-950 shadow-xs animate-in fade-in">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-bold">Online Payment Verified Successfully!</h4>
              <p className="text-xs text-emerald-800 mt-0.5">
                Your payment was confirmed via SSLCommerz. Your official hospital money receipt is marked PAID with official seal.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-3 py-1 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition"
          >
            Refresh List
          </button>
        </div>
      )}

      {paymentStatus === "failed" && (
        <div className="bg-rose-50 border border-rose-300 p-4 rounded-2xl flex items-start gap-3 text-rose-950 shadow-xs">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-bold">Online Payment Attempt Failed</h4>
            <p className="text-xs text-rose-800 mt-0.5">
              The payment was not completed by the gateway. Your invoice remains Due. You can retry anytime or pay in cash at the Accounts Desk.
            </p>
          </div>
        </div>
      )}

      {paymentStatus === "cancelled" && (
        <div className="bg-amber-50 border border-amber-300 p-4 rounded-2xl flex items-start gap-3 text-amber-950 shadow-xs">
          <Info className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-bold">Online Payment Cancelled</h4>
            <p className="text-xs text-amber-800 mt-0.5">
              The SSLCommerz transaction was cancelled by user. You can re-attempt when ready.
            </p>
          </div>
        </div>
      )}

      {paymentError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3.5 rounded-xl text-xs flex items-center justify-between">
          <span>{paymentError}</span>
          <button onClick={() => setPaymentError(null)} className="font-bold underline ml-2">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Outstanding Dues */}
        <div
          className={`p-5 rounded-2xl border shadow-xs transition ${
            totalDue > 0
              ? "bg-rose-50/50 border-rose-200 text-rose-950"
              : "bg-white border-slate-200 text-slate-900"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Outstanding Dues
            </span>
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold ${
                totalDue > 0 ? "bg-rose-100 text-rose-700" : "bg-emerald-50 text-emerald-600"
              }`}
            >
              ৳
            </div>
          </div>
          <div
            className={`text-2xl sm:text-3xl font-bold mt-2 tabular-nums ${
              totalDue > 0 ? "text-rose-700" : "text-emerald-700"
            }`}
          >
            ৳{totalDue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-slate-600 mt-1">
            {totalDue > 0 ? "Payable online via bKash/Card or at reception" : "All medical accounts cleared"}
          </p>
        </div>

        {/* Total Paid */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Paid
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold mt-2 text-slate-900 tabular-nums">
            ৳{totalPaid.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-slate-600 mt-1">Settled payments with receipts</p>
        </div>

        {/* Total Invoiced */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Invoiced
            </span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold mt-2 text-slate-900 tabular-nums">
            ৳{totalBilled.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-slate-600 mt-1">Visits, tests & nursing billed</p>
        </div>
      </div>

      {/* Online Payment & Reception Counter Notice */}
      {totalDue > 0 && (
        <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border border-emerald-200 p-4 rounded-2xl flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          <div className="text-xs text-emerald-950 leading-relaxed">
            <span className="font-bold text-emerald-900">Instant Online Payment Available: </span>
            You can pay any pending bill below using <strong>bKash, Nagad, Rocket, Upay, or Cards</strong> via SSLCommerz. Once paid, your diagnostic lab test status flips to Sample Collection and nurse duty unlocks immediately!
          </div>
        </div>
      )}

      {/* Invoices Table Container */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Table Filter Tabs */}
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl text-xs">
            <button
              onClick={() => setFilter("ALL")}
              className={`px-3 py-1 rounded-lg font-semibold transition ${
                filter === "ALL" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              All Bills ({invoices.length})
            </button>
            <button
              onClick={() => setFilter("DUE")}
              className={`px-3 py-1 rounded-lg font-semibold transition ${
                filter === "DUE" ? "bg-white text-rose-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Due ({invoices.filter((i) => Number(i.due_amount_bdt) > 0).length})
            </button>
            <button
              onClick={() => setFilter("PAID")}
              className={`px-3 py-1 rounded-lg font-semibold transition ${
                filter === "PAID" ? "bg-white text-emerald-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Paid ({invoices.filter((i) => Number(i.due_amount_bdt) <= 0).length})
            </button>
          </div>

          <span className="text-xs text-slate-500 font-medium">
            Showing {filteredInvoices.length} {filteredInvoices.length === 1 ? "invoice" : "invoices"}
          </span>
        </div>

        {/* Invoices List */}
        {isLoading ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            <div className="animate-spin w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full mx-auto mb-3" />
            Loading invoices and billing receipts...
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="font-semibold text-slate-700">No invoices found</p>
            <p className="text-xs text-slate-500 mt-0.5">
              {filter === "DUE"
                ? "You have zero outstanding dues. All bills are clear!"
                : "No billing history recorded yet."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 sticky left-0 bg-slate-50 z-10 shadow-xs">Invoice #</th>
                  <th className="py-3 px-4">Bill Type</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Total (৳)</th>
                  <th className="py-3 px-4">Paid (৳)</th>
                  <th className="py-3 px-4">Due (৳)</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvoices.map((inv) => {
                  const isPaid = Number(inv.due_amount_bdt) <= 0 && inv.payment_status === "Paid";
                  const dueAmt = Number(inv.due_amount_bdt || 0);

                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900 sticky left-0 bg-white z-10">
                        {inv.invoice_number}
                        <div className="text-[10px] text-slate-600 font-sans font-normal">
                          {inv.issue_date || (inv.created_at ? new Date(inv.created_at).toLocaleDateString() : "")}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                            inv.bill_type === "Nurse Overtime Due"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : inv.bill_type === "Nurse Care Service"
                              ? "bg-purple-50 text-purple-800 border-purple-200"
                              : inv.bill_type === "Lab Test / Diagnostic" || inv.bill_type?.includes("Lab")
                              ? "bg-teal-50 text-teal-800 border-teal-200"
                              : inv.bill_type === "Bed / ICU / CCU"
                              ? "bg-slate-100 text-slate-700 border-slate-200"
                              : "bg-slate-100 text-slate-700 border-slate-200"
                          }`}
                        >
                          {inv.bill_type === "Nurse Overtime Due" ? (
                            <Clock className="w-3 h-3 text-amber-600" />
                          ) : inv.bill_type === "Nurse Care Service" ? (
                            <HeartPulse className="w-3 h-3 text-purple-600" />
                          ) : inv.bill_type === "Lab Test / Diagnostic" || inv.bill_type?.includes("Lab") ? (
                            <FlaskConical className="w-3 h-3 text-teal-600" />
                          ) : inv.bill_type === "Bed / ICU / CCU" ? (
                            <Bed className="w-3 h-3 text-slate-600" />
                          ) : (
                            <Stethoscope className="w-3 h-3 text-slate-600" />
                          )}
                          <span>{inv.bill_type}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-semibold text-slate-900 truncate">
                          {inv.description || "Hospital Service Charges"}
                        </div>
                        {inv.doctor_name && (
                          <div className="text-[11px] text-slate-500">
                            Dr. {inv.doctor_name} {inv.chamber_location ? `• ${inv.chamber_location}` : ""}
                          </div>
                        )}
                        {inv.unit_code && (
                          <div className="text-[11px] text-slate-500">
                            Unit Assigned: <span className="font-semibold text-slate-700">{inv.unit_code}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 font-semibold text-slate-900 tabular-nums">
                        ৳{Number(inv.amount_bdt || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>

                      <td className="py-3.5 px-4 text-emerald-700 font-semibold tabular-nums">
                        ৳{Number(inv.paid_amount_bdt || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        {inv.payment_method && (
                          <div className="text-[10px] text-slate-500 font-normal">{inv.payment_method}</div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 font-bold tabular-nums">
                        {dueAmt > 0 ? (
                          <span className="text-rose-700">
                            ৳{dueAmt.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        ) : (
                          <span className="text-emerald-700">৳0.00</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            isPaid
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-rose-50 text-rose-700 border border-rose-200"
                          }`}
                        >
                          {isPaid ? "Paid" : "Due"}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2 justify-end">
                          {/* Online Payment Button (bKash / Nagad / Card) */}
                          {!isPaid && (
                            <button
                              type="button"
                              disabled={payingInvoiceId === inv.id}
                              onClick={() => handleInitiateOnlinePayment(inv)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white rounded-xl text-xs font-bold shadow-xs transition active:scale-95 disabled:opacity-50"
                              title="Pay Online via SSLCommerz (bKash / Nagad / Card)"
                            >
                              {payingInvoiceId === inv.id ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Connecting...</span>
                                </>
                              ) : (
                                <>
                                  <CreditCard className="w-3.5 h-3.5" />
                                  <span>Pay Online</span>
                                </>
                              )}
                            </button>
                          )}

                          {/* Rate Nurse Button if this is a paid nurse service invoice */}
                          {inv.nurse_booking_id && isPaid && !inv.has_reviewed && (
                            <button
                              type="button"
                              onClick={() => setRatingTargetInvoice(inv)}
                              style={{
                                backgroundColor: "var(--brand-button, #059669)",
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-white hover:opacity-95 rounded-xl text-xs font-semibold shadow-xs transition active:scale-95"
                              title="Rate Nurse Service"
                            >
                              <Star className="w-3.5 h-3.5 fill-white" />
                              <span>Rate Nurse ★</span>
                            </button>
                          )}

                          {inv.nurse_booking_id && inv.has_reviewed && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                              <span>★ {Number(inv.submitted_rating || 5).toFixed(1)}</span>
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedInvoice(inv);
                              setReceiptModalMode("DETAILS");
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl text-xs font-semibold transition"
                            title="View Itemized Breakdown"
                          >
                            <Eye className="w-3.5 h-3.5 text-slate-600" />
                            <span>Details</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedInvoice(inv);
                              setReceiptModalMode("PRINT");
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-semibold shadow-xs transition"
                            title="Print Official Hospital Receipt"
                          >
                            <Printer className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Receipt</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Itemized Breakdown & Print Receipt Modal */}
      {selectedInvoice && (
        <InvoiceReceiptModal
          invoice={selectedInvoice}
          initialMode={receiptModalMode}
          onClose={() => setSelectedInvoice(null)}
        />
      )}

      {/* Verified Patient Nurse Rating Modal */}
      {ratingTargetInvoice && ratingTargetInvoice.nurse_booking_id && (
        <NurseRatingModal
          bookingId={ratingTargetInvoice.nurse_booking_id}
          nurseName={ratingTargetInvoice.doctor_name || "Assigned Nurse"}
          onClose={() => setRatingTargetInvoice(null)}
          onSuccess={() => {
            refetch();
          }}
        />
      )}
    </div>
  );
}

export default function PatientBillsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-slate-500 text-sm">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto mb-3" />
          Loading billing records...
        </div>
      }
    >
      <PatientBillsContent />
    </Suspense>
  );
}
