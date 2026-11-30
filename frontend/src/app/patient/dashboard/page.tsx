"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import {
  Calendar,
  FileText,
  Clock,
  Heart,
  Droplet,
  ArrowRight,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  PhoneCall,
  PlusCircle,
  Stethoscope,
  ExternalLink,
  ShieldCheck,
  Bed,
  MapPin,
  User,
  FlaskConical,
  CreditCard,
  HeartPulse,
  Sparkles,
  Star,
  Lock,
  X,
} from "lucide-react";
import { NurseRatingModal } from "@/components/nurse/nurse-rating-modal";
import { PaymentSandboxModal } from "@/components/modals/PaymentSandboxModal";
import { resolveImageUrl } from "@/lib/utils";

interface PatientProfileData {
  user: any;
  patient: {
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
  } | null;
}

export default function PatientDashboardPage() {
  const { user, token } = useAuth();
  const [profileData, setProfileData] = useState<PatientProfileData | null>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [nurseBookings, setNurseBookings] = useState<any[]>([]);
  const [ratingTargetBooking, setRatingTargetBooking] = useState<any | null>(null);
  const [assignedUnit, setAssignedUnit] = useState<any | null>(null);
  const [billingSummary, setBillingSummary] = useState<{
    total_due_bdt: number;
    total_paid_bdt: number;
    total_invoices: number;
    has_due_bills: boolean;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [cancelTargetAppt, setCancelTargetAppt] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelBanner, setCancelBanner] = useState<string | null>(null);
  const [sandboxPayNurseBooking, setSandboxPayNurseBooking] = useState<any | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch profile
        const profRes = await fetch(`/api/v1/auth/profile`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (profRes.ok) {
          const pData = await profRes.json();
          setProfileData(pData);
        }

        // Fetch appointments
        const apptRes = await fetch(`/api/v1/appointments`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (apptRes.ok) {
          const aData = await apptRes.json();
          setAppointments(aData);
        }

        // Fetch assigned hospital unit (bed/cabin)
        const unitRes = await fetch(`/api/v1/units/my-unit`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (unitRes.ok) {
          const uData = await unitRes.json();
          setAssignedUnit(uData);
        }

        // Fetch billing summary
        const billRes = await fetch(`/api/v1/invoices/my-summary`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (billRes.ok) {
          const bData = await billRes.json();
          setBillingSummary(bData);
        }

        // Fetch nurse bookings
        const nurseRes = await fetch(`/api/v1/nurse-bookings/patient`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (nurseRes.ok) {
          const nData = await nurseRes.json();
          setNurseBookings(nData);
        }
      } catch (err) {
        console.error("Error loading patient dashboard data", err);
      } finally {
        setIsLoading(false);
      }
    };

    if (token) {
      fetchData();
    }
  }, [token]);

  const p = profileData?.patient;

  const isTerminalApptStatus = (rawStatus?: string) => {
    const st = String(rawStatus || "").toUpperCase();
    return st === "COMPLETED" || st === "CANCELLED" || st === "NO_SHOW";
  };

  const formatApptDateDisplay = (appt: any) => {
    const rawDate = appt?.scheduled_date;
    if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(String(rawDate))) {
      const [y, m, d] = String(rawDate).split("-").map(Number);
      return new Date(y, m - 1, d).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
    if (!appt?.start_time) return "Scheduled Date";
    const matchDate = String(appt.start_time).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (matchDate) {
      const y = Number(matchDate[1]);
      const m = Number(matchDate[2]);
      const d = Number(matchDate[3]);
      return new Date(y, m - 1, d).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
    const dt = new Date(appt.start_time);
    return isNaN(dt.getTime())
      ? "Scheduled Date"
      : dt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  const formatApptTimeSlotDisplay = (appt: any) => {
    const rawSlot = appt?.time_slot ? String(appt.time_slot).trim() : "";
    if (rawSlot) {
      const m24 = rawSlot.match(/^(\d{2}):(\d{2})$/);
      if (m24) {
        const h = parseInt(m24[1], 10);
        const meridiem = h >= 12 ? "PM" : "AM";
        const displayH = h % 12 === 0 ? 12 : h % 12;
        return `${String(displayH).padStart(2, "0")}:${m24[2]} ${meridiem}`;
      }
      return rawSlot;
    }
    if (!appt?.start_time) return "Scheduled";
    const matchTime = String(appt.start_time).match(/[T ](\d{2}):(\d{2})/);
    if (matchTime) {
      const h = parseInt(matchTime[1], 10);
      const min = matchTime[2];
      const meridiem = h >= 12 ? "PM" : "AM";
      const displayH = h % 12 === 0 ? 12 : h % 12;
      return `${String(displayH).padStart(2, "0")}:${min} ${meridiem}`;
    }
    const dt = new Date(appt.start_time);
    return isNaN(dt.getTime())
      ? "Scheduled"
      : dt.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
  };

  const sortedAppointments = useMemo(() => {
    const list = Array.isArray(appointments) ? [...appointments] : [];
    const activePriority = (stRaw?: string) => {
      const st = String(stRaw || "").toUpperCase();
      if (st === "IN_CONSULTATION") return 0;
      if (st === "CHECKED_IN" || st === "REFERRED") return 1;
      if (st === "PENDING_PAYMENT" || st === "CONFIRMED" || st === "SCHEDULED") return 2;
      if (st === "COMPLETED") return 3;
      return 4;
    };
    return list.sort((a, b) => {
      const aTerminal = isTerminalApptStatus(a.status);
      const bTerminal = isTerminalApptStatus(b.status);
      if (aTerminal !== bTerminal) return aTerminal ? 1 : -1;

      const pa = activePriority(a.status);
      const pb = activePriority(b.status);
      if (pa !== pb) return pa - pb;

      const ta = new Date(a.created_at || a.start_time || 0).getTime();
      const tb = new Date(b.created_at || b.start_time || 0).getTime();
      return tb - ta;
    });
  }, [appointments]);

  const nextScheduledVisit = useMemo(() => {
    return sortedAppointments.find((a) => !isTerminalApptStatus(a.status)) || null;
  }, [sortedAppointments]);

  const getAppointmentDateTime = (appt: any): Date | null => {
    if (!appt) return null;
    const rawDate = appt.scheduled_date;
    const rawSlot = appt.time_slot;
    if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(String(rawDate)) && rawSlot) {
      const [y, m, d] = String(rawDate).split("-").map(Number);
      const slotClean = String(rawSlot).trim().toUpperCase();
      const match = slotClean.match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/);
      if (match) {
        let h = parseInt(match[1], 10);
        const min = parseInt(match[2], 10);
        const mer = match[3];
        if (mer === "PM" && h < 12) h += 12;
        if (mer === "AM" && h === 12) h = 0;
        return new Date(y, m - 1, d, h, min, 0);
      }
    }
    if (appt.start_time) {
      const mIso = String(appt.start_time).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
      if (mIso) {
        return new Date(
          Number(mIso[1]),
          Number(mIso[2]) - 1,
          Number(mIso[3]),
          Number(mIso[4]),
          Number(mIso[5]),
          0
        );
      }
      const parsed = new Date(appt.start_time);
      return isNaN(parsed.getTime()) ? null : parsed;
    }
    return null;
  };

  const getHoursUntilVisit = (appt: any): number => {
    const dt = getAppointmentDateTime(appt);
    if (!dt) return 0;
    return (dt.getTime() - Date.now()) / (1000 * 60 * 60);
  };

  const getCashHoldDeadlineLabel = (appt: any): string | null => {
    if (!appt || String(appt.status || "").toUpperCase() !== "PENDING_PAYMENT") return null;
    const rawExpiry = appt.payment_expires_at;
    let expiryDate: Date | null = null;
    if (rawExpiry) {
      const parsed = new Date(rawExpiry);
      if (!isNaN(parsed.getTime())) expiryDate = parsed;
    }
    if (!expiryDate && appt.created_at) {
      const created = new Date(appt.created_at);
      if (!isNaN(created.getTime())) expiryDate = new Date(created.getTime() + 60 * 60 * 1000);
    }
    if (!expiryDate) return "Pay within 1 hour";
    return `Expires ${expiryDate.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })} (${expiryDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })})`;
  };

  const formatRemainingHoursLabel = (hours: number): string => {
    if (hours <= 0) return "Visit time passed";
    const totalMins = Math.floor(hours * 60);
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    return `${h}h ${m}m remaining — eligible for free cancellation`;
  };

  const openCancelModal = (appt: any) => {
    setCancelTargetAppt(appt);
    setCancelReason("");
    setCancelError(null);
  };

  const handleConfirmCancellation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetAppt || !token) return;
    setIsCancelling(true);
    setCancelError(null);
    try {
      const res = await fetch(`/api/v1/appointments/${cancelTargetAppt.id}/cancel`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          cancellation_reason: cancelReason.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.detail || "Unable to cancel appointment.");
      }

      setAppointments((prev) =>
        prev.map((item) =>
          item.id === cancelTargetAppt.id
            ? {
                ...item,
                status: "CANCELLED",
                cancellation_reason: data?.cancellation_reason || "Cancelled by Patient",
              }
            : item
        )
      );

      // Refresh billing summary because unpaid Due invoice for cancelled appointment is voided
      fetch(`/api/v1/invoices/my-summary`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((bData) => {
          if (bData) setBillingSummary(bData);
        })
        .catch(() => {});

      setCancelBanner(
        data?.message || `Appointment ${cancelTargetAppt.appointment_number} cancelled successfully.`
      );
      setCancelTargetAppt(null);
      setTimeout(() => setCancelBanner(null), 7000);
    } catch (err: any) {
      setCancelError(err?.message || "Failed to cancel appointment.");
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-[#0B192C] bg-gradient-to-br from-[#0B192C] via-[#10243F] to-[#0B192C] rounded-3xl p-6 md:p-8 text-white relative overflow-hidden shadow-[0_12px_32px_-8px_rgba(11,25,44,0.35)] border border-slate-800/90">
        <div className="absolute -top-12 -right-12 w-80 h-80 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/35">
                Active Patient Portal
              </span>
              {p?.mrn && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold tabular-nums bg-white/15 text-white border border-white/25">
                  MRN: {p.mrn}
                </span>
              )}
            </div>
            <h1 className="!text-white text-2xl md:text-3xl font-extrabold tracking-tight leading-tight">
              Hello, {user?.first_name || "Patient"} {user?.last_name || ""}!
            </h1>
            <p className="text-slate-200 text-sm max-w-xl leading-relaxed">
              Access your medical consultations, schedule visits with certified doctors, and download verified digital prescriptions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/dashboard/appointments/book"
              className="btn-brand-primary px-4 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl text-sm shadow-sm flex items-center gap-2 hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Book Appointment</span>
            </Link>
            <Link
              href="/patient/profile"
              className="px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white font-semibold rounded-xl text-sm border border-white/25 hover:border-white/40 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer flex items-center gap-2"
            >
              <span>Edit Medical Profile</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* Live Total Due Summary Card */}
      {billingSummary && (
        <div
          className={`p-5 rounded-3xl border shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all duration-200 hover:shadow-md ${billingSummary.total_due_bdt > 0
            ? "bg-rose-50/85 border-rose-200/90 hover:border-rose-300"
            : "bg-white border-slate-200/90 hover:border-[var(--brand-primary)]/40"
            }`}
        >
          <div className="flex items-center gap-4">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center font-extrabold text-lg shrink-0 ${billingSummary.total_due_bdt > 0
                ? "bg-rose-100 text-rose-700 border border-rose-200"
                : "bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] border border-[var(--brand-primary)]/20"
                }`}
            >
              ৳
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${billingSummary.total_due_bdt > 0
                    ? "bg-rose-100 text-rose-800"
                    : "bg-emerald-100 text-emerald-800"
                    }`}
                >
                  {billingSummary.total_due_bdt > 0 ? "Outstanding Dues" : "Accounts Cleared"}
                </span>
                <span className="text-xs font-medium text-slate-600">
                  {billingSummary.total_invoices} total statement(s)
                </span>
              </div>
              <h3 className="text-base font-bold tracking-tight mt-1 text-slate-900">
                {billingSummary.total_due_bdt > 0
                  ? `You have an outstanding hospital balance of ৳${Number(billingSummary.total_due_bdt).toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                  : "All hospital consultations & facility bills are completely settled"}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {billingSummary.total_due_bdt > 0
                  ? "Payment can be completed at the hospital reception counter via Cash, bKash, or Card."
                  : `Total paid to date: ৳${Number(billingSummary.total_paid_bdt).toLocaleString(undefined, { minimumFractionDigits: 2 })}. Download your receipts anytime.`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/patient/bills"
              className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition shadow-xs ${billingSummary.total_due_bdt > 0
                ? "bg-rose-600 hover:bg-rose-700 text-white"
                : "bg-emerald-600 hover:bg-emerald-700 text-white"
                }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>{billingSummary.total_due_bdt > 0 ? "Review Bills & Settle" : "View Bills & Receipts"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* Admitted Hospital Unit Card */}
      {assignedUnit && (
        <div className="bg-[#0B192C] p-6 rounded-3xl text-white border border-emerald-500/40 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center border border-emerald-500/35 shrink-0">
              <Bed className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-400 text-slate-950 uppercase">
                  Admitted Facility
                </span>
                <span className="text-xs text-slate-200 font-mono tabular-nums">
                  Unit: {assignedUnit.unit_code}
                </span>
              </div>
              <h3 className="!text-white text-xl font-extrabold tracking-tight mt-1">
                {assignedUnit.unit_name} ({assignedUnit.category})
              </h3>
              <p className="text-xs text-slate-200 mt-0.5">
                Location: {assignedUnit.floor || "1st Floor"} • Attending: {assignedUnit.doctor_name || "Assigned Medical Specialist"}
              </p>
            </div>
          </div>

          <div className="text-left md:text-right bg-white/10 px-5 py-3 rounded-2xl border border-white/20">
            <div className="text-xs text-slate-200 font-semibold uppercase tracking-wider">Daily Bed/Cabin Rate</div>
            <div className="text-2xl font-extrabold text-emerald-300 tabular-nums mt-0.5">
              ৳ {Number(assignedUnit.daily_price).toLocaleString()}
              <span className="text-xs text-slate-200 font-sans font-normal"> / day</span>
            </div>
            <div className="text-[11px] text-slate-200 mt-0.5">Transparent Clinical Billing</div>
          </div>
        </div>
      )}

      {/* Quick Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Blood Group */}
        <Link href="/patient/profile" className="interactive-card bg-white p-5 rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 flex items-center justify-between group">
          <div>
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Blood Group</p>
            <p className="text-2xl font-extrabold text-slate-950 mt-1 tracking-tight tabular-nums">{p?.blood_group || "O+"}</p>
            <p className="text-xs font-medium text-slate-600 mt-0.5">Verified in EMR</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center border border-[var(--brand-primary)]/20 group-hover:scale-105 transition-transform">
            <Droplet className="w-6 h-6" />
          </div>
        </Link>

        {/* Gender / Age */}
        <Link href="/patient/profile" className="interactive-card bg-white p-5 rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 flex items-center justify-between group">
          <div>
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Gender / Demographics</p>
            <p className="text-2xl font-extrabold text-slate-950 mt-1 tracking-tight capitalize">{p?.gender || "Male"}</p>
            <p className="text-xs font-medium text-slate-600 mt-0.5">
              DOB: {p?.date_of_birth ? new Date(p.date_of_birth).toLocaleDateString() : "Registered"}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center border border-[var(--brand-primary)]/20 group-hover:scale-105 transition-transform">
            <UserCheck className="w-6 h-6" />
          </div>
        </Link>

        {/* Total Appointments */}
        <Link href="/dashboard/appointments/book" className="interactive-card bg-white p-5 rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 flex items-center justify-between group">
          <div>
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Total Consultations</p>
            <p className="text-2xl font-extrabold text-slate-950 mt-1 tracking-tight tabular-nums">{appointments?.length ?? 0}</p>
            <p className="text-xs font-semibold text-emerald-700 mt-0.5">Continuous Care</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center border border-[var(--brand-primary)]/20 group-hover:scale-105 transition-transform">
            <Calendar className="w-6 h-6" />
          </div>
        </Link>

        {/* Known Allergies */}
        <Link href="/patient/profile" className="interactive-card bg-white p-5 rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 flex items-center justify-between group">
          <div>
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Allergies Noted</p>
            <p className="text-2xl font-extrabold text-slate-950 mt-1 tracking-tight tabular-nums">
              {p?.allergies && p.allergies.length > 0 ? p.allergies.length : "None"}
            </p>
            <p className="text-xs font-medium text-slate-600 mt-0.5">
              {p?.allergies && p.allergies.length > 0 ? p.allergies.join(", ") : "No drug allergies"}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center border border-[var(--brand-primary)]/20 group-hover:scale-105 transition-transform">
            <Heart className="w-6 h-6" />
          </div>
        </Link>
      </div>

      {/* Main Grid: Appointments & Quick Services */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 cols): Next Scheduled Visit + Appointments list */}
        <div className="lg:col-span-2 space-y-6">
          {cancelBanner && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{cancelBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setCancelBanner(null)}
                className="text-emerald-700 hover:text-emerald-900 p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {nextScheduledVisit && (
            <div className="bg-gradient-to-r from-[#064E3B] via-emerald-800 to-teal-800 text-white rounded-2xl p-5 shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 border border-emerald-600/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-white/20 text-white border border-white/30 inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-emerald-200" />
                    Next Scheduled Visit
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/35 text-white border border-emerald-300/45">
                    UPCOMING • {String(nextScheduledVisit.status || "SCHEDULED").replace("_", " ")}
                  </span>
                  {nextScheduledVisit.status === "PENDING_PAYMENT" && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-400 text-slate-950 border border-amber-200 inline-flex items-center gap-1 shadow-xs">
                      <Clock className="w-3 h-3" />
                      <span>
                        Pending Cash Payment (Pay within 1h at Accounts)
                        {getCashHoldDeadlineLabel(nextScheduledVisit)
                          ? ` • ${getCashHoldDeadlineLabel(nextScheduledVisit)}`
                          : ""}
                      </span>
                    </span>
                  )}
                  {(nextScheduledVisit.serial_code || nextScheduledVisit.serial_number) && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-white text-emerald-900">
                      {nextScheduledVisit.serial_code ||
                        `Serial #${String(nextScheduledVisit.serial_number).padStart(2, "0")}`}
                    </span>
                  )}
                </div>

                <h3 className="!text-white text-lg font-extrabold tracking-tight">
                  {nextScheduledVisit.doctor_name || "Doctor"}
                  <span className="text-xs font-semibold text-emerald-100 ml-2">
                    ({nextScheduledVisit.doctor_specialty || nextScheduledVisit.doctor_specialization || "Specialist"})
                  </span>
                </h3>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-100">
                  <span className="inline-flex items-center gap-1.5 font-bold bg-white/15 px-2.5 py-1 rounded-lg border border-white/20 text-white">
                    <Calendar className="w-3.5 h-3.5 text-emerald-200" />
                    {formatApptDateDisplay(nextScheduledVisit)} &bull; {formatApptTimeSlotDisplay(nextScheduledVisit)}
                  </span>
                  {nextScheduledVisit.chamber_location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-emerald-200" />
                      {nextScheduledVisit.chamber_location}
                    </span>
                  )}
                  <span className="font-mono text-[11px] text-emerald-200">
                    {nextScheduledVisit.appointment_number}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  href="/dashboard/appointments/book"
                  className="clickable-trigger px-3.5 py-2 bg-white text-emerald-900 hover:bg-emerald-50 rounded-xl text-xs font-bold transition shadow-xs"
                >
                  View Schedule
                </Link>
                {nextScheduledVisit.status !== "IN_CONSULTATION" && (
                  getHoursUntilVisit(nextScheduledVisit) >= 5 ? (
                    <button
                      type="button"
                      onClick={() => openCancelModal(nextScheduledVisit)}
                      className="clickable-trigger px-3.5 py-2 bg-rose-500/20 hover:bg-rose-600 text-white border border-rose-300/60 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel Visit (80% Refund)</span>
                    </button>
                  ) : (
                    <span
                      title="Cancellation window closed (< 5 hours remaining before scheduled visit)"
                      className="px-3 py-2 bg-white/10 text-emerald-100 border border-white/20 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-not-allowed"
                    >
                      <Lock className="w-3.5 h-3.5 text-amber-300" />
                      <span>Cancel Locked (&lt; 5h before visit)</span>
                    </span>
                  )
                )}
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 transition-all duration-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-slate-900">My Appointments</h2>
                <p className="text-xs font-medium text-slate-600">Scheduled visits, queue status, and doctor consultations</p>
              </div>
              <Link
                href="/dashboard/appointments/book"
                className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
              >
                <span>Book New</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {appointments.length === 0 ? (
              <div className="text-center py-10 px-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <Calendar className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                <h3 className="text-sm font-semibold text-slate-700">No appointments scheduled yet</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  Book an in-person or follow-up consultation with our cardiology, general medicine, and specialist physicians.
                </p>
                <Link
                  href="/dashboard/appointments/book"
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold hover:bg-emerald-500 transition"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Schedule First Appointment</span>
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {sortedAppointments.slice(0, 8).map((appt) => {
                  const docName = appt.doctor_name || "Doctor";
                  const cleanDocName = docName.replace(/^(Dr\.|Prof\.)\s*/i, "").trim();
                  const initials = cleanDocName
                    .split(" ")
                    .filter(Boolean)
                    .map((n: string) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase() || "DR";
                  const specialty = appt.doctor_specialty || appt.doctor_specialization || "General Medicine";
                  const serialText = appt.serial_code || (appt.serial_number ? `Serial #${String(appt.serial_number).padStart(2, "0")}` : "Serial #01");
                  const isCompleted = appt.status === "COMPLETED";
                  const isActiveUpcoming = !isTerminalApptStatus(appt.status);
                  const dateLabel = formatApptDateDisplay(appt);
                  const slotLabel = formatApptTimeSlotDisplay(appt);
                  const hoursUntilVisit = getHoursUntilVisit(appt);
                  const canCancelInRow = isActiveUpcoming && appt.status !== "IN_CONSULTATION";

                  return (
                    <div key={appt.id} className="interactive-card px-3 py-4 -mx-3 rounded-xl border border-transparent flex flex-col sm:flex-row sm:items-center justify-between gap-4 group">
                      <div className="flex items-start gap-3.5">
                        {/* Doctor Avatar / DP with Status Dot Indicator */}
                        <div className="relative shrink-0">
                          {appt.doctor_avatar ? (
                            <img
                              src={resolveImageUrl(appt.doctor_avatar)}
                              alt={docName}
                              onError={(e) => {
                                (e.currentTarget as HTMLElement).style.display = "none";
                                const fb = (e.currentTarget.parentElement as HTMLElement)?.querySelector(".doc-fallback");
                                if (fb) (fb as HTMLElement).style.display = "flex";
                              }}
                              className="w-12 h-12 rounded-full object-cover border-2 border-emerald-100 shadow-xs"
                            />
                          ) : null}
                          <div
                            className={`w-12 h-12 rounded-full bg-gradient-to-tr from-emerald-600 to-emerald-500 text-white font-bold text-sm items-center justify-center border-2 border-emerald-100 shadow-xs doc-fallback ${appt.doctor_avatar ? "hidden" : "flex"}`}
                          >
                            {initials}
                          </div>
                          <span
                            className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${isCompleted
                              ? "bg-emerald-500"
                              : appt.status === "PENDING_PAYMENT"
                                ? "bg-amber-500 animate-pulse"
                                : appt.status === "IN_CONSULTATION"
                                  ? "bg-amber-500 animate-ping"
                                  : appt.status === "CHECKED_IN"
                                    ? "bg-emerald-500"
                                    : "bg-emerald-500"
                              }`}
                            title={`Status: ${appt.status}`}
                          />
                        </div>

                        {/* Doctor Consultation Info */}
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-600 transition">
                              {docName}
                            </h3>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                              {specialty}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 shadow-2xs font-mono">
                              {serialText}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 pt-0.5">
                            <span className="font-mono font-medium text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                              {appt.appointment_number || "APT-CONSULT"}
                            </span>
                            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                              <span>{dateLabel}</span>
                              <span>&bull;</span>
                              <Clock className="w-3.5 h-3.5 text-emerald-600" />
                              <span>{slotLabel}</span>
                            </span>
                            {appt.status === "PENDING_PAYMENT" ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1">
                                <Clock className="w-3 h-3 text-amber-700" />
                                <span>
                                  Pending Cash Payment (Pay within 1h at Accounts)
                                  {getCashHoldDeadlineLabel(appt)
                                    ? ` • ${getCashHoldDeadlineLabel(appt)}`
                                    : ""}
                                </span>
                              </span>
                            ) : isActiveUpcoming && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                                UPCOMING / {String(appt.status || "SCHEDULED").replace("_", " ")}
                              </span>
                            )}
                            {appt.chamber_location && (
                              <span className="flex items-center gap-1 text-slate-600">
                                <MapPin className="w-3.5 h-3.5 text-rose-500" />
                                {appt.chamber_location}
                              </span>
                            )}
                          </div>

                          {appt.reason_for_visit && (
                            <p className="text-xs text-slate-500 italic mt-0.5">
                              &ldquo;{appt.reason_for_visit}&rdquo;
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Right: Status Pill, Cancel Guard & View Rx / Prescription Button */}
                      <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${isCompleted
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : appt.status === "CANCELLED" || appt.status === "NO_SHOW"
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : appt.status === "PENDING_PAYMENT"
                                ? "bg-amber-100 text-amber-900 border border-amber-300"
                                : appt.status === "IN_CONSULTATION"
                                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                                  : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            }`}
                        >
                          {appt.status === "PENDING_PAYMENT"
                            ? "Pending Cash Payment"
                            : appt.status || "SCHEDULED"}
                        </span>

                        {canCancelInRow && (
                          hoursUntilVisit >= 5 ? (
                            <button
                              type="button"
                              onClick={() => openCancelModal(appt)}
                              className="clickable-trigger px-3 py-1.5 rounded-xl text-xs font-bold border border-rose-300 text-rose-700 hover:bg-rose-50 hover:border-rose-400 transition inline-flex items-center gap-1"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Cancel Visit (80% Refund)</span>
                            </button>
                          ) : (
                            <span
                              title="Cancellations are permitted only at least 5 hours before the scheduled visit time."
                              className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 inline-flex items-center gap-1 cursor-not-allowed"
                            >
                              <Lock className="w-3 h-3 text-amber-700" />
                              <span>Cancel Locked (&lt; 5h before visit)</span>
                            </span>
                          )
                        )}

                        <Link
                          href="/dashboard/prescriptions"
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all duration-150 cursor-pointer flex items-center gap-1.5 ${isCompleted
                            ? "btn-brand-primary bg-emerald-600 text-white shadow-xs hover:brightness-110 hover:shadow-md active:scale-[0.99]"
                            : "btn-brand-secondary bg-slate-100 border border-slate-200 text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)]"
                            }`}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{isCompleted ? "View Rx" : "Prescription"}</span>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Home Care Nurse Bookings Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 transition-all duration-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center border border-[var(--brand-primary)]/20">
                  <HeartPulse className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-lg font-bold tracking-tight text-slate-900">Home Care Nursing Visits</h2>
                  <p className="text-xs font-medium text-slate-600">Certified registered nurse visits to your residence in Dhaka</p>
                </div>
              </div>
              <Link
                href="/patient/nurses"
                className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
              >
                <span>Book a Nurse</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {nurseBookings.length === 0 ? (
              <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-50/70 to-slate-50 border border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <HeartPulse className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <span>Need In-Home Medical Care?</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-600 text-white">
                        On-Demand
                      </span>
                    </h4>
                    <p className="text-xs text-slate-600 max-w-lg">
                      Schedule verified, background-checked nurses for post-operative recovery, wound dressing, elderly companion care, and IV catheter support directly at your home.
                    </p>
                  </div>
                </div>
                <Link
                  href="/patient/nurses"
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-xl transition shadow-xs flex items-center justify-center gap-1.5 shrink-0"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Find Home Care Nurse</span>
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {nurseBookings.map((nb) => {
                  const isCompleted = nb.status === "Completed";
                  const isConfirmed = nb.status === "Confirmed";
                  const isPending = nb.status === "Pending";

                  return (
                    <div key={nb.id} className="interactive-card px-3 py-4 -mx-3 rounded-xl border border-transparent flex flex-col sm:flex-row sm:items-center justify-between gap-4 group">
                      <div className="flex items-start gap-3.5">
                        {nb.nurse_avatar ? (
                          <img
                            src={resolveImageUrl(nb.nurse_avatar)}
                            alt={nb.nurse_name || "Nurse"}
                            onError={(e) => {
                              (e.currentTarget as HTMLElement).style.display = "none";
                              const fb = (e.currentTarget.parentElement as HTMLElement)?.querySelector(".nurse-fallback");
                              if (fb) (fb as HTMLElement).style.display = "flex";
                            }}
                            className="w-12 h-12 rounded-full object-cover border-2 border-emerald-100 shadow-xs shrink-0"
                          />
                        ) : null}
                        <div
                          className={`w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 font-bold text-sm items-center justify-center border-2 border-emerald-200 shadow-xs shrink-0 nurse-fallback ${nb.nurse_avatar ? "hidden" : "flex"}`}
                        >
                          {nb.nurse_name ? nb.nurse_name.charAt(0) : "N"}
                        </div>

                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-600 transition">
                              {nb.nurse_name || "Assigned Nurse"}
                            </h3>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                              Home Care
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200 font-mono">
                              {nb.booking_code}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 pt-0.5">
                            <span className="flex items-center gap-1 text-slate-700 font-medium">
                              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                              {new Date(nb.service_date).toLocaleDateString(undefined, {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}
                            </span>
                            <span className="flex items-center gap-1 text-slate-600">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              {nb.shift_time}
                            </span>
                            <span className="flex items-center gap-1 text-slate-600">
                              <MapPin className="w-3.5 h-3.5 text-rose-500" />
                              <span className="truncate max-w-[200px]">{nb.patient_address}</span>
                            </span>
                          </div>

                          {nb.care_notes && (
                            <p className="text-xs text-slate-500 italic mt-0.5">
                              &ldquo;{nb.care_notes}&rdquo;
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
                        <div className="text-right">
                          <div className="font-mono font-bold text-slate-900 text-sm">
                            ৳{Number(nb.fee_bdt || 0).toLocaleString()}
                          </div>
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${nb.payment_status === "Paid"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-amber-50 text-amber-700 border border-amber-200"
                              }`}
                          >
                            {nb.payment_status || "Due"}
                          </span>
                        </div>

                        {nb.payment_status !== "Paid" && nb.invoice_id && (
                          <button
                            type="button"
                            onClick={() => setSandboxPayNurseBooking(nb)}
                            className="clickable-trigger px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition inline-flex items-center gap-1"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>Pay Now</span>
                          </button>
                        )}

                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${isCompleted
                            ? "bg-slate-100 text-slate-700 border border-slate-200"
                            : isConfirmed
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : isPending
                                ? "bg-amber-50 text-amber-700 border border-amber-200"
                                : "bg-rose-50 text-rose-700 border border-rose-200"
                            }`}
                        >
                          {nb.status}
                        </span>

                        {nb.payment_status === "Due" && (
                          <Link
                            href="/patient/bills"
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition"
                          >
                            Pay ৳
                          </Link>
                        )}

                        {nb.payment_status === "Paid" && !nb.has_reviewed && (
                          <button
                            type="button"
                            onClick={() => setRatingTargetBooking(nb)}
                            style={{
                              backgroundColor: "var(--brand-button, #059669)",
                            }}
                            className="px-3 py-1.5 text-white hover:opacity-95 rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition active:scale-95"
                          >
                            <Star className="w-3.5 h-3.5 fill-white" />
                            <span>Rate Nurse ★</span>
                          </button>
                        )}

                        {nb.has_reviewed && (
                          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                            <span>You rated ★ {Number(nb.submitted_rating || 5).toFixed(1)}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Health Records & Prescriptions Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 transition-all duration-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-slate-900">Prescriptions & Medical Records</h2>
                <p className="text-xs font-medium text-slate-600">Official clinic letterhead prescriptions with QR verification</p>
              </div>
              <Link
                href="/dashboard/prescriptions"
                className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="interactive-card p-4 rounded-xl bg-slate-50/80 border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center border border-[var(--brand-primary)]/20">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Digital E-Prescription Portal</h4>
                  <p className="text-xs text-slate-600">
                    Instantly download and print your doctor's prescriptions with QR authenticity checks.
                  </p>
                </div>
              </div>
              <Link
                href="/dashboard/prescriptions"
                className="btn-brand-primary px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer shrink-0"
              >
                <span>Open Prescriptions</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Diagnostic Lab Reports Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 transition-all duration-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-slate-900">Diagnostic Lab Reports & Uploads</h2>
                <p className="text-xs font-medium text-slate-600">Pathology tests, blood counts, and outside diagnostic PDF documents</p>
              </div>
              <Link
                href="/patient/profile"
                className="clickable-trigger text-xs font-semibold text-emerald-600 hover:text-[var(--brand-primary)] flex items-center gap-1 cursor-pointer transition-all duration-150"
              >
                <span>+ Upload / View</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="interactive-card p-4 rounded-xl bg-slate-50/80 border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center border border-[var(--brand-primary)]/20">
                  <FlaskConical className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Clinical Laboratory Reports</h4>
                  <p className="text-xs text-slate-600">
                    Access printable diagnostic reports and upload outside laboratory test PDFs for your consulting doctor.
                  </p>
                </div>
              </div>
              <Link
                href="/patient/profile"
                className="btn-brand-primary px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer shrink-0"
              >
                <span>Lab Reports & Uploads</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Right Column (1 col): Patient Details & Hospital Care */}
        <div className="space-y-6">
          {/* Patient Baseline Details */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 transition-all duration-200 p-6">
            <h3 className="text-base font-bold tracking-tight text-slate-900 mb-4">My Baseline Details</h3>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="font-medium text-slate-600">Full Name</span>
                <span className="font-semibold text-slate-900">
                  {user?.first_name} {user?.last_name}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="font-medium text-slate-600">Phone Number</span>
                <span className="font-semibold text-slate-900">{user?.phone || p?.phone || "Not set"}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="font-medium text-slate-600">Email Address</span>
                <span className="font-semibold text-slate-900">{user?.email}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="font-medium text-slate-600">Address</span>
                <span className="font-semibold text-slate-900">{p?.address_line || "Dhaka, Bangladesh"}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="font-medium text-slate-600">Consultation Currency</span>
                <span className="font-bold text-emerald-700">৳ BDT</span>
              </div>
            </div>

            <Link
              href="/patient/profile"
              className="btn-brand-secondary mt-5 w-full py-2.5 px-4 rounded-xl bg-slate-100 border border-slate-200 hover:bg-[var(--brand-soft-tint)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer"
            >
              <span>Update Profile & Vitals</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Quick Home Care Nursing CTA */}
          <div className="interactive-card bg-white rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 p-6 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center border border-[var(--brand-primary)]/20">
                <HeartPulse className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">Home Care Nursing</h4>
                <p className="text-[11px] font-medium text-slate-600">Certified nurses for home visits</p>
              </div>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              Need wound dressings, injections, or continuous vital care at home? Select certified nurses available in Dhanmondi, Gulshan, Uttara, and Mirpur.
            </p>
            <Link
              href="/patient/nurses"
              className="btn-brand-primary w-full py-2.5 px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer shadow-xs"
            >
              <span>Explore Nurses & Rates</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Emergency Support Card */}
          <div className="bg-gradient-to-br from-rose-600 to-rose-800 text-white rounded-2xl p-6 shadow-md">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center mb-3">
              <PhoneCall className="w-5 h-5 text-white" />
            </div>
            <h4 className="!text-white text-base font-extrabold tracking-tight">Need Emergency Care?</h4>
            <p className="text-xs text-rose-100 mt-1">
              Our 24/7 ambulance, ICU, and trauma emergency units are ready to respond immediately.
            </p>
            <div className="mt-4 pt-3 border-t border-white/20 flex items-center justify-between">
              <span className="text-xs font-medium text-rose-200">Emergency Hotline:</span>
              <span className="text-sm font-bold font-mono">+880 1711-001122</span>
            </div>
          </div>
        </div>
      </div>

      {/* Verified Patient Nurse Rating Modal */}
      {ratingTargetBooking && (
        <NurseRatingModal
          bookingId={ratingTargetBooking.id}
          bookingCode={ratingTargetBooking.booking_code}
          nurseName={ratingTargetBooking.nurse_name}
          nurseAvatar={ratingTargetBooking.nurse_avatar}
          onClose={() => setRatingTargetBooking(null)}
          onSuccess={({ rating, comment }) => {
            setNurseBookings((prev) =>
              prev.map((item) =>
                item.id === ratingTargetBooking.id
                  ? {
                    ...item,
                    has_reviewed: true,
                    submitted_rating: rating,
                    submitted_comment: comment,
                  }
                  : item
              )
            );
          }}
        />
      )}
      {/* Cancel Appointment Confirmation Modal */}
      {cancelTargetAppt && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-rose-200 overflow-hidden animate-fadeIn">
            <div className="bg-gradient-to-r from-rose-700 to-rose-600 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="w-5 h-5 text-rose-100" />
                <div>
                  <h3 className="text-base font-bold">Cancel Scheduled Visit</h3>
                  <p className="text-[11px] text-rose-100 font-mono">
                    {cancelTargetAppt.appointment_number}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCancelTargetAppt(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmCancellation} className="p-5 space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5 text-xs">
                <p className="font-bold text-slate-900 text-sm">
                  {cancelTargetAppt.doctor_name || "Doctor"}
                </p>
                <p className="text-slate-600 flex items-center gap-1.5 font-semibold">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    {formatApptDateDisplay(cancelTargetAppt)} &bull;{" "}
                    {formatApptTimeSlotDisplay(cancelTargetAppt)}
                  </span>
                </p>
                <div className="pt-1">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <Clock className="w-3 h-3 text-emerald-600" />
                    {formatRemainingHoursLabel(getHoursUntilVisit(cancelTargetAppt))}
                  </span>
                </div>
              </div>

              {(() => {
                const paidAmt = Number(
                  cancelTargetAppt.paid_amount ??
                    cancelTargetAppt.consultation_fee_bdt ??
                    0
                );
                const refundAmt = Math.round(paidAmt * 0.8 * 100) / 100;
                const deductionAmt = Math.round(paidAmt * 0.2 * 100) / 100;
                return (
                  <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between font-bold text-amber-950">
                      <span>80% Cancellation Refund Breakdown</span>
                      <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                        5-Hour Advance Rule
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-700">
                      <span>Paid Amount:</span>
                      <span className="font-mono font-bold text-slate-900">
                        ৳{paidAmt.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between text-emerald-800 font-bold">
                      <span>80% Refundable Amount:</span>
                      <span className="font-mono">৳{refundAmt.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-rose-700 text-[11px] pt-1 border-t border-amber-200/80">
                      <span>20% Cancellation Deduction:</span>
                      <span className="font-mono font-semibold">
                        -৳{deductionAmt.toLocaleString()}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {cancelError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{cancelError}</span>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Cancellation Reason (Optional)
                </label>
                <textarea
                  rows={2}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Schedule conflict, feeling better, or rescheduling for another day..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCancelTargetAppt(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs font-semibold transition"
                >
                  Keep Appointment
                </button>
                <button
                  type="submit"
                  disabled={isCancelling}
                  className="clickable-trigger px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs transition disabled:opacity-50"
                >
                  {isCancelling ? "Cancelling..." : "Confirm Cancellation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment Gateway Sandbox Modal for Nurse Booking Settlement */}
      {sandboxPayNurseBooking && (
        <PaymentSandboxModal
          isOpen={!!sandboxPayNurseBooking}
          onClose={() => setSandboxPayNurseBooking(null)}
          amount={Number(sandboxPayNurseBooking.fee_bdt || 0)}
          title="Home Care Nurse Booking"
          referenceLabel={
            sandboxPayNurseBooking.invoice_number || sandboxPayNurseBooking.booking_code
          }
          defaultMethod="bkash"
          onSuccess={async (res) => {
            if (!token) return;
            const targetNb = sandboxPayNurseBooking;
            const payRes = await fetch(
              `/api/v1/invoices/${targetNb.invoice_id}/patient-pay`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  payment_method: res.payment_method,
                  transaction_ref: res.transaction_ref,
                  amount_received: res.paid_amount,
                  amount_paid: res.paid_amount,
                  notes: `Paid online via ${res.payment_method} Sandbox (Ref: ${res.transaction_ref})`,
                }),
              }
            );
            if (!payRes.ok) {
              const errData = await payRes.json().catch(() => ({}));
              throw new Error(errData?.detail || "Payment confirmation failed.");
            }
            setNurseBookings((prev) =>
              prev.map((item) =>
                item.id === targetNb.id
                  ? {
                      ...item,
                      payment_status: "Paid",
                      duty_status:
                        item.duty_status === "Awaiting Payment"
                          ? "Ready to Start"
                          : item.duty_status,
                    }
                  : item
              )
            );
            fetch(`/api/v1/invoices/my-summary`, {
              headers: { Authorization: `Bearer ${token}` },
            })
              .then((r) => (r.ok ? r.json() : null))
              .then((bData) => {
                if (bData) setBillingSummary(bData);
              })
              .catch(() => {});
            setSandboxPayNurseBooking(null);
            setCancelBanner(
              `Payment of ৳${res.paid_amount.toLocaleString()} verified via ${res.payment_method} (${res.transaction_ref})!`
            );
            setTimeout(() => setCancelBanner(null), 7000);
          }}
        />
      )}
    </div>
  );
}
