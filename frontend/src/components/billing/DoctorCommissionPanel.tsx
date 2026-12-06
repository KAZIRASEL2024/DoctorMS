"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { Banknote, Printer, CheckCircle2, Wallet, TrendingUp, FileText } from "lucide-react";

interface DoctorRow {
  doctor_id?: string | null;
  referral_doctor_id?: string | null;
  name?: string | null;
  total_referred_bills: number;
  total_test_revenue: number;
  total_commission: number;
  paid_commission: number;
  payable_balance: number;
}

interface SummaryResponse {
  period: string;
  totals: {
    total_referred_bills: number;
    total_test_revenue: number;
    total_commission: number;
    paid_commission: number;
    payable_balance: number;
  };
  doctors: DoctorRow[];
}

const PERIODS = [
  { key: "today", label: "Today" },
  { key: "month", label: "This Month" },
  { key: "all", label: "All Time" },
];

export default function DoctorCommissionPanel() {
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState<string>("month");
  const [customFrom, setCustomFrom] = useState<string>("");
  const [customTo, setCustomTo] = useState<string>("");
  const [useCustom, setUseCustom] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  const { data, isLoading } = useQuery<SummaryResponse>({
    queryKey: ["commission-summary", period, useCustom, customFrom, customTo],
    queryFn: () => {
      const params: Record<string, string> = {};
      if (useCustom && customFrom) {
        params.period = "custom";
        params.date_from = customFrom;
        if (customTo) params.date_to = customTo;
      } else {
        params.period = period;
      }
      return apiClient<SummaryResponse>(`/commissions/summary?${new URLSearchParams(params).toString()}`);
    },
  });

  const settleMutation = useMutation({
    mutationFn: (row: DoctorRow) =>
      apiClient<any>("/commissions/settle", {
        method: "POST",
        body: JSON.stringify({
          doctor_id: row.doctor_id || undefined,
          referral_doctor_id: row.referral_doctor_id || undefined,
          notes: `Settlement for ${row.name || "doctor"}`,
        }),
      }),
    onSuccess: (res) => {
      setToast(`Settled ${res.settled} entries • ৳${Number(res.total_amount || 0).toLocaleString()}`);
      setTimeout(() => setToast(null), 3500);
      queryClient.invalidateQueries({ queryKey: ["commission-summary"] });
    },
    onError: (err: any) => {
      setToast(err?.message || "Settlement failed");
      setTimeout(() => setToast(null), 3500);
    },
  });

  const totals = data?.totals;
  const rows = data?.doctors || [];

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-600" /> Doctor Commission & PC
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Earned commission on referred bills, paid commission, and payable balance per doctor.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl p-1 bg-slate-100 border border-slate-200 text-xs">
            {PERIODS.map((p) => (
              <button
                key={p.key}
                onClick={() => {
                  setUseCustom(false);
                  setPeriod(p.key);
                }}
                className={`px-3 py-1 rounded-lg font-semibold transition ${
                  !useCustom && period === p.key ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {p.label}
              </button>
            ))}
            <button
              onClick={() => setUseCustom(true)}
              className={`px-3 py-1 rounded-lg font-semibold transition ${
                useCustom ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Custom
            </button>
          </div>
          {useCustom && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="px-2 py-1 border border-slate-200 rounded-lg"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="px-2 py-1 border border-slate-200 rounded-lg"
              />
            </div>
          )}
        </div>
      </div>

      {toast && (
        <div className="mx-5 mt-3 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {toast}
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-5">
        {[
          { label: "Referred Bills", value: totals?.total_referred_bills ?? 0, money: false },
          { label: "Test Revenue", value: totals?.total_test_revenue ?? 0, money: true },
          { label: "Commission Earned", value: totals?.total_commission ?? 0, money: true },
          { label: "Payable Balance", value: totals?.payable_balance ?? 0, money: true },
        ].map((k) => (
          <div key={k.label} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{k.label}</div>
            <div className="text-lg font-black text-slate-900 font-mono mt-1">
              {k.money ? `৳${Number(k.value).toLocaleString()}` : Number(k.value).toLocaleString()}
            </div>
          </div>
        ))}
      </div>

      {/* Per-doctor table */}
      {isLoading ? (
        <div className="p-8 text-center text-xs text-slate-400">Loading commission summary...</div>
      ) : rows.length === 0 ? (
        <div className="p-8 text-center">
          <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No commission entries for this period</p>
          <p className="text-xs text-slate-500 mt-1">Commissions accrue automatically when referred invoices are paid.</p>
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <table className="min-w-[820px] w-full text-left text-sm">
            <thead>
              <tr className="bg-slate-100/90 border-b-2 border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider">
                <th className="py-3 px-4 whitespace-nowrap">Doctor / Referral</th>
                <th className="py-3 px-4 whitespace-nowrap">Bills</th>
                <th className="py-3 px-4 whitespace-nowrap">Test Revenue</th>
                <th className="py-3 px-4 whitespace-nowrap">Commission</th>
                <th className="py-3 px-4 whitespace-nowrap">Paid</th>
                <th className="py-3 px-4 whitespace-nowrap">Payable</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={r.doctor_id || r.referral_doctor_id || i} className="text-xs">
                  <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">{r.name || "Unknown"}</td>
                  <td className="py-3 px-4 font-mono whitespace-nowrap">{r.total_referred_bills}</td>
                  <td className="py-3 px-4 font-mono whitespace-nowrap">৳{Number(r.total_test_revenue).toLocaleString()}</td>
                  <td className="py-3 px-4 font-mono font-semibold whitespace-nowrap">৳{Number(r.total_commission).toLocaleString()}</td>
                  <td className="py-3 px-4 font-mono text-emerald-700 whitespace-nowrap">৳{Number(r.paid_commission).toLocaleString()}</td>
                  <td className="py-3 px-4 font-mono font-bold text-rose-600 whitespace-nowrap">৳{Number(r.payable_balance).toLocaleString()}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => window.print()}
                        className="btn-brand-secondary inline-flex items-center gap-1 px-2.5 py-1 text-slate-700 bg-slate-100 border border-slate-200 rounded-lg font-semibold"
                        title="Print Statement"
                      >
                        <Printer className="w-3.5 h-3.5" /> Statement
                      </button>
                      {r.payable_balance > 0 && (
                        <button
                          onClick={() => settleMutation.mutate(r)}
                          disabled={settleMutation.isPending}
                          className="btn-brand-primary inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 text-white rounded-lg font-semibold disabled:opacity-50"
                        >
                          <Banknote className="w-3.5 h-3.5" /> Settle
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}