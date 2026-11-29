"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { DoctorProfile, Patient, AvailableSlotsResponse, TimeSlot } from "@/types";
import { formatDoctorName, resolveImageUrl } from "@/lib/utils";
import { BackButton } from "@/components/ui/back-button";
import {
  User,
  Calendar,
  Clock,
  Stethoscope,
  Phone,
  Mail,
  MapPin,
  AlertCircle,
  CheckCircle2,
  Heart,
  ShieldAlert,
  FileText,
  UserCheck,
  Search,
  X,
  Sparkles,
  ArrowRight,
  Activity,
  AlertTriangle,
  Edit3,
  ChevronDown,
  ChevronUp,
  Building2,
  Check,
} from "lucide-react";

// Standard full-day 30-minute fallback slots (slots are NEVER empty)
const DEFAULT_FALLBACK_SLOTS = [
  "09:00 AM", "09:30 AM", "10:00 AM", "10:30 AM",
  "11:00 AM", "11:30 AM", "12:00 PM", "12:30 PM",
  "02:00 PM", "02:30 PM", "03:00 PM", "03:30 PM",
  "04:00 PM", "04:30 PM", "05:00 PM", "05:30 PM",
  "06:00 PM", "06:30 PM", "07:00 PM", "07:30 PM",
  "08:00 PM", "08:30 PM"
];

// Robust Visiting Hours Parser: parses ranges like "5:00 PM - 9:00 PM", "09:00 AM - 05:00 PM", etc.
function parseVisitingHoursToSlots(visitingHours?: string): string[] {
  if (!visitingHours) return [];
  const match = visitingHours.match(
    /(\d{1,2}):(\d{2})\s*(AM|PM)?\s*[-–—to]+\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i
  );
  if (!match) return [];

  let startH = parseInt(match[1], 10);
  const startM = parseInt(match[2], 10);
  const startMeridiem = match[3]?.toUpperCase();

  let endH = parseInt(match[4], 10);
  const endM = parseInt(match[5], 10);
  const endMeridiem = (match[6] || match[3])?.toUpperCase();

  if (startMeridiem === "PM" && startH < 12) startH += 12;
  if (startMeridiem === "AM" && startH === 12) startH = 0;
  if (endMeridiem === "PM" && endH < 12) endH += 12;
  if (endMeridiem === "AM" && endH === 12) endH = 0;

  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;

  if (startMinutes >= endMinutes) return [];

  const slots: string[] = [];
  for (let m = startMinutes; m < endMinutes; m += 30) {
    const h = Math.floor(m / 60);
    const min = m % 60;
    const meridiem = h >= 12 ? "PM" : "AM";
    const displayH = h % 12 === 0 ? 12 : h % 12;
    const slotStr = `${displayH.toString().padStart(2, "0")}:${min.toString().padStart(2, "0")} ${meridiem}`;
    slots.push(slotStr);
  }
  return slots;
}

// Convert slot string ("09:30 AM") + date string ("2026-11-29") to ISO strings
function convertSlotToIso(dateStr: string, slotStr: string): { startIso: string; endIso: string } {
  const [timePart, meridiem] = slotStr.split(" ");
  let [h, m] = timePart.split(":").map(Number);
  if (meridiem === "PM" && h < 12) h += 12;
  if (meridiem === "AM" && h === 12) h = 0;

  const startHStr = String(h).padStart(2, "0");
  const startMStr = String(m).padStart(2, "0");

  let endH = h;
  let endM = m + 30;
  if (endM >= 60) {
    endH += 1;
    endM -= 60;
  }
  const endHStr = String(endH).padStart(2, "0");
  const endMStr = String(endM).padStart(2, "0");

  const startIso = `${dateStr}T${startHStr}:${startMStr}:00Z`;
  const endIso = `${dateStr}T${endHStr}:${endMStr}:00Z`;
  return { startIso, endIso };
}

// Format ISO string to normalized time label ("09:30 AM")
function formatIsoToSlotLabel(isoStr: string): string {
  try {
    const d = new Date(isoStr);
    const h = d.getUTCHours();
    const m = d.getUTCMinutes();
    const meridiem = h >= 12 ? "PM" : "AM";
    const displayH = h % 12 === 0 ? 12 : h % 12;
    return `${displayH.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")} ${meridiem}`;
  } catch {
    return "";
  }
}

function BookAppointmentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user, currentRole } = useAuth();

  const isStaffOrAdmin =
    user?.system_role === "SUPER_ADMIN" ||
    user?.system_role === "STAFF" ||
    currentRole === "SUPER_ADMIN" ||
    currentRole === "CLINIC_ADMIN" ||
    currentRole === "RECEPTIONIST" ||
    user?.clinic_memberships?.some(
      (m: any) => m.role === "CLINIC_ADMIN" || m.role === "RECEPTIONIST"
    );

  // URL query params
  const queryPatientId =
    searchParams.get("patient_id") ||
    searchParams.get("patientId") ||
    searchParams.get("mrn") ||
    "";
  const queryDoctorId =
    searchParams.get("doctor_id") ||
    searchParams.get("doctorId") ||
    "";

  // Form State
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(queryDoctorId);
  const [selectedPatientId, setSelectedPatientId] = useState<string>("");
  const [selectedPatient, setSelectedPatient] = useState<any | null>(null);
  const [appointmentDate, setAppointmentDate] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string | null>(null);
  const [visitType, setVisitType] = useState<string>("IN_PERSON");
  const [chiefComplaint, setChiefComplaint] = useState<string>("");
  const [internalNotes, setInternalNotes] = useState<string>("");

  // Patient Lookup / Walk-in State
  const [patientSearch, setPatientSearch] = useState<string>("");
  const [isWalkinMode, setIsWalkinMode] = useState<boolean>(false);
  const [walkinFirstName, setWalkinFirstName] = useState<string>("");
  const [walkinLastName, setWalkinLastName] = useState<string>("");
  const [walkinPhone, setWalkinPhone] = useState<string>("");
  const [walkinGender, setWalkinGender] = useState<string>("MALE");
  const [walkinDob, setWalkinDob] = useState<string>("1995-01-01");
  const [walkinAddress, setWalkinAddress] = useState<string>("Dhaka, Bangladesh");
  const [walkinEmergencyName, setWalkinEmergencyName] = useState<string>("");
  const [walkinEmergencyPhone, setWalkinEmergencyPhone] = useState<string>("");

  // UI / Feedback State
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isEditingPatientInfo, setIsEditingPatientInfo] = useState<boolean>(false);

  // 1. Fetch Doctors
  const { data: rawDoctors = [], isLoading: loadingDoctors } = useQuery<any>({
    queryKey: ["doctors"],
    queryFn: () => apiClient<any>("/doctors"),
  });

  const doctors: DoctorProfile[] = useMemo(() => {
    if (Array.isArray(rawDoctors)) return rawDoctors;
    if (Array.isArray(rawDoctors?.data)) return rawDoctors.data;
    if (Array.isArray(rawDoctors?.items)) return rawDoctors.items;
    return [];
  }, [rawDoctors]);

  // Sync selected doctor from query param if available
  useEffect(() => {
    if (queryDoctorId && doctors.length > 0 && !selectedDoctorId) {
      const match = doctors.find((d) => String(d.id) === String(queryDoctorId));
      if (match) {
        setSelectedDoctorId(String(match.id));
      }
    }
  }, [queryDoctorId, doctors, selectedDoctorId]);

  // 2. Fetch Patients for Search / Dropdown
  const { data: rawPatients = [] } = useQuery<any>({
    queryKey: ["patients-lookup", patientSearch],
    queryFn: () => apiClient<any>("/patients?limit=100"),
    enabled: isStaffOrAdmin,
  });

  const patientsList: Patient[] = useMemo(() => {
    if (Array.isArray(rawPatients)) return rawPatients;
    if (Array.isArray(rawPatients?.data)) return rawPatients.data;
    if (Array.isArray(rawPatients?.items)) return rawPatients.items;
    return [];
  }, [rawPatients]);

  // 3. Pre-fetch Patient full profile if query param is passed
  const { data: preloadedPatient } = useQuery<any>({
    queryKey: ["preloaded-patient-booking", queryPatientId],
    queryFn: () =>
      apiClient<any>(`/admin/patients/${encodeURIComponent(queryPatientId)}/full-profile`),
    enabled: !!queryPatientId && !selectedPatientId,
    retry: 1,
  });

  useEffect(() => {
    if (preloadedPatient && !selectedPatientId) {
      setSelectedPatient(preloadedPatient);
      setSelectedPatientId(preloadedPatient.id || queryPatientId);
      setIsWalkinMode(false);
      setErrors((prev) => ({ ...prev, patient: "" }));
    }
  }, [preloadedPatient, queryPatientId, selectedPatientId]);

  // 4. If logged in as patient user, auto-fetch profile
  const { data: myPatientProfile } = useQuery<any>({
    queryKey: ["my-patient-profile", user?.id],
    queryFn: () => apiClient<any>("/patients/me"),
    enabled: user?.system_role === "PATIENT" && !selectedPatientId,
  });

  useEffect(() => {
    if (myPatientProfile && !selectedPatientId) {
      setSelectedPatient(myPatientProfile);
      setSelectedPatientId(myPatientProfile.id);
      setIsWalkinMode(false);
    }
  }, [myPatientProfile, selectedPatientId]);

  // Selected Doctor Object
  const selectedDoctor = useMemo(() => {
    if (!selectedDoctorId) return null;
    return doctors.find((d) => String(d.id) === String(selectedDoctorId)) || null;
  }, [doctors, selectedDoctorId]);

  // Check if doctor is on approved leave on chosen appointment date
  const doctorLeaveOnDate = useMemo(() => {
    if (!selectedDoctor || !appointmentDate || !selectedDoctor.confirmed_leaves) return null;
    return selectedDoctor.confirmed_leaves.find((l: any) => {
      return (
        l.status === "APPROVED" &&
        appointmentDate >= l.start_date &&
        appointmentDate <= l.end_date
      );
    });
  }, [selectedDoctor, appointmentDate]);

  // 5. Fetch Doctor Slots from Backend (Smart Engine)
  const { data: slotsData, isLoading: loadingSlots } = useQuery<AvailableSlotsResponse>({
    queryKey: ["doctor-slots", selectedDoctorId, appointmentDate],
    queryFn: () =>
      apiClient<AvailableSlotsResponse>(`/doctors/${selectedDoctorId}/slots`, {
        params: { date: appointmentDate },
      }),
    enabled: !!selectedDoctorId && !!appointmentDate && !doctorLeaveOnDate,
  });

  // 6. Fetch Existing Appointments to detect booked conflicts
  const { data: existingApptsData } = useQuery<any>({
    queryKey: ["doctor-appointments-date", selectedDoctorId, appointmentDate],
    queryFn: () =>
      apiClient<any>("/appointments", {
        params: {
          doctor_id: selectedDoctorId,
          start_date: appointmentDate,
          end_date: appointmentDate,
        },
      }),
    enabled: !!selectedDoctorId && !!appointmentDate && !doctorLeaveOnDate,
  });

  // Generate interactive available time slots (parsing visiting hours with full-day fallback)
  const generatedSlots: string[] = useMemo(() => {
    if (!selectedDoctor) return DEFAULT_FALLBACK_SLOTS;
    const parsed = parseVisitingHoursToSlots(selectedDoctor.visiting_hours);
    return parsed.length >= 2 ? parsed : DEFAULT_FALLBACK_SLOTS;
  }, [selectedDoctor]);

  // Compute set of booked slots on that date
  const bookedSlotsSet = useMemo(() => {
    const booked = new Set<string>();

    // From slotsData (where is_available === false)
    if (slotsData?.slots && Array.isArray(slotsData.slots)) {
      slotsData.slots.forEach((s) => {
        if (!s.is_available) {
          const label = formatIsoToSlotLabel(s.start_time);
          if (label) booked.add(label);
        }
      });
    }

    // From existing active appointments
    const appts = Array.isArray(existingApptsData)
      ? existingApptsData
      : Array.isArray(existingApptsData?.items)
      ? existingApptsData.items
      : Array.isArray(existingApptsData?.data)
      ? existingApptsData.data
      : [];

    appts.forEach((appt: any) => {
      if (
        appt.status !== "CANCELLED" &&
        appt.status !== "NO_SHOW" &&
        appt.start_time
      ) {
        const label = formatIsoToSlotLabel(appt.start_time);
        if (label) booked.add(label);
      }
    });

    return booked;
  }, [slotsData, existingApptsData]);

  // Filtered patients for dropdown search
  const filteredPatients = useMemo(() => {
    if (!patientSearch.trim()) return patientsList.slice(0, 25);
    const q = patientSearch.toLowerCase();
    return patientsList.filter((p) => {
      const name = `${p.first_name} ${p.last_name}`.toLowerCase();
      const mrn = (p.mrn || "").toLowerCase();
      const phone = (p.phone || "").toLowerCase();
      return name.includes(q) || mrn.includes(q) || phone.includes(q);
    });
  }, [patientsList, patientSearch]);

  // Patient Avatar Initials & Age Calculation
  const patientInitials = useMemo(() => {
    if (selectedPatient) {
      return `${selectedPatient.first_name?.[0] || "P"}${selectedPatient.last_name?.[0] || ""}`.toUpperCase();
    }
    if (walkinFirstName) {
      return `${walkinFirstName[0]}${walkinLastName?.[0] || ""}`.toUpperCase();
    }
    return "PT";
  }, [selectedPatient, walkinFirstName, walkinLastName]);

  const patientAge = useMemo(() => {
    const dob = selectedPatient?.date_of_birth || walkinDob;
    if (!dob) return null;
    const b = new Date(dob);
    if (isNaN(b.getTime())) return null;
    const now = new Date();
    let age = now.getFullYear() - b.getFullYear();
    const m = now.getMonth() - b.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
    return age > 0 ? age : null;
  }, [selectedPatient, walkinDob]);

  // Handle existing patient selection from dropdown
  const handleSelectPatient = (patient: any) => {
    setSelectedPatient(patient);
    setSelectedPatientId(patient.id);
    setIsWalkinMode(false);
    setErrors((prev) => ({ ...prev, patient: "" }));
  };

  const handleClearPatient = () => {
    setSelectedPatient(null);
    setSelectedPatientId("");
    setIsWalkinMode(false);
  };

  // STEP 3: Confirm & Submit Validation
  const handleConfirmBooking = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSubmitError(null);
    setToastMessage(null);

    const newErrors: Record<string, string> = {};

    // 1. Validate Patient
    if (!selectedPatientId && !isWalkinMode) {
      newErrors.patient = "Please select a patient or toggle Walk-in registration";
    }
    if (isWalkinMode && !walkinFirstName.trim()) {
      newErrors.walkinFirstName = "First name is required";
    }
    if (isWalkinMode && !walkinPhone.trim()) {
      newErrors.walkinPhone = "Phone number is required";
    }

    // 2. Validate Doctor
    if (!selectedDoctorId) {
      newErrors.doctorId = "Please select a consulting doctor";
    }

    // 3. Validate Date
    if (!appointmentDate) {
      newErrors.appointmentDate = "Please choose an appointment date";
    } else if (doctorLeaveOnDate) {
      newErrors.appointmentDate = `Doctor is on approved leave from ${doctorLeaveOnDate.start_date} to ${doctorLeaveOnDate.end_date}`;
    }

    // 4. Validate Time Slot
    if (!selectedTimeSlot) {
      newErrors.timeSlot = "Please choose an available time slot";
    }

    // 5. Validate Chief Complaint
    if (!chiefComplaint.trim()) {
      newErrors.chiefComplaint = "Please enter chief complaint or reason for visit";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      const firstKey = Object.keys(newErrors)[0];
      const el = document.getElementById(`field-${firstKey}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }

    setIsSubmitting(true);

    try {
      const { startIso, endIso } = convertSlotToIso(appointmentDate, selectedTimeSlot!);

      if (selectedPatientId) {
        // Standard Atomic Booking via POST /api/v1/appointments
        const payload = {
          patient_id: selectedPatientId,
          doctor_id: selectedDoctorId,
          appointment_type: visitType || "IN_PERSON",
          start_time: startIso,
          end_time: endIso,
          reason_for_visit: chiefComplaint.trim(),
          internal_notes: internalNotes.trim() || null,
        };

        await apiClient<any>("/appointments", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      } else {
        // Walk-in Registration via POST /api/v1/appointments/admin-book
        const adminPayload = {
          first_name: walkinFirstName.trim(),
          last_name: walkinLastName.trim() || "Walk-in",
          phone: walkinPhone.trim(),
          gender: walkinGender,
          date_of_birth: walkinDob,
          blood_group: "UNKNOWN",
          address_line: walkinAddress.trim() || "Dhaka, Bangladesh",
          emergency_contact_name: walkinEmergencyName.trim() || `${walkinFirstName} Attendant`,
          emergency_contact_relation: "Relative",
          emergency_contact_phone: walkinEmergencyPhone.trim() || walkinPhone.trim(),
          doctor_id: selectedDoctorId,
          appointment_date: appointmentDate,
          start_time: startIso,
          end_time: endIso,
          visit_type: visitType === "FOLLOW_UP" ? "FOLLOW_UP" : "NEW_CONSULTATION",
          reason_for_visit: chiefComplaint.trim(),
        };

        await apiClient<any>("/appointments/admin-book", {
          method: "POST",
          body: JSON.stringify(adminPayload),
        });
      }

      // Success! Invalidate queries & redirect
      setToastMessage("Appointment successfully registered! Redirecting to Appointments Desk...");
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      queryClient.invalidateQueries({ queryKey: ["clinical-patients"] });
      queryClient.invalidateQueries({ queryKey: ["doctor-slots"] });
      queryClient.invalidateQueries({ queryKey: ["live-queue"] });

      setTimeout(() => {
        router.push("/dashboard/appointments");
      }, 750);
    } catch (err: any) {
      console.error("Booking error:", err);
      setSubmitError(
        err?.message ||
          "Failed to book appointment. Doctor may have an overlapping consultation in this slot. Please pick another slot."
      );
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header Bar */}
      <div className="flex items-center gap-3">
        <BackButton fallbackHref={isStaffOrAdmin ? "/dashboard/appointments" : "/patient/dashboard"} />
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            {isStaffOrAdmin ? "Appointment Booking Desk" : "Book Doctor Appointment"}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Select doctor availability, reserve conflict-free time slots, and register consultations.
          </p>
        </div>
      </div>

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="p-4 bg-emerald-600 text-white rounded-xl shadow-lg flex items-center justify-between text-xs font-semibold animate-in fade-in slide-in-from-top-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button type="button" onClick={() => setToastMessage(null)} className="text-white/80 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Error Alert Banner */}
      {submitError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3 text-rose-800 text-xs shadow-xs">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h4 className="font-bold">Booking Request Failed</h4>
            <p className="mt-0.5">{submitError}</p>
          </div>
          <button
            type="button"
            onClick={() => setSubmitError(null)}
            className="text-rose-500 hover:text-rose-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <form onSubmit={handleConfirmBooking} noValidate className="space-y-6">
        {/* PATIENT SECTION */}
        <div id="field-patient" className="space-y-3">
          {selectedPatient ? (
            /* Selected Patient Summary Banner */
            <div className="bg-gradient-to-r from-emerald-50 via-teal-50/60 to-slate-50 border border-emerald-200/90 rounded-2xl p-4 sm:p-5 shadow-xs relative overflow-hidden transition-all">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-bold text-base flex items-center justify-center shadow-xs shrink-0 border border-white/50">
                    {patientInitials}
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900">
                        {selectedPatient.first_name}{" "}
                        {selectedPatient.middle_name ? `${selectedPatient.middle_name} ` : ""}
                        {selectedPatient.last_name}
                      </span>
                      {selectedPatient.mrn && (
                        <span className="px-2 py-0.5 bg-emerald-100/90 border border-emerald-300 text-emerald-800 text-[11px] font-bold rounded-md tabular-nums tracking-wide">
                          {selectedPatient.mrn}
                        </span>
                      )}
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-700 text-[11px] font-semibold rounded-md uppercase">
                        {selectedPatient.gender || "MALE"}
                      </span>
                      {selectedPatient.blood_group && selectedPatient.blood_group !== "UNKNOWN" && (
                        <span className="px-2 py-0.5 bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold rounded-md">
                          {selectedPatient.blood_group}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      {selectedPatient.phone && (
                        <span className="flex items-center gap-1 tabular-nums font-medium">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {selectedPatient.phone}
                        </span>
                      )}
                      {selectedPatient.email && (
                        <span className="flex items-center gap-1 font-medium">
                          <Mail className="w-3.5 h-3.5 text-slate-400" />
                          {selectedPatient.email}
                        </span>
                      )}
                      {selectedPatient.date_of_birth && (
                        <span className="flex items-center gap-1 tabular-nums text-slate-500">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          DOB: {selectedPatient.date_of_birth.split("T")[0]}{" "}
                          {patientAge ? `(${patientAge} yrs)` : ""}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {isStaffOrAdmin && (
                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-emerald-100">
                    <button
                      type="button"
                      onClick={() => setIsEditingPatientInfo((prev) => !prev)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-slate-500" />
                      <span>{isEditingPatientInfo ? "Collapse Info" : "Edit Info"}</span>
                      {isEditingPatientInfo ? (
                        <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleClearPatient}
                      className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold shadow-2xs transition flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Change Patient</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Extra Clinical Baseline Badges if Present */}
              {(selectedPatient.allergies || selectedPatient.chronic_conditions) && (
                <div className="mt-3 pt-2.5 border-t border-emerald-200/60 flex flex-wrap items-center gap-2 text-xs">
                  {selectedPatient.allergies && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100/70 border border-rose-200 text-rose-800 text-[11px] font-medium">
                      <AlertTriangle className="w-3 h-3 text-rose-600" />
                      <span>
                        Allergies:{" "}
                        {Array.isArray(selectedPatient.allergies)
                          ? selectedPatient.allergies.join(", ")
                          : String(selectedPatient.allergies)}
                      </span>
                    </span>
                  )}
                  {selectedPatient.chronic_conditions && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100/70 border border-amber-200 text-amber-800 text-[11px] font-medium">
                      <Heart className="w-3 h-3 text-amber-600" />
                      <span>
                        Conditions:{" "}
                        {Array.isArray(selectedPatient.chronic_conditions)
                          ? selectedPatient.chronic_conditions.join(", ")
                          : String(selectedPatient.chronic_conditions)}
                      </span>
                    </span>
                  )}
                </div>
              )}
            </div>
          ) : isStaffOrAdmin ? (
            /* Patient Selection / Walk-in Registration Card */
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
                    <User className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Patient Selection & Registration
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Select an existing registered patient or register a new walk-in.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsWalkinMode(false)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      !isWalkinMode
                        ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    Existing Patient
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsWalkinMode(true);
                      setSelectedPatientId("");
                      setSelectedPatient(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      isWalkinMode
                        ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    New Walk-in
                  </button>
                </div>
              </div>

              {!isWalkinMode ? (
                /* Existing Patient Dropdown Lookup */
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700 block">
                    Choose Registered Patient (Auto-fills Demographics) <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="relative sm:col-span-1">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                      <input
                        type="text"
                        value={patientSearch}
                        onChange={(e) => setPatientSearch(e.target.value)}
                        placeholder="Search MRN / Name / Phone..."
                        className="w-full pl-8 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <select
                        value={selectedPatientId}
                        onChange={(e) => {
                          const pid = e.target.value;
                          if (!pid) {
                            handleClearPatient();
                          } else {
                            const match = patientsList.find((p) => String(p.id) === String(pid));
                            if (match) handleSelectPatient(match);
                          }
                        }}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      >
                        <option value="">-- Select Patient from Records --</option>
                        {filteredPatients.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.mrn} • {p.first_name} {p.last_name} • {p.phone}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {errors.patient && (
                    <p className="text-xs text-rose-600 mt-1 flex items-center gap-1 font-medium">
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      <span>{errors.patient}</span>
                    </p>
                  )}
                </div>
              ) : (
                /* Walk-in Patient Quick Inputs */
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        First Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Tanvir"
                        value={walkinFirstName}
                        onChange={(e) => {
                          setWalkinFirstName(e.target.value);
                          setErrors((prev) => ({ ...prev, walkinFirstName: "", patient: "" }));
                        }}
                        className="w-full px-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      {errors.walkinFirstName && (
                        <p className="text-[11px] text-rose-600 mt-1">{errors.walkinFirstName}</p>
                      )}
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Last Name
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Hasan"
                        value={walkinLastName}
                        onChange={(e) => setWalkinLastName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Contact Phone <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="tel"
                        placeholder="017XXXXXXXX"
                        value={walkinPhone}
                        onChange={(e) => {
                          setWalkinPhone(e.target.value);
                          setErrors((prev) => ({ ...prev, walkinPhone: "", patient: "" }));
                        }}
                        className="w-full px-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                      />
                      {errors.walkinPhone && (
                        <p className="text-[11px] text-rose-600 mt-1">{errors.walkinPhone}</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Gender
                      </label>
                      <select
                        value={walkinGender}
                        onChange={(e) => setWalkinGender(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      >
                        <option value="MALE">Male</option>
                        <option value="FEMALE">Female</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Date of Birth
                      </label>
                      <input
                        type="date"
                        value={walkinDob}
                        onChange={(e) => setWalkinDob(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Emergency Contact Name
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Nasreen Akter"
                        value={walkinEmergencyName}
                        onChange={(e) => setWalkinEmergencyName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* STEP 1: SELECT CONSULTING DOCTOR GRID */}
        <div id="field-doctorId" className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-1.5">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
                <Stethoscope className="w-4 h-4 text-emerald-600" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Select Consulting Doctor <span className="text-rose-500">*</span>
                </h2>
                <p className="text-[11px] text-slate-500">
                  Click any doctor card to select physician and load their interactive time slots.
                </p>
              </div>
            </div>

            {selectedDoctor && (
              <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full self-start sm:self-auto flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Selected: {formatDoctorName(selectedDoctor.first_name, selectedDoctor.last_name)}</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
            {loadingDoctors ? (
              <div className="col-span-full py-8 text-center text-xs text-slate-400">
                <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                Loading clinic specialists...
              </div>
            ) : doctors.length === 0 ? (
              <div className="col-span-full py-8 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                No active doctors found in clinic roster.
              </div>
            ) : (
              doctors.map((doc) => {
                const isSelected = String(selectedDoctorId) === String(doc.id);
                const formattedName = formatDoctorName(doc.first_name, doc.last_name);
                const activeLeave = doc.confirmed_leaves?.find(
                  (l: any) =>
                    l.status === "APPROVED" &&
                    appointmentDate >= l.start_date &&
                    appointmentDate <= l.end_date
                );
                const hasLeave = !!activeLeave;
                const initials = `${doc.first_name?.[0] || "D"}${doc.last_name?.[0] || "R"}`.toUpperCase();

                return (
                  <button
                    key={doc.id}
                    type="button"
                    disabled={hasLeave}
                    onClick={() => {
                      setSelectedDoctorId(String(doc.id));
                      setSelectedTimeSlot(null);
                      setErrors((prev) => ({ ...prev, doctorId: "" }));
                    }}
                    className={`p-3.5 rounded-xl border text-left transition flex flex-col justify-between gap-3 cursor-pointer group relative ${
                      isSelected
                        ? "bg-emerald-50/90 border-emerald-500 ring-2 ring-emerald-500/30 shadow-xs"
                        : hasLeave
                        ? "bg-slate-50/80 border-slate-200 opacity-60 cursor-not-allowed"
                        : "bg-white border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/20 shadow-2xs"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {doc.avatar_url ? (
                        <img
                          src={resolveImageUrl(doc.avatar_url)}
                          alt={formattedName}
                          className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-100 to-teal-100 text-emerald-800 border border-emerald-200 flex items-center justify-center font-bold text-xs shrink-0">
                          {initials}
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1 mb-0.5">
                          <span className="text-xs font-bold text-slate-900 truncate group-hover:text-emerald-700 transition">
                            {formattedName}
                          </span>
                          {isSelected && (
                            <span className="w-5 h-5 rounded-full bg-[var(--brand-button,#047857)] text-white flex items-center justify-center shrink-0">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-emerald-700 font-medium truncate">
                          {doc.specialization || doc.specialty || "Specialist"}
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-slate-500 mt-0.5">
                          <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">{doc.chamber_location || "OPD Chamber 101"}</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <span className="font-bold text-emerald-800 bg-emerald-100/70 border border-emerald-200 px-2 py-0.5 rounded text-[10px]">
                        ৳{Number(doc.consultation_fee || 1500).toLocaleString()}
                      </span>
                      {hasLeave ? (
                        <span className="text-amber-700 font-semibold flex items-center gap-1 text-[10px]">
                          <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                          <span>On Leave ({activeLeave.start_date.substring(5)} - {activeLeave.end_date.substring(5)})</span>
                        </span>
                      ) : (
                        <span className="text-slate-500 text-[10px] truncate max-w-[130px]">
                          {doc.visiting_hours || "09:00 AM - 05:00 PM"}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {errors.doctorId && (
            <p className="text-xs text-rose-600 mt-1.5 flex items-center gap-1 font-medium">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errors.doctorId}</span>
            </p>
          )}
        </div>

        {/* STEP 2: CONSULTATION DATE & TIME SLOTS */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
                <Calendar className="w-4 h-4 text-emerald-600" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Consultation Date & Time Slot <span className="text-rose-500">*</span>
                </h2>
                <p className="text-[11px] text-slate-500">
                  Select consultation date to generate conflict-free available time slot buttons.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Appointment Date <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                <input
                  id="field-appointmentDate"
                  type="date"
                  min={new Date().toISOString().split("T")[0]}
                  value={appointmentDate}
                  onChange={(e) => {
                    setAppointmentDate(e.target.value);
                    setSelectedTimeSlot(null);
                    setErrors((prev) => ({ ...prev, appointmentDate: "" }));
                  }}
                  className="w-full pl-9 pr-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              {errors.appointmentDate && (
                <p className="text-xs text-rose-600 mt-1 flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span>{errors.appointmentDate}</span>
                </p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Visit Type
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setVisitType("IN_PERSON")}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold border transition ${
                    visitType === "IN_PERSON"
                      ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  New Consultation
                </button>
                <button
                  type="button"
                  onClick={() => setVisitType("FOLLOW_UP")}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold border transition ${
                    visitType === "FOLLOW_UP"
                      ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Follow-up Visit
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Available Time Slot Buttons */}
          <div id="field-timeSlot" className="pt-2">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-emerald-600" />
                <span>Available Time Slots <span className="text-rose-500">*</span></span>
              </label>
              {selectedTimeSlot && (
                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100/90 border border-emerald-300 px-2.5 py-0.5 rounded-full">
                  Selected Slot: {selectedTimeSlot}
                </span>
              )}
            </div>

            {!selectedDoctorId ? (
              <div className="p-5 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-500">
                <Clock className="w-6 h-6 mx-auto mb-1.5 text-slate-400" />
                Please select a consulting doctor above to view their clickable available time slots.
              </div>
            ) : doctorLeaveOnDate ? (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2.5 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Doctor is on approved leave from <strong>{doctorLeaveOnDate.start_date}</strong> to{" "}
                  <strong>{doctorLeaveOnDate.end_date}</strong>. Please select another date.
                </span>
              </div>
            ) : loadingSlots ? (
              <div className="p-5 bg-slate-50 rounded-xl text-center text-xs text-slate-500 animate-pulse">
                Checking live doctor availability and reserved appointments...
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                {generatedSlots.map((slotStr) => {
                  const isSelected = selectedTimeSlot === slotStr;
                  const isBooked = bookedSlotsSet.has(slotStr);

                  return (
                    <button
                      key={slotStr}
                      type="button"
                      disabled={isBooked}
                      onClick={() => {
                        setSelectedTimeSlot(slotStr);
                        setErrors((prev) => ({ ...prev, timeSlot: "" }));
                      }}
                      className={`py-2 px-2.5 rounded-lg text-xs font-semibold border transition flex items-center justify-center gap-1.5 ${
                        isSelected
                          ? "bg-[var(--brand-button,#047857)] text-white border-transparent shadow-xs ring-2 ring-[var(--brand-button,#047857)]/30 font-bold"
                          : isBooked
                          ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed line-through"
                          : "bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40"
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>{slotStr}</span>
                      {isBooked && (
                        <span className="text-[10px] text-slate-400 no-underline ml-0.5">(Booked)</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {errors.timeSlot && (
              <p className="text-xs text-rose-600 mt-2 flex items-center gap-1 font-medium">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errors.timeSlot}</span>
              </p>
            )}
          </div>
        </div>

        {/* CHIEF COMPLAINT / REASON FOR VISIT */}
        <div id="field-chiefComplaint" className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
              <FileText className="w-4 h-4 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Encounter Details & Chief Complaint <span className="text-rose-500">*</span>
              </h2>
              <p className="text-[11px] text-slate-500">
                Primary medical reason or clinical symptoms for this consultation visit.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Chief Complaint / Reason for Visit <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <FileText className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="e.g. Chest tightness, routine blood pressure review, fever"
                  value={chiefComplaint}
                  onChange={(e) => {
                    setChiefComplaint(e.target.value);
                    setErrors((prev) => ({ ...prev, chiefComplaint: "" }));
                  }}
                  className={`w-full pl-9 pr-3 py-2 rounded-lg text-xs text-slate-800 bg-white border transition focus:outline-none focus:ring-2 ${
                    errors.chiefComplaint
                      ? "border-rose-400 focus:ring-rose-400 bg-rose-50/20"
                      : "border-slate-200 focus:ring-emerald-500"
                  }`}
                />
              </div>
              {errors.chiefComplaint && (
                <p className="text-xs text-rose-600 mt-1 flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span>{errors.chiefComplaint}</span>
                </p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Internal Front-Desk Notes <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Needs wheelchair assistance, VIP patient"
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
        </div>

        {/* STEP 3: CONFIRM & SUBMIT ACTIONS */}
        <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => router.push("/dashboard/appointments")}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={isSubmitting || !!doctorLeaveOnDate}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Registering Consultation...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirm Booking</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function BookAppointmentPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center">
          <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          <p className="text-xs text-slate-400">Initializing appointment booking desk...</p>
        </div>
      }
    >
      <BookAppointmentContent />
    </Suspense>
  );
}
