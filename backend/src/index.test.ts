import { beforeEach, describe, expect, it, vi } from "vitest";
import worker, { extractHintContent, parseHintPayload, type Env } from "./index";

const MOCK_ENV: Env = {
  SARVAM_API_KEY: "test-key",
  MOCK_SARVAM: "true",
  KILL_SWITCH: "false",
};

const LIVE_SECRET = "test-shared-secret";

const LIVE_ENV: Env = {
  SARVAM_API_KEY: "test-key",
  API_SHARED_SECRET: LIVE_SECRET,
  MOCK_SARVAM: "false",
  KILL_SWITCH: "false",
};

const KILL_ENV: Env = {
  SARVAM_API_KEY: "test-key",
  API_SHARED_SECRET: LIVE_SECRET,
  MOCK_SARVAM: "false",
  KILL_SWITCH: "true",
};

function makeJsonReq(path: string, body: unknown, ip = "203.0.113.10"): Request {
  return new Request(`http://127.0.0.1:8788${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "CF-Connecting-IP": ip,
      "X-Raco-Secret": LIVE_SECRET,
    },
    body: JSON.stringify(body),
  });
}

describe("backend worker", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("KILL_SWITCH returns 503 on all 4 POST routes while /api/health stays 200", async () => {
    const health = await worker.fetch(new Request("http://127.0.0.1:8788/api/health"), KILL_ENV);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true });

    for (const path of ["/api/grade", "/api/hint", "/api/transcribe", "/api/speak"]) {
      const res = await worker.fetch(makeJsonReq(path, {}), KILL_ENV);
      expect(res.status).toBe(503);
    }
  });

  it("MOCK_SARVAM returns deterministic payloads without calling fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const g = await worker.fetch(
      makeJsonReq("/api/grade", {
        hintSeed: "Use hash map",
        answer: "Store seen values in a dict",
        prismOptions: { got_it: "uses dict", partial: "some idea" },
      }),
      MOCK_ENV,
    );
    expect(g.status).toBe(200);
    const gJson = (await g.json()) as { understanding: string };
    expect(gJson.understanding).toBe("got_it");

    const h = await worker.fetch(
      makeJsonReq("/api/hint", {
        lessonId: "u1",
        language: "hinglish",
        hintSeed: "Use hash map",
        userAttempt: "nested loop",
        mode: "analogy",
      }),
      MOCK_ENV,
    );
    expect(h.status).toBe(200);

    const s = await worker.fetch(
      makeJsonReq("/api/speak", { text: "Nice work", language: "en" }),
      MOCK_ENV,
    );
    expect(s.status).toBe(200);
    const sJson = (await s.json()) as { mocked: boolean };
    expect(sJson.mocked).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("enforces hintSeed <= 400 and prismOptions <= 10 entries / <= 240 chars each", async () => {
    const longSeed = await worker.fetch(
      makeJsonReq("/api/grade", {
        hintSeed: "s".repeat(401),
        answer: "ok",
        prismOptions: { got_it: "a", partial: "b" },
      }),
      MOCK_ENV,
    );
    expect(longSeed.status).toBe(400);

    const longHintSeed = await worker.fetch(
      makeJsonReq("/api/hint", {
        lessonId: "u1",
        language: "en",
        hintSeed: "s".repeat(401),
        userAttempt: "a",
      }),
      MOCK_ENV,
    );
    expect(longHintSeed.status).toBe(400);

    const tooManyOptions = Object.fromEntries(
      Array.from({ length: 11 }, (_, i) => [`opt_${i}`, `desc ${i}`]),
    );
    const manyRes = await worker.fetch(
      makeJsonReq("/api/grade", {
        hintSeed: "seed",
        answer: "ok",
        prismOptions: tooManyOptions,
      }),
      MOCK_ENV,
    );
    expect(manyRes.status).toBe(400);

    const longValRes = await worker.fetch(
      makeJsonReq("/api/grade", {
        hintSeed: "seed",
        answer: "ok",
        prismOptions: { got_it: "v".repeat(241), partial: "ok" },
      }),
      MOCK_ENV,
    );
    expect(longValRes.status).toBe(400);
  });

  it("returns 413 for oversized audio uploads and 429 after /api/speak hourly cap", async () => {
    const form = new FormData();
    form.append("file", new File([new Uint8Array(1 * 1024 * 1024 + 10)], "big.wav", { type: "audio/wav" }));
    const bigRes = await worker.fetch(
      new Request("http://127.0.0.1:8788/api/transcribe", {
        method: "POST",
        headers: { "CF-Connecting-IP": "203.0.113.55" },
        body: form,
      }),
      MOCK_ENV,
    );
    expect(bigRes.status).toBe(413);

    // 20 invalid requests burn 0 credits and hit 429 on request 21.
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) {
      const r = await worker.fetch(makeJsonReq("/api/speak", {}, "198.51.100.77"), LIVE_ENV);
      statuses.push(r.status);
    }
    expect(statuses.slice(0, 20).every((s) => s === 400)).toBe(true);
    expect(statuses[20]).toBe(429);
  });

  it("handleGrade covers live 200, missing probabilities, invalid JSON, 502, and 504 timeout", async () => {
    const validBody = {
      hintSeed: "Use hash map",
      answer: "Track seen items in a dict.",
      prismOptions: { got_it: "uses dict", partial: "partial" },
    };

    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    // Live 200 success
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          answers: {
            understanding: { choice: "got_it", probabilities: { got_it: 0.9, partial: 0.1 } },
            needs_visual_review: { noul: 0.8 },
            next_difficulty: { score: 2 },
          },
        }),
        { status: 200 },
      ),
    );
    const okRes = await worker.fetch(makeJsonReq("/api/grade", validBody, "198.51.100.1"), LIVE_ENV);
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({
      understanding: "got_it",
      needsVisualReview: true,
      nextDifficulty: 2,
      choice: "got_it",
      probabilities: { got_it: 0.9, partial: 0.1 },
    });

    // Missing probabilities -> 502
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ answers: {} }), { status: 200 }));
    const missingRes = await worker.fetch(makeJsonReq("/api/grade", validBody, "198.51.100.2"), LIVE_ENV);
    expect(missingRes.status).toBe(502);

    // Invalid JSON -> 502
    fetchMock.mockResolvedValueOnce(new Response("not-json", { status: 200 }));
    const badJsonRes = await worker.fetch(makeJsonReq("/api/grade", validBody, "198.51.100.3"), LIVE_ENV);
    expect(badJsonRes.status).toBe(502);

    // Upstream non-OK -> 502
    fetchMock.mockResolvedValueOnce(new Response("err", { status: 500 }));
    const upstreamErr = await worker.fetch(makeJsonReq("/api/grade", validBody, "198.51.100.4"), LIVE_ENV);
    expect(upstreamErr.status).toBe(502);

    // TimeoutError -> 504
    const timeoutErr = Object.assign(new Error("timed out"), { name: "TimeoutError" });
    fetchMock.mockRejectedValueOnce(timeoutErr);
    const timeoutRes = await worker.fetch(makeJsonReq("/api/grade", validBody, "198.51.100.5"), LIVE_ENV);
    expect(timeoutRes.status).toBe(504);

    // Generic fetch rejection -> 502
    fetchMock.mockRejectedValueOnce(new Error("network down"));
    const netErrRes = await worker.fetch(makeJsonReq("/api/grade", validBody, "198.51.100.6"), LIVE_ENV);
    expect(netErrRes.status).toBe(502);
  });

  it("handleHint covers live hint/analogy 200, empty content 502, and TimeoutError 504", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const basePayload = {
      lessonId: "u1",
      language: "hinglish",
      hintSeed: "Use hash map",
      userAttempt: "nested loop",
    };

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ choices: [{ message: { content: "Ek map use karo." } }] }), { status: 200 }),
    );
    const hintRes = await worker.fetch(makeJsonReq("/api/hint", basePayload, "198.51.100.11"), LIVE_ENV);
    expect(hintRes.status).toBe(200);
    expect(await hintRes.json()).toEqual({ hint: "Ek map use karo." });

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ choices: [{ message: { content: "Coat check jaisa hai." } }] }), { status: 200 }),
    );
    const analogyRes = await worker.fetch(
      makeJsonReq("/api/hint", { ...basePayload, mode: "analogy" }, "198.51.100.12"),
      LIVE_ENV,
    );
    expect(analogyRes.status).toBe(200);
    expect(await analogyRes.json()).toEqual({ hint: "Coat check jaisa hai." });

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ choices: [{ message: { content: "   " } }] }), { status: 200 }),
    );
    const emptyRes = await worker.fetch(makeJsonReq("/api/hint", basePayload, "198.51.100.13"), LIVE_ENV);
    expect(emptyRes.status).toBe(502);

    const timeoutErr = Object.assign(new Error("timeout"), { name: "TimeoutError" });
    fetchMock.mockRejectedValueOnce(timeoutErr);
    const timeoutRes = await worker.fetch(makeJsonReq("/api/hint", basePayload, "198.51.100.14"), LIVE_ENV);
    expect(timeoutRes.status).toBe(504);

    // Upstream non-OK (500/502) -> 502
    fetchMock.mockResolvedValueOnce(new Response("server err", { status: 500 }));
    const err500 = await worker.fetch(makeJsonReq("/api/hint", basePayload, "198.51.100.15"), LIVE_ENV);
    expect(err500.status).toBe(502);

    // Invalid upstream JSON -> 502
    fetchMock.mockResolvedValueOnce(new Response("not-json", { status: 200 }));
    const badJson = await worker.fetch(makeJsonReq("/api/hint", basePayload, "198.51.100.16"), LIVE_ENV);
    expect(badJson.status).toBe(502);
  });

  it("parseHintPayload and extractHintContent validate inputs and handle malformed payloads", async () => {
    expect(parseHintPayload(null).ok).toBe(false);
    expect(parseHintPayload({ lessonId: "", language: "en", hintSeed: "s", userAttempt: "" }).ok).toBe(false);
    expect(parseHintPayload({ lessonId: "u1", language: "fr", hintSeed: "s", userAttempt: "" }).ok).toBe(false);
    expect(parseHintPayload({ lessonId: "u1", language: "en", mode: "other", hintSeed: "s", userAttempt: "" }).ok).toBe(false);
    expect(parseHintPayload({ lessonId: "u1", language: "en", hintSeed: "", userAttempt: "" }).ok).toBe(false);
    expect(parseHintPayload({ lessonId: "u1", language: "en", hintSeed: "s".repeat(401), userAttempt: "" }).ok).toBe(false);
    expect(parseHintPayload({ lessonId: "u1", language: "en", hintSeed: "s", userAttempt: 123 }).ok).toBe(false);
    expect(parseHintPayload({ lessonId: "u1", language: "en", hintSeed: "s", userAttempt: "a".repeat(241) }).ok).toBe(false);

    const valid = parseHintPayload({ lessonId: "u1", language: "hinglish", hintSeed: "seed", userAttempt: "try" });
    expect(valid.ok).toBe(true);

    // Invalid /api/hint body -> 400
    const badReq = await worker.fetch(
      makeJsonReq("/api/hint", { lessonId: "u1", language: "en", hintSeed: "s", userAttempt: "a".repeat(241) }, "198.51.100.17"),
      MOCK_ENV,
    );
    expect(badReq.status).toBe(400);

    // Malformed upstream hint content
    expect(extractHintContent(null)).toBeNull();
    expect(extractHintContent({ choices: [] })).toBeNull();
    expect(extractHintContent({ choices: [{ message: {} }] })).toBeNull();
    expect(extractHintContent({ choices: [{ message: { content: "   " } }] })).toBeNull();
    expect(extractHintContent({ choices: [{ message: { content: "  Try a map  " } }] })).toBe("Try a map");
  });

  it("handleTranscribe covers missing multipart/file 400, live 200, and 502/504", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    // Non-multipart -> 400
    const nonMp = await worker.fetch(makeJsonReq("/api/transcribe", {}, "198.51.100.21"), LIVE_ENV);
    expect(nonMp.status).toBe(400);

    // Missing file -> 400
    const emptyForm = new FormData();
    emptyForm.append("note", "no file");
    const noFile = await worker.fetch(
      new Request("http://127.0.0.1:8788/api/transcribe", {
        method: "POST",
        headers: { "CF-Connecting-IP": "198.51.100.22", "X-Raco-Secret": LIVE_SECRET },
        body: emptyForm,
      }),
      LIVE_ENV,
    );
    expect(noFile.status).toBe(400);

    const makeAudioReq = (ip: string) => {
      const f = new FormData();
      f.append("file", new File([new Uint8Array([1, 2, 3, 4])], "clip.wav", { type: "audio/wav" }));
      return new Request("http://127.0.0.1:8788/api/transcribe", {
        method: "POST",
        headers: { "CF-Connecting-IP": ip, "X-Raco-Secret": LIVE_SECRET },
        body: f,
      });
    };

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ transcript: "main map use karunga" }), { status: 200 }));
    const okRes = await worker.fetch(makeAudioReq("198.51.100.23"), LIVE_ENV);
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ transcript: "main map use karunga" });

    fetchMock.mockResolvedValueOnce(new Response("bad", { status: 500 }));
    const errRes = await worker.fetch(makeAudioReq("198.51.100.24"), LIVE_ENV);
    expect(errRes.status).toBe(502);

    const timeoutErr = Object.assign(new Error("timeout"), { name: "AbortError" });
    fetchMock.mockRejectedValueOnce(timeoutErr);
    const timeoutRes = await worker.fetch(makeAudioReq("198.51.100.25"), LIVE_ENV);
    expect(timeoutRes.status).toBe(504);
  });

  it("handleSpeak covers validation 400, live 200, missing audio 502, and TimeoutError 504", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const tooLong = await worker.fetch(
      makeJsonReq("/api/speak", { text: "a".repeat(241), language: "en" }, "198.51.100.31"),
      LIVE_ENV,
    );
    expect(tooLong.status).toBe(400);

    const badLang = await worker.fetch(
      makeJsonReq("/api/speak", { text: "hello", language: "jp" }, "198.51.100.32"),
      LIVE_ENV,
    );
    expect(badLang.status).toBe(400);

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ audios: ["BASE64WAV"] }), { status: 200 }));
    const okRes = await worker.fetch(
      makeJsonReq("/api/speak", { text: "Great job!", language: "en" }, "198.51.100.33"),
      LIVE_ENV,
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ audioBase64: "BASE64WAV", mimeType: "audio/wav" });

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ audios: [] }), { status: 200 }));
    const missingAudio = await worker.fetch(
      makeJsonReq("/api/speak", { text: "Great job!", language: "en" }, "198.51.100.34"),
      LIVE_ENV,
    );
    expect(missingAudio.status).toBe(502);

    const timeoutErr = Object.assign(new Error("timeout"), { name: "TimeoutError" });
    fetchMock.mockRejectedValueOnce(timeoutErr);
    const timeoutRes = await worker.fetch(
      makeJsonReq("/api/speak", { text: "Great job!", language: "en" }, "198.51.100.35"),
      LIVE_ENV,
    );
    expect(timeoutRes.status).toBe(504);
  });

  it("enforces X-Raco-Secret when API_SHARED_SECRET is set (bypassed in MOCK_SARVAM mode)", async () => {
    const secretEnv: Env = {
      SARVAM_API_KEY: "test-key",
      API_SHARED_SECRET: "top-secret-token",
      MOCK_SARVAM: "false",
      KILL_SWITCH: "false",
    };

    const missing = await worker.fetch(
      makeJsonReq("/api/speak", { text: "hi", language: "en" }, "198.51.100.40"),
      secretEnv,
    );
    expect(missing.status).toBe(401);

    const wrong = await worker.fetch(
      new Request("http://127.0.0.1:8788/api/speak", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "CF-Connecting-IP": "198.51.100.40",
          "X-Raco-Secret": "nope",
        },
        body: JSON.stringify({ text: "hi", language: "en" }),
      }),
      secretEnv,
    );
    expect(wrong.status).toBe(401);

    const bypassed = await worker.fetch(
      makeJsonReq("/api/speak", { text: "hi", language: "en" }, "198.51.100.40"),
      { ...secretEnv, MOCK_SARVAM: "true" },
    );
    expect(bypassed.status).toBe(200);

    // Fails closed with 500 when API_SHARED_SECRET is unset in live mode.
    const unconfigured = await worker.fetch(
      makeJsonReq("/api/speak", { text: "hi", language: "en" }, "198.51.100.41"),
      { SARVAM_API_KEY: "test-key", MOCK_SARVAM: "false" },
    );
    expect(unconfigured.status).toBe(500);
  });

  it("supports leaderboard upsert/sort and cohort cheer/activity endpoints", async () => {
    const p1 = await worker.fetch(
      makeJsonReq(
        "/api/leaderboard",
        { userId: "u-a", displayName: "Asha", weeklyXp: 40, monthlyXp: 100, streakDays: 2 },
        "198.51.100.50",
      ),
      MOCK_ENV,
    );
    expect(p1.status).toBe(200);

    const p2 = await worker.fetch(
      makeJsonReq(
        "/api/leaderboard",
        { userId: "u-b", displayName: "Bala", weeklyXp: 90, monthlyXp: 120, streakDays: 4 },
        "198.51.100.50",
      ),
      MOCK_ENV,
    );
    expect(p2.status).toBe(200);

    const boardRes = await worker.fetch(
      new Request("http://127.0.0.1:8788/api/leaderboard?period=weekly"),
      MOCK_ENV,
    );
    expect(boardRes.status).toBe(200);
    const board = (await boardRes.json()) as { entries: { userId: string }[] };
    expect(board.entries[0].userId).toBe("u-b");

    const cheerRes = await worker.fetch(
      makeJsonReq("/api/cohort/cheer", { userId: "u-a", displayName: "Asha" }, "198.51.100.50"),
      MOCK_ENV,
    );
    expect(cheerRes.status).toBe(200);
    const cheerJson = (await cheerRes.json()) as { cheers: number; activities: { text: string }[] };
    expect(cheerJson.cheers).toBeGreaterThanOrEqual(1);
    expect(cheerJson.activities[0].text).toContain("Asha");

    const actRes = await worker.fetch(
      makeJsonReq(
        "/api/cohort/activity",
        { icon: "🏆", tone: "emerald", text: "Bala cleared Unit 1 boss." },
        "198.51.100.50",
      ),
      MOCK_ENV,
    );
    expect(actRes.status).toBe(200);
    const badAct = await worker.fetch(
      makeJsonReq("/api/cohort/activity", { icon: "🏆", tone: "emerald", text: "" }, "198.51.100.50"),
      MOCK_ENV,
    );
    expect(badAct.status).toBe(400);
  });

  it("uses RACO_DB D1 queries when bound for leaderboard and cohort", async () => {
    const queries: string[] = [];
    const mockDb = {
      prepare(sql: string) {
        queries.push(sql);
        const stmt = {
          bind: () => stmt,
          run: async () => ({ success: true }),
          first: async () => ({ cheers: 3, updated_at: "2026-12-28T00:00:00Z" }),
          all: async () => ({
            results: sql.includes("cohort_activities")
              ? [
                  {
                    id: "a1",
                    icon: "🙌",
                    tone: "amber",
                    text: "Asha cheered",
                    created_at: "2026-12-28T00:00:00Z",
                  },
                ]
              : [
                  {
                    user_id: "u-d1",
                    display_name: "D1 Learner",
                    weekly_xp: 120,
                    monthly_xp: 300,
                    streak_days: 5,
                    week_key: "2026-W53",
                    month_key: "2026-12",
                    updated_at: "2026-12-28T00:00:00Z",
                  },
                ],
          }),
        };
        return stmt;
      },
      batch: async (stmts: { run: () => Promise<unknown> }[]) => {
        for (const s of stmts) await s.run();
        return [];
      },
    } as unknown as D1Database;

    const d1Env: Env = { ...MOCK_ENV, RACO_DB: mockDb };

    const postBoard = await worker.fetch(
      makeJsonReq(
        "/api/leaderboard",
        { userId: "u-d1", displayName: "D1 Learner", weeklyXp: 120, monthlyXp: 300, streakDays: 5 },
        "198.51.100.60",
      ),
      d1Env,
    );
    expect(postBoard.status).toBe(200);
    expect(queries.some((q) => q.includes("INSERT INTO leaderboard"))).toBe(true);

    const cheerRes = await worker.fetch(
      makeJsonReq("/api/cohort/cheer", { userId: "u-d1", displayName: "D1 Learner" }, "198.51.100.60"),
      d1Env,
    );
    expect(cheerRes.status).toBe(200);
    expect(queries.some((q) => q.includes("INSERT INTO cohort_meta"))).toBe(true);
    expect(queries.some((q) => q.includes("INSERT INTO cohort_activities"))).toBe(true);
  });
});
