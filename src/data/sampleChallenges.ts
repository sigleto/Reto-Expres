import type { ChallengeRound, DailyChallenge } from '../types/challenge';

type OptionLabels = [string, string, string, string];

function createRound(
  id: string,
  category: string,
  prompt: string,
  labels: OptionLabels,
  intruderIndex: 0 | 1 | 2 | 3,
  explanation: string,
): ChallengeRound {
  const options = labels.map((label, index) => ({
    id: `${id}-option-${index + 1}`,
    label,
  }));

  return {
    id,
    category,
    prompt,
    options,
    intruderId: options[intruderIndex].id,
    explanation,
  };
}

function createChallenge(
  challengeId: string,
  number: number,
  rounds: ChallengeRound[],
): DailyChallenge {
  return {
    challengeId,
    number,
    title: `Reto exprés #${String(number).padStart(3, '0')}`,
    timeLimitSec: 90,
    maxMistakes: 2,
    rounds,
  };
}

export const SAMPLE_CHALLENGES: DailyChallenge[] = [
  createChallenge('2026-12-03', 41, [
    createRound(
      '041-01',
      'Ciencia cotidiana',
      '¿Cuál no describe un estado de la materia?',
      ['Sólido', 'Líquido', 'Gaseoso', 'Nublado'],
      3,
      'Sólido, líquido y gaseoso son estados de la materia; granito es una roca.',
    ),
    createRound(
      '041-02',
      'Geografía europea',
      '¿Cuál no es una capital?',
      ['Lisboa', 'Roma', 'Milán', 'Atenas'],
      2,
      'Milán es una ciudad italiana, pero la capital de Italia es Roma.',
    ),
    createRound(
      '041-03',
      'Números',
      '¿Cuál no equivale a una cuarta parte?',
      ['0,25', '1/4', '25 %', '0,4'],
      3,
      '0,4 equivale al 40 %; las otras opciones representan una cuarta parte.',
    ),
    createRound(
      '041-04',
      'Naturaleza',
      '¿Cuál no es un mamífero?',
      ['Delfín', 'Murciélago', 'Pingüino', 'Nutria'],
      2,
      'El pingüino es un ave; los otros tres son mamíferos.',
    ),
    createRound(
      '041-05',
      'Lengua',
      '¿Cuál está escrita en plural?',
      ['Lápiz', 'Árbol', 'Reloj', 'Flores'],
      3,
      'Flores está en plural; las otras palabras están en singular.',
    ),
  ]),
  createChallenge('2026-12-04', 42, [
    createRound(
      '042-01',
      'Alimentación',
      '¿Cuál no es una fruta?',
      ['Pera', 'Tomate', 'Zanahoria', 'Uva'],
      2,
      'La zanahoria es una raíz; pera, tomate y uva son frutos.',
    ),
    createRound(
      '042-02',
      'Geografía de España',
      '¿Cuál no es una comunidad autónoma?',
      ['La Rioja', 'Cantabria', 'Asturias', 'Oporto'],
      3,
      'Oporto es una ciudad de Portugal.',
    ),
    createRound(
      '042-03',
      'Cálculo rápido',
      '¿Cuál no equivale a 2?',
      ['1 + 1', '8 / 4', '10 - 8', '2 × 3'],
      3,
      '2 × 3 da 6; las otras operaciones dan 2.',
    ),
    createRound(
      '042-04',
      'Tiempo',
      '¿Cuál no es una unidad de tiempo?',
      ['Minuto', 'Semana', 'Kilómetro', 'Hora'],
      2,
      'El kilómetro mide distancia.',
    ),
    createRound(
      '042-05',
      'Animales',
      '¿Cuál no es un insecto?',
      ['Abeja', 'Araña', 'Mariposa', 'Hormiga'],
      1,
      'La araña es un arácnido; los otros son insectos.',
    ),
  ]),
  createChallenge('2026-12-05', 43, [
    createRound(
      '043-01',
      'Idioma y uso cotidiano',
      '¿Qué expresión se aparta de las otras por su uso o construcción?',
      ['A ojos vistas', 'A ciencia cierta', 'De motu propio', 'En base a ello'],
      3,
      '«En base a ello» suele recomendarse sustituir por «basándose en ello» o «sobre esa base».',
    ),
    createRound(
      '043-02',
      'Geografía de España',
      '¿Qué río no desemboca en el océano Atlántico?',
      ['Guadiana', 'Miño', 'Segura', 'Duero'],
      2,
      'El Segura desemboca en el mar Mediterráneo; los otros llegan al Atlántico.',
    ),
    createRound(
      '043-03',
      'Lógica y números rápidos',
      '¿Qué valor no equivale a los otros?',
      ['0,75', '3/4', '75 %', '7/8'],
      3,
      '7/8 equivale a 0,875; los otros valores equivalen a 0,75.',
    ),
    createRound(
      '043-04',
      'Consumo y mito/realidad',
      '¿Qué afirmación es la insegura?',
      [
        'Congelar no mata las bacterias ya presentes',
        'La fecha de consumo preferente no implica peligro inmediato',
        'Meter comida caliente directa a la nevera sube su temperatura interna',
        'Enfriar un alimento a temperatura ambiente 6 horas es seguro',
      ],
      3,
      'Dejar comida perecedera seis horas a temperatura ambiente puede favorecer la proliferación bacteriana.',
    ),
    createRound(
      '043-05',
      'Cultura y curiosidades cotidianas',
      '¿Qué opción no es una de las agujas del reloj?',
      ['Horaria', 'Minutero', 'Segundero', 'Cronógrafo'],
      3,
      'Un cronógrafo es una función o tipo de reloj, no una aguja.',
    ),
  ]),
];

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function getChallengeForDate(challengeId: string): DailyChallenge {
  if (!isIsoDate(challengeId)) {
    throw new RangeError('challengeId debe ser una fecha válida con formato YYYY-MM-DD.');
  }

  const datedChallenge = SAMPLE_CHALLENGES.find(
    (challenge) => challenge.challengeId === challengeId,
  );

  if (datedChallenge) {
    return datedChallenge;
  }

  const dayNumber = Math.floor(Date.parse(`${challengeId}T00:00:00.000Z`) / 86_400_000);
  const fallbackIndex =
    ((dayNumber % SAMPLE_CHALLENGES.length) + SAMPLE_CHALLENGES.length) %
    SAMPLE_CHALLENGES.length;

  return {
    ...SAMPLE_CHALLENGES[fallbackIndex],
    challengeId,
  };
}
