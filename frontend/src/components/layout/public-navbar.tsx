"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-context";
import { useBranding } from "@/lib/branding-context";
import { apiClient } from "@/lib/api-client";
import { BackButton } from "@/components/ui/back-button";
import { resolveImageUrl } from "@/lib/utils";
import {
  Stethoscope,
  Menu,
  X,
  ArrowRight,
  Tv,
  Users,
  Activity,
  LogIn,
  LogOut,
  FlaskConical,
  Home,
  Info,
  ChevronDown,
  LayoutGrid,
} from "lucide-react";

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
  const [isDark, setIsDark] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aboutTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pathname = usePathname();
  const { user, currentRole, logout } = useAuth();
  const { settings: contextSettings } = useBranding();

  const { data: departments = [] } = useQuery<PublicDepartment[]>({
    queryKey: ["public-departments"],
    queryFn: () => apiClient<PublicDepartment[]>("/public/departments"),
    staleTime: 5 * 60 * 1000,
  });

  const dashboardHref =
    currentRole === "SUPER_ADMIN" || currentRole === "CLINIC_ADMIN" || currentRole === "ADMIN"
      ? "/dashboard/admin"
      : currentRole === "DOCTOR"
        ? "/dashboard/doctor"
        : currentRole === "NURSE"
          ? "/dashboard/nurse"
          : currentRole === "RECEPTIONIST"
            ? "/dashboard/receptionist"
            : currentRole === "LAB_ASSISTANT"
              ? "/dashboard/lab-reports"
              : currentRole === "PATIENT"
                ? "/patient/dashboard"
                : "/dashboard";

  useEffect(() => {
    setMobileMenuOpen(false);
    setDeptOpen(false);
    setAboutOpen(false);
  }, [pathname]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => setIsDark(mq.matches || document.documentElement.classList.contains("dark"));
    apply();
    mq.addEventListener?.("change", apply);
    return () => mq.removeEventListener?.("change", apply);
  }, []);

  const dropdownStyle: React.CSSProperties = { backgroundColor: isDark ? "#0f172a" : "#ffffff" };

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
  const hospitalName = settings?.hospital_name;
  const tagline = settings?.tagline;

  const navItemClass = (active: boolean) =>
    `px-2.5 py-1.5 rounded-lg cursor-pointer transition-all duration-150 whitespace-nowrap shrink-0 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] ${
      active ? "text-[var(--brand-primary)] bg-[var(--brand-soft-tint)] font-bold" : ""
    }`;

  return (
    <>
      <header className="sticky top-0 z-[100] bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-xs shrink-0">
        <div className="max-w-[1400px] mx-auto px-3 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-3">
          {/* Left: Brand + optional Back button */}
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            {showBack && <BackButton fallbackHref="/" label="Home" />}
            <Link href="/" className="flex items-center gap-2.5 sm:gap-3 group shrink-0">
              {settings?.logo_url && !logoError ? (
                <img
                  src={resolveImageUrl(settings.logo_url)}
                  alt={hospitalName || "Hospital"}
                  onError={() => setLogoError(true)}
                  className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl object-contain border border-slate-200 shadow-xs shrink-0"
                />
              ) : (
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shadow-emerald-600/20 group-hover:scale-105 transition-transform shrink-0">
                  <Stethoscope className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
              )}
              <div className="w-[155px] xl:w-[175px] overflow-hidden shrink-0">
                <span className="text-base font-bold text-slate-900 dark:text-white leading-tight whitespace-nowrap block">
                  {hospitalName || "Mir Health"}
                </span>
                <span className="text-[11px] leading-tight text-slate-500 dark:text-slate-400 truncate block">
                  {tagline || "Smart EMR & Patient Management"}
                </span>
              </div>
            </Link>
          </div>

          {/* Desktop Nav Links */}
          <nav className="hidden lg:flex items-center gap-3 xl:gap-5 text-sm font-medium text-slate-600 whitespace-nowrap">
            <Link href="/" className={navItemClass(pathname === "/")}>
              <span className="flex items-center gap-1.5"><Home className="w-4 h-4" /> Home</span>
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
                className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-all duration-150 flex items-center gap-1 whitespace-nowrap shrink-0 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] ${
                  pathname.startsWith("/about") ? "text-[var(--brand-primary)] bg-[var(--brand-soft-tint)] font-bold" : ""
                }`}
                aria-haspopup="true"
                aria-expanded={aboutOpen}
              >
                <span className="flex items-center gap-1.5"><Info className="w-4 h-4" /> About Us</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${aboutOpen ? "rotate-180" : ""}`} />
              </button>

              <div
                className={`absolute left-0 top-full pt-3 w-64 transition-all duration-150 ${
                  aboutOpen ? "visible opacity-100" : "invisible opacity-0"
                }`}
              >
                <div style={dropdownStyle} className="bg-white dark:bg-slate-900 opacity-100 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl z-[9999] overflow-hidden py-1.5">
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
                      className="block px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition-colors"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
            <Link href="/specialties" className={navItemClass(pathname === "/specialties")}>
              <span className="flex items-center gap-1.5"><Stethoscope className="w-4 h-4" /> Doctors</span>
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
                className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-all duration-150 flex items-center gap-1 whitespace-nowrap shrink-0 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] ${
                  pathname.startsWith("/departments") ? "text-[var(--brand-primary)] bg-[var(--brand-soft-tint)] font-bold" : ""
                }`}
                aria-haspopup="true"
                aria-expanded={deptOpen}
              >
                <span className="flex items-center gap-1.5"><LayoutGrid className="w-4 h-4" /> Departments</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${deptOpen ? "rotate-180" : ""}`} />
              </button>

              {/* Hover bridge + mega-menu */}
              <div
                className={`absolute left-1/2 -translate-x-1/2 top-full pt-3 w-[min(92vw,880px)] transition-all duration-150 ${
                  deptOpen ? "visible opacity-100" : "invisible opacity-0"
                }`}
              >
                <div style={dropdownStyle} className="bg-white dark:bg-slate-900 opacity-100 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl z-[9999] overflow-hidden">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 divide-slate-100">
                    {departments.slice(0, 24).map((dept, i) => (
                      <Link
                        key={dept.slug}
                        href={`/departments/${dept.slug}`}
                        onClick={() => setDeptOpen(false)}
                        className={`px-4 py-3 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition-colors group ${
                          i % 4 !== 0 ? "lg:border-l lg:border-slate-100" : ""
                        } ${i % 2 !== 0 ? "sm:border-l sm:border-slate-100 lg:border-l" : ""}`}
                      >
                        <div className="text-sm font-semibold text-slate-800 group-hover:text-[var(--brand-primary)] leading-tight">
                          {dept.name}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {dept.doctor_count} {dept.doctor_count === 1 ? "Doctor" : "Doctors"}
                        </div>
                      </Link>
                    ))}
                  </div>
                  <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 flex items-center justify-between">
                    <span className="text-xs text-slate-500">Browse all clinical departments & specialists</span>
                    <Link
                      href="/departments"
                      onClick={() => setDeptOpen(false)}
                      className="text-xs font-bold text-[var(--brand-primary)] hover:underline flex items-center gap-1"
                    >
                      View All Departments <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            <Link href="/lab-facilities" className={navItemClass(pathname === "/lab-facilities")}>
              <span className="flex items-center gap-1.5"><FlaskConical className="w-4 h-4" /> Lab Facilities</span>
            </Link>
            <Link href="/nurses" className={navItemClass(pathname === "/nurses")}>
              <span className="flex items-center gap-1.5"><Users className="w-4 h-4" /> Nurse</span>
            </Link>
            <Link href="/queue/display" className={navItemClass(pathname === "/queue/display")}>
              <span className="flex items-center gap-1.5"><Tv className="w-4 h-4" /> Live TV</span>
            </Link>
            <Link href="/contact" className={navItemClass(pathname === "/contact")}>
              <span className="flex items-center gap-1.5"><Activity className="w-4 h-4" /> Contact</span>
            </Link>
          </nav>

          {/* Right Action CTAs */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {user ? (
              <>
                <Link
                  href={dashboardHref}
                  className="btn-brand-primary px-3.5 sm:px-5 py-2 sm:py-2.5 bg-emerald-600 text-white font-semibold rounded-xl text-xs sm:text-sm shadow-sm shadow-emerald-600/20 hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer flex items-center gap-1.5 min-h-[40px] whitespace-nowrap shrink-0"
                >
                  <span>Go to Dashboard</span>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 hover:border-rose-300 rounded-xl transition-all duration-150 active:scale-[0.99] cursor-pointer border border-rose-200 whitespace-nowrap shrink-0"
                  title="Sign out of current session"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden sm:inline-flex px-3.5 py-2 text-sm font-semibold text-slate-700 hover:text-[var(--brand-primary)] hover:bg-[var(--brand-soft-tint)] border border-transparent hover:border-[var(--brand-primary)]/40 rounded-xl transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="btn-brand-primary px-3.5 sm:px-5 py-2 sm:py-2.5 bg-emerald-600 text-white font-semibold rounded-xl text-xs sm:text-sm shadow-sm shadow-emerald-600/20 hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer flex items-center gap-1.5 min-h-[40px] whitespace-nowrap shrink-0"
                >
                  <span>Patient Portal</span>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </Link>
              </>
            )}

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
                  {settings?.logo_url && !logoError ? (
                    <img
                      src={resolveImageUrl(settings.logo_url)}
                      alt={hospitalName || "Hospital"}
                      onError={() => setLogoError(true)}
                      className="w-8 h-8 rounded-xl object-contain border border-slate-200 shadow-xs shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
                      <Stethoscope className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 truncate">{hospitalName || "Mir Health"}</div>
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
                <Link href="/" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition min-h-[44px]">
                  <Home className="w-4 h-4 text-emerald-600 shrink-0" /> <span>Home</span>
                </Link>
                <Link href="/specialties" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition min-h-[44px]">
                  <Stethoscope className="w-4 h-4 text-emerald-600 shrink-0" /> <span>Doctors</span>
                </Link>

                {/* Mobile departments accordion */}
                <div className="px-1">
                  <button
                    type="button"
                    onClick={() => setDeptOpen((o) => !o)}
                    className="w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-semibold text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition min-h-[44px]"
                  >
                    <span className="flex items-center gap-3"><LayoutGrid className="w-4 h-4 text-emerald-600 shrink-0" /> Departments</span>
                    <ChevronDown className={`w-4 h-4 transition-transform ${deptOpen ? "rotate-180" : ""}`} />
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

                <Link href="/lab-facilities" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition min-h-[44px]">
                  <FlaskConical className="w-4 h-4 text-emerald-600 shrink-0" /> <span>Lab Facilities</span>
                </Link>
                <Link href="/nurses" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition min-h-[44px]">
                  <Users className="w-4 h-4 text-emerald-600 shrink-0" /> <span>Nurse (Home Care)</span>
                </Link>
                <Link href="/contact" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition min-h-[44px]">
                  <Activity className="w-4 h-4 text-emerald-600 shrink-0" /> <span>Contact</span>
                </Link>
                <Link href="/queue/display" onClick={() => setMobileMenuOpen(false)} className="flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-semibold text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] transition min-h-[44px]">
                  <div className="flex items-center gap-3"><Tv className="w-4 h-4 text-emerald-600 shrink-0" /> <span>Live Queue TV</span></div>
                  <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-700 font-bold border border-emerald-200">LIVE</span>
                </Link>
              </nav>
            </div>

            <div className="pt-5 border-t border-slate-100 space-y-2.5">
              {user ? (
                <>
                  <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-xl">
                    <p className="text-xs font-bold text-emerald-900 truncate">{user.first_name} {user.last_name}</p>
                    <p className="text-[10px] text-emerald-700 truncate">{user.email}</p>
                    <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-200/80 text-emerald-800">{currentRole || "AUTHENTICATED"}</span>
                  </div>
                  <Link href={dashboardHref} onClick={() => setMobileMenuOpen(false)} className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl text-xs sm:text-sm text-center flex items-center justify-center gap-2 shadow-xs transition min-h-[42px]">
                    <span>Go to Dashboard</span> <ArrowRight className="w-4 h-4" />
                  </Link>
                  <button type="button" onClick={() => { setMobileMenuOpen(false); logout(); }} className="w-full py-2 px-4 text-rose-600 hover:bg-rose-50 border border-rose-200 font-semibold rounded-xl text-xs sm:text-sm text-center flex items-center justify-center gap-2 transition min-h-[40px]">
                    <LogOut className="w-4 h-4" /> <span>Logout</span>
                  </button>
                </>
              ) : (
                <>
                  <Link href="/login" onClick={() => setMobileMenuOpen(false)} className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl text-xs sm:text-sm text-center flex items-center justify-center gap-2 transition min-h-[42px]">
                    <LogIn className="w-4 h-4 text-slate-600" /> <span>Sign In to Portal</span>
                  </Link>
                  <Link href="/register" onClick={() => setMobileMenuOpen(false)} className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl text-xs sm:text-sm text-center flex items-center justify-center gap-2 shadow-xs transition min-h-[42px]">
                    <span>Patient Portal & Appointments</span> <ArrowRight className="w-4 h-4" />
                  </Link>
                </>
              )}
              <div className="text-[10px] text-slate-400 text-center pt-1">24/7 Clinical & Emergency Support</div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};