import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { SnapshotShareModal } from "@/components/SnapshotShareModal";
import { ALL_DRILLS } from "@/data";
import { useResponsive } from "@/hooks/useResponsive";
import { toDayKey } from "@/services/lessonEngine";
import {
  fetchCohortState,
  sendCohortCheer,
  type CohortActivityDto,
} from "@/services/sarvamClient";
import { useRacoStore } from "@/store/useRacoStore";
import { useRacoTheme } from "@/theme/tokens";

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return "just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86_400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86_400)}d ago`;
}

export default function SocialsScreen() {
  const theme = useRacoTheme();
  const { colors } = theme;
  const { contentMaxWidth } = useResponsive();
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const [cheers, setCheers] = useState(0);
  const [activities, setActivities] = useState<CohortActivityDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [cheering, setCheering] = useState(false);

  const learnerId = useRacoStore((s) => s.learnerId);
  const learnerName = useRacoStore((s) => s.learnerName);
  const xp = useRacoStore((s) => s.xp);
  const bestStreakDays = useRacoStore((s) => s.bestStreakDays);
  const completedDrillIds = useRacoStore((s) => s.completedDrillIds);
  const mastery = useRacoStore((s) => s.mastery);
  const cheeredDate = useRacoStore((s) => s.cheeredDate);
  const setCheeredToday = useRacoStore((s) => s.setCheeredToday);
  const language = useRacoStore((s) => s.language);

  const todayKey = toDayKey(new Date());
  const cheeredToday = cheeredDate === todayKey;

  useEffect(() => {
    let active = true;
    fetchCohortState().then((res) => {
      if (!active) return;
      if (res.ok) {
        setCheers(res.data.cheers);
        setActivities(res.data.activities);
      } else {
        setSyncError(res.error.message);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  // Compute recovery/accuracy strictly when at least 1 real attempt exists.
  const { hasAttempts, recoveryRate } = useMemo(() => {
    let attempts = 0;
    let wrongs = 0;
    for (const m of Object.values(mastery)) {
      attempts += m.attempts;
      wrongs += m.wrongCount;
    }
    if (attempts === 0) {
      return { hasAttempts: false, recoveryRate: 0 };
    }
    const accuracy = Math.round(((attempts - wrongs) / attempts) * 100);
    return { hasAttempts: true, recoveryRate: Math.max(0, Math.min(100, accuracy)) };
  }, [mastery]);

  const handleCheer = async () => {
    if (cheeredToday || cheering) return;
    setCheering(true);
    setSyncError(null);

    const res = await sendCohortCheer({ userId: learnerId, displayName: learnerName });
    if (res.ok) {
      setCheeredToday();
      setCheers(res.data.cheers);
      setActivities(res.data.activities);
    } else {
      setSyncError(res.error.message);
    }
    setCheering(false);
  };

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.canvas }]}>
      <View style={[styles.header, { maxWidth: contentMaxWidth }]}>
        <Text style={[styles.title, { color: colors.text }]}>Socials</Text>
        <View
          style={[
            styles.cohortPill,
            { backgroundColor: colors.accentSoft, borderColor: colors.violetBorder },
          ]}
        >
          <Text style={[styles.cohortPillText, { color: colors.accentText }]}>
            {cheers} {cheers === 1 ? "cheer" : "cheers"}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { maxWidth: contentMaxWidth }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Streak Squad Card */}
        <View
          style={[
            styles.squadCard,
            { backgroundColor: colors.surface, borderColor: colors.violetBorder },
          ]}
        >
          <View style={styles.squadBottom}>
            <View style={styles.squadMeta}>
              <Text style={[styles.squadTitle, { color: colors.text }]}>Cohort Streak Squad</Text>
              <Text style={[styles.squadSub, { color: colors.textSecondary }]}>
                {cheeredToday
                  ? "Cheer saved for today. Come back tomorrow!"
                  : "Send a daily streak high-five to the cohort."}
              </Text>
            </View>
            <Pressable
              disabled={cheeredToday || cheering}
              onPress={handleCheer}
              accessibilityRole="button"
              accessibilityLabel={cheeredToday ? "Cheer already sent today" : "Send daily streak cheer"}
              accessibilityState={{ disabled: cheeredToday || cheering }}
              style={({ pressed }) => [
                styles.cheerBtn,
                {
                  backgroundColor: cheeredToday ? colors.emerald : colors.amber,
                  borderColor: cheeredToday ? colors.emeraldBorder : colors.amberBorder,
                  borderBottomWidth: pressed && !cheeredToday ? 2 : 4,
                  transform: [{ translateY: pressed && !cheeredToday ? 2 : 0 }],
                  opacity: cheering ? 0.7 : 1,
                },
                Platform.OS === "web" && !cheeredToday && styles.pointer,
              ]}
            >
              <Text style={[styles.cheerText, { color: cheeredToday ? colors.textOnAccent : colors.map.goldBtnText }]}>
                {cheeredToday ? "Sent today" : "Send cheer"}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Mastery Snapshot Card */}
        <View
          style={[
            styles.snapshotCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.snapHeader}>
            <View style={styles.snapMeta}>
              <Text style={[styles.snapTitle, { color: colors.text }]}>
                Mastery snapshot
              </Text>
              <Text style={[styles.snapSub, { color: colors.textSecondary }]}>
                {learnerName} ({language})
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
              <Text style={[styles.statVal, { color: colors.emeraldText }]}>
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
              <Text style={[styles.statVal, { color: colors.amberText }]}>
                {bestStreakDays}d
              </Text>
              <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Best Streak</Text>
            </View>
            <View
              style={[
                styles.statTile,
                { backgroundColor: colors.surface, borderColor: colors.accentBorder },
              ]}
            >
              <Text style={[styles.statVal, { color: colors.accentText }]}>
                {hasAttempts ? `${recoveryRate}%` : "—"}
              </Text>
              <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Accuracy</Text>
            </View>
          </View>

          <Pressable
            onPress={() => setSnapshotOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Share mastery snapshot"
            style={({ pressed }) => [
              styles.shareBtn,
              {
                backgroundColor: colors.emerald,
                borderColor: colors.emeraldBorder,
                borderBottomWidth: pressed ? 2 : 5,
                transform: [{ translateY: pressed ? 3 : 0 }],
              },
              Platform.OS === "web" && styles.pointer,
            ]}
          >
            <Text style={[styles.shareText, { color: colors.textOnAccent }]}>Share snapshot</Text>
          </Pressable>
        </View>

        {/* Cohort Activity Feed */}
        <Text style={[styles.heading, { color: colors.text }]}>Cohort Activity</Text>
        {loading ? (
          <ActivityIndicator color={colors.accent} size="small" />
        ) : syncError ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              Activity feed updates when you reconnect.
            </Text>
          </View>
        ) : activities.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              No cohort activity yet. Send a cheer above or complete a drill!
            </Text>
          </View>
        ) : (
          <View
            style={[
              styles.feedCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {activities.map((item, idx) => {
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
                    idx < activities.length - 1 && {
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
                      {formatRelativeTime(item.createdAt)}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      <SnapshotShareModal
        visible={snapshotOpen}
        onClose={() => setSnapshotOpen(false)}
        data={{
          completedCount: completedDrillIds.length,
          totalCount: ALL_DRILLS.length,
          streakDays: bestStreakDays,
          recoveryRate: hasAttempts ? recoveryRate : null,
          xp,
          language,
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, overflow: "hidden" },
  header: {
    width: "100%",
    alignSelf: "center",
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
  content: {
    width: "100%",
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 18,
  },
  squadCard: {
    borderWidth: 1.5,
    borderRadius: 18,
    padding: 16,
  },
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
    borderWidth: 1.5,
    borderRadius: 20,
    padding: 16,
    gap: 14,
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
    borderWidth: 1.5,
    borderRadius: 14,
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
  shareText: { fontSize: 14, fontWeight: "800", letterSpacing: 0.2 },
  heading: { fontSize: 20, fontWeight: "800" },
  emptyCard: {
    borderWidth: 2,
    borderRadius: 18,
    padding: 16,
    alignItems: "center",
  },
  emptyText: { fontSize: 13, fontWeight: "700", textAlign: "center" },
  feedCard: {
    borderWidth: 1.5,
    borderRadius: 18,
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
  pointer: { cursor: "pointer" as "auto" },
});
