"use client";

import { Bed } from "lucide-react";
import type { AssignedUnit } from "./types";

interface AdmittedUnitCardProps {
  unit: AssignedUnit;
}

export function AdmittedUnitCard({ unit }: AdmittedUnitCardProps) {
  if (!unit) return null;

  return (
    <div className="bg-[#0B192C] p-6 rounded-3xl text-white border border-emerald-500/40 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center border border-emerald-500/35 shrink-0">
          <Bed className="w-7 h-7" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-400 text-slate-950 uppercase">
              Admitted Facility
            </span>
            <span className="text-xs text-slate-200 font-mono tabular-nums">
              Unit: {unit.unit_code}
            </span>
          </div>
          <h3 className="!text-white text-xl font-extrabold tracking-tight mt-1">
            {unit.unit_name} ({unit.category})
          </h3>
          <p className="text-xs text-slate-200 mt-0.5">
            Location: {unit.floor || "1st Floor"} • Attending: {unit.doctor_name || "Assigned Medical Specialist"}
          </p>
        </div>
      </div>

      <div className="text-left md:text-right bg-white/10 px-5 py-3 rounded-2xl border border-white/20">
        <div className="text-xs text-slate-200 font-semibold uppercase tracking-wider">Daily Bed/Cabin Rate</div>
        <div className="text-2xl font-extrabold text-emerald-300 tabular-nums mt-0.5">
          ৳ {Number(unit.daily_price).toLocaleString()}
          <span className="text-xs text-slate-200 font-sans font-normal"> / day</span>
        </div>
        <div className="text-[11px] text-slate-200 mt-0.5">Transparent Clinical Billing</div>
      </div>
    </div>
  );
}