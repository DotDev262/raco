import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { formatShortLabel } from "@/services/graphLayout";
import { ALL_DRILLS } from "@/data";
import { useRacoStore } from "@/store/useRacoStore";
import { useRacoTheme } from "@/theme/tokens";

export default function QuestScreen() {
  const theme = useRacoTheme();
  const { colors } = theme;

  const dailyXp = useRacoStore((s) => s.dailyXp);
  const dailyGoalXp = useRacoStore((s) => s.dailyGoalXp);
  const hearts = useRacoStore((s) => s.hearts);
  const maxHearts = useRacoStore((s) => s.maxHearts);
  const weakQueue = useRacoStore((s) => s.weakQueue);
  const refillHearts = useRacoStore((s) => s.refillHearts);

  const drillById = new Map(ALL_DRILLS.map((d) => [d.id, d]));
  const remaining = Math.max(0, dailyGoalXp - dailyXp);
  const filledSegments = Math.min(5, Math.round((dailyXp / Math.max(1, dailyGoalXp)) * 5));

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.canvas }]}>
      {/* Sticky Header: Quests + Coral Hearts Pill */}
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Quests</Text>
        <Pressable
          onPress={refillHearts}
          style={[
            styles.heartPill,
            { backgroundColor: colors.coralSoft, borderColor: colors.coralBorder },
          ]}
        >
          <Text style={styles.heartIcon}>❤️</Text>
          <Text style={[styles.heartText, { color: theme.isDark ? "#FFD6D6" : "#7A0000" }]}>
            {hearts} / {maxHearts}
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Daily Chest Hero Card with 5-Segment XP Bar */}
        <View
          style={[
            styles.chestCard,
            { backgroundColor: colors.amberSoft, borderColor: colors.amberBorder },
          ]}
        >
          <View pointerEvents="none" style={styles.shine} />
          <View style={styles.chestTop}>
            <View style={styles.chestLeft}>
              <View
                style={[
                  styles.chestIconBox,
                  { backgroundColor: colors.amber, borderColor: colors.amberBorder },
                ]}
              >
                <Text style={styles.chestEmoji}>🎁</Text>
              </View>
              <View style={styles.chestMeta}>
                <Text style={[styles.chestTitle, { color: theme.isDark ? "#FFE484" : "#5C4000" }]}>
                  Daily Chest
                </Text>
                <Text style={[styles.chestSub, { color: theme.isDark ? "#FFE484" : "#5C4000" }]}>
                  {remaining === 0 ? "Chest unlocked!" : `${remaining} XP to unlock bonus gems`}
                </Text>
              </View>
            </View>
            <Text style={[styles.chestCounter, { color: theme.isDark ? "#FFE484" : "#5C4000" }]}>
              {dailyXp}/{dailyGoalXp}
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
            <Text style={[styles.readyText, { color: theme.isDark ? "#FFD6D6" : "#7A0000" }]}>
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
            <Text style={[styles.emptyTitle, { color: theme.isDark ? "#C8F7A8" : "#1E4D00" }]}>
              All concepts strong!
            </Text>
            <Text style={[styles.emptySub, { color: theme.isDark ? "#C8F7A8" : "#1E4D00" }]}>
              Missed drills from the skill graph appear here so you can recover hearts.
            </Text>
          </View>
        ) : (
          weakQueue.map((weakId) => {
            const remediation = ALL_DRILLS.find((d) => d.remediationFor === weakId);
            const target = remediation ?? drillById.get(weakId);
            if (!target) return null;
            const isUnit1 = target.unitId === "unit-1";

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
                          color: isUnit1
                            ? theme.isDark
                              ? "#C8F7A8"
                              : "#1E4D00"
                            : theme.isDark
                              ? "#BCE8FF"
                              : "#00466B",
                        },
                      ]}
                    >
                      {isUnit1 ? "UNIT 1 · PYTHON / DSA" : "UNIT 2 · MISSING SEMESTER"}
                    </Text>
                    <Text style={[styles.recTitle, { color: colors.text }]}>
                      {formatShortLabel(target)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.recIconBox,
                      {
                        backgroundColor: isUnit1 ? colors.amberSoft : colors.accentSoft,
                        borderColor: isUnit1 ? colors.amberBorder : colors.accentBorder,
                      },
                    ]}
                  >
                    <Text style={styles.recEmoji}>{isUnit1 ? "🛠️" : "🔀"}</Text>
                  </View>
                </View>

                <Text style={[styles.recDesc, { color: colors.textSecondary }]} numberOfLines={2}>
                  {target.prompt}
                </Text>

                <Pressable
                  onPress={() =>
                    router.push({ pathname: "/lesson", params: { drillId: target.id } })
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
                  <Text style={styles.recoverBtnText}>❤️  RECOVER +1 HEART</Text>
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
  safe: { flex: 1 },
  header: {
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
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 16,
  },
  chestCard: {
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
    borderWidth: 2,
    borderBottomWidth: 5,
    borderRadius: 24,
    padding: 18,
    gap: 4,
    alignItems: "center",
  },
  emptyTitle: { fontSize: 16, fontWeight: "800" },
  emptySub: { fontSize: 13, fontWeight: "700", textAlign: "center", opacity: 0.9 },
  recoveryCard: {
    borderWidth: 2,
    borderBottomWidth: 5,
    borderRadius: 24,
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
    color: "#2E0000",
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
});
