export interface WebsiteSettings {
  hospital_name: string;
  tagline: string;
  emergency_hotline: string;
  contact_email: string;
  address: string;
  hero_title?: string;
  hero_subtitle?: string;
  logo_url?: string | null;
  hero_image_url?: string | null;
  theme_preset?: string;
  primary_color?: string;
  button_color?: string;
  tint_color?: string;
  background_color?: string;
  text_color?: string;
}

export const DEFAULT_BRAND_COLORS = {
  theme_preset: "signature-green",
  primary_color: "#059669",
  button_color: "#047857",
  tint_color: "#ECFDF5",
  background_color: "#FFFFFF",
  text_color: "#0F172A",
};
