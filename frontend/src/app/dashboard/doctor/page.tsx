"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { Appointment } from "@/types";
import {
  Stethoscope,
  Users,
  CheckCircle,
  Clock,
  Calendar,
  FileText,
  Activity,
  ArrowRight,
  Search,
  Plus,
  Trash2,
  Heart,
  Thermometer,
  Bed,
  AlertCircle,
  X,
  Printer,
  ShieldCheck,
  Lock,
  ArrowUpDown,
  Download,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { useBranding } from "@/lib/branding-context";
import { useProfilePreview } from "@/context/profile-preview-context";
import { resolveImageUrl } from "@/lib/utils";

interface MedicationItem {
  medicine_name: string;
  dosage: string;
  frequency: string;
  duration: string;
  meal_timing: "BEFORE_MEAL" | "AFTER_MEAL" | "WITH_MEAL" | "BEDTIME" | "EMPTY_STOMACH";
  instructions: string;
}

export default function DoctorDashboard() {
  const queryClient = useQueryClient();
  const { settings } = useBranding();
  const { openPatientProfile } = useProfilePreview();

  // Queue tabs: Today (default), Checked-In, Completed, Upcoming / All
  const [activeTab, setActiveTab] = useState<"TODAY" | "CHECKED_IN" | "COMPLETED" | "UPCOMING">("TODAY");
  const [searchQuery, setSearchQuery] = useState("");

  // Modal Consultation state
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [isConsultModalOpen, setIsConsultModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [successBanner, setSuccessBanner] = useState<{ message: string; rxCode?: string; rxId?: string } | null>(null);

  // Prescription View/Print Modal state (for Completed tab)
  const [isPrescriptionModalOpen, setIsPrescriptionModalOpen] = useState(false);
  const [selectedPrescription, setSelectedPrescription] = useState<any | null>(null);

  // Clinical Summary Modal state
  const [isSummaryModalOpen, setIsSummaryModalOpen] = useState(false);
  const [selectedSummaryAppointment, setSelectedSummaryAppointment] = useState<Appointment | null>(null);

  // Form states for Consultation / Rx
  const [symptoms, setSymptoms] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [bedAssignment, setBedAssignment] = useState<"OPD" | "BED" | "CABIN" | "ICU" | "CCU">("OPD");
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

  // Slot Management Modal state (Reschedule & No-Show Swap)
  const [isSlotModalOpen, setIsSlotModalOpen] = useState(false);
  const [slotTargetAppointment, setSlotTargetAppointment] = useState<Appointment | null>(null);
  const [slotActiveTab, setSlotActiveTab] = useState<"RESCHEDULE" | "SWAP">("RESCHEDULE");
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("");
  const [rescheduleReason, setRescheduleReason] = useState("Doctor rescheduled appointment slot");
  const [swapSelectedApptId, setSwapSelectedApptId] = useState("");
  const [noShowReason, setNoShowReason] = useState("Patient No-Show");
  const [isSlotSubmitting, setIsSlotSubmitting] = useState(false);
  const [slotActionFeedback, setSlotActionFeedback] = useState<string | null>(null);

  // Date & Time formatting helpers
  const formatBookedSlot = (dateStr: string) => {
    if (!dateStr) return "N/A";
    const d = new Date(dateStr);
    const dateFormatted = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    const timeFormatted = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
    return `${dateFormatted} • ${timeFormatted}`;
  };

  const isSlotLocked = (start_time: string, status?: string) => {
    if (status === "CHECKED_IN" || status === "IN_CONSULTATION" || status === "COMPLETED") return false;
    if (!start_time) return false;
    const slotTime = new Date(start_time).getTime();
    const now = Date.now();
    // Allow grace window of 5 minutes before scheduled slot
    return slotTime > now + 5 * 60 * 1000;
  };

  const getLockBadgeText = (start_time: string) => {
    if (!start_time) return "Locked";
    const d = new Date(start_time);
    const now = new Date();
    const isSameDay = d.toDateString() === now.toDateString();
    const timeFormatted = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
    if (isSameDay) {
      return `Locked until ${timeFormatted}`;
    }
    const dateFormatted = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return `Locked until ${dateFormatted}, ${timeFormatted}`;
  };

  const openSlotManagement = (appt: Appointment) => {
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
      const newStartIso = new Date(`${rescheduleDate}T${rescheduleTime}:00`).toISOString();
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
    } catch (err: any) {
      alert(`Reschedule failed: ${err.message || "Could not update slot"}`);
    } finally {
      setIsSlotSubmitting(false);
    }
  };

  const handleNoShowSwapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotTargetAppointment) return;
    setIsSlotSubmitting(true);
    try {
      const res = await apiClient<any>(`/appointments/${slotTargetAppointment.id}/no-show-swap`, {
        method: "POST",
        body: JSON.stringify({
          swap_with_appointment_id: swapSelectedApptId || null,
          cancellation_reason: noShowReason || "Patient No-Show",
        }),
      });
      queryClient.invalidateQueries({ queryKey: ["doctor-appointments"] });
      queryClient.invalidateQueries({ queryKey: ["doctor-live-queue"] });
      refetch();
      setSlotActionFeedback(res.message || "No-show processed and slot reassigned!");
      setTimeout(() => {
        setIsSlotModalOpen(false);
        setSlotActionFeedback(null);
      }, 1200);
    } catch (err: any) {
      alert(`No-Show & Swap failed: ${err.message || "Failed to process request"}`);
    } finally {
      setIsSlotSubmitting(false);
    }
  };

  // Fetch all appointments for the logged-in doctor
  const { data: allAppointments = [], refetch, isLoading } = useQuery({
    queryKey: ["doctor-appointments"],
    queryFn: () => apiClient<Appointment[]>("/appointments"),
    refetchInterval: 5000,
  });

  // Fetch hospital units for ward/cabin disposition assignment
  const { data: hospitalUnits = [] } = useQuery<any[]>({
    queryKey: ["hospital-units"],
    queryFn: () => apiClient<any[]>("/units"),
  });

  // Fetch prescriptions for Completed tab & viewing/printing
  const { data: prescriptionsList = [] } = useQuery<any[]>({
    queryKey: ["prescriptions-list"],
    queryFn: () => apiClient<any[]>("/prescriptions"),
    refetchInterval: 8000,
  });

  const getLocalDateStr = (d = new Date()) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const todayDateStr = getLocalDateStr();

  // Today's appointments sorted chronologically by start_time
  const todayAppointments = allAppointments
    .filter((a) => a.start_time && (a.start_time.startsWith(todayDateStr) || a.start_time.split("T")[0] === todayDateStr))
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
      const isToday = a.start_time.startsWith(todayDateStr) || a.start_time.split("T")[0] === todayDateStr;
      return !isPast && !isToday && a.status !== "COMPLETED" && a.status !== "CANCELLED" && a.status !== "NO_SHOW";
    })
    .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

  // Determine Smart Hero Card Patient:
  // Priority 1: In Consultation
  let heroPatient = todayAppointments.find((a) => a.status === "IN_CONSULTATION") ||
                    allAppointments.find((a) => a.status === "IN_CONSULTATION" && a.start_time?.startsWith(todayDateStr));
  let heroMode: "IN_CONSULTATION" | "CURRENT_SLOT" | "UPCOMING_FALLBACK" | "ALL_DONE" = "IN_CONSULTATION";

  if (heroPatient) {
    heroMode = "IN_CONSULTATION";
  } else if (todayActive.length > 0) {
    heroMode = "CURRENT_SLOT";
    // Priority 2: checked-in patient ready for current/upcoming slot, else first scheduled patient today
    const checkedIn = todayActive.find((a) => a.status === "CHECKED_IN");
    heroPatient = checkedIn || todayActive[0];
  } else if (upcomingAppointments.length > 0) {
    heroMode = "UPCOMING_FALLBACK";
    heroPatient = upcomingAppointments[0];
  } else {
    heroMode = "ALL_DONE";
    heroPatient = null;
  }

  // Quick check-in handler for receptionist & doctor synchronization
  const handleCheckIn = async (appt: Appointment) => {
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
    } catch (err: any) {
      alert(`Check-in failed: ${err.message || "Could not update status"}`);
    }
  };

  const openPrescriptionModalForAppt = async (appt: Appointment) => {
    const rx = prescriptionsList.find(
      (p) => p.appointment_id === appt.id || (p.patient_id === appt.patient_id && p.doctor_id === appt.doctor_id) || p.patient_id === appt.patient_id
    );
    if (rx) {
      setSelectedPrescription(rx);
      setIsPrescriptionModalOpen(true);
    } else {
      try {
        const fetched = await apiClient<any[]>(`/prescriptions?patient_id=${appt.patient_id}`);
        if (fetched && fetched.length > 0) {
          setSelectedPrescription(fetched[0]);
          setIsPrescriptionModalOpen(true);
        } else {
          const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : "";
          window.open(`/api/v1/prescriptions?token=${token || ""}`, "_blank");
        }
      } catch {
        const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : "";
        window.open(`/api/v1/prescriptions?token=${token || ""}`, "_blank");
      }
    }
  };

  const openClinicalSummary = (appt: Appointment) => {
    setSelectedSummaryAppointment(appt);
    setIsSummaryModalOpen(true);
  };

  const printPrescriptionDirect = (rxId: string) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : "";
    window.open(`/api/v1/prescriptions/${rxId}/print-html?token=${token || ""}`, "_blank");
  };

  const downloadPrescriptionPdf = async (rxId: string, code: string) => {
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : "";
      const activeClinicId = typeof window !== "undefined" ? localStorage.getItem("active_clinic_id") : "";
      const res = await fetch(`/api/v1/prescriptions/${rxId}/pdf?token=${token || ""}`, {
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
      window.open(`/api/v1/prescriptions/${rxId}/pdf?token=${token || ""}`, "_blank");
    }
  };

  // Open Consultation Modal
  const openConsultation = async (appt: Appointment) => {
    if (isSlotLocked(appt.start_time, appt.status)) {
      alert(`Slot is locked until ${formatBookedSlot(appt.start_time)}. Please use 'Manage Slot / Swap' to reschedule if seeing the patient now.`);
      return;
    }

    setSelectedAppointment(appt);
    setSymptoms(appt.reason_for_visit || "");
    setDiagnosis("");
    setBedAssignment("OPD");
    setBpSystolic("120");
    setBpDiastolic("80");
    setPulse("74");
    setTemperature("98.6");
    setWeightKg("68");
    setHeightCm("172");
    setSpo2("98");
    setGeneralAdvice("Rest adequately, drink plenty of fluids, and take medications as directed.");
    
    // Set follow up date to 7 days later
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);
    setFollowUpDate(futureDate.toISOString().split("T")[0]);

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

    // Update appointment status to IN_CONSULTATION if it is still SCHEDULED or CHECKED_IN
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
    setMedicines([
      ...medicines,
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
    setMedicines(medicines.filter((_, i) => i !== index));
  };

  const updateMedicine = (index: number, field: keyof MedicationItem, val: string) => {
    const updated = [...medicines];
    updated[index] = { ...updated[index], [field]: val };
    setMedicines(updated);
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
      };

      const result = await apiClient<any>("/prescriptions/consultation", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      // If doctor selected a specific hospital unit, assign it to patient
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

      // Invalidate queries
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

      // Auto-dismiss banner after 8s
      setTimeout(() => setSuccessBanner(null), 8000);
    } catch (err: any) {
      alert(`Error saving treatment: ${err.message || "Failed to submit prescription"}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Filtered Appointments based on the 4 restructured tabs: TODAY, CHECKED_IN, COMPLETED, UPCOMING
  const filteredAppointments = allAppointments.filter((appt) => {
    if (!appt.start_time) return false;
    const isToday = appt.start_time.startsWith(todayDateStr) || appt.start_time.split("T")[0] === todayDateStr;
    const isPast = new Date(appt.start_time).getTime() < new Date(`${todayDateStr}T00:00:00`).getTime();

    // Tab filter
    if (activeTab === "TODAY") {
      if (!isToday) return false;
    } else if (activeTab === "CHECKED_IN") {
      if (!isToday || appt.status !== "CHECKED_IN") return false;
    } else if (activeTab === "COMPLETED") {
      if (appt.status !== "COMPLETED") return false;
      if (!isToday && todayCompleted.length > 0) return false;
    } else if (activeTab === "UPCOMING") {
      if (isPast || isToday || appt.status === "COMPLETED" || appt.status === "CANCELLED" || appt.status === "NO_SHOW") return false;
    }

    // Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const pName = (appt.patient_name || `${appt.patient?.first_name || ""} ${appt.patient?.last_name || ""}`).toLowerCase();
      const pMrn = (appt.patient_mrn || appt.patient?.mrn || "").toLowerCase();
      const pPhone = (appt.patient_phone || appt.patient?.phone || "").toLowerCase();
      const reason = (appt.reason_for_visit || "").toLowerCase();
      const num = (appt.appointment_number || "").toLowerCase();
      return pName.includes(q) || pMrn.includes(q) || pPhone.includes(q) || reason.includes(q) || num.includes(q);
    }

    return true;
  }).sort((a, b) => {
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
                  Prescription Code: <span className="font-mono font-bold">{successBanner.rxCode}</span> (Digital RX visible in patient portal)
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {successBanner.rxId && (
              <button
                type="button"
                onClick={() => {
                  const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : "";
                  window.open(`/api/v1/prescriptions/${successBanner.rxId}/print-html?token=${token || ""}`, "_blank");
                }}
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
      <div className="bg-gradient-to-r from-emerald-800 to-slate-900 rounded-2xl p-6 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
            Clinical Practice Portal
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">Doctor Consultation Workspace</h1>
          <p className="text-sm text-slate-200 mt-1">
            Review appointments, record vitals, write electronic prescriptions, and assign hospital wards/cabins in real-time.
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
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Waiting in Queue</span>
            <div className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tabular-nums">{todayActive.length}</div>
            <p className="text-[11px] text-slate-500 mt-0.5">{todayCheckedIn.length} checked-in ready, {todayActive.length - todayCheckedIn.length} scheduled</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100/60">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Consulted Today</span>
            <div className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tabular-nums">{todayCompleted.length}</div>
            <p className="text-[11px] text-slate-500 mt-0.5">Completed consultations</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100/60">
            <CheckCircle className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Today</span>
            <div className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tabular-nums">{todayAppointments.length}</div>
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
                    openPatientProfile(heroPatient.patient_id || heroPatient.patient_mrn, {
                      name: heroPatient.patient_name || heroPatient.patient?.first_name,
                      mrn: heroPatient.patient_mrn || heroPatient.patient?.mrn,
                      phone: heroPatient.patient_phone || heroPatient.patient?.phone,
                      gender: heroPatient.patient_gender || heroPatient.patient?.gender,
                      age: heroPatient.patient_age,
                    })
                  }
                  className="hover:text-emerald-700 hover:underline text-left cursor-pointer"
                >
                  {heroPatient.patient_name || `${heroPatient.patient?.first_name || ""} ${heroPatient.patient?.last_name || ""}`.trim() || "Patient"}
                </button>
              </h3>

              <p className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
                {heroPatient.patient_age && (
                  <>
                    <span>Age: <strong>{heroPatient.patient_age} yrs</strong></span>
                    <span>•</span>
                  </>
                )}
                <span>Gender: <strong>{heroPatient.patient_gender || heroPatient.patient?.gender || "N/A"}</strong></span>
                <span>•</span>
                <span>Phone: <strong>{heroPatient.patient_phone || heroPatient.patient?.phone || "N/A"}</strong></span>
              </p>

              {heroPatient.reason_for_visit && (
                <p className="text-xs text-slate-700 bg-white/80 border border-slate-200/80 px-3 py-1.5 rounded-lg inline-block mt-0.5">
                  <span className="font-semibold text-slate-900">Reason / Complaint:</span> {heroPatient.reason_for_visit}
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
                    <Stethoscope className="w-4 h-4" /> Continue Consultation &amp; Prescription <ArrowRight className="w-4 h-4" />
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
                    <Lock className="w-4 h-4 text-slate-400" /> {getLockBadgeText(heroPatient.start_time)}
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
            <p className="text-xs text-slate-500">OPD queue is clear. New incoming bookings will appear automatically.</p>
          </div>
        )}
      </div>

      {/* Appointments Queue Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Table Header & Controls */}
        <div className="p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-bold text-slate-800 text-base flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-600" />
              Today's & Upcoming Patient Queue
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Review and consult patients assigned to your schedule
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Search Box */}
            <div className="relative min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search patient, MRN, phone..."
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center bg-slate-100 p-1 rounded-lg text-xs font-medium text-slate-600">
              <button
                onClick={() => setActiveTab("TODAY")}
                className={`px-3 py-1 rounded-md transition ${
                  activeTab === "TODAY" ? "bg-white text-emerald-600 shadow-xs font-semibold" : "hover:text-slate-900"
                }`}
              >
                Today ({todayAppointments.length})
              </button>
              <button
                onClick={() => setActiveTab("CHECKED_IN")}
                className={`px-3 py-1 rounded-md transition ${
                  activeTab === "CHECKED_IN" ? "bg-white text-emerald-600 shadow-xs font-semibold" : "hover:text-slate-900"
                }`}
              >
                Checked-In ({todayCheckedIn.length})
              </button>
              <button
                onClick={() => setActiveTab("COMPLETED")}
                className={`px-3 py-1 rounded-md transition ${
                  activeTab === "COMPLETED" ? "bg-white text-emerald-600 shadow-xs font-semibold" : "hover:text-slate-900"
                }`}
              >
                Completed ({todayCompleted.length})
              </button>
              <button
                onClick={() => setActiveTab("UPCOMING")}
                className={`px-3 py-1 rounded-md transition ${
                  activeTab === "UPCOMING" ? "bg-white text-emerald-600 shadow-xs font-semibold" : "hover:text-slate-900"
                }`}
              >
                Upcoming / All ({upcomingAppointments.length})
              </button>
            </div>
          </div>
        </div>

        {/* Table Content */}
        {isLoading ? (
          <div className="py-12 text-center text-slate-400 text-sm">Loading appointment queue...</div>
        ) : filteredAppointments.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-sm">
            No appointments match the selected filter.
          </div>
        ) : (
          <div className="w-full overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
            <table className="min-w-[750px] w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50/75 border-b border-slate-100 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 whitespace-nowrap sticky left-0 bg-slate-50 z-10 shadow-xs">Patient Information</th>
                  <th className="py-3 px-4 whitespace-nowrap">Schedule / Slot</th>
                  <th className="py-3 px-4 whitespace-nowrap">Reason / Complaint</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAppointments.map((appt) => {
                  const pName = appt.patient_name || `${appt.patient?.first_name || ""} ${appt.patient?.last_name || ""}`.trim() || "Patient";
                  const initials = pName.split(" ").filter(Boolean).map((w: string) => w[0]).slice(0, 2).join("").toUpperCase() || "P";
                  const slotDate = new Date(appt.start_time);
                  const isToday = appt.start_time?.startsWith(todayStr);

                  return (
                    <tr key={appt.id} className="hover:bg-slate-50/60 transition">
                      <td className="py-3.5 px-4 sticky left-0 bg-white z-10 shadow-xs">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs uppercase flex-shrink-0">
                            {initials}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900 text-sm flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  openPatientProfile(appt.patient_id || appt.patient_mrn, {
                                    name: pName,
                                    mrn: appt.patient_mrn || appt.patient?.mrn,
                                    phone: appt.patient_phone || appt.patient?.phone,
                                    gender: appt.patient_gender || appt.patient?.gender,
                                    age: appt.patient_age,
                                  })
                                }
                                className="hover:text-emerald-700 hover:underline text-left cursor-pointer"
                              >
                                {pName}
                              </button>
                              {appt.serial_code && (
                                <span className="font-mono text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-1.5 py-0.2 rounded-full">
                                  {appt.serial_code}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                              <span className="font-mono bg-slate-100 px-1.5 py-0.2 rounded text-slate-700">
                                {appt.patient_mrn || appt.patient?.mrn || "MRN-N/A"}
                              </span>
                              <span>•</span>
                              <span>{appt.patient_gender || appt.patient?.gender || "Unknown"}</span>
                              {appt.patient_age && (
                                <>
                                  <span>•</span>
                                  <span>{appt.patient_age} yrs</span>
                                </>
                              )}
                              <span>•</span>
                              <span>{appt.patient_phone || appt.patient?.phone || "No phone"}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{formatBookedSlot(appt.start_time)}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {isToday ? (
                            <span className="text-emerald-700 font-medium bg-emerald-50 px-1.5 py-0.5 rounded">Today's Appointment</span>
                          ) : (
                            <span>Scheduled Slot</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-[200px] truncate">
                        <span className="text-slate-700">{appt.reason_for_visit || "General Checkup"}</span>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">{appt.appointment_number}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        {appt.status === "IN_CONSULTATION" ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-ping"></span>
                            In Consultation
                          </span>
                        ) : appt.status === "CHECKED_IN" ? (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                            Checked-In
                          </span>
                        ) : appt.status === "COMPLETED" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                            <CheckCircle className="w-3 h-3 text-emerald-600" /> Consulted
                          </span>
                        ) : appt.status === "CANCELLED" ? (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-red-100 text-red-700">
                            Cancelled
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                            Scheduled
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {appt.status === "COMPLETED" ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openPrescriptionModalForAppt(appt)}
                              className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold rounded-lg text-xs border border-emerald-200 transition inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                              title="View &amp; Print Official Hospital Prescription PDF"
                            >
                              <FileText className="w-3.5 h-3.5 text-emerald-600" /> View / Print Prescription PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => openClinicalSummary(appt)}
                              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs transition inline-flex items-center gap-1.5 cursor-pointer"
                              title="View Clinical Summary"
                            >
                              <Activity className="w-3.5 h-3.5 text-slate-500" /> Clinical Summary
                            </button>
                          </div>
                        ) : appt.status === "CANCELLED" ? (
                          <span className="px-3 py-1 text-slate-400 font-medium text-xs italic">
                            Cancelled {appt.cancellation_reason ? `(${appt.cancellation_reason})` : ""}
                          </span>
                        ) : isSlotLocked(appt.start_time, appt.status) ? (
                          <div className="inline-flex items-center gap-2">
                            {appt.status === "SCHEDULED" && (
                              <button
                                type="button"
                                onClick={() => handleCheckIn(appt)}
                                className="px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                                title="Mark patient arrived &amp; checked-in at reception"
                              >
                                <UserCheck className="w-3.5 h-3.5 text-sky-600" /> Check In
                              </button>
                            )}
                            <span
                              className="px-2.5 py-1.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-not-allowed"
                              title={`Slot is locked until scheduled time: ${formatBookedSlot(appt.start_time)}`}
                            >
                              <Lock className="w-3 h-3 text-amber-700" /> {getLockBadgeText(appt.start_time)}
                            </span>
                            <button
                              type="button"
                              onClick={() => openSlotManagement(appt)}
                              className="px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 font-semibold rounded-lg text-xs border border-sky-200 transition inline-flex items-center gap-1 cursor-pointer"
                              title="Reschedule to now or swap patient"
                            >
                              <ArrowUpDown className="w-3 h-3" /> Slot / Swap
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            {appt.status === "SCHEDULED" && (
                              <button
                                type="button"
                                onClick={() => handleCheckIn(appt)}
                                className="px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                                title="Mark patient arrived &amp; checked-in at reception"
                              >
                                <UserCheck className="w-3.5 h-3.5 text-sky-600" /> Check In
                              </button>
                            )}
                            <button
                              onClick={() => openConsultation(appt)}
                              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs shadow-xs transition inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Stethoscope className="w-3.5 h-3.5" /> Consult &amp; Write Treatment
                            </button>
                            <button
                              type="button"
                              onClick={() => openSlotManagement(appt)}
                              className="p-1.5 text-slate-400 hover:text-sky-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                              title="Manage Slot / Swap"
                            >
                              <ArrowUpDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Interactive "Write Treatment & Return to Patient" Modal */}
      {isConsultModalOpen && selectedAppointment && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-[94vw] max-w-4xl max-h-[88vh] flex flex-col border border-slate-200 overflow-hidden my-auto animate-fadeIn">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-800 to-slate-900 text-white flex items-center justify-between shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    Clinical Encounter & Prescription
                  </span>
                  <span className="bg-emerald-500/20 text-emerald-200 px-2 py-0.5 rounded text-[11px] font-mono">
                    {selectedAppointment.appointment_number}
                  </span>
                </div>
                <h3 className="text-lg font-bold mt-1">
                  Patient: {selectedAppointment.patient_name || `${selectedAppointment.patient?.first_name || ""} ${selectedAppointment.patient?.last_name || ""}`.trim() || "Patient"}
                </h3>
                <div className="text-xs text-slate-300 flex flex-wrap items-center gap-2 mt-1">
                  <span className="bg-white/10 px-2 py-0.5 rounded text-white font-medium flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-emerald-300" />
                    Booked Slot: {formatBookedSlot(selectedAppointment.start_time)}
                  </span>
                  <span>•</span>
                  <span>MRN: {selectedAppointment.patient_mrn || selectedAppointment.patient?.mrn || "N/A"}</span>
                  <span>•</span>
                  <span>Age: {selectedAppointment.patient_age || "N/A"}</span>
                  <span>•</span>
                  <span>Gender: {selectedAppointment.patient_gender || selectedAppointment.patient?.gender || "N/A"}</span>
                  <span>•</span>
                  <span>Phone: {selectedAppointment.patient_phone || selectedAppointment.patient?.phone || "N/A"}</span>
                </div>
              </div>

              <button
                onClick={() => setIsConsultModalOpen(false)}
                className="p-2 text-slate-300 hover:text-white rounded-xl hover:bg-white/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body / Form */}
            <form onSubmit={handleSaveAndReturn} className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Section 1: Vitals Signs */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-emerald-600" /> Patient Vitals Recorded
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600">BP Systolic</label>
                    <input
                      type="number"
                      value={bpSystolic}
                      onChange={(e) => setBpSystolic(e.target.value)}
                      placeholder="120"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600">BP Diastolic</label>
                    <input
                      type="number"
                      value={bpDiastolic}
                      onChange={(e) => setBpDiastolic(e.target.value)}
                      placeholder="80"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600">Pulse (bpm)</label>
                    <input
                      type="number"
                      value={pulse}
                      onChange={(e) => setPulse(e.target.value)}
                      placeholder="72"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600">Temp (°F)</label>
                    <input
                      type="text"
                      value={temperature}
                      onChange={(e) => setTemperature(e.target.value)}
                      placeholder="98.6"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600">Weight (kg)</label>
                    <input
                      type="number"
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      placeholder="68"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600">Height (cm)</label>
                    <input
                      type="number"
                      value={heightCm}
                      onChange={(e) => setHeightCm(e.target.value)}
                      placeholder="170"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600">SpO2 (%)</label>
                    <input
                      type="number"
                      value={spo2}
                      onChange={(e) => setSpo2(e.target.value)}
                      placeholder="98"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Clinical Symptoms & Diagnosis */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Symptoms / Chief Complaints
                  </label>
                  <textarea
                    rows={2}
                    value={symptoms}
                    onChange={(e) => setSymptoms(e.target.value)}
                    placeholder="e.g. Mild fever, dry cough for 3 days, headache"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Clinical Diagnosis / Assessment <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    placeholder="e.g. Acute Viral Upper Respiratory Infection, Mild Hypertension"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Section 3: Facility / Bed / Admission Selector */}
              <div className="space-y-3 p-4 bg-slate-50/80 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                    Patient Disposition & Facility Assignment
                  </label>
                  <Link
                    href="/dashboard/units"
                    target="_blank"
                    className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 transition"
                  >
                    <Bed className="w-3.5 h-3.5" />
                    <span>View Ward Layout Grid (Free/Booked) ↗</span>
                  </Link>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {[
                    { key: "OPD", label: "Outpatient (OPD)", icon: "🩺", desc: "Discharge & Home Treatment" },
                    { key: "BED", label: "General Ward Bed", icon: "🛏️", desc: "Standard Ward Admission" },
                    { key: "CABIN", label: "Private Cabin", icon: "🚪", desc: "Single / Deluxe Room" },
                    { key: "ICU", label: "Intensive Care (ICU)", icon: "🚨", desc: "Critical Monitoring" },
                    { key: "CCU", label: "Coronary Care (CCU)", icon: "💓", desc: "Cardiac Special Unit" },
                  ].map((fac) => (
                    <button
                      key={fac.key}
                      type="button"
                      onClick={() => {
                        setBedAssignment(fac.key as any);
                        if (fac.key === "OPD") setSelectedUnitId("");
                      }}
                      className={`p-3 rounded-xl border text-left transition flex flex-col justify-between ${
                        bedAssignment === fac.key
                          ? "bg-emerald-50 border-emerald-600 text-emerald-900 ring-2 ring-emerald-500/30"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <div className="text-xl mb-1">{fac.icon}</div>
                      <div>
                        <div className="text-xs font-bold">{fac.label}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{fac.desc}</div>
                      </div>
                    </button>
                  ))}
                </div>

                {bedAssignment !== "OPD" && (
                  <div className="pt-2 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="flex-1">
                      <label className="font-semibold text-slate-700 block mb-1">
                        Select Specific Available ({bedAssignment}) Unit:
                      </label>
                      <select
                        value={selectedUnitId}
                        onChange={(e) => setSelectedUnitId(e.target.value)}
                        className="w-full p-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500 font-medium"
                      >
                        <option value="">-- Auto / Any Available {bedAssignment} --</option>
                        {hospitalUnits
                          .filter((u) => {
                            const cat = (u.category || "").toLowerCase();
                            const b = bedAssignment.toLowerCase();
                            if (b === "bed") return cat.includes("bed");
                            if (b === "cabin") return cat.includes("cabin");
                            if (b === "icu") return cat.includes("icu");
                            if (b === "ccu") return cat.includes("ccu");
                            return true;
                          })
                          .map((u) => (
                            <option
                              key={u.id}
                              value={u.id}
                              disabled={u.status === "BOOKED"}
                            >
                              {u.unit_code} - {u.unit_name} ({u.floor || "1st Floor"}) | ৳ {Number(u.daily_price).toLocaleString()}/day {u.status === "BOOKED" ? "[BOOKED]" : "[FREE]"}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* Section 4: Dynamic Medicines / Prescription Builder */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-emerald-600" /> Prescribed Medications (E-Rx)
                  </h4>
                  <button
                    type="button"
                    onClick={addMedicineRow}
                    className="px-3 py-1 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 rounded-lg text-xs font-semibold flex items-center gap-1 transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Medicine
                  </button>
                </div>

                {medicines.length === 0 ? (
                  <div className="p-6 border border-dashed border-slate-300 rounded-xl text-center bg-slate-50 space-y-2">
                    <p className="text-xs font-semibold text-slate-600">
                      No medications prescribed — General clinical advice &amp; follow-up only
                    </p>
                    <button
                      type="button"
                      onClick={addMedicineRow}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Medicine
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {medicines.map((med, idx) => (
                      <div
                        key={idx}
                        className="p-3 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
                      >
                        <div className="md:col-span-4">
                          <label className="text-[10px] font-semibold text-slate-500">Medicine Name & Strength</label>
                          <input
                            type="text"
                            value={med.medicine_name}
                            onChange={(e) => updateMedicine(idx, "medicine_name", e.target.value)}
                            placeholder="e.g. Tab. Azithromycin 500mg"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="text-[10px] font-semibold text-slate-500">Dosage</label>
                          <input
                            type="text"
                            value={med.dosage}
                            onChange={(e) => updateMedicine(idx, "dosage", e.target.value)}
                            placeholder="1 Tablet"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="text-[10px] font-semibold text-slate-500">Frequency</label>
                          <input
                            type="text"
                            value={med.frequency}
                            onChange={(e) => updateMedicine(idx, "frequency", e.target.value)}
                            placeholder="1-0-1"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="text-[10px] font-semibold text-slate-500">Duration</label>
                          <input
                            type="text"
                            value={med.duration}
                            onChange={(e) => updateMedicine(idx, "duration", e.target.value)}
                            placeholder="5 Days"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800"
                          />
                        </div>
                        <div className="md:col-span-2 flex items-center gap-2">
                          <div className="flex-1">
                            <label className="text-[10px] font-semibold text-slate-500">Meal Timing</label>
                            <select
                              value={med.meal_timing}
                              onChange={(e) => updateMedicine(idx, "meal_timing", e.target.value as any)}
                              className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800"
                            >
                              <option value="AFTER_MEAL">After Meal</option>
                              <option value="BEFORE_MEAL">Before Meal</option>
                              <option value="WITH_MEAL">With Meal</option>
                              <option value="BEDTIME">Bedtime</option>
                              <option value="EMPTY_STOMACH">Empty Stomach</option>
                            </select>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeMedicineRow(idx)}
                            title="Remove medicine"
                            className="mt-4 p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 5: General Advice & Follow-Up */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Special Advice & Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={generalAdvice}
                    onChange={(e) => setGeneralAdvice(e.target.value)}
                    placeholder="e.g. Rest for 3 days, drink plenty of fluids, avoid cold exposure."
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Follow-Up Date</label>
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Recommended checkup after course completion</p>
                </div>
              </div>

              {/* Modal Footer Actions */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setIsConsultModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-emerald-600 hover:from-emerald-700 hover:to-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-500/20 flex items-center gap-2 transition disabled:opacity-50"
                >
                  {isSaving ? (
                    "Finalizing & Saving..."
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" /> Save & Return to Patient
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Manage Slot / Swap Modal */}
      {isSlotModalOpen && slotTargetAppointment && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-slate-200 overflow-hidden my-auto animate-fadeIn">
            {/* Modal Header */}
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
                  {slotTargetAppointment.patient_name || `${slotTargetAppointment.patient?.first_name || ""} ${slotTargetAppointment.patient?.last_name || ""}`.trim() || "Patient"}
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

            {/* Mode Switch Tabs */}
            <div className="flex border-b border-slate-200 bg-slate-50 px-4 pt-3 gap-2">
              <button
                type="button"
                onClick={() => { setSlotActiveTab("RESCHEDULE"); setSlotActionFeedback(null); }}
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
                onClick={() => { setSlotActiveTab("SWAP"); setSlotActionFeedback(null); }}
                className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
                  slotActiveTab === "SWAP"
                    ? "border-rose-600 text-rose-700 bg-white rounded-t-lg"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <ArrowUpDown className="w-3.5 h-3.5" /> Option B: No-Show &amp; Swap
              </button>
            </div>

            {slotActionFeedback && (
              <div className="m-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{slotActionFeedback}</span>
              </div>
            )}

            {/* Tab 1: Reschedule Slot */}
            {slotActiveTab === "RESCHEDULE" ? (
              <form onSubmit={handleRescheduleSubmit} className="p-5 space-y-4">
                <div className="p-3.5 bg-sky-50/70 border border-sky-100 rounded-xl space-y-2">
                  <p className="text-xs text-sky-900 font-medium">
                    Move this appointment to current time to <strong>unlock consultation immediately</strong>, or shift to a new appointment date &amp; time.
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
                    <label className="text-xs font-semibold text-slate-700 block mb-1">Appointment Date</label>
                    <input
                      type="date"
                      required
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">Start Time</label>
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
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Reschedule Reason</label>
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
              /* Tab 2: No-Show & Swap */
              <form onSubmit={handleNoShowSwapSubmit} className="p-5 space-y-4">
                <div className="p-3.5 bg-rose-50/70 border border-rose-100 rounded-xl space-y-1">
                  <p className="text-xs text-rose-900 font-semibold">
                    Mark absent patient as No-Show &amp; swap another patient into this slot:
                  </p>
                  <p className="text-[11px] text-rose-700">
                    Current patient ({slotTargetAppointment.patient_name || "Patient"}) will be marked as Cancelled (No-Show). The selected waiting patient will take over this exact time slot and unlock immediately.
                  </p>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Cancellation / No-Show Reason</label>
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
                          (a.status === "SCHEDULED" || a.status === "PENDING" || a.status === "CHECKED_IN")
                      )
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.patient_name || a.patient?.first_name || "Patient"} ({a.patient_mrn || "MRN-N/A"}) - {formatBookedSlot(a.start_time)}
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

      {/* Official Hospital E-Rx Prescription PDF Modal */}
      {isPrescriptionModalOpen && selectedPrescription && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-[94vw] max-w-4xl max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden my-auto animate-fadeIn">
            {/* Header / Actions Bar */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-800 to-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
                  <FileText className="w-5 h-5 text-emerald-300" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                      Official Electronic Prescription
                    </span>
                    <span className="text-xs font-mono font-bold bg-white/20 text-white px-2 py-0.5 rounded">
                      {selectedPrescription.prescription_code}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-white mt-0.5">
                    Hospital E-Rx Prescription Record
                  </h3>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => printPrescriptionDirect(selectedPrescription.id)}
                  className="px-3.5 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-emerald-700" /> Print A4 PDF
                </button>
                <button
                  type="button"
                  onClick={() => downloadPrescriptionPdf(selectedPrescription.id, selectedPrescription.prescription_code)}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrescriptionModalOpen(false)}
                  className="p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Document Body (A4 Letterhead simulation) */}
            <div className="p-6 sm:p-8 overflow-y-auto space-y-6 text-slate-800">
              {/* Hospital Letterhead */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b-2 border-slate-200 gap-4">
                <div className="flex items-center gap-3.5">
                  {settings.logo_url ? (
                    <img
                      src={resolveImageUrl(settings.logo_url)}
                      alt="Hospital Logo"
                      className="h-12 w-auto max-w-[140px] object-contain rounded"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-emerald-700 text-white flex items-center justify-center font-bold text-xl shadow-xs">
                      MH
                    </div>
                  )}
                  <div>
                    <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                      {settings.hospital_name || "Metro Health Polyclinic"}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {settings.address || "House 42, Road 11, Block D, Banani, Dhaka-1213"} • Tel: {settings.phone_number || "+880 1711-000000"}
                    </p>
                    <p className="text-[11px] text-emerald-700 font-medium">
                      Govt. Reg / DGHS Lic: {settings.dghs_license_number || "DGHS-2026-DH-84920"} • Emergency: 10666
                    </p>
                  </div>
                </div>
                <div className="text-left sm:text-right sm:border-l sm:border-slate-200 sm:pl-4">
                  <div className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Prescription Code</div>
                  <div className="font-mono font-bold text-base text-emerald-800">{selectedPrescription.prescription_code}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Date: {new Date(selectedPrescription.created_at || Date.now()).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                  </div>
                </div>
              </div>

              {/* Doctor Details & Prescription Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200/80">
                <div>
                  <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">Prescribing Physician</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">
                    {selectedPrescription.doctor_name || "Doctor"}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {selectedPrescription.doctor_specialization || "Clinical Specialist"}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                    Facility: {selectedPrescription.bed_assignment || "Outpatient Department (OPD)"}
                  </div>
                </div>
                <div className="md:text-right border-t md:border-t-0 md:border-l border-slate-200 pt-3 md:pt-0 md:pl-4">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Patient Identification</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">
                    {selectedPrescription.patient_name}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5 flex flex-wrap md:justify-end gap-2">
                    <span className="font-mono font-semibold bg-white border border-slate-200 px-1.5 py-0.5 rounded text-[11px]">
                      MRN: {selectedPrescription.patient_mrn}
                    </span>
                    {selectedPrescription.patient_age && <span>Age: {selectedPrescription.patient_age} yrs</span>}
                    {selectedPrescription.patient_gender && <span>Gender: {selectedPrescription.patient_gender}</span>}
                  </div>
                  {selectedPrescription.patient_phone && (
                    <div className="text-xs text-slate-500 mt-0.5">
                      Phone: {selectedPrescription.patient_phone}
                    </div>
                  )}
                </div>
              </div>

              {/* Diagnosis / Clinical Assessment */}
              <div className="p-4 bg-emerald-50/50 border border-emerald-100 rounded-xl space-y-1">
                <div className="text-xs font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-emerald-700" /> Clinical Assessment &amp; Diagnosis
                </div>
                <p className="text-sm font-semibold text-slate-800">
                  {selectedPrescription.diagnosis || "Clinical evaluation completed"}
                </p>
              </div>

              {/* Prescribed Medications (E-Rx) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="text-base leading-none font-serif font-black text-emerald-700">℞</span> Prescribed Medications (E-Rx)
                  </h4>
                  <span className="text-xs text-slate-500">
                    {selectedPrescription.items?.length || 0} items
                  </span>
                </div>

                {selectedPrescription.items && selectedPrescription.items.length > 0 ? (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left text-xs text-slate-700">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 px-3">#</th>
                          <th className="py-2.5 px-3">Medicine &amp; Formulation</th>
                          <th className="py-2.5 px-3">Dosage</th>
                          <th className="py-2.5 px-3">Frequency</th>
                          <th className="py-2.5 px-3">Duration</th>
                          <th className="py-2.5 px-3">Meal Timing</th>
                          <th className="py-2.5 px-3">Instructions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedPrescription.items.map((item: any, idx: number) => (
                          <tr key={idx} className="hover:bg-slate-50/50">
                            <td className="py-2.5 px-3 font-mono text-slate-400">{idx + 1}</td>
                            <td className="py-2.5 px-3 font-bold text-slate-900">{item.medicine_name}</td>
                            <td className="py-2.5 px-3">{item.dosage || "1 Tablet"}</td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-emerald-700 bg-emerald-50/50 px-2 rounded inline-block my-1">{item.frequency || "1-0-1"}</td>
                            <td className="py-2.5 px-3">{item.duration || "5 Days"}</td>
                            <td className="py-2.5 px-3 text-[11px] font-medium text-slate-600">{item.meal_timing?.replace("_", " ") || "AFTER MEAL"}</td>
                            <td className="py-2.5 px-3 text-slate-600 italic">{item.instructions || "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-500">
                    No medications prescribed. Clinical counseling &amp; advice-only visit.
                  </div>
                )}
              </div>

              {/* General Advice & Follow-Up */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">Special Advice &amp; Instructions</div>
                  <p className="text-xs text-slate-700 whitespace-pre-line">
                    {selectedPrescription.general_advice || "Rest adequately, drink plenty of fluids, and follow clinical recommendations."}
                  </p>
                </div>
                <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-xl space-y-1">
                  <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">Follow-Up Review</div>
                  <p className="text-xs font-semibold text-slate-800">
                    {selectedPrescription.follow_up_date
                      ? `Follow-up visit recommended on: ${new Date(selectedPrescription.follow_up_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                      : "Follow-up as needed or report if symptoms persist."}
                  </p>
                  <p className="text-[11px] text-amber-700">Please bring this prescription during follow-up consultation.</p>
                </div>
              </div>

              {/* Security & Verification Footer */}
              <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-500 gap-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                  <div>
                    <p className="font-semibold text-slate-800">Digitally Verified Electronic Health Record</p>
                    <p className="font-mono text-[10px] text-slate-400">Security Token: {selectedPrescription.verification_hash || "VALID-TOKEN-ENCRYPTED"}</p>
                  </div>
                </div>
                <div className="text-left sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0">
                  <div className="font-semibold text-slate-900 text-sm">
                    {selectedPrescription.doctor_name || "Doctor"}
                  </div>
                  <div className="text-[10px] text-slate-400">Electronically Signed • No manual signature required</div>
                </div>
              </div>
            </div>

            {/* Modal Footer Controls */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setIsPrescriptionModalOpen(false)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-100 transition cursor-pointer"
              >
                Close Preview
              </button>
              <button
                type="button"
                onClick={() => printPrescriptionDirect(selectedPrescription.id)}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-2 transition cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Print A4 Prescription
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clinical Summary Modal */}
      {isSummaryModalOpen && selectedSummaryAppointment && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-slate-200 overflow-hidden my-auto animate-fadeIn">
            {/* Modal Header */}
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

            {/* Modal Content */}
            <div className="p-5 space-y-4 text-xs text-slate-700">
              {/* Patient Badge */}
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
                  {selectedSummaryAppointment.patient_name || selectedSummaryAppointment.patient?.first_name || "Patient"}
                </h4>
                <p className="text-slate-500 flex items-center gap-2">
                  <span>MRN: {selectedSummaryAppointment.patient_mrn || selectedSummaryAppointment.patient?.mrn || "N/A"}</span>
                  <span>•</span>
                  <span>{selectedSummaryAppointment.patient_gender || selectedSummaryAppointment.patient?.gender || "N/A"}</span>
                  <span>•</span>
                  <span>Phone: {selectedSummaryAppointment.patient_phone || selectedSummaryAppointment.patient?.phone || "N/A"}</span>
                </p>
              </div>

              {/* Consultation Details */}
              <div className="space-y-2">
                <div>
                  <span className="text-slate-500 font-medium block">Consultation Date &amp; Time</span>
                  <span className="font-semibold text-slate-800">{formatBookedSlot(selectedSummaryAppointment.start_time)}</span>
                </div>

                <div>
                  <span className="text-slate-500 font-medium block">Chief Complaint / Reason for Visit</span>
                  <span className="font-semibold text-slate-800 bg-slate-50 p-2.5 rounded-lg border border-slate-200 block mt-0.5">
                    {selectedSummaryAppointment.reason_for_visit || "General Medical Checkup"}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsSummaryModalOpen(false);
                    openPatientProfile(selectedSummaryAppointment.patient_id || selectedSummaryAppointment.patient_mrn, {
                      name: selectedSummaryAppointment.patient_name || selectedSummaryAppointment.patient?.first_name,
                      mrn: selectedSummaryAppointment.patient_mrn || selectedSummaryAppointment.patient?.mrn,
                      phone: selectedSummaryAppointment.patient_phone || selectedSummaryAppointment.patient?.phone,
                      gender: selectedSummaryAppointment.patient_gender || selectedSummaryAppointment.patient?.gender,
                      age: selectedSummaryAppointment.patient_age,
                    });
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
    </div>
  );
}
