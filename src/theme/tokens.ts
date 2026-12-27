import { useColorScheme } from "react-native";

import { useRacoStore, type ThemePreference } from "@/store/useRacoStore";

export type { ThemePreference };

export interface RacoColors {
  canvas: string;
  canvasGrid: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  surfacePressed: string;
  border: string;
  borderStrong: string;
  borderOffset: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  textOnAccent: string;

  // High-contrast tactile accents (Sky Blue = active path / primary CTA)
  accent: string;
  accentLight: string;
  accentBorder: string;
  accentSoft: string;

  // Completed nodes (Leaf Green)
  emerald: string;
  emeraldBorder: string;
  emeraldSoft: string;

  // Streak & combo (Sunny Gold)
  amber: string;
  amberBorder: string;
  amberSoft: string;

  // Lives / hearts & weak queue (Coral Red)
  coral: string;
  coralBorder: string;
  coralSoft: string;

  // Boss / competition (Royal Purple)
  violet: string;
  violetBorder: string;
  violetSoft: string;

  // Graph connectors
  edgeActive: string;
  edgeActiveGlow: string;
  edgeRemediation: string;
  edgeMuted: string;

  // Tab bar
  tabBarBg: string;
  tabBarBorder: string;
  tabActiveBg: string;

  // Code block
  codeBg: string;
  codeText: string;
}

export interface RacoTheme {
  mode: "light" | "dark";
  isDark: boolean;
  colors: RacoColors;
  radii: {
    sm: number;
    md: number;
    lg: number;
    xl: number;
    pill: number;
  };
  borderWidth: {
    card: number;
    chunky: number;
    offset: number;
    nodeOffset: number;
  };
  spacing: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
  };
}

const SHARED_METRICS = {
  radii: {
    sm: 12,
    md: 16,
    lg: 24,
    xl: 28,
    pill: 9999,
  },
  borderWidth: {
    card: 2,
    chunky: 3,
    offset: 4,
    nodeOffset: 6,
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
  },
};

export const lightTheme: RacoTheme = {
  mode: "light",
  isDark: false,
  ...SHARED_METRICS,
  colors: {
    canvas: "#FFFDF7",
    canvasGrid: "#EFECE1",
    surface: "#FFFFFF",
    surfaceElevated: "#F7F4EB",
    surfaceMuted: "#EFECE1",
    surfacePressed: "#E5E1D5",
    border: "#D5D9E2",
    borderStrong: "#D5D9E2",
    borderOffset: "#C5CBD6",
    text: "#1E293B",
    textSecondary: "#475569",
    textMuted: "#64748B",
    textOnAccent: "#FFFFFF",

    // Sky Blue
    accent: "#1CB0F6",
    accentLight: "#7DD3FC",
    accentBorder: "#1899D6",
    accentSoft: "#DCF3FF",

    // Leaf Green
    emerald: "#58CC02",
    emeraldBorder: "#46A302",
    emeraldSoft: "#E2F9D1",

    // Sunny Gold
    amber: "#FFC800",
    amberBorder: "#E5A500",
    amberSoft: "#FFF3C4",

    // Coral Red
    coral: "#FF4B4B",
    coralBorder: "#EA2B2B",
    coralSoft: "#FFE3E3",

    // Royal Purple
    violet: "#CE82FF",
    violetBorder: "#A55EEA",
    violetSoft: "#F3E8FF",

    edgeActive: "#58CC02",
    edgeActiveGlow: "#E2F9D1",
    edgeRemediation: "#FF4B4B",
    edgeMuted: "#D5D9E2",

    tabBarBg: "#FFFFFF",
    tabBarBorder: "#D5D9E2",
    tabActiveBg: "#DCF3FF",

    codeBg: "#131F24",
    codeText: "#F1F5F9",
  },
};

export const darkTheme: RacoTheme = {
  mode: "dark",
  isDark: true,
  ...SHARED_METRICS,
  colors: {
    canvas: "#131F24",
    canvasGrid: "#202F36",
    surface: "#202F36",
    surfaceElevated: "#2B3E47",
    surfaceMuted: "#2B3E47",
    surfacePressed: "#37464F",
    border: "#37464F",
    borderStrong: "#37464F",
    borderOffset: "#0D1518",
    text: "#F1F5F9",
    textSecondary: "#94A3B8",
    textMuted: "#728196",
    textOnAccent: "#FFFFFF",

    // Sky Blue
    accent: "#1CB0F6",
    accentLight: "#BCE8FF",
    accentBorder: "#1899D6",
    accentSoft: "#0B3A53",

    // Leaf Green
    emerald: "#58CC02",
    emeraldBorder: "#46A302",
    emeraldSoft: "#1E4620",

    // Sunny Gold
    amber: "#FFC800",
    amberBorder: "#E5A500",
    amberSoft: "#4D3800",

    // Coral Red
    coral: "#FF6B6B",
    coralBorder: "#EA2B2B",
    coralSoft: "#5C141B",

    // Royal Purple
    violet: "#CE82FF",
    violetBorder: "#A55EEA",
    violetSoft: "#3B1E54",

    edgeActive: "#58CC02",
    edgeActiveGlow: "#1E4620",
    edgeRemediation: "#FF6B6B",
    edgeMuted: "#37464F",

    tabBarBg: "#202F36",
    tabBarBorder: "#37464F",
    tabActiveBg: "#0B3A53",

    codeBg: "#0D1518",
    codeText: "#F1F5F9",
  },
};

export function resolveTheme(
  preference: ThemePreference,
  systemScheme: "light" | "dark" | null | undefined,
): RacoTheme {
  if (preference === "light") return lightTheme;
  if (preference === "dark") return darkTheme;
  return systemScheme === "dark" ? darkTheme : lightTheme;
}

export function useRacoTheme(): RacoTheme {
  const preference = useRacoStore((s) => s.themePreference);
  const systemScheme = useColorScheme();
  return resolveTheme(preference, systemScheme);
}
