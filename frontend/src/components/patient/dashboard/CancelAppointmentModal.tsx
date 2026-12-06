"use client";

import { AlertCircle, X, Calendar, Clock } from "lucide-react";
import {
  formatApptDateDisplay,
  formatApptTimeSlotDisplay,
  formatRemainingHoursLabel,
  getHoursUntilVisit,
} from "@/lib/appointment-display";
import type { AppointmentItem } from "./types";

interface CancelAppointmentModalProps {
  appt: AppointmentItem;
  reason: string;
  onReasonChange: (value: string) => void;
  error: string | null;
  isCancelling: boolean;
  onClose: () => void;
  onConfirm: (e: React.FormEvent) => void;
}

export function CancelAppointmentModal({
  appt,
  reason,
  onReasonChange,
  error,
  isCancelling,
  onClose,
  onConfirm,
}: CancelAppointmentModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-rose-200 overflow-hidden animate-fadeIn">
        <div className="bg-gradient-to-r from-rose-700 to-rose-600 px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-rose-100" />
            <div>
              <h3 className="text-base font-bold">Cancel Scheduled Visit</h3>
              <p className="text-[11px] text-rose-100 font-mono">
                {appt.appointment_number}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onConfirm} className="p-5 space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5 text-xs">
            <p className="font-bold text-slate-900 text-sm">
              {appt.doctor_name || "Doctor"}
            </p>
            <p className="text-slate-600 flex items-center gap-1.5 font-semibold">
              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {formatApptDateDisplay(appt)} &bull;{" "}
                {formatApptTimeSlotDisplay(appt)}
              </span>
            </p>
            <div className="pt-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <Clock className="w-3 h-3 text-emerald-600" />
                {formatRemainingHoursLabel(getHoursUntilVisit(appt))}
              </span>
            </div>
          </div>

          {(() => {
            const paidAmt = Number(
              appt.paid_amount ??
                appt.consultation_fee_bdt ??
                0
            );
            const refundAmt = Math.round(paidAmt * 0.8 * 100) / 100;
            const deductionAmt = Math.round(paidAmt * 0.2 * 100) / 100;
            return (
              <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between font-bold text-amber-950">
                  <span>80% Cancellation Refund Breakdown</span>
                  <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                    5-Hour Advance Rule
                  </span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Paid Amount:</span>
                  <span className="font-mono font-bold text-slate-900">
                    ৳{paidAmt.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between text-emerald-800 font-bold">
                  <span>80% Refundable Amount:</span>
                  <span className="font-mono">৳{refundAmt.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-rose-700 text-[11px] pt-1 border-t border-amber-200/80">
                  <span>20% Cancellation Deduction:</span>
                  <span className="font-mono font-semibold">
                    -৳{deductionAmt.toLocaleString()}
                  </span>
                </div>
              </div>
            );
          })()}

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Cancellation Reason (Optional)
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => onReasonChange(e.target.value)}
              placeholder="e.g. Schedule conflict, feeling better, or rescheduling for another day..."
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs font-semibold transition"
            >
              Keep Appointment
            </button>
            <button
              type="submit"
              disabled={isCancelling}
              className="clickable-trigger px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs transition disabled:opacity-50"
            >
              {isCancelling ? "Cancelling..." : "Confirm Cancellation"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}