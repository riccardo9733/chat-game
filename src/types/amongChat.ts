import type { Timestamp } from "firebase/firestore";

export type GameType = "incognito" | "amongchat" | "dramachat";

export type AmongRole = "crewmate" | "impostor";

export type AmongPhase =
  | "OPERATIVE"
  | "MEETING_DISCUSS"
  | "MEETING_VOTE"
  | "MEETING_RESULT";

export type AmongTaskType = "code" | "hold" | "sequence" | "sync";

export type AmongSabotageType = "blackout" | "reactor";

export type AmongWinner = "CREWMATES" | "IMPOSTORS";

export interface AmongSettings {
  impostorCount: number;
  discussionSeconds: number;
  revealRoleOnEject: boolean;
}

export interface AmongBody {
  id: string;
  victimId: string;
  victimName: string;
  channelId: string;
  reported: boolean;
}

export interface AmongSabotage {
  type: AmongSabotageType;
  startedAt: Timestamp;
  endsAt: Timestamp;
  stabilizingIds: string[];
}

export interface AmongSyncRequest {
  playerId: string;
  playerName: string;
  expiresAt: number;
}

export interface AmongVoteEntry {
  voterId: string;
  voterName: string;
}

export interface AmongMeeting {
  type: "emergency" | "report";
  calledById: string;
  calledByName: string;
  victimName?: string;
  channelId?: string;
  discussEndsAt: Timestamp;
  voteEndsAt: Timestamp;
  resultEndsAt?: Timestamp;
  ejectedId?: string | null;
  ejectedName?: string | null;
  ejectedRole?: AmongRole | null;
  isTie?: boolean;
  votesBreakdown?: Record<string, AmongVoteEntry[]>;
}

export interface AmongState {
  phase: AmongPhase;
  meetingRound: number;
  activeChannels: string[];
  bodies: AmongBody[];
  sabotage: AmongSabotage | null;
  lastSabotageEndedAt: Timestamp | null;
  nextEmergencyAllowedAt: Timestamp | null;
  displayedTaskProgress: number;
  syncRequests: Record<string, AmongSyncRequest>;
  meeting: AmongMeeting | null;
  winner: AmongWinner | null;
  winReason: string | null;
}

export interface AmongTask {
  id: string;
  channelId: string;
  type: AmongTaskType;
  title: string;
  completed: boolean;
  code?: string;
  sequence?: number[];
}

export interface AmongPlayerState {
  role: AmongRole;
  isAlive: boolean;
  currentChannel: string;
  movingToChannel: string | null;
  moveCompletesAt: number | null;
  tasks: AmongTask[];
  lastKillAt: number | null;
  lastTunnelAt: number | null;
  emergencyUsed: boolean;
  voteTarget: string | null;
}

export interface AmongMessageDoc {
  id: string;
  channelId: string;
  meetingRound: number;
  senderId: string;
  senderName: string;
  text: string;
  isSystem: boolean;
  createdAt: Timestamp | null;
}

export interface AmongLogDoc {
  id: string;
  text: string;
  createdAt: Timestamp | null;
}

export interface AmongChannelMeta {
  id: string;
  name: string;
  shortDesc: string;
  emoji: string;
}

export const AMONG_CHANNEL_META: Record<string, AmongChannelMeta> = {
  mensa: {
    id: "mensa",
    name: "mensa",
    shortDesc: "Punto d'incontro e pulsante emergenza",
    emoji: "🍽️",
  },
  server: {
    id: "server",
    name: "server",
    shortDesc: "Rack di rete e backup critici",
    emoji: "🖥️",
  },
  reattore: {
    id: "reattore",
    name: "reattore",
    shortDesc: "Nucleo energetico e stabilizzazione",
    emoji: "⚛️",
  },
  archivio: {
    id: "archivio",
    name: "archivio",
    shortDesc: "Documenti riservati e log storici",
    emoji: "🗂️",
  },
  sicurezza: {
    id: "sicurezza",
    name: "sicurezza",
    shortDesc: "Feed live degli spostamenti",
    emoji: "📹",
  },
  laboratorio: {
    id: "laboratorio",
    name: "laboratorio",
    shortDesc: "Diagnostica bio e scanner",
    emoji: "🧪",
  },
  ombra: {
    id: "ombra",
    name: "ombra",
    shortDesc: "Canale criptato degli Impostori",
    emoji: "🕶️",
  },
  aldila: {
    id: "aldila",
    name: "aldila",
    shortDesc: "Frequenza riservata ai Fantasmi",
    emoji: "👻",
  },
  emergenza: {
    id: "emergenza",
    name: "emergenza",
    shortDesc: "Riunione plenaria e votazione",
    emoji: "🚨",
  },
};

export const AMONG_TIMERS = {
  MOVE_MS: 3_000,
  INITIAL_KILL_COOLDOWN_MS: 15_000,
  KILL_COOLDOWN_MS: 25_000,
  POST_MEETING_KILL_COOLDOWN_MS: 15_000,
  TUNNEL_COOLDOWN_MS: 20_000,
  SABOTAGE_COOLDOWN_MS: 20_000,
  BLACKOUT_DURATION_MS: 15_000,
  REACTOR_DURATION_MS: 35_000,
  INITIAL_EMERGENCY_COOLDOWN_MS: 20_000,
  POST_MEETING_EMERGENCY_COOLDOWN_MS: 30_000,
  MEETING_VOTE_SECONDS: 30,
  MEETING_RESULT_SECONDS: 8,
  SYNC_REQUEST_WINDOW_MS: 6_000,
} as const;
