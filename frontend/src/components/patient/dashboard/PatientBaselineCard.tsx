"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { AuthUser, PatientProfile } from "./types";

interface PatientBaselineCardProps {
  user: AuthUser | null | undefined;
  patient: PatientProfile | null | undefined;
}

export function PatientBaselineCard({ user, patient }: PatientBaselineCardProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 transition-all duration-200 p-6">
      <h3 className="text-base font-bold tracking-tight text-slate-900 mb-4">My Baseline Details</h3>

      <div className="space-y-3 text-xs">
        <div className="flex justify-between py-2 border-b border-slate-100">
          <span className="font-medium text-slate-600">Full Name</span>
          <span className="font-semibold text-slate-900">
            {user?.first_name} {user?.last_name}
          </span>
        </div>
        <div className="flex justify-between py-2 border-b border-slate-100">
          <span className="font-medium text-slate-600">Phone Number</span>
          <span className="font-semibold text-slate-900">{user?.phone || patient?.phone || "Not set"}</span>
        </div>
        <div className="flex justify-between py-2 border-b border-slate-100">
          <span className="font-medium text-slate-600">Email Address</span>
          <span className="font-semibold text-slate-900">{user?.email}</span>
        </div>
        <div className="flex justify-between py-2 border-b border-slate-100">
          <span className="font-medium text-slate-600">Address</span>
          <span className="font-semibold text-slate-900">{patient?.address_line || "Dhaka, Bangladesh"}</span>
        </div>
        <div className="flex justify-between py-2 border-b border-slate-100">
          <span className="font-medium text-slate-600">Consultation Currency</span>
          <span className="font-bold text-emerald-700">৳ BDT</span>
        </div>
      </div>

      <Link
        href="/patient/profile"
        className="btn-brand-secondary mt-5 w-full py-2.5 px-4 rounded-xl bg-slate-100 border border-slate-200 hover:bg-[var(--brand-soft-tint)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer"
      >
        <span>Update Profile & Vitals</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </Link>
    </div>
  );
}