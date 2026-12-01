"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { useBranding } from "@/lib/branding-context";
import { apiClient } from "@/lib/api-client";
import { LayoutGrid, ChevronRight, Users } from "lucide-react";

interface PublicDepartment {
  name: string;
  slug: string;
  doctor_count: number;
  doctors: any[];
}

export default function DepartmentsIndexPage() {
  const { settings } = useBranding();
  const { data: departments = [], isLoading } = useQuery<PublicDepartment[]>({
    queryKey: ["public-departments"],
    queryFn: () => apiClient<PublicDepartment[]>("/public/departments"),
    staleTime: 5 * 60 * 1000,
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicNavbar settings={settings} />

      {/* Banner */}
      <div className="bg-[var(--brand-primary)] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
          <nav className="text-xs text-white/80 flex items-center gap-1.5 mb-2">
            <Link href="/" className="hover:underline">Home</Link>
            <ChevronRight className="w-3 h-3" />
            <span>Departments</span>
          </nav>
          <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2">
            <LayoutGrid className="w-7 h-7" /> Clinical Departments
          </h1>
          <p className="text-sm text-white/85 mt-1">Browse every specialty and find the right specialist for you.</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {isLoading ? (
          <div className="flex items-center justify-center p-12 text-slate-500">
            <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mr-3" />
            <span>Loading departments...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {departments.map((dept) => (
              <Link
                key={dept.slug}
                href={`/departments/${dept.slug}`}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 hover:border-[var(--brand-primary)] hover:shadow-md transition group"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900 group-hover:text-[var(--brand-primary)]">{dept.name}</h3>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[var(--brand-primary)]" />
                </div>
                <div className="mt-2 text-xs text-slate-500 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  {dept.doctor_count} {dept.doctor_count === 1 ? "Doctor" : "Doctors"}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}