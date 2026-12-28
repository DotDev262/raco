import type { ConceptMastery, Drill, GradeResponse } from "@/types/lesson";

export const HEART_REFILL_MS = 30 * 60 * 1000; // 1 heart every 30 min
export const NO_HINT_BONUS_XP = 5;
export const MAX_WEAK_QUEUE = 12;

export interface EngineState {
  xp: number;
  dailyXp: number;
  weeklyXp?: number;
  monthlyXp?: number;
  dailyGoalXp: number;
  streakDays: number;
  bestStreakDays?: number;
  streakFreezes: number;
  lastActiveDate: string | null;
  weekKey?: string | null;
  monthKey?: string | null;
  hearts: number;
  maxHearts: number;
  lastHeartRefillAt: number;
  sessionCombo: number;
  completedDrillIds: string[];
  mastery: Record<string, ConceptMastery>;
  weakQueue: string[];
}

export interface DrillOutcome {
  correct: boolean;
  hintsUsed: number;
  confidence?: number;
  grade?: Pick<GradeResponse, "understanding" | "needsVisualReview" | "nextDifficulty">;
}

export interface DrillResultUpdate extends EngineState {
  weeklyXp: number;
  monthlyXp: number;
  weekKey: string;
  monthKey: string;
  bestStreakDays: number;
  xpEarned: number;
  noHintBonus: boolean;
  comboMultiplier: number;
  addedToWeakQueue: boolean;
  streakFreezeUsed: boolean;
  heartRecovered: boolean;
}

export function toDayKey(isoOrDate: Date | string): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export function toWeekKey(isoOrDate: Date | string): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((utc.getTime() - yearStart.getTime()) / 86_400_000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function toMonthKey(isoOrDate: Date | string): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function getNextHeartRefillMs(
  hearts: number,
  maxHearts: number,
  lastHeartRefillAt: number,
  nowMs: number = Date.now(),
): number {
  if (hearts >= maxHearts) return 0;
  const elapsed = Math.max(0, nowMs - lastHeartRefillAt);
  const remainder = elapsed % HEART_REFILL_MS;
  return HEART_REFILL_MS - remainder;
}

function dayDiff(fromDay: string, toDay: string): number {
  const a = Date.parse(`${fromDay}T00:00:00Z`);
  const b = Date.parse(`${toDay}T00:00:00Z`);
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

export function getRefilledHearts(
  hearts: number,
  maxHearts: number,
  lastHeartRefillAt: number,
  nowMs: number = Date.now(),
): { hearts: number; lastHeartRefillAt: number } {
  if (hearts >= maxHearts) {
    return { hearts: maxHearts, lastHeartRefillAt: nowMs };
  }
  const elapsed = Math.max(0, nowMs - lastHeartRefillAt);
  const gained = Math.floor(elapsed / HEART_REFILL_MS);
  if (gained <= 0) {
    return { hearts, lastHeartRefillAt };
  }
  const nextHearts = Math.min(maxHearts, hearts + gained);
  return {
    hearts: nextHearts,
    lastHeartRefillAt: nextHearts >= maxHearts ? nowMs : lastHeartRefillAt + gained * HEART_REFILL_MS,
  };
}

export function getNextDrill(state: Pick<EngineState, "weakQueue" | "completedDrillIds">, drills: Drill[]): Drill | null {
  if (drills.length === 0) return null;

  const byId = new Map(drills.map((d) => [d.id, d]));

  // 1. Prioritize remediation drills linked to queued weak drills.
  for (const weakId of state.weakQueue) {
    const remediation = drills.find((d) => d.remediationFor === weakId);
    if (remediation && !state.completedDrillIds.includes(remediation.id)) {
      return remediation;
    }
    const direct = byId.get(weakId);
    if (direct) return direct;
  }

  // 2. Uncompleted non-boss drills in sequence order.
  const nextRegular = drills.find((d) => !d.isBoss && !state.completedDrillIds.includes(d.id));
  if (nextRegular) return nextRegular;

  // 3. Uncompleted boss drill.
  const nextBoss = drills.find((d) => d.isBoss && !state.completedDrillIds.includes(d.id));
  if (nextBoss) return nextBoss;

  // 4. Boss review once unit is complete.
  return drills.find((d) => d.isBoss) ?? drills[0];
}

export function applyDrillResult(
  state: EngineState,
  drill: Drill,
  outcome: DrillOutcome,
  nowMs: number = Date.now(),
): DrillResultUpdate {
  const nowIso = new Date(nowMs).toISOString();
  const today = toDayKey(nowIso);

  const refilled = getRefilledHearts(state.hearts, state.maxHearts, state.lastHeartRefillAt, nowMs);
  let hearts = refilled.hearts;
  let lastHeartRefillAt = refilled.lastHeartRefillAt;

  // Streak & daily/weekly/monthly XP rollover.
  const currentWeek = toWeekKey(nowIso);
  const currentMonth = toMonthKey(nowIso);
  let dailyXp = state.lastActiveDate === today ? state.dailyXp : 0;
  let weeklyXp = state.weekKey === currentWeek ? (state.weeklyXp ?? 0) : 0;
  let monthlyXp = state.monthKey === currentMonth ? (state.monthlyXp ?? 0) : 0;
  let streakDays = state.streakDays;
  let streakFreezes = state.streakFreezes;
  let streakFreezeUsed = false;

  if (!state.lastActiveDate) {
    streakDays = 1;
  } else {
    const gap = dayDiff(state.lastActiveDate, today);
    if (gap === 1) {
      streakDays += 1;
    } else if (gap > 1) {
      if (streakFreezes > 0 && gap === 2) {
        streakFreezes -= 1;
        streakFreezeUsed = true;
      } else {
        streakDays = 1;
      }
    }
  }
  const bestStreakDays = Math.max(state.bestStreakDays ?? 0, streakDays);

  // XP, no-hint bonus, combo multiplier (no XP farming on replayed non-weak drills).
  const alreadyCompleted = state.completedDrillIds.includes(drill.id);
  const isRecoveryAttempt =
    state.weakQueue.includes(drill.id) ||
    (drill.remediationFor ? state.weakQueue.includes(drill.remediationFor) : false);

  let sessionCombo = state.sessionCombo;
  let xpEarned = 0;
  let noHintBonus = false;
  let comboMultiplier = 1;
  let heartRecovered = false;

  if (outcome.correct) {
    if (!alreadyCompleted || isRecoveryAttempt) {
      sessionCombo += 1;
      comboMultiplier = 1 + Math.min(sessionCombo - 1, 4) * 0.25;
      noHintBonus = outcome.hintsUsed === 0;
      const baseXp = drill.xpReward + (noHintBonus ? NO_HINT_BONUS_XP : 0);
      xpEarned = Math.round(baseXp * comboMultiplier);
      dailyXp += xpEarned;
      weeklyXp += xpEarned;
      monthlyXp += xpEarned;
    }
    if (isRecoveryAttempt && outcome.grade?.understanding !== "misconception" && hearts < state.maxHearts) {
      hearts = Math.min(state.maxHearts, hearts + 1);
      heartRecovered = true;
      if (hearts >= state.maxHearts) {
        lastHeartRefillAt = nowMs;
      }
    }
  } else {
    sessionCombo = 0;
    if (hearts >= state.maxHearts) {
      lastHeartRefillAt = nowMs;
    }
    hearts = Math.max(0, hearts - 1);
  }

  // Concept mastery tracking.
  const prevMastery = state.mastery[drill.concept] ?? {
    attempts: 0,
    wrongCount: 0,
    hintCount: 0,
    lastConfidence: 0,
    lastSeenAt: nowIso,
  };
  const nextConfidence =
    typeof outcome.confidence === "number"
      ? outcome.confidence
      : outcome.correct
        ? outcome.hintsUsed === 0
          ? 0.9
          : 0.65
        : 0.2;

  const mastery: Record<string, ConceptMastery> = {
    ...state.mastery,
    [drill.concept]: {
      attempts: prevMastery.attempts + 1,
      wrongCount: prevMastery.wrongCount + (outcome.correct ? 0 : 1),
      hintCount: prevMastery.hintCount + outcome.hintsUsed,
      lastConfidence: nextConfidence,
      lastSeenAt: nowIso,
    },
  };

  // Weakness queue & completion routing.
  const shouldEnqueueWeak =
    !outcome.correct ||
    outcome.hintsUsed >= 2 ||
    outcome.grade?.understanding === "misconception" ||
    outcome.grade?.needsVisualReview === true;

  let weakQueue = [...state.weakQueue];
  let addedToWeakQueue = false;

  if (shouldEnqueueWeak) {
    if (!weakQueue.includes(drill.id)) {
      weakQueue = [drill.id, ...weakQueue].slice(0, MAX_WEAK_QUEUE);
      addedToWeakQueue = true;
    }
  } else {
    weakQueue = weakQueue.filter((id) => id !== drill.id && id !== drill.remediationFor);
  }

  const completedDrillIds =
    outcome.correct && outcome.grade?.understanding !== "misconception" && !state.completedDrillIds.includes(drill.id)
      ? [...state.completedDrillIds, drill.id]
      : state.completedDrillIds;

  return {
    xp: state.xp + xpEarned,
    dailyXp,
    weeklyXp,
    monthlyXp,
    dailyGoalXp: state.dailyGoalXp,
    streakDays,
    bestStreakDays,
    streakFreezes,
    lastActiveDate: today,
    weekKey: currentWeek,
    monthKey: currentMonth,
    hearts,
    maxHearts: state.maxHearts,
    lastHeartRefillAt,
    sessionCombo,
    completedDrillIds,
    mastery,
    weakQueue,
    xpEarned,
    noHintBonus,
    comboMultiplier,
    addedToWeakQueue,
    streakFreezeUsed,
    heartRecovered,
  };
}
