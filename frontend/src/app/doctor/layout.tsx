"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useSidebar } from "@/lib/sidebar-context";
import { Sidebar } from "@/components/layout/sidebar";
import { Navbar } from "@/components/layout/navbar";

export default function DoctorLayout({ children }: { children: React.ReactNode }) {
  const { user, token, isLoading, isHydrated } = useAuth();
  const { isPinned } = useSidebar();
  const router = useRouter();

  const storedToken =
    typeof window !== "undefined" && isHydrated
      ? localStorage.getItem("access_token") || localStorage.getItem("token")
      : null;

  useEffect(() => {
    // Only redirect if hydration is complete and no credentials exist in state or storage
    if (!isLoading && isHydrated) {
      if (!user && !token && !storedToken) {
        const redirect = encodeURIComponent(window.location.pathname + window.location.search);
        router.replace(`/login?redirect=${redirect}`);
      }
    }
  }, [user, token, storedToken, isLoading, isHydrated, router]);

  if (isLoading || !isHydrated || (!user && !token)) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-sm text-slate-500 font-medium">Loading doctor portal...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50 overflow-x-hidden">
      <Sidebar />
      <div
        className={`flex-1 flex flex-col min-w-0 overflow-x-hidden transition-all duration-200 ease-out ${
          isPinned ? "lg:pl-64" : "lg:pl-[72px]"
        }`}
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
