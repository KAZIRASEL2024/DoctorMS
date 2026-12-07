"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  ArrowUpDown,
  Bed,
  Calendar,
  CheckCircle,
  Clock,
  FileText,
  Lock,
  Printer,
  Share2,
  Stethoscope,
  UserCheck,
  X,
} from "lucide-react";
import { apiClient, apiFetch, buildApiUrl } from "@/lib/api-client";
import { useBranding } from "@/lib/branding-context";
import { useProfilePreview } from "@/context/profile-preview-context";
import { ReferralLabTestItem } from "@/types";
import { DoctorQueuePanel } from "@/components/doctor/DoctorQueuePanel";
import { ConsultationPrescriptionEditor } from "@/components/doctor/ConsultationPrescriptionEditor";
import { ReferDoctorModal } from "@/components/doctor/ReferDoctorModal";
import { PrintablePrescriptionModal } from "@/components/doctor/PrintablePrescriptionModal";
import {
  BedAssignmentType,
  ClinicBrandingExtended,
  DoctorAppointment,
  DoctorPrescriptionRecord,
  HospitalUnitOption,
  LabTestCatalogItem,
  MealTiming,
  MedicationItem,
  QueueTabKey,
  ReferralSuccessResult,
} from "@/components/doctor/types";

interface ConsultationResponse {
  id: string;
  prescription_code?: string;
}

interface CancelResponse {
  message?: string;
}

interface NoShowSwapResponse {
  message?: string;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg.length > 0) return msg;
  }
  return fallback;
}

export default function DoctorDashboard() {
  const queryClient = useQueryClient();
  const { settings } = useBranding();
  const { openPatientProfile } = useProfilePreview();

  // Queue tabs: Today (default), Checked-In, Completed, Upcoming / All
  const [activeTab, setActiveTab] = useState<QueueTabKey>("TODAY");
  const [searchQuery, setSearchQuery] = useState("");

  // Modal Consultation state
  const [selectedAppointment, setSelectedAppointment] = useState<DoctorAppointment | null>(null);
  const [isConsultModalOpen, setIsConsultModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [successBanner, setSuccessBanner] = useState<{
    message: string;
    rxCode?: string;
    rxId?: string;
  } | null>(null);

  // Prescription View/Print Modal state (for Completed tab)
  const [isPrescriptionModalOpen, setIsPrescriptionModalOpen] = useState(false);
  const [selectedPrescription, setSelectedPrescription] = useState<DoctorPrescriptionRecord | null>(null);

  // Clinical Summary Modal state
  const [isSummaryModalOpen, setIsSummaryModalOpen] = useState(false);
  const [selectedSummaryAppointment, setSelectedSummaryAppointment] = useState<DoctorAppointment | null>(null);

  // Form states for Consultation / Rx
  const [symptoms, setSymptoms] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [bedAssignment, setBedAssignment] = useState<BedAssignmentType>("OPD");
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [bpSystolic, setBpSystolic] = useState("");
  const [bpDiastolic, setBpDiastolic] = useState("");
  const [pulse, setPulse] = useState("");
  const [temperature, setTemperature] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [spo2, setSpo2] = useState("");
  const [generalAdvice, setGeneralAdvice] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [medicines, setMedicines] = useState<MedicationItem[]>([
    {
      medicine_name: "Tab. Napa Extra (Paracetamol 500mg + Caffeine 65mg)",
      dosage: "1 Tablet",
      frequency: "1-0-1",
      duration: "5 Days",
      meal_timing: "AFTER_MEAL",
      instructions: "Take after food with plenty of water",
    },
  ]);
  const [orderedLabTests, setOrderedLabTests] = useState<ReferralLabTestItem[]>([]);
  const [selectedCatalogLabId, setSelectedCatalogLabId] = useState<string>("");
  const [isReferModalOpen, setIsReferModalOpen] = useState(false);

  // Slot Management Modal state (Reschedule & No-Show Swap)
  const [isSlotModalOpen, setIsSlotModalOpen] = useState(false);
  const [slotTargetAppointment, setSlotTargetAppointment] = useState<DoctorAppointment | null>(null);
  const [slotActiveTab, setSlotActiveTab] = useState<"RESCHEDULE" | "SWAP">("RESCHEDULE");
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("");
  const [rescheduleReason, setRescheduleReason] = useState("Doctor rescheduled appointment slot");
  const [swapSelectedApptId, setSwapSelectedApptId] = useState("");
  const [noShowReason, setNoShowReason] = useState("Patient No-Show");
  const [isSlotSubmitting, setIsSlotSubmitting] = useState(false);
  const [slotActionFeedback, setSlotActionFeedback] = useState<string | null>(null);

  // Doctor 5-Hour Policy Cancellation Modal state
  const [cancelTargetAppt, setCancelTargetAppt] = useState<DoctorAppointment | null>(null);
  const [doctorCancelReason, setDoctorCancelReason] = useState("");
  const [isCancellingAppt, setIsCancellingAppt] = useState(false);
  const [doctorCancelError, setDoctorCancelError] = useState<string | null>(null);

  // Date & Time formatting helpers
  const formatBookedSlot = (dateStr: string) => {
    if (!dateStr) return "N/A";
    const d = new Date(dateStr);
    const dateFormatted = d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "Asia/Dhaka",
    });
    const timeFormatted = d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Dhaka",
    });
    return `${dateFormatted} • ${timeFormatted}`;
  };

  const getAppointmentDateTime = (appt: DoctorAppointment): Date | null => {
    if (!appt) return null;
    if (appt.scheduled_date && /^\d{4}-\d{2}-\d{2}$/.test(appt.scheduled_date) && appt.time_slot) {
      const [y, m, d] = appt.scheduled_date.split("-").map(Number);
      const match = appt.time_slot.trim().toUpperCase().match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/);
      if (match) {
        let h = parseInt(match[1], 10);
        const min = parseInt(match[2], 10);
        const mer = match[3];
        if (mer === "PM" && h < 12) h += 12;
        if (mer === "AM" && h === 12) h = 0;
        // Build a Dhaka-local time and attach explicit +06:00 offset so
        // new Date() interprets it correctly regardless of browser timezone.
        const iso = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}T${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}:00+06:00`;
        return new Date(iso);
      }
    }
    if (appt.start_time) {
      const mIso = appt.start_time.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
      if (mIso) {
        // Preserve the explicit offset from the ISO string; new Date() respects it.
        return new Date(appt.start_time);
      }
      const parsed = new Date(appt.start_time);
      return isNaN(parsed.getTime()) ? null : parsed;
    }
    return null;
  };

  const getHoursUntilVisit = (appt: DoctorAppointment): number => {
    const dt = getAppointmentDateTime(appt);
    if (!dt) return 0;
    return (dt.getTime() - Date.now()) / (1000 * 60 * 60);
  };

  const formatRemainingWindowLabel = (hours: number): string => {
    if (hours <= 0) return "Visit time has passed";
    const totalMins = Math.floor(hours * 60);
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    return `${h}h ${m}m remaining — eligible under 5-hour rule`;
  };

  const openDoctorCancelModal = (appt: DoctorAppointment) => {
    setCancelTargetAppt(appt);
    setDoctorCancelReason("");
    setDoctorCancelError(null);
  };

  const handleConfirmDoctorCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetAppt) return;
    setIsCancellingAppt(true);
    setDoctorCancelError(null);
    try {
      const res = await apiClient<CancelResponse>(`/appointments/${cancelTargetAppt.id}/cancel`, {
        method: "POST",
        body: JSON.stringify({
          cancellation_reason: doctorCancelReason.trim() || null,
        }),
      });
      queryClient.invalidateQueries({ queryKey: ["doctor-appointments"] });
      queryClient.invalidateQueries({ queryKey: ["doctor-live-queue"] });
      refetch();
      setIsSlotModalOpen(false);
      setCancelTargetAppt(null);
      setSuccessBanner({
        message:
          res?.message || `Appointment ${cancelTargetAppt.appointment_number} cancelled cleanly.`,
      });
      setTimeout(() => setSuccessBanner(null), 7000);
    } catch (err: unknown) {
      setDoctorCancelError(getErrorMessage(err, "Cancellation window closed or request failed."));
    } finally {
      setIsCancellingAppt(false);
    }
  };

  const isSlotLocked = (startTime: string, status?: string) => {
    if (status === "CHECKED_IN" || status === "IN_CONSULTATION" || status === "COMPLETED") return false;
    if (!startTime) return false;
    const slotTime = new Date(startTime).getTime();
    const now = Date.now();
    // Allow grace window of 5 minutes before scheduled slot
    return slotTime > now + 5 * 60 * 1000;
  };

  const getLockBadgeText = (startTime: string) => {
    if (!startTime) return "Locked";
    const d = new Date(startTime);
    const now = new Date();
    const isSameDay = d.toLocaleDateString("en-US", { timeZone: "Asia/Dhaka" }) === now.toLocaleDateString("en-US", { timeZone: "Asia/Dhaka" });
    const timeFormatted = d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Dhaka",
    });
    if (isSameDay) {
      return `Locked until ${timeFormatted}`;
    }
    const dateFormatted = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "Asia/Dhaka" });
    return `Locked until ${dateFormatted}, ${timeFormatted}`;
  };

  const openSlotManagement = (appt: DoctorAppointment) => {
    setSlotTargetAppointment(appt);
    setSlotActiveTab("RESCHEDULE");
    setSlotActionFeedback(null);
    const d = new Date();
    const pad = (n: number) => n.toString().padStart(2, "0");
    setRescheduleDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
    setRescheduleTime(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
    setRescheduleReason("Doctor rescheduled appointment slot");
    setSwapSelectedApptId("");
    setNoShowReason("Patient No-Show");
    setIsSlotModalOpen(true);
  };

  const handleMoveToNow = () => {
    const d = new Date();
    const pad = (n: number) => n.toString().padStart(2, "0");
    setRescheduleDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
    setRescheduleTime(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
    setRescheduleReason("Doctor moved slot to now for immediate consultation");
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotTargetAppointment || !rescheduleDate || !rescheduleTime) return;
    setIsSlotSubmitting(true);
    try {
      // Preserve explicit +06:00 (Asia/Dhaka) offset so the backend stores the
      // correct local time instead of shifting via toISOString() UTC conversion.
      const newStartIso = `${rescheduleDate}T${rescheduleTime}:00+06:00`;
      await apiClient(`/appointments/${slotTargetAppointment.id}/reschedule`, {
        method: "POST",
        body: JSON.stringify({
          new_start_time: newStartIso,
          reason: rescheduleReason,
        }),
      });
      queryClient.invalidateQueries({ queryKey: ["doctor-appointments"] });
      queryClient.invalidateQueries({ queryKey: ["doctor-live-queue"] });
      refetch();
      setSlotActionFeedback("Appointment successfully rescheduled! Slot updated.");
      setTimeout(() => {
        setIsSlotModalOpen(false);
        setSlotActionFeedback(null);
      }, 1200);
    } catch (err: unknown) {
      alert(`Reschedule failed: ${getErrorMessage(err, "Could not update slot")}`);
    } finally {
      setIsSlotSubmitting(false);
    }
  };

  const handleNoShowSwapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotTargetAppointment) return;
    setIsSlotSubmitting(true);
    try {
      const res = await apiClient<NoShowSwapResponse>(
        `/appointments/${slotTargetAppointment.id}/no-show-swap`,
        {
          method: "POST",
          body: JSON.stringify({
            swap_with_appointment_id: swapSelectedApptId || null,
            cancellation_reason: noShowReason || "Patient No-Show",
          }),
        }
      );
      queryClient.invalidateQueries({ queryKey: ["doctor-appointments"] });
      queryClient.invalidateQueries({ queryKey: ["doctor-live-queue"] });
      refetch();
      setSlotActionFeedback(res.message || "No-show processed and slot reassigned!");
      setTimeout(() => {
        setIsSlotModalOpen(false);
        setSlotActionFeedback(null);
      }, 1200);
    } catch (err: unknown) {
      alert(`No-Show & Swap failed: ${getErrorMessage(err, "Failed to process request")}`);
    } finally {
      setIsSlotSubmitting(false);
    }
  };

  // Fetch all appointments for the logged-in doctor
  const { data: allAppointments = [], refetch, isLoading } = useQuery<DoctorAppointment[]>({
    queryKey: ["doctor-appointments"],
    queryFn: () => apiClient<DoctorAppointment[]>("/appointments"),
    refetchInterval: 5000,
  });

  // Fetch hospital units for ward/cabin disposition assignment
  const { data: hospitalUnits = [] } = useQuery<HospitalUnitOption[]>({
    queryKey: ["hospital-units"],
    queryFn: () => apiClient<HospitalUnitOption[]>("/units"),
  });

  // Fetch prescriptions for Completed tab & viewing/printing
  const { data: prescriptionsList = [] } = useQuery<DoctorPrescriptionRecord[]>({
    queryKey: ["prescriptions-list"],
    queryFn: () => apiClient<DoctorPrescriptionRecord[]>("/prescriptions"),
    refetchInterval: 8000,
  });

  // Fetch hospital diagnostic lab tests catalog
  const { data: labCatalog = [] } = useQuery<LabTestCatalogItem[]>({
    queryKey: ["public-lab-tests"],
    queryFn: () => apiClient<LabTestCatalogItem[]>("/public/lab-tests").catch(() => []),
  });

  const getLocalDateStr = (d = new Date()) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const todayDateStr = getLocalDateStr();
  const todayStr = todayDateStr;

  // Today's appointments sorted chronologically by start_time
  const todayAppointments = allAppointments
    .filter(
      (a) =>
        a.start_time &&
        (a.start_time.startsWith(todayDateStr) || a.start_time.split("T")[0] === todayDateStr)
    )
    .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

  const todayCompleted = todayAppointments.filter((a) => a.status === "COMPLETED");
  const todayCheckedIn = todayAppointments.filter((a) => a.status === "CHECKED_IN");
  const todayActive = todayAppointments.filter(
    (a) => a.status !== "COMPLETED" && a.status !== "CANCELLED" && a.status !== "NO_SHOW"
  );

  const upcomingAppointments = allAppointments
    .filter((a) => {
      if (!a.start_time) return false;
      const isPast = new Date(a.start_time).getTime() < new Date(`${todayDateStr}T00:00:00`).getTime();
      const isToday =
        a.start_time.startsWith(todayDateStr) || a.start_time.split("T")[0] === todayDateStr;
      return (
        !isPast &&
        !isToday &&
        a.status !== "COMPLETED" &&
        a.status !== "CANCELLED" &&
        a.status !== "NO_SHOW"
      );
    })
    .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

  // Determine Smart Hero Card Patient
  let heroPatient: DoctorAppointment | null =
    todayAppointments.find((a) => a.status === "IN_CONSULTATION") ||
    allAppointments.find(
      (a) => a.status === "IN_CONSULTATION" && a.start_time?.startsWith(todayDateStr)
    ) ||
    null;
  let heroMode: "IN_CONSULTATION" | "CURRENT_SLOT" | "UPCOMING_FALLBACK" | "ALL_DONE" =
    "IN_CONSULTATION";

  if (heroPatient) {
    heroMode = "IN_CONSULTATION";
  } else if (todayActive.length > 0) {
    heroMode = "CURRENT_SLOT";
    const checkedIn = todayActive.find((a) => a.status === "CHECKED_IN");
    heroPatient = checkedIn || todayActive[0];
  } else if (upcomingAppointments.length > 0) {
    heroMode = "UPCOMING_FALLBACK";
    heroPatient = upcomingAppointments[0];
  } else {
    heroMode = "ALL_DONE";
    heroPatient = null;
  }

  // Quick check-in handler
  const handleCheckIn = async (appt: DoctorAppointment) => {
    try {
      await apiClient(`/appointments/${appt.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "CHECKED_IN" }),
      });
      queryClient.invalidateQueries({ queryKey: ["doctor-appointments"] });
      queryClient.invalidateQueries({ queryKey: ["doctor-live-queue"] });
      queryClient.invalidateQueries({ queryKey: ["all-appointments"] });
      queryClient.invalidateQueries({ queryKey: ["live-queue"] });
      refetch();
    } catch (err: unknown) {
      alert(`Check-in failed: ${getErrorMessage(err, "Could not update status")}`);
    }
  };

  const openPrescriptionModalForAppt = async (appt: DoctorAppointment) => {
    const rx = prescriptionsList.find(
      (p) =>
        p.appointment_id === appt.id ||
        (p.patient_id === appt.patient_id && p.doctor_id === appt.doctor_id) ||
        p.patient_id === appt.patient_id
    );
    if (rx) {
      setSelectedPrescription(rx);
      setIsPrescriptionModalOpen(true);
    } else {
      try {
        const fetched = await apiClient<DoctorPrescriptionRecord[]>(
          `/prescriptions?patient_id=${appt.patient_id}`
        );
        if (fetched && fetched.length > 0) {
          setSelectedPrescription(fetched[0]);
          setIsPrescriptionModalOpen(true);
        } else {
          const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : "";
          window.open(buildApiUrl("/prescriptions", { token: token || "" }), "_blank");
        }
      } catch {
        const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : "";
        window.open(buildApiUrl("/prescriptions", { token: token || "" }), "_blank");
      }
    }
  };

  const openClinicalSummary = (appt: DoctorAppointment) => {
    setSelectedSummaryAppointment(appt);
    setIsSummaryModalOpen(true);
  };

  const printPrescriptionDirect = (rxId: string) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : "";
    window.open(buildApiUrl(`/prescriptions/${rxId}/print-html`, { token: token || "" }), "_blank");
  };

  const downloadPrescriptionPdf = async (rxId: string, code: string) => {
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : "";
      const activeClinicId =
        typeof window !== "undefined" ? localStorage.getItem("active_clinic_id") : "";
      const res = await apiFetch(`/prescriptions/${rxId}/pdf`, {
        params: { token: token || "" },
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(activeClinicId ? { "X-Clinic-ID": activeClinicId } : {}),
        },
      });
      if (!res.ok) throw new Error("Failed to download PDF");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${code || "prescription"}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch {
      const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : "";
      window.open(buildApiUrl(`/prescriptions/${rxId}/pdf`, { token: token || "" }), "_blank");
    }
  };

  // Open Consultation Modal
  const openConsultation = async (appt: DoctorAppointment) => {
    if (isSlotLocked(appt.start_time, appt.status)) {
      alert(
        `Slot is locked until ${formatBookedSlot(appt.start_time)}. Please use 'Manage Slot / Swap' to reschedule if seeing the patient now.`
      );
      return;
    }

    setSelectedAppointment(appt);
    const vit = (appt.carried_forward_vitals || {}) as Record<string, string | number | null | undefined>;
    const validBed = ["OPD", "BED", "CABIN", "ICU", "CCU"].includes(
      String(appt.carried_forward_bed_assignment || "").toUpperCase()
    )
      ? (String(appt.carried_forward_bed_assignment).toUpperCase() as BedAssignmentType)
      : "OPD";

    setSymptoms(appt.carried_forward_symptoms || appt.reason_for_visit || "");
    setDiagnosis(appt.carried_forward_diagnosis || "");
    setBedAssignment(validBed);
    setBpSystolic(String(vit.systolic ?? vit.blood_pressure_systolic ?? "120"));
    setBpDiastolic(String(vit.diastolic ?? vit.blood_pressure_diastolic ?? "80"));
    setPulse(String(vit.pulse ?? vit.heart_rate_bpm ?? "74"));
    setTemperature(String(vit.temp ?? vit.temperature_f ?? "98.6"));
    setWeightKg(String(vit.weight ?? vit.weight_kg ?? "68"));
    setHeightCm(String(vit.height ?? vit.height_cm ?? "172"));
    setSpo2(String(vit.spo2_percent ?? "98"));
    setGeneralAdvice(
      appt.carried_forward_advice ||
        "Rest adequately, drink plenty of fluids, and take medications as directed."
    );

    // Set follow up date to 7 days later
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);
    setFollowUpDate(futureDate.toISOString().split("T")[0]);

    if (
      Array.isArray(appt.carried_forward_medications) &&
      appt.carried_forward_medications.length > 0
    ) {
      const validTimings: MealTiming[] = [
        "BEFORE_MEAL",
        "AFTER_MEAL",
        "WITH_MEAL",
        "BEDTIME",
        "EMPTY_STOMACH",
      ];
      setMedicines(
        appt.carried_forward_medications.map((m) => {
          const upper = String(m.meal_timing || "").toUpperCase() as MealTiming;
          const normalizedTiming: MealTiming = validTimings.includes(upper)
            ? upper
            : "AFTER_MEAL";
          return {
            medicine_name: m.medicine_name || "",
            dosage: m.dosage || "1 Tablet",
            frequency: m.frequency || "1-0-1",
            duration: m.duration || "5 Days",
            meal_timing: normalizedTiming,
            instructions: m.instructions || "Take after meals",
          };
        })
      );
    } else {
      setMedicines([
        {
          medicine_name: "Tab. Napa Extra (Paracetamol 500mg)",
          dosage: "1 Tablet",
          frequency: "1-0-1",
          duration: "5 Days",
          meal_timing: "AFTER_MEAL",
          instructions: "Take after meals",
        },
      ]);
    }

    setOrderedLabTests(
      Array.isArray(appt.carried_forward_lab_tests) ? appt.carried_forward_lab_tests : []
    );
    setSelectedCatalogLabId("");

    if (appt.status !== "IN_CONSULTATION" && appt.status !== "COMPLETED") {
      try {
        await apiClient(`/appointments/${appt.id}/status`, {
          method: "PATCH",
          params: { new_status: "IN_CONSULTATION" },
        });
        refetch();
      } catch (err) {
        console.error("Failed to update status to IN_CONSULTATION", err);
      }
    }

    setIsConsultModalOpen(true);
  };

  // Medicine items handlers
  const addMedicineRow = () => {
    setMedicines((prev) => [
      ...prev,
      {
        medicine_name: "",
        dosage: "1 Tablet",
        frequency: "1-0-1",
        duration: "5 Days",
        meal_timing: "AFTER_MEAL",
        instructions: "Take after meals",
      },
    ]);
  };

  const removeMedicineRow = (index: number) => {
    setMedicines((prev) => prev.filter((_, i) => i !== index));
  };

  const updateMedicine = (index: number, field: keyof MedicationItem, val: string) => {
    setMedicines((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: val } : row))
    );
  };

  // Save Consultation & Digital Prescription
  const handleSaveAndReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAppointment) return;

    setIsSaving(true);
    try {
      const payload = {
        appointment_id: selectedAppointment.id,
        symptoms: symptoms || selectedAppointment.reason_for_visit || "Routine consultation",
        diagnosis: diagnosis || "Clinical evaluation completed",
        bed_assignment: bedAssignment,
        vitals: {
          blood_pressure_systolic: bpSystolic ? Number(bpSystolic) : null,
          blood_pressure_diastolic: bpDiastolic ? Number(bpDiastolic) : null,
          heart_rate_bpm: pulse ? Number(pulse) : null,
          temperature_f: temperature ? Number(temperature) : null,
          weight_kg: weightKg ? Number(weightKg) : null,
          height_cm: heightCm ? Number(heightCm) : null,
          spo2_percent: spo2 ? Number(spo2) : null,
        },
        general_advice: generalAdvice,
        follow_up_date: followUpDate || null,
        items: medicines
          .filter((m) => m.medicine_name.trim().length > 0)
          .map((m) => ({
            medicine_name: m.medicine_name.trim(),
            dosage: m.dosage || "1 Tablet",
            frequency: m.frequency || "1-0-1",
            duration: m.duration || "5 Days",
            meal_timing: m.meal_timing || "AFTER_MEAL",
            instructions: m.instructions || "",
          })),
        lab_tests: orderedLabTests.map((lt) => ({
          lab_test_id: lt.lab_test_id || null,
          test_name: lt.test_name,
          test_code: lt.test_code || null,
          fee_bdt: Number(lt.fee_bdt || 0),
          notes: lt.notes || null,
        })),
      };

      const result = await apiClient<ConsultationResponse>("/prescriptions/consultation", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (selectedUnitId && selectedAppointment.patient_id) {
        try {
          await apiClient(`/units/${selectedUnitId}/assign`, {
            method: "POST",
            body: JSON.stringify({
              patient_id: selectedAppointment.patient_id,
              doctor_id: selectedAppointment.doctor_id,
              notes: `Admitted during consultation for ${diagnosis || symptoms || "clinical treatment"}`,
            }),
          });
          queryClient.invalidateQueries({ queryKey: ["hospital-units"] });
        } catch (unitErr) {
          console.error("Failed to auto-assign unit", unitErr);
        }
      }

      queryClient.invalidateQueries({ queryKey: ["doctor-appointments"] });
      queryClient.invalidateQueries({ queryKey: ["doctor-live-queue"] });
      queryClient.invalidateQueries({ queryKey: ["prescriptions-list"] });
      refetch();

      setIsConsultModalOpen(false);
      setSuccessBanner({
        message: `Treatment completed & prescription issued for ${selectedAppointment.patient_name || selectedAppointment.patient?.first_name || "Patient"}!`,
        rxCode: result.prescription_code,
        rxId: result.id,
      });

      setTimeout(() => setSuccessBanner(null), 8000);
    } catch (err: unknown) {
      alert(`Error saving treatment: ${getErrorMessage(err, "Failed to submit prescription")}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Filtered Appointments based on the 4 tabs
  const filteredAppointments = allAppointments
    .filter((appt) => {
      if (!appt.start_time) return false;
      const isToday =
        appt.start_time.startsWith(todayDateStr) || appt.start_time.split("T")[0] === todayDateStr;
      const isPast =
        new Date(appt.start_time).getTime() < new Date(`${todayDateStr}T00:00:00`).getTime();

      if (activeTab === "TODAY") {
        if (!isToday) return false;
      } else if (activeTab === "CHECKED_IN") {
        if (!isToday || appt.status !== "CHECKED_IN") return false;
      } else if (activeTab === "COMPLETED") {
        if (appt.status !== "COMPLETED") return false;
        if (!isToday && todayCompleted.length > 0) return false;
      } else if (activeTab === "UPCOMING") {
        if (
          isPast ||
          isToday ||
          appt.status === "COMPLETED" ||
          appt.status === "CANCELLED" ||
          appt.status === "NO_SHOW"
        )
          return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const pName = (
          appt.patient_name ||
          `${appt.patient?.first_name || ""} ${appt.patient?.last_name || ""}`
        ).toLowerCase();
        const pMrn = (appt.patient_mrn || appt.patient?.mrn || "").toLowerCase();
        const pPhone = (appt.patient_phone || appt.patient?.phone || "").toLowerCase();
        const reason = (appt.reason_for_visit || "").toLowerCase();
        const num = (appt.appointment_number || "").toLowerCase();
        return (
          pName.includes(q) ||
          pMrn.includes(q) ||
          pPhone.includes(q) ||
          reason.includes(q) ||
          num.includes(q)
        );
      }

      return true;
    })
    .sort((a, b) => {
      if (activeTab === "COMPLETED") {
        return new Date(b.start_time).getTime() - new Date(a.start_time).getTime();
      }
      return new Date(a.start_time).getTime() - new Date(b.start_time).getTime();
    });

  return (
    <div className="space-y-6">
      {/* Success Notification Banner */}
      {successBanner && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 flex items-center justify-between text-emerald-800 animate-fadeIn">
          <div className="flex items-center gap-3">
            <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <div>
              <p className="text-sm font-semibold">{successBanner.message}</p>
              {successBanner.rxCode && (
                <p className="text-xs text-emerald-700">
                  Prescription Code:{" "}
                  <span className="font-mono font-bold">{successBanner.rxCode}</span> (Digital RX
                  visible in patient portal)
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {successBanner.rxId && (
              <button
                type="button"
                onClick={() => printPrescriptionDirect(successBanner.rxId!)}
                className="px-3 py-1 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-semibold shadow-xs flex items-center gap-1 transition cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print A4 Rx</span>
              </button>
            )}
            <Link
              href="/dashboard/prescriptions"
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm transition"
            >
              View in Prescriptions
            </Link>
            <button
              onClick={() => setSuccessBanner(null)}
              className="p-1 text-emerald-600 hover:text-emerald-800 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-[#0B192C] via-slate-900 to-emerald-950 rounded-3xl p-6 text-white shadow-[0_10px_30px_-8px_rgba(11,25,44,0.35)] border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
            Clinical Practice Portal
          </span>
          <h1 className="!text-white text-2xl sm:text-3xl font-extrabold tracking-tight mt-2">
            Doctor Consultation Workspace
          </h1>
          <p className="text-sm text-slate-200 mt-1.5 leading-relaxed max-w-2xl">
            Review appointments, record vitals, write electronic prescriptions, and assign hospital
            wards/cabins in real-time.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/dashboard/units"
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-2 transition"
          >
            <Bed className="w-4 h-4" /> Hospital Units (Bed/Cabin/ICU/CCU)
          </Link>
          <Link
            href="/dashboard/prescriptions"
            className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold border border-white/20 transition flex items-center gap-2"
          >
            <FileText className="w-4 h-4" /> All Prescriptions
          </Link>
          <Link
            href="/dashboard/doctor/schedule"
            className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold border border-white/20 transition"
          >
            Manage Shifts
          </Link>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Waiting in Queue
            </span>
            <div className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tabular-nums">
              {todayActive.length}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {todayCheckedIn.length} checked-in ready, {todayActive.length - todayCheckedIn.length}{" "}
              scheduled
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100/60">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Consulted Today
            </span>
            <div className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tabular-nums">
              {todayCompleted.length}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">Completed consultations</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100/60">
            <CheckCircle className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Total Today
            </span>
            <div className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tabular-nums">
              {todayAppointments.length}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">Booked for today</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100/60">
            <Calendar className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Smart Current Patient In Consultation / Scheduled Slot Spotlight */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-2">
          <div className="flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-emerald-600" />
            <h2 className="font-bold text-slate-800 text-base">
              {heroMode === "IN_CONSULTATION"
                ? "Current Patient In Consultation"
                : heroMode === "CURRENT_SLOT"
                ? "Current / Next Scheduled Patient (Today)"
                : heroMode === "UPCOMING_FALLBACK"
                ? "Next Upcoming Appointment (Future Schedule)"
                : "OPD Consultation Queue Spotlight"}
            </h2>
          </div>
          <div>
            {heroMode === "IN_CONSULTATION" ? (
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 animate-pulse flex items-center gap-1.5 border border-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-600"></span> LIVE SESSION IN PROGRESS
              </span>
            ) : heroMode === "CURRENT_SLOT" && heroPatient ? (
              heroPatient.status === "CHECKED_IN" ? (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1.5 shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-ping"></span>
                  Checked-In at Reception (Ready in Waiting Area)
                </span>
              ) : (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  Awaiting Arrival (Scheduled Slot)
                </span>
              )
            ) : null}
          </div>
        </div>

        {heroPatient ? (
          <div
            className={`mt-5 flex flex-col md:flex-row md:items-center justify-between gap-6 p-5 rounded-2xl border transition ${
              heroMode === "IN_CONSULTATION"
                ? "bg-emerald-50/70 border-emerald-200"
                : heroPatient.status === "CHECKED_IN"
                ? "bg-emerald-50/40 border-emerald-200"
                : "bg-amber-50/50 border-amber-200"
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono font-bold text-slate-800 bg-white border border-slate-200 px-2.5 py-0.5 rounded shadow-2xs">
                  {heroPatient.appointment_number}
                </span>
                {heroPatient.serial_code && (
                  <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded">
                    {heroPatient.serial_code}
                  </span>
                )}
                {heroPatient.is_referral && (
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-800 bg-indigo-100 border border-indigo-300 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 shadow-2xs">
                    <Share2 className="w-3 h-3 text-indigo-600" />
                    {heroPatient.patient_condition_badge || "REFERRED PATIENT"}
                  </span>
                )}
                <span className="text-xs font-mono bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded">
                  MRN: {heroPatient.patient_mrn || heroPatient.patient?.mrn || "N/A"}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-white/90 border border-emerald-200 px-2.5 py-0.5 rounded text-xs">
                  <Calendar className="w-3 h-3 text-emerald-700" />
                  {formatBookedSlot(heroPatient.start_time)}
                </span>
                {heroPatient.status === "CHECKED_IN" ? (
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300">
                    ✓ Arrived &amp; Checked-In
                  </span>
                ) : heroPatient.status === "IN_CONSULTATION" ? (
                  <span className="text-[11px] font-bold text-emerald-800 bg-emerald-200 px-2 py-0.5 rounded-full">
                    With Doctor
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300">
                    Awaiting Arrival
                  </span>
                )}
              </div>

              <h3 className="text-xl font-bold text-slate-900">
                <button
                  type="button"
                  onClick={() =>
                    openPatientProfile(heroPatient!.patient_id || heroPatient!.patient_mrn, {
                      name: heroPatient!.patient_name || heroPatient!.patient?.first_name,
                      mrn: heroPatient!.patient_mrn || heroPatient!.patient?.mrn,
                      phone: heroPatient!.patient_phone || heroPatient!.patient?.phone,
                      gender: heroPatient!.patient_gender || heroPatient!.patient?.gender,
                    })
                  }
                  className="hover:text-emerald-700 hover:underline text-left cursor-pointer"
                >
                  {heroPatient.patient_name ||
                    `${heroPatient.patient?.first_name || ""} ${heroPatient.patient?.last_name || ""}`.trim() ||
                    "Patient"}
                </button>
              </h3>

              {heroPatient.is_referral && (
                <div className="px-3 py-2 rounded-xl bg-indigo-50/90 border border-indigo-200 text-xs text-indigo-900 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-bold inline-flex items-center gap-1">
                    <Share2 className="w-3.5 h-3.5 text-indigo-600" />
                    Referred by {heroPatient.referred_by_doctor_name || "Referring Doctor"}
                  </span>
                  {heroPatient.referral_reason && (
                    <span className="text-indigo-800">• Note: {heroPatient.referral_reason}</span>
                  )}
                  {((heroPatient.carried_forward_medications?.length || 0) > 0 ||
                    (heroPatient.carried_forward_lab_tests?.length || 0) > 0) && (
                    <span className="text-[11px] font-semibold bg-white px-2 py-0.5 rounded-md border border-indigo-200 text-indigo-700">
                      Handover: {heroPatient.carried_forward_medications?.length || 0} Rx Med(s),{" "}
                      {heroPatient.carried_forward_lab_tests?.length || 0} Lab Test(s)
                    </span>
                  )}
                </div>
              )}

              <p className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
                {heroPatient.patient_age && (
                  <>
                    <span>
                      Age: <strong>{heroPatient.patient_age} yrs</strong>
                    </span>
                    <span>•</span>
                  </>
                )}
                <span>
                  Gender:{" "}
                  <strong>{heroPatient.patient_gender || heroPatient.patient?.gender || "N/A"}</strong>
                </span>
                <span>•</span>
                <span>
                  Phone:{" "}
                  <strong>{heroPatient.patient_phone || heroPatient.patient?.phone || "N/A"}</strong>
                </span>
              </p>

              {heroPatient.reason_for_visit && (
                <p className="text-xs text-slate-700 bg-white/80 border border-slate-200/80 px-3 py-1.5 rounded-lg inline-block mt-0.5">
                  <span className="font-semibold text-slate-900">Reason / Complaint:</span>{" "}
                  {heroPatient.reason_for_visit}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {heroMode === "IN_CONSULTATION" ? (
                <>
                  <button
                    onClick={() => openConsultation(heroPatient!)}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl shadow-sm flex items-center gap-2 transition cursor-pointer"
                  >
                    <Stethoscope className="w-4 h-4" /> Continue Consultation &amp; Prescription{" "}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openSlotManagement(heroPatient!)}
                    title="Manage Slot / Swap"
                    className="p-2.5 text-slate-600 hover:text-sky-700 hover:bg-white bg-slate-100 border border-slate-200 rounded-xl transition cursor-pointer"
                  >
                    <ArrowUpDown className="w-4 h-4" />
                  </button>
                </>
              ) : isSlotLocked(heroPatient.start_time, heroPatient.status) ? (
                <>
                  <button
                    disabled
                    className="px-4 py-2.5 bg-slate-200 text-slate-500 text-xs font-bold rounded-xl cursor-not-allowed flex items-center gap-2 border border-slate-300"
                    title={`Locked until ${formatBookedSlot(heroPatient.start_time)}`}
                  >
                    <Lock className="w-4 h-4 text-slate-400" />{" "}
                    {getLockBadgeText(heroPatient.start_time)}
                  </button>
                  <button
                    type="button"
                    onClick={() => openSlotManagement(heroPatient!)}
                    className="px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-2 transition cursor-pointer"
                  >
                    <ArrowUpDown className="w-4 h-4" /> Manage Slot / Swap
                  </button>
                </>
              ) : (
                <>
                  {heroPatient.status === "SCHEDULED" && (
                    <button
                      type="button"
                      onClick={() => handleCheckIn(heroPatient!)}
                      className="px-3.5 py-2.5 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4 text-sky-600" /> Mark Checked-In
                    </button>
                  )}
                  <button
                    onClick={() => openConsultation(heroPatient!)}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl shadow-sm flex items-center gap-2 transition cursor-pointer"
                  >
                    <Stethoscope className="w-4 h-4" /> Call Patient &amp; Write Treatment
                  </button>
                  <button
                    type="button"
                    onClick={() => openSlotManagement(heroPatient!)}
                    title="Manage Slot / Swap"
                    className="p-2.5 text-slate-600 hover:text-sky-700 hover:bg-white bg-slate-100 border border-slate-200 rounded-xl transition cursor-pointer"
                  >
                    <ArrowUpDown className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="py-10 text-center text-slate-400 text-sm space-y-1">
            <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-80" />
            <p className="font-semibold text-slate-700">All consultations for today are complete</p>
            <p className="text-xs text-slate-500">
              OPD queue is clear. New incoming bookings will appear automatically.
            </p>
          </div>
        )}
      </div>

      {/* Appointments Queue Table (Extracted Component) */}
      <DoctorQueuePanel
        activeTab={activeTab}
        onTabChange={setActiveTab}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        isLoading={isLoading}
        filteredAppointments={filteredAppointments}
        todayCount={todayAppointments.length}
        checkedInCount={todayCheckedIn.length}
        completedCount={todayCompleted.length}
        upcomingCount={upcomingAppointments.length}
        todayStr={todayStr}
        formatBookedSlot={formatBookedSlot}
        isSlotLocked={isSlotLocked}
        getLockBadgeText={getLockBadgeText}
        getHoursUntilVisit={getHoursUntilVisit}
        onOpenPatientProfile={(idOrMrn, meta) => openPatientProfile(idOrMrn, meta)}
        onCheckIn={handleCheckIn}
        onOpenConsultation={openConsultation}
        onOpenPrescriptionModal={openPrescriptionModalForAppt}
        onOpenClinicalSummary={openClinicalSummary}
        onOpenSlotManagement={openSlotManagement}
        onOpenDoctorCancelModal={openDoctorCancelModal}
      />

      {/* Consultation & E-Rx Editor Modal (Extracted Component) */}
      <ConsultationPrescriptionEditor
        isOpen={isConsultModalOpen}
        appointment={selectedAppointment}
        isSaving={isSaving}
        symptoms={symptoms}
        onSymptomsChange={setSymptoms}
        diagnosis={diagnosis}
        onDiagnosisChange={setDiagnosis}
        bedAssignment={bedAssignment}
        onBedAssignmentChange={setBedAssignment}
        selectedUnitId={selectedUnitId}
        onSelectedUnitIdChange={setSelectedUnitId}
        hospitalUnits={hospitalUnits}
        bpSystolic={bpSystolic}
        onBpSystolicChange={setBpSystolic}
        bpDiastolic={bpDiastolic}
        onBpDiastolicChange={setBpDiastolic}
        pulse={pulse}
        onPulseChange={setPulse}
        temperature={temperature}
        onTemperatureChange={setTemperature}
        weightKg={weightKg}
        onWeightKgChange={setWeightKg}
        heightCm={heightCm}
        onHeightCmChange={setHeightCm}
        spo2={spo2}
        onSpo2Change={setSpo2}
        generalAdvice={generalAdvice}
        onGeneralAdviceChange={setGeneralAdvice}
        followUpDate={followUpDate}
        onFollowUpDateChange={setFollowUpDate}
        medicines={medicines}
        onAddMedicine={addMedicineRow}
        onRemoveMedicine={removeMedicineRow}
        onUpdateMedicine={updateMedicine}
        orderedLabTests={orderedLabTests}
        onAddLabTest={(item) => setOrderedLabTests((prev) => [...prev, item])}
        onRemoveLabTest={(idx) =>
          setOrderedLabTests((prev) => prev.filter((_, i) => i !== idx))
        }
        labCatalog={labCatalog}
        selectedCatalogLabId={selectedCatalogLabId}
        onSelectCatalogLabId={setSelectedCatalogLabId}
        formatBookedSlot={formatBookedSlot}
        onClose={() => setIsConsultModalOpen(false)}
        onOpenRefer={() => {
          setIsConsultModalOpen(false);
          setIsReferModalOpen(true);
        }}
        onSubmit={handleSaveAndReturn}
      />

      {/* Manage Slot / Swap Modal */}
      {isSlotModalOpen && slotTargetAppointment && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-slate-200 overflow-hidden my-auto animate-fadeIn">
            <div className="p-4 sm:p-5 bg-gradient-to-r from-sky-800 to-slate-900 text-white flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                    Schedule Slot Management
                  </span>
                  <span className="bg-sky-500/20 text-sky-200 px-2 py-0.5 rounded text-[11px] font-mono">
                    {slotTargetAppointment.appointment_number}
                  </span>
                </div>
                <h3 className="text-base font-bold mt-1">
                  {slotTargetAppointment.patient_name ||
                    `${slotTargetAppointment.patient?.first_name || ""} ${slotTargetAppointment.patient?.last_name || ""}`.trim() ||
                    "Patient"}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-sky-300" />
                  Current Slot: {formatBookedSlot(slotTargetAppointment.start_time)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsSlotModalOpen(false)}
                className="p-2 text-slate-300 hover:text-white rounded-xl hover:bg-white/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex border-b border-slate-200 bg-slate-50 px-4 pt-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSlotActiveTab("RESCHEDULE");
                  setSlotActionFeedback(null);
                }}
                className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
                  slotActiveTab === "RESCHEDULE"
                    ? "border-sky-600 text-sky-700 bg-white rounded-t-lg"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Calendar className="w-3.5 h-3.5" /> Option A: Reschedule Slot
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlotActiveTab("SWAP");
                  setSlotActionFeedback(null);
                }}
                className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
                  slotActiveTab === "SWAP"
                    ? "border-rose-600 text-rose-700 bg-white rounded-t-lg"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <ArrowUpDown className="w-3.5 h-3.5" /> Option B: No-Show &amp; Swap
              </button>
            </div>

            {slotTargetAppointment.status !== "COMPLETED" &&
              slotTargetAppointment.status !== "IN_CONSULTATION" &&
              slotTargetAppointment.status !== "CANCELLED" && (
                <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600 font-medium">
                    5-Hour Advance Cancellation Policy:
                  </span>
                  {getHoursUntilVisit(slotTargetAppointment) >= 5 ? (
                    <button
                      type="button"
                      onClick={() => openDoctorCancelModal(slotTargetAppointment)}
                      className="px-3 py-1 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 font-bold text-xs inline-flex items-center gap-1 transition cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" /> Cancel Visit (80% Refund)
                    </button>
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-semibold text-[11px] inline-flex items-center gap-1">
                      <Lock className="w-3 h-3 text-amber-700" /> Cancel Locked (&lt; 5h before visit)
                    </span>
                  )}
                </div>
              )}

            {slotActionFeedback && (
              <div className="m-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{slotActionFeedback}</span>
              </div>
            )}

            {slotActiveTab === "RESCHEDULE" ? (
              <form onSubmit={handleRescheduleSubmit} className="p-5 space-y-4">
                <div className="p-3.5 bg-sky-50/70 border border-sky-100 rounded-xl space-y-2">
                  <p className="text-xs text-sky-900 font-medium">
                    Move this appointment to current time to{" "}
                    <strong>unlock consultation immediately</strong>, or shift to a new appointment
                    date &amp; time.
                  </p>
                  <button
                    type="button"
                    onClick={handleMoveToNow}
                    className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition"
                  >
                    ⚡ Move to Current Time (Unlock Immediately)
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Appointment Date
                    </label>
                    <input
                      type="date"
                      required
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Start Time
                    </label>
                    <input
                      type="time"
                      required
                      value={rescheduleTime}
                      onChange={(e) => setRescheduleTime(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Reschedule Reason
                  </label>
                  <input
                    type="text"
                    value={rescheduleReason}
                    onChange={(e) => setRescheduleReason(e.target.value)}
                    placeholder="e.g. Doctor requested early slot / Patient arrived early"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsSlotModalOpen(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSlotSubmitting}
                    className="px-5 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-bold shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isSlotSubmitting ? "Updating..." : "Save Rescheduled Slot"}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleNoShowSwapSubmit} className="p-5 space-y-4">
                <div className="p-3.5 bg-rose-50/70 border border-rose-100 rounded-xl space-y-1">
                  <p className="text-xs text-rose-900 font-semibold">
                    Mark absent patient as No-Show &amp; swap another patient into this slot:
                  </p>
                  <p className="text-[11px] text-rose-700">
                    Current patient ({slotTargetAppointment.patient_name || "Patient"}) will be
                    marked as Cancelled (No-Show). The selected waiting patient will take over this
                    exact time slot and unlock immediately.
                  </p>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Cancellation / No-Show Reason
                  </label>
                  <input
                    type="text"
                    value={noShowReason}
                    onChange={(e) => setNoShowReason(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Select Waiting / Upcoming Patient to Swap In
                  </label>
                  <select
                    value={swapSelectedApptId}
                    onChange={(e) => setSwapSelectedApptId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                  >
                    <option value="">-- Do not swap (Just cancel as No-Show) --</option>
                    {allAppointments
                      .filter(
                        (a) =>
                          a.id !== slotTargetAppointment.id &&
                          (a.status === "SCHEDULED" ||
                            a.status === "PENDING" ||
                            a.status === "CHECKED_IN")
                      )
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.patient_name || a.patient?.first_name || "Patient"} (
                          {a.patient_mrn || "MRN-N/A"}) - {formatBookedSlot(a.start_time)}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsSlotModalOpen(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSlotSubmitting}
                    className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isSlotSubmitting ? "Processing..." : "Confirm No-Show & Swap"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Official Hospital E-Rx Prescription PDF Modal (Extracted Component) */}
      <PrintablePrescriptionModal
        isOpen={isPrescriptionModalOpen}
        prescription={selectedPrescription}
        branding={settings as ClinicBrandingExtended}
        onClose={() => setIsPrescriptionModalOpen(false)}
        onPrintDirect={printPrescriptionDirect}
        onDownloadPdf={downloadPrescriptionPdf}
      />

      {/* Clinical Summary Modal */}
      {isSummaryModalOpen && selectedSummaryAppointment && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-slate-200 overflow-hidden my-auto animate-fadeIn">
            <div className="p-4 bg-gradient-to-r from-emerald-800 to-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Activity className="w-5 h-5 text-emerald-300" />
                <h3 className="font-bold text-base text-white">Clinical Encounter Summary</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSummaryModalOpen(false)}
                className="p-1 text-white/70 hover:text-white rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700">
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                    {selectedSummaryAppointment.appointment_number}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                    ✓ Completed
                  </span>
                </div>
                <h4 className="text-base font-bold text-slate-900 mt-1">
                  {selectedSummaryAppointment.patient_name ||
                    selectedSummaryAppointment.patient?.first_name ||
                    "Patient"}
                </h4>
                <p className="text-slate-500 flex items-center gap-2">
                  <span>
                    MRN:{" "}
                    {selectedSummaryAppointment.patient_mrn ||
                      selectedSummaryAppointment.patient?.mrn ||
                      "N/A"}
                  </span>
                  <span>•</span>
                  <span>
                    {selectedSummaryAppointment.patient_gender ||
                      selectedSummaryAppointment.patient?.gender ||
                      "N/A"}
                  </span>
                  <span>•</span>
                  <span>
                    Phone:{" "}
                    {selectedSummaryAppointment.patient_phone ||
                      selectedSummaryAppointment.patient?.phone ||
                      "N/A"}
                  </span>
                </p>
              </div>

              <div className="space-y-2">
                <div>
                  <span className="text-slate-500 font-medium block">Consultation Date &amp; Time</span>
                  <span className="font-semibold text-slate-800">
                    {formatBookedSlot(selectedSummaryAppointment.start_time)}
                  </span>
                </div>

                <div>
                  <span className="text-slate-500 font-medium block">
                    Chief Complaint / Reason for Visit
                  </span>
                  <span className="font-semibold text-slate-800 bg-slate-50 p-2.5 rounded-lg border border-slate-200 block mt-0.5">
                    {selectedSummaryAppointment.reason_for_visit || "General Medical Checkup"}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsSummaryModalOpen(false);
                    openPatientProfile(
                      selectedSummaryAppointment.patient_id || selectedSummaryAppointment.patient_mrn,
                      {
                        name:
                          selectedSummaryAppointment.patient_name ||
                          selectedSummaryAppointment.patient?.first_name,
                        mrn:
                          selectedSummaryAppointment.patient_mrn ||
                          selectedSummaryAppointment.patient?.mrn,
                        phone:
                          selectedSummaryAppointment.patient_phone ||
                          selectedSummaryAppointment.patient?.phone,
                        gender:
                          selectedSummaryAppointment.patient_gender ||
                          selectedSummaryAppointment.patient?.gender,
                      }
                    );
                  }}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition cursor-pointer"
                >
                  View Full Profile
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSummaryModalOpen(false);
                      openPrescriptionModalForAppt(selectedSummaryAppointment);
                    }}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                  >
                    <FileText className="w-4 h-4" /> View Prescription PDF
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Doctor-to-Doctor Clinical Referral Modal (Extracted Component) */}
      <ReferDoctorModal
        isOpen={isReferModalOpen}
        onClose={() => setIsReferModalOpen(false)}
        appointment={selectedAppointment}
        diagnosis={diagnosis}
        symptoms={symptoms}
        vitals={{
          systolic: bpSystolic,
          diastolic: bpDiastolic,
          pulse,
          temp: temperature,
          weight: weightKg,
          height: heightCm,
        }}
        bedAssignment={bedAssignment}
        generalAdvice={generalAdvice}
        medicines={medicines}
        orderedLabTests={orderedLabTests}
        onSuccess={(refResult: ReferralSuccessResult) => {
          queryClient.invalidateQueries({ queryKey: ["doctor-appointments"] });
          queryClient.invalidateQueries({ queryKey: ["doctor-live-queue"] });
          queryClient.invalidateQueries({ queryKey: ["prescriptions-list"] });
          refetch();
          setSuccessBanner({
            message: `Clinical referral confirmed for ${
              selectedAppointment?.patient_name || "Patient"
            } -> ${refResult?.doctor_name || "Target Specialist"}!`,
          });
          setTimeout(() => setSuccessBanner(null), 8000);
        }}
      />

      {/* Doctor 5-Hour Rule Cancellation Confirmation Modal */}
      {cancelTargetAppt && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-rose-200 overflow-hidden animate-fadeIn">
            <div className="bg-gradient-to-r from-rose-700 to-rose-600 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="w-5 h-5 text-rose-100" />
                <div>
                  <h3 className="text-base font-bold">Cancel Patient Appointment</h3>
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

            <form onSubmit={handleConfirmDoctorCancel} className="p-5 space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5 text-xs">
                <p className="font-bold text-slate-900 text-sm">
                  Patient:{" "}
                  {cancelTargetAppt.patient_name ||
                    `${cancelTargetAppt.patient?.first_name || ""} ${cancelTargetAppt.patient?.last_name || ""}`.trim() ||
                    "Patient"}
                </p>
                <p className="text-slate-600 flex items-center gap-1.5 font-semibold">
                  <Clock className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{formatBookedSlot(cancelTargetAppt.start_time)}</span>
                </p>
                <div className="pt-1">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    {formatRemainingWindowLabel(getHoursUntilVisit(cancelTargetAppt))}
                  </span>
                </div>
              </div>

              {(() => {
                const paidAmt = Number(
                  cancelTargetAppt.paid_amount ?? cancelTargetAppt.consultation_fee_bdt ?? 0
                );
                const refundAmt = Math.round(paidAmt * 0.8 * 100) / 100;
                const deductionAmt = Math.round(paidAmt * 0.2 * 100) / 100;
                return (
                  <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between font-bold text-amber-950">
                      <span>80% Cancellation Refund Preview</span>
                      <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                        5-Hour Policy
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

              {doctorCancelError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{doctorCancelError}</span>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Cancellation Note (Optional)
                </label>
                <textarea
                  rows={2}
                  value={doctorCancelReason}
                  onChange={(e) => setDoctorCancelReason(e.target.value)}
                  placeholder="e.g. Emergency surgery schedule change, patient requested postponement..."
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
                  disabled={isCancellingAppt}
                  className="clickable-trigger px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs transition disabled:opacity-50"
                >
                  {isCancellingAppt ? "Cancelling..." : "Confirm Cancellation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
