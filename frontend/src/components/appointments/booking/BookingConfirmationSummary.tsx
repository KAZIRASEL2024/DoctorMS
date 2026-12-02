"use client";

import React, { useCallback } from "react";
import {
  CreditCard,
  FileText,
  AlertCircle,
  CheckCircle2,
  Banknote,
  ShieldCheck,
  AlertTriangle,
  Clock,
  X,
} from "lucide-react";
import { DoctorProfile, DoctorLeave, Appointment } from "@/types";
import { PaymentSandboxModal } from "@/components/modals/PaymentSandboxModal";

interface BookingConfirmationSummaryProps {
  selectedDoctor: DoctorProfile | null;
  selectedTimeSlot: string | null;
  appointmentDate: string;
  visitType: string;
  chiefComplaint: string;
  onChiefComplaintChange: (value: string) => void;
  internalNotes: string;
  onInternalNotesChange: (value: string) => void;
  paymentMethod: string;
  onPaymentMethodChange: (value: string) => void;
  transactionRef: string;
  onTransactionRefChange: (value: string) => void;
  isSubmitting: boolean;
  isPatientUser: boolean;
  doctorLeaveOnDate: DoctorLeave | null;
  selectedDoctorActiveAppt: Appointment | null;
  errors: Record<string, string>;
  onError: (field: string, message: string | null) => void;
  onSubmit: (paymentOverride?: {
    payment_method: string;
    transaction_ref: string | null;
    paid_amount: number;
  }) => void;
  isSandboxOpen: boolean;
  onSandboxClose: () => void;
  onPaymentSuccess: (res: {
    payment_method: string;
    transaction_ref: string;
    paid_amount: number;
  }) => void;
}

export function BookingConfirmationSummary({
  selectedDoctor,
  selectedTimeSlot,
  appointmentDate,
  visitType,
  chiefComplaint,
  onChiefComplaintChange,
  internalNotes,
  onInternalNotesChange,
  paymentMethod,
  onPaymentMethodChange,
  transactionRef,
  onTransactionRefChange,
  isSubmitting,
  isPatientUser,
  doctorLeaveOnDate,
  selectedDoctorActiveAppt,
  errors,
  onError,
  onSubmit,
  isSandboxOpen,
  onSandboxClose,
  onPaymentSuccess,
}: BookingConfirmationSummaryProps) {
  const checkoutFee = Number(selectedDoctor?.consultation_fee_bdt ?? selectedDoctor?.consultation_fee ?? 0);

  const methods = ["bKash", "Nagad", "SSLCommerz Online", "Card / POS", "Cash"];

  const handleConfirmBooking = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      onSubmit();
    },
    [onSubmit]
  );

  const isCashPayment = paymentMethod === "Cash" || paymentMethod === "Cash Counter";
  const requiresSandbox = !!selectedDoctor && !isCashPayment;

  const handlePaymentSuccess = useCallback(
    (res: { payment_method: string; transaction_ref: string; paid_amount: number }) => {
      onPaymentSuccess(res);
    },
    [onPaymentSuccess]
  );

  const submitButtonLabel = () => {
    if (isCashPayment) return "Generate Cash Invoice & Hold Slot (1 Hr)";
    return checkoutFee > 0 ? `Proceed to Pay ৳${checkoutFee.toLocaleString()}` : "Proceed to Sandbox Checkout";
  };

  return (
    <div className="space-y-6">
      {/* CHIEF COMPLAINT / REASON FOR VISIT */}
      <div id="field-chiefComplaint" className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
            <FileText className="w-4 h-4 text-emerald-600" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Encounter Details & Chief Complaint <span className="text-rose-500">*</span>
            </h2>
            <p className="text-[11px] text-slate-500">
              Primary medical reason or clinical symptoms for this consultation visit.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Chief Complaint / Reason for Visit <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <FileText className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
              <input
                type="text"
                placeholder="e.g. Chest tightness, routine blood pressure review, fever"
                value={chiefComplaint}
                onChange={(e) => {
                  onChiefComplaintChange(e.target.value);
                  onError("chiefComplaint", null);
                }}
                className={`w-full pl-9 pr-3 py-2 rounded-lg text-xs text-slate-800 bg-white border transition focus:outline-none focus:ring-2 ${
                  errors.chiefComplaint
                    ? "border-rose-400 focus:ring-rose-400 bg-rose-50/20"
                    : "border-slate-200 focus:ring-emerald-500"
                }`}
              />
            </div>
            {errors.chiefComplaint && (
              <p className="text-xs text-rose-600 mt-1 flex items-center gap-1 font-medium">
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>{errors.chiefComplaint}</span>
              </p>
            )}
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Internal Front-Desk Notes <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Needs wheelchair assistance, VIP patient"
              value={internalNotes}
              onChange={(e) => onInternalNotesChange(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>
      </div>

      {/* PREPAID SLOT CHECKOUT CARD */}
      <div className="bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/50 border border-emerald-200 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-2xs">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Prepaid Slot Checkout &amp; Instant Confirmation
              </h2>
              <p className="text-[11px] text-slate-500">
                Lock your selected consultation slot upfront — no waiting in billing queues
              </p>
            </div>
          </div>
          <div className="bg-white border border-emerald-200 rounded-xl px-4 py-2 text-right shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Consultation Fee
            </span>
            <span className="text-lg font-black text-emerald-700 font-mono">
              ৳{checkoutFee.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-2">
              Select Payment Method <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              {methods.map((method) => {
                const active = paymentMethod === method;
                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => onPaymentMethodChange(method)}
                    className={`interactive-card px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between transition ${
                      active
                        ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                        : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
                    }`}
                  >
                    <span className="truncate">{method}</span>
                    {active && <CheckCircle2 className="w-3.5 h-3.5 shrink-0 ml-1" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Transaction ID / Reference <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <div className="relative">
                <Banknote className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={transactionRef}
                  onChange={(e) => onTransactionRefChange(e.target.value)}
                  placeholder="e.g. TXN-984312 or POS Receipt #"
                  className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {(paymentMethod === "Cash" || paymentMethod === "Cash Counter") && (
              <div className="p-3 rounded-xl bg-amber-100/90 border border-amber-300 flex items-start gap-2 text-xs text-amber-950 font-medium">
                <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Selecting Cash generates an unpaid invoice and holds this slot for 1 hour. Please complete payment at
                  the Accounts Counter within 1 hour or the slot will automatically cancel and release.
                </span>
              </div>
            )}

            <div className="p-3 rounded-xl bg-amber-50/90 border border-amber-200 flex items-start gap-2 text-[11px] text-amber-900">
              <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Cancellation Policy:</strong> Pay now to lock your slot. Cancellations made at least{" "}
                <strong>5 hours</strong> before the visit receive an{" "}
                <strong>80% refund</strong> (৳{Math.round(checkoutFee * 0.8).toLocaleString()} refunded; 20% fee retained).
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* STEP 3: CONFIRM & SUBMIT ACTIONS */}
      <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={() => {
            // Navigate back handled by parent via router
          }}
          className="btn-brand-secondary w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 transition-all duration-150 cursor-pointer"
        >
          Cancel
        </button>

        <button
          type="submit"
          disabled={isSubmitting || !!doctorLeaveOnDate || !!selectedDoctorActiveAppt}
          className="btn-brand-primary w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-sm hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {isSubmitting ? (
            <>
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Processing Payment &amp; Locking Slot...</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitButtonLabel()}</span>
            </>
          )}
        </button>
      </div>

      <PaymentSandboxModal
        isOpen={isSandboxOpen}
        onClose={onSandboxClose}
        amount={checkoutFee}
        initialMethod={paymentMethod}
        doctorName={selectedDoctor ? `${selectedDoctor.first_name} ${selectedDoctor.last_name}` : undefined}
        appointmentSummary={
          selectedTimeSlot ? `${appointmentDate} • ${selectedTimeSlot}` : appointmentDate
        }
        onPaymentSuccess={handlePaymentSuccess}
      />
    </div>
  );
}
