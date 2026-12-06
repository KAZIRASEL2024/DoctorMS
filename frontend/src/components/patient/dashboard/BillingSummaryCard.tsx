"use client";

import Link from "next/link";
import { CreditCard, ArrowRight } from "lucide-react";
import type { BillingSummary } from "./types";

interface BillingSummaryCardProps {
  summary: BillingSummary;
}

export function BillingSummaryCard({ summary }: BillingSummaryCardProps) {
  if (!summary) return null;
  const hasDue = summary.total_due_bdt > 0;

  return (
    <div
      className={`p-5 rounded-3xl border shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all duration-200 hover:shadow-md ${hasDue
        ? "bg-rose-50/85 border-rose-200/90 hover:border-rose-300"
        : "bg-white border-slate-200/90 hover:border-[var(--brand-primary)]/40"
        }`}
    >
      <div className="flex items-center gap-4">
        <div
          className={`w-12 h-12 rounded-2xl flex items-center justify-center font-extrabold text-lg shrink-0 ${hasDue
            ? "bg-rose-100 text-rose-700 border border-rose-200"
            : "bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] border border-[var(--brand-primary)]/20"
            }`}
        >
          ৳
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${hasDue
                ? "bg-rose-100 text-rose-800"
                : "bg-emerald-100 text-emerald-800"
                }`}
            >
              {hasDue ? "Outstanding Dues" : "Accounts Cleared"}
            </span>
            <span className="text-xs font-medium text-slate-600">
              {summary.total_invoices} total statement(s)
            </span>
          </div>
          <h3 className="text-base font-bold tracking-tight mt-1 text-slate-900">
            {hasDue
              ? `You have an outstanding hospital balance of ৳${Number(summary.total_due_bdt).toLocaleString(undefined, { minimumFractionDigits: 2 })}`
              : "All hospital consultations & facility bills are completely settled"}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            {hasDue
              ? "Payment can be completed at the hospital reception counter via Cash, bKash, or Card."
              : `Total paid to date: ৳${Number(summary.total_paid_bdt).toLocaleString(undefined, { minimumFractionDigits: 2 })}. Download your receipts anytime.`}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <Link
          href="/patient/bills"
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition shadow-xs ${hasDue
            ? "bg-rose-600 hover:bg-rose-700 text-white"
            : "bg-emerald-600 hover:bg-emerald-700 text-white"
            }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>{hasDue ? "Review Bills & Settle" : "View Bills & Receipts"}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}