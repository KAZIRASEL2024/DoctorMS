"use client";

import Link from "next/link";
import { FileText, ArrowRight, ExternalLink } from "lucide-react";

export function PrescriptionsCard() {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 transition-all duration-200 p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900">Prescriptions & Medical Records</h2>
          <p className="text-xs font-medium text-slate-600">Official clinic letterhead prescriptions with QR verification</p>
        </div>
        <Link
          href="/dashboard/prescriptions"
          className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
        >
          <span>View All</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="interactive-card p-4 rounded-xl bg-slate-50/80 border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center border border-[var(--brand-primary)]/20">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900">Digital E-Prescription Portal</h4>
            <p className="text-xs text-slate-600">
              Instantly download and print your doctor's prescriptions with QR authenticity checks.
            </p>
          </div>
        </div>
        <Link
          href="/dashboard/prescriptions"
          className="btn-brand-primary px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer shrink-0"
        >
          <span>Open Prescriptions</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}