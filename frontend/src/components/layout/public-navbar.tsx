"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useBranding } from "@/lib/branding-context";
import { apiClient } from "@/lib/api-client";
import { BackButton } from "@/components/ui/back-button";
import { resolveImageUrl } from "@/lib/utils";
import {
  Stethoscope,
  Menu,
  X,
  ArrowRight,
  Users,
  Activity,
  FlaskConical,
  Home,
  Info,
  ChevronDown,
  LayoutGrid,
  HeartPulse,
  Brain,
  Bone,
  Baby,
  Ear,
  Sparkles,
  Microscope,
  Droplets,
  Syringe,
  Ambulance,
} from "lucide-react";

const getDepartmentIcon = (slug: string) => {
  if (slug.includes("cardio")) return HeartPulse;
  if (slug.includes("neuro")) return Brain;
  if (slug.includes("ortho")) return Bone;
  if (slug.includes("gynae") || slug.includes("pedia")) return Baby;
  if (slug.includes("ent")) return Ear;
  if (slug.includes("dermat")) return Sparkles;
  if (slug.includes("radiolog") || slug.includes("hemat")) return Microscope;
  if (slug.includes("urol") || slug.includes("nephr")) return Droplets;
  if (slug.includes("diabet")) return Syringe;
  if (slug.includes("emergency") || slug.includes("icu")) return Ambulance;
  if (slug.includes("gastro") || slug.includes("pulmon")) return Activity;
  return Stethoscope;
};

interface WebsiteSettings {
  hospital_name: string;
  tagline?: string;
  logo_url?: string | null;
}

interface PublicDepartment {
  name: string;
  slug: string;
  doctor_count: number;
  doctors: any[];
}

interface PublicNavbarProps {
  settings?: WebsiteSettings | null;
  showBack?: boolean;
}

export const PublicNavbar: React.FC<PublicNavbarProps> = ({ settings: propSettings, showBack = false }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [deptOpen, setDeptOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aboutTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pathname = usePathname();
  const { settings: contextSettings } = useBranding();

  const { data: departments = [] } = useQuery<PublicDepartment[]>({
    queryKey: ["public-departments"],
    queryFn: () => apiClient<PublicDepartment[]>("/public/departments"),
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    setMobileMenuOpen(false);
    setDeptOpen(false);
    setAboutOpen(false);
  }, [pathname]);

  useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (aboutTimer.current) clearTimeout(aboutTimer.current);
  }, []);

  const openDept = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setDeptOpen(true);
  };
  const closeDeptDelayed = () => {
    closeTimer.current = setTimeout(() => setDeptOpen(false), 120);
  };

  const openAbout = () => {
    if (aboutTimer.current) clearTimeout(aboutTimer.current);
    setAboutOpen(true);
  };
  const closeAboutDelayed = () => {
    aboutTimer.current = setTimeout(() => setAboutOpen(false), 120);
  };

  const settings = propSettings || contextSettings;
  const hospitalName = settings?.hospital_name?.trim() || "Mir Health";
  const tagline = settings?.tagline?.trim() || "Smart EMR & Patient Management";
  const resolvedLogoUrl = resolveImageUrl(settings?.logo_url);

  useEffect(() => {
    setLogoError(false);
  }, [settings?.logo_url]);

  const navItemClass = (active: boolean) =>
    `px-3 py-2 rounded-lg cursor-pointer transition-all duration-150 whitespace-nowrap shrink-0 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] ${
      active ? "text-[var(--brand-primary)] bg-[var(--brand-soft-tint)] font-bold" : ""
    } text-[15px] font-semibold text-slate-800`;

  return (
    <>
      <header className="sticky top-0 z-[100] bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-xs shrink-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full h-16 sm:h-20 flex items-center justify-between gap-4">
          {/* Left: Brand + optional Back button */}
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            {showBack && <BackButton fallbackHref="/" label="Home" />}
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                window.location.href = "/";
              }}
              className="flex items-center gap-3 group shrink-0"
            >
              {resolvedLogoUrl && !logoError ? (
                <img
                  src={resolvedLogoUrl}
                  alt={hospitalName}
                  onError={() => setLogoError(true)}
                  className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl object-contain border border-slate-200 shadow-xs shrink-0"
                />
              ) : (
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shadow-emerald-600/20 group-hover:scale-105 transition-transform shrink-0">
                  <Stethoscope className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
              )}
              <div className="shrink-0">
                <span className="text-xl font-bold text-brand-primary leading-tight whitespace-nowrap block">
                  {hospitalName}
                </span>
                <span className="text-xs font-medium text-slate-600 leading-tight whitespace-nowrap block">
                  {tagline}
                </span>
              </div>
            </a>
          </div>

          {/* Desktop Nav Links */}
          <nav className="hidden lg:flex items-center gap-6 text-slate-600 whitespace-nowrap">
            <Link href="/" className={navItemClass(pathname === "/")}>
              <span className="flex items-center gap-2"><Home className="w-5 h-5" /> Home</span>
            </Link>
            {/* About Us with hover dropdown */}
            <div
              className="relative"
              onMouseEnter={openAbout}
              onMouseLeave={closeAboutDelayed}
            >
              <button
                type="button"
                onClick={() => setAboutOpen((o) => !o)}
                className={`px-3 py-2 rounded-lg cursor-pointer transition-all duration-150 flex items-center gap-2 whitespace-nowrap shrink-0 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] text-[15px] font-semibold text-slate-800 ${
                  pathname.startsWith("/about") ? "text-[var(--brand-primary)] bg-[var(--brand-soft-tint)] font-bold" : ""
                }`}
                aria-haspopup="true"
                aria-expanded={aboutOpen}
              >
                <span className="flex items-center gap-2"><Info className="w-5 h-5" /> About Us</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${aboutOpen ? "rotate-180" : ""}`} />
              </button>

              <div
                className={`absolute left-0 top-full pt-3 w-64 transition-all duration-150 ${
                  aboutOpen ? "visible opacity-100" : "invisible opacity-0"
                }`}
              >
                <div
                  style={{ backgroundColor: "#ffffff" }}
                  className="rounded-xl bg-white text-slate-900 shadow-[0_20px_50px_rgba(15,23,42,0.14)] border border-slate-100 z-[100] overflow-hidden p-1.5"
                >
                  {[
                    { label: "MD's Message", href: "/about#md-message" },
                    { label: "Mission, Vision & Values", href: "/about#mission-vision" },
                    { label: "Management Team", href: "/about#management-team" },
                    { label: "Career", href: "/about#career" },
                  ].map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setAboutOpen(false)}
                      className="block px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-teal-50/80 hover:text-teal-700 transition-all"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
            <Link href="/specialties" className={navItemClass(pathname === "/specialties")}>
              <span className="flex items-center gap-2"><Stethoscope className="w-5 h-5" /> Doctors</span>
            </Link>

            {/* Departments with 4-column hover mega-menu */}
            <div
              className="relative"
              onMouseEnter={openDept}
              onMouseLeave={closeDeptDelayed}
            >
              <button
                type="button"
                onClick={() => setDeptOpen((o) => !o)}
                className={`px-3 py-2 rounded-lg cursor-pointer transition-all duration-150 flex items-center gap-2 whitespace-nowrap shrink-0 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] text-[15px] font-semibold text-slate-800 ${
                  pathname.startsWith("/departments") ? "text-[var(--brand-primary)] bg-[var(--brand-soft-tint)] font-bold" : ""
                }`}
                aria-haspopup="true"
                aria-expanded={deptOpen}
              >
                <span className="flex items-center gap-2"><LayoutGrid className="w-5 h-5" /> Departments</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${deptOpen ? "rotate-180" : ""}`} />
              </button>

              {/* Hover bridge + mega-menu */}
              <div
                className={`absolute left-1/2 -translate-x-1/2 top-full pt-3 w-[min(92vw,900px)] transition-all duration-150 ${
                  deptOpen ? "visible opacity-100" : "invisible opacity-0"
                }`}
              >
                <div
                  style={{ backgroundColor: "#ffffff" }}
                  className="rounded-2xl bg-white text-slate-900 shadow-[0_20px_50px_rgba(15,23,42,0.14)] border border-slate-100 z-[100] overflow-hidden"
                >
                  <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {departments.slice(0, 24).map((dept) => {
                      const DeptIcon = getDepartmentIcon(dept.slug);
                      return (
                        <Link
                          key={dept.slug}
                          href={`/departments/${dept.slug}`}
                          onClick={() => setDeptOpen(false)}
                          className="p-2.5 rounded-xl hover:bg-teal-50/80 transition-all group flex items-center gap-3"
                        >
                          <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 group-hover:bg-teal-600 group-hover:text-white transition-colors flex items-center justify-center shrink-0">
                            <DeptIcon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-800 group-hover:text-teal-700 leading-tight truncate">
                              {dept.name}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                              {dept.doctor_count} {dept.doctor_count === 1 ? "Doctor" : "Doctors"}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                  <div className="border-t border-slate-100 bg-slate-50/80 px-5 py-3 flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">
                      Browse all clinical departments &amp; specialists
                    </span>
                    <Link
                      href="/departments"
                      onClick={() => setDeptOpen(false)}
                      className="text-xs font-bold text-teal-700 hover:text-teal-800 hover:underline flex items-center gap-1"
                    >
                      View All Departments <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            <Link href="/lab-facilities" className={navItemClass(pathname === "/lab-facilities")}>
              <span className="flex items-center gap-2"><FlaskConical className="w-5 h-5" /> Lab Facilities</span>
            </Link>
            <Link href="/nurses" className={navItemClass(pathname === "/nurses")}>
              <span className="flex items-center gap-2"><Users className="w-5 h-5" /> Nurse</span>
            </Link>
          </nav>

          {/* Right: Deep-Navy Contact Button + Mobile Menu Trigger */}
          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/contact"
              className="hidden lg:inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white font-semibold text-[15px] shadow-sm transition whitespace-nowrap shrink-0"
            >
              <Activity className="w-5 h-5" />
              <span>Contact</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-700 hover:text-slate-900 rounded-xl hover:bg-slate-100 active:bg-slate-200 transition shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center border border-slate-200"
              aria-label="Open mobile navigation menu"
            >
              <Menu className="w-5 h-5 text-slate-800" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Out Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity duration-200"
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 right-0 z-50 w-72 max-w-[85vw] bg-white shadow-2xl flex flex-col justify-between p-5 border-l border-slate-200 animate-in slide-in-from-right duration-200">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5 min-w-0">
                  {resolvedLogoUrl && !logoError ? (
                    <img
                      src={resolvedLogoUrl}
                      alt={hospitalName}
                      onError={() => setLogoError(true)}
                      className="w-8 h-8 rounded-xl object-contain border border-slate-200 shadow-xs shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
                      <Stethoscope className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 truncate">{hospitalName}</div>
                    <div className="text-[10px] text-slate-500 truncate">Patient Navigation</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition min-h-[38px] min-w-[38px] flex items-center justify-center"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="mt-5 space-y-1.5">
                <Link href="/" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-base font-semibold text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition min-h-[44px]">
                  <Home className="w-5 h-5 text-emerald-600 shrink-0" /> <span>Home</span>
                </Link>
                <Link href="/about" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-base font-semibold text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition min-h-[44px]">
                  <Info className="w-5 h-5 text-emerald-600 shrink-0" /> <span>About Us</span>
                </Link>
                <Link href="/specialties" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-base font-semibold text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition min-h-[44px]">
                  <Stethoscope className="w-5 h-5 text-emerald-600 shrink-0" /> <span>Doctors</span>
                </Link>

                {/* Mobile departments accordion */}
                <div className="px-1">
                  <button
                    type="button"
                    onClick={() => setDeptOpen((o) => !o)}
                    className="w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-base font-semibold text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition min-h-[44px]"
                  >
                    <span className="flex items-center gap-3"><LayoutGrid className="w-5 h-5 text-emerald-600 shrink-0" /> Departments</span>
                    <ChevronDown className={`w-5 h-5 transition-transform ${deptOpen ? "rotate-180" : ""}`} />
                  </button>
                  {deptOpen && (
                    <div className="mt-1 ml-3 pl-3 border-l border-slate-200 space-y-0.5 max-h-64 overflow-y-auto">
                      {departments.map((dept) => (
                        <Link
                          key={dept.slug}
                          href={`/departments/${dept.slug}`}
                          onClick={() => setMobileMenuOpen(false)}
                          className="block px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)]"
                        >
                          {dept.name}
                        </Link>
                      ))}
                      <Link href="/departments" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-lg text-xs font-bold text-[var(--brand-primary)]">
                        View All Departments →
                      </Link>
                    </div>
                  )}
                </div>

                <Link href="/lab-facilities" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-base font-semibold text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition min-h-[44px]">
                  <FlaskConical className="w-5 h-5 text-emerald-600 shrink-0" /> <span>Lab Facilities</span>
                </Link>
                <Link href="/nurses" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-base font-semibold text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition min-h-[44px]">
                  <Users className="w-5 h-5 text-emerald-600 shrink-0" /> <span>Nurse</span>
                </Link>
                <Link href="/contact" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-base font-semibold text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition min-h-[44px]">
                  <Activity className="w-5 h-5 text-emerald-600 shrink-0" /> <span>Contact</span>
                </Link>
              </nav>
            </div>

            <div className="pt-5 border-t border-slate-100">
              <div className="text-[10px] text-slate-400 text-center">24/7 Clinical & Emergency Support</div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};