"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { BackButton } from "@/components/ui/back-button";
import {
  PaymentSandboxModal,
  SandboxPaymentResult,
} from "@/components/modals/PaymentSandboxModal";
import {
  FlaskConical,
  Search,
  X,
  Clock,
  Droplet,
  Building,
  Check,
  Plus,
  Calendar,
  CreditCard,
  Banknote,
  ShieldCheck,
  CheckCircle2,
  Printer,
  FileText,
  Trash2,
  AlertCircle,
} from "lucide-react";

interface LabTestItem {
  id: string;
  test_code: string;
  test_name: string;
  category: string;
  sample_type: string;
  price_bdt: number;
  report_delivery_time: string;
  room_number?: string;
  is_active: boolean;
  description?: string;
}

const DEFAULT_CATEGORIES = [
  "All",
  "Hematology",
  "Biochemistry",
  "Radiology",
  "Microbiology",
  "Pathology",
  "Cardiology",
];

function getLocalDateYYYYMMDD(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function PatientLabTestsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedTestIds, setSelectedTestIds] = useState<string[]>([]);
  const [preferredDate, setPreferredDate] = useState(getLocalDateYYYYMMDD());
  const [paymentMethod, setPaymentMethod] = useState<string>("bKash");
  const [isSandboxOpen, setIsSandboxOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<any | null>(null);

  const { data: rawTests = [], isLoading } = useQuery<any>({
    queryKey: ["patient-portal-lab-tests"],
    queryFn: () => apiClient<any>("/public/lab-tests"),
  });

  const tests: LabTestItem[] = useMemo(() => {
    const list = Array.isArray(rawTests)
      ? rawTests
      : rawTests?.items || rawTests?.tests || rawTests?.data || [];
    return Array.isArray(list) ? list.filter((t) => t?.is_active !== false) : [];
  }, [rawTests]);

  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    const loadedCats = new Set<string>();
    tests.forEach((t) => {
      if (t.category && t.category.trim()) loadedCats.add(t.category.trim());
    });
    DEFAULT_CATEGORIES.slice(1).forEach((cat) => {
      if (
        Array.from(loadedCats).some((lc) =>
          lc.toLowerCase().includes(cat.toLowerCase())
        ) ||
        ["Hematology", "Biochemistry", "Radiology", "Microbiology"].includes(cat)
      ) {
        set.add(cat);
      }
    });
    loadedCats.forEach((c) => set.add(c));
    return Array.from(set);
  }, [tests]);

  const filteredTests = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return tests.filter((t) => {
      if (selectedCategory !== "All") {
        const tc = (t.category || "").toLowerCase();
        const sc = selectedCategory.toLowerCase();
        if (!tc.includes(sc) && sc !== tc) return false;
      }
      if (!q) return true;
      return (
        (t.test_name || "").toLowerCase().includes(q) ||
        (t.test_code || "").toLowerCase().includes(q) ||
        (t.sample_type || "").toLowerCase().includes(q) ||
        (t.category || "").toLowerCase().includes(q) ||
        (t.room_number || "").toLowerCase().includes(q)
      );
    });
  }, [tests, selectedCategory, searchTerm]);

  const selectedTests = useMemo(
    () => tests.filter((t) => selectedTestIds.includes(t.id)),
    [tests, selectedTestIds]
  );

  const totalPayable = useMemo(
    () => selectedTests.reduce((sum, t) => sum + Number(t.price_bdt || 0), 0),
    [selectedTests]
  );

  const toggleTest = (id: string) => {
    setErrorMsg(null);
    setSelectedTestIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const submitBulkOrder = async (sandboxRes?: SandboxPaymentResult) => {
    if (selectedTestIds.length === 0) return;
    setIsSubmitting(true);
    setErrorMsg(null);

    const isCash = paymentMethod === "Cash";
    try {
      const patientId = (user as any)?.patient_id || undefined;
      const payload: Record<string, any> = {
        test_ids: selectedTestIds,
        ...(patientId ? { patient_id: patientId } : {}),
        notes: isCash
          ? `Preferred Date: ${preferredDate} | Cash Counter Hold — Pay within 1 hour at Accounts`
          : `Preferred Date: ${preferredDate} | Diagnostic Package Booking`,
      };

      if (sandboxRes) {
        payload.payment_method = sandboxRes.payment_method;
        payload.transaction_ref = sandboxRes.transaction_ref;
        payload.payment_status = "Paid";
        payload.paid_amount = sandboxRes.paid_amount;
      } else if (isCash) {
        payload.payment_method = "Cash";
        payload.payment_status = "Due";
        payload.paid_amount = 0;
      }

      const res = await apiClient<any>("/lab-orders/bulk", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      queryClient.invalidateQueries({ queryKey: ["patient-bills"] });
      queryClient.invalidateQueries({ queryKey: ["patient-lab-reports"] });
      setCreatedOrder({
        ...res,
        preferredDate,
        paymentModeLabel: sandboxRes ? sandboxRes.payment_method : "Cash (1h Hold)",
        isPaid: Boolean(sandboxRes),
        items: selectedTests,
        totalAmt: totalPayable,
      });
      setSelectedTestIds([]);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to place diagnostic lab order. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleProceedOrder = () => {
    if (selectedTestIds.length === 0) {
      setErrorMsg("Please select at least one diagnostic test.");
      return;
    }
    if (paymentMethod === "Cash") {
      submitBulkOrder();
      return;
    }
    if (totalPayable > 0) {
      setIsSandboxOpen(true);
      return;
    }
    submitBulkOrder();
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-900 via-teal-800 to-emerald-800 rounded-2xl p-6 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <BackButton
              fallbackHref="/patient/dashboard"
              className="bg-white/15 hover:bg-white/25 text-white border-white/20"
            />
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white border border-white/25 inline-flex items-center gap-1">
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Patient Diagnostic Wing</span>
            </span>
          </div>
          <h1 className="!text-white text-xl sm:text-2xl font-extrabold tracking-tight">
            Book Diagnostic &amp; Lab Tests
          </h1>
          <p className="text-xs sm:text-sm text-emerald-100 max-w-2xl">
            Select laboratory tests with transparent ৳ BDT pricing, sample requirements, and room numbers. Pay online instantly or reserve a 1-hour Cash Counter Hold.
          </p>
        </div>

        <Link
          href="/patient/lab-reports"
          className="px-4 py-2.5 rounded-xl bg-white text-emerald-900 hover:bg-emerald-50 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs shrink-0 transition"
        >
          <FileText className="w-4 h-4 text-emerald-700" />
          <span>View My Lab Reports</span>
        </Link>
      </div>

      {/* Created Order Confirmation Banner */}
      {createdOrder && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-5 shadow-xs space-y-3 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-emerald-950">
                  {createdOrder.isPaid
                    ? "Diagnostic Tests Paid & Sample Collection Scheduled!"
                    : "Diagnostic Order Created (1-Hour Cash Hold)"}
                </h3>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Invoice{" "}
                  <strong className="font-mono">
                    {createdOrder.invoice_number || "Generated"}
                  </strong>{" "}
                  • Preferred Date: <strong>{createdOrder.preferredDate}</strong> • Total:{" "}
                  <strong className="font-mono">
                    ৳{Number(createdOrder.totalAmt || 0).toLocaleString()}
                  </strong>{" "}
                  ({createdOrder.paymentModeLabel})
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded-xl border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Slip</span>
              </button>
              <Link
                href="/patient/bills"
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>View My Bills</span>
              </Link>
              <button
                type="button"
                onClick={() => setCreatedOrder(null)}
                className="p-1.5 text-emerald-700 hover:bg-emerald-100 rounded-lg"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Search & Category Pills */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search diagnostic test by name (e.g. CBC, HbA1c, X-Ray, ECG), code, sample type, or room..."
            className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-full"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  active
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-300"
                }`}
              >
                {cat}
              </button>
            );
          })}
          <span className="text-xs font-medium text-slate-500 ml-auto">
            Showing {filteredTests.length} of {tests.length} tests
          </span>
        </div>
      </div>

      {/* Main Split: Test Catalog + Checkout Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Catalog Grid */}
        <div className="lg:col-span-8">
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="bg-white rounded-2xl border border-slate-200 p-5 h-36 animate-pulse"
                />
              ))}
            </div>
          ) : filteredTests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
              <FlaskConical className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-800">No matching lab tests found</p>
              <p className="text-xs text-slate-500">
                Try clearing your search or selecting the &quot;All&quot; category pill.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filteredTests.map((test) => {
                const isSelected = selectedTestIds.includes(test.id);
                return (
                  <div
                    key={test.id}
                    onClick={() => toggleTest(test.id)}
                    className={`interactive-card rounded-2xl border p-4 transition flex flex-col justify-between gap-3 ${
                      isSelected
                        ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20"
                        : "border-slate-200 bg-white hover:border-emerald-300"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200">
                            {test.test_code}
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {test.category}
                          </span>
                        </div>
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border ${
                            isSelected
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "bg-slate-50 text-slate-500 border-slate-200"
                          }`}
                        >
                          {isSelected ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-slate-900 leading-snug">
                        {test.test_name}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Droplet className="w-3.5 h-3.5 text-rose-500" />
                          {test.sample_type || "Blood / Specimen"}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-emerald-600" />
                          {test.report_delivery_time || "Same Day"}
                        </span>
                        {test.room_number && (
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                            <Building className="w-3.5 h-3.5 text-indigo-600" />
                            {test.room_number}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-500">Test Fee</span>
                      <span className="font-mono text-base font-extrabold text-emerald-700 tabular-nums">
                        ৳{Number(test.price_bdt || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Booking Checkout Panel */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 sticky top-20">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Lab Booking Summary
              </h2>
              <p className="text-xs text-slate-500">
                {selectedTests.length} test{selectedTests.length === 1 ? "" : "s"} selected
              </p>
            </div>
            <span className="font-mono text-lg font-black text-emerald-700 tabular-nums">
              ৳{totalPayable.toLocaleString()}
            </span>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {selectedTests.length === 0 ? (
            <div className="py-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 px-3">
              <FlaskConical className="w-7 h-7 text-slate-300 mx-auto mb-1.5" />
              <p className="text-xs font-semibold text-slate-600">
                Click any test card on the left to add it to your lab order.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {selectedTests.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{t.test_name}</div>
                    <div className="text-[11px] text-slate-500">
                      {t.test_code} {t.room_number ? `• ${t.room_number}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-bold text-slate-800">
                      ৳{Number(t.price_bdt || 0).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleTest(t.id)}
                      className="text-slate-400 hover:text-rose-600 p-0.5"
                      title="Remove test"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1.5">
              Preferred Sample Date
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                min={getLocalDateYYYYMMDD()}
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-2">
              Payment Method
            </label>
            <div className="grid grid-cols-2 gap-2">
              {["bKash", "Nagad", "SSLCommerz Online", "Card / POS", "Cash"].map((m) => {
                const active = paymentMethod === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between transition cursor-pointer ${
                      active
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                        : "bg-white text-slate-700 border-slate-200 hover:border-emerald-300"
                    }`}
                  >
                    <span className="truncate">{m}</span>
                    {active && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {paymentMethod === "Cash" ? (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-start gap-2">
              <Banknote className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                <strong>1-Hour Cash Hold:</strong> Generates a Due invoice. Pay within 1 hour at the Accounts Counter to begin sample collection.
              </span>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                Instant sandbox payment settlement unlocks immediate sample collection &amp; official Money Receipt.
              </span>
            </div>
          )}

          <button
            type="button"
            disabled={isSubmitting || selectedTests.length === 0}
            onClick={handleProceedOrder}
            className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Booking Diagnostic Tests...</span>
              </>
            ) : paymentMethod === "Cash" ? (
              <span>
                Generate Cash Lab Invoice (৳{totalPayable.toLocaleString()})
              </span>
            ) : (
              <span>
                Pay ৳{totalPayable.toLocaleString()} &amp; Book Tests
              </span>
            )}
          </button>
        </div>
      </div>

      <PaymentSandboxModal
        isOpen={isSandboxOpen}
        onClose={() => setIsSandboxOpen(false)}
        amount={totalPayable}
        initialMethod={paymentMethod}
        title="Diagnostic Lab Order Checkout"
        referenceLabel={`${selectedTests.length} Test(s) • ${preferredDate}`}
        onPaymentSuccess={(res) => {
          setIsSandboxOpen(false);
          submitBulkOrder(res);
        }}
      />
    </div>
  );
}
