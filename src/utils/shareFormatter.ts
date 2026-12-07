import type { DayResult, DailyChallenge, RoundOutcome } from '../types/challenge';

const OUTCOME_EMOJI: Record<RoundOutcome, string> = {
  ok: '🟩',
  fail: '🟥',
  skipped: '⬜',
};

export function formatShareText(
  challenge: Pick<DailyChallenge, 'number'>,
  result: Pick<
    DayResult,
    'correctCount' | 'totalRounds' | 'timeUsedSec' | 'outcomePattern'
  >,
  currentStreak: number,
): string {
  const pattern = Array.from({ length: result.totalRounds }, (_, index) =>
    OUTCOME_EMOJI[result.outcomePattern[index] ?? 'skipped'],
  ).join('');

  return [
    `Reto Exprés #${String(challenge.number).padStart(3, '0')} · ${result.correctCount}/${result.totalRounds} · ${result.timeUsedSec}s · Racha: ${currentStreak}d`,
    pattern,
  ].join('\n');
}

export function formatDuelInvitation(
  challenge: Pick<DailyChallenge, 'number'>,
  result: Pick<DayResult, 'score' | 'timeUsedSec'>,
  challengeId: string,
  duelUrl: string,
): string {
  return [
    `¿Te atreves con el Reto Exprés #${String(challenge.number).padStart(3, '0')} del ${challengeId}?`,
    `Mi resultado: ${result.score} puntos en ${result.timeUsedSec}s.`,
    'Juega el mismo reto y compara tu puntuación y tiempo conmigo:',
    duelUrl,
  ].join('\n');
}
