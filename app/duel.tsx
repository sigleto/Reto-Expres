import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isValidChallengeDateId } from '../src/services/challengeService';

export default function DuelScreen() {
  const params = useLocalSearchParams<{
    challengeId?: string;
    challengeNumber?: string;
    score?: string;
    time?: string;
  }>();
  const challengeId =
    params.challengeId && isValidChallengeDateId(params.challengeId)
      ? params.challengeId
      : null;
  const score =
    params.score && /^\d+$/.test(params.score) ? Number(params.score) : null;
  const time =
    params.time && /^\d+$/.test(params.time) ? Number(params.time) : null;
  const challengeNumber =
    params.challengeNumber && /^\d+$/.test(params.challengeNumber)
      ? params.challengeNumber
      : null;
  const validInvitation =
    challengeId !== null && score !== null && time !== null;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.eyebrow}>RETO EXPRÉS · DUELO AMISTOSO</Text>
        <Text style={styles.title}>¡Te han retado!</Text>
        {validInvitation ? (
          <View style={styles.card}>
            <Text style={styles.challenge}>
              Reto #{challengeNumber ?? '—'} · {challengeId}
            </Text>
            <Text style={styles.score}>{score} puntos</Text>
            <Text style={styles.time}>en {time} segundos</Text>
            <Text style={styles.note}>
              Juega la misma fecha para comparar puntuación y tiempo. Esta invitación
              comparte el resultado mediante un enlace: no hay cuentas ni servidor y
              tu resultado no se envía automáticamente a la otra persona. Al acabar,
              compara aquí con la marca recibida y comparte tu resumen para enviárselo
              manualmente a quien te invitó.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: '/play',
                  params: {
                    challengeId,
                    mode: 'practice',
                    opponentScore: String(score),
                    opponentTime: String(time),
                  },
                })
              }
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.primaryButtonText}>Jugar y comparar</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={styles.note}>
            El enlace no incluye un reto o resultado válido. Pide a tu amigo que vuelva
            a compartir la invitación desde el resumen.
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace('/')}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <Text style={styles.backText}>Volver al inicio</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f4f7f2' },
  container: { flexGrow: 1, justifyContent: 'center', padding: 24, paddingBottom: 32 },
  eyebrow: { color: '#705CCB', fontSize: 12, fontWeight: '900', letterSpacing: 1.2 },
  title: { marginTop: 8, color: '#29253A', fontSize: 31, fontWeight: '900' },
  card: { marginTop: 22, padding: 22, borderRadius: 20, backgroundColor: '#ffffff' },
  challenge: { color: '#514A65', fontSize: 14, fontWeight: '800', textAlign: 'center' },
  score: { marginTop: 18, color: '#705CCB', fontSize: 38, fontWeight: '900', textAlign: 'center' },
  time: { color: '#777187', fontSize: 15, fontWeight: '700', textAlign: 'center' },
  note: { marginTop: 18, color: '#627267', fontSize: 14, lineHeight: 21, textAlign: 'center' },
  primaryButton: { minHeight: 56, justifyContent: 'center', marginTop: 20, paddingHorizontal: 18, borderRadius: 16, backgroundColor: '#705CCB' },
  primaryButtonText: { color: '#ffffff', fontSize: 16, fontWeight: '900', textAlign: 'center' },
  backButton: { alignSelf: 'center', marginTop: 18, padding: 14 },
  backText: { color: '#315f45', fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.78 },
});
