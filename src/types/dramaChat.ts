import type { Timestamp } from "firebase/firestore";

export type DramaDifficulty = "easy" | "hard";

export type DramaCulpritType = "external" | "internal";

export type DramaClueStatus = "LOCKED" | "UNLOCKED" | "SHARED";

export type DramaClueVisibility = "private" | "public_confrontation";

export type DramaClueTier = 1 | 2 | 3;

export type DramaClueType = "core" | "red_herring";

export type DramaClueTriggerMode = "any" | "peer_required";

export type DramaMessageType =
  | "chat"
  | "system"
  | "initial_clue"
  | "shared_clue"
  | "confrontation"
  | "external_event";

export interface DramaSpecialAction {
  id: string;
  label: string;
  description: string;
  targetClueId: string;
  chatAnnouncement: string;
  requiresClues?: string[];
}

export interface DramaMidGameEvent {
  id: string;
  triggerAfterCluesCount?: number;
  triggerAfterMinutes?: number;
  senderName: string;
  senderRole: string;
  text: string;
}

export interface DramaRoleDef {
  slot: string;
  required: boolean;
  title: string;
  publicBio: string;
  privateBriefing: string;
  specialAction?: DramaSpecialAction;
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
  visibility?: DramaClueVisibility;
  publicText?: string;
  tier: DramaClueTier;
  requiresClues?: string[];
  clueType: DramaClueType;
  optional: boolean;
  triggerMode?: DramaClueTriggerMode;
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
  midGameEvents?: DramaMidGameEvent[];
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
  specialAction?: DramaSpecialAction;
}

export interface DramaPrivateBriefingDoc {
  playerId: string;
  slot: string | null;
  privateBriefing: string;
}

export interface DramaClueState {
  id: string;
  ownerId: string | null;
  ownerName: string | null;
  ownerSlot: string | null;
  label: string;
  text: string;
  publicText?: string;
  topicHint: string;
  triggerHint?: string;
  status: DramaClueStatus;
  unlockedByName: string | null;
  visibility: DramaClueVisibility;
  tier: DramaClueTier;
  requiresClues?: string[];
  clueType: DramaClueType;
  optional: boolean;
  triggerMode?: DramaClueTriggerMode;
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
  startedAtMs?: number;
  endsAt: Timestamp | null;
  clues: Record<string, DramaClueState>;
  usedSpecialActions?: Record<string, boolean>;
  triggeredMidGameEvents?: string[];
  lastSolutionFeedback: string | null;
  finalTheory: string | null;
}

export interface DramaMessageDoc {
  id: string;
  senderId: string;
  senderName: string;
  senderRole?: string;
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
  MAX_MESSAGE_LENGTH: 350,
  MAX_THEORY_LENGTH: 500,
  DEFAULT_TIMER_SECONDS: 900,
  TIMER_OPTIONS: [600, 900, 1200] as const,
} as const;
