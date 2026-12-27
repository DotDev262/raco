export type SupportedLanguage = "en" | "hi" | "ta" | "hinglish" | "tanglish";

export type DrillType = "mcq" | "fill_blank" | "spot_bug" | "explain_check";

export type HintMode = "hint" | "analogy";

export type UnderstandingLevel = "got_it" | "partial" | "misconception";

export type VisualMode = "diagram" | "trace" | "analogy";

export interface ArrayStripFrame {
  label: string;
  values: (number | string)[];
  pointers?: Record<string, number>;
  highlightIndices?: number[];
  note?: string;
}

export interface ArrayStripVisualization {
  kind: "array_strip";
  title?: string;
  frames: ArrayStripFrame[];
}

export interface PipeFlowStage {
  command: string;
  output: string;
  active?: boolean;
}

export interface PipeFlowFrame {
  label: string;
  stages: PipeFlowStage[];
  note?: string;
}

export interface PipeFlowVisualization {
  kind: "pipe_flow";
  title?: string;
  frames: PipeFlowFrame[];
}

export interface CommitNode {
  id: string;
  parentIds: string[];
  message: string;
  branches?: string[];
  isHead?: boolean;
  highlight?: boolean;
}

export interface CommitGraphFrame {
  label: string;
  commits: CommitNode[];
  note?: string;
}

export interface CommitGraphVisualization {
  kind: "commit_graph";
  title?: string;
  frames: CommitGraphFrame[];
}

export interface StateNode {
  id: string;
  label: string;
  active?: boolean;
}

export interface StateTransition {
  from: string;
  to: string;
  label: string;
  active?: boolean;
}

export interface StateMachineFrame {
  label: string;
  states: StateNode[];
  transitions: StateTransition[];
  note?: string;
}

export interface StateMachineVisualization {
  kind: "state_machine";
  title?: string;
  frames: StateMachineFrame[];
}

export type Visualization =
  | ArrayStripVisualization
  | PipeFlowVisualization
  | CommitGraphVisualization
  | StateMachineVisualization;

export interface DrillOption {
  id: string;
  label: string;
}

export interface Drill {
  id: string;
  unitId: string;
  concept: string;
  difficulty: 0 | 1 | 2;
  type: DrillType;
  prompt: string;
  xpReward: number;
  isBoss?: boolean;
  remediationFor?: string;
  codeSnippet?: string;
  options?: DrillOption[];
  answer?: string;
  hintSeed?: string;
  prismOptions?: Record<string, string>;
  visualization?: Visualization;
}

export interface ConceptMastery {
  attempts: number;
  wrongCount: number;
  hintCount: number;
  lastConfidence: number;
  lastSeenAt: string;
}

export interface GradeResponse {
  understanding: UnderstandingLevel;
  needsVisualReview: boolean;
  nextDifficulty: 0 | 1 | 2;
  choice: UnderstandingLevel;
  probabilities: Record<string, number>;
}

export interface HintResponse {
  hint: string;
}

export interface TranscribeResponse {
  transcript: string;
}

export interface SpeakResponse {
  audioBase64: string;
  mimeType: string;
  cachedUri?: string;
  mocked?: boolean;
}
