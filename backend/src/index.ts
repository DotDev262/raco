export interface Env {
  SARVAM_API_KEY: string;
  API_SHARED_SECRET?: string;
  MOCK_SARVAM?: string;
  KILL_SWITCH?: string;
  RACO_DB?: D1Database;
  RACO_KV?: KVNamespace;
}

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  weeklyXp: number;
  monthlyXp: number;
  streakDays: number;
  weekKey: string;
  monthKey: string;
  updatedAt: string;
}

export interface CohortActivity {
  id: string;
  icon: string;
  tone: "emerald" | "amber" | "coral";
  text: string;
  createdAt: string;
}

interface CohortState {
  cheers: number;
  cheeredBy: string[];
  activities: CohortActivity[];
  updatedAt: string;
}

const LEADERBOARD_KV_KEY = "leaderboard:v1";
const COHORT_KV_KEY = "cohort:v1";
const MAX_LEADERBOARD_ENTRIES = 100;
const MAX_COHORT_ACTIVITIES = 20;

// In-memory fallback used only when RACO_KV binding is not attached (e.g. local dev/tests).
const memoryKv = new Map<string, string>();

async function kvGetJson<T>(env: Env, key: string, fallback: T): Promise<T> {
  const raw = env.RACO_KV ? await env.RACO_KV.get(key) : memoryKv.get(key) ?? null;
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function kvPutJson(env: Env, key: string, value: unknown): Promise<void> {
  const raw = JSON.stringify(value);
  if (env.RACO_KV) {
    await env.RACO_KV.put(key, raw);
  } else {
    memoryKv.set(key, raw);
  }
}

function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}`;
}

function getCurrentWeekKey(now: Date = new Date()): string {
  const utc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((utc.getTime() - yearStart.getTime()) / 86_400_000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function getCurrentMonthKey(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

const SARVAM_BASE = "https://api.sarvam.ai";
const MAX_ANSWER_LENGTH = 240;
const MAX_ATTEMPT_LENGTH = 240;
const MAX_SPEAK_LENGTH = 240;
const MAX_HINT_SEED_LENGTH = 400;
const MAX_PRISM_OPTIONS = 10;
const MAX_PRISM_OPTION_LENGTH = 240;
const MAX_AUDIO_BYTES = 1 * 1024 * 1024; // 1 MB (~10-15s compressed audio)
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const RATE_LIMITS: Record<string, number> = {
  "/api/grade": 30,
  "/api/hint": 15,
  "/api/transcribe": 10,
  "/api/speak": 20,
  "/api/leaderboard": 120,
  "/api/cohort": 120,
  "/api/cohort/cheer": 60,
  "/api/cohort/activity": 60,
};

// Best-effort per-isolate rate limiter for local/demo protection.
// Swap to Cloudflare Rate Limiting bindings or KV for multi-isolate enforcement.
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(request: Request, pathname: string): boolean {
  const limit = RATE_LIMITS[pathname];
  if (!limit) return false;
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  const key = `${ip}:${pathname}`;
  const now = Date.now();
  if (rateBuckets.size > 500) {
    for (const [k, v] of rateBuckets) {
      if (now >= v.resetAt) rateBuckets.delete(k);
    }
  }
  const bucket = rateBuckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  if (bucket.count >= limit) return true;
  bucket.count += 1;
  return false;
}

const MOCK_HINTS: Record<string, string> = {
  en: "Try tracking values you have already seen so each lookup takes constant time.",
  hi: "Jo values aap pehle dekh chuke hain unhe store karke dekhein, taaki lookup fast ho sake.",
  ta: "Munbe partha values-ai store panni paaru, appo lookup vegama nadakkum.",
  hinglish: "Jo values pehle dekhi hain unhe ek map mein rakho, nested loop ki zaroorat nahi padegi.",
  tanglish: "Pona values-ai oru dict-la store pannu, O(n) la solve pannalaam.",
};

const MOCK_ANALOGIES: Record<string, string> = {
  en: "Think of a hash map like a coat check: hand over your ticket number and get your jacket instantly, no searching the whole rack.",
  hi: "Hash map ko coat check counter ki tarah samjho: ticket number do aur apna jacket turant mil jata hai, sab kuch check nahi karna padta.",
  ta: "Hash map oru coat check madhiri: ticket number kudutha udane un jacket kidaikkum, ellaam theda vendam.",
  hinglish: "Hash map ek coat check counter jaisa hai: ticket number do aur jacket instant mil jati hai, pura rack scan nahi karna padta.",
  tanglish: "Hash map oru coat check madhiri: ticket number kudutha udane value instant-aa kidaikkum, full list theda vendam.",
};

// Minimal valid 44-byte silent WAV header for zero-credit mock TTS responses.
const MOCK_AUDIO_BASE64 = "UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

const SPEAK_LANGUAGE_CODES: Record<string, string> = {
  en: "en-IN",
  hi: "hi-IN",
  ta: "ta-IN",
  hinglish: "hi-IN",
  tanglish: "ta-IN",
};

const GRADE_TIMEOUT_MS = 10_000;
const HINT_TIMEOUT_MS = 15_000;
const TRANSCRIBE_TIMEOUT_MS = 20_000;
const SPEAK_TIMEOUT_MS = 15_000;

const ALLOWED_LANGUAGES = new Set(["en", "hi", "ta", "hinglish", "tanglish"]);
const ALLOWED_HINT_MODES = new Set(["hint", "analogy"]);
const UNDERSTANDING_LABELS = new Set(["got_it", "partial", "misconception"]);
const DIFFICULTY_LABELS = ["remediation", "steady", "ready_for_boss"];

// Static system prompts kept at index 0 of messages for prefix caching.
const HINT_SYSTEM_PROMPT =
  "You are Raco, a concise DSA & Python tutor. Give one short, encouraging hint that nudges the learner toward the answer without revealing the full solution or code. Reply in the requested language style (en, hi, ta, hinglish, or tanglish). Keep output under 2 sentences.";

const ANALOGY_SYSTEM_PROMPT =
  "You are Raco, a concise DSA & Python tutor. Give a short, friendly 2-line everyday analogy for the concept without spoiling the full solution or code. Reply in the requested language style (en, hi, ta, hinglish, or tanglish).";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Raco-Secret",
};

function secretsEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
    },
  });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function mapFetchError(err: unknown): Response {
  if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
    return json({ error: "Upstream request timed out" }, 504);
  }
  return json({ error: "Upstream request failed" }, 502);
}

interface PrismGradePayload {
  answers?: {
    understanding?: {
      choice?: string;
      probabilities?: Record<string, number>;
    };
    needs_visual_review?: {
      noul?: number;
      choice?: string;
    };
    next_difficulty?: {
      score?: number | string;
      choice?: string;
    };
  };
}

export function parseGradeResponse(data: PrismGradePayload): {
  understanding: string;
  needsVisualReview: boolean;
  nextDifficulty: number;
  choice: string;
  probabilities: Record<string, number>;
} | null {
  const understandingAns = data.answers?.understanding;
  if (!understandingAns || !isPlainObject(understandingAns.probabilities)) {
    return null;
  }

  const understanding =
    typeof understandingAns.choice === "string" && UNDERSTANDING_LABELS.has(understandingAns.choice)
      ? understandingAns.choice
      : "partial";

  const visualAns = data.answers?.needs_visual_review;
  const needsVisualReview =
    typeof visualAns?.noul === "number" ? visualAns.noul > 0.5 : visualAns?.choice === "yes";

  const diffRaw = data.answers?.next_difficulty?.score ?? data.answers?.next_difficulty?.choice;
  let nextDifficulty = 1;
  if (typeof diffRaw === "number" && Number.isFinite(diffRaw)) {
    nextDifficulty = Math.max(0, Math.min(2, Math.round(diffRaw)));
  } else if (typeof diffRaw === "string") {
    const idx = DIFFICULTY_LABELS.indexOf(diffRaw);
    if (idx !== -1) nextDifficulty = idx;
  }

  return {
    understanding,
    needsVisualReview,
    nextDifficulty,
    choice: understanding,
    probabilities: understandingAns.probabilities,
  };
}

async function handleGrade(request: Request, env: Env): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  if (!isPlainObject(payload)) {
    return json({ error: "Request body must be a JSON object" }, 400);
  }

  const { hintSeed, answer, prismOptions } = payload;

  if (!isNonEmptyString(hintSeed)) {
    return json({ error: "hintSeed must be a non-empty string" }, 400);
  }
  if (hintSeed.length > MAX_HINT_SEED_LENGTH) {
    return json({ error: `hintSeed exceeds ${MAX_HINT_SEED_LENGTH} characters` }, 400);
  }
  if (typeof answer !== "string" || answer.trim().length === 0) {
    return json({ error: "answer must be a non-empty string" }, 400);
  }
  if (answer.length > MAX_ANSWER_LENGTH) {
    return json({ error: `answer exceeds ${MAX_ANSWER_LENGTH} characters` }, 400);
  }
  if (!isPlainObject(prismOptions)) {
    return json({ error: "prismOptions must be an object mapping labels to descriptions" }, 400);
  }

  const entries = Object.entries(prismOptions);
  if (entries.length < 2 || entries.length > MAX_PRISM_OPTIONS) {
    return json({ error: `prismOptions must contain between 2 and ${MAX_PRISM_OPTIONS} entries` }, 400);
  }
  for (const [, desc] of entries) {
    if (!isNonEmptyString(desc)) {
      return json({ error: "All prismOptions values must be non-empty strings" }, 400);
    }
    if (desc.length > MAX_PRISM_OPTION_LENGTH) {
      return json({ error: `Each prismOptions value must be at most ${MAX_PRISM_OPTION_LENGTH} characters` }, 400);
    }
  }

  if (env.MOCK_SARVAM === "true") {
    const labels = entries.map(([label]) => label);
    const probabilities: Record<string, number> = {};
    const rest = labels.length > 1 ? Number((0.15 / (labels.length - 1)).toFixed(4)) : 0;
    for (let i = 0; i < labels.length; i++) {
      probabilities[labels[i]] = i === 0 ? 0.85 : rest;
    }
    return json({
      understanding: "got_it",
      needsVisualReview: false,
      nextDifficulty: 2,
      choice: labels[0],
      probabilities,
    });
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${SARVAM_BASE}/v2/systemone`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": env.SARVAM_API_KEY,
      },
      body: JSON.stringify({
        model: "sarvam-prism",
        state: {
          hintSeed,
          answer,
          rubric: prismOptions,
        },
        questions: {
          understanding: {
            type: "choice",
            instructions: "Classify the learner's explanation of the concept.",
            criteria: {
              got_it:
                typeof prismOptions.got_it === "string"
                  ? prismOptions.got_it
                  : "Accurately explains the core concept and approach.",
              partial:
                typeof prismOptions.partial === "string"
                  ? prismOptions.partial
                  : "Shows partial understanding but misses a key detail.",
              misconception:
                typeof prismOptions.misconception === "string"
                  ? prismOptions.misconception
                  : "Incorrect reasoning or fundamental confusion.",
            },
          },
          needs_visual_review: {
            type: "noul",
            instructions: "Would the learner benefit from a visual diagram or step-by-step trace review?",
          },
          next_difficulty: {
            type: "score",
            instructions:
              "Select the learner's next difficulty level: remediation (0), steady (1), or ready_for_boss (2).",
            criteria: DIFFICULTY_LABELS,
          },
        },
      }),
      signal: AbortSignal.timeout(GRADE_TIMEOUT_MS),
    });
  } catch (err) {
    return mapFetchError(err);
  }

  if (!upstream.ok) {
    return json({ error: "Upstream grading failed", status: upstream.status }, 502);
  }

  let data: PrismGradePayload;
  try {
    data = await upstream.json();
  } catch {
    return json({ error: "Invalid upstream response" }, 502);
  }

  const parsed = parseGradeResponse(data);
  if (!parsed) {
    return json({ error: "Missing probabilities in upstream response" }, 502);
  }

  return json(parsed);
}

export interface ParsedHintPayload {
  lessonId: string;
  language: string;
  hintSeed: string;
  userAttempt: string;
  mode: string;
}

export function parseHintPayload(
  payload: unknown,
): { ok: true; value: ParsedHintPayload } | { ok: false; status: 400; error: string } {
  if (!isPlainObject(payload)) {
    return { ok: false, status: 400, error: "Request body must be a JSON object" };
  }

  const { lessonId, language, hintSeed, userAttempt, mode = "hint" } = payload;

  if (!isNonEmptyString(lessonId)) {
    return { ok: false, status: 400, error: "lessonId must be a non-empty string" };
  }
  if (typeof language !== "string" || !ALLOWED_LANGUAGES.has(language)) {
    return {
      ok: false,
      status: 400,
      error: "language must be one of: en, hi, ta, hinglish, tanglish",
    };
  }
  if (typeof mode !== "string" || !ALLOWED_HINT_MODES.has(mode)) {
    return { ok: false, status: 400, error: "mode must be one of: hint, analogy" };
  }
  if (!isNonEmptyString(hintSeed)) {
    return { ok: false, status: 400, error: "hintSeed must be a non-empty string" };
  }
  if (hintSeed.length > MAX_HINT_SEED_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `hintSeed exceeds ${MAX_HINT_SEED_LENGTH} characters`,
    };
  }
  if (typeof userAttempt !== "string") {
    return { ok: false, status: 400, error: "userAttempt must be a string" };
  }
  if (userAttempt.length > MAX_ATTEMPT_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `userAttempt exceeds ${MAX_ATTEMPT_LENGTH} characters`,
    };
  }

  return {
    ok: true,
    value: { lessonId, language, hintSeed, userAttempt, mode },
  };
}

export function extractHintContent(payload: unknown): string | null {
  if (!isPlainObject(payload)) return null;
  const choices = payload.choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first = choices[0];
  if (!isPlainObject(first) || !isPlainObject(first.message)) return null;
  const content = first.message.content;
  if (typeof content !== "string") return null;
  const trimmed = content.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function handleHint(request: Request, env: Env): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const parsed = parseHintPayload(payload);
  if (!parsed.ok) {
    return json({ error: parsed.error }, parsed.status);
  }

  const { lessonId, language, hintSeed, userAttempt, mode } = parsed.value;

  if (env.MOCK_SARVAM === "true") {
    const mockMap = mode === "analogy" ? MOCK_ANALOGIES : MOCK_HINTS;
    return json({ hint: mockMap[language] ?? mockMap.en });
  }

  const systemPrompt = mode === "analogy" ? ANALOGY_SYSTEM_PROMPT : HINT_SYSTEM_PROMPT;

  let upstream: Response;
  try {
    upstream = await fetch(`${SARVAM_BASE}/v2/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": env.SARVAM_API_KEY,
      },
      body: JSON.stringify({
        model: "sarvam-105b-conversations",
        // Reasoning is disabled by default on sarvam-105b-conversations.
        max_tokens: 120,
        temperature: 0.3,
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: `mode: ${mode}\nlesson: ${lessonId}\nlanguage: ${language}\nseed: ${hintSeed}\nattempt: ${userAttempt || "(empty)"}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(HINT_TIMEOUT_MS),
    });
  } catch (err) {
    return mapFetchError(err);
  }

  if (!upstream.ok) {
    return json({ error: "Upstream hint generation failed", status: upstream.status }, 502);
  }

  let data: unknown;
  try {
    data = await upstream.json();
  } catch {
    return json({ error: "Invalid upstream response" }, 502);
  }

  const hint = extractHintContent(data);
  if (!hint) {
    return json({ error: "Empty hint in upstream response" }, 502);
  }

  return json({ hint });
}

async function handleTranscribe(request: Request, env: Env): Promise<Response> {
  const contentType = request.headers.get("Content-Type") ?? "";
  if (!contentType.includes("multipart/form-data")) {
    return json({ error: "Content-Type must be multipart/form-data" }, 400);
  }

  const contentLengthHeader = request.headers.get("Content-Length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_AUDIO_BYTES + MULTIPART_OVERHEAD_BYTES) {
      return json({ error: "Audio file exceeds 1 MB limit" }, 413);
    }
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "Invalid multipart form data" }, 400);
  }

  const file: unknown = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return json({ error: "Missing non-empty 'file' field" }, 400);
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return json({ error: "Audio file exceeds 1 MB limit" }, 413);
  }

  if (env.MOCK_SARVAM === "true") {
    return json({ transcript: "Mock transcript: I would use a hash map to track seen values." });
  }

  const outbound = new FormData();
  outbound.append("file", file, file.name || "audio.wav");
  outbound.append("model", "saaras:v4");
  outbound.append("mode", "codemix");

  let upstream: Response;
  try {
    upstream = await fetch(`${SARVAM_BASE}/speech-to-text`, {
      method: "POST",
      headers: {
        "api-subscription-key": env.SARVAM_API_KEY,
      },
      body: outbound,
      signal: AbortSignal.timeout(TRANSCRIBE_TIMEOUT_MS),
    });
  } catch (err) {
    return mapFetchError(err);
  }

  if (!upstream.ok) {
    return json({ error: "Upstream transcription failed", status: upstream.status }, 502);
  }

  let data: { transcript?: string };
  try {
    data = await upstream.json();
  } catch {
    return json({ error: "Invalid upstream response" }, 502);
  }

  if (typeof data.transcript !== "string") {
    return json({ error: "Missing transcript in upstream response" }, 502);
  }

  return json({ transcript: data.transcript });
}

async function handleSpeak(request: Request, env: Env): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  if (!isPlainObject(payload)) {
    return json({ error: "Request body must be a JSON object" }, 400);
  }

  const { text, language } = payload;

  if (!isNonEmptyString(text)) {
    return json({ error: "text must be a non-empty string" }, 400);
  }
  if (text.length > MAX_SPEAK_LENGTH) {
    return json({ error: `text exceeds ${MAX_SPEAK_LENGTH} characters` }, 400);
  }
  if (typeof language !== "string" || !ALLOWED_LANGUAGES.has(language)) {
    return json({ error: "language must be one of: en, hi, ta, hinglish, tanglish" }, 400);
  }

  if (env.MOCK_SARVAM === "true") {
    return json({
      audioBase64: MOCK_AUDIO_BASE64,
      mimeType: "audio/wav",
      mocked: true,
    });
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${SARVAM_BASE}/text-to-speech`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": env.SARVAM_API_KEY,
      },
      body: JSON.stringify({
        text,
        language_code: SPEAK_LANGUAGE_CODES[language] ?? "en-IN",
        model: "bulbul:v4-flash",
      }),
      signal: AbortSignal.timeout(SPEAK_TIMEOUT_MS),
    });
  } catch (err) {
    return mapFetchError(err);
  }

  if (!upstream.ok) {
    return json({ error: "Upstream TTS failed", status: upstream.status }, 502);
  }

  let data: { audios?: string[] };
  try {
    data = await upstream.json();
  } catch {
    return json({ error: "Invalid upstream response" }, 502);
  }

  const audioBase64 = data.audios?.[0];
  if (typeof audioBase64 !== "string" || audioBase64.length === 0) {
    return json({ error: "Missing audio in upstream response" }, 502);
  }

  return json({ audioBase64, mimeType: "audio/wav" });
}

async function handleGetLeaderboard(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const period = url.searchParams.get("period") === "monthly" ? "monthly" : "weekly";
  const weekKey = getCurrentWeekKey();
  const monthKey = getCurrentMonthKey();

  if (env.RACO_DB) {
    const orderCol = period === "monthly" ? "monthly_xp" : "weekly_xp";
    const rows = await env.RACO_DB.prepare(
      `SELECT user_id, display_name, weekly_xp, monthly_xp, streak_days, week_key, month_key, updated_at
       FROM leaderboard
       ORDER BY ${orderCol} DESC
       LIMIT ?`,
    )
      .bind(MAX_LEADERBOARD_ENTRIES)
      .all<{
        user_id: string;
        display_name: string;
        weekly_xp: number;
        monthly_xp: number;
        streak_days: number;
        week_key: string;
        month_key: string;
        updated_at: string;
      }>();

    const entries: LeaderboardEntry[] = (rows.results ?? []).map((r) => ({
      userId: r.user_id,
      displayName: r.display_name,
      weeklyXp: r.week_key === weekKey ? r.weekly_xp : 0,
      monthlyXp: r.month_key === monthKey ? r.monthly_xp : 0,
      streakDays: r.streak_days,
      weekKey,
      monthKey,
      updatedAt: r.updated_at,
    }));
    entries.sort((a, b) =>
      period === "monthly" ? b.monthlyXp - a.monthlyXp : b.weeklyXp - a.weeklyXp,
    );
    return json({ period, weekKey, monthKey, entries });
  }

  const stored = await kvGetJson<LeaderboardEntry[]>(env, LEADERBOARD_KV_KEY, []);
  const normalized = stored.map((e) => ({
    ...e,
    weeklyXp: e.weekKey === weekKey ? e.weeklyXp : 0,
    monthlyXp: e.monthKey === monthKey ? e.monthlyXp : 0,
    weekKey,
    monthKey,
  }));
  normalized.sort((a, b) =>
    period === "monthly" ? b.monthlyXp - a.monthlyXp : b.weeklyXp - a.weeklyXp,
  );

  return json({ period, weekKey, monthKey, entries: normalized });
}

async function handlePostLeaderboard(request: Request, env: Env): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  if (!isPlainObject(payload)) {
    return json({ error: "Request body must be a JSON object" }, 400);
  }

  const { userId, displayName, weeklyXp, monthlyXp, streakDays } = payload;
  if (!isNonEmptyString(userId) || userId.length > 80) {
    return json({ error: "userId must be a non-empty string (<= 80 chars)" }, 400);
  }
  if (!isNonEmptyString(displayName) || displayName.length > 40) {
    return json({ error: "displayName must be a non-empty string (<= 40 chars)" }, 400);
  }
  if (typeof weeklyXp !== "number" || !Number.isFinite(weeklyXp) || weeklyXp < 0) {
    return json({ error: "weeklyXp must be a non-negative number" }, 400);
  }
  if (typeof monthlyXp !== "number" || !Number.isFinite(monthlyXp) || monthlyXp < 0) {
    return json({ error: "monthlyXp must be a non-negative number" }, 400);
  }
  if (typeof streakDays !== "number" || !Number.isFinite(streakDays) || streakDays < 0) {
    return json({ error: "streakDays must be a non-negative number" }, 400);
  }

  const weekKey = getCurrentWeekKey();
  const monthKey = getCurrentMonthKey();
  const nowIso = new Date().toISOString();
  const updatedEntry: LeaderboardEntry = {
    userId: userId.trim(),
    displayName: displayName.trim(),
    weeklyXp: Math.round(weeklyXp),
    monthlyXp: Math.round(monthlyXp),
    streakDays: Math.round(streakDays),
    weekKey,
    monthKey,
    updatedAt: nowIso,
  };

  if (env.RACO_DB) {
    await env.RACO_DB.prepare(
      `INSERT INTO leaderboard (user_id, display_name, weekly_xp, monthly_xp, streak_days, week_key, month_key, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         display_name = excluded.display_name,
         weekly_xp = excluded.weekly_xp,
         monthly_xp = excluded.monthly_xp,
         streak_days = excluded.streak_days,
         week_key = excluded.week_key,
         month_key = excluded.month_key,
         updated_at = excluded.updated_at`,
    )
      .bind(
        updatedEntry.userId,
        updatedEntry.displayName,
        updatedEntry.weeklyXp,
        updatedEntry.monthlyXp,
        updatedEntry.streakDays,
        updatedEntry.weekKey,
        updatedEntry.monthKey,
        updatedEntry.updatedAt,
      )
      .run();

    const rows = await env.RACO_DB.prepare(
      `SELECT user_id, display_name, weekly_xp, monthly_xp, streak_days, week_key, month_key, updated_at
       FROM leaderboard
       ORDER BY weekly_xp DESC
       LIMIT ?`,
    )
      .bind(MAX_LEADERBOARD_ENTRIES)
      .all<{
        user_id: string;
        display_name: string;
        weekly_xp: number;
        monthly_xp: number;
        streak_days: number;
        week_key: string;
        month_key: string;
        updated_at: string;
      }>();

    const entries: LeaderboardEntry[] = (rows.results ?? []).map((r) => ({
      userId: r.user_id,
      displayName: r.display_name,
      weeklyXp: r.week_key === weekKey ? r.weekly_xp : 0,
      monthlyXp: r.month_key === monthKey ? r.monthly_xp : 0,
      streakDays: r.streak_days,
      weekKey,
      monthKey,
      updatedAt: r.updated_at,
    }));
    return json({ period: "weekly", weekKey, monthKey, entries });
  }

  const stored = await kvGetJson<LeaderboardEntry[]>(env, LEADERBOARD_KV_KEY, []);
  const filtered = stored.filter((e) => e.userId !== updatedEntry.userId);
  const merged = [updatedEntry, ...filtered]
    .sort((a, b) => b.weeklyXp - a.weeklyXp)
    .slice(0, MAX_LEADERBOARD_ENTRIES);

  await kvPutJson(env, LEADERBOARD_KV_KEY, merged);
  return json({ period: "weekly", weekKey, monthKey, entries: merged });
}

async function getCohortState(env: Env): Promise<CohortState> {
  if (env.RACO_DB) {
    const meta = await env.RACO_DB.prepare(
      "SELECT cheers, updated_at FROM cohort_meta WHERE id = 1",
    ).first<{ cheers: number; updated_at: string }>();

    const rows = await env.RACO_DB.prepare(
      `SELECT id, icon, tone, text, created_at
       FROM cohort_activities
       ORDER BY created_at DESC
       LIMIT ?`,
    )
      .bind(MAX_COHORT_ACTIVITIES)
      .all<{
        id: string;
        icon: string;
        tone: "emerald" | "amber" | "coral";
        text: string;
        created_at: string;
      }>();

    return {
      cheers: meta?.cheers ?? 0,
      cheeredBy: [],
      activities: (rows.results ?? []).map((r) => ({
        id: r.id,
        icon: r.icon,
        tone: r.tone,
        text: r.text,
        createdAt: r.created_at,
      })),
      updatedAt: meta?.updated_at ?? new Date().toISOString(),
    };
  }

  return kvGetJson<CohortState>(env, COHORT_KV_KEY, {
    cheers: 0,
    cheeredBy: [],
    activities: [],
    updatedAt: new Date().toISOString(),
  });
}

async function handleGetCohort(env: Env): Promise<Response> {
  const cohort = await getCohortState(env);
  return json({
    cheers: cohort.cheers,
    activities: cohort.activities,
    updatedAt: cohort.updatedAt,
  });
}

async function handleCohortCheer(request: Request, env: Env): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  if (!isPlainObject(payload)) {
    return json({ error: "Request body must be a JSON object" }, 400);
  }
  const { userId, displayName } = payload;
  if (!isNonEmptyString(userId) || userId.length > 80) {
    return json({ error: "userId must be a non-empty string" }, 400);
  }
  if (!isNonEmptyString(displayName) || displayName.length > 40) {
    return json({ error: "displayName must be a non-empty string" }, 400);
  }

  const nowIso = new Date().toISOString();
  const activity: CohortActivity = {
    id: createId("cheer"),
    icon: "🙌",
    tone: "amber",
    text: `${displayName.trim()} sent a streak cheer to the squad.`,
    createdAt: nowIso,
  };

  if (env.RACO_DB) {
    await env.RACO_DB.batch([
      env.RACO_DB.prepare(
        `INSERT INTO cohort_meta (id, cheers, updated_at) VALUES (1, 1, ?)
         ON CONFLICT(id) DO UPDATE SET cheers = cheers + 1, updated_at = excluded.updated_at`,
      ).bind(nowIso),
      env.RACO_DB.prepare(
        `INSERT INTO cohort_activities (id, icon, tone, text, created_at) VALUES (?, ?, ?, ?, ?)`,
      ).bind(activity.id, activity.icon, activity.tone, activity.text, activity.createdAt),
    ]);
    return handleGetCohort(env);
  }

  const cohort = await getCohortState(env);
  const nextCheers = cohort.cheers + 1;
  const cheeredBy = Array.from(new Set([...cohort.cheeredBy, userId.trim()])).slice(-100);
  const next: CohortState = {
    cheers: nextCheers,
    cheeredBy,
    activities: [activity, ...cohort.activities].slice(0, MAX_COHORT_ACTIVITIES),
    updatedAt: nowIso,
  };

  await kvPutJson(env, COHORT_KV_KEY, next);
  return json({
    cheers: next.cheers,
    activities: next.activities,
    updatedAt: next.updatedAt,
  });
}

async function handleCohortActivity(request: Request, env: Env): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  if (!isPlainObject(payload)) {
    return json({ error: "Request body must be a JSON object" }, 400);
  }
  const { icon, tone, text } = payload;
  if (!isNonEmptyString(text) || text.length > 180) {
    return json({ error: "text must be a non-empty string (<= 180 chars)" }, 400);
  }
  const validTone = tone === "emerald" || tone === "amber" || tone === "coral" ? tone : "emerald";
  const safeIcon = isNonEmptyString(icon) && icon.length <= 8 ? icon : "💻";

  const nowIso = new Date().toISOString();
  const activity: CohortActivity = {
    id: createId("act"),
    icon: safeIcon,
    tone: validTone,
    text: text.trim(),
    createdAt: nowIso,
  };

  if (env.RACO_DB) {
    await env.RACO_DB.prepare(
      `INSERT INTO cohort_activities (id, icon, tone, text, created_at) VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(activity.id, activity.icon, activity.tone, activity.text, activity.createdAt)
      .run();
    return handleGetCohort(env);
  }

  const cohort = await getCohortState(env);
  const next: CohortState = {
    cheers: cohort.cheers,
    cheeredBy: cohort.cheeredBy,
    activities: [activity, ...cohort.activities].slice(0, MAX_COHORT_ACTIVITIES),
    updatedAt: nowIso,
  };

  await kvPutJson(env, COHORT_KV_KEY, next);
  return json({
    cheers: next.cheers,
    activities: next.activities,
    updatedAt: next.updatedAt,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const { pathname } = new URL(request.url);

    if (pathname === "/api/health") {
      if (request.method !== "GET") {
        return json({ error: "Method not allowed" }, 405);
      }
      return json({ ok: true });
    }

    const isSocialRoute =
      pathname === "/api/leaderboard" ||
      pathname === "/api/cohort" ||
      pathname === "/api/cohort/cheer" ||
      pathname === "/api/cohort/activity";

    if (isSocialRoute) {
      if (env.MOCK_SARVAM !== "true") {
        if (!env.API_SHARED_SECRET) {
          return json({ error: "Server missing API_SHARED_SECRET" }, 500);
        }
        const provided = request.headers.get("X-Raco-Secret") ?? "";
        if (!provided || !secretsEqual(provided, env.API_SHARED_SECRET)) {
          return json({ error: "Unauthorized" }, 401);
        }
        if (isRateLimited(request, pathname)) {
          return json({ error: "Rate limit exceeded" }, 429);
        }
      }

      if (pathname === "/api/leaderboard") {
        if (request.method === "GET") return handleGetLeaderboard(request, env);
        if (request.method === "POST") return handlePostLeaderboard(request, env);
        return json({ error: "Method not allowed" }, 405);
      }
      if (pathname === "/api/cohort") {
        if (request.method === "GET") return handleGetCohort(env);
        return json({ error: "Method not allowed" }, 405);
      }
      if (pathname === "/api/cohort/cheer") {
        if (request.method === "POST") return handleCohortCheer(request, env);
        return json({ error: "Method not allowed" }, 405);
      }
      if (pathname === "/api/cohort/activity") {
        if (request.method === "POST") return handleCohortActivity(request, env);
        return json({ error: "Method not allowed" }, 405);
      }
    }

    const isKnownRoute =
      pathname === "/api/grade" ||
      pathname === "/api/hint" ||
      pathname === "/api/transcribe" ||
      pathname === "/api/speak";

    if (!isKnownRoute) {
      return json({ error: "Not found" }, 404);
    }

    if (request.method !== "POST") {
      return json({ error: "Method not allowed" }, 405);
    }

    if (env.KILL_SWITCH === "true") {
      return json({ error: "Service temporarily paused to protect credits" }, 503);
    }

    if (env.MOCK_SARVAM !== "true") {
      if (!env.API_SHARED_SECRET) {
        return json({ error: "Server missing API_SHARED_SECRET" }, 500);
      }
      const provided = request.headers.get("X-Raco-Secret") ?? "";
      if (!provided || !secretsEqual(provided, env.API_SHARED_SECRET)) {
        return json({ error: "Unauthorized" }, 401);
      }
      if (isRateLimited(request, pathname)) {
        return json({ error: "Rate limit exceeded" }, 429);
      }
      if (!env.SARVAM_API_KEY) {
        return json({ error: "Server missing SARVAM_API_KEY" }, 500);
      }
    }

    if (pathname === "/api/grade") return handleGrade(request, env);
    if (pathname === "/api/hint") return handleHint(request, env);
    if (pathname === "/api/speak") return handleSpeak(request, env);
    return handleTranscribe(request, env);
  },
} satisfies ExportedHandler<Env>;
