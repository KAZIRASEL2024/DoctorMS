"use client";

import React, { useState, useEffect, useMemo, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import {
  DoctorProfile,
  Patient,
  AvailableSlotsResponse,
  TimeSlot,
  Appointment,
  DoctorLeave,
  BookedSlotsResponse,
} from "@/types";
import { BackButton } from "@/components/ui/back-button";
import { formatDoctorName } from "@/lib/utils";
import { DoctorSlotSelectorStep } from "@/components/appointments/booking/DoctorSlotSelectorStep";
import { BookingDrawer } from "@/components/appointments/booking/BookingDrawer";
import {
  AlertCircle,
  CheckCircle2,
  X,
} from "lucide-react";

// Convert slot string ("06:30 PM" or "18:30") to 24-hour "HH:MM"
function convertTo24Hour(slotStr: string): string {
  const cleaned = (slotStr || "").trim().toUpperCase().replace(/\s+/g, " ");
  const match = cleaned.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/);
  if (!match) return "09:00";
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const meridiem = match[3];
  if (meridiem === "PM" && h < 12) h += 12;
  if (meridiem === "AM" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// Convert slot string + date to wall-clock ISO strings with explicit +06:00 (Asia/Dhaka) offset
function convertSlotToIso(dateStr: string, slotStr: string): { startIso: string; endIso: string } {
  const start24 = convertTo24Hour(slotStr);
  const [h, m] = start24.split(":").map(Number);

  let endH = h;
  let endM = m + 30;
  if (endM >= 60) {
    endH += 1;
    endM -= 60;
  }
  if (endH >= 24) {
    endH = 23;
    endM = 59;
  }
  const endHStr = String(endH).padStart(2, "0");
  const endMStr = String(endM).padStart(2, "0");

  const startIso = `${dateStr}T${start24}:00+06:00`;
  const endIso = `${dateStr}T${endHStr}:${endMStr}:00+06:00`;
  return { startIso, endIso };
}

// Format ISO string to normalized time label ("09:30 AM") without unintended timezone shift
function formatIsoToSlotLabel(isoStr: string): string {
  try {
    const timeMatch = isoStr.match(/T(\d{2}):(\d{2})/);
    let h = 0;
    let m = 0;
    if (timeMatch) {
      h = parseInt(timeMatch[1], 10);
      m = parseInt(timeMatch[2], 10);
    } else {
      const d = new Date(isoStr);
      h = d.getHours();
      m = d.getMinutes();
    }
    const meridiem = h >= 12 ? "PM" : "AM";
    const displayH = h % 12 === 0 ? 12 : h % 12;
    return `${displayH.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")} ${meridiem}`;
  } catch {
    return "";
  }
}

// Format local date parts cleanly as YYYY-MM-DD
function getLocalDateYYYYMMDD(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Today's date in Asia/Dhaka (+06:00) for min-date enforcement
function getDhakaTodayYYYYMMDD(): string {
  const now = new Date();
  const dhakaOffsetMs = 6 * 60 * 60 * 1000;
  const dhakaTime = new Date(now.getTime() + dhakaOffsetMs);
  const year = dhakaTime.getUTCFullYear();
  const month = String(dhakaTime.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dhakaTime.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

type RawList = unknown[] | { data: unknown[] } | { items: unknown[] } | null | undefined;

function normalizeList<T>(raw: RawList): T[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw as T[];
  const obj = raw as Record<string, unknown>;
  if (Array.isArray(obj.data)) return obj.data as T[];
  if (Array.isArray(obj.items)) return obj.items as T[];
  return [];
}

function BookAppointmentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user, token, currentRole, isLoading: authLoading, isHydrated, isAuthLoading } = useAuth();

  const storedToken =
    typeof window !== "undefined" && isHydrated
      ? localStorage.getItem("access_token") || localStorage.getItem("token")
      : null;

  const isAuthReady = isHydrated && !authLoading && !isAuthLoading && Boolean(token || user);

  useEffect(() => {
    if (!isAuthLoading && isHydrated) {
      if (!user && !token && !storedToken) {
        const redirect = encodeURIComponent(window.location.pathname + window.location.search);
        router.replace(`/login?redirect=${redirect}`);
      }
    }
  }, [user, token, storedToken, isAuthLoading, isHydrated, router]);

  const isStaffOrAdmin =
    user?.system_role === "SUPER_ADMIN" ||
    user?.system_role === "STAFF" ||
    currentRole === "SUPER_ADMIN" ||
    currentRole === "CLINIC_ADMIN" ||
    currentRole === "RECEPTIONIST" ||
    user?.clinic_memberships?.some(
      (m: { role: string }) => m.role === "CLINIC_ADMIN" || m.role === "RECEPTIONIST"
    );

  const isPatientUser =
    !isStaffOrAdmin &&
    ((currentRole || "").toUpperCase() === "PATIENT" ||
      (user?.system_role || "").toUpperCase() === "PATIENT");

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
  const queryDoctorName = searchParams.get("doctorName") || searchParams.get("doctor_name") || "";
  const querySpecialty = searchParams.get("specialty") || "";

  // Form State
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | null>(queryDoctorId || null);
  const [selectedPatientId, setSelectedPatientId] = useState<string>("");
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [appointmentDate, setAppointmentDate] = useState<string>(
    getLocalDateYYYYMMDD()
  );
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string | null>(null);
  const [visitType, setVisitType] = useState<string>("IN_PERSON");
  const [chiefComplaint, setChiefComplaint] = useState<string>("");
  const [internalNotes, setInternalNotes] = useState<string>("");
  const [confirmedToken, setConfirmedToken] = useState<any>(null);

  // Walk-in patient data
  const [walkinData, setWalkinData] = useState<{ firstName: string; lastName: string; phone: string; gender: string; dateOfBirth: string; address: string; emergencyName: string; emergencyPhone: string } | null>(null);

  // UI / Feedback State
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const dhakaToday = getDhakaTodayYYYYMMDD();

  const setFieldError = useCallback((field: string, message: string | null) => {
    setErrors((prev) => {
      const next = { ...prev };
      if (message) {
        next[field] = message;
      } else {
        delete next[field];
      }
      return next;
    });
  }, []);

  // 1. Fetch Doctors
  const { data: rawDoctors, isLoading: loadingDoctors } = useQuery<RawList>({
    queryKey: ["doctors"],
    queryFn: () => apiClient<RawList>("/doctors"),
    enabled: isAuthReady,
  });

  const doctors: DoctorProfile[] = useMemo(() => normalizeList(rawDoctors), [rawDoctors]);

  // Sync selected doctor from query param if available
  useEffect(() => {
    if (queryDoctorId && doctors.length > 0 && !selectedDoctorId) {
      const match = doctors.find((d) => String(d.id) === String(queryDoctorId));
      if (match) {
        setSelectedDoctorId(String(match.id));
      }
    }
  }, [queryDoctorId, doctors, selectedDoctorId]);

  useEffect(() => {
    if (!queryDoctorId && doctors.length > 0 && !selectedDoctorId && (queryDoctorName || querySpecialty)) {
      const match = doctors.find((d) => {
        const name = `${d.first_name || ""} ${d.last_name || ""}`.trim().toLowerCase();
        const spec = String(d.specialization || d.specialty || "").toLowerCase();
        const qName = queryDoctorName.toLowerCase();
        const qSpec = querySpecialty.toLowerCase();
        if (qName && name.includes(qName.replace("dr. ", "").trim())) return true;
        if (qSpec && spec.includes(qSpec)) return true;
        return false;
      });
      if (match) setSelectedDoctorId(String(match.id));
    }
  }, [queryDoctorName, querySpecialty, doctors, selectedDoctorId, queryDoctorId]);

  // 2. Fetch Patients for Search / Dropdown
  const { data: rawPatients, isLoading: loadingPatients } = useQuery<RawList>({
    queryKey: ["patients-lookup"],
    queryFn: () => apiClient<RawList>("/patients?limit=100"),
    enabled: isAuthReady && isStaffOrAdmin,
  });

  const patientsList: Patient[] = useMemo(() => normalizeList(rawPatients), [rawPatients]);

  // 3. Pre-fetch Patient full profile if query param is passed
  const { data: preloadedPatient } = useQuery<Patient | null>({
    queryKey: ["preloaded-patient-booking", queryPatientId],
    queryFn: () =>
      apiClient<Patient>(`/admin/patients/${encodeURIComponent(queryPatientId)}/full-profile`),
    enabled: isAuthReady && !isPatientUser && !!queryPatientId && !selectedPatientId,
    retry: 1,
  });

  useEffect(() => {
    if (preloadedPatient && !selectedPatientId) {
      setSelectedPatient(preloadedPatient);
      setSelectedPatientId(preloadedPatient.id || queryPatientId);
      setFieldError("patient", null);
    }
  }, [preloadedPatient, queryPatientId, selectedPatientId, setFieldError]);

  // 4. If logged in as patient user, auto-fetch profile
  const { data: myPatientProfile } = useQuery<Patient | null>({
    queryKey: ["my-patient-profile", user?.id],
    queryFn: () => apiClient<Patient>("/patients/me"),
    enabled: isAuthReady && isPatientUser && !selectedPatientId,
    retry: false,
  });

  useEffect(() => {
    if (myPatientProfile && !selectedPatientId) {
      setSelectedPatient(myPatientProfile);
      setSelectedPatientId(myPatientProfile.id);
      setFieldError("patient", null);
    }
  }, [myPatientProfile, selectedPatientId, setFieldError]);

  // Selected Doctor Object
  const selectedDoctor = useMemo(() => {
    if (!selectedDoctorId) return null;
    return doctors.find((d) => String(d.id) === String(selectedDoctorId)) || null;
  }, [doctors, selectedDoctorId]);

  // Check if doctor is on approved leave on chosen appointment date
  const doctorLeaveOnDate = useMemo((): DoctorLeave | null => {
    if (!selectedDoctor || !appointmentDate || !selectedDoctor.confirmed_leaves) return null;
    return (
      selectedDoctor.confirmed_leaves.find((l: DoctorLeave) => {
        return (
          l.status === "APPROVED" &&
          appointmentDate >= l.start_date &&
          appointmentDate <= l.end_date
        );
      }) || null
    );
  }, [selectedDoctor, appointmentDate]);

  // 5. Fetch Doctor Slots from Backend (Smart Engine)
  const { data: slotsData, isLoading: loadingSlots } = useQuery<AvailableSlotsResponse | null>({
    queryKey: ["doctor-slots", selectedDoctorId, appointmentDate],
    queryFn: () =>
      apiClient<AvailableSlotsResponse>(`/doctors/${selectedDoctorId}/slots`, {
        params: { date: appointmentDate },
      }),
    enabled: isAuthReady && !!selectedDoctorId && !!appointmentDate && !doctorLeaveOnDate,
  });

  // 6. Fetch Booked Slots across all patients for (selectedDoctorId, appointmentDate)
  const { data: bookedSlotsData } = useQuery<BookedSlotsResponse | null>({
    queryKey: ["booked-slots", selectedDoctorId, appointmentDate],
    queryFn: () =>
      apiClient<BookedSlotsResponse>("/appointments/booked-slots", {
        params: {
          doctor_id: selectedDoctorId ?? "",
          date: appointmentDate,
        },
      }),
    enabled: isAuthReady && !!selectedDoctorId && !!appointmentDate && !doctorLeaveOnDate,
  });

  // 6b. Fetch Existing Appointments (staff/doctor context fallback)
  const { data: existingApptsData } = useQuery<RawList>({
    queryKey: ["doctor-appointments-date", selectedDoctorId, appointmentDate],
    queryFn: () =>
      apiClient<RawList>("/appointments", {
        params: {
          doctor_id: selectedDoctorId ?? "",
          start_date: appointmentDate,
          end_date: appointmentDate,
        },
      }),
    enabled: isAuthReady && !!selectedDoctorId && !!appointmentDate && !doctorLeaveOnDate,
  });

  // 6b. Fetch selected patient's existing appointments to block duplicate active bookings per doctor
  const { data: patientApptsData } = useQuery<RawList>({
    queryKey: ["patient-active-appointments", selectedPatientId || (isPatientUser ? "me" : "none")],
    queryFn: () =>
      apiClient<RawList>("/appointments", {
        params: selectedPatientId ? { patient_id: selectedPatientId } : undefined,
      }),
    enabled: isAuthReady && (isPatientUser || !!selectedPatientId),
  });

  const activeApptByDoctorId = useMemo(() => {
    const map = new Map<string, Appointment>();
    const list = normalizeList<Appointment>(patientApptsData);

    list.forEach((appt: Appointment) => {
      const st = String(appt.status || "").toUpperCase();
      const isFinished = st === "COMPLETED" || st === "CANCELLED" || st === "NO_SHOW";
      if (!isFinished && appt.doctor_id) {
        const key = String(appt.doctor_id);
        if (!map.has(key)) {
          map.set(key, appt);
        }
      }
    });
    return map;
  }, [patientApptsData]);

  const selectedDoctorActiveAppt = useMemo(() => {
    if (!selectedDoctorId) return null;
    return activeApptByDoctorId.get(String(selectedDoctorId)) || null;
  }, [activeApptByDoctorId, selectedDoctorId]);

  const formatActiveApptDateSlot = (appt: Appointment | null) => {
    if (!appt) return "Scheduled";
    let datePart = "Scheduled";
    if (appt.scheduled_date && /^\d{4}-\d{2}-\d{2}$/.test(appt.scheduled_date)) {
      const [y, m, d] = appt.scheduled_date.split("-").map(Number);
      datePart = new Date(y, m - 1, d).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } else if (appt.start_time) {
      const dt = new Date(appt.start_time);
      if (!isNaN(dt.getTime())) {
        datePart = dt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
      }
    }
    const timePart =
      appt.time_slot ||
      (appt.start_time
        ? new Date(appt.start_time).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true })
        : "");
    return timePart ? `${datePart} • ${timePart}` : datePart;
  };

  // Compute set of booked slots on that date across all patients
  const bookedSlotsSet = useMemo(() => {
    const booked = new Set<string>();

    if (bookedSlotsData?.booked_slots && Array.isArray(bookedSlotsData.booked_slots)) {
      bookedSlotsData.booked_slots.forEach((slotLabel) => {
        if (slotLabel && String(slotLabel).trim()) {
          booked.add(String(slotLabel).trim());
        }
      });
    }

    if (slotsData?.slots && Array.isArray(slotsData.slots)) {
      slotsData.slots.forEach((s: TimeSlot) => {
        if (!s.is_available) {
          const label = formatIsoToSlotLabel(s.start_time);
          if (label) booked.add(label);
        }
      });
    }

    const appts = normalizeList<Appointment>(existingApptsData);

    appts.forEach((appt: Appointment) => {
      const matchesDate =
        !appt.scheduled_date || appt.scheduled_date === appointmentDate;
      if (
        matchesDate &&
        appt.status !== "CANCELLED" &&
        appt.status !== "NO_SHOW"
      ) {
        const label =
          (appt.time_slot && String(appt.time_slot).trim()) ||
          (appt.start_time ? formatIsoToSlotLabel(appt.start_time) : "");
        if (label) booked.add(label);
      }
    });

    return booked;
  }, [bookedSlotsData, slotsData, existingApptsData, appointmentDate]);

  // Clear selectedTimeSlot automatically if it becomes unavailable when changing dates/doctors
  useEffect(() => {
    if (selectedTimeSlot && bookedSlotsSet.has(selectedTimeSlot)) {
      setSelectedTimeSlot(null);
    }
  }, [bookedSlotsSet, selectedTimeSlot]);

  // Handle existing patient selection from dropdown
  const handleSelectPatient = (patient: Patient | null) => {
    setSelectedPatient(patient);
    if (patient) {
      setSelectedPatientId(patient.id);
    }
    setFieldError("patient", null);
  };

  // STEP 3: Confirm & Submit Validation
  const handleConfirmBooking = async () => {
    setSubmitError(null);
    setToastMessage(null);

    const newErrors: Record<string, string> = {};

    // 1. Validate Patient (for staff/admin, either select patient or enter walk-in details)
    if (!isPatientUser) {
      if (!selectedPatientId && !walkinData) {
        newErrors.patient = "Please select a patient or toggle Walk-in registration";
      }
      if (walkinData && !walkinData.firstName.trim()) {
        newErrors.walkinFirstName = "First name is required";
      }
      if (walkinData && !walkinData.phone.trim()) {
        newErrors.walkinPhone = "Phone number is required";
      }
    }

    // 2. Validate Doctor & Duplicate Active Booking
    if (!selectedDoctorId) {
      newErrors.doctorId = "Please select a consulting doctor";
    } else if (selectedDoctorActiveAppt) {
      const msg = `You already have an active appointment (${selectedDoctorActiveAppt.appointment_number}) with this doctor on ${formatActiveApptDateSlot(selectedDoctorActiveAppt)}. Please complete or cancel it before booking again.`;
      newErrors.doctorId = msg;
      setSubmitError(msg);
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

    await executeBookingSubmit();
  };

  const executeBookingSubmit = async () => {
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const dateTrimmed = (appointmentDate || "").trim();
      const dateMatch = dateTrimmed.match(/^(\d{4}-\d{2}-\d{2})/);
      if (!dateMatch) {
        setSubmitError("Please choose a valid appointment date (YYYY-MM-DD).");
        setIsSubmitting(false);
        return;
      }
      const normalizedDate = dateMatch[1];
      const exactSlot = (selectedTimeSlot || "").trim();
      if (!exactSlot) {
        setSubmitError("Please choose an available time slot.");
        setIsSubmitting(false);
        return;
      }
      const resolvedDoctorId = String(selectedDoctor?.id || selectedDoctorId);
      const { startIso, endIso } = convertSlotToIso(normalizedDate, exactSlot);

      if (selectedPatientId || isPatientUser) {
        const payload = {
          ...(selectedPatientId ? { patient_id: selectedPatientId } : {}),
          doctor_id: resolvedDoctorId,
          appointment_type: visitType === "FOLLOW_UP" ? "FOLLOW_UP" : "IN_PERSON",
          scheduled_date: normalizedDate,
          time_slot: exactSlot,
          start_time: startIso,
          end_time: endIso,
          reason_for_visit: chiefComplaint.trim(),
          internal_notes: internalNotes.trim() || null,
        };

        const res = await apiClient("/appointments", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setConfirmedToken(res);
      } else {
        const wd = walkinData;
        const adminPayload = {
          first_name: (wd?.firstName || "").trim(),
          last_name: (wd?.lastName || "Walk-in").trim(),
          phone: (wd?.phone || "").trim(),
          gender: wd?.gender || "MALE",
          date_of_birth: wd?.dateOfBirth || "1995-01-01",
          blood_group: "UNKNOWN",
          address_line: (wd?.address || "Dhaka, Bangladesh").trim(),
          emergency_contact_name: (wd?.emergencyName || `Attendant`).trim(),
          emergency_contact_relation: "Relative",
          emergency_contact_phone: (wd?.emergencyPhone || wd?.phone || "").trim(),
          doctor_id: resolvedDoctorId,
          appointment_date: normalizedDate,
          scheduled_date: normalizedDate,
          time_slot: exactSlot,
          start_time: startIso,
          end_time: endIso,
          visit_type: visitType === "FOLLOW_UP" ? "FOLLOW_UP" : "NEW_CONSULTATION",
          reason_for_visit: chiefComplaint.trim(),
        };

        const res2 = await apiClient("/appointments/admin-book", {
          method: "POST",
          body: JSON.stringify(adminPayload),
        });
        setConfirmedToken(res2);
      }

      const successRedirect = isPatientUser ? "/patient/dashboard" : "/dashboard/appointments";
      setToastMessage(
        isPatientUser
          ? "Appointment confirmed! Redirecting to your Patient Portal..."
          : "Appointment successfully registered! Redirecting to Appointments Desk..."
      );
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      queryClient.invalidateQueries({ queryKey: ["booked-slots"] });
      queryClient.invalidateQueries({ queryKey: ["patient-active-appointments"] });
      queryClient.invalidateQueries({ queryKey: ["clinical-patients"] });
      queryClient.invalidateQueries({ queryKey: ["doctor-slots"] });
      queryClient.invalidateQueries({ queryKey: ["live-queue"] });

      setTimeout(() => {
        router.push(successRedirect);
      }, 750);
    } catch (err: any) {
      console.error("Booking error:", err);
      const rawDetail =
        err?.response?.data?.detail ??
        err?.data?.detail ??
        err?.detail ??
        err?.message;
      const formattedDetail =
        typeof rawDetail === "string"
          ? rawDetail
          : Array.isArray(rawDetail)
          ? rawDetail.map((d: any) => d?.msg || JSON.stringify(d)).join("; ")
          : null;
      setSubmitError(
        formattedDetail ||
          "Failed to book appointment. Doctor may have an overlapping consultation in this slot. Please pick another slot."
      );
      setIsSubmitting(false);
    }
  };

  if (isAuthLoading || !isHydrated || (!user && !token)) {
    return (
      <div className="py-20 text-center">
        <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
        <p className="text-xs text-slate-400">Verifying session...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header Bar */}
      <div className="flex items-center gap-3">
        <BackButton fallbackHref={isStaffOrAdmin ? "/dashboard/appointments" : "/patient/dashboard"} />
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-slate-800">
            {isStaffOrAdmin ? "Appointment Booking Desk" : "Book Doctor Appointment"}
          </h1>
        </div>
        {selectedDoctor && (
          <button
            type="button"
            onClick={() => {
              setSelectedDoctorId(null);
              setSelectedTimeSlot(null);
              setAppointmentDate(getLocalDateYYYYMMDD());
              router.replace("/dashboard/appointments/book", { scroll: false });
            }}
            className="px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            ← Change Doctor
          </button>
        )}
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

      {confirmedToken && (
        <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-2xl text-center">
          <h2 className="text-xl font-bold text-emerald-800">Appointment Confirmed</h2>
          <p className="text-4xl font-black text-emerald-700 mt-2">Your Serial Number: #{confirmedToken.token_number ?? confirmedToken.serial_number}</p>
          <p className="text-sm mt-2">{confirmedToken.doctor_name} • {confirmedToken.department} • {confirmedToken.chamber_room}</p>
          <p className="text-sm">{confirmedToken.appointment_date} • {confirmedToken.time_slot}</p>
          <div className="flex gap-3 justify-center mt-4">
            <a href="/dashboard/patient/queue" className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium">View Live Queue Status</a>
            <a href="/dashboard/appointments" className="px-4 py-2 bg-white border border-emerald-600 text-emerald-700 rounded-lg text-sm font-medium">My Appointments</a>
          </div>
        </div>
      )}
      {submitError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3 text-rose-800 text-xs shadow-xs">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">{submitError}</p>
          </div>
        </div>
      )}

      {!selectedDoctor ? (
        <DoctorSlotSelectorStep
          doctors={doctors}
          loadingDoctors={loadingDoctors}
          selectedDoctorId={selectedDoctorId}
          onDoctorChange={setSelectedDoctorId}
          appointmentDate={appointmentDate}
          doctorLeaveOnDate={doctorLeaveOnDate ?? null}
          errors={errors}
          onError={(field, msg) => setFieldError(field, msg)}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8">
            <BookingDrawer
              isOpen={true}
              onClose={() => {}}
              doctor={selectedDoctor}
              patients={patientsList}
              loadingPatients={loadingPatients}
              selectedPatient={selectedPatient}
              onPatientChange={handleSelectPatient}
              preloadedPatient={preloadedPatient ?? null}
              queryPatientId={queryPatientId}
              isPatientUser={isPatientUser}
              onPatientError={(field, msg) => setFieldError(field, msg)}
              onWalkinDataChange={setWalkinData}
              appointmentDate={appointmentDate}
              minDate={dhakaToday}
              onDateChange={setAppointmentDate}
              selectedTimeSlot={selectedTimeSlot}
              onTimeSlotChange={setSelectedTimeSlot}
              visitType={visitType}
              onVisitTypeChange={setVisitType}
              chiefComplaint={chiefComplaint}
              onChiefComplaintChange={setChiefComplaint}
              internalNotes={internalNotes}
              onInternalNotesChange={setInternalNotes}
              isSubmitting={isSubmitting}
              doctorLeaveOnDate={doctorLeaveOnDate ?? null}
              selectedDoctorActiveAppt={selectedDoctorActiveAppt}
              errors={errors}
              onError={(field, msg) => setFieldError(field, msg)}
              onConfirm={handleConfirmBooking}
              slotsData={slotsData ?? null}
              loadingSlots={loadingSlots}
              bookedSlotsSet={bookedSlotsSet}
              bookingError={submitError}
            />
          </div>
          <div className="lg:col-span-4">
            <div className="sticky top-4 bg-white border border-slate-200 rounded-2xl p-4">
              <p className="text-sm font-bold text-slate-800 mb-2">{formatDoctorName(selectedDoctor.first_name, selectedDoctor.last_name)}</p>
              <p className="text-xs text-slate-500">{selectedDoctor.specialization || selectedDoctor.specialty}</p>
              <div className="mt-4 space-y-2 text-xs">
                <div className="flex justify-between"><span>Date</span><span>{appointmentDate}</span></div>
                <div className="flex justify-between"><span>Time</span><span>{selectedTimeSlot || "-"}</span></div>
                <div className="flex justify-between"><span>Visit</span><span>{visitType}</span></div>
              </div>
              <button
                type="button"
                onClick={handleConfirmBooking}
                disabled={isSubmitting}
                style={{ backgroundColor: "var(--brand-primary, #0A3161)" }}
                className="w-full mt-4 py-3 rounded-xl text-white text-sm font-bold"
              >
                Confirm Appointment
              </button>
            </div>
          </div>
        </div>
      )}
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
