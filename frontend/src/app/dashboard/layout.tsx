"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useSidebar } from "@/lib/sidebar-context";
import { useThemeCustomizer } from "@/context/ThemeCustomizerContext";
import { Sidebar } from "@/components/layout/sidebar";
import { Navbar } from "@/components/layout/navbar";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, token, isLoading, isHydrated } = useAuth();
  const { isPinned } = useSidebar();
  const { prefs } = useThemeCustomizer();
  const router = useRouter();

  const storedToken =
    typeof window !== "undefined" && isHydrated
      ? localStorage.getItem("access_token") || localStorage.getItem("token")
      : null;

  useEffect(() => {
    if (!isLoading && isHydrated) {
      if (!user && !token && !storedToken) {
        const redirect = encodeURIComponent(window.location.pathname + window.location.search);
        router.replace(`/login?redirect=${redirect}`);
      }
    }
  }, [user, token, storedToken, isLoading, isHydrated, router]);

  if (isLoading || !isHydrated) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-sm text-slate-500 font-medium">Loading session...</p>
        </div>
      </div>
    );
  }

  if (!user && !token) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-sm text-slate-500 font-medium">
            {storedToken ? "Restoring session..." : "Redirecting to login..."}
          </p>
        </div>
      </div>
    );
  }

  const desktopPadClass =
    prefs.sidebarType === "horizontal"
      ? "lg:ps-0"
      : prefs.sidebarType === "default" || isPinned
      ? "lg:ps-64"
      : "lg:ps-[72px]";

  return (
    <div className={`flex min-h-screen bg-[#F4F7FB] overflow-x-hidden ${prefs.sidebarType === "horizontal" ? "lg:flex-col" : ""}`}>
      <Sidebar />
      <div
        className={`flex-1 flex flex-col min-w-0 overflow-x-hidden transition-all duration-200 ease-out ${desktopPadClass}`}
      >
        <Navbar />
        <main className="flex-1 p-3 sm:p-6 overflow-y-auto">
          <div className="max-w-7xl mx-auto w-full px-0.5 sm:px-4 lg:px-8 space-y-5 sm:space-y-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
