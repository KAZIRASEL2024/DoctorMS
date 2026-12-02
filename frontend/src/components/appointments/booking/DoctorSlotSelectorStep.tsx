"use client";

import React, { useMemo } from "react";
import { Search, UserIcon, Building2, AlertTriangle, Check, AlertCircle } from "lucide-react";
import { DoctorProfile, DoctorLeave } from "@/types";
import { formatDoctorName, resolveImageUrl } from "@/lib/utils";

// Standard full-day 30-minute fallback slots (slots are NEVER empty)
const DEFAULT_FALLBACK_SLOTS = [
  "09:00 AM", "09:30 AM", "10:00 AM", "10:30 AM",
  "11:00 AM", "11:30 AM", "12:00 PM", "12:30 PM",
  "02:00 PM", "02:30 PM", "03:00 PM", "03:30 PM",
  "04:00 PM", "04:30 PM", "05:00 PM", "05:30 PM",
  "06:00 PM", "06:30 PM", "07:00 PM", "07:30 PM",
  "08:00 PM", "08:30 PM"
];

// Robust Visiting Hours Parser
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
    slots.push(`${displayH.toString().padStart(2, "0")}:${min.toString().padStart(2, "0")} ${meridiem}`);
  }
  return slots;
}

interface DoctorSlotSelectorStepProps {
  doctors: DoctorProfile[];
  loadingDoctors: boolean;
  selectedDoctorId: string | null;
  onDoctorChange: (id: string | null) => void;
  appointmentDate: string;
  doctorLeaveOnDate: DoctorLeave | null;
  errors: Record<string, string>;
  onError: (field: string, message: string | null) => void;
}

export function DoctorSlotSelectorStep({
  doctors,
  loadingDoctors,
  selectedDoctorId,
  onDoctorChange,
  appointmentDate,
  doctorLeaveOnDate,
  errors,
  onError,
}: DoctorSlotSelectorStepProps) {
  const [doctorSearch, setDoctorSearch] = React.useState("");
  const [selectedSpecialty, setSelectedSpecialty] = React.useState<string>("All");

  const specialtyCategories = useMemo(() => {
    const set = new Set<string>();
    doctors.forEach((d) => {
      const spec = (d.specialization || d.specialty || "").trim();
      if (spec) set.add(spec);
    });
    return ["All", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [doctors]);

  const filteredDoctors = useMemo(() => {
    const q = doctorSearch.trim().toLowerCase();
    return doctors.filter((doc) => {
      const spec = (doc.specialization || doc.specialty || "").trim();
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

  const selectedDoctor = useMemo(() => {
    if (!selectedDoctorId) return null;
    return doctors.find((d) => String(d.id) === String(selectedDoctorId)) || null;
  }, [doctors, selectedDoctorId]);

  const handleSelectDoctor = (doc: DoctorProfile) => {
    onDoctorChange(String(doc.id));
    onError("doctorId", null);
  };

  const generatedSlots: string[] = useMemo(() => {
    if (!selectedDoctor) return DEFAULT_FALLBACK_SLOTS;
    const parsed = parseVisitingHoursToSlots(selectedDoctor.visiting_hours);
    return parsed.length >= 2 ? parsed : DEFAULT_FALLBACK_SLOTS;
  }, [selectedDoctor]);

  return (
    <div className="space-y-6">
      {/* STEP 1: DOCTOR SELECTION */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
              <UserIcon className="w-4 h-4 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Select Consulting Doctor <span className="text-rose-500">*</span>
              </h2>
              <p className="text-[11px] text-slate-500">
                Tap a doctor to open the instant booking card.
              </p>
            </div>
          </div>
          {doctors.length > 0 && (
            <span className="text-xs text-slate-500 font-medium">
              {doctors.length} Doctor{doctors.length === 1 ? "" : "s"} Available
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={doctorSearch}
              onChange={(e) => setDoctorSearch(e.target.value)}
              placeholder="Search doctor by name, specialty, or chamber..."
              className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div className="flex items-end gap-2">
            <label className="text-xs font-semibold text-slate-700">Specialty</label>
            <select
              value={selectedSpecialty}
              onChange={(e) => setSelectedSpecialty(e.target.value)}
              className="pl-3 pr-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {specialtyCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
            {filteredDoctors.map((doc) => {
              const isSelected = String(selectedDoctorId) === String(doc.id);
              const formattedName = formatDoctorName(doc.first_name, doc.last_name);
              const activeLeave = doc.confirmed_leaves?.find(
                (l) =>
                  l.status === "APPROVED" &&
                  appointmentDate >= l.start_date &&
                  appointmentDate <= l.end_date
              );
              const hasLeave = !!activeLeave;
              const initials = `${doc.first_name?.[0] || "D"}${doc.last_name?.[0] || "R"}`.toUpperCase();

              return (
                <button
                  key={doc.id}
                  type="button"
                  disabled={hasLeave}
                  onClick={() => handleSelectDoctor(doc)}
                  className={`p-3.5 rounded-xl border text-left transition-all duration-200 flex flex-col justify-between gap-3 group relative ${
                    isSelected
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
                      {hasLeave && (
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 mt-1.5 max-w-full">
                          <AlertTriangle className="w-3 h-3 text-amber-700 shrink-0" />
                          <span className="truncate">
                            On Leave ({activeLeave?.start_date.substring(5)} - {activeLeave?.end_date.substring(5)})
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                    <span className="font-bold text-emerald-800 bg-emerald-100/70 border border-emerald-200 px-2 py-0.5 rounded text-[10px]">
                      ৳{Number(doc.consultation_fee_bdt ?? (doc.consultation_fee || 1500)).toLocaleString()}
                    </span>
                    {hasLeave ? (
                      <span className="text-amber-700 font-semibold flex items-center gap-1 text-[10px]">
                        <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                        <span>On Leave</span>
                      </span>
                    ) : (
                      <span className="text-slate-500 text-[10px] truncate max-w-[130px]">
                        {doc.visiting_hours || "09:00 AM - 05:00 PM"}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {errors.doctorId && (
          <p className="text-xs text-rose-600 mt-1.5 flex items-center gap-1 font-medium">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{errors.doctorId}</span>
          </p>
        )}
      </div>
    </div>
  );
}
