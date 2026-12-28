import { useSyncExternalStore } from "react";
import { Platform, useColorScheme } from "react-native";

import { useRacoStore, type ThemePreference } from "@/store/useRacoStore";

export type { ThemePreference };

export interface RacoMapColors {
  gold: string;
  goldSoft: string;
  goldHalo: string;
  goldText: string;
  goldBtnText: string;
  done: string;
  doneSoft: string;
  doneText: string;
  warn: string;
  warnSoft: string;
  warnText: string;
  lockedRing: string;
  lockedFill: string;
  lockedText: string;
  mutedLine: string;
  surface: string;
  surfaceBorder: string;
  labelActive: string;
  labelMuted: string;
}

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

  // Semantic accents
  accent: string;
  accentLight: string;
  accentBorder: string;
  accentSoft: string;
  accentText: string;

  emerald: string;
  emeraldBorder: string;
  emeraldSoft: string;
  emeraldText: string;

  amber: string;
  amberBorder: string;
  amberSoft: string;
  amberText: string;

  coral: string;
  coralBorder: string;
  coralSoft: string;
  coralText: string;

  violet: string;
  violetBorder: string;
  violetSoft: string;
  violetText: string;

  // Graph connectors
  edgeActive: string;
  edgeActiveGlow: string;
  edgeRemediation: string;
  edgeMuted: string;

  // Tab bar / sidebar rail
  tabBarBg: string;
  tabBarBorder: string;
  tabActiveBg: string;

  // Code block
  codeBg: string;
  codeText: string;

  // Unified constellation map palette
  map: RacoMapColors;
}

export interface RacoFonts {
  sans: string;
  mono: string;
}

export interface RacoTypeScale {
  title: { fontSize: number; lineHeight: number; fontWeight: "800" };
  heading: { fontSize: number; lineHeight: number; fontWeight: "700" };
  subhead: { fontSize: number; lineHeight: number; fontWeight: "700" };
  body: { fontSize: number; lineHeight: number; fontWeight: "500" };
  label: { fontSize: number; lineHeight: number; fontWeight: "600" };
  caption: { fontSize: number; lineHeight: number; fontWeight: "500" };
  mono: { fontSize: number; lineHeight: number; fontWeight: "500" };
}

export interface RacoTheme {
  mode: "light" | "dark";
  isDark: boolean;
  colors: RacoColors;
  fonts: RacoFonts;
  typeScale: RacoTypeScale;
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
  fonts: {
    sans: Platform.select({
      web: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      default: "System",
    }) as string,
    mono: Platform.select({
      web: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
      ios: "Menlo",
      android: "monospace",
      default: "monospace",
    }) as string,
  },
  typeScale: {
    title: { fontSize: 26, lineHeight: 32, fontWeight: "800" as const },
    heading: { fontSize: 19, lineHeight: 24, fontWeight: "700" as const },
    subhead: { fontSize: 15, lineHeight: 20, fontWeight: "700" as const },
    body: { fontSize: 14, lineHeight: 20, fontWeight: "500" as const },
    label: { fontSize: 13, lineHeight: 18, fontWeight: "600" as const },
    caption: { fontSize: 11.5, lineHeight: 16, fontWeight: "500" as const },
    mono: { fontSize: 12.5, lineHeight: 18, fontWeight: "500" as const },
  },
  radii: {
    sm: 10,
    md: 14,
    lg: 20,
    xl: 24,
    pill: 9999,
  },
  borderWidth: {
    card: 1.5,
    chunky: 2,
    offset: 4,
    nodeOffset: 5,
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
    canvas: "#F7F8FA",
    canvasGrid: "#EBEEF2",
    surface: "#FFFFFF",
    surfaceElevated: "#F2F4F7",
    surfaceMuted: "#EBEEF2",
    surfacePressed: "#E2E6EC",
    border: "#D5D9E2",
    borderStrong: "#C3C9D4",
    borderOffset: "#B8BFCC",
    text: "#0F172A",
    textSecondary: "#475569",
    textMuted: "#64748B",
    textOnAccent: "#FFFFFF",

    accent: "#16A3E6",
    accentLight: "#7DD3FC",
    accentBorder: "#1082BA",
    accentSoft: "#E0F2FE",
    accentText: "#0B4A6E",

    emerald: "#4AB300",
    emeraldBorder: "#398C00",
    emeraldSoft: "#E7F7DB",
    emeraldText: "#1E4D00",

    amber: "#E5A500",
    amberBorder: "#C28B00",
    amberSoft: "#FFF4CC",
    amberText: "#5A3E00",

    coral: "#E54848",
    coralBorder: "#C43131",
    coralSoft: "#FFE5E5",
    coralText: "#7A1212",

    violet: "#9B5DE5",
    violetBorder: "#7B3EC4",
    violetSoft: "#F3EBFF",
    violetText: "#3C1A6B",

    edgeActive: "#4AB300",
    edgeActiveGlow: "#E7F7DB",
    edgeRemediation: "#E54848",
    edgeMuted: "#CBD5E1",

    tabBarBg: "#FFFFFF",
    tabBarBorder: "#D5D9E2",
    tabActiveBg: "#E0F2FE",

    codeBg: "#111A1F",
    codeText: "#F1F5F9",

    map: {
      gold: "#D99B00",
      goldSoft: "#FFF6D6",
      goldHalo: "rgba(217, 155, 0, 0.14)",
      goldText: "#5A3F00",
      goldBtnText: "#231900",
      done: "#3F9E00",
      doneSoft: "#E8F8DC",
      doneText: "#1E4D00",
      warn: "#D93B3B",
      warnSoft: "#FFE8E8",
      warnText: "#7A1212",
      lockedRing: "#CBD5E1",
      lockedFill: "#F1F5F9",
      lockedText: "#94A3B8",
      mutedLine: "#CBD5E1",
      surface: "#FFFFFF",
      surfaceBorder: "#D5D9E2",
      labelActive: "#0F172A",
      labelMuted: "#64748B",
    },
  },
};

export const darkTheme: RacoTheme = {
  mode: "dark",
  isDark: true,
  ...SHARED_METRICS,
  colors: {
    canvas: "#111A1F",
    canvasGrid: "#1C2830",
    surface: "#1A252B",
    surfaceElevated: "#22313A",
    surfaceMuted: "#24343D",
    surfacePressed: "#2D3F4A",
    border: "#2E3F49",
    borderStrong: "#3B4F5B",
    borderOffset: "#0B1114",
    text: "#F1F5F9",
    textSecondary: "#9FB0BE",
    textMuted: "#6B7F8E",
    textOnAccent: "#FFFFFF",

    accent: "#29B6F6",
    accentLight: "#BCE8FF",
    accentBorder: "#1493CE",
    accentSoft: "#0E3449",
    accentText: "#BCE8FF",

    emerald: "#58CC02",
    emeraldBorder: "#419A00",
    emeraldSoft: "#1B3F1E",
    emeraldText: "#C5F5A4",

    amber: "#F5C451",
    amberBorder: "#CC9C2B",
    amberSoft: "#3E310E",
    amberText: "#FFE9A8",

    coral: "#FF6B6B",
    coralBorder: "#D94444",
    coralSoft: "#4A181E",
    coralText: "#FFC9C9",

    violet: "#B980F0",
    violetBorder: "#8F54CC",
    violetSoft: "#301B47",
    violetText: "#E2CCFF",

    edgeActive: "#58CC02",
    edgeActiveGlow: "#1B3F1E",
    edgeRemediation: "#FF6B6B",
    edgeMuted: "#2E3F49",

    tabBarBg: "#162026",
    tabBarBorder: "#273740",
    tabActiveBg: "#0E3449",

    codeBg: "#0B1216",
    codeText: "#F1F5F9",

    map: {
      gold: "#F5C451",
      goldSoft: "rgba(245, 196, 81, 0.16)",
      goldHalo: "rgba(245, 196, 81, 0.10)",
      goldText: "#FFE9A8",
      goldBtnText: "#231900",
      done: "#58CC02",
      doneSoft: "rgba(88, 204, 2, 0.14)",
      doneText: "#B8F58C",
      warn: "#FF6B6B",
      warnSoft: "rgba(255, 107, 107, 0.14)",
      warnText: "#FFC2C2",
      lockedRing: "#334155",
      lockedFill: "#1A2328",
      lockedText: "#64748B",
      mutedLine: "#475569",
      surface: "#1A252B",
      surfaceBorder: "#2E3F49",
      labelActive: "#F1F5F9",
      labelMuted: "#6B7F8E",
    },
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

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export function useRacoTheme(): RacoTheme {
  const preference = useRacoStore((s) => s.themePreference);
  const systemScheme = useColorScheme();
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  if (Platform.OS === "web" && !hydrated) {
    return lightTheme;
  }
  return resolveTheme(preference, systemScheme);
}
