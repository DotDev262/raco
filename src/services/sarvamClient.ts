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

function mapStatusError(status: number, body: unknown): SarvamClientError {
  const message =
    typeof body === "object" && body !== null && "error" in body && typeof (body as { error: unknown }).error === "string"
      ? (body as { error: string }).error
      : `Request failed with status ${status}`;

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
): Promise<SarvamResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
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
