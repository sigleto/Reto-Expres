import { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Link, router, useFocusEffect } from 'expo-router';
import {
  Animated,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getChallengeForDate, getTodayDateId } from '../src/services/challengeService';
import type { DailyChallenge, UserProgressState } from '../src/types/challenge';
import { formatDate } from '../src/utils/date';
import { loadProgress } from '../src/storage/progressStorage';
import { OutcomeIndicators } from '../src/components/OutcomeIndicators';
import { ChallengeBuddy } from '../src/components/ChallengeBuddy';

function cleanTitle(rawTitle: string): string {
  const cleaned = rawTitle.replace(/\s*(?:reto\s*)?#\d+\s*$/i, '').trim();
  return cleaned.length > 0 ? cleaned : 'El reto del día';
}

function getPreviousDateIds(dateId: string, count: number): string[] {
  const date = new Date(`${dateId}T12:00:00`);
  return Array.from({ length: count }, (_, index) => {
    const previousDate = new Date(date);
    previousDate.setDate(date.getDate() - index - 1);
    const year = previousDate.getFullYear();
    const month = String(previousDate.getMonth() + 1).padStart(2, '0');
    const day = String(previousDate.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });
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

  const heroOpacity = useRef(new Animated.Value(0)).current;
  const heroOffset = useRef(new Animated.Value(18)).current;
  const ctaScale = useRef(new Animated.Value(0.94)).current;
  const glowPulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(heroOpacity, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }),
      Animated.spring(heroOffset, {
        toValue: 0,
        friction: 7,
        tension: 55,
        useNativeDriver: true,
      }),
      Animated.spring(ctaScale, {
        toValue: 1,
        friction: 5,
        tension: 90,
        useNativeDriver: true,
      }),
    ]).start();

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(glowPulse, {
          toValue: 1,
          duration: 1500,
          useNativeDriver: true,
        }),
        Animated.timing(glowPulse, {
          toValue: 0,
          duration: 1500,
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [ctaScale, glowPulse, heroOffset, heroOpacity]);

  useEffect(() => {
    let active = true;
    loadProgress().then((storedProgress) => {
      if (active) setProgress(storedProgress);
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

  const challenge = loadedChallenge?.dateId === today ? loadedChallenge.challenge : null;
  const todayResult = progress?.resultsByDate[today];
  const currentStreak = progress?.currentStreak ?? 0;
  const bestStreak = progress?.bestStreak ?? 0;
  const glowOpacity = glowPulse.interpolate({ inputRange: [0, 1], outputRange: [0.12, 0.3] });

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />
      <View style={styles.backgroundGlowTop} />
      <View style={styles.backgroundGlowBottom} />

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          style={[
            styles.header,
            { opacity: heroOpacity, transform: [{ translateY: heroOffset }] },
          ]}
        >
          <View style={styles.headerTop}>
            <View style={styles.brandMark}>
              <Text style={styles.brandMarkText}>R</Text>
              <View style={styles.brandMarkSpark} />
            </View>
            <View style={styles.datePill}>
              <View style={styles.dateDot} />
              <Text style={styles.dateText}>{formatDate(today)}</Text>
            </View>
          </View>

          <Text style={styles.brand}>RETO <Text style={styles.brandAccent}>EXPRÉS</Text></Text>
          <Text style={styles.subtitle}>Un desafío. Un cronómetro. ¿Serás capaz de encontrar al intruso?</Text>
          <View style={styles.sectionEyebrowRow}>
            <View style={styles.sectionLine} />
            <Text style={styles.sectionEyebrow}>TU DESAFÍO DIARIO</Text>
            <View style={styles.sectionLine} />
          </View>
        </Animated.View>

        {challenge ? (
          <Animated.View
            style={[
              styles.challengeCard,
              { opacity: heroOpacity, transform: [{ translateY: heroOffset }] },
            ]}
          >
            <Animated.View style={[styles.cardGlow, { opacity: glowOpacity }]} />
            <View style={styles.cardTopRow}>
              <View style={styles.cardIconBox}>
                <Text style={styles.cardIcon}>🧠</Text>
              </View>
              <View style={styles.dailyTag}>
                <View style={styles.dailyTagDot} />
                <Text style={styles.dailyTagText}>DISPONIBLE HOY</Text>
              </View>
              <Text style={styles.cardBolt}>✦</Text>
            </View>

            <Text style={styles.cardKicker}>EL RETO DE HOY</Text>
            <Text style={styles.challengeTitle}>{cleanTitle(challenge.title)}</Text>
            <Text style={styles.cardDescription}>Pon a prueba tu rapidez visual y tu capacidad de deducción.</Text>

            <View style={styles.cardDivider} />
            <View style={styles.challengeMetaRow}>
              <View style={styles.metaItem}>
                <Text style={styles.metaIcon}>◉</Text>
                <View>
                  <Text style={styles.metaValue}>{challenge.rounds.length}</Text>
                  <Text style={styles.metaLabel}>RONDAS</Text>
                </View>
              </View>
              <View style={styles.metaVerticalDivider} />
              <View style={styles.metaItem}>
                <Text style={styles.metaIcon}>⏱</Text>
                <View>
                  <Text style={styles.metaValue}>90s</Text>
                  <Text style={styles.metaLabel}>TIEMPO LÍMITE</Text>
                </View>
              </View>
              <View style={styles.metaVerticalDivider} />
              <View style={styles.metaItem}>
                <Text style={styles.metaIcon}>⚡</Text>
                <View>
                  <Text style={styles.metaValue}>¡YA!</Text>
                  <Text style={styles.metaLabel}>A JUGAR</Text>
                </View>
              </View>
            </View>
          </Animated.View>
        ) : (
          <View style={[styles.challengeCard, styles.loadingCard]}>
            <Text style={styles.loadingIcon}>🧩</Text>
            <Text style={styles.loadingTitle}>
              {loadingChallenge ? 'Preparando tu desafío…' : 'No se pudo preparar el reto'}
            </Text>
            <Text style={styles.loadingHint}>Enseguida estará todo listo.</Text>
          </View>
        )}

        <View style={styles.statsHeadingRow}>
          <Text style={styles.statsHeading}>TU MARCADOR</Text>
          <Text style={styles.statsCaption}>PROGRESO PERSONAL</Text>
        </View>
        <View style={styles.streakRow}>
          <View style={[styles.statCard, currentStreak > 0 && styles.statCardActive]}>
            <View style={[styles.statIconCircle, styles.fireCircle]}>
              <Text style={styles.statEmoji}>🔥</Text>
            </View>
            <Text style={[styles.statValue, currentStreak > 0 && styles.statValueActive]}>
              {progress === null ? '—' : currentStreak}
            </Text>
            <Text style={styles.statLabel}>RACHA ACTUAL</Text>
          </View>
          <View style={styles.statCard}>
            <View style={[styles.statIconCircle, styles.trophyCircle]}>
              <Text style={styles.statEmoji}>🏆</Text>
            </View>
            <Text style={styles.statValue}>{progress === null ? '—' : bestStreak}</Text>
            <Text style={styles.statLabel}>MEJOR RACHA</Text>
          </View>
        </View>

        {challenge === null ? (
          <Text style={styles.loadingMessage}>
            {loadingChallenge ? 'Cargando datos del reto…' : 'Revisa la conexión e inténtalo de nuevo.'}
          </Text>
        ) : progress === null ? (
          <Text style={styles.loadingMessage}>Cargando tu progreso…</Text>
        ) : todayResult ? (
          <Animated.View style={[styles.completedCard, { transform: [{ scale: ctaScale }] }]}>
            <View style={styles.completedTop}>
              <View style={styles.completedTitleWrap}>
                <Text style={styles.completedEmoji}>🎉</Text>
                <View>
                  <Text style={styles.completedTitle}>¡RETO COMPLETADO!</Text>
                  <Text style={styles.completedSubtitle}>Hoy ya has demostrado de qué eres capaz</Text>
                </View>
              </View>
              <View style={styles.scorePill}>
                <Text style={styles.scoreNumber}>{todayResult.score}</Text>
                <Text style={styles.scoreUnit}>PTS</Text>
              </View>
            </View>
            <Text style={styles.resultText}>
              {todayResult.correctCount}/{todayResult.totalRounds} aciertos  ·  {todayResult.timeUsedSec}s
            </Text>
            <View style={styles.indicatorsWrap}>
              <OutcomeIndicators
                outcomes={todayResult.outcomePattern}
                totalRounds={todayResult.totalRounds}
              />
            </View>
            <PrimaryButton
              label="VER MI RESULTADO  →"
              accessibilityLabel="Ver resumen del reto completado"
              onPress={() => router.push({ pathname: '/summary', params: { challengeId: today } })}
            />
          </Animated.View>
        ) : (
          <Animated.View style={[styles.ctaWrap, { transform: [{ scale: ctaScale }] }]}>
            <PrimaryButton
              prominent
              label="JUGAR AHORA  →"
              accessibilityLabel="Jugar el reto de hoy durante 90 segundos"
              onPress={() => router.push({ pathname: '/play', params: { challengeId: today } })}
            />
            <Text style={styles.ctaHint}>¿Preparado? El tiempo empieza al entrar.</Text>
          </Animated.View>
        )}

        <ChallengeBuddy />
        <View style={styles.practiceSection}>
          <Text style={styles.practiceTitle}>¿Otra ronda?</Text>
          <Text style={styles.practiceSubtitle}>
            Practica retos anteriores sin tocar tu racha ni tus estadísticas.
          </Text>
          {getPreviousDateIds(today, 7).map((dateId) => (
            <Pressable
              key={dateId}
              accessibilityRole="button"
              accessibilityLabel={`Practicar reto del ${formatDate(dateId)}`}
              onPress={() =>
                router.push({
                  pathname: '/play',
                  params: { challengeId: dateId, mode: 'practice' },
                })
              }
              style={({ pressed }) => [styles.practiceDate, pressed && styles.historyPressed]}
            >
              <Text style={styles.practiceDateText}>{formatDate(dateId)}</Text>
              <Text style={styles.practiceArrow}>Practicar ›</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.footerSection}>
          <Link href="/history" asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Abrir historial y estadísticas"
              style={({ pressed }) => [styles.historyButton, pressed && styles.historyPressed]}
            >
              <View style={styles.historyIconBox}>
                <Text style={styles.historyIcon}>▤</Text>
              </View>
              <View style={styles.historyTextWrap}>
                <Text style={styles.historyTitle}>Historial y estadísticas</Text>
                <Text style={styles.historySubtitle}>Revisa tus partidas anteriores</Text>
              </View>
              <Text style={styles.historyArrow}>›</Text>
            </Pressable>
          </Link>
          <Text style={styles.footerNote}>PIENSA RÁPIDO. ELIGE MEJOR. SUPERA TU MARCA.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function PrimaryButton({
  label,
  accessibilityLabel,
  onPress,
  prominent = false,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  prominent?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primaryButton,
        prominent && styles.primaryButtonProminent,
        pressed && styles.primaryButtonPressed,
      ]}
    >
      <Text style={[styles.primaryButtonText, prominent && styles.primaryButtonTextProminent]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F6F5FB' },
  backgroundGlowTop: { position: 'absolute', top: -150, right: -120, width: 290, height: 290, borderRadius: 145, backgroundColor: '#E8E2FF', opacity: 0.62 },
  backgroundGlowBottom: { position: 'absolute', bottom: 70, left: -160, width: 280, height: 280, borderRadius: 140, backgroundColor: '#DDF5EE', opacity: 0.55 },
  container: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 16, paddingBottom: 34 },
  header: { marginBottom: 18 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandMark: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#705CCB', alignItems: 'center', justifyContent: 'center', shadowColor: '#705CCB', shadowOpacity: 0.18, shadowRadius: 9, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  brandMarkText: { color: '#FFFFFF', fontSize: 24, fontWeight: '900', fontStyle: 'italic' },
  brandMarkSpark: { position: 'absolute', width: 7, height: 7, borderRadius: 4, backgroundColor: '#8FE0C7', top: 6, right: 6 },
  datePill: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 30, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E2F2' },
  dateDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#55B99A' },
  dateText: { color: '#777187', fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  brand: { marginTop: 22, color: '#29253A', fontSize: 35, lineHeight: 40, fontWeight: '900', letterSpacing: -1.2 },
  brandAccent: { color: '#705CCB' },
  subtitle: { marginTop: 7, color: '#6E697D', fontSize: 14, lineHeight: 21, maxWidth: 330 },
  sectionEyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 23 },
  sectionLine: { flex: 1, height: 1, backgroundColor: '#E5E0EF' },
  sectionEyebrow: { color: '#898397', fontSize: 9, fontWeight: '900', letterSpacing: 1.7 },
  challengeCard: { overflow: 'hidden', marginTop: 2, padding: 20, borderRadius: 24, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8E3F1', shadowColor: '#594B86', shadowOpacity: 0.08, shadowRadius: 15, shadowOffset: { width: 0, height: 5 }, elevation: 3 },
  cardGlow: { position: 'absolute', top: -75, right: -55, width: 190, height: 190, borderRadius: 95, backgroundColor: '#E6DFFF' },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 19 },
  cardIconBox: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#F0ECFF', borderWidth: 1, borderColor: '#E4DDFB', alignItems: 'center', justifyContent: 'center' },
  cardIcon: { fontSize: 25 },
  dailyTag: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 11, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20, backgroundColor: '#EAF7F1', borderWidth: 1, borderColor: '#D3EDE1' },
  dailyTagDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#55B99A' },
  dailyTagText: { color: '#438D74', fontSize: 9, fontWeight: '900', letterSpacing: 0.7 },
  cardBolt: { marginLeft: 'auto', color: '#9B8BD5', fontSize: 25 },
  cardKicker: { color: '#806BCB', fontSize: 10, fontWeight: '900', letterSpacing: 1.6 },
  challengeTitle: { marginTop: 8, color: '#29253A', fontSize: 25, lineHeight: 31, fontWeight: '900', letterSpacing: -0.5 },
  cardDescription: { marginTop: 7, color: '#777187', fontSize: 12, lineHeight: 18 },
  cardDivider: { height: 1, backgroundColor: '#EEEAF4', marginTop: 19, marginBottom: 16 },
  challengeMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  metaItem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaIcon: { color: '#806BCB', fontSize: 18, fontWeight: '800' },
  metaValue: { color: '#302B42', fontSize: 16, fontWeight: '900' },
  metaLabel: { marginTop: 2, color: '#918BA0', fontSize: 8, fontWeight: '800', letterSpacing: 0.6 },
  metaVerticalDivider: { width: 1, height: 30, backgroundColor: '#EAE5F1', marginHorizontal: 7 },
  loadingCard: { alignItems: 'center', paddingVertical: 30 },
  loadingIcon: { fontSize: 32, marginBottom: 10 },
  loadingTitle: { color: '#302B42', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  loadingHint: { color: '#898397', fontSize: 12, marginTop: 6 },
  statsHeadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 11 },
  statsHeading: { color: '#514A65', fontSize: 11, fontWeight: '900', letterSpacing: 1.4 },
  statsCaption: { color: '#9A94A8', fontSize: 8, fontWeight: '800', letterSpacing: 0.8 },
  streakRow: { flexDirection: 'row', gap: 12 },
  statCard: { flex: 1, minHeight: 126, alignItems: 'center', justifyContent: 'center', paddingVertical: 13, borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E9E4F1' },
  statCardActive: { backgroundColor: '#FFF5EE', borderColor: '#F4DFD0' },
  statIconCircle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  fireCircle: { backgroundColor: '#FFF0E6' },
  trophyCircle: { backgroundColor: '#FFF7DF' },
  statEmoji: { fontSize: 16 },
  statValue: { marginTop: 5, color: '#302B42', fontSize: 25, fontWeight: '900' },
  statValueActive: { color: '#B86C43' },
  statLabel: { marginTop: 2, color: '#898397', fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  ctaWrap: { marginTop: 22, padding: 9, borderRadius: 23, backgroundColor: '#EEEAFE', borderWidth: 1, borderColor: '#E1D9FA' },
  primaryButton: { minHeight: 60, paddingHorizontal: 18, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#705CCB', borderWidth: 1, borderColor: '#806DD4', shadowColor: '#705CCB', shadowOpacity: 0.2, shadowRadius: 11, shadowOffset: { width: 0, height: 5 }, elevation: 4 },
  primaryButtonProminent: { minHeight: 68, borderRadius: 17, backgroundColor: '#624BC2', borderColor: '#5942B8', shadowColor: '#5942B8', shadowOpacity: 0.3, shadowRadius: 13, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '900', letterSpacing: 0.3, textAlign: 'center' },
  primaryButtonTextProminent: { fontSize: 18, letterSpacing: 0.65 },
  primaryButtonPressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  ctaHint: { color: '#77708F', fontSize: 10, textAlign: 'center', marginTop: 10, marginBottom: 2, fontWeight: '700' },
  practiceSection: { marginTop: 23, padding: 16, borderRadius: 19, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8E3F1' },
  practiceTitle: { color: '#39334D', fontSize: 17, fontWeight: '900' },
  practiceSubtitle: { marginTop: 5, marginBottom: 8, color: '#898397', fontSize: 11, lineHeight: 16 },
  practiceDate: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#F0EDF4' },
  practiceDateText: { color: '#514A65', fontSize: 12, fontWeight: '700', textTransform: 'capitalize' },
  practiceArrow: { color: '#705CCB', fontSize: 11, fontWeight: '900' },
  completedCard: { marginTop: 21, padding: 17, borderRadius: 22, backgroundColor: '#F0F8F4', borderWidth: 1, borderColor: '#D7EDE1' },
  completedTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  completedTitleWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 },
  completedEmoji: { fontSize: 25 },
  completedTitle: { color: '#438D74', fontSize: 11, fontWeight: '900', letterSpacing: 0.6 },
  completedSubtitle: { color: '#6C8E80', fontSize: 9, marginTop: 3 },
  scorePill: { alignItems: 'center', justifyContent: 'center', minWidth: 55, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 12, backgroundColor: '#DCEFE5' },
  scoreNumber: { color: '#315F4E', fontSize: 18, fontWeight: '900' },
  scoreUnit: { color: '#438D74', fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  resultText: { marginTop: 13, color: '#527565', fontSize: 13, fontWeight: '700' },
  indicatorsWrap: { marginTop: 12, marginBottom: 15 },
  loadingMessage: { color: '#898397', fontSize: 12, textAlign: 'center', marginTop: 17 },
  footerSection: { marginTop: 25 },
  historyButton: { minHeight: 68, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8E3F1' },
  historyPressed: { backgroundColor: '#F1EEFA', transform: [{ scale: 0.99 }] },
  historyIconBox: { width: 39, height: 39, borderRadius: 13, backgroundColor: '#F0ECFF', alignItems: 'center', justifyContent: 'center' },
  historyIcon: { color: '#806BCB', fontSize: 21, fontWeight: '800' },
  historyTextWrap: { flex: 1, marginLeft: 12 },
  historyTitle: { color: '#39334D', fontSize: 13, fontWeight: '800' },
  historySubtitle: { color: '#918BA0', fontSize: 10, marginTop: 3 },
  historyArrow: { color: '#806BCB', fontSize: 28, paddingLeft: 8 },
  footerNote: { color: '#AAA4B6', fontSize: 8, fontWeight: '800', letterSpacing: 1.2, textAlign: 'center', marginTop: 20 },
});
