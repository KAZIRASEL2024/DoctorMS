"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";

export type StyleMode = "light" | "dark";
export type SidebarType = "default" | "minimal" | "horizontal";
export type LayoutStyle = "solid" | "glassmorphism";
export type LayoutDirection = "ltr" | "rtl";
export type BrandAccent = "default-navy" | "ocean-blue" | "medical-teal" | "emerald-green" | "royal-purple";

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
  "default-navy": {
    label: "Default Navy",
    primary: "#0A3161",
    button: "#072448",
    tint: "#F7FAFF",
  },
  "ocean-blue": {
    label: "Ocean Blue",
    primary: "#1D4ED8",
    button: "#1E40AF",
    tint: "#EFF6FF",
  },
  "medical-teal": {
    label: "Medical Teal",
    primary: "#0D9488",
    button: "#0F766E",
    tint: "#F0FDFA",
  },
  "emerald-green": {
    label: "Emerald Green",
    primary: "#059669",
    button: "#047857",
    tint: "#ECFDF5",
  },
  "royal-purple": {
    label: "Royal Purple",
    primary: "#6D28D9",
    button: "#5B21B6",
    tint: "#F5F3FF",
  },
};

export const DEFAULT_UI_PREFS: UiPreferences = {
  styleMode: "light",
  sidebarType: "minimal",
  layoutStyle: "solid",
  direction: "ltr",
  brandAccent: "default-navy",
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
