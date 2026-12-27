import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useRacoTheme } from "@/theme/tokens";
import type { Visualization } from "@/types/lesson";

interface DrillVisualizerProps {
  visualization: Visualization;
}

export function DrillVisualizer({ visualization }: DrillVisualizerProps) {
  const theme = useRacoTheme();
  const { colors } = theme;
  const [frameIndex, setFrameIndex] = useState(0);
  const frameCount = visualization.frames.length;
  const safeIndex = Math.min(frameIndex, Math.max(0, frameCount - 1));
  const frame = visualization.frames[safeIndex];

  if (!frame) return null;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.borderStrong,
        },
      ]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
          {visualization.title ?? "Visual Trace"}
        </Text>
        <Text style={[styles.stepBadge, { color: colors.accentBorder, backgroundColor: colors.accentSoft }]}>
          {safeIndex + 1}/{frameCount}
        </Text>
      </View>

      <Text style={[styles.frameLabel, { color: colors.textSecondary }]}>{frame.label}</Text>

      {visualization.kind === "array_strip" ? (
        <View style={styles.arrayRow}>
          {visualization.frames[safeIndex].values.map((val, idx) => {
            const curFrame = visualization.frames[safeIndex];
            const isHighlighted = curFrame.highlightIndices?.includes(idx) ?? false;
            const pointers = Object.entries(curFrame.pointers ?? {})
              .filter(([, pIdx]) => pIdx === idx)
              .map(([name]) => name);

            return (
              <View key={idx} style={styles.arrayCellWrap}>
                <View
                  style={[
                    styles.arrayCell,
                    {
                      backgroundColor: isHighlighted ? colors.amberSoft : colors.surfaceMuted,
                      borderColor: isHighlighted ? colors.amberBorder : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.arrayVal, { color: colors.text }]}>{String(val)}</Text>
                </View>
                <Text style={[styles.pointerText, { color: colors.accent }]}>
                  {pointers.length > 0 ? pointers.join(",") : String(idx)}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}

      {visualization.kind === "pipe_flow" ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pipeRow}>
          {visualization.frames[safeIndex].stages.map((stage, idx) => (
            <View key={idx} style={styles.pipeStageWrap}>
              <View
                style={[
                  styles.pipeStage,
                  {
                    backgroundColor: stage.active ? colors.emeraldSoft : colors.surfaceMuted,
                    borderColor: stage.active ? colors.emeraldBorder : colors.border,
                  },
                ]}
              >
                <Text style={[styles.pipeCmd, { color: colors.text }]}>{stage.command}</Text>
                <Text style={[styles.pipeOut, { color: colors.textSecondary }]}>{stage.output}</Text>
              </View>
              {idx < visualization.frames[safeIndex].stages.length - 1 ? (
                <Text style={[styles.pipeArrow, { color: colors.textMuted }]}>|</Text>
              ) : null}
            </View>
          ))}
        </ScrollView>
      ) : null}

      {visualization.kind === "commit_graph" ? (
        <View style={styles.commitList}>
          {visualization.frames[safeIndex].commits.map((commit) => (
            <View
              key={commit.id}
              style={[
                styles.commitRow,
                {
                  backgroundColor: commit.highlight ? colors.violetSoft : colors.surfaceMuted,
                  borderColor: commit.highlight ? colors.violetBorder : colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.commitDot,
                  { backgroundColor: commit.highlight ? colors.violet : colors.textMuted },
                ]}
              />
              <Text style={[styles.commitId, { color: colors.text }]}>{commit.id}</Text>
              <Text style={[styles.commitMsg, { color: colors.textSecondary }]} numberOfLines={1}>
                {commit.message}
              </Text>
              {commit.branches?.map((b) => (
                <Text
                  key={b}
                  style={[styles.branchTag, { backgroundColor: colors.accentSoft, color: colors.accentBorder }]}
                >
                  {b}
                </Text>
              ))}
              {commit.isHead ? (
                <Text style={[styles.branchTag, { backgroundColor: colors.coralSoft, color: colors.coralBorder }]}>
                  HEAD
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {visualization.kind === "state_machine" ? (
        <View style={styles.stateWrap}>
          {visualization.frames[safeIndex].states.map((st) => (
            <View
              key={st.id}
              style={[
                styles.stateNode,
                {
                  backgroundColor: st.active ? colors.accentSoft : colors.surfaceMuted,
                  borderColor: st.active ? colors.accentBorder : colors.border,
                },
              ]}
            >
              <Text style={[styles.stateLabel, { color: colors.text }]}>{st.label}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {frame.note ? (
        <Text style={[styles.note, { color: colors.textSecondary, backgroundColor: colors.surfaceMuted }]}>
          {frame.note}
        </Text>
      ) : null}

      {frameCount > 1 ? (
        <View style={styles.controls}>
          <Pressable
            onPress={() => setFrameIndex((i) => Math.max(0, i - 1))}
            disabled={safeIndex === 0}
            style={[
              styles.stepBtn,
              {
                borderColor: colors.border,
                backgroundColor: colors.surfaceMuted,
                opacity: safeIndex === 0 ? 0.45 : 1,
              },
            ]}
          >
            <Text style={[styles.stepBtnText, { color: colors.text }]}>← Prev</Text>
          </Pressable>
          <Pressable
            onPress={() => setFrameIndex((i) => Math.min(frameCount - 1, i + 1))}
            disabled={safeIndex >= frameCount - 1}
            style={[
              styles.stepBtn,
              {
                borderColor: colors.accentBorder,
                backgroundColor: colors.accentSoft,
                opacity: safeIndex >= frameCount - 1 ? 0.45 : 1,
              },
            ]}
          >
            <Text style={[styles.stepBtnText, { color: colors.accentBorder }]}>Next →</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 2,
    borderBottomWidth: 5,
    borderRadius: 18,
    padding: 14,
    gap: 10,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  title: {
    fontSize: 14,
    fontWeight: "900",
    flex: 1,
  },
  stepBadge: {
    fontSize: 11,
    fontWeight: "900",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: "hidden",
  },
  frameLabel: {
    fontSize: 12,
    fontWeight: "700",
  },
  arrayRow: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
  },
  arrayCellWrap: {
    alignItems: "center",
    gap: 4,
  },
  arrayCell: {
    minWidth: 44,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
  },
  arrayVal: {
    fontSize: 15,
    fontWeight: "900",
  },
  pointerText: {
    fontSize: 10,
    fontWeight: "800",
  },
  pipeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pipeStageWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pipeStage: {
    borderWidth: 2,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minWidth: 100,
  },
  pipeCmd: {
    fontSize: 11,
    fontWeight: "900",
  },
  pipeOut: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 2,
  },
  pipeArrow: {
    fontSize: 18,
    fontWeight: "900",
  },
  commitList: {
    gap: 6,
  },
  commitRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 2,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  commitDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  commitId: {
    fontSize: 12,
    fontWeight: "900",
  },
  commitMsg: {
    fontSize: 12,
    flex: 1,
  },
  branchTag: {
    fontSize: 10,
    fontWeight: "900",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: "hidden",
  },
  stateWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  stateNode: {
    borderWidth: 2,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  stateLabel: {
    fontSize: 12,
    fontWeight: "800",
  },
  note: {
    fontSize: 12,
    fontWeight: "600",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  controls: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  stepBtn: {
    flex: 1,
    borderWidth: 2,
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: "center",
  },
  stepBtnText: {
    fontSize: 12,
    fontWeight: "900",
  },
});
