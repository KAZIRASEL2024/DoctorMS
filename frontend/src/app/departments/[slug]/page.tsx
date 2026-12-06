"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { useBranding } from "@/lib/branding-context";
import { apiClient } from "@/lib/api-client";
import { resolveImageUrl } from "@/lib/utils";
import {
  LayoutGrid,
  ChevronRight,
  Users,
  MapPin,
  CalendarDays,
  Clock,
  Phone,
  Stethoscope,
  User as UserIcon,
} from "lucide-react";

interface PublicDoctor {
  id: string;
  full_name: string;
  degrees?: string | null;
  specialization?: string | null;
  avatar_url?: string | null;
  room_number?: string | null;
  visiting_days?: string | null;
  visiting_hours?: string | null;
  consultation_fee: number;
  follow_up_fee: number;
}

interface PublicDepartment {
  name: string;
  slug: string;
  doctor_count: number;
  doctors: PublicDoctor[];
}

export default function DepartmentDetailPage() {
  const params = useParams();
  const slug = String(params?.slug || "");
  const { settings } = useBranding();
  const hotline = (settings as any)?.emergency_hotline as string | undefined;

  const { data: departments = [], isLoading } = useQuery<PublicDepartment[]>({
    queryKey: ["public-departments"],
    queryFn: () => apiClient<PublicDepartment[]>("/public/departments"),
    staleTime: 5 * 60 * 1000,
  });

  const active = departments.find((d) => d.slug === slug);

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicNavbar settings={settings} />

      {/* Banner */}
      <div className="bg-[var(--brand-primary)] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
          <nav className="text-xs text-white/80 flex items-center gap-1.5 mb-2">
            <Link href="/" className="hover:underline">Home</Link>
            <ChevronRight className="w-3 h-3" />
            <Link href="/departments" className="hover:underline">Departments</Link>
            <ChevronRight className="w-3 h-3" />
            <span className="text-white">{active?.name || "Department"}</span>
          </nav>
          <h1 className="text-2xl sm:text-3xl font-bold text-white flex items-center gap-2">
            <LayoutGrid className="w-7 h-7 text-white/90" /> {active?.name || "Department"}
          </h1>
          <p className="text-sm text-white/85 mt-1">
            {active ? `${active.doctor_count} specialist${active.doctor_count === 1 ? "" : "s"} available in this department.` : "Explore our specialists."}
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {isLoading ? (
          <div className="flex items-center justify-center p-12 text-slate-500">
            <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mr-3" />
            <span>Loading department...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Sidebar */}
            <aside className="lg:col-span-3">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 lg:sticky lg:top-24">
                <h3 className="px-2 py-2 text-xs font-bold text-slate-500 uppercase tracking-wider">All Departments</h3>
                <nav className="space-y-0.5 max-h-[70vh] overflow-y-auto">
                  {departments.map((dept) => {
                    const isActive = dept.slug === slug;
                    return (
                      <Link
                        key={dept.slug}
                        href={`/departments/${dept.slug}`}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl text-sm transition ${
                          isActive
                            ? "bg-[var(--brand-primary)] text-white font-semibold"
                            : "text-slate-600 hover:bg-[var(--brand-soft-tint)] hover:text-[var(--brand-primary)]"
                        }`}
                      >
                        <span className="truncate">{dept.name}</span>
                        <span className={`ml-2 text-[11px] ${isActive ? "text-white/80" : "text-slate-400"}`}>{dept.doctor_count}</span>
                      </Link>
                    );
                  })}
                </nav>
              </div>
            </aside>

            {/* Right Content */}
            <section className="lg:col-span-9 space-y-6">
              {/* Overview */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Stethoscope className="w-5 h-5 text-[var(--brand-primary)]" />
                  {active?.name || "Department"} Overview
                </h2>
                <p className="text-sm text-slate-600 mt-2">
                  Our {active?.name || "department"} team provides comprehensive, patient-centred care.
                  {active && active.doctor_count > 0
                    ? ` ${active.doctor_count} qualified specialist${active.doctor_count === 1 ? " is" : "s are"} available for consultation.`
                    : " Please contact the hospital for availability."}
                </p>
              </div>

              {/* Doctors */}
              {active && active.doctors.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {active.doctors.map((doc) => (
                    <div key={doc.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col">
                      <div className="flex items-start gap-3">
                        <div className="w-16 h-16 rounded-2xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                          {doc.avatar_url ? (
                            <img src={resolveImageUrl(doc.avatar_url)} alt={doc.full_name} className="w-full h-full object-cover" />
                          ) : (
                            <UserIcon className="w-7 h-7 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-slate-900 leading-tight">{doc.full_name}</h3>
                          {doc.degrees && <p className="text-xs text-slate-500 mt-0.5">{doc.degrees}</p>}
                          {doc.specialization && (
                            <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--brand-soft-tint)] text-[var(--brand-primary)]">
                              {doc.specialization}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                        {doc.room_number && (
                          <div className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-slate-400" /> {doc.room_number}</div>
                        )}
                        {doc.visiting_days && (
                          <div className="flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5 text-slate-400" /> {doc.visiting_days}</div>
                        )}
                        {doc.visiting_hours && (
                          <div className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-slate-400" /> {doc.visiting_hours}</div>
                        )}
                      </div>

                      <div className="mt-4 flex items-end justify-between gap-3">
                        <div>
                          <div className="text-[10px] text-slate-400 uppercase tracking-wide">Consultation Fee</div>
                          <div className="text-lg font-black text-slate-900">৳{Number(doc.consultation_fee).toLocaleString()}</div>
                          <div className="text-[10px] text-slate-400">Follow-up ৳{Number(doc.follow_up_fee).toLocaleString()}</div>
                        </div>
                        <Link
                          href={`/dashboard/appointments/book?doctor_id=${doc.id}`}
                          className="btn-brand-primary px-4 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl text-xs shadow-sm hover:brightness-110 active:scale-[0.99] transition whitespace-nowrap"
                        >
                          Book Appointment
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-10 text-center">
                  <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center">
                    <Users className="w-8 h-8 text-slate-400" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-900">No doctors listed in this department yet</h3>
                  <p className="text-sm text-slate-500 mt-1">
                    Please call our 24/7 hotline{hotline ? ` at ${hotline}` : ""} for availability, or browse all specialists.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    {hotline && (
                      <a href={`tel:${hotline}`} className="px-4 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5">
                        <Phone className="w-4 h-4" /> {hotline}
                      </a>
                    )}
                    <Link href="/specialties" className="px-4 py-2.5 bg-slate-100 text-slate-800 font-semibold rounded-xl text-xs">
                      View All Doctors
                    </Link>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}