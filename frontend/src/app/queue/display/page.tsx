"use client";

import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  LiveQueueItem,
  PublicDoctorQueueResponse,
  PublicDoctorSummary,
  PublicQueueToken,
} from "@/types";
import {
  Stethoscope,
  Volume2,
  Clock,
  ChevronDown,
  Calendar,
  RefreshCw,
  ToggleRight,
  ToggleLeft,
} from "lucide-react";
import { BackButton } from "@/components/ui/back-button";
import { useBranding } from "@/lib/branding-context";
import { resolveImageUrl } from "@/lib/utils";

export default function TVDisplayPage() {
  const [currentTime, setCurrentTime] = useState<string>("");
  const [selectedDoctor, setSelectedDoctor] = useState<PublicDoctorSummary | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const { settings, isLoading } = useBranding();
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    const updateTime = () => {
      setCurrentTime(
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const today = new Date();
  const pad = (n: number) => n.toString().padStart(2, "0");
  const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;

  const { data: queueData, isLoading: loading, refetch } = useQuery<PublicDoctorQueueResponse>({
    queryKey: ["public-queue", selectedDoctor?.id, selectedDate || todayStr],
    queryFn: () =>
      apiClient<PublicDoctorQueueResponse>("/public/queue", {
        params: {
          doctor_id: selectedDoctor?.id || undefined,
          queue_date: selectedDate || todayStr,
        },
      }),
    refetchInterval: autoRefresh ? 10000 : false,
    enabled: true,
  });

  useEffect(() => {
    if (!selectedDoctor) return;
    if (!selectedDate) setSelectedDate(todayStr);
  }, [selectedDoctor, selectedDate, todayStr]);

  const doctors = queueData?.doctors || [];
  const selected = queueData?.selected_doctor || selectedDoctor || null;
  const queue: PublicQueueToken[] = queueData?.queue || [];
  const nowServing = queueData?.now_serving_token || null;
  const totalQueued = queueData?.total_queued || 0;

  useEffect(() => {
    if (!selectedDoctor && doctors.length > 0) {
      setSelectedDoctor(doctors[0]);
    }
  }, [doctors, selectedDoctor]);
  const calledTokens = queue.filter((q) => q.status === "IN_CONSULTATION" || q.status === "NEXT");
  const waitingTokens = queue.filter((q) => q.status === "WAITING");

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col font-sans select-none overflow-hidden">
      {/* Top Bar */}
      <header className="h-24 bg-slate-900 border-b border-slate-800 px-10 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <BackButton fallbackHref="/" label="Exit Board" />
          <div className="flex items-center gap-4">
            {settings?.logo_url && !logoError ? (
              <img
                src={resolveImageUrl(settings.logo_url)}
                alt={settings.hospital_name || "Logo"}
                onError={() => setLogoError(true)}
                className="w-14 h-14 rounded-2xl object-contain bg-white/10 p-1 border border-slate-700 shadow-lg shrink-0"
              />
            ) : (
              <div className="p-3 bg-emerald-600 rounded-2xl text-white shadow-lg shadow-emerald-600/30 shrink-0">
                <Stethoscope className="w-8 h-8" />
              </div>
            )}
            <div>
              <h1 className="text-2xl font-black tracking-tight text-white uppercase">
                {settings?.hospital_name || "Mir Health"}
              </h1>
              <p className="text-sm font-semibold text-emerald-400 uppercase tracking-widest">
                Live Patient Queue TV
              </p>
            </div>
          </div>
        </div>

        {/* Doctor Selector + Date Picker + Controls */}
        <div className="flex items-center gap-3">
          <div className="relative min-w-[260px]">
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <select
              value={selected?.id || ""}
              onChange={(e) => {
                const id = e.target.value;
                const doc = doctors.find((d) => d.id === id) || null;
                setSelectedDoctor(doc || null);
              }}
              className="w-full pl-3 pr-9 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 appearance-none"
            >
              <option value="">-- Select Doctor --</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} — {d.specialty}
                </option>
              ))}
            </select>
          </div>
          <div className="relative min-w-[170px]">
            <input
              type="date"
              value={selectedDate || todayStr}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full pl-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <button
            type="button"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-700 bg-slate-800/50 text-sm text-slate-200 hover:bg-slate-700 transition"
            title="Toggle auto-refresh"
          >
            {autoRefresh ? (
              <>
                <RefreshCw className="w-4 h-4" /> <span>10s Refresh</span>
              </>
            ) : (
              <>
                <ToggleRight className="w-4 h-4 text-slate-400" /> <span>Paused</span>
              </>
            )}
          </button>
        </div>

        <div className="text-right">
          <div className="text-3xl font-bold tracking-tight text-white tabular-nums">
            {currentTime}
          </div>
          <div className="text-xs font-semibold text-slate-400 uppercase">Live Clinic Feed</div>
        </div>
      </header>

      {/* Main Board Grid */}
      <main className="flex-1 p-10 grid grid-cols-12 gap-8">
        {/* Left 8 Cols: NOW SERVING */}
        <div className="col-span-8 bg-slate-900/80 border border-slate-800 rounded-3xl p-8 flex flex-col shadow-2xl">
          <div className="flex items-center gap-3 pb-6 border-b border-slate-800">
            <Volume2 className="w-7 h-7 text-emerald-400 animate-bounce" />
            <h2 className="text-xl font-bold uppercase tracking-wider text-emerald-400">
              Now Serving / In Consultation
            </h2>
          </div>

          <div className="flex-1 mt-6">
            {loading ? (
              <div className="h-full flex items-center justify-center text-slate-500 text-lg">
                Loading queue...
              </div>
            ) : calledTokens.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-500 text-lg">
                Please take a seat. Doctor will call the next token shortly.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-6">
                {calledTokens.map((item) => (
                  <div
                    key={item.token_id}
                    className="bg-slate-800/90 border-2 border-emerald-500/60 rounded-2xl p-6 shadow-lg shadow-emerald-500/10 animate-fade-in"
                  >
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Token Number
                    </div>
                    <div className="text-5xl font-black text-emerald-400 tracking-tight tabular-nums">
                      {item.token_code}
                    </div>
                    <div className="mt-4 pt-4 border-t border-slate-700/60">
                      <div className="text-lg font-bold text-white truncate">
                        {item.patient_display_name}
                      </div>
                      <div className="text-sm font-semibold text-emerald-400 mt-0.5">
                        {selected?.name || "Select a doctor"}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right 4 Cols: UPCOMING IN LINE */}
        <div className="col-span-4 bg-slate-900/60 border border-slate-800 rounded-3xl p-8 flex flex-col">
          <div className="flex items-center gap-2 pb-6 border-b border-slate-800">
            <Clock className="w-6 h-6 text-emerald-400" />
            <h2 className="text-lg font-bold uppercase tracking-wider text-emerald-400">
              Next in Line ({waitingTokens.length})
            </h2>
          </div>

          <div className="flex-1 mt-6 space-y-3 overflow-y-auto max-h-[600px]">
            {loading ? (
              <div className="text-center text-slate-500 py-12 text-sm">Loading...</div>
            ) : waitingTokens.length === 0 ? (
              <div className="text-center text-slate-500 py-12 text-sm">
                No patients waiting in queue.
              </div>
            ) : (
              waitingTokens.map((item, index) => (
                <div
                  key={item.token_id}
                  className="bg-slate-800/50 border border-slate-700/50 rounded-xl px-5 py-3.5 flex items-center justify-between"
                >
                  <div className="flex items-center gap-4">
                    <span className="text-xs font-bold text-slate-400 tabular-nums">
                      #{index + 1}
                    </span>
                    <span className="text-2xl font-black text-white tabular-nums">
                      {item.token_code}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-medium text-slate-400 block truncate max-w-[140px]">
                      {item.patient_display_name}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Waiting: {item.wait_time_minutes}m
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </main>

      {/* Full Serial Table */}
      <div className="px-10 pb-10 bg-slate-950/80 border-t border-slate-800">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-4 px-2">
          Full Serial Table
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse border border-slate-800">
            <thead className="bg-slate-900 text-slate-400 uppercase text-[10px] font-bold">
              <tr>
                <th className="px-4 py-3 border-b border-slate-800">Token #</th>
                <th className="px-4 py-3 border-b border-slate-800">Patient Name</th>
                <th className="px-4 py-3 border-b border-slate-800">Time Slot</th>
                <th className="px-4 py-3 border-b border-slate-800">Live Status</th>
              </tr>
            </thead>
            <tbody className="text-slate-300 divide-y divide-slate-800">
              {queue.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-center text-slate-500" colSpan={4}>
                    No queue entries for {selected?.name || "Select a doctor"} on {selectedDate || todayStr}.
                  </td>
                </tr>
              ) : (
                queue.map((item) => {
                  const isNow = item.token_code === nowServing;
                  const statusVariant = item.status === "IN_CONSULTATION" ? "emerald" : item.status === "NEXT" ? "sky" : item.status === "WAITING" ? "amber" : "slate";
                  const statusColors: Record<string, { bg: string; text: string; border: string }> = {
                    emerald: { bg: "bg-emerald-900/40", text: "text-emerald-400", border: "border-emerald-500/30" },
                    sky: { bg: "bg-sky-900/40", text: "text-sky-400", border: "border-sky-500/30" },
                    amber: { bg: "bg-amber-900/40", text: "text-amber-400", border: "border-amber-500/30" },
                    slate: { bg: "bg-slate-800", text: "text-slate-400", border: "border-slate-700/50" },
                  };
                  const cv = statusColors[item.status] || statusColors.slate;
                  return (
                    <tr
                      key={item.token_id}
                      className={`transition-colors hover:bg-slate-800/30 ${isNow ? "bg-emerald-900/20 border-l-2 border-l-emerald-500" : ""}`}
                    >
                      <td className="px-4 py-3 border-b border-slate-800 font-mono font-bold tabular-nums">
                        {item.token_code}
                      </td>
                      <td className="px-4 py-3 border-b border-slate-800 truncate max-w-[200px]">
                        {item.patient_display_name}
                      </td>
                      <td className="px-4 py-3 border-b border-slate-800 text-slate-500">
                        {item.time_slot || "—"}
                      </td>
                      <td className="px-4 py-3 border-b border-slate-800">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${cv.bg} ${cv.text} ${cv.border} ${isNow ? "animate-ping" : ""}`}>
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer Ticker */}
      <footer className="h-12 bg-slate-900 border-t border-slate-800 px-10 flex items-center justify-between text-xs text-slate-400 font-medium">
        <span>Please have your token slip and ID ready when your number is called.</span>
        <span>DoctorMS Queue Engine • Live Updates</span>
      </footer>
    </div>
  );
}
