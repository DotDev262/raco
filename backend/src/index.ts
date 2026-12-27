export interface Env {
  SARVAM_API_KEY: string;
  MOCK_SARVAM?: string;
  KILL_SWITCH?: string;
}

const SARVAM_BASE = "https://api.sarvam.ai";
const MAX_ANSWER_LENGTH = 240;
const MAX_ATTEMPT_LENGTH = 240;
const MAX_AUDIO_BYTES = 1 * 1024 * 1024; // 1 MB (~10-15s compressed audio)
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const RATE_LIMITS: Record<string, number> = {
  "/api/grade": 30,
  "/api/hint": 15,
  "/api/transcribe": 10,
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

const GRADE_TIMEOUT_MS = 10_000;
const HINT_TIMEOUT_MS = 15_000;
const TRANSCRIBE_TIMEOUT_MS = 20_000;

const ALLOWED_LANGUAGES = new Set(["en", "hi", "ta", "hinglish", "tanglish"]);

// Static system prompt kept at index 0 of messages for prefix caching.
const HINT_SYSTEM_PROMPT =
  "You are Raco, a concise DSA & Python tutor. Give one short, encouraging hint that nudges the learner toward the answer without revealing the full solution or code. Reply in the requested language style (en, hi, ta, hinglish, or tanglish). Keep output under 2 sentences.";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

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
  if (entries.length < 2 || entries.length > 255) {
    return json({ error: "prismOptions must contain between 2 and 255 entries" }, 400);
  }
  for (const [, desc] of entries) {
    if (!isNonEmptyString(desc)) {
      return json({ error: "All prismOptions values must be non-empty strings" }, 400);
    }
  }

  if (env.MOCK_SARVAM === "true") {
    const labels = entries.map(([label]) => label);
    const probabilities: Record<string, number> = {};
    const rest = labels.length > 1 ? Number((0.15 / (labels.length - 1)).toFixed(4)) : 0;
    for (let i = 0; i < labels.length; i++) {
      probabilities[labels[i]] = i === 0 ? 0.85 : rest;
    }
    return json({ choice: labels[0], probabilities });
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
        },
        questions: {
          grade: {
            type: "choice",
            instructions: "Classify the learner's answer using the rubric criteria.",
            criteria: prismOptions,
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

  let data: {
    answers?: {
      grade?: {
        choice?: string;
        probabilities?: Record<string, number>;
      };
    };
  };
  try {
    data = await upstream.json();
  } catch {
    return json({ error: "Invalid upstream response" }, 502);
  }

  const grade = data.answers?.grade;
  if (!grade || !isPlainObject(grade.probabilities)) {
    return json({ error: "Missing probabilities in upstream response" }, 502);
  }

  return json({
    choice: grade.choice ?? null,
    probabilities: grade.probabilities,
  });
}

async function handleHint(request: Request, env: Env): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  if (!isPlainObject(payload)) {
    return json({ error: "Request body must be a JSON object" }, 400);
  }

  const { lessonId, language, hintSeed, userAttempt } = payload;

  if (!isNonEmptyString(lessonId)) {
    return json({ error: "lessonId must be a non-empty string" }, 400);
  }
  if (typeof language !== "string" || !ALLOWED_LANGUAGES.has(language)) {
    return json({ error: "language must be one of: en, hi, ta, hinglish, tanglish" }, 400);
  }
  if (!isNonEmptyString(hintSeed)) {
    return json({ error: "hintSeed must be a non-empty string" }, 400);
  }
  if (typeof userAttempt !== "string") {
    return json({ error: "userAttempt must be a string" }, 400);
  }
  if (userAttempt.length > MAX_ATTEMPT_LENGTH) {
    return json({ error: `userAttempt exceeds ${MAX_ATTEMPT_LENGTH} characters` }, 400);
  }

  if (env.MOCK_SARVAM === "true") {
    return json({ hint: MOCK_HINTS[language] ?? MOCK_HINTS.en });
  }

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
          { role: "system", content: HINT_SYSTEM_PROMPT },
          {
            role: "user",
            content: `lesson: ${lessonId}\nlanguage: ${language}\nseed: ${hintSeed}\nattempt: ${userAttempt || "(empty)"}`,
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

  let data: {
    choices?: Array<{ message?: { content?: string } }>;
  };
  try {
    data = await upstream.json();
  } catch {
    return json({ error: "Invalid upstream response" }, 502);
  }

  const hint = data.choices?.[0]?.message?.content?.trim();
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

    const isKnownRoute =
      pathname === "/api/grade" || pathname === "/api/hint" || pathname === "/api/transcribe";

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
      if (isRateLimited(request, pathname)) {
        return json({ error: "Rate limit exceeded" }, 429);
      }
      if (!env.SARVAM_API_KEY) {
        return json({ error: "Server missing SARVAM_API_KEY" }, 500);
      }
    }

    if (pathname === "/api/grade") return handleGrade(request, env);
    if (pathname === "/api/hint") return handleHint(request, env);
    return handleTranscribe(request, env);
  },
} satisfies ExportedHandler<Env>;
