import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useResponsive } from "@/hooks/useResponsive";
import { toMonthKey, toWeekKey } from "@/services/lessonEngine";
import {
  fetchLeaderboard,
  submitLeaderboardScore,
  type LeaderboardEntryDto,
} from "@/services/sarvamClient";
import { useRacoStore } from "@/store/useRacoStore";
import { useRacoTheme } from "@/theme/tokens";

type StandingPeriod = "weekly" | "monthly";

interface StandingRow {
  id: string;
  name: string;
  initial: string;
  xp: number;
  streak: number;
  isYou: boolean;
}

export default function CompetitionScreen() {
  const theme = useRacoTheme();
  const { colors } = theme;
  const { contentMaxWidth } = useResponsive();
  const [period, setPeriod] = useState<StandingPeriod>("weekly");
  const [remoteEntries, setRemoteEntries] = useState<LeaderboardEntryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);

  const learnerId = useRacoStore((s) => s.learnerId);
  const learnerName = useRacoStore((s) => s.learnerName);
  const weeklyXp = useRacoStore((s) => s.weeklyXp);
  const monthlyXp = useRacoStore((s) => s.monthlyXp);
  const weekKey = useRacoStore((s) => s.weekKey);
  const monthKey = useRacoStore((s) => s.monthKey);
  const streakDays = useRacoStore((s) => s.streakDays);

  const currentWeek = toWeekKey(new Date());
  const currentMonth = toMonthKey(new Date());
  const effectiveWeeklyXp = weekKey === currentWeek ? weeklyXp : 0;
  const effectiveMonthlyXp = monthKey === currentMonth ? monthlyXp : 0;

  // Submit score only when learner metrics actually change (never on period tab toggle).
  useEffect(() => {
    void submitLeaderboardScore({
      userId: learnerId,
      displayName: learnerName,
      weeklyXp: effectiveWeeklyXp,
      monthlyXp: effectiveMonthlyXp,
      streakDays,
    });
  }, [learnerId, learnerName, effectiveWeeklyXp, effectiveMonthlyXp, streakDays]);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setSyncError(null);
      const res = await fetchLeaderboard(period);
      if (!active) return;

      if (res.ok) {
        setRemoteEntries(res.data.entries);
      } else {
        setSyncError(res.error.message);
      }
      setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [period]);

  const standings = useMemo<StandingRow[]>(() => {
    const youXp = period === "weekly" ? effectiveWeeklyXp : effectiveMonthlyXp;
    const youRow: StandingRow = {
      id: learnerId,
      name: learnerName,
      initial: "🦝",
      xp: youXp,
      streak: streakDays,
      isYou: true,
    };

    const byId = new Map<string, StandingRow>();
    for (const e of remoteEntries) {
      byId.set(e.userId, {
        id: e.userId,
        name: e.userId === learnerId ? learnerName : e.displayName,
        initial: e.userId === learnerId ? "🦝" : e.displayName.charAt(0).toUpperCase() || "?",
        xp: period === "weekly" ? e.weeklyXp : e.monthlyXp,
        streak: e.streakDays,
        isYou: e.userId === learnerId,
      });
    }
    byId.set(learnerId, youRow);

    return Array.from(byId.values()).sort((a, b) => b.xp - a.xp);
  }, [remoteEntries, period, learnerId, learnerName, effectiveWeeklyXp, effectiveMonthlyXp, streakDays]);

  const top3 = standings.slice(0, 3);
  const rest = standings.slice(3);

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.canvas }]}>
      <View style={[styles.header, { maxWidth: contentMaxWidth }]}>
        <Text style={[styles.title, { color: colors.text }]}>Compete</Text>
        <View
          style={[
            styles.streakPill,
            { backgroundColor: colors.amberSoft, borderColor: colors.amberBorder },
          ]}
        >
          <Text style={styles.streakIcon}>🔥</Text>
          <Text style={[styles.streakText, { color: colors.amberText }]}>
            {streakDays}d
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { maxWidth: contentMaxWidth }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Period Toggle: Weekly | Monthly */}
        <View
          style={[
            styles.toggleWrap,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
          ]}
        >
          {(["weekly", "monthly"] as const).map((tab) => {
            const active = period === tab;
            return (
              <Pressable
                key={tab}
                onPress={() => setPeriod(tab)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={tab === "weekly" ? "Weekly standings" : "Monthly standings"}
                style={[
                  styles.toggleBtn,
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
                    styles.toggleText,
                    { color: active ? colors.textOnAccent : colors.textSecondary },
                  ]}
                >
                  {tab === "weekly" ? "Weekly" : "Monthly"}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Period Summary Header */}
        <View
          style={[
            styles.leagueCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.leagueMeta}>
            <Text style={[styles.leagueTitle, { color: colors.text }]}>
              {period === "weekly" ? "This week" : "This month"}
            </Text>
            <Text style={[styles.leagueSub, { color: colors.textSecondary }]}>
              Your {period} score: {(period === "weekly" ? effectiveWeeklyXp : effectiveMonthlyXp).toLocaleString()} XP
            </Text>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator color={colors.accent} size="small" />
        ) : syncError ? (
          <View
            style={[
              styles.statusCard,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.statusText, { color: colors.textSecondary }]}>
              Standings sync when you reconnect. Showing your local {period} XP.
            </Text>
          </View>
        ) : null}

        {/* Top Podium */}
        <View style={styles.podiumRow}>
          {top3[1] ? (
            <View
              style={[
                styles.podiumCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View
                style={[
                  styles.podAvatar,
                  { backgroundColor: colors.surfaceMuted, borderColor: colors.textMuted },
                ]}
              >
                <Text style={[styles.podInitial, { color: colors.text }]}>{top3[1].initial}</Text>
              </View>
              <View style={[styles.rankTag, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
                <Text style={[styles.rankTagText, { color: colors.text }]}>#2</Text>
              </View>
              <Text style={[styles.podName, { color: colors.text }]} numberOfLines={1}>
                {top3[1].name}
              </Text>
              <Text style={[styles.podXp, { color: colors.textSecondary }]}>
                {top3[1].xp.toLocaleString()} XP
              </Text>
            </View>
          ) : null}

          {top3[0] ? (
            <View
              style={[
                styles.podiumCardGold,
                { backgroundColor: colors.amberSoft, borderColor: colors.amberBorder },
              ]}
            >
              <Text style={styles.medalEmoji}>🥇</Text>
              <View
                style={[
                  styles.podAvatarGold,
                  { backgroundColor: colors.amber, borderColor: colors.amberBorder },
                ]}
              >
                <Text style={[styles.podInitialGold, { color: colors.map.goldBtnText }]}>
                  {top3[0].initial}
                </Text>
              </View>
              <Text
                style={[styles.podName, { color: colors.amberText }]}
                numberOfLines={1}
              >
                {top3[0].name}
              </Text>
              <Text style={[styles.podXp, { color: colors.amberText }]}>
                {top3[0].xp.toLocaleString()} XP
              </Text>
            </View>
          ) : null}

          {top3[2] ? (
            <View
              style={[
                styles.podiumCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View
                style={[
                  styles.podAvatar,
                  { backgroundColor: colors.coralSoft, borderColor: colors.coralBorder },
                ]}
              >
                <Text style={[styles.podInitial, { color: colors.coralText }]}>
                  {top3[2].initial}
                </Text>
              </View>
              <View style={[styles.rankTag, { backgroundColor: colors.coralSoft, borderColor: colors.coralBorder }]}>
                <Text style={[styles.rankTagText, { color: colors.coralText }]}>
                  #3
                </Text>
              </View>
              <Text style={[styles.podName, { color: colors.text }]} numberOfLines={1}>
                {top3[2].name}
              </Text>
              <Text style={[styles.podXp, { color: colors.textSecondary }]}>
                {top3[2].xp.toLocaleString()} XP
              </Text>
            </View>
          ) : null}
        </View>

        {/* Remaining Leaderboard Rows */}
        {rest.length > 0 ? (
          <View style={styles.list}>
            {rest.map((row, idx) => {
              const rank = idx + 4;
              return (
                <View
                  key={row.id}
                  style={[
                    styles.row,
                    {
                      backgroundColor: row.isYou ? colors.accentSoft : colors.surface,
                      borderColor: row.isYou ? colors.accent : colors.border,
                      borderBottomWidth: row.isYou ? 5 : 4,
                    },
                  ]}
                >
                  <Text style={[styles.rowRank, { color: row.isYou ? colors.text : colors.textSecondary }]}>
                    {rank}
                  </Text>
                  <View
                    style={[
                      styles.rowAvatar,
                      {
                        backgroundColor: row.isYou ? colors.surface : colors.emeraldSoft,
                        borderColor: row.isYou ? colors.accentBorder : colors.emeraldBorder,
                      },
                    ]}
                  >
                    <Text style={styles.rowInitial}>{row.initial}</Text>
                  </View>
                  <View style={styles.rowMeta}>
                    <Text style={[styles.rowName, { color: colors.text }]}>{row.name}</Text>
                    <Text style={[styles.rowStreak, { color: colors.textSecondary }]}>
                      🔥 {row.streak}d streak
                    </Text>
                  </View>
                  <Text style={[styles.rowXp, { color: colors.text }]}>
                    {row.xp.toLocaleString()} XP
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </ScrollView>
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
  streakPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 9999,
    borderWidth: 2,
    borderBottomWidth: 4,
  },
  streakIcon: { fontSize: 14 },
  streakText: { fontSize: 15, fontWeight: "800", fontVariant: ["tabular-nums"] },
  content: {
    width: "100%",
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 16,
  },
  toggleWrap: {
    flexDirection: "row",
    borderWidth: 2,
    borderRadius: 24,
    padding: 4,
    gap: 4,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 18,
    alignItems: "center",
  },
  toggleText: { fontSize: 13, fontWeight: "800", letterSpacing: 0.5 },
  leagueCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderWidth: 1.5,
    borderRadius: 18,
    padding: 16,
  },
  shieldBox: {
    width: 56,
    height: 56,
    borderRadius: 20,
    borderWidth: 2,
    borderBottomWidth: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  shieldEmoji: { fontSize: 28 },
  leagueMeta: { flex: 1 },
  leagueTitle: { fontSize: 20, fontWeight: "800" },
  leagueSub: { fontSize: 13, fontWeight: "700", opacity: 0.9 },
  statusCard: {
    borderWidth: 2,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  statusText: { fontSize: 12.5, fontWeight: "700", textAlign: "center" },
  podiumRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "center",
    gap: 8,
  },
  podiumCard: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: "center",
    gap: 4,
  },
  podiumCardGold: {
    flex: 1.08,
    maxWidth: 220,
    borderWidth: 2,
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 6,
    alignItems: "center",
    gap: 4,
  },
  medalEmoji: { fontSize: 20 },
  podAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  podAvatarGold: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  podInitial: { fontSize: 17, fontWeight: "800" },
  podInitialGold: { fontSize: 20, fontWeight: "800" },
  rankTag: {
    borderWidth: 1.5,
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  rankTagText: { fontSize: 11, fontWeight: "800" },
  podName: { fontSize: 14, fontWeight: "800" },
  podXp: { fontSize: 11, fontWeight: "800", fontVariant: ["tabular-nums"] },
  list: { gap: 10 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 2,
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowRank: {
    width: 22,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  rowAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  rowInitial: { fontSize: 17, fontWeight: "800" },
  rowMeta: { flex: 1 },
  rowName: { fontSize: 16, fontWeight: "800" },
  rowStreak: { fontSize: 12, fontWeight: "700" },
  rowXp: { fontSize: 15, fontWeight: "800", fontVariant: ["tabular-nums"] },
});
