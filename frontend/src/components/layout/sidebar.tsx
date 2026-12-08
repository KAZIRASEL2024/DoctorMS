"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useSidebar } from "@/lib/sidebar-context";
import { useBranding } from "@/lib/branding-context";
import { useThemeCustomizer } from "@/context/ThemeCustomizerContext";
import { resolveImageUrl } from "@/lib/utils";
import {
  Calendar,
  Users,
  UserPlus,
  Clock,
  FileText,
  CreditCard,
  Settings,
  Activity,
  Stethoscope,
  Building2,
  Tv,
  Bed,
  ShieldCheck,
  HeartPulse,
  UserCog,
  Pin,
  X,
  FlaskConical,
  Receipt,
  Inbox,
} from "lucide-react";

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
}

export const Sidebar: React.FC = () => {
  const pathname = usePathname();
  const { user, currentRole } = useAuth();
  const effectiveRole = (currentRole || user?.role || user?.system_role || "").toUpperCase();
  const { isOpen, isMobileOpen, close, isPinned, togglePin } = useSidebar();
  const { settings } = useBranding();
  const { prefs } = useThemeCustomizer();

  // Desktop hover state for mini-rail expand
  const [isHovered, setIsHovered] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const hospitalName = settings?.hospital_name?.trim() || "Mir Health";
  const resolvedLogoUrl = resolveImageUrl(settings?.logo_url);

  useEffect(() => {
    setLogoError(false);
  }, [settings?.logo_url]);

  // Mobile drawer open state
  const mobileOpen = isMobileOpen ?? isOpen;
  const sidebarType = prefs.sidebarType;

  // Desktop-specific expanded state (Default keeps sidebar expanded; Minimal collapses until hovered/pinned)
  const isDesktopExpanded = sidebarType === "default" || isHovered || isPinned;

  // Unified boolean: show labels on mobile when drawer is open, or on desktop when hovered/pinned/default
  const showLabels = mobileOpen || isDesktopExpanded;

  // Active role dashboard home destination (prevents kicking user back to public "/")
  const dashboardHomeHref =
    currentRole === "SUPER_ADMIN" || currentRole === "CLINIC_ADMIN" || currentRole === "ADMIN"
      ? "/dashboard/admin"
      : currentRole === "ACCOUNTANT"
      ? "/dashboard/accounts"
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

  // Close mobile drawer on route change
  useEffect(() => {
    close();
  }, [pathname]);

  // Role-specific navigation items
  let navItems: NavItem[] = [];

  if (currentRole === "SUPER_ADMIN" || currentRole === "CLINIC_ADMIN") {
    navItems = [
      { label: "Dashboard", href: "/dashboard/admin", icon: Activity },
      { label: "Staff & Doctors", href: "/dashboard/admin/staff", icon: Users },
      { label: "Patients", href: "/dashboard/patients", icon: UserPlus },
      { label: "Appointments", href: "/dashboard/appointments", icon: Calendar },
      { label: "Live Queue", href: "/dashboard/receptionist", icon: Clock },
      { label: "Lab Facilities (Tests)", href: "/dashboard/admin/lab-tests", icon: FlaskConical },
      { label: "Lab Reports (EMR)", href: "/dashboard/lab-reports", icon: FileText },
      { label: "Hospital Units (Bed/Cabin/ICU/CCU)", href: "/dashboard/units", icon: Bed },
      { label: "Accounts & Receipts", href: "/dashboard/accounts", icon: Receipt },
      { label: "Billing & Invoices", href: "/dashboard/billing", icon: CreditCard },
      { label: "Website & Logo CMS", href: "/admin/website-settings", icon: Settings },
      { label: "Clinic Profile", href: "/dashboard/settings", icon: Building2 },
      { label: "Admin Profile", href: "/dashboard/admin/profile", icon: UserCog },
      { label: "Audit Logs", href: "/dashboard/admin/audit", icon: ShieldCheck },
      { label: "Inquiries & Complaints", href: "/dashboard/admin/inquiries", icon: Inbox },
    ];
  } else if (currentRole === "DOCTOR") {
    navItems = [
      { label: "Clinical Queue", href: "/dashboard/doctor", icon: Stethoscope },
      { label: "Live Queue TV", href: "/dashboard/doctor/queue", icon: Tv },
      { label: "Hospital Units (Bed/Cabin/ICU/CCU)", href: "/dashboard/units", icon: Bed },
      { label: "My Schedule", href: "/dashboard/doctor/schedule", icon: Calendar },
      { label: "Patients EMR", href: "/dashboard/patients", icon: Users },
      { label: "E-Prescriptions", href: "/dashboard/prescriptions", icon: FileText },
      { label: "Doctor Profile", href: "/doctor/profile", icon: Users },
    ];
  } else if (currentRole === "PATIENT") {
    navItems = [
      { label: "Patient Portal", href: "/patient/dashboard", icon: Activity },
      { label: "Live Queue TV", href: "/dashboard/patient/queue", icon: Tv },
      { label: "Book Appointment", href: "/dashboard/appointments/book", icon: Calendar },
      { label: "Book Lab Tests", href: "/patient/lab-tests", icon: FlaskConical },
      { label: "Home Care Nurses", href: "/patient/nurses", icon: Users },
      { label: "Diagnostic Lab Reports", href: "/patient/lab-reports", icon: FlaskConical },
      { label: "My Prescriptions", href: "/dashboard/prescriptions", icon: FileText },
      { label: "My Bills & Receipts", href: "/patient/bills", icon: CreditCard },
      { label: "My Profile", href: "/patient/profile", icon: Users },
    ];
  } else if (currentRole === "NURSE") {
    navItems = [
      { label: "Nurse Dashboard", href: "/dashboard/nurse", icon: Activity },
      { label: "My Patient Bookings", href: "/dashboard/nurse", icon: Calendar },
      { label: "Nurse Profile & DP", href: "/dashboard/nurse/profile", icon: Users },
      { label: "Public Directory", href: "/nurses", icon: HeartPulse },
    ];
  } else if (effectiveRole === "ACCOUNTANT" || currentRole === "ACCOUNTANT") {
    navItems = [
      { label: "Accounts Desk", href: "/dashboard/accounts", icon: Receipt },
      { label: "Generate Sector Bill", href: "/dashboard/billing", icon: CreditCard },
      { label: "Paid Receipts & Refunds", href: "/dashboard/accounts?filter=paid", icon: ShieldCheck },
    ];
  } else if (currentRole === "LAB_ASSISTANT") {
    navItems = [
      { label: "Diagnostic Lab Reports", href: "/dashboard/lab-reports", icon: FlaskConical },
      { label: "Lab Facilities & Tests", href: "/dashboard/admin/lab-tests", icon: FlaskConical },
      { label: "Patients Directory", href: "/dashboard/patients", icon: Users },
      { label: "Hospital Units", href: "/dashboard/units", icon: Bed },
    ];
  } else {
    // RECEPTIONIST default
    navItems = [
      { label: "Live Waiting Room", href: "/dashboard/receptionist", icon: Clock },
      { label: "Book Appointment", href: "/dashboard/appointments/book", icon: Calendar },
      { label: "Book Lab Tests", href: "/lab-facilities", icon: FlaskConical },
      { label: "Accounts & Receipts", href: "/dashboard/accounts", icon: Receipt },
      { label: "Register Patient", href: "/dashboard/patients/new", icon: UserPlus },
      { label: "Hospital Units", href: "/dashboard/units", icon: Bed },
      { label: "Billing Desk", href: "/dashboard/billing", icon: CreditCard },
      { label: "TV Display Board", href: "/queue/display", icon: Tv },
    ];
  }

  return (
    <>
      {/* Mobile Drawer Backdrop Overlay (< lg) */}
      {mobileOpen && (
        <div
          onClick={close}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden transition-opacity duration-200"
          aria-hidden="true"
        />
      )}

      {/* Horizontal Top Navigation Strip when sidebarType === "horizontal" (lg+) */}
      {sidebarType === "horizontal" && (
        <nav
          aria-label="Horizontal navigation"
          className="hidden lg:flex items-center justify-between gap-2 bg-slate-900 text-slate-100 border-b border-slate-800 px-6 py-2.5 overflow-x-auto shrink-0 z-30"
        >
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={dashboardHomeHref}
              className="flex items-center gap-2 pe-3 border-e border-slate-700/80 hover:opacity-90"
            >
              <span className="font-bold text-sm text-white whitespace-nowrap">
                {hospitalName}
              </span>
            </Link>
            <div className="flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const [itemPath, itemQuery] = item.href.split("?");
                const currentSearch =
                  typeof window !== "undefined" ? window.location.search.replace(/^\?/, "") : "";
                const isActive = itemQuery
                  ? pathname === itemPath && currentSearch.includes(itemQuery)
                  : (pathname === itemPath && !currentSearch.includes("filter=paid")) ||
                    (itemPath !== "/dashboard" &&
                      itemPath !== "/dashboard/admin" &&
                      !itemQuery &&
                      pathname.startsWith(itemPath + "/"));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                      isActive
                        ? "bg-[var(--brand-primary)] text-white shadow-xs"
                        : "text-slate-300 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </nav>
      )}

      {/* Sidebar: Fixed slide-out drawer on mobile (< lg) / Hover-to-expand or Default Sidebar on Desktop (lg+) */}
      <aside
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`fixed inset-y-0 start-0 z-40 bg-slate-900 text-slate-100 flex flex-col min-h-screen border-e border-slate-800 transition-all duration-200 ease-out shrink-0 select-none ${
          sidebarType === "horizontal" ? "lg:hidden" : ""
        } ${
          mobileOpen
            ? "translate-x-0 w-64 sm:w-72 shadow-2xl"
            : "-translate-x-full rtl:translate-x-full w-64 sm:w-72"
        } lg:translate-x-0 rtl:lg:translate-x-0 ${
          isDesktopExpanded ? "lg:w-64 lg:shadow-2xl" : "lg:w-[72px]"
        }`}
      >
        {/* Top Branding Header */}
        <div
          className={`h-14 sm:h-16 flex items-center border-b border-slate-800 shrink-0 px-3.5 transition-all duration-200 ${
            showLabels ? "justify-between" : "lg:justify-center justify-between"
          }`}
        >
          <Link
            href={dashboardHomeHref}
            onClick={close}
            className={`flex items-center gap-3 min-w-0 hover:opacity-90 transition ${
              showLabels ? "w-auto justify-start" : "lg:justify-center w-auto"
            }`}
            title={hospitalName}
          >
            {resolvedLogoUrl && !logoError ? (
              <img
                src={resolvedLogoUrl}
                alt={hospitalName}
                onError={() => setLogoError(true)}
                className="w-9 h-9 rounded-xl object-contain bg-white/10 p-1 border border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-[var(--brand-primary)] text-white flex items-center justify-center shrink-0 shadow-xs">
                <Stethoscope className="w-5 h-5" />
              </div>
            )}

            {/* Hospital Name & Tagline */}
            <div
              className={`min-w-0 transition-all duration-200 ${
                showLabels
                  ? "opacity-100 w-auto max-w-[155px] sm:max-w-[170px]"
                  : "lg:opacity-0 lg:w-0 lg:max-w-0 lg:overflow-hidden opacity-100 w-auto"
              }`}
            >
              <span className="font-bold text-sm sm:text-base text-white tracking-tight truncate block whitespace-nowrap">
                {hospitalName}
              </span>
              <span className="text-[10px] block text-slate-400 font-sans truncate whitespace-nowrap">
                {settings?.tagline || "Hospital SaaS"}
              </span>
            </div>
          </Link>

          {/* Mobile close button (< lg) */}
          <button
            type="button"
            onClick={close}
            className="lg:hidden p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Desktop Pin Toggle Button (visible when expanded on lg+) */}
          {isDesktopExpanded && (
            <button
              type="button"
              onClick={togglePin}
              title={isPinned ? "Unpin sidebar (collapse to hover-rail)" : "Pin sidebar open"}
              className="hidden lg:flex p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition items-center justify-center"
              aria-label={isPinned ? "Unpin sidebar" : "Pin sidebar"}
            >
              <Pin
                className={`w-4 h-4 transition-transform ${
                  isPinned ? "text-emerald-400 rotate-45" : "text-slate-400"
                }`}
              />
            </button>
          )}
        </div>

        {/* Navigation Items List */}
        <nav className="flex-1 px-2.5 py-4 space-y-1.5 overflow-y-auto overflow-x-hidden">
          {navItems.map((item) => {
            const Icon = item.icon;
            const [itemPath, itemQuery] = item.href.split("?");
            const currentSearch =
              typeof window !== "undefined" ? window.location.search.replace(/^\?/, "") : "";
            const isActive = itemQuery
              ? pathname === itemPath && currentSearch.includes(itemQuery)
              : pathname === itemPath && !currentSearch.includes("filter=paid") ||
                (itemPath !== "/dashboard" &&
                  itemPath !== "/dashboard/admin" &&
                  !itemQuery &&
                  pathname.startsWith(itemPath + "/"));

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={close}
                title={!showLabels ? item.label : undefined}
                className={`group relative flex items-center rounded-xl cursor-pointer transition-all duration-150 ease-out min-h-[42px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] ${
                  showLabels
                    ? "px-3.5 py-2.5 gap-3 w-full justify-start"
                    : "lg:w-11 lg:h-11 lg:p-0 lg:justify-center lg:mx-auto px-3.5 py-2.5 gap-3 w-full justify-start"
                } ${
                  isActive
                    ? "bg-[var(--brand-primary)] text-white shadow-sm font-semibold"
                    : "text-slate-300 hover:bg-white/15 hover:text-white hover:translate-x-1 hover:shadow-sm font-medium"
                }`}
              >
                {/* Crisp centered 20px Lucide icon */}
                <Icon className="w-5 h-5 shrink-0 transition-transform group-hover:scale-105" />

                {/* Text Label: always visible on mobile when open, and on expanded desktop */}
                <span
                  className={`text-sm whitespace-nowrap truncate transition-all duration-200 ${
                    showLabels
                      ? "opacity-100 w-auto max-w-[190px]"
                      : "lg:opacity-0 lg:w-0 lg:max-w-0 lg:overflow-hidden opacity-100 w-auto"
                  }`}
                >
                  {item.label}
                </span>

                {/* Sleek Tooltip Preview when Rail is Collapsed on Desktop */}
                {!showLabels && (
                  <div className="hidden lg:group-hover:flex absolute left-full ml-3 px-2.5 py-1 bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-xl whitespace-nowrap pointer-events-none z-50 border border-slate-700 animate-in fade-in duration-150">
                    {item.label}
                  </div>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Bottom Platform Tagline */}
        <div
          className={`p-3 border-t border-slate-800 text-[11px] font-medium text-slate-400 text-center shrink-0 transition-all duration-200 ${
            showLabels
              ? "opacity-100"
              : "lg:opacity-0 lg:h-0 lg:p-0 lg:overflow-hidden opacity-100"
          }`}
        >
          <span className="whitespace-nowrap">Doctor & Clinic Platform</span>
        </div>
      </aside>
    </>
  );
};
