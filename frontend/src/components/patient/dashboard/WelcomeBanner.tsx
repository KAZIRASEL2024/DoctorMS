"use client";

import Link from "next/link";
import { PlusCircle, ArrowRight } from "lucide-react";
import type { AuthUser, PatientProfile } from "./types";

interface WelcomeBannerProps {
  user: AuthUser | null | undefined;
  patient: PatientProfile | null | undefined;
}

export function WelcomeBanner({ user, patient }: WelcomeBannerProps) {
  return (
    <div className="bg-[#0B192C] bg-gradient-to-br from-[#0B192C] via-[#10243F] to-[#0B192C] rounded-3xl p-6 md:p-8 text-white relative overflow-hidden shadow-[0_12px_32px_-8px_rgba(11,25,44,0.35)] border border-slate-800/90">
      <div className="absolute -top-12 -right-12 w-80 h-80 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/35">
              Active Patient Portal
            </span>
            {patient?.mrn && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold tabular-nums bg-white/15 text-white border border-white/25">
                MRN: {patient.mrn}
              </span>
            )}
          </div>
          <h1 className="!text-white text-2xl md:text-3xl font-extrabold tracking-tight leading-tight">
            Hello, {user?.first_name || "Patient"} {user?.last_name || ""}!
          </h1>
          <p className="text-slate-200 text-sm max-w-xl leading-relaxed">
            Access your medical consultations, schedule visits with certified doctors, and download verified digital prescriptions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/dashboard/appointments/book"
            className="btn-brand-primary px-4 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl text-sm shadow-sm flex items-center gap-2 hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Book Appointment</span>
          </Link>
          <Link
            href="/patient/profile"
            className="px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white font-semibold rounded-xl text-sm border border-white/25 hover:border-white/40 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer flex items-center gap-2"
          >
            <span>Edit Medical Profile</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}