import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  getChallengeForDate,
  isValidChallengeDateId,
} from '../src/services/challengeService';
import { loadProgress } from '../src/storage/progressStorage';
import type { DailyChallenge, DayResult, UserProgressState } from '../src/types/challenge';
import { formatShareText } from '../src/utils/shareFormatter';

function outcomePattern(result: DayResult): string {
  return Array.from({ length: result.totalRounds }, (_, index) => {
    const outcome = result.outcomePattern[index];
    return outcome === 'ok' ? '🟩' : outcome === 'fail' ? '🟥' : '⬜';
  }).join('');
}

export default function SummaryScreen() {
  const params = useLocalSearchParams<{ challengeId?: string }>();
  const challengeId =
    params.challengeId && isValidChallengeDateId(params.challengeId)
      ? params.challengeId
      : null;
  const [progress, setProgress] = useState<UserProgressState | null>(null);
  const [challenge, setChallenge] = useState<DailyChallenge | null>(null);
  const [challengeLoading, setChallengeLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const result = challengeId ? progress?.resultsByDate[challengeId] : undefined;

  const shareResult = async () => {
    if (!result || !challenge || !progress) return;
    try {
      await Share.share({
        message: formatShareText(challenge, result, progress.currentStreak),
      });
    } catch (shareError) {
      console.error('No se pudo compartir el resultado.', shareError);
      setError('No se pudo abrir la opción para compartir.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.eyebrow}>RETO EXPRÉS · RESUMEN</Text>
        <Text style={styles.title}>¡Partida terminada!</Text>

        {progress === null || challengeLoading ? (
          <Text style={styles.body}>Cargando resultado…</Text>
        ) : result && challenge ? (
          <View style={styles.card}>
            <Text style={styles.challenge}>{challenge.title}</Text>
            <Text style={styles.score}>{result.score}</Text>
            <Text style={styles.scoreLabel}>puntos</Text>
            <View style={styles.stats}>
              <SummaryStat
                label="Aciertos"
                value={`${result.correctCount}/${result.totalRounds}`}
              />
              <SummaryStat label="Tiempo" value={`${result.timeUsedSec}s`} />
              <SummaryStat label="Racha actual" value={`${progress.currentStreak}`} />
            </View>
            <Text style={styles.pattern}>{outcomePattern(result)}</Text>
          </View>
        ) : (
          <Text style={styles.body}>No encontramos un resultado guardado para este reto.</Text>
        )}

        {/* Añadir aquí recordatorios o monetización post-resumen, fuera del motor de juego. */}
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {result && challenge && progress && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Compartir resultado del reto"
            onPress={shareResult}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
          >
            <Text style={styles.primaryButtonText}>Compartir resultado</Text>
          </Pressable>
        )}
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
  statValue: { color: '#173a2a', fontSize: 19, fontWeight: '800' },
  statLabel: { marginTop: 4, color: '#627267', fontSize: 12, textAlign: 'center' },
  pattern: { marginTop: 24, fontSize: 28, letterSpacing: 3 },
  body: { marginTop: 24, color: '#45574d', fontSize: 16, lineHeight: 23 },
  primaryButton: {
    minHeight: 58,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 22,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: '#1e6844',
  },
  primaryButtonText: { color: '#ffffff', fontSize: 16, fontWeight: '800' },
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
  pressed: { opacity: 0.8 },
  error: { marginTop: 14, color: '#a12d24', fontSize: 14 },
});
