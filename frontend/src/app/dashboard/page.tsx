"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

export default function DashboardIndex() {
  const { currentRole, isLoading, isHydrated, token, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && isHydrated && (token || user)) {
      if (currentRole === "DOCTOR") {
        router.replace("/dashboard/doctor");
      } else if (currentRole === "RECEPTIONIST") {
        router.replace("/dashboard/receptionist");
      } else if (currentRole === "PATIENT") {
        router.replace("/patient/dashboard");
      } else if (currentRole === "NURSE") {
        router.replace("/dashboard/nurse");
      } else if (currentRole === "ACCOUNTANT") {
        router.replace("/dashboard/accounts");
      } else if (currentRole === "LAB_ASSISTANT") {
        router.replace("/dashboard/lab-reports");
      } else {
        router.replace("/dashboard/admin");
      }
    }
  }, [currentRole, isLoading, isHydrated, token, user, router]);

  return (
    <div className="h-64 flex items-center justify-center text-slate-400 text-sm">
      Routing to your role workspace...
    </div>
  );
}
