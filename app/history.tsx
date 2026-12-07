import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { loadProgress } from '../src/storage/progressStorage';
import type { MedalId, UserProgressState } from '../src/types/challenge';
import { formatDate } from '../src/utils/date';
import { OutcomeIndicators } from '../src/components/OutcomeIndicators';

const MEDALS: { id: MedalId; icon: string; title: string; detail: string }[] = [
  { id: 'perfect', icon: '🌟', title: 'Reto impecable', detail: 'Completa un reto sin fallos' },
  { id: 'speed', icon: '⚡', title: 'Velocidad exprés', detail: 'Acierta todo en 45 segundos o menos' },
  { id: 'streak-7', icon: '🔥', title: 'Una semana en racha', detail: 'Completa retos 7 días seguidos' },
];

export default function HistoryScreen() {
  const [progress, setProgress] = useState<UserProgressState | null>(null);

  useEffect(() => {
    let active = true;
    loadProgress().then((storedProgress) => {
      if (active) setProgress(storedProgress);
    });
    return () => {
      active = false;
    };
  }, []);

  const results = progress
    ? Object.entries(progress.resultsByDate).sort(([left], [right]) => right.localeCompare(left))
    : [];

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.eyebrow}>TU PROGRESO</Text>
        <Text style={styles.title}>Historial</Text>

        {progress === null ? (
          <Text style={styles.body}>Cargando estadísticas…</Text>
        ) : (
          <>
            <View style={styles.statsCard}>
              <Stat label="Partidas" value={String(progress.totalPlayed)} />
              <Stat label="Racha actual" value={String(progress.currentStreak)} />
              <Stat label="Mejor racha" value={String(progress.bestStreak)} />
            </View>
            <Text style={styles.sectionTitle}>Medallas</Text>
            <View style={styles.medalsGrid}>
              {MEDALS.map((medal) => {
                const unlocked = progress.unlockedMedals.includes(medal.id);
                return (
                  <View
                    key={medal.id}
                    accessibilityLabel={`${medal.title}: ${unlocked ? 'desbloqueada' : 'por desbloquear'}. ${medal.detail}`}
                    style={[styles.medalCard, !unlocked && styles.medalLocked]}
                  >
                    <Text style={styles.medalIcon}>{medal.icon}</Text>
                    <View style={styles.medalText}>
                      <Text style={styles.medalTitle}>{medal.title}</Text>
                      <Text style={styles.medalDetail}>{medal.detail}</Text>
                    </View>
                    <Text style={styles.medalStatus}>{unlocked ? '✓' : '·'}</Text>
                  </View>
                );
              })}
            </View>
            <Text style={styles.sectionTitle}>Últimos días jugados</Text>
            {results.length === 0 ? (
              <Text style={styles.body}>Todavía no has completado ningún reto.</Text>
            ) : (
              results.slice(0, 30).map(([date, result]) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Ver resumen del ${formatDate(date)}`}
                  key={date}
                  onPress={() =>
                    router.push({ pathname: '/summary', params: { challengeId: date } })
                  }
                  style={({ pressed }) => [styles.resultRow, pressed && styles.pressed]}
                >
                  <View style={styles.resultInfo}>
                    <Text style={styles.resultDate}>{formatDate(date)}</Text>
                    <Text style={styles.resultDetail}>
                      {result.correctCount}/{result.totalRounds} aciertos · {result.timeUsedSec}s
                    </Text>
                    <View style={styles.outcomes}>
                      <OutcomeIndicators
                        outcomes={result.outcomePattern}
                        totalRounds={result.totalRounds}
                        size="small"
                      />
                    </View>
                  </View>
                  <Text style={styles.resultScore}>{result.score} pts</Text>
                </Pressable>
              ))
            )}
          </>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver al inicio"
          onPress={() => router.replace('/')}
          style={styles.backButton}
        >
          <Text style={styles.backText}>Volver al inicio</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f4f7f2' },
  container: { flexGrow: 1, padding: 24, paddingBottom: 32 },
  eyebrow: { color: '#42785a', fontSize: 12, fontWeight: '800', letterSpacing: 1.3 },
  title: { marginTop: 8, color: '#173a2a', fontSize: 32, fontWeight: '800' },
  statsCard: {
    flexDirection: 'row',
    marginTop: 22,
    paddingVertical: 18,
    borderRadius: 18,
    backgroundColor: '#e7efe7',
  },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { color: '#173a2a', fontSize: 22, fontWeight: '800' },
  statLabel: { marginTop: 4, color: '#45574d', fontSize: 12, textAlign: 'center' },
  sectionTitle: { marginTop: 28, marginBottom: 8, color: '#173a2a', fontSize: 18, fontWeight: '800' },
  medalsGrid: { gap: 8 },
  medalCard: { minHeight: 65, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 15, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e1e9e1' },
  medalLocked: { opacity: 0.55 },
  medalIcon: { fontSize: 25 },
  medalText: { flex: 1, marginLeft: 11 },
  medalTitle: { color: '#203d30', fontSize: 13, fontWeight: '800' },
  medalDetail: { marginTop: 3, color: '#627267', fontSize: 11 },
  medalStatus: { color: '#1e6844', fontSize: 20, fontWeight: '900' },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    padding: 16,
    borderRadius: 15,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e1e9e1',
  },
  resultInfo: { flex: 1 },
  outcomes: { alignSelf: 'flex-start', marginTop: 9 },
  resultDate: { color: '#203d30', fontSize: 15, fontWeight: '700' },
  resultDetail: { marginTop: 4, color: '#627267', fontSize: 13 },
  resultScore: { marginLeft: 12, color: '#1e6844', fontSize: 15, fontWeight: '800' },
  body: { marginTop: 20, color: '#45574d', fontSize: 15, lineHeight: 22 },
  backButton: { alignSelf: 'center', padding: 14, marginTop: 20 },
  backText: { color: '#315f45', fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.75 },
});
