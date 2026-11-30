"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { DoctorProfile, Patient, AvailableSlotsResponse, TimeSlot } from "@/types";
import { formatDoctorName, resolveImageUrl } from "@/lib/utils";
import { BackButton } from "@/components/ui/back-button";
import { PaymentSandboxModal } from "@/components/modals/PaymentSandboxModal";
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
  CreditCard,
  ShieldCheck,
  Banknote,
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

// Format local date parts cleanly as YYYY-MM-DD (avoids .toISOString() UTC date shift in +06:00)
function getLocalDateYYYYMMDD(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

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

// Convert slot string ("06:30 PM") + date string ("2026-11-30") to wall-clock ISO strings without UTC shift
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

  const startIso = `${dateStr}T${start24}:00`;
  const endIso = `${dateStr}T${endHStr}:${endMStr}:00`;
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

  // Form State
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(queryDoctorId);
  const [selectedPatientId, setSelectedPatientId] = useState<string>("");
  const [selectedPatient, setSelectedPatient] = useState<any | null>(null);
  const [appointmentDate, setAppointmentDate] = useState<string>(
    getLocalDateYYYYMMDD()
  );
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string | null>(null);
  const [visitType, setVisitType] = useState<string>("IN_PERSON");
  const [chiefComplaint, setChiefComplaint] = useState<string>("");
  const [internalNotes, setInternalNotes] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<string>("bKash");
  const [transactionRef, setTransactionRef] = useState<string>("");
  const [isSandboxOpen, setIsSandboxOpen] = useState<boolean>(false);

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

  // Doctor Search & Specialty Filter State
  const [doctorSearch, setDoctorSearch] = useState<string>("");
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>("All");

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

  // Dynamic Specialty Category Pills from loaded doctors
  const specialtyCategories = useMemo(() => {
    const set = new Set<string>();
    doctors.forEach((d) => {
      const spec = (d.specialization || (d as any).specialty || "").trim();
      if (spec) set.add(spec);
    });
    return ["All", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [doctors]);

  // Instant Client-Side Doctor Search + Category Filter
  const filteredDoctors = useMemo(() => {
    const q = doctorSearch.trim().toLowerCase();
    return doctors.filter((doc) => {
      const spec = (doc.specialization || (doc as any).specialty || "").trim();
      if (selectedSpecialty !== "All" && spec.toLowerCase() !== selectedSpecialty.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      const fullName = formatDoctorName(doc.first_name, doc.last_name).toLowerCase();
      return (
        fullName.includes(q) ||
        spec.toLowerCase().includes(q) ||
        (doc.chamber_location || "").toLowerCase().includes(q) ||
        (doc.qualifications || "").toLowerCase().includes(q)
      );
    });
  }, [doctors, doctorSearch, selectedSpecialty]);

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
    enabled: isPatientUser && !selectedPatientId,
    retry: false,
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

  // 6. Fetch Booked Slots across all patients for (selectedDoctorId, appointmentDate)
  const { data: bookedSlotsData } = useQuery<{ booked_slots: string[] }>({
    queryKey: ["booked-slots", selectedDoctorId, appointmentDate],
    queryFn: () =>
      apiClient<{ booked_slots: string[] }>("/appointments/booked-slots", {
        params: {
          doctor_id: selectedDoctorId,
          date: appointmentDate,
        },
      }),
    enabled: !!selectedDoctorId && !!appointmentDate && !doctorLeaveOnDate,
  });

  // 6b. Fetch Existing Appointments (staff/doctor context fallback)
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

  // 6b. Fetch selected patient's existing appointments to block duplicate active bookings per doctor
  const { data: patientApptsData } = useQuery<any>({
    queryKey: ["patient-active-appointments", selectedPatientId || (isPatientUser ? "me" : "none")],
    queryFn: () =>
      apiClient<any>("/appointments", {
        params: selectedPatientId ? { patient_id: selectedPatientId } : undefined,
      }),
    enabled: isPatientUser || !!selectedPatientId,
  });

  const activeApptByDoctorId = useMemo(() => {
    const map = new Map<string, any>();
    const list = Array.isArray(patientApptsData)
      ? patientApptsData
      : Array.isArray(patientApptsData?.items)
      ? patientApptsData.items
      : Array.isArray(patientApptsData?.data)
      ? patientApptsData.data
      : [];

    list.forEach((appt: any) => {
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

  const formatActiveApptDateSlot = (appt: any) => {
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

  // Generate interactive available time slots (parsing visiting hours with full-day fallback)
  const generatedSlots: string[] = useMemo(() => {
    if (!selectedDoctor) return DEFAULT_FALLBACK_SLOTS;
    const parsed = parseVisitingHoursToSlots(selectedDoctor.visiting_hours);
    return parsed.length >= 2 ? parsed : DEFAULT_FALLBACK_SLOTS;
  }, [selectedDoctor]);

  // Compute set of booked slots on that date across all patients
  const bookedSlotsSet = useMemo(() => {
    const booked = new Set<string>();

    // From dedicated cross-patient /appointments/booked-slots endpoint
    if (bookedSlotsData?.booked_slots && Array.isArray(bookedSlotsData.booked_slots)) {
      bookedSlotsData.booked_slots.forEach((slotLabel) => {
        if (slotLabel && String(slotLabel).trim()) {
          booked.add(String(slotLabel).trim());
        }
      });
    }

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

    // 1. Validate Patient (for staff/admin, either select patient or enter walk-in details)
    if (!isPatientUser) {
      if (!selectedPatientId && !isWalkinMode) {
        newErrors.patient = "Please select a patient or toggle Walk-in registration";
      }
      if (isWalkinMode && !walkinFirstName.trim()) {
        newErrors.walkinFirstName = "First name is required";
      }
      if (isWalkinMode && !walkinPhone.trim()) {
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

    const isCashPayment =
      paymentMethod === "Cash" || paymentMethod === "Cash Counter";
    const requiresSandbox =
      (selectedPatientId || isPatientUser) && !isCashPayment;

    if (requiresSandbox) {
      setIsSandboxOpen(true);
      return;
    }

    const resolvedCashRef =
      transactionRef.trim() ||
      (isCashPayment ? `CASH-${Date.now().toString().slice(-6)}` : null);

    await executeBookingSubmit({
      payment_method: isCashPayment ? "Cash" : paymentMethod,
      transaction_ref: resolvedCashRef,
      paid_amount: isCashPayment
        ? 0
        : Number(
            (selectedDoctor as any)?.consultation_fee_bdt ??
              selectedDoctor?.consultation_fee ??
              0
          ),
    });
  };

  const executeBookingSubmit = async (paymentOverride?: {
    payment_method: string;
    transaction_ref: string | null;
    paid_amount: number;
  }) => {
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
        const resolvedFee = Number(
          paymentOverride?.paid_amount ??
            (selectedDoctor as any)?.consultation_fee_bdt ??
            selectedDoctor?.consultation_fee ??
            0
        );
        // Standard Atomic Prepaid Booking via POST /api/v1/appointments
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
          payment_method: paymentOverride?.payment_method || paymentMethod,
          paid_amount: resolvedFee,
          transaction_ref:
            paymentOverride?.transaction_ref !== undefined
              ? paymentOverride.transaction_ref
              : transactionRef.trim() || null,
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
          doctor_id: resolvedDoctorId,
          appointment_date: normalizedDate,
          scheduled_date: normalizedDate,
          time_slot: exactSlot,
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

      // Success! Invalidate queries & redirect based on role
      const usedMethod = (paymentOverride?.payment_method || paymentMethod || "").toLowerCase();
      const bookedViaCashHold = usedMethod === "cash" || usedMethod === "cash counter";
      const successRedirect = isPatientUser ? "/patient/dashboard" : "/dashboard/appointments";
      setToastMessage(
        bookedViaCashHold
          ? "1-Hour Cash Hold created & invoice generated! Complete payment at Accounts Counter within 1 hour."
          : isPatientUser
          ? "Appointment confirmed! Redirecting to your Patient Portal..."
          : "Appointment successfully registered! Redirecting to Appointments Desk..."
      );
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      queryClient.invalidateQueries({ queryKey: ["booked-slots"] });
      queryClient.invalidateQueries({ queryKey: ["accounts-invoices"] });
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

          {/* Doctor Search Input & Dynamic Specialty Category Pills */}
          {!loadingDoctors && doctors.length > 0 && (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={doctorSearch}
                    onChange={(e) => setDoctorSearch(e.target.value)}
                    placeholder="Search doctor by name, specialty, or room..."
                    className="w-full pl-9 pr-8 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800 font-medium transition"
                  />
                  {doctorSearch && (
                    <button
                      type="button"
                      onClick={() => setDoctorSearch("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-full"
                      title="Clear doctor search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <span className="text-xs font-medium text-slate-600 tabular-nums">
                  Showing <strong className="text-slate-900">{filteredDoctors.length}</strong> of{" "}
                  <strong className="text-slate-900">{doctors.length}</strong> doctors
                </span>
              </div>

              {specialtyCategories.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {specialtyCategories.map((cat) => {
                    const active = selectedSpecialty === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedSpecialty(cat)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all duration-150 cursor-pointer ${
                          active
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-200"
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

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
            ) : filteredDoctors.length === 0 ? (
              <div className="col-span-full py-8 px-4 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 space-y-2.5">
                <p className="text-xs font-semibold text-slate-700">
                  No doctors match your current search or specialty filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDoctorSearch("");
                    setSelectedSpecialty("All");
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              filteredDoctors.map((doc) => {
                const isSelected = String(selectedDoctorId) === String(doc.id);
                const formattedName = formatDoctorName(doc.first_name, doc.last_name);
                const activeLeave = doc.confirmed_leaves?.find(
                  (l: any) =>
                    l.status === "APPROVED" &&
                    appointmentDate >= l.start_date &&
                    appointmentDate <= l.end_date
                );
                const hasLeave = !!activeLeave;
                const activeBooking = activeApptByDoctorId.get(String(doc.id));
                const hasActiveBooking = !!activeBooking;
                const isCardDisabled = hasLeave || hasActiveBooking;
                const initials = `${doc.first_name?.[0] || "D"}${doc.last_name?.[0] || "R"}`.toUpperCase();

                return (
                  <button
                    key={doc.id}
                    type="button"
                    disabled={isCardDisabled}
                    onClick={() => {
                      if (hasActiveBooking) return;
                      setSelectedDoctorId(String(doc.id));
                      setSelectedTimeSlot(null);
                      setErrors((prev) => ({ ...prev, doctorId: "" }));
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-all duration-200 flex flex-col justify-between gap-3 group relative ${
                      hasActiveBooking
                        ? "bg-amber-50/50 border-amber-300 opacity-85 cursor-not-allowed"
                        : isSelected
                        ? "bg-[var(--brand-soft-tint)]/80 border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/30 shadow-xs cursor-pointer"
                        : hasLeave
                        ? "bg-slate-50/80 border-slate-200 opacity-60 cursor-not-allowed"
                        : "interactive-card bg-white border-slate-200 shadow-2xs"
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
                        {hasActiveBooking && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 mt-1.5 max-w-full">
                            <AlertTriangle className="w-3 h-3 text-amber-700 shrink-0" />
                            <span className="truncate">
                              Active Booking Exists • {formatActiveApptDateSlot(activeBooking)}
                            </span>
                          </div>
                        )}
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

          {selectedDoctorActiveAppt && (
            <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-2.5 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Active Appointment Already Exists: </span>
                This patient already has an active appointment (
                <span className="font-mono font-bold">{selectedDoctorActiveAppt.appointment_number}</span>
                ) scheduled with this doctor on{" "}
                <strong>{formatActiveApptDateSlot(selectedDoctorActiveAppt)}</strong> (Status:{" "}
                <strong>{selectedDoctorActiveAppt.status}</strong>). Please complete or cancel it before booking again.
              </div>
            </div>
          )}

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
                  min={getLocalDateYYYYMMDD()}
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
                      className={`py-2 px-2.5 rounded-lg text-xs font-semibold border transition-all duration-150 flex items-center justify-center gap-1.5 ${
                        isSelected
                          ? "btn-brand-primary bg-[var(--brand-button,#047857)] text-white border-transparent shadow-xs ring-2 ring-[var(--brand-button,#047857)]/30 font-bold"
                          : isBooked
                          ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed line-through"
                          : "btn-brand-secondary bg-white text-slate-700 border-slate-200"
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>{slotStr}</span>
                      {isBooked && (
                        <span className="text-[10px] font-bold text-rose-500 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded no-underline ml-0.5">
                          Booked
                        </span>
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

        {/* PREPAID SLOT CHECKOUT CARD */}
        {(() => {
          const checkoutFee = Number(
            (selectedDoctor as any)?.consultation_fee_bdt ??
              selectedDoctor?.consultation_fee ??
              0
          );
          const methods = isStaffOrAdmin
            ? ["bKash", "Nagad", "SSLCommerz Online", "Card / POS", "Cash"]
            : ["bKash", "Nagad", "SSLCommerz Online", "Card / POS", "Cash"];
          return (
            <div className="bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/50 border border-emerald-200 rounded-xl p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-2xs">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Prepaid Slot Checkout &amp; Instant Confirmation
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Lock your selected consultation slot upfront — no waiting in billing queues
                    </p>
                  </div>
                </div>
                <div className="bg-white border border-emerald-200 rounded-xl px-4 py-2 text-right shadow-2xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Consultation Fee
                  </span>
                  <span className="text-lg font-black text-emerald-700 font-mono">
                    ৳{checkoutFee.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-2">
                    Select Payment Method <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {methods.map((method) => {
                      const active = paymentMethod === method;
                      return (
                        <button
                          key={method}
                          type="button"
                          onClick={() => setPaymentMethod(method)}
                          className={`interactive-card px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between transition ${
                            active
                              ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                              : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
                          }`}
                        >
                          <span className="truncate">{method}</span>
                          {active && <CheckCircle2 className="w-3.5 h-3.5 shrink-0 ml-1" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1.5">
                      Transaction ID / Reference{" "}
                      <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <div className="relative">
                      <Banknote className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                      <input
                        type="text"
                        value={transactionRef}
                        onChange={(e) => setTransactionRef(e.target.value)}
                        placeholder="e.g. TXN-984312 or POS Receipt #"
                        className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  {(paymentMethod === "Cash" || paymentMethod === "Cash Counter") && (
                    <div className="p-3 rounded-xl bg-amber-100/90 border border-amber-300 flex items-start gap-2 text-xs text-amber-950 font-medium">
                      <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        Selecting Cash generates an unpaid invoice and holds this slot for 1 hour. Please complete payment at the Accounts Counter within 1 hour or the slot will automatically cancel and release.
                      </span>
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-amber-50/90 border border-amber-200 flex items-start gap-2 text-[11px] text-amber-900">
                    <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Cancellation Policy:</strong> Pay now to lock your slot. Cancellations made at least{" "}
                      <strong>5 hours</strong> before the visit receive an{" "}
                      <strong>80% refund</strong> (৳{Math.round(checkoutFee * 0.8).toLocaleString()} refunded; 20% fee retained).
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* STEP 3: CONFIRM & SUBMIT ACTIONS */}
        <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => router.push(isPatientUser ? "/patient/dashboard" : "/dashboard/appointments")}
            className="btn-brand-secondary w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 transition-all duration-150 cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={isSubmitting || !!doctorLeaveOnDate || !!selectedDoctorActiveAppt}
            className="btn-brand-primary w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-sm hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Processing Payment &amp; Locking Slot...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {(() => {
                    const fee = Number(
                      (selectedDoctor as any)?.consultation_fee_bdt ??
                        selectedDoctor?.consultation_fee ??
                        0
                    );
                    if (paymentMethod === "Cash" || paymentMethod === "Cash Counter") {
                      return "Generate Cash Invoice & Hold Slot (1 Hr)";
                    }
                    return fee > 0
                      ? `Proceed to Pay ৳${fee.toLocaleString()}`
                      : "Proceed to Sandbox Checkout";
                  })()}
                </span>
              </>
            )}
          </button>
        </div>
      </form>

      <PaymentSandboxModal
        isOpen={isSandboxOpen}
        onClose={() => setIsSandboxOpen(false)}
        amount={Number(
          (selectedDoctor as any)?.consultation_fee_bdt ??
            selectedDoctor?.consultation_fee ??
            0
        )}
        initialMethod={paymentMethod}
        doctorName={selectedDoctor ? formatDoctorName(selectedDoctor) : undefined}
        appointmentSummary={
          selectedTimeSlot
            ? `${appointmentDate} • ${selectedTimeSlot}`
            : appointmentDate
        }
        onPaymentSuccess={(res) => {
          setIsSandboxOpen(false);
          setPaymentMethod(res.payment_method);
          setTransactionRef(res.transaction_ref);
          executeBookingSubmit({
            payment_method: res.payment_method,
            transaction_ref: res.transaction_ref,
            paid_amount: res.paid_amount,
          });
        }}
      />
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
