"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  CreditCard,
  Banknote,
  Printer,
  CheckCircle2,
  FileText,
  Search,
  Bed,
  Stethoscope,
  Clock,
  AlertCircle,
  X,
  Smartphone,
  RefreshCw,
  Sparkles,
  Eye,
  HeartPulse,
  Receipt,
  Plus,
} from "lucide-react";
import { BackButton } from "@/components/ui/back-button";
import { useProfilePreview } from "@/context/profile-preview-context";
import { PaymentSandboxModal } from "@/components/modals/PaymentSandboxModal";
import { SectorInvoiceBuilder } from "@/components/billing/SectorInvoiceBuilder";
import { OfficialMoneyReceiptModal } from "@/components/billing/OfficialMoneyReceiptModal";
import {
  BillingInvoiceDTO,
  EnrolledPatientOption,
  PendingUnitDTO,
} from "@/components/billing/types";

interface PatientsApiResponse {
  data?: { items?: EnrolledPatientOption[] } | EnrolledPatientOption[];
  items?: EnrolledPatientOption[];
  patients?: EnrolledPatientOption[];
}

interface ConfirmUnitBillResponse {
  invoice_number: string;
  amount_bdt: number;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg.length > 0) return msg;
  }
  return fallback;
}

export default function BillingPage() {
  const queryClient = useQueryClient();
  const { openPatientProfile, openDoctorProfile } = useProfilePreview();

  // Search & Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "DUE" | "PAID">("ALL");
  const [billTypeFilter, setBillTypeFilter] = useState<string>("ALL");

  // Modals state
  const [selectedUnitForConfirmation, setSelectedUnitForConfirmation] = useState<PendingUnitDTO | null>(null);
  const [admissionDays, setAdmissionDays] = useState<number>(1);
  const [customDailyRate, setCustomDailyRate] = useState<number>(2000);
  const [admissionNotes, setAdmissionNotes] = useState<string>("");

  const [selectedInvoiceForPayment, setSelectedInvoiceForPayment] = useState<BillingInvoiceDTO | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<string>("Cash");
  const [amountToPay, setAmountToPay] = useState<number>(0);
  const [paymentNotes, setPaymentNotes] = useState<string>("");
  const [isBillingSandboxOpen, setIsBillingSandboxOpen] = useState<boolean>(false);

  // Breakdown & Receipt Modal state
  const [selectedInvoiceForBreakdown, setSelectedInvoiceForBreakdown] = useState<BillingInvoiceDTO | null>(null);
  const [receiptModalMode, setReceiptModalMode] = useState<"DETAILS" | "PRINT">("DETAILS");

  // Sector-Wise Bill Generator Toggle
  const [showSectorGenerator, setShowSectorGenerator] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Commercial module: due collection, cancel/refund, audit log
  const [activeTab, setActiveTab] = useState<"INVOICES" | "CANCELLATION_LOG">("INVOICES");
  const [selectedInvoiceForDue, setSelectedInvoiceForDue] = useState<BillingInvoiceDTO | null>(null);
  const [dueAmountInput, setDueAmountInput] = useState<number>(0);
  const [dueMethod, setDueMethod] = useState<string>("CASH");
  const [dueRef, setDueRef] = useState<string>("");
  const [dueNotes, setDueNotes] = useState<string>("");
  const [collectingDue, setCollectingDue] = useState<boolean>(false);
  const [dueError, setDueError] = useState<string | null>(null);
  const [dueReceipt, setDueReceipt] = useState<any | null>(null);

  const [selectedInvoiceForCancel, setSelectedInvoiceForCancel] = useState<BillingInvoiceDTO | null>(null);
  const [cancelReason, setCancelReason] = useState<string>("");
  const [refundAmount, setRefundAmount] = useState<number>(0);
  const [refundMethod, setRefundMethod] = useState<string>("CASH");
  const [cancelling, setCancelling] = useState<boolean>(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const { data: cancellationLogs = [], refetch: refetchLogs } = useQuery<any[]>({
    queryKey: ["cancellation-logs"],
    queryFn: () => apiClient<any[]>("/billing/cancellation-logs"),
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // 1. Fetch Pending Reception Units (Doctor Assigned Bed/ICU/CCU)
  const {
    data: pendingUnits = [],
    isLoading: loadingPending,
    refetch: refetchPending,
  } = useQuery<PendingUnitDTO[]>({
    queryKey: ["reception-pending-units"],
    queryFn: () => apiClient<PendingUnitDTO[]>("/reception/pending-units"),
    refetchInterval: 10000,
  });

  // 2. Fetch Invoices List
  const {
    data: invoices = [],
    isLoading: loadingInvoices,
    refetch: refetchInvoices,
  } = useQuery<BillingInvoiceDTO[]>({
    queryKey: ["invoices", statusFilter, billTypeFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.append("status", statusFilter);
      if (billTypeFilter !== "ALL") params.append("bill_type", billTypeFilter);
      return apiClient<BillingInvoiceDTO[]>(`/invoices?${params.toString()}`);
    },
  });

  // 2b. Fetch Enrolled Patients for Sector Bill Generator
  const { data: enrolledPatients = [] } = useQuery<EnrolledPatientOption[]>({
    queryKey: ["billing-patients-selector"],
    queryFn: async () => {
      const res = await apiClient<EnrolledPatientOption[] | PatientsApiResponse>("/patients", {
        params: { limit: 100 },
      });
      if (Array.isArray(res)) return res;
      if (Array.isArray(res?.data)) return res.data;
      const list =
        (typeof res?.data === "object" && res?.data !== null && "items" in res.data
          ? res.data.items
          : undefined) ||
        res?.items ||
        res?.patients ||
        [];
      return Array.isArray(list) ? list : [];
    },
    staleTime: 30_000,
  });

  // KPI Calculations
  const metrics = useMemo(() => {
    let totalBilled = 0;
    let totalPaid = 0;
    let totalDue = 0;
    invoices.forEach((inv) => {
      totalBilled += Number(inv.amount_bdt || 0);
      totalPaid += Number(inv.paid_amount_bdt || 0);
      totalDue += Number(inv.due_amount_bdt || 0);
    });
    return {
      count: invoices.length,
      totalBilled,
      totalPaid,
      totalDue,
    };
  }, [invoices]);

  // Client Filter for Search Term
  const filteredInvoices = useMemo(() => {
    if (!searchTerm.trim()) return invoices;
    const term = searchTerm.toLowerCase();
    return invoices.filter(
      (inv) =>
        inv.invoice_number?.toLowerCase().includes(term) ||
        inv.patient_name?.toLowerCase().includes(term) ||
        inv.patient_mrn?.toLowerCase().includes(term) ||
        inv.patient_phone?.includes(term) ||
        inv.description?.toLowerCase().includes(term) ||
        inv.doctor_name?.toLowerCase().includes(term) ||
        inv.unit_code?.toLowerCase().includes(term)
    );
  }, [invoices, searchTerm]);

  // Mutation 1: Confirm Doctor-Assigned Unit Bill
  const confirmUnitMutation = useMutation({
    mutationFn: (payload: {
      unit_id: string;
      patient_id?: string;
      days: number;
      daily_rate_bdt: number;
      notes?: string;
    }) =>
      apiClient<ConfirmUnitBillResponse>("/reception/confirm-unit-bill", {
        method: "POST",
        body: JSON.stringify({
          ...payload,
          daily_rate: payload.daily_rate_bdt,
          daily_rate_bdt: payload.daily_rate_bdt,
        }),
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["reception-pending-units"] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["hospital-units"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-summary"] });
      setSelectedUnitForConfirmation(null);
      showToast(`Unit admission confirmed! Generated invoice #${data.invoice_number} (৳${data.amount_bdt}).`);
    },
    onError: (err: unknown) => {
      alert("Failed to confirm unit admission: " + getErrorMessage(err, "Unknown error"));
    },
  });

  // Mutation 2: Record Payment
  const recordPaymentMutation = useMutation({
    mutationFn: (payload: {
      invoiceId: string;
      payment_method: string;
      amount_paid: number;
      amount_received?: number;
      transaction_ref?: string | null;
      notes?: string;
    }) =>
      apiClient<BillingInvoiceDTO>(`/invoices/${payload.invoiceId}/confirm-payment`, {
        method: "PATCH",
        body: JSON.stringify({
          payment_method: payload.payment_method,
          amount_received: payload.amount_received ?? payload.amount_paid,
          amount_paid: payload.amount_paid,
          amount_bdt: payload.amount_paid,
          transaction_ref: payload.transaction_ref || null,
          notes: payload.notes,
        }),
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["all-invoices"] });
      queryClient.invalidateQueries({ queryKey: ["accounts-invoices"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-summary"] });
      setSelectedInvoiceForPayment(null);
      showToast(`Payment of ৳${amountToPay.toLocaleString()} recorded for #${data.invoice_number} via ${paymentMethod}!`);
      setSelectedInvoiceForBreakdown(data);
      setReceiptModalMode("PRINT");
    },
    onError: (err: unknown) => {
      alert("Failed to record payment: " + getErrorMessage(err, "Unknown error"));
    },
  });

  const handleOpenUnitModal = (unit: PendingUnitDTO) => {
    setSelectedUnitForConfirmation(unit);
    setAdmissionDays(1);
    setCustomDailyRate(unit.daily_price || 2000);
    setAdmissionNotes(unit.notes || `Admitted to ${unit.unit_name} (${unit.category})`);
  };

  const handleOpenPaymentModal = (inv: BillingInvoiceDTO) => {
    setSelectedInvoiceForPayment(inv);
    const total = Number(inv.amount_bdt || 0);
    const paid = Number(inv.paid_amount_bdt || 0);
    const due = Number(inv.due_amount_bdt !== undefined && inv.due_amount_bdt !== null ? inv.due_amount_bdt : Math.max(0, total - paid));
    setAmountToPay(due > 0 ? due : total);
    setPaymentMethod("Cash");
    setPaymentNotes("");
  };

  const handleOpenCollectDue = (inv: BillingInvoiceDTO) => {
    const total = Number(inv.amount_bdt || 0);
    const paid = Number(inv.paid_amount_bdt || 0);
    const due = Number(inv.due_amount_bdt !== undefined && inv.due_amount_bdt !== null ? inv.due_amount_bdt : Math.max(0, total - paid));
    setSelectedInvoiceForDue(inv);
    setDueAmountInput(due);
    setDueMethod("CASH");
    setDueRef("");
    setDueNotes("");
    setDueError(null);
    setDueReceipt(null);
  };

  const handleCollectDue = async () => {
    if (!selectedInvoiceForDue) return;
    setCollectingDue(true);
    setDueError(null);
    try {
      const data = await apiClient<any>(`/billing/invoices/${selectedInvoiceForDue.id}/collect-due`, {
        method: "POST",
        body: JSON.stringify({
          amount: Number(dueAmountInput),
          payment_method: dueMethod,
          transaction_ref: dueRef || undefined,
          notes: dueNotes || undefined,
        }),
      });
      setDueReceipt(data?.receipt || data);
      showToast("Due payment collected successfully");
      refetchInvoices();
      refetchLogs();
    } catch (err: any) {
      setDueError(err?.message || "Failed to collect due payment.");
    } finally {
      setCollectingDue(false);
    }
  };

  const handleOpenCancelRefund = (inv: BillingInvoiceDTO) => {
    setSelectedInvoiceForCancel(inv);
    setCancelReason("");
    const paid = Number(inv.paid_amount_bdt || 0);
    setRefundAmount(paid);
    setRefundMethod("CASH");
    setCancelError(null);
  };

  const handleCancelRefund = async () => {
    if (!selectedInvoiceForCancel) return;
    if (cancelReason.trim().length < 3) {
      setCancelError("A cancellation reason is mandatory (min 3 characters).");
      return;
    }
    setCancelling(true);
    setCancelError(null);
    try {
      await apiClient(`/billing/invoices/${selectedInvoiceForCancel.id}/cancel-refund`, {
        method: "POST",
        body: JSON.stringify({
          reason: cancelReason.trim(),
          refund_amount: Number(refundAmount) || 0,
          refund_method: refundMethod,
        }),
      });
      showToast("Invoice cancelled / refunded and logged");
      setSelectedInvoiceForCancel(null);
      refetchInvoices();
      refetchLogs();
    } catch (err: any) {
      setCancelError(err?.message || "Failed to cancel/refund invoice.");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-emerald-500/50 animate-in fade-in slide-in-from-top-4">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-sm font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <BackButton fallbackHref="/dashboard" />
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Hospital Revenue & Billing Desk</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Manage doctor visit charges, bed & ICU admission approvals, and instant payment collections in BDT (৳).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/dashboard/accounts"
            className="btn-brand-secondary px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-all duration-150 cursor-pointer"
          >
            <Receipt className="w-4 h-4 text-emerald-600" />
            <span>Accounts Desk</span>
          </Link>

          <button
            type="button"
            onClick={() => setShowSectorGenerator((v) => !v)}
            className="btn-brand-primary px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all duration-150 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{showSectorGenerator ? "Hide Bill Generator" : "+ Generate Sector Bill"}</span>
          </button>

          <button
            onClick={() => {
              refetchPending();
              refetchInvoices();
            }}
            className="btn-brand-secondary px-3.5 py-2 bg-white text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs transition-all duration-150 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Desk</span>
          </button>
        </div>
      </div>

      {/* SECTION 0: Sector-Wise Official Invoice & Bill Generator (Extracted Component) */}
      <SectorInvoiceBuilder
        isOpen={showSectorGenerator}
        enrolledPatients={enrolledPatients}
        onInvoiceCreated={(created) => {
          setSelectedInvoiceForBreakdown(created);
          setReceiptModalMode("PRINT");
        }}
        onNotify={showToast}
      />

      {/* Live Financial Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="interactive-card bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Invoices</span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2 tabular-nums">{metrics.count}</div>
          <p className="text-[11px] text-slate-600 mt-1">Itemized clinical records</p>
        </div>

        <div className="interactive-card bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Billed</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              ৳
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2 tabular-nums">
            ৳{metrics.totalBilled.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-slate-600 mt-1">Doctor visits & admission totals</p>
        </div>

        <div className="interactive-card bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Collected Revenue</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-emerald-700 mt-2 tabular-nums">
            ৳{metrics.totalPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-emerald-800 font-medium mt-1">Settled & verified at reception</p>
        </div>

        <div className="interactive-card bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Outstanding Dues</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-rose-700 mt-2 tabular-nums">
            ৳{metrics.totalDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-rose-800 font-medium mt-1">Pending patient payment</p>
        </div>
      </div>

      {/* SECTION A: Pending Doctor-Assigned Bed / ICU / CCU Requests */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Bed className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  Pending Bed & ICU Admission Approvals
                </h2>
                {pendingUnits.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                    {pendingUnits.length} Awaiting Reception
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Doctor-ordered hospital unit assignments awaiting reception admission billing generation.
              </p>
            </div>
          </div>
        </div>

        {loadingPending ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading pending admission requests...</div>
        ) : pendingUnits.length === 0 ? (
          <div className="p-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-50 text-slate-400 mx-auto flex items-center justify-center mb-2">
              <CheckCircle2 className="w-6 h-6 text-emerald-500" />
            </div>
            <p className="text-sm font-semibold text-slate-800">No Pending Admission Approvals</p>
            <p className="text-xs text-slate-500 mt-1">
              All doctor bed and ICU assignments have been confirmed and billed.
            </p>
          </div>
        ) : (
          <div className="w-full overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
            <table className="min-w-[800px] w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-100/90 border-b-2 border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider">
                  <th className="py-3.5 px-4 whitespace-nowrap sticky left-0 bg-slate-100 z-10 shadow-xs">Unit / Facility</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Patient Details</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Prescribing Doctor</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Daily Rate</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Assigned At</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingUnits.map((u) => (
                  <tr key={u.unit_id} className="interactive-row transition-colors duration-150">
                    <td className="py-3.5 px-4 sticky left-0 bg-white z-10 shadow-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded text-xs border border-slate-200">
                          {u.unit_code}
                        </span>
                        <div>
                          <div className="font-semibold text-slate-900 text-xs">{u.unit_name}</div>
                          <div className="text-[11px] text-slate-500">{u.category} • Floor {u.floor}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        onClick={() =>
                          openPatientProfile(u.patient_id ?? u.patient_mrn ?? u.patient_name, {
                            name: u.patient_name,
                            mrn: u.patient_mrn,
                            phone: u.patient_phone,
                          })
                        }
                        className="clickable-trigger font-semibold text-slate-900 cursor-pointer text-left block text-xs"
                        title="Click to view Patient Profile"
                      >
                        {u.patient_name}
                      </button>
                      <div className="text-[11px] text-slate-500 font-mono">
                        <button
                          onClick={() =>
                            openPatientProfile(u.patient_id ?? u.patient_mrn ?? u.patient_name, {
                              name: u.patient_name,
                              mrn: u.patient_mrn,
                              phone: u.patient_phone,
                            })
                          }
                          className="clickable-trigger"
                        >
                          {u.patient_mrn}
                        </button>
                        {u.patient_phone && ` • ${u.patient_phone}`}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        onClick={() =>
                          openDoctorProfile(u.doctor_id ?? u.doctor_name, {
                            name: u.doctor_name,
                          })
                        }
                        className="clickable-trigger text-xs text-slate-900 font-medium flex items-center gap-1.5 cursor-pointer text-left"
                        title="Click to view Doctor Profile"
                      >
                        <Stethoscope className="w-3.5 h-3.5 text-slate-400" />
                        <span>{u.doctor_name}</span>
                      </button>
                    </td>
                    <td className="py-3.5 px-4 font-mono font-semibold text-xs text-slate-900">
                      ৳{Number(u.daily_price).toLocaleString()}
                      <span className="text-xs font-medium text-slate-600"> / day</span>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-600">
                      {u.assigned_at ? new Date(u.assigned_at).toLocaleDateString() : "Today"}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => handleOpenUnitModal(u)}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 ml-auto transition"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Confirm & Generate Bill</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* SECTION B: Itemized Hospital Invoices Desk */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Tab Bar */}
        <div className="px-5 pt-4">
          <div className="inline-flex rounded-xl p-1 bg-slate-100 border border-slate-200 text-xs">
            <button
              onClick={() => setActiveTab("INVOICES")}
              className={`px-3 py-1 rounded-lg font-semibold transition ${
                activeTab === "INVOICES" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Invoices
            </button>
            <button
              onClick={() => setActiveTab("CANCELLATION_LOG")}
              className={`px-3 py-1 rounded-lg font-semibold transition ${
                activeTab === "CANCELLATION_LOG" ? "bg-white text-rose-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Cancellation & Refund Log
            </button>
          </div>
        </div>

        {activeTab === "CANCELLATION_LOG" ? (
          <div className="p-5">
            {cancellationLogs.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-semibold text-slate-800">No cancellations or refunds recorded</p>
                <p className="text-xs text-slate-500 mt-1">Cancelled/refunded invoices will appear here with actor, timestamp, and reason.</p>
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="min-w-[800px] w-full text-left text-sm">
                  <thead>
                    <tr className="bg-slate-100/90 border-b-2 border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider">
                      <th className="py-3 px-4 whitespace-nowrap">Invoice #</th>
                      <th className="py-3 px-4 whitespace-nowrap">Patient</th>
                      <th className="py-3 px-4 whitespace-nowrap">Action</th>
                      <th className="py-3 px-4 whitespace-nowrap">Refund (৳)</th>
                      <th className="py-3 px-4 whitespace-nowrap">Method</th>
                      <th className="py-3 px-4 whitespace-nowrap">By</th>
                      <th className="py-3 px-4 whitespace-nowrap">When</th>
                      <th className="py-3 px-4 whitespace-nowrap">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cancellationLogs.map((log) => (
                      <tr key={log.id} className="text-xs">
                        <td className="py-3 px-4 font-mono font-bold text-emerald-700 whitespace-nowrap">{log.invoice_number || "N/A"}</td>
                        <td className="py-3 px-4 whitespace-nowrap">{log.patient_name || "N/A"}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full font-bold border ${log.action === "REFUNDED" ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-rose-50 text-rose-700 border-rose-200"}`}>
                            {log.action}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap">৳{Number(log.refund_amount || 0).toLocaleString()}</td>
                        <td className="py-3 px-4 whitespace-nowrap">{log.refund_method || "—"}</td>
                        <td className="py-3 px-4 whitespace-nowrap">{log.actor_name || "N/A"}</td>
                        <td className="py-3 px-4 whitespace-nowrap">{log.created_at ? new Date(log.created_at).toLocaleString() : ""}</td>
                        <td className="py-3 px-4 max-w-[240px] truncate" title={log.reason}>{log.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
        <div>
        {/* Table Controls Row */}
        <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Itemized Invoices & Billing Records
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Review consultations, admission bills, payment statuses, and printable receipts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search invoice, patient, MRN..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-600 bg-white"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Bill Type Filter */}
            <select
              value={billTypeFilter}
              onChange={(e) => setBillTypeFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-600"
            >
              <option value="ALL">All Bill Types</option>
              <option value="Doctor Visit">Doctor Visit</option>
              <option value="Bed / ICU / CCU">Bed / ICU / CCU</option>
              <option value="Nurse Care Service">Nurse Care Service</option>
              <option value="Nurse Overtime Due">Nurse Overtime Due</option>
            </select>

            {/* Status Filter Tabs */}
            <div className="inline-flex rounded-xl p-1 bg-slate-100 border border-slate-200 text-xs">
              <button
                onClick={() => setStatusFilter("ALL")}
                className={`px-3 py-1 rounded-lg font-semibold transition ${
                  statusFilter === "ALL" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All
              </button>
              <button
                onClick={() => setStatusFilter("DUE")}
                className={`px-3 py-1 rounded-lg font-semibold transition ${
                  statusFilter === "DUE" ? "bg-white text-rose-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Due
              </button>
              <button
                onClick={() => setStatusFilter("PAID")}
                className={`px-3 py-1 rounded-lg font-semibold transition ${
                  statusFilter === "PAID"
                    ? "bg-white text-emerald-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Paid
              </button>
            </div>
          </div>
        </div>

        {/* Invoices Table */}
        {loadingInvoices ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading invoice records...</div>
        ) : filteredInvoices.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-semibold text-slate-800">No Invoices Found</p>
            <p className="text-xs text-slate-500 mt-1">
              No bills match the selected status filter or search query.
            </p>
          </div>
        ) : (
          <div className="w-full overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
            <table className="min-w-[900px] w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-100/90 border-b-2 border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider">
                  <th className="py-3.5 px-4 whitespace-nowrap sticky left-0 bg-slate-100 z-10 shadow-xs">Invoice #</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Patient</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Type</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Description</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Total (৳)</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Paid (৳)</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Due (৳)</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvoices.map((inv) => {
                  const totalAmt = Number(inv.amount_bdt || 0);
                  const paidAmt = Number(inv.paid_amount_bdt || 0);
                  const dueAmt = Number(
                    inv.due_amount_bdt !== undefined && inv.due_amount_bdt !== null
                      ? inv.due_amount_bdt
                      : Math.max(0, totalAmt - paidAmt)
                  );
                  const isPaid = dueAmt <= 0 || inv.payment_status?.toUpperCase() === "PAID";
                  const isPartial = !isPaid && paidAmt > 0;
                  return (
                    <tr key={inv.id} className="interactive-row transition-colors duration-150">
                      {/* Invoice Code */}
                      <td className="py-3.5 px-4 font-mono font-bold text-emerald-700 text-xs whitespace-nowrap sticky left-0 bg-white z-10 shadow-xs">
                        <div>{inv.invoice_number}</div>
                        <div className="text-xs text-slate-600 font-sans font-medium mt-0.5">
                          {inv.issue_date || new Date(inv.created_at).toLocaleDateString()}
                        </div>
                      </td>

                      {/* Patient */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          onClick={() =>
                            openPatientProfile(inv.patient_id ?? inv.patient_mrn ?? inv.patient_name, {
                              name: inv.patient_name,
                              mrn: inv.patient_mrn,
                              phone: inv.patient_phone,
                            })
                          }
                          className="clickable-trigger font-semibold text-slate-900 cursor-pointer text-left block text-xs"
                          title="Click to view Patient Profile"
                        >
                          {inv.patient_name || "Patient"}
                        </button>
                        <div className="text-[11px] text-slate-500 font-mono">
                          <button
                            onClick={() =>
                              openPatientProfile(inv.patient_id ?? inv.patient_mrn ?? inv.patient_name, {
                                name: inv.patient_name,
                                mrn: inv.patient_mrn,
                                phone: inv.patient_phone,
                              })
                            }
                            className="clickable-trigger"
                          >
                            {inv.patient_mrn || "MRN-N/A"}
                          </button>
                        </div>
                      </td>

                      {/* Bill Type Badge */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                            inv.bill_type === "Nurse Overtime Due"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : inv.bill_type === "Nurse Care Service"
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : "bg-slate-100 text-slate-700 border-slate-200"
                          }`}
                        >
                          {inv.bill_type === "Nurse Overtime Due" ? (
                            <Clock className="w-3 h-3 text-amber-600" />
                          ) : inv.bill_type === "Nurse Care Service" ? (
                            <HeartPulse className="w-3 h-3 text-emerald-600" />
                          ) : inv.bill_type === "Bed / ICU / CCU" ? (
                            <Bed className="w-3 h-3 text-slate-600" />
                          ) : (
                            <Stethoscope className="w-3 h-3 text-slate-600" />
                          )}
                          <span>{inv.bill_type || "Doctor Visit"}</span>
                        </span>
                      </td>

                      {/* Description */}
                      <td className="py-3.5 px-4 text-xs text-slate-600 max-w-[200px] truncate">
                        {inv.description}
                      </td>

                      {/* Total Amount */}
                      <td className="py-3.5 px-4 font-mono font-semibold text-xs text-slate-900 whitespace-nowrap">
                        ৳{Number(inv.amount_bdt).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>

                      {/* Paid Amount */}
                      <td className="py-3.5 px-4 font-mono text-xs text-emerald-700 font-medium whitespace-nowrap">
                        ৳{Number(inv.paid_amount_bdt).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>

                      {/* Due Amount */}
                      <td className="py-3.5 px-4 font-mono font-bold text-xs whitespace-nowrap">
                        {inv.due_amount_bdt > 0 ? (
                          <span className="text-rose-600">
                            ৳{Number(inv.due_amount_bdt).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        ) : (
                          <span className="text-emerald-700">৳0.00</span>
                        )}
                      </td>

                      {/* Status Pill */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isPaid ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Paid
                          </span>
                        ) : isPartial ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            Partial (৳{dueAmt.toLocaleString()})
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            Due
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedInvoiceForBreakdown(inv);
                              setReceiptModalMode("DETAILS");
                            }}
                            className="btn-brand-secondary inline-flex items-center gap-1 px-2.5 py-1 text-slate-700 bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer"
                            title="View Itemized Cost Breakdown"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Details</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedInvoiceForBreakdown(inv);
                              setReceiptModalMode("PRINT");
                            }}
                            className="btn-brand-secondary inline-flex items-center gap-1 px-2.5 py-1 text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer"
                            title="Print Official Hospital Receipt"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Receipt</span>
                          </button>

                          {!isPaid && (
                            <button
                              type="button"
                              onClick={() => handleOpenPaymentModal(inv)}
                              className="btn-brand-primary px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-xs font-semibold shadow-xs hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer"
                            >
                              Collect Payment
                            </button>
                          )}

                          {dueAmt > 0 && (
                            <button
                              type="button"
                              onClick={() => handleOpenCollectDue(inv)}
                              className="btn-brand-secondary inline-flex items-center gap-1 px-2.5 py-1 text-amber-800 bg-amber-50 border border-amber-200 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer"
                              title="Collect Due & Print Receipt"
                            >
                              <Banknote className="w-3.5 h-3.5" />
                              <span>Collect Due</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleOpenCancelRefund(inv)}
                            className="btn-brand-secondary inline-flex items-center gap-1 px-2.5 py-1 text-rose-700 bg-rose-50 border border-rose-200 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer"
                            title="Cancel / Refund Invoice"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Cancel</span>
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
      )}
      </div>

      {/* MODAL: Collect Due & Print Receipt */}
      {selectedInvoiceForDue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl w-[94vw] max-w-lg max-h-[88vh] overflow-y-auto p-5 shadow-2xl border border-slate-200 space-y-4 my-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Banknote className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Collect Due Payment</h3>
                  <p className="text-xs text-slate-500">Invoice {selectedInvoiceForDue.invoice_number}</p>
                </div>
              </div>
              <button onClick={() => setSelectedInvoiceForDue(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {dueError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{dueError}</div>
            )}

            {dueReceipt ? (
              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-center space-y-1">
                  <div className="text-xs text-emerald-700 font-semibold uppercase">Payment Collected</div>
                  <div className="text-2xl font-black text-emerald-800">৳{Number(dueReceipt.amount_collected || 0).toLocaleString()}</div>
                  <div className="text-xs text-slate-600">
                    Remaining Due: ৳{Number(dueReceipt.remaining_due || 0).toLocaleString()} • {dueReceipt.payment_method}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">Ref: {dueReceipt.transaction_ref}</div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => {
                      const inv = selectedInvoiceForDue;
                      setSelectedInvoiceForDue(null);
                      setSelectedInvoiceForBreakdown(inv);
                      setReceiptModalMode("PRINT");
                    }}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print Receipt
                  </button>
                  <button
                    onClick={() => setSelectedInvoiceForDue(null)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Amount to Collect (৳)</label>
                    <input
                      type="number"
                      value={dueAmountInput}
                      onChange={(e) => setDueAmountInput(Number(e.target.value))}
                      className="w-full p-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Payment Method</label>
                    <select
                      value={dueMethod}
                      onChange={(e) => setDueMethod(e.target.value)}
                      className="w-full p-2.5 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="CASH">Cash</option>
                      <option value="BKASH">bKash</option>
                      <option value="CARD">Card</option>
                      <option value="BANK">Bank</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Transaction Ref (optional)</label>
                  <input
                    type="text"
                    value={dueRef}
                    onChange={(e) => setDueRef(e.target.value)}
                    placeholder="e.g. BKASH-99281"
                    className="w-full p-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Notes (optional)</label>
                  <input
                    type="text"
                    value={dueNotes}
                    onChange={(e) => setDueNotes(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedInvoiceForDue(null)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl font-semibold hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleCollectDue}
                    disabled={collectingDue || Number(dueAmountInput) <= 0}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {collectingDue ? "Collecting..." : "Collect & Receipt"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Cancel / Refund Invoice */}
      {selectedInvoiceForCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl w-[94vw] max-w-lg max-h-[88vh] overflow-y-auto p-5 shadow-2xl border border-slate-200 space-y-4 my-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                  <X className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Cancel / Refund Invoice</h3>
                  <p className="text-xs text-slate-500">Invoice {selectedInvoiceForCancel.invoice_number}</p>
                </div>
              </div>
              <button onClick={() => setSelectedInvoiceForCancel(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {cancelError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{cancelError}</div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reason (mandatory)</label>
                <textarea
                  rows={2}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Patient cancelled, duplicate invoice, service not rendered..."
                  className="w-full p-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Refund Amount (৳)</label>
                  <input
                    type="number"
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(Number(e.target.value))}
                    className="w-full p-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Refund Method</label>
                  <select
                    value={refundMethod}
                    onChange={(e) => setRefundMethod(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-rose-500"
                  >
                    <option value="CASH">Cash</option>
                    <option value="BKASH">bKash</option>
                    <option value="CARD">Card</option>
                    <option value="BANK">Bank</option>
                  </select>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                This action is permanent and recorded in the immutable Cancellation & Refund Log with your user ID, timestamp, and reason.
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedInvoiceForCancel(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCancelRefund}
                  disabled={cancelling}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {cancelling ? "Processing..." : refundAmount > 0 ? "Cancel & Refund" : "Cancel Invoice"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: Confirm Doctor-Assigned Unit Bill */}
      {selectedUnitForConfirmation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-2xl w-[94vw] max-w-lg max-h-[88vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-5 my-auto flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Bed className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Confirm Unit Admission & Bill</h3>
                  <p className="text-xs text-slate-500">Unit: {selectedUnitForConfirmation.unit_code}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedUnitForConfirmation(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Patient & Facility Summary */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Patient:</span>
                <span className="font-semibold text-slate-900">
                  {selectedUnitForConfirmation.patient_name} ({selectedUnitForConfirmation.patient_mrn})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Facility / Category:</span>
                <span className="font-semibold text-slate-900">
                  {selectedUnitForConfirmation.unit_name} ({selectedUnitForConfirmation.category})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Prescribing Doctor:</span>
                <span className="font-semibold text-slate-900">{selectedUnitForConfirmation.doctor_name}</span>
              </div>
            </div>

            {/* Form Inputs */}
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Stay Duration (Days) *</label>
                  <input
                    type="number"
                    min={1}
                    value={admissionDays}
                    onChange={(e) => setAdmissionDays(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Daily Rate (৳ BDT) *</label>
                  <input
                    type="number"
                    min={0}
                    value={customDailyRate}
                    onChange={(e) => setCustomDailyRate(Math.max(0, parseFloat(e.target.value) || 0))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>

              {/* Real-time Calculation */}
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200/60 flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-900">Estimated Total Bill:</span>
                <span className="text-base font-bold font-mono text-emerald-800">
                  ৳{(admissionDays * customDailyRate).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Admission Notes</label>
                <textarea
                  rows={2}
                  value={admissionNotes}
                  onChange={(e) => setAdmissionNotes(e.target.value)}
                  placeholder="Admission notes, clinical reasons..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedUnitForConfirmation(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmUnitMutation.isPending}
                onClick={() =>
                  confirmUnitMutation.mutate({
                    unit_id: selectedUnitForConfirmation.unit_id,
                    patient_id: selectedUnitForConfirmation.patient_id,
                    days: admissionDays,
                    daily_rate_bdt: customDailyRate,
                    notes: admissionNotes,
                  })
                }
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center gap-2"
              >
                {confirmUnitMutation.isPending ? "Confirming..." : "Confirm & Generate Invoice"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Record Payment / Confirm Bill Paid */}
      {selectedInvoiceForPayment && (() => {
        const modalTotal = Number(selectedInvoiceForPayment.amount_bdt || 0);
        const modalPaid = Number(selectedInvoiceForPayment.paid_amount_bdt || 0);
        const modalDue = Number(
          selectedInvoiceForPayment.due_amount_bdt !== undefined && selectedInvoiceForPayment.due_amount_bdt !== null
            ? selectedInvoiceForPayment.due_amount_bdt
            : Math.max(0, modalTotal - modalPaid)
        );
        const received = Number(amountToPay) || 0;
        const remainingDue = Math.max(0, modalDue - received);
        const changeReturn = received > modalDue ? received - modalDue : 0;
        const isExact = received === modalDue;
        const isPartial = received > 0 && received < modalDue;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in overflow-y-auto">
            <div className="bg-white rounded-2xl w-[94vw] max-w-lg max-h-[88vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4 my-auto flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                    ৳
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Record Patient Payment</h3>
                    <p className="text-xs text-slate-500">Invoice: {selectedInvoiceForPayment.invoice_number} • {selectedInvoiceForPayment.bill_type}</p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedInvoiceForPayment(null)}
                  className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Bill Summary */}
              <div className="bg-emerald-50/70 p-3.5 rounded-xl border border-emerald-200 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Patient:</span>
                  <span className="font-semibold text-slate-900">{selectedInvoiceForPayment.patient_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Service:</span>
                  <span className="font-semibold text-slate-900">{selectedInvoiceForPayment.bill_type}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Total Billed:</span>
                  <span className="font-mono font-semibold text-slate-800">
                    ৳{modalTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
                {modalPaid > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span className="font-medium">Paid So Far:</span>
                    <span className="font-mono font-bold">
                      ৳{modalPaid.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-1 border-t border-emerald-200">
                  <span className="text-rose-600 font-bold">Outstanding Due:</span>
                  <span className="font-mono font-bold text-rose-600 text-sm">
                    ৳{modalDue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">Select Payment Method *</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(["Cash", "bKash/Nagad", "SSLCommerz Online", "Card"] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 transition ${
                        paymentMethod === method
                          ? "bg-emerald-50 border-emerald-500 text-emerald-800 shadow-xs"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {method === "Cash" && <Banknote className="w-4 h-4" />}
                      {method === "bKash/Nagad" && <Smartphone className="w-4 h-4" />}
                      {method === "SSLCommerz Online" && <Sparkles className="w-4 h-4" />}
                      {method === "Card" && <CreditCard className="w-4 h-4" />}
                      <span>{method}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Amount to Pay (Tendered) & Quick Chips */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700">Amount Received in BDT (৳) *</label>
                  <span className="text-[11px] text-slate-500">Tendered by patient</span>
                </div>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={amountToPay || ""}
                  onChange={(e) => setAmountToPay(parseFloat(e.target.value) || 0)}
                  placeholder="Enter amount in BDT..."
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-600 font-mono font-bold text-slate-900"
                />

                {/* Quick-Fill Suggestion Chips */}
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mr-1">Quick Select:</span>
                  <button
                    type="button"
                    onClick={() => setAmountToPay(modalDue)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-[11px] font-bold transition flex items-center gap-1"
                  >
                    Full Due (৳{modalDue.toLocaleString()})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAmountToPay(Math.round(modalDue * 0.5))}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-[11px] font-semibold transition"
                  >
                    50% (৳{Math.round(modalDue * 0.5).toLocaleString()})
                  </button>
                  {modalDue > 500 && (
                    <button
                      type="button"
                      onClick={() => setAmountToPay(500)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-[11px] font-semibold transition"
                    >
                      ৳500
                    </button>
                  )}
                  {modalDue > 1000 && (
                    <button
                      type="button"
                      onClick={() => setAmountToPay(1000)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-[11px] font-semibold transition"
                    >
                      ৳1,000
                    </button>
                  )}
                </div>
              </div>

              {/* Real-time Reactive Settlement Calculator Card */}
              <div className="rounded-xl border p-3 bg-slate-50/70 border-slate-200 text-xs transition-all">
                {received <= 0 ? (
                  <div className="flex items-center gap-2 text-rose-600 font-semibold py-1">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Please enter an amount greater than ৳0 to record payment.</span>
                  </div>
                ) : isPartial ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700">Remaining Balance:</span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-mono font-black text-xs">
                        <span>Remaining Due After Payment: ৳{remainingDue.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-900 bg-amber-50 p-2 rounded-lg border border-amber-200">
                      ⚡ <strong>Partial Settlement:</strong> Invoice status will update to <strong>Partial</strong> and stay open for remaining balance.
                    </p>
                  </div>
                ) : isExact ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700">Settlement Status:</span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 font-mono font-black text-xs">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Remaining Due: ৳0.00 — Full Settlement (PAID)</span>
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-900 bg-emerald-50 p-2 rounded-lg border border-emerald-200">
                      ✓ <strong>Full Bill Paid:</strong> Invoice will be marked <strong>PAID</strong> in full.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700">Settlement Status:</span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 font-mono font-black text-xs">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Remaining Due: ৳0.00 (PAID)</span>
                      </span>
                    </div>
                    {/* Prominent Change Return Alert */}
                    <div className="p-2.5 rounded-lg bg-blue-50 border-2 border-blue-300 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">Cash Change Return to Patient</span>
                        <span className="text-[11px] text-blue-900 font-medium">Tendered ৳{received.toLocaleString()} for ৳{modalDue.toLocaleString()} bill</span>
                      </div>
                      <div className="text-right">
                        <span className="font-mono font-black text-base text-blue-800 tabular-nums block">
                          ৳{changeReturn.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                        <span className="text-[9px] font-extrabold text-blue-700 uppercase tracking-wider">Hand Return Change</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Transaction Notes / Receipt Reference
                </label>
                <input
                  type="text"
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  placeholder="e.g. Counter #1, Cash payment confirmed"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedInvoiceForPayment(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={recordPaymentMutation.isPending || received <= 0}
                  onClick={() => {
                    if (paymentMethod !== "Cash") {
                      setIsBillingSandboxOpen(true);
                      return;
                    }
                    recordPaymentMutation.mutate({
                      invoiceId: selectedInvoiceForPayment.id,
                      payment_method: paymentMethod,
                      amount_paid: amountToPay,
                      amount_received: amountToPay,
                      notes: paymentNotes || `Collected via ${paymentMethod} at Billing Desk`,
                    });
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                >
                  {recordPaymentMutation.isPending
                    ? "Recording..."
                    : paymentMethod !== "Cash"
                    ? `Proceed to ${paymentMethod} Sandbox`
                    : "Confirm & Clear Bill"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Itemized Breakdown & Official Money Receipt Modal (Extracted Component) */}
      <OfficialMoneyReceiptModal
        invoice={selectedInvoiceForBreakdown}
        initialMode={receiptModalMode}
        onClose={() => setSelectedInvoiceForBreakdown(null)}
      />

      {selectedInvoiceForPayment && (
        <PaymentSandboxModal
          isOpen={isBillingSandboxOpen}
          onClose={() => setIsBillingSandboxOpen(false)}
          amount={amountToPay || Number(selectedInvoiceForPayment.due_amount_bdt || selectedInvoiceForPayment.amount_bdt || 0)}
          title="Invoice Settlement (Billing Desk)"
          referenceLabel={`Invoice #${selectedInvoiceForPayment.invoice_number}`}
          defaultMethod={paymentMethod}
          onSuccess={async (res) => {
            setIsBillingSandboxOpen(false);
            setPaymentMethod(res.payment_method);
            await recordPaymentMutation.mutateAsync({
              invoiceId: selectedInvoiceForPayment.id,
              payment_method: res.payment_method,
              amount_paid: res.paid_amount,
              amount_received: res.paid_amount,
              transaction_ref: res.transaction_ref,
              notes: paymentNotes || `Collected via ${res.payment_method} Sandbox (Ref: ${res.transaction_ref})`,
            });
          }}
        />
      )}
    </div>
  );
}
