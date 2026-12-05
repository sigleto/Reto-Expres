import { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  getChallengeForDate,
  getTodayDateId,
  isValidChallengeDateId,
} from '../src/services/challengeService';
import {
  calculateScore,
  canPlayChallenge,
  evaluateAnswer,
  recordDayResult,
} from '../src/game/engine';
import { loadProgress, saveProgress } from '../src/storage/progressStorage';
import type { DailyChallenge, RoundOutcome, UserProgressState } from '../src/types/challenge';

export default function PlayScreen() {
  const params = useLocalSearchParams<{ challengeId?: string }>();
  const challengeId =
    params.challengeId && isValidChallengeDateId(params.challengeId)
      ? params.challengeId
      : getTodayDateId();
  const [loadedChallenge, setLoadedChallenge] = useState<{
    dateId: string;
    challenge: DailyChallenge;
  } | null>(null);
  const [progress, setProgress] = useState<UserProgressState | null>(null);
  const [roundIndex, setRoundIndex] = useState(0);
  const [remainingSec, setRemainingSec] = useState(60);
  const [outcomes, setOutcomes] = useState<RoundOutcome[]>([]);
  const [mistakesCount, setMistakesCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [feedback, setFeedback] = useState<{ outcome: RoundOutcome; explanation: string } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [challengeError, setChallengeError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const progressRef = useRef<UserProgressState | null>(null);
  const outcomesRef = useRef<RoundOutcome[]>([]);
  const mistakesRef = useRef(0);
  const correctRef = useRef(0);
  const remainingRef = useRef(60);
  const lockedRef = useRef(false);
  const finishingRef = useRef(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    getChallengeForDate(challengeId)
      .then((dailyChallenge) => {
        if (!active) return;
        setLoadedChallenge({ dateId: challengeId, challenge: dailyChallenge });
        setRemainingSec(dailyChallenge.timeLimitSec);
        remainingRef.current = dailyChallenge.timeLimitSec;
      })
      .catch((loadError: unknown) => {
        console.error('No se pudo preparar el reto diario.', loadError);
        if (active) {
          setChallengeError('No se pudo preparar el reto. Vuelve al inicio e inténtalo de nuevo.');
        }
      });
    return () => {
      active = false;
    };
  }, [challengeId]);

  const challenge =
    loadedChallenge?.dateId === challengeId ? loadedChallenge.challenge : null;

  useEffect(() => {
    let active = true;
    loadProgress().then((storedProgress) => {
      if (!active) return;
      progressRef.current = storedProgress;
      setProgress(storedProgress);
    });
    return () => {
      active = false;
    };
  }, []);

  const finishGame = useCallback(
    async (finalOutcomes: RoundOutcome[], finalMistakes: number, finalRemainingSec: number) => {
      if (finishingRef.current) return;
      if (!challenge) return;
      finishingRef.current = true;
      setFinishing(true);
      setError(null);
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);

      try {
        const currentProgress = progressRef.current;
        if (!currentProgress) {
          throw new Error('El progreso todavía no está disponible.');
        }
        if (!canPlayChallenge(currentProgress, challengeId)) {
          router.replace({ pathname: '/summary', params: { challengeId } });
          return;
        }

        const completedOutcomes = Array.from(
          { length: challenge.rounds.length },
          (_, index) => finalOutcomes[index] ?? 'skipped',
        );
        const completedRoundCount = finalOutcomes.length;
        const finalCorrectCount = finalOutcomes.filter((outcome) => outcome === 'ok').length;
        const result = {
          score: calculateScore({
            correctCount: finalCorrectCount,
            remainingSec: finalRemainingSec,
            roundsCompleted: completedRoundCount,
            totalRounds: challenge.rounds.length,
          }),
          correctCount: finalCorrectCount,
          totalRounds: challenge.rounds.length,
          timeUsedSec: challenge.timeLimitSec - finalRemainingSec,
          mistakesCount: finalMistakes,
          outcomePattern: completedOutcomes,
          completedAt: new Date().toISOString(),
        };
        const updatedProgress = recordDayResult(currentProgress, challengeId, result);
        await saveProgress(updatedProgress);
        progressRef.current = updatedProgress;
        router.replace({ pathname: '/summary', params: { challengeId } });
      } catch (finishError) {
        console.error('No se pudo completar el reto.', finishError);
        setError('No se pudo guardar el resultado. Comprueba el almacenamiento e inténtalo de nuevo.');
        finishingRef.current = false;
        setFinishing(false);
      }
    },
    [challenge, challengeId],
  );

  useEffect(() => {
    if (
      challenge === null ||
      progress === null ||
      !canPlayChallenge(progress, challengeId) ||
      finishing ||
      error
    ) return;

    intervalRef.current = setInterval(() => {
      setRemainingSec((current) => {
        const next = Math.max(0, current - 1);
        remainingRef.current = next;
        return next;
      });
    }, 1000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = null;
    };
  }, [challenge, challengeId, error, finishing, progress]);

  useEffect(() => {
    if (
      challenge !== null &&
      remainingSec === 0 &&
      !error &&
      progress !== null &&
      canPlayChallenge(progress, challengeId)
    ) {
      void finishGame(outcomesRef.current, mistakesRef.current, 0);
    }
  }, [challenge, challengeId, error, finishGame, progress, remainingSec]);

  useEffect(() => {
    if (progress !== null && !canPlayChallenge(progress, challengeId)) {
      router.replace({ pathname: '/summary', params: { challengeId } });
    }
  }, [challengeId, progress]);

  useEffect(
    () => () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    },
    [],
  );

  const chooseOption = (optionId: string) => {
    if (
      !challenge ||
      lockedRef.current ||
      finishingRef.current ||
      remainingRef.current <= 0
    ) return;
    const round = challenge.rounds[roundIndex];
    if (!round) return;
    const outcome = evaluateAnswer(round, optionId);
    const nextOutcomes = [...outcomesRef.current, outcome];
    outcomesRef.current = nextOutcomes;
    const nextMistakes = mistakesRef.current + (outcome === 'fail' ? 1 : 0);
    const nextCorrect = correctRef.current + (outcome === 'ok' ? 1 : 0);
    mistakesRef.current = nextMistakes;
    correctRef.current = nextCorrect;
    lockedRef.current = true;
    setOutcomes(nextOutcomes);
    setMistakesCount(nextMistakes);
    setCorrectCount(nextCorrect);
    setFeedback({ outcome, explanation: round.explanation });

    timeoutRef.current = setTimeout(() => {
      setFeedback(null);
      const isFinished =
        nextOutcomes.length >= challenge.rounds.length ||
        nextMistakes >= challenge.maxMistakes ||
        remainingRef.current <= 0;
      if (isFinished) {
        void finishGame(nextOutcomes, nextMistakes, remainingRef.current);
        return;
      }
      setRoundIndex((index) => index + 1);
      lockedRef.current = false;
    }, 1000);
  };

  const round = challenge?.rounds[roundIndex];
  const alreadyCompleted = progress !== null && !canPlayChallenge(progress, challengeId);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerStat}>
            <Text style={styles.headerValue}>{remainingSec}s</Text>
            <Text style={styles.headerLabel}>Tiempo</Text>
          </View>
          <View style={styles.headerStat}>
            <Text style={styles.headerValue}>
              Ronda {Math.min(roundIndex + 1, challenge?.rounds.length ?? 5)}/
              {challenge?.rounds.length ?? 5}
            </Text>
            <Text style={styles.headerLabel}>Progreso</Text>
          </View>
          <View style={styles.headerStat}>
            <Text style={styles.headerValue}>
              Fallos: {mistakesCount}/{challenge?.maxMistakes ?? 2}
            </Text>
            <Text style={styles.headerLabel}>Vidas</Text>
          </View>
        </View>

        {challengeError ? (
          <Text accessibilityRole="alert" style={styles.error}>{challengeError}</Text>
        ) : progress === null || challenge === null ? (
          <Text style={styles.message}>Preparando la partida…</Text>
        ) : alreadyCompleted ? (
          <View style={styles.messageCard}>
            <Text style={styles.message}>Este reto ya está completado.</Text>
            <ActionButton
              label="Ver resumen"
              onPress={() =>
                router.replace({ pathname: '/summary', params: { challengeId } })
              }
            />
          </View>
        ) : round ? (
          <>
            <View style={styles.promptCard}>
              <Text style={styles.category}>{round.category}</Text>
              <Text style={styles.prompt}>{round.prompt}</Text>
            </View>

            {round.options.map((option, index) => (
              <Pressable
                key={option.id}
                accessibilityRole="button"
                accessibilityLabel={`Opción ${String.fromCharCode(65 + index)}: ${option.label}`}
                disabled={feedback !== null || finishing}
                onPress={() => chooseOption(option.id)}
                style={({ pressed }) => [
                  styles.option,
                  pressed && styles.optionPressed,
                  feedback && outcomes[outcomes.length - 1] === 'ok' &&
                    option.id === round.intruderId && styles.correctOption,
                ]}
              >
                <Text style={styles.optionIndex}>{String.fromCharCode(65 + index)}</Text>
                <Text style={styles.optionLabel} numberOfLines={4}>{option.label}</Text>
              </Pressable>
            ))}

            {feedback && (
              <View
                accessibilityLiveRegion="polite"
                style={[
                  styles.feedback,
                  feedback.outcome === 'ok' ? styles.feedbackOk : styles.feedbackFail,
                ]}
              >
                <Text style={styles.feedbackTitle}>
                  {feedback.outcome === 'ok' ? '¡Correcto!' : 'No era esa'}
                </Text>
                <Text style={styles.feedbackText}>{feedback.explanation}</Text>
              </View>
            )}
          </>
        ) : null}

        {error && (
          <>
            <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
            <ActionButton
              label="Reintentar guardado"
              onPress={() =>
                void finishGame(
                  outcomesRef.current,
                  mistakesRef.current,
                  remainingRef.current,
                )
              }
            />
          </>
        )}
        {finishing && <Text style={styles.message}>Guardando resultado…</Text>}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Salir al inicio"
          onPress={() => router.replace('/')}
          style={styles.exitButton}
        >
          <Text style={styles.exitText}>Salir al inicio</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function ActionButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.actionButton}
    >
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f4f7f2' },
  container: { flexGrow: 1, padding: 20, paddingBottom: 28 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#e7efe7',
  },
  headerStat: { alignItems: 'center', flex: 1 },
  headerValue: { color: '#173a2a', fontSize: 16, fontWeight: '800' },
  headerLabel: { marginTop: 3, color: '#627267', fontSize: 12 },
  promptCard: {
    marginTop: 28,
    marginBottom: 14,
    padding: 20,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e1e9e1',
  },
  category: { color: '#42785a', fontSize: 13, fontWeight: '800', textTransform: 'uppercase' },
  prompt: { marginTop: 10, color: '#173a2a', fontSize: 22, lineHeight: 29, fontWeight: '800' },
  option: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    paddingHorizontal: 16,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#d9e3da',
    backgroundColor: '#ffffff',
  },
  optionPressed: { backgroundColor: '#edf4ee' },
  correctOption: { borderColor: '#1e6844', backgroundColor: '#e1f1e5' },
  optionIndex: {
    width: 30,
    height: 30,
    overflow: 'hidden',
    borderRadius: 15,
    color: '#315f45',
    backgroundColor: '#e7efe7',
    textAlign: 'center',
    textAlignVertical: 'center',
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 30,
  },
  optionLabel: { flex: 1, marginLeft: 12, color: '#203d30', fontSize: 16, lineHeight: 22 },
  feedback: { marginTop: 14, padding: 16, borderRadius: 16 },
  feedbackOk: { backgroundColor: '#e1f1e5' },
  feedbackFail: { backgroundColor: '#fae8e5' },
  feedbackTitle: { color: '#173a2a', fontSize: 17, fontWeight: '800' },
  feedbackText: { marginTop: 5, color: '#45574d', fontSize: 14, lineHeight: 20 },
  message: { marginTop: 24, color: '#45574d', fontSize: 16, textAlign: 'center' },
  messageCard: { marginTop: 24 },
  actionButton: {
    minHeight: 54,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
    borderRadius: 15,
    backgroundColor: '#1e6844',
  },
  actionText: { color: '#ffffff', fontSize: 16, fontWeight: '800' },
  error: { marginTop: 16, color: '#a12d24', fontSize: 14, lineHeight: 20 },
  exitButton: { alignSelf: 'center', padding: 14, marginTop: 14 },
  exitText: { color: '#315f45', fontSize: 14, fontWeight: '700' },
});
