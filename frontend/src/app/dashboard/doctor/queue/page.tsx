"use client";

import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import {
  DoctorQueueResponse,
  DoctorQueueToken,
} from "@/types";
import {
  Clock,
  Calendar,
  ChevronDown,
  RefreshCw,
  Stethoscope,
  UserCheck,
  CheckCircle,
  X,
  ArrowRight,
  Activity,
} from "lucide-react";
import Link from "next/link";
import { useBranding } from "@/lib/branding-context";
import { resolveImageUrl } from "@/lib/utils";

export default function DoctorQueuePage() {
  const { user, currentRole } = useAuth();
  const { settings } = useBranding();
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [logoError, setLogoError] = useState(false);

  const today = new Date();
  const pad = (n: number) => n.toString().padStart(2, "0");
  const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;

  const { data: queueData, isLoading: loading, refetch } = useQuery<DoctorQueueResponse>({
    queryKey: ["doctor-queue", user?.id, selectedDate || todayStr],
    queryFn: () =>
      apiClient<DoctorQueueResponse>("/queue/my-doctor-queue", {
        params: { queue_date: selectedDate || todayStr },
      }),
    refetchInterval: autoRefresh ? 10000 : false,
    enabled: !!user,
  });

  useEffect(() => {
    if (!selectedDate) setSelectedDate(todayStr);
  }, [selectedDate, todayStr]);

  const queue: DoctorQueueToken[] = queueData?.queue || [];
  const nowServing = queueData?.now_serving_token || null;
  const totalQueued = queueData?.total_queued || 0;
  const chamberRoom = queueData?.chamber_room || "—";
  const doctorName = queueData?.doctor_name || "Doctor";

  const waitingTokens = queue.filter((q) => q.status === "WAITING");
  const inConsultation = queue.filter((q) => q.status === "WITH_DOCTOR" || q.status === "IN_CONSULTATION" || q.status === "CALLED");

  const handleCallNext = async () => {
    try {
      await apiClient("/queue/call-next", {
        method: "POST",
        body: JSON.stringify({ doctor_id: queueData?.doctor_id || "", queue_date: selectedDate || todayStr }),
      });
      refetch();
    } catch (err: any) {
      alert(err?.message || "Failed to call next patient");
    }
  };

  const handleStatusChange = async (token: DoctorQueueToken, newStatus: string) => {
    try {
      await apiClient(`/queue/${token.appointment_id}/status`, {
        method: "PATCH",
        params: { update_status: newStatus },
      });
      refetch();
    } catch (err: any) {
      alert(err?.message || `Failed to update status to ${newStatus}`);
    }
  };

  const statusLabel = (s: string) => {
    switch (s) {
      case "WITH_DOCTOR":
      case "IN_CONSULTATION": return "In Consultation";
      case "CALLED": return "Called";
      case "WAITING": return "Waiting";
      case "COMPLETED": return "Completed";
      case "SKIPPED": return "Skipped";
      default: return s;
    }
  };

  const statusColor = (s: string) => {
    switch (s) {
      case "WITH_DOCTOR":
      case "IN_CONSULTATION": return "bg-emerald-100 text-emerald-800";
      case "CALLED": return "bg-sky-100 text-sky-800";
      case "WAITING": return "bg-amber-100 text-amber-800";
      case "COMPLETED": return "bg-slate-100 text-slate-700";
      case "SKIPPED": return "bg-rose-100 text-rose-800";
      default: return "bg-slate-100 text-slate-700";
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Top App Bar */}
      <header className="sticky top-0 z-[100] bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/dashboard/doctor" className="flex items-center gap-2 text-slate-600 hover:text-slate-900">
              <ArrowRight className="w-4 h-4" /> <span className="text-sm font-medium">Back to Clinical Queue</span>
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
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900">Live Queue TV</h2>
              <p className="text-sm text-slate-500">
                Real-time OPD queue for {doctorName} — {chamberRoom}
              </p>
            </div>
          </div>

          {/* Doctor info + date switcher */}
          <div className="bg-[#F7FAFF] border border-slate-200/80 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold text-brand-primary">{doctorName}</span>
                <span className="px-2 py-0.5 rounded-full bg-brand-tint text-brand-primary text-[10px] font-bold uppercase">
                  OPD
                </span>
              </div>
              <div className="text-sm text-slate-600">
                <p className="font-medium">{chamberRoom}</p>
                <p className="text-xs text-slate-500">Today’s queue</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="relative min-w-[170px]">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="date"
                  value={selectedDate || todayStr}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-primary"
                />
              </div>
              <button
                type="button"
                disabled={waitingTokens.length === 0}
                onClick={handleCallNext}
                className={`px-6 py-2.5 rounded-xl text-white font-semibold text-sm shadow-sm transition disabled:opacity-50 disabled:cursor-not-allowed ${
                  waitingTokens.length > 0
                    ? "bg-brand-primary hover:bg-brand-primary-hover shadow-[var(--brand-primary, #0A3161)]/20"
                    : "bg-slate-200 text-slate-400"
                }`}
              >
                <UserCheck className="w-4 h-4 mr-2" /> Call Next Patient{" →"}
              </button>
            </div>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Now Serving</p>
            <div className="text-3xl font-black text-brand-primary tabular-nums">{nowServing || "—"}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Total Queued</p>
            <div className="text-3xl font-black text-slate-900 tabular-nums">{totalQueued}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">In Consultation</p>
            <div className="text-3xl font-black text-emerald-600 tabular-nums">{inConsultation.length}</div>
          </div>
        </div>

        {/* Now Serving Card */}
        {inConsultation.length > 0 && (
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-3">
              <Activity className="w-5 h-5 text-emerald-600" />
              <h3 className="font-bold text-slate-800 text-sm uppercase tracking-wider">Now Serving</h3>
            </div>
            <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-5">
              {inConsultation.map((token) => (
                <div key={token.token_id} className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-2xl tabular-nums">
                    {token.token_code}
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">{token.patient_display_name}</p>
                    <p className="text-xs text-slate-500">Token {token.token_number} • In Consultation</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Queue Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="font-bold text-slate-800 text-base">Today's Queue ({queue.length})</h3>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <span className="font-medium">Auto-refresh: {autoRefresh ? "ON (10s)" : "OFF"}</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase">
                <tr>
                  <th className="px-6 py-3 whitespace-nowrap">Token</th>
                  <th className="px-6 py-3 whitespace-nowrap">Patient</th>
                  <th className="px-6 py-3 whitespace-nowrap">MRN</th>
                  <th className="px-6 py-3 whitespace-nowrap">Time Slot</th>
                  <th className="px-6 py-3 whitespace-nowrap">Status</th>
                  <th className="px-6 py-3 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={6} className="px-6 py-12 text-center text-slate-400">Loading queue...</td></tr>
                ) : queue.length === 0 ? (
                  <tr><td colSpan={6} className="px-6 py-12 text-center text-slate-400">No patients in queue for {selectedDate || todayStr}.</td></tr>
                ) : (
                  queue.map((token) => (
                    <tr key={token.token_id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="font-mono font-bold text-slate-900">{token.token_code}</span>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-slate-900">{token.patient_display_name}</p>
                        {token.patient_mrn && (
                          <p className="text-xs text-slate-500 font-mono">{token.patient_mrn}</p>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-slate-600 font-mono text-xs">
                        {token.patient_mrn || "—"}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-slate-600">
                        {token.time_slot || "—"}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${statusColor(token.status)}`}>
                          {statusLabel(token.status)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        {token.status === "WAITING" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(token, "IN_CONSULTATION")}
                            className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold rounded-lg text-xs border border-emerald-200 transition inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Stethoscope className="w-3 h-3" /> Start
                          </button>
                        )}
                        {token.status === "IN_CONSULTATION" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(token, "COMPLETED")}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs shadow-sm transition inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle className="w-3 h-3" /> Complete
                          </button>
                        )}
                        {(token.status === "WAITING" || token.status === "CALLED") && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(token, "SKIPPED")}
                            className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold rounded-lg text-xs border border-rose-200 transition inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3 h-3" /> Skip
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
