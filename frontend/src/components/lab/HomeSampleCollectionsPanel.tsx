"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useBranding } from "@/lib/branding-context";
import {
  ClipboardList,
  MessageCircle,
  Copy,
  Check,
  Pencil,
  Plus,
  Trash2,
  Save,
  X,
  UserCheck,
  RefreshCw,
  AlertCircle,
} from "lucide-react";

interface SelectedTest {
  test_id: string;
  name: string;
  price: number;
}

interface SampleRow {
  id: string;
  request_code: string;
  patient_name: string;
  mobile: string;
  address: string;
  city: string;
  branch: string;
  pickup_date: string;
  pickup_time: string;
  requested_tests?: string | null;
  selected_tests: SelectedTest[];
  home_collection_fee: number;
  estimated_total: number;
  assigned_to?: string | null;
  notes?: string | null;
  status: string;
  whatsapp_sent_at?: string | null;
  created_at?: string | null;
}

const STATUS_FLOW = ["PENDING", "CONFIRMED", "COLLECTED", "COMPLETED"];

function statusBadgeCls(status: string): string {
  switch (status) {
    case "CONFIRMED":
      return "bg-sky-50 text-sky-700 border-sky-200";
    case "COLLECTED":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "COMPLETED":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "CANCELLED":
      return "bg-slate-100 text-slate-500 border-slate-200";
    default:
      return "bg-amber-50 text-amber-700 border-amber-200";
  }
}

function buildWhatsAppMessage(row: SampleRow, clinicName: string, hotline?: string): string {
  const lines: string[] = [];
  lines.push(`*${clinicName}* — Home Sample Collection`);
  lines.push(`Request ID: ${row.request_code}`);
  lines.push(`Patient: ${row.patient_name}`);
  lines.push(`Pickup: ${row.pickup_date} at ${row.pickup_time}`);
  lines.push(`Address: ${row.address}, ${row.city}`);
  lines.push("");
  lines.push("*Test & Price Breakdown / পরীক্ষা তালিকা:*");
  if (row.selected_tests && row.selected_tests.length > 0) {
    row.selected_tests.forEach((t) => lines.push(`• ${t.name} — ৳${Number(t.price).toLocaleString()}`));
  } else if (row.requested_tests) {
    lines.push(`• ${row.requested_tests}`);
  }
  lines.push(`Home Collection Charge: ৳${Number(row.home_collection_fee || 0).toLocaleString()}`);
  lines.push(`*Total Payable: ৳${Number(row.estimated_total || 0).toLocaleString()} BDT*`);
  lines.push("");
  if (hotline) lines.push(`Hotline: ${hotline}`);
  lines.push("Thank you for choosing " + clinicName + ".");
  return lines.join("\n");
}

export default function HomeSampleCollectionsPanel() {
  const queryClient = useQueryClient();
  const { settings } = useBranding();
  const s = settings as any;
  const clinicName = s?.hospital_name || "Mir Health";
  const hotline: string | undefined = s?.emergency_hotline;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTests, setEditTests] = useState<SelectedTest[]>([]);
  const [editAssigned, setEditAssigned] = useState<string>("");
  const [editStatus, setEditStatus] = useState<string>("CONFIRMED");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: rows = [], isLoading } = useQuery<SampleRow[]>({
    queryKey: ["home-sample-collections"],
    queryFn: () => apiClient<SampleRow[]>("/lab/sample-collections"),
    refetchInterval: 30000,
  });

  const pendingCount = useMemo(() => rows.filter((r) => r.status === "PENDING").length, [rows]);

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) =>
      apiClient<SampleRow>(`/lab/sample-collections/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
    onSuccess: () => {
      setError(null);
      queryClient.invalidateQueries({ queryKey: ["home-sample-collections"] });
    },
    onError: (err: any) => setError(err?.message || "Failed to update request."),
  });

  const openEditor = (row: SampleRow) => {
    setEditingId(row.id);
    setEditTests(row.selected_tests && row.selected_tests.length > 0 ? row.selected_tests.map((t) => ({ ...t })) : []);
    setEditAssigned(row.assigned_to || "");
    setEditStatus(row.status === "PENDING" ? "CONFIRMED" : row.status);
    setError(null);
  };

  const closeEditor = () => {
    setEditingId(null);
    setEditTests([]);
    setEditAssigned("");
  };

  const addEditTest = () => setEditTests((prev) => [...prev, { test_id: `manual-${Date.now()}-${prev.length}`, name: "", price: 0 }]);
  const removeEditTest = (idx: number) => setEditTests((prev) => prev.filter((_, i) => i !== idx));
  const updateEditTest = (idx: number, patch: Partial<SelectedTest>) =>
    setEditTests((prev) => prev.map((t, i) => (i === idx ? { ...t, ...patch } : t)));

  const saveEditor = (row: SampleRow) => {
    const cleaned = editTests
      .filter((t) => t.name.trim())
      .map((t) => ({ test_id: t.test_id || `manual-${Date.now()}`, name: t.name.trim(), price: Number(t.price) || 0 }));
    updateMutation.mutate({
      id: row.id,
      payload: {
        selected_tests: cleaned,
        assigned_to: editAssigned,
        status: editStatus,
      },
    });
    closeEditor();
  };

  const setStatus = (row: SampleRow, status: string) => {
    updateMutation.mutate({ id: row.id, payload: { status } });
  };

  const confirmAndSendWhatsApp = (row: SampleRow) => {
    const msg = buildWhatsAppMessage(row, clinicName, hotline);
    const url = `https://wa.me/88${row.mobile}?text=${encodeURIComponent(msg)}`;
    // 1) Mark CONFIRMED + record whatsapp_sent_at (server sets timestamp on CONFIRMED).
    updateMutation.mutate({ id: row.id, payload: { status: "CONFIRMED" } });
    // 2) Open WhatsApp with the itemized price breakdown.
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const copyMessage = async (row: SampleRow) => {
    const msg = buildWhatsAppMessage(row, clinicName, hotline);
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(row.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError("Copy failed — please copy manually.");
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              Home Sample Collection
              {pendingCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-amber-500 text-white text-[10px] font-black">
                  {pendingCount}
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Incoming home collection bookings — confirm and send the price quote on WhatsApp.
            </p>
          </div>
        </div>
        <button
          onClick={() => queryClient.invalidateQueries({ queryKey: ["home-sample-collections"] })}
          className="self-start md:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {error && (
        <div className="mx-5 mt-3 px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      {isLoading ? (
        <div className="p-8 text-center text-xs text-slate-400">Loading home sample requests…</div>
      ) : rows.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-400">No home sample collection requests yet.</div>
      ) : (
        <div className="divide-y divide-slate-100">
          {rows.map((row) => (
            <div key={row.id} className="p-5">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[var(--brand-primary)]">{row.request_code}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadgeCls(row.status)}`}>{row.status}</span>
                    {row.whatsapp_sent_at && (
                      <span className="text-[10px] text-emerald-600 font-semibold inline-flex items-center gap-1">
                        <Check className="w-3 h-3" /> WhatsApp sent
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900">{row.patient_name}</div>
                  <div className="text-xs text-slate-500">
                    {row.mobile} · {row.pickup_date} at {row.pickup_time}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {row.address}, {row.city} · {row.branch}
                  </div>

                  {/* Tests */}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {row.selected_tests && row.selected_tests.length > 0 ? (
                      row.selected_tests.map((t) => (
                        <span key={t.test_id} className="inline-flex items-center px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-medium">
                          {t.name} · ৳{Number(t.price).toLocaleString()}
                        </span>
                      ))
                    ) : row.requested_tests ? (
                      <span className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg">
                        Notes: {row.requested_tests}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">No tests specified</span>
                    )}
                  </div>
                  {row.assigned_to && (
                    <div className="mt-1.5 text-[11px] text-slate-500 inline-flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-600" /> Collector: {row.assigned_to}
                    </div>
                  )}
                  {row.notes && <div className="mt-1 text-[11px] text-slate-400 italic">{row.notes}</div>}
                </div>

                <div className="flex flex-col items-stretch lg:items-end gap-2 shrink-0">
                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wide text-slate-400">Total Payable</div>
                    <div className="text-lg font-black text-slate-900">৳ {Number(row.estimated_total || 0).toLocaleString()}</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 lg:justify-end">
                    {STATUS_FLOW.filter((st) => st !== row.status).map((st) => (
                      <button
                        key={st}
                        onClick={() => setStatus(row, st)}
                        disabled={updateMutation.isPending}
                        className="px-2 py-1 rounded-lg border border-slate-200 text-[10px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                      >
                        → {st}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5 lg:justify-end">
                    <button
                      onClick={() => openEditor(row)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit Tests / Assign
                    </button>
                    <button
                      onClick={() => copyMessage(row)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      {copiedId === row.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedId === row.id ? "Copied" : "Copy Message"}
                    </button>
                    <button
                      onClick={() => confirmAndSendWhatsApp(row)}
                      disabled={updateMutation.isPending}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:brightness-110 disabled:opacity-50"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> Confirm &amp; Send WhatsApp
                    </button>
                  </div>
                </div>
              </div>

              {/* Inline editor */}
              {editingId === row.id && (
                <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">Edit Sample-wise Tests &amp; Assignment</h4>
                    <button onClick={closeEditor} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
                  </div>
                  <div className="space-y-2">
                    {editTests.map((t, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          value={t.name}
                          onChange={(e) => updateEditTest(idx, { name: e.target.value })}
                          placeholder="Test name"
                          className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                        />
                        <input
                          type="number"
                          value={t.price}
                          onChange={(e) => updateEditTest(idx, { price: Number(e.target.value) })}
                          placeholder="Price"
                          className="w-24 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono"
                        />
                        <button onClick={() => removeEditTest(idx)} className="text-rose-500 hover:text-rose-700"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    ))}
                    <button onClick={addEditTest} className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline">
                      <Plus className="w-3.5 h-3.5" /> Add test
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Assign Collector / Phlebotomist</label>
                      <input value={editAssigned} onChange={(e) => setEditAssigned(e.target.value)} placeholder="e.g. Rahim (Lab)" className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs" />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Status</label>
                      <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs">
                        {STATUS_FLOW.map((st) => <option key={st} value={st}>{st}</option>)}
                        <option value="CANCELLED">CANCELLED</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button onClick={closeEditor} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600">Cancel</button>
                    <button onClick={() => saveEditor(row)} disabled={updateMutation.isPending} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold disabled:opacity-50">
                      <Save className="w-3.5 h-3.5" /> Save
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}