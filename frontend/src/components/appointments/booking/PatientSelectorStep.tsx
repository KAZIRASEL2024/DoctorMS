"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import { Search, User, ShieldCheck, AlertCircle, Clock, Mail, MapPin, Phone } from "lucide-react";
import { Patient } from "@/types";
import { formatDoctorName } from "@/lib/utils";

export interface WalkinPatientData {
  firstName: string;
  lastName: string;
  phone: string;
  gender: string;
  dateOfBirth: string;
  address: string;
  emergencyName: string;
  emergencyPhone: string;
}

interface PatientSelectorStepProps {
  patients: Patient[];
  loadingPatients: boolean;
  selectedPatient: Patient | null;
  onPatientChange: (patient: Patient | null) => void;
  preloadedPatient: Patient | null;
  queryPatientId: string;
  isPatientUser: boolean;
  errors: Record<string, string>;
  onPatientError: (field: string, message: string | null) => void;
  onWalkinDataChange: (data: WalkinPatientData | null) => void;
}

export function PatientSelectorStep({
  patients,
  loadingPatients,
  selectedPatient,
  onPatientChange,
  preloadedPatient,
  queryPatientId,
  isPatientUser,
  errors,
  onPatientError,
  onWalkinDataChange,
}: PatientSelectorStepProps) {
  const [patientSearch, setPatientSearch] = useState("");
  const [isWalkinMode, setIsWalkinMode] = useState(false);
  const [walkinFirstName, setWalkinFirstName] = useState("");
  const [walkinLastName, setWalkinLastName] = useState("");
  const [walkinPhone, setWalkinPhone] = useState("");
  const [walkinGender, setWalkinGender] = useState("MALE");
  const [walkinDob, setWalkinDob] = useState("1995-01-01");
  const [walkinAddress, setWalkinAddress] = useState("Dhaka, Bangladesh");
  const [walkinEmergencyName, setWalkinEmergencyName] = useState("");
  const [walkinEmergencyPhone, setWalkinEmergencyPhone] = useState("");

  const walkinData: WalkinPatientData | null = isWalkinMode
    ? {
        firstName: walkinFirstName.trim(),
        lastName: walkinLastName.trim(),
        phone: walkinPhone.trim(),
        gender: walkinGender,
        dateOfBirth: walkinDob,
        address: walkinAddress.trim(),
        emergencyName: walkinEmergencyName.trim(),
        emergencyPhone: walkinEmergencyPhone.trim(),
      }
    : null;

  useEffect(() => {
    onWalkinDataChange(walkinData);
  }, [walkinData, onWalkinDataChange]);

  // Auto-select preloaded patient from query param
  useEffect(() => {
    if (preloadedPatient && !selectedPatient) {
      onPatientChange(preloadedPatient);
      onPatientError("patient", null);
    }
  }, [preloadedPatient, selectedPatient, onPatientChange, onPatientError]);

  // Auto-fill own profile when patient user
  useEffect(() => {
    if (isPatientUser && preloadedPatient && !selectedPatient) {
      onPatientChange(preloadedPatient);
      onPatientError("patient", null);
    }
  }, [isPatientUser, preloadedPatient, selectedPatient, onPatientChange, onPatientError]);

  const filteredPatients = useMemo(() => {
    if (!patientSearch.trim()) return patients.slice(0, 25);
    const q = patientSearch.toLowerCase();
    return patients.filter((p) => {
      const name = `${p.first_name} ${p.last_name}`.toLowerCase();
      const mrn = (p.mrn || "").toLowerCase();
      const phone = (p.phone || "").toLowerCase();
      return name.includes(q) || mrn.includes(q) || phone.includes(q);
    });
  }, [patients, patientSearch]);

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

  const handleSelectPatient = useCallback(
    (patient: Patient) => {
      onPatientChange(patient);
      setIsWalkinMode(false);
      onPatientError("patient", null);
    },
    [onPatientChange, onPatientError]
  );

  const handleClearPatient = useCallback(() => {
    onPatientChange(null);
    setIsWalkinMode(false);
    onPatientError("patient", null);
  }, [onPatientChange, onPatientError]);

  if (isPatientUser && selectedPatient) {
    return (
      <div className="p-5 rounded-2xl bg-emerald-50/60 border border-emerald-100 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-emerald-600" />
            <h4 className="text-xs font-bold text-emerald-900 uppercase tracking-wider">
              Consultation Registered For (Self)
            </h4>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Patient Profile Verified
          </span>
        </div>

        <div className="p-4 bg-white rounded-xl border border-emerald-100 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-base text-slate-900">
                {selectedPatient.first_name} {selectedPatient.last_name}
              </h3>
              <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-slate-500">
                <span>
                  MRN: <strong className="font-mono text-slate-700">{selectedPatient.mrn}</strong>
                </span>
                <span>
                  Phone: <strong className="text-slate-700">{selectedPatient.phone}</strong>
                </span>
                <span>
                  Gender: <strong className="text-slate-700">{selectedPatient.gender}</strong>
                </span>
                {selectedPatient.blood_group && (
                  <span>
                    Blood: <strong className="text-rose-600">{selectedPatient.blood_group}</strong>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-slate-500">
          Your patient profile is automatically linked to this appointment. You do not need to search or
          select another profile.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {!isPatientUser && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={patientSearch}
              onChange={(e) => setPatientSearch(e.target.value)}
              placeholder="Search patient by Name, Phone, or MRN..."
              className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {loadingPatients ? (
              <div className="py-8 text-center text-sm text-slate-500">
                Loading patient directory...
              </div>
            ) : patients.length === 0 ? (
              <div className="p-4 text-center text-sm text-slate-500">
                No patients found matching your search.
              </div>
            ) : (
              filteredPatients.map((p) => (
                <div
                  key={p.id}
                  onClick={() => handleSelectPatient(p)}
                  className={`p-3 rounded-lg border cursor-pointer transition flex items-center justify-between ${
                    selectedPatient?.id === p.id
                      ? "bg-emerald-50 border-emerald-500"
                      : "hover:bg-slate-50 border-slate-200"
                  }`}
                >
                  <div>
                    <div className="font-semibold text-sm text-slate-800">
                      {p.first_name} {p.last_name}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-3 mt-0.5">
                      <span>
                        MRN: <strong className="font-mono text-slate-700">{p.mrn}</strong>
                      </span>
                      <span>Phone: {p.phone}</span>
                      <span>DOB: {p.date_of_birth}</span>
                    </div>
                  </div>
                  <span className="text-xs px-2 py-0.5 bg-slate-100 text-slate-600 rounded">
                    {p.gender}
                  </span>
                </div>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setIsWalkinMode((prev) => !prev);
              if (!isWalkinMode) onPatientChange(null);
            }}
            className={`w-full py-2.5 rounded-lg text-xs font-semibold border transition flex items-center justify-center gap-1.5 ${
              isWalkinMode
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {isWalkinMode ? (
              <>
                <User className="w-3.5 h-3.5" /> Use Existing Patient
              </>
            ) : (
              <>
                <User className="w-3.5 h-3.5" /> Walk-in Registration
              </>
            )}
          </button>
        </div>
      )}

      {isWalkinMode && !isPatientUser && (
        <div className="space-y-4 p-4 bg-slate-50/50 rounded-xl border border-slate-200">
          <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-slate-500" />
            Walk-in Patient Details
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                First Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={walkinFirstName}
                onChange={(e) => setWalkinFirstName(e.target.value)}
                placeholder="First name"
                className={`w-full pl-3 pr-3 py-2 rounded-lg text-xs text-slate-800 bg-white border transition focus:outline-none focus:ring-2 ${
                  errors.walkinFirstName ? "border-rose-400 focus:ring-rose-400 bg-rose-50/20" : "border-slate-200 focus:ring-emerald-500"
                }`}
              />
              {errors.walkinFirstName && (
                <p className="text-xs text-rose-600 mt-1 flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span>{errors.walkinFirstName}</span>
                </p>
              )}
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Last Name
              </label>
              <input
                type="text"
                value={walkinLastName}
                onChange={(e) => setWalkinLastName(e.target.value)}
                placeholder="Last name"
                className="w-full pl-3 pr-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Phone <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                <input
                  type="tel"
                  value={walkinPhone}
                  onChange={(e) => setWalkinPhone(e.target.value)}
                  placeholder="e.g. 01712345678"
                  className={`w-full pl-9 pr-3 py-2 rounded-lg text-xs text-slate-800 bg-white border transition focus:outline-none focus:ring-2 ${
                    errors.walkinPhone ? "border-rose-400 focus:ring-rose-400 bg-rose-50/20" : "border-slate-200 focus:ring-emerald-500"
                  }`}
                />
              </div>
              {errors.walkinPhone && (
                <p className="text-xs text-rose-600 mt-1 flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span>{errors.walkinPhone}</span>
                </p>
              )}
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Gender
              </label>
              <select
                value={walkinGender}
                onChange={(e) => setWalkinGender(e.target.value)}
                className="w-full pl-3 pr-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Date of Birth
              </label>
              <input
                type="date"
                value={walkinDob}
                onChange={(e) => setWalkinDob(e.target.value)}
                className="w-full pl-3 pr-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Address
              </label>
              <input
                type="text"
                value={walkinAddress}
                onChange={(e) => setWalkinAddress(e.target.value)}
                placeholder="Dhaka, Bangladesh"
                className="w-full pl-3 pr-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Emergency Contact Name
              </label>
              <input
                type="text"
                value={walkinEmergencyName}
                onChange={(e) => setWalkinEmergencyName(e.target.value)}
                placeholder="Attendant name"
                className="w-full pl-3 pr-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Emergency Contact Phone
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                <input
                  type="tel"
                  value={walkinEmergencyPhone}
                  onChange={(e) => setWalkinEmergencyPhone(e.target.value)}
                  placeholder="Emergency phone"
                  className="w-full pl-9 pr-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-amber-100/90 border border-amber-300 flex items-start gap-2 text-xs text-amber-950 font-medium">
            <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Walk-in patient will be registered during booking. Required: First name and Phone.
            </span>
          </div>
        </div>
      )}

      {errors.patient && (
        <p className="text-xs text-rose-600 mt-1.5 flex items-center gap-1 font-medium">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errors.patient}</span>
        </p>
      )}
    </div>
  );
}
