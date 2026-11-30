"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useBranding } from "@/lib/branding-context";
import { BackButton } from "@/components/ui/back-button";
import { resolveImageUrl } from "@/lib/utils";
import {
  Stethoscope,
  Building,
  Menu,
  X,
  ArrowRight,
  Tv,
  Users,
  FileText,
  Activity,
  LogIn,
  LogOut,
  FlaskConical,
} from "lucide-react";

interface WebsiteSettings {
  hospital_name: string;
  tagline?: string;
  logo_url?: string | null;
}

interface PublicNavbarProps {
  settings?: WebsiteSettings | null;
  showBack?: boolean;
}

export const PublicNavbar: React.FC<PublicNavbarProps> = ({ settings: propSettings, showBack = false }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const pathname = usePathname();
  const { user, currentRole, logout } = useAuth();
  const { settings: contextSettings, isLoading } = useBranding();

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

  // Auto-close drawer on pathname change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const settings = propSettings || contextSettings;
  const hospitalName = settings?.hospital_name;
  const tagline = settings?.tagline;

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs shrink-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between">
          {/* Left: Brand + optional Back button */}
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            {showBack && (
              <BackButton fallbackHref="/" label="Home" />
            )}
            <Link href="/" className="flex items-center gap-2.5 sm:gap-3 group min-w-0">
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
              <div className="min-w-0">
                <span className="font-bold text-sm sm:text-lg text-slate-900 tracking-tight leading-tight block truncate max-w-[170px] sm:max-w-[280px]">
                  {hospitalName || "Mir Health"}
                </span>
                <span className="text-[10px] sm:text-xs text-slate-600 font-medium leading-none block truncate max-w-[170px] sm:max-w-[280px]">
                  {tagline || "Smart EMR & Patient Management"}
                </span>
              </div>
            </Link>
          </div>

          {/* Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-6 lg:gap-8 text-sm font-medium text-slate-600">
            <Link
              href="/specialties"
              className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-all duration-150 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] ${pathname === "/specialties" ? "text-[var(--brand-primary)] bg-[var(--brand-soft-tint)] font-bold" : ""}`}
            >
              Specialties
            </Link>
            <Link
              href="/nurses"
              className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-all duration-150 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] ${pathname === "/nurses" ? "text-[var(--brand-primary)] bg-[var(--brand-soft-tint)] font-bold" : ""}`}
            >
              Nurses
            </Link>
            <Link
              href="/lab-facilities"
              className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-all duration-150 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] ${pathname === "/lab-facilities" ? "text-[var(--brand-primary)] bg-[var(--brand-soft-tint)] font-bold" : ""}`}
            >
              Lab Facilities
            </Link>
            <Link
              href="/queue/display"
              className="px-2.5 py-1.5 rounded-lg cursor-pointer transition-all duration-150 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] flex items-center gap-1.5"
            >
              <span>Live Queue TV</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-700 font-bold border border-emerald-200">
                LIVE
              </span>
            </Link>
          </nav>

          {/* Right Action CTAs */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {user ? (
              <>
                <Link
                  href={dashboardHref}
                  className="btn-brand-primary px-3.5 sm:px-5 py-2 sm:py-2.5 bg-emerald-600 text-white font-semibold rounded-xl text-xs sm:text-sm shadow-sm shadow-emerald-600/20 hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer flex items-center gap-1.5 min-h-[40px] whitespace-nowrap"
                >
                  <span>Go to Dashboard</span>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 hover:border-rose-300 rounded-xl transition-all duration-150 active:scale-[0.99] cursor-pointer border border-rose-200"
                  title="Sign out of current session"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <>
                {/* Desktop Action CTAs */}
                <Link
                  href="/login"
                  className="hidden sm:inline-flex px-3.5 py-2 text-sm font-semibold text-slate-700 hover:text-[var(--brand-primary)] hover:bg-[var(--brand-soft-tint)] border border-transparent hover:border-[var(--brand-primary)]/40 rounded-xl transition-all duration-150 cursor-pointer"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="btn-brand-primary px-3.5 sm:px-5 py-2 sm:py-2.5 bg-emerald-600 text-white font-semibold rounded-xl text-xs sm:text-sm shadow-sm shadow-emerald-600/20 hover:brightness-110 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer flex items-center gap-1.5 min-h-[40px] whitespace-nowrap"
                >
                  <span>Patient Portal</span>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </Link>
              </>
            )}

            {/* Mobile Hamburger Drawer Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 text-slate-700 hover:text-slate-900 rounded-xl hover:bg-slate-100 active:bg-slate-200 transition shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center border border-slate-200"
              aria-label="Open mobile navigation menu"
            >
              <Menu className="w-5 h-5 text-slate-800" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Out Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          {/* Dark Semi-Transparent Backdrop */}
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity duration-200"
            aria-hidden="true"
          />

          {/* Slide-Out Drawer Panel */}
          <div className="fixed inset-y-0 right-0 z-50 w-72 max-w-[85vw] bg-white shadow-2xl flex flex-col justify-between p-5 border-l border-slate-200 animate-in slide-in-from-right duration-200">
            {/* Drawer Header */}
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
                    <div className="font-bold text-sm text-slate-900 truncate">
                      {hospitalName || "Mir Health"}
                    </div>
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

              {/* Drawer Navigation Links */}
              <nav className="mt-5 space-y-1.5">
                <Link
                  href="/specialties"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold cursor-pointer transition-all duration-150 ease-out min-h-[44px] ${pathname === "/specialties"
                    ? "bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] border border-[var(--brand-primary)]/40"
                    : "text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] hover:border-l-4 hover:border-[var(--brand-primary)]"
                    }`}
                >
                  <Activity className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Specialties</span>
                </Link>

                <Link
                  href="/nurses"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold cursor-pointer transition-all duration-150 ease-out min-h-[44px] ${pathname === "/nurses"
                    ? "bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] border border-[var(--brand-primary)]/40"
                    : "text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] hover:border-l-4 hover:border-[var(--brand-primary)]"
                    }`}
                >
                  <Users className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Nurses</span>
                </Link>

                <Link
                  href="/lab-facilities"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold cursor-pointer transition-all duration-150 ease-out min-h-[44px] ${pathname === "/lab-facilities"
                    ? "bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] border border-[var(--brand-primary)]/40"
                    : "text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] hover:border-l-4 hover:border-[var(--brand-primary)]"
                    }`}
                >
                  <FlaskConical className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Lab Facilities</span>
                </Link>

                <Link
                  href="/queue/display"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-semibold text-slate-700 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)] hover:border-l-4 hover:border-[var(--brand-primary)] cursor-pointer transition-all duration-150 ease-out min-h-[44px]"
                >
                  <div className="flex items-center gap-3">
                    <Tv className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Live Queue TV</span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-700 font-bold border border-emerald-200">
                    LIVE
                  </span>
                </Link>
              </nav>
            </div>

            {/* Drawer Footer Actions */}
            <div className="pt-5 border-t border-slate-100 space-y-2.5">
              {user ? (
                <>
                  <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-xl">
                    <p className="text-xs font-bold text-emerald-900 truncate">
                      {user.first_name} {user.last_name}
                    </p>
                    <p className="text-[10px] text-emerald-700 truncate">{user.email}</p>
                    <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-200/80 text-emerald-800">
                      {currentRole || "AUTHENTICATED"}
                    </span>
                  </div>

                  <Link
                    href={dashboardHref}
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl text-xs sm:text-sm text-center flex items-center justify-center gap-2 shadow-xs transition min-h-[42px]"
                  >
                    <span>Go to Dashboard</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      logout();
                    }}
                    className="w-full py-2 px-4 text-rose-600 hover:bg-rose-50 border border-rose-200 font-semibold rounded-xl text-xs sm:text-sm text-center flex items-center justify-center gap-2 transition min-h-[40px]"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Logout</span>
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl text-xs sm:text-sm text-center flex items-center justify-center gap-2 transition min-h-[42px]"
                  >
                    <LogIn className="w-4 h-4 text-slate-600" />
                    <span>Sign In to Portal</span>
                  </Link>

                  <Link
                    href="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl text-xs sm:text-sm text-center flex items-center justify-center gap-2 shadow-xs transition min-h-[42px]"
                  >
                    <span>Patient Portal & Appointments</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </>
              )}

              <div className="text-[10px] text-slate-400 text-center pt-1">
                24/7 Clinical & Emergency Support
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
