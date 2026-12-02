"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { DoctorDirectory } from "@/components/doctors/doctor-directory";
import { UnifiedSearchGateway } from "@/components/home/UnifiedSearchGateway";
import { FacilitiesAndSpecialtiesShowcase } from "@/components/home/FacilitiesAndSpecialtiesShowcase";
import { resolveImageUrl } from "@/lib/utils";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { useBranding } from "@/lib/branding-context";
import {
  Stethoscope,
  Building,
  PhoneCall,
  ShieldCheck,
  CheckCircle2,
  Clock,
  ArrowRight,
  Heart,
  Activity,
  Award,
  Users,
  FileText,
  MapPin,
  Mail,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
} from "lucide-react";

export default function HomePage() {
  const { settings, isLoading } = useBranding();
  const [logoError, setLogoError] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [directorySearchQuery, setDirectorySearchQuery] = useState<string>("");
  const [directoryCategory, setDirectoryCategory] = useState<string>("ALL");
  const [directorySyncKey, setDirectorySyncKey] = useState<number>(0);

  const heroSlides = useMemo(() => {
    const hospitalLabel = settings?.hospital_name || "Mir Health";
    const curated = [
      {
        src: "/images/medical-team.jpg",
        alt: `Medical & Nursing Team at ${hospitalLabel}`,
      },
      {
        src: "https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=1920&q=80",
        alt: `Modern Diagnostic & Pathology Lab at ${hospitalLabel}`,
      },
      {
        src: "https://images.unsplash.com/photo-1551076805-e1869033e561?auto=format&fit=crop&w=1920&q=80",
        alt: `Specialist Consultation at ${hospitalLabel}`,
      },
      {
        src: "https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=1920&q=80",
        alt: `Patient Care & Hospital Facilities at ${hospitalLabel}`,
      },
    ];

    if (settings?.hero_image_url) {
      const customSrc = resolveImageUrl(settings.hero_image_url);
      if (customSrc && !curated.some((s) => s.src === customSrc)) {
        curated.splice(1, 0, {
          src: customSrc,
          alt: `${hospitalLabel} Featured Banner`,
        });
      }
    }

    return curated;
  }, [settings?.hospital_name, settings?.hero_image_url]);

  const safeSlide = heroSlides.length > 0 ? activeSlide % heroSlides.length : 0;

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % heroSlides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [activeSlide, heroSlides.length]);

  const handlePrevSlide = () => {
    setActiveSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  };

  const handleNextSlide = () => {
    setActiveSlide((prev) => (prev + 1) % heroSlides.length);
  };

  const scrollToDirectory = () => {
    const el = document.getElementById("specialties");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleApplyDoctorSearch = (query: string, specialty?: string) => {
    setDirectorySearchQuery(query);
    setDirectoryCategory(specialty || "ALL");
    setDirectorySyncKey((k) => k + 1);
    scrollToDirectory();
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col selection:bg-emerald-500 selection:text-white">
      {/* Top Emergency & Info Bar */}
      <div className="bg-[#0A3161] text-white text-xs py-2 border-b border-white/10">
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
              <MapPin className="w-3.5 h-3.5 text-emerald-300" />
              {settings?.address || "100 Medical Plaza, Suite 400, Dhaka"}
            </span>
            <span className="flex items-center gap-1.5 hidden lg:flex">
              <Mail className="w-3.5 h-3.5 text-emerald-300" />
              {settings?.contact_email || "info@mirhealth.com"}
            </span>
          </div>
        </div>
      </div>

      {/* Main Public Navbar with Slide-Out Mobile Drawer */}
      <PublicNavbar settings={settings} />

      {/* Full-Width Auto-Rotating Hero Slider with Bottom-Anchored Two-Tier Dock */}
      <section className="relative z-20 min-h-[480px] sm:h-[540px] flex flex-col justify-end sm:block">
        {/* Background Carousel Slides & Light Bottom Gradient */}
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none bg-slate-900">
          {heroSlides.map((slide, idx) => (
            <img
              key={slide.src}
              src={slide.src}
              alt={slide.alt}
              onError={(e) => {
                if (!e.currentTarget.src.endsWith("/images/medical-team.jpg")) {
                  e.currentTarget.src = "/images/medical-team.jpg";
                }
              }}
              className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-1000 ${
                idx === safeSlide ? "opacity-100" : "opacity-0"
              }`}
            />
          ))}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
        </div>

        {/* Subtle Left / Right Slide Chevrons */}
        {heroSlides.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrevSlide}
              aria-label="Previous background slide"
              className="hidden sm:flex items-center justify-center absolute left-3 lg:left-5 top-1/3 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-slate-950/35 hover:bg-slate-950/60 text-white/90 hover:text-white border border-white/20 backdrop-blur-xs transition cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleNextSlide}
              aria-label="Next background slide"
              className="hidden sm:flex items-center justify-center absolute right-3 lg:right-5 top-1/3 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-slate-950/35 hover:bg-slate-950/60 text-white/90 hover:text-white border border-white/20 backdrop-blur-xs transition cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            {/* Minimal Bottom Pagination Dots */}
            <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2">
              {heroSlides.map((slide, idx) => (
                <button
                  key={slide.src}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  aria-label={`Show slide ${idx + 1}`}
                  aria-current={idx === safeSlide ? "true" : undefined}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    idx === safeSlide
                      ? "w-6 bg-white"
                      : "w-1.5 bg-white/50 hover:bg-white/80"
                  }`}
                />
              ))}
            </div>
          </>
        )}

        {/* Two-Tier Bottom Dock */}
        <div className="relative z-20 pt-28 pb-7 sm:pt-0 sm:pb-0 sm:absolute sm:inset-x-0 sm:bottom-5 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          <UnifiedSearchGateway
            onApplyDoctorSearch={handleApplyDoctorSearch}
            onScrollToDirectory={scrollToDirectory}
          />
        </div>
      </section>

      {/* Why Choose Mir Health — Clinical Trust & Introduction */}
      <section className="relative z-10 bg-white py-14 sm:py-16 border-b border-slate-100">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-[#0A3161] tracking-tight">
            Why Choose Mir Health
          </h2>
          <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed">
            Mir Health is a modern, patient-first multidisciplinary healthcare and diagnostic network committed to delivering internationally benchmarked medical excellence. Equipped with state-of-the-art automated laboratories, 24/7 emergency and critical care units, digital health records, and seamless doorstep sample collection, our hospital brings together 130+ verified senior consultants, compassionate nursing teams, and precision diagnostics under one unified care experience.
          </p>

          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto pt-6 border-t border-slate-100">
            {[
              { value: "130+", label: "Senior Specialists" },
              { value: "24+", label: "Clinical Departments" },
              { value: "24/7", label: "Emergency & ICU" },
              { value: "ISO-Standard", label: "Automated Lab" },
            ].map((stat) => (
              <div key={stat.label} className="px-2 py-1">
                <div className="text-lg sm:text-xl font-extrabold text-[#0A3161] tabular-nums leading-tight">
                  {stat.value}
                </div>
                <div className="text-xs font-semibold text-slate-600 mt-1">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Hospital Facilities & Clinical Specialties Showcase */}
      <FacilitiesAndSpecialtiesShowcase onScrollToDirectory={scrollToDirectory} />

      {/* Specialties & Doctor Directory Section */}
      <section id="specialties" className="relative z-10 py-20 bg-slate-50 border-t border-slate-200">
        <div id="doctors" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          <div id="doctor-directory">
            <DoctorDirectory
              title="Specialized Care & Doctor Chambers"
              subtitle="Browse verified senior consultants across all clinical departments, view visiting hours and chambers, and book consultations instantly."
              externalSearchQuery={directorySearchQuery}
              externalCategory={directoryCategory}
              externalSyncKey={directorySyncKey}
            />
          </div>
        </div>
      </section>

      {/* Lab Facilities & Diagnostic Tests Section */}
      <section id="features" className="py-20 bg-slate-50/70 border-t border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div className="max-w-2xl">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 flex items-center gap-1.5 mb-2">
                <FlaskConical className="w-4 h-4" />
                <span>Hospital Diagnostics & Pathology</span>
              </span>
              <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
                Lab Facilities & Diagnostic Tests
              </h2>
              <p className="text-sm text-slate-600 mt-2">
                Certified high-precision laboratory testing with automated analyzers, transparent BDT rates, and rapid digital report delivery.
              </p>
            </div>

            <Link
              href="/lab-facilities"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm shadow-sm shadow-emerald-600/20 transition self-start md:self-auto shrink-0"
            >
              <span>View All Lab Tests</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Diagnostic Tests Preview Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                code: "LAB-01",
                name: "Complete Blood Count (CBC)",
                category: "Pathology",
                sample: "Blood",
                price: 450,
                delivery: "Same Day (4 Hours)",
              },
              {
                code: "LAB-03",
                name: "Lipid Profile Panel",
                category: "Biochemistry",
                sample: "Blood",
                price: 1200,
                delivery: "Same Day (6 Hours)",
              },
              {
                code: "LAB-04",
                name: "HbA1c (Glycated Hb)",
                category: "Biochemistry",
                sample: "Blood",
                price: 1000,
                delivery: "1 Day",
              },
              {
                code: "LAB-06",
                name: "Serum Creatinine & RFT",
                category: "Biochemistry",
                sample: "Blood",
                price: 400,
                delivery: "Same Day (4 Hours)",
              },
              {
                code: "LAB-08",
                name: "Digital Chest X-Ray (PA)",
                category: "Radiology & Imaging",
                sample: "Imaging",
                price: 600,
                delivery: "Same Day (2 Hours)",
              },
              {
                code: "LAB-09",
                name: "12-Lead Resting ECG",
                category: "Cardiology",
                sample: "Non-Invasive",
                price: 500,
                delivery: "Instant (30 Mins)",
              },
              {
                code: "LAB-10",
                name: "Color Doppler Echo",
                category: "Cardiology",
                sample: "Imaging",
                price: 2800,
                delivery: "Same Day (4 Hours)",
              },
              {
                code: "LAB-11",
                name: "Whole Abdomen USG",
                category: "Radiology & Imaging",
                sample: "Imaging",
                price: 1500,
                delivery: "Same Day (3 Hours)",
              },
            ].map((t) => (
              <div
                key={t.code}
                className="bg-white/90 backdrop-blur-sm p-5 rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-md hover:border-emerald-300 transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                      {t.code}
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                      {t.category}
                    </span>
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 leading-snug line-clamp-2">
                    {t.name}
                  </h3>
                  <div className="text-xs text-slate-500 mt-1">
                    Sample: <span className="font-medium text-slate-700">{t.sample}</span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-1 text-[11px] text-slate-500 font-medium">
                    <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{t.delivery}</span>
                  </div>
                  <div className="font-mono font-bold text-base text-slate-900">
                    ৳{t.price.toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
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
                  <PhoneCall className="w-4 h-4 text-rose-500" />
                  <span className="font-bold text-white tabular-nums">
                    {settings?.emergency_hotline || "+880 1711-001122"}
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-slate-400" />
                  <span>{settings?.contact_email || "care@hospital.com"}</span>
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-slate-400" />
                  <span>{settings?.address || "100 Medical Plaza, Suite 400, Dhaka"}</span>
                </p>
              </div>
            </div>
          </div>

          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-4">
            <p>© 2026 {settings?.hospital_name || "Hospital Management"}. All rights reserved.</p>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <p className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span>HIPAA & GDPR Standard Architecture • Currency: ৳ (BDT)</span>
              </p>
              {/* Temporary testing login link */}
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
