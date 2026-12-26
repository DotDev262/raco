# Raco Backend

Stateless Cloudflare Worker (TypeScript) proxying Sarvam AI APIs for the Raco Android app.

## Setup

```bash
cd backend
npm install
cp .dev.vars.example .dev.vars
```

Set `SARVAM_API_KEY` in `backend/.dev.vars` (gitignored). Never commit real keys.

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

## Endpoints

All endpoints accept `POST` only (plus `OPTIONS` for CORS) and return minimal JSON.

### `POST /api/grade`

Forwards to Sarvam Prism (`sarvam-prism`) via `POST https://api.sarvam.ai/v2/systemone` for calibrated probability grading (zero output tokens billed).

**Request:**

```json
{
  "hintSeed": "Time complexity of binary search on a sorted array",
  "answer": "O(log n)",
  "prismOptions": {
    "correct": "States O(log n) logarithmic time complexity",
    "partial": "Mentions halving or logs but misses exact notation",
    "wrong": "States O(n), O(1), O(n^2), or unrelated answer"
  }
}
```

- `answer` max length: `240` characters.
- `prismOptions`: `2`–`255` non-empty label descriptions.

**Response:**

```json
{
  "choice": "correct",
  "probabilities": {
    "correct": 0.94,
    "partial": 0.04,
    "wrong": 0.02
  }
}
```

### `POST /api/hint`

Forwards to `sarvam-105b-conversations` via `POST https://api.sarvam.ai/v2/chat/completions`.

- Static system prompt is kept at `messages[0]` for prefix caching.
- Reasoning is off (native to `sarvam-105b-conversations`).
- Output capped at `max_tokens: 140`.

**Request:**

```json
{
  "lessonId": "bs-01",
  "language": "hinglish",
  "hintSeed": "Time complexity of binary search on a sorted array",
  "userAttempt": "O(n) kyuki loop chalta hai"
}
```

- `language`: `"en" | "hi" | "ta" | "hinglish" | "tanglish"`.
- `userAttempt` max length: `500` characters.

**Response:**

```json
{
  "hint": "Har step me array half ho raha hai — socho kitni baar divide hoga!"
}
```

### `POST /api/transcribe`

Forwards `multipart/form-data` audio to `saaras:v4` via `POST https://api.sarvam.ai/speech-to-text` with `mode="codemix"`.

- Field name: `file` (non-empty).
- Max file size: `2 MB`.

**Response:**

```json
{
  "transcript": "..."
}
```

## Smoke Tests

```bash
# 1. Grade
curl -X POST http://127.0.0.1:8788/api/grade \
  -H "Content-Type: application/json" \
  -d '{
    "hintSeed": "Time complexity of binary search on a sorted array",
    "answer": "O(log n)",
    "prismOptions": {
      "correct": "States O(log n) logarithmic time complexity",
      "partial": "Mentions halving or logs but misses exact notation",
      "wrong": "States O(n), O(1), O(n^2), or unrelated answer"
    }
  }'

# 2. Hint
curl -X POST http://127.0.0.1:8788/api/hint \
  -H "Content-Type: application/json" \
  -d '{
    "lessonId": "bs-01",
    "language": "hinglish",
    "hintSeed": "Time complexity of binary search on a sorted array",
    "userAttempt": "O(n) kyuki loop chalta hai"
  }'

# 3. Transcribe
curl -X POST http://127.0.0.1:8788/api/transcribe \
  -F "file=@sample.wav"
```

## Error Codes

| Status | Meaning |
| --- | --- |
| `400` | Invalid JSON, missing/invalid fields, or `answer` > 240 chars |
| `404` | Unknown route |
| `405` | Non-`POST` method |
| `413` | Audio upload exceeds 2 MB |
| `500` | Missing `SARVAM_API_KEY` |
| `502` | Upstream API error or invalid response |
| `504` | Upstream timeout (`AbortSignal.timeout`: 10s grade, 15s hint, 20s transcribe) |
