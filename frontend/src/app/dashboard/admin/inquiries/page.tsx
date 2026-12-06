"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { BackButton } from "@/components/ui/back-button";
import {
  Inbox,
  Search,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Lightbulb,
  Info,
  CreditCard,
  Mail,
  Phone,
} from "lucide-react";

interface Inquiry {
  id: string;
  ticket_code: string;
  category: string;
  full_name: string;
  phone: string;
  email?: string | null;
  department_name?: string | null;
  subject: string;
  message: string;
  status: string;
  admin_notes?: string | null;
  created_at?: string | null;
}

const CATEGORY_META: Record<string, { label: string; icon: React.ComponentType<{ className?: string }>; color: string }> = {
  GENERAL_INQUIRY: { label: "Inquiry", icon: Info, color: "bg-sky-50 text-sky-700 border-sky-200" },
  SUGGESTION: { label: "Suggestion", icon: Lightbulb, color: "bg-amber-50 text-amber-700 border-amber-200" },
  COMPLAINT: { label: "Complaint", icon: AlertTriangle, color: "bg-rose-50 text-rose-700 border-rose-200" },
  BILLING_SUPPORT: { label: "Billing", icon: CreditCard, color: "bg-violet-50 text-violet-700 border-violet-200" },
};

const STATUS_META: Record<string, string> = {
  NEW: "bg-sky-50 text-sky-700 border-sky-200",
  IN_REVIEW: "bg-amber-50 text-amber-700 border-amber-200",
  RESOLVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export default function AdminInquiriesPage() {
  const qc = useQueryClient();
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");

  const { data: items = [], isLoading, refetch, isFetching } = useQuery<Inquiry[]>({
    queryKey: ["admin-contact-inquiries", category, status],
    queryFn: () => {
      const params: Record<string, string> = {};
      if (category) params.category = category;
      if (status) params.status = status;
      return apiClient<Inquiry[]>(`/admin/contact-inquiries?${new URLSearchParams(params).toString()}`);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) =>
      apiClient<Inquiry>(`/admin/contact-inquiries/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-contact-inquiries"] });
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.full_name.toLowerCase().includes(q) ||
        i.phone.includes(q) ||
        i.ticket_code.toLowerCase().includes(q) ||
        i.subject.toLowerCase().includes(q)
    );
  }, [items, search]);

  const counts = useMemo(() => {
    return {
      all: items.length,
      new: items.filter((i) => i.status === "NEW").length,
      complaint: items.filter((i) => i.category === "COMPLAINT").length,
      suggestion: items.filter((i) => i.category === "SUGGESTION").length,
    };
  }, [items]);

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BackButton fallbackHref="/dashboard/admin" />
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
              <Inbox className="w-6 h-6 text-emerald-600" /> Inquiries &amp; Complaints
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">Patient feedback, suggestions, and grievance tickets.</p>
          </div>
        </div>
        <button
          onClick={() => refetch()}
          className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-200 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {/* KPI pills */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Total", value: counts.all },
          { label: "New", value: counts.new },
          { label: "Complaints", value: counts.complaint },
          { label: "Suggestions", value: counts.suggestion },
        ].map((k) => (
          <div key={k.label} className="bg-white rounded-xl border border-slate-200 shadow-xs p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{k.label}</div>
            <div className="text-xl font-black text-slate-900">{k.value}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-3 flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, ticket, subject..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm">
          <option value="">All Categories</option>
          <option value="COMPLAINT">Complaint</option>
          <option value="SUGGESTION">Suggestion</option>
          <option value="GENERAL_INQUIRY">General Inquiry</option>
          <option value="BILLING_SUPPORT">Billing Support</option>
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm">
          <option value="">All Statuses</option>
          <option value="NEW">New</option>
          <option value="IN_REVIEW">In Review</option>
          <option value="RESOLVED">Resolved</option>
        </select>
      </div>

      {/* List */}
      {isLoading ? (
        <div className="flex items-center justify-center p-12 text-slate-500">
          <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mr-3" />
          <span>Loading inquiries...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-12 text-center text-slate-400 text-sm">
          No inquiries match the current filters.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((i) => {
            const cm = CATEGORY_META[i.category] || CATEGORY_META.GENERAL_INQUIRY;
            return (
              <div key={i.id} className="bg-white rounded-xl border border-slate-200 shadow-xs p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${cm.color} inline-flex items-center gap-1`}>
                        <cm.icon className="w-3 h-3" /> {cm.label}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${STATUS_META[i.status] || ""}`}>{i.status}</span>
                      <span className="text-[11px] font-mono text-slate-400">{i.ticket_code}</span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-bold text-slate-900">{i.subject}</h3>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {i.full_name} · <span className="inline-flex items-center gap-1"><Phone className="w-3 h-3" />{i.phone}</span>
                      {i.email ? <span className="inline-flex items-center gap-1 ml-2"><Mail className="w-3 h-3" />{i.email}</span> : null}
                    </div>
                    {i.department_name && <div className="text-[11px] text-slate-400 mt-0.5">Dept: {i.department_name}</div>}
                  </div>
                  <div className="text-[11px] text-slate-400 whitespace-nowrap">
                    {i.created_at ? new Date(i.created_at).toLocaleString() : ""}
                  </div>
                </div>

                <p className="mt-2 text-sm text-slate-600 whitespace-pre-wrap">{i.message}</p>

                {i.admin_notes && (
                  <div className="mt-2 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-2">
                    <strong>Admin notes:</strong> {i.admin_notes}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  {i.status === "NEW" && (
                    <button
                      onClick={() => updateMutation.mutate({ id: i.id, payload: { status: "IN_REVIEW" } })}
                      disabled={updateMutation.isPending}
                      className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-xs font-semibold flex items-center gap-1 disabled:opacity-50"
                    >
                      <Clock className="w-3.5 h-3.5" /> Mark In Review
                    </button>
                  )}
                  {i.status !== "RESOLVED" && (
                    <button
                      onClick={() => updateMutation.mutate({ id: i.id, payload: { status: "RESOLVED" } })}
                      disabled={updateMutation.isPending}
                      className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold flex items-center gap-1 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Mark Resolved
                    </button>
                  )}
                  {i.status === "RESOLVED" && (
                    <span className="px-3 py-1.5 text-xs font-semibold text-emerald-600 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Resolved
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}