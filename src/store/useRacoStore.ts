import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import {
  applyDrillResult,
  getRefilledHearts,
  type DrillOutcome,
  type DrillResultUpdate,
} from "@/services/lessonEngine";
import type { ConceptMastery, Drill, SupportedLanguage, VisualMode } from "@/types/lesson";

export type { VisualMode } from "@/types/lesson";

const MAX_CACHE_ENTRIES = 60;

export interface ApiCacheEntry<T = unknown> {
  value: T;
  createdAt: number;
}

export function getDefaultBackendUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_BACKEND_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  // Android emulator maps host loopback to 10.0.2.2; backend dev script runs on 8788.
  return Platform.OS === "android" ? "http://10.0.2.2:8788" : "http://127.0.0.1:8788";
}

export type ThemePreference = "light" | "dark" | "adaptive";

export interface RacoPersistedState {
  xp: number;
  dailyXp: number;
  dailyGoalXp: number;
  streakDays: number;
  streakFreezes: number;
  lastActiveDate: string | null;
  hearts: number;
  maxHearts: number;
  lastHeartRefillAt: number;
  sessionCombo: number;
  language: SupportedLanguage;
  preferredVisualMode: VisualMode;
  themePreference: ThemePreference;
  completedDrillIds: string[];
  mastery: Record<string, ConceptMastery>;
  weakQueue: string[];
  apiCache: Record<string, ApiCacheEntry>;
  backendBaseUrl: string;
}

export interface RacoStore extends RacoPersistedState {
  // Transient UI state (excluded from persistence via partialize).
  isLoading: boolean;
  lastError: string | null;

  setLanguage: (language: SupportedLanguage) => void;
  setPreferredVisualMode: (mode: VisualMode) => void;
  setThemePreference: (themePreference: ThemePreference) => void;
  setBackendBaseUrl: (url: string) => void;
  recordDrillResult: (drill: Drill, outcome: DrillOutcome) => DrillResultUpdate;
  refillHearts: () => void;
  getCached: <T>(key: string) => T | undefined;
  setCached: <T>(key: string, value: T) => void;
  clearCache: () => void;
  setLoading: (loading: boolean) => void;
  setLastError: (error: string | null) => void;
  resetProgress: () => void;
}

function createInitialPersistedState(): RacoPersistedState {
  return {
    xp: 0,
    dailyXp: 0,
    dailyGoalXp: 50,
    streakDays: 0,
    streakFreezes: 1,
    lastActiveDate: null,
    hearts: 5,
    maxHearts: 5,
    lastHeartRefillAt: Date.now(),
    sessionCombo: 0,
    language: "hinglish",
    preferredVisualMode: "diagram",
    themePreference: "adaptive",
    completedDrillIds: [],
    mastery: {},
    weakQueue: [],
    apiCache: {},
    backendBaseUrl: getDefaultBackendUrl(),
  };
}

export const useRacoStore = create<RacoStore>()(
  persist(
    (set, get) => ({
      ...createInitialPersistedState(),
      isLoading: false,
      lastError: null,

      setLanguage: (language) => set({ language }),

      setPreferredVisualMode: (preferredVisualMode) => set({ preferredVisualMode }),

      setThemePreference: (themePreference) => set({ themePreference }),

      setBackendBaseUrl: (url) => set({ backendBaseUrl: url.trim().replace(/\/+$/, "") }),

      recordDrillResult: (drill, outcome) => {
        const result = applyDrillResult(get(), drill, outcome);
        set({
          xp: result.xp,
          dailyXp: result.dailyXp,
          dailyGoalXp: result.dailyGoalXp,
          streakDays: result.streakDays,
          streakFreezes: result.streakFreezes,
          lastActiveDate: result.lastActiveDate,
          hearts: result.hearts,
          maxHearts: result.maxHearts,
          lastHeartRefillAt: result.lastHeartRefillAt,
          sessionCombo: result.sessionCombo,
          completedDrillIds: result.completedDrillIds,
          mastery: result.mastery,
          weakQueue: result.weakQueue,
        });
        return result;
      },

      refillHearts: () => {
        const { hearts, maxHearts, lastHeartRefillAt } = get();
        const next = getRefilledHearts(hearts, maxHearts, lastHeartRefillAt);
        if (next.hearts !== hearts || next.lastHeartRefillAt !== lastHeartRefillAt) {
          set(next);
        }
      },

      getCached: <T>(key: string) => {
        const entry = get().apiCache[key];
        return entry ? (entry.value as T) : undefined;
      },

      setCached: <T>(key: string, value: T) => {
        // Keep base64 WAV audio out of AsyncStorage; speakText caches files on disk.
        if (key.startsWith("speak:")) return;
        const current = get().apiCache;
        const next: Record<string, ApiCacheEntry> = {
          ...current,
          [key]: { value, createdAt: Date.now() },
        };
        const keys = Object.keys(next);
        if (keys.length > MAX_CACHE_ENTRIES) {
          keys
            .sort((a, b) => next[a].createdAt - next[b].createdAt)
            .slice(0, keys.length - MAX_CACHE_ENTRIES)
            .forEach((oldest) => {
              delete next[oldest];
            });
        }
        set({ apiCache: next });
      },

      clearCache: () => set({ apiCache: {} }),

      setLoading: (isLoading) => set({ isLoading }),

      setLastError: (lastError) => set({ lastError }),

      resetProgress: () =>
        set({
          ...createInitialPersistedState(),
          language: get().language,
          preferredVisualMode: get().preferredVisualMode,
          themePreference: get().themePreference,
          backendBaseUrl: get().backendBaseUrl,
          isLoading: false,
          lastError: null,
        }),
    }),
    {
      name: "raco-store-v1",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state): RacoPersistedState => ({
        xp: state.xp,
        dailyXp: state.dailyXp,
        dailyGoalXp: state.dailyGoalXp,
        streakDays: state.streakDays,
        streakFreezes: state.streakFreezes,
        lastActiveDate: state.lastActiveDate,
        hearts: state.hearts,
        maxHearts: state.maxHearts,
        lastHeartRefillAt: state.lastHeartRefillAt,
        sessionCombo: state.sessionCombo,
        language: state.language,
        preferredVisualMode: state.preferredVisualMode,
        themePreference: state.themePreference,
        completedDrillIds: state.completedDrillIds,
        mastery: state.mastery,
        weakQueue: state.weakQueue,
        apiCache: state.apiCache,
        backendBaseUrl: state.backendBaseUrl,
      }),
    },
  ),
);
