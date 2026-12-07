import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

export type BuddyMood = 'idle' | 'correct' | 'incorrect' | 'result';

const EXPRESSIONS: Record<BuddyMood, string> = {
  idle: '🦊',
  correct: '🥳',
  incorrect: '🤔',
  result: '🎉',
};

const MESSAGES: Record<BuddyMood, string> = {
  idle: '¡Estoy listo para el reto!',
  correct: '¡Bien visto!',
  incorrect: '¡No pasa nada, seguimos!',
  result: '¡Buen trabajo por intentarlo!',
};

export function ChallengeBuddy({ mood = 'idle' }: { mood?: BuddyMood }) {
  const bounce = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    bounce.setValue(0.82);
    Animated.sequence([
      Animated.spring(bounce, {
        toValue: 1.12,
        friction: 4,
        tension: 150,
        useNativeDriver: true,
      }),
      Animated.spring(bounce, {
        toValue: 1,
        friction: 5,
        tension: 120,
        useNativeDriver: true,
      }),
    ]).start();
  }, [bounce, mood]);

  return (
    <View style={styles.container} accessibilityLiveRegion="polite">
      <Animated.Text style={[styles.character, { transform: [{ scale: bounce }] }]}>
        {EXPRESSIONS[mood]}
      </Animated.Text>
      <Text style={styles.message}>{MESSAGES[mood]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    marginTop: 16,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 22,
    backgroundColor: '#f0ecff',
  },
  character: { fontSize: 28 },
  message: { marginLeft: 9, color: '#514479', fontSize: 13, fontWeight: '700' },
});
