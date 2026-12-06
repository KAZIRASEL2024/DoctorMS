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
  User,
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
  CreditCard,
  Banknote,
  Bed,
  FlaskConical,
  FileText,
  ExternalLink,
  Edit3,
  CalendarPlus,
  Loader2,
  Receipt,
  Droplet,
  Heart,
  ChevronRight,
  ArrowLeft,
} from "lucide-react";

interface PatientProfileData {
  id: string;
  user_id?: string;
  mrn: string;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  email?: string;
  avatar_url?: string | null;
  date_of_birth?: string;
  age: string;
  gender: string;
  blood_group: string;
  address: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  allergies?: string[];
  chronic_conditions?: string[];
  created_at?: string;
  active_unit?: {
    id: string;
    unit_code: string;
    unit_name: string;
    category: string;
    floor: string;
    daily_price: number;
    assigned_at?: string;
    notes?: string;
  } | null;
  recent_appointments?: Array<{
    id: string;
    appointment_number: string;
    date: string;
    start_time: string;
    status: string;
    doctor_name: string;
    type: string;
    reason: string;
  }>;
  lab_reports?: Array<{
    id: string;
    order_code: string;
    test_name: string;
    status: string;
    fee_bdt: number;
    created_at?: string;
    report_file_url?: string;
  }>;
  billing_summary?: {
    total_invoiced_bdt: number;
    total_paid_bdt: number;
    total_due_bdt: number;
    has_due: boolean;
    total_invoices: number;
  };
}

export default function PatientDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { currentRole } = useAuth();
  const { settings } = useBranding();
  const isAdminOrStaff =
    currentRole === "SUPER_ADMIN" ||
    currentRole === "CLINIC_ADMIN" ||
    currentRole === "ADMIN" ||
    currentRole === "RECEPTIONIST" ||
    currentRole === "ACCOUNTANT" ||
    currentRole === "DOCTOR";

  const patientId = params?.id ? String(params.id) : "";
  const [activeTab, setActiveTab] = useState<"overview" | "appointments" | "labs" | "billing">("overview");

  const { data: patient, isLoading, error } = useQuery<PatientProfileData>({
    queryKey: ["patient-full-profile", patientId],
    queryFn: () => apiClient<PatientProfileData>(`/admin/patients/${encodeURIComponent(patientId)}/full-profile`),
    enabled: !!patientId,
  });

  if (isLoading) {
    return (
      <div className="py-24 text-center space-y-3 bg-white rounded-3xl border border-slate-200">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-sm font-semibold text-slate-600">Loading complete clinical EMR & billing ledger...</p>
      </div>
    );
  }

  if (error || !patient) {
    return (
      <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 max-w-lg mx-auto my-12 space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900">Patient Record Not Found</h2>
        <p className="text-xs text-slate-500">
          The requested patient could not be located in the hospital EMR system.
        </p>
        <Link
          href="/dashboard/patients"
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Patients Directory</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Top Breadcrumb & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BackButton fallbackHref="/dashboard/patients" />
          <div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Link href="/dashboard" className="hover:underline">Dashboard</Link>
              <ChevronRight className="w-3 h-3 text-slate-400" />
              <Link href="/dashboard/patients" className="hover:underline">Patients Directory</Link>
              <ChevronRight className="w-3 h-3 text-slate-400" />
              <span className="font-semibold text-slate-800">{patient.full_name}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-0.5">
              Electronic Medical Record (EMR)
            </h1>
          </div>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href={`/dashboard/appointments/book?patient_id=${patient.id}&mrn=${encodeURIComponent(patient.mrn || "")}`}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Book Visit</span>
          </Link>
          <Link
            href="/lab-facilities"
            className="px-3.5 py-2 bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs transition"
          >
            <FlaskConical className="w-4 h-4 text-teal-600" />
            <span>Order Lab Test</span>
          </Link>
          <Link
            href={`/dashboard/accounts?search=${encodeURIComponent(patient.mrn)}`}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition"
          >
            <Receipt className="w-4 h-4 text-slate-600" />
            <span>Invoices & Receipts</span>
          </Link>
        </div>
      </div>

      {/* Main Patient Header Card */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Branded Hospital Header */}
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
                {settings?.emergency_hotline ? `Hotline: ${settings.emergency_hotline}` : (settings?.tagline || "Clinical EMR & Patient Care Center")}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] font-black uppercase text-white tracking-wider">
            <ShieldCheck className="w-4 h-4 text-emerald-300" />
            CONFIDENTIAL MEDICAL RECORD
          </span>
        </div>

        {/* Patient Profile Content */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-slate-100">
            <div className="flex items-center gap-5">
              {patient.avatar_url ? (
                <img
                  src={resolveImageUrl(patient.avatar_url)}
                  alt={patient.full_name}
                  className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover border-2 border-slate-100 shadow-md shrink-0 bg-slate-100"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              ) : (
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-gradient-to-br from-emerald-600 to-teal-800 text-white p-1 shadow-md border-2 border-slate-100 flex items-center justify-center font-black text-3xl sm:text-4xl shrink-0">
                  {patient.first_name[0] || "P"}{patient.last_name[0] || ""}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 px-3 py-0.5 rounded-lg border border-emerald-200">
                    {patient.mrn}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    {patient.age} • {patient.gender}
                  </span>
                  {patient.blood_group && patient.blood_group !== "UNKNOWN" && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
                      <Droplet className="w-3.5 h-3.5 text-rose-500" />
                      <span>{patient.blood_group}</span>
                    </span>
                  )}
                </div>

                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight">
                  {patient.full_name}
                </h2>
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{patient.address}</span>
                </p>
              </div>
            </div>

            {/* Inpatient Bed or Dues Indicator */}
            {patient.active_unit ? (
              <div className="p-4 bg-purple-50 border border-purple-200 rounded-3xl text-left md:text-right shrink-0">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-200 text-purple-900 uppercase">
                  Admitted Inpatient
                </span>
                <div className="font-black text-purple-950 text-base sm:text-lg mt-1">
                  {patient.active_unit.unit_name} ({patient.active_unit.unit_code})
                </div>
                <div className="text-xs text-purple-700 mt-0.5">
                  Floor {patient.active_unit.floor} • ৳{patient.active_unit.daily_price}/day
                </div>
              </div>
            ) : (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-3xl text-left md:text-right shrink-0">
                <span className="text-[10px] uppercase font-bold text-slate-500">Billing Ledger Dues</span>
                <div
                  className={`text-2xl sm:text-3xl font-black font-mono mt-0.5 ${
                    patient.billing_summary?.has_due ? "text-rose-600" : "text-emerald-700"
                  }`}
                >
                  ৳{patient.billing_summary?.total_due_bdt.toLocaleString(undefined, { minimumFractionDigits: 0 }) || "0"}
                  <span className="text-xs font-sans font-normal text-slate-500 ml-1">
                    {patient.billing_summary?.has_due ? "Due" : "Cleared"}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Settled: <strong>৳{patient.billing_summary?.total_paid_bdt.toLocaleString(undefined, { minimumFractionDigits: 0 }) || "0"}</strong>
                </div>
              </div>
            )}
          </div>

          {/* Quick Metrics KPI Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-center">
              <div className="text-2xl font-black text-slate-900 font-mono">{patient.recent_appointments?.length || 0}</div>
              <div className="text-xs text-slate-500 font-semibold uppercase mt-0.5">Recorded Appointments</div>
            </div>
            <div className="bg-teal-50/60 border border-teal-200 rounded-2xl p-4 text-center">
              <div className="text-2xl font-black text-teal-700 font-mono">{patient.lab_reports?.length || 0}</div>
              <div className="text-xs text-teal-800 font-semibold uppercase mt-0.5">Diagnostic Lab Tests</div>
            </div>
            <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4 text-center">
              <div className="text-2xl font-black text-emerald-700 font-mono">{patient.billing_summary?.total_invoices || 0}</div>
              <div className="text-xs text-emerald-800 font-semibold uppercase mt-0.5">Total Invoices & Receipts</div>
            </div>
          </div>

          {/* Tab Navigation */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-xs font-bold">
            <button
              onClick={() => setActiveTab("overview")}
              className={`px-4 py-2 rounded-xl transition ${
                activeTab === "overview"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              Demographics & Vitals
            </button>
            <button
              onClick={() => setActiveTab("appointments")}
              className={`px-4 py-2 rounded-xl transition flex items-center gap-1.5 ${
                activeTab === "appointments"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <span>Consultations</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 font-mono">
                {patient.recent_appointments?.length || 0}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("labs")}
              className={`px-4 py-2 rounded-xl transition flex items-center gap-1.5 ${
                activeTab === "labs"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <span>Diagnostic Labs</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 font-mono">
                {patient.lab_reports?.length || 0}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("billing")}
              className={`px-4 py-2 rounded-xl transition flex items-center gap-1.5 ${
                activeTab === "billing"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <span>Billing Ledger</span>
            </button>
          </div>

          {/* TAB 1: Demographics & Vitals */}
          {activeTab === "overview" && (
            <div className="space-y-6 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50/70 p-5 rounded-3xl border border-slate-200">
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase text-slate-500 tracking-wider">Patient Contact</h4>
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-slate-500">Phone:</span>
                    <a href={`tel:${patient.phone}`} className="font-bold text-slate-900 hover:underline">
                      {patient.phone}
                    </a>
                  </div>
                  {patient.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="font-semibold text-slate-500">Email:</span>
                      <a href={`mailto:${patient.email}`} className="font-medium text-slate-800 hover:underline">
                        {patient.email}
                      </a>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-slate-500">Date of Birth:</span>
                    <span className="font-medium text-slate-800">{patient.date_of_birth || "N/A"}</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase text-slate-500 tracking-wider">Emergency & Registration</h4>
                  {patient.emergency_contact_name && (
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                      <span className="font-semibold text-slate-500">Emergency Contact:</span>
                      <span className="font-bold text-slate-900">
                        {patient.emergency_contact_name} {patient.emergency_contact_phone && `(${patient.emergency_contact_phone})`}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-slate-500">Registered:</span>
                    <span className="text-slate-700">
                      {patient.created_at ? new Date(patient.created_at).toLocaleDateString() : "Active Record"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Allergies & Chronic Conditions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-rose-50/60 border border-rose-200 rounded-2xl space-y-2">
                  <h4 className="text-xs font-bold uppercase text-rose-800 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-rose-600" />
                    <span>Reported Allergies</span>
                  </h4>
                  {patient.allergies && patient.allergies.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {patient.allergies.map((alg, i) => (
                        <span
                          key={i}
                          className="px-2.5 py-1 rounded-full text-xs font-bold bg-white text-rose-800 border border-rose-200 shadow-2xs"
                        >
                          {alg}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 italic">No drug or food allergies on record.</p>
                  )}
                </div>

                <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-2xl space-y-2">
                  <h4 className="text-xs font-bold uppercase text-amber-800 flex items-center gap-1.5">
                    <Heart className="w-4 h-4 text-amber-600" />
                    <span>Chronic Medical Conditions</span>
                  </h4>
                  {patient.chronic_conditions && patient.chronic_conditions.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {patient.chronic_conditions.map((c, i) => (
                        <span
                          key={i}
                          className="px-2.5 py-1 rounded-full text-xs font-bold bg-white text-amber-800 border border-amber-200 shadow-2xs"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 italic">No chronic medical conditions reported.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Appointments */}
          {activeTab === "appointments" && (
            <div className="space-y-3">
              {patient.recent_appointments && patient.recent_appointments.length > 0 ? (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white text-xs">
                  {patient.recent_appointments.map((a) => (
                    <div key={a.id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded text-[11px] border border-slate-200">
                            {a.appointment_number}
                          </span>
                          <span className="font-bold text-slate-900">{a.doctor_name}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {a.type}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span>{a.date} at {a.start_time}</span>
                          <span>• Reason: {a.reason}</span>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {a.status}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-2xl border border-slate-200 text-xs">
                  No consultation appointments on record for this patient.
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Diagnostic Labs */}
          {activeTab === "labs" && (
            <div className="space-y-3">
              {patient.lab_reports && patient.lab_reports.length > 0 ? (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white text-xs">
                  {patient.lab_reports.map((lr) => (
                    <div key={lr.id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition">
                      <div>
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <FlaskConical className="w-4 h-4 text-teal-600" />
                          <span>{lr.test_name}</span>
                          <span className="font-mono text-[11px] text-slate-500">({lr.order_code})</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Status: <strong className="text-slate-800">{lr.status}</strong> • Diagnostic Fee: ৳{lr.fee_bdt}
                        </div>
                      </div>

                      {lr.report_file_url ? (
                        <a
                          href={lr.report_file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                        >
                          <FileText className="w-3.5 h-3.5 text-teal-700" />
                          <span>View Official Report</span>
                        </a>
                      ) : (
                        <span className="text-[11px] text-slate-400 font-semibold italic">Awaiting Results</span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-2xl border border-slate-200 text-xs">
                  No diagnostic laboratory tests recorded for this patient.
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Billing Ledger */}
          {activeTab === "billing" && (
            <div className="space-y-6 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-center">
                  <div className="text-[11px] text-slate-500 uppercase font-semibold">Total Invoiced</div>
                  <div className="text-2xl font-black font-mono text-slate-900 mt-1">
                    ৳{patient.billing_summary?.total_invoiced_bdt.toLocaleString(undefined, { minimumFractionDigits: 0 }) || "0"}
                  </div>
                </div>
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-center">
                  <div className="text-[11px] text-emerald-800 uppercase font-semibold">Total Paid & Settled</div>
                  <div className="text-2xl font-black font-mono text-emerald-700 mt-1">
                    ৳{patient.billing_summary?.total_paid_bdt.toLocaleString(undefined, { minimumFractionDigits: 0 }) || "0"}
                  </div>
                </div>
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-center">
                  <div className="text-[11px] text-rose-800 uppercase font-semibold">Outstanding Dues</div>
                  <div className="text-2xl font-black font-mono text-rose-700 mt-1">
                    ৳{patient.billing_summary?.total_due_bdt.toLocaleString(undefined, { minimumFractionDigits: 0 }) || "0"}
                  </div>
                </div>
              </div>

              <div className="p-5 bg-white border border-slate-200 rounded-3xl flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">Patient Billing History</h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    View itemized breakdown, cashier proof vouchers, and SSLCommerz payment receipts.
                  </p>
                </div>
                <Link
                  href={`/dashboard/accounts?search=${encodeURIComponent(patient.mrn)}`}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>Open Accounts Desk</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
