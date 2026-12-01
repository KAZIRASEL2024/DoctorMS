"use client";

import React, { useState } from "react";
import Link from "next/link";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { useBranding } from "@/lib/branding-context";
import { resolveImageUrl } from "@/lib/utils";
import {
  ChevronRight,
  Eye,
  Target,
  HeartHandshake,
  Quote,
  Mail,
  Phone,
  MapPin,
  Stethoscope,
  FlaskConical,
  Briefcase,
  UserCog,
  Clock,
  ArrowRight,
} from "lucide-react";

interface TeamMember {
  name: string;
  role: string;
  credentials: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface Opening {
  title: string;
  department: string;
  type: string;
}

export default function AboutPage() {
  const { settings } = useBranding();
  const s = settings as any;
  const [logoError, setLogoError] = useState(false);

  const hospitalName = s?.hospital_name || "Mir Health";
  const tagline = s?.tagline || "Advanced Diagnostics & Patient-Centred Care";
  const logoUrl = s?.logo_url;
  const hotline = s?.emergency_hotline;
  const address = s?.address;
  const email = s?.contact_email || "info@mirhealth.com";

  const team: TeamMember[] = [
    { name: "Prof. Dr. A. K. M. Shafiq", role: "Medical Director", credentials: "MBBS, FCPS, FRCP — 28 yrs in Internal Medicine", icon: Stethoscope },
    { name: "Dr. Nasima Begum", role: "Head of Diagnostics & Pathology", credentials: "MBBS, M.Phil (Pathology) — Consultant Pathologist", icon: FlaskConical },
    { name: "Engr. Tanvir Ahmed", role: "Chief Operations Officer", credentials: "BSc Engr, MBA — Hospital Operations & Digital Health", icon: UserCog },
    { name: "Sister Rehana Parvin", role: "Nursing Superintendent", credentials: "BSc Nursing, MSN — 22 yrs Clinical Nursing Leadership", icon: HeartHandshake },
  ];

  const openings: Opening[] = [
    { title: "Medical Officer", department: "General Medicine", type: "Full-time · Morning Shift" },
    { title: "Senior Lab Technologist", department: "Pathology & Diagnostics", type: "Full-time · Rotational Shift" },
    { title: "Staff Nurse", department: "Inpatient & ICU", type: "Full-time · 8-hour Shift" },
    { title: "Patient Relations Executive", department: "Front Desk & Reception", type: "Full-time · Day Shift" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <PublicNavbar settings={settings} />

      {/* Hero Banner */}
      <div className="bg-[var(--brand-primary)] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <nav className="text-xs text-white/80 flex items-center gap-1.5 mb-2">
            <Link href="/" className="hover:underline">Home</Link>
            <ChevronRight className="w-3 h-3" />
            <span className="text-white">About Us</span>
          </nav>
          <h1 className="text-3xl sm:text-4xl font-bold text-white">About Us</h1>
          <p className="text-sm text-white/85 mt-1 max-w-2xl">
            {hospitalName} — {tagline}.
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-14">
        {/* Mission, Vision & Values */}
        <section id="mission-vision" className="scroll-mt-24">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            {/* Logo card */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-8 flex flex-col items-center justify-center text-center">
              {logoUrl && !logoError ? (
                <img
                  src={resolveImageUrl(logoUrl)}
                  alt={hospitalName}
                  onError={() => setLogoError(true)}
                  className="w-28 h-28 rounded-3xl object-contain border border-slate-200 dark:border-slate-700 shadow-sm"
                />
              ) : (
                <div className="w-28 h-28 rounded-3xl bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/20">
                  <Stethoscope className="w-14 h-14" />
                </div>
              )}
              <h2 className="mt-5 text-xl font-bold text-slate-900 dark:text-white">{hospitalName}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{tagline}</p>
            </div>

            {/* Vision / Mission / Values */}
            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
                <div className="flex items-center gap-2 text-[var(--brand-primary)]">
                  <Eye className="w-5 h-5" />
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Our Vision</h3>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">
                  To be the most trusted diagnostic and healthcare partner in Bangladesh, setting the
                  benchmark for accuracy, compassion, and innovation.
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
                <div className="flex items-center gap-2 text-[var(--brand-primary)]">
                  <Target className="w-5 h-5" />
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Our Mission</h3>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">
                  To deliver accurate, timely, and affordable diagnostics and clinical care powered by
                  modern technology and a patient-first approach.
                </p>
              </div>
              <div className="sm:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
                <div className="flex items-center gap-2 text-[var(--brand-primary)]">
                  <HeartHandshake className="w-5 h-5" />
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Our Values</h3>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {["Trust", "Innovation", "Quality"].map((v) => (
                    <span
                      key={v}
                      className="px-3 py-1 rounded-full text-xs font-semibold bg-[var(--brand-soft-tint)] text-[var(--brand-primary)]"
                    >
                      {v}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Leadership quote */}
          <div className="mt-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 text-center">
            <Quote className="w-8 h-8 mx-auto text-[var(--brand-primary)]" />
            <p className="text-base sm:text-lg font-semibold text-slate-800 dark:text-slate-100 mt-3 max-w-3xl mx-auto">
              “Every patient who walks through our doors deserves accurate answers and genuine care —
              that is the promise we renew every single day.”
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">— Leadership, {hospitalName}</p>
          </div>
        </section>

        {/* MD's Message */}
        <section id="md-message" className="scroll-mt-24">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-2 text-[var(--brand-primary)]">
              <Quote className="w-5 h-5" />
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">MD&apos;s Message</h2>
            </div>
            <div className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <p>
                At {hospitalName}, our journey began with a simple belief: that quality healthcare and
                precise diagnostics should be accessible to every family in Bangladesh. Today, we blend
                that vision with modern digital healthcare — electronic medical records, e-prescriptions,
                and seamless online appointments.
              </p>
              <p>
                Our team is committed to <strong className="text-slate-900 dark:text-white">patient-first care</strong>,
                <strong className="text-slate-900 dark:text-white"> accurate diagnostics</strong>, and continuous
                innovation. We invest in our people, our technology, and above all, in the trust you place in us.
              </p>
              <p className="font-semibold text-slate-900 dark:text-white">
                Thank you for choosing {hospitalName} as your healthcare partner.
              </p>
            </div>
            <div className="mt-5 flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center">
                <Stethoscope className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">Founder &amp; Managing Director</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{hospitalName}</div>
              </div>
            </div>
          </div>
        </section>

        {/* Management Team */}
        <section id="management-team" className="scroll-mt-24">
          <div className="flex items-center gap-2 text-[var(--brand-primary)] mb-4">
            <UserCog className="w-5 h-5" />
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Management Team</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {team.map((m) => (
              <div
                key={m.name}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 text-center"
              >
                <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] flex items-center justify-center">
                  <m.icon className="w-7 h-7" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white leading-tight">{m.name}</h3>
                <div className="text-xs font-semibold text-[var(--brand-primary)] mt-1">{m.role}</div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">{m.credentials}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Career */}
        <section id="career" className="scroll-mt-24">
          <div className="flex items-center gap-2 text-[var(--brand-primary)] mb-4">
            <Briefcase className="w-5 h-5" />
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Career</h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 mb-4">
            Join a team that values compassion, precision, and growth. Current openings:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {openings.map((o) => (
              <div
                key={o.title}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 flex flex-col"
              >
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{o.title}</h3>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{o.department}</div>
                <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  <Clock className="w-3.5 h-3.5" /> {o.type}
                </div>
                <a
                  href={`mailto:${email}?subject=${encodeURIComponent(`Application for ${o.title}`)}`}
                  className="mt-4 btn-brand-primary px-4 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl text-xs text-center flex items-center justify-center gap-1.5 hover:brightness-110 transition"
                >
                  <Mail className="w-4 h-4" /> Apply via Email
                </a>
              </div>
            ))}
          </div>

          {/* Contact strip */}
          <div className="mt-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 flex flex-col sm:flex-row flex-wrap gap-4 text-sm text-slate-600 dark:text-slate-300">
            {hotline && (
              <a href={`tel:${hotline}`} className="flex items-center gap-1.5 hover:text-[var(--brand-primary)]">
                <Phone className="w-4 h-4 text-[var(--brand-primary)]" /> {hotline}
              </a>
            )}
            <a href={`mailto:${email}`} className="flex items-center gap-1.5 hover:text-[var(--brand-primary)]">
              <Mail className="w-4 h-4 text-[var(--brand-primary)]" /> {email}
            </a>
            {address && (
              <span className="flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[var(--brand-primary)]" /> {address}
              </span>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}