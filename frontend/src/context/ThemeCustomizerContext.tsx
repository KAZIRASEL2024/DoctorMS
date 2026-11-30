"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";

export type StyleMode = "light" | "dark";
export type SidebarType = "default" | "minimal" | "horizontal";
export type LayoutStyle = "solid" | "glassmorphism";
export type LayoutDirection = "ltr" | "rtl";
export type BrandAccent = "clinical-blue" | "calm-teal" | "emerald-green" | "indigo-violet";

export interface UiPreferences {
  styleMode: StyleMode;
  sidebarType: SidebarType;
  layoutStyle: LayoutStyle;
  direction: LayoutDirection;
  brandAccent: BrandAccent;
}

export const BRAND_ACCENT_PALETTES: Record<
  BrandAccent,
  { label: string; primary: string; button: string; tint: string }
> = {
  "clinical-blue": {
    label: "Clinical Blue",
    primary: "#2563EB",
    button: "#1D4ED8",
    tint: "#EFF6FF",
  },
  "calm-teal": {
    label: "Calm Teal",
    primary: "#0D9488",
    button: "#0F766E",
    tint: "#F0FDFA",
  },
  "emerald-green": {
    label: "Emerald Green",
    primary: "#16A34A",
    button: "#15803D",
    tint: "#F0FDF4",
  },
  "indigo-violet": {
    label: "Indigo Violet",
    primary: "#4F46E5",
    button: "#4338CA",
    tint: "#EEF2FF",
  },
};

export const DEFAULT_UI_PREFS: UiPreferences = {
  styleMode: "light",
  sidebarType: "minimal",
  layoutStyle: "solid",
  direction: "ltr",
  brandAccent: "emerald-green",
};

const STORAGE_KEY = "mirhealth_ui_prefs";

interface ThemeCustomizerContextType {
  prefs: UiPreferences;
  isHydrated: boolean;
  updatePrefs: (partial: Partial<UiPreferences>) => void;
  resetPrefs: () => void;
}

const ThemeCustomizerContext = createContext<ThemeCustomizerContextType>({
  prefs: DEFAULT_UI_PREFS,
  isHydrated: false,
  updatePrefs: () => {},
  resetPrefs: () => {},
});

function syncPreferencesToDom(next: UiPreferences) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const palette = BRAND_ACCENT_PALETTES[next.brandAccent] || BRAND_ACCENT_PALETTES["emerald-green"];

  root.setAttribute("data-theme", next.styleMode);
  root.setAttribute("data-sidebar", next.sidebarType);
  root.setAttribute("data-layout-style", next.layoutStyle);
  root.setAttribute("dir", next.direction);

  if (next.styleMode === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }

  root.style.setProperty("--brand-primary", palette.primary);
  root.style.setProperty("--brand-button", palette.button);
  root.style.setProperty("--brand-tint", palette.tint);
  root.style.setProperty("--brand-soft-tint", palette.tint);
  if (next.styleMode === "dark") {
    root.style.setProperty("--brand-bg", "#111A2E");
    root.style.setProperty("--brand-text", "#F8FAFC");
  } else {
    root.style.setProperty("--brand-bg", "#FFFFFF");
    root.style.setProperty("--brand-text", "#0F172A");
  }
}

export const ThemeCustomizerProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [prefs, setPrefs] = useState<UiPreferences>(DEFAULT_UI_PREFS);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    let loaded = DEFAULT_UI_PREFS;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        loaded = {
          styleMode: parsed.styleMode === "dark" ? "dark" : "light",
          sidebarType:
            parsed.sidebarType === "default" ||
            parsed.sidebarType === "minimal" ||
            parsed.sidebarType === "horizontal"
              ? parsed.sidebarType
              : DEFAULT_UI_PREFS.sidebarType,
          layoutStyle:
            parsed.layoutStyle === "glassmorphism" ? "glassmorphism" : "solid",
          direction: parsed.direction === "rtl" ? "rtl" : "ltr",
          brandAccent:
            parsed.brandAccent && parsed.brandAccent in BRAND_ACCENT_PALETTES
              ? parsed.brandAccent
              : DEFAULT_UI_PREFS.brandAccent,
        };
      }
    } catch {
      loaded = DEFAULT_UI_PREFS;
    }
    setPrefs(loaded);
    syncPreferencesToDom(loaded);
    setIsHydrated(true);
  }, []);

  const updatePrefs = useCallback((partial: Partial<UiPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...partial };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      syncPreferencesToDom(next);
      return next;
    });
  }, []);

  const resetPrefs = useCallback(() => {
    setPrefs(DEFAULT_UI_PREFS);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_UI_PREFS));
    } catch {}
    syncPreferencesToDom(DEFAULT_UI_PREFS);
  }, []);

  return (
    <ThemeCustomizerContext.Provider
      value={{
        prefs,
        isHydrated,
        updatePrefs,
        resetPrefs,
      }}
    >
      {children}
    </ThemeCustomizerContext.Provider>
  );
};

export const useThemeCustomizer = () => useContext(ThemeCustomizerContext);
