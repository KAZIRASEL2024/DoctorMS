"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { DoctorProfile } from "@/types";
import { formatDoctorName, resolveImageUrl } from "@/lib/utils";
import {
  Search,
  X,
  Stethoscope,
  LayoutGrid,
  FlaskConical,
  ChevronRight,
  Calendar,
  TestTube,
  FileText,
  Tv,
  Sparkles,
} from "lucide-react";

type SearchCategory = "" | "ALL" | "DOCTOR" | "DEPARTMENT" | "LAB";

interface PublicDepartment {
  name: string;
  slug: string;
  doctor_count: number;
}

interface LabTestItem {
  id: string;
  test_code?: string;
  test_name: string;
  category?: string;
  sample_type?: string;
  price_bdt: number;
  report_delivery_time?: string;
}

interface SymptomMapping {
  keywords: string[];
  department: string;
  slug: string;
  labKeywords?: string[];
}

const SYMPTOM_MAPPINGS: SymptomMapping[] = [
  {
    keywords: ["heart", "chest", "chest pain", "palpitation", "bp", "hypertension", "cardiac", "ecg", "echo"],
    department: "Cardiology",
    slug: "cardiology",
    labKeywords: ["ecg", "echo", "lipid"],
  },
  {
    keywords: ["sugar", "diabetes", "diabetic", "insulin", "glucose", "blood sugar", "thyroid", "hormone"],
    department: "Diabetes & Endocrinology",
    slug: "diabetes-endocrinology",
    labKeywords: ["hba1c", "fbs", "rbs", "glucose", "tsh"],
  },
  {
    keywords: ["skin", "rash", "acne", "eczema", "hair", "allergy", "itch", "fungal"],
    department: "Dermatology",
    slug: "dermatology",
    labKeywords: ["cbc", "ige"],
  },
  {
    keywords: ["stomach", "gastric", "acidity", "ulcer", "liver", "abdomen", "diarrhea", "constipation", "jaundice"],
    department: "Gastroenterology",
    slug: "gastroenterology",
    labKeywords: ["lft", "usg", "abdomen", "bilirubin"],
  },
  {
    keywords: ["headache", "migraine", "stroke", "nerve", "seizure", "vertigo", "dizziness", "numbness"],
    department: "Neurology",
    slug: "neurology",
    labKeywords: ["ct", "mri"],
  },
  {
    keywords: ["fever", "cough", "cold", "flu", "infection", "weakness", "fatigue", "dengue", "typhoid"],
    department: "Medicine",
    slug: "medicine",
    labKeywords: ["cbc", "crp"],
  },
  {
    keywords: ["bone", "joint", "knee", "back pain", "fracture", "spine", "arthritis", "shoulder"],
    department: "Orthopaedics",
    slug: "orthopaedics",
    labKeywords: ["x-ray", "vitamin d", "calcium"],
  },
  {
    keywords: ["child", "baby", "pediatric", "infant", "kid", "newborn"],
    department: "Pediatrics",
    slug: "pediatrics",
    labKeywords: ["cbc"],
  },
  {
    keywords: ["pregnancy", "pregnant", "period", "gynae", "gyne", "women", "pcos", "maternity"],
    department: "Gynaecology & Obstetrics",
    slug: "gynaecology-obstetrics",
    labKeywords: ["usg", "cbc", "tsh"],
  },
  {
    keywords: ["ear", "nose", "throat", "tonsil", "sinus", "hearing", "voice"],
    department: "ENT",
    slug: "ent",
  },
  {
    keywords: ["eye", "vision", "blurry", "cataract", "spectacles"],
    department: "Ophthalmology",
    slug: "ophthalmology",
  },
  {
    keywords: ["kidney", "urine", "renal", "creatinine", "dialysis"],
    department: "Nephrology",
    slug: "nephrology",
    labKeywords: ["creatinine", "rft", "urine"],
  },
  {
    keywords: ["asthma", "breathing", "lung", "lungs", "shortness of breath", "bronchitis"],
    department: "Pulmonology",
    slug: "pulmonology",
    labKeywords: ["chest x-ray", "x-ray"],
  },
  {
    keywords: ["tooth", "teeth", "dental", "gum", "root canal"],
    department: "Dental",
    slug: "dental",
  },
  {
    keywords: ["anxiety", "depression", "sleep", "insomnia", "stress", "mental"],
    department: "Psychiatry",
    slug: "psychiatry",
  },
];

interface QuickChip {
  label: string;
  action: "DOCTOR_FILTER" | "ROUTE";
  query?: string;
  specialty?: string;
  href?: string;
}

const POPULAR_CHIPS: QuickChip[] = [
  { label: "Cardiology", action: "DOCTOR_FILTER", query: "Cardiology", specialty: "Cardiology" },
  { label: "Medicine", action: "DOCTOR_FILTER", query: "Medicine", specialty: "Medicine" },
  { label: "Gynaecology", action: "DOCTOR_FILTER", query: "Gynaecology", specialty: "Gynaecology & Obstetrics" },
  { label: "CBC & Lipid Profile", action: "ROUTE", href: "/lab-facilities" },
  { label: "Home Sample", action: "ROUTE", href: "/sample-collection" },
];

interface UnifiedSearchGatewayProps {
  onApplyDoctorSearch: (query: string, specialty?: string) => void;
  onScrollToDirectory: () => void;
}

export const UnifiedSearchGateway: React.FC<UnifiedSearchGatewayProps> = ({
  onApplyDoctorSearch,
  onScrollToDirectory,
}) => {
  const router = useRouter();
  const { user, currentRole } = useAuth();
  const containerRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<SearchCategory>("");
  const [dropdownOpen, setDropdownOpen] = useState(false);

  // Share React Query keys with DoctorDirectory, PublicNavbar, and LabFacilitiesPage
  const { data: doctors = [] } = useQuery<DoctorProfile[]>({
    queryKey: ["public-doctors"],
    queryFn: async () => {
      const res = await fetch("/api/v1/doctors");
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : data?.items || [];
    },
    staleTime: 5 * 60 * 1000,
  });

  const { data: departments = [] } = useQuery<PublicDepartment[]>({
    queryKey: ["public-departments"],
    queryFn: () => apiClient<PublicDepartment[]>("/public/departments"),
    staleTime: 5 * 60 * 1000,
  });

  const { data: labTests = [] } = useQuery<LabTestItem[]>({
    queryKey: ["public-lab-tests"],
    queryFn: () => apiClient<LabTestItem[]>("/public/lab-tests"),
    staleTime: 5 * 60 * 1000,
  });

  // Close instant results dropdown on outside click or Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const trimmedQuery = query.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();

  const includeDoctors = category === "" || category === "ALL" || category === "DOCTOR";
  const includeDepartments = category === "" || category === "ALL" || category === "DEPARTMENT";
  const includeLabs = category === "" || category === "ALL" || category === "LAB";

  // Smart symptom-to-department & lab-test matches
  const matchedSymptoms = useMemo(() => {
    if (!normalizedQuery) return [];
    return SYMPTOM_MAPPINGS.filter((m) =>
      m.keywords.some((kw) => normalizedQuery.includes(kw) || (normalizedQuery.length >= 3 && kw.includes(normalizedQuery)))
    );
  }, [normalizedQuery]);

  const symptomDepartments = useMemo(
    () => matchedSymptoms.map((m) => m.department.toLowerCase()),
    [matchedSymptoms]
  );

  const symptomLabKeywords = useMemo(
    () => matchedSymptoms.flatMap((m) => m.labKeywords || []),
    [matchedSymptoms]
  );

  const matchedDoctors = useMemo(() => {
    if (!normalizedQuery || !includeDoctors) return [];
    return doctors
      .filter((doc) => {
        const rawName = `${doc.first_name || ""} ${doc.last_name || ""}`.toLowerCase();
        const displayName = formatDoctorName(doc.first_name, doc.last_name).toLowerCase();
        const specialty = (doc.specialty || doc.category || doc.specialization || "").toLowerCase();
        const degrees = (doc.degrees || doc.qualifications || "").toLowerCase();
        const chamber = (doc.chamber_location || "").toLowerCase();
        const directMatch =
          rawName.includes(normalizedQuery) ||
          displayName.includes(normalizedQuery) ||
          specialty.includes(normalizedQuery) ||
          degrees.includes(normalizedQuery) ||
          chamber.includes(normalizedQuery);
        const symptomMatch = symptomDepartments.some(
          (dept) => specialty.includes(dept) || dept.includes(specialty)
        );
        return directMatch || symptomMatch;
      })
      .slice(0, 5);
  }, [doctors, normalizedQuery, includeDoctors, symptomDepartments]);

  const matchedDepartments = useMemo(() => {
    if (!normalizedQuery || !includeDepartments) return [];
    return departments
      .filter((dept) => {
        const nameLower = dept.name.toLowerCase();
        const directMatch =
          nameLower.includes(normalizedQuery) || dept.slug.toLowerCase().includes(normalizedQuery);
        const symptomMatch = symptomDepartments.some(
          (symDept) => nameLower.includes(symDept) || symDept.includes(nameLower)
        );
        return directMatch || symptomMatch;
      })
      .slice(0, 5);
  }, [departments, normalizedQuery, includeDepartments, symptomDepartments]);

  const matchedLabTests = useMemo(() => {
    if (!normalizedQuery || !includeLabs) return [];
    return labTests
      .filter((test) => {
        const name = (test.test_name || "").toLowerCase();
        const code = (test.test_code || "").toLowerCase();
        const cat = (test.category || "").toLowerCase();
        const sample = (test.sample_type || "").toLowerCase();
        const directMatch =
          name.includes(normalizedQuery) ||
          code.includes(normalizedQuery) ||
          cat.includes(normalizedQuery) ||
          sample.includes(normalizedQuery);
        const symptomLabMatch = symptomLabKeywords.some(
          (kw) => name.includes(kw) || cat.includes(kw)
        );
        return directMatch || symptomLabMatch;
      })
      .slice(0, 5);
  }, [labTests, normalizedQuery, includeLabs, symptomLabKeywords]);

  const totalMatches =
    matchedDoctors.length + matchedDepartments.length + matchedLabTests.length;

  // Detect if the typed query or symptom corresponds to a known doctor specialty
  const findMatchingSpecialty = (q: string): string | undefined => {
    const clean = q.trim().toLowerCase();
    if (!clean) return undefined;
    const specialties = Array.from(
      new Set(
        doctors
          .map((d) => d.specialty || d.category || d.specialization)
          .filter((s): s is string => Boolean(s))
      )
    );
    const exact = specialties.find((s) => s.toLowerCase() === clean);
    if (exact) return exact;
    const partial = specialties.find((s) => s.toLowerCase().includes(clean));
    if (partial) return partial;

    // Fallback to smart symptom mapping
    if (matchedSymptoms.length > 0) {
      const targetDept = matchedSymptoms[0].department.toLowerCase();
      return specialties.find(
        (s) => s.toLowerCase().includes(targetDept) || targetDept.includes(s.toLowerCase())
      );
    }
    return undefined;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDropdownOpen(false);

    if (category === "DEPARTMENT") {
      router.push("/departments");
      return;
    }

    if (category === "LAB") {
      router.push("/lab-facilities");
      return;
    }

    const matchedSpecialty = findMatchingSpecialty(trimmedQuery);
    // If matched via symptom keyword rather than literal name, filter cleanly by specialty in the directory
    const isLiteralDoctorOrSpecialtyMatch =
      !matchedSpecialty ||
      matchedSpecialty.toLowerCase().includes(normalizedQuery) ||
      doctors.some((d) => {
        const full = `${d.first_name || ""} ${d.last_name || ""}`.toLowerCase();
        return full.includes(normalizedQuery);
      });
    onApplyDoctorSearch(
      isLiteralDoctorOrSpecialtyMatch ? trimmedQuery : "",
      matchedSpecialty
    );
  };

  const handleDoctorSelect = (doc: DoctorProfile) => {
    setDropdownOpen(false);
    const rawName = `${doc.first_name || ""} ${doc.last_name || ""}`.trim();
    setQuery(formatDoctorName(doc.first_name, doc.last_name));
    onApplyDoctorSearch(rawName, "ALL");
  };

  const handleChipClick = (chip: QuickChip) => {
    setDropdownOpen(false);
    if (chip.action === "ROUTE" && chip.href) {
      router.push(chip.href);
      return;
    }
    if (chip.action === "DOCTOR_FILTER") {
      setQuery(chip.query || chip.label);
      setCategory("DOCTOR");
      onApplyDoctorSearch("", chip.specialty || chip.label);
    }
  };

  const labReportHref = user
    ? currentRole === "PATIENT"
      ? "/patient/lab-reports"
      : "/dashboard/lab-reports"
    : "/login";

  return (
    <div ref={containerRef} className="relative z-30 w-full">
      {/* Top Tier: Compact Unified Search Bar + Popular Chips */}
      <div className="relative z-20 max-w-3xl mx-auto">
        <form
          onSubmit={handleSubmit}
          className="bg-white/95 backdrop-blur-md rounded-xl shadow-lg border border-white/80 p-1.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 sm:gap-2"
        >
          {/* 1. Smart Search Input */}
          <div className="relative flex-1 flex items-center min-w-0">
            <Search className="w-4 h-4 text-slate-400 ml-2.5 shrink-0 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownOpen(true);
              }}
              onFocus={() => {
                if (query.trim().length > 0) setDropdownOpen(true);
              }}
              placeholder="Search doctor, specialty, symptom, or lab test..."
              aria-label="Search doctor, specialty, symptom, or lab test"
              className="w-full bg-transparent rounded-lg px-2.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setDropdownOpen(false);
                }}
                aria-label="Clear search"
                className="mr-1 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Vertical Divider on Tablet/Desktop */}
          <div className="hidden sm:block w-px h-6 bg-slate-200 shrink-0" />
          <div className="sm:hidden h-px bg-slate-200 mx-2" />

          {/* 2. Compact Category Select Dropdown */}
          <div className="sm:w-44 shrink-0 flex items-center">
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as SearchCategory);
                if (query.trim().length > 0) setDropdownOpen(true);
              }}
              aria-label="Search category"
              className="w-full bg-transparent rounded-lg px-2.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="">-- Select Option --</option>
              <option value="ALL">All</option>
              <option value="DOCTOR">Doctor</option>
              <option value="DEPARTMENT">Department</option>
              <option value="LAB">Diagnostic / Lab Test</option>
            </select>
          </div>

          {/* 3. Action Search Button */}
          <button
            type="submit"
            aria-label="Search"
            className="px-4 py-2 rounded-lg bg-[#0A3161] hover:bg-[#0d3e7a] active:bg-[#08264d] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm transition shrink-0 cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>Search</span>
          </button>
        </form>

        {/* Compact Popular Quick-Filter Chips */}
        <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-white/90 drop-shadow-xs mr-0.5">
            Popular:
          </span>
          {POPULAR_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => handleChipClick(chip)}
              className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/90 hover:bg-white text-slate-700 hover:text-[#0A3161] border border-white/80 shadow-xs transition cursor-pointer"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Live Instant Search Results Dropdown */}
        {dropdownOpen && trimmedQuery.length > 0 && (
          <div
            role="listbox"
            aria-label="Instant search results"
            className="absolute left-0 right-0 top-full mt-2 z-30 bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[380px] overflow-y-auto"
          >
              {/* Smart Symptom Suggestion Banner */}
              {matchedSymptoms.length > 0 && (
                <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      Symptom match for &ldquo;{trimmedQuery}&rdquo; → Recommended Department:{" "}
                      <strong className="font-bold">{matchedSymptoms[0].department}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDropdownOpen(false);
                        onApplyDoctorSearch("", matchedSymptoms[0].department);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-500 transition"
                    >
                      View Specialists
                    </button>
                    <Link
                      href={`/departments/${matchedSymptoms[0].slug}`}
                      onClick={() => setDropdownOpen(false)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-700 text-[11px] font-bold hover:bg-emerald-100/60 transition"
                    >
                      Department Page
                    </Link>
                  </div>
                </div>
              )}

              {totalMatches === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-sm font-medium text-slate-600">
                    No matching results found for &ldquo;<span className="font-bold text-slate-900">{trimmedQuery}</span>&rdquo;.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                    <Link
                      href={`/specialties?q=${encodeURIComponent(trimmedQuery)}`}
                      onClick={() => setDropdownOpen(false)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 font-semibold hover:bg-emerald-100 transition"
                    >
                      Browse Doctors
                    </Link>
                    <Link
                      href="/departments"
                      onClick={() => setDropdownOpen(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition"
                    >
                      All Departments
                    </Link>
                    <Link
                      href="/lab-facilities"
                      onClick={() => setDropdownOpen(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition"
                    >
                      All Lab Tests
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {/* Doctors Group */}
                  {matchedDoctors.length > 0 && (
                    <div>
                      <div className="px-4 py-2 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Stethoscope className="w-3.5 h-3.5 text-emerald-600" />
                          Doctors
                        </span>
                        <Link
                          href={`/specialties?q=${encodeURIComponent(trimmedQuery)}`}
                          onClick={() => setDropdownOpen(false)}
                          className="text-emerald-600 hover:underline normal-case font-semibold"
                        >
                          See all
                        </Link>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {matchedDoctors.map((doc) => {
                          const displayName = formatDoctorName(doc.first_name, doc.last_name);
                          const specialty =
                            doc.specialty || doc.category || doc.specialization || "Specialist";
                          const fee = doc.consultation_fee || 1000;

                          return (
                            <button
                              key={doc.id}
                              type="button"
                              onClick={() => handleDoctorSelect(doc)}
                              className="w-full text-left px-4 py-2.5 hover:bg-emerald-50/60 transition flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {doc.avatar_url ? (
                                  <img
                                    src={resolveImageUrl(doc.avatar_url)}
                                    alt={displayName}
                                    className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0"
                                  />
                                ) : (
                                  <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                    {doc.first_name ? doc.first_name.charAt(0) : "D"}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="text-sm font-bold text-slate-900 truncate">
                                    {displayName}
                                  </div>
                                  <div className="text-xs text-slate-500 truncate">
                                    {specialty}
                                    {doc.chamber_location ? ` • ${doc.chamber_location}` : ""}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right shrink-0 flex items-center gap-2">
                                <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100 tabular-nums">
                                  ৳{fee.toLocaleString()}
                                </span>
                                <ChevronRight className="w-4 h-4 text-slate-400" />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Departments Group */}
                  {matchedDepartments.length > 0 && (
                    <div>
                      <div className="px-4 py-2 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <LayoutGrid className="w-3.5 h-3.5 text-emerald-600" />
                          Departments
                        </span>
                        <Link
                          href="/departments"
                          onClick={() => setDropdownOpen(false)}
                          className="text-emerald-600 hover:underline normal-case font-semibold"
                        >
                          All departments
                        </Link>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {matchedDepartments.map((dept) => (
                          <Link
                            key={dept.slug}
                            href={`/departments/${dept.slug}`}
                            onClick={() => setDropdownOpen(false)}
                            className="px-4 py-2.5 hover:bg-emerald-50/60 transition flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                                <LayoutGrid className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-slate-900 truncate">
                                  {dept.name}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {dept.doctor_count} {dept.doctor_count === 1 ? "Doctor" : "Doctors"} available
                                </div>
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Diagnostic / Lab Tests Group */}
                  {matchedLabTests.length > 0 && (
                    <div>
                      <div className="px-4 py-2 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <FlaskConical className="w-3.5 h-3.5 text-emerald-600" />
                          Diagnostic &amp; Lab Tests
                        </span>
                        <Link
                          href="/lab-facilities"
                          onClick={() => setDropdownOpen(false)}
                          className="text-emerald-600 hover:underline normal-case font-semibold"
                        >
                          View catalog
                        </Link>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {matchedLabTests.map((test) => (
                          <div
                            key={test.id}
                            className="px-4 py-2.5 hover:bg-emerald-50/60 transition flex items-center justify-between gap-3"
                          >
                            <Link
                              href="/lab-facilities"
                              onClick={() => setDropdownOpen(false)}
                              className="flex items-center gap-3 min-w-0 flex-1"
                            >
                              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                                <FlaskConical className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-slate-900 truncate">
                                  {test.test_name}
                                </div>
                                <div className="text-xs text-slate-500 truncate">
                                  {test.test_code ? `${test.test_code} • ` : ""}
                                  {test.category || "Diagnostics"}
                                  {test.sample_type ? ` • ${test.sample_type}` : ""}
                                </div>
                              </div>
                            </Link>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg tabular-nums">
                                ৳{Number(test.price_bdt || 0).toLocaleString()}
                              </span>
                              <Link
                                href="/sample-collection"
                                onClick={() => setDropdownOpen(false)}
                                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold hover:bg-emerald-100 transition"
                              >
                                <TestTube className="w-3 h-3" />
                                Home Sample
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
        )}
      </div>

      {/* Bottom Tier: 4 Evercare-Style Quick-Action Cards */}
      <div className="relative z-10 mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* 1. Book Appointment */}
        <button
          type="button"
          onClick={() => {
            setDropdownOpen(false);
            onScrollToDirectory();
          }}
          className="group text-left bg-white hover:bg-slate-50 rounded-xl px-4 py-3.5 shadow-lg border border-slate-100 hover:-translate-y-0.5 hover:shadow-xl transition-all duration-200 flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="min-w-0">
            <div className="text-xs sm:text-[13px] font-extrabold uppercase tracking-wide text-[#0A3161] leading-tight">
              Book Appointment
            </div>
            <div className="text-xs text-slate-600 leading-snug mt-0.5">
              Consult 130+ Specialists
            </div>
          </div>
          <div className="w-11 h-11 rounded-full bg-[#0A3161] group-hover:bg-[#0d3e7a] text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-all duration-200">
            <Calendar className="w-5 h-5" />
          </div>
        </button>

        {/* 2. Home Sample Collection */}
        <Link
          href="/sample-collection"
          onClick={() => setDropdownOpen(false)}
          className="group bg-white hover:bg-slate-50 rounded-xl px-4 py-3.5 shadow-lg border border-slate-100 hover:-translate-y-0.5 hover:shadow-xl transition-all duration-200 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="text-xs sm:text-[13px] font-extrabold uppercase tracking-wide text-[#0A3161] leading-tight">
              Home Sample Collection
            </div>
            <div className="text-xs text-slate-600 leading-snug mt-0.5">
              Doorstep Lab Pickup
            </div>
          </div>
          <div className="w-11 h-11 rounded-full bg-[#0A3161] group-hover:bg-[#0d3e7a] text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-all duration-200">
            <TestTube className="w-5 h-5" />
          </div>
        </Link>

        {/* 3. Online Lab Report */}
        <Link
          href={labReportHref}
          onClick={() => setDropdownOpen(false)}
          className="group bg-white hover:bg-slate-50 rounded-xl px-4 py-3.5 shadow-lg border border-slate-100 hover:-translate-y-0.5 hover:shadow-xl transition-all duration-200 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="text-xs sm:text-[13px] font-extrabold uppercase tracking-wide text-[#0A3161] leading-tight">
              Online Lab Report
            </div>
            <div className="text-xs text-slate-600 leading-snug mt-0.5">
              Patient Portal Access
            </div>
          </div>
          <div className="w-11 h-11 rounded-full bg-[#0A3161] group-hover:bg-[#0d3e7a] text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-all duration-200">
            <FileText className="w-5 h-5" />
          </div>
        </Link>

        {/* 4. Live Queue TV */}
        <Link
          href="/queue/display"
          onClick={() => setDropdownOpen(false)}
          className="group bg-white hover:bg-slate-50 rounded-xl px-4 py-3.5 shadow-lg border border-slate-100 hover:-translate-y-0.5 hover:shadow-xl transition-all duration-200 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="text-xs sm:text-[13px] font-extrabold uppercase tracking-wide text-[#0A3161] leading-tight">
              Live Queue TV
            </div>
            <div className="text-xs text-slate-600 leading-snug mt-0.5">
              Real-Time OPD Tokens
            </div>
          </div>
          <div className="w-11 h-11 rounded-full bg-[#0A3161] group-hover:bg-[#0d3e7a] text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-all duration-200">
            <Tv className="w-5 h-5" />
          </div>
        </Link>
      </div>
    </div>
  );
};
