import { beforeEach, describe, expect, it, vi } from "vitest";
import { getHintOrAnalogy, gradeExplanation, speakText } from "@/services/sarvamClient";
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

describe("useRacoStore cache & persistence", () => {
  beforeEach(() => {
    memoryStorage.clear();
    diskCache.clear();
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

    // Confirm speak:* entries are excluded from AsyncStorage apiCache.
    store.setCached("speak:en:should-not-persist", { audioBase64: "HUGE", mimeType: "audio/wav" });
    expect(useRacoStore.getState().getCached("speak:en:should-not-persist")).toBeUndefined();

    // Confirm grade & disk-backed speak entries read back cleanly without fetch.
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    store.setCached("grade:seed:my answer:got_it=ok|partial=p", {
      understanding: "got_it",
      needsVisualReview: false,
      nextDifficulty: 2,
      choice: "got_it",
      probabilities: { got_it: 0.9, partial: 0.1 },
    });
    diskCache.set("file:///cache/raco-tts-speak_en_nice.wav", "BBB");

    const g = await gradeExplanation({ hintSeed: "Seed", answer: "My   Answer", prismOptions: { got_it: "ok", partial: "p" } });
    const s = await speakText({ text: "Nice", language: "en" });

    expect(g.ok && g.cached && g.data.understanding === "got_it").toBe(true);
    expect(s.ok && s.cached && s.data.cachedUri === "file:///cache/raco-tts-speak_en_nice.wav").toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("defaults preferredVisualMode to diagram, updates via setter, and persists via partialize", async () => {
    expect(useRacoStore.getState().preferredVisualMode).toBe("diagram");

    useRacoStore.getState().setPreferredVisualMode("analogy");
    expect(useRacoStore.getState().preferredVisualMode).toBe("analogy");

    await Promise.resolve();
    const raw = memoryStorage.get("raco-store-v1");
    expect(raw).toBeDefined();
    const parsed = JSON.parse(raw as string) as { state: Record<string, unknown> };
    expect(parsed.state.preferredVisualMode).toBe("analogy");

    // Resetting progress preserves user's visual mode preference.
    useRacoStore.getState().resetProgress();
    expect(useRacoStore.getState().preferredVisualMode).toBe("analogy");
  });

  it("defaults themePreference to adaptive, updates via setter, and persists via partialize", async () => {
    expect(useRacoStore.getState().themePreference).toBe("adaptive");

    useRacoStore.getState().setThemePreference("dark");
    expect(useRacoStore.getState().themePreference).toBe("dark");

    await Promise.resolve();
    const raw = memoryStorage.get("raco-store-v1");
    expect(raw).toBeDefined();
    const parsed = JSON.parse(raw as string) as { state: Record<string, unknown> };
    expect(parsed.state.themePreference).toBe("dark");

    // Resetting progress preserves user's theme preference.
    useRacoStore.getState().resetProgress();
    expect(useRacoStore.getState().themePreference).toBe("dark");
  });
});
