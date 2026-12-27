import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { GraphEdge, GraphNode, SkillGraphLayout } from "@/services/graphLayout";
import { useRacoTheme } from "@/theme/tokens";

const NODE_SIZE = 66;
const FRONTIER_SIZE = 78;
const BOSS_SIZE = 80;
const REM_SIZE = 64;

interface SkillGraphCanvasProps {
  layout: SkillGraphLayout;
  weakCount: number;
  onPressNode: (node: GraphNode) => void;
}

function getNodeSize(node: GraphNode): number {
  if (node.branchKind === "boss") return BOSS_SIZE;
  if (node.status === "current") return FRONTIER_SIZE;
  if (node.branchKind === "remediation") return REM_SIZE;
  return NODE_SIZE;
}

function getNodeGlyph(node: GraphNode): string {
  if (node.status === "completed") return "✓";
  if (node.status === "weak" || node.branchKind === "remediation") return "🛠️";
  if (node.branchKind === "boss") return "🏆";
  if (node.status === "current") return "▶";
  if (node.status === "available") return "◎";
  return "🔒";
}

function EdgeLine({
  edge,
  from,
  to,
}: {
  edge: GraphEdge;
  from: GraphNode;
  to: GraphNode;
}) {
  const theme = useRacoTheme();
  const { colors } = theme;

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const angleRad = Math.atan2(dy, dx);
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;

  if (length < 1) return null;

  if (edge.isActive && edge.kind !== "remediation") {
    return (
      <>
        <View
          pointerEvents="none"
          style={[
            styles.solidEdge,
            {
              width: length,
              height: 14,
              left: midX - length / 2,
              top: midY - 7,
              backgroundColor: colors.edgeActive,
              borderRadius: 7,
              transform: [{ rotateZ: `${angleRad}rad` }],
              opacity: 0.22,
            },
          ]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.solidEdge,
            {
              width: length,
              height: 7,
              left: midX - length / 2,
              top: midY - 3.5,
              backgroundColor: colors.edgeActive,
              borderRadius: 3.5,
              transform: [{ rotateZ: `${angleRad}rad` }],
            },
          ]}
        />
      </>
    );
  }

  // Dashed track for recovery spur (sunny-gold when active) or locked/alt branches (muted slate).
  const isActiveRem = edge.isActive && edge.kind === "remediation";
  const dashLength = isActiveRem ? 10 : 8;
  const gapLength = isActiveRem ? 6 : 8;
  const step = dashLength + gapLength;
  const count = Math.max(1, Math.floor((length - 12) / step));
  const dashes: { x: number; y: number }[] = [];
  for (let i = 0; i <= count; i++) {
    const t = count === 0 ? 0.5 : (i + 0.5) / (count + 1);
    dashes.push({ x: from.x + dx * t, y: from.y + dy * t });
  }

  return (
    <>
      {dashes.map((d, idx) => (
        <View
          key={`${edge.id}-dash-${idx}`}
          pointerEvents="none"
          style={{
            position: "absolute",
            width: dashLength,
            height: isActiveRem ? 6 : 5,
            borderRadius: 3,
            left: d.x - dashLength / 2,
            top: d.y - (isActiveRem ? 3 : 2.5),
            backgroundColor: isActiveRem ? colors.amber : colors.edgeMuted,
            opacity: isActiveRem ? 1 : theme.isDark ? 0.85 : 0.9,
            transform: [{ rotateZ: `${angleRad}rad` }],
          }}
        />
      ))}
    </>
  );
}

export function SkillGraphCanvas({ layout, weakCount, onPressNode }: SkillGraphCanvasProps) {
  const theme = useRacoTheme();
  const { colors } = theme;

  const nodeMap = useMemo(
    () => new Map(layout.nodes.map((n) => [n.id, n])),
    [layout.nodes],
  );

  const frontierNode = layout.frontierNodeId ? nodeMap.get(layout.frontierNodeId) : undefined;

  const mascotPos = useMemo(() => {
    if (!frontierNode) {
      return { left: Math.max(12, layout.width - 134), top: layout.height - 136 };
    }
    const placeRight = frontierNode.x <= layout.width * 0.58;
    const left = placeRight
      ? Math.min(layout.width - 126, Math.max(frontierNode.x + 48, layout.width - 130))
      : 4;
    const top = Math.max(100, Math.min(layout.height - 132, frontierNode.y - 18));
    return { left, top };
  }, [frontierNode, layout.height, layout.width]);

  const mascotLine = useMemo(() => {
    if (weakCount > 0) return `${weakCount} concept${weakCount > 1 ? "s" : ""} to rescue!`;
    if (frontierNode?.branchKind === "boss") return "Boss island ready!";
    return "Ready for your next pass?";
  }, [frontierNode, weakCount]);

  return (
    <View style={[styles.canvas, { width: layout.width, height: layout.height }]}>
      {/* Colorful Unit Ribbon Banners (Unit 1 Leaf Green, Unit 2 Sky Blue) */}
      {layout.unitHeaders.map((header, idx) => {
        const isUnit1 = idx === 0;
        const bg = isUnit1 ? colors.emerald : colors.accent;
        const ledge = isUnit1 ? colors.emeraldBorder : colors.accentBorder;
        const fg = isUnit1 ? "#0B2000" : "#002336";
        const eyebrow = isUnit1 ? "UNIT 1 · PYTHON / DSA" : "UNIT 2 · MISSING SEMESTER";
        const displayTitle = isUnit1 ? "Arrays & Single-Pass" : "Shell, Git & Vim";

        return (
          <View
            key={header.unitId}
            style={[
              styles.unitBanner,
              {
                top: header.y,
                width: layout.width - 4,
                backgroundColor: bg,
                borderColor: ledge,
              },
            ]}
          >
            <View pointerEvents="none" style={styles.bannerShine} />
            <View style={styles.bannerTextCol}>
              <Text style={[styles.bannerEyebrow, { color: fg }]} numberOfLines={1}>
                {eyebrow}
              </Text>
              <Text style={[styles.unitTitle, { color: fg }]} numberOfLines={1}>
                {displayTitle}
              </Text>
            </View>
            <View style={[styles.bannerIconBox, { borderColor: ledge }]}>
              <Text style={styles.bannerIcon}>{isUnit1 ? "📘" : "💻"}</Text>
            </View>
          </View>
        );
      })}

      {/* Connectors */}
      {layout.edges
        .filter((e) => !e.isActive)
        .map((edge) => {
          const from = nodeMap.get(edge.fromId);
          const to = nodeMap.get(edge.toId);
          if (!from || !to) return null;
          return <EdgeLine key={edge.id} edge={edge} from={from} to={to} />;
        })}
      {layout.edges
        .filter((e) => e.isActive)
        .map((edge) => {
          const from = nodeMap.get(edge.fromId);
          const to = nodeMap.get(edge.toId);
          if (!from || !to) return null;
          return <EdgeLine key={edge.id} edge={edge} from={from} to={to} />;
        })}

      {/* Nodes */}
      {layout.nodes.map((node) => {
        const size = getNodeSize(node);
        const isBoss = node.branchKind === "boss";
        const isRem = node.branchKind === "remediation" || node.status === "weak";
        const isCurrent = node.status === "current";
        const isCompleted = node.status === "completed";
        const isDimmed = node.status === "locked";
        const radius = isBoss ? 28 : size / 2;

        const bgColor = isCompleted
          ? colors.emerald
          : isCurrent
            ? colors.accent
            : isRem
              ? colors.amber
              : isBoss
                ? colors.amberSoft
                : colors.surfaceMuted;

        const borderColor = isCompleted
          ? colors.emeraldBorder
          : isCurrent
            ? colors.accentBorder
            : isRem || isBoss
              ? colors.amberBorder
              : colors.border;

        const glyphColor = isCompleted
          ? "#0B2000"
          : isCurrent
            ? "#002336"
            : isRem
              ? "#5C4000"
              : colors.textSecondary;

        return (
          <View
            key={node.id}
            style={[
              styles.nodeAnchor,
              {
                left: node.x - (size + 46) / 2,
                top: node.y - size / 2 - (isCurrent ? 34 : 0),
                width: size + 46,
              },
            ]}
          >
            {isCurrent ? (
              <View
                style={[
                  styles.startBubble,
                  {
                    backgroundColor: colors.accentSoft,
                    borderColor: colors.accentBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.startBubbleText,
                    { color: theme.isDark ? "#BCE8FF" : "#00466B" },
                  ]}
                >
                  START
                </Text>
              </View>
            ) : null}

            <View
              style={
                isCurrent
                  ? [
                      styles.frontierHalo,
                      {
                        borderColor: "rgba(28, 176, 246, 0.40)",
                        backgroundColor: colors.accentSoft,
                        borderRadius: radius + 12,
                      },
                    ]
                  : isRem && !isDimmed
                    ? [
                        styles.recoveryHalo,
                        {
                          borderColor: colors.amber,
                          backgroundColor: colors.amberSoft,
                          borderRadius: radius + 10,
                        },
                      ]
                    : undefined
              }
            >
              <Pressable
                onPress={() => onPressNode(node)}
                accessibilityRole="button"
                accessibilityLabel={`${node.label}, ${node.status}`}
                style={({ pressed }) => [
                  styles.nodeShell,
                  {
                    width: size,
                    height: size,
                    borderRadius: radius,
                    backgroundColor: bgColor,
                    borderColor,
                    borderWidth: 2,
                    borderBottomWidth: pressed ? 2 : isDimmed ? 4 : 6,
                    transform: [{ translateY: pressed ? 3 : 0 }],
                  },
                ]}
              >
                {!isDimmed ? (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.nodeShine,
                      {
                        width: Math.round(size * 0.34),
                        height: Math.round(size * 0.13),
                        top: Math.round(size * 0.14),
                        left: Math.round(size * 0.2),
                      },
                    ]}
                  />
                ) : null}
                <Text style={[styles.nodeGlyph, { color: glyphColor, fontSize: isCurrent || isBoss ? 28 : 22 }]}>
                  {getNodeGlyph(node)}
                </Text>
              </Pressable>
            </View>

            <View
              style={[
                styles.labelPill,
                {
                  backgroundColor: isCurrent
                    ? colors.accentSoft
                    : isRem && !isDimmed
                      ? colors.amberSoft
                      : isDimmed
                        ? "transparent"
                        : colors.surface,
                  borderColor: isCurrent
                    ? colors.accent
                    : isRem && !isDimmed
                      ? colors.amberBorder
                      : isDimmed
                        ? "transparent"
                        : colors.border,
                  borderWidth: isDimmed ? 0 : 2,
                },
              ]}
            >
              <Text
                style={[
                  styles.nodeLabel,
                  {
                    color: isCurrent
                      ? theme.isDark
                        ? "#BCE8FF"
                        : "#00466B"
                      : isRem && !isDimmed
                        ? theme.isDark
                          ? "#FFE484"
                          : "#5C4000"
                        : isDimmed
                          ? colors.textSecondary
                          : colors.text,
                  },
                ]}
                numberOfLines={1}
              >
                {node.label}
              </Text>
            </View>
          </View>
        );
      })}

      {/* Raco mascot beside frontier node */}
      <Pressable
        onPress={() => {
          if (frontierNode) onPressNode(frontierNode);
        }}
        style={({ pressed }) => [
          styles.mascotWrap,
          {
            left: mascotPos.left,
            top: mascotPos.top,
            transform: [{ scale: pressed ? 0.96 : 1 }],
          },
        ]}
      >
        <View
          style={[
            styles.speechBubble,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.speechText, { color: colors.text }]} numberOfLines={2}>
            {mascotLine}
          </Text>
        </View>
        <View
          style={[
            styles.mascotBadge,
            {
              backgroundColor: colors.surface,
              borderColor: colors.emeraldBorder,
            },
          ]}
        >
          <Text style={styles.mascotEmoji}>🦝</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    position: "relative",
    alignSelf: "center",
  },
  unitBanner: {
    position: "absolute",
    left: 2,
    borderWidth: 2,
    borderBottomWidth: 6,
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    zIndex: 2,
    overflow: "hidden",
  },
  bannerShine: {
    position: "absolute",
    top: 6,
    left: 16,
    width: 64,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255, 255, 255, 0.35)",
  },
  bannerTextCol: {
    flex: 1,
    gap: 2,
  },
  bannerEyebrow: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.7,
    opacity: 0.85,
  },
  unitTitle: {
    fontSize: 20,
    fontWeight: "800",
  },
  bannerIconBox: {
    width: 46,
    height: 46,
    borderRadius: 16,
    borderWidth: 2,
    backgroundColor: "rgba(255, 255, 255, 0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  bannerIcon: {
    fontSize: 22,
  },
  solidEdge: {
    position: "absolute",
  },
  nodeAnchor: {
    position: "absolute",
    alignItems: "center",
    zIndex: 3,
  },
  startBubble: {
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 9999,
    borderWidth: 2,
    borderBottomWidth: 4,
    marginBottom: 4,
  },
  startBubbleText: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  frontierHalo: {
    padding: 6,
    borderWidth: 4,
  },
  recoveryHalo: {
    padding: 4,
    borderWidth: 2,
  },
  nodeShell: {
    alignItems: "center",
    justifyContent: "center",
  },
  nodeShine: {
    position: "absolute",
    borderRadius: 9999,
    backgroundColor: "rgba(255, 255, 255, 0.38)",
    transform: [{ rotateZ: "-20deg" }],
  },
  nodeGlyph: {
    fontWeight: "900",
  },
  labelPill: {
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 9999,
    maxWidth: 114,
  },
  nodeLabel: {
    fontSize: 12,
    fontWeight: "800",
  },
  mascotWrap: {
    position: "absolute",
    width: 120,
    alignItems: "flex-end",
    zIndex: 5,
    gap: 4,
  },
  speechBubble: {
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: 120,
  },
  speechText: {
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center",
  },
  mascotBadge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderBottomWidth: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  mascotEmoji: {
    fontSize: 32,
  },
});
