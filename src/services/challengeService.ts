import AsyncStorage from '@react-native-async-storage/async-storage';
import { getChallengeForDate as getBundledChallengeForDate } from '../data/sampleChallenges';
import type { ChallengeRound, DailyChallenge } from '../types/challenge';

const CACHE_KEY_PREFIX = '@reto-expres/challenge-v1:';
const REMOTE_TIMEOUT_MS = 3500;
const DEFAULT_REMOTE_URL = process.env.EXPO_PUBLIC_CHALLENGE_API_URL;

export function getTodayDateId(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidChallengeDateId(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isChallengeRound(value: unknown): value is ChallengeRound {
  if (!isRecord(value) || !Array.isArray(value.options) || value.options.length !== 4) {
    return false;
  }

  const optionsAreValid = value.options.every(
    (option) =>
      isRecord(option) &&
      isString(option.id) &&
      isString(option.label),
  );
  const optionIds = value.options.map((option) => (isRecord(option) ? option.id : null));
  const optionalFieldsAreValid =
    (value.mechanic === undefined ||
      value.mechanic === 'triple' ||
      value.mechanic === 'lightning') &&
    (value.correctOptionIds === undefined ||
      (value.mechanic === 'triple' &&
        Array.isArray(value.correctOptionIds) &&
        value.correctOptionIds.length === 3 &&
        new Set(value.correctOptionIds).size === 3 &&
        value.correctOptionIds.every(
          (id) =>
            typeof id === 'string' &&
            optionIds.includes(id) &&
            id !== value.intruderId,
        )));

  return (
    isString(value.id) &&
    isString(value.category) &&
    isString(value.prompt) &&
    isString(value.explanation) &&
    optionsAreValid &&
    isString(value.intruderId) &&
    optionIds.includes(value.intruderId) &&
    optionalFieldsAreValid
  );
}

function addDefaultMechanics(rounds: ChallengeRound[]): ChallengeRound[] {
  return rounds.map((round, index) => {
    if (round.mechanic) return round;
    if (index === 1) {
      return {
        ...round,
        mechanic: 'triple',
        correctOptionIds: round.options
          .filter((option) => option.id !== round.intruderId)
          .map((option) => option.id),
      };
    }
    if (index === 3) return { ...round, mechanic: 'lightning' };
    return round;
  });
}

function parseChallenge(value: unknown, dateId: string): DailyChallenge | null {
  if (
    !isRecord(value) ||
    value.challengeId !== dateId ||
    !Array.isArray(value.rounds) ||
    value.rounds.length === 0 ||
    !value.rounds.every(isChallengeRound)
  ) {
    return null;
  }

  const optionalFieldsAreValid =
    (value.number === undefined ||
      (typeof value.number === 'number' && Number.isInteger(value.number))) &&
    (value.title === undefined || isString(value.title)) &&
    (value.timeLimitSec === undefined ||
      (typeof value.timeLimitSec === 'number' &&
        Number.isFinite(value.timeLimitSec) &&
        value.timeLimitSec > 0)) &&
    (value.maxMistakes === undefined ||
      (typeof value.maxMistakes === 'number' &&
        Number.isInteger(value.maxMistakes) &&
        value.maxMistakes > 0));
  if (!optionalFieldsAreValid) return null;

  const defaults = getBundledChallengeForDate(dateId);
  return {
    challengeId: dateId,
    number:
      typeof value.number === 'number' && Number.isInteger(value.number)
        ? value.number
        : defaults.number,
    title: isString(value.title) ? value.title : defaults.title,
    timeLimitSec:
      typeof value.timeLimitSec === 'number' ? value.timeLimitSec : defaults.timeLimitSec,
    maxMistakes:
      typeof value.maxMistakes === 'number' ? value.maxMistakes : defaults.maxMistakes,
    rounds: addDefaultMechanics(value.rounds),
  };
}

function buildRemoteUrl(remoteUrl: string, dateId: string): string {
  if (remoteUrl.includes('{dateId}')) {
    return remoteUrl.replace('{dateId}', encodeURIComponent(dateId));
  }

  const fragmentIndex = remoteUrl.indexOf('#');
  const baseUrl = fragmentIndex === -1 ? remoteUrl : remoteUrl.slice(0, fragmentIndex);
  const fragment = fragmentIndex === -1 ? '' : remoteUrl.slice(fragmentIndex);
  const separator = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${separator}dateId=${encodeURIComponent(dateId)}${fragment}`;
}

async function loadRemoteChallenge(
  dateId: string,
  remoteUrl: string,
): Promise<DailyChallenge | null> {
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;

  try {
    const request = fetch(buildRemoteUrl(remoteUrl, dateId), {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) {
        throw new Error(`El servidor respondió con HTTP ${response.status}.`);
      }
      return (await response.json()) as unknown;
    });

    const timeoutRequest = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => {
        controller.abort();
        reject(new Error(`La petición superó ${REMOTE_TIMEOUT_MS} ms.`));
      }, REMOTE_TIMEOUT_MS);
    });
    const payload = await Promise.race([request, timeoutRequest]);

    const challenge = parseChallenge(payload, dateId);
    if (!challenge) {
      console.warn(`El reto remoto para ${dateId} no tiene una estructura válida.`);
      return null;
    }

    return challenge;
  } catch (error) {
    console.warn(`No se pudo obtener el reto remoto para ${dateId}.`, error);
    return null;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

async function loadCachedChallenge(dateId: string): Promise<DailyChallenge | null> {
  try {
    const cached = await AsyncStorage.getItem(`${CACHE_KEY_PREFIX}${dateId}`);
    if (cached === null) return null;

    const parsed: unknown = JSON.parse(cached);
    const challenge = parseChallenge(parsed, dateId);
    if (challenge) {
      return challenge;
    }

    console.warn(`La caché del reto ${dateId} no tiene una estructura válida.`);
  } catch (error) {
    console.warn(`No se pudo leer la caché del reto ${dateId}.`, error);
  }

  return null;
}

async function cacheChallenge(challenge: DailyChallenge): Promise<void> {
  try {
    await AsyncStorage.setItem(
      `${CACHE_KEY_PREFIX}${challenge.challengeId}`,
      JSON.stringify(challenge),
    );
  } catch (error) {
    console.warn(`No se pudo guardar en caché el reto ${challenge.challengeId}.`, error);
  }
}

/**
 * La respuesta remota debe incluir challengeId y rondas con cuatro opciones,
 * intruderId válido, categoría, consigna y explicación. Las mecánicas opcionales
 * admiten 'triple' (con correctOptionIds) y 'lightning'; las rondas antiguas
 * reciben mecánicas por defecto en las posiciones 2 y 4. Los metadatos opcionales
 * se completan con el reto empaquetado. Sin URL/red, usa caché y fallback.
 * Se añade ?dateId=YYYY-MM-DD a la URL, salvo que incluya el marcador {dateId}.
 */
export async function getChallengeForDate(
  dateId: string,
  remoteUrl = DEFAULT_REMOTE_URL,
): Promise<DailyChallenge> {
  if (!isValidChallengeDateId(dateId)) {
    throw new RangeError('dateId debe ser una fecha válida con formato YYYY-MM-DD.');
  }

  if (remoteUrl) {
    const remoteChallenge = await loadRemoteChallenge(dateId, remoteUrl);
    if (remoteChallenge) {
      await cacheChallenge(remoteChallenge);
      return remoteChallenge;
    }
  }

  const cachedChallenge = await loadCachedChallenge(dateId);
  const bundledChallenge = cachedChallenge ?? getBundledChallengeForDate(dateId);
  return {
    ...bundledChallenge,
    rounds: addDefaultMechanics(bundledChallenge.rounds),
  };
}
