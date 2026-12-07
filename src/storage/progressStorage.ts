import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  DayResult,
  MedalId,
  RoundOutcome,
  UserProgressState,
} from '../types/challenge';

const PROGRESS_STORAGE_KEY = '@reto-expres/progress-v1';
const ROUND_OUTCOMES: RoundOutcome[] = ['ok', 'fail', 'skipped'];
const MEDAL_IDS: MedalId[] = ['perfect', 'speed', 'streak-7'];

export function createInitialProgressState(): UserProgressState {
  return {
    currentStreak: 0,
    bestStreak: 0,
    totalPlayed: 0,
    lastCompletedDate: null,
    resultsByDate: {},
    unlockedMedals: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isDayResult(value: unknown): value is DayResult {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.score === 'number' &&
    Number.isFinite(value.score) &&
    typeof value.correctCount === 'number' &&
    Number.isFinite(value.correctCount) &&
    typeof value.totalRounds === 'number' &&
    Number.isFinite(value.totalRounds) &&
    typeof value.timeUsedSec === 'number' &&
    Number.isFinite(value.timeUsedSec) &&
    typeof value.mistakesCount === 'number' &&
    Number.isFinite(value.mistakesCount) &&
    Array.isArray(value.outcomePattern) &&
    value.outcomePattern.every(
      (outcome): outcome is RoundOutcome =>
        ROUND_OUTCOMES.some((validOutcome) => validOutcome === outcome),
    ) &&
    typeof value.completedAt === 'string'
  );
}

function isUserProgressState(value: unknown): value is UserProgressState {
  if (!isRecord(value) || !isRecord(value.resultsByDate)) {
    return false;
  }

  const resultsAreValid = Object.entries(value.resultsByDate).every(
    ([date, result]) => isIsoDate(date) && isDayResult(result),
  );

  return (
    typeof value.currentStreak === 'number' &&
    Number.isInteger(value.currentStreak) &&
    value.currentStreak >= 0 &&
    typeof value.bestStreak === 'number' &&
    Number.isInteger(value.bestStreak) &&
    value.bestStreak >= 0 &&
    typeof value.totalPlayed === 'number' &&
    Number.isInteger(value.totalPlayed) &&
    value.totalPlayed >= 0 &&
    (value.lastCompletedDate === null ||
      (typeof value.lastCompletedDate === 'string' && isIsoDate(value.lastCompletedDate))) &&
    (value.unlockedMedals === undefined ||
      (Array.isArray(value.unlockedMedals) &&
        value.unlockedMedals.every(
          (medal): medal is MedalId => MEDAL_IDS.some((validMedal) => validMedal === medal),
        ))) &&
    resultsAreValid
  );
}

export async function loadProgress(): Promise<UserProgressState> {
  try {
    const storedProgress = await AsyncStorage.getItem(PROGRESS_STORAGE_KEY);
    if (storedProgress === null) {
      return createInitialProgressState();
    }

    const parsed: unknown = JSON.parse(storedProgress);
    if (isUserProgressState(parsed)) {
      return { ...parsed, unlockedMedals: parsed.unlockedMedals ?? [] };
    }

    console.warn('El progreso guardado no es válido; se iniciará un progreso limpio.');
  } catch (error) {
    console.warn('No se pudo leer el progreso local; se iniciará un progreso limpio.', error);
  }

  return createInitialProgressState();
}

export async function saveProgress(state: UserProgressState): Promise<void> {
  try {
    await AsyncStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error('No se pudo guardar el progreso local.', error);
    throw error;
  }
}
