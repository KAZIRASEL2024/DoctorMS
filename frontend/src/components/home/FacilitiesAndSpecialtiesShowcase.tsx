"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  Stethoscope,
  Microscope,
  TestTube,
  HeartHandshake,
  Siren,
  ClipboardCheck,
  FileText,
  ArrowRight,
  HeartPulse,
  Baby,
  Bone,
  Smile,
  Brain,
  Activity,
  Sparkles,
  Ear,
  Droplets,
  Syringe,
  Accessibility,
  Building2,
  Eye,
} from "lucide-react";

interface PublicDepartment {
  name: string;
  slug: string;
  doctor_count: number;
}

interface FacilityItem {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
  href?: string;
  onClickAction?: "SCROLL_DIRECTORY";
}

interface SpecialtyCardItem {
  name: string;
  slug: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ALL_SPECIALTIES: SpecialtyCardItem[] = [
  { name: "Cardiology", slug: "cardiology", icon: HeartPulse },
  { name: "Internal Medicine", slug: "medicine", icon: Stethoscope },
  { name: "Gynaecology & Obstetrics", slug: "gynaecology-obstetrics", icon: Baby },
  { name: "Orthopaedics", slug: "orthopaedics", icon: Bone },
  { name: "Pediatrics", slug: "pediatrics", icon: Smile },
  { name: "Neurology", slug: "neurology", icon: Brain },
  { name: "Gastroenterology", slug: "gastroenterology", icon: Activity },
  { name: "Dermatology", slug: "dermatology", icon: Sparkles },
  { name: "ENT", slug: "ent", icon: Ear },
  { name: "Urology", slug: "urology", icon: Droplets },
  { name: "Diabetes & Endocrinology", slug: "diabetes-endocrinology", icon: Syringe },
  { name: "Physical Medicine", slug: "physical-medicine", icon: Accessibility },
  { name: "Psychiatry", slug: "psychiatry", icon: Activity },
  { name: "Ophthalmology", slug: "ophthalmology", icon: Eye },
  { name: "Pulmonology", slug: "pulmonology", icon: Activity },
  { name: "Nephrology", slug: "nephrology", icon: Droplets },
  { name: "Rheumatology", slug: "rheumatology", icon: Bone },
  { name: "Oncology", slug: "oncology", icon: Sparkles },
  { name: "General Surgery", slug: "general-surgery", icon: Activity },
  { name: "Critical Care", slug: "critical-care", icon: Siren },
  { name: "Radiology & Imaging", slug: "radiology-imaging", icon: Activity },
  { name: "Pathology", slug: "pathology", icon: Microscope },
  { name: "Anaesthesiology", slug: "anaesthesiology", icon: Activity },
  { name: "Dentistry", slug: "dentistry", icon: Smile },
];

interface FacilitiesAndSpecialtiesShowcaseProps {
  onScrollToDirectory: () => void;
}

export const FacilitiesAndSpecialtiesShowcase: React.FC<FacilitiesAndSpecialtiesShowcaseProps> = ({
  onScrollToDirectory,
}) => {
  // Share React Query keys with PublicNavbar, UnifiedSearchGateway, and DoctorDirectory
  const { data: departments = [] } = useQuery<PublicDepartment[]>({
    queryKey: ["public-departments"],
    queryFn: () => apiClient<PublicDepartment[]>("/public/departments"),
    staleTime: 5 * 60 * 1000,
  });

  const facilities: FacilityItem[] = [
    {
      title: "Specialist Doctors & OPD",
      description: "Senior consultants across 24+ clinical departments with live chamber schedules.",
      icon: Stethoscope,
      accentClass: "bg-teal-50 text-teal-700 border-teal-200",
      onClickAction: "SCROLL_DIRECTORY",
    },
    {
      title: "Advanced Pathology & Lab",
      description: "Automated diagnostics, MRI, CT Scan, Digital X-Ray & Ultrasonography.",
      icon: Microscope,
      accentClass: "bg-sky-50 text-sky-700 border-sky-200",
      href: "/lab-facilities",
    },
    {
      title: "Home Sample Collection",
      description: "Certified phlebotomist doorstep sample pickup with instant BDT estimate.",
      icon: TestTube,
      accentClass: "bg-teal-50 text-teal-700 border-teal-200",
      href: "/sample-collection",
    },
    {
      title: "Dedicated Nursing Care",
      description: "24/7 ward, ICU, and verified home nursing support shifts.",
      icon: HeartHandshake,
      accentClass: "bg-sky-50 text-sky-700 border-sky-200",
      href: "/nurses",
    },
    {
      title: "24/7 Emergency & ICU",
      description: "Round-the-clock trauma, cardiac emergency & critical care response.",
      icon: Siren,
      accentClass: "bg-teal-50 text-teal-700 border-teal-200",
      href: "/departments/accident-emergency",
    },
    {
      title: "Health Checkup Packages",
      description: "Preventive whole-body, cardiac, renal, and diabetic screening panels.",
      icon: ClipboardCheck,
      accentClass: "bg-sky-50 text-sky-700 border-sky-200",
      href: "/lab-facilities",
    },
    {
      title: "Online Digital Reports",
      description: "Instant lab report downloads & E-Prescription history via Patient Portal.",
      icon: FileText,
      accentClass: "bg-teal-50 text-teal-700 border-teal-200",
      href: "/login",
    },
    {
      title: "Clinical Departments Directory",
      description: "Browse all specialized medical, diagnostic, and surgical hospital units.",
      icon: Activity,
      accentClass: "bg-sky-50 text-sky-700 border-sky-200",
      href: "/departments",
    },
  ];

  const SPECIALTIES_PER_PAGE = 12;
  const [currentPage, setCurrentPage] = useState(0);
  const totalPages = Math.ceil(ALL_SPECIALTIES.length / SPECIALTIES_PER_PAGE);
  const paginatedSpecialties = ALL_SPECIALTIES.slice(
    currentPage * SPECIALTIES_PER_PAGE,
    (currentPage + 1) * SPECIALTIES_PER_PAGE
  );

  const handlePrevPage = () => setCurrentPage((p) => Math.max(p - 1, 0));
  const handleNextPage = () => setCurrentPage((p) => Math.min(p + 1, totalPages - 1));

  return (
    <section className="relative z-10 py-16 lg:py-20 bg-white border-t border-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full space-y-16">
        {/* Part 1: Comprehensive Healthcare & Diagnostic Facilities */}
        <div>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-700 mb-2">
                <Building2 className="w-4 h-4 text-teal-600" />
                <span>Hospital &amp; Diagnostic Services</span>
              </span>
              <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
                Comprehensive Healthcare &amp; Diagnostic Facilities
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Integrated specialist consultations, automated diagnostic labs, critical care, and digital patient services under one roof.
              </p>
            </div>

            <Link
              href="/departments"
              className="inline-flex items-center gap-2 text-sm font-bold text-teal-700 hover:text-teal-600 transition self-start md:self-auto shrink-0"
            >
              <span>All Hospital Services</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {facilities.map((item) => {
              const Icon = item.icon;
              const cardContent = (
                <>
                  <div>
                    <div
                      className={`w-12 h-12 rounded-2xl border flex items-center justify-center mb-4 group-hover:scale-105 transition-transform ${item.accentClass}`}
                    >
                      <Icon className="w-6 h-6" />
                    </div>
                    <h3 className="text-base font-extrabold text-slate-900 group-hover:text-teal-700 transition leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-teal-700 group-hover:text-teal-600">
                    <span>Explore</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </div>
                </>
              );

              const cardClass =
                "group text-left bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:-translate-y-1 hover:shadow-lg hover:border-teal-300 transition-all duration-200 flex flex-col justify-between cursor-pointer";

              if (item.onClickAction === "SCROLL_DIRECTORY") {
                return (
                  <button
                    key={item.title}
                    type="button"
                    onClick={onScrollToDirectory}
                    className={cardClass}
                  >
                    {cardContent}
                  </button>
                );
              }

              return (
                <Link
                  key={item.title}
                  href={item.href || "/"}
                  className={cardClass}
                >
                  {cardContent}
                </Link>
              );
            })}
          </div>
        </div>

        {/* Part 2: Our Specialities Split Showcase */}
        <div className="pt-12 border-t border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Column: Consultation Portrait */}
            <div className="lg:col-span-4">
              <div className="relative rounded-2xl overflow-hidden shadow-md min-h-[480px]">
                <img
                  src="https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=800&q=80"
                  alt="Doctor-patient consultation at Mir Health"
                  className="w-full h-full object-cover object-center"
                  onError={(e) => {
                    e.currentTarget.src = "/images/medical-team.jpg";
                  }}
                />
              </div>
            </div>

            {/* Right Column: Our Specialities */}
            <div className="lg:col-span-8 flex flex-col justify-between">
              <div>
                <h2 className="text-3xl font-bold text-slate-900 mb-5">Our Specialities</h2>

                {/* 4-Column × 3-Row Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {paginatedSpecialties.map((spec) => {
                    const Icon = spec.icon;
                    return (
                      <Link
                        key={spec.slug}
                        href={`/departments/${spec.slug}`}
                        className="flex h-[150px] w-full flex-col items-center justify-center space-y-4 rounded-xl border border-slate-200/80 px-3 py-4 text-center transition-all duration-200 group bg-[#F7FAFF] text-slate-800 hover:bg-[#0A3161] hover:border-[#0A3161] hover:shadow-lg"
                      >
                        <div className="flex items-center justify-center">
                          <Icon className="w-9 h-9 text-[#0A3161] group-hover:text-white transition-colors" />
                        </div>
                        <h3 className="text-sm font-semibold leading-snug text-slate-800 group-hover:text-white transition-colors">
                          {spec.name}
                        </h3>
                      </Link>
                    );
                  })}
                </div>
              </div>

              {/* Bottom Controls Row */}
              <div className="flex items-center justify-between gap-4 pt-6 mt-auto">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrevPage}
                    disabled={currentPage === 0}
                    className="w-10 h-10 rounded-full border border-slate-200 bg-white text-slate-600 flex items-center justify-center text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-50 transition shadow-sm"
                  >
                    <span className="text-slate-700">←</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNextPage}
                    disabled={currentPage === totalPages - 1}
                    className="w-10 h-10 rounded-full border border-slate-200 bg-white text-slate-600 flex items-center justify-center text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-50 transition shadow-sm"
                  >
                    <span className="text-slate-700">→</span>
                  </button>
                </div>
                <Link
                  href="/departments"
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#0A3161] hover:bg-teal-800 text-white font-medium transition"
                >
                  <span>View All Specialities</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
