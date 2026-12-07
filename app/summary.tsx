import { useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { Animated, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  getChallengeForDate,
  isValidChallengeDateId,
} from '../src/services/challengeService';
import { loadProgress } from '../src/storage/progressStorage';
import type { DailyChallenge, DayResult, RoundOutcome, UserProgressState } from '../src/types/challenge';
import { OutcomeIndicators } from '../src/components/OutcomeIndicators';
import { ChallengeBuddy } from '../src/components/ChallengeBuddy';
import { formatDuelInvitation } from '../src/utils/shareFormatter';

const VALID_OUTCOMES: RoundOutcome[] = ['ok', 'fail', 'skipped'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRoundOutcome(value: unknown): value is RoundOutcome {
  return VALID_OUTCOMES.some((outcome) => outcome === value);
}

function parsePracticeResult(value: string | undefined): DayResult | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!isRecord(parsed)) return null;
    const result = parsed;
    if (
      typeof result.score !== 'number' ||
      typeof result.correctCount !== 'number' ||
      typeof result.totalRounds !== 'number' ||
      typeof result.timeUsedSec !== 'number' ||
      typeof result.mistakesCount !== 'number' ||
      typeof result.completedAt !== 'string' ||
      !Array.isArray(result.outcomePattern) ||
      !result.outcomePattern.every(isRoundOutcome)
    ) return null;
    return {
      score: result.score,
      bonusPoints: typeof result.bonusPoints === 'number' ? result.bonusPoints : 0,
      correctCount: result.correctCount,
      totalRounds: result.totalRounds,
      timeUsedSec: result.timeUsedSec,
      mistakesCount: result.mistakesCount,
      completedAt: result.completedAt,
      outcomePattern: result.outcomePattern,
    };
  } catch (parseError) {
    console.warn('El resultado de práctica del enlace no es válido.', parseError);
    return null;
  }
}

function parseRoundIndexes(value: string | undefined, totalRounds: number): number[] {
  if (!value) return Array.from({ length: totalRounds }, (_, index) => index);
  const indexes = value.split(',').map(Number);
  if (
    indexes.some((index) => !Number.isInteger(index) || index < 0 || index >= totalRounds)
  ) {
    return Array.from({ length: totalRounds }, (_, index) => index);
  }
  return indexes;
}

export default function SummaryScreen() {
  const params = useLocalSearchParams<{
    challengeId?: string;
    mode?: string;
    practiceResult?: string;
    roundIndexes?: string;
    opponentScore?: string;
    opponentTime?: string;
  }>();
  const challengeId =
    params.challengeId && isValidChallengeDateId(params.challengeId)
      ? params.challengeId
      : null;
  const [progress, setProgress] = useState<UserProgressState | null>(null);
  const [challenge, setChallenge] = useState<DailyChallenge | null>(null);
  const [challengeLoading, setChallengeLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);

  const scoreOpacity = useRef(new Animated.Value(0)).current;
  const scoreScale = useRef(new Animated.Value(0.45)).current;
  const scoreOffset = useRef(new Animated.Value(26)).current;

  const streakOpacity = useRef(new Animated.Value(0)).current;
  const streakOffset = useRef(new Animated.Value(20)).current;

  const roundAnims = useRef(
    Array.from({ length: 10 }, () => ({
      opacity: new Animated.Value(0),
      translateY: new Animated.Value(18),
    })),
  ).current;

  useEffect(() => {
    let active = true;
    loadProgress().then((storedProgress) => {
      if (active) setProgress(storedProgress);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setChallengeLoading(true);
    setError(null);
    if (!challengeId) {
      setChallengeLoading(false);
      return () => {
        active = false;
      };
    }

    getChallengeForDate(challengeId)
      .then((dailyChallenge) => {
        if (active) setChallenge(dailyChallenge);
      })
      .catch((loadError: unknown) => {
        console.error('No se pudo cargar el reto para el resumen.', loadError);
        if (active) {
          setError('No se pudo cargar el reto asociado a este resultado.');
        }
      })
      .finally(() => {
        if (active) setChallengeLoading(false);
      });

    return () => {
      active = false;
    };
  }, [challengeId]);

  const practiceResult = useMemo(
    () => parsePracticeResult(params.practiceResult),
    [params.practiceResult],
  );
  const isPractice = params.mode === 'practice' || params.mode === 'retry';
  const result = isPractice
    ? practiceResult ?? undefined
    : challengeId
      ? progress?.resultsByDate[challengeId]
      : undefined;
  const reviewRounds = useMemo(
    () =>
      challenge
        ? parseRoundIndexes(params.roundIndexes, challenge.rounds.length)
            .map((index) => challenge.rounds[index])
            .filter((round) => round !== undefined)
        : [],
    [challenge, params.roundIndexes],
  );
  const failedIndexes =
    result?.outcomePattern.reduce<number[]>(
      (indexes, outcome, index) => (outcome === 'ok' ? indexes : [...indexes, index]),
      [],
    ) ?? [];
  const opponentScore = params.opponentScore && /^\d+$/.test(params.opponentScore)
    ? Number(params.opponentScore)
    : null;
  const opponentTime = params.opponentTime && /^\d+$/.test(params.opponentTime)
    ? Number(params.opponentTime)
    : null;

  const shareDuel = async () => {
    if (!challenge || !result || !challengeId) return;
    setShareError(null);
    try {
      const duelUrl = Linking.createURL('/duel', {
        queryParams: {
          challengeId,
          challengeNumber: String(challenge.number),
          score: String(result.score),
          time: String(result.timeUsedSec),
        },
      });
      await Share.share({
        message: formatDuelInvitation(challenge, result, challengeId, duelUrl),
      });
    } catch (shareFailure) {
      console.error('No se pudo compartir la invitación al duelo.', shareFailure);
      setShareError('No se pudo abrir la opción para compartir.');
    }
  };

  const sharePracticeResult = async () => {
    if (!challenge || !result || !challengeId) return;
    setShareError(null);
    try {
      await Share.share({
        message: `Mi resultado en el Reto Exprés #${String(challenge.number).padStart(3, '0')} del ${challengeId}: ${result.score} puntos en ${result.timeUsedSec}s.`,
      });
    } catch (shareFailure) {
      console.error('No se pudo compartir el resultado de práctica.', shareFailure);
      setShareError('No se pudo abrir la opción para compartir.');
    }
  };

  useEffect(() => {
    if (!result || !challenge) return;

    scoreOpacity.setValue(0);
    scoreScale.setValue(0.45);
    scoreOffset.setValue(26);
    streakOpacity.setValue(0);
    streakOffset.setValue(20);

    const visibleRounds = reviewRounds;
    visibleRounds.forEach((_, idx) => {
      if (roundAnims[idx]) {
        roundAnims[idx].opacity.setValue(0);
        roundAnims[idx].translateY.setValue(18);
      }
    });

    const parallelRoundEntries = visibleRounds.map((_, idx) => {
      const anim = roundAnims[idx];
      if (!anim) return Animated.delay(0);
      return Animated.sequence([
        Animated.delay(idx * 75),
        Animated.parallel([
          Animated.timing(anim.opacity, {
            toValue: 1,
            duration: 260,
            useNativeDriver: true,
          }),
          Animated.timing(anim.translateY, {
            toValue: 0,
            duration: 280,
            useNativeDriver: true,
          }),
        ]),
      ]);
    });

    Animated.sequence([
      Animated.parallel([
        Animated.timing(scoreOpacity, {
          toValue: 1,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(scoreOffset, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.spring(scoreScale, {
          toValue: 1,
          friction: 4,
          tension: 140,
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(streakOpacity, {
          toValue: 1,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(streakOffset, {
          toValue: 0,
          duration: 260,
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel(parallelRoundEntries),
    ]).start();
  }, [
    challenge,
    reviewRounds,
    result,
    roundAnims,
    scoreOffset,
    scoreOpacity,
    scoreScale,
    streakOffset,
    streakOpacity,
  ]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.eyebrow}>RETO EXPRÉS · RESUMEN</Text>
        <Text style={styles.title}>
          {isPractice ? '¡Práctica terminada!' : '¡Partida terminada!'}
        </Text>

        {(!isPractice && progress === null) || challengeLoading ? (
          <Text style={styles.body}>Cargando resultado…</Text>
        ) : result && challenge ? (
          <View style={styles.card}>
            <Text style={styles.challenge}>{challenge.title}</Text>
            <Animated.Text
              style={[
                styles.score,
                {
                  opacity: scoreOpacity,
                  transform: [{ translateY: scoreOffset }, { scale: scoreScale }],
                },
              ]}
            >
              {result.score}
            </Animated.Text>
            <Text style={styles.scoreLabel}>puntos</Text>
            <View style={styles.stats}>
              <SummaryStat
                label="Aciertos"
                value={`${result.correctCount}/${result.totalRounds}`}
              />
              <SummaryStat label="Tiempo" value={`${result.timeUsedSec}s`} />
              <Animated.View
                style={[
                  styles.animatedStat,
                  { opacity: streakOpacity, transform: [{ translateY: streakOffset }] },
                ]}
              >
                <SummaryStat
                  label={isPractice ? 'Racha oficial' : 'Racha actual'}
                  value={isPractice ? 'Sin cambios' : `${progress?.currentStreak ?? 0}`}
                />
              </Animated.View>
            </View>
            <ChallengeBuddy
              mood={
                result.correctCount === result.totalRounds ? 'result' : 'incorrect'
              }
            />
            {result.bonusPoints ? (
              <Text style={styles.bonusLabel}>⚡ +{result.bonusPoints} puntos relámpago</Text>
            ) : null}
            {isPractice && (
              <Text style={styles.practiceNotice}>
                Esta práctica no modifica tu racha ni las estadísticas del reto oficial.
              </Text>
            )}
            <OutcomeIndicators
              outcomes={result.outcomePattern}
              totalRounds={result.totalRounds}
            />
            {opponentScore !== null && opponentTime !== null && (
              <View style={styles.duelCard}>
                <Text style={styles.reviewTitle}>Comparación amistosa</Text>
                <Text style={styles.explanation}>
                  Tu resultado: {result.score} puntos en {result.timeUsedSec}s.
                  {'\n'}Invitación: {opponentScore} puntos en {opponentTime}s.
                  {'\n'}Gana quien consiga más puntos; en empate, quien tarde menos.
                </Text>
              </View>
            )}
            <View style={styles.review}>
              <Text style={styles.reviewTitle}>Repasa las rondas</Text>
              {reviewRounds.slice(0, result.totalRounds).map((round, index) => {
                const intruder = round.options.find(
                  (option) => option.id === round.intruderId,
                );
                const anim = roundAnims[index];
                return (
                  <Animated.View
                    key={round.id}
                    style={[
                      styles.roundReview,
                      anim
                        ? {
                            opacity: anim.opacity,
                            transform: [{ translateY: anim.translateY }],
                          }
                        : undefined,
                    ]}
                  >
                    <Text style={styles.roundCategory}>
                      {index + 1}. {round.category}
                    </Text>
                    <Text style={styles.intruder}>
                      Intruso: {intruder?.label ?? 'No disponible'}
                    </Text>
                    <Text style={styles.explanation}>{round.explanation}</Text>
                  </Animated.View>
                );
              })}
            </View>
          </View>
        ) : (
          <Text style={styles.body}>No encontramos un resultado guardado para este reto.</Text>
        )}

        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {result && challenge && isPractice && opponentScore !== null && opponentTime !== null && (
          <Text style={styles.comparisonResult}>
            {result.score > opponentScore ||
            (result.score === opponentScore && result.timeUsedSec < opponentTime)
              ? '¡Has superado el resultado compartido!'
              : result.score === opponentScore && result.timeUsedSec === opponentTime
                ? '¡Empate perfecto!'
                : '¡Reto aceptado! Puedes intentarlo de nuevo para superar la marca.'}
          </Text>
        )}
        {result && challenge && isPractice && (
          <Pressable
            accessibilityRole="button"
            onPress={() => void sharePracticeResult()}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
          >
            <Text style={styles.primaryButtonText}>Compartir mi resultado con mi amigo</Text>
          </Pressable>
        )}
        {result && challenge && !isPractice && (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => void shareDuel()}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.primaryButtonText}>Invitar a un duelo amistoso</Text>
            </Pressable>
            {failedIndexes.length > 0 && (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push({
                    pathname: '/play',
                    params: {
                      challengeId,
                      mode: 'retry',
                      roundIndexes: failedIndexes.join(','),
                    },
                  })
                }
                style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
              >
                <Text style={styles.retryButtonText}>
                  Revancha: repetir {failedIndexes.length} ronda{failedIndexes.length === 1 ? '' : 's'} fallada{failedIndexes.length === 1 ? '' : 's'}
                </Text>
              </Pressable>
            )}
          </>
        )}
        {shareError && <Text accessibilityRole="alert" style={styles.error}>{shareError}</Text>}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver al inicio"
          onPress={() => router.replace('/')}
          style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
        >
          <Text style={styles.secondaryButtonText}>Volver al inicio</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f4f7f2' },
  container: { flexGrow: 1, justifyContent: 'center', padding: 24, paddingBottom: 32 },
  eyebrow: { color: '#42785a', fontSize: 12, fontWeight: '800', letterSpacing: 1.3 },
  title: { marginTop: 8, color: '#173a2a', fontSize: 30, fontWeight: '800' },
  card: {
    alignItems: 'center',
    marginTop: 24,
    padding: 22,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e1e9e1',
  },
  challenge: { color: '#45574d', fontSize: 15, fontWeight: '700' },
  score: { marginTop: 10, color: '#1e6844', fontSize: 54, fontWeight: '900' },
  scoreLabel: { marginTop: -4, color: '#627267', fontSize: 14 },
  stats: { flexDirection: 'row', width: '100%', marginTop: 24 },
  stat: { flex: 1, alignItems: 'center' },
  animatedStat: { flex: 1 },
  statValue: { color: '#173a2a', fontSize: 19, fontWeight: '800' },
  statLabel: { marginTop: 4, color: '#627267', fontSize: 12, textAlign: 'center' },
  review: { alignSelf: 'stretch', marginTop: 26 },
  reviewTitle: { color: '#173a2a', fontSize: 17, fontWeight: '800', marginBottom: 8 },
  bonusLabel: { marginTop: 10, color: '#805B00', fontSize: 13, fontWeight: '900' },
  practiceNotice: { marginTop: 13, color: '#705CCB', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  duelCard: { alignSelf: 'stretch', marginTop: 18, padding: 14, borderRadius: 14, backgroundColor: '#f0ecff' },
  comparisonResult: { marginTop: 12, color: '#705CCB', fontSize: 15, fontWeight: '900', textAlign: 'center' },
  roundReview: {
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: '#e1e9e1',
  },
  roundCategory: { color: '#42785a', fontSize: 12, fontWeight: '800' },
  intruder: { marginTop: 4, color: '#203d30', fontSize: 14, fontWeight: '700' },
  explanation: { marginTop: 3, color: '#627267', fontSize: 13, lineHeight: 18 },
  body: { marginTop: 24, color: '#45574d', fontSize: 16, lineHeight: 23 },
  secondaryButton: {
    minHeight: 54,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
    paddingHorizontal: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e6844',
  },
  secondaryButtonText: { color: '#1e6844', fontSize: 16, fontWeight: '800' },
  primaryButton: { minHeight: 54, justifyContent: 'center', alignItems: 'center', marginTop: 14, paddingHorizontal: 18, borderRadius: 16, backgroundColor: '#705CCB' },
  primaryButtonText: { color: '#ffffff', fontSize: 15, fontWeight: '800', textAlign: 'center' },
  retryButton: { minHeight: 54, justifyContent: 'center', alignItems: 'center', marginTop: 10, paddingHorizontal: 18, borderRadius: 16, backgroundColor: '#e7efe7' },
  retryButtonText: { color: '#1e6844', fontSize: 14, fontWeight: '800', textAlign: 'center' },
  pressed: { opacity: 0.8 },
  error: { marginTop: 14, color: '#a12d24', fontSize: 14 },
});