"use client";

import Link from "next/link";
import { Sparkles, Calendar, MapPin } from "lucide-react";
import {
  formatApptDateDisplay,
  formatApptTimeSlotDisplay,
  getReportingTimeLabel,
} from "@/lib/appointment-display";
import type { AppointmentItem } from "./types";

interface NextScheduledVisitCardProps {
  visit: AppointmentItem | null;
}

export function NextScheduledVisitCard({ visit }: NextScheduledVisitCardProps) {
  if (!visit) {
    return (
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-sm flex items-center justify-between">
        <span className="text-sm text-slate-600">No upcoming serial scheduled</span>
        <Link href="/dashboard/appointments/book" className="text-xs font-semibold text-emerald-600 hover:text-emerald-700">Book Appointment</Link>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-r from-[#064E3B] via-emerald-800 to-teal-800 text-white rounded-2xl p-5 shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 border border-emerald-600/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-white/20 text-white border border-white/30 inline-flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-emerald-200" />
            Next Scheduled Visit
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/35 text-white border border-emerald-300/45">
            UPCOMING • CONFIRMED
          </span>

          {(visit.serial_code || visit.serial_number) && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-white text-emerald-900">
              {visit.serial_code ||
                `Serial #${String(visit.serial_number).padStart(2, "0")}`}
            </span>
          )}
        </div>

        <h3 className="!text-white text-lg font-extrabold tracking-tight">
          {visit.doctor_name || "Doctor"}
          <span className="text-xs font-semibold text-emerald-100 ml-2">
            ({visit.doctor_specialty || visit.doctor_specialization || "Specialist"})
          </span>
        </h3>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-100">
          <span className="inline-flex items-center gap-1.5 font-bold bg-white/15 px-2.5 py-1 rounded-lg border border-white/20 text-white">
            <Calendar className="w-3.5 h-3.5 text-emerald-200" />
            {formatApptDateDisplay(visit)} &bull; {formatApptTimeSlotDisplay(visit)}
          </span>
          {visit.chamber_location && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-emerald-200" />
              {visit.chamber_location}
            </span>
          )}
          <span className="font-mono text-[11px] text-emerald-200">
            {visit.appointment_number}
          </span>
          <span className="text-[11px] text-emerald-100">
            Please arrive at least 15 minutes early (by {getReportingTimeLabel(visit)}) to ensure smooth check-in for your serial.
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Link
          href="/dashboard/appointments/book"
          className="clickable-trigger px-3.5 py-2 bg-white text-emerald-900 hover:bg-emerald-50 rounded-xl text-xs font-bold transition shadow-xs"
        >
          View Schedule
        </Link>

      </div>
    </div>
  );
}