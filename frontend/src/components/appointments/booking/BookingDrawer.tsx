"use client";

import React, { useMemo, useCallback } from "react";
import {
  Calendar,
  Clock,
  X,
  ChevronRight,
  User,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Stethoscope,
  MapPin,
  CreditCard,
  Banknote,
} from "lucide-react";
import {
  DoctorProfile,
  Patient,
  AvailableSlotsResponse,
  TimeSlot,
  DoctorLeave,
  Appointment,
  BookedSlotsResponse,
} from "@/types";
import { formatDoctorName, resolveImageUrl } from "@/lib/utils";
import { PaymentSandboxModal } from "@/components/modals/PaymentSandboxModal";

interface BookingDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  doctor: DoctorProfile;
  patients: Patient[];
  loadingPatients: boolean;
  selectedPatient: Patient | null;
  onPatientChange: (patient: Patient | null) => void;
  preloadedPatient: Patient | null;
  queryPatientId: string;
  isPatientUser: boolean;
  onPatientError: (field: string, message: string | null) => void;
  onWalkinDataChange: (data: { firstName: string; lastName: string; phone: string; gender: string; dateOfBirth: string; address: string; emergencyName: string; emergencyPhone: string } | null) => void;
  appointmentDate: string;
  minDate: string;
  onDateChange: (date: string) => void;
  selectedTimeSlot: string | null;
  onTimeSlotChange: (slot: string | null) => void;
  visitType: string;
  onVisitTypeChange: (type: string) => void;
  chiefComplaint: string;
  onChiefComplaintChange: (value: string) => void;
  internalNotes: string;
  onInternalNotesChange: (value: string) => void;
  paymentMethod: string;
  onPaymentMethodChange: (value: string) => void;
  transactionRef: string;
  onTransactionRefChange: (value: string) => void;
  isSubmitting: boolean;
  doctorLeaveOnDate: DoctorLeave | null;
  selectedDoctorActiveAppt: Appointment | null;
  errors: Record<string, string>;
  onError: (field: string, message: string | null) => void;
  onConfirm: () => void;
  isSandboxOpen: boolean;
  onSandboxClose: () => void;
  onPaymentSuccess: (res: { payment_method: string; transaction_ref: string; paid_amount: number }) => void;
  slotsData: AvailableSlotsResponse | null;
  loadingSlots: boolean;
  bookedSlotsSet: Set<string>;
  bookingError: string | null;
}

// Standard full-day 30-minute fallback slots
const DEFAULT_FALLBACK_SLOTS = [
  "09:00 AM", "09:30 AM", "10:00 AM", "10:30 AM",
  "11:00 AM", "11:30 AM", "12:00 PM", "12:30 PM",
  "02:00 PM", "02:30 PM", "03:00 PM", "03:30 PM",
  "04:00 PM", "04:30 PM", "05:00 PM", "05:30 PM",
  "06:00 PM", "06:30 PM", "07:00 PM", "07:30 PM",
  "08:00 PM", "08:30 PM"
];

function parseVisitingHoursToSlots(visitingHours?: string): string[] {
  if (!visitingHours) return [];
  const match = visitingHours.match(
    /(\d{1,2}):(\d{2})\s*(AM|PM)?\s*[-–—to]+\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i
  );
  if (!match) return [];
  let startH = parseInt(match[1], 10);
  const startM = parseInt(match[2], 10);
  const startMeridiem = match[3]?.toUpperCase();
  let endH = parseInt(match[4], 10);
  const endM = parseInt(match[5], 10);
  const endMeridiem = (match[6] || match[3])?.toUpperCase();
  if (startMeridiem === "PM" && startH < 12) startH += 12;
  if (startMeridiem === "AM" && startH === 12) startH = 0;
  if (endMeridiem === "PM" && endH < 12) endH += 12;
  if (endMeridiem === "AM" && endH === 12) endH = 0;
  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;
  if (startMinutes >= endMinutes) return [];
  const slots: string[] = [];
  for (let m = startMinutes; m < endMinutes; m += 30) {
    const h = Math.floor(m / 60);
    const min = m % 60;
    const meridiem = h >= 12 ? "PM" : "AM";
    const displayH = h % 12 === 0 ? 12 : h % 12;
    slots.push(`${displayH.toString().padStart(2, "0")}:${min.toString().padStart(2, "0")} ${meridiem}`);
  }
  return slots;
}

function getLocalDateYYYYMMDD(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatIsoToSlotLabel(isoStr: string): string {
  try {
    const timeMatch = isoStr.match(/T(\d{2}):(\d{2})/);
    if (!timeMatch) return "";
    const h = parseInt(timeMatch[1], 10);
    const m = parseInt(timeMatch[2], 10);
    const meridiem = h >= 12 ? "PM" : "AM";
    const displayH = h % 12 === 0 ? 12 : h % 12;
    return `${displayH.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")} ${meridiem}`;
  } catch {
    return "";
  }
}

export function BookingDrawer({
  isOpen,
  onClose,
  doctor,
  patients,
  loadingPatients,
  selectedPatient,
  onPatientChange,
  preloadedPatient,
  queryPatientId,
  isPatientUser,
  onPatientError,
  onWalkinDataChange,
  appointmentDate,
  minDate,
  onDateChange,
  selectedTimeSlot,
  onTimeSlotChange,
  visitType,
  onVisitTypeChange,
  chiefComplaint,
  onChiefComplaintChange,
  internalNotes,
  onInternalNotesChange,
  paymentMethod,
  onPaymentMethodChange,
  transactionRef,
  onTransactionRefChange,
  isSubmitting,
  doctorLeaveOnDate,
  selectedDoctorActiveAppt,
  errors,
  onError,
  onConfirm,
  isSandboxOpen,
  onSandboxClose,
  onPaymentSuccess,
  slotsData,
  loadingSlots,
  bookedSlotsSet,
  bookingError,
}: BookingDrawerProps) {
  if (!isOpen) return null;

  const formattedName = formatDoctorName(doctor.first_name, doctor.last_name);
  const checkoutFee = Number(doctor.consultation_fee_bdt ?? doctor.consultation_fee ?? 0);

  const generatedSlots: string[] = useMemo(() => {
    const parsed = parseVisitingHoursToSlots(doctor.visiting_hours);
    return parsed.length >= 2 ? parsed : DEFAULT_FALLBACK_SLOTS;
  }, [doctor.visiting_hours]);

  const isCashPayment = paymentMethod === "Cash" || paymentMethod === "Cash Counter";
  const requiresSandbox = !isCashPayment;

  // Check if a slot time string (e.g. "09:00 AM") has already passed in Asia/Dhaka time
  const isSlotTimePassed = useCallback((slotStr: string): boolean => {
    if (appointmentDate !== minDate) return false;
    try {
      const match = slotStr.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
      if (!match) return false;
      let h = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      const meridiem = match[3];
      if (meridiem === "PM" && h < 12) h += 12;
      if (meridiem === "AM" && h === 12) h = 0;
      const nowDhaka = new Date();
      const dhakaOffsetMs = 6 * 60 * 60 * 1000;
      const dhakaTime = new Date(nowDhaka.getTime() + dhakaOffsetMs);
      const slotMinutes = h * 60 + m;
      const nowMinutes = dhakaTime.getUTCHours() * 60 + dhakaTime.getUTCMinutes();
      return slotMinutes <= nowMinutes;
    } catch {
      return false;
    }
  }, [appointmentDate, minDate]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
        onClick={onClose}
      />
      {/* Drawer panel */}
      <div className="absolute right-0 top-0 bottom-0 w-full max-w-md bg-white shadow-2xl border-l border-slate-200 flex flex-col animate-in slide-in-from-right-2 duration-300">
        {/* Drawer header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center border border-emerald-200">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900">{formattedName}</h3>
              <p className="text-[11px] text-emerald-700 font-medium">
                {doctor.specialization || doctor.specialty || "Specialist"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer body - scrollable */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">

          {/* Doctor info card */}
          <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">
                  Consulting Doctor
                </p>
                <h4 className="font-semibold text-slate-900">{formattedName}</h4>
              </div>
              <span className="text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded text-[11px]">
                ৳{checkoutFee.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">
                {doctor.chamber_location || "OPD Chamber 101"} • {doctor.visiting_days || "Sat - Thu"}
              </span>
            </div>
            {doctorLeaveOnDate && (
              <div className="mt-3 p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2 text-xs text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Doctor on approved leave from <strong>{doctorLeaveOnDate.start_date}</strong> to{" "}
                  <strong>{doctorLeaveOnDate.end_date}</strong>. Please choose another date.
                </span>
              </div>
            )}
          </div>

          {/* Patient selection (staff/reception only) */}
          {!isPatientUser && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-slate-500" />
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Patient <span className="text-rose-500">*</span>
                </h4>
              </div>

              {loadingPatients ? (
                <div className="py-4 text-center text-xs text-slate-400 animate-pulse">
                  Loading patient directory...
                </div>
              ) : patients.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  No patients found. Use Walk-in registration below.
                </div>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-1.5">
                  {patients.slice(0, 10).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onPatientChange(p);
                        onError("patient", null);
                      }}
                      className={`w-full flex items-center justify-between gap-2 p-2.5 rounded-lg border transition text-left ${
                        selectedPatient?.id === p.id
                          ? "bg-emerald-50 border-emerald-500"
                          : "bg-white border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-slate-800 truncate">
                          {p.first_name} {p.last_name}
                        </p>
                        <p className="text-[10px] text-slate-500 truncate flex items-center gap-1">
                          <span className="font-mono">{p.mrn}</span> • {p.phone}
                        </p>
                      </div>
                      {selectedPatient?.id === p.id && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onPatientChange(null);
                  onError("patient", null);
                }}
                className="w-full py-2 rounded-lg border border-dashed border-slate-300 text-xs font-medium text-slate-500 hover:border-slate-400 hover:text-slate-700 transition flex items-center justify-center gap-1.5"
              >
                <User className="w-3.5 h-3.5" /> Walk-in Registration
              </button>

              {errors.patient && (
                <p className="text-xs text-rose-600 flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span>{errors.patient}</span>
                </p>
              )}
            </div>
          )}

          {/* Date picker */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 block">
              Appointment Date <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              min={minDate}
              value={appointmentDate}
              onChange={(e) => {
                onDateChange(e.target.value);
                onTimeSlotChange(null);
                onError("appointmentDate", null);
              }}
              className="w-full pl-3 pr-4 py-2.5 rounded-lg text-xs text-slate-800 bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            {doctorLeaveOnDate && errors.appointmentDate && (
              <p className="text-xs text-rose-600 flex items-center gap-1 font-medium">
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>{errors.appointmentDate}</span>
              </p>
            )}
            {errors.appointmentDate && !doctorLeaveOnDate && (
              <p className="text-xs text-rose-600 flex items-center gap-1 font-medium">
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>{errors.appointmentDate}</span>
              </p>
            )}
          </div>

          {/* Time slots */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 block flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
              Available Time Slots <span className="text-rose-500">*</span>
            </label>

            {doctorLeaveOnDate ? (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Doctor on leave. Choose another date.</span>
              </div>
            ) : loadingSlots ? (
              <div className="py-4 text-center text-xs text-slate-400 animate-pulse">
                Checking availability...
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {generatedSlots.map((slotStr) => {
                  const isSelected = selectedTimeSlot === slotStr;
                  const isBooked = bookedSlotsSet.has(slotStr);
                  const isPast = isSlotTimePassed(slotStr);
                  return (
                    <button
                      key={slotStr}
                      type="button"
                      disabled={isBooked || isPast}
                      onClick={() => {
                        onTimeSlotChange(slotStr);
                        onError("timeSlot", null);
                      }}
                      className={`py-2 px-1.5 rounded-lg text-[10px] font-semibold border transition-all duration-150 flex flex-col items-center justify-center gap-1 ${
                        isSelected
                          ? "bg-[var(--brand-button,#047857)] text-white border-transparent ring-2 ring-[var(--brand-button,#047857)]/30 font-bold"
                          : isBooked
                          ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed line-through"
                          : isPast
                          ? "bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed opacity-60"
                          : "bg-white text-slate-700 border-slate-200"
                      }`}
                    >
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>{slotStr}</span>
                      {isBooked && (
                        <span className="text-[9px] font-bold text-rose-500 bg-rose-50 px-1 py-0 rounded">Booked</span>
                      )}
                      {isPast && (
                        <span className="text-[9px] font-bold text-slate-400 bg-slate-100 px-1 py-0 rounded">Passed</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            {errors.timeSlot && (
              <p className="text-xs text-rose-600 flex items-center gap-1 font-medium">
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>{errors.timeSlot}</span>
              </p>
            )}
          </div>

          {/* Visit type */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 block">Visit Type</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onVisitTypeChange("IN_PERSON")}
                className={`py-2 px-2 rounded-lg text-xs font-semibold border transition ${
                  visitType === "IN_PERSON"
                    ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                New Consultation
              </button>
              <button
                type="button"
                onClick={() => onVisitTypeChange("FOLLOW_UP")}
                className={`py-2 px-2 rounded-lg text-xs font-semibold border transition ${
                  visitType === "FOLLOW_UP"
                    ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                Follow-up Visit
              </button>
            </div>
          </div>

          {/* Chief complaint */}
          <div className="space-y-2" id="field-chiefComplaint">
            <label className="text-xs font-bold text-slate-700 block">
              Chief Complaint <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Chest pain, routine checkup, fever"
              value={chiefComplaint}
              onChange={(e) => {
                onChiefComplaintChange(e.target.value);
                onError("chiefComplaint", null);
              }}
              className={`w-full pl-3 py-2.5 rounded-lg text-xs text-slate-800 bg-white border transition focus:outline-none focus:ring-2 ${
                errors.chiefComplaint
                  ? "border-rose-400 focus:ring-rose-400 bg-rose-50/20"
                  : "border-slate-200 focus:ring-emerald-500"
              }`}
            />
            {errors.chiefComplaint && (
              <p className="text-xs text-rose-600 flex items-center gap-1 font-medium">
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>{errors.chiefComplaint}</span>
              </p>
            )}
          </div>

          {/* Payment */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 block flex items-center gap-1">
              <CreditCard className="w-3.5 h-3.5 text-slate-500" />
              Payment Method <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              {["bKash", "Nagad", "SSLCommerz Online", "Card / POS", "Cash"].map((method) => {
                const active = paymentMethod === method;
                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => onPaymentMethodChange(method)}
                    className={`interactive-card px-2 py-2 rounded-lg border text-xs font-bold flex items-center justify-between transition ${
                      active
                        ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                        : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
                    }`}
                  >
                    <span className="truncate">{method}</span>
                    {active && <CheckCircle2 className="w-3 h-3.5 shrink-0 ml-1" />}
                  </button>
                );
              })}
            </div>
            {(!isCashPayment) && (
              <div className="mt-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2 text-[10px] text-amber-900">
                <Banknote className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Prepaid checkout locks your slot instantly. Cash holds the slot for 1 hour.
                </span>
              </div>
            )}
          </div>

          {errors.doctorId && (
            <p className="text-xs text-rose-600 flex items-center gap-1 font-medium">
              <AlertCircle className="w-3 h-3 shrink-0" />
              <span>{errors.doctorId}</span>
            </p>
          )}

          {selectedDoctorActiveAppt && (
            <p className="text-xs text-rose-600 flex items-center gap-1 font-medium">
              <AlertCircle className="w-3 h-3 shrink-0" />
              <span>
                Active appointment ({selectedDoctorActiveAppt.appointment_number}) already exists. Complete or cancel first.
              </span>
            </p>
          )}

          {/* Backend validation error banner (409 Conflict / 400 Bad Request) */}
          {bookingError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3 text-rose-800 text-xs shadow-xs">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Booking validation error</p>
                <p className="text-[10px] mt-0.5">{bookingError}</p>
              </div>
            </div>
          )}
        </div>

        {/* Drawer footer - sticky */}
        <div className="p-4 border-t border-slate-100 bg-white pr-16 pb-8">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-700">Total</span>
            <span className="text-sm font-black text-emerald-700 font-mono">
              ৳{checkoutFee.toLocaleString()}
            </span>
          </div>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting || !!doctorLeaveOnDate || !!selectedDoctorActiveAppt}
            className="w-full py-3 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-sm hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Confirming Booking...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {requiresSandbox ? "Proceed to Pay" : "Confirm Cash Booking"}
                  ৳{checkoutFee.toLocaleString()}
                </span>
              </>
            )}
          </button>
          <PaymentSandboxModal
            isOpen={isSandboxOpen}
            onClose={onSandboxClose}
            amount={checkoutFee}
            initialMethod={paymentMethod}
            doctorName={formattedName}
            appointmentSummary={`${appointmentDate} • ${selectedTimeSlot || "Select slot"}`}
            onPaymentSuccess={onPaymentSuccess}
          />
        </div>
      </div>
    </div>
  );
}
