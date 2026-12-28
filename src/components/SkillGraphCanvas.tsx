import { useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import type {
  GraphEdge,
  GraphNode,
  GraphUnitHeader,
  SkillGraphLayout,
} from "@/services/graphLayout";
import { useRacoTheme, type RacoMapColors } from "@/theme/tokens";

interface SkillGraphCanvasProps {
  layout: SkillGraphLayout;
  weakCount: number;
  onPressNode: (node: GraphNode) => void;
  goalNodeId?: string | null;
  onSelectGoal?: (nodeId: string | null) => void;
}

interface HubNode {
  id: string;
  unitId: string;
  header: GraphUnitHeader;
  x: number;
  y: number;
  firstDrillId: string | null;
}

interface DisplayPoint {
  x: number;
  y: number;
}

/**
 * Units can be started independently, while subunits inside each unit unlock
 * sequentially (only completed, weak/remediation-active, current, and each
 * unit's first incomplete spine drill are unlocked).
 */
export function getUnlockedNodeIds(nodes: GraphNode[]): Set<string> {
  const unlocked = new Set<string>();
  const byUnit = new Map<string, GraphNode[]>();

  for (const node of nodes) {
    const list = byUnit.get(node.unitId) ?? [];
    list.push(node);
    byUnit.set(node.unitId, list);
  }

  for (const unitNodes of byUnit.values()) {
    for (const n of unitNodes) {
      if (n.status === "completed" || n.status === "weak" || n.status === "current") {
        unlocked.add(n.id);
      }
    }

    for (const n of unitNodes) {
      if (
        n.remediationFor &&
        unitNodes.some((p) => p.id === n.remediationFor && p.status === "weak")
      ) {
        unlocked.add(n.id);
      }
    }

    const spine = unitNodes.filter((n) => !n.remediationFor);
    const firstIncomplete = spine.find((n) => n.status !== "completed");
    if (firstIncomplete) {
      unlocked.add(firstIncomplete.id);
    }
  }

  return unlocked;
}

function getNodeGlyph(node: GraphNode, unlocked: boolean): string {
  if (node.status === "completed") return "✓";
  if (node.status === "weak" || node.branchKind === "remediation") {
    return unlocked ? "!" : "🔒";
  }
  if (node.branchKind === "boss") return unlocked ? "★" : "🔒";
  if (unlocked) return "▶";
  return "🔒";
}

function getNodeSize(node: GraphNode): number {
  if (node.branchKind === "boss") return 56;
  if (node.status === "current") return 52;
  if (node.branchKind === "remediation") return 40;
  return 44;
}

function cubicBezierPoint(
  t: number,
  p0: number,
  p1: number,
  p2: number,
  p3: number,
): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

/**
 * Computes a clean, spacious, non-overlapping constellation layout per unit
 * while preserving all unit/edge/status semantics from graphLayout.ts.
 */
function buildDisplayGeometry(layout: SkillGraphLayout) {
  const width = layout.width;
  const cx = Math.round(width / 2);
  const lateralStep = Math.min(116, Math.max(66, Math.round(width * 0.24)));
  const remOffset = Math.min(132, Math.max(82, Math.round(width * 0.30)));
  const minX = 64;
  const maxX = Math.max(minX, width - 64);
  const clamp = (x: number) => Math.max(minX, Math.min(maxX, Math.round(x)));

  const nodePositions = new Map<string, DisplayPoint>();
  const hubs: HubNode[] = [];

  let cursorY = 58;
  const unitGap = 112;
  const hubToFirstGap = 128;
  const rowStep = 104;

  for (const header of layout.unitHeaders) {
    const unitNodes = layout.nodes.filter((n) => n.unitId === header.unitId);
    const spine = unitNodes.filter((n) => !n.remediationFor);
    const rems = unitNodes.filter((n) => Boolean(n.remediationFor));
    const firstSpine = spine[0] ?? unitNodes[0];

    hubs.push({
      id: `hub:${header.unitId}`,
      unitId: header.unitId,
      header,
      x: cx,
      y: cursorY,
      firstDrillId: firstSpine?.id ?? null,
    });

    cursorY += hubToFirstGap;

    for (let i = 0; i < spine.length; i++) {
      const node = spine[i];
      let x: number;
      if (i === 0 || node.branchKind === "boss") {
        x = cx;
      } else {
        // Gentle symmetrical alternating tree rhythm.
        x = i % 2 === 1 ? clamp(cx - lateralStep) : clamp(cx + lateralStep);
      }
      nodePositions.set(node.id, { x, y: cursorY });
      if (i < spine.length - 1) {
        cursorY += rowStep;
      }
    }

    // Place remediation spurs cleanly beside their parent node on the open side.
    for (const rem of rems) {
      const parentPos = rem.remediationFor ? nodePositions.get(rem.remediationFor) : undefined;
      if (parentPos) {
        const goRight = parentPos.x <= cx;
        const rx = clamp(parentPos.x + (goRight ? remOffset : -remOffset));
        nodePositions.set(rem.id, { x: rx, y: parentPos.y });
      } else {
        nodePositions.set(rem.id, { x: cx, y: cursorY + rowStep });
      }
    }

    cursorY += unitGap;
  }

  const totalHeight = Math.max(360, cursorY + 24);
  return { hubs, nodePositions, totalHeight };
}

function CurvedDottedLine({
  id,
  fromX,
  fromY,
  toX,
  toY,
  isSpur,
  isActive,
  onRoute,
  dimmed,
  isAlt = false,
  isRemediation = false,
  palette,
}: {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  isSpur?: boolean;
  isActive: boolean;
  onRoute: boolean;
  dimmed: boolean;
  isAlt?: boolean;
  isRemediation?: boolean;
  palette: RacoMapColors;
}) {
  const dotColor = onRoute
    ? palette.gold
    : isActive && isRemediation
      ? palette.warn
      : isActive
        ? palette.done
        : palette.mutedLine;

  const dots = useMemo(() => {
    const dx = toX - fromX;
    const dy = toY - fromY;
    const dist = Math.hypot(dx, dy);
    if (dist < 10) return [];

    // Gentle vertical S-curve for spine edges; crisp straight arc for horizontal spurs.
    const c1x = isSpur ? fromX + dx * 0.35 : fromX;
    const c1y = isSpur ? fromY - 12 : fromY + dy * 0.5;
    const c2x = isSpur ? toX - dx * 0.35 : toX;
    const c2y = isSpur ? toY - 12 : toY - dy * 0.5;

    const spacing = onRoute || isActive ? 9 : 12;
    const steps = Math.max(3, Math.min(30, Math.round(dist / spacing)));
    const result: { x: number; y: number; key: number }[] = [];

    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      result.push({
        key: i,
        x: cubicBezierPoint(t, fromX, c1x, c2x, toX),
        y: cubicBezierPoint(t, fromY, c1y, c2y, toY),
      });
    }
    return result;
  }, [fromX, fromY, toX, toY, isSpur, isActive, onRoute]);

  const dotSize = onRoute ? 4 : isActive ? 3.5 : 2.5;
  const opacity = dimmed
    ? 0.14
    : onRoute
      ? 0.96
      : isActive
        ? 0.82
        : isAlt
          ? 0.18
          : 0.38;

  return (
    <>
      {dots.map((d) => (
        <View
          key={`${id}-d-${d.key}`}
          pointerEvents="none"
          style={{
            position: "absolute",
            left: d.x - dotSize / 2,
            top: d.y - dotSize / 2,
            width: dotSize,
            height: dotSize,
            borderRadius: dotSize / 2,
            backgroundColor: dotColor,
            opacity,
          }}
        />
      ))}
    </>
  );
}

/**
 * Computes a strict same-unit route:
 * - Selecting a main-topic hub highlights all connected subtopics under that unit only.
 * - Selecting a subtopic highlights only its connected prerequisites in that same unit.
 */
function computeScopedRoute(
  nodes: GraphNode[],
  edges: GraphEdge[],
  hubs: HubNode[],
  goalId: string | null | undefined,
): { nodes: Set<string>; edges: Set<string>; hubIds: Set<string> } | null {
  if (!goalId) return null;

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const hubById = new Map(hubs.map((h) => [h.id, h]));

  const visitedNodes = new Set<string>();
  const visitedEdges = new Set<string>();
  const visitedHubs = new Set<string>();

  const selectedHub = hubById.get(goalId);
  if (selectedHub) {
    visitedHubs.add(selectedHub.id);
    if (!selectedHub.firstDrillId) {
      return { nodes: visitedNodes, edges: visitedEdges, hubIds: visitedHubs };
    }

    const outgoing = new Map<string, GraphEdge[]>();
    for (const edge of edges) {
      if (edge.kind === "unit_bridge" || edge.kind === "alt") continue;
      const fromUnit = nodeById.get(edge.fromId)?.unitId;
      const toUnit = nodeById.get(edge.toId)?.unitId;
      if (fromUnit !== selectedHub.unitId || toUnit !== selectedHub.unitId) continue;
      const list = outgoing.get(edge.fromId) ?? [];
      list.push(edge);
      outgoing.set(edge.fromId, list);
    }

    const queue = [selectedHub.firstDrillId];
    visitedNodes.add(selectedHub.firstDrillId);
    visitedEdges.add(`hub-edge:${selectedHub.id}->${selectedHub.firstDrillId}`);

    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const edge of outgoing.get(current) ?? []) {
        visitedEdges.add(edge.id);
        if (!visitedNodes.has(edge.toId)) {
          visitedNodes.add(edge.toId);
          queue.push(edge.toId);
        }
      }
    }
    return { nodes: visitedNodes, edges: visitedEdges, hubIds: visitedHubs };
  }

  const targetNode = nodeById.get(goalId);
  if (!targetNode) return null;

  const targetUnit = targetNode.unitId;
  const incoming = new Map<string, GraphEdge[]>();
  for (const edge of edges) {
    if (edge.kind === "unit_bridge" || edge.kind === "alt") continue;
    const fromUnit = nodeById.get(edge.fromId)?.unitId;
    const toUnit = nodeById.get(edge.toId)?.unitId;
    if (fromUnit !== targetUnit || toUnit !== targetUnit) continue;
    const list = incoming.get(edge.toId) ?? [];
    list.push(edge);
    incoming.set(edge.toId, list);
  }

  visitedNodes.add(goalId);
  const queue = [goalId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const edge of incoming.get(current) ?? []) {
      visitedEdges.add(edge.id);
      if (!visitedNodes.has(edge.fromId)) {
        visitedNodes.add(edge.fromId);
        queue.push(edge.fromId);
      }
    }
  }

  const unitHub = hubs.find((h) => h.unitId === targetUnit);
  if (unitHub && unitHub.firstDrillId && visitedNodes.has(unitHub.firstDrillId)) {
    visitedHubs.add(unitHub.id);
    visitedEdges.add(`hub-edge:${unitHub.id}->${unitHub.firstDrillId}`);
  }

  return { nodes: visitedNodes, edges: visitedEdges, hubIds: visitedHubs };
}

function getEventTimestamp(e: { timeStamp?: number; nativeEvent: { timestamp?: number } }): number {
  if (typeof e.nativeEvent.timestamp === "number" && e.nativeEvent.timestamp > 0) {
    return e.nativeEvent.timestamp;
  }
  if (typeof e.timeStamp === "number" && e.timeStamp > 0) {
    return e.timeStamp;
  }
  return Date.now();
}

export function SkillGraphCanvas({
  layout,
  weakCount,
  onPressNode,
  goalNodeId = null,
  onSelectGoal,
}: SkillGraphCanvasProps) {
  const theme = useRacoTheme();
  const palette = theme.colors.map;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const lastTapRef = useRef<{ id: string; time: number } | null>(null);

  const { hubs, nodePositions, totalHeight } = useMemo(
    () => buildDisplayGeometry(layout),
    [layout],
  );

  const nodeMap = useMemo(
    () => new Map(layout.nodes.map((n) => [n.id, n])),
    [layout.nodes],
  );

  const unlockedNodeIds = useMemo(
    () => getUnlockedNodeIds(layout.nodes),
    [layout.nodes],
  );

  const hubMap = useMemo(() => new Map(hubs.map((h) => [h.id, h])), [hubs]);

  const route = useMemo(
    () => computeScopedRoute(layout.nodes, layout.edges, hubs, goalNodeId),
    [layout.nodes, layout.edges, hubs, goalNodeId],
  );

  const frontierNode = layout.frontierNodeId ? nodeMap.get(layout.frontierNodeId) : undefined;

  const openTargetForId = (id: string) => {
    const node = nodeMap.get(id);
    if (node) {
      if (unlockedNodeIds.has(node.id)) {
        onPressNode(node);
      }
      return;
    }

    const hub = hubMap.get(id);
    if (!hub) return;
    const unitNodes = layout.nodes.filter((n) => n.unitId === hub.unitId);
    const hubTarget =
      unitNodes.find(
        (n) => unlockedNodeIds.has(n.id) && n.remediationFor && n.status !== "completed",
      ) ??
      unitNodes.find((n) => unlockedNodeIds.has(n.id) && n.status === "weak") ??
      unitNodes.find((n) => unlockedNodeIds.has(n.id) && n.status !== "completed") ??
      unitNodes.find((n) => unlockedNodeIds.has(n.id));
    if (hubTarget) {
      onPressNode(hubTarget);
    }
  };

  const handleNodeTap = (id: string, now: number) => {
    const prevTap = lastTapRef.current;

    if (prevTap && prevTap.id === id && now - prevTap.time <= 400) {
      lastTapRef.current = null;
      openTargetForId(id);
      return;
    }

    lastTapRef.current = { id, time: now };
    setSelectedId(id);
    onSelectGoal?.(id);
  };

  const clearSelection = () => {
    lastTapRef.current = null;
    setSelectedId(null);
    onSelectGoal?.(null);
  };

  return (
    <Pressable
      onPress={clearSelection}
      style={[
        styles.canvas,
        {
          width: layout.width,
          height: totalHeight,
        },
      ]}
    >
      {/* Hub -> first subtopic dotted connector (same unit only) */}
      {hubs.map((hub) => {
        if (!hub.firstDrillId) return null;
        const firstNode = nodeMap.get(hub.firstDrillId);
        const firstPos = nodePositions.get(hub.firstDrillId);
        if (!firstNode || !firstPos) return null;
        const edgeId = `hub-edge:${hub.id}->${hub.firstDrillId}`;
        const onRoute = Boolean(route?.edges.has(edgeId));
        return (
          <CurvedDottedLine
            key={edgeId}
            id={edgeId}
            fromX={hub.x}
            fromY={hub.y + 62}
            toX={firstPos.x}
            toY={firstPos.y - 26}
            isActive={firstNode.isActive || onRoute}
            onRoute={onRoute}
            dimmed={Boolean(route && !onRoute)}
            palette={palette}
          />
        );
      })}

      {/* Subtopic-to-subtopic dotted connectors (cross-unit bridges hidden) */}
      {layout.edges
        .filter((e) => e.kind !== "unit_bridge" && e.kind !== "alt")
        .map((edge) => {
          const fromPos = nodePositions.get(edge.fromId);
          const toPos = nodePositions.get(edge.toId);
          if (!fromPos || !toPos) return null;
          const onRoute = Boolean(route?.edges.has(edge.id));
          return (
            <CurvedDottedLine
              key={edge.id}
              id={edge.id}
              fromX={fromPos.x}
              fromY={fromPos.y}
              toX={toPos.x}
              toY={toPos.y}
              isSpur={edge.kind === "remediation"}
              isRemediation={edge.kind === "remediation"}
              isActive={edge.isActive}
              onRoute={onRoute}
              dimmed={Boolean(route && !onRoute)}
              palette={palette}
            />
          );
        })}

      {/* Main Topic Hub Nodes */}
      {hubs.map((hub) => {
            const isSelected = selectedId === hub.id;
            const onRoute = Boolean(route?.hubIds.has(hub.id));
            const dimmed = Boolean(route && !onRoute && !isSelected);
            const isComplete =
              hub.header.totalCount > 0 &&
              hub.header.completedCount === hub.header.totalCount;

            const ringColor =
              isSelected || onRoute
                ? palette.gold
                : isComplete
                  ? palette.done
                  : palette.gold;

            const innerBg = isComplete
              ? palette.doneSoft
              : isSelected || onRoute
                ? palette.goldSoft
                : palette.lockedFill;

            const hubSize = 62;
            const anchorW = 220;

            return (
              <View
                key={hub.id}
                style={[
                  styles.nodeAnchor,
                  {
                    left: hub.x - anchorW / 2,
                    top: hub.y - hubSize / 2 - 5,
                    width: anchorW,
                    opacity: dimmed ? 0.25 : 1,
                    zIndex: isSelected ? 8 : 5,
                  },
                ]}
              >
                <View
                  style={[
                    styles.hubOuterRing,
                    {
                      borderColor: ringColor,
                      backgroundColor:
                        isSelected || onRoute ? palette.goldHalo : "transparent",
                    },
                  ]}
                >
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      handleNodeTap(hub.id, getEventTimestamp(e));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${hub.header.title} track hub`}
                    style={({ pressed }) => [
                      styles.nodeCircle,
                      {
                        width: hubSize,
                        height: hubSize,
                        borderRadius: hubSize / 2,
                        backgroundColor: innerBg,
                        borderColor: ringColor,
                        borderWidth: 2,
                        transform: [{ scale: pressed ? 0.94 : 1 }],
                      },
                      Platform.OS === "web" && styles.pointer,
                    ]}
                  >
                    <Text style={styles.hubIcon}>{hub.header.icon}</Text>
                    <View
                      style={[
                        styles.hubCountBadge,
                        { backgroundColor: ringColor, borderColor: theme.colors.canvas },
                      ]}
                    >
                      <Text style={[styles.hubCountText, { color: palette.goldBtnText }]}>
                        {hub.header.completedCount}/{hub.header.totalCount}
                      </Text>
                    </View>
                  </Pressable>
                </View>

                <Text
                  style={[
                    styles.hubTitle,
                    { color: isSelected || onRoute ? palette.goldText : palette.labelActive },
                  ]}
                  numberOfLines={1}
                >
                  {hub.header.title}
                </Text>
                <Text
                  style={[styles.hubTrack, { color: palette.labelMuted }]}
                  numberOfLines={1}
                >
                  {hub.header.track}
                </Text>
              </View>
            );
          })}

      {/* Subtopic Nodes */}
      {layout.nodes.map((node) => {
        const pos = nodePositions.get(node.id);
        if (!pos) return null;

        const isBoss = node.branchKind === "boss";
        const isRem = node.branchKind === "remediation" || node.status === "weak";
        const unlocked = unlockedNodeIds.has(node.id);
        const isCompleted = node.status === "completed";
        const isUnitEntry = unlocked && !isCompleted && !(isRem && node.status === "weak");
        const isCurrent = node.status === "current" || isUnitEntry;
        const isSelected = selectedId === node.id;
        const onRoute = Boolean(route?.nodes.has(node.id));
        const hasFocus = Boolean(route);

        const nodeOpacity = hasFocus
          ? onRoute || isSelected
            ? 1
            : 0.22
          : isCurrent || isCompleted || isSelected
            ? 1
            : isRem && unlocked
              ? 0.92
              : isBoss
                ? 0.72
                : 0.6;

        const size = getNodeSize(node);
        const showOuterRing = isCurrent || isSelected || onRoute || (isBoss && unlocked);

        const ringColor =
          isSelected || onRoute || isCurrent
            ? palette.gold
            : isCompleted
              ? palette.done
              : isRem && unlocked
                ? palette.warn
                : palette.lockedRing;

        const innerBg =
          isSelected || onRoute || isCurrent
            ? palette.goldSoft
            : isCompleted
              ? palette.doneSoft
              : isRem && unlocked
                ? palette.warnSoft
                : palette.lockedFill;

        const glyphColor =
          isSelected || onRoute || isCurrent
            ? palette.goldText
            : isCompleted
              ? palette.doneText
              : isRem && unlocked
                ? palette.warnText
                : palette.lockedText;

        const anchorW = Math.max(114, size + 46);

        return (
          <View
            key={node.id}
            style={[
              styles.nodeAnchor,
              {
                left: pos.x - anchorW / 2,
                top: pos.y - size / 2 - (showOuterRing ? 5 : 0),
                width: anchorW,
                opacity: nodeOpacity,
                zIndex: isSelected ? 8 : isCurrent ? 5 : unlocked ? 4 : 2,
              },
            ]}
          >
            <View
              style={[
                styles.ringWrap,
                showOuterRing && {
                  padding: 4,
                  borderRadius: (size + 12) / 2,
                  borderWidth: isSelected ? 2 : 1.5,
                  borderColor: ringColor,
                  backgroundColor: isSelected ? palette.goldHalo : "transparent",
                },
              ]}
            >
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  handleNodeTap(node.id, getEventTimestamp(e));
                }}
                accessibilityRole="button"
                accessibilityLabel={`${node.label}, ${unlocked ? node.status : "locked"}`}
                style={({ pressed }) => [
                  styles.nodeCircle,
                  {
                    width: size,
                    height: size,
                    borderRadius: size / 2,
                    backgroundColor: innerBg,
                    borderColor: ringColor,
                    borderWidth: isCurrent || isSelected ? 2.25 : 1.75,
                    transform: [{ scale: pressed ? 0.94 : 1 }],
                  },
                  Platform.OS === "web" && styles.pointer,
                ]}
              >
                <Text
                  style={[
                    styles.nodeGlyph,
                    {
                      color: glyphColor,
                      fontSize: isBoss ? 19 : isCurrent ? 17 : unlocked ? 15 : 13,
                    },
                  ]}
                >
                  {getNodeGlyph(node, unlocked)}
                </Text>

                {isRem && unlocked ? (
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: palette.warn, borderColor: theme.colors.canvas },
                    ]}
                  />
                ) : null}
                {isCompleted ? (
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: palette.done, borderColor: theme.colors.canvas },
                    ]}
                  />
                ) : null}
              </Pressable>
            </View>

            <Text
              style={[
                styles.nodeLabel,
                {
                  color:
                    onRoute || isCurrent || isSelected
                      ? palette.goldText
                      : isCompleted
                        ? palette.labelActive
                        : palette.labelMuted,
                  fontWeight: onRoute || isCurrent || isSelected || isCompleted ? "800" : "600",
                },
              ]}
              numberOfLines={1}
            >
              {node.label}
            </Text>
          </View>
        );
      })}

      {/* Compact frontier prompt pill at bottom */}
      {frontierNode && !selectedId ? (
        <Pressable
          onPress={() => onPressNode(frontierNode)}
          style={({ pressed }) => [
            styles.frontierFooterChip,
            {
              backgroundColor: palette.surface,
              borderColor: palette.gold,
              opacity: pressed ? 0.9 : 1,
            },
            Platform.OS === "web" && styles.pointer,
          ]}
        >
          <Text style={[styles.frontierText, { color: palette.labelActive }]} numberOfLines={1}>
            {weakCount > 0
              ? `${weakCount} to review — double tap ${frontierNode.label}`
              : `Next: ${frontierNode.label} (double tap to open)`}
          </Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  canvas: {
    position: "relative",
    alignSelf: "center",
  },
  nodeAnchor: {
    position: "absolute",
    alignItems: "center",
    gap: 5,
  },
  hubOuterRing: {
    padding: 5,
    borderRadius: 42,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  hubIcon: {
    fontSize: 24,
  },
  hubCountBadge: {
    position: "absolute",
    bottom: -7,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 9999,
    borderWidth: 2,
  },
  hubCountText: {
    fontSize: 9.5,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  hubTitle: {
    fontSize: 14,
    fontWeight: "900",
    textAlign: "center",
    marginTop: 4,
  },
  hubTrack: {
    fontSize: 9.5,
    fontWeight: "700",
    letterSpacing: 0.5,
    textAlign: "center",
  },
  ringWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  nodeCircle: {
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  nodeGlyph: {
    fontWeight: "900",
  },
  statusDot: {
    position: "absolute",
    top: -2,
    right: -2,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 2,
  },
  nodeLabel: {
    fontSize: 11.5,
    textAlign: "center",
    letterSpacing: 0.15,
  },
  frontierFooterChip: {
    position: "absolute",
    bottom: 12,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    borderRadius: 9999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    zIndex: 6,
    maxWidth: "92%",
  },
  frontierEmoji: {
    fontSize: 17,
  },
  frontierText: {
    fontSize: 12.5,
    fontWeight: "800",
  },
  pointer: {
    cursor: "pointer" as "auto",
  },
});
