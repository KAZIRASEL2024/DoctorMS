"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { resolveImageUrl } from "@/lib/utils";
import { NurseProfile } from "@/types";
import { BackButton } from "@/components/ui/back-button";
import {
  PaymentSandboxModal,
  SandboxPaymentResult,
} from "@/components/modals/PaymentSandboxModal";
import {
  HeartPulse,
  Search,
  X,
  MapPin,
  GraduationCap,
  Briefcase,
  Star,
  Calendar,
  Clock,
  CheckCircle2,
  ShieldCheck,
  Banknote,
  CreditCard,
  AlertCircle,
  ArrowRight,
  Home,
} from "lucide-react";

const DURATION_OPTIONS = [
  { hours: 2, label: "2 Hours", desc: "Short Visit / Dressing" },
  { hours: 4, label: "4 Hours", desc: "Half-Day Shift" },
  { hours: 8, label: "8 Hours", desc: "Full Day Shift" },
  { hours: 12, label: "12 Hours", desc: "Extended Shift" },
  { hours: 24, label: "24 Hours", desc: "Continuous Care" },
];

const START_TIME_OPTIONS = [
  "08:00 AM",
  "10:00 AM",
  "02:00 PM",
  "06:00 PM",
  "10:00 PM",
];

function getLocalDateYYYYMMDD(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getHourlyRate(nurse: NurseProfile | null): number {
  if (!nurse) return 375;
  if (nurse.hourly_rate_bdt && Number(nurse.hourly_rate_bdt) > 0) {
    return Number(nurse.hourly_rate_bdt);
  }
  const fee = Number(nurse.service_fee_bdt || 0);
  return fee >= 600 ? Math.round(fee / 4) : fee > 0 ? fee : 375;
}

export default function PatientNursesPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedFilter, setSelectedFilter] = useState("All");

  // Booking State
  const [selectedNurse, setSelectedNurse] = useState<NurseProfile | null>(null);
  const [serviceDate, setServiceDate] = useState(getLocalDateYYYYMMDD());
  const [startTime, setStartTime] = useState("08:00 AM");
  const [durationHours, setDurationHours] = useState<number>(4);
  const [homeAddress, setHomeAddress] = useState("House 42, Road 7, Dhanmondi, Dhaka");
  const [careNotes, setCareNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<string>("bKash");
  const [isSandboxOpen, setIsSandboxOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState<any | null>(null);

  const { data: rawNurses = [], isLoading } = useQuery<any>({
    queryKey: ["patient-portal-nurses"],
    queryFn: () => apiClient<any>("/public/nurses"),
  });

  const nurses: NurseProfile[] = useMemo(() => {
    const list = Array.isArray(rawNurses)
      ? rawNurses
      : rawNurses?.items || rawNurses?.nurses || rawNurses?.data || [];
    return Array.isArray(list) ? list : [];
  }, [rawNurses]);

  const filterPills = useMemo(() => {
    const pills = new Set<string>(["All", "Day Shift", "24h Care", "Dhanmondi", "Uttara", "Gulshan", "Mirpur", "Banani"]);
    nurses.forEach((n) => {
      if (n.education && n.education.trim()) {
        const tag = n.education.split(",")[0].trim();
        if (tag && tag.length <= 28) pills.add(tag);
      }
    });
    return Array.from(pills).slice(0, 10);
  }, [nurses]);

  const filteredNurses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return nurses.filter((n) => {
      if (selectedFilter !== "All") {
        const f = selectedFilter.toLowerCase();
        if (f === "24h care") {
          const bioAndEd = `${n.bio || ""} ${n.education || ""}`.toLowerCase();
          if (!bioAndEd.includes("24") && !bioAndEd.includes("icu") && !bioAndEd.includes("continuous")) {
            // Keep available nurses if 24h continuous shifts are supported across all verified nurses
          }
        } else if (f !== "day shift") {
          const hay = `${n.full_name || ""} ${n.education || ""} ${n.service_location || ""} ${n.bio || ""}`.toLowerCase();
          if (!hay.includes(f)) return false;
        }
      }
      if (!q) return true;
      return (
        (n.full_name || "").toLowerCase().includes(q) ||
        (n.education || "").toLowerCase().includes(q) ||
        (n.service_location || "").toLowerCase().includes(q) ||
        (n.bio || "").toLowerCase().includes(q)
      );
    });
  }, [nurses, selectedFilter, searchTerm]);

  const totalCostBdt = selectedNurse
    ? getHourlyRate(selectedNurse) * durationHours
    : 0;

  const openBookingDrawer = (nurse: NurseProfile) => {
    setSelectedNurse(nurse);
    setBookingError(null);
    setBookingSuccess(null);
    setDurationHours(4);
    setStartTime("08:00 AM");
    setPaymentMethod("bKash");
  };

  const submitNurseBooking = async (sandboxRes?: SandboxPaymentResult) => {
    if (!selectedNurse) return;
    if (!homeAddress.trim()) {
      setBookingError("Please enter the patient home address.");
      return;
    }

    setIsSubmitting(true);
    setBookingError(null);
    const isCash = paymentMethod === "Cash";
    const shiftLabel = `${startTime} (${durationHours}h Shift)`;

    try {
      const patientId = (user as any)?.patient_id || undefined;
      const payload: Record<string, any> = {
        nurse_id: selectedNurse.id,
        ...(patientId ? { patient_id: patientId } : {}),
        service_date: serviceDate,
        duration_hours: durationHours,
        contracted_hours: durationHours,
        shift: shiftLabel,
        shift_time: shiftLabel,
        address: homeAddress.trim(),
        patient_address: homeAddress.trim(),
        notes: isCash
          ? `${careNotes.trim() ? `${careNotes.trim()} | ` : ""}Cash Counter Hold — Pay within 1 hour at Accounts`
          : careNotes.trim() || null,
        care_notes: careNotes.trim() || null,
      };

      if (sandboxRes) {
        payload.payment_method = sandboxRes.payment_method;
        payload.transaction_ref = sandboxRes.transaction_ref;
        payload.payment_status = "Paid";
        payload.paid_amount = sandboxRes.paid_amount;
      } else if (isCash) {
        payload.payment_method = "Cash";
        payload.payment_status = "Due";
      }

      const res = await apiClient<any>("/nurses/bookings", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      queryClient.invalidateQueries({ queryKey: ["patient-nurse-bookings"] });
      queryClient.invalidateQueries({ queryKey: ["patient-bills"] });

      setBookingSuccess({
        ...res,
        isPaid: Boolean(sandboxRes),
        paymentMethodLabel: sandboxRes ? sandboxRes.payment_method : "Cash (1h Hold)",
        totalCostBdt,
      });
    } catch (err: any) {
      setBookingError(err?.message || "Failed to submit home care nurse booking.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNurse) return;
    if (!homeAddress.trim()) {
      setBookingError("Please enter a valid Dhaka home address.");
      return;
    }
    if (paymentMethod === "Cash") {
      submitNurseBooking();
      return;
    }
    setIsSandboxOpen(true);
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
              <HeartPulse className="w-3.5 h-3.5" />
              <span>Home Care Nursing Service</span>
            </span>
          </div>
          <h1 className="!text-white text-xl sm:text-2xl font-extrabold tracking-tight">
            Book Verified Home Care Nurses
          </h1>
          <p className="text-xs sm:text-sm text-emerald-100 max-w-2xl">
            Schedule licensed clinical nurses for post-operative care, wound dressing, IV support, or 24-hour residential patient monitoring.
          </p>
        </div>

        <Link
          href="/patient/bills"
          className="px-4 py-2.5 rounded-xl bg-white text-emerald-900 hover:bg-emerald-50 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs shrink-0 transition"
        >
          <CreditCard className="w-4 h-4 text-emerald-700" />
          <span>My Bills &amp; Receipts</span>
        </Link>
      </div>

      {/* Search & Specialty/Area Pills */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search nurse by name, qualification (e.g. BSN, ICU), or area (Dhanmondi, Uttara, Gulshan)..."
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
          {filterPills.map((pill) => {
            const active = selectedFilter === pill;
            return (
              <button
                key={pill}
                type="button"
                onClick={() => setSelectedFilter(pill)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  active
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-300"
                }`}
              >
                {pill}
              </button>
            );
          })}
          <span className="text-xs font-medium text-slate-500 ml-auto">
            Showing {filteredNurses.length} nurse{filteredNurses.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {/* Nurses Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-white rounded-2xl border border-slate-200 p-6 h-56 animate-pulse"
            />
          ))}
        </div>
      ) : filteredNurses.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
          <HeartPulse className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-800">No nurses match your filter</p>
          <p className="text-xs text-slate-500">
            Clear search terms or choose &quot;All&quot; to view all available nurses.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredNurses.map((nurse) => {
            const hourly = getHourlyRate(nurse);
            const ratingAvg = Number(nurse.average_rating || 0);
            const reviewCount = Number(nurse.total_reviews || 0);
            const initials = (nurse.full_name || "N")
              .replace(/^Nurse\s+/i, "")
              .split(" ")
              .filter(Boolean)
              .map((w) => w[0])
              .slice(0, 2)
              .join("")
              .toUpperCase();

            return (
              <div
                key={nurse.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:shadow-md hover:border-emerald-300 transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3.5">
                    {nurse.avatar_url ? (
                      <img
                        src={resolveImageUrl(nurse.avatar_url)}
                        alt={nurse.full_name}
                        className="w-14 h-14 rounded-2xl object-cover border border-emerald-200 shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-800 font-extrabold text-base flex items-center justify-center border border-emerald-200 shrink-0">
                        {initials}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-extrabold text-slate-900 truncate">
                        {nurse.full_name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        {reviewCount > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            <span>
                              {ratingAvg.toFixed(1)} ({reviewCount})
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <ShieldCheck className="w-3 h-3" />
                            <span>Verified Staff</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-start gap-2">
                      <GraduationCap className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="font-medium text-slate-800">
                        {nurse.education || "Registered Clinical Nurse"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Briefcase className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>{nurse.experience_years || "3+ Years Experience"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-rose-500 shrink-0" />
                      <span>{nurse.service_location || "Dhaka Metro"}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-medium text-slate-500 block">
                      Hourly Rate
                    </span>
                    <span className="font-mono text-lg font-black text-emerald-700 tabular-nums">
                      ৳{hourly.toLocaleString()}
                      <span className="text-xs font-sans font-semibold text-slate-500">
                        /hr
                      </span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => openBookingDrawer(nurse)}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <span>Book Nurse</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Nurse Booking Modal */}
      {selectedNurse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden my-auto">
            <div className="p-5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <HeartPulse className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Schedule Home Care Nurse
                  </h3>
                  <p className="text-xs text-slate-500">{selectedNurse.full_name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNurse(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {bookingSuccess ? (
              <div className="p-6 space-y-4">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h4 className="text-sm font-extrabold text-emerald-950">
                      {bookingSuccess.isPaid
                        ? "Nurse Booking Confirmed & Paid!"
                        : "Nurse Booking Held (Pay at Accounts within 1h)"}
                    </h4>
                    <p className="text-xs text-emerald-800">
                      Booking Code:{" "}
                      <strong className="font-mono">
                        {bookingSuccess.booking_code || "Confirmed"}
                      </strong>{" "}
                      • Total:{" "}
                      <strong className="font-mono">
                        ৳{Number(bookingSuccess.totalCostBdt || totalCostBdt).toLocaleString()}
                      </strong>{" "}
                      ({bookingSuccess.paymentMethodLabel})
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <Link
                    href="/patient/bills"
                    className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold text-center"
                  >
                    View My Bills &amp; Receipts
                  </Link>
                  <Link
                    href="/patient/dashboard"
                    className="flex-1 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold text-center"
                  >
                    Back to Patient Dashboard
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmBookingSubmit} className="p-6 space-y-4">
                {bookingError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{bookingError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1.5">
                      Service Date
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="date"
                        required
                        min={getLocalDateYYYYMMDD()}
                        value={serviceDate}
                        onChange={(e) => setServiceDate(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1.5">
                      Start Time
                    </label>
                    <div className="relative">
                      <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold"
                      >
                        {START_TIME_OPTIONS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1.5">
                    Shift Duration ({durationHours} Hours)
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {DURATION_OPTIONS.map((opt) => {
                      const active = durationHours === opt.hours;
                      return (
                        <button
                          key={opt.hours}
                          type="button"
                          onClick={() => setDurationHours(opt.hours)}
                          className={`py-2 px-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                            active
                              ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                              : "bg-white text-slate-700 border-slate-200 hover:border-emerald-300"
                          }`}
                        >
                          {opt.hours}h
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1.5">
                    Home Care Address
                  </label>
                  <div className="relative">
                    <Home className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                    <input
                      type="text"
                      required
                      value={homeAddress}
                      onChange={(e) => setHomeAddress(e.target.value)}
                      placeholder="House, Road, Area, Dhaka"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1.5">
                    Care Instructions <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={careNotes}
                    onChange={(e) => setCareNotes(e.target.value)}
                    placeholder="e.g. Post-surgery wound dressing, BP & sugar check"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-2">
                    Payment Method
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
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

                {paymentMethod === "Cash" && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-start gap-2">
                    <Banknote className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>1-Hour Cash Hold:</strong> Booking invoice remains Due until paid at the Accounts Counter within 1 hour.
                    </span>
                  </div>
                )}

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="text-xs text-slate-500 block">
                      Total ({durationHours}h × ৳{getHourlyRate(selectedNurse).toLocaleString()}/hr)
                    </span>
                    <span className="font-mono text-lg font-black text-emerald-700 tabular-nums">
                      ৳{totalCostBdt.toLocaleString()}
                    </span>
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting
                      ? "Booking..."
                      : paymentMethod === "Cash"
                      ? "Hold Shift (Cash 1h)"
                      : `Pay ৳${totalCostBdt.toLocaleString()} & Confirm`}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <PaymentSandboxModal
        isOpen={isSandboxOpen}
        onClose={() => setIsSandboxOpen(false)}
        amount={totalCostBdt}
        initialMethod={paymentMethod}
        title="Home Care Nurse Booking Checkout"
        referenceLabel={
          selectedNurse
            ? `${selectedNurse.full_name} • ${durationHours}h on ${serviceDate}`
            : undefined
        }
        onPaymentSuccess={(res) => {
          setIsSandboxOpen(false);
          submitNurseBooking(res);
        }}
      />
    </div>
  );
}
