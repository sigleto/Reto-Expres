export type ChallengeOption = {
  id: string;
  label: string;
};

export type ChallengeRound = {
  id: string;
  category: string;
  prompt: string;
  options: ChallengeOption[];
  intruderId: string;
  mechanic?: 'triple' | 'lightning';
  correctOptionIds?: string[];
  explanation: string;
};

export type DailyChallenge = {
  challengeId: string;
  number: number;
  title: string;
  timeLimitSec: number;
  maxMistakes?: number;
  rounds: ChallengeRound[];
};

export type RoundOutcome = 'ok' | 'fail' | 'skipped';

export type DayResult = {
  score: number;
  bonusPoints?: number;
  correctCount: number;
  totalRounds: number;
  timeUsedSec: number;
  mistakesCount: number;
  outcomePattern: RoundOutcome[];
  completedAt: string;
};

export type MedalId = 'perfect' | 'speed' | 'streak-7';

export type UserProgressState = {
  currentStreak: number;
  bestStreak: number;
  totalPlayed: number;
  lastCompletedDate: string | null;
  resultsByDate: Record<string, DayResult>;
  unlockedMedals: MedalId[];
};
