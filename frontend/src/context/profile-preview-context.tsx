"use client";

import React, { createContext, useContext, useState, ReactNode } from "react";
import { DoctorProfileModal } from "@/components/modals/doctor-profile-modal";
import { PatientProfileModal } from "@/components/modals/patient-profile-modal";

export interface PatientFallbackData {
  name?: string;
  mrn?: string;
  phone?: string;
  gender?: string;
  blood_group?: string;
  address?: string;
  email?: string;
}

export interface DoctorFallbackData {
  name?: string;
  specialization?: string;
  phone?: string;
  email?: string;
  room_number?: string;
}

interface ProfilePreviewContextType {
  openDoctorProfile: (doctorId?: string | null, fallbackData?: DoctorFallbackData) => void;
  openPatientProfile: (patientId?: string | null, fallbackData?: PatientFallbackData) => void;
  closeModals: () => void;
}

const ProfilePreviewContext = createContext<ProfilePreviewContextType | undefined>(undefined);

export const ProfilePreviewProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | null>(null);
  const [doctorFallback, setDoctorFallback] = useState<DoctorFallbackData | undefined>(undefined);

  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [patientFallback, setPatientFallback] = useState<PatientFallbackData | undefined>(undefined);

  const openDoctorProfile = (doctorId?: string | null, fallbackData?: DoctorFallbackData) => {
    const targetId = doctorId || fallbackData?.name;
    if (!targetId) return;
    setSelectedDoctorId(targetId);
    setDoctorFallback(fallbackData);
  };

  const openPatientProfile = (patientId?: string | null, fallbackData?: PatientFallbackData) => {
    const targetId = patientId || fallbackData?.mrn || fallbackData?.name;
    if (!targetId) return;
    setSelectedPatientId(targetId);
    setPatientFallback(fallbackData);
  };

  const closeModals = () => {
    setSelectedDoctorId(null);
    setDoctorFallback(undefined);
    setSelectedPatientId(null);
    setPatientFallback(undefined);
  };

  return (
    <ProfilePreviewContext.Provider value={{ openDoctorProfile, openPatientProfile, closeModals }}>
      {children}
      {selectedDoctorId && (
        <DoctorProfileModal
          doctorId={selectedDoctorId}
          fallbackData={doctorFallback}
          onClose={() => {
            setSelectedDoctorId(null);
            setDoctorFallback(undefined);
          }}
        />
      )}
      {selectedPatientId && (
        <PatientProfileModal
          patientId={selectedPatientId}
          fallbackData={patientFallback}
          onClose={() => {
            setSelectedPatientId(null);
            setPatientFallback(undefined);
          }}
        />
      )}
    </ProfilePreviewContext.Provider>
  );
};

export const useProfilePreview = (): ProfilePreviewContextType => {
  const context = useContext(ProfilePreviewContext);
  if (!context) {
    throw new Error("useProfilePreview must be used within a ProfilePreviewProvider");
  }
  return context;
};
