"use client";

import Link from "next/link";
import { Calendar, Clock, MapPin, FileText, ArrowRight, PlusCircle } from "lucide-react";
import { resolveImageUrl } from "@/lib/utils";
import {
  isTerminalApptStatus,
  formatApptDateDisplay,
  formatApptTimeSlotDisplay,
  getReportingTimeLabel,
} from "@/lib/appointment-display";
import type { AppointmentItem } from "./types";

interface AppointmentsCardProps {
  appointments: AppointmentItem[];
}

export function AppointmentsCard({ appointments }: AppointmentsCardProps) {
  const list = Array.isArray(appointments) ? appointments : [];

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 transition-all duration-200 p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900">My Appointments</h2>
          <p className="text-xs font-medium text-slate-600">Scheduled visits, queue status, and doctor consultations</p>
        </div>
        <Link
          href="/dashboard/appointments/book"
          className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
        >
          <span>Book New</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {list.length === 0 ? (
        <div className="text-center py-10 px-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          <Calendar className="w-10 h-10 text-slate-400 mx-auto mb-2" />
          <h3 className="text-sm font-semibold text-slate-700">No appointments scheduled yet</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Book an in-person or follow-up consultation with our cardiology, general medicine, and specialist physicians.
          </p>
          <Link
            href="/dashboard/appointments/book"
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold hover:bg-emerald-500 transition"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Schedule First Appointment</span>
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {list.slice(0, 8).map((appt) => {
            const docName = appt.doctor_name || "Doctor";
            const cleanDocName = docName.replace(/^(Dr\.|Prof\.)\s*/i, "").trim();
            const initials = cleanDocName
              .split(" ")
              .filter(Boolean)
              .map((n: string) => n[0])
              .join("")
              .slice(0, 2)
              .toUpperCase() || "DR";
            const specialty = appt.doctor_specialty || appt.doctor_specialization || "General Medicine";
            const serialText = appt.serial_code || (appt.serial_number ? `Serial #${String(appt.serial_number).padStart(2, "0")}` : "Serial #01");
            const isCompleted = appt.status === "COMPLETED";
            const isActiveUpcoming = !isTerminalApptStatus(appt.status);
            const dateLabel = formatApptDateDisplay(appt);
            const slotLabel = formatApptTimeSlotDisplay(appt);

            return (
              <div key={appt.id} className="interactive-card px-3 py-4 -mx-3 rounded-xl border border-transparent flex flex-col sm:flex-row sm:items-center justify-between gap-4 group">
                <div className="flex items-start gap-3.5">
                  {/* Doctor Avatar / DP with Status Dot Indicator */}
                  <div className="relative shrink-0">
                    {appt.doctor_avatar ? (
                      <img
                        src={resolveImageUrl(appt.doctor_avatar)}
                        alt={docName}
                        onError={(e) => {
                          (e.currentTarget as HTMLElement).style.display = "none";
                          const fb = (e.currentTarget.parentElement as HTMLElement)?.querySelector(".doc-fallback");
                          if (fb) (fb as HTMLElement).style.display = "flex";
                        }}
                        className="w-12 h-12 rounded-full object-cover border-2 border-emerald-100 shadow-xs"
                      />
                    ) : null}
                    <div
                      className={`w-12 h-12 rounded-full bg-gradient-to-tr from-emerald-600 to-emerald-500 text-white font-bold text-sm items-center justify-center border-2 border-emerald-100 shadow-xs doc-fallback ${appt.doctor_avatar ? "hidden" : "flex"}`}
                    >
                      {initials}
                    </div>
                    <span
                      className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${isCompleted
                        ? "bg-emerald-500"
                        : appt.status === "PENDING_PAYMENT"
                          ? "bg-amber-500 animate-pulse"
                          : appt.status === "IN_CONSULTATION"
                            ? "bg-amber-500 animate-ping"
                            : appt.status === "CHECKED_IN"
                              ? "bg-emerald-500"
                              : "bg-emerald-500"
                        }`}
                      title={`Status: ${appt.status}`}
                    />
                  </div>

                  {/* Doctor Consultation Info */}
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-600 transition">
                        {docName}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                        {specialty}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 shadow-2xs font-mono">
                        {serialText}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 pt-0.5">
                      <span className="font-mono font-medium text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                        {appt.appointment_number || "APT-CONSULT"}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                        <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{dateLabel}</span>
                        <span>&bull;</span>
                        <Clock className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{slotLabel}</span>
                      </span>
                      <span className="text-[10px] text-slate-500">
                        Please arrive at least 15 minutes early (by {getReportingTimeLabel(appt)}) to ensure smooth check-in for your serial.
                      </span>
                      {isActiveUpcoming && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                          UPCOMING / {String(appt.status || "SCHEDULED").replace("_", " ")}
                        </span>
                      )}
                      {appt.chamber_location && (
                        <span className="flex items-center gap-1 text-slate-600">
                          <MapPin className="w-3.5 h-3.5 text-rose-500" />
                          {appt.chamber_location}
                        </span>
                      )}
                    </div>

                    {appt.reason_for_visit && (
                      <p className="text-xs text-slate-500 italic mt-0.5">
                        &ldquo;{appt.reason_for_visit}&rdquo;
                      </p>
                    )}
                  </div>
                </div>

                {/* Right: Status Pill & View Rx / Prescription Button */}
                <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${isCompleted
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : appt.status === "CANCELLED" || appt.status === "NO_SHOW"
                        ? "bg-rose-50 text-rose-700 border border-rose-200"
                        : appt.status === "PENDING_PAYMENT"
                          ? "bg-amber-100 text-amber-900 border border-amber-300"
                          : appt.status === "IN_CONSULTATION"
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      }`}
                  >
                    {appt.status === "PENDING_PAYMENT"
                      ? "CONFIRMED"
                      : appt.status || "SCHEDULED"}
                  </span>

                  <Link
                    href="/dashboard/prescriptions"
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all duration-150 cursor-pointer flex items-center gap-1.5 ${isCompleted
                      ? "btn-brand-primary bg-emerald-600 text-white shadow-xs hover:brightness-110 hover:shadow-md active:scale-[0.99]"
                      : "btn-brand-secondary bg-slate-100 border border-slate-200 text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)]"
                      }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{isCompleted ? "View Rx" : "Prescription"}</span>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}