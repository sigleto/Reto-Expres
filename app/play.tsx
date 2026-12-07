import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { createSoundEffects, type SoundEffects } from '../src/utils/soundEffects';
import type { DailyChallenge, RoundOutcome, UserProgressState } from '../src/types/challenge';
import { ChallengeBuddy } from '../src/components/ChallengeBuddy';

const SOUND_PREFERENCE_KEY = '@reto-expres/sounds-enabled';
const GAME_TIME_LIMIT_SEC = 90;
const LIGHTNING_TIME_LIMIT_SEC = 8;

function parseRoundIndexes(value: string | undefined, totalRounds: number): number[] {
  if (!value) return Array.from({ length: totalRounds }, (_, index) => index);
  const indexes = value.split(',').map(Number);
  if (
    indexes.length === 0 ||
    indexes.some((index) => !Number.isInteger(index) || index < 0 || index >= totalRounds)
  ) {
    return Array.from({ length: totalRounds }, (_, index) => index);
  }
  return indexes;
}

export default function PlayScreen() {
  const params = useLocalSearchParams<{
    challengeId?: string;
    mode?: string;
    roundIndexes?: string;
    opponentScore?: string;
    opponentTime?: string;
  }>();
  const challengeId =
    params.challengeId && isValidChallengeDateId(params.challengeId)
      ? params.challengeId
      : getTodayDateId();
  const isPractice = params.mode === 'practice' || params.mode === 'retry';
  const isRetry = params.mode === 'retry';
  const [loadedChallenge, setLoadedChallenge] = useState<{
    dateId: string;
    challenge: DailyChallenge;
  } | null>(null);
  const [progress, setProgress] = useState<UserProgressState | null>(null);
  const [roundIndex, setRoundIndex] = useState(0);
  const [remainingSec, setRemainingSec] = useState(GAME_TIME_LIMIT_SEC);
  const [lightningRemainingSec, setLightningRemainingSec] = useState<number | null>(null);
  const [outcomes, setOutcomes] = useState<RoundOutcome[]>([]);
  const [mistakesCount, setMistakesCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ outcome: RoundOutcome; explanation: string } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [challengeError, setChallengeError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const progressRef = useRef<UserProgressState | null>(null);
  const outcomesRef = useRef<RoundOutcome[]>([]);
  const mistakesRef = useRef(0);
  const correctRef = useRef(0);
  const remainingRef = useRef(GAME_TIME_LIMIT_SEC);
  const lightningBonusesRef = useRef(0);
  const lockedRef = useRef(false);
  const feedbackActiveRef = useRef(false);
  const finishingRef = useRef(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const soundEnabledRef = useRef(true);
  const soundEffectsRef = useRef<SoundEffects | null>(null);

  const roundOpacity = useRef(new Animated.Value(0)).current;
  const roundOffset = useRef(new Animated.Value(28)).current;
  const roundScale = useRef(new Animated.Value(0.68)).current;

  const feedbackTitleScale = useRef(new Animated.Value(0.45)).current;
  const feedbackTitleOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    soundEffectsRef.current = createSoundEffects();
    return () => {
      soundEffectsRef.current?.dispose();
      soundEffectsRef.current = null;
    };
  }, []);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(SOUND_PREFERENCE_KEY)
      .then((storedValue) => {
        if (!active || storedValue === null) return;
        const enabled = storedValue === 'true';
        soundEnabledRef.current = enabled;
        setSoundEnabled(enabled);
      })
      .catch((loadError: unknown) => {
        console.error('No se pudo leer la preferencia de sonido.', loadError);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    getChallengeForDate(challengeId)
      .then((dailyChallenge) => {
        if (!active) return;
        setLoadedChallenge({ dateId: challengeId, challenge: dailyChallenge });
        setRemainingSec(GAME_TIME_LIMIT_SEC);
        remainingRef.current = GAME_TIME_LIMIT_SEC;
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

  const fullChallenge =
    loadedChallenge?.dateId === challengeId ? loadedChallenge.challenge : null;
  const selectedRoundIndexes = useMemo(
    () =>
      fullChallenge
        ? parseRoundIndexes(params.roundIndexes, fullChallenge.rounds.length)
        : [],
    [fullChallenge, params.roundIndexes],
  );
  const challenge = useMemo(
    () =>
      fullChallenge
        ? {
            ...fullChallenge,
            rounds: selectedRoundIndexes
              .map((index) => fullChallenge.rounds[index])
              .filter((round) => round !== undefined),
          }
        : null,
    [fullChallenge, selectedRoundIndexes],
  );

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

      if (soundEnabledRef.current) {
        soundEffectsRef.current?.playFinish();
      }

      try {
        const currentProgress = progressRef.current;
        if (!currentProgress) {
          throw new Error('El progreso todavía no está disponible.');
        }
        if (!isPractice && !canPlayChallenge(currentProgress, challengeId)) {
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
            lightningBonuses: lightningBonusesRef.current,
          }),
          bonusPoints: lightningBonusesRef.current * 100,
          correctCount: finalCorrectCount,
          totalRounds: challenge.rounds.length,
          timeUsedSec: GAME_TIME_LIMIT_SEC - finalRemainingSec,
          mistakesCount: finalMistakes,
          outcomePattern: completedOutcomes,
          completedAt: new Date().toISOString(),
        };
        if (isPractice) {
          router.replace({
            pathname: '/summary',
            params: {
              challengeId,
              mode: 'practice',
              practiceResult: JSON.stringify(result),
              roundIndexes: selectedRoundIndexes.join(','),
              opponentScore: params.opponentScore,
              opponentTime: params.opponentTime,
            },
          });
          return;
        }
        const updatedProgress = recordDayResult(currentProgress, challengeId, result);
        await saveProgress(updatedProgress);
        progressRef.current = updatedProgress;
        if (soundEnabledRef.current) {
        soundEffectsRef.current?.playFinish();
        await new Promise((resolve) => setTimeout(resolve, 550));
      }
        router.replace({ pathname: '/summary', params: { challengeId } });
      } catch (finishError) {
        console.error('No se pudo completar el reto.', finishError);
        setError('No se pudo guardar el resultado. Comprueba el almacenamiento e inténtalo de nuevo.');
        finishingRef.current = false;
        setFinishing(false);
      }
    },
    [challenge, challengeId, isPractice, params.opponentScore, params.opponentTime, selectedRoundIndexes],
  );

  useEffect(() => {
    if (
      challenge === null ||
      progress === null ||
      (!isPractice && !canPlayChallenge(progress, challengeId)) ||
      feedback !== null ||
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
  }, [challenge, challengeId, error, feedback, finishing, isPractice, progress]);

  useEffect(() => {
    if (
      challenge !== null &&
      remainingSec === 0 &&
      !error &&
      progress !== null &&
      (isPractice || canPlayChallenge(progress, challengeId))
    ) {
      void finishGame(outcomesRef.current, mistakesRef.current, 0);
    }
  }, [challenge, challengeId, error, finishGame, isPractice, progress, remainingSec]);

  useEffect(() => {
    if (!isPractice && progress !== null && !canPlayChallenge(progress, challengeId)) {
      router.replace({ pathname: '/summary', params: { challengeId } });
    }
  }, [challengeId, isPractice, progress]);

  useEffect(
    () => () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    },
    [],
  );

  useEffect(() => {
    roundOpacity.setValue(0);
    roundOffset.setValue(28);
    roundScale.setValue(0.68);
    Animated.parallel([
      Animated.timing(roundOpacity, {
        toValue: 1,
        duration: 280,
        useNativeDriver: true,
      }),
      Animated.timing(roundOffset, {
        toValue: 0,
        duration: 320,
        useNativeDriver: true,
      }),
      Animated.spring(roundScale, {
        toValue: 1,
        friction: 5,
        tension: 130,
        useNativeDriver: true,
      }),
    ]).start();
  }, [roundIndex, roundOffset, roundOpacity, roundScale]);

  useEffect(() => {
    if (!feedback) return;
    feedbackTitleScale.setValue(0.45);
    feedbackTitleOpacity.setValue(0);
    Animated.parallel([
      Animated.timing(feedbackTitleOpacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.spring(feedbackTitleScale, {
          toValue: 1.14,
          friction: 4,
          tension: 180,
          useNativeDriver: true,
        }),
        Animated.spring(feedbackTitleScale, {
          toValue: 1,
          friction: 6,
          tension: 140,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [feedback, feedbackTitleOpacity, feedbackTitleScale]);

  const toggleSound = () => {
    const enabled = !soundEnabledRef.current;
    soundEnabledRef.current = enabled;
    setSoundEnabled(enabled);
    AsyncStorage.setItem(SOUND_PREFERENCE_KEY, String(enabled)).catch((saveError: unknown) => {
      console.error('No se pudo guardar la preferencia de sonido.', saveError);
    });
  };

  const advanceAfterFeedback = useCallback(() => {
    if (!challenge || !feedbackActiveRef.current) return;
    feedbackActiveRef.current = false;
    setSelectedOptionIds([]);
    setLightningRemainingSec(null);
    setFeedback(null);
    if (
      outcomesRef.current.length >= challenge.rounds.length ||
      remainingRef.current <= 0
    ) {
      void finishGame(
        outcomesRef.current,
        mistakesRef.current,
        remainingRef.current,
      );
      return;
    }
    setRoundIndex((index) => index + 1);
    lockedRef.current = false;
  }, [challenge, finishGame]);

  const submitAnswer = useCallback(
    (selected: string | string[] | null, timedOut = false) => {
      if (
        !challenge ||
        lockedRef.current ||
        finishingRef.current ||
        remainingRef.current <= 0
      ) return;
      const currentRound = challenge.rounds[roundIndex];
      if (!currentRound) return;
      const outcome = evaluateAnswer(currentRound, selected);
      if (currentRound.mechanic === 'lightning' && outcome === 'ok') {
        lightningBonusesRef.current += 1;
      }
      const nextOutcomes = [...outcomesRef.current, outcome];
      outcomesRef.current = nextOutcomes;
      const nextMistakes = mistakesRef.current + (outcome === 'fail' ? 1 : 0);
      const nextCorrect = correctRef.current + (outcome === 'ok' ? 1 : 0);
      mistakesRef.current = nextMistakes;
      correctRef.current = nextCorrect;
      lockedRef.current = true;
      feedbackActiveRef.current = true;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setOutcomes(nextOutcomes);
      setMistakesCount(nextMistakes);
      setCorrectCount(nextCorrect);
      setLightningRemainingSec(null);
      setFeedback({
        outcome,
        explanation: timedOut
          ? `Se acabó el tiempo relámpago. ${currentRound.explanation}`
          : currentRound.explanation,
      });

      if (soundEnabledRef.current) {
        if (outcome === 'ok') soundEffectsRef.current?.playCorrect();
        else soundEffectsRef.current?.playIncorrect();
      }
    },
    [challenge, roundIndex],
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
    if (round.mechanic === 'triple') {
      setSelectedOptionIds((current) =>
        current.includes(optionId)
          ? current.filter((id) => id !== optionId)
          : current.length < 3
            ? [...current, optionId]
            : current,
      );
      return;
    }
    submitAnswer(optionId);
  };

  const round = challenge?.rounds[roundIndex];
  const alreadyCompleted =
    !isPractice && progress !== null && !canPlayChallenge(progress, challengeId);

  useEffect(() => {
    if (round?.mechanic !== 'lightning' || feedback || finishing) {
      setLightningRemainingSec(null);
      return;
    }

    setLightningRemainingSec(LIGHTNING_TIME_LIMIT_SEC);
    const timer = setInterval(() => {
      setLightningRemainingSec((current) => {
        const next = Math.max(0, (current ?? LIGHTNING_TIME_LIMIT_SEC) - 1);
        if (next === 0) {
          setTimeout(() => submitAnswer(null, true), 0);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [feedback, finishing, round, submitAnswer]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        {isPractice && (
          <Text style={styles.practiceBanner}>
            {isRetry
              ? 'REVANCHA · SOLO RONDAS FALLADAS · SIN CAMBIOS EN TUS ESTADÍSTICAS'
              : 'MODO PRÁCTICA · SIN CAMBIOS EN TU RACHA NI ESTADÍSTICAS'}
          </Text>
        )}
        <View style={styles.header}>
          <View style={styles.headerStat}>
            <Text numberOfLines={1} style={styles.headerValue}>{remainingSec}s</Text>
            <Text style={styles.headerLabel}>Tiempo</Text>
          </View>
          <View style={styles.headerStat}>
            <Text numberOfLines={1} style={styles.headerValue}>
              Ronda {Math.min(roundIndex + 1, challenge?.rounds.length ?? 5)}/
              {challenge?.rounds.length ?? 5}
            </Text>
            <Text style={styles.headerLabel}>Progreso</Text>
          </View>
          <View style={styles.headerStat}>
            <Text numberOfLines={1} style={styles.headerValue}>
              Fallos: {mistakesCount}
            </Text>
            <Text style={styles.headerLabel}>Errores</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={soundEnabled ? 'Silenciar sonidos' : 'Activar sonidos'}
            accessibilityState={{ selected: soundEnabled }}
            onPress={toggleSound}
            style={styles.soundButton}
          >
            <Text style={styles.soundIcon}>{soundEnabled ? '♫' : '♪̸'}</Text>
            <Text style={styles.soundLabel}>{soundEnabled ? 'Sonido' : 'Silencio'}</Text>
          </Pressable>
        </View>
        {round?.mechanic === 'lightning' && lightningRemainingSec !== null && (
          <View style={styles.lightningBanner}>
            <Text style={styles.lightningText}>
            ⚡ RONDA RELÁMPAGO · {lightningRemainingSec}s · +100 PTS
            </Text>
          </View>
        )}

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
            <Animated.View
              style={[
                styles.promptCard,
                {
                  opacity: roundOpacity,
                  transform: [{ translateY: roundOffset }, { scale: roundScale }],
                },
              ]}
            >
              <Text style={styles.category}>{round.category}</Text>
              {round.mechanic === 'triple' && (
                <Text style={styles.mechanicTag}>MARCA LAS 3 OPCIONES QUE ENCAJAN</Text>
              )}
              {round.mechanic === 'lightning' && (
                <Text style={styles.mechanicTag}>¡RESPONDE ANTES DE QUE ACABE EL TIEMPO!</Text>
              )}
              <Text style={styles.prompt}>
                {round.mechanic === 'triple'
                  ? `Deja sin marcar la excepción que responde a la consigna:\n${round.prompt}`
                  : round.prompt}
              </Text>
            </Animated.View>

            {round.options.map((option, index) => (
              <Pressable
                key={option.id}
                accessibilityRole="button"
                accessibilityLabel={`Opción ${String.fromCharCode(65 + index)}: ${option.label}`}
                accessibilityState={{ selected: selectedOptionIds.includes(option.id) }}
                disabled={feedback !== null || finishing}
                onPress={() => chooseOption(option.id)}
                style={({ pressed }) => [
                  styles.option,
                  pressed && styles.optionPressed,
                  selectedOptionIds.includes(option.id) && styles.selectedOption,
                  feedback &&
                    (round.mechanic === 'triple'
                      ? round.correctOptionIds?.includes(option.id) ??
                        option.id !== round.intruderId
                      : option.id === round.intruderId) &&
                    styles.correctOption,
                ]}
              >
                <Text style={styles.optionIndex}>{String.fromCharCode(65 + index)}</Text>
                <Text style={styles.optionLabel} numberOfLines={4}>{option.label}</Text>
              </Pressable>
            ))}

            {round.mechanic === 'triple' && !feedback && (
              <ActionButton
                label={`Comprobar ${selectedOptionIds.length}/3`}
                onPress={() => submitAnswer(selectedOptionIds)}
                disabled={selectedOptionIds.length !== 3}
              />
            )}

            {round.mechanic === 'triple' && (
              <Text style={styles.selectionHint}>
                Toca cada opción para marcarla. Elige exactamente tres.
              </Text>
            )}
            <ChallengeBuddy
              mood={
                feedback?.outcome === 'ok'
                  ? 'correct'
                  : feedback?.outcome === 'fail'
                    ? 'incorrect'
                    : 'idle'
              }
            />
            {feedback && (
              <View
                accessibilityLiveRegion="polite"
                style={[
                  styles.feedback,
                  feedback.outcome === 'ok' ? styles.feedbackOk : styles.feedbackFail,
                ]}
              >
                <Animated.Text
                  style={[
                    styles.feedbackTitle,
                    {
                      opacity: feedbackTitleOpacity,
                      transform: [{ scale: feedbackTitleScale }],
                    },
                  ]}
                >
                  {feedback.outcome === 'ok'
                    ? '¡Correcto!'
                    : feedback.outcome === 'skipped'
                      ? '¡Se acabó el tiempo!'
                      : 'No era esa'}
                </Animated.Text>
                <Text style={styles.feedbackText}>{feedback.explanation}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Siguiente ronda"
                  onPress={advanceAfterFeedback}
                  style={styles.nextButton}
                >
                  <Text style={styles.nextButtonText}>
                    {outcomes.length >= (challenge?.rounds.length ?? 5)
                      ? 'Ver resumen'
                      : 'Siguiente ronda'}
                  </Text>
                </Pressable>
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

function ActionButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={[styles.actionButton, disabled && styles.actionButtonDisabled]}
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
  practiceBanner: {
    marginBottom: 10,
    color: '#705CCB',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  headerStat: { alignItems: 'center', flex: 1 },
  soundButton: { alignItems: 'center', justifyContent: 'center', minWidth: 40, paddingLeft: 3 },
  soundIcon: { color: '#315f45', fontSize: 20, fontWeight: '800' },
  soundLabel: { marginTop: 1, color: '#627267', fontSize: 10, fontWeight: '700' },
  headerValue: { color: '#173a2a', fontSize: 13, fontWeight: '800' },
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
  mechanicTag: {
    marginTop: 12,
    color: '#705CCB',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  lightningBanner: {
    marginTop: 12,
    padding: 11,
    borderRadius: 13,
    backgroundColor: '#FFF2C9',
  },
  lightningText: { color: '#805B00', fontSize: 13, fontWeight: '900', textAlign: 'center' },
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
  selectedOption: { borderColor: '#705CCB', backgroundColor: '#f0ecff' },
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
  selectionHint: { marginTop: 8, color: '#627267', fontSize: 12, textAlign: 'center' },
  feedback: { marginTop: 14, padding: 16, borderRadius: 16 },
  feedbackOk: { backgroundColor: '#e1f1e5' },
  feedbackFail: { backgroundColor: '#fae8e5' },
  feedbackTitle: { color: '#173a2a', fontSize: 17, fontWeight: '800' },
  feedbackText: { marginTop: 5, color: '#45574d', fontSize: 14, lineHeight: 20 },
  nextButton: {
    alignSelf: 'flex-end',
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#ffffff',
  },
  nextButtonText: { color: '#1e6844', fontSize: 14, fontWeight: '800' },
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
  actionButtonDisabled: { opacity: 0.45 },
  actionText: { color: '#ffffff', fontSize: 16, fontWeight: '800' },
  error: { marginTop: 16, color: '#a12d24', fontSize: 14, lineHeight: 20 },
  exitButton: { alignSelf: 'center', padding: 14, marginTop: 14 },
  exitText: { color: '#315f45', fontSize: 14, fontWeight: '700' },
});