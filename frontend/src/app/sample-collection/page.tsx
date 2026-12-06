"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { useBranding } from "@/lib/branding-context";
import { apiClient } from "@/lib/api-client";
import {
  ChevronRight,
  TestTube,
  MapPin,
  Calendar,
  Clock,
  Phone,
  Send,
  CheckCircle2,
  AlertCircle,
  Info,
  Search,
  X,
  Receipt,
} from "lucide-react";

type Errors = Partial<Record<"patientName" | "mobile" | "address" | "city" | "branch" | "pickupDate" | "pickupTime" | "tests", string>>;

const PHONE_RE = /^01\d{9}$/;
const HOME_COLLECTION_FEE = 200;
const BRANCHES = [
  "Main Branch - Mir Health",
  "Dhanmondi Branch - Mir Health",
  "Uttara Branch - Mir Health",
  "Gulshan Branch - Mir Health",
];
const TIME_SLOTS = [
  "08:00 AM - 10:00 AM",
  "10:00 AM - 12:00 PM",
  "12:00 PM - 02:00 PM",
  "02:00 PM - 04:00 PM",
  "04:00 PM - 06:00 PM",
  "06:00 PM - 08:00 PM",
];

type LabTest = { id: string; name: string; code: string; price: number; category?: string; sample_type?: string };
type SelectedTest = { test_id: string; name: string; price: number };

export default function SampleCollectionPage() {
  const { settings } = useBranding();
  const s = settings as any;
  const hotline = s?.emergency_hotline;

  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);

  const [patientName, setPatientName] = useState("");
  const [mobile, setMobile] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [branch, setBranch] = useState(BRANCHES[0]);
  const [pickupDate, setPickupDate] = useState("");
  const [pickupTime, setPickupTime] = useState("");
  const [customTests, setCustomTests] = useState("");
  const [notes, setNotes] = useState("");

  const [tests, setTests] = useState<LabTest[]>([]);
  const [testsLoading, setTestsLoading] = useState(true);
  const [testSearch, setTestSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof Errors, boolean>>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ request_code: string; pickup_date: string; pickup_time: string; estimated_total: number } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient<any[]>("/public/lab-tests?limit=500");
        if (!active) return;
        const mapped: LabTest[] = (res || []).map((t) => ({
          id: t.id,
          name: t.test_name,
          code: t.test_code || "",
          price: Number(t.price_bdt) || 0,
          category: t.category,
          sample_type: t.sample_type,
        }));
        setTests(mapped);
      } catch {
        if (active) setTests([]);
      } finally {
        if (active) setTestsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const selectedTests: SelectedTest[] = useMemo(
    () =>
      selectedIds
        .map((id) => tests.find((t) => t.id === id))
        .filter((t): t is LabTest => Boolean(t))
        .map((t) => ({ test_id: t.id, name: t.name, price: t.price })),
    [selectedIds, tests]
  );

  const labsTotal = useMemo(() => selectedTests.reduce((sum, t) => sum + t.price, 0), [selectedTests]);
  const grandTotal = labsTotal + (selectedTests.length > 0 ? HOME_COLLECTION_FEE : 0);

  const filteredTests = useMemo(() => {
    const q = testSearch.trim().toLowerCase();
    if (!q) return tests;
    return tests.filter(
      (t) => t.name.toLowerCase().includes(q) || t.code.toLowerCase().includes(q) || (t.category || "").toLowerCase().includes(q)
    );
  }, [tests, testSearch]);

  const toggleTest = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const validators: Record<keyof Errors, () => string> = {
    patientName: () => (patientName.replace(/\s/g, "").length < 2 ? "Name must be at least 2 characters" : ""),
    mobile: () => (PHONE_RE.test(mobile.replace(/\s/g, "")) ? "" : "Mobile must be exactly 11 digits starting with 01 (e.g., 01712345678)"),
    address: () => (address.trim() ? "" : "Address is required"),
    city: () => (city.trim() ? "" : "City is required"),
    branch: () => (branch.trim() ? "" : "Branch is required"),
    pickupDate: () => (!pickupDate ? "Pickup date is required" : pickupDate < todayStr ? "Pickup date cannot be in the past" : ""),
    pickupTime: () => (pickupTime.trim() ? "" : "Pickup time is required"),
    tests: () => (selectedIds.length === 0 && !customTests.trim() ? "Select at least one test or type a custom test name" : ""),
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
    setTouched({ patientName: true, mobile: true, address: true, city: true, branch: true, pickupDate: true, pickupTime: true, tests: true });
    if (Object.keys(next).length > 0) return;

    setIsSubmitting(true);
    try {
      const res = await apiClient<{ request_code: string; pickup_date: string; pickup_time: string; estimated_total: number }>(
        "/public/sample-collection",
        {
          method: "POST",
          body: JSON.stringify({
            patient_name: patientName,
            mobile,
            address,
            city,
            branch,
            pickup_date: pickupDate,
            pickup_time: pickupTime,
            selected_tests: selectedTests.length > 0 ? selectedTests : undefined,
            requested_tests: customTests || undefined,
            notes: notes || undefined,
          }),
        }
      );
      setConfirmation(res);
    } catch (e: any) {
      setServerError(e?.message || "Failed to submit. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setConfirmation(null);
    setPatientName(""); setMobile(""); setAddress(""); setCity("");
    setBranch(BRANCHES[0]); setPickupDate(""); setPickupTime("");
    setCustomTests(""); setNotes(""); setSelectedIds([]); setTestSearch("");
    setErrors({}); setTouched({});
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
            <span className="text-white">Sample Collection</span>
          </nav>
          <h1 className="text-3xl sm:text-4xl font-bold text-white flex items-center gap-2">
            <TestTube className="w-8 h-8 text-white" /> Sample Collection Form
          </h1>
          <p className="text-sm text-white/90 mt-1 max-w-2xl">
            Book a certified phlebotomist to collect your lab sample at home — pick your tests, see the price instantly, and we deliver accurate diagnostics to your doorstep.
          </p>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        {/* Bangla notice */}
        <div className="mb-5 flex items-start gap-2.5 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-sm">
          <Info className="w-5 h-5 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            আপনার বাসায় গিয়ে নমুনা সংগ্রহ, অনলাইন রিপোর্ট বা রিপোর্টের হোম ডেলিভারি চার্জ সম্পর্কে জানতে নিচের ফর্মটি পূরণ করুন।
          </p>
        </div>

        {confirmation ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200 dark:border-emerald-800 shadow-sm p-8 text-center">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Sample collection booked</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">Our team will confirm your slot shortly.</p>
            <div className="mt-5 inline-block px-5 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <div className="text-[10px] uppercase tracking-wide text-slate-500">Request Reference ID</div>
              <div className="text-lg font-black text-slate-900 dark:text-white font-mono">{confirmation.request_code}</div>
            </div>
            <div className="mt-4 text-sm text-slate-600 dark:text-slate-300 space-y-1">
              <div className="flex items-center justify-center gap-1.5"><Calendar className="w-4 h-4 text-[var(--brand-primary)]" /> {confirmation.pickup_date}</div>
              <div className="flex items-center justify-center gap-1.5"><Clock className="w-4 h-4 text-[var(--brand-primary)]" /> {confirmation.pickup_time}</div>
              {confirmation.estimated_total > 0 && (
                <div className="flex items-center justify-center gap-1.5"><Receipt className="w-4 h-4 text-[var(--brand-primary)]" /> Estimated Total: <span className="font-bold">৳ {confirmation.estimated_total.toLocaleString()}</span></div>
              )}
              {hotline && (
                <div className="flex items-center justify-center gap-1.5 pt-1">
                  <Phone className="w-4 h-4 text-[var(--brand-primary)]" />
                  Need help? <a href={`tel:${hotline}`} className="font-semibold text-[var(--brand-primary)]">{hotline}</a>
                </div>
              )}
            </div>
            <div className="mt-6">
              <button type="button" onClick={resetForm} className="px-5 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl text-xs hover:brightness-110 transition">
                Book Another Collection
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-5">
            {serverError && (
              <div className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4" /> {serverError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Name *</label>
                <input value={patientName} onChange={(e) => change("patientName", () => setPatientName(e.target.value))} onBlur={() => blur("patientName")} className={inputCls("patientName")} />
                {err("patientName")}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Mobile *</label>
                <input type="tel" value={mobile} onChange={(e) => change("mobile", () => setMobile(e.target.value))} onBlur={() => blur("mobile")} placeholder="01712345678" className={inputCls("mobile")} />
                {err("mobile")}
              </div>
            </div>

            {/* Your Location divider */}
            <div className="flex items-center gap-2 pt-2">
              <MapPin className="w-4 h-4 text-[var(--brand-primary)]" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wide">Your Location</h3>
              <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Address *</label>
                <input value={address} onChange={(e) => change("address", () => setAddress(e.target.value))} onBlur={() => blur("address")} placeholder="House / Road / Area" className={inputCls("address")} />
                {err("address")}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">City *</label>
                <input value={city} onChange={(e) => change("city", () => setCity(e.target.value))} onBlur={() => blur("city")} placeholder="e.g. Dhaka" className={inputCls("city")} />
                {err("city")}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Branch *</label>
                <select value={branch} onChange={(e) => change("branch", () => setBranch(e.target.value))} onBlur={() => blur("branch")} className={inputCls("branch")}>
                  {BRANCHES.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
                {err("branch")}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Pickup Date *</label>
                <input type="date" min={todayStr} value={pickupDate} onChange={(e) => change("pickupDate", () => setPickupDate(e.target.value))} onBlur={() => blur("pickupDate")} className={inputCls("pickupDate")} />
                {err("pickupDate")}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Pickup Time *</label>
                <select value={pickupTime} onChange={(e) => change("pickupTime", () => setPickupTime(e.target.value))} onBlur={() => blur("pickupTime")} className={inputCls("pickupTime")}>
                  <option value="">Select slot</option>
                  {TIME_SLOTS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                {err("pickupTime")}
              </div>
            </div>

            {/* Test Picker divider */}
            <div className="flex items-center gap-2 pt-2">
              <TestTube className="w-4 h-4 text-[var(--brand-primary)]" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wide">Select Lab Tests / Samples *</h3>
              <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
            </div>

            {/* Search */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={testSearch} onChange={(e) => setTestSearch(e.target.value)} placeholder="Search tests by name, code or category..." className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white" />
            </div>

            {/* Selected chips */}
            {selectedTests.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedTests.map((t) => (
                  <span key={t.test_id} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-xs font-medium">
                    {t.name} · ৳{t.price}
                    <button type="button" onClick={() => toggleTest(t.test_id)} className="hover:text-rose-600"><X className="w-3 h-3" /></button>
                  </span>
                ))}
              </div>
            )}

            {/* Test list */}
            <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
              {testsLoading ? (
                <div className="p-4 text-center text-xs text-slate-500">Loading tests…</div>
              ) : filteredTests.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">No tests found. You can type a custom test below.</div>
              ) : (
                filteredTests.map((t) => {
                  const checked = selectedIds.includes(t.id);
                  return (
                    <label key={t.id} className={`flex items-center justify-between gap-3 px-3 py-2 cursor-pointer text-sm ${checked ? "bg-emerald-50 dark:bg-emerald-950/30" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"}`}>
                      <span className="flex items-center gap-2.5 min-w-0">
                        <input type="checkbox" checked={checked} onChange={() => change("tests", () => toggleTest(t.id))} className="w-4 h-4 rounded accent-emerald-600" />
                        <span className="min-w-0">
                          <span className="block truncate text-slate-800 dark:text-slate-200">{t.name}</span>
                          {t.code && <span className="block text-[10px] text-slate-400 font-mono">{t.code}</span>}
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold text-[var(--brand-primary)]">৳{t.price}</span>
                    </label>
                  );
                })
              )}
            </div>
            {err("tests")}

            {/* Custom tests */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Other / Custom Test Names (optional)</label>
              <input value={customTests} onChange={(e) => change("tests", () => setCustomTests(e.target.value))} placeholder="e.g. Vitamin D, custom panel — not listed above" className={inputCls("tests")} />
            </div>

            {/* Price breakdown */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4">
              <div className="flex items-center gap-2 mb-2">
                <Receipt className="w-4 h-4 text-[var(--brand-primary)]" />
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Sample-Wise Price Breakdown</h4>
              </div>
              {selectedTests.length === 0 ? (
                <p className="text-xs text-slate-500">Select tests to see the itemized price.</p>
              ) : (
                <div className="space-y-1.5 text-sm">
                  {selectedTests.map((t) => (
                    <div key={t.test_id} className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                      <span className="truncate pr-3">{t.name}</span>
                      <span className="font-medium shrink-0">৳ {t.price.toLocaleString()}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between text-slate-700 dark:text-slate-300 pt-1.5 mt-1.5 border-t border-slate-200 dark:border-slate-700">
                    <span>Home Collection Charge</span>
                    <span className="font-medium">৳ {HOME_COLLECTION_FEE.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between pt-2 mt-1 border-t border-slate-200 dark:border-slate-700">
                    <span className="font-bold text-slate-900 dark:text-white">Estimated Total</span>
                    <span className="font-black text-[var(--brand-primary)]">৳ {grandTotal.toLocaleString()} BDT</span>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Additional Notes (optional)</label>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Landmark, preferred contact time, etc." className={inputCls("address")} />
            </div>

            <button type="submit" disabled={isSubmitting} className="w-full px-5 py-3.5 bg-emerald-600 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 hover:brightness-110 transition disabled:opacity-50">
              <Send className="w-4 h-4" /> {isSubmitting ? "Submitting..." : "SUBMIT REQUEST / BOOK SAMPLE COLLECTION"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}