"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch } from "@/lib/api-client";
import { CheckCircle2, X } from "lucide-react";
import { NurseRatingModal } from "@/components/nurse/nurse-rating-modal";
import { PaymentSandboxModal } from "@/components/modals/PaymentSandboxModal";
import { isTerminalApptStatus, getAppointmentDateTime } from "@/lib/appointment-display";
import { WelcomeBanner } from "@/components/patient/dashboard/WelcomeBanner";
import { BillingSummaryCard } from "@/components/patient/dashboard/BillingSummaryCard";
import { AdmittedUnitCard } from "@/components/patient/dashboard/AdmittedUnitCard";
import { QuickSummaryCards } from "@/components/patient/dashboard/QuickSummaryCards";
import { NextScheduledVisitCard } from "@/components/patient/dashboard/NextScheduledVisitCard";
import { AppointmentsCard } from "@/components/patient/dashboard/AppointmentsCard";
import { NurseBookingsCard } from "@/components/patient/dashboard/NurseBookingsCard";
import { PrescriptionsCard } from "@/components/patient/dashboard/PrescriptionsCard";
import { LabReportsCard } from "@/components/patient/dashboard/LabReportsCard";
import { PatientBaselineCard } from "@/components/patient/dashboard/PatientBaselineCard";
import { HomeCareCtaCard } from "@/components/patient/dashboard/HomeCareCtaCard";
import { EmergencyCard } from "@/components/patient/dashboard/EmergencyCard";
import { CancelAppointmentModal } from "@/components/patient/dashboard/CancelAppointmentModal";
import type {
  PatientProfile,
  BillingSummary,
  AssignedUnit,
} from "@/components/patient/dashboard/types";

interface PatientProfileData {
  user: any;
  patient: PatientProfile | null;
}

export default function PatientDashboardPage() {
  const { user, token } = useAuth();
  const [profileData, setProfileData] = useState<PatientProfileData | null>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [nurseBookings, setNurseBookings] = useState<any[]>([]);
  const [ratingTargetBooking, setRatingTargetBooking] = useState<any | null>(null);
  const [assignedUnit, setAssignedUnit] = useState<AssignedUnit | null>(null);
  const [billingSummary, setBillingSummary] = useState<BillingSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [cancelTargetAppt, setCancelTargetAppt] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelBanner, setCancelBanner] = useState<string | null>(null);
  const [sandboxPayNurseBooking, setSandboxPayNurseBooking] = useState<any | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch profile
        const profRes = await apiFetch("/auth/profile", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (profRes.ok) {
          const pData = await profRes.json();
          setProfileData(pData);
        }

        // Fetch appointments
        const apptRes = await apiFetch("/appointments", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (apptRes.ok) {
          const aData = await apptRes.json();
          setAppointments(aData);
        }

        // Fetch assigned hospital unit (bed/cabin)
        const unitRes = await apiFetch("/units/my-unit", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (unitRes.ok) {
          const uData = await unitRes.json();
          setAssignedUnit(uData);
        }

        // Fetch billing summary
        const billRes = await apiFetch("/invoices/my-summary", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (billRes.ok) {
          const bData = await billRes.json();
          setBillingSummary(bData);
        }

        // Fetch nurse bookings
        const nurseRes = await apiFetch("/nurse-bookings/patient", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (nurseRes.ok) {
          const nData = await nurseRes.json();
          setNurseBookings(nData);
        }
      } catch (err) {
        console.error("Error loading patient dashboard data", err);
      } finally {
        setIsLoading(false);
      }
    };

    if (token) {
      fetchData();
    }
  }, [token]);

  const p = profileData?.patient ?? null;

  const sortedAppointments = useMemo(() => {
    const list = Array.isArray(appointments) ? [...appointments] : [];
    const activePriority = (stRaw?: string) => {
      const st = String(stRaw || "").toUpperCase();
      if (st === "IN_CONSULTATION") return 0;
      if (st === "CHECKED_IN" || st === "REFERRED") return 1;
      if (st === "PENDING_PAYMENT" || st === "CONFIRMED" || st === "SCHEDULED") return 2;
      if (st === "COMPLETED") return 3;
      return 4;
    };
    return list.sort((a, b) => {
      const aTerminal = isTerminalApptStatus(a.status);
      const bTerminal = isTerminalApptStatus(b.status);
      if (aTerminal !== bTerminal) return aTerminal ? 1 : -1;

      const pa = activePriority(a.status);
      const pb = activePriority(b.status);
      if (pa !== pb) return pa - pb;

      const ta = new Date(a.created_at || a.start_time || 0).getTime();
      const tb = new Date(b.created_at || b.start_time || 0).getTime();
      return tb - ta;
    });
  }, [appointments]);

  const nextScheduledVisit = useMemo(() => {
    const now = new Date();
    return sortedAppointments.find((a) => {
      if (isTerminalApptStatus(a.status)) return false;
      const dt = getAppointmentDateTime(a);
      if (!dt) return true;
      return dt.getTime() >= now.getTime();
    }) || null;
  }, [sortedAppointments]);

  const openCancelModal = (appt: any) => {
    setCancelTargetAppt(appt);
    setCancelReason("");
    setCancelError(null);
  };

  const handleConfirmCancellation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetAppt || !token) return;
    setIsCancelling(true);
    setCancelError(null);
    try {
      const res = await apiFetch(`/appointments/${cancelTargetAppt.id}/cancel`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          cancellation_reason: cancelReason.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.detail || "Unable to cancel appointment.");
      }

      setAppointments((prev) =>
        prev.map((item) =>
          item.id === cancelTargetAppt.id
            ? {
                ...item,
                status: "CANCELLED",
                cancellation_reason: data?.cancellation_reason || "Cancelled by Patient",
              }
            : item
        )
      );

      // Refresh billing summary because unpaid Due invoice for cancelled appointment is voided
      apiFetch("/invoices/my-summary", {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((bData) => {
          if (bData) setBillingSummary(bData);
        })
        .catch(() => {});

      setCancelBanner(
        data?.message || `Appointment ${cancelTargetAppt.appointment_number} cancelled successfully.`
      );
      setCancelTargetAppt(null);
      setTimeout(() => setCancelBanner(null), 7000);
    } catch (err: any) {
      setCancelError(err?.message || "Failed to cancel appointment.");
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <WelcomeBanner user={user} patient={p} />

      {/* Live Total Due Summary Card */}
      {billingSummary && <BillingSummaryCard summary={billingSummary} />}

      {/* Admitted Hospital Unit Card */}
      {assignedUnit && <AdmittedUnitCard unit={assignedUnit} />}

      {/* Quick Summary Cards */}
      <QuickSummaryCards patient={p} appointmentCount={appointments?.length ?? 0} />

      {/* Main Grid: Appointments & Quick Services */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 cols): Next Scheduled Visit + Appointments list */}
        <div className="lg:col-span-2 space-y-6">
          {cancelBanner && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{cancelBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setCancelBanner(null)}
                className="text-emerald-700 hover:text-emerald-900 p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <NextScheduledVisitCard visit={nextScheduledVisit} />

          <AppointmentsCard appointments={sortedAppointments} />

          {/* Home Care Nurse Bookings Card */}
          <NurseBookingsCard
            bookings={nurseBookings}
            onRate={(nb) => setRatingTargetBooking(nb)}
            onPayNow={(nb) => setSandboxPayNurseBooking(nb)}
          />

          {/* Health Records & Prescriptions Card */}
          <PrescriptionsCard />

          {/* Diagnostic Lab Reports Card */}
          <LabReportsCard />
        </div>

        {/* Right Column (1 col): Patient Details & Hospital Care */}
        <div className="space-y-6">
          <PatientBaselineCard user={user} patient={p} />
          <HomeCareCtaCard />
          <EmergencyCard />
        </div>
      </div>

      {/* Verified Patient Nurse Rating Modal */}
      {ratingTargetBooking && (
        <NurseRatingModal
          bookingId={ratingTargetBooking.id}
          bookingCode={ratingTargetBooking.booking_code}
          nurseName={ratingTargetBooking.nurse_name}
          nurseAvatar={ratingTargetBooking.nurse_avatar}
          onClose={() => setRatingTargetBooking(null)}
          onSuccess={({ rating, comment }) => {
            setNurseBookings((prev) =>
              prev.map((item) =>
                item.id === ratingTargetBooking.id
                  ? {
                      ...item,
                      has_reviewed: true,
                      submitted_rating: rating,
                      submitted_comment: comment,
                    }
                  : item
              )
            );
          }}
        />
      )}

      {/* Cancel Appointment Confirmation Modal */}
      {cancelTargetAppt && (
        <CancelAppointmentModal
          appt={cancelTargetAppt}
          reason={cancelReason}
          onReasonChange={setCancelReason}
          error={cancelError}
          isCancelling={isCancelling}
          onClose={() => setCancelTargetAppt(null)}
          onConfirm={handleConfirmCancellation}
        />
      )}

      {/* Payment Gateway Sandbox Modal for Nurse Booking Settlement */}
      {sandboxPayNurseBooking && (
        <PaymentSandboxModal
          isOpen={!!sandboxPayNurseBooking}
          onClose={() => setSandboxPayNurseBooking(null)}
          amount={Number(sandboxPayNurseBooking.fee_bdt || 0)}
          title="Home Care Nurse Booking"
          referenceLabel={
            sandboxPayNurseBooking.invoice_number || sandboxPayNurseBooking.booking_code
          }
          defaultMethod="bkash"
          onSuccess={async (res) => {
            if (!token) return;
            const targetNb = sandboxPayNurseBooking;
            const payRes = await apiFetch(
              `/invoices/${targetNb.invoice_id}/patient-pay`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  payment_method: res.payment_method,
                  transaction_ref: res.transaction_ref,
                  amount_received: res.paid_amount,
                  amount_paid: res.paid_amount,
                  notes: `Paid online via ${res.payment_method} Sandbox (Ref: ${res.transaction_ref})`,
                }),
              }
            );
            if (!payRes.ok) {
              const errData = await payRes.json().catch(() => ({}));
              throw new Error(errData?.detail || "Payment confirmation failed.");
            }
            setNurseBookings((prev) =>
              prev.map((item) =>
                item.id === targetNb.id
                  ? {
                      ...item,
                      payment_status: "Paid",
                      duty_status:
                        item.duty_status === "Awaiting Payment"
                          ? "Ready to Start"
                          : item.duty_status,
                    }
                  : item
              )
            );
            apiFetch("/invoices/my-summary", {
              headers: { Authorization: `Bearer ${token}` },
            })
              .then((r) => (r.ok ? r.json() : null))
              .then((bData) => {
                if (bData) setBillingSummary(bData);
              })
              .catch(() => {});
            setSandboxPayNurseBooking(null);
            setCancelBanner(
              `Payment of ৳${res.paid_amount.toLocaleString()} verified via ${res.payment_method} (${res.transaction_ref})!`
            );
            setTimeout(() => setCancelBanner(null), 7000);
          }}
        />
      )}
    </div>
  );
}