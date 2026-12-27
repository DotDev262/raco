import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { checkHealth } from "@/services/sarvamClient";
import { useRacoStore, type ThemePreference } from "@/store/useRacoStore";
import { useRacoTheme } from "@/theme/tokens";
import type { SupportedLanguage, VisualMode } from "@/types/lesson";

const THEME_OPTIONS: { id: ThemePreference; label: string; icon: string }[] = [
  { id: "light", label: "Light", icon: "☀️" },
  { id: "dark", label: "Dark", icon: "🌙" },
  { id: "adaptive", label: "Adaptive", icon: "◐" },
];

const LANGUAGE_OPTIONS: { id: SupportedLanguage; label: string }[] = [
  { id: "en", label: "EN" },
  { id: "hi", label: "HI" },
  { id: "ta", label: "TA" },
  { id: "hinglish", label: "Hinglish" },
  { id: "tanglish", label: "Tanglish" },
];

const VISUAL_MODES: { id: VisualMode; label: string }[] = [
  { id: "diagram", label: "Diagram" },
  { id: "trace", label: "Trace" },
  { id: "analogy", label: "Analogy" },
];

export default function MenuScreen() {
  const theme = useRacoTheme();
  const { colors } = theme;

  const themePreference = useRacoStore((s) => s.themePreference);
  const setThemePreference = useRacoStore((s) => s.setThemePreference);
  const language = useRacoStore((s) => s.language);
  const setLanguage = useRacoStore((s) => s.setLanguage);
  const preferredVisualMode = useRacoStore((s) => s.preferredVisualMode);
  const setPreferredVisualMode = useRacoStore((s) => s.setPreferredVisualMode);
  const backendBaseUrl = useRacoStore((s) => s.backendBaseUrl);
  const setBackendBaseUrl = useRacoStore((s) => s.setBackendBaseUrl);
  const apiCache = useRacoStore((s) => s.apiCache);
  const clearCache = useRacoStore((s) => s.clearCache);
  const resetProgress = useRacoStore((s) => s.resetProgress);

  const [urlDraft, setUrlDraft] = useState(backendBaseUrl);
  const [healthState, setHealthState] = useState<"idle" | "ok" | "err">("idle");
  const [checkingHealth, setCheckingHealth] = useState(false);

  const cacheCount = Object.keys(apiCache).length;

  const handleCheckHealth = async () => {
    setCheckingHealth(true);
    const cleaned = urlDraft.trim().replace(/\/+$/, "");
    setBackendBaseUrl(cleaned);
    const result = await checkHealth(cleaned);
    setCheckingHealth(false);
    setHealthState(result.ok ? "ok" : "err");
  };

  const handleResetProgress = () => {
    Alert.alert(
      "Reset learning progress?",
      "Clears XP, streak, completed drills, mastery, and weak queue. Keeps your theme, language, visual mode, and backend URL.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Reset", style: "destructive", onPress: () => resetProgress() },
      ],
    );
  };

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.canvas }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Menu</Text>
        <View
          style={[
            styles.versionPill,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.versionText, { color: colors.textSecondary }]}>v1.0.0</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Theme Switcher: Light | Dark | Adaptive */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text }]}>Theme</Text>
          <View
            style={[
              styles.segmentedWrap,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            {THEME_OPTIONS.map((opt) => {
              const active = themePreference === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => setThemePreference(opt.id)}
                  style={[
                    styles.segmentedTab,
                    active && {
                      backgroundColor: colors.accent,
                      borderColor: colors.accentBorder,
                      borderWidth: 2,
                      borderBottomWidth: 4,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentedText,
                      { color: active ? "#002336" : colors.textSecondary },
                    ]}
                  >
                    {opt.icon} {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Language Selector */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text }]}>Language</Text>
          <View style={styles.chipWrap}>
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = language === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => setLanguage(opt.id)}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      backgroundColor: active ? colors.emerald : colors.surfaceElevated,
                      borderColor: active ? colors.emeraldBorder : colors.border,
                      borderBottomWidth: pressed ? 2 : 4,
                      transform: [{ translateY: pressed ? 2 : 0 }],
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? "#0B2000" : colors.text },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Default Visualizer Lens */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text }]}>Default Lens</Text>
          <View
            style={[
              styles.segmentedWrap,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            {VISUAL_MODES.map((opt) => {
              const active = preferredVisualMode === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => setPreferredVisualMode(opt.id)}
                  style={[
                    styles.segmentedTab,
                    active && {
                      backgroundColor: colors.amber,
                      borderColor: colors.amberBorder,
                      borderWidth: 2,
                      borderBottomWidth: 4,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentedText,
                      { color: active ? "#5C4000" : colors.textSecondary },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Backend URL & Health Check */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.urlHeader}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Backend URL</Text>
            {healthState !== "idle" ? (
              <View
                style={[
                  styles.healthPill,
                  {
                    backgroundColor:
                      healthState === "ok" ? colors.emeraldSoft : colors.coralSoft,
                    borderColor:
                      healthState === "ok" ? colors.emeraldBorder : colors.coralBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.healthText,
                    {
                      color:
                        healthState === "ok"
                          ? theme.isDark
                            ? "#C8F7A8"
                            : "#1E4D00"
                          : theme.isDark
                            ? "#FFD6D6"
                            : "#7A0000",
                    },
                  ]}
                >
                  {healthState === "ok" ? "✓ Healthy" : "✕ Offline"}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.urlRow}>
            <TextInput
              value={urlDraft}
              onChangeText={setUrlDraft}
              onBlur={() => setBackendBaseUrl(urlDraft)}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="http://127.0.0.1:8788"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
            <Pressable
              onPress={handleCheckHealth}
              disabled={checkingHealth}
              style={({ pressed }) => [
                styles.checkBtn,
                {
                  backgroundColor: colors.accent,
                  borderColor: colors.accentBorder,
                  borderBottomWidth: pressed ? 2 : 4,
                  transform: [{ translateY: pressed ? 2 : 0 }],
                  opacity: checkingHealth ? 0.7 : 1,
                },
              ]}
            >
              <Text style={styles.checkBtnText}>{checkingHealth ? "..." : "CHECK"}</Text>
            </Pressable>
          </View>
        </View>

        {/* Grouped Storage & Reset Card */}
        <View
          style={[
            styles.groupCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Pressable
            onPress={() => {
              clearCache();
              Alert.alert("Cache cleared", "Saved hint and grade cache entries were removed.");
            }}
            style={[
              styles.groupRow,
              { borderBottomWidth: 2, borderBottomColor: colors.border },
            ]}
          >
            <View style={styles.groupLeft}>
              <Text style={styles.groupIcon}>🧹</Text>
              <Text style={[styles.groupTitle, { color: colors.text }]}>Clear Cache</Text>
            </View>
            <Text style={[styles.groupMeta, { color: colors.textSecondary }]}>
              {cacheCount} / 60
            </Text>
          </Pressable>

          <Pressable onPress={handleResetProgress} style={styles.groupRow}>
            <View style={styles.groupLeft}>
              <Text style={styles.groupIcon}>↺</Text>
              <Text style={[styles.groupTitle, { color: theme.isDark ? "#FFD6D6" : "#7A0000" }]}>
                Reset Progress
              </Text>
            </View>
            <Text style={[styles.groupChevron, { color: theme.isDark ? "#FFD6D6" : "#7A0000" }]}>
              ›
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  title: { fontSize: 24, fontWeight: "800" },
  versionPill: {
    borderWidth: 2,
    borderRadius: 9999,
    paddingHorizontal: 12,
    paddingVertical: 3,
  },
  versionText: { fontSize: 12, fontWeight: "800", fontVariant: ["tabular-nums"] },
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 14 },
  card: {
    borderWidth: 2,
    borderBottomWidth: 5,
    borderRadius: 24,
    padding: 16,
    gap: 12,
  },
  cardTitle: { fontSize: 16, fontWeight: "800" },
  segmentedWrap: {
    flexDirection: "row",
    borderWidth: 2,
    borderRadius: 20,
    padding: 4,
    gap: 4,
  },
  segmentedTab: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 4,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentedText: { fontSize: 12, fontWeight: "800" },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    borderWidth: 2,
    borderRadius: 9999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  chipText: { fontSize: 12, fontWeight: "800" },
  urlHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  healthPill: {
    borderWidth: 2,
    borderRadius: 9999,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  healthText: { fontSize: 11, fontWeight: "800" },
  urlRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: {
    flex: 1,
    borderWidth: 2,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: "600",
  },
  checkBtn: {
    borderWidth: 2,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  checkBtnText: { color: "#002336", fontSize: 12, fontWeight: "800" },
  groupCard: {
    borderWidth: 2,
    borderBottomWidth: 5,
    borderRadius: 24,
    overflow: "hidden",
  },
  groupRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  groupLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  groupIcon: { fontSize: 18 },
  groupTitle: { fontSize: 16, fontWeight: "800" },
  groupMeta: { fontSize: 12, fontWeight: "800", fontVariant: ["tabular-nums"] },
  groupChevron: { fontSize: 22, fontWeight: "800" },
});
