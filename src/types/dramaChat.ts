import type { Timestamp } from "firebase/firestore";

export type DramaDifficulty = "easy" | "hard";

export type DramaClueStatus = "LOCKED" | "UNLOCKED" | "SHARED";

export type DramaMessageType =
  | "chat"
  | "system"
  | "initial_clue"
  | "shared_clue";

export interface DramaInitialMessage {
  senderName: string;
  clueLabel: string;
  text: string;
}

export interface DramaCaseClue {
  id: string;
  label: string;
  topicHint: string;
  triggerHint: string;
  text: string;
}

export interface DramaCase {
  id: string;
  title: string;
  category: string;
  synopsis: string;
  initialMessages: DramaInitialMessage[];
  clues: DramaCaseClue[];
  solutionChecklist: string[];
  fullSolution: string;
}

export interface DramaSettings {
  caseId: string;
  difficulty: DramaDifficulty;
  timerSeconds: number;
}

export interface DramaClueState {
  id: string;
  ownerId: string | null;
  ownerName: string | null;
  status: DramaClueStatus;
  unlockedByName: string | null;
}

export interface DramaState {
  caseId: string;
  caseTitle: string;
  difficulty: DramaDifficulty;
  attemptsLeft: number;
  hintsLeft: number;
  lastHintAt: number | null;
  endsAt: Timestamp | null;
  clues: Record<string, DramaClueState>;
  lastSolutionFeedback: string | null;
  finalTheory: string | null;
}

export interface DramaMessageDoc {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  type: DramaMessageType;
  clueLabel?: string;
  clueId?: string;
  createdAt: Timestamp | null;
}

export const DRAMA_CONSTANTS = {
  MAX_ATTEMPTS: 3,
  MAX_HINTS: 2,
  HINT_COOLDOWN_MS: 90_000,
  MIN_MESSAGE_LENGTH: 10,
  MAX_THEORY_LENGTH: 500,
  DEFAULT_TIMER_SECONDS: 900,
  TIMER_OPTIONS: [600, 900, 1200] as const,
} as const;
