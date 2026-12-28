import { useEffect, useMemo, useRef, useState } from "react";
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
import { useResponsive } from "@/hooks/useResponsive";
import { getNextDrill, type DrillResultUpdate } from "@/services/lessonEngine";
import {
  getHintOrAnalogy,
  gradeExplanation,
  postCohortActivity,
  speakText,
} from "@/services/sarvamClient";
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
  const { isPhone } = useResponsive();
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

  const [prevDrillId, setPrevDrillId] = useState(drill.id);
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
  const advancingRef = useRef(false);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) {
        clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }
    };
  }, []);

  // Reset all transient drill state cleanly whenever drill.id changes.
  if (prevDrillId !== drill.id) {
    setPrevDrillId(drill.id);
    setLens(preferredVisualMode);
    setSelectedOptionId(null);
    setExplanation("");
    setHintsUsed(0);
    setHintText(null);
    setHintLoading(false);
    setSubmitting(false);
    setSpeaking(false);
    setGradeInfo(null);
    setOutcome(null);
    setFeedbackError(null);
  }

  const isExplain = drill.type === "explain_check";
  const isRecoveryDrill =
    weakQueue.includes(drill.id) ||
    (drill.remediationFor ? weakQueue.includes(drill.remediationFor) : false);
  const outOfHearts = hearts <= 0 && !isRecoveryDrill && !outcome;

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
    if (speaking) return;
    setSpeaking(true);
    setFeedbackError(null);
    const res = await speakText({ text: textToSpeak, language });
    setSpeaking(false);
    if (res.ok) {
      if (res.data.cachedUri) {
        await audio.playUri(res.data.cachedUri);
      } else if (res.data.audioBase64) {
        await audio.playBase64Wav(`speak:${language}:${textToSpeak}`, res.data.audioBase64);
      }
    } else {
      setFeedbackError(res.error.message);
    }
  };

  const handleVoiceToggle = async () => {
    if (audio.isRecording) {
      const res = await audio.stopAndTranscribe();
      if (res.transcript) {
        setExplanation((prev) => (prev ? `${prev} ${res.transcript}` : res.transcript));
      } else if (res.error) {
        setFeedbackError(res.error);
      }
    } else {
      await audio.startRecording();
    }
  };

  const maybePostMilestone = (correct: boolean, result: DrillResultUpdate) => {
    if (!correct || (!drill.isBoss && !result.heartRecovered)) return;
    const name = useRacoStore.getState().learnerName;
    void postCohortActivity({
      icon: drill.isBoss ? "🏆" : "❤️",
      tone: drill.isBoss ? "emerald" : "coral",
      text: drill.isBoss
        ? `${name} cleared ${drill.concept.replace(/_/g, " ")} boss drill.`
        : `${name} recovered a heart on ${drill.concept.replace(/_/g, " ")}.`,
    });
  };

  const handleSubmit = async () => {
    if (outcome) return;
    setFeedbackError(null);

    if (!isExplain) {
      if (!selectedOptionId) return;
      const correct = selectedOptionId === drill.answer;
      const result = recordDrillResult(drill, { correct, hintsUsed });
      setOutcome({ correct, result });
      maybePostMilestone(correct, result);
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
      maybePostMilestone(correct, result);
    } else {
      const correct = trimmed.length >= 16;
      const result = recordDrillResult(drill, { correct, hintsUsed });
      setFeedbackError(`Graded locally (${gradeRes.error.kind}): ${gradeRes.error.message}`);
      setOutcome({ correct, result });
      maybePostMilestone(correct, result);
    }
  };

  const handleNext = () => {
    if (advancingRef.current) return;
    advancingRef.current = true;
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
    setLens(preferredVisualMode);
    setSelectedOptionId(null);
    setExplanation("");
    setHintsUsed(0);
    setHintText(null);
    setGradeInfo(null);
    setOutcome(null);
    setFeedbackError(null);
    router.replace({ pathname: "/lesson", params: { drillId: next.id } });
    // Release guard after route transition tick so rapid double-taps cannot skip a drill.
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = setTimeout(() => {
      advancingRef.current = false;
      advanceTimerRef.current = null;
    }, 300);
  };

  const canCheck = !outOfHearts && (isExplain ? explanation.trim().length > 0 : Boolean(selectedOptionId));

  return (
    <SafeAreaView
      style={[
        styles.safe,
        { backgroundColor: isPhone ? colors.canvas : colors.canvasGrid },
      ]}
    >
      <KeyboardAvoidingView
        style={[styles.flex, !isPhone && styles.cardOuter]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={[
            styles.lessonShell,
            !isPhone && [
              styles.lessonCard,
              {
                backgroundColor: colors.canvas,
                borderColor: colors.border,
              },
            ],
          ]}
        >
        {/* Top Bar: X, Plump Glossy Progress Bar, Coral Heart Pill */}
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Close lesson"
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
            <Text style={[styles.heartsVal, { color: colors.coralText }]}>
              {hearts}
            </Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {outOfHearts ? (
            <View
              style={[
                styles.hintBox,
                { backgroundColor: colors.coralSoft, borderColor: colors.coralBorder },
              ]}
            >
              <Text style={[styles.hintTitle, { color: colors.coralText }]}>
                Out of hearts
              </Text>
              <Text style={[styles.hintBody, { color: colors.coralText }]}>
                Wait for your next heart refill or complete a weak-queue recovery drill in Quests to earn +1 heart.
              </Text>
            </View>
          ) : null}

          <Text style={[styles.prompt, { color: colors.text }]}>{drill.prompt}</Text>

          {drill.codeSnippet ? (
            <View
              style={[
                styles.codeBox,
                { backgroundColor: colors.codeBg, borderColor: colors.border },
              ]}
            >
              <Text selectable style={[styles.codeText, { color: colors.codeText }]}>{drill.codeSnippet}</Text>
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
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`${tab.label} view`}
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
                          { color: active ? colors.textOnAccent : colors.textSecondary },
                        ]}
                      >
                        {tab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {lens === "diagram" && drill.visualization ? (
                <DrillVisualizer key={drill.id} visualization={drill.visualization} />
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
              <Text style={[styles.hintTitle, { color: colors.amberText }]}>
                Coach ({language})
              </Text>
              <Text style={[styles.hintBody, { color: colors.amberText }]}>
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
                    accessibilityRole="button"
                    accessibilityLabel={opt.label}
                    accessibilityState={{ selected, disabled: Boolean(outcome) }}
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
            <Pressable
              onPress={() => handleRequestHint("hint")}
              disabled={hintLoading}
              accessibilityRole="button"
              accessibilityLabel="Get a hint"
              accessibilityState={{ disabled: hintLoading }}
              style={styles.tutorItem}
            >
              <View style={[styles.tutorCircle, { backgroundColor: colors.amberSoft, borderColor: colors.amberBorder }]}>
                <Text style={styles.tutorEmoji}>💡</Text>
              </View>
              <Text style={[styles.tutorLabel, { color: colors.text }]}>Hint</Text>
            </Pressable>

            <Pressable
              onPress={() => handleRequestHint("analogy")}
              disabled={hintLoading}
              accessibilityRole="button"
              accessibilityLabel="Get an analogy"
              accessibilityState={{ disabled: hintLoading }}
              style={styles.tutorItem}
            >
              <View style={[styles.tutorCircle, { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder }]}>
                <Text style={styles.tutorEmoji}>✨</Text>
              </View>
              <Text style={[styles.tutorLabel, { color: colors.text }]}>Analogy</Text>
            </Pressable>

            {isExplain ? (
              <Pressable
                onPress={handleVoiceToggle}
                disabled={Boolean(outcome)}
                accessibilityRole="button"
                accessibilityLabel={audio.isRecording ? "Stop recording" : "Speak answer"}
                accessibilityState={{ disabled: Boolean(outcome) }}
                style={styles.tutorItem}
              >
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
            ) : null}

            <Pressable
              onPress={() => {
                if (audio.isPlaying) {
                  audio.stopPlayback();
                } else {
                  handleSpeakPrompt(drill.prompt);
                }
              }}
              disabled={speaking}
              accessibilityRole="button"
              accessibilityLabel={audio.isPlaying ? "Stop audio playback" : "Listen to prompt"}
              accessibilityState={{ disabled: speaking }}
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
                    color: outcome.correct ? colors.emeraldText : colors.coralText,
                  },
                ]}
              >
                {outcome.correct
                  ? `✓ Awesome! +${outcome.result.xpEarned} XP${outcome.result.heartRecovered ? " · +1 ❤️" : ""}`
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
              <Text
                style={[
                  styles.checkBtnText,
                  {
                    color: outcome || canCheck ? colors.textOnAccent : colors.textMuted,
                  },
                ]}
              >
                {outcome ? "Continue" : "Check"}
              </Text>
            </Pressable>
          )}
        </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, overflow: "hidden" },
  flex: { flex: 1 },
  cardOuter: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  lessonShell: {
    flex: 1,
    width: "100%",
  },
  lessonCard: {
    maxWidth: 680,
    maxHeight: "100%",
    width: "100%",
    alignSelf: "center",
    borderRadius: 28,
    borderWidth: 2,
    borderBottomWidth: 6,
    overflow: "hidden",
  },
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
    fontFamily: Platform.select({
      web: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
      ios: "Menlo",
      android: "monospace",
      default: "monospace",
    }),
    fontSize: 12,
    lineHeight: 18,
  },
  playgroundCard: {
    borderWidth: 1.5,
    borderRadius: 18,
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
  checkBtnText: { fontSize: 16, fontWeight: "800", letterSpacing: 0.2 },
});
