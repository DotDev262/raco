import { beforeEach, describe, expect, it, vi } from "vitest";

const memoryStorage = new Map<string, string>();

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

import { getHintOrAnalogy, gradeExplanation, speakText } from "@/services/sarvamClient";
import { useRacoStore } from "@/store/useRacoStore";

describe("useRacoStore cache & persistence", () => {
  beforeEach(() => {
    memoryStorage.clear();
    vi.restoreAllMocks();
    useRacoStore.getState().resetProgress();
    useRacoStore.getState().clearCache();
    useRacoStore.getState().setBackendBaseUrl("http://10.0.2.2:8788");
  });

  it("normalizes cache keys for equivalent casing and whitespace while separating language, mode, and lessonId", async () => {
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      return new Response(
        JSON.stringify({ hint: `hint:${body.mode}:${body.language}:${body.lessonId}` }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    // First call hits fetch; casing/whitespace variant hits cache.
    const r1 = await getHintOrAnalogy({
      lessonId: "Two-Sum",
      language: "hinglish",
      hintSeed: "Use hash map",
      userAttempt: "  Nested   Loop ",
      mode: "hint",
    });
    const r2 = await getHintOrAnalogy({
      lessonId: "two-sum",
      language: "hinglish",
      hintSeed: "Use hash map",
      userAttempt: "nested loop",
      mode: "hint",
    });
    expect(r1.ok && r2.ok).toBe(true);
    expect(r2.ok && r2.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Distinct mode, language, and lessonId must miss cache and invoke fetch.
    await getHintOrAnalogy({
      lessonId: "two-sum",
      language: "hinglish",
      hintSeed: "Use hash map",
      userAttempt: "nested loop",
      mode: "analogy",
    });
    await getHintOrAnalogy({
      lessonId: "two-sum",
      language: "tanglish",
      hintSeed: "Use hash map",
      userAttempt: "nested loop",
      mode: "hint",
    });
    await getHintOrAnalogy({
      lessonId: "max-profit",
      language: "hinglish",
      hintSeed: "Use hash map",
      userAttempt: "nested loop",
      mode: "hint",
    });

    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("persists required state and apiCache via AsyncStorage without leaking transient flags", async () => {
    const store = useRacoStore.getState();
    store.setLoading(true);
    store.setLastError("transient error");
    store.setCached("speak:en:hello", { audioBase64: "AAA", mimeType: "audio/wav" });

    // Wait one microtask for Zustand persist middleware flush.
    await Promise.resolve();

    const raw = memoryStorage.get("raco-store-v1");
    expect(raw).toBeDefined();
    const parsed = JSON.parse(raw as string) as { state: Record<string, unknown> };

    expect(parsed.state.apiCache).toBeDefined();
    expect(parsed.state.backendBaseUrl).toBe("http://10.0.2.2:8788");
    expect("isLoading" in parsed.state).toBe(false);
    expect("lastError" in parsed.state).toBe(false);
  });

  it("enforces bounded apiCache eviction and reads back grade/hint/TTS entries cleanly", async () => {
    const store = useRacoStore.getState();
    let now = 1_000;
    vi.spyOn(Date, "now").mockImplementation(() => now++);

    for (let i = 0; i < 65; i++) {
      store.setCached(`k:${i}`, { i });
    }

    const keys = Object.keys(useRacoStore.getState().apiCache);
    expect(keys.length).toBe(60);
    expect(useRacoStore.getState().getCached("k:0")).toBeUndefined();
    expect(useRacoStore.getState().getCached<{ i: number }>("k:64")).toEqual({ i: 64 });

    // Confirm grade & speak entries read back cleanly from cache without fetch.
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    store.setCached("grade:seed:my answer", {
      understanding: "got_it",
      needsVisualReview: false,
      nextDifficulty: 2,
      choice: "got_it",
      probabilities: { got_it: 0.9, partial: 0.1 },
    });
    store.setCached("speak:en:nice", { audioBase64: "BBB", mimeType: "audio/wav" });

    const g = await gradeExplanation({ hintSeed: "Seed", answer: "My   Answer", prismOptions: { got_it: "ok", partial: "p" } });
    const s = await speakText({ text: "Nice", language: "en" });

    expect(g.ok && g.cached && g.data.understanding === "got_it").toBe(true);
    expect(s.ok && s.cached && s.data.audioBase64 === "BBB").toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
