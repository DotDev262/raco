import { File, Paths } from "expo-file-system";

import { useRacoStore } from "@/store/useRacoStore";
import type {
  GradeResponse,
  HintMode,
  HintResponse,
  SpeakResponse,
  SupportedLanguage,
  TranscribeResponse,
} from "@/types/lesson";

export type SarvamErrorKind =
  | "rate_limit"
  | "paused"
  | "timeout"
  | "validation"
  | "payload_too_large"
  | "network"
  | "upstream";

export interface SarvamClientError {
  kind: SarvamErrorKind;
  message: string;
  status?: number;
}

export type SarvamResult<T> =
  | { ok: true; data: T; cached: boolean }
  | { ok: false; error: SarvamClientError };

const REQUEST_TIMEOUT_MS = 15_000;
const TRANSCRIBE_TIMEOUT_MS = 25_000;

function normalizeKeyPart(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, " ");
}

export function toAudioCacheFilename(cacheKey: string): string {
  return `raco-tts-${cacheKey.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80)}.wav`;
}

function serializePrismOptions(prismOptions: Record<string, string>): string {
  return Object.entries(prismOptions)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${normalizeKeyPart(k)}=${normalizeKeyPart(v)}`)
    .join("|");
}

function getBaseUrl(override?: string): string {
  return (override ?? useRacoStore.getState().backendBaseUrl).trim().replace(/\/+$/, "");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getAuthHeaders(): Record<string, string> {
  const secret = process.env.EXPO_PUBLIC_BACKEND_SECRET?.trim();
  return secret ? { "X-Raco-Secret": secret } : {};
}

function isValidGradeResponse(value: unknown): value is GradeResponse {
  if (!isPlainObject(value)) return false;
  const u = value.understanding;
  const validU = u === "got_it" || u === "partial" || u === "misconception";
  const d = value.nextDifficulty;
  const validD = d === 0 || d === 1 || d === 2;
  return (
    validU &&
    typeof value.needsVisualReview === "boolean" &&
    validD &&
    isPlainObject(value.probabilities)
  );
}

function isValidHintResponse(value: unknown): value is HintResponse {
  return isPlainObject(value) && typeof value.hint === "string" && value.hint.trim().length > 0;
}

function isValidTranscribeResponse(value: unknown): value is TranscribeResponse {
  return isPlainObject(value) && typeof value.transcript === "string";
}

function isValidSpeakResponse(value: unknown): value is SpeakResponse {
  if (!isPlainObject(value) || typeof value.mimeType !== "string") return false;
  const hasBase64 = typeof value.audioBase64 === "string" && value.audioBase64.length > 0;
  const hasUri = typeof value.cachedUri === "string" && value.cachedUri.length > 0;
  return hasBase64 || hasUri;
}

function mapStatusError(status: number, body: unknown): SarvamClientError {
  const message =
    typeof body === "object" && body !== null && "error" in body && typeof (body as { error: unknown }).error === "string"
      ? (body as { error: string }).error
      : `Request failed with status ${status}`;

  if (status === 401) return { kind: "upstream", message, status };
  if (status === 429) return { kind: "rate_limit", message, status };
  if (status === 503) return { kind: "paused", message, status };
  if (status === 504) return { kind: "timeout", message, status };
  if (status === 413) return { kind: "payload_too_large", message, status };
  if (status === 400) return { kind: "validation", message, status };
  return { kind: "upstream", message, status };
}

async function fetchJsonOnce<T>(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  validator?: (value: unknown) => value is T,
): Promise<SarvamResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const authHeaders = getAuthHeaders();
    const mergedHeaders = {
      ...authHeaders,
      ...(init.headers as Record<string, string> | undefined),
    };
    const response = await fetch(url, {
      ...init,
      headers: Object.keys(mergedHeaders).length > 0 ? mergedHeaders : undefined,
      signal: controller.signal,
    });
    let payload: unknown = null;
    let validJson = true;
    try {
      payload = await response.json();
    } catch {
      validJson = false;
      payload = null;
    }

    if (!response.ok) {
      return { ok: false, error: mapStatusError(response.status, payload) };
    }
    if (!validJson || typeof payload !== "object" || payload === null) {
      return {
        ok: false,
        error: {
          kind: "upstream",
          message: "Invalid response payload from server.",
          status: response.status,
        },
      };
    }
    if (validator && !validator(payload)) {
      return {
        ok: false,
        error: {
          kind: "upstream",
          message: "Unexpected response shape from server.",
          status: response.status,
        },
      };
    }
    return { ok: true, data: payload as T, cached: false };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return {
        ok: false,
        error: { kind: "timeout", message: "Request timed out. Please try again." },
      };
    }
    return {
      ok: false,
      error: {
        kind: "network",
        message: err instanceof Error ? err.message : "Network error",
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkHealth(baseUrlOverride?: string): Promise<SarvamResult<{ ok: boolean }>> {
  const baseUrl = getBaseUrl(baseUrlOverride);
  return fetchJsonOnce<{ ok: boolean }>(`${baseUrl}/api/health`, { method: "GET" }, 5_000);
}

export async function gradeExplanation(params: {
  hintSeed: string;
  answer: string;
  prismOptions: Record<string, string>;
  baseUrlOverride?: string;
}): Promise<SarvamResult<GradeResponse>> {
  const cacheKey = `grade:${normalizeKeyPart(params.hintSeed)}:${normalizeKeyPart(params.answer)}:${serializePrismOptions(params.prismOptions)}`;
  const store = useRacoStore.getState();
  const cached = store.getCached<GradeResponse>(cacheKey);
  if (cached) {
    return { ok: true, data: cached, cached: true };
  }

  const baseUrl = getBaseUrl(params.baseUrlOverride);
  const result = await fetchJsonOnce<GradeResponse>(
    `${baseUrl}/api/grade`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hintSeed: params.hintSeed,
        answer: params.answer,
        prismOptions: params.prismOptions,
      }),
    },
    REQUEST_TIMEOUT_MS,
    isValidGradeResponse,
  );

  if (result.ok) {
    store.setCached(cacheKey, result.data);
  }
  return result;
}

export async function getHintOrAnalogy(params: {
  lessonId: string;
  language: SupportedLanguage;
  hintSeed: string;
  userAttempt: string;
  mode?: HintMode;
  baseUrlOverride?: string;
}): Promise<SarvamResult<HintResponse>> {
  const mode: HintMode = params.mode ?? "hint";
  const cacheKey = `hint:${mode}:${params.language}:${normalizeKeyPart(params.lessonId)}:${normalizeKeyPart(params.userAttempt)}`;
  const store = useRacoStore.getState();
  const cached = store.getCached<HintResponse>(cacheKey);
  if (cached) {
    return { ok: true, data: cached, cached: true };
  }

  const baseUrl = getBaseUrl(params.baseUrlOverride);
  const result = await fetchJsonOnce<HintResponse>(
    `${baseUrl}/api/hint`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lessonId: params.lessonId,
        language: params.language,
        hintSeed: params.hintSeed,
        userAttempt: params.userAttempt,
        mode,
      }),
    },
    REQUEST_TIMEOUT_MS,
    isValidHintResponse,
  );

  if (result.ok) {
    store.setCached(cacheKey, result.data);
  }
  return result;
}

export async function transcribeAudio(params: {
  uri: string;
  name?: string;
  mimeType?: string;
  baseUrlOverride?: string;
}): Promise<SarvamResult<TranscribeResponse>> {
  const baseUrl = getBaseUrl(params.baseUrlOverride);
  const form = new FormData();
  form.append("file", {
    uri: params.uri,
    name: params.name ?? "attempt.m4a",
    type: params.mimeType ?? "audio/m4a",
  } as unknown as Blob);

  return fetchJsonOnce<TranscribeResponse>(
    `${baseUrl}/api/transcribe`,
    {
      method: "POST",
      body: form,
    },
    TRANSCRIBE_TIMEOUT_MS,
    isValidTranscribeResponse,
  );
}

export async function speakText(params: {
  text: string;
  language: SupportedLanguage;
  baseUrlOverride?: string;
}): Promise<SarvamResult<SpeakResponse>> {
  const cacheKey = `speak:${params.language}:${normalizeKeyPart(params.text)}`;
  const file = new File(Paths.cache, toAudioCacheFilename(cacheKey));
  if (file.exists) {
    return {
      ok: true,
      data: { audioBase64: "", mimeType: "audio/wav", cachedUri: file.uri },
      cached: true,
    };
  }

  const baseUrl = getBaseUrl(params.baseUrlOverride);
  const result = await fetchJsonOnce<SpeakResponse>(
    `${baseUrl}/api/speak`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: params.text,
        language: params.language,
      }),
    },
    REQUEST_TIMEOUT_MS,
    isValidSpeakResponse,
  );

  if (result.ok && result.data.audioBase64) {
    try {
      file.create({ overwrite: true });
      await file.write(result.data.audioBase64, { encoding: "base64" });
      return {
        ok: true,
        data: { ...result.data, cachedUri: file.uri },
        cached: false,
      };
    } catch {
      // Best-effort disk cache write; still return the audio response.
    }
  }
  return result;
}

export interface LeaderboardEntryDto {
  userId: string;
  displayName: string;
  weeklyXp: number;
  monthlyXp: number;
  streakDays: number;
  weekKey: string;
  monthKey: string;
  updatedAt: string;
}

export interface LeaderboardResponseDto {
  period: "weekly" | "monthly";
  weekKey: string;
  monthKey: string;
  entries: LeaderboardEntryDto[];
}

export interface CohortActivityDto {
  id: string;
  icon: string;
  tone: "emerald" | "amber" | "coral";
  text: string;
  createdAt: string;
}

export interface CohortStateDto {
  cheers: number;
  activities: CohortActivityDto[];
  updatedAt: string;
}

function isValidLeaderboardResponse(value: unknown): value is LeaderboardResponseDto {
  return (
    isPlainObject(value) &&
    (value.period === "weekly" || value.period === "monthly") &&
    Array.isArray(value.entries)
  );
}

function isValidCohortResponse(value: unknown): value is CohortStateDto {
  return (
    isPlainObject(value) &&
    typeof value.cheers === "number" &&
    Array.isArray(value.activities)
  );
}

export async function fetchLeaderboard(
  period: "weekly" | "monthly",
  baseUrlOverride?: string,
): Promise<SarvamResult<LeaderboardResponseDto>> {
  const baseUrl = getBaseUrl(baseUrlOverride);
  return fetchJsonOnce<LeaderboardResponseDto>(
    `${baseUrl}/api/leaderboard?period=${period}`,
    { method: "GET" },
    REQUEST_TIMEOUT_MS,
    isValidLeaderboardResponse,
  );
}

export async function submitLeaderboardScore(
  params: {
    userId: string;
    displayName: string;
    weeklyXp: number;
    monthlyXp: number;
    streakDays: number;
  },
  baseUrlOverride?: string,
): Promise<SarvamResult<LeaderboardResponseDto>> {
  const baseUrl = getBaseUrl(baseUrlOverride);
  return fetchJsonOnce<LeaderboardResponseDto>(
    `${baseUrl}/api/leaderboard`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    },
    REQUEST_TIMEOUT_MS,
    isValidLeaderboardResponse,
  );
}

export async function fetchCohortState(
  baseUrlOverride?: string,
): Promise<SarvamResult<CohortStateDto>> {
  const baseUrl = getBaseUrl(baseUrlOverride);
  return fetchJsonOnce<CohortStateDto>(
    `${baseUrl}/api/cohort`,
    { method: "GET" },
    REQUEST_TIMEOUT_MS,
    isValidCohortResponse,
  );
}

export async function sendCohortCheer(
  params: { userId: string; displayName: string },
  baseUrlOverride?: string,
): Promise<SarvamResult<CohortStateDto>> {
  const baseUrl = getBaseUrl(baseUrlOverride);
  return fetchJsonOnce<CohortStateDto>(
    `${baseUrl}/api/cohort/cheer`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    },
    REQUEST_TIMEOUT_MS,
    isValidCohortResponse,
  );
}

export async function postCohortActivity(
  params: { icon: string; tone: "emerald" | "amber" | "coral"; text: string },
  baseUrlOverride?: string,
): Promise<SarvamResult<CohortStateDto>> {
  const baseUrl = getBaseUrl(baseUrlOverride);
  return fetchJsonOnce<CohortStateDto>(
    `${baseUrl}/api/cohort/activity`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    },
    REQUEST_TIMEOUT_MS,
    isValidCohortResponse,
  );
}
