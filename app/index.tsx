import { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Link, router, useFocusEffect } from 'expo-router';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getChallengeForDate, getTodayDateId } from '../src/services/challengeService';
import type { DailyChallenge, DayResult, UserProgressState } from '../src/types/challenge';
import { formatDate } from '../src/utils/date';
import { loadProgress } from '../src/storage/progressStorage';

function outcomePattern(result: DayResult): string {
  return Array.from({ length: result.totalRounds }, (_, index) => {
    const outcome = result.outcomePattern[index];
    return outcome === 'ok' ? '🟩' : outcome === 'fail' ? '🟥' : '⬜';
  }).join('');
}

export default function HomeScreen() {
  const [today, setToday] = useState(getTodayDateId);
  const [loadedChallenge, setLoadedChallenge] = useState<{
    dateId: string;
    challenge: DailyChallenge;
  } | null>(null);
  const [loadingChallenge, setLoadingChallenge] = useState(true);
  const [progress, setProgress] = useState<UserProgressState | null>(null);
  const challengeRequestId = useRef(0);

  useEffect(() => {
    let active = true;
    loadProgress().then((storedProgress) => {
      if (active) {
        setProgress(storedProgress);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      const refreshChallenge = () => {
        const dateId = getTodayDateId();
        const requestId = ++challengeRequestId.current;
        setToday(dateId);
        setLoadingChallenge(true);
        void getChallengeForDate(dateId)
          .then((challenge) => {
            if (active && requestId === challengeRequestId.current) {
              setLoadedChallenge({ dateId, challenge });
              setLoadingChallenge(false);
            }
          })
          .catch((error: unknown) => {
            console.error('No se pudo preparar el reto del día.', error);
            if (active && requestId === challengeRequestId.current) {
              setLoadingChallenge(false);
            }
          });
      };

      refreshChallenge();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') refreshChallenge();
      });

      return () => {
        active = false;
        challengeRequestId.current += 1;
        subscription.remove();
      };
    }, []),
  );

  const challenge =
    loadedChallenge?.dateId === today ? loadedChallenge.challenge : null;
  const todayResult = progress?.resultsByDate[today];

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.eyebrow}>RETO DIARIO · 60 SEGUNDOS</Text>
        <Text style={styles.brand}>Reto Exprés</Text>

        {challenge ? (
          <View style={styles.challengeCard}>
            <Text style={styles.date}>{formatDate(today)}</Text>
            <Text style={styles.number}>
              RETO #{String(challenge.number).padStart(3, '0')}
            </Text>
            <Text style={styles.title}>{challenge.title}</Text>
            <Text style={styles.description}>
              Encuentra el intruso en cada ronda. Tienes {challenge.timeLimitSec} segundos y un
              máximo de {challenge.maxMistakes} fallos.
            </Text>
          </View>
        ) : (
          <Text accessibilityRole="text" style={styles.loading}>
            {loadingChallenge ? 'Preparando el reto…' : 'No se pudo preparar el reto.'}
          </Text>
        )}

        <View style={styles.streakRow}>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{progress?.currentStreak ?? '—'}</Text>
            <Text style={styles.statLabel}>Racha actual</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{progress?.bestStreak ?? '—'}</Text>
            <Text style={styles.statLabel}>Mejor racha</Text>
          </View>
        </View>

        {challenge === null ? (
          <Text style={styles.loading}>
            {loadingChallenge ? 'Preparando el reto…' : 'No se pudo preparar el reto.'}
          </Text>
        ) : progress === null ? (
          <Text style={styles.loading}>Cargando tu progreso…</Text>
        ) : todayResult ? (
          <View style={styles.completedCard}>
            <Text style={styles.completedTitle}>Reto completado hoy</Text>
            <Text style={styles.resultText}>
              {todayResult.score} puntos · {todayResult.correctCount}/{todayResult.totalRounds}{' '}
              aciertos
            </Text>
            <Text style={styles.pattern}>{outcomePattern(todayResult)}</Text>
            <PrimaryButton
              label="Ver resumen"
              accessibilityLabel="Ver resumen del reto completado"
              onPress={() =>
                router.push({ pathname: '/summary', params: { challengeId: today } })
              }
            />
          </View>
        ) : (
          <PrimaryButton
            label="Jugar reto (60s)"
            accessibilityLabel="Jugar el reto de hoy durante 60 segundos"
            onPress={() => router.push({ pathname: '/play', params: { challengeId: today } })}
          />
        )}

        <Link href="/history" asChild>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir historial y estadísticas"
            style={styles.historyLink}
          >
            <Text style={styles.historyText}>Historial y estadísticas</Text>
          </Pressable>
        </Link>
      </ScrollView>
    </SafeAreaView>
  );
}

function PrimaryButton({
  label,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
    >
      <Text style={styles.primaryButtonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f4f7f2' },
  container: { flexGrow: 1, justifyContent: 'center', padding: 24, paddingBottom: 32 },
  eyebrow: { color: '#42785a', fontSize: 12, fontWeight: '800', letterSpacing: 1.4 },
  brand: { marginTop: 8, color: '#173a2a', fontSize: 34, fontWeight: '800' },
  challengeCard: {
    marginTop: 24,
    padding: 20,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e1e9e1',
  },
  date: { color: '#627267', fontSize: 14, fontWeight: '600' },
  number: { marginTop: 20, color: '#42785a', fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  title: { marginTop: 6, color: '#173a2a', fontSize: 22, fontWeight: '800' },
  description: { marginTop: 10, color: '#45574d', fontSize: 15, lineHeight: 22 },
  streakRow: { flexDirection: 'row', gap: 12, marginTop: 16 },
  stat: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: '#e7efe7',
  },
  statValue: { color: '#173a2a', fontSize: 24, fontWeight: '800' },
  statLabel: { marginTop: 2, color: '#45574d', fontSize: 13, fontWeight: '600' },
  completedCard: {
    marginTop: 20,
    padding: 18,
    borderRadius: 18,
    backgroundColor: '#e7efe7',
  },
  completedTitle: { color: '#173a2a', fontSize: 19, fontWeight: '800' },
  resultText: { marginTop: 6, color: '#45574d', fontSize: 15 },
  pattern: { marginVertical: 14, fontSize: 24, letterSpacing: 2 },
  primaryButton: {
    minHeight: 58,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
    paddingHorizontal: 20,
    borderRadius: 16,
    backgroundColor: '#1e6844',
  },
  primaryButtonText: { color: '#ffffff', fontSize: 17, fontWeight: '800', textAlign: 'center' },
  pressed: { opacity: 0.82 },
  loading: { marginTop: 20, color: '#627267', textAlign: 'center' },
  historyLink: { alignSelf: 'center', padding: 14, marginTop: 10 },
  historyText: { color: '#315f45', fontSize: 14, fontWeight: '700' },
});
