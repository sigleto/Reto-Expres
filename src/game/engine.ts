import type {
  ChallengeRound,
  DayResult,
  RoundOutcome,
  UserProgressState,
} from '../types/challenge';

export type EndGameConditions = {
  roundsCompleted: number;
  totalRounds: number;
  remainingSec: number;
  mistakesCount?: number;
  maxMistakes?: number;
};

export type ScoreInput = {
  correctCount: number;
  remainingSec: number;
  roundsCompleted: number;
  totalRounds: number;
  lightningBonuses?: number;
};

export type StreakState = Pick<
  UserProgressState,
  'currentStreak' | 'bestStreak' | 'lastCompletedDate'
>;

export function evaluateAnswer(
  round: ChallengeRound,
  selectedOptionId: string | string[] | null,
): RoundOutcome {
  if (selectedOptionId === null) {
    return 'skipped';
  }

  if (round.mechanic === 'triple') {
    if (!Array.isArray(selectedOptionId) || selectedOptionId.length !== 3) {
      return 'fail';
    }

    const validIds = round.correctOptionIds ??
      round.options.filter((option) => option.id !== round.intruderId).map((option) => option.id);
    if (selectedOptionId.some((id) => !round.options.some((option) => option.id === id))) {
      throw new RangeError('Una opción seleccionada no pertenece a la ronda.');
    }
    return validIds.every((id) => selectedOptionId.includes(id)) &&
      selectedOptionId.every((id) => validIds.includes(id))
      ? 'ok'
      : 'fail';
  }

  if (Array.isArray(selectedOptionId)) {
    throw new RangeError('Esta ronda solo admite una opción.');
  }

  if (!round.options.some((option) => option.id === selectedOptionId)) {
    throw new RangeError(`La opción "${selectedOptionId}" no pertenece a la ronda.`);
  }

  return selectedOptionId === round.intruderId ? 'ok' : 'fail';
}

export function shouldEndGame({
  roundsCompleted,
  totalRounds,
  remainingSec,
}: EndGameConditions): boolean {
  return roundsCompleted >= totalRounds || remainingSec <= 0;
}

export function calculateScore({
  correctCount,
  remainingSec,
  roundsCompleted,
  totalRounds,
  lightningBonuses = 0,
}: ScoreInput): number {
  const points = correctCount * 100;
  const speedBonus =
    roundsCompleted >= totalRounds ? Math.max(0, remainingSec) * 10 : 0;

  return points + speedBonus + lightningBonuses * 100;
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function getNextDate(date: string): string {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

export function calculateNewStreak(
  state: StreakState,
  challengeId: string,
): StreakState {
  if (!isIsoDate(challengeId)) {
    throw new RangeError('challengeId debe ser una fecha válida con formato YYYY-MM-DD.');
  }

  if (state.lastCompletedDate && challengeId <= state.lastCompletedDate) {
    return state;
  }

  const currentStreak =
    state.lastCompletedDate && getNextDate(state.lastCompletedDate) === challengeId
      ? state.currentStreak + 1
      : 1;

  return {
    currentStreak,
    bestStreak: Math.max(state.bestStreak, currentStreak),
    lastCompletedDate: challengeId,
  };
}

export function canPlayChallenge(
  state: UserProgressState,
  challengeId: string,
): boolean {
  return !Object.prototype.hasOwnProperty.call(state.resultsByDate, challengeId);
}

export function recordDayResult(
  state: UserProgressState,
  challengeId: string,
  result: DayResult,
): UserProgressState {
  if (!canPlayChallenge(state, challengeId)) {
    throw new Error(`El reto del ${challengeId} ya se ha completado.`);
  }

  const streak = calculateNewStreak(state, challengeId);
  const unlockedMedals = new Set(state.unlockedMedals ?? []);
  if (result.mistakesCount === 0 && result.correctCount === result.totalRounds) {
    unlockedMedals.add('perfect');
  }
  if (result.timeUsedSec <= 45 && result.correctCount === result.totalRounds) {
    unlockedMedals.add('speed');
  }
  if (streak.currentStreak >= 7) {
    unlockedMedals.add('streak-7');
  }

  return {
    ...state,
    ...streak,
    totalPlayed: state.totalPlayed + 1,
    resultsByDate: {
      ...state.resultsByDate,
      [challengeId]: result,
    },
    unlockedMedals: Array.from(unlockedMedals),
  };
}
