import { describe, expect, it } from "vitest";

import {
  applyDrillResult,
  getNextDrill,
  getRefilledHearts,
  HEART_REFILL_MS,
  NO_HINT_BONUS_XP,
  type EngineState,
} from "@/services/lessonEngine";
import type { Drill } from "@/types/lesson";

const SAMPLE_DRILLS: Drill[] = [
  {
    id: "d1",
    unitId: "u1",
    concept: "arrays",
    difficulty: 0,
    type: "mcq",
    prompt: "Drill 1",
    xpReward: 10,
  },
  {
    id: "d2",
    unitId: "u1",
    concept: "max_profit",
    difficulty: 1,
    type: "spot_bug",
    prompt: "Drill 2",
    xpReward: 15,
  },
  {
    id: "d2-fix",
    unitId: "u1",
    concept: "max_profit",
    difficulty: 0,
    type: "fill_blank",
    remediationFor: "d2",
    prompt: "Fix Drill 2",
    xpReward: 10,
  },
  {
    id: "boss",
    unitId: "u1",
    concept: "arrays_boss",
    difficulty: 2,
    type: "mcq",
    isBoss: true,
    prompt: "Boss Drill",
    xpReward: 40,
  },
];

function makeState(overrides: Partial<EngineState> = {}): EngineState {
  return {
    xp: 0,
    dailyXp: 0,
    dailyGoalXp: 50,
    streakDays: 2,
    streakFreezes: 1,
    lastActiveDate: "2026-12-26",
    hearts: 5,
    maxHearts: 5,
    lastHeartRefillAt: Date.parse("2026-12-27T05:00:00Z"),
    sessionCombo: 0,
    completedDrillIds: [],
    mastery: {},
    weakQueue: [],
    ...overrides,
  };
}

const NOW_MS = Date.parse("2026-12-27T05:00:00Z");

describe("getNextDrill", () => {
  it("prioritizes remediationFor drill linked to weakQueue before uncompleted drills", () => {
    const next = getNextDrill({ weakQueue: ["d2"], completedDrillIds: [] }, SAMPLE_DRILLS);
    expect(next?.id).toBe("d2-fix");
  });

  it("returns the queued weak drill directly when its remediation is already completed", () => {
    const next = getNextDrill({ weakQueue: ["d2"], completedDrillIds: ["d2-fix"] }, SAMPLE_DRILLS);
    expect(next?.id).toBe("d2");
  });

  it("picks uncompleted non-boss drills in order when weakQueue is empty", () => {
    const next = getNextDrill({ weakQueue: [], completedDrillIds: ["d1"] }, SAMPLE_DRILLS);
    expect(next?.id).toBe("d2");
  });

  it("falls back to boss review once all drills are completed", () => {
    const next = getNextDrill(
      { weakQueue: [], completedDrillIds: ["d1", "d2", "d2-fix", "boss"] },
      SAMPLE_DRILLS,
    );
    expect(next?.id).toBe("boss");
  });
});

describe("applyDrillResult", () => {
  it("deducts 1 heart, resets combo, updates mastery, and queues remediation on wrong answer", () => {
    const state = makeState({ sessionCombo: 3, hearts: 4 });
    const result = applyDrillResult(state, SAMPLE_DRILLS[1], { correct: false, hintsUsed: 1 }, NOW_MS);

    expect(result.hearts).toBe(3);
    expect(result.sessionCombo).toBe(0);
    expect(result.xpEarned).toBe(0);
    expect(result.mastery.max_profit.attempts).toBe(1);
    expect(result.mastery.max_profit.wrongCount).toBe(1);
    expect(result.mastery.max_profit.hintCount).toBe(1);
    expect(result.weakQueue).toContain("d2");
    expect(result.addedToWeakQueue).toBe(true);
    expect(result.completedDrillIds).not.toContain("d2");
  });

  it("awards base XP + no-hint bonus and applies combo multiplier for 3+ consecutive correct answers", () => {
    const state = makeState({ sessionCombo: 2 }); // next correct becomes combo 3 => 1.5x
    const result = applyDrillResult(state, SAMPLE_DRILLS[0], { correct: true, hintsUsed: 0 }, NOW_MS);

    expect(result.sessionCombo).toBe(3);
    expect(result.noHintBonus).toBe(true);
    expect(result.comboMultiplier).toBe(1.5);
    expect(result.xpEarned).toBe(Math.round((10 + NO_HINT_BONUS_XP) * 1.5));
    expect(result.xp).toBe(result.xpEarned);
    expect(result.dailyXp).toBe(result.xpEarned);
    expect(result.completedDrillIds).toContain("d1");
  });

  it("flags misconception from sarvam-prism for recovery even when surface check passes", () => {
    const state = makeState();
    const result = applyDrillResult(
      state,
      SAMPLE_DRILLS[1],
      {
        correct: true,
        hintsUsed: 0,
        grade: { understanding: "misconception", needsVisualReview: false, nextDifficulty: 0 },
      },
      NOW_MS,
    );

    expect(result.weakQueue).toContain("d2");
    expect(result.completedDrillIds).not.toContain("d2");
  });

  it("flags needsVisualReview from sarvam-prism for recovery", () => {
    const state = makeState();
    const result = applyDrillResult(
      state,
      SAMPLE_DRILLS[0],
      {
        correct: true,
        hintsUsed: 0,
        grade: { understanding: "partial", needsVisualReview: true, nextDifficulty: 0 },
      },
      NOW_MS,
    );

    expect(result.weakQueue).toContain("d1");
    expect(result.addedToWeakQueue).toBe(true);
  });

  it("consumes streak freeze to preserve streakDays across a single missed day", () => {
    const state = makeState({
      lastActiveDate: "2026-12-25", // gap of 2 days relative to 2026-12-27
      streakDays: 7,
      streakFreezes: 1,
    });
    const result = applyDrillResult(state, SAMPLE_DRILLS[0], { correct: true, hintsUsed: 0 }, NOW_MS);

    expect(result.streakFreezeUsed).toBe(true);
    expect(result.streakDays).toBe(7);
    expect(result.streakFreezes).toBe(0);
    expect(result.lastActiveDate).toBe("2026-12-27");
  });

  it("keeps heart refill and cap boundaries in range", () => {
    const start = NOW_MS;
    const afterOne = getRefilledHearts(2, 5, start, start + HEART_REFILL_MS);
    expect(afterOne.hearts).toBe(3);

    const afterMany = getRefilledHearts(2, 5, start, start + HEART_REFILL_MS * 10);
    expect(afterMany.hearts).toBe(5);
  });

  it("awards 0 XP when replaying an already-completed non-weak drill", () => {
    const state = makeState({
      lastActiveDate: "2026-12-27",
      completedDrillIds: ["d1"],
      sessionCombo: 2,
      xp: 20,
      dailyXp: 20,
    });
    const result = applyDrillResult(state, SAMPLE_DRILLS[0], { correct: true, hintsUsed: 0 }, NOW_MS);
    expect(result.xpEarned).toBe(0);
    expect(result.xp).toBe(20);
    expect(result.dailyXp).toBe(20);
    expect(result.sessionCombo).toBe(2);
  });
});
