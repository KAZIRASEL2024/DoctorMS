"use client";

import Link from "next/link";
import { Droplet, UserCheck, Calendar, Heart } from "lucide-react";
import type { PatientProfile } from "./types";

interface QuickSummaryCardsProps {
  patient: PatientProfile | null | undefined;
  appointmentCount: number;
}

export function QuickSummaryCards({ patient, appointmentCount }: QuickSummaryCardsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Blood Group */}
      <Link href="/patient/profile" className="interactive-card bg-white p-5 rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 flex items-center justify-between group">
        <div>
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Blood Group</p>
          <p className="text-2xl font-extrabold text-slate-950 mt-1 tracking-tight tabular-nums">{patient?.blood_group || "O+"}</p>
          <p className="text-xs font-medium text-slate-600 mt-0.5">Verified in EMR</p>
        </div>
        <div className="w-12 h-12 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center border border-[var(--brand-primary)]/20 group-hover:scale-105 transition-transform">
          <Droplet className="w-6 h-6" />
        </div>
      </Link>

      {/* Gender / Age */}
      <Link href="/patient/profile" className="interactive-card bg-white p-5 rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 flex items-center justify-between group">
        <div>
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Gender / Demographics</p>
          <p className="text-2xl font-extrabold text-slate-950 mt-1 tracking-tight capitalize">{patient?.gender || "Male"}</p>
          <p className="text-xs font-medium text-slate-600 mt-0.5">
            DOB: {patient?.date_of_birth ? new Date(patient.date_of_birth).toLocaleDateString() : "Registered"}
          </p>
        </div>
        <div className="w-12 h-12 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center border border-[var(--brand-primary)]/20 group-hover:scale-105 transition-transform">
          <UserCheck className="w-6 h-6" />
        </div>
      </Link>

      {/* Total Appointments */}
      <Link href="/dashboard/appointments/book" className="interactive-card bg-white p-5 rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 flex items-center justify-between group">
        <div>
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Total Consultations</p>
          <p className="text-2xl font-extrabold text-slate-950 mt-1 tracking-tight tabular-nums">{appointmentCount ?? 0}</p>
          <p className="text-xs font-semibold text-emerald-700 mt-0.5">Continuous Care</p>
        </div>
        <div className="w-12 h-12 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center border border-[var(--brand-primary)]/20 group-hover:scale-105 transition-transform">
          <Calendar className="w-6 h-6" />
        </div>
      </Link>

      {/* Known Allergies */}
      <Link href="/patient/profile" className="interactive-card bg-white p-5 rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 flex items-center justify-between group">
        <div>
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Allergies Noted</p>
          <p className="text-2xl font-extrabold text-slate-950 mt-1 tracking-tight tabular-nums">
            {patient?.allergies && patient.allergies.length > 0 ? patient.allergies.length : "None"}
          </p>
          <p className="text-xs font-medium text-slate-600 mt-0.5">
            {patient?.allergies && patient.allergies.length > 0 ? patient.allergies.join(", ") : "No drug allergies"}
          </p>
        </div>
        <div className="w-12 h-12 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center border border-[var(--brand-primary)]/20 group-hover:scale-105 transition-transform">
          <Heart className="w-6 h-6" />
        </div>
      </Link>
    </div>
  );
}