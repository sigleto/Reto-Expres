import { StyleSheet, Text, View } from 'react-native';
import type { RoundOutcome } from '../types/challenge';

const OUTCOME_LABELS: Record<RoundOutcome, string> = {
  ok: 'acierto',
  fail: 'fallo',
  skipped: 'sin responder',
};

const OUTCOME_SYMBOLS: Record<RoundOutcome, string> = {
  ok: '✓',
  fail: '✕',
  skipped: '–',
};

export function OutcomeIndicators({
  outcomes,
  totalRounds,
  size = 'regular',
}: {
  outcomes: RoundOutcome[];
  totalRounds: number;
  size?: 'regular' | 'small';
}) {
  return (
    <View style={styles.row}>
      {Array.from({ length: totalRounds }, (_, index) => {
        const outcome = outcomes[index] ?? 'skipped';
        return (
          <View
            accessible
            accessibilityRole="text"
            key={index}
            accessibilityLabel={`Ronda ${index + 1}: ${OUTCOME_LABELS[outcome]}`}
            style={[
              styles.indicator,
              styles[outcome],
              size === 'small' ? styles.small : styles.regular,
            ]}
          >
            <Text style={[styles.symbol, size === 'small' && styles.smallSymbol]}>
              {OUTCOME_SYMBOLS[outcome]}
            </Text>
            <Text style={[styles.number, size === 'small' && styles.smallNumber]}>
              {index + 1}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  indicator: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 999,
    shadowColor: '#173a2a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 2,
  },
  regular: { width: 40, height: 40 },
  small: { width: 32, height: 32 },
  ok: { backgroundColor: '#25c96f', borderColor: '#16a85a' },
  fail: { backgroundColor: '#f5a49a', borderColor: '#e98579' },
  skipped: { backgroundColor: '#e5e8e5', borderColor: '#cbd1cb' },
  symbol: { color: '#173a2a', fontSize: 18, fontWeight: '900', lineHeight: 19 },
  smallSymbol: { fontSize: 15, lineHeight: 16 },
  number: { color: '#294337', fontSize: 9, lineHeight: 10, fontWeight: '700' },
  smallNumber: { fontSize: 7, lineHeight: 8 },
});
