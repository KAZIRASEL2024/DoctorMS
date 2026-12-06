"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  Wallet,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Banknote,
  Smartphone,
  CreditCard,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";

interface ShiftPreview {
  shift_name: string;
  window_start?: string | null;
  window_end?: string | null;
  scope: string;
  expected_cash_amount: number;
  expected_bkash_amount: number;
  expected_card_amount: number;
  expected_bank_amount: number;
  total_refunds_deducted: number;
  net_expected_total: number;
  transactions_count: number;
}

interface ClosingRow {
  id: string;
  staff_name: string;
  shift_name: string;
  expected_total: number;
  declared_total: number;
  variance_amount: number;
  status: string;
  notes?: string | null;
  verified_by?: string | null;
  verified_at?: string | null;
  created_at?: string | null;
}

const SHIFTS = [
  { key: "MORNING", label: "Morning" },
  { key: "EVENING", label: "Evening" },
  { key: "NIGHT", label: "Night" },
  { key: "FULL_DAY", label: "Full Day" },
];

export default function ShiftHandoverPanel() {
  const queryClient = useQueryClient();
  const [shift, setShift] = useState("FULL_DAY");
  const [date, setDate] = useState<string>("");
  const [openingFloat, setOpeningFloat] = useState<number>(0);
  const [declaredCash, setDeclaredCash] = useState<number>(0);
  const [declaredBkash, setDeclaredBkash] = useState<number>(0);
  const [declaredCard, setDeclaredCard] = useState<number>(0);
  const [notes, setNotes] = useState<string>("");
  const [summary, setSummary] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: preview, isLoading } = useQuery<ShiftPreview>({
    queryKey: ["shift-preview", shift, date],
    queryFn: () => {
      const params: Record<string, string> = { shift_name: shift };
      if (date) params.date = date;
      return apiClient<ShiftPreview>(`/accounts/shift-preview?${new URLSearchParams(params).toString()}`);
    },
  });

  const { data: closings = [] } = useQuery<ClosingRow[]>({
    queryKey: ["shift-closings"],
    queryFn: () => apiClient<ClosingRow[]>("/accounts/shift-closings"),
  });

  const closeMutation = useMutation({
    mutationFn: (payload: any) =>
      apiClient<any>("/accounts/shift-close", { method: "POST", body: JSON.stringify(payload) }),
    onSuccess: (res) => {
      setSummary(res);
      setError(null);
      queryClient.invalidateQueries({ queryKey: ["shift-closings"] });
      queryClient.invalidateQueries({ queryKey: ["shift-preview"] });
    },
    onError: (err: any) => setError(err?.message || "Failed to submit shift closing."),
  });

  const verifyMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient<any>(`/accounts/shift-closings/${id}/verify`, {
        method: "POST",
        body: JSON.stringify({ status: "VERIFIED" }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["shift-closings"] }),
  });

  const declaredTotal = useMemo(
    () => Number(declaredCash) + Number(declaredBkash) + Number(declaredCard),
    [declaredCash, declaredBkash, declaredCard]
  );
  const expectedTotal = Number(preview?.net_expected_total || 0);
  const variance = useMemo(() => Number((declaredTotal - expectedTotal).toFixed(2)), [declaredTotal, expectedTotal]);
  const isMatch = Math.abs(variance) < 1.0;

  const submit = () => {
    closeMutation.mutate({
      shift_name: shift,
      opening_cash_float: Number(openingFloat),
      declared_cash_amount: Number(declaredCash),
      declared_bkash_amount: Number(declaredBkash),
      declared_card_amount: Number(declaredCard),
      notes: notes || undefined,
    });
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-600" /> Daily Cash Closing / Shift Handover
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Reconcile the cash drawer against system-calculated collections before handover.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl p-1 bg-slate-100 border border-slate-200 text-xs">
            {SHIFTS.map((s) => (
              <button
                key={s.key}
                onClick={() => setShift(s.key)}
                className={`px-3 py-1 rounded-lg font-semibold transition ${
                  shift === s.key ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-2 py-1 border border-slate-200 rounded-lg text-xs"
          />
        </div>
      </div>

      {error && (
        <div className="mx-5 mt-3 px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> {error}
        </div>
      )}

      {/* Expected collections */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 p-5">
        {[
          { label: "Cash in Drawer", value: preview?.expected_cash_amount ?? 0, icon: Banknote },
          { label: "bKash / MFS", value: preview?.expected_bkash_amount ?? 0, icon: Smartphone },
          { label: "Card / POS", value: preview?.expected_card_amount ?? 0, icon: CreditCard },
          { label: "Refunds Issued", value: preview?.total_refunds_deducted ?? 0, icon: RotateCcw },
          { label: "Net Expected", value: preview?.net_expected_total ?? 0, icon: Wallet },
        ].map((k) => (
          <div key={k.label} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <k.icon className="w-3 h-3" /> {k.label}
            </div>
            <div className="text-lg font-black text-slate-900 font-mono mt-1">
              ৳{Number(k.value).toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
          </div>
        ))}
      </div>

      {/* Declared inputs + variance */}
      <div className="px-5 pb-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Physical Cash Counted (৳)</label>
            <input
              type="number"
              value={declaredCash}
              onChange={(e) => setDeclaredCash(Number(e.target.value))}
              className="w-full p-2.5 border border-slate-300 rounded-xl font-mono focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">bKash Total (৳)</label>
            <input
              type="number"
              value={declaredBkash}
              onChange={(e) => setDeclaredBkash(Number(e.target.value))}
              className="w-full p-2.5 border border-slate-300 rounded-xl font-mono focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Card Slip Total (৳)</label>
            <input
              type="number"
              value={declaredCard}
              onChange={(e) => setDeclaredCard(Number(e.target.value))}
              className="w-full p-2.5 border border-slate-300 rounded-xl font-mono focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-xs">
            <label className="block font-semibold text-slate-700 mb-1">Opening Cash Float (৳)</label>
            <input
              type="number"
              value={openingFloat}
              onChange={(e) => setOpeningFloat(Number(e.target.value))}
              className="w-40 p-2 border border-slate-300 rounded-xl font-mono focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div
            className={`flex-1 min-w-[220px] px-4 py-2.5 rounded-xl border text-sm font-bold flex items-center justify-between ${
              isMatch
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : "bg-rose-50 border-rose-200 text-rose-700"
            }`}
          >
            <span className="flex items-center gap-1.5">
              {isMatch ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
              {isMatch ? "Exact Match" : variance > 0 ? "Excess" : "Shortage"}
            </span>
            <span className="font-mono">৳{Math.abs(variance).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Handover Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes for the next shift / admin..."
            className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="flex justify-end">
          <button
            onClick={submit}
            disabled={closeMutation.isPending || isLoading}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            {closeMutation.isPending ? "Submitting..." : "Submit Shift Closing & Print Summary"}
          </button>
        </div>

        {summary && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
            <div className="font-bold text-emerald-800">Shift Handover Summary</div>
            <div className="text-slate-700">
              Expected ৳{Number(summary.expected_total).toLocaleString()} • Declared ৳
              {Number(summary.declared_total).toLocaleString()} • Variance ৳
              {Number(summary.variance_amount).toLocaleString()} • Status: {summary.status}
            </div>
            <div className="text-[11px] text-slate-500">
              Closed by {summary.closed_by} at {summary.closed_at ? new Date(summary.closed_at).toLocaleString() : ""}
            </div>
          </div>
        )}
      </div>

      {/* Handover register */}
      <div className="border-t border-slate-100">
        <div className="px-5 py-3 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Shift Handover Register</h3>
        </div>
        {closings.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">No shift closings submitted yet.</div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="min-w-[820px] w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-100/90 border-b-2 border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider">
                  <th className="py-3 px-4 whitespace-nowrap">Cashier</th>
                  <th className="py-3 px-4 whitespace-nowrap">Shift</th>
                  <th className="py-3 px-4 whitespace-nowrap">Expected</th>
                  <th className="py-3 px-4 whitespace-nowrap">Declared</th>
                  <th className="py-3 px-4 whitespace-nowrap">Variance</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 whitespace-nowrap">When</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {closings.map((c) => (
                  <tr key={c.id} className="text-xs">
                    <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">{c.staff_name}</td>
                    <td className="py-3 px-4 whitespace-nowrap">{c.shift_name}</td>
                    <td className="py-3 px-4 font-mono whitespace-nowrap">৳{Number(c.expected_total).toLocaleString()}</td>
                    <td className="py-3 px-4 font-mono whitespace-nowrap">৳{Number(c.declared_total).toLocaleString()}</td>
                    <td
                      className={`py-3 px-4 font-mono font-bold whitespace-nowrap ${
                        Math.abs(c.variance_amount) < 1 ? "text-emerald-700" : "text-rose-600"
                      }`}
                    >
                      ৳{Number(c.variance_amount).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold border ${
                          c.status === "VERIFIED"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : c.status === "DISCREPANCY_FLAGGED"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">{c.created_at ? new Date(c.created_at).toLocaleString() : ""}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {c.status !== "VERIFIED" ? (
                        <button
                          onClick={() => verifyMutation.mutate(c.id)}
                          disabled={verifyMutation.isPending}
                          className="btn-brand-primary inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 text-white rounded-lg font-semibold disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Verify Handover
                        </button>
                      ) : (
                        <span className="text-emerald-600 font-semibold">Verified</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}