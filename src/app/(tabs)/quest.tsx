import { useEffect, useState } from "react";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { formatShortLabel, getUnitDisplayMeta } from "@/services/graphLayout";
import { getNextHeartRefillMs, toDayKey } from "@/services/lessonEngine";
import { ALL_DRILLS } from "@/data";
import { useResponsive } from "@/hooks/useResponsive";
import { useRacoStore } from "@/store/useRacoStore";
import { useRacoTheme } from "@/theme/tokens";

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}m ${String(sec).padStart(2, "0")}s`;
}

export default function QuestScreen() {
  const theme = useRacoTheme();
  const { colors } = theme;
  const { contentMaxWidth } = useResponsive();

  const dailyXp = useRacoStore((s) => s.dailyXp);
  const dailyGoalXp = useRacoStore((s) => s.dailyGoalXp);
  const lastActiveDate = useRacoStore((s) => s.lastActiveDate);
  const hearts = useRacoStore((s) => s.hearts);
  const maxHearts = useRacoStore((s) => s.maxHearts);
  const lastHeartRefillAt = useRacoStore((s) => s.lastHeartRefillAt);
  const streakFreezes = useRacoStore((s) => s.streakFreezes);
  const weakQueue = useRacoStore((s) => s.weakQueue);
  const refillHearts = useRacoStore((s) => s.refillHearts);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (hearts >= maxHearts) return;
    const id = setInterval(() => {
      refillHearts();
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [hearts, maxHearts, refillHearts]);

  const effectiveDailyXp = lastActiveDate === toDayKey(new Date(nowMs)) ? dailyXp : 0;
  const refillRemainingMs = getNextHeartRefillMs(hearts, maxHearts, lastHeartRefillAt, nowMs);

  const drillById = new Map(ALL_DRILLS.map((d) => [d.id, d]));
  const remaining = Math.max(0, dailyGoalXp - effectiveDailyXp);
  const filledSegments = Math.min(5, Math.round((effectiveDailyXp / Math.max(1, dailyGoalXp)) * 5));

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.canvas }]}>
      {/* Sticky Header: Quests + Coral Hearts Pill */}
      <View style={[styles.header, { maxWidth: contentMaxWidth }]}>
        <Text style={[styles.title, { color: colors.text }]}>Quests</Text>
        <Pressable
          onPress={refillHearts}
          accessibilityRole="button"
          accessibilityLabel={`${hearts} of ${maxHearts} hearts. Tap to check refill.`}
          style={[
            styles.heartPill,
            { backgroundColor: colors.coralSoft, borderColor: colors.coralBorder },
          ]}
        >
          <Text style={styles.heartIcon}>❤️</Text>
          <Text style={[styles.heartText, { color: colors.coralText }]}>
            {hearts} / {maxHearts}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { maxWidth: contentMaxWidth }]}
        showsVerticalScrollIndicator={false}
      >
        {hearts < maxHearts || streakFreezes > 0 ? (
          <View
            style={[
              styles.metaStrip,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.metaStripText, { color: colors.textSecondary }]}>
              {hearts < maxHearts
                ? `Next heart in ${formatCountdown(refillRemainingMs)}`
                : "Hearts full"}
            </Text>
            <Text style={[styles.metaStripText, { color: colors.accent }]}>
              🧊 {streakFreezes} {streakFreezes === 1 ? "freeze" : "freezes"}
            </Text>
          </View>
        ) : null}
        {/* Daily Chest Hero Card with 5-Segment XP Bar */}
        <View
          style={[
            styles.chestCard,
            { backgroundColor: colors.surface, borderColor: colors.amberBorder },
          ]}
        >
          <View style={styles.chestTop}>
            <View style={styles.chestLeft}>
              <View style={styles.chestMeta}>
                <Text style={[styles.chestTitle, { color: colors.text }]}>Daily goal</Text>
                <Text style={[styles.chestSub, { color: colors.textSecondary }]}>
                  {remaining === 0
                    ? "Daily goal reached."
                    : `${remaining} XP left to reach today's goal`}
                </Text>
              </View>
            </View>
            <Text style={[styles.chestCounter, { color: colors.amberText }]}>
              {effectiveDailyXp}/{dailyGoalXp}
            </Text>
          </View>

          <View style={styles.segRow}>
            {[0, 1, 2, 3, 4].map((idx) => {
              const filled = idx < filledSegments;
              return (
                <View
                  key={idx}
                  style={[
                    styles.segment,
                    {
                      backgroundColor: filled ? colors.emerald : colors.surface,
                      borderColor: filled ? colors.emeraldBorder : colors.border,
                    },
                  ]}
                />
              );
            })}
          </View>
        </View>

        {/* Heart Recovery Section */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Heart Recovery</Text>
          <View
            style={[
              styles.readyBadge,
              { backgroundColor: colors.coralSoft, borderColor: colors.coralBorder },
            ]}
          >
            <Text style={[styles.readyText, { color: colors.coralText }]}>
              {weakQueue.length} Ready
            </Text>
          </View>
        </View>

        {weakQueue.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.emeraldSoft, borderColor: colors.emeraldBorder },
            ]}
          >
            <Text style={[styles.emptyTitle, { color: colors.emeraldText }]}>
              All concepts strong!
            </Text>
            <Text style={[styles.emptySub, { color: colors.emeraldText }]}>
              Missed drills from the skill graph appear here so you can recover hearts.
            </Text>
          </View>
        ) : (
          weakQueue.map((weakId) => {
            const remediation = ALL_DRILLS.find((d) => d.remediationFor === weakId);
            const target = remediation ?? drillById.get(weakId);
            if (!target) return null;
            const unitMeta = getUnitDisplayMeta(target.unitId);
            const isEmerald = unitMeta.tone === "emerald";

            return (
              <View
                key={weakId}
                style={[
                  styles.recoveryCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.recTop}>
                  <View style={styles.recMeta}>
                    <Text
                      style={[
                        styles.recEyebrow,
                        {
                          color: isEmerald ? colors.emeraldText : colors.accentText,
                        },
                      ]}
                    >
                      {unitMeta.track}
                    </Text>
                    <Text style={[styles.recTitle, { color: colors.text }]}>
                      {formatShortLabel(target)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.recIconBox,
                      {
                        backgroundColor: isEmerald ? colors.amberSoft : colors.accentSoft,
                        borderColor: isEmerald ? colors.amberBorder : colors.accentBorder,
                      },
                    ]}
                  >
                    <Text style={styles.recEmoji}>{unitMeta.icon}</Text>
                  </View>
                </View>

                <Text style={[styles.recDesc, { color: colors.textSecondary }]} numberOfLines={2}>
                  {target.prompt}
                </Text>

                <Pressable
                  onPress={() =>
                    router.push({ pathname: "/lesson", params: { drillId: target.id } })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={
                    hearts < maxHearts
                      ? `Recover one heart with ${formatShortLabel(target)}`
                      : `Review ${formatShortLabel(target)}`
                  }
                  style={({ pressed }) => [
                    styles.recoverBtn,
                    {
                      backgroundColor: colors.coral,
                      borderColor: colors.coralBorder,
                      borderBottomWidth: pressed ? 2 : 5,
                      transform: [{ translateY: pressed ? 3 : 0 }],
                    },
                  ]}
                >
                  <Text style={[styles.recoverBtnText, { color: colors.textOnAccent }]}>
                    {hearts < maxHearts ? "Recover +1 heart" : "Review concept"}
                  </Text>
                </Pressable>
              </View>
            );
          })
        )}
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
  title: {
    fontSize: 24,
    fontWeight: "800",
  },
  heartPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 9999,
    borderWidth: 2,
    borderBottomWidth: 4,
  },
  heartIcon: { fontSize: 14 },
  heartText: {
    fontSize: 15,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  content: {
    width: "100%",
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 16,
  },
  metaStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 2,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  metaStripText: {
    fontSize: 12.5,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  chestCard: {
    borderWidth: 1.5,
    borderRadius: 20,
    padding: 16,
    gap: 14,
  },
  chestTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  chestLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  chestIconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 2,
    borderBottomWidth: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  chestEmoji: { fontSize: 24 },
  chestMeta: { flex: 1 },
  chestTitle: { fontSize: 20, fontWeight: "800" },
  chestSub: { fontSize: 13, fontWeight: "700", opacity: 0.9 },
  chestCounter: {
    fontSize: 18,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  segRow: {
    flexDirection: "row",
    gap: 6,
  },
  segment: {
    flex: 1,
    height: 16,
    borderRadius: 9999,
    borderWidth: 2,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  sectionTitle: { fontSize: 20, fontWeight: "800" },
  readyBadge: {
    borderWidth: 2,
    borderRadius: 9999,
    paddingHorizontal: 12,
    paddingVertical: 3,
  },
  readyText: {
    fontSize: 12,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  emptyCard: {
    borderWidth: 1.5,
    borderRadius: 18,
    padding: 18,
    gap: 4,
    alignItems: "center",
  },
  emptyTitle: { fontSize: 16, fontWeight: "800" },
  emptySub: { fontSize: 13, fontWeight: "600", textAlign: "center" },
  recoveryCard: {
    borderWidth: 1.5,
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  recTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  recMeta: { flex: 1 },
  recEyebrow: { fontSize: 11, fontWeight: "800", letterSpacing: 0.4 },
  recTitle: { fontSize: 17, fontWeight: "800", marginTop: 2 },
  recIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  recEmoji: { fontSize: 18 },
  recDesc: { fontSize: 14, fontWeight: "700", lineHeight: 20 },
  recoverBtn: {
    borderWidth: 2,
    borderRadius: 18,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  recoverBtnText: {
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
});
