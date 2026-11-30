"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  Share2,
  Stethoscope,
  MapPin,
  Clock,
  Pill,
  FlaskConical,
  Plus,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Search,
  Sparkles,
  FileText,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import {
  DoctorProfile,
  ReferralLabTestItem,
  ReferralMedicationItem,
} from "@/types";

interface HandoverMedRow extends ReferralMedicationItem {
  checked: boolean;
}

interface HandoverLabRow extends ReferralLabTestItem {
  checked: boolean;
}

export interface ReferPatientModalProps {
  isOpen: boolean;
  onClose: () => void;
  patientId: string;
  patientName: string;
  patientMrn?: string;
  sourceAppointmentId?: string;
  initialDiagnosis?: string;
  initialSymptoms?: string;
  initialVitals?: Record<string, any>;
  initialBedAssignment?: string;
  initialAdvice?: string;
  initialMedications?: ReferralMedicationItem[];
  initialLabTests?: ReferralLabTestItem[];
  carriedForwardPrescriptionId?: string;
  onSuccess?: (result: any) => void;
}

export const ReferPatientModal: React.FC<ReferPatientModalProps> = ({
  isOpen,
  onClose,
  patientId,
  patientName,
  patientMrn,
  sourceAppointmentId,
  initialDiagnosis,
  initialSymptoms,
  initialVitals,
  initialBedAssignment,
  initialAdvice,
  initialMedications,
  initialLabTests,
  carriedForwardPrescriptionId,
  onSuccess,
}) => {
  const { user } = useAuth();

  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [labCatalog, setLabCatalog] = useState<any[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [doctorSearch, setDoctorSearch] = useState("");
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>("All");
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("");
  const [scheduledDate, setScheduledDate] = useState<string>(
    new Date().toLocaleDateString("en-CA")
  );
  const [timeSlot, setTimeSlot] = useState<string>("Referral Priority");
  const [referralReason, setReferralReason] = useState<string>("");

  const [diagnosis, setDiagnosis] = useState<string>(initialDiagnosis || "");
  const [symptoms, setSymptoms] = useState<string>(initialSymptoms || "");
  const [vitals, setVitals] = useState<Record<string, any> | undefined>(initialVitals);
  const [bedAssignment, setBedAssignment] = useState<string>(
    initialBedAssignment || "OPD"
  );
  const [generalAdvice, setGeneralAdvice] = useState<string>(initialAdvice || "");
  const [rxId, setRxId] = useState<string | undefined>(carriedForwardPrescriptionId);

  const [medsChecklist, setMedsChecklist] = useState<HandoverMedRow[]>([]);
  const [labsChecklist, setLabsChecklist] = useState<HandoverLabRow[]>([]);

  // Quick inline add states
  const [newMedName, setNewMedName] = useState("");
  const [newMedDosage, setNewMedDosage] = useState("1 tab");
  const [newMedFreq, setNewMedFreq] = useState("1-0-1");
  const [selectedNewLabId, setSelectedNewLabId] = useState("");

  useEffect(() => {
    if (!isOpen || !patientId) return;

    let cancelled = false;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoadingData(true);

    const hasInlineMeds = Array.isArray(initialMedications) && initialMedications.length > 0;
    const hasInlineLabs = Array.isArray(initialLabTests) && initialLabTests.length > 0;

    if (hasInlineMeds) {
      setMedsChecklist(initialMedications!.map((m) => ({ ...m, checked: true })));
    }
    if (hasInlineLabs) {
      setLabsChecklist(initialLabTests!.map((lt) => ({ ...lt, checked: true })));
    }
    if (initialDiagnosis) setDiagnosis(initialDiagnosis);
    if (initialSymptoms) setSymptoms(initialSymptoms);
    if (initialVitals) setVitals(initialVitals);
    if (initialBedAssignment) setBedAssignment(initialBedAssignment);
    if (initialAdvice) setGeneralAdvice(initialAdvice);

    Promise.all([
      apiClient<DoctorProfile[]>("/doctors").catch(() => []),
      apiClient<any[]>("/public/lab-tests").catch(() => []),
      apiClient<any>(
        `/doctor/patient-handover/${encodeURIComponent(patientId)}`
      ).catch(() => null),
    ]).then(([docsRes, labsRes, previewRes]) => {
      if (cancelled) return;
      const docList = Array.isArray(docsRes) ? docsRes : [];
      setDoctors(docList);
      setLabCatalog(Array.isArray(labsRes) ? labsRes : []);

      if (previewRes) {
        if (!initialDiagnosis && previewRes.diagnosis) {
          setDiagnosis(previewRes.diagnosis);
        }
        if (!initialSymptoms && previewRes.symptoms) {
          setSymptoms(previewRes.symptoms);
        }
        if (!initialVitals && previewRes.vitals) {
          setVitals(previewRes.vitals);
        }
        if (!initialBedAssignment && previewRes.bed_assignment) {
          setBedAssignment(previewRes.bed_assignment);
        }
        if (!initialAdvice && previewRes.general_advice) {
          setGeneralAdvice(previewRes.general_advice);
        }
        if (!carriedForwardPrescriptionId && previewRes.carried_forward_prescription_id) {
          setRxId(previewRes.carried_forward_prescription_id);
        }
        if (!hasInlineMeds && Array.isArray(previewRes.medications)) {
          setMedsChecklist(
            previewRes.medications.map((m: ReferralMedicationItem) => ({
              ...m,
              checked: true,
            }))
          );
        }
        if (!hasInlineLabs && Array.isArray(previewRes.lab_tests)) {
          setLabsChecklist(
            previewRes.lab_tests.map((lt: ReferralLabTestItem) => ({
              ...lt,
              checked: true,
            }))
          );
        }
      }
      setIsLoadingData(false);
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen, patientId]);

  const nonSelfDoctors = useMemo(() => {
    return doctors.filter((d) => !(user?.id && d.user_id && String(d.user_id) === String(user.id)));
  }, [doctors, user?.id]);

  const specialtyCategories = useMemo(() => {
    const set = new Set<string>();
    nonSelfDoctors.forEach((d) => {
      const spec = (d.specialization || "").trim();
      if (spec) set.add(spec);
    });
    return ["All", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [nonSelfDoctors]);

  const availableDoctors = useMemo(() => {
    const q = doctorSearch.trim().toLowerCase();
    return nonSelfDoctors.filter((d) => {
      const spec = (d.specialization || "").trim();
      if (selectedSpecialty !== "All" && spec.toLowerCase() !== selectedSpecialty.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      const fullName = `Dr. ${d.first_name || ""} ${d.last_name || ""}`.toLowerCase();
      return (
        fullName.includes(q) ||
        spec.toLowerCase().includes(q) ||
        (d.chamber_location || "").toLowerCase().includes(q)
      );
    });
  }, [nonSelfDoctors, doctorSearch, selectedSpecialty]);

  const selectedDoctor = useMemo(
    () => availableDoctors.find((d) => d.id === selectedDoctorId) || null,
    [availableDoctors, selectedDoctorId]
  );

  const handleAddInlineMed = () => {
    const clean = newMedName.trim();
    if (!clean) return;
    setMedsChecklist((prev) => [
      ...prev,
      {
        medicine_name: clean,
        dosage: newMedDosage.trim() || "1 tab",
        frequency: newMedFreq.trim() || "1-0-1",
        duration: "5 days",
        meal_timing: "AFTER_MEAL",
        checked: true,
      },
    ]);
    setNewMedName("");
  };

  const handleAddCatalogLab = () => {
    if (!selectedNewLabId) return;
    const found = labCatalog.find((t) => String(t.id) === String(selectedNewLabId));
    if (!found) return;
    const tName = found.test_name || found.name || "Lab Test";
    const exists = labsChecklist.some(
      (l) => l.test_name.toLowerCase() === tName.toLowerCase()
    );
    if (!exists) {
      setLabsChecklist((prev) => [
        ...prev,
        {
          lab_test_id: String(found.id),
          test_name: tName,
          test_code: found.test_code || null,
          category: found.category || null,
          fee_bdt: Number(found.price_bdt ?? found.fee_bdt ?? 0),
          notes: "Ordered for specialist referral",
          checked: true,
        },
      ]);
    }
    setSelectedNewLabId("");
  };

  const handleSubmitReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedDoctorId) {
      setErrorMsg("Please select a target specialist doctor.");
      return;
    }
    if (referralReason.trim().length < 2) {
      setErrorMsg("Please enter a concise clinical referral reason.");
      return;
    }

    setIsSubmitting(true);
    try {
      const checkedMeds = medsChecklist
        .filter((m) => m.checked && m.medicine_name.trim())
        .map(({ checked, ...rest }) => rest);

      const checkedLabs = labsChecklist
        .filter((l) => l.checked && l.test_name.trim())
        .map(({ checked, ...rest }) => rest);

      const res = await apiClient<any>("/doctor/refer-patient", {
        method: "POST",
        body: JSON.stringify({
          patient_id: patientId,
          target_doctor_id: selectedDoctorId,
          source_appointment_id: sourceAppointmentId || null,
          scheduled_date: scheduledDate || null,
          time_slot: timeSlot || "Referral Priority",
          referral_reason: referralReason.trim(),
          diagnosis: diagnosis.trim() || null,
          symptoms: symptoms.trim() || null,
          vitals: vitals || null,
          bed_assignment: bedAssignment || "OPD",
          general_advice: generalAdvice.trim() || null,
          carried_forward_prescription_id: rxId || null,
          medications: checkedMeds,
          lab_tests: checkedLabs,
          complete_source_appointment: Boolean(sourceAppointmentId),
        }),
      });

      setSuccessMsg(
        `Referred ${patientName} cleanly with ${checkedMeds.length} medication(s) and ${checkedLabs.length} lab test(s).`
      );
      if (onSuccess) onSuccess(res);
      setTimeout(() => {
        onClose();
      }, 900);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to refer patient. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-4xl max-h-[92vh] overflow-hidden shadow-2xl border border-indigo-200 flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-900 via-violet-800 to-purple-800 px-6 py-4 text-white flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
              <Share2 className="w-5 h-5 text-indigo-100" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
                Refer Patient to Specialist Doctor
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20 text-indigo-100">
                  Clinical Handover
                </span>
              </h3>
              <p className="text-xs text-indigo-100 mt-0.5">
                Patient: <span className="font-bold text-white">{patientName}</span>
                {patientMrn ? ` • MRN: ${patientMrn}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="clickable-trigger p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleSubmitReferral}
          className="flex-1 overflow-y-auto p-6 space-y-5 bg-slate-50/40"
        >
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {isLoadingData ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-500 gap-2">
              <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
              <p className="text-xs font-semibold">
                Loading specialist doctors and patient clinical handover...
              </p>
            </div>
          ) : (
            <>
              {/* Step 1: Target Doctor Selection */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Stethoscope className="w-4 h-4 text-indigo-600" />
                    1. Select Target Specialist Doctor *
                  </label>
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div className="relative flex-1 sm:w-64">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={doctorSearch}
                        onChange={(e) => setDoctorSearch(e.target.value)}
                        placeholder="Search doctor by name, specialty, or room..."
                        className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      {doctorSearch && (
                        <button
                          type="button"
                          onClick={() => setDoctorSearch("")}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                          title="Clear search"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <span className="text-[11px] font-medium text-slate-600 whitespace-nowrap tabular-nums">
                      Showing <strong>{availableDoctors.length}</strong> of <strong>{nonSelfDoctors.length}</strong>
                    </span>
                  </div>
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
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                            active
                              ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                              : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200"
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                )}

                {availableDoctors.length === 0 ? (
                  <div className="py-5 px-4 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 space-y-2">
                    <p className="text-xs text-slate-600 font-medium">
                      No other specialist doctors match your search or specialty filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setDoctorSearch("");
                        setSelectedSpecialty("All");
                      }}
                      className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-52 overflow-y-auto pr-1">
                    {availableDoctors.map((doc) => {
                      const isSelected = selectedDoctorId === doc.id;
                      const fullName = `Dr. ${doc.first_name || ""} ${doc.last_name || ""}`.trim();
                      return (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => setSelectedDoctorId(doc.id)}
                          className={`interactive-card text-left p-3 rounded-xl border transition flex items-start justify-between gap-2 ${
                            isSelected
                              ? "border-indigo-600 bg-indigo-50/80 ring-2 ring-indigo-500/20"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900 truncate">
                              {fullName}
                            </p>
                            <p className="text-[11px] font-semibold text-indigo-700 truncate">
                              {doc.specialization || "Specialist Physician"}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-slate-400" />
                                {doc.chamber_location || "Chamber TBD"}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3 text-slate-400" />
                                {doc.visiting_hours || "09:00 AM - 05:00 PM"}
                              </span>
                            </div>
                          </div>
                          {isSelected && (
                            <CheckCircle2 className="w-4 h-4 text-indigo-600 flex-shrink-0 mt-0.5" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedDoctor && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 mb-1 block">
                        Referral Date
                      </label>
                      <input
                        type="date"
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 mb-1 block">
                        Queue Priority / Time Slot
                      </label>
                      <select
                        value={timeSlot}
                        onChange={(e) => setTimeSlot(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="Referral Priority">
                          Referral Priority (Immediate Check-In)
                        </option>
                        <option value="09:00 AM">09:00 AM</option>
                        <option value="10:30 AM">10:30 AM</option>
                        <option value="12:00 PM">12:00 PM</option>
                        <option value="03:00 PM">03:00 PM</option>
                        <option value="05:00 PM">05:00 PM</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* Step 2: Referral Reason & Diagnosis */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-violet-600" />
                  2. Clinical Referral Reason & Handover Summary *
                </label>

                <textarea
                  rows={2}
                  required
                  value={referralReason}
                  onChange={(e) => setReferralReason(e.target.value)}
                  placeholder="Why are you referring this patient? e.g. Persistent tachycardia requiring specialist cardiology evaluation and Echocardiogram..."
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 mb-1 block">
                      Provisional / Carried Diagnosis
                    </label>
                    <input
                      type="text"
                      value={diagnosis}
                      onChange={(e) => setDiagnosis(e.target.value)}
                      placeholder="e.g. Suspected Cardiac Arrhythmia"
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 mb-1 block">
                      Key Symptoms / History
                    </label>
                    <input
                      type="text"
                      value={symptoms}
                      onChange={(e) => setSymptoms(e.target.value)}
                      placeholder="e.g. Chest discomfort, palpitations..."
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </div>

              {/* Step 3: Carried-Forward Medications & Diagnostic Lab Tests */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Medications Handover Checklist */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <Pill className="w-4 h-4 text-emerald-600" />
                      Medications to Carry Forward (
                      {medsChecklist.filter((m) => m.checked).length})
                    </h4>
                  </div>

                  <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                    {medsChecklist.length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic py-2">
                        No prior medications found. You can add any medicine below.
                      </p>
                    ) : (
                      medsChecklist.map((med, idx) => (
                        <label
                          key={`${med.medicine_name}-${idx}`}
                          className={`clickable-trigger flex items-start gap-2.5 p-2 rounded-xl border text-xs transition ${
                            med.checked
                              ? "bg-emerald-50/70 border-emerald-200"
                              : "bg-slate-50 border-slate-200 opacity-60"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={med.checked}
                            onChange={(e) =>
                              setMedsChecklist((prev) =>
                                prev.map((row, rIdx) =>
                                  rIdx === idx
                                    ? { ...row, checked: e.target.checked }
                                    : row
                                )
                              )
                            }
                            className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-slate-900 truncate">
                              {med.medicine_name}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {med.dosage} • {med.frequency} • {med.duration}
                            </p>
                          </div>
                        </label>
                      ))
                    )}
                  </div>

                  {/* Quick Add Medicine */}
                  <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newMedName}
                      onChange={(e) => setNewMedName(e.target.value)}
                      placeholder="Add medicine..."
                      className="flex-1 px-2.5 py-1.5 text-[11px] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                    <input
                      type="text"
                      value={newMedDosage}
                      onChange={(e) => setNewMedDosage(e.target.value)}
                      placeholder="Dose"
                      className="w-16 px-2 py-1.5 text-[11px] bg-slate-50 border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      value={newMedFreq}
                      onChange={(e) => setNewMedFreq(e.target.value)}
                      placeholder="1-0-1"
                      className="w-16 px-2 py-1.5 text-[11px] bg-slate-50 border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={handleAddInlineMed}
                      className="clickable-trigger px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                </div>

                {/* Ordered Diagnostic Lab Tests Checklist */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <FlaskConical className="w-4 h-4 text-indigo-600" />
                      Lab Tests to Carry Forward (
                      {labsChecklist.filter((l) => l.checked).length})
                    </h4>
                  </div>

                  <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                    {labsChecklist.length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic py-2">
                        No diagnostic lab tests selected yet. Order from catalog below.
                      </p>
                    ) : (
                      labsChecklist.map((lt, idx) => (
                        <label
                          key={`${lt.test_name}-${idx}`}
                          className={`clickable-trigger flex items-start gap-2.5 p-2 rounded-xl border text-xs transition ${
                            lt.checked
                              ? "bg-indigo-50/70 border-indigo-200"
                              : "bg-slate-50 border-slate-200 opacity-60"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={lt.checked}
                            onChange={(e) =>
                              setLabsChecklist((prev) =>
                                prev.map((row, rIdx) =>
                                  rIdx === idx
                                    ? { ...row, checked: e.target.checked }
                                    : row
                                )
                              )
                            }
                            className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-slate-900 truncate">
                              {lt.test_name}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {lt.test_code || "Diagnostic"}
                              {lt.fee_bdt ? ` • ৳${Number(lt.fee_bdt).toLocaleString()}` : ""}
                            </p>
                          </div>
                        </label>
                      ))
                    )}
                  </div>

                  {/* Quick Add Lab Test from Hospital Catalog */}
                  <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5">
                    <select
                      value={selectedNewLabId}
                      onChange={(e) => setSelectedNewLabId(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-[11px] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    >
                      <option value="">Select diagnostic lab test...</option>
                      {labCatalog.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.test_name || t.name} ({t.test_code || t.category}) — ৳
                          {Number(t.price_bdt ?? t.fee_bdt ?? 0).toLocaleString()}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddCatalogLab}
                      className="clickable-trigger px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Order
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="btn-brand-secondary px-4 py-2 rounded-xl text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isLoadingData || !selectedDoctorId}
              className="clickable-trigger px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-500/20 flex items-center gap-2 transition disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Confirming Referral...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" /> Confirm & Refer Patient
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
