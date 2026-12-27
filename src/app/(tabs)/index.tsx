import { useEffect, useMemo } from "react";
import { router } from "expo-router";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { SkillGraphCanvas } from "@/components/SkillGraphCanvas";
import { TopStatsBar } from "@/components/TopStatsBar";
import { ALL_DRILLS } from "@/data";
import { buildSkillGraphLayout, type GraphNode } from "@/services/graphLayout";
import { useRacoStore } from "@/store/useRacoStore";
import { useRacoTheme } from "@/theme/tokens";

export default function HomeScreen() {
  const theme = useRacoTheme();
  const { colors } = theme;
  const { width: windowWidth } = useWindowDimensions();

  const completedDrillIds = useRacoStore((s) => s.completedDrillIds);
  const weakQueue = useRacoStore((s) => s.weakQueue);
  const refillHearts = useRacoStore((s) => s.refillHearts);

  useEffect(() => {
    refillHearts();
  }, [refillHearts]);

  const canvasWidth = Math.max(320, Math.min(windowWidth - 24, 390));

  const layout = useMemo(
    () => buildSkillGraphLayout(ALL_DRILLS, { completedDrillIds, weakQueue }, canvasWidth),
    [completedDrillIds, weakQueue, canvasWidth],
  );

  const openDrill = (node: GraphNode) => {
    router.push({ pathname: "/lesson", params: { drillId: node.id } });
  };

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.canvas }]}>
      {/* Subtle playful floating dots motif */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[styles.dot, { top: 112, left: 24, width: 12, height: 12, backgroundColor: "rgba(255, 200, 0, 0.30)" }]} />
        <View style={[styles.dot, { top: 176, right: 32, width: 8, height: 8, backgroundColor: "rgba(28, 176, 246, 0.35)" }]} />
        <View style={[styles.dot, { top: 384, left: 40, width: 10, height: 10, backgroundColor: "rgba(88, 204, 2, 0.25)" }]} />
        <View style={[styles.dot, { top: 540, right: 24, width: 12, height: 12, backgroundColor: "rgba(206, 130, 255, 0.25)" }]} />
      </View>

      <TopStatsBar />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <SkillGraphCanvas
          layout={layout}
          weakCount={weakQueue.length}
          onPressNode={openDrill}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  dot: {
    position: "absolute",
    borderRadius: 9999,
  },
  scrollContent: {
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 40,
    alignItems: "center",
  },
});
