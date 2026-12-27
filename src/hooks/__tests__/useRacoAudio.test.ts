import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRacoAudio } from "@/hooks/useRacoAudio";
import { transcribeAudio } from "@/services/sarvamClient";

const hookState = {
  refs: [] as { current: unknown }[],
  refIdx: 0,
  states: [] as unknown[],
  stateIdx: 0,
};

const mockRecorder = {
  uri: "file:///cache/rec.m4a" as string | null,
  prepareToRecordAsync: vi.fn(async () => {}),
  record: vi.fn(),
  stop: vi.fn(async () => {}),
};

const mockPlayer = {
  play: vi.fn(),
  pause: vi.fn(),
  remove: vi.fn(),
  addListener: vi.fn((_evt: string, _cb: (s: { didJustFinish: boolean }) => void) => ({ remove: vi.fn() })),
};

const mockRequestPermissions = vi.fn(async () => ({ granted: true }));
const mockSetAudioMode = vi.fn(async () => {});
const mockCreateAudioPlayer = vi.fn(() => mockPlayer);

const diskCache = new Map<string, string>();
const fileWriteSpy = vi.fn(async (uri: string, content: string) => {
  diskCache.set(uri, content);
});
const fileDeleteSpy = vi.fn((uri: string) => {
  diskCache.delete(uri);
});

vi.mock("react", () => ({
  useRef: (initial: unknown) => {
    const idx = hookState.refIdx++;
    if (!(idx in hookState.refs)) hookState.refs[idx] = { current: initial };
    return hookState.refs[idx];
  },
  useState: (initial: unknown) => {
    const idx = hookState.stateIdx++;
    if (!(idx in hookState.states)) hookState.states[idx] = initial;
    const setter = (val: unknown) => {
      hookState.states[idx] = val;
    };
    return [hookState.states[idx], setter];
  },
  useCallback: <T>(fn: T) => fn,
  useEffect: () => {},
}));

vi.mock("expo-audio", () => ({
  AudioModule: { requestRecordingPermissionsAsync: () => mockRequestPermissions() },
  RecordingPresets: { HIGH_QUALITY: { extension: ".m4a" } },
  createAudioPlayer: () => mockCreateAudioPlayer(),
  setAudioModeAsync: () => mockSetAudioMode(),
  useAudioRecorder: () => mockRecorder,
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
      await fileWriteSpy(this.uri, content);
    }
    delete(): void {
      fileDeleteSpy(this.uri);
    }
  },
}));

vi.mock("@/services/sarvamClient", () => ({
  toAudioCacheFilename: (cacheKey: string) =>
    `raco-tts-${cacheKey.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80)}.wav`,
  transcribeAudio: vi.fn(async () => ({ ok: true, data: { transcript: "hello world" }, cached: false })),
}));

function resetHookCursors() {
  hookState.refIdx = 0;
  hookState.stateIdx = 0;
}

describe("useRacoAudio", () => {
  beforeEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    hookState.refs = [];
    hookState.states = [];
    diskCache.clear();
    mockRecorder.uri = "file:///cache/rec.m4a";
    mockRecorder.stop.mockImplementation(async () => {});
    mockRequestPermissions.mockResolvedValue({ granted: true });
  });

  it("returns false and sets clear error when microphone permission is denied", async () => {
    mockRequestPermissions.mockResolvedValueOnce({ granted: false });
    resetHookCursors();
    const hook = useRacoAudio();

    const started = await hook.startRecording();
    expect(started).toBe(false);
    expect(String(hookState.states[2])).toContain("Microphone permission denied");
    expect(mockRecorder.record).not.toHaveBeenCalled();
  });

  it("awaits in-flight auto-stop recorder.stop() when user calls stopAndTranscribe concurrently", async () => {
    vi.useFakeTimers();
    let resolveStop!: () => void;
    mockRecorder.stop.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveStop = () => {
            diskCache.set("file:///cache/final-auto.m4a", "AUDIO");
            mockRecorder.uri = "file:///cache/final-auto.m4a";
            resolve();
          };
        }),
    );
    mockRecorder.uri = null;

    resetHookCursors();
    const hook = useRacoAudio();
    const started = await hook.startRecording();
    expect(started).toBe(true);

    // Fire the 12-second auto-stop timer while stop() stays pending.
    await vi.advanceTimersByTimeAsync(12_000);
    expect(mockRecorder.stop).toHaveBeenCalledTimes(1);

    let finished = false;
    const stopPromise = hook.stopAndTranscribe("hinglish").then((res) => {
      finished = true;
      return res;
    });

    await Promise.resolve();
    expect(finished).toBe(false);
    expect(transcribeAudio).not.toHaveBeenCalled();

    resolveStop();
    const res = await stopPromise;

    expect(res.transcript).toBe("hello world");
    expect(transcribeAudio).toHaveBeenCalledWith({
      uri: "file:///cache/final-auto.m4a",
      name: "attempt.m4a",
      mimeType: "audio/m4a",
    });
    expect(fileDeleteSpy).toHaveBeenCalledWith("file:///cache/final-auto.m4a");
  });

  it("skips rewriting WAV file on disk cache hit during playBase64Wav", async () => {
    resetHookCursors();
    const hook = useRacoAudio();

    await hook.playBase64Wav("speak:en:hi", "WAV1");
    expect(fileWriteSpy).toHaveBeenCalledTimes(1);

    await hook.playBase64Wav("speak:en:hi", "WAV1");
    expect(fileWriteSpy).toHaveBeenCalledTimes(1);
    expect(mockPlayer.pause).toHaveBeenCalled();
    expect(mockCreateAudioPlayer).toHaveBeenCalledTimes(2);
  });

  it("cleans up playback when didJustFinish fires", async () => {
    let statusCb: ((status: { didJustFinish: boolean }) => void) | undefined;
    mockPlayer.addListener.mockImplementationOnce((_evt: string, cb: (s: { didJustFinish: boolean }) => void) => {
      statusCb = cb;
      return { remove: vi.fn() };
    });

    resetHookCursors();
    const hook = useRacoAudio();
    await hook.playBase64Wav("speak:en:finish", "WAV");
    expect(hookState.states[1]).toBe(true);

    statusCb?.({ didJustFinish: true });
    expect(mockPlayer.remove).toHaveBeenCalled();
    expect(hookState.states[1]).toBe(false);
  });

  it("handles playBase64Wav write error cleanly", async () => {
    fileWriteSpy.mockRejectedValueOnce(new Error("disk full"));
    resetHookCursors();
    const hook = useRacoAudio();

    await hook.playBase64Wav("speak:en:err", "WAV");
    expect(hookState.states[1]).toBe(false);
    expect(String(hookState.states[2])).toContain("disk full");
  });

  it("returns error when stopAndTranscribe has no recording URI or transcribe fails", async () => {
    mockRecorder.uri = null;
    resetHookCursors();
    const hook = useRacoAudio();

    const empty = await hook.stopAndTranscribe("en");
    expect(empty.error).toBe("No recording captured.");

    mockRecorder.uri = "file:///cache/fail.m4a";
    diskCache.set("file:///cache/fail.m4a", "AUDIO");
    vi.mocked(transcribeAudio).mockResolvedValueOnce({
      ok: false,
      error: { kind: "rate_limit", message: "Rate limit exceeded", status: 429 },
    });
    const failed = await hook.stopAndTranscribe("en");
    expect(failed.error).toBe("Rate limit exceeded");
    expect(fileDeleteSpy).toHaveBeenCalledWith("file:///cache/fail.m4a");
  });
});
