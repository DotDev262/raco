import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useRacoStore } from "@/store/useRacoStore";
import { useRacoTheme } from "@/theme/tokens";

type StandingPeriod = "weekly" | "monthly";

interface Competitor {
  id: string;
  name: string;
  initial: string;
  xp: number;
  streak: number;
  isYou?: boolean;
}

const WEEKLY_PEERS: Omit<Competitor, "isYou">[] = [
  { id: "p1", name: "Maya", initial: "M", xp: 1680, streak: 12 },
  { id: "p2", name: "Arjun", initial: "A", xp: 1420, streak: 8 },
  { id: "p3", name: "Priya", initial: "P", xp: 1310, streak: 10 },
  { id: "p4", name: "Devansh", initial: "D", xp: 1105, streak: 5 },
  { id: "p5", name: "Sana", initial: "S", xp: 980, streak: 9 },
];

const MONTHLY_PEERS: Omit<Competitor, "isYou">[] = [
  { id: "m1", name: "Maya", initial: "M", xp: 5420, streak: 12 },
  { id: "m2", name: "Arjun", initial: "A", xp: 4880, streak: 8 },
  { id: "m3", name: "Priya", initial: "P", xp: 4120, streak: 10 },
  { id: "m4", name: "Devansh", initial: "D", xp: 3150, streak: 5 },
  { id: "m5", name: "Sana", initial: "S", xp: 2490, streak: 9 },
];

export default function CompetitionScreen() {
  const theme = useRacoTheme();
  const { colors } = theme;
  const [period, setPeriod] = useState<StandingPeriod>("weekly");

  const xp = useRacoStore((s) => s.xp);
  const dailyXp = useRacoStore((s) => s.dailyXp);
  const streakDays = useRacoStore((s) => s.streakDays);

  const standings = useMemo(() => {
    const base = period === "weekly" ? WEEKLY_PEERS : MONTHLY_PEERS;
    const youXp = period === "weekly" ? Math.max(xp, dailyXp) : xp;
    const merged: Competitor[] = [
      ...base,
      { id: "you", name: "You", initial: "🦝", xp: youXp, streak: streakDays, isYou: true },
    ];
    return merged.sort((a, b) => b.xp - a.xp);
  }, [period, xp, dailyXp, streakDays]);

  const top3 = standings.slice(0, 3);
  const rest = standings.slice(3);

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.canvas }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Compete</Text>
        <View
          style={[
            styles.streakPill,
            { backgroundColor: colors.amberSoft, borderColor: colors.amberBorder },
          ]}
        >
          <Text style={styles.streakIcon}>🔥</Text>
          <Text style={[styles.streakText, { color: theme.isDark ? "#FFE484" : "#5C4000" }]}>
            {streakDays}d
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Chunky Pill Toggle: Weekly | Monthly */}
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
                    { color: active ? "#002336" : colors.textSecondary },
                  ]}
                >
                  {tab === "weekly" ? "WEEKLY" : "MONTHLY"}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Emerald League Shield Header */}
        <View
          style={[
            styles.leagueCard,
            { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
          ]}
        >
          <View pointerEvents="none" style={styles.shine} />
          <View
            style={[
              styles.shieldBox,
              { backgroundColor: colors.amber, borderColor: colors.amberBorder },
            ]}
          >
            <Text style={styles.shieldEmoji}>🛡️</Text>
          </View>
          <View style={styles.leagueMeta}>
            <Text
              style={[
                styles.leagueTitle,
                { color: theme.isDark ? "#BCE8FF" : "#00466B" },
              ]}
            >
              Emerald League
            </Text>
            <Text
              style={[
                styles.leagueSub,
                { color: theme.isDark ? "#BCE8FF" : "#00466B" },
              ]}
            >
              Top 5 advance · 2d left
            </Text>
          </View>
        </View>

        {/* Top 3 Podium (#2 Silver, #1 Gold elevated, #3 Bronze) */}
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
                <Text style={[styles.podInitialGold, { color: "#5C4000" }]}>
                  {top3[0].initial}
                </Text>
              </View>
              <Text
                style={[styles.podName, { color: theme.isDark ? "#FFE484" : "#5C4000" }]}
                numberOfLines={1}
              >
                {top3[0].name}
              </Text>
              <Text style={[styles.podXp, { color: theme.isDark ? "#FFE484" : "#5C4000" }]}>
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
                <Text style={[styles.podInitial, { color: theme.isDark ? "#FFD6D6" : "#7A0000" }]}>
                  {top3[2].initial}
                </Text>
              </View>
              <View style={[styles.rankTag, { backgroundColor: colors.coralSoft, borderColor: colors.coralBorder }]}>
                <Text style={[styles.rankTagText, { color: theme.isDark ? "#FFD6D6" : "#7A0000" }]}>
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
                  <Text style={[styles.rowName, { color: colors.text }]}>
                    {row.isYou ? "You" : row.name}
                  </Text>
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
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 16 },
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
    borderWidth: 2,
    borderBottomWidth: 6,
    borderRadius: 28,
    padding: 16,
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
  podiumRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  podiumCard: {
    flex: 1,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderRadius: 22,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: "center",
    gap: 4,
  },
  podiumCardGold: {
    flex: 1.08,
    borderWidth: 2,
    borderBottomWidth: 6,
    borderRadius: 26,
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
