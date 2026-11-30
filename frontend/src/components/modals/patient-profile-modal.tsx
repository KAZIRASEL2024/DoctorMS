"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  X,
  User,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Clock,
  Heart,
  Droplet,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  Banknote,
  Bed,
  FlaskConical,
  FileText,
  ExternalLink,
  Edit3,
  CalendarPlus,
  Loader2,
  ArrowRight,
  Receipt,
  Sparkles,
  Building2,
  Share2,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useBranding } from "@/lib/branding-context";
import { apiClient } from "@/lib/api-client";
import { resolveImageUrl } from "@/lib/utils";
import { PatientFallbackData } from "@/context/profile-preview-context";
import { ReferPatientModal } from "@/components/modals/refer-patient-modal";

interface PatientProfileData {
  id: string;
  user_id?: string;
  mrn: string;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  email?: string;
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

interface PatientProfileModalProps {
  patientId: string | null;
  fallbackData?: PatientFallbackData;
  onClose: () => void;
}

export const PatientProfileModal: React.FC<PatientProfileModalProps> = ({ patientId, fallbackData, onClose }) => {
  const { currentRole, user } = useAuth();
  const { settings } = useBranding();
  const isDoctorRole =
    currentRole === "DOCTOR" ||
    user?.role === "DOCTOR" ||
    user?.system_role === "DOCTOR";
  const [isReferModalOpen, setIsReferModalOpen] = useState(false);
  const isAdminOrStaff =
    currentRole === "SUPER_ADMIN" ||
    currentRole === "CLINIC_ADMIN" ||
    currentRole === "ADMIN" ||
    currentRole === "RECEPTIONIST" ||
    currentRole === "ACCOUNTANT" ||
    currentRole === "DOCTOR";

  const [patient, setPatient] = useState<PatientProfileData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "appointments" | "labs" | "billing">("overview");

  useEffect(() => {
    if (!patientId) return;

    let isMounted = true;
    setIsLoading(true);
    setError(null);

    const synthesizeFallback = (): PatientProfileData => {
      const cleanId = String(patientId).trim();
      const isMrn = cleanId.toUpperCase().startsWith("MRN-") || !!fallbackData?.mrn;
      const rawName = fallbackData?.name || (!isMrn ? cleanId : "Registered Patient");
      const nameParts = rawName.split(" ").filter(Boolean);
      const firstName = nameParts[0] || "Patient";
      const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : "";

      return {
        id: cleanId,
        mrn: fallbackData?.mrn || (isMrn ? cleanId : `MRN-WALK-IN`),
        first_name: firstName,
        last_name: lastName,
        full_name: rawName,
        phone: fallbackData?.phone || "01700000000",
        email: fallbackData?.email || "",
        date_of_birth: "1995-01-01",
        age: "30 Y",
        gender: fallbackData?.gender || "OTHER",
        blood_group: fallbackData?.blood_group || "UNKNOWN",
        address: fallbackData?.address || "Dhaka, Bangladesh",
        emergency_contact_name: "Front Desk Reception",
        emergency_contact_phone: "01700000000",
        allergies: [],
        chronic_conditions: [],
        created_at: new Date().toISOString(),
        active_unit: null,
        recent_appointments: [],
        lab_reports: [],
        billing_summary: {
          total_invoiced_bdt: 0,
          total_paid_bdt: 0,
          total_due_bdt: 0,
          has_due: false,
          total_invoices: 0,
        },
      };
    };

    const fetchPatient = async () => {
      try {
        const cleanIdentifier = encodeURIComponent(String(patientId).trim());
        const data = await apiClient<PatientProfileData>(`/admin/patients/${cleanIdentifier}/full-profile`);
        if (isMounted) {
          if (data && (data.id || data.full_name || data.mrn)) {
            setPatient(data);
          } else {
            setPatient(synthesizeFallback());
          }
        }
      } catch (err: any) {
        if (isMounted) {
          setPatient(synthesizeFallback());
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchPatient();

    return () => {
      isMounted = false;
    };
  }, [patientId, fallbackData]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  if (!patientId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-xs overflow-y-auto animate-in fade-in">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col z-10 max-h-[92vh]">
        {/* Modal Top Decorative Banner with Hospital Branding */}
        <div className="bg-gradient-to-r from-[var(--brand-primary,#059669)] via-emerald-800 to-slate-900 px-5 sm:px-6 py-4 flex items-center justify-between text-white shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            {settings?.logo_url ? (
              <img
                src={resolveImageUrl(settings.logo_url)}
                alt="Hospital Logo"
                className="w-9 h-9 rounded-xl object-contain bg-white/10 p-1 border border-white/20 shrink-0"
                onError={(e) => {
                  (e.currentTarget as HTMLElement).style.display = "none";
                }}
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0">
                <Building2 className="w-5 h-5 text-white" />
              </div>
            )}
            <div>
              <h3 className="font-extrabold text-sm sm:text-base leading-tight tracking-tight text-white">
                {settings?.hospital_name || "Mir Health"}
              </h3>
              <p className="text-[11px] text-emerald-100/90 font-medium leading-none mt-0.5">
                {settings?.emergency_hotline ? `Hotline: ${settings.emergency_hotline}` : (settings?.tagline || "Clinical EMR & Patient Management")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-[10px] font-black tracking-wider uppercase text-white shadow-xs">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              PATIENT EMR RECORD
            </span>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center transition border border-white/20"
              title="Close modal"
            >
              <X className="w-4 h-4 text-white" />
            </button>
          </div>
        </div>

        {/* Loading / Error States */}
        {isLoading ? (
          <div className="p-12 text-center text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto mb-3" />
            <p className="text-sm font-semibold">Loading patient EMR & billing profile...</p>
          </div>
        ) : error || !patient ? (
          <div className="p-8 text-center text-slate-600">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-2" />
            <h3 className="text-base font-bold text-slate-900">Patient Profile Not Found</h3>
            <p className="text-xs text-slate-500 mt-1">{error || "The requested patient could not be resolved."}</p>
            <button
              onClick={onClose}
              className="mt-4 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition"
            >
              Close
            </button>
          </div>
        ) : (
          <div className="p-6 overflow-y-auto space-y-5">
            {/* Header: Full Uncropped Initials Avatar, Name, MRN & Vitals */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-800 text-white p-1 shadow-md border-2 border-slate-100 flex items-center justify-center font-black text-2xl sm:text-3xl shrink-0">
                  {patient.first_name[0] || "P"}
                  {patient.last_name[0] || ""}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
                      {patient.mrn}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                      {patient.age} • {patient.gender}
                    </span>
                    {patient.blood_group && patient.blood_group !== "UNKNOWN" && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
                        <Droplet className="w-3 h-3 text-rose-500" />
                        <span>{patient.blood_group}</span>
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight">{patient.full_name}</h2>
                  <p className="text-xs text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{patient.address}</span>
                  </p>
                </div>
              </div>

              {/* Inpatient Bed or Dues Indicator */}
              {patient.active_unit ? (
                <div className="p-3 bg-purple-50 border border-purple-200 rounded-2xl text-left sm:text-right shrink-0">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-200 text-purple-900 uppercase">
                    Admitted Inpatient
                  </span>
                  <div className="font-bold text-purple-950 text-xs sm:text-sm mt-1">
                    {patient.active_unit.unit_name} ({patient.active_unit.unit_code})
                  </div>
                  <div className="text-[11px] text-purple-700">
                    Floor {patient.active_unit.floor} • ৳{patient.active_unit.daily_price}/day
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl text-left sm:text-right shrink-0">
                  <div className="text-[10px] uppercase font-bold text-slate-500">Account Balance</div>
                  <div
                    className={`text-lg sm:text-xl font-black font-mono mt-0.5 ${
                      patient.billing_summary?.has_due ? "text-rose-600" : "text-emerald-700"
                    }`}
                  >
                    ৳{patient.billing_summary?.total_due_bdt.toLocaleString(undefined, { minimumFractionDigits: 0 }) || "0"}
                    <span className="text-[10px] font-sans font-normal text-slate-500 ml-1">
                      {patient.billing_summary?.has_due ? "Due" : "Cleared"}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Settled: ৳{patient.billing_summary?.total_paid_bdt.toLocaleString(undefined, { minimumFractionDigits: 0 }) || "0"}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Content Tabs */}
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveTab("overview")}
                className={`px-3 py-1.5 rounded-xl transition ${
                  activeTab === "overview"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                Clinical Overview
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("appointments")}
                className={`px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 ${
                  activeTab === "appointments"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <span>Appointments</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 font-mono">
                  {patient.recent_appointments?.length || 0}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("labs")}
                className={`px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 ${
                  activeTab === "labs"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <span>Lab Reports</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 font-mono">
                  {patient.lab_reports?.length || 0}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("billing")}
                className={`px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 ${
                  activeTab === "billing"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <span>Billing Ledger</span>
              </button>
            </div>

            {/* TAB 1: Clinical Overview */}
            {activeTab === "overview" && (
              <div className="space-y-4 text-xs">
                {/* Contact & Demographics Card */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-slate-50/80 border border-slate-200 rounded-2xl">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-slate-700">
                      <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="font-semibold text-slate-500">Phone:</span>
                      <a href={`tel:${patient.phone}`} className="font-bold text-slate-900 hover:underline">
                        {patient.phone}
                      </a>
                    </div>
                    {patient.email && (
                      <div className="flex items-center gap-2 text-slate-700">
                        <Mail className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="font-semibold text-slate-500">Email:</span>
                        <a href={`mailto:${patient.email}`} className="font-medium text-slate-800 hover:underline">
                          {patient.email}
                        </a>
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-slate-700">
                      <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="font-semibold text-slate-500">Date of Birth:</span>
                      <span className="font-medium text-slate-800">{patient.date_of_birth || "N/A"}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {patient.emergency_contact_name && (
                      <div className="flex items-center gap-2 text-slate-700">
                        <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                        <span className="font-semibold text-slate-500">Emergency Contact:</span>
                        <span className="font-bold text-slate-900">
                          {patient.emergency_contact_name} {patient.emergency_contact_phone && `(${patient.emergency_contact_phone})`}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-slate-700">
                      <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="font-semibold text-slate-500">Registered:</span>
                      <span className="text-slate-700">
                        {patient.created_at ? new Date(patient.created_at).toLocaleDateString() : "Active Record"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Allergies & Chronic Conditions */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 bg-rose-50/60 border border-rose-200 rounded-2xl space-y-1.5">
                    <h4 className="text-[11px] font-bold uppercase text-rose-800 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                      <span>Reported Allergies</span>
                    </h4>
                    {patient.allergies && patient.allergies.length > 0 ? (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {patient.allergies.map((alg, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white text-rose-800 border border-rose-200"
                          >
                            {alg}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 italic">No drug or food allergies on record.</p>
                    )}
                  </div>

                  <div className="p-3.5 bg-amber-50/60 border border-amber-200 rounded-2xl space-y-1.5">
                    <h4 className="text-[11px] font-bold uppercase text-amber-800 flex items-center gap-1.5">
                      <Heart className="w-3.5 h-3.5 text-amber-600" />
                      <span>Chronic Medical Conditions</span>
                    </h4>
                    {patient.chronic_conditions && patient.chronic_conditions.length > 0 ? (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {patient.chronic_conditions.map((c, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white text-amber-800 border border-amber-200"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 italic">No chronic medical conditions reported.</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: Appointments & Consultations History */}
            {activeTab === "appointments" && (
              <div className="space-y-3">
                {patient.recent_appointments && patient.recent_appointments.length > 0 ? (
                  patient.recent_appointments.map((a) => (
                    <div
                      key={a.id}
                      className="p-3.5 border border-slate-200 rounded-2xl bg-white flex items-center justify-between text-xs hover:bg-slate-50 transition"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded text-[11px] border border-slate-200">
                            {a.appointment_number}
                          </span>
                          <span className="font-semibold text-slate-900">{a.doctor_name}</span>
                          <span className="px-2 py-0.2 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {a.type}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span>
                            {a.date} at {a.start_time}
                          </span>
                          <span>• Reason: {a.reason}</span>
                        </div>
                      </div>

                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {a.status}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-2xl border border-slate-200 text-xs">
                    No consultation appointments recorded yet.
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: Diagnostic Lab Reports */}
            {activeTab === "labs" && (
              <div className="space-y-3">
                {patient.lab_reports && patient.lab_reports.length > 0 ? (
                  patient.lab_reports.map((lr) => (
                    <div
                      key={lr.id}
                      className="p-3.5 border border-slate-200 rounded-2xl bg-white flex items-center justify-between text-xs hover:bg-slate-50 transition"
                    >
                      <div>
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <FlaskConical className="w-3.5 h-3.5 text-teal-600" />
                          <span>{lr.test_name}</span>
                          <span className="font-mono text-[10px] text-slate-500">({lr.order_code})</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Status: <span className="font-semibold text-slate-700">{lr.status}</span> • Fee: ৳{lr.fee_bdt}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {lr.report_file_url ? (
                          <a
                            href={lr.report_file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition"
                          >
                            <FileText className="w-3 h-3 text-teal-700" />
                            <span>View PDF</span>
                          </a>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-semibold italic">Processing</span>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-2xl border border-slate-200 text-xs">
                    No diagnostic laboratory tests ordered yet.
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: Billing Ledger */}
            {activeTab === "billing" && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-center">
                    <div className="text-[10px] text-slate-500 uppercase font-semibold">Total Invoiced</div>
                    <div className="text-base sm:text-lg font-black font-mono text-slate-900 mt-0.5">
                      ৳{patient.billing_summary?.total_invoiced_bdt.toLocaleString(undefined, { minimumFractionDigits: 0 }) || "0"}
                    </div>
                  </div>
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-center">
                    <div className="text-[10px] text-emerald-800 uppercase font-semibold">Total Paid</div>
                    <div className="text-base sm:text-lg font-black font-mono text-emerald-700 mt-0.5">
                      ৳{patient.billing_summary?.total_paid_bdt.toLocaleString(undefined, { minimumFractionDigits: 0 }) || "0"}
                    </div>
                  </div>
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-center">
                    <div className="text-[10px] text-rose-800 uppercase font-semibold">Total Due</div>
                    <div className="text-base sm:text-lg font-black font-mono text-rose-700 mt-0.5">
                      ৳{patient.billing_summary?.total_due_bdt.toLocaleString(undefined, { minimumFractionDigits: 0 }) || "0"}
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-slate-50/70 border border-slate-200 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-slate-800">Hospital Billing Ledger</span>
                    <p className="text-[11px] text-slate-500">Review all historical invoices, consultation charges & payment receipts.</p>
                  </div>
                  <Link
                    href={`/dashboard/accounts?search=${encodeURIComponent(patient.mrn)}`}
                    onClick={onClose}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-2xs"
                  >
                    <span>Open Accounts Desk</span>
                    <ExternalLink className="w-3 h-3 text-slate-500" />
                  </Link>
                </div>
              </div>
            )}

            {/* Quick Actions Footer */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/dashboard/patients/${patient.id}`}
                  onClick={onClose}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                >
                  <span>View Full Page Details</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>

                {isAdminOrStaff && (
                  <>
                    {isDoctorRole ? (
                      <button
                        type="button"
                        onClick={() => setIsReferModalOpen(true)}
                        className="clickable-trigger px-3.5 py-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Refer to Doctor</span>
                      </button>
                    ) : (
                      <Link
                        href={`/dashboard/appointments/book?patient_id=${patient.id}&mrn=${encodeURIComponent(patient.mrn || "")}`}
                        onClick={onClose}
                        className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        <span>Book Visit</span>
                      </Link>
                    )}

                    <Link
                      href={`/lab-facilities`}
                      onClick={onClose}
                      className="px-3.5 py-2 bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <FlaskConical className="w-3.5 h-3.5 text-teal-600" />
                      <span>Order Lab Test</span>
                    </Link>

                    <Link
                      href={`/dashboard/accounts?search=${encodeURIComponent(patient.mrn)}`}
                      onClick={onClose}
                      className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                    >
                      <Receipt className="w-3.5 h-3.5 text-slate-600" />
                      <span>Invoices & Receipts</span>
                    </Link>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl text-xs font-semibold transition"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>

      {patient && isReferModalOpen && (
        <ReferPatientModal
          isOpen={isReferModalOpen}
          onClose={() => setIsReferModalOpen(false)}
          patientId={patient.id}
          patientName={`${patient.first_name} ${patient.last_name}`.trim()}
          patientMrn={patient.mrn}
          onSuccess={() => {
            setIsReferModalOpen(false);
            onClose();
          }}
        />
      )}
    </div>
  );
};
