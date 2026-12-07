import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ReactQueryProvider } from "@/lib/query-provider";
import { AuthProvider } from "@/lib/auth-context";
import { BrandingProvider } from "@/lib/branding-context";
import { DEFAULT_BRAND_COLORS, type WebsiteSettings } from "@/lib/branding";
import { SidebarProvider } from "@/lib/sidebar-context";
import { ProfilePreviewProvider } from "@/context/profile-preview-context";
import { ThemeCustomizerProvider } from "@/context/ThemeCustomizerContext";
import { ThemeCustomizer } from "@/components/layout/ThemeCustomizer";
import HospitalChatbotWidget from "@/components/HospitalChatbotWidget";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "DoctorMS - Doctor & Clinic Management System",
  description: "Commercial Multi-Tenant SaaS Doctor & Polyclinic Management Platform",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

async function getInitialBranding(): Promise<WebsiteSettings | null> {
  const rawPublicUrl = (process.env.NEXT_PUBLIC_API_URL || "").trim().replace(/\/+$/, "");
  const publicOrigin =
    rawPublicUrl && rawPublicUrl !== "/api/v1"
      ? rawPublicUrl.replace(/\/api\/v1$/, "")
      : "";
  const backendUrl = (
    process.env.BACKEND_INTERNAL_URL ||
    publicOrigin ||
    "https://doctorms.onrender.com"
  ).replace(/\/+$/, "");
  try {
    const res = await fetch(`${backendUrl}/api/v1/cms`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    // Fallback to settings/public endpoint if cms is unavailable
    try {
      const res = await fetch(`${backendUrl}/api/v1/settings/public`, {
        cache: "no-store",
        signal: AbortSignal.timeout(2500),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      // Safe fallback on network or server offline
    }
  }
  return null;
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialBranding = await getInitialBranding();

  const brandPrimary = initialBranding?.primary_color || DEFAULT_BRAND_COLORS.primary_color;
  const brandButton = initialBranding?.button_color || DEFAULT_BRAND_COLORS.button_color;
  const brandTint = initialBranding?.tint_color || DEFAULT_BRAND_COLORS.tint_color;
  const brandBg = initialBranding?.background_color || DEFAULT_BRAND_COLORS.background_color;
  const brandText = initialBranding?.text_color || DEFAULT_BRAND_COLORS.text_color;

  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${inter.variable}`}
      style={{
        ["--brand-primary" as any]: brandPrimary,
        ["--brand-button" as any]: brandButton,
        ["--brand-tint" as any]: brandTint,
        ["--brand-soft-tint" as any]: brandTint,
        ["--brand-bg" as any]: brandBg,
        ["--brand-text" as any]: brandText,
      }}
    >
      <body className={`${plusJakartaSans.className} font-sans antialiased text-slate-900 bg-[#F4F7FB] selection:bg-emerald-100 selection:text-emerald-900`}>
        <ReactQueryProvider>
          <AuthProvider>
            <BrandingProvider initialBranding={initialBranding}>
              <ThemeCustomizerProvider>
                <SidebarProvider>
                  <ProfilePreviewProvider>
                    {children}
                    <ThemeCustomizer />
                    <HospitalChatbotWidget />
                  </ProfilePreviewProvider>
                </SidebarProvider>
              </ThemeCustomizerProvider>
            </BrandingProvider>
          </AuthProvider>
        </ReactQueryProvider>
      </body>
    </html>
  );
}
