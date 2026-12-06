"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { UnifiedSearchGateway } from "@/components/home/UnifiedSearchGateway";
import { FacilitiesAndSpecialtiesShowcase } from "@/components/home/FacilitiesAndSpecialtiesShowcase";
import { resolveImageUrl } from "@/lib/utils";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { useBranding } from "@/lib/branding-context";
import { healthTips } from "@/data/healthTips";
import {
  Stethoscope,
  Building,
  PhoneCall,
  ShieldCheck,
  CheckCircle2,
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
  X,
  Check,
  HeartPulse,
  Droplets,
  Brain,
  Bone,
  Baby,
  Eye,
  ExternalLink,
  HeartHandshake,
  Calendar,
  BookOpen,
} from "lucide-react";

export default function HomePage() {
  const { settings, isLoading } = useBranding();
  const [logoError, setLogoError] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [selectedPackage, setSelectedPackage] = useState<HealthCheckPackage | null>(null);

  const heroSlides = useMemo(() => {
    const hospitalLabel = settings?.hospital_name || "Mir Health";
    const curated = [
      {
        src: "https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=1920&q=80",
        alt: `Luxury Sunlit Hospital Suite & Inpatient Room at ${hospitalLabel}`,
      },
      {
        src: "https://images.unsplash.com/photo-1586773860418-d37222d8fce3?auto=format&fit=crop&w=1920&q=80",
        alt: `Welcoming Hospital Reception & Atrium at ${hospitalLabel}`,
      },
      {
        src: "https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=1920&q=80",
        alt: `Modern Operation Theater & Surgical Suite at ${hospitalLabel}`,
      },
      {
        src: "https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1920&q=80",
        alt: `Mental Wellness & Peaceful Recovery Care Suite at ${hospitalLabel}`,
      },
      {
        src: "https://images.unsplash.com/photo-1581093588401-fbb62a02f120?auto=format&fit=crop&w=1920&q=80",
        alt: `Bright Automated Diagnostic & Lab Center at ${hospitalLabel}`,
      },
    ];

    if (settings?.hero_image_url) {
      const customSrc = resolveImageUrl(settings.hero_image_url);
      if (
        customSrc &&
        !customSrc.endsWith("/images/medical-team.jpg") &&
        !curated.some((s) => s.src === customSrc)
      ) {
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
    }, 5500);
    return () => clearInterval(timer);
  }, [activeSlide, heroSlides.length]);

  const handlePrevSlide = () => {
    setActiveSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  };

  const handleNextSlide = () => {
    setActiveSlide((prev) => (prev + 1) % heroSlides.length);
  };

  const scrollToDirectory = () => {
    window.location.href = "/doctors";
  };

  const handleApplyDoctorSearch = (query: string, specialty?: string) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (specialty && specialty !== "ALL") params.set("specialty", specialty);
    window.location.href = `/doctors?${params.toString()}`;
  };

  // Health Check Packages Data
  interface HealthCheckPackage {
    id: string;
    title: string;
    subtitle: string;
    price: number;
    image: string;
    tests: string[];
  }

  const healthCheckPackages: HealthCheckPackage[] = [
    {
      id: "executive",
      title: "EXECUTIVE HEALTH CHECK",
      subtitle: "(MALE / FEMALE)",
      price: 8500,
      image: "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=600&q=80",
      tests: [
        "Complete Blood Count (CBC)",
        "Fasting Blood Sugar",
        "Lipid Profile",
        "Liver Function Test",
        "Kidney Function Test",
        "Thyroid Profile (TSH, T3, T4)",
        "HbA1c",
        "Uric Acid",
        "ECG",
        "Chest X-Ray (PA)",
        "Ultrasonography Whole Abdomen",
        "Urine Routine & Microscopy",
        "Stool Routine & Microscopy",
      ],
    },
    {
      id: "heart-men",
      title: "HEART CHECK",
      subtitle: "(FOR MEN)",
      price: 6200,
      image: "https://images.unsplash.com/photo-1559757148-5c350d0d3c56?auto=format&fit=crop&w=600&q=80",
      tests: [
        "Complete Blood Count (CBC)",
        "Fasting Blood Sugar",
        "Lipid Profile",
        "Liver Function Test",
        "Kidney Function Test",
        "ECG",
        "Echocardiogram",
        "Stress Test (TMT)",
        "Chest X-Ray (PA)",
        "HbA1c",
        "Uric Acid",
      ],
    },
    {
      id: "heart-women",
      title: "HEART CHECK",
      subtitle: "(FOR WOMEN)",
      price: 6500,
      image: "https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=600&q=80",
      tests: [
        "Complete Blood Count (CBC)",
        "Fasting Blood Sugar",
        "Lipid Profile",
        "Liver Function Test",
        "Kidney Function Test",
        "ECG",
        "Echocardiogram",
        "Stress Test (TMT)",
        "Chest X-Ray (PA)",
        "HbA1c",
        "Uric Acid",
        "Thyroid Profile (TSH)",
      ],
    },
    {
      id: "whole-body-men-above-45",
      title: "WHOLE BODY CHECK",
      subtitle: "(FOR MEN ABOVE 45 YEARS)",
      price: 11500,
      image: "https://images.unsplash.com/photo-1530026186672-2cd00ffc50fe?auto=format&fit=crop&w=600&q=80",
      tests: [
        "Complete Blood Count (CBC)",
        "Fasting & Post-Prandial Blood Sugar",
        "Lipid Profile",
        "Liver Function Test",
        "Kidney Function Test",
        "Thyroid Profile (TSH, T3, T4)",
        "HbA1c",
        "Uric Acid",
        "PSA (Prostate Specific Antigen)",
        "ECG",
        "Echocardiogram",
        "Stress Test (TMT)",
        "Chest X-Ray (PA)",
        "Ultrasonography Whole Abdomen",
        "Urine Routine & Microscopy",
        "Stool Routine & Microscopy",
      ],
    },
    {
      id: "whole-body-men-below-45",
      title: "WHOLE BODY CHECK",
      subtitle: "(FOR MEN BELOW 45 YEARS)",
      price: 9200,
      image: "https://images.unsplash.com/photo-1559757175-0eb30cd8c063?auto=format&fit=crop&w=600&q=80",
      tests: [
        "Complete Blood Count (CBC)",
        "Fasting Blood Sugar",
        "Lipid Profile",
        "Liver Function Test",
        "Kidney Function Test",
        "Thyroid Profile (TSH, T3, T4)",
        "HbA1c",
        "Uric Acid",
        "ECG",
        "Chest X-Ray (PA)",
        "Ultrasonography Whole Abdomen",
        "Urine Routine & Microscopy",
        "Stool Routine & Microscopy",
      ],
    },
    {
      id: "whole-body-women-above-45",
      title: "WHOLE BODY CHECK",
      subtitle: "(FOR WOMEN ABOVE 45 YEARS)",
      price: 12000,
      image: "https://images.unsplash.com/photo-1582750433449-648ed127bb54?auto=format&fit=crop&w=600&q=80",
      tests: [
        "Complete Blood Count (CBC)",
        "Fasting & Post-Prandial Blood Sugar",
        "Lipid Profile",
        "Liver Function Test",
        "Kidney Function Test",
        "Thyroid Profile (TSH, T3, T4)",
        "HbA1c",
        "Uric Acid",
        "CA-125",
        "Pap Smear",
        "Mammography / Breast USG",
        "ECG",
        "Echocardiogram",
        "Chest X-Ray (PA)",
        "Ultrasonography Whole Abdomen",
        "Urine Routine & Microscopy",
        "Stool Routine & Microscopy",
      ],
    },
    {
      id: "whole-body-women-below-45",
      title: "WHOLE BODY CHECK",
      subtitle: "(FOR WOMEN BELOW 45 YEARS)",
      price: 9500,
      image: "https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=600&q=80",
      tests: [
        "Complete Blood Count (CBC)",
        "Fasting Blood Sugar",
        "Lipid Profile",
        "Liver Function Test",
        "Kidney Function Test",
        "Thyroid Profile (TSH, T3, T4)",
        "HbA1c",
        "Uric Acid",
        "Pap Smear",
        "Breast USG",
        "ECG",
        "Chest X-Ray (PA)",
        "Ultrasonography Whole Abdomen",
        "Urine Routine & Microscopy",
        "Stool Routine & Microscopy",
      ],
    },
    {
      id: "general-below-40",
      title: "HEALTH CHECK GENERAL",
      subtitle: "(MALE / FEMALE BELOW 40)",
      price: 4500,
      image: "https://images.unsplash.com/photo-1603398938378-e54eab446dde?auto=format&fit=crop&w=600&q=80",
      tests: [
        "Complete Blood Count (CBC)",
        "Fasting Blood Sugar",
        "Lipid Profile",
        "Liver Function Test",
        "Kidney Function Test",
        "Thyroid Profile (TSH)",
        "Uric Acid",
        "ECG",
        "Chest X-Ray (PA)",
        "Ultrasonography Whole Abdomen",
        "Urine Routine & Microscopy",
        "Stool Routine & Microscopy",
      ],
    },
  ];

  const closeModal = () => setSelectedPackage(null);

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
        {/* Background Carousel Slides & Ultra-Light Bottom Vignette */}
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none bg-slate-100">
          {heroSlides.map((slide, idx) => (
            <img
              key={slide.src}
              src={slide.src}
              alt={slide.alt}
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
              className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-1000 ${
                idx === safeSlide ? "opacity-100" : "opacity-0"
              }`}
            />
          ))}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/30 via-transparent to-transparent" />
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
          <h2 className="text-3xl sm:text-[36px] font-bold text-brand-primary tracking-tight">
            Why Choose Mir Health
          </h2>
          <p className="mt-4 text-[15px] sm:text-base text-slate-700 leading-7 max-w-4xl mx-auto">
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
                <div className="text-lg sm:text-xl font-extrabold text-brand-primary tabular-nums leading-tight">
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

      {/* Shasthoshongi — Specialist Health Tips & Clinical Insights */}
      <section className="relative z-10 bg-white py-14 border-t border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          <h2 className="text-3xl sm:text-[34px] font-bold text-brand-primary mb-8">Shasthoshongi</h2>

          {/* 6-Card Grid (3-col × 2-row) */}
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
                      <div
                        style={{
                          backgroundColor: "var(--brand-primary, #0A3161)",
                        }}
                        className="text-white p-3.5 rounded-lg shadow-md max-w-[56%] mb-5"
                      >
                        <p className="font-bold text-base leading-snug">{tip.author.name}</p>
                        <p className="text-xs font-medium text-sky-200 mt-0.5">{tip.author.qualifications}</p>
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

          {/* View All Health Tips CTA */}
          <div className="mt-10 text-center">
            <Link
              href="/health-tips"
              className="inline-flex items-center gap-2 px-7 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <span>View All Health Tips</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Health Check Packages Section */}
      <section className="relative z-10 bg-white py-14 border-t border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          <h2 className="text-3xl sm:text-[34px] font-bold text-brand-primary mb-8">Health Check Packages</h2>

          {/* 8-Card Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {healthCheckPackages.map((pkg) => (
              <button
                key={pkg.id}
                type="button"
                onClick={() => setSelectedPackage(pkg)}
                className="relative h-[280px] rounded-xl overflow-hidden shadow-md border border-slate-200/70 group cursor-pointer"
              >
                  <img
                    src={pkg.image}
                    alt={pkg.title}
                    onError={(e) => {
                      e.currentTarget.src = "/images/medical-team.jpg";
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                   <div
                    style={{
                      background:
                        "linear-gradient(to top, var(--brand-primary, #0A3161) 0%, color-mix(in srgb, var(--brand-primary, #0A3161) 82%, transparent) 48%, transparent 100%)",
                    }}
                    className="absolute inset-0"
                  />
                <div className="absolute inset-0 p-5 flex flex-col justify-end h-full">
                  <h3 className="text-[15px] font-bold uppercase tracking-wide text-white">{pkg.title}</h3>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-200 mt-0.5">{pkg.subtitle}</p>
                  <div className="mt-2.5 flex items-center gap-1.5">
                    <span className="inline-flex items-center text-xs font-semibold text-sky-300 group-hover:text-white group-hover:underline transition-colors">
                      See Package
                      <ExternalLink className="w-3 h-3 ml-1" />
                    </span>
                    <span className="font-mono font-bold text-white text-sm ml-auto">৳{pkg.price.toLocaleString()}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>

          {/* View All Packages CTA */}
          <div className="mt-9 text-center">
            <a
              href="/lab-facilities"
              className="inline-flex items-center gap-2 px-7 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <span>View All Packages</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Package Detail Modal */}
      {selectedPackage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={closeModal}
          role="dialog"
          aria-modal="true"
          aria-labelledby="package-modal-title"
        >
          <div
            className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white border-b border-slate-200 rounded-t-2xl p-5 flex items-center justify-between">
              <h2 id="package-modal-title" className="text-xl font-bold text-slate-900">
                {selectedPackage.title} {selectedPackage.subtitle}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700 flex items-center justify-center transition-colors"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
               {/* Price */}
               <div className="flex items-center justify-between p-4 bg-brand-tint rounded-xl border border-slate-200/80">
                 <div>
                   <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Package Price</p>
                   <p className="text-2xl font-extrabold text-brand-primary">৳{selectedPackage.price.toLocaleString()}</p>
                 </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Transparent BDT Pricing</p>
                  <p className="text-xs text-emerald-600 font-semibold">No Hidden Charges</p>
                </div>
              </div>

              {/* Included Tests */}
              <div>
                <h3 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  Included Diagnostic Tests
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-2">
                  {selectedPackage.tests.map((test, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-3 p-3 bg-white border border-slate-200/80 rounded-lg hover:border-emerald-300 hover:bg-emerald-50/50 transition-colors"
                    >
                      <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                        <Check className="w-4 h-4" />
                      </div>
                      <span className="text-sm text-slate-700">{test}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    closeModal();
                    const el = document.getElementById("sample-collection");
                    if (el) el.scrollIntoView({ behavior: "smooth" });
                    else window.location.href = "/sample-collection";
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm shadow-sm shadow-emerald-600/20 transition"
                >
                  <HeartHandshake className="w-4 h-4" />
                  Book Home Sample
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeModal();
                    window.location.href = "/lab-facilities";
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white font-semibold text-sm shadow-sm transition"
                >
                  <Building className="w-4 h-4" />
                  Book at Diagnostic Center
                </button>
              </div>
            </div>
          </div>
        </div>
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
