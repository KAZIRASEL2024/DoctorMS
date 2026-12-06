"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { useBranding } from "@/lib/branding-context";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { BackButton } from "@/components/ui/back-button";
import { resolveImageUrl } from "@/lib/utils";
import { PaymentSandboxModal } from "@/components/modals/PaymentSandboxModal";
import {
  FlaskConical,
  Search,
  Clock,
  ShieldCheck,
  CheckCircle2,
  Calendar,
  PhoneCall,
  Sparkles,
  ArrowRight,
  Droplet,
  Activity,
  X,
  Building,
  Check,
  Plus,
  Trash2,
  Printer,
  FileText,
  User,
  UserPlus,
  ChevronUp,
  ChevronDown,
  AlertTriangle,
  Receipt,
  CheckCheck,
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

interface PatientOption {
  id: string;
  first_name: string;
  last_name: string;
  mrn: string;
  phone: string;
}

const CATEGORIES = [
  "All Tests",
  "Pathology",
  "Biochemistry",
  "Radiology & Imaging",
  "Cardiology",
];

export default function LabFacilitiesPage() {
  const router = useRouter();
  const { user, currentRole } = useAuth();
  const { settings } = useBranding();

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All Tests");

  // Selection & Booking State
  const [selectedTestIds, setSelectedTestIds] = useState<string[]>([]);
  const [isSummaryExpanded, setIsSummaryExpanded] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdInvoiceSlip, setCreatedInvoiceSlip] = useState<any | null>(null);
  const [labPaymentMode, setLabPaymentMode] = useState<"ONLINE" | "CASH" | "COUNTER">("ONLINE");
  const [isLabSandboxOpen, setIsLabSandboxOpen] = useState(false);

  // Staff patient selection state
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [isWalkIn, setIsWalkIn] = useState(false);
  const [walkInName, setWalkInName] = useState("");
  const [walkInPhone, setWalkInPhone] = useState("");
  const [patientFilterTerm, setPatientFilterTerm] = useState("");

  // Role Checks
  const roleStr = (currentRole || user?.role || user?.system_role || "").toUpperCase();
  const isPatient = roleStr === "PATIENT";
  const isStaff =
    roleStr === "RECEPTIONIST" ||
    roleStr === "SUPER_ADMIN" ||
    roleStr === "CLINIC_ADMIN" ||
    roleStr === "ADMIN" ||
    roleStr === "LAB_ASSISTANT";
  const canBook = isPatient || isStaff;

  // Query active lab tests
  const { data: tests = [], isLoading } = useQuery<LabTestItem[]>({
    queryKey: ["public-lab-tests"],
    queryFn: () => apiClient<LabTestItem[]>("/public/lab-tests"),
  });

  // Query patient options for Receptionist / Admin booking
  const { data: patients = [] } = useQuery<PatientOption[]>({
    queryKey: ["staff-booking-patients"],
    queryFn: () => apiClient<PatientOption[]>("/patients?limit=100"),
    enabled: isStaff,
  });

  // Client-side filtering for tests
  const filteredTests = useMemo(() => {
    return tests.filter((test) => {
      // Category filter
      if (
        selectedCategory !== "All Tests" &&
        test.category?.toLowerCase() !== selectedCategory.toLowerCase()
      ) {
        return false;
      }

      // Search filter
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchesName = test.test_name?.toLowerCase().includes(q);
        const matchesCode = test.test_code?.toLowerCase().includes(q);
        const matchesSample = test.sample_type?.toLowerCase().includes(q);
        const matchesCat = test.category?.toLowerCase().includes(q);
        const matchesDesc = test.description?.toLowerCase().includes(q);
        const matchesRoom = test.room_number?.toLowerCase().includes(q);
        return matchesName || matchesCode || matchesSample || matchesCat || matchesDesc || matchesRoom;
      }

      return true;
    });
  }, [tests, selectedCategory, searchTerm]);

  // Counts by category
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { "All Tests": tests.length };
    tests.forEach((t) => {
      counts[t.category] = (counts[t.category] || 0) + 1;
    });
    return counts;
  }, [tests]);

  // Selected tests objects and grand total
  const selectedTests = useMemo(() => {
    return tests.filter((t) => selectedTestIds.includes(t.id));
  }, [tests, selectedTestIds]);

  const grandTotalBdt = useMemo(() => {
    return selectedTests.reduce((acc, t) => acc + Number(t.price_bdt || 0), 0);
  }, [selectedTests]);

  // Filtered patients for staff dropdown
  const filteredPatients = useMemo(() => {
    if (!patientFilterTerm.trim()) return patients;
    const q = patientFilterTerm.toLowerCase();
    return patients.filter((p) => {
      const name = `${p.first_name} ${p.last_name}`.toLowerCase();
      const mrn = (p.mrn || "").toLowerCase();
      const phone = (p.phone || "").toLowerCase();
      return name.includes(q) || mrn.includes(q) || phone.includes(q);
    });
  }, [patients, patientFilterTerm]);

  // Toggle test selection
  const toggleTestSelection = (testId: string) => {
    if (!canBook) return;
    setErrorMsg(null);
    setSelectedTestIds((prev) =>
      prev.includes(testId) ? prev.filter((id) => id !== testId) : [...prev, testId]
    );
  };

  // Submit multi-test order
  const handleCreateOrder = async () => {
    if (selectedTestIds.length === 0) return;

    if (isStaff) {
      if (!isWalkIn && !selectedPatientId) {
        setErrorMsg("Please select a registered patient or switch to Walk-in Patient.");
        return;
      }
      if (isWalkIn && !walkInName.trim()) {
        setErrorMsg("Please enter the walk-in patient's full name.");
        return;
      }
    }

    if (labPaymentMode === "CASH") {
      await submitLabOrder({
        payment_method: "Cash",
        transaction_ref: `CASH-${Date.now().toString().slice(-6)}`,
        paid_amount: grandTotalBdt,
      });
      return;
    }

    if (labPaymentMode === "ONLINE" && grandTotalBdt > 0) {
      setErrorMsg(null);
      setIsLabSandboxOpen(true);
      return;
    }

    await submitLabOrder();
  };

  const submitLabOrder = async (sandboxPayment?: {
    payment_method: string;
    transaction_ref: string;
    paid_amount: number;
  }) => {
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const payload: any = {
        test_ids: selectedTestIds,
      };

      if (sandboxPayment) {
        payload.payment_method = sandboxPayment.payment_method;
        payload.transaction_ref = sandboxPayment.transaction_ref;
        payload.payment_status = "Paid";
        payload.paid_amount = sandboxPayment.paid_amount;
      }

      if (isStaff) {
        if (isWalkIn) {
          payload.patient_name = walkInName.trim();
          payload.patient_phone = walkInPhone.trim() || undefined;
        } else {
          payload.patient_id = selectedPatientId;
        }
      }

      const res = await apiClient<any>("/lab-orders/bulk", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setCreatedInvoiceSlip(res);
      setSelectedTestIds([]);
    } catch (err: any) {
      console.error("Failed to generate lab order", err);
      setErrorMsg(err.message || "Could not generate invoice. Please try again.");
      throw err;
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans selection:bg-emerald-100 selection:text-emerald-900 pb-36">
      <PublicNavbar settings={settings} />

      {/* Hero / Header Section */}
      <section className="relative pt-12 pb-14 bg-gradient-to-b from-emerald-950 via-slate-900 to-slate-900 text-white overflow-hidden">
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-10 left-10 w-72 h-72 bg-emerald-600/15 rounded-full blur-2xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-6 relative z-10">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div className="flex items-center gap-3">
              <BackButton fallbackHref="/" className="bg-white/10 hover:bg-white/20 text-white border-white/15" />
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Central Diagnostic & Pathology Wing</span>
              </span>
            </div>

            {/* Role indicator badge */}
            {canBook ? (
              <div className="flex items-center gap-2 bg-emerald-900/60 border border-emerald-500/40 px-3.5 py-1.5 rounded-xl text-xs text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  Multi-Test Booking Active as <strong>{isPatient ? "Patient" : roleStr}</strong>
                </span>
              </div>
            ) : (
              <Link
                href="/login?redirect=/lab-facilities"
                className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-xl border border-white/15 transition"
              >
                <User className="w-3.5 h-3.5 text-emerald-400" />
                <span>Sign in to book multiple tests & generate invoices</span>
              </Link>
            )}
          </div>

          <div className="max-w-3xl">
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-white leading-tight">
              Hospital Diagnostic Tests & Lab Facilities
            </h1>
            <p className="text-base sm:text-lg text-slate-300 mt-4 leading-relaxed">
              Explore our laboratory investigations with exact Diagnostic Room Numbers, transparent BDT rates (৳), and same-day turnaround times. {canBook ? "Click any test card to select and generate an instant Accounts Due Invoice." : ""}
            </p>
          </div>

          {/* Quick Highlights Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mt-8">
            <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4">
              <div className="text-xs text-slate-300 uppercase tracking-wider font-semibold">Available Tests</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white mt-1 tabular-nums">
                {tests.length || 15}+
              </div>
              <div className="text-[11px] text-emerald-400 mt-0.5">Automated Profiles</div>
            </div>

            <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4">
              <div className="text-xs text-slate-300 uppercase tracking-wider font-semibold">Turnaround Time</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white mt-1">Same Day</div>
              <div className="text-[11px] text-emerald-400 mt-0.5">Urgent Results in 2-4h</div>
            </div>

            <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4">
              <div className="text-xs text-slate-300 uppercase tracking-wider font-semibold">Regulated Pricing</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white mt-1">৳ BDT</div>
              <div className="text-[11px] text-emerald-400 mt-0.5">Official Cashier Rates</div>
            </div>

            <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4">
              <div className="text-xs text-slate-300 uppercase tracking-wider font-semibold">Accounts Desk</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white mt-1">Proof Slip</div>
              <div className="text-[11px] text-emerald-400 mt-0.5">Instant Due Invoice</div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-6 -mt-6 w-full relative z-20 space-y-6">
        {/* Informational booking hint for non-booking roles */}
        {!canBook && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl p-4 shadow-sm flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm">
              <strong className="font-bold">Online Test Booking & Instant Invoicing:</strong> Patients and Receptionists can select multiple diagnostic investigations, view designated room numbers, and generate a printable Due Invoice Slip to present at the Accounts Cash Counter.{" "}
              <Link href="/login?redirect=/lab-facilities" className="font-bold underline text-emerald-800 hover:text-emerald-950">
                Sign in as Patient or Receptionist
              </Link>
            </div>
          </div>
        )}

        {/* Search & Category Filter Glassy Container */}
        <div className="bg-white/95 backdrop-blur-md p-5 rounded-2xl border border-slate-200/90 shadow-md space-y-4">
          <div className="relative">
            <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Test Name (e.g., CBC, HbA1c, X-Ray, ECG, Lipid), Code (LAB-01), Room Number (Room 102), or Sample Type..."
              className="w-full pl-12 pr-10 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/50"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
            {CATEGORIES.map((cat) => {
              const count = categoryCounts[cat] ?? 0;
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-150 cursor-pointer border flex items-center gap-1.5 active:scale-[0.99] ${
                    isSelected
                      ? "btn-brand-primary bg-emerald-600 text-white border-emerald-600 shadow-sm hover:brightness-110"
                      : "btn-brand-secondary bg-white text-slate-700 border-slate-200 hover:bg-[var(--brand-soft-tint)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)]"
                  }`}
                >
                  <span>{cat}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      isSelected
                        ? "bg-emerald-700/60 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Diagnostic Tests Directory */}
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500 px-1">
            <span>
              Showing <strong className="text-slate-900">{filteredTests.length}</strong> of{" "}
              {tests.length} diagnostic investigations {canBook ? "• Tap card to select" : ""}
            </span>
            <span>Fee in Bangladeshi Taka (৳ BDT)</span>
          </div>

          {isLoading ? (
            <div className="py-20 text-center text-sm text-slate-400 bg-white rounded-2xl border border-slate-200">
              Loading hospital laboratory facilities...
            </div>
          ) : filteredTests.length === 0 ? (
            <div className="py-16 text-center px-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
              <FlaskConical className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-slate-800">No diagnostic tests found</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                No investigations match &ldquo;{searchTerm}&rdquo; in the {selectedCategory} department.
              </p>
              <button
                onClick={() => {
                  setSearchTerm("");
                  setSelectedCategory("All Tests");
                }}
                className="mt-4 px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold hover:bg-emerald-500 transition"
              >
                Clear Search & Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTests.map((test) => {
                const isSelected = selectedTestIds.includes(test.id);

                const isPathology = test.category === "Pathology";
                const isBiochem = test.category === "Biochemistry";
                const isRadiology = test.category === "Radiology & Imaging";
                const isCardiology = test.category === "Cardiology";

                const categoryBadgeClass = isPathology
                  ? "bg-rose-50 text-rose-700 border-rose-200"
                  : isBiochem
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : isRadiology
                  ? "bg-cyan-50 text-cyan-700 border-cyan-200"
                  : isCardiology
                  ? "bg-purple-50 text-purple-700 border-purple-200"
                  : "bg-slate-100 text-slate-700 border-slate-200";

                return (
                  <div
                    key={test.id}
                    onClick={() => toggleTestSelection(test.id)}
                    className={`rounded-2xl p-5 shadow-xs transition-all duration-200 flex flex-col justify-between group relative ${
                      canBook ? "cursor-pointer select-none" : ""
                    } ${
                      isSelected
                        ? "bg-[var(--brand-soft-tint)]/60 border-2 border-[var(--brand-primary)] shadow-md ring-2 ring-[var(--brand-primary)]/20 -translate-y-0.5"
                        : "interactive-card bg-white border border-slate-200/90"
                    }`}
                  >
                    <div>
                      {/* Top Badges & Selection Checkbox */}
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            {test.test_code}
                          </span>
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border truncate ${categoryBadgeClass}`}>
                            {test.category}
                          </span>
                        </div>

                        {/* Interactive Checkbox Badge */}
                        {canBook && (
                          <div
                            className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all shrink-0 ${
                              isSelected
                                ? "bg-emerald-600 text-white shadow-xs"
                                : "border-2 border-slate-300 group-hover:border-emerald-500 text-transparent"
                            }`}
                          >
                            <Check className={`w-3.5 h-3.5 stroke-[3] ${isSelected ? "opacity-100" : "opacity-0"}`} />
                          </div>
                        )}
                      </div>

                      {/* Test Title */}
                      <h3
                        className={`text-base font-bold leading-snug transition-colors ${
                          isSelected ? "text-emerald-900" : "text-slate-900 group-hover:text-emerald-700"
                        }`}
                      >
                        {test.test_name}
                      </h3>

                      {/* Diagnostic Room Badge */}
                      <div className="flex items-center gap-1.5 text-xs text-slate-800 font-semibold bg-slate-100/90 px-2.5 py-1 rounded-lg border border-slate-200 mt-2.5">
                        <Building className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">{test.room_number || "Room 102 (Pathology Wing)"}</span>
                      </div>

                      {/* Sample Type */}
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-2">
                        <Droplet className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        <span>Sample: </span>
                        <span className="font-semibold text-slate-700">{test.sample_type}</span>
                      </div>

                      {/* Clinical Description */}
                      {test.description && (
                        <p className="text-xs text-slate-600 mt-2 line-clamp-2 leading-relaxed">
                          {test.description}
                        </p>
                      )}
                    </div>

                    {/* Bottom Metadata & Pricing Row */}
                    <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between">
                      {/* Delivery Time Badge */}
                      <div className="flex items-center gap-1 text-xs text-slate-600 font-medium">
                        <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{test.report_delivery_time}</span>
                      </div>

                      {/* Fee in BDT */}
                      <div className="text-right">
                        <div className="font-mono font-extrabold text-lg text-slate-900 tabular-nums">
                          ৳{Number(test.price_bdt).toLocaleString(undefined, { minimumFractionDigits: 0 })}
                        </div>
                        <span className="text-[10px] text-slate-500 font-sans">Official Rate</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Hospital Central Commitment Card */}
        <div className="bg-white/80 backdrop-blur-md rounded-2xl border border-slate-200/90 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <h4 className="font-bold text-base text-slate-900">Need a Specific Pathology or Radiology Workup?</h4>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
              Our central diagnostic wing operates 24/7. Emergency pathology reports and routine investigations are processed under strict quality standards with digital PDF reports stored directly in your EMR portal.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {settings?.emergency_hotline && (
              <a
                href={`tel:${settings.emergency_hotline}`}
                className="btn-brand-secondary px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-[var(--brand-soft-tint)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] text-slate-800 font-semibold text-xs flex items-center gap-2 shadow-2xs transition-all duration-150 cursor-pointer"
              >
                <PhoneCall className="w-4 h-4 text-emerald-600" />
                <span>Hotline: {settings.emergency_hotline}</span>
              </a>
            )}
            <Link
              href="/dashboard/appointments/book"
              className="btn-brand-primary px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold text-xs flex items-center gap-2 shadow-xs hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              <span>Book Doctor Consultation</span>
            </Link>
          </div>
        </div>
      </main>

      {/* ========================================================================= */}
      {/* LIVE FLOATING SELECTION SUMMARY DRAWER (>= 1 test selected)               */}
      {/* ========================================================================= */}
      {canBook && selectedTestIds.length > 0 && (
        <div className="fixed bottom-4 left-3 right-3 sm:left-6 sm:right-6 max-w-4xl mx-auto z-40 bg-slate-950/95 text-white backdrop-blur-md rounded-3xl p-4 sm:p-5 shadow-2xl border border-emerald-500/30 flex flex-col gap-3 animate-in slide-in-from-bottom duration-300">
          {/* Summary Header */}
          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                {selectedTestIds.length}
              </div>
              <div>
                <span className="font-bold text-sm sm:text-base text-white">
                  {selectedTestIds.length} Diagnostic Test{selectedTestIds.length > 1 ? "s" : ""} Selected
                </span>
                <span className="text-[11px] text-slate-400 block sm:inline sm:ml-2">
                  (Ready to Generate Due Invoice)
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Total Payable</span>
                <span className="font-mono font-extrabold text-lg sm:text-xl text-emerald-400 tabular-nums">
                  ৳{grandTotalBdt.toLocaleString(undefined, { minimumFractionDigits: 0 })}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsSummaryExpanded(!isSummaryExpanded)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 transition"
                title={isSummaryExpanded ? "Collapse itemized breakdown" : "Expand itemized breakdown"}
              >
                {isSummaryExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Expanded Itemized Breakdown & Staff Patient Selector */}
          {isSummaryExpanded && (
            <div className="space-y-3 pt-1 text-xs">
              {/* Selected Test Chips */}
              <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pr-1">
                {selectedTests.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-slate-200"
                  >
                    <span className="font-mono text-emerald-400 font-bold text-[11px]">{t.test_code}</span>
                    <span className="font-medium text-white truncate max-w-[160px] sm:max-w-[240px]">{t.test_name}</span>
                    <span className="text-[10px] text-slate-400">({t.room_number?.split(" ")[0] || "Room"})</span>
                    <span className="font-mono text-emerald-300 font-semibold">৳{t.price_bdt}</span>
                    <button
                      type="button"
                      onClick={() => toggleTestSelection(t.id)}
                      className="ml-1 text-slate-400 hover:text-rose-400 transition"
                      title="Remove test"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Staff-only Patient Selection Input */}
              {isStaff && (
                <div className="p-3 bg-white/5 rounded-2xl border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5" />
                      <span>Assign To Patient:</span>
                    </span>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setIsWalkIn(false)}
                        className={`px-2.5 py-0.5 rounded-lg font-semibold transition ${
                          !isWalkIn ? "bg-emerald-600 text-white" : "text-slate-400 hover:text-white"
                        }`}
                      >
                        Registered Patient
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsWalkIn(true)}
                        className={`px-2.5 py-0.5 rounded-lg font-semibold transition ${
                          isWalkIn ? "bg-emerald-600 text-white" : "text-slate-400 hover:text-white"
                        }`}
                      >
                        Walk-in Patient
                      </button>
                    </div>
                  </div>

                  {!isWalkIn ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Search patient by Name, MRN, or Phone..."
                        value={patientFilterTerm}
                        onChange={(e) => setPatientFilterTerm(e.target.value)}
                        className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                      />
                      <select
                        value={selectedPatientId}
                        onChange={(e) => setSelectedPatientId(e.target.value)}
                        className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                      >
                        <option value="">-- Choose Registered Patient ({filteredPatients.length}) --</option>
                        {filteredPatients.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.first_name} {p.last_name} • MRN: {p.mrn} • 📞 {p.phone}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Walk-in Patient Full Name *"
                        value={walkInName}
                        onChange={(e) => setWalkInName(e.target.value)}
                        className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                      />
                      <input
                        type="tel"
                        placeholder="Contact Phone Number (e.g. 01700000000)"
                        value={walkInPhone}
                        onChange={(e) => setWalkInPhone(e.target.value)}
                        className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Error banner */}
              {errorMsg && (
                <div className="p-2 rounded-xl bg-rose-950/80 border border-rose-500/50 text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>
          )}

          {/* Payment Mode Selector */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setLabPaymentMode("ONLINE")}
              className={`px-3 py-1.5 rounded-xl font-bold border transition ${
                labPaymentMode === "ONLINE"
                  ? "bg-emerald-600 text-white border-emerald-500 shadow-xs"
                  : "bg-slate-800 text-slate-300 border-slate-700 hover:border-slate-500"
              }`}
            >
              Pay Online (bKash / Nagad / SSLCommerz / Card)
            </button>
            <button
              type="button"
              onClick={() => setLabPaymentMode("CASH")}
              className={`px-3 py-1.5 rounded-xl font-bold border transition ${
                labPaymentMode === "CASH"
                  ? "bg-emerald-600 text-white border-emerald-500 shadow-xs"
                  : "bg-slate-800 text-slate-300 border-slate-700 hover:border-slate-500"
              }`}
            >
              Cash
            </button>
            <button
              type="button"
              onClick={() => setLabPaymentMode("COUNTER")}
              className={`px-3 py-1.5 rounded-xl font-semibold border transition ${
                labPaymentMode === "COUNTER"
                  ? "bg-amber-600 text-white border-amber-500 shadow-xs"
                  : "bg-slate-800 text-slate-300 border-slate-700 hover:border-slate-500"
              }`}
            >
              Create Due Invoice (Pay at Counter)
            </button>
          </div>

          {/* Action Row */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => setSelectedTestIds([])}
              className="text-xs text-slate-400 hover:text-rose-400 transition flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Selection</span>
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleCreateOrder}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-emerald-950 transition cursor-pointer"
            >
              <Receipt className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? "Processing..."
                  : labPaymentMode === "CASH"
                  ? `Confirm Cash Payment (৳${grandTotalBdt.toLocaleString()}) & Book Lab Tests`
                  : labPaymentMode === "ONLINE" && grandTotalBdt > 0
                  ? `Pay ৳${grandTotalBdt.toLocaleString()} & Book Lab Tests`
                  : "Submit & Create Due Invoice"}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* GENERATED DUE INVOICE SLIP MODAL                                          */}
      {/* ========================================================================= */}
      {createdInvoiceSlip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
            {/* Top Slip Bar */}
            <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50/80 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-bold shadow-xs">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900 tracking-tight">
                    Official Diagnostic Order & Due Invoice Slip
                  </h3>
                  <p className="text-xs text-slate-500">
                    Generated by {settings?.hospital_name || "Mir Health"} Central Diagnostic Desk
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCreatedInvoiceSlip(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Slip Printable Body */}
            <div id="invoice-slip-print-content" className="p-6 overflow-y-auto space-y-5 text-xs text-slate-800">
              {/* Slip Header Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                <div>
                  <div className="font-mono text-sm font-extrabold text-emerald-950">
                    {createdInvoiceSlip.invoice_number}
                  </div>
                  <div className="text-[11px] text-emerald-800 mt-0.5">
                    Issue Date: {createdInvoiceSlip.issue_date || new Date().toLocaleDateString()}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {createdInvoiceSlip.payment_status === "Paid" ? (
                    <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 font-extrabold text-xs uppercase tracking-wider">
                      ✓ PAID ({createdInvoiceSlip.payment_method || "Online"})
                      {createdInvoiceSlip.transaction_ref ? ` • ${createdInvoiceSlip.transaction_ref}` : ""}
                    </span>
                  ) : (
                    <span className="px-3 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-300 font-extrabold text-xs uppercase tracking-wider">
                      ⚠ Payment Status: DUE
                    </span>
                  )}
                </div>
              </div>

              {/* Patient Details Demographics */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-[11px] text-slate-500 block">Patient Full Name</span>
                  <strong className="text-sm text-slate-900 font-bold block">{createdInvoiceSlip.patient_name}</strong>
                  {createdInvoiceSlip.patient_phone && (
                    <span className="text-xs text-slate-600">📞 {createdInvoiceSlip.patient_phone}</span>
                  )}
                </div>

                <div>
                  <span className="text-[11px] text-slate-500 block">Hospital MRN</span>
                  <span className="font-mono font-bold text-slate-900 text-xs block">
                    {createdInvoiceSlip.patient_mrn || "Walk-in Patient"}
                  </span>
                  <span className="text-[11px] text-slate-500">Service: {createdInvoiceSlip.bill_type}</span>
                </div>
              </div>

              {/* Itemized Tests & Exact Diagnostic Room Numbers */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="font-bold text-xs uppercase tracking-wider text-slate-900">
                    Scheduled Diagnostic Tests & Room Routing
                  </h4>
                  <span className="text-[11px] text-slate-500">All prices in BDT (৳)</span>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 font-bold text-slate-700">
                        <th className="py-2.5 px-3">Test Code</th>
                        <th className="py-2.5 px-3">Investigation Name</th>
                        <th className="py-2.5 px-3">Designated Diagnostic Room</th>
                        <th className="py-2.5 px-3 text-right">Fee (৳)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {createdInvoiceSlip.itemized_tests?.map((it: any, idx: number) => (
                        <tr key={idx} className="interactive-row transition-colors duration-150">
                          <td className="py-2.5 px-3 font-mono font-bold text-emerald-700">{it.test_code}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">{it.test_name}</td>
                          <td className="py-2.5 px-3">
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              <Building className="w-3 h-3 text-emerald-600" />
                              {it.room_number || "Room 102 (Pathology)"}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                            ৳{Number(it.price_bdt).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Total Row */}
              <div className="p-4 rounded-2xl bg-slate-900 text-white flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-slate-400 block uppercase tracking-wider">Total Amount Due</span>
                  <span className="text-xs text-emerald-300">Awaiting cashier payment receipt</span>
                </div>
                <div className="text-right">
                  <span className="font-mono font-black text-2xl text-emerald-400 tabular-nums">
                    ৳{Number(createdInvoiceSlip.due_amount_bdt || createdInvoiceSlip.amount_bdt).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* Cashier & Patient Instructions */}
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2.5 text-xs">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <strong className="font-bold">Next Steps for Payment & Sample Collection:</strong>
                  <p className="leading-relaxed">
                    Please present this <strong>Invoice Number ({createdInvoiceSlip.invoice_number})</strong> at the <strong>Accounts & Cash Counter</strong> (or Reception Desk) to collect payment. Once verified and stamped <strong>PAID</strong>, you will receive an Official Money Receipt to show at the designated Diagnostic Rooms.
                  </p>
                </div>
              </div>
            </div>

            {/* Modal Footer Controls */}
            <div className="p-4 sm:p-5 border-t border-slate-100 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-brand-secondary px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-[var(--brand-soft-tint)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-all duration-150 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Invoice Slip</span>
              </button>

              <div className="flex items-center gap-2">
                {isStaff ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCreatedInvoiceSlip(null);
                      router.push("/dashboard/accounts");
                    }}
                    className="btn-brand-primary px-4 py-2 bg-slate-900 hover:brightness-110 hover:shadow-md active:scale-[0.99] text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-all duration-150 cursor-pointer"
                  >
                    <Receipt className="w-4 h-4 text-emerald-400" />
                    <span>Go to Accounts Counter</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCreatedInvoiceSlip(null);
                      router.push("/patient/bills");
                    }}
                    className="btn-brand-primary px-4 py-2 bg-slate-900 hover:brightness-110 hover:shadow-md active:scale-[0.99] text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-all duration-150 cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-emerald-400" />
                    <span>View in My Bills</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setCreatedInvoiceSlip(null)}
                  className="btn-brand-primary px-4 py-2 bg-emerald-600 hover:brightness-110 hover:shadow-md active:scale-[0.99] text-white text-xs font-semibold rounded-xl transition-all duration-150 cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="mt-auto bg-slate-950 text-white py-10 border-t border-slate-800 text-center text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            © {new Date().getFullYear()} {settings?.hospital_name || "Metro Health Hospital"}. All diagnostic fees subject to hospital billing regulations.
          </div>
          <div className="flex items-center gap-4 text-slate-300">
            <Link href="/" className="hover:text-emerald-400 transition">Home</Link>
            <Link href="/specialties" className="hover:text-emerald-400 transition">Specialties</Link>
            <Link href="/nurses" className="hover:text-emerald-400 transition">Home Care Nurses</Link>
            {/* Temporary testing login link */}
            <Link href="/login" className="hover:text-emerald-400 underline underline-offset-4 transition">Staff / Admin Sign In</Link>
          </div>
        </div>
      </footer>

      <PaymentSandboxModal
        isOpen={isLabSandboxOpen}
        onClose={() => setIsLabSandboxOpen(false)}
        amount={grandTotalBdt}
        title="Diagnostic Lab Test Booking"
        referenceLabel={`${selectedTests.length} Test(s) Selected`}
        defaultMethod="bkash"
        onSuccess={async (res) => {
          setIsLabSandboxOpen(false);
          await submitLabOrder(res);
        }}
      />
    </div>
  );
}