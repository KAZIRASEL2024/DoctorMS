"use client";

import Link from "next/link";
import { HeartPulse, ArrowRight, PlusCircle, Calendar, Clock, MapPin, CreditCard, Star } from "lucide-react";
import { resolveImageUrl } from "@/lib/utils";
import type { NurseBooking } from "./types";

interface NurseBookingsCardProps {
  bookings: NurseBooking[];
  onRate: (booking: NurseBooking) => void;
  onPayNow: (booking: NurseBooking) => void;
}

export function NurseBookingsCard({ bookings, onRate, onPayNow }: NurseBookingsCardProps) {
  const list = Array.isArray(bookings) ? bookings : [];

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] hover:shadow-md hover:border-[var(--brand-primary)]/40 transition-all duration-200 p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center border border-[var(--brand-primary)]/20">
            <HeartPulse className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900">Home Care Nursing Visits</h2>
            <p className="text-xs font-medium text-slate-600">Certified registered nurse visits to your residence in Dhaka</p>
          </div>
        </div>
        <Link
          href="/patient/nurses"
          className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
        >
          <span>Book a Nurse</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {list.length === 0 ? (
        <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-50/70 to-slate-50 border border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <span>Need In-Home Medical Care?</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-600 text-white">
                  On-Demand
                </span>
              </h4>
              <p className="text-xs text-slate-600 max-w-lg">
                Schedule verified, background-checked nurses for post-operative recovery, wound dressing, elderly companion care, and IV catheter support directly at your home.
              </p>
            </div>
          </div>
          <Link
            href="/patient/nurses"
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-xl transition shadow-xs flex items-center justify-center gap-1.5 shrink-0"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Find Home Care Nurse</span>
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {list.map((nb) => {
            const isCompleted = nb.status === "Completed";
            const isConfirmed = nb.status === "Confirmed";
            const isPending = nb.status === "Pending";

            return (
              <div key={nb.id} className="interactive-card px-3 py-4 -mx-3 rounded-xl border border-transparent flex flex-col sm:flex-row sm:items-center justify-between gap-4 group">
                <div className="flex items-start gap-3.5">
                  {nb.nurse_avatar ? (
                    <img
                      src={resolveImageUrl(nb.nurse_avatar)}
                      alt={nb.nurse_name || "Nurse"}
                      onError={(e) => {
                        (e.currentTarget as HTMLElement).style.display = "none";
                        const fb = (e.currentTarget.parentElement as HTMLElement)?.querySelector(".nurse-fallback");
                        if (fb) (fb as HTMLElement).style.display = "flex";
                      }}
                      className="w-12 h-12 rounded-full object-cover border-2 border-emerald-100 shadow-xs shrink-0"
                    />
                  ) : null}
                  <div
                    className={`w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 font-bold text-sm items-center justify-center border-2 border-emerald-200 shadow-xs shrink-0 nurse-fallback ${nb.nurse_avatar ? "hidden" : "flex"}`}
                  >
                    {nb.nurse_name ? nb.nurse_name.charAt(0) : "N"}
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-600 transition">
                        {nb.nurse_name || "Assigned Nurse"}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                        Home Care
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200 font-mono">
                        {nb.booking_code}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 pt-0.5">
                      <span className="flex items-center gap-1 text-slate-700 font-medium">
                        <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                        {new Date(nb.service_date).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                      <span className="flex items-center gap-1 text-slate-600">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {nb.shift_time}
                      </span>
                      <span className="flex items-center gap-1 text-slate-600">
                        <MapPin className="w-3.5 h-3.5 text-rose-500" />
                        <span className="truncate max-w-[200px]">{nb.patient_address}</span>
                      </span>
                    </div>

                    {nb.care_notes && (
                      <p className="text-xs text-slate-500 italic mt-0.5">
                        &ldquo;{nb.care_notes}&rdquo;
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
                  <div className="text-right">
                    <div className="font-mono font-bold text-slate-900 text-sm">
                      ৳{Number(nb.fee_bdt || 0).toLocaleString()}
                    </div>
                    <span
                      className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${nb.payment_status === "Paid"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-amber-50 text-amber-700 border border-amber-200"
                        }`}
                    >
                      {nb.payment_status || "Due"}
                    </span>
                  </div>

                  {nb.payment_status !== "Paid" && nb.invoice_id && (
                    <button
                      type="button"
                      onClick={() => onPayNow(nb)}
                      className="clickable-trigger px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition inline-flex items-center gap-1"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Pay Now</span>
                    </button>
                  )}

                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${isCompleted
                      ? "bg-slate-100 text-slate-700 border border-slate-200"
                      : isConfirmed
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : isPending
                          ? "bg-amber-50 text-amber-700 border border-amber-200"
                          : "bg-rose-50 text-rose-700 border border-rose-200"
                      }`}
                  >
                    {nb.status}
                  </span>

                  {nb.payment_status === "Due" && (
                    <Link
                      href="/patient/bills"
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition"
                    >
                      Pay ৳
                    </Link>
                  )}

                  {nb.payment_status === "Paid" && !nb.has_reviewed && (
                    <button
                      type="button"
                      onClick={() => onRate(nb)}
                      style={{
                        backgroundColor: "var(--brand-button, #059669)",
                      }}
                      className="px-3 py-1.5 text-white hover:opacity-95 rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition active:scale-95"
                    >
                      <Star className="w-3.5 h-3.5 fill-white" />
                      <span>Rate Nurse ★</span>
                    </button>
                  )}

                  {nb.has_reviewed && (
                    <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                      <span>You rated ★ {Number(nb.submitted_rating || 5).toFixed(1)}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}