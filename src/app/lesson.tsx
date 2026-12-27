import { useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { DrillVisualizer } from "@/components/DrillVisualizer";
import { ALL_DRILLS } from "@/data";
import { useRacoAudio } from "@/hooks/useRacoAudio";
import { getNextDrill, type DrillResultUpdate } from "@/services/lessonEngine";
import { getHintOrAnalogy, gradeExplanation, speakText } from "@/services/sarvamClient";
import { useRacoStore } from "@/store/useRacoStore";
import { useRacoTheme } from "@/theme/tokens";
import type { GradeResponse, VisualMode } from "@/types/lesson";

const LENS_TABS: { id: VisualMode; label: string }[] = [
  { id: "diagram", label: "Diagram" },
  { id: "trace", label: "Trace" },
  { id: "analogy", label: "Analogy" },
];

export default function LessonScreen() {
  const theme = useRacoTheme();
  const { colors } = theme;
  const params = useLocalSearchParams<{ drillId?: string }>();

  const language = useRacoStore((s) => s.language);
  const hearts = useRacoStore((s) => s.hearts);
  const preferredVisualMode = useRacoStore((s) => s.preferredVisualMode);
  const completedDrillIds = useRacoStore((s) => s.completedDrillIds);
  const weakQueue = useRacoStore((s) => s.weakQueue);
  const recordDrillResult = useRacoStore((s) => s.recordDrillResult);

  const audio = useRacoAudio();

  const drill = useMemo(() => {
    if (typeof params.drillId === "string") {
      const found = ALL_DRILLS.find((d) => d.id === params.drillId);
      if (found) return found;
    }
    return getNextDrill({ weakQueue, completedDrillIds }, ALL_DRILLS) ?? ALL_DRILLS[0];
  }, [params.drillId, weakQueue, completedDrillIds]);

  const progressPct = Math.min(
    100,
    Math.max(15, Math.round((completedDrillIds.length / Math.max(1, ALL_DRILLS.length)) * 100)),
  );

  const [lens, setLens] = useState<VisualMode>(preferredVisualMode);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [explanation, setExplanation] = useState("");
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hintText, setHintText] = useState<string | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [gradeInfo, setGradeInfo] = useState<GradeResponse | null>(null);
  const [outcome, setOutcome] = useState<{ correct: boolean; result: DrillResultUpdate } | null>(
    null,
  );
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const isExplain = drill.type === "explain_check";

  const handleRequestHint = async (mode: "hint" | "analogy") => {
    setHintLoading(true);
    setFeedbackError(null);
    const attemptText = isExplain ? explanation : (selectedOptionId ?? "not sure yet");
    const res = await getHintOrAnalogy({
      lessonId: drill.id,
      language,
      hintSeed: drill.hintSeed ?? drill.prompt,
      userAttempt: attemptText,
      mode,
    });
    setHintLoading(false);
    setHintsUsed((h) => h + 1);
    if (res.ok) {
      setHintText(res.data.hint);
    } else {
      setHintText(drill.hintSeed ?? res.error.message);
      setFeedbackError(`Offline fallback (${res.error.kind})`);
    }
  };

  const handleSpeakPrompt = async (textToSpeak: string) => {
    setSpeaking(true);
    setFeedbackError(null);
    const res = await speakText({ text: textToSpeak, language });
    setSpeaking(false);
    if (res.ok && (res.data.audioBase64 || res.data.cachedUri)) {
      await audio.playBase64Wav(`speak:${language}:${drill.id}`, res.data.audioBase64);
    } else if (!res.ok) {
      setFeedbackError(res.error.message);
    }
  };

  const handleVoiceToggle = async () => {
    if (audio.isRecording) {
      const res = await audio.stopAndTranscribe(language);
      if (res.transcript) {
        setExplanation((prev) => (prev ? `${prev} ${res.transcript}` : res.transcript));
      } else if (res.error) {
        setFeedbackError(res.error);
      }
    } else {
      await audio.startRecording();
    }
  };

  const handleSubmit = async () => {
    if (outcome) return;
    setFeedbackError(null);

    if (!isExplain) {
      if (!selectedOptionId) return;
      const correct = selectedOptionId === drill.answer;
      const result = recordDrillResult(drill, { correct, hintsUsed });
      setOutcome({ correct, result });
      return;
    }

    const trimmed = explanation.trim();
    if (!trimmed) return;

    setSubmitting(true);
    const gradeRes = await gradeExplanation({
      hintSeed: drill.hintSeed ?? drill.prompt,
      answer: trimmed,
      prismOptions: drill.prismOptions ?? {
        got_it: "Accurate and complete explanation",
        partial: "Partially correct explanation",
        misconception: "Incorrect or missing core invariant",
      },
    });
    setSubmitting(false);

    if (gradeRes.ok) {
      setGradeInfo(gradeRes.data);
      const correct = gradeRes.data.understanding !== "misconception";
      const result = recordDrillResult(drill, {
        correct,
        hintsUsed,
        grade: gradeRes.data,
        confidence:
          gradeRes.data.probabilities[gradeRes.data.understanding] ?? (correct ? 0.75 : 0.25),
      });
      setOutcome({ correct, result });
    } else {
      const correct = trimmed.length >= 16;
      const result = recordDrillResult(drill, { correct, hintsUsed });
      setFeedbackError(`Graded locally (${gradeRes.error.kind}): ${gradeRes.error.message}`);
      setOutcome({ correct, result });
    }
  };

  const handleNext = () => {
    const next = getNextDrill(
      {
        weakQueue: useRacoStore.getState().weakQueue,
        completedDrillIds: useRacoStore.getState().completedDrillIds,
      },
      ALL_DRILLS,
    );
    if (!next || next.id === drill.id) {
      router.back();
      return;
    }
    setSelectedOptionId(null);
    setExplanation("");
    setHintsUsed(0);
    setHintText(null);
    setGradeInfo(null);
    setOutcome(null);
    setFeedbackError(null);
    router.replace({ pathname: "/lesson", params: { drillId: next.id } });
  };

  const canCheck = isExplain ? explanation.trim().length > 0 : Boolean(selectedOptionId);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.canvas }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Top Bar: X, Plump Glossy Progress Bar, Coral Heart Pill */}
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.closeBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderBottomWidth: pressed ? 2 : 4,
                transform: [{ translateY: pressed ? 2 : 0 }],
              },
            ]}
          >
            <Text style={[styles.closeText, { color: colors.text }]}>✕</Text>
          </Pressable>

          <View
            style={[
              styles.progressTrack,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.progressFill,
                { width: `${progressPct}%`, backgroundColor: colors.emerald },
              ]}
            >
              <View pointerEvents="none" style={styles.progressShine} />
            </View>
          </View>

          <View
            style={[
              styles.heartsPill,
              { backgroundColor: colors.coralSoft, borderColor: colors.coralBorder },
            ]}
          >
            <Text style={styles.heartIcon}>❤️</Text>
            <Text style={[styles.heartsVal, { color: theme.isDark ? "#FFD6D6" : "#7A0000" }]}>
              {hearts}
            </Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={[styles.prompt, { color: colors.text }]}>{drill.prompt}</Text>

          {drill.codeSnippet ? (
            <View
              style={[
                styles.codeBox,
                { backgroundColor: colors.codeBg, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.codeText, { color: colors.codeText }]}>{drill.codeSnippet}</Text>
            </View>
          ) : null}

          {/* Embedded Visual Playground Card with 3 Chunky Pill Tabs */}
          {drill.visualization || drill.hintSeed ? (
            <View
              style={[
                styles.playgroundCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View
                style={[
                  styles.lensBar,
                  { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
                ]}
              >
                {LENS_TABS.map((tab) => {
                  const active = lens === tab.id;
                  return (
                    <Pressable
                      key={tab.id}
                      onPress={() => setLens(tab.id)}
                      style={[
                        styles.lensTab,
                        active && {
                          backgroundColor: colors.accent,
                          borderColor: colors.accentBorder,
                          borderWidth: 2,
                          borderBottomWidth: 4,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.lensText,
                          { color: active ? "#002336" : colors.textSecondary },
                        ]}
                      >
                        {tab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {lens === "diagram" && drill.visualization ? (
                <DrillVisualizer visualization={drill.visualization} />
              ) : lens === "trace" ? (
                <View
                  style={[
                    styles.lensPanel,
                    { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.lensMono, { color: colors.text }]}>
                    Concept: {drill.concept}
                  </Text>
                  <Text style={[styles.lensMono, { color: colors.emeraldBorder }]}>
                    XP reward: +{drill.xpReward} · Difficulty {drill.difficulty}
                  </Text>
                </View>
              ) : (
                <View
                  style={[
                    styles.lensPanel,
                    { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.lensBody, { color: colors.text }]}>
                    {hintText ?? drill.hintSeed ?? "Tap Analogy below for a fresh explanation."}
                  </Text>
                </View>
              )}
            </View>
          ) : null}

          {hintText && lens !== "analogy" ? (
            <View
              style={[
                styles.hintBox,
                { backgroundColor: colors.amberSoft, borderColor: colors.amberBorder },
              ]}
            >
              <Text style={[styles.hintTitle, { color: theme.isDark ? "#FFE484" : "#5C4000" }]}>
                Coach ({language})
              </Text>
              <Text style={[styles.hintBody, { color: theme.isDark ? "#FFE484" : "#5C4000" }]}>
                {hintText}
              </Text>
            </View>
          ) : null}

          {/* Explain Input OR 2x2 Chunky 3D Answer Tiles */}
          {isExplain ? (
            <TextInput
              value={explanation}
              onChangeText={setExplanation}
              multiline
              placeholder="Explain in 1-2 sentences, or tap Speak below..."
              placeholderTextColor={colors.textMuted}
              editable={!outcome}
              style={[
                styles.textArea,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
          ) : (
            <View style={styles.tileGrid}>
              {drill.options?.map((opt) => {
                const selected = selectedOptionId === opt.id;
                const isAnswer = outcome && opt.id === drill.answer;
                const isWrongPick = outcome && selected && opt.id !== drill.answer;

                const bg = isAnswer
                  ? colors.emeraldSoft
                  : isWrongPick
                    ? colors.coralSoft
                    : selected
                      ? colors.accentSoft
                      : colors.surface;
                const border = isAnswer
                  ? colors.emeraldBorder
                  : isWrongPick
                    ? colors.coralBorder
                    : selected
                      ? colors.accent
                      : colors.border;

                return (
                  <Pressable
                    key={opt.id}
                    disabled={Boolean(outcome)}
                    onPress={() => setSelectedOptionId(opt.id)}
                    style={({ pressed }) => [
                      styles.tileBtn,
                      {
                        backgroundColor: bg,
                        borderColor: border,
                        borderBottomWidth: pressed && !outcome ? 2 : 5,
                        transform: [{ translateY: pressed && !outcome ? 3 : 0 }],
                      },
                    ]}
                  >
                    <Text style={[styles.tileText, { color: colors.text }]}>{opt.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Friendly Round Tutor Action Strip */}
          <View style={styles.tutorStrip}>
            <Pressable onPress={() => handleRequestHint("hint")} disabled={hintLoading} style={styles.tutorItem}>
              <View style={[styles.tutorCircle, { backgroundColor: colors.amberSoft, borderColor: colors.amberBorder }]}>
                <Text style={styles.tutorEmoji}>💡</Text>
              </View>
              <Text style={[styles.tutorLabel, { color: colors.text }]}>Hint</Text>
            </Pressable>

            <Pressable onPress={() => handleRequestHint("analogy")} disabled={hintLoading} style={styles.tutorItem}>
              <View style={[styles.tutorCircle, { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder }]}>
                <Text style={styles.tutorEmoji}>✨</Text>
              </View>
              <Text style={[styles.tutorLabel, { color: colors.text }]}>Analogy</Text>
            </Pressable>

            <Pressable onPress={handleVoiceToggle} disabled={Boolean(outcome)} style={styles.tutorItem}>
              <View
                style={[
                  styles.tutorCircle,
                  {
                    backgroundColor: audio.isRecording ? colors.coralSoft : colors.emeraldSoft,
                    borderColor: audio.isRecording ? colors.coralBorder : colors.emeraldBorder,
                  },
                ]}
              >
                <Text style={styles.tutorEmoji}>{audio.isRecording ? "⏹" : "🎙️"}</Text>
              </View>
              <Text style={[styles.tutorLabel, { color: colors.text }]}>
                {audio.isRecording ? "Stop" : "Speak"}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                if (audio.isPlaying) {
                  audio.stopPlayback();
                } else {
                  handleSpeakPrompt(drill.prompt);
                }
              }}
              disabled={speaking}
              style={styles.tutorItem}
            >
              <View style={[styles.tutorCircle, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={styles.tutorEmoji}>{audio.isPlaying ? "⏹" : "🔊"}</Text>
              </View>
              <Text style={[styles.tutorLabel, { color: colors.text }]}>Listen</Text>
            </Pressable>
          </View>

          {feedbackError ? (
            <Text style={[styles.errText, { color: colors.coral }]}>{feedbackError}</Text>
          ) : null}
        </ScrollView>

        {/* Bottom Sticky Celebratory Sheet + 3D CHECK Button */}
        <View
          style={[
            styles.footer,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}
        >
          {outcome ? (
            <View
              style={[
                styles.celebrateSheet,
                {
                  backgroundColor: outcome.correct ? colors.emeraldSoft : colors.coralSoft,
                  borderColor: outcome.correct ? colors.emerald : colors.coral,
                },
              ]}
            >
              <Text
                style={[
                  styles.celebrateText,
                  {
                    color: outcome.correct
                      ? theme.isDark
                        ? "#C8F7A8"
                        : "#1E4D00"
                      : theme.isDark
                        ? "#FFD6D6"
                        : "#7A0000",
                  },
                ]}
              >
                {outcome.correct
                  ? `✓ Awesome! +${outcome.result.xpEarned} XP`
                  : "✕ Added to Weak Queue"}
              </Text>
              {gradeInfo ? (
                <Text style={[styles.gradePill, { color: colors.textSecondary }]}>
                  {gradeInfo.understanding.replace("_", " ")}
                </Text>
              ) : null}
            </View>
          ) : null}

          {submitting ? (
            <ActivityIndicator color={colors.emerald} size="large" />
          ) : (
            <Pressable
              disabled={!outcome && !canCheck}
              onPress={outcome ? handleNext : handleSubmit}
              style={({ pressed }) => [
                styles.checkBtn,
                {
                  backgroundColor: outcome
                    ? outcome.correct
                      ? colors.emerald
                      : colors.coral
                    : canCheck
                      ? colors.emerald
                      : colors.surfaceMuted,
                  borderColor: outcome
                    ? outcome.correct
                      ? colors.emeraldBorder
                      : colors.coralBorder
                    : canCheck
                      ? colors.emeraldBorder
                      : colors.border,
                  borderBottomWidth: pressed && (outcome || canCheck) ? 2 : 6,
                  transform: [{ translateY: pressed && (outcome || canCheck) ? 4 : 0 }],
                },
              ]}
            >
              {outcome || canCheck ? <View pointerEvents="none" style={styles.checkShine} /> : null}
              <Text
                style={[
                  styles.checkBtnText,
                  {
                    color: outcome
                      ? outcome.correct
                        ? "#0B2000"
                        : "#2E0000"
                      : canCheck
                        ? "#0B2000"
                        : colors.textMuted,
                  },
                ]}
              >
                {outcome ? "CONTINUE" : "CHECK"}
              </Text>
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: { fontSize: 16, fontWeight: "800" },
  progressTrack: {
    flex: 1,
    height: 16,
    borderRadius: 9999,
    borderWidth: 2,
    padding: 2,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 9999,
    overflow: "hidden",
  },
  progressShine: {
    position: "absolute",
    top: 2,
    left: 6,
    right: 6,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.40)",
  },
  heartsPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 9999,
    borderWidth: 2,
    borderBottomWidth: 4,
  },
  heartIcon: { fontSize: 14 },
  heartsVal: { fontSize: 15, fontWeight: "800", fontVariant: ["tabular-nums"] },
  content: { paddingHorizontal: 16, paddingBottom: 24, gap: 14 },
  prompt: { fontSize: 22, fontWeight: "800", lineHeight: 29 },
  codeBox: {
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRadius: 20,
    padding: 12,
  },
  codeText: {
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
    fontSize: 12,
    lineHeight: 18,
  },
  playgroundCard: {
    borderWidth: 2,
    borderBottomWidth: 6,
    borderRadius: 24,
    padding: 12,
    gap: 10,
  },
  lensBar: {
    flexDirection: "row",
    borderWidth: 2,
    borderRadius: 20,
    padding: 4,
    gap: 4,
  },
  lensTab: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 12,
    alignItems: "center",
  },
  lensText: { fontSize: 12, fontWeight: "800" },
  lensPanel: {
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 12,
    gap: 4,
  },
  lensMono: {
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
    fontSize: 12,
    fontWeight: "600",
  },
  lensBody: { fontSize: 14, fontWeight: "700", lineHeight: 20 },
  hintBox: {
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRadius: 18,
    padding: 12,
    gap: 3,
  },
  hintTitle: { fontSize: 11, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.4 },
  hintBody: { fontSize: 13, fontWeight: "700", lineHeight: 19 },
  textArea: {
    minHeight: 110,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRadius: 20,
    padding: 14,
    fontSize: 15,
    fontWeight: "700",
    textAlignVertical: "top",
  },
  tileGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  tileBtn: {
    width: "48%",
    flexGrow: 1,
    borderWidth: 2,
    borderRadius: 20,
    padding: 14,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 62,
  },
  tileText: { fontSize: 14, fontWeight: "800", textAlign: "center", lineHeight: 19 },
  tutorStrip: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingTop: 4,
  },
  tutorItem: { alignItems: "center", gap: 4 },
  tutorCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderBottomWidth: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  tutorEmoji: { fontSize: 20 },
  tutorLabel: { fontSize: 12, fontWeight: "800" },
  errText: { fontSize: 12, fontWeight: "700", textAlign: "center" },
  footer: {
    borderTopWidth: 2,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    gap: 10,
  },
  celebrateSheet: {
    borderWidth: 2,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  celebrateText: { fontSize: 16, fontWeight: "800" },
  gradePill: { fontSize: 12, fontWeight: "800", textTransform: "capitalize" },
  checkBtn: {
    borderWidth: 2,
    borderRadius: 20,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  checkShine: {
    position: "absolute",
    top: 6,
    left: 16,
    width: 48,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  checkBtnText: { fontSize: 16, fontWeight: "800", letterSpacing: 0.6 },
});
