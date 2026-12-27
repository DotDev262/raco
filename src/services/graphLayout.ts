import { getNextDrill } from "@/services/lessonEngine";
import type { Drill } from "@/types/lesson";

export type GraphNodeStatus = "completed" | "current" | "weak" | "available" | "locked";
export type GraphEdgeKind = "spine" | "remediation" | "alt" | "unit_bridge";
export type GraphBranchKind = "main" | "remediation" | "boss";

export interface GraphNode {
  id: string;
  drill: Drill;
  unitId: string;
  unitTitle: string;
  label: string;
  x: number;
  y: number;
  status: GraphNodeStatus;
  branchKind: GraphBranchKind;
  isActive: boolean;
  isWeak: boolean;
  isFrontier: boolean;
  remediationFor?: string;
}

export interface GraphEdge {
  id: string;
  fromId: string;
  toId: string;
  kind: GraphEdgeKind;
  isActive: boolean;
}

export interface GraphUnitHeader {
  unitId: string;
  title: string;
  subtitle: string;
  y: number;
  completedCount: number;
  totalCount: number;
}

export interface SkillGraphLayout {
  width: number;
  height: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
  unitHeaders: GraphUnitHeader[];
  frontierNodeId: string | null;
  activeNodeIds: Set<string>;
  activeEdgeIds: Set<string>;
}

export interface GraphProgressInput {
  completedDrillIds: string[];
  weakQueue: string[];
}

export const GRAPH_CANVAS_WIDTH = 340;
const UNIT_HEADER_HEIGHT = 86;
const ROW_STEP_Y = 104;
const UNIT_GAP_Y = 64;
const TOP_PADDING = 18;
const BOTTOM_PADDING = 128;

// Normalized X positions along the S-curve spine inside GRAPH_CANVAS_WIDTH.
const CENTER_X = 166;
const SPINE_PATTERN_X = [166, 98, 222, 112, 232, 108];
const REMEDIATION_OFFSET_X = 110;
const MIN_X = 58;
const MAX_X = GRAPH_CANVAS_WIDTH - 58;

const UNIT_META: Record<string, { title: string; subtitle: string }> = {
  "unit-1": {
    title: "Unit 1 · Arrays & Core",
    subtitle: "Single-pass invariants, pipes & HEAD",
  },
  "unit-2": {
    title: "Unit 2 · Shell, Git & Vim",
    subtitle: "Real-world developer workflows",
  },
};

function clampX(x: number): number {
  return Math.max(MIN_X, Math.min(MAX_X, Math.round(x)));
}

export function formatShortLabel(drill: Drill): string {
  if (drill.isBoss) {
    return drill.unitId === "unit-1" ? "Unit 1 Boss" : "Unit 2 Boss";
  }
  const map: Record<string, string> = {
    "u1-single-pass-sum": "Single Pass",
    "u1-max-profit-invariant": "Min/Profit",
    "u1-max-profit-bug": "Spot Bug",
    "u1-max-profit-remediation": "Fix Init",
    "u1-max-profit-explain": "Explain",
    "u1-shell-pipe-flow": "Pipe Flow",
    "u1-git-head-explain": "Git HEAD",
    "u2-pipe-sort-uniq": "Sort | Uniq",
    "u2-pipe-xargs-bug": "Xargs Bug",
    "u2-pipe-xargs-remediation": "Fix -0",
    "u2-git-rebase-vs-merge": "Rebase",
    "u2-git-detached-head": "Detached",
    "u2-vim-modes": "Vim Modes",
    "u2-vim-explain": "Modal Why",
  };
  if (map[drill.id]) return map[drill.id];
  return drill.concept.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function buildSkillGraphLayout(
  drills: Drill[],
  progress: GraphProgressInput,
  canvasWidth: number = GRAPH_CANVAS_WIDTH,
): SkillGraphLayout {
  if (drills.length === 0) {
    return {
      width: canvasWidth,
      height: 240,
      nodes: [],
      edges: [],
      unitHeaders: [],
      frontierNodeId: null,
      activeNodeIds: new Set(),
      activeEdgeIds: new Set(),
    };
  }

  const xScale = canvasWidth / GRAPH_CANVAS_WIDTH;
  const completedSet = new Set(progress.completedDrillIds);
  const weakSet = new Set(progress.weakQueue);
  const frontierDrill = getNextDrill(progress, drills);
  const frontierNodeId = frontierDrill?.id ?? null;

  // Group drills by unitId preserving order of first appearance.
  const unitOrder: string[] = [];
  const byUnit = new Map<string, Drill[]>();
  for (const drill of drills) {
    if (!byUnit.has(drill.unitId)) {
      unitOrder.push(drill.unitId);
      byUnit.set(drill.unitId, []);
    }
    byUnit.get(drill.unitId)!.push(drill);
  }

  const rawPositions = new Map<string, { x: number; y: number; branchKind: GraphBranchKind }>();
  const unitHeaders: GraphUnitHeader[] = [];
  const edges: GraphEdge[] = [];
  const mainSpineOrder: string[] = [];

  let cursorY = TOP_PADDING;
  let prevUnitLastSpineId: string | null = null;

  for (let uIdx = 0; uIdx < unitOrder.length; uIdx++) {
    const unitId = unitOrder[uIdx];
    const unitDrills = byUnit.get(unitId)!;
    const meta = UNIT_META[unitId] ?? {
      title: unitId.toUpperCase(),
      subtitle: "Practice drills",
    };

    const completedCount = unitDrills.filter((d) => completedSet.has(d.id) && !weakSet.has(d.id)).length;
    unitHeaders.push({
      unitId,
      title: meta.title,
      subtitle: meta.subtitle,
      y: cursorY,
      completedCount,
      totalCount: unitDrills.length,
    });

    cursorY += UNIT_HEADER_HEIGHT;

    const spineDrills = unitDrills.filter((d) => !d.remediationFor);
    const remediationDrills = unitDrills.filter((d) => Boolean(d.remediationFor));

    // Place main spine nodes deterministically in an S-curve.
    let unitLastSpineId: string | null = null;
    for (let i = 0; i < spineDrills.length; i++) {
      const drill = spineDrills[i];
      const baseX = drill.isBoss
        ? CENTER_X
        : SPINE_PATTERN_X[i % SPINE_PATTERN_X.length];
      const x = clampX(baseX * xScale);
      const y = cursorY + i * ROW_STEP_Y + 26;

      rawPositions.set(drill.id, {
        x,
        y,
        branchKind: drill.isBoss ? "boss" : "main",
      });
      mainSpineOrder.push(drill.id);

      if (i === 0 && prevUnitLastSpineId) {
        edges.push({
          id: `${prevUnitLastSpineId}->${drill.id}`,
          fromId: prevUnitLastSpineId,
          toId: drill.id,
          kind: "unit_bridge",
          isActive: false,
        });
      } else if (i > 0) {
        const prev = spineDrills[i - 1];
        edges.push({
          id: `${prev.id}->${drill.id}`,
          fromId: prev.id,
          toId: drill.id,
          kind: "spine",
          isActive: false,
        });
      }

      unitLastSpineId = drill.id;
    }

    // Place alternate skip-ahead shortcut edges (always muted dashed) so branching is visible.
    if (spineDrills.length >= 4) {
      const altFrom = spineDrills[0];
      const altTo = spineDrills[Math.min(3, spineDrills.length - 1)];
      edges.push({
        id: `alt:${altFrom.id}->${altTo.id}`,
        fromId: altFrom.id,
        toId: altTo.id,
        kind: "alt",
        isActive: false,
      });
    }

    // Place remediation drills as side branches next to their parent drill.
    for (const rem of remediationDrills) {
      const parentPos = rem.remediationFor ? rawPositions.get(rem.remediationFor) : undefined;
      if (parentPos && rem.remediationFor) {
        const goRight = parentPos.x < canvasWidth / 2;
        const rx = clampX(
          parentPos.x + (goRight ? REMEDIATION_OFFSET_X * xScale : -REMEDIATION_OFFSET_X * xScale),
        );
        const ry = parentPos.y + 18;
        rawPositions.set(rem.id, { x: rx, y: ry, branchKind: "remediation" });

        edges.push({
          id: `rem:${rem.remediationFor}->${rem.id}`,
          fromId: rem.remediationFor,
          toId: rem.id,
          kind: "remediation",
          isActive: false,
        });
      } else {
        const y = cursorY + spineDrills.length * ROW_STEP_Y;
        rawPositions.set(rem.id, { x: clampX(CENTER_X * xScale), y, branchKind: "remediation" });
      }
    }

    cursorY += spineDrills.length * ROW_STEP_Y + UNIT_GAP_Y;
    prevUnitLastSpineId = unitLastSpineId;
  }

  // Compute activeNodeIds: completed -> weak -> current frontier -> active remediation branch.
  const activeNodeIds = new Set<string>();
  for (const id of completedSet) {
    activeNodeIds.add(id);
  }
  for (const id of weakSet) {
    activeNodeIds.add(id);
  }
  if (frontierNodeId) {
    activeNodeIds.add(frontierNodeId);
  }
  for (const drill of drills) {
    if (drill.remediationFor && (weakSet.has(drill.remediationFor) || frontierNodeId === drill.id)) {
      activeNodeIds.add(drill.remediationFor);
      activeNodeIds.add(drill.id);
    }
  }

  // Determine the single immediate next spine node after the frontier for soft preview status.
  const frontierSpineIdx = frontierNodeId ? mainSpineOrder.indexOf(frontierNodeId) : -1;
  const nextPreviewId =
    frontierSpineIdx >= 0 && frontierSpineIdx + 1 < mainSpineOrder.length
      ? mainSpineOrder[frontierSpineIdx + 1]
      : null;

  // Build final nodes.
  const nodes: GraphNode[] = drills.map((drill) => {
    const pos = rawPositions.get(drill.id) ?? {
      x: Math.round(canvasWidth / 2),
      y: TOP_PADDING,
      branchKind: "main" as GraphBranchKind,
    };
    const isCompleted = completedSet.has(drill.id);
    const isWeak = weakSet.has(drill.id);
    const isFrontier = drill.id === frontierNodeId;

    let status: GraphNodeStatus;
    if (isFrontier) {
      status = "current";
    } else if (isWeak) {
      status = "weak";
    } else if (isCompleted) {
      status = "completed";
    } else if (drill.id === nextPreviewId) {
      status = "available";
    } else {
      status = "locked";
    }

    const meta = UNIT_META[drill.unitId];
    return {
      id: drill.id,
      drill,
      unitId: drill.unitId,
      unitTitle: meta?.title ?? drill.unitId,
      label: formatShortLabel(drill),
      x: pos.x,
      y: pos.y,
      status,
      branchKind: pos.branchKind,
      isActive: activeNodeIds.has(drill.id),
      isWeak,
      isFrontier,
      remediationFor: drill.remediationFor,
    };
  });

  // Compute activeEdgeIds strictly for learner's active path.
  const activeEdgeIds = new Set<string>();
  const finalizedEdges: GraphEdge[] = edges.map((edge) => {
    let isActive = false;
    if (edge.kind === "spine" || edge.kind === "unit_bridge") {
      isActive = activeNodeIds.has(edge.fromId) && activeNodeIds.has(edge.toId);
    } else if (edge.kind === "remediation") {
      isActive =
        weakSet.has(edge.fromId) ||
        completedSet.has(edge.toId) ||
        frontierNodeId === edge.toId;
    } else {
      // Alternate shortcut branches stay muted and dashed.
      isActive = false;
    }

    if (isActive) {
      activeEdgeIds.add(edge.id);
    }
    return { ...edge, isActive };
  });

  const maxY = nodes.reduce((acc, n) => Math.max(acc, n.y), 0);
  return {
    width: canvasWidth,
    height: Math.max(300, maxY + BOTTOM_PADDING),
    nodes,
    edges: finalizedEdges,
    unitHeaders,
    frontierNodeId,
    activeNodeIds,
    activeEdgeIds,
  };
}
