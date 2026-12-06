"use client";

import { PhoneCall } from "lucide-react";

export function EmergencyCard() {
  return (
    <div className="bg-gradient-to-br from-rose-600 to-rose-800 text-white rounded-2xl p-6 shadow-md">
      <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center mb-3">
        <PhoneCall className="w-5 h-5 text-white" />
      </div>
      <h4 className="!text-white text-base font-extrabold tracking-tight">Need Emergency Care?</h4>
      <p className="text-xs text-rose-100 mt-1">
        Our 24/7 ambulance, ICU, and trauma emergency units are ready to respond immediately.
      </p>
      <div className="mt-4 pt-3 border-t border-white/20 flex items-center justify-between">
        <span className="text-xs font-medium text-rose-200">Emergency Hotline:</span>
        <span className="text-sm font-bold font-mono">+880 1711-001122</span>
      </div>
    </div>
  );
}