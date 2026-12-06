"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  Bed,
  Calendar,
  CheckCircle,
  FileText,
  FlaskConical,
  Plus,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { ReferralLabTestItem } from "@/types";
import {
  BedAssignmentType,
  DoctorAppointment,
  HospitalUnitOption,
  LabTestCatalogItem,
  MealTiming,
  MedicationItem,
} from "./types";

const FACILITY_OPTIONS: ReadonlyArray<{
  key: BedAssignmentType;
  label: string;
  icon: string;
  desc: string;
}> = [
  { key: "OPD", label: "Outpatient (OPD)", icon: "🩺", desc: "Discharge & Home Treatment" },
  { key: "BED", label: "General Ward Bed", icon: "🛏️", desc: "Standard Ward Admission" },
  { key: "CABIN", label: "Private Cabin", icon: "🚪", desc: "Single / Deluxe Room" },
  { key: "ICU", label: "Intensive Care (ICU)", icon: "🚨", desc: "Critical Monitoring" },
  { key: "CCU", label: "Coronary Care (CCU)", icon: "💓", desc: "Cardiac Special Unit" },
];

export interface ConsultationPrescriptionEditorProps {
  isOpen: boolean;
  appointment: DoctorAppointment | null;
  isSaving: boolean;
  symptoms: string;
  onSymptomsChange: (value: string) => void;
  diagnosis: string;
  onDiagnosisChange: (value: string) => void;
  bedAssignment: BedAssignmentType;
  onBedAssignmentChange: (value: BedAssignmentType) => void;
  selectedUnitId: string;
  onSelectedUnitIdChange: (value: string) => void;
  hospitalUnits: HospitalUnitOption[];
  bpSystolic: string;
  onBpSystolicChange: (value: string) => void;
  bpDiastolic: string;
  onBpDiastolicChange: (value: string) => void;
  pulse: string;
  onPulseChange: (value: string) => void;
  temperature: string;
  onTemperatureChange: (value: string) => void;
  weightKg: string;
  onWeightKgChange: (value: string) => void;
  heightCm: string;
  onHeightCmChange: (value: string) => void;
  spo2: string;
  onSpo2Change: (value: string) => void;
  generalAdvice: string;
  onGeneralAdviceChange: (value: string) => void;
  followUpDate: string;
  onFollowUpDateChange: (value: string) => void;
  medicines: MedicationItem[];
  onAddMedicine: () => void;
  onRemoveMedicine: (index: number) => void;
  onUpdateMedicine: (index: number, field: keyof MedicationItem, value: string) => void;
  orderedLabTests: ReferralLabTestItem[];
  onAddLabTest: (item: ReferralLabTestItem) => void;
  onRemoveLabTest: (index: number) => void;
  labCatalog: LabTestCatalogItem[];
  selectedCatalogLabId: string;
  onSelectCatalogLabId: (value: string) => void;
  formatBookedSlot: (dateStr: string) => string;
  onClose: () => void;
  onOpenRefer: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function ConsultationPrescriptionEditor({
  isOpen,
  appointment,
  isSaving,
  symptoms,
  onSymptomsChange,
  diagnosis,
  onDiagnosisChange,
  bedAssignment,
  onBedAssignmentChange,
  selectedUnitId,
  onSelectedUnitIdChange,
  hospitalUnits,
  bpSystolic,
  onBpSystolicChange,
  bpDiastolic,
  onBpDiastolicChange,
  pulse,
  onPulseChange,
  temperature,
  onTemperatureChange,
  weightKg,
  onWeightKgChange,
  heightCm,
  onHeightCmChange,
  spo2,
  onSpo2Change,
  generalAdvice,
  onGeneralAdviceChange,
  followUpDate,
  onFollowUpDateChange,
  medicines,
  onAddMedicine,
  onRemoveMedicine,
  onUpdateMedicine,
  orderedLabTests,
  onAddLabTest,
  onRemoveLabTest,
  labCatalog,
  selectedCatalogLabId,
  onSelectCatalogLabId,
  formatBookedSlot,
  onClose,
  onOpenRefer,
  onSubmit,
}: ConsultationPrescriptionEditorProps) {
  if (!isOpen || !appointment) return null;

  const handleAddSelectedLab = () => {
    if (!selectedCatalogLabId) return;
    const found = labCatalog.find((t) => String(t.id) === String(selectedCatalogLabId));
    if (!found) return;
    const tName = found.test_name || found.name || "";
    if (!tName) return;
    if (!orderedLabTests.some((l) => l.test_name.toLowerCase() === tName.toLowerCase())) {
      onAddLabTest({
        lab_test_id: String(found.id),
        test_name: tName,
        test_code: found.test_code || null,
        fee_bdt: Number(found.price_bdt ?? found.fee_bdt ?? 0),
        notes: "Ordered in consultation",
      });
    }
    onSelectCatalogLabId("");
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-[94vw] max-w-4xl max-h-[88vh] flex flex-col border border-slate-200 overflow-hidden my-auto animate-fadeIn">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-800 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                Clinical Encounter &amp; Prescription
              </span>
              <span className="bg-emerald-500/20 text-emerald-200 px-2 py-0.5 rounded text-[11px] font-mono">
                {appointment.appointment_number}
              </span>
            </div>
            <h3 className="text-lg font-bold mt-1">
              Patient:{" "}
              {appointment.patient_name ||
                `${appointment.patient?.first_name || ""} ${appointment.patient?.last_name || ""}`.trim() ||
                "Patient"}
            </h3>
            <div className="text-xs text-slate-300 flex flex-wrap items-center gap-2 mt-1">
              <span className="bg-white/10 px-2 py-0.5 rounded text-white font-medium flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-emerald-300" />
                Booked Slot: {formatBookedSlot(appointment.start_time)}
              </span>
              <span>•</span>
              <span>MRN: {appointment.patient_mrn || appointment.patient?.mrn || "N/A"}</span>
              <span>•</span>
              <span>Age: {appointment.patient_age || "N/A"}</span>
              <span>•</span>
              <span>Gender: {appointment.patient_gender || appointment.patient?.gender || "N/A"}</span>
              <span>•</span>
              <span>Phone: {appointment.patient_phone || appointment.patient?.phone || "N/A"}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-300 hover:text-white rounded-xl hover:bg-white/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body / Form */}
        <form onSubmit={onSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {appointment.is_referral && (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-50 via-violet-50 to-purple-50 border border-indigo-200 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-indigo-900 inline-flex items-center gap-1.5">
                  <Share2 className="w-4 h-4 text-indigo-600" />
                  Referred Patient Handover — Referred by{" "}
                  {appointment.referred_by_doctor_name || "Referring Specialist"}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                  Pre-Loaded Clinical Record
                </span>
              </div>
              {appointment.referral_reason && (
                <p className="text-xs text-indigo-800">
                  <span className="font-bold">Referral Reason:</span> {appointment.referral_reason}
                </p>
              )}
              <p className="text-[11px] text-indigo-700">
                Prior vitals, diagnosis, medications ({medicines.filter((m) => m.medicine_name).length}), and ordered lab tests ({orderedLabTests.length}) are pre-loaded below. Review, edit, or add items before finalizing.
              </p>
            </div>
          )}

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
                  onChange={(e) => onBpSystolicChange(e.target.value)}
                  placeholder="120"
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-600">BP Diastolic</label>
                <input
                  type="number"
                  value={bpDiastolic}
                  onChange={(e) => onBpDiastolicChange(e.target.value)}
                  placeholder="80"
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-600">Pulse (bpm)</label>
                <input
                  type="number"
                  value={pulse}
                  onChange={(e) => onPulseChange(e.target.value)}
                  placeholder="72"
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-600">Temp (°F)</label>
                <input
                  type="text"
                  value={temperature}
                  onChange={(e) => onTemperatureChange(e.target.value)}
                  placeholder="98.6"
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-600">Weight (kg)</label>
                <input
                  type="number"
                  value={weightKg}
                  onChange={(e) => onWeightKgChange(e.target.value)}
                  placeholder="68"
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-600">Height (cm)</label>
                <input
                  type="number"
                  value={heightCm}
                  onChange={(e) => onHeightCmChange(e.target.value)}
                  placeholder="170"
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-600">SpO2 (%)</label>
                <input
                  type="number"
                  value={spo2}
                  onChange={(e) => onSpo2Change(e.target.value)}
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
                onChange={(e) => onSymptomsChange(e.target.value)}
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
                onChange={(e) => onDiagnosisChange(e.target.value)}
                placeholder="e.g. Acute Viral Upper Respiratory Infection, Mild Hypertension"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Section 3: Facility / Bed / Admission Selector */}
          <div className="space-y-3 p-4 bg-slate-50/80 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                Patient Disposition &amp; Facility Assignment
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
              {FACILITY_OPTIONS.map((fac) => (
                <button
                  key={fac.key}
                  type="button"
                  onClick={() => {
                    onBedAssignmentChange(fac.key);
                    if (fac.key === "OPD") onSelectedUnitIdChange("");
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
                    onChange={(e) => onSelectedUnitIdChange(e.target.value)}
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
                        <option key={u.id} value={u.id} disabled={u.status === "BOOKED"}>
                          {u.unit_code} - {u.unit_name} ({u.floor || "1st Floor"}) | ৳{" "}
                          {Number(u.daily_price).toLocaleString()}/day{" "}
                          {u.status === "BOOKED" ? "[BOOKED]" : "[FREE]"}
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
                onClick={onAddMedicine}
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
                  onClick={onAddMedicine}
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
                      <label className="text-[10px] font-semibold text-slate-500">
                        Medicine Name &amp; Strength
                      </label>
                      <input
                        type="text"
                        value={med.medicine_name}
                        onChange={(e) => onUpdateMedicine(idx, "medicine_name", e.target.value)}
                        placeholder="e.g. Tab. Azithromycin 500mg"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="text-[10px] font-semibold text-slate-500">Dosage</label>
                      <input
                        type="text"
                        value={med.dosage}
                        onChange={(e) => onUpdateMedicine(idx, "dosage", e.target.value)}
                        placeholder="1 Tablet"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="text-[10px] font-semibold text-slate-500">Frequency</label>
                      <input
                        type="text"
                        value={med.frequency}
                        onChange={(e) => onUpdateMedicine(idx, "frequency", e.target.value)}
                        placeholder="1-0-1"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="text-[10px] font-semibold text-slate-500">Duration</label>
                      <input
                        type="text"
                        value={med.duration}
                        onChange={(e) => onUpdateMedicine(idx, "duration", e.target.value)}
                        placeholder="5 Days"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800"
                      />
                    </div>
                    <div className="md:col-span-2 flex items-center gap-2">
                      <div className="flex-1">
                        <label className="text-[10px] font-semibold text-slate-500">Meal Timing</label>
                        <select
                          value={med.meal_timing}
                          onChange={(e) =>
                            onUpdateMedicine(idx, "meal_timing", e.target.value as MealTiming)
                          }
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
                        onClick={() => onRemoveMedicine(idx)}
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

          {/* Section 4B: Diagnostic Lab Tests Ordered */}
          <div className="space-y-3 bg-indigo-50/40 border border-indigo-100 rounded-2xl p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-indigo-900 uppercase tracking-wider flex items-center gap-1.5">
                <FlaskConical className="w-4 h-4 text-indigo-600" /> Diagnostic Lab Tests Ordered ({orderedLabTests.length})
              </h4>
              <div className="flex items-center gap-2">
                <select
                  value={selectedCatalogLabId}
                  onChange={(e) => onSelectCatalogLabId(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs text-slate-800 max-w-xs"
                >
                  <option value="">Select lab test to order...</option>
                  {labCatalog.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.test_name || t.name} ({t.test_code || t.category}) — ৳
                      {Number(t.price_bdt ?? t.fee_bdt ?? 0).toLocaleString()}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddSelectedLab}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Test
                </button>
              </div>
            </div>

            {orderedLabTests.length === 0 ? (
              <p className="text-xs text-slate-500 italic">
                No diagnostic lab tests ordered for this visit.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {orderedLabTests.map((lt, idx) => (
                  <div
                    key={`${lt.test_name}-${idx}`}
                    className="inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-indigo-200 rounded-xl text-xs text-slate-800 shadow-2xs"
                  >
                    <FlaskConical className="w-3.5 h-3.5 text-indigo-600" />
                    <span className="font-bold">{lt.test_name}</span>
                    {lt.test_code && (
                      <span className="text-[10px] font-mono text-slate-500">({lt.test_code})</span>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveLabTest(idx)}
                      title="Remove lab test"
                      className="text-rose-500 hover:text-rose-700 p-0.5 rounded"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 5: General Advice & Follow-Up */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Special Advice &amp; Instructions
              </label>
              <textarea
                rows={2}
                value={generalAdvice}
                onChange={(e) => onGeneralAdviceChange(e.target.value)}
                placeholder="e.g. Rest for 3 days, drink plenty of fluids, avoid cold exposure."
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Follow-Up Date</label>
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => onFollowUpDateChange(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <p className="text-[10px] text-slate-400 mt-1">
                Recommended checkup after course completion
              </p>
            </div>
          </div>

          {/* Modal Footer Actions */}
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3 flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={onOpenRefer}
              className="clickable-trigger px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-500/20 flex items-center gap-2 transition disabled:opacity-50"
            >
              <Share2 className="w-4 h-4" /> Save &amp; Refer to Another Doctor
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
                  <CheckCircle className="w-4 h-4" /> Save &amp; Return to Patient
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
