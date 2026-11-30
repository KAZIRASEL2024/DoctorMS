"use client";

import React from "react";
import { ReferPatientModal } from "@/components/modals/refer-patient-modal";
import { ReferralLabTestItem } from "@/types";
import {
  BedAssignmentType,
  DoctorAppointment,
  MedicationItem,
  ReferralSuccessResult,
  ReferralVitalsSnapshot,
} from "./types";

export interface ReferDoctorModalProps {
  isOpen: boolean;
  onClose: () => void;
  appointment: DoctorAppointment | null;
  diagnosis: string;
  symptoms: string;
  vitals: ReferralVitalsSnapshot;
  bedAssignment: BedAssignmentType;
  generalAdvice: string;
  medicines: MedicationItem[];
  orderedLabTests: ReferralLabTestItem[];
  onSuccess: (result: ReferralSuccessResult) => void;
}

export function ReferDoctorModal({
  isOpen,
  onClose,
  appointment,
  diagnosis,
  symptoms,
  vitals,
  bedAssignment,
  generalAdvice,
  medicines,
  orderedLabTests,
  onSuccess,
}: ReferDoctorModalProps) {
  if (!isOpen || !appointment) return null;

  const patientName =
    appointment.patient_name ||
    `${appointment.patient?.first_name || ""} ${appointment.patient?.last_name || ""}`.trim() ||
    "Patient";

  return (
    <ReferPatientModal
      isOpen={isOpen}
      onClose={onClose}
      patientId={appointment.patient_id}
      patientName={patientName}
      patientMrn={appointment.patient_mrn || appointment.patient?.mrn}
      sourceAppointmentId={appointment.id}
      initialDiagnosis={diagnosis}
      initialSymptoms={symptoms}
      initialVitals={{
        systolic: vitals.systolic,
        diastolic: vitals.diastolic,
        pulse: vitals.pulse,
        temp: vitals.temp,
        weight: vitals.weight,
        height: vitals.height,
      }}
      initialBedAssignment={bedAssignment}
      initialAdvice={generalAdvice}
      initialMedications={medicines
        .filter((m) => m.medicine_name.trim().length > 0)
        .map((m) => ({
          medicine_name: m.medicine_name.trim(),
          dosage: m.dosage,
          frequency: m.frequency,
          duration: m.duration,
          meal_timing: m.meal_timing,
          instructions: m.instructions,
        }))}
      initialLabTests={orderedLabTests}
      onSuccess={(res) => onSuccess(res as ReferralSuccessResult)}
    />
  );
}
