"use client";

import React from "react";
import Link from "next/link";
import { healthTips } from "@/data/healthTips";
import { resolveImageUrl } from "@/lib/utils";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { useBranding } from "@/lib/branding-context";
import {
  Stethoscope,
  ArrowRight,
  Calendar,
  BookOpen,
  ArrowLeft,
} from "lucide-react";

export default function HealthTipsIndexPage() {
  const { settings, isLoading } = useBranding();
  const [logoError, setLogoError] = React.useState(false);

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col selection:bg-emerald-500 selection:text-white">
      {/* Top Emergency & Info Bar */}
      <div className="bg-brand-primary text-white text-[13px] font-medium py-2 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 text-rose-300 font-semibold">
              <span className="w-2 h-2 rounded-full bg-rose-400 animate-ping" />
              24/7 Emergency ICU Hotline:
            </span>
            <a
              href={`tel:${settings?.emergency_hotline || "+880 1711-001122"}`}
              className="font-mono font-bold hover:text-rose-200 transition"
            >
              {settings?.emergency_hotline || "+880 1711-001122"}
            </a>
          </div>

          <div className="flex items-center gap-6 text-slate-200">
            <span className="flex items-center gap-1.5 hidden md:flex">
              <Stethoscope className="w-3.5 h-3.5 text-emerald-300" />
              {settings?.address || "100 Medical Plaza, Suite 400, Dhaka"}
            </span>
            <span className="flex items-center gap-1.5 hidden lg:flex">
              <Stethoscope className="w-3.5 h-3.5 text-emerald-300" />
              {settings?.contact_email || "info@mirhealth.com"}
            </span>
          </div>
        </div>
      </div>

      {/* Main Public Navbar */}
      <PublicNavbar settings={settings} />

      {/* Page Header */}
      <section className="relative bg-brand-primary text-white py-16 sm:py-20 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-primary via-brand-primary-hover to-brand-primary-hover" />
        <div className="absolute inset-0 bg-[url('data:image/svg+xml,%3Csvg width%3D%2260%22 height%3D%2260%22 viewBox%3D%220 0 60 60%22 xmlns%3D%22http%3A//www.w3.org/2000/svg%22%3E%3Cg fill%3D%22none%22 fill-rule%3D%22evenodd%22%3E%3Cg fill%3D%22%23ffffff%22 fill-opacity%3D%220.03%22%3E%3Cpath d%3D%22M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 36v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z%22/%3E%3C/g%3E%3C/g%3E%3C/svg%3E')] opacity-50" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-white/80 hover:text-white text-sm font-medium mb-6 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </Link>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight mb-4">
            Shasthoshongi
          </h1>
          <p className="text-lg sm:text-xl text-white/90 max-w-3xl leading-relaxed">
            Expert clinical insights from our specialist consultants. Evidence-based guidance for prevention,
            early detection, and lifelong wellness.
          </p>
        </div>
      </section>

      {/* Health Tips Grid */}
      <section className="py-14 sm:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {healthTips.map((tip) => (
              <Link
                key={tip.slug}
                href={`/health-tips/${tip.slug}`}
                className="group bg-white rounded-xl border border-slate-200/80 overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
              >
                {/* Top Visual Banner */}
                <div className="relative h-52 bg-gradient-to-r from-sky-100 via-slate-100 to-blue-50 overflow-hidden flex items-end justify-between px-4 pt-4">
                  <span className="absolute top-3 right-3 text-xs font-semibold uppercase tracking-wider text-slate-500/80 bg-white/90 px-2 py-1 rounded">
                    Mir Health
                  </span>
                  <div className="flex items-end justify-between w-full gap-4">
                    <img
                      src={tip.image}
                      alt={tip.author.name}
                      className="h-44 w-36 object-cover object-top rounded-t-lg"
                      onError={(e) => {
                        e.currentTarget.src = "/images/medical-team.jpg";
                      }}
                    />
                    <div className="bg-brand-primary/95 text-white p-3.5 rounded-lg shadow-md max-w-[56%] mb-5">
                      <p className="font-bold text-base leading-snug">{tip.author.name}</p>
                      <p className="text-xs font-medium text-slate-200 mt-0.5">{tip.author.qualifications}</p>
                      <p className="text-xs font-semibold text-sky-200 mt-1">{tip.author.role}</p>
                    </div>
                  </div>
                </div>

                {/* Bottom White Content Area */}
                <div className="p-5 bg-white border-t border-slate-100">
                  <span className="inline-block border border-slate-200 rounded px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-3">
                    {tip.date}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-brand-primary transition-colors">
                    {tip.title}
                  </h3>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-sm font-semibold text-sky-600 group-hover:text-brand-primary group-hover:underline">
                      Read More
                    </span>
                    <BookOpen className="w-5 h-5 text-slate-400 group-hover:text-brand-primary transition-colors" />
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {/* CTA Section */}
          <div className="mt-16 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-7 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Homepage</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto bg-slate-950 text-white pt-16 pb-12 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-12 border-b border-slate-800">
            <div className="space-y-4 md:col-span-2">
              <div className="flex items-center gap-3">
                {settings?.logo_url && !logoError ? (
                  <img
                    src={resolveImageUrl(settings.logo_url)}
                    alt={settings?.hospital_name || "Hospital Logo"}
                    onError={() => setLogoError(true)}
                    className="w-10 h-10 rounded-xl object-contain bg-white/10 p-1"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center font-bold shrink-0">
                    <Stethoscope className="w-5 h-5" />
                  </div>
                )}
                <div>
                  <h4 className="font-bold text-lg leading-tight">
                    {settings?.hospital_name || "Mir Health"}
                  </h4>
                  <p className="text-xs text-slate-300">
                    {settings?.tagline || "Smart EMR & Patient Management"}
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-300 max-w-md leading-relaxed">
                A multi-tenant healthcare SaaS empowering polyclinics, independent practitioners, and medical groups with real-time appointment scheduling, electronic medical records, and digital prescriptions.
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <h5 className="font-bold text-sm uppercase text-slate-200 tracking-wider mb-3">Portal Access</h5>
              <ul className="space-y-2 text-slate-300">
                <li>
                  <Link href="/login" className="hover:text-white transition">
                    Staff & Doctor Login
                  </Link>
                </li>
                <li>
                  <Link href="/register" className="hover:text-white transition">
                    Patient Self-Registration
                  </Link>
                </li>
                <li>
                  <Link href="/queue/display" className="hover:text-white transition">
                    Waiting Room TV Board
                  </Link>
                </li>
                <li>
                  <Link href="/admin/website-settings" className="hover:text-white transition">
                    Super Admin CMS
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2 text-xs">
              <h5 className="font-bold text-sm uppercase text-slate-200 tracking-wider mb-3">Emergency Contact</h5>
              <div className="space-y-2 text-slate-300">
                <p className="flex items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-rose-500" />
                  <span className="font-bold text-white tabular-nums">
                    {settings?.emergency_hotline || "+880 1711-001122"}
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-slate-400" />
                  <span>{settings?.contact_email || "care@hospital.com"}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-slate-400" />
                  <span>{settings?.address || "100 Medical Plaza, Suite 400, Dhaka"}</span>
                </p>
              </div>
            </div>
          </div>

          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-4">
            <p>© 2026 {settings?.hospital_name || "Hospital Management"}. All rights reserved.</p>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <p className="flex items-center gap-2">
                <Stethoscope className="w-4 h-4 text-emerald-500" />
                <span>HIPAA & GDPR Standard Architecture • Currency: ৳ (BDT)</span>
              </p>
              <Link
                href="/login"
                className="text-slate-400 hover:text-emerald-400 underline underline-offset-4 transition"
              >
                Staff / Admin Sign In
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}