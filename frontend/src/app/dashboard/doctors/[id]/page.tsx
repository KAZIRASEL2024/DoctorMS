"use client";

import React, { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { resolveImageUrl } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import { useBranding } from "@/lib/branding-context";
import { BackButton } from "@/components/ui/back-button";
import {
  Stethoscope,
  Building2,
  Calendar,
  Clock,
  MapPin,
  Phone,
  Mail,
  Award,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  User,
  ExternalLink,
  Edit3,
  CalendarPlus,
  Loader2,
  Bed,
  Check,
  Activity,
  ChevronRight,
  ArrowLeft,
} from "lucide-react";

interface DoctorProfileData {
  id: string;
  user_id?: string;
  staff_id?: string;
  doctor_code: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email?: string;
  phone?: string;
  avatar_url?: string;
  specialization: string;
  department: string;
  qualifications: string;
  bmdc_reg_no: string;
  license_number: string;
  experience_years: number;
  consultation_fee_bdt: number;
  follow_up_fee_bdt: number;
  room_number: string;
  chamber_location: string;
  bio?: string;
  is_available_for_booking: boolean;
  current_status: string;
  available_days: string;
  schedule_time: string;
  total_completed_consultations: number;
  total_active_appointments: number;
  assigned_inpatient_units_count: number;
  weekly_schedules?: Array<{
    day_of_week: number;
    day_name: string;
    shift_start: string;
    shift_end: string;
    slot_duration: number;
    is_active: boolean;
  }>;
  recent_appointments?: Array<{
    id: string;
    appointment_number: string;
    patient_name: string;
    patient_mrn?: string;
    date: string;
    start_time: string;
    status: string;
    reason: string;
  }>;
}

export default function DoctorDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { currentRole } = useAuth();
  const { settings } = useBranding();
  const isAdmin = currentRole === "SUPER_ADMIN" || currentRole === "CLINIC_ADMIN" || currentRole === "ADMIN";

  const doctorId = params?.id ? String(params.id) : "";
  const [activeTab, setActiveTab] = useState<"overview" | "schedule" | "appointments">("overview");

  const { data: doctor, isLoading, error } = useQuery<DoctorProfileData>({
    queryKey: ["doctor-full-profile", doctorId],
    queryFn: () => apiClient<DoctorProfileData>(`/admin/doctors/${encodeURIComponent(doctorId)}/full-profile`),
    enabled: !!doctorId,
  });

  if (isLoading) {
    return (
      <div className="py-24 text-center space-y-3 bg-white rounded-3xl border border-slate-200">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-sm font-semibold text-slate-600">Loading complete doctor profile & clinical roster...</p>
      </div>
    );
  }

  if (error || !doctor) {
    return (
      <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 max-w-lg mx-auto my-12 space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900">Doctor Profile Not Found</h2>
        <p className="text-xs text-slate-500">
          The requested doctor record could not be found or has been archived.
        </p>
        <Link
          href="/dashboard/admin/staff"
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Staff Directory</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Top Breadcrumb & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BackButton fallbackHref="/dashboard/admin/staff" />
          <div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Link href="/dashboard" className="hover:underline">Dashboard</Link>
              <ChevronRight className="w-3 h-3 text-slate-400" />
              <Link href="/dashboard/admin/staff" className="hover:underline">Specialist Directory</Link>
              <ChevronRight className="w-3 h-3 text-slate-400" />
              <span className="font-semibold text-slate-800">{doctor.full_name}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-0.5">
              Doctor Clinical Credentials & Roster
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href={`/dashboard/appointments/book?doctor_id=${doctor.id}`}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Book Consultation</span>
          </Link>
          {isAdmin && (
            <Link
              href="/dashboard/admin/staff"
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-slate-200 shadow-2xs transition"
            >
              <Edit3 className="w-4 h-4 text-slate-600" />
              <span>Manage in Staff Desk</span>
            </Link>
          )}
        </div>
      </div>

      {/* Main Profile Header Card */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Branded Banner */}
        <div className="h-28 bg-gradient-to-r from-[var(--brand-primary,#059669)] via-emerald-800 to-slate-900 px-6 py-4 flex items-center justify-between text-white relative">
          <div className="flex items-center gap-3">
            {settings?.logo_url ? (
              <img
                src={resolveImageUrl(settings.logo_url)}
                alt="Hospital Logo"
                className="w-10 h-10 rounded-xl object-contain bg-white/10 p-1 border border-white/20 shrink-0"
                onError={(e) => {
                  (e.currentTarget as HTMLElement).style.display = "none";
                }}
              />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0">
                <Building2 className="w-6 h-6 text-white" />
              </div>
            )}
            <div>
              <h3 className="font-extrabold text-base leading-tight tracking-tight text-white">
                {settings?.hospital_name || "Mir Health"}
              </h3>
              <p className="text-xs text-emerald-100 font-medium">
                {settings?.emergency_hotline ? `Hotline: ${settings.emergency_hotline}` : (settings?.tagline || "Hospital & Medical Center")}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] font-black uppercase text-white tracking-wider">
            <ShieldCheck className="w-4 h-4 text-emerald-300" />
            OFFICIAL CONSULTANT ROSTER
          </span>
        </div>

        {/* Doctor Details Bar */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-slate-100">
            <div className="flex items-center gap-5">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-slate-50 border-2 border-slate-200 overflow-hidden shrink-0 shadow-sm">
                {doctor.avatar_url ? (
                  <img
                    src={resolveImageUrl(doctor.avatar_url)}
                    alt={doctor.full_name}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLElement).style.display = "none";
                    }}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-black text-3xl text-emerald-700 bg-emerald-50">
                    {doctor.first_name[0] || "D"}{doctor.last_name[0] || "R"}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 px-3 py-0.5 rounded-lg border border-emerald-200">
                    {doctor.doctor_code}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                      doctor.is_available_for_booking
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-amber-50 text-amber-700 border-amber-200"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        doctor.is_available_for_booking ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                      }`}
                    />
                    <span>{doctor.is_available_for_booking ? "Bookings Open" : "Currently Paused"}</span>
                  </span>
                </div>

                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight">
                  {doctor.full_name}
                </h2>
                <p className="text-sm text-emerald-700 font-bold flex items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{doctor.specialization} • Department of {doctor.department}</span>
                </p>
              </div>
            </div>

            {/* Fee Card */}
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-3xl p-5 text-left md:text-right shrink-0">
              <span className="text-[11px] uppercase font-bold text-slate-600">Initial Consultation</span>
              <div className="text-2xl sm:text-3xl font-black text-emerald-700 font-mono mt-0.5">
                ৳{doctor.consultation_fee_bdt.toLocaleString(undefined, { minimumFractionDigits: 0 })}
              </div>
              <p className="text-xs text-slate-600 mt-1 font-medium">
                Follow-up Fee: <strong className="text-emerald-800">৳{doctor.follow_up_fee_bdt.toLocaleString(undefined, { minimumFractionDigits: 0 })}</strong>
              </p>
            </div>
          </div>

          {/* Quick Metrics KPI Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-center">
              <div className="text-2xl font-black text-slate-900 font-mono">{doctor.total_completed_consultations}</div>
              <div className="text-xs text-slate-500 font-semibold uppercase mt-0.5">Completed Consultations</div>
            </div>
            <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4 text-center">
              <div className="text-2xl font-black text-emerald-700 font-mono">{doctor.total_active_appointments}</div>
              <div className="text-xs text-emerald-800 font-semibold uppercase mt-0.5">Active Queue / Appts</div>
            </div>
            <div className="bg-purple-50/60 border border-purple-200 rounded-2xl p-4 text-center">
              <div className="text-2xl font-black text-purple-700 font-mono">{doctor.assigned_inpatient_units_count}</div>
              <div className="text-xs text-purple-800 font-semibold uppercase mt-0.5">Inpatient Beds / ICU</div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-xs font-bold">
            <button
              onClick={() => setActiveTab("overview")}
              className={`px-4 py-2 rounded-xl transition ${
                activeTab === "overview"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              Credentials & Overview
            </button>
            <button
              onClick={() => setActiveTab("schedule")}
              className={`px-4 py-2 rounded-xl transition flex items-center gap-1.5 ${
                activeTab === "schedule"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <span>Weekly Visiting Schedule</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 font-mono">
                {doctor.weekly_schedules?.length || 0}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("appointments")}
              className={`px-4 py-2 rounded-xl transition flex items-center gap-1.5 ${
                activeTab === "appointments"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <span>Recent Consultations</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 font-mono">
                {doctor.recent_appointments?.length || 0}
              </span>
            </button>
          </div>

          {/* TAB 1: Overview */}
          {activeTab === "overview" && (
            <div className="space-y-6 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50/70 p-5 rounded-3xl border border-slate-200">
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase text-slate-500 tracking-wider">Clinical Qualifications</h4>
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-slate-500">Degrees:</span>
                    <span className="font-bold text-slate-900">{doctor.qualifications}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-slate-500">BMDC Reg No:</span>
                    <span className="font-mono font-bold text-slate-900">{doctor.bmdc_reg_no}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-slate-500">Experience:</span>
                    <span className="font-bold text-slate-900">{doctor.experience_years} Years of Specialist Practice</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase text-slate-500 tracking-wider">Chamber & Consultations</h4>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-rose-500 shrink-0" />
                    <span className="font-semibold text-slate-500">Chamber:</span>
                    <span className="font-bold text-slate-900">{doctor.room_number}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-slate-500">Visiting Days:</span>
                    <span className="font-bold text-slate-900">{doctor.available_days}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-slate-500">Visiting Hours:</span>
                    <span className="font-bold text-slate-900">{doctor.schedule_time}</span>
                  </div>
                </div>
              </div>

              {/* Bio & Clinical Background */}
              {doctor.bio && (
                <div className="p-5 bg-white border border-slate-200 rounded-3xl space-y-2">
                  <h4 className="text-xs font-bold uppercase text-slate-700 tracking-wider">Professional Bio</h4>
                  <p className="text-slate-600 leading-relaxed">{doctor.bio}</p>
                </div>
              )}

              {/* Contact Information */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-6">
                  {doctor.phone && (
                    <a href={`tel:${doctor.phone}`} className="flex items-center gap-2 text-emerald-700 font-semibold hover:underline">
                      <Phone className="w-4 h-4" />
                      <span>{doctor.phone}</span>
                    </a>
                  )}
                  {doctor.email && (
                    <a href={`mailto:${doctor.email}`} className="flex items-center gap-2 text-slate-700 font-medium hover:underline">
                      <Mail className="w-4 h-4" />
                      <span>{doctor.email}</span>
                    </a>
                  )}
                </div>
                <div className="text-slate-500">
                  Department: <strong className="text-slate-800">{doctor.department}</strong>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Weekly Schedule */}
          {activeTab === "schedule" && (
            <div className="space-y-4">
              {doctor.weekly_schedules && doctor.weekly_schedules.length > 0 ? (
                <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-100/90 border-b-2 border-slate-200 text-slate-800 font-bold uppercase tracking-wider text-xs">
                        <th className="py-3.5 px-4 whitespace-nowrap">Day of Week</th>
                        <th className="py-3.5 px-4 whitespace-nowrap">Shift Start</th>
                        <th className="py-3.5 px-4 whitespace-nowrap">Shift End</th>
                        <th className="py-3.5 px-4 whitespace-nowrap">Slot Duration</th>
                        <th className="py-3.5 px-4 whitespace-nowrap text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {doctor.weekly_schedules.map((s, idx) => (
                        <tr key={idx} className="interactive-row transition-colors duration-150">
                          <td className="py-3 px-4 font-bold text-slate-900">{s.day_name}</td>
                          <td className="py-3 px-4 font-mono text-slate-700">{s.shift_start}</td>
                          <td className="py-3 px-4 font-mono text-slate-700">{s.shift_end}</td>
                          <td className="py-3 px-4 text-slate-600">{s.slot_duration} minutes / patient</td>
                          <td className="py-3 px-4 text-right">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                s.is_active
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-slate-100 text-slate-600 border border-slate-200"
                              }`}
                            >
                              {s.is_active ? "Active" : "Off Duty"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-2xl border border-slate-200 text-xs">
                  Visiting hours: <strong>{doctor.schedule_time}</strong> on <strong>{doctor.available_days}</strong>.
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Recent Appointments */}
          {activeTab === "appointments" && (
            <div className="space-y-3">
              {doctor.recent_appointments && doctor.recent_appointments.length > 0 ? (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white text-xs">
                  {doctor.recent_appointments.map((a) => (
                    <div key={a.id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition">
                      <div className="space-y-1">
                        <div className="font-bold text-slate-900 flex items-center gap-2">
                          <span className="font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 text-[11px]">
                            {a.appointment_number}
                          </span>
                          <span>{a.patient_name}</span>
                          {a.patient_mrn && <span className="font-mono text-[11px] text-slate-500">({a.patient_mrn})</span>}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {a.date} at {a.start_time} • {a.reason}
                        </div>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {a.status}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-2xl border border-slate-200 text-xs">
                  No recent consultation appointments on record for this doctor.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
