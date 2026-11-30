"use client";

import React, { useState, useEffect } from "react";
import {
  Settings,
  X,
  Sun,
  Moon,
  Check,
  RotateCcw,
  AlignLeft,
  AlignRight,
  Layers,
  Square,
  Sliders,
} from "lucide-react";
import {
  useThemeCustomizer,
  BRAND_ACCENT_PALETTES,
  BrandAccent,
  SidebarType,
  LayoutStyle,
  LayoutDirection,
} from "@/context/ThemeCustomizerContext";

export const ThemeCustomizer: React.FC = () => {
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const { prefs, isHydrated, updatePrefs, resetPrefs } = useThemeCustomizer();

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || !isHydrated) {
    return null;
  }

  const isDark = prefs.styleMode === "dark";

  return (
    <>
      {/* Fixed Floating Settings Gear Button */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="Open Template Customizer"
        title="Customize Theme & Layout"
        className="group fixed right-0 top-1/2 -translate-y-1/2 z-50 flex items-center justify-center w-11 h-11 rounded-l-2xl text-white shadow-[0_8px_24px_-4px_rgba(15,23,42,0.35)] hover:w-12 transition-all duration-200 cursor-pointer border border-r-0 border-white/25"
        style={{ backgroundColor: "var(--brand-primary, #16A34A)" }}
      >
        <Settings className="w-5 h-5 group-hover:rotate-90 transition-transform duration-500" />
      </button>

      {/* Backdrop Overlay */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-[55] bg-slate-950/45 backdrop-blur-[2px] transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* Slide-Over Customizer Drawer */}
      <aside
        aria-label="Template Customizer"
        className={`fixed top-0 right-0 h-full w-full max-w-[360px] z-[60] shadow-2xl border-l transition-transform duration-300 ease-out flex flex-col ${
          isOpen ? "translate-x-0" : "translate-x-full pointer-events-none"
        } ${
          isDark
            ? "bg-[#0F172A] border-slate-800 text-slate-100"
            : "bg-white border-slate-200 text-slate-900"
        }`}
        dir="ltr"
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between shrink-0 ${
            isDark ? "border-slate-800 bg-slate-900/70" : "border-slate-100 bg-slate-50/80"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl text-white flex items-center justify-center shadow-xs shrink-0"
              style={{ backgroundColor: "var(--brand-primary, #16A34A)" }}
            >
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h2
                className={`text-xs font-extrabold uppercase tracking-wider ${
                  isDark ? "!text-white" : "!text-slate-900"
                }`}
              >
                TEMPLATE CUSTOMIZER
              </h2>
              <p
                className={`text-[11px] font-medium ${
                  isDark ? "text-slate-400" : "text-slate-500"
                }`}
              >
                Customize &amp; Preview in Real Time
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className={`p-1.5 rounded-xl transition cursor-pointer ${
              isDark
                ? "text-slate-400 hover:text-white hover:bg-slate-800"
                : "text-slate-500 hover:text-slate-900 hover:bg-slate-200/60"
            }`}
            aria-label="Close customizer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* 1. STYLE (MODE) */}
          <section className="space-y-2.5">
            <p
              className={`text-[11px] font-extrabold uppercase tracking-wider ${
                isDark ? "text-slate-400" : "text-slate-500"
              }`}
            >
              Style (Mode)
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { key: "light" as const, label: "Light", sub: "Day Mode", icon: Sun },
                { key: "dark" as const, label: "Dark", sub: "Night Mode", icon: Moon },
              ].map((m) => {
                const Icon = m.icon;
                const active = prefs.styleMode === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => updatePrefs({ styleMode: m.key })}
                    className={`relative p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col gap-2 ${
                      active
                        ? "border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/25 bg-[var(--brand-soft-tint)]/60"
                        : isDark
                        ? "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                        : "border-slate-200 bg-slate-50/70 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                          active
                            ? "text-white"
                            : isDark
                            ? "bg-slate-800 text-slate-300"
                            : "bg-white text-slate-700 border border-slate-200"
                        }`}
                        style={
                          active ? { backgroundColor: "var(--brand-primary)" } : undefined
                        }
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      {active && (
                        <span
                          className="w-5 h-5 rounded-full text-white flex items-center justify-center"
                          style={{ backgroundColor: "var(--brand-primary)" }}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div>
                      <div
                        className={`text-xs font-bold ${
                          isDark ? "text-slate-100" : "text-slate-900"
                        }`}
                      >
                        {m.label}
                      </div>
                      <div
                        className={`text-[10px] font-medium ${
                          isDark ? "text-slate-400" : "text-slate-500"
                        }`}
                      >
                        {m.sub}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. SIDEBAR TYPE */}
          <section className="space-y-2.5">
            <p
              className={`text-[11px] font-extrabold uppercase tracking-wider ${
                isDark ? "text-slate-400" : "text-slate-500"
              }`}
            >
              Sidebar Type
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { key: "default", label: "Default" },
                  { key: "minimal", label: "Minimal" },
                  { key: "horizontal", label: "Horizontal" },
                ] as { key: SidebarType; label: string }[]
              ).map((s) => {
                const active = prefs.sidebarType === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => updatePrefs({ sidebarType: s.key })}
                    className={`p-2.5 rounded-2xl border text-center transition-all cursor-pointer space-y-2 ${
                      active
                        ? "border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/25 bg-[var(--brand-soft-tint)]/50"
                        : isDark
                        ? "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                        : "border-slate-200 bg-slate-50/70 hover:border-slate-300"
                    }`}
                  >
                    {/* Mini layout skeleton preview */}
                    <div
                      className={`h-11 rounded-lg border overflow-hidden flex ${
                        isDark ? "bg-slate-950 border-slate-700" : "bg-white border-slate-200"
                      } ${s.key === "horizontal" ? "flex-col" : "flex-row"}`}
                    >
                      {s.key === "default" && (
                        <div className="w-5 h-full bg-slate-800 shrink-0" />
                      )}
                      {s.key === "minimal" && (
                        <div className="w-2.5 h-full bg-slate-800 shrink-0" />
                      )}
                      {s.key === "horizontal" && (
                        <div className="h-3 w-full bg-slate-800 shrink-0" />
                      )}
                      <div className="flex-1 p-1.5 flex flex-col gap-1">
                        <div
                          className="h-1.5 w-3/4 rounded-full"
                          style={{
                            backgroundColor: active
                              ? "var(--brand-primary)"
                              : isDark
                              ? "#334155"
                              : "#CBD5E1",
                          }}
                        />
                        <div
                          className={`h-1.5 w-1/2 rounded-full ${
                            isDark ? "bg-slate-800" : "bg-slate-200"
                          }`}
                        />
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-bold block ${
                        isDark ? "text-slate-100" : "text-slate-800"
                      }`}
                    >
                      {s.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. LAYOUT STYLE */}
          <section className="space-y-2.5">
            <p
              className={`text-[11px] font-extrabold uppercase tracking-wider ${
                isDark ? "text-slate-400" : "text-slate-500"
              }`}
            >
              Layout Style
            </p>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  {
                    key: "solid",
                    label: "Solid",
                    sub: "Crisp Clinical Cards",
                    icon: Square,
                  },
                  {
                    key: "glassmorphism",
                    label: "Glassmorphism",
                    sub: "Frosted Translucent",
                    icon: Layers,
                  },
                ] as { key: LayoutStyle; label: string; sub: string; icon: React.ElementType }[]
              ).map((ls) => {
                const Icon = ls.icon;
                const active = prefs.layoutStyle === ls.key;
                return (
                  <button
                    key={ls.key}
                    type="button"
                    onClick={() => updatePrefs({ layoutStyle: ls.key })}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                      active
                        ? "border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/25 bg-[var(--brand-soft-tint)]/50"
                        : isDark
                        ? "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                        : "border-slate-200 bg-slate-50/70 hover:border-slate-300"
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        active
                          ? "text-white"
                          : isDark
                          ? "bg-slate-800 text-slate-300"
                          : "bg-white text-slate-700 border border-slate-200"
                      }`}
                      style={
                        active ? { backgroundColor: "var(--brand-primary)" } : undefined
                      }
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-bold ${
                          isDark ? "text-slate-100" : "text-slate-900"
                        }`}
                      >
                        {ls.label}
                      </div>
                      <div
                        className={`text-[10px] leading-tight mt-0.5 ${
                          isDark ? "text-slate-400" : "text-slate-500"
                        }`}
                      >
                        {ls.sub}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. LAYOUT DIRECTION */}
          <section className="space-y-2.5">
            <p
              className={`text-[11px] font-extrabold uppercase tracking-wider ${
                isDark ? "text-slate-400" : "text-slate-500"
              }`}
            >
              Layout Direction
            </p>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { key: "ltr", label: "LTR", sub: "Left to Right", icon: AlignLeft },
                  { key: "rtl", label: "RTL", sub: "Right to Left", icon: AlignRight },
                ] as { key: LayoutDirection; label: string; sub: string; icon: React.ElementType }[]
              ).map((dirOpt) => {
                const Icon = dirOpt.icon;
                const active = prefs.direction === dirOpt.key;
                return (
                  <button
                    key={dirOpt.key}
                    type="button"
                    onClick={() => updatePrefs({ direction: dirOpt.key })}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      active
                        ? "border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/25 bg-[var(--brand-soft-tint)]/50"
                        : isDark
                        ? "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                        : "border-slate-200 bg-slate-50/70 hover:border-slate-300"
                    }`}
                  >
                    <Icon
                      className="w-4 h-4 shrink-0"
                      style={active ? { color: "var(--brand-primary)" } : undefined}
                    />
                    <div>
                      <div
                        className={`text-xs font-bold ${
                          isDark ? "text-slate-100" : "text-slate-900"
                        }`}
                      >
                        {dirOpt.label}
                      </div>
                      <div
                        className={`text-[10px] ${
                          isDark ? "text-slate-400" : "text-slate-500"
                        }`}
                      >
                        {dirOpt.sub}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 5. COLOR PALETTE */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <p
                className={`text-[11px] font-extrabold uppercase tracking-wider ${
                  isDark ? "text-slate-400" : "text-slate-500"
                }`}
              >
                Color Palette
              </p>
              <span
                className={`text-[11px] font-semibold ${
                  isDark ? "text-slate-300" : "text-slate-700"
                }`}
              >
                {BRAND_ACCENT_PALETTES[prefs.brandAccent]?.label}
              </span>
            </div>

            <div className="flex items-center gap-3">
              {(Object.keys(BRAND_ACCENT_PALETTES) as BrandAccent[]).map((key) => {
                const pal = BRAND_ACCENT_PALETTES[key];
                const active = prefs.brandAccent === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => updatePrefs({ brandAccent: key })}
                    title={pal.label}
                    aria-label={pal.label}
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer border-2 ${
                      active
                        ? "scale-110 ring-2 ring-offset-2 border-white shadow-md"
                        : "border-transparent hover:scale-105 opacity-90 hover:opacity-100"
                    }`}
                    style={{
                      backgroundColor: pal.primary,
                      ["--tw-ring-color" as any]: pal.primary,
                    }}
                  >
                    {active && <Check className="w-4 h-4 text-white" />}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div
          className={`p-4 border-t shrink-0 ${
            isDark ? "border-slate-800 bg-slate-900/70" : "border-slate-100 bg-slate-50/80"
          }`}
        >
          <button
            type="button"
            onClick={resetPrefs}
            className={`w-full py-2.5 px-4 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
              isDark
                ? "border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100"
                : "border-slate-200 bg-white hover:bg-slate-100 text-slate-800"
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Default</span>
          </button>
        </div>
      </aside>
    </>
  );
};
