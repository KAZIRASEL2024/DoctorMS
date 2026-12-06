"use client";

import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import {
  PatientQueueResponse,
  PatientQueueAppointment,
  DoctorQueueToken,
} from "@/types";
import {
  Clock,
  UserCheck,
  Activity,
  RefreshCw,
  PhoneCall,
  MapPin,
  ChevronRight,
} from "lucide-react";
import Link from "next/link";
import { useBranding } from "@/lib/branding-context";
import { resolveImageUrl } from "@/lib/utils";

export default function PatientQueuePage() {
  const { user, currentRole, token } = useAuth();
  const { settings } = useBranding();
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [logoError, setLogoError] = useState(false);

  const { data: queueData, isLoading: loading, refetch } = useQuery<PatientQueueResponse>({
    queryKey: ["patient-queue", user?.id],
    queryFn: () =>
      apiClient<PatientQueueResponse>("/queue/my-patient-queue"),
    refetchInterval: autoRefresh ? 10000 : false,
    enabled: !!user,
  });

  const appointments: PatientQueueAppointment[] = queueData?.appointments || [];
  const active = appointments.find((a) => a.status !== "COMPLETED" && a.status !== "SKIPPED");
  const completed = appointments.filter((a) => a.status === "COMPLETED");

  const statusLabel = (s: string) => {
    switch (s) {
      case "IN_CONSULTATION": return "In Consultation";
      case "NEXT": return "Next";
      case "WAITING": return "Waiting";
      case "COMPLETED": return "Completed";
      case "SKIPPED": return "Skipped";
      default: return s;
    }
  };

  const statusColor = (s: string) => {
    switch (s) {
      case "IN_CONSULTATION": return "bg-emerald-100 text-emerald-800 border-emerald-200";
      case "NEXT": return "bg-sky-100 text-sky-800 border-sky-200";
      case "WAITING": return "bg-amber-100 text-amber-800 border-amber-200";
      case "COMPLETED": return "bg-slate-100 text-slate-700 border-slate-200";
      case "SKIPPED": return "bg-rose-100 text-rose-800 border-rose-200";
      default: return "bg-slate-100 text-slate-700 border-slate-200";
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Top App Bar */}
      <header className="sticky top-0 z-[100] bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/patient/dashboard" className="flex items-center gap-2 text-slate-600 hover:text-slate-900">
              <ChevronRight className="w-4 h-4" /> <span className="text-sm font-medium">Back to Patient Portal</span>
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setAutoRefresh(!autoRefresh)}
              className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-700 hover:bg-slate-50 transition"
              title="Toggle auto-refresh"
            >
              {autoRefresh ? (
                <>
                  <RefreshCw className="w-4 h-4" /> <span>Live Refresh</span>
                </>
              ) : (
                <span>Paused</span>
              )}
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-[var(--brand-primary, #0A3161)] text-white flex items-center justify-center shadow-md shadow-[var(--brand-primary, #0A3161)]/30">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900">Live Queue Status</h2>
              <p className="text-sm text-slate-500">
                Track your appointment token in real time
              </p>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="text-center py-20 text-slate-400 text-lg">Loading your queue status...</div>
        ) : appointments.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
              <Clock className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">No active queue appointments</h3>
            <p className="text-slate-500 max-w-md mx-auto">
              You don’t have any upcoming or active appointments in the queue right now.
            </p>
          </div>
        ) : (
          <>
            {/* Active tracker card */}
            {active && (
              <div className="mb-8">
                <div className="bg-[#F7FAFF] border border-brand-tint/60 rounded-2xl p-6 sm:p-8 shadow-sm">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h3 className="font-bold text-slate-900 text-lg">Your Appointment</h3>
                      <p className="text-sm text-slate-500">
                        {active.doctor_name} • {active.doctor_specialty || "General Consultation"}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-3xl font-black text-brand-primary tabular-nums">{active.token_code}</span>
                      <p className="text-xs text-slate-500 uppercase tracking-wider mt-0.5">Your Serial Token</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                    <div className="bg-white border border-slate-200 rounded-xl p-4">
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Doctor &amp; Chamber</p>
                      <p className="font-semibold text-slate-900">{active.doctor_name}</p>
                      <p className="text-xs text-slate-500">{active.chamber_room || "Chamber N/A"}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-4">
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Now Serving Token</p>
                      <span className="text-2xl font-bold text-slate-900 tabular-nums">{active.now_serving_token || "—"}</span>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-4">
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Patients Ahead of You</p>
                      <span className="text-2xl font-bold text-slate-900 tabular-nums">{active.patients_ahead}</span>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm font-medium text-slate-600">Estimated Wait Time</span>
                      <span className="text-sm font-bold text-brand-primary">{active.estimated_wait_minutes} min</span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2">
                      <div className="bg-brand-primary h-2 rounded-full transition-all duration-1000" style={{ width: "50%" }} />
                    </div>
                    <div className="flex justify-between text-xs text-slate-500 mt-1">
                      <span>Soon</span>
                      <span>Your turn</span>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center gap-3">
                    <PhoneCall className="w-5 h-5 text-emerald-600" />
                    <div>
                      <p className="font-semibold text-slate-900">Need assistance?</p>
                      <p className="text-xs text-slate-500">Call the clinic hotline or speak to the reception desk.</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Live serial list */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100">
                <h3 className="font-bold text-slate-800 text-base">Live Serial List — {active?.doctor_name || "Your Doctor"}</h3>
                <p className="text-xs text-slate-500 mt-0.5">Your row is highlighted. List updates automatically as the doctor calls tokens.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase">
                    <tr>
                      <th className="px-6 py-3 whitespace-nowrap">Token</th>
                      <th className="px-6 py-3 whitespace-nowrap">Doctor &amp; Chamber</th>
                      <th className="px-6 py-3 whitespace-nowrap">Time Slot</th>
                      <th className="px-6 py-3 whitespace-nowrap">Status</th>
                      <th className="px-6 py-3 text-right whitespace-nowrap">Your Position</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {appointments.map((appt) => {
                      const isYours = appt.appointment_id === active?.appointment_id;
                      return (
                        <tr
                          key={appt.appointment_id}
                          className={`transition-colors ${isYours ? "bg-brand-tint border-l-4 border-l-brand-primary" : "hover:bg-slate-50"}`}
                        >
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className={`font-mono font-bold tabular-nums ${isYours ? "text-brand-primary" : "text-slate-900"}`}>
                              {appt.token_code}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <p className={`font-semibold ${isYours ? "text-brand-primary" : "text-slate-900"}`}>
                              {appt.doctor_name}
                            </p>
                            <p className="text-xs text-slate-500">{appt.chamber_room || "Chamber N/A"}</p>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-slate-600 font-mono text-xs">
                            {appt.time_slot || "—"}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${statusColor(appt.status)}`}>
                              {statusLabel(appt.status)}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right whitespace-nowrap">
                            {isYours ? (
                              <span className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-brand-primary text-white text-xs font-bold shadow-sm shadow-brand-primary/30">
                                <UserCheck className="w-3 h-3" /> You
                              </span>
                            ) : appt.status === "COMPLETED" ? (
                              <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-500 text-xs font-medium">Done</span>
                            ) : (
                              <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-500 text-xs font-medium">
                                #{appt.patients_ahead !== undefined && appt.patients_ahead > 0 ? appt.patients_ahead : "—"} ahead
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Completed */}
            {completed.length > 0 && (
              <div className="mt-8">
                <h3 className="font-bold text-slate-800 text-sm mb-3">Completed Consultations</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {completed.map((appt) => (
                    <div key={appt.appointment_id} className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                      <p className="text-xs font-medium text-slate-600">{appt.doctor_name}</p>
                      <p className="text-xs text-slate-500">{appt.token_code} • Completed</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
