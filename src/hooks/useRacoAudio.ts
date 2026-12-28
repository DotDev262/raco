import { useCallback, useEffect, useRef, useState } from "react";
import {
  AudioModule,
  RecordingPresets,
  createAudioPlayer,
  setAudioModeAsync,
  useAudioRecorder,
  type AudioPlayer,
  type RecordingOptions,
} from "expo-audio";
import { File, Paths } from "expo-file-system";

import { toAudioCacheFilename, transcribeAudio } from "@/services/sarvamClient";

const MAX_RECORDING_MS = 12_000;

// Compact mono speech preset so 12s recordings stay well under the 1 MB backend cap.
const SPEECH_RECORDING_OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  sampleRate: 16_000,
  numberOfChannels: 1,
  bitRate: 64_000,
};

function safeDeleteFile(uri: string | null | undefined): void {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Best-effort temp file cleanup.
  }
}

export interface TranscribeStopResult {
  transcript: string;
  error?: string;
}

export interface UseRacoAudioResult {
  isRecording: boolean;
  isPlaying: boolean;
  error: string | null;
  startRecording: () => Promise<boolean>;
  stopAndTranscribe: () => Promise<TranscribeStopResult>;
  playUri: (uri: string) => Promise<void>;
  playBase64Wav: (cacheKey: string, audioBase64: string) => Promise<void>;
  stopPlayback: () => void;
}

export function useRacoAudio(): UseRacoAudioResult {
  const recorder = useAudioRecorder(SPEECH_RECORDING_OPTIONS);
  const playerRef = useRef<AudioPlayer | null>(null);
  const playerSubRef = useRef<{ remove: () => void } | null>(null);
  const autoStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isRecordingRef = useRef(false);
  const stopPromiseRef = useRef<Promise<string | null> | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearAutoStopTimer = useCallback(() => {
    if (autoStopTimerRef.current) {
      clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    playerSubRef.current?.remove();
    playerSubRef.current = null;

    const current = playerRef.current;
    if (current) {
      try {
        current.pause();
        current.remove();
      } catch {
        // Player may already be released.
      }
      playerRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  useEffect(() => {
    return () => {
      clearAutoStopTimer();
      stopPlayback();
      if (isRecordingRef.current) {
        isRecordingRef.current = false;
        recorder.stop().catch(() => {
          // Ignore stop errors during unmount.
        });
      }
    };
  }, [clearAutoStopTimer, recorder, stopPlayback]);

  const playUri = useCallback(
    async (uri: string): Promise<void> => {
      if (!uri) return;
      setError(null);
      stopPlayback();

      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: false,
        });

        const player = createAudioPlayer({ uri });
        playerRef.current = player;
        setIsPlaying(true);

        playerSubRef.current = player.addListener("playbackStatusUpdate", (status) => {
          if (status.didJustFinish) {
            stopPlayback();
          }
        });

        player.play();
      } catch (err) {
        stopPlayback();
        setError(err instanceof Error ? err.message : "Failed to play audio.");
      }
    },
    [stopPlayback],
  );

  const playBase64Wav = useCallback(
    async (cacheKey: string, audioBase64: string): Promise<void> => {
      if (!audioBase64) return;
      setError(null);
      stopPlayback();

      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: false,
        });

        const file = new File(Paths.cache, toAudioCacheFilename(cacheKey));
        if (!file.exists) {
          file.create({ overwrite: true });
          await file.write(audioBase64, { encoding: "base64" });
        }

        const player = createAudioPlayer({ uri: file.uri });
        playerRef.current = player;
        setIsPlaying(true);

        playerSubRef.current = player.addListener("playbackStatusUpdate", (status) => {
          if (status.didJustFinish) {
            stopPlayback();
          }
        });

        player.play();
      } catch (err) {
        stopPlayback();
        setError(err instanceof Error ? err.message : "Failed to play audio.");
      }
    },
    [stopPlayback],
  );

  const stopRecordingOnly = useCallback(async (): Promise<string | null> => {
    clearAutoStopTimer();
    if (stopPromiseRef.current) {
      return stopPromiseRef.current;
    }
    if (!isRecordingRef.current) return null;
    const stopPromise = recorder.stop().then(() => recorder.uri ?? null);
    stopPromiseRef.current = stopPromise;
    isRecordingRef.current = false;
    setIsRecording(false);
    try {
      return await stopPromise;
    } finally {
      if (stopPromiseRef.current === stopPromise) {
        stopPromiseRef.current = null;
      }
    }
  }, [clearAutoStopTimer, recorder]);

  const startRecording = useCallback(async (): Promise<boolean> => {
    setError(null);
    stopPlayback();

    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setError("Microphone permission denied. Enable mic access in Settings to record your answer.");
        return false;
      }

      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
      });

      await recorder.prepareToRecordAsync();
      recorder.record();
      isRecordingRef.current = true;
      setIsRecording(true);

      clearAutoStopTimer();
      autoStopTimerRef.current = setTimeout(() => {
        if (isRecordingRef.current) {
          stopRecordingOnly().catch(() => {
            // Auto-stop failure surfaces if user stops manually.
          });
        }
      }, MAX_RECORDING_MS);

      return true;
    } catch (err) {
      clearAutoStopTimer();
      isRecordingRef.current = false;
      setIsRecording(false);
      setError(err instanceof Error ? err.message : "Could not start recording.");
      return false;
    }
  }, [clearAutoStopTimer, recorder, stopPlayback, stopRecordingOnly]);

  const stopAndTranscribe = useCallback(
    async (): Promise<TranscribeStopResult> => {
      setError(null);
      let uri: string | null = null;

      try {
        if (stopPromiseRef.current) {
          uri = await stopPromiseRef.current;
        } else if (isRecordingRef.current) {
          uri = await stopRecordingOnly();
        } else {
          // Covers the case where the 12s auto-stop timer already ended recording.
          uri = recorder.uri ?? null;
        }

        if (!uri) {
          const message = "No recording captured.";
          setError(message);
          return { transcript: "", error: message };
        }

        const result = await transcribeAudio({
          uri,
          name: "attempt.m4a",
          mimeType: "audio/m4a",
        });

        if (!result.ok) {
          setError(result.error.message);
          return { transcript: "", error: result.error.message };
        }

        return { transcript: result.data.transcript };
      } catch (err) {
        const message = err instanceof Error ? err.message : "Transcription failed.";
        setError(message);
        return { transcript: "", error: message };
      } finally {
        safeDeleteFile(uri);
      }
    },
    [recorder, stopRecordingOnly],
  );

  return {
    isRecording,
    isPlaying,
    error,
    startRecording,
    stopAndTranscribe,
    playUri,
    playBase64Wav,
    stopPlayback,
  };
}
