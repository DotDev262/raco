import unit1Json from "@/data/unit1.json";
import unit2Json from "@/data/unit2.json";
import type { Drill } from "@/types/lesson";

export const UNIT1_DRILLS = unit1Json as Drill[];
export const UNIT2_DRILLS = unit2Json as Drill[];
export const ALL_DRILLS: Drill[] = [...UNIT1_DRILLS, ...UNIT2_DRILLS];
