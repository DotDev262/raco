import { describe, expect, it } from "vitest";

import { ALL_DRILLS } from "@/data";
import { buildSkillGraphLayout } from "@/services/graphLayout";

describe("buildSkillGraphLayout", () => {
  it("produces deterministic coordinates and headers for unit1 + unit2 drills", () => {
    const first = buildSkillGraphLayout(ALL_DRILLS, { completedDrillIds: [], weakQueue: [] });
    const second = buildSkillGraphLayout(ALL_DRILLS, { completedDrillIds: [], weakQueue: [] });

    expect(first.nodes.length).toBe(ALL_DRILLS.length);
    expect(first.unitHeaders.map((h) => h.unitId)).toEqual(["unit-1", "unit-2"]);
    expect(first.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y }))).toEqual(
      second.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y })),
    );
    expect(first.frontierNodeId).toBe("u1-single-pass-sum");
    expect(first.activeNodeIds.has("u1-single-pass-sum")).toBe(true);
    expect(first.activeEdgeIds.size).toBe(0);
  });

  it("highlights only completed -> current frontier edges and keeps alternate/locked branches muted", () => {
    const layout = buildSkillGraphLayout(ALL_DRILLS, {
      completedDrillIds: ["u1-single-pass-sum", "u1-max-profit-invariant"],
      weakQueue: [],
    });

    expect(layout.frontierNodeId).toBe("u1-max-profit-bug");
    expect(layout.activeNodeIds.has("u1-single-pass-sum")).toBe(true);
    expect(layout.activeNodeIds.has("u1-max-profit-invariant")).toBe(true);
    expect(layout.activeNodeIds.has("u1-max-profit-bug")).toBe(true);
    expect(layout.activeNodeIds.has("u2-boss-workflow")).toBe(false);

    // Active spine edges up to frontier.
    expect(layout.activeEdgeIds.has("u1-single-pass-sum->u1-max-profit-invariant")).toBe(true);
    expect(layout.activeEdgeIds.has("u1-max-profit-invariant->u1-max-profit-bug")).toBe(true);

    // Future spine, inactive remediation, and alt branches remain inactive.
    expect(layout.activeEdgeIds.has("u1-max-profit-bug->u1-max-profit-explain")).toBe(false);
    expect(layout.activeEdgeIds.has("rem:u1-max-profit-bug->u1-max-profit-remediation")).toBe(false);
    expect(layout.edges.filter((e) => e.kind === "alt").every((e) => !e.isActive)).toBe(true);
  });

  it("activates remediation branch and targets remediation drill when parent is in weakQueue", () => {
    const layout = buildSkillGraphLayout(ALL_DRILLS, {
      completedDrillIds: ["u1-single-pass-sum", "u1-max-profit-invariant"],
      weakQueue: ["u1-max-profit-bug"],
    });

    expect(layout.frontierNodeId).toBe("u1-max-profit-remediation");
    expect(layout.activeNodeIds.has("u1-max-profit-bug")).toBe(true);
    expect(layout.activeNodeIds.has("u1-max-profit-remediation")).toBe(true);
    expect(layout.activeEdgeIds.has("rem:u1-max-profit-bug->u1-max-profit-remediation")).toBe(true);

    const parentNode = layout.nodes.find((n) => n.id === "u1-max-profit-bug");
    const remNode = layout.nodes.find((n) => n.id === "u1-max-profit-remediation");
    expect(parentNode?.status).toBe("weak");
    expect(remNode?.status).toBe("current");
  });

  it("handles empty drill lists cleanly", () => {
    const layout = buildSkillGraphLayout([], { completedDrillIds: [], weakQueue: [] });
    expect(layout.nodes).toEqual([]);
    expect(layout.edges).toEqual([]);
    expect(layout.frontierNodeId).toBeNull();
  });
});
