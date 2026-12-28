import { describe, expect, it } from "vitest";

import { ALL_DRILLS, UNIT1_DRILLS, UNIT2_DRILLS, validateDrills } from "@/data";
import { getNextDrill } from "@/services/lessonEngine";

describe("unit2.json", () => {
  it("contains 8 valid drills covering shell, git, vim, 2 explain_check, remediation, and boss", () => {
    expect(UNIT2_DRILLS.length).toBe(8);
    expect(UNIT2_DRILLS.every((d) => d.unitId === "unit-2" && d.id && d.concept && d.prompt)).toBe(true);

    const ids = new Set(UNIT2_DRILLS.map((d) => d.id));
    expect(ids.size).toBe(UNIT2_DRILLS.length);

    const vizKinds = new Set(UNIT2_DRILLS.map((d) => d.visualization?.kind).filter(Boolean));
    expect(vizKinds.has("pipe_flow")).toBe(true);
    expect(vizKinds.has("commit_graph")).toBe(true);
    expect(vizKinds.has("state_machine")).toBe(true);

    expect(UNIT2_DRILLS.filter((d) => d.type === "explain_check").length).toBe(2);

    const remediations = UNIT2_DRILLS.filter((d) => d.remediationFor);
    expect(remediations.length).toBe(1);
    expect(ids.has(remediations[0].remediationFor as string)).toBe(true);

    const bosses = UNIT2_DRILLS.filter((d) => d.isBoss);
    expect(bosses.length).toBe(1);

    expect(ALL_DRILLS.length).toBe(UNIT1_DRILLS.length + UNIT2_DRILLS.length);
  });

  it("integrates with getNextDrill for remediation routing and boss fallback", () => {
    const remediationTarget = "u2-pipe-xargs-bug";
    const nextForWeak = getNextDrill(
      { weakQueue: [remediationTarget], completedDrillIds: [] },
      UNIT2_DRILLS,
    );
    expect(nextForWeak?.id).toBe("u2-pipe-xargs-remediation");

    const allIds = UNIT2_DRILLS.map((d) => d.id);
    const reviewBoss = getNextDrill({ weakQueue: [], completedDrillIds: allIds }, UNIT2_DRILLS);
    expect(reviewBoss?.isBoss).toBe(true);
  });

  it("validateDrills rejects duplicate ids and unknown remediationFor targets", () => {
    expect(() =>
      validateDrills([
        {
          id: "dup",
          unitId: "u1",
          concept: "c",
          difficulty: 0,
          type: "mcq",
          prompt: "Q",
          xpReward: 10,
          options: [
            { id: "a", label: "A" },
            { id: "b", label: "B" },
          ],
          answer: "a",
        },
        {
          id: "dup",
          unitId: "u1",
          concept: "c",
          difficulty: 0,
          type: "mcq",
          prompt: "Q2",
          xpReward: 10,
          options: [
            { id: "a", label: "A" },
            { id: "b", label: "B" },
          ],
          answer: "a",
        },
      ]),
    ).toThrow(/Duplicate drill id/);

    expect(() =>
      validateDrills([
        {
          id: "rem",
          unitId: "u1",
          concept: "c",
          difficulty: 0,
          type: "explain_check",
          remediationFor: "missing-id",
          prompt: "Explain",
          xpReward: 10,
        },
      ]),
    ).toThrow(/unknown remediationFor/);
  });
});
