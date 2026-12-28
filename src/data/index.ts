import unit1Json from "@/data/unit1.json";
import unit2Json from "@/data/unit2.json";
import type { Drill, DrillType } from "@/types/lesson";

const VALID_DRILL_TYPES = new Set<DrillType>(["mcq", "fill_blank", "spot_bug", "explain_check"]);

export function validateDrills(drills: unknown): Drill[] {
  if (!Array.isArray(drills)) {
    throw new Error("Curriculum data must be an array of drills");
  }

  const seenIds = new Set<string>();
  for (const item of drills) {
    if (typeof item !== "object" || item === null) {
      throw new Error("Each drill entry must be an object");
    }
    const d = item as Partial<Drill>;
    if (typeof d.id !== "string" || d.id.trim().length === 0) {
      throw new Error("Drill is missing a valid id");
    }
    if (seenIds.has(d.id)) {
      throw new Error(`Duplicate drill id: ${d.id}`);
    }
    seenIds.add(d.id);

    if (typeof d.unitId !== "string" || d.unitId.trim().length === 0) {
      throw new Error(`Drill "${d.id}" is missing a valid unitId`);
    }
    if (typeof d.concept !== "string" || d.concept.trim().length === 0) {
      throw new Error(`Drill "${d.id}" is missing a valid concept`);
    }
    if (d.difficulty !== 0 && d.difficulty !== 1 && d.difficulty !== 2) {
      throw new Error(`Drill "${d.id}" has invalid difficulty`);
    }
    if (!d.type || !VALID_DRILL_TYPES.has(d.type)) {
      throw new Error(`Drill "${d.id}" has invalid type`);
    }
    if (typeof d.prompt !== "string" || d.prompt.trim().length === 0) {
      throw new Error(`Drill "${d.id}" is missing a valid prompt`);
    }
    if (typeof d.xpReward !== "number" || !Number.isFinite(d.xpReward) || d.xpReward < 0) {
      throw new Error(`Drill "${d.id}" has invalid xpReward`);
    }
    if (d.type !== "explain_check") {
      if (!Array.isArray(d.options) || d.options.length < 2) {
        throw new Error(`Drill "${d.id}" must have at least 2 options`);
      }
      if (typeof d.answer !== "string" || !d.options.some((o) => o.id === d.answer)) {
        throw new Error(`Drill "${d.id}" answer must match one of its option ids`);
      }
    }
  }

  for (const item of drills as Drill[]) {
    if (item.remediationFor && !seenIds.has(item.remediationFor)) {
      throw new Error(`Drill "${item.id}" references unknown remediationFor "${item.remediationFor}"`);
    }
  }

  return drills as Drill[];
}

export const UNIT1_DRILLS = validateDrills(unit1Json);
export const UNIT2_DRILLS = validateDrills(unit2Json);
export const ALL_DRILLS: Drill[] = validateDrills([...UNIT1_DRILLS, ...UNIT2_DRILLS]);
