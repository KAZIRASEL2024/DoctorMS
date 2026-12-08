"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-context";
import { apiFetch } from "@/lib/api-client";
import { DoctorProfile } from "@/types";
import { formatDoctorName, resolveImageUrl } from "@/lib/utils";
import {
  Stethoscope,
  MapPin,
  Calendar,
  Clock,
  Search,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Users,
  Sparkles,
  PhoneCall,
} from "lucide-react";

interface DoctorDirectoryProps {
  title?: string;
  subtitle?: string;
  externalSearchQuery?: string;
  externalCategory?: string;
  externalSyncKey?: number;
}

export const DoctorDirectory: React.FC<DoctorDirectoryProps> = ({
  title = "Our Specialist Physicians & Chambers",
  subtitle = "Browse verified senior consultants, see their visiting schedules and chamber rooms, and book your appointment directly.",
  externalSearchQuery,
  externalCategory,
  externalSyncKey = 0,
}) => {
  const router = useRouter();
  const { user, token } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [doctorPage, setDoctorPage] = useState<number>(1);
  const DOCTORS_PER_PAGE = 9;

  // Sync from ?q= query parameter on mount (e.g. /specialties?q=...)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    const specialty = params.get("specialty");
    if (q) setSearchQuery(q);
    if (specialty) setSelectedCategory(specialty);
  }, []);

  // Sync from homepage UnifiedSearchGateway when triggered
  useEffect(() => {
    if (externalSyncKey <= 0) return;
    if (externalSearchQuery !== undefined) {
      setSearchQuery(externalSearchQuery);
    }
    if (externalCategory !== undefined) {
      setSelectedCategory(externalCategory);
    }
    setDoctorPage(1);
  }, [externalSyncKey, externalSearchQuery, externalCategory]);

  // Reset page when filters change
  useEffect(() => {
    setDoctorPage(1);
  }, [searchQuery, selectedCategory]);

  // Fetch doctors publicly without requiring auth
  const { data: rawDoctors = [], isLoading, error } = useQuery<DoctorProfile[]>({
    queryKey: ["public-doctors"],
    queryFn: async () => {
      const res = await apiFetch("/doctors");
      if (!res.ok) {
        throw new Error("Failed to load doctor directory");
      }
      return res.json();
    },
  });

  // Extract all unique categories
  const categories = useMemo(() => {
    const set = new Set<string>();
    rawDoctors.forEach((d) => {
      const cat = d.specialty || d.category || d.specialization;
      if (cat) set.add(cat);
    });
    return ["ALL", ...Array.from(set)];
  }, [rawDoctors]);

  // Filter doctors by category & search query
  const filteredDoctors = useMemo(() => {
    return rawDoctors.filter((doc) => {
      const docCat = (doc.specialty || doc.category || doc.specialization || "").toLowerCase();
      if (selectedCategory !== "ALL" && !docCat.includes(selectedCategory.toLowerCase())) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const fullName = `${doc.first_name || ""} ${doc.last_name || ""}`.toLowerCase();
        const formattedName = formatDoctorName(doc.first_name, doc.last_name).toLowerCase();
        const degrees = (doc.degrees || doc.qualifications || "").toLowerCase();
        const chamber = (doc.chamber_location || "").toLowerCase();
        return (
          fullName.includes(q) ||
          formattedName.includes(q) ||
          docCat.includes(q) ||
          degrees.includes(q) ||
          chamber.includes(q)
        );
      }

      return true;
    });
  }, [rawDoctors, selectedCategory, searchQuery]);

  // Pagination
  const totalPages = Math.ceil(filteredDoctors.length / DOCTORS_PER_PAGE);
  const currentDoctors = useMemo(() => {
    const start = (doctorPage - 1) * DOCTORS_PER_PAGE;
    return filteredDoctors.slice(start, start + DOCTORS_PER_PAGE);
  }, [filteredDoctors, doctorPage]);

  const scrollToSection = () => {
    const el = document.getElementById("specialties");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setDoctorPage(page);
      scrollToSection();
    }
  };

  const renderPageNumbers = () => {
    const pages: (number | "ellipsis")[] = [];
    const maxVisible = 5;
    
    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (doctorPage > 3) pages.push("ellipsis");
      
      const start = Math.max(2, doctorPage - 1);
      const end = Math.min(totalPages - 1, doctorPage + 1);
      
      for (let i = start; i <= end; i++) pages.push(i);
      
      if (doctorPage < totalPages - 2) pages.push("ellipsis");
      pages.push(totalPages);
    }
    
    return pages.map((item, idx) => {
      if (item === "ellipsis") {
        return <span key={`ellipsis-${idx}`} className="px-3 text-slate-400">...</span>;
      }
      const isActive = item === doctorPage;
      return (
        <button
          key={item}
          type="button"
          onClick={() => handlePageChange(item)}
          className={`w-10 h-10 rounded-xl font-semibold text-sm transition-all ${
            isActive
              ? "bg-brand-primary text-white shadow-sm"
              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-brand-primary hover:text-brand-primary"
          }`}
        >
          {item}
        </button>
      );
    });
  };

  // Handle Book Appointment Click
  const handleBookClick = (docId: string) => {
    const targetUrl = `/dashboard/appointments/book?doctorId=${docId}`;
    const hasSession = Boolean(
      user ||
        token ||
        (typeof window !== "undefined" &&
          (localStorage.getItem("access_token") || localStorage.getItem("token")))
    );
    if (hasSession) {
      router.push(targetUrl);
    } else {
      router.push(`/login?redirect=${encodeURIComponent(targetUrl)}`);
    }
  };

  return (
    <div className="space-y-10">
      {/* Directory Header */}
      <div className="text-center max-w-3xl mx-auto space-y-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-100 text-xs font-semibold">
          <Stethoscope className="w-4 h-4 text-emerald-600" />
          <span>Doctor Consultation Directory</span>
        </div>
        <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
          {title}
        </h2>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          {subtitle}
        </p>
      </div>

      {/* Search Bar & Specialty Dropdown */}
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by doctor name, specialty, degree, or chamber room..."
              className="w-full pl-11 pr-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition"
            />
          </div>

          {/* Specialty / Department Dropdown */}
          <div className="sm:w-72 shrink-0">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-semibold text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition cursor-pointer"
            >
              {categories.map((cat) => {
                const count =
                  cat === "ALL"
                    ? rawDoctors.length
                    : rawDoctors.filter(
                        (d) =>
                          (d.specialty || d.category || d.specialization || "").toLowerCase() ===
                          cat.toLowerCase()
                      ).length;
                return (
                  <option key={cat} value={cat}>
                    {cat === "ALL" ? `All Specialties (${count})` : `${cat} (${count})`}
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      </div>

      {/* Doctor Cards Grid */}
      {isLoading ? (
        <div className="py-20 text-center text-slate-400 text-sm">
          <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          Loading verified doctor schedules & chambers...
        </div>
      ) : filteredDoctors.length === 0 ? (
        <div className="py-16 text-center bg-slate-50 border border-slate-200 rounded-3xl p-8 max-w-lg mx-auto">
          <Users className="w-10 h-10 text-slate-400 mx-auto mb-2" />
          <h3 className="text-base font-bold text-slate-800">No doctors found</h3>
          <p className="text-xs text-slate-500 mt-1">
            No specialists match the selected category &ldquo;{selectedCategory}&rdquo; or search query.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory("ALL");
              setSearchQuery("");
            }}
            className="mt-4 px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold hover:bg-emerald-500 transition"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-7xl mx-auto">
            {currentDoctors.map((doc) => {
              const displayName = formatDoctorName(doc.first_name, doc.last_name);
              const specialtyName = doc.specialty || doc.category || doc.specialization || "General Medicine";
              const degrees = doc.degrees || doc.qualifications || "MBBS, MD";
              const chamber = doc.chamber_location || "Room 101, Main Building";
              const visitingDays = doc.visiting_days || "Sat - Thu";
              const visitingHours = doc.visiting_hours || "5:00 PM - 9:00 PM";
              const consultFee = doc.consultation_fee || 1000;
              const followFee = doc.follow_up_fee || 500;

              const todayStr = new Date().toISOString().split("T")[0];
              const activeLeave = doc.confirmed_leaves?.find(
                (l) => l.start_date <= todayStr && l.end_date >= todayStr
              );
              const upcomingLeave = !activeLeave ? doc.confirmed_leaves?.find(
                (l) => l.start_date > todayStr
              ) : null;

              return (
                <div
                  key={doc.id}
                  className="interactive-card bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between group relative overflow-hidden"
                >
                  {/* Top Card Header */}
                  <div className="space-y-4">
                    <div className="flex items-start gap-4">
                      {/* Doctor Avatar */}
                      {doc.avatar_url ? (
                        <img
                          src={resolveImageUrl(doc.avatar_url)}
                          alt={displayName}
                          onError={(e) => {
                            (e.currentTarget as HTMLElement).style.display = "none";
                            const fallback = (e.currentTarget.parentElement as HTMLElement)?.querySelector(".avatar-fallback");
                            if (fallback) (fallback as HTMLElement).style.display = "flex";
                          }}
                          className="w-16 h-16 rounded-2xl object-cover border-2 border-slate-100 shadow-sm flex-shrink-0"
                        />
                      ) : null}
                      <div
                        className={`w-16 h-16 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-bold text-xl shadow-md shadow-emerald-600/20 flex-shrink-0 avatar-fallback ${doc.avatar_url ? "hidden" : "flex"}`}
                      >
                        {doc.first_name ? doc.first_name.charAt(0) : "D"}
                      </div>

                      {/* Name & Badge */}
                      <div className="flex-1 min-w-0">
                        <div className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-100 mb-1">
                          {specialtyName}
                        </div>
                        <h3 className="font-extrabold text-slate-900 text-lg leading-tight group-hover:text-emerald-600 transition truncate">
                          {displayName}
                        </h3>
                        <p className="text-xs text-slate-500 font-medium leading-relaxed mt-0.5 line-clamp-2">
                          {degrees}
                        </p>
                      </div>
                    </div>

                    {/* Real-time Live Clinical Duty & OT Status Badge */}
                    <div className="pt-1">
                      {activeLeave ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300">
                          <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" />
                          <span>On Confirmed Leave ({activeLeave.start_date} → {activeLeave.end_date})</span>
                        </span>
                      ) : doc.current_status === "In OT" ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                          <span className="w-2 h-2 rounded-full bg-amber-600 animate-ping shrink-0" />
                          <span>In OT • {doc.available_from_time || "Available soon"}</span>
                        </span>
                      ) : doc.current_status === "On Visit" ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          <span className="w-2 h-2 rounded-full bg-emerald-600 animate-ping shrink-0" />
                          <span>On Ward Visit • {doc.available_from_time || "Available soon"}</span>
                        </span>
                      ) : doc.current_status === "Off Duty" ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-200 text-slate-700 border border-slate-300">
                          <span className="w-2 h-2 rounded-full bg-slate-500 shrink-0" />
                          <span>Off Duty Today</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                          <span>Available Today</span>
                        </span>
                      )}

                      {upcomingLeave && (
                        <div className="text-[10px] text-amber-700 mt-1 font-medium">
                          Upcoming leave: {upcomingLeave.start_date} to {upcomingLeave.end_date}
                        </div>
                      )}
                    </div>

                    {/* Chamber Room Location Box */}
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                      <div className="flex items-start gap-2.5 text-xs text-slate-700">
                        <MapPin className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold block text-slate-900 leading-tight">Chamber Room</span>
                          <span className="text-[11px] text-slate-600">{chamber}</span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5 text-xs text-slate-700 pt-1.5 border-t border-slate-200/60">
                        <Clock className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold block text-slate-900 leading-tight">Visiting Schedule</span>
                          <span className="text-[11px] text-slate-600">
                            {visitingDays} • {visitingHours}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Pricing & Action */}
                  <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                        Consultation Fee
                      </span>
                      <div className="text-xl font-extrabold text-slate-900 leading-tight tabular-nums">
                        ৳ {consultFee.toLocaleString()}
                      </div>
                      <span className="text-[10px] text-slate-500 tabular-nums">Follow-up: ৳ {followFee.toLocaleString()}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleBookClick(doc.id)}
                      className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 flex items-center gap-1.5 transition group-hover:scale-105"
                    >
                      <span>Book Appointment</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 px-2">
              <div className="text-sm font-medium text-slate-600">
                Showing {(doctorPage - 1) * DOCTORS_PER_PAGE + 1}–{Math.min(doctorPage * DOCTORS_PER_PAGE, filteredDoctors.length)} of {filteredDoctors.length} specialists
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePageChange(doctorPage - 1)}
                  disabled={doctorPage === 1}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-brand-primary hover:text-brand-primary transition disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:border-slate-200 disabled:hover:text-slate-700"
                >
                  ← Prev
                </button>
                <div className="flex items-center gap-1">
                  {renderPageNumbers()}
                </div>
                <button
                  type="button"
                  onClick={() => handlePageChange(doctorPage + 1)}
                  disabled={doctorPage === totalPages}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-brand-primary hover:text-brand-primary transition disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:border-slate-200 disabled:hover:text-slate-700"
                >
                  Next →
                </button>
              </div>
            </div>
          )}

           {/* View All Doctors Directory Link */}
           <div className="mt-6 text-center">
             <a
               href="/doctors"
               className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-primary hover:text-brand-primary-hover hover:underline transition"
             >
               <span>View All Doctors Directory</span>
               <ArrowRight className="w-4 h-4" />
             </a>
           </div>
        </>
      )}
    </div>
  );
};
