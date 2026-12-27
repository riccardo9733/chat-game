import type { Timestamp } from "firebase/firestore";
import type {
  AmongPlayerState,
  AmongSettings,
  AmongState,
  GameType,
} from "@/types/amongChat";
import type { DramaSettings, DramaState } from "@/types/dramaChat";

export type RoomStatus =
  | "LOBBY"
  | "PLAYING"
  | "WON"
  | "WON_TEAMS"
  | "WON_IMPOSTORS"
  | "WON_DRAMA"
  | "LOST_DRAMA"
  | "LOST";
export type Difficulty = "easy" | "medium" | "hard";
export type GameMode = "chat" | "live";

export interface PendingInvite {
  teamId: string;
  teamName: string;
  captainName: string;
}

export interface RoomDoc {
  status: RoomStatus;
  gameType?: GameType;
  mode?: GameMode;
  hostId: string;
  difficulty: Difficulty;
  teamCount: number;
  impostorCount?: number;
  timerSeconds: number;
  endsAt: Timestamp | null;
  lastErrorCount: number | null;
  wordSetUsed: string[];
  createdAt: Timestamp;
  lastActivityAt?: Timestamp;
  amongSettings?: AmongSettings;
  among?: AmongState | null;
  dramaSettings?: DramaSettings;
  drama?: DramaState | null;
}

export interface PlayerDoc {
  id: string;
  nickname: string;
  isHost: boolean;
  isCaptain: boolean;
  isImpostor?: boolean;
  secretWord: string | null;
  trueTeamIndex: number | null;
  currentTeamId: string | null;
  pendingInvite: PendingInvite | null;
  clue?: string | null;
  clueUpdatedAt?: Timestamp | null;
  joinedAt: Timestamp | null;
  among?: AmongPlayerState | null;
}

export interface KickVote {
  targetId: string;
  targetName: string;
  startedById: string;
  startedByName: string;
  votesYes: string[];
  votesNo: string[];
}

export interface TeamDoc {
  id: string;
  name: string;
  captainId: string;
  captainName: string;
  targetSize: number;
  memberIds: string[];
  activeKickVote?: KickVote | null;
}

export interface MessageDoc {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  teamId?: string | null;
  createdAt: Timestamp | null;
}

export interface TeamCountOption {
  teamCount: number;
  sizes: number[];
  label: string;
}
