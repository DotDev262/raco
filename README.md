# Raco

A friendly, gamified CS & developer-tooling Android app (**Python/DSA + MIT Missing Semester**) featuring frame-based visualizations, voice-in/voice-out tutoring, and adaptive concept routing powered by **4 Sarvam AI models**.

## Why Raco?

- **Short mobile sessions instead of heavy web IDEs:** Replaces dry English-only MCQs with focused drills featuring hearts, streaks, streak freezes, combo multipliers, boss nodes, and adaptive Heart Recovery drills.
- **Algorithms + real developer workflows:** Covers both **Python & DSA** (e.g. arrays, single-pass invariants, `max_profit`) and **MIT's Missing Semester** (shell pipelines, Git internals, Vim modal editing, debugging/profiling).
- **Show, don't just tell:** Four reusable JSON-driven visualizers (`array_strip`, `pipe_flow`, `commit_graph`, `state_machine`) walk learners frame-by-frame through concepts that are hard to grasp from prose alone.

## 4-Model Sarvam AI Architecture

| Role | Model | Route | Purpose |
| --- | --- | --- | --- |
| **Brain / Adaptive Routing** | `sarvam-prism` | `POST /api/grade` | Single-pass multi-question grading (`understanding`, `needsVisualReview`, `nextDifficulty`) with zero output tokens billed. |
| **Tutor & Analogies** | `sarvam-105b-conversations` | `POST /api/hint` | Prefix-cached 1–2 line hints and on-demand analogies (`mode: "hint" \| "analogy"`) in `en`, `hi`, `ta`, `hinglish`, `tanglish`. |
| **Voice In** | `saaras:v4` | `POST /api/transcribe` | Short code-mixed spoken explanation transcription (`mode="codemix"`). |
| **Voice Out** | `bulbul:v4-flash` | `POST /api/speak` | Native-sounding TTS WAV playback cached on-device (`expo-audio` + `expo-file-system`). |

## Cost & Reliability Guardrails (`backend/`)

- **Isolated API key:** Stateless Cloudflare Worker keeps `SARVAM_API_KEY` off the client device.
- **Zero-credit & emergency switches:** `MOCK_SARVAM=true` returns deterministic mock responses for local dev; `KILL_SWITCH=true` pauses all 4 POST routes with `503` while keeping `GET /api/health` at `200`.
- **Strict input/output caps:** `<= 240` chars on text fields, `<= 1 MB` audio uploads (paired with a 12-second recording cap on device), `max_tokens: 120`, and reasoning disabled on `sarvam-105b-conversations`.
- **Bounded failure handling:** Zero retry loops, single `AbortSignal.timeout(...)` per outbound call (`504`/`502` on timeout/upstream failure), and per-IP hourly rate limits (`30` grade, `15` hint, `10` transcribe, `20` speak → `429`).

## Project Structure

```text
Raco/
├── backend/
│   ├── src/index.ts            # Cloudflare Worker proxy for all 4 Sarvam routes
│   ├── .dev.vars.example       # Local env template (SARVAM_API_KEY, MOCK_SARVAM, KILL_SWITCH)
│   └── tsconfig.json           # Separate Worker TypeScript config
└── src/
    ├── types/lesson.ts         # Drill, Visualization union, ConceptMastery, and API types
    ├── data/unit1.json         # Starter unit (Arrays & Single-Pass + Missing Semester drills)
    ├── services/lessonEngine.ts # Pure routing, XP/combo, hearts, streak, and weakQueue logic
    ├── services/sarvamClient.ts # Typed client with normalized caching and zero retries
    ├── store/useRacoStore.ts   # Zustand + AsyncStorage persisted store & bounded apiCache
    └── hooks/useRacoAudio.ts   # expo-audio + expo-file-system recording (12s cap) & WAV cache
```

## Tech Stack

- **Mobile:** Expo SDK 58, React Native, TypeScript, Zustand, AsyncStorage, `expo-audio`, `expo-file-system`
- **Backend:** Cloudflare Workers (TypeScript, Wrangler)
- **AI:** Sarvam AI (`sarvam-prism`, `sarvam-105b-conversations`, `saaras:v4`, `bulbul:v4-flash`)

## Local Setup & Verification

### Backend (`backend/`)

```bash
cd backend
npm install
cp .dev.vars.example .dev.vars
# Set MOCK_SARVAM=true in .dev.vars for zero-credit local dev,
# or add your SARVAM_API_KEY with MOCK_SARVAM=false for live calls.
npm run dev
```

Verify separately:

```bash
npm --prefix backend run typecheck
curl http://127.0.0.1:8788/api/health
```

### Mobile (repo root)

```bash
npm install
npx expo start
```

- Android emulator connects to `http://10.0.2.2:8788` by default (`backend/package.json` runs Wrangler on port `8788`).
- For a physical device, set `EXPO_PUBLIC_BACKEND_URL=http://<YOUR_LAN_IP>:8788` before starting Expo.

Check types and lint:

```bash
npx tsc --noEmit
npx @expo/agent-cli lint
```

## Current Status

- **Backend proxy (`backend/`):** Implemented and verified — `13/13` zero-credit checks passed (`KILL_SWITCH`, `MOCK_SARVAM`, validation, rate limiting); live `POST /api/grade`, `POST /api/hint`, `POST /api/transcribe`, and `POST /api/speak` (`bulbul:v4-flash`) verified.
- **Android data layer & audio hook (`src/`):** Implemented — `npx tsc --noEmit` and `npx @expo/agent-cli lint` pass with zero errors.
- **In progress:** UI screens (`VisualizerCard`, `PathScreen`, `LessonScreen`) and demo video.

## License

MIT — see [LICENSE](./LICENSE).
