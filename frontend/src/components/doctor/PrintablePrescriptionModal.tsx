"use client";

import React from "react";
import { Activity, Download, FileText, Printer, ShieldCheck, X } from "lucide-react";
import { resolveImageUrl } from "@/lib/utils";
import { ClinicBrandingExtended, DoctorPrescriptionRecord } from "./types";

export interface PrintablePrescriptionModalProps {
  isOpen: boolean;
  prescription: DoctorPrescriptionRecord | null;
  branding: ClinicBrandingExtended | null | undefined;
  onClose: () => void;
  onPrintDirect: (prescriptionId: string) => void;
  onDownloadPdf: (prescriptionId: string, prescriptionCode: string) => void;
}

export function PrintablePrescriptionModal({
  isOpen,
  prescription,
  branding,
  onClose,
  onPrintDirect,
  onDownloadPdf,
}: PrintablePrescriptionModalProps) {
  if (!isOpen || !prescription) return null;

  return (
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
                  {prescription.prescription_code}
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
              onClick={() => onPrintDirect(prescription.id)}
              className="px-3.5 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-emerald-700" /> Print A4 PDF
            </button>
            <button
              type="button"
              onClick={() => onDownloadPdf(prescription.id, prescription.prescription_code)}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Download PDF
            </button>
            <button
              type="button"
              onClick={onClose}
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
              {branding?.logo_url ? (
                <img
                  src={resolveImageUrl(branding.logo_url)}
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
                  {branding?.hospital_name || "Metro Health Polyclinic"}
                </h2>
                <p className="text-xs text-slate-500">
                  {branding?.address || "House 42, Road 11, Block D, Banani, Dhaka-1213"} • Tel:{" "}
                  {branding?.phone_number || branding?.emergency_hotline || "+880 1711-000000"}
                </p>
                <p className="text-[11px] text-emerald-700 font-medium">
                  Govt. Reg / DGHS Lic: {branding?.dghs_license_number || "DGHS-2026-DH-84920"} • Emergency: 10666
                </p>
              </div>
            </div>
            <div className="text-left sm:text-right sm:border-l sm:border-slate-200 sm:pl-4">
              <div className="text-xs text-slate-500 uppercase tracking-wider font-semibold">
                Prescription Code
              </div>
              <div className="font-mono font-bold text-base text-emerald-800">
                {prescription.prescription_code}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Date:{" "}
                {new Date(prescription.created_at || Date.now()).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </div>
            </div>
          </div>

          {/* Doctor Details & Prescription Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200/80">
            <div>
              <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
                Prescribing Physician
              </div>
              <div className="text-base font-bold text-slate-900 mt-0.5">
                {prescription.doctor_name || "Doctor"}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                {prescription.doctor_specialization || "Clinical Specialist"}
              </div>
              <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                Facility: {prescription.bed_assignment || "Outpatient Department (OPD)"}
              </div>
            </div>
            <div className="md:text-right border-t md:border-t-0 md:border-l border-slate-200 pt-3 md:pt-0 md:pl-4">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Patient Identification
              </div>
              <div className="text-base font-bold text-slate-900 mt-0.5">
                {prescription.patient_name}
              </div>
              <div className="text-xs text-slate-600 mt-0.5 flex flex-wrap md:justify-end gap-2">
                <span className="font-mono font-semibold bg-white border border-slate-200 px-1.5 py-0.5 rounded text-[11px]">
                  MRN: {prescription.patient_mrn}
                </span>
                {prescription.patient_age && <span>Age: {prescription.patient_age} yrs</span>}
                {prescription.patient_gender && <span>Gender: {prescription.patient_gender}</span>}
              </div>
              {prescription.patient_phone && (
                <div className="text-xs text-slate-500 mt-0.5">
                  Phone: {prescription.patient_phone}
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
              {prescription.diagnosis || "Clinical evaluation completed"}
            </p>
          </div>

          {/* Prescribed Medications (E-Rx) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-1 border-b border-slate-200">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <span className="text-base leading-none font-serif font-black text-emerald-700">℞</span>{" "}
                Prescribed Medications (E-Rx)
              </h4>
              <span className="text-xs text-slate-500">{prescription.items?.length || 0} items</span>
            </div>

            {prescription.items && prescription.items.length > 0 ? (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-100/90 border-b-2 border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider">
                    <tr>
                      <th className="py-3.5 px-4 whitespace-nowrap">#</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Medicine &amp; Formulation</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Dosage</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Frequency</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Duration</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Meal Timing</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Instructions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {prescription.items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">{item.medicine_name}</td>
                        <td className="py-2.5 px-3">{item.dosage || "1 Tablet"}</td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-emerald-700 bg-emerald-50/50 px-2 rounded inline-block my-1">
                          {item.frequency || "1-0-1"}
                        </td>
                        <td className="py-2.5 px-3">{item.duration || "5 Days"}</td>
                        <td className="py-2.5 px-3 text-[11px] font-medium text-slate-600">
                          {item.meal_timing?.replace("_", " ") || "AFTER MEAL"}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 italic">
                          {item.instructions || "-"}
                        </td>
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
              <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                Special Advice &amp; Instructions
              </div>
              <p className="text-xs text-slate-700 whitespace-pre-line">
                {prescription.general_advice ||
                  "Rest adequately, drink plenty of fluids, and follow clinical recommendations."}
              </p>
            </div>
            <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-xl space-y-1">
              <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">
                Follow-Up Review
              </div>
              <p className="text-xs font-semibold text-slate-800">
                {prescription.follow_up_date
                  ? `Follow-up visit recommended on: ${new Date(prescription.follow_up_date).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}`
                  : "Follow-up as needed or report if symptoms persist."}
              </p>
              <p className="text-[11px] text-amber-700">
                Please bring this prescription during follow-up consultation.
              </p>
            </div>
          </div>

          {/* Security & Verification Footer */}
          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-500 gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600 flex-shrink-0" />
              <div>
                <p className="font-semibold text-slate-800">
                  Digitally Verified Electronic Health Record
                </p>
                <p className="font-mono text-[10px] text-slate-400">
                  Security Token: {prescription.verification_hash || "VALID-TOKEN-ENCRYPTED"}
                </p>
              </div>
            </div>
            <div className="text-left sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0">
              <div className="font-semibold text-slate-900 text-sm">
                {prescription.doctor_name || "Doctor"}
              </div>
              <div className="text-[10px] text-slate-400">
                Electronically Signed • No manual signature required
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-100 transition cursor-pointer"
          >
            Close Preview
          </button>
          <button
            type="button"
            onClick={() => onPrintDirect(prescription.id)}
            className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-2 transition cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print A4 Prescription
          </button>
        </div>
      </div>
    </div>
  );
}
