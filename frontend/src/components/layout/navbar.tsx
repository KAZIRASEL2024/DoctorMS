"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { useSidebar } from "@/lib/sidebar-context";
import { useBranding } from "@/lib/branding-context";
import { resolveImageUrl } from "@/lib/utils";
import { LogOut, Building, ShieldCheck, User as UserIcon, PhoneCall, Menu, X, Pin } from "lucide-react";

export const Navbar: React.FC = () => {
  const { user, activeMembership, currentRole, switchClinic, logout } = useAuth();
  const { isOpen, isMobileOpen, toggle, isPinned, togglePin } = useSidebar();
  const { settings } = useBranding();
  const [logoError, setLogoError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const mobileOpen = isMobileOpen ?? isOpen;

  useEffect(() => {
    setLogoError(false);
  }, [settings?.logo_url]);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.avatar_url]);

  const hospitalName = settings?.hospital_name?.trim() || activeMembership?.clinic_name?.trim() || "Mir Health";
  const resolvedLogoUrl = resolveImageUrl(settings?.logo_url);

  const profileHref =
    currentRole === "PATIENT"
      ? "/patient/profile"
      : currentRole === "DOCTOR"
      ? "/doctor/profile"
      : currentRole === "SUPER_ADMIN"
      ? "/dashboard/admin/profile"
      : "/dashboard/settings";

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

  return (
    <header className="h-14 sm:h-16 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between sticky top-0 z-30 shrink-0">
      <div className="flex items-center gap-2 sm:gap-4 min-w-0">
        {/* Mobile Hamburger Drawer Toggle (< lg) */}
        <button
          type="button"
          onClick={toggle}
          className="lg:hidden p-2 text-slate-700 hover:text-[var(--brand-primary)] rounded-xl hover:bg-[var(--brand-soft-tint)] hover:border-[var(--brand-primary)] active:scale-[0.99] transition-all duration-150 cursor-pointer shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center border border-slate-200 shadow-xs"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        {/* Desktop Sidebar Pin / Rail Toggle (lg+) */}
        <button
          type="button"
          onClick={togglePin}
          className={`hidden lg:flex p-2 rounded-lg transition-all duration-150 cursor-pointer items-center justify-center border active:scale-[0.99] ${
            isPinned
              ? "bg-[var(--brand-soft-tint)] text-[var(--brand-primary)] border-[var(--brand-primary)]/40 hover:brightness-95"
              : "text-slate-500 hover:text-[var(--brand-primary)] hover:bg-[var(--brand-soft-tint)] hover:border-[var(--brand-primary)] border-slate-200"
          }`}
          title={isPinned ? "Unpin sidebar (collapse to hover-rail)" : "Pin sidebar open"}
          aria-label={isPinned ? "Unpin sidebar" : "Pin sidebar"}
        >
          <Pin className={`w-4 h-4 transition-transform ${isPinned ? "rotate-45 text-[var(--brand-primary)]" : ""}`} />
        </button>

        {/* Dynamic Hospital / Clinic Branding */}
        <Link href={dashboardHomeHref} className="flex items-center gap-2 min-w-0 hover:opacity-90 transition" title={hospitalName}>
          {resolvedLogoUrl && !logoError ? (
            <img
              src={resolvedLogoUrl}
              alt={hospitalName}
              onError={() => setLogoError(true)}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg object-contain border border-slate-100 shadow-xs shrink-0"
            />
          ) : (
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100 shrink-0">
              <Building className="w-4 h-4" />
            </div>
          )}
          <span className="font-bold text-slate-900 text-xs sm:text-sm truncate max-w-[130px] sm:max-w-[200px]">
            {hospitalName}
          </span>
        </Link>

        {/* Multi-Clinic Switcher if multiple memberships */}
        {user && user.clinic_memberships && user.clinic_memberships.length > 1 && (
          <div className="hidden md:flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs shrink-0">
            <span className="text-slate-400">Branch:</span>
            <select
              value={activeMembership?.clinic_id || ""}
              onChange={(e) => switchClinic(e.target.value)}
              className="bg-transparent font-medium text-slate-700 outline-none cursor-pointer"
            >
              {user.clinic_memberships.map((m) => (
                <option key={m.clinic_id} value={m.clinic_id}>
                  {m.clinic_name} ({m.role})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Emergency Hotline Pill */}
        {settings?.emergency_hotline && (
          <a
            href={`tel:${settings.emergency_hotline}`}
            className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition shrink-0"
          >
            <PhoneCall className="w-3 h-3 text-rose-600 animate-pulse" />
            <span>24/7 Hotline: {settings.emergency_hotline}</span>
          </a>
        )}
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {/* Role Badge */}
        <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
          <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          <span>{currentRole || "STAFF"}</span>
        </span>

        {/* User Info & Profile Link */}
        <Link
          href={profileHref}
          className="flex items-center gap-2 p-1 sm:p-1.5 rounded-lg border border-transparent hover:bg-[var(--brand-soft-tint)] hover:border-[var(--brand-primary)]/40 hover:text-[var(--brand-primary)] transition-all duration-150 cursor-pointer shrink-0 group"
          title="View & Edit Profile"
        >
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs overflow-hidden shrink-0">
            {user?.avatar_url && !avatarError ? (
              <img
                src={resolveImageUrl(user.avatar_url)}
                alt="Avatar"
                onError={() => setAvatarError(true)}
                className="w-full h-full object-cover"
              />
            ) : user?.first_name ? (
              user.first_name[0]
            ) : (
              <UserIcon className="w-3.5 h-3.5" />
            )}
          </div>
          <div className="hidden md:block text-left">
            <div className="text-xs font-bold text-slate-900 leading-tight">
              {user ? `${user.first_name} ${user.last_name}` : "User"}
            </div>
            <div className="text-[11px] text-slate-600 leading-tight truncate max-w-[140px]">
              {user?.email}
            </div>
          </div>
        </Link>

        {/* Logout */}
        <button
          onClick={logout}
          title="Sign out"
          className="p-1.5 sm:p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors shrink-0 min-h-[36px] min-w-[36px] flex items-center justify-center"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
