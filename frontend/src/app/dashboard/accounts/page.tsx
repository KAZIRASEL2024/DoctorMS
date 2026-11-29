"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { useBranding } from "@/lib/branding-context";
import { BackButton } from "@/components/ui/back-button";
import {
  InvoiceReceiptModal,
  InvoiceModalData,
} from "@/components/billing/invoice-receipt-modal";
import {
  Receipt,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Printer,
  CreditCard,
  Banknote,
  Smartphone,
  Building,
  User,
  Phone,
  Calendar,
  FlaskConical,
  AlertCircle,
  Eye,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  X,
  Plus,
  DollarSign,
  ArrowRight,
  Sparkles,
} from "lucide-react";

interface InvoiceRecord {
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
  line_items?: any[];
}

export default function AccountsDeskPage() {
  const queryClient = useQueryClient();
  const { user, currentRole } = useAuth();
  const { settings } = useBranding();

  // Search and Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "DUE" | "PAID">("ALL");
  const [billTypeFilter, setBillTypeFilter] = useState<string>("ALL");

  // Payment Collection Modal State
  const [collectingInvoice, setCollectingInvoice] = useState<InvoiceRecord | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<string>("Cash");
  const [amountPaid, setAmountPaid] = useState<number>(0);
  const [cashierNotes, setCashierNotes] = useState<string>("");
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Print Proof / Breakdown Modal State
  const [receiptInvoice, setReceiptInvoice] = useState<InvoiceModalData | null>(null);
  const [receiptMode, setReceiptMode] = useState<"DETAILS" | "PRINT">("PRINT");

  // Toast notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Fetch all invoices
  const {
    data: invoices = [],
    isLoading,
    refetch,
    isRefetching,
  } = useQuery<InvoiceRecord[]>({
    queryKey: ["accounts-invoices", statusFilter, billTypeFilter, searchTerm],
    queryFn: () =>
      apiClient<InvoiceRecord[]>("/billing/invoices", {
        params: {
          status: statusFilter !== "ALL" ? statusFilter : undefined,
          bill_type: billTypeFilter !== "ALL" ? billTypeFilter : undefined,
          search: searchTerm.trim() || undefined,
        },
      }),
    refetchInterval: 15000,
  });

  // Client-side quick filter & statistics
  const metrics = useMemo(() => {
    let totalInvoiced = 0;
    let totalCollected = 0;
    let totalDue = 0;
    let labTestCount = 0;

    invoices.forEach((inv) => {
      const amt = Number(inv.amount_bdt || 0);
      const paid = Number(inv.paid_amount_bdt || 0);
      const due = Number(inv.due_amount_bdt || 0);

      totalInvoiced += amt;
      totalCollected += paid;
      totalDue += due;

      if (inv.bill_type?.toLowerCase().includes("lab")) {
        labTestCount++;
      }
    });

    return { totalInvoiced, totalCollected, totalDue, labTestCount };
  }, [invoices]);

  // Handle open payment collection modal
  const handleOpenPaymentCollection = (inv: InvoiceRecord) => {
    setCollectingInvoice(inv);
    setPaymentMethod("Cash");
    setAmountPaid(Number(inv.due_amount_bdt || inv.amount_bdt || 0));
    setCashierNotes("");
    setActionError(null);
  };

  // Submit payment confirmation
  const handleConfirmPayment = async () => {
    if (!collectingInvoice) return;
    setIsProcessingPayment(true);
    setActionError(null);

    try {
      const res = await apiClient<InvoiceRecord>(
        `/invoices/${collectingInvoice.id}/confirm-payment`,
        {
          method: "POST",
          body: JSON.stringify({
            payment_method: paymentMethod,
            amount_bdt: amountPaid,
            notes: cashierNotes || `Collected via ${paymentMethod} at Central Accounts Desk`,
          }),
        }
      );

      // Invalidate queries
      queryClient.invalidateQueries({ queryKey: ["accounts-invoices"] });
      queryClient.invalidateQueries({ queryKey: ["all-invoices"] });
      queryClient.invalidateQueries({ queryKey: ["admin-patient-lab-reports"] });

      showToast(`Payment of ৳${amountPaid.toLocaleString()} confirmed for Invoice #${collectingInvoice.invoice_number}`);

      // Close collection modal and immediately open official print proof receipt
      setCollectingInvoice(null);
      setReceiptInvoice(res as any);
      setReceiptMode("PRINT");
    } catch (err: any) {
      console.error("Payment confirmation failed", err);
      setActionError(err.message || "Failed to confirm payment. Please try again.");
    } finally {
      setIsProcessingPayment(false);
    }
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-6 right-6 z-50 bg-emerald-700 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2.5 text-xs sm:text-sm font-semibold animate-in fade-in slide-in-from-top-4">
          <CheckCircle2 className="w-5 h-5 text-emerald-200 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header Card */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <BackButton fallbackHref="/dashboard/receptionist" />
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Receipt className="w-5 h-5" />
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Accounts Desk & Cash Counter
              </h1>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
            Lookup hospital bills & multi-test diagnostic orders, collect cash or digital payments, and issue official stamped Money Receipts with diagnostic room numbers.
          </p>
        </div>

        {/* Quick Shortcut Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isRefetching}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefetching ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <Link
            href="/lab-facilities"
            className="px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <FlaskConical className="w-4 h-4 text-emerald-600" />
            <span>Book Lab Tests</span>
          </Link>

          <Link
            href="/dashboard/billing"
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
          >
            <CreditCard className="w-4 h-4 text-emerald-400" />
            <span>General Billing Desk</span>
          </Link>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold uppercase tracking-wider">
            <span>Total Collected</span>
            <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-2 font-mono tabular-nums">
            ৳{metrics.totalCollected.toLocaleString(undefined, { minimumFractionDigits: 0 })}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Verified Paid Receipts</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold uppercase tracking-wider">
            <span>Outstanding Due</span>
            <span className="p-1.5 rounded-lg bg-rose-50 text-rose-600">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-rose-600 mt-2 font-mono tabular-nums">
            ৳{metrics.totalDue.toLocaleString(undefined, { minimumFractionDigits: 0 })}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Awaiting Cashier Settlement</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold uppercase tracking-wider">
            <span>Diagnostic Orders</span>
            <span className="p-1.5 rounded-lg bg-cyan-50 text-cyan-600">
              <FlaskConical className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2 font-mono tabular-nums">
            {metrics.labTestCount}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Lab Test Packages</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold uppercase tracking-wider">
            <span>Total Invoices</span>
            <span className="p-1.5 rounded-lg bg-purple-50 text-purple-600">
              <Receipt className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2 font-mono tabular-nums">
            {invoices.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">All Recorded Transactions</div>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
        {/* Prominent Search Bar */}
        <div className="relative">
          <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Invoice Number (e.g. INV-LAB-...), Patient Name, MRN, or Phone Number..."
            className="w-full pl-12 pr-10 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm("")}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Status Tabs & Bill Type Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          {/* Status Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => setStatusFilter("ALL")}
              className={`px-3 py-1.5 rounded-xl transition ${
                statusFilter === "ALL" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              All Invoices ({invoices.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("DUE")}
              className={`px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 ${
                statusFilter === "DUE" ? "bg-rose-600 text-white shadow-xs" : "text-slate-600 hover:text-rose-600"
              }`}
            >
              <span>Due (Pending Payment)</span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("PAID")}
              className={`px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 ${
                statusFilter === "PAID" ? "bg-emerald-600 text-white shadow-xs" : "text-slate-600 hover:text-emerald-700"
              }`}
            >
              <span>Paid (Verified Proof)</span>
            </button>
          </div>

          {/* Bill Type Selector */}
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 font-semibold">Category:</span>
            <select
              value={billTypeFilter}
              onChange={(e) => setBillTypeFilter(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ALL">All Categories</option>
              <option value="Lab Diagnostic">Lab Diagnostic Tests</option>
              <option value="Doctor Visit">Doctor Consultation</option>
              <option value="Bed">Bed / ICU / CCU Admission</option>
              <option value="Nurse">Home Care Nursing</option>
            </select>
          </div>
        </div>
      </div>

      {/* Invoices List Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="font-extrabold text-base text-slate-900">Hospital Billing & Cashier Ledger</h2>
            <span className="text-xs text-slate-500">({invoices.length} entries)</span>
          </div>
          <span className="text-xs text-slate-400 font-mono">Real-time DB Sync</span>
        </div>

        {isLoading ? (
          <div className="py-20 text-center text-sm text-slate-400">Loading accounts ledger...</div>
        ) : invoices.length === 0 ? (
          <div className="py-16 text-center px-4">
            <Receipt className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">No invoices found</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              No billing records match your current search & filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Invoice # & Date</th>
                  <th className="py-3 px-4">Patient Demographics</th>
                  <th className="py-3 px-4">Service & Diagnostic Tests</th>
                  <th className="py-3 px-4 text-right">Total (৳)</th>
                  <th className="py-3 px-4 text-right">Due (৳)</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Cashier Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => {
                  const isPaid = Number(inv.due_amount_bdt) <= 0 || inv.payment_status?.toUpperCase() === "PAID";
                  const isLab = inv.bill_type?.toLowerCase().includes("lab");

                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70 transition">
                      {/* Invoice # & Date */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-900 text-xs sm:text-sm">
                          {inv.invoice_number}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {new Date(inv.created_at).toLocaleDateString()} at{" "}
                          {new Date(inv.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </div>
                      </td>

                      {/* Patient Demographics */}
                      <td className="py-3.5 px-4 min-w-[180px]">
                        <div className="font-bold text-slate-900">{inv.patient_name || "Patient"}</div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono font-semibold text-slate-700">{inv.patient_mrn || "MRN-N/A"}</span>
                          {inv.patient_phone && <span>• 📞 {inv.patient_phone}</span>}
                        </div>
                      </td>

                      {/* Service & Itemized Tests with Room Numbers */}
                      <td className="py-3.5 px-4 max-w-[280px]">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isLab
                                ? "bg-cyan-50 text-cyan-800 border-cyan-200"
                                : inv.bill_type?.includes("Nurse")
                                ? "bg-purple-50 text-purple-800 border-purple-200"
                                : inv.bill_type?.includes("Bed")
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : "bg-emerald-50 text-emerald-800 border-emerald-200"
                            }`}
                          >
                            {inv.bill_type}
                          </span>
                        </div>

                        {/* Description or Line items preview */}
                        <div className="text-xs text-slate-700 font-medium mt-1 truncate" title={inv.description}>
                          {inv.description}
                        </div>

                        {/* Room Location if present in line items */}
                        {inv.line_items && inv.line_items.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {inv.line_items.slice(0, 2).map((item: any, idx: number) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 text-[10px] text-emerald-800 bg-emerald-50/80 px-1.5 py-0.5 rounded border border-emerald-200"
                              >
                                <Building className="w-2.5 h-2.5 text-emerald-600" />
                                <span className="truncate max-w-[140px]">{item.location}</span>
                              </span>
                            ))}
                            {inv.line_items.length > 2 && (
                              <span className="text-[10px] text-slate-400 font-bold">
                                +{inv.line_items.length - 2} more
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Total Amount */}
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        ৳{Number(inv.amount_bdt).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>

                      {/* Due Amount */}
                      <td className="py-3.5 px-4 text-right font-mono font-bold whitespace-nowrap">
                        <span className={Number(inv.due_amount_bdt) > 0 ? "text-rose-600" : "text-emerald-700"}>
                          ৳{Number(inv.due_amount_bdt).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </td>

                      {/* Payment Status Badge */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {isPaid ? (
                          <div className="inline-flex flex-col items-center">
                            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px] flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Paid</span>
                            </span>
                            {inv.payment_method && (
                              <span className="text-[10px] text-slate-500 mt-0.5">({inv.payment_method})</span>
                            )}
                          </div>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[11px] inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-rose-500" />
                            <span>Due</span>
                          </span>
                        )}
                      </td>

                      {/* Cashier Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isPaid ? (
                            <button
                              type="button"
                              onClick={() => handleOpenPaymentCollection(inv)}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
                            >
                              <Banknote className="w-3.5 h-3.5" />
                              <span>Collect Payment</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setReceiptInvoice(inv as any);
                                setReceiptMode("PRINT");
                              }}
                              className="px-3 py-1.5 bg-white border border-emerald-600 text-emerald-700 hover:bg-emerald-50 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                            >
                              <Printer className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Print Money Receipt</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setReceiptInvoice(inv as any);
                              setReceiptMode("DETAILS");
                            }}
                            className="p-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
                            title="View Full Itemized Breakdown"
                          >
                            <Eye className="w-4 h-4" />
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

      {/* ========================================================================= */}
      {/* COLLECT PAYMENT & ISSUE MONEY RECEIPT MODAL                                */}
      {/* ========================================================================= */}
      {collectingInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-bold shadow-xs">
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">Collect Accounts Payment</h3>
                  <p className="text-xs text-slate-500">
                    Invoice #{collectingInvoice.invoice_number} • {collectingInvoice.bill_type}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCollectingInvoice(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4 text-xs text-slate-800">
              {/* Patient Demographics Banner */}
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-emerald-800 font-bold uppercase tracking-wider block">Patient</span>
                  <strong className="text-sm font-bold text-slate-900">{collectingInvoice.patient_name}</strong>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    MRN: <span className="font-mono font-semibold">{collectingInvoice.patient_mrn}</span> • 📞{" "}
                    {collectingInvoice.patient_phone || "N/A"}
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[10px] text-emerald-800 font-bold uppercase tracking-wider block">Due Amount</span>
                  <span className="font-mono font-black text-xl text-rose-600 tabular-nums">
                    ৳{Number(collectingInvoice.due_amount_bdt || collectingInvoice.amount_bdt).toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Select Settlement Method *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {["Cash", "bKash / Nagad", "Card / POS", "Bank Transfer"].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 transition ${
                        paymentMethod === m
                          ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {m.includes("Cash") ? (
                        <Banknote className="w-4 h-4" />
                      ) : m.includes("bKash") ? (
                        <Smartphone className="w-4 h-4" />
                      ) : m.includes("Card") ? (
                        <CreditCard className="w-4 h-4" />
                      ) : (
                        <Building className="w-4 h-4" />
                      )}
                      <span>{m}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Amount to Collect */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Amount Received in BDT (৳) *
                </label>
                <input
                  type="number"
                  min="1"
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(Number(e.target.value))}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Cashier Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Cashier Notes / Transaction Reference (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Counter #1, Cash payment confirmed"
                  value={cashierNotes}
                  onChange={(e) => setCashierNotes(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Error Banner */}
              {actionError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="p-5 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setCollectingInvoice(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/50 rounded-xl transition"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={isProcessingPayment}
                onClick={handleConfirmPayment}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center gap-2 shadow-xs transition"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isProcessingPayment ? "Processing..." : "Confirm Payment Received & Issue Receipt"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* OFFICIAL MONEY RECEIPT / PROOF MODAL (PRINT & DETAILS)                    */}
      {/* ========================================================================= */}
      {receiptInvoice && (
        <InvoiceReceiptModal
          invoice={receiptInvoice}
          initialMode={receiptMode}
          onClose={() => setReceiptInvoice(null)}
          clinicName={settings?.hospital_name}
          clinicAddress={settings?.address}
          clinicPhone={settings?.emergency_hotline}
        />
      )}
    </div>
  );
}