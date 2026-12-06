"use client";

import React from "react";
import {
  Activity,
  ArrowUpDown,
  CheckCircle,
  Clock,
  FileText,
  Lock,
  Search,
  Share2,
  Stethoscope,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { DoctorAppointment, QueueTabKey } from "./types";

export interface PatientProfilePreviewMeta {
  name?: string;
  mrn?: string;
  phone?: string;
  gender?: string;
}

export interface DoctorQueuePanelProps {
  activeTab: QueueTabKey;
  onTabChange: (tab: QueueTabKey) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  isLoading: boolean;
  filteredAppointments: DoctorAppointment[];
  todayCount: number;
  checkedInCount: number;
  completedCount: number;
  upcomingCount: number;
  todayStr: string;
  formatBookedSlot: (dateStr: string) => string;
  isSlotLocked: (startTime: string, status?: string) => boolean;
  getLockBadgeText: (startTime: string) => string;
  getHoursUntilVisit: (appt: DoctorAppointment) => number;
  onOpenPatientProfile: (idOrMrn: string | undefined, meta: PatientProfilePreviewMeta) => void;
  onCheckIn: (appt: DoctorAppointment) => void;
  onOpenConsultation: (appt: DoctorAppointment) => void;
  onOpenPrescriptionModal: (appt: DoctorAppointment) => void;
  onOpenClinicalSummary: (appt: DoctorAppointment) => void;
  onOpenSlotManagement: (appt: DoctorAppointment) => void;
  onOpenDoctorCancelModal: (appt: DoctorAppointment) => void;
}

export function DoctorQueuePanel({
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  isLoading,
  filteredAppointments,
  todayCount,
  checkedInCount,
  completedCount,
  upcomingCount,
  todayStr,
  formatBookedSlot,
  isSlotLocked,
  getLockBadgeText,
  getHoursUntilVisit,
  onOpenPatientProfile,
  onCheckIn,
  onOpenConsultation,
  onOpenPrescriptionModal,
  onOpenClinicalSummary,
  onOpenSlotManagement,
  onOpenDoctorCancelModal,
}: DoctorQueuePanelProps) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Table Header & Controls */}
      <div className="p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-slate-800 text-base flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-600" />
            Today&apos;s &amp; Upcoming Patient Queue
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
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search patient, MRN, phone..."
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center bg-slate-100 p-1 rounded-lg text-xs font-medium text-slate-600">
            <button
              onClick={() => onTabChange("TODAY")}
              className={`px-3 py-1 rounded-md transition ${
                activeTab === "TODAY" ? "bg-white text-emerald-600 shadow-xs font-semibold" : "hover:text-slate-900"
              }`}
            >
              Today ({todayCount})
            </button>
            <button
              onClick={() => onTabChange("CHECKED_IN")}
              className={`px-3 py-1 rounded-md transition ${
                activeTab === "CHECKED_IN" ? "bg-white text-emerald-600 shadow-xs font-semibold" : "hover:text-slate-900"
              }`}
            >
              Checked-In ({checkedInCount})
            </button>
            <button
              onClick={() => onTabChange("COMPLETED")}
              className={`px-3 py-1 rounded-md transition ${
                activeTab === "COMPLETED" ? "bg-white text-emerald-600 shadow-xs font-semibold" : "hover:text-slate-900"
              }`}
            >
              Completed ({completedCount})
            </button>
            <button
              onClick={() => onTabChange("UPCOMING")}
              className={`px-3 py-1 rounded-md transition ${
                activeTab === "UPCOMING" ? "bg-white text-emerald-600 shadow-xs font-semibold" : "hover:text-slate-900"
              }`}
            >
              Upcoming / All ({upcomingCount})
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
            <thead className="bg-slate-100/90 border-b-2 border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider">
              <tr>
                <th className="py-3.5 px-4 whitespace-nowrap sticky left-0 bg-slate-100 z-10 shadow-xs">Patient Information</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Schedule / Slot</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Reason / Complaint</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Status</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAppointments.map((appt) => {
                const pName =
                  appt.patient_name ||
                  `${appt.patient?.first_name || ""} ${appt.patient?.last_name || ""}`.trim() ||
                  "Patient";
                const initials =
                  pName
                    .split(" ")
                    .filter(Boolean)
                    .map((w: string) => w[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase() || "P";
                const isToday = appt.start_time?.startsWith(todayStr);

                return (
                  <tr key={appt.id} className="interactive-row transition-colors duration-150">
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
                                onOpenPatientProfile(appt.patient_id || appt.patient_mrn, {
                                  name: pName,
                                  mrn: appt.patient_mrn || appt.patient?.mrn,
                                  phone: appt.patient_phone || appt.patient?.phone,
                                  gender: appt.patient_gender || appt.patient?.gender,
                                })
                              }
                              className="clickable-trigger text-left cursor-pointer"
                            >
                              {pName}
                            </button>
                            {appt.serial_code && (
                              <span className="font-mono text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-1.5 py-0.2 rounded-full">
                                {appt.serial_code}
                              </span>
                            )}
                            {appt.is_referral && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider bg-indigo-100 text-indigo-800 border border-indigo-300 px-2 py-0.5 rounded-full">
                                <Share2 className="w-2.5 h-2.5 text-indigo-600" />
                                Referred Patient
                              </span>
                            )}
                          </div>
                          {appt.is_referral && appt.referred_by_doctor_name && (
                            <div className="text-[11px] font-semibold text-indigo-700 mt-0.5">
                              Referred by {appt.referred_by_doctor_name}
                            </div>
                          )}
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
                          <span className="text-emerald-700 font-medium bg-emerald-50 px-1.5 py-0.5 rounded">
                            Today&apos;s Appointment
                          </span>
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
                            onClick={() => onOpenPrescriptionModal(appt)}
                            className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold rounded-lg text-xs border border-emerald-200 transition inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                            title="View & Print Official Hospital Prescription PDF"
                          >
                            <FileText className="w-3.5 h-3.5 text-emerald-600" /> View / Print Prescription PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenClinicalSummary(appt)}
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
                              onClick={() => onCheckIn(appt)}
                              className="px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              title="Mark patient arrived & checked-in at reception"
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
                            onClick={() => onOpenSlotManagement(appt)}
                            className="px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 font-semibold rounded-lg text-xs border border-sky-200 transition inline-flex items-center gap-1 cursor-pointer"
                            title="Reschedule to now or swap patient"
                          >
                            <ArrowUpDown className="w-3 h-3" /> Slot / Swap
                          </button>
                          {getHoursUntilVisit(appt) >= 5 ? (
                            <button
                              type="button"
                              onClick={() => onOpenDoctorCancelModal(appt)}
                              className="px-2.5 py-1.5 border border-rose-300 text-rose-700 hover:bg-rose-50 font-bold rounded-lg text-xs transition inline-flex items-center gap-1 cursor-pointer"
                              title="Cancel scheduled appointment (80% refund if >= 5 hours in advance)"
                            >
                              <X className="w-3 h-3" /> Cancel Visit (80% Refund)
                            </button>
                          ) : (
                            <span
                              className="px-2 py-1.5 bg-slate-100 text-slate-500 border border-slate-200 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-not-allowed"
                              title="Appointments cannot be cancelled within 5 hours of scheduled time."
                            >
                              <Lock className="w-3 h-3 text-slate-400" /> Cancel Locked (&lt; 5h before visit)
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          {appt.status === "SCHEDULED" && (
                            <button
                              type="button"
                              onClick={() => onCheckIn(appt)}
                              className="px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              title="Mark patient arrived & checked-in at reception"
                            >
                              <UserCheck className="w-3.5 h-3.5 text-sky-600" /> Check In
                            </button>
                          )}
                          <button
                            onClick={() => onOpenConsultation(appt)}
                            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs shadow-xs transition inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Stethoscope className="w-3.5 h-3.5" /> Consult &amp; Write Treatment
                          </button>
                          {appt.status !== "IN_CONSULTATION" &&
                            (getHoursUntilVisit(appt) >= 5 ? (
                              <button
                                type="button"
                                onClick={() => onOpenDoctorCancelModal(appt)}
                                className="px-2.5 py-1.5 border border-rose-300 text-rose-700 hover:bg-rose-50 font-bold rounded-lg text-xs transition inline-flex items-center gap-1 cursor-pointer"
                                title="Cancel scheduled appointment (80% refund if >= 5 hours in advance)"
                              >
                                <X className="w-3 h-3" /> Cancel Visit (80% Refund)
                              </button>
                            ) : (
                              <span
                                className="px-2 py-1.5 bg-slate-100 text-slate-500 border border-slate-200 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-not-allowed"
                                title="Appointments cannot be cancelled within 5 hours of scheduled time."
                              >
                                <Lock className="w-3 h-3 text-slate-400" /> Cancel Locked (&lt; 5h before visit)
                              </span>
                            ))}
                          <button
                            type="button"
                            onClick={() => onOpenSlotManagement(appt)}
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
  );
}
