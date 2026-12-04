/**
 * VidSave design tokens — SINGLE SOURCE OF TRUTH for the mobile app.
 * Source: Dribbble_Case_Study (VidSave_Assets_Clean slides 09/14/16/17/18).
 * Brand hexes sampled from mockups: blue #1555FF, navy #001446, orange #F97316,
 * muted gray #C7C7CC. bg tint approximated from screen backgrounds.
 * Type: Inter (Regular/Medium/Bold), heavy-bold headings. Logo: "Vid" black + "Save" blue.
 *
 * Separate app, separate UI: values intentionally differ from Getreel web
 * (which keeps its own globals.css). Never hardcode hex in JSX — import from here.
 */

export const colors = {
  brand: {
    gradient: "linear-gradient(135deg, #1555FF, #001446)", // ponytail: CSS only — RN uses solid + gradient stops below
    gradientStops: ["#1555FF", "#001446"] as const, // navy feature cards, onboarding panel
    solid: "#1555FF", // all primary buttons, active states
    navy: "#001446", // Convert button, "All" tab, drawer X, auth text
    dim: "rgba(21, 85, 255, 0.08)",
    border: "rgba(21, 85, 255, 0.28)",
  },
  bg: {
    primary: "#F2F6FF", // ponytail: light-blue screen tint, approximated from mockups
    secondary: "#FFFFFF",
    card: "#FFFFFF",
    elevated: "#F3F2F7",
    hover: "#EFEAF6",
    softCoral: "#F0F9FF",
    softPink: "#DBEAFE",
  },
  border: {
    subtle: "rgba(17, 18, 19, 0.06)",
    default: "rgba(17, 18, 19, 0.08)",
    hover: "rgba(17, 18, 19, 0.14)",
    active: "rgba(17, 18, 19, 0.22)",
    card: "rgba(17, 18, 31, 0.07)",
  },
  text: {
    primary: "#14141F",
    secondary: "#55556A",
    tertiary: "#76768A",
    muted: "#9CA3AF",
    placeholder: "#B9B9C7",
  },
  accent: {
    info: "#4A90D9",
    green: "#22C55E",
    red: "#EF4444", // Failed downloads
    amber: "#F59E0B",
    purple: "#8B5CF6",
    orange: "#F97316", // VidSave secondary accent, sparing use only
  },
  platform: {
    instagram: "#E1306C", // icons/badges only, never CTAs
    youtube: "#FF0000",
    verified: "#1D9BF0",
    link: "#1555FF",
  },
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 20, // ALL cards
  xl: 24,
  pill: 9999, // ALL buttons, pills, tabs, bottom nav
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  "2xl": 48,
  "3xl": 64,
} as const;

// ponytail: RN has no CSS box-shadow — keep token shapes minimal (color/offset/radius), expand only when a card needs it
export const shadows = {
  sm: { color: "rgba(20,20,40,0.05)", offset: { width: 0, height: 1 }, radius: 3, elevation: 1 },
  md: { color: "rgba(20,20,40,0.07)", offset: { width: 0, height: 6 }, radius: 18, elevation: 3 },
  lg: { color: "rgba(20,20,40,0.10)", offset: { width: 0, height: 16 }, radius: 40, elevation: 6 },
  brand: { color: "rgba(21,85,255,0.32)", offset: { width: 0, height: 6 }, radius: 20, elevation: 4 },
  premium: { color: "rgba(20,20,40,0.07)", offset: { width: 0, height: 12 }, radius: 32, elevation: 4 },
} as const;

export const typography = {
  family: "Inter", // ponytail: system fallback on native until font assets land — never add a second font
  hero: { size: 28, lineHeight: 34, weight: "800" as const }, // "Instagram Video Downloader"
  h2: { size: 20, lineHeight: 25, weight: "800" as const },
  cardTitle: { size: 15, lineHeight: 20, weight: "700" as const },
  body: { size: 14, lineHeight: 21, weight: "400" as const },
  caption: { size: 12, lineHeight: 18, weight: "400" as const },
  label: { size: 11, lineHeight: 14, weight: "700" as const },
} as const;

/** Tailwind/NativeWind color map — spread into tailwind.config.js `theme.extend.colors`. */
export const tailwindColors = {
  brand: colors.brand.solid,
  navy: colors.brand.navy,
  "brand-dim": colors.brand.dim,
  "brand-border": colors.brand.border,
  "bg-primary": colors.bg.primary,
  "bg-card": colors.bg.card,
  "bg-elevated": colors.bg.elevated,
  "bg-hover": colors.bg.hover,
  "text-primary": colors.text.primary,
  "text-secondary": colors.text.secondary,
  "text-tertiary": colors.text.tertiary,
  "text-muted": colors.text.muted,
  "accent-info": colors.accent.info,
  "accent-green": colors.accent.green,
  "accent-red": colors.accent.red,
  "accent-amber": colors.accent.amber,
  "accent-purple": colors.accent.purple,
  "accent-orange": colors.accent.orange,
} as const;

export type DesignTokens = {
  colors: typeof colors;
  radius: typeof radius;
  spacing: typeof spacing;
  shadows: typeof shadows;
};

export default { colors, radius, spacing, shadows, typography, tailwindColors } as const;
