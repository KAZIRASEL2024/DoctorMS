"use client";

import React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { getHealthTipBySlug, getRelatedHealthTips } from "@/data/healthTips";
import { resolveImageUrl } from "@/lib/utils";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { useBranding } from "@/lib/branding-context";
import {
  Stethoscope,
  ArrowLeft,
  ArrowRight,
  Calendar,
  BookOpen,
  Heart,
  ShieldCheck,
  AlertTriangle,
  Brain,
  User,
  Award,
  CheckCircle2,
  ExternalLink,
  ChevronRight,
} from "lucide-react";

export default function HealthTipDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const { settings, isLoading } = useBranding();
  const [logoError, setLogoError] = React.useState(false);
  const slug = params?.slug;
  const healthTip = slug ? getHealthTipBySlug(slug) : undefined;
  const relatedTips = slug ? getRelatedHealthTips(slug) : [];

  if (!slug || !healthTip) {
    if (typeof window !== "undefined") {
      router.replace("/health-tips");
    }
    return null;
  }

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

      {/* Article Header */}
      <section className="relative bg-gradient-to-b from-slate-50 to-white py-12 sm:py-16 border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
           <Link
             href="/health-tips"
             className="inline-flex items-center gap-2 text-slate-600 hover:text-brand-primary text-sm font-medium mb-6 transition-colors"
           >
            <ArrowLeft className="w-4 h-4" />
            <span>All Health Tips</span>
          </Link>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Main Article Info */}
            <div className="lg:col-span-2">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-50 text-sky-700 text-xs font-semibold uppercase tracking-wider mb-4">
                <span className="w-2 h-2 rounded-full bg-sky-500" />
                Shasthoshongi
              </span>
              <h1 className="text-3xl sm:text-4xl lg:text-[36px] font-bold text-slate-900 leading-tight mb-6">
                {healthTip.title}
              </h1>

              {/* Date and Author Info */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-6">
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <Calendar className="w-4 h-4" />
                  <span className="font-semibold text-slate-700">{healthTip.date}</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <BookOpen className="w-4 h-4" />
                  <span>6 min read</span>
                </div>
              </div>
            </div>

            {/* Author Card */}
            <div className="lg:col-span-1">
              <div className="bg-white border border-slate-200 rounded-xl p-5 sticky top-24">
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 rounded-xl overflow-hidden bg-white border border-slate-200 shadow-sm shrink-0">
                    <img
                      src={healthTip.image}
                      alt={healthTip.author.name}
                      className="w-full h-full object-cover object-top"
                      onError={(e) => {
                        e.currentTarget.src = "/images/medical-team.jpg";
                      }}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-900 leading-snug">{healthTip.author.name}</p>
                    <p className="text-xs text-slate-500 mt-1">{healthTip.author.qualifications}</p>
                    <p className="text-xs font-semibold text-brand-primary mt-1.5">{healthTip.author.role}</p>
                    <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                      <Award className="w-3 h-3" />
                      <span>Mir Health Specialist</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100">
                   <Link
                     href={healthTip.author.doctorId ? `/dashboard/appointments/book?doctorId=${healthTip.author.doctorId}` : `/dashboard/appointments/book?doctorName=${encodeURIComponent(healthTip.author.name)}&specialty=${encodeURIComponent(healthTip.author.specialty)}`}
                     className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold transition-colors"
                   >
                    <User className="w-4 h-4" />
                    <span>Book Appointment with This Specialist</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Clinical Summary & Doctor Feature Box - Compact Side-by-Side Lead Card */}
      <section className="bg-white border-t border-slate-100 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
           <div className="bg-brand-tint border border-slate-200/80 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center gap-6">
            {/* Left Compact Portrait Frame */}
            <div className="w-36 h-44 sm:w-40 sm:h-48 shrink-0 rounded-xl overflow-hidden bg-white border border-slate-200 shadow-sm">
              <img
                src={healthTip.image}
                alt={healthTip.author.name}
                className="w-full h-full object-cover object-top"
                onError={(e) => {
                  e.currentTarget.src = "/images/medical-team.jpg";
                }}
              />
            </div>

            {/* Right Summary & Key Takeaways */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-sky-50 text-sky-700 text-xs font-semibold uppercase tracking-wider mb-3 inline-flex">
                <span className="w-2 h-2 rounded-full bg-sky-500" />
                Clinical Summary
              </div>
              <p className="text-base sm:text-[17px] font-medium text-slate-800 leading-relaxed mb-4">
                {healthTip.shortDescription}
              </p>
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Award className="w-4 h-4 text-brand-primary" />
                <span className="font-medium text-slate-800">Reviewed &amp; Authored by</span>
                <span className="font-semibold text-brand-primary">{healthTip.author.name}</span>
                <span className="text-slate-500">,</span>
                <span className="font-medium text-slate-700">{healthTip.author.role}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Article Content */}
      <article className="flex-1 py-12 sm:py-16 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 w-full space-y-10">
           {/* Overview */}
           <section>
             <h2 className="text-2xl font-bold text-brand-primary mb-4 flex items-center gap-2">
               <BookOpen className="w-6 h-6 text-brand-primary" />
               Overview
             </h2>
            <div className="prose prose-slate max-w-none text-lg leading-8 text-slate-700">
              <p>{healthTip.content.overview}</p>
            </div>
          </section>

           {/* Key Symptoms */}
           <section>
             <h2 className="text-2xl font-bold text-brand-primary mb-4 flex items-center gap-2">
               <AlertTriangle className="w-6 h-6 text-rose-500" />
               Key Symptoms to Watch
             </h2>
            <div className="space-y-3">
              {healthTip.content.keySymptoms.map((symptom, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 p-4 bg-rose-50 border border-rose-100 rounded-xl"
                >
                  <div className="w-8 h-8 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <p className="text-slate-700 leading-relaxed">{symptom}</p>
                </div>
              ))}
            </div>
          </section>

           {/* Preventive Daily Habits */}
           <section>
             <h2 className="text-2xl font-bold text-brand-primary mb-4 flex items-center gap-2">
               <ShieldCheck className="w-6 h-6 text-emerald-600" />
               Preventive Daily Habits
             </h2>
            <div className="space-y-3">
              {healthTip.content.preventiveHabits.map((habit, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 p-4 bg-emerald-50 border border-emerald-100 rounded-xl"
                >
                  <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <p className="text-slate-700 leading-relaxed">{habit}</p>
                </div>
              ))}
            </div>
          </section>

           {/* When to See a Specialist */}
           <section>
             <h2 className="text-2xl font-bold text-brand-primary mb-4 flex items-center gap-2">
               <User className="w-6 h-6 text-sky-600" />
               When to See a Specialist
             </h2>
            <div className="space-y-3">
              {healthTip.content.whenToSeeSpecialist.map((reason, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 p-4 bg-sky-50 border border-sky-100 rounded-xl"
                >
                  <div className="w-8 h-8 rounded-full bg-sky-100 text-sky-600 flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <p className="text-slate-700 leading-relaxed">{reason}</p>
                </div>
              ))}
            </div>
          </section>

           {/* Clinical Takeaway */}
           <section className="bg-gradient-to-r from-brand-primary via-brand-primary-hover to-brand-primary-hover rounded-2xl p-6 sm:p-8 text-white">
            <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
              <Brain className="w-6 h-6" />
              Clinical Takeaway
            </h2>
            <div className="prose prose-invert max-w-none text-lg leading-8">
              <p className="text-white/90">{healthTip.content.clinicalTakeaway}</p>
            </div>
          </section>

           {/* CTA Buttons */}
           <section className="flex flex-col sm:flex-row gap-4 pt-4 border-t border-slate-200">
             <Link
               href="/doctors"
               className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white font-semibold text-sm transition-colors"
             >
              <User className="w-4 h-4" />
              <span>Book Appointment with {healthTip.author.name.split(" ")[1]}</span>
            </Link>
            <Link
              href="/health-tips"
              className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-sm transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to All Health Tips</span>
            </Link>
          </section>
        </div>
      </article>

       {/* Related Health Tips */}
       {relatedTips.length > 0 && (
         <section className="py-14 bg-slate-50 border-t border-slate-100">
           <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
             <h2 className="text-2xl font-bold text-brand-primary mb-8">Related Health Tips</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {relatedTips.map((tip) => (
                <Link
                  key={tip.slug}
                  href={`/health-tips/${tip.slug}`}
                  className="group bg-white rounded-xl border border-slate-200/80 overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
                >
                  <div className="relative h-40 bg-gradient-to-r from-sky-100 via-slate-100 to-blue-50 overflow-hidden flex items-end justify-between px-3 pt-3">
                    <div className="flex items-end justify-between w-full gap-3">
                      <img
                        src={tip.image}
                        alt={tip.author.name}
                        className="h-36 w-28 object-cover object-top rounded-t-lg"
                        onError={(e) => {
                          e.currentTarget.src = "/images/medical-team.jpg";
                        }}
                      />
                       <div className="bg-brand-primary/95 text-white p-2.5 rounded-lg shadow-md max-w-[55%] mb-3">
                        <p className="font-bold text-sm leading-snug">{tip.author.name}</p>
                        <p className="text-[10px] font-medium text-slate-200 mt-0.5">{tip.author.role}</p>
                      </div>
                    </div>
                  </div>
                  <div className="p-4 bg-white border-t border-slate-100">
                    <span className="inline-block border border-slate-200 rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                      {tip.date}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-brand-primary transition-colors">
                      {tip.title}
                    </h3>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-xs font-semibold text-sky-600 group-hover:text-brand-primary group-hover:underline">
                        Read More
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-brand-primary transition-colors" />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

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