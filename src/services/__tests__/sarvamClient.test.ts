import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkHealth,
  getHintOrAnalogy,
  gradeExplanation,
  speakText,
  transcribeAudio,
} from "@/services/sarvamClient";
import { useRacoStore } from "@/store/useRacoStore";

const memoryStorage = new Map<string, string>();
const diskCache = new Map<string, string>();

vi.mock("react-native", () => ({
  Platform: { OS: "android" },
}));

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(async (key: string) => memoryStorage.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      memoryStorage.set(key, value);
    }),
    removeItem: vi.fn(async (key: string) => {
      memoryStorage.delete(key);
    }),
  },
}));

vi.mock("expo-file-system", () => ({
  Paths: { cache: "file:///cache" },
  File: class MockFile {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join("/");
    }
    get exists(): boolean {
      return diskCache.has(this.uri);
    }
    create(): void {
      if (!diskCache.has(this.uri)) diskCache.set(this.uri, "");
    }
    async write(content: string): Promise<void> {
      diskCache.set(this.uri, content);
    }
    delete(): void {
      diskCache.delete(this.uri);
    }
  },
}));

describe("sarvamClient", () => {
  beforeEach(() => {
    memoryStorage.clear();
    diskCache.clear();
    vi.restoreAllMocks();
    useRacoStore.getState().resetProgress();
    useRacoStore.getState().clearCache();
    useRacoStore.getState().setBackendBaseUrl("http://192.168.1.42:8788");
  });

  it("returns cached grade, hint, and disk-cached speak responses without calling fetch", async () => {
    const store = useRacoStore.getState();
    store.setCached("grade:use map:dict lookup:got_it=a|partial=b", {
      understanding: "got_it",
      needsVisualReview: false,
      nextDifficulty: 2,
      choice: "got_it",
      probabilities: { got_it: 0.9, partial: 0.1 },
    });
    store.setCached("hint:hint:hinglish:u1:loop", { hint: "Use a map" });
    diskCache.set("file:///cache/raco-tts-speak_en_great_job.wav", "WAVDATA");

    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const g = await gradeExplanation({ hintSeed: "use map", answer: "dict lookup", prismOptions: { got_it: "a", partial: "b" } });
    const h = await getHintOrAnalogy({ lessonId: "u1", language: "hinglish", hintSeed: "s", userAttempt: "loop" });
    const s = await speakText({ text: "great job", language: "en" });

    expect(g.ok && g.cached).toBe(true);
    expect(h.ok && h.cached && h.data.hint === "Use a map").toBe(true);
    expect(s.ok && s.cached && s.data.cachedUri === "file:///cache/raco-tts-speak_en_great_job.wav").toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("separates grade cache entries when prismOptions rubrics differ", async () => {
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(
        JSON.stringify({
          understanding: "got_it",
          needsVisualReview: false,
          nextDifficulty: 2,
          choice: "got_it",
          probabilities: { got_it: 0.9, partial: 0.1 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await gradeExplanation({ hintSeed: "same", answer: "same", prismOptions: { got_it: "rubric A", partial: "p" } });
    await gradeExplanation({ hintSeed: "same", answer: "same", prismOptions: { got_it: "rubric B", partial: "p" } });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("maps 429 rate limit to typed error without retrying", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Rate limit exceeded" }), {
        status: 429,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await getHintOrAnalogy({
      lessonId: "u1",
      language: "en",
      hintSeed: "seed",
      userAttempt: "attempt",
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.kind).toBe("rate_limit");
      expect(res.error.status).toBe(429);
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("maps 503 kill-switch to typed paused error without retrying", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Service temporarily paused to protect credits" }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await speakText({ text: "hi", language: "en" });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.kind).toBe("paused");
      expect(res.error.status).toBe(503);
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("maps AbortError timeout cleanly without retrying", async () => {
    const abortErr = Object.assign(new Error("aborted"), { name: "AbortError" });
    const fetchMock = vi.fn().mockRejectedValue(abortErr);
    vi.stubGlobal("fetch", fetchMock);

    const res = await gradeExplanation({
      hintSeed: "s",
      answer: "a",
      prismOptions: { got_it: "ok", partial: "p" },
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.kind).toBe("timeout");
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fails cleanly on 200 with malformed non-JSON response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("not-json{{{", { status: 200, headers: { "Content-Type": "text/plain" } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await checkHealth();

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.kind).toBe("upstream");
      expect(res.error.status).toBe(200);
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("respects configured backendBaseUrl across all 5 endpoints", async () => {
    const calledUrls: string[] = [];
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      calledUrls.push(String(url));
      return new Response(JSON.stringify({ ok: true, hint: "h", transcript: "t", audioBase64: "x", mimeType: "audio/wav" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await checkHealth();
    await gradeExplanation({ hintSeed: "s", answer: "a", prismOptions: { got_it: "g", partial: "p" } });
    await getHintOrAnalogy({ lessonId: "l", language: "en", hintSeed: "s", userAttempt: "u" });
    await transcribeAudio({ uri: "file:///tmp/a.m4a" });
    await speakText({ text: "hello", language: "en" });

    expect(calledUrls).toEqual([
      "http://192.168.1.42:8788/api/health",
      "http://192.168.1.42:8788/api/grade",
      "http://192.168.1.42:8788/api/hint",
      "http://192.168.1.42:8788/api/transcribe",
      "http://192.168.1.42:8788/api/speak",
    ]);
  });

  it("maps 400, 413, 504, and 500/502 HTTP statuses to typed errors", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const cases: [number, string][] = [
      [400, "validation"],
      [413, "payload_too_large"],
      [504, "timeout"],
      [500, "upstream"],
      [502, "upstream"],
    ];

    for (const [status, expectedKind] of cases) {
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify({ error: `err-${status}` }), {
          status,
          headers: { "Content-Type": "application/json" },
        }),
      );
      const res = await checkHealth();
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error.kind).toBe(expectedKind);
        expect(res.error.status).toBe(status);
      }
    }
  });

  it("rejects malformed 200 payloads that fail response shape guards", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ wrong: true }), { status: 200 }),
    );
    const badHint = await getHintOrAnalogy({
      lessonId: "shape-test",
      language: "en",
      hintSeed: "seed",
      userAttempt: "attempt",
    });
    expect(badHint.ok).toBe(false);

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ understanding: "invalid" }), { status: 200 }),
    );
    const badGrade = await gradeExplanation({
      hintSeed: "shape-seed",
      answer: "shape-ans",
      prismOptions: { got_it: "a", partial: "b" },
    });
    expect(badGrade.ok).toBe(false);
  });
});
