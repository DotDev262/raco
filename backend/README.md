# Raco Backend

Stateless Cloudflare Worker (TypeScript) proxying Sarvam AI APIs for the Raco app.

## Setup

```bash
cd backend
npm install
cp .dev.vars.example .dev.vars
```

Environment variables (`backend/.dev.vars`, gitignored — never commit real keys):

| Variable | Purpose |
| --- | --- |
| `SARVAM_API_KEY` | Sarvam AI subscription key (required when `MOCK_SARVAM` is not `"true"`) |
| `API_SHARED_SECRET` | Optional shared secret required via `X-Raco-Secret` header on all `POST` routes (bypassed when `MOCK_SARVAM=true`) |
| `MOCK_SARVAM` | Set `"true"` for zero-credit deterministic local responses |
| `KILL_SWITCH` | Set `"true"` to pause all `POST` routes with `503` (keeps `/api/health` at `200`) |

## Run Locally (LAN)

```bash
cd backend
npx wrangler dev --ip 0.0.0.0 --port 8788
```

- Local machine: `http://127.0.0.1:8788`
- Android emulator: `http://10.0.2.2:8788`
- Physical phone on same Wi-Fi: `http://<your-lan-ip>:8788`

> Port `8788` is used instead of Wrangler's default `8787` because another local proxy already binds `8787`.

## Typecheck & Deploy

```bash
npm run typecheck
npm run deploy
```

## Rate Limits

Best-effort per-isolate hourly limits (keyed by `CF-Connecting-IP` + route; bypassed when `MOCK_SARVAM=true`):

| Route | Limit / hour |
| --- | --- |
| `POST /api/grade` | `30` |
| `POST /api/hint` | `15` |
| `POST /api/transcribe` | `10` |
| `POST /api/speak` | `20` |

## Endpoints

### `GET /api/health`

Returns `{ "ok": true }`. Exempt from `KILL_SWITCH`, rate limiting, and `API_SHARED_SECRET`.

### `POST /api/grade`

Forwards to Sarvam Prism (`sarvam-prism`) via `POST https://api.sarvam.ai/v2/systemone`.

- `hintSeed`: non-empty string, max `400` chars.
- `answer`: non-empty string, max `240` chars.
- `prismOptions`: `2`–`10` entries, each value non-empty string, max `240` chars.

**Response:**

```json
{
  "understanding": "got_it",
  "needsVisualReview": false,
  "nextDifficulty": 2,
  "choice": "got_it",
  "probabilities": {
    "got_it": 0.85,
    "partial": 0.15
  }
}
```

### `POST /api/hint`

Forwards to `sarvam-105b-conversations` via `POST https://api.sarvam.ai/v2/chat/completions`.

- Static system prompt is kept at `messages[0]` for prefix caching.
- Output capped at `max_tokens: 120`.
- `lessonId`: non-empty string.
- `language`: `"en" | "hi" | "ta" | "hinglish" | "tanglish"`.
- `mode`: `"hint" | "analogy"` (defaults to `"hint"`).
- `hintSeed`: non-empty string, max `400` chars.
- `userAttempt`: string, max `240` chars.

**Response:**

```json
{
  "hint": "Har step me array half ho raha hai — socho kitni baar divide hoga!"
}
```

### `POST /api/transcribe`

Forwards `multipart/form-data` audio to `saaras:v4` via `POST https://api.sarvam.ai/speech-to-text` with `mode="codemix"`.

- Field name: `file` (non-empty).
- Max file size: `1 MB` (plus `64 KB` multipart overhead check on `Content-Length`).

**Response:**

```json
{
  "transcript": "..."
}
```

### `POST /api/speak`

Forwards to `bulbul:v4-flash` via `POST https://api.sarvam.ai/text-to-speech`.

- `text`: non-empty string, max `240` chars.
- `language`: `"en" | "hi" | "ta" | "hinglish" | "tanglish"`.

**Response:**

```json
{
  "audioBase64": "...",
  "mimeType": "audio/wav"
}
```

## Error Codes

| Status | Meaning |
| --- | --- |
| `400` | Invalid JSON, missing/invalid fields, or field length/count exceeded |
| `401` | Missing or invalid `X-Raco-Secret` header (when `API_SHARED_SECRET` is set and `MOCK_SARVAM` is not `"true"`) |
| `404` | Unknown route |
| `405` | Unsupported HTTP method |
| `413` | Audio upload exceeds `1 MB` |
| `429` | Per-isolate hourly rate limit exceeded |
| `500` | Missing `SARVAM_API_KEY` |
| `502` | Upstream API error or invalid/incomplete response |
| `503` | `KILL_SWITCH` enabled |
| `504` | Upstream timeout (`AbortSignal.timeout`: 10s grade, 15s hint/speak, 20s transcribe) |
