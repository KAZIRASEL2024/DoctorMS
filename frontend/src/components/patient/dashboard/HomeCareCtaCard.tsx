"use client";

import Link from "next/link";
import { HeartPulse, ArrowRight } from "lucide-react";

export function HomeCareCtaCard() {
  return (
    <div className="interactive-card bg-white rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 p-6 space-y-3">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center border border-[var(--brand-primary)]/20">
          <HeartPulse className="w-5 h-5" />
        </div>
        <div>
          <h4 className="text-sm font-bold text-slate-900">Home Care Nursing</h4>
          <p className="text-[11px] font-medium text-slate-600">Certified nurses for home visits</p>
        </div>
      </div>
      <p className="text-xs text-slate-700 leading-relaxed">
        Need wound dressings, injections, or continuous vital care at home? Select certified nurses available in Dhanmondi, Gulshan, Uttara, and Mirpur.
      </p>
      <Link
        href="/patient/nurses"
        className="btn-brand-primary w-full py-2.5 px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer shadow-xs"
      >
        <span>Explore Nurses & Rates</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </Link>
    </div>
  );
}