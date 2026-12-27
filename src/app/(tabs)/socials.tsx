import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ALL_DRILLS } from "@/data";
import { useRacoStore } from "@/store/useRacoStore";
import { useRacoTheme } from "@/theme/tokens";

const ACTIVITY_FEED = [
  {
    id: "f1",
    icon: "💻",
    tone: "emerald" as const,
    text: "Maya cleared Shell Pipelines boss node without losing a heart.",
    time: "18m ago",
  },
  {
    id: "f2",
    icon: "🔥",
    tone: "amber" as const,
    text: "Priya reached a 14-day coding streak.",
    time: "2h ago",
  },
  {
    id: "f3",
    icon: "❤️",
    tone: "coral" as const,
    text: "Arjun recovered Sliding Window from weak queue.",
    time: "4h ago",
  },
];

export default function SocialsScreen() {
  const theme = useRacoTheme();
  const { colors } = theme;
  const [cheered, setCheered] = useState(false);

  const streakDays = useRacoStore((s) => s.streakDays);
  const completedDrillIds = useRacoStore((s) => s.completedDrillIds);
  const weakQueue = useRacoStore((s) => s.weakQueue);
  const language = useRacoStore((s) => s.language);

  const recoveryRate =
    completedDrillIds.length + weakQueue.length === 0
      ? 100
      : Math.round(
          (completedDrillIds.length / (completedDrillIds.length + weakQueue.length)) * 100,
        );

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.canvas }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Socials</Text>
        <View
          style={[
            styles.cohortPill,
            { backgroundColor: colors.accentSoft, borderColor: colors.violetBorder },
          ]}
        >
          <Text style={[styles.cohortPillText, { color: theme.isDark ? "#BCE8FF" : "#00466B" }]}>
            Fall DSA Cohort
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Cohort Streak Squad Card with Overlapping Avatars + Cheer */}
        <View
          style={[
            styles.squadCard,
            { backgroundColor: colors.surface, borderColor: colors.violetBorder },
          ]}
        >
          <View style={styles.squadTop}>
            <View style={styles.avatarStack}>
              {[
                { label: "🦝", bg: colors.surface, ring: colors.emerald },
                { label: "M", bg: colors.amber, ring: colors.surface },
                { label: "P", bg: colors.accent, ring: colors.surface },
                { label: "A", bg: colors.violet, ring: colors.surface },
              ].map((av, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.stackAvatar,
                    {
                      backgroundColor: av.bg,
                      borderColor: av.ring,
                      marginLeft: idx === 0 ? 0 : -12,
                      zIndex: 4 - idx,
                    },
                  ]}
                >
                  <Text style={styles.stackText}>{av.label}</Text>
                </View>
              ))}
            </View>
            <View
              style={[
                styles.activeBadge,
                { backgroundColor: colors.amberSoft, borderColor: colors.amberBorder },
              ]}
            >
              <Text style={[styles.activeText, { color: theme.isDark ? "#FFE484" : "#5C4000" }]}>
                👋 4 Active
              </Text>
            </View>
          </View>

          <View style={styles.squadBottom}>
            <View style={styles.squadMeta}>
              <Text style={[styles.squadTitle, { color: colors.text }]}>Cohort Streak Squad</Text>
              <Text style={[styles.squadSub, { color: colors.textSecondary }]}>
                Send a streak high-five to keep everyone going!
              </Text>
            </View>
            <Pressable
              onPress={() => setCheered(true)}
              style={({ pressed }) => [
                styles.cheerBtn,
                {
                  backgroundColor: cheered ? colors.emerald : colors.amber,
                  borderColor: cheered ? colors.emeraldBorder : colors.amberBorder,
                  borderBottomWidth: pressed ? 2 : 4,
                  transform: [{ translateY: pressed ? 2 : 0 }],
                },
              ]}
            >
              <Text style={[styles.cheerText, { color: cheered ? "#0B2000" : "#5C4000" }]}>
                {cheered ? "✓ SENT" : "🙌 CHEER"}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Mastery Snapshot Card */}
        <View
          style={[
            styles.snapshotCard,
            { backgroundColor: colors.emeraldSoft, borderColor: colors.emeraldBorder },
          ]}
        >
          <View pointerEvents="none" style={styles.shine} />
          <View style={styles.snapHeader}>
            <View
              style={[
                styles.snapMascot,
                { backgroundColor: colors.surface, borderColor: colors.emeraldBorder },
              ]}
            >
              <Text style={styles.snapEmoji}>🦝</Text>
            </View>
            <View style={styles.snapMeta}>
              <Text style={[styles.snapTitle, { color: theme.isDark ? "#C8F7A8" : "#1E4D00" }]}>
                Mastery Snapshot
              </Text>
              <Text style={[styles.snapSub, { color: theme.isDark ? "#C8F7A8" : "#1E4D00" }]}>
                Raco Learner · {language.toUpperCase()}
              </Text>
            </View>
          </View>

          <View style={styles.statGrid}>
            <View
              style={[
                styles.statTile,
                { backgroundColor: colors.surface, borderColor: colors.emeraldBorder },
              ]}
            >
              <Text style={[styles.statVal, { color: theme.isDark ? "#C8F7A8" : "#1E4D00" }]}>
                {completedDrillIds.length}/{ALL_DRILLS.length}
              </Text>
              <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Drills Won</Text>
            </View>
            <View
              style={[
                styles.statTile,
                { backgroundColor: colors.surface, borderColor: colors.amberBorder },
              ]}
            >
              <Text style={[styles.statVal, { color: theme.isDark ? "#FFE484" : "#5C4000" }]}>
                {streakDays}d
              </Text>
              <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Best Streak</Text>
            </View>
            <View
              style={[
                styles.statTile,
                { backgroundColor: colors.surface, borderColor: colors.accentBorder },
              ]}
            >
              <Text style={[styles.statVal, { color: theme.isDark ? "#BCE8FF" : "#00466B" }]}>
                {recoveryRate}%
              </Text>
              <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Recovery</Text>
            </View>
          </View>

          <Pressable
            onPress={() =>
              Alert.alert(
                "Snapshot ready",
                `Cleared ${completedDrillIds.length}/${ALL_DRILLS.length} drills · ${streakDays}d streak · ${recoveryRate}% recovery.`,
              )
            }
            style={({ pressed }) => [
              styles.shareBtn,
              {
                backgroundColor: colors.emerald,
                borderColor: colors.emeraldBorder,
                borderBottomWidth: pressed ? 2 : 5,
                transform: [{ translateY: pressed ? 3 : 0 }],
              },
            ]}
          >
            <Text style={styles.shareText}>↗  SHARE SNAPSHOT</Text>
          </Pressable>
        </View>

        {/* Cohort Activity Feed */}
        <Text style={[styles.heading, { color: colors.text }]}>Cohort Activity</Text>
        <View
          style={[
            styles.feedCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {ACTIVITY_FEED.map((item, idx) => {
            const bg =
              item.tone === "emerald"
                ? colors.emeraldSoft
                : item.tone === "amber"
                  ? colors.amberSoft
                  : colors.coralSoft;
            const brd =
              item.tone === "emerald"
                ? colors.emeraldBorder
                : item.tone === "amber"
                  ? colors.amberBorder
                  : colors.coralBorder;

            return (
              <View
                key={item.id}
                style={[
                  styles.feedRow,
                  idx < ACTIVITY_FEED.length - 1 && {
                    borderBottomWidth: 2,
                    borderBottomColor: colors.border,
                    paddingBottom: 12,
                  },
                ]}
              >
                <View style={[styles.feedIconBox, { backgroundColor: bg, borderColor: brd }]}>
                  <Text style={styles.feedEmoji}>{item.icon}</Text>
                </View>
                <View style={styles.feedMeta}>
                  <Text style={[styles.feedText, { color: colors.text }]}>{item.text}</Text>
                  <Text style={[styles.feedTime, { color: colors.textSecondary }]}>
                    {item.time}
                  </Text>
                </View>
              </View>
            );
          })}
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
  cohortPill: {
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRadius: 9999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  cohortPillText: { fontSize: 12, fontWeight: "800" },
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 18 },
  squadCard: {
    borderWidth: 2,
    borderBottomWidth: 6,
    borderRadius: 28,
    padding: 16,
    gap: 14,
  },
  squadTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  avatarStack: { flexDirection: "row", alignItems: "center" },
  stackAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  stackText: { fontSize: 16, fontWeight: "800", color: "#1E293B" },
  activeBadge: {
    borderWidth: 2,
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  activeText: { fontSize: 12, fontWeight: "800" },
  squadBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  squadMeta: { flex: 1 },
  squadTitle: { fontSize: 16, fontWeight: "800" },
  squadSub: { fontSize: 13, fontWeight: "700", marginTop: 2 },
  cheerBtn: {
    borderWidth: 2,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  cheerText: { fontSize: 13, fontWeight: "800" },
  snapshotCard: {
    borderWidth: 2,
    borderBottomWidth: 6,
    borderRadius: 28,
    padding: 16,
    gap: 14,
    overflow: "hidden",
  },
  shine: {
    position: "absolute",
    top: 8,
    left: 20,
    width: 64,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.45)",
  },
  snapHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  snapMascot: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  snapEmoji: { fontSize: 26 },
  snapMeta: { flex: 1 },
  snapTitle: { fontSize: 20, fontWeight: "800" },
  snapSub: { fontSize: 13, fontWeight: "700", opacity: 0.9 },
  statGrid: { flexDirection: "row", gap: 8 },
  statTile: {
    flex: 1,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRadius: 18,
    paddingVertical: 10,
    alignItems: "center",
  },
  statVal: { fontSize: 19, fontWeight: "800", fontVariant: ["tabular-nums"] },
  statLbl: { fontSize: 11, fontWeight: "800", marginTop: 2 },
  shareBtn: {
    borderWidth: 2,
    borderRadius: 18,
    paddingVertical: 11,
    alignItems: "center",
  },
  shareText: { color: "#0B2000", fontSize: 14, fontWeight: "800", letterSpacing: 0.4 },
  heading: { fontSize: 20, fontWeight: "800" },
  feedCard: {
    borderWidth: 2,
    borderBottomWidth: 5,
    borderRadius: 24,
    padding: 14,
    gap: 12,
  },
  feedRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  feedIconBox: {
    width: 40,
    height: 40,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  feedEmoji: { fontSize: 18 },
  feedMeta: { flex: 1, gap: 2 },
  feedText: { fontSize: 14, fontWeight: "700", lineHeight: 20 },
  feedTime: { fontSize: 12, fontWeight: "800" },
});
