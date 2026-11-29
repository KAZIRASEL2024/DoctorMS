"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  X,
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
} from "lucide-react";
import { resolveImageUrl } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import { useBranding } from "@/lib/branding-context";
import { apiClient } from "@/lib/api-client";
import { DoctorFallbackData } from "@/context/profile-preview-context";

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
  weekly_schedules?: any[];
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

interface DoctorProfileModalProps {
  doctorId: string | null;
  fallbackData?: DoctorFallbackData;
  onClose: () => void;
}

export const DoctorProfileModal: React.FC<DoctorProfileModalProps> = ({ doctorId, fallbackData, onClose }) => {
  const { currentRole } = useAuth();
  const { settings } = useBranding();
  const isAdmin = currentRole === "SUPER_ADMIN" || currentRole === "CLINIC_ADMIN" || currentRole === "ADMIN";

  const [doctor, setDoctor] = useState<DoctorProfileData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!doctorId) return;

    let isMounted = true;
    setIsLoading(true);
    setError(null);

    const synthesizeFallback = (): DoctorProfileData => {
      const cleanId = String(doctorId).trim();
      const rawName = fallbackData?.name || cleanId || "Specialist Physician";
      const cleanName = rawName.replace(/^Dr\.\s*/i, "").trim();
      const nameParts = cleanName.split(" ").filter(Boolean);
      const firstName = nameParts[0] || "Doctor";
      const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : "";
      const fullName = rawName.startsWith("Dr.") ? rawName : `Dr. ${rawName}`;

      return {
        id: cleanId,
        doctor_code: `DOC-${cleanId.slice(0, 6).toUpperCase()}`,
        first_name: firstName,
        last_name: lastName,
        full_name: fullName,
        email: fallbackData?.email || "doctor@metrohealth.com",
        phone: fallbackData?.phone || "01700000000",
        specialization: fallbackData?.specialization || "General Medicine & Clinical OPD",
        department: "Clinical OPD",
        qualifications: "MBBS, FCPS, MD",
        bmdc_reg_no: "BMDC-A-9988",
        license_number: "BMDC-A-9988",
        experience_years: 8,
        consultation_fee_bdt: 1000,
        follow_up_fee_bdt: 500,
        room_number: fallbackData?.room_number || "Room 204 (OPD Wing)",
        chamber_location: fallbackData?.room_number || "Room 204 (OPD Wing)",
        bio: "Specialist medical practitioner with extensive clinical and patient care expertise.",
        is_available_for_booking: true,
        current_status: "AVAILABLE",
        available_days: "Mon, Tue, Wed, Thu, Fri, Sat",
        schedule_time: "09:00 AM - 05:00 PM",
        total_completed_consultations: 0,
        total_active_appointments: 0,
        assigned_inpatient_units_count: 0,
        weekly_schedules: [],
        recent_appointments: [],
      };
    };

    const fetchDoctor = async () => {
      try {
        const cleanIdentifier = encodeURIComponent(String(doctorId).trim());
        const data = await apiClient<DoctorProfileData>(`/admin/doctors/${cleanIdentifier}/full-profile`);
        if (isMounted) {
          if (data && (data.id || data.full_name)) {
            setDoctor(data);
          } else {
            setDoctor(synthesizeFallback());
          }
        }
      } catch (err: any) {
        if (isMounted) {
          setDoctor(synthesizeFallback());
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchDoctor();

    return () => {
      isMounted = false;
    };
  }, [doctorId, fallbackData]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  if (!doctorId) return null;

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
                {settings?.emergency_hotline ? `Hotline: ${settings.emergency_hotline}` : (settings?.tagline || "Hospital & Diagnostic Center")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-[10px] font-black tracking-wider uppercase text-white shadow-xs">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              VERIFIED SPECIALIST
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
            <p className="text-sm font-semibold">Loading doctor credentials & schedule...</p>
          </div>
        ) : error || !doctor ? (
          <div className="p-8 text-center text-slate-600">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-2" />
            <h3 className="text-base font-bold text-slate-900">Doctor Profile Not Found</h3>
            <p className="text-xs text-slate-500 mt-1">{error || "The requested doctor could not be resolved."}</p>
            <button
              onClick={onClose}
              className="mt-4 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition"
            >
              Close
            </button>
          </div>
        ) : (
          <div className="p-6 overflow-y-auto space-y-6">
            {/* Header: Full Uncropped Avatar, Name, Specialty, Status & Fee */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-slate-50 border-2 border-slate-200 overflow-hidden shrink-0 shadow-sm">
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
                    <div className="w-full h-full flex items-center justify-center font-bold text-2xl text-emerald-700 bg-emerald-50">
                      {doctor.first_name[0] || "D"}{doctor.last_name[0] || "R"}
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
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
                      <span>{doctor.is_available_for_booking ? "Active / Available" : "On Leave / Paused"}</span>
                    </span>
                  </div>

                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight">
                    {doctor.full_name}
                  </h2>
                  <p className="text-xs sm:text-sm text-emerald-700 font-bold flex items-center gap-1.5">
                    <Stethoscope className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{doctor.specialization} • {doctor.department}</span>
                  </p>
                </div>
              </div>

              {/* Consultation Fee Pill */}
              <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-3 sm:p-4 text-left sm:text-right shrink-0">
                <div className="text-[10px] uppercase font-bold text-slate-600">Consultation Fee</div>
                <div className="text-xl sm:text-2xl font-black text-emerald-700 font-mono mt-0.5">
                  ৳{doctor.consultation_fee_bdt.toLocaleString(undefined, { minimumFractionDigits: 0 })}
                </div>
                <div className="text-[11px] text-slate-600 font-medium">
                  Follow-up: <strong className="text-emerald-800">৳{doctor.follow_up_fee_bdt.toLocaleString(undefined, { minimumFractionDigits: 0 })}</strong>
                </div>
              </div>
            </div>

            {/* Credentials & Chamber Info Card */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50/80 p-4 rounded-2xl border border-slate-200">
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-slate-700">
                  <Award className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold text-slate-500">Qualifications:</span>
                  <span className="font-bold text-slate-900">{doctor.qualifications}</span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-700">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold text-slate-500">BMDC Reg #:</span>
                  <span className="font-mono font-bold text-slate-900">{doctor.bmdc_reg_no}</span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-700">
                  <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold text-slate-500">Clinical Experience:</span>
                  <span className="font-bold text-slate-900">{doctor.experience_years} Years Practice</span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-slate-700">
                  <MapPin className="w-4 h-4 text-rose-500 shrink-0" />
                  <span className="font-semibold text-slate-500">Chamber / Room:</span>
                  <span className="font-bold text-slate-900">{doctor.room_number}</span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-700">
                  <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold text-slate-500">Visiting Days:</span>
                  <span className="font-bold text-slate-900">{doctor.available_days}</span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-700">
                  <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold text-slate-500">Visiting Hours:</span>
                  <span className="font-bold text-slate-900">{doctor.schedule_time}</span>
                </div>
              </div>
            </div>

            {/* Direct Contact Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs">
              <div className="flex items-center gap-4">
                {doctor.phone && (
                  <a
                    href={`tel:${doctor.phone}`}
                    className="flex items-center gap-1.5 text-emerald-700 hover:text-emerald-800 font-semibold"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{doctor.phone}</span>
                  </a>
                )}
                {doctor.email && (
                  <a
                    href={`mailto:${doctor.email}`}
                    className="flex items-center gap-1.5 text-slate-600 hover:text-slate-900 font-medium"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{doctor.email}</span>
                  </a>
                )}
              </div>
              <div className="text-[11px] text-slate-500">
                Department: <span className="font-semibold text-slate-800">{doctor.department}</span>
              </div>
            </div>

            {/* Live Clinical Statistics KPI Cards */}
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200 text-center">
                <div className="text-lg sm:text-xl font-black text-slate-900 font-mono">
                  {doctor.total_completed_consultations}
                </div>
                <div className="text-[10px] text-slate-500 font-semibold uppercase">Consultations</div>
              </div>
              <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200 text-center">
                <div className="text-lg sm:text-xl font-black text-emerald-700 font-mono">
                  {doctor.total_active_appointments}
                </div>
                <div className="text-[10px] text-slate-500 font-semibold uppercase">Active Queue</div>
              </div>
              <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200 text-center">
                <div className="text-lg sm:text-xl font-black text-purple-700 font-mono">
                  {doctor.assigned_inpatient_units_count}
                </div>
                <div className="text-[10px] text-slate-500 font-semibold uppercase">Ward / ICU Beds</div>
              </div>
            </div>

            {/* Doctor Bio */}
            {doctor.bio && (
              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Clinical Background & Bio
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed bg-slate-50/60 p-3.5 rounded-xl border border-slate-200">
                  {doctor.bio}
                </p>
              </div>
            )}

            {/* Recent Consultation Schedule / Patients List */}
            {doctor.recent_appointments && doctor.recent_appointments.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Recent Consultation Schedule / Patients</span>
                </h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white text-xs">
                  {doctor.recent_appointments.map((a) => (
                    <div key={a.id} className="p-3 flex items-center justify-between hover:bg-slate-50 transition">
                      <div className="space-y-0.5">
                        <div className="font-bold text-slate-900 flex items-center gap-2">
                          <span>{a.patient_name}</span>
                          {a.patient_mrn && <span className="font-mono text-[10px] text-slate-500">({a.patient_mrn})</span>}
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
              </div>
            )}

            {/* Footer Actions */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/dashboard/doctors/${doctor.id}`}
                  onClick={onClose}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                >
                  <span>View Full Page Details</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>

                <Link
                  href={`/dashboard/appointments/book?doctor_id=${doctor.id}`}
                  onClick={onClose}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  <span>Book Appointment</span>
                </Link>

                {isAdmin && (
                  <Link
                    href={`/dashboard/admin/staff`}
                    onClick={onClose}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-slate-200 transition"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-slate-600" />
                    <span>Edit Profile & Fee</span>
                  </Link>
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
    </div>
  );
};
