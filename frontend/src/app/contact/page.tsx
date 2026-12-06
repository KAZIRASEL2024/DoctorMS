"use client";

import React, { useState } from "react";
import Link from "next/link";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { useBranding } from "@/lib/branding-context";
import { apiClient } from "@/lib/api-client";
import {
  ChevronRight,
  Phone,
  Mail,
  MapPin,
  Clock,
  Info,
  Lightbulb,
  AlertTriangle,
  CreditCard,
  Send,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

type CategoryKey = "GENERAL_INQUIRY" | "SUGGESTION" | "COMPLAINT" | "BILLING_SUPPORT";

const CATEGORIES: { key: CategoryKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: "GENERAL_INQUIRY", label: "General Inquiry", icon: Info },
  { key: "SUGGESTION", label: "Suggestion / Feedback", icon: Lightbulb },
  { key: "COMPLAINT", label: "Complaint / Grievance", icon: AlertTriangle },
  { key: "BILLING_SUPPORT", label: "Billing Support", icon: CreditCard },
];

type Errors = Partial<Record<"fullName" | "phone" | "subject" | "message", string>>;

const PHONE_RE = /^01\d{9}$/;

export default function ContactPage() {
  const { settings } = useBranding();
  const s = settings as any;
  const hospitalName = s?.hospital_name || "Mir Health";
  const hotline = s?.emergency_hotline;
  const email = s?.contact_email || "info@mirhealth.com";
  const address = s?.address;

  const [category, setCategory] = useState<CategoryKey>("GENERAL_INQUIRY");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [department, setDepartment] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof Errors, boolean>>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);

  const validators: Record<keyof Errors, () => string> = {
    fullName: () => (fullName.replace(/\s/g, "").length < 2 ? "Full name must be at least 2 characters" : ""),
    phone: () => (PHONE_RE.test(phone.replace(/\s/g, "")) ? "" : "Phone must be exactly 11 digits and start with 01 (e.g., 01712345678)"),
    subject: () => (subject.trim().length < 3 ? "Subject must be at least 3 characters" : ""),
    message: () => (message.trim().length < 10 ? "Message must be at least 10 characters" : ""),
  };

  const runField = (f: keyof Errors) => validators[f]();
  const blur = (f: keyof Errors) => {
    setTouched((t) => ({ ...t, [f]: true }));
    setErrors((e) => ({ ...e, [f]: runField(f) }));
  };
  const change = (f: keyof Errors, apply: () => void) => {
    apply();
    if (touched[f]) setErrors((e) => ({ ...e, [f]: runField(f) }));
  };
  const err = (f: keyof Errors) => (errors[f] ? <p className="mt-1 text-xs text-rose-600 font-medium">{errors[f]}</p> : null);
  const inputCls = (f: keyof Errors) =>
    `w-full px-3 py-2 bg-slate-50 border rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 transition ${
      errors[f] ? "border-rose-400 focus:ring-rose-500 focus:bg-white" : "border-slate-200 focus:ring-emerald-500 focus:bg-white"
    }`;

  const validateAll = (): Errors => {
    const next: Errors = {};
    (Object.keys(validators) as (keyof Errors)[]).forEach((f) => {
      const m = runField(f);
      if (m) next[f] = m;
    });
    return next;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    const next = validateAll();
    setErrors(next);
    setTouched({ fullName: true, phone: true, subject: true, message: true });
    if (Object.keys(next).length > 0) return;

    setIsSubmitting(true);
    try {
      const res = await apiClient<{ ticket_code: string }>("/public/contact", {
        method: "POST",
        body: JSON.stringify({
          category,
          full_name: fullName,
          phone,
          email: emailInput || undefined,
          department_name: department || undefined,
          subject,
          message,
        }),
      });
      setTicket(res.ticket_code);
    } catch (e: any) {
      setServerError(e?.message || "Failed to submit. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <PublicNavbar settings={settings} />

      {/* Hero Banner */}
      <div className="bg-[var(--brand-primary)] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <nav className="text-xs text-white/80 flex items-center gap-1.5 mb-2">
            <Link href="/" className="hover:underline">Home</Link>
            <ChevronRight className="w-3 h-3" />
            <span className="text-white">Contact</span>
          </nav>
          <h1 className="text-3xl sm:text-4xl font-bold text-white">Contact Us, Feedback &amp; Grievance Desk</h1>
          <p className="text-sm text-white/85 mt-1 max-w-2xl">
            We value your voice. Send a general inquiry, suggestion, complaint, or billing support request and our team will respond promptly.
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Contact cards */}
          <aside className="lg:col-span-4 space-y-4">
            {[
              { icon: Phone, label: "24/7 Emergency ICU Hotline", value: hotline, href: hotline ? `tel:${hotline}` : undefined },
              { icon: Info, label: "Information & Appointment Desk", value: hotline, href: hotline ? `tel:${hotline}` : undefined },
              { icon: Mail, label: "Official Email", value: email, href: `mailto:${email}` },
              { icon: MapPin, label: "Hospital Address", value: address },
              { icon: Clock, label: "Visiting Hours", value: "Sat – Thu · 09:00 AM – 09:00 PM" },
            ].map((c) => (
              <div key={c.label} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center shrink-0">
                  <c.icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">{c.label}</div>
                  {c.href ? (
                    <a href={c.href} className="text-sm font-semibold text-slate-900 dark:text-white hover:text-[var(--brand-primary)] break-words">
                      {c.value || "—"}
                    </a>
                  ) : (
                    <div className="text-sm font-semibold text-slate-900 dark:text-white break-words">{c.value || "—"}</div>
                  )}
                </div>
              </div>
            ))}
          </aside>

          {/* Right: Form / confirmation */}
          <section className="lg:col-span-8">
            {ticket ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200 dark:border-emerald-800 shadow-sm p-8 text-center">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <h2 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Thank you for reaching out</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                  Your {CATEGORIES.find((c) => c.key === category)?.label.toLowerCase()} has been submitted. Our team will review it shortly.
                </p>
                <div className="mt-5 inline-block px-5 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="text-[10px] uppercase tracking-wide text-slate-500">Ticket Reference ID</div>
                  <div className="text-lg font-black text-slate-900 dark:text-white font-mono">{ticket}</div>
                </div>
                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => {
                      setTicket(null);
                      setFullName(""); setPhone(""); setEmailInput(""); setDepartment("");
                      setSubject(""); setMessage(""); setErrors({}); setTouched({});
                    }}
                    className="px-5 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl text-xs hover:brightness-110 transition"
                  >
                    Submit Another
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={submit} noValidate className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-5">
                {/* Category tabs */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">Category</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setCategory(c.key)}
                        className={`flex flex-col items-center gap-1 px-2 py-3 rounded-xl border text-[11px] font-semibold transition ${
                          category === c.key
                            ? "bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[var(--brand-primary)]"
                        }`}
                      >
                        <c.icon className="w-4 h-4" />
                        <span className="text-center leading-tight">{c.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {serverError && (
                  <div className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" /> {serverError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Full Name *</label>
                    <input value={fullName} onChange={(e) => change("fullName", () => setFullName(e.target.value))} onBlur={() => blur("fullName")} className={inputCls("fullName")} />
                    {err("fullName")}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Phone *</label>
                    <input type="tel" value={phone} onChange={(e) => change("phone", () => setPhone(e.target.value))} onBlur={() => blur("phone")} placeholder="01712345678" className={inputCls("phone")} />
                    {err("phone")}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Email (optional)</label>
                    <input type="email" value={emailInput} onChange={(e) => setEmailInput(e.target.value)} className={inputCls("fullName")} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Department (optional)</label>
                    <input value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="e.g. Cardiology / Accounts" className={inputCls("fullName")} />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Subject *</label>
                  <input value={subject} onChange={(e) => change("subject", () => setSubject(e.target.value))} onBlur={() => blur("subject")} className={inputCls("subject")} />
                  {err("subject")}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Message *</label>
                  <textarea rows={5} value={message} onChange={(e) => change("message", () => setMessage(e.target.value))} onBlur={() => blur("message")} className={inputCls("message")} />
                  {err("message")}
                </div>

                <div className="flex justify-end">
                  <button type="submit" disabled={isSubmitting} className="px-5 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl text-sm flex items-center gap-1.5 hover:brightness-110 transition disabled:opacity-50">
                    <Send className="w-4 h-4" /> {isSubmitting ? "Submitting..." : "Submit"}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}