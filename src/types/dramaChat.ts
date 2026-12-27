import type { Timestamp } from "firebase/firestore";

export type DramaDifficulty = "easy" | "hard";

export type DramaCulpritType = "external" | "internal";

export type DramaClueStatus = "LOCKED" | "UNLOCKED" | "SHARED";

export type DramaMessageType =
  | "chat"
  | "system"
  | "initial_clue"
  | "shared_clue";

export interface DramaRoleDef {
  slot: string;
  required: boolean;
  title: string;
  publicBio: string;
}

export interface DramaInitialMessage {
  senderSlot: string;
  text: {
    easy: string;
    hard: string;
  };
  offsetMinutes?: number;
}

export interface DramaCaseClue {
  id: string;
  ownerSlot: string;
  label: string;
  topicHint: string;
  triggerHint: string;
  text: string;
}

export interface DramaCase {
  id: string;
  title: string;
  category: string;
  minPlayers: number;
  maxPlayers: number;
  culpritType: DramaCulpritType;
  synopsis: string;
  roles: DramaRoleDef[];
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

export interface DramaCastEntry {
  playerId: string;
  nickname: string;
  slot: string | null;
  roleTitle: string;
  publicBio: string;
}

export interface DramaClueState {
  id: string;
  ownerId: string | null;
  ownerName: string | null;
  label: string;
  text: string;
  topicHint: string;
  triggerHint: string;
  status: DramaClueStatus;
  unlockedByName: string | null;
}

export interface DramaState {
  caseId: string;
  caseTitle: string;
  caseCategory: string;
  culpritType: DramaCulpritType;
  interpolatedSynopsis: string;
  interpolatedChecklist: string[];
  interpolatedFullSolution: string;
  cast: DramaCastEntry[];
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
