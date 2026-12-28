import { useEffect, useMemo, useState } from "react";
import { router } from "expo-router";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { getUnlockedNodeIds, SkillGraphCanvas } from "@/components/SkillGraphCanvas";
import { TactileButton } from "@/components/TactileButton";
import { TopStatsBar } from "@/components/TopStatsBar";
import { ALL_DRILLS } from "@/data";
import { useResponsive } from "@/hooks/useResponsive";
import { buildSkillGraphLayout, formatShortLabel, type GraphNode } from "@/services/graphLayout";
import { toDayKey } from "@/services/lessonEngine";
import { useRacoStore } from "@/store/useRacoStore";
import { useRacoTheme } from "@/theme/tokens";

function HomeRightRail({
  frontierNode,
  onPressNode,
}: {
  frontierNode?: GraphNode;
  onPressNode: (node: GraphNode) => void;
}) {
  const { colors } = useRacoTheme();
  const dailyXp = useRacoStore((s) => s.dailyXp);
  const dailyGoalXp = useRacoStore((s) => s.dailyGoalXp);
  const lastActiveDate = useRacoStore((s) => s.lastActiveDate);
  const hearts = useRacoStore((s) => s.hearts);
  const maxHearts = useRacoStore((s) => s.maxHearts);
  const weakQueue = useRacoStore((s) => s.weakQueue);
  const streakDays = useRacoStore((s) => s.streakDays);
  const streakFreezes = useRacoStore((s) => s.streakFreezes);

  const effectiveDailyXp = lastActiveDate === toDayKey(new Date()) ? dailyXp : 0;
  const remaining = Math.max(0, dailyGoalXp - effectiveDailyXp);
  const filledSegments = Math.min(5, Math.round((effectiveDailyXp / Math.max(1, dailyGoalXp)) * 5));

  const firstWeakTarget = useMemo(() => {
    const weakId = weakQueue[0];
    if (!weakId) return undefined;
    return (
      ALL_DRILLS.find((d) => d.remediationFor === weakId) ??
      ALL_DRILLS.find((d) => d.id === weakId)
    );
  }, [weakQueue]);

  return (
    <View style={styles.rightRail}>
      {/* Daily XP goal */}
      <View
        style={[
          styles.railCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={styles.railCardHeader}>
          <Text style={[styles.railCardTitle, { color: colors.text }]}>Daily goal</Text>
          <Text style={[styles.railXpValue, { color: colors.amberText }]}>
            {effectiveDailyXp}/{dailyGoalXp} XP
          </Text>
        </View>
        <Text style={[styles.railCardSub, { color: colors.textSecondary }]}>
          {remaining === 0
            ? `Goal reached. ${streakFreezes} streak ${streakFreezes === 1 ? "freeze" : "freezes"} saved.`
            : `${remaining} XP left today. ${streakDays}d streak, ${streakFreezes} ${streakFreezes === 1 ? "freeze" : "freezes"}.`}
        </Text>
        <View style={styles.segRow}>
          {[0, 1, 2, 3, 4].map((idx) => {
            const filled = idx < filledSegments;
            return (
              <View
                key={idx}
                style={[
                  styles.segment,
                  {
                    backgroundColor: filled ? colors.emerald : colors.surfaceMuted,
                    borderColor: filled ? colors.emeraldBorder : colors.border,
                  },
                ]}
              />
            );
          })}
        </View>
      </View>

      {/* Heart recovery */}
      <View
        style={[
          styles.railCard,
          {
            backgroundColor: weakQueue.length > 0 ? colors.coralSoft : colors.surface,
            borderColor: weakQueue.length > 0 ? colors.coralBorder : colors.border,
          },
        ]}
      >
        <View style={styles.railCardHeader}>
          <Text
            style={[
              styles.railCardTitle,
              { color: weakQueue.length > 0 ? colors.coralText : colors.text },
            ]}
          >
            Heart recovery
          </Text>
          <Text
            style={[
              styles.railHeartPill,
              {
                color: colors.coralText,
                backgroundColor: colors.surface,
                borderColor: colors.coralBorder,
              },
            ]}
          >
            {hearts}/{maxHearts}
          </Text>
        </View>
        <Text
          style={[
            styles.railCardSub,
            { color: weakQueue.length > 0 ? colors.coralText : colors.textSecondary },
          ]}
        >
          {weakQueue.length > 0
            ? `${weakQueue.length} weak ${weakQueue.length === 1 ? "concept" : "concepts"} ready${firstWeakTarget ? `: ${formatShortLabel(firstWeakTarget)}` : ""}`
            : "All concepts strong. Keep your streak going."}
        </Text>
        {weakQueue.length > 0 ? (
          <TactileButton
            label={hearts < maxHearts ? "Recover +1 heart" : "Review concept"}
            variant="coral"
            size="sm"
            fullWidth
            onPress={() => {
              if (firstWeakTarget) {
                router.push({ pathname: "/lesson", params: { drillId: firstWeakTarget.id } });
              } else {
                router.navigate("/quest");
              }
            }}
          />
        ) : (
          <Pressable
            onPress={() => router.navigate("/quest")}
            style={({ pressed }) => [
              styles.subtleLink,
              { opacity: pressed ? 0.7 : 1 },
              Platform.OS === "web" && styles.pointer,
            ]}
          >
            <Text style={[styles.subtleLinkText, { color: colors.accent }]}>View quests</Text>
          </Pressable>
        )}
      </View>

      {/* Next lesson card */}
      <View
        style={[
          styles.railCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.railCardTitle, { color: colors.text }]}>Up next</Text>
        <Text style={[styles.railCardSub, { color: colors.textSecondary }]}>
          {weakQueue.length > 0
            ? `${weakQueue.length} ${weakQueue.length === 1 ? "concept" : "concepts"} queued for review.`
            : frontierNode?.branchKind === "boss"
              ? "Unit capstone is unlocked."
              : frontierNode
                ? `Continue with ${frontierNode.label}.`
                : "All drills completed."}
        </Text>
        {frontierNode ? (
          <TactileButton
            label="Start next drill"
            variant="emerald"
            size="sm"
            fullWidth
            onPress={() => onPressNode(frontierNode)}
          />
        ) : null}
      </View>
    </View>
  );
}

export default function HomeScreen() {
  const { colors } = useRacoTheme();
  const { width: windowWidth, isDesktop, isTablet, contentMaxWidth } = useResponsive();

  const completedDrillIds = useRacoStore((s) => s.completedDrillIds);
  const weakQueue = useRacoStore((s) => s.weakQueue);
  const dailyXp = useRacoStore((s) => s.dailyXp);
  const dailyGoalXp = useRacoStore((s) => s.dailyGoalXp);
  const lastActiveDate = useRacoStore((s) => s.lastActiveDate);
  const hearts = useRacoStore((s) => s.hearts);
  const maxHearts = useRacoStore((s) => s.maxHearts);
  const refillHearts = useRacoStore((s) => s.refillHearts);
  const effectiveDailyXp = lastActiveDate === toDayKey(new Date()) ? dailyXp : 0;

  useEffect(() => {
    refillHearts();
  }, [refillHearts]);

  const availableWidth = isDesktop
    ? Math.max(260, Math.min(windowWidth - 240 - 300 - 72, contentMaxWidth))
    : Math.max(260, Math.min(windowWidth - 24, contentMaxWidth));
  const canvasWidth = isDesktop
    ? Math.min(availableWidth, 560)
    : isTablet
      ? Math.min(availableWidth, 520)
      : Math.min(availableWidth, 390);

  const layout = useMemo(
    () => buildSkillGraphLayout(ALL_DRILLS, { completedDrillIds, weakQueue }, canvasWidth),
    [completedDrillIds, weakQueue, canvasWidth],
  );

  const frontierNode = useMemo(
    () =>
      layout.frontierNodeId
        ? layout.nodes.find((n) => n.id === layout.frontierNodeId)
        : undefined,
    [layout],
  );

  const [goalNodeId, setGoalNodeId] = useState<string | null>(null);

  const unlockedNodeIds = useMemo(
    () => getUnlockedNodeIds(layout.nodes),
    [layout.nodes],
  );

  const openDrill = (node: GraphNode) => {
    if (!unlockedNodeIds.has(node.id)) return;
    router.push({ pathname: "/lesson", params: { drillId: node.id } });
  };

  const graphSection = (
    <View style={styles.graphViewport}>
      <Text style={[styles.graphHint, { color: colors.textMuted }]}>
        Single tap to preview route. Double tap to open.
      </Text>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.graphContainer, { maxWidth: contentMaxWidth }]}>
          <SkillGraphCanvas
            layout={layout}
            weakCount={weakQueue.length}
            onPressNode={openDrill}
            goalNodeId={goalNodeId}
            onSelectGoal={setGoalNodeId}
          />
        </View>
      </ScrollView>
    </View>
  );

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.canvas }]}>
      {isDesktop ? (
        <View style={styles.desktopSplit}>
          <View style={styles.desktopMainCol}>
            <View style={[styles.centeredWrap, { maxWidth: contentMaxWidth }]}>
              <TopStatsBar />
            </View>
            {graphSection}
          </View>

          <ScrollView
            style={styles.stickyRailWrap}
            contentContainerStyle={styles.stickyRailContent}
            showsVerticalScrollIndicator={false}
          >
            <HomeRightRail frontierNode={frontierNode} onPressNode={openDrill} />
          </ScrollView>
        </View>
      ) : (
        <>
          <View style={[styles.centeredWrap, { maxWidth: contentMaxWidth }]}>
            <TopStatsBar />
            {isTablet ? (
              <View
                style={[
                  styles.tabletStrip,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.tabletStripMeta}>
                  <Text style={[styles.tabletStripTitle, { color: colors.text }]}>
                    {effectiveDailyXp}/{dailyGoalXp} XP today
                  </Text>
                  <Text style={[styles.tabletStripSub, { color: colors.textSecondary }]}>
                    {weakQueue.length > 0
                      ? `${weakQueue.length} weak ${weakQueue.length === 1 ? "concept" : "concepts"} ready`
                      : `Hearts ${hearts}/${maxHearts}`}
                  </Text>
                </View>
                <TactileButton
                  label={
                    weakQueue.length > 0
                      ? hearts < maxHearts
                        ? "Recover +1 heart"
                        : "Review concept"
                      : "Start next drill"
                  }
                  variant={weakQueue.length > 0 ? "coral" : "emerald"}
                  size="sm"
                  onPress={() => {
                    if (weakQueue.length > 0) {
                      router.navigate("/quest");
                    } else if (frontierNode) {
                      openDrill(frontierNode);
                    }
                  }}
                />
              </View>
            ) : null}
          </View>
          {graphSection}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    overflow: "hidden",
  },
  centeredWrap: {
    width: "100%",
    alignSelf: "center",
  },
  desktopSplit: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    paddingRight: 20,
    gap: 20,
    overflow: "hidden",
  },
  desktopMainCol: {
    flex: 1,
    minWidth: 0,
  },
  stickyRailWrap: {
    width: 300,
    flexGrow: 0,
    flexShrink: 0,
  },
  stickyRailContent: {
    paddingTop: 14,
    paddingBottom: 32,
  },
  rightRail: {
    gap: 14,
  },
  railCard: {
    borderWidth: 1.5,
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  railCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  railCardTitle: {
    fontSize: 15,
    fontWeight: "800",
  },
  railCardSub: {
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 19,
  },
  railXpValue: {
    fontSize: 14,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  segRow: {
    flexDirection: "row",
    gap: 5,
    marginTop: 2,
  },
  segment: {
    flex: 1,
    height: 10,
    borderRadius: 9999,
    borderWidth: 1,
  },
  railHeartPill: {
    fontSize: 12,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    borderWidth: 1.5,
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: "hidden",
  },
  subtleLink: {
    alignSelf: "flex-start",
    paddingVertical: 2,
  },
  subtleLinkText: {
    fontSize: 13,
    fontWeight: "700",
  },
  graphViewport: {
    flex: 1,
    position: "relative",
    overflow: "hidden",
  },
  tabletStrip: {
    marginHorizontal: 12,
    marginBottom: 8,
    borderWidth: 1.5,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  tabletStripMeta: {
    flex: 1,
    gap: 1,
  },
  tabletStripTitle: {
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  tabletStripSub: {
    fontSize: 12,
    fontWeight: "500",
  },
  graphHint: {
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
    paddingTop: 2,
    paddingBottom: 4,
  },
  scrollContent: {
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 40,
    alignItems: "center",
  },
  graphContainer: {
    width: "100%",
    alignSelf: "center",
    alignItems: "center",
  },
  pointer: {
    cursor: "pointer" as "auto",
  },
});
