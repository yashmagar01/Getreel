/**
 * VidSave case-study design tokens shared by the Android app and its styling
 * configuration. Keep the blue/navy palette aligned with the Behance boards.
 */
export const colors = {
  brand: {
    solid: "#1555FF",
    navy: "#001446",
    dim: "#E7EEFF",
  },
  bg: {
    primary: "#F8FAFF",
    secondary: "#FFFFFF",
    elevated: "#F2F4FA",
  },
  text: {
    primary: "#151621",
    secondary: "#666978",
    tertiary: "#858895",
    muted: "#9699A5",
    placeholder: "#9296A3",
  },
  border: {
    card: "#E7E8ED",
    default: "#D5D7DE",
  },
  accent: {
    red: "#F04444",
    orange: "#F97316",
    green: "#22C55E",
  },
  platform: {
    verified: "#1555FF",
  },
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 9999,
} as const;

/** Tailwind color names used by NativeWind classes such as bg-brand and bg-bg-elevated. */
export const tailwindColors = {
  brand: colors.brand.solid,
  navy: colors.brand.navy,
  bg: colors.bg,
  text: colors.text,
  border: colors.border,
  accent: colors.accent,
} as const;
