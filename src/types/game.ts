import type { Timestamp } from "firebase/firestore";

export type RoomStatus = "LOBBY" | "PLAYING" | "WON" | "LOST";
export type Difficulty = "easy" | "medium" | "hard";

export interface PendingInvite {
  teamId: string;
  teamName: string;
  captainName: string;
}

export interface RoomDoc {
  status: RoomStatus;
  hostId: string;
  difficulty: Difficulty;
  teamCount: number;
  timerSeconds: number;
  endsAt: Timestamp | null;
  lastErrorCount: number | null;
  wordSetUsed: string[];
  createdAt: Timestamp;
}

export interface PlayerDoc {
  id: string;
  nickname: string;
  isHost: boolean;
  isCaptain: boolean;
  secretWord: string | null;
  trueTeamIndex: number | null;
  currentTeamId: string | null;
  pendingInvite: PendingInvite | null;
  joinedAt: Timestamp | null;
}

export interface TeamDoc {
  id: string;
  name: string;
  captainId: string;
  captainName: string;
  targetSize: number;
  memberIds: string[];
}

export interface MessageDoc {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: Timestamp | null;
}

export interface TeamCountOption {
  teamCount: number;
  sizes: number[];
  label: string;
}
