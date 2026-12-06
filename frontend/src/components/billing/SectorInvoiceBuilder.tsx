"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Plus, Printer, Receipt, Search, Trash2 } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { PaymentSandboxModal } from "@/components/modals/PaymentSandboxModal";
import {
  BillingInvoiceDTO,
  BillingSector,
  EnrolledPatientOption,
  SectorLineItemInput,
  SectorPaymentMethod,
  SectorPaymentStatus,
} from "./types";

const BILLING_SECTORS: ReadonlyArray<BillingSector> = [
  "Doctor Consultation",
  "Diagnostic & Lab",
  "Ward / Cabin / ICU",
  "Home Care Nursing",
  "Emergency / Procedure",
];

const PAYMENT_METHODS: ReadonlyArray<SectorPaymentMethod> = [
  "Cash",
  "bKash",
  "Nagad",
  "SSLCommerz Online",
  "Card / POS",
];

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg.length > 0) return msg;
  }
  return fallback;
}

export interface SectorInvoiceBuilderProps {
  isOpen: boolean;
  enrolledPatients: EnrolledPatientOption[];
  onInvoiceCreated: (created: BillingInvoiceDTO) => void;
  onNotify: (message: string) => void;
}

export function SectorInvoiceBuilder({
  isOpen,
  enrolledPatients,
  onInvoiceCreated,
  onNotify,
}: SectorInvoiceBuilderProps) {
  const queryClient = useQueryClient();

  const [genPatientSearch, setGenPatientSearch] = useState<string>("");
  const [genPatientId, setGenPatientId] = useState<string>("");
  const [genSector, setGenSector] = useState<BillingSector>("Doctor Consultation");
  const [genItems, setGenItems] = useState<SectorLineItemInput[]>([
    { description: "", quantity: 1, unit_price: 500 },
  ]);
  const [genDiscount, setGenDiscount] = useState<number>(0);
  const [genPaymentStatus, setGenPaymentStatus] = useState<SectorPaymentStatus>("Paid");
  const [genPaymentMethod, setGenPaymentMethod] = useState<string>("Cash");
  const [genNotes, setGenNotes] = useState<string>("");
  const [genError, setGenError] = useState<string | null>(null);
  const [isSectorSandboxOpen, setIsSectorSandboxOpen] = useState<boolean>(false);

  const filteredGenPatients = useMemo(() => {
    const q = genPatientSearch.trim().toLowerCase();
    if (!q) return enrolledPatients;
    return enrolledPatients.filter((p) => {
      const fullName = `${p.first_name || ""} ${p.last_name || ""}`.toLowerCase();
      return (
        fullName.includes(q) ||
        (p.mrn || "").toLowerCase().includes(q) ||
        (p.phone || "").toLowerCase().includes(q)
      );
    });
  }, [enrolledPatients, genPatientSearch]);

  const genSubtotal = useMemo(
    () =>
      genItems.reduce(
        (sum, it) => sum + (Number(it.unit_price) || 0) * Math.max(1, Number(it.quantity) || 1),
        0
      ),
    [genItems]
  );

  const genTotalBdt = Math.max(
    0,
    genSubtotal - Math.min(genSubtotal, Math.max(0, Number(genDiscount) || 0))
  );

  // Live commercial calculation (percent-based discount + partial due)
  const genDiscountPercent = genSubtotal > 0 ? (Math.min(genSubtotal, Math.max(0, Number(genDiscount) || 0)) / genSubtotal) * 100 : 0;
  const genNetPayable = genTotalBdt;
  const genInitialPaid = genPaymentStatus === "Paid" ? genNetPayable : 0;
  const genRemainingDue = Math.max(0, genNetPayable - genInitialPaid);
  const genNeedsAdminApproval = genDiscountPercent > 10.0;

  const createSectorInvoiceMutation = useMutation({
    mutationFn: async (overridePayment?: {
      payment_method: string;
      transaction_ref?: string;
    }) =>
      apiClient<BillingInvoiceDTO>("/billing/invoices", {
        method: "POST",
        body: JSON.stringify({
          patient_id: genPatientId,
          sector: genSector,
          items: genItems.map((it) => ({
            description: it.description.trim(),
            quantity: Math.max(1, Number(it.quantity) || 1),
            unit_price: Math.max(0, Number(it.unit_price) || 0),
          })),
          discount_amount: Math.max(0, Number(genDiscount) || 0),
          payment_status: genPaymentStatus,
          payment_method:
            genPaymentStatus === "Paid"
              ? overridePayment?.payment_method || genPaymentMethod
              : null,
          transaction_ref: overridePayment?.transaction_ref || null,
          notes: genNotes.trim() || null,
        }),
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["accounts-invoices"] });
      queryClient.invalidateQueries({ queryKey: ["all-invoices"] });
      setGenError(null);
      setGenItems([{ description: "", quantity: 1, unit_price: 500 }]);
      setGenDiscount(0);
      setGenNotes("");
      onNotify(
        `Official Invoice #${created.invoice_number} generated (৳${Number(created.amount_bdt).toLocaleString()})!`
      );
      onInvoiceCreated(created);
    },
    onError: (err: unknown) => {
      setGenError(
        getErrorMessage(err, "Failed to generate invoice. Please verify patient and line items.")
      );
    },
  });

  const handleGenerateSectorInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    setGenError(null);
    if (!genPatientId) {
      setGenError("Please search and select an enrolled patient.");
      return;
    }
    const validItems = genItems.filter((it) => it.description.trim() && Number(it.unit_price) > 0);
    if (validItems.length === 0) {
      setGenError("Add at least one line item with description and unit price (> ৳0).");
      return;
    }
    if (genPaymentStatus === "Paid" && genPaymentMethod !== "Cash") {
      setIsSectorSandboxOpen(true);
      return;
    }
    createSectorInvoiceMutation.mutate(
      genPaymentStatus === "Paid"
        ? {
            payment_method: "Cash",
            transaction_ref: `CASH-${Date.now().toString().slice(-6)}`,
          }
        : undefined
    );
  };

  if (!isOpen) return null;

  return (
    <>
      <form
        onSubmit={handleGenerateSectorInvoice}
        className="bg-white rounded-2xl border border-emerald-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                Generate Sector Bill &amp; Official Money Receipt
              </h2>
              <p className="text-xs text-slate-600">
                Issue itemized bills across Doctor Consultation, Diagnostic &amp; Lab, Ward / Cabin /
                ICU, Home Care Nursing, or Procedures.
              </p>
            </div>
          </div>
          <div className="text-right bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-xl shrink-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
              Net Invoice Total
            </span>
            <span className="text-xl font-black text-emerald-700 font-mono tabular-nums">
              ৳{genTotalBdt.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        {genError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{genError}</span>
          </div>
        )}

        {/* Row 1: Patient Search & Selector + Billing Sector */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              1. Select Enrolled Patient (Search Name or MRN) *
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={genPatientSearch}
                onChange={(e) => {
                  const val = e.target.value;
                  setGenPatientSearch(val);
                  const norm = val.replace(/^mrn\s*:\s*/i, "").trim().toLowerCase();
                  if (norm) {
                    const exact = enrolledPatients.find(
                      (p) => (p.mrn || "").trim().toLowerCase() === norm
                    );
                    if (exact) setGenPatientId(exact.id);
                  }
                }}
                placeholder="Search patient by Name, MRN (e.g. MRN-2026-...), or Phone..."
                className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <select
              value={genPatientId}
              onChange={(e) => setGenPatientId(e.target.value)}
              className="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="">-- Choose Enrolled Patient ({filteredGenPatients.length}) --</option>
              {filteredGenPatients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.first_name} {p.last_name} — {p.mrn || "No MRN"} • {p.phone || "No phone"}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              2. Select Hospital Billing Sector *
            </label>
            <div className="flex flex-wrap gap-2">
              {BILLING_SECTORS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setGenSector(sec)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    genSector === sec
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50 hover:text-emerald-800"
                  }`}
                >
                  {sec}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 2: Line Items */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700">
              3. Billable Line Items (৳ BDT) *
            </label>
            <button
              type="button"
              onClick={() =>
                setGenItems((prev) => [...prev, { description: "", quantity: 1, unit_price: 500 }])
              }
              className="px-3 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Line Item</span>
            </button>
          </div>

          <div className="space-y-2">
            {genItems.map((it, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <div className="sm:col-span-6">
                  <input
                    type="text"
                    value={it.description}
                    onChange={(e) =>
                      setGenItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, description: e.target.value } : row
                        )
                      )
                    }
                    placeholder={`Service / item description (e.g. ${genSector} Charge)`}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="number"
                    min={1}
                    value={it.quantity}
                    onChange={(e) =>
                      setGenItems((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? { ...row, quantity: Math.max(1, parseInt(e.target.value, 10) || 1) }
                            : row
                        )
                      )
                    }
                    placeholder="Qty"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono font-bold bg-slate-50 focus:bg-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                      ৳
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={it.unit_price}
                      onChange={(e) =>
                        setGenItems((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, unit_price: parseFloat(e.target.value) || 0 }
                              : row
                          )
                        )
                      }
                      placeholder="Unit Price"
                      className="w-full pl-7 pr-3 py-2 border border-slate-200 rounded-xl text-xs font-mono font-bold bg-slate-50 focus:bg-white"
                    />
                  </div>
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  {genItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setGenItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700 transition cursor-pointer"
                      title="Remove line item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Row 3: Payment Status, Settlement Method, Discount & Submit */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-3 border-t border-slate-100 items-end">
          <div className="lg:col-span-3">
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              4. Payment Status *
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setGenPaymentStatus("Paid")}
                className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  genPaymentStatus === "Paid"
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                    : "bg-slate-50 text-slate-700 border-slate-200"
                }`}
              >
                Collect Now — Paid
              </button>
              <button
                type="button"
                onClick={() => setGenPaymentStatus("Due")}
                className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  genPaymentStatus === "Due"
                    ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                    : "bg-slate-50 text-slate-700 border-slate-200"
                }`}
              >
                Issue Due Invoice
              </button>
            </div>
          </div>

          {genPaymentStatus === "Paid" ? (
            <div className="lg:col-span-5">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Payment Method *
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PAYMENT_METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setGenPaymentMethod(m)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      genPaymentMethod === m
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="lg:col-span-5">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Billing Remarks (Optional)
              </label>
              <input
                type="text"
                value={genNotes}
                onChange={(e) => setGenNotes(e.target.value)}
                placeholder="Optional counter note or ward/doctor reference..."
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white"
              />
            </div>
          )}

          <div className="lg:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Discount (৳) — {genDiscountPercent.toFixed(1)}%
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={genDiscount}
              onChange={(e) => setGenDiscount(parseFloat(e.target.value) || 0)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono font-bold bg-slate-50 focus:bg-white"
            />
            {/* Live financial summary */}
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500 font-semibold">Subtotal</div>
                <div className="font-mono font-bold text-slate-900">৳{genSubtotal.toLocaleString()}</div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500 font-semibold">Net Payable</div>
                <div className="font-mono font-bold text-slate-900">৳{genNetPayable.toLocaleString()}</div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500 font-semibold">Initial Paid</div>
                <div className="font-mono font-bold text-emerald-700">৳{genInitialPaid.toLocaleString()}</div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500 font-semibold">Remaining Due</div>
                <div className="font-mono font-bold text-rose-600">৳{genRemainingDue.toLocaleString()}</div>
              </div>
            </div>
            {genNeedsAdminApproval && (
              <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                ⚠ Requires Admin Approval (Discount &gt; 10%)
              </div>
            )}
          </div>

          <div className="lg:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={createSectorInvoiceMutation.isPending}
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>
                {createSectorInvoiceMutation.isPending
                  ? "Generating..."
                  : "Generate Official Invoice"}
              </span>
            </button>
          </div>
        </div>
      </form>

      <PaymentSandboxModal
        isOpen={isSectorSandboxOpen}
        onClose={() => setIsSectorSandboxOpen(false)}
        amount={genTotalBdt}
        title={`${genSector} Invoice Settlement`}
        referenceLabel={`${genItems.length} Line Item(s)`}
        defaultMethod={genPaymentMethod}
        onSuccess={async (res) => {
          setIsSectorSandboxOpen(false);
          setGenPaymentMethod(res.payment_method);
          await createSectorInvoiceMutation.mutateAsync({
            payment_method: res.payment_method,
            transaction_ref: res.transaction_ref,
          });
        }}
      />
    </>
  );
}
