import {
  Timestamp,
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { PlayerDoc, RoomDoc } from "@/types/game";
import {
  AMONG_TIMERS,
  type AmongBody,
  type AmongPlayerState,
  type AmongRole,
  type AmongSabotageType,
  type AmongSettings,
  type AmongState,
  type AmongTask,
  type AmongTaskType,
  type AmongVoteEntry,
  type GameType,
} from "@/types/amongChat";

export function getEffectiveGameType(room: Pick<RoomDoc, "gameType"> | null | undefined): GameType {
  return room?.gameType === "amongchat" ? "amongchat" : "incognito";
}

export function getDefaultAmongImpostorCount(playerCount: number): number {
  if (playerCount <= 6) return 1;
  if (playerCount <= 11) return 2;
  if (playerCount <= 16) return 3;
  return 4;
}

export function getMaxAmongImpostors(playerCount: number): number {
  return Math.max(1, Math.floor((playerCount - 1) / 2));
}

export function getEffectiveAmongSettings(
  room: Pick<RoomDoc, "amongSettings"> | null | undefined,
  playerCount: number
): AmongSettings {
  const maxImp = getMaxAmongImpostors(playerCount);
  const defaultImp = Math.min(getDefaultAmongImpostorCount(playerCount), maxImp);
  const raw = room?.amongSettings;
  const impostorCount =
    raw && typeof raw.impostorCount === "number"
      ? Math.min(Math.max(1, raw.impostorCount), maxImp)
      : defaultImp;
  const discussionSeconds =
    raw && [45, 60, 90].includes(raw.discussionSeconds)
      ? raw.discussionSeconds
      : 60;
  const revealRoleOnEject =
    raw && typeof raw.revealRoleOnEject === "boolean"
      ? raw.revealRoleOnEject
      : true;
  return { impostorCount, discussionSeconds, revealRoleOnEject };
}

export function getAmongChannelsAndTaskCount(playerCount: number): {
  channels: string[];
  tasksPerPlayer: number;
} {
  if (playerCount <= 5) {
    return {
      channels: ["mensa", "server", "reattore"],
      tasksPerPlayer: 3,
    };
  }
  if (playerCount <= 9) {
    return {
      channels: ["mensa", "server", "reattore", "archivio"],
      tasksPerPlayer: 4,
    };
  }
  if (playerCount <= 14) {
    return {
      channels: ["mensa", "server", "reattore", "archivio", "sicurezza"],
      tasksPerPlayer: 4,
    };
  }
  return {
    channels: [
      "mensa",
      "server",
      "reattore",
      "archivio",
      "sicurezza",
      "laboratorio",
    ],
    tasksPerPlayer: 5,
  };
}

export async function updateGameType(
  roomCode: string,
  gameType: GameType,
  playerCount: number
): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  if (gameType === "amongchat") {
    const defaults: AmongSettings = {
      impostorCount: Math.min(
        getDefaultAmongImpostorCount(playerCount),
        getMaxAmongImpostors(playerCount)
      ),
      discussionSeconds: 60,
      revealRoleOnEject: true,
    };
    await updateDoc(roomRef, {
      gameType,
      amongSettings: defaults,
      lastActivityAt: serverTimestamp(),
    });
  } else {
    await updateDoc(roomRef, {
      gameType,
      lastActivityAt: serverTimestamp(),
    });
  }
}

export async function updateAmongSettings(
  roomCode: string,
  updates: Partial<AmongSettings>,
  playerCount: number
): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const snap = await getDoc(roomRef);
  if (!snap.exists()) return;
  const current = getEffectiveAmongSettings(snap.data() as RoomDoc, playerCount);
  const merged: AmongSettings = { ...current, ...updates };
  const maxImp = getMaxAmongImpostors(playerCount);
  merged.impostorCount = Math.min(Math.max(1, merged.impostorCount), maxImp);
  await updateDoc(roomRef, {
    amongSettings: merged,
    lastActivityAt: serverTimestamp(),
  });
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const TASK_TITLES: Record<string, Record<AmongTaskType, string>> = {
  mensa: {
    code: "Sblocca terminale provviste",
    hold: "Ricalibra sensore ossigeno",
    sequence: "Riavvia pannello luci",
    sync: "Verifica pressione mensa",
  },
  server: {
    code: "Autentica chiave rack",
    hold: "Scarica buffer di rete",
    sequence: "Riallinea nodi fibra",
    sync: "Sincronizza backup locale",
  },
  reattore: {
    code: "Inserisci codice nucleo",
    hold: "Stabilizza bobina plasma",
    sequence: "Sequenza di raffreddamento",
    sync: "Bilancia flusso energetico",
  },
  archivio: {
    code: "Decifra file sigillato",
    hold: "Indicizza registro storico",
    sequence: "Riordina chiavi accesso",
    sync: "Convalida firma archivio",
  },
  sicurezza: {
    code: "Ripristina feed cam",
    hold: "Pulizia cache sensori",
    sequence: "Calibra frequenze radar",
    sync: "Accoppia relay sicurezza",
  },
  laboratorio: {
    code: "Autorizza scansione bio",
    hold: "Centrifuga campione A",
    sequence: "Miscela reagenti verdi",
    sync: "Sincronizza spettrometro",
  },
};

function generatePinCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function generateSequence(): number[] {
  return shuffle([0, 1, 2, 3]);
}

function generateTasksForPlayer(
  channels: string[],
  count: number,
  playerId: string
): AmongTask[] {
  const types: AmongTaskType[] = ["code", "hold", "sequence", "sync"];
  const pickedChannels = shuffle(channels);
  const tasks: AmongTask[] = [];
  for (let i = 0; i < count; i++) {
    const channelId = pickedChannels[i % pickedChannels.length];
    const type =
      i === 0 ? "code" : types[Math.floor(Math.random() * types.length)];
    const title =
      TASK_TITLES[channelId]?.[type] ?? `Diagnostica #${channelId}`;
    const task: AmongTask = {
      id: `${playerId}_t${i}_${Math.floor(Math.random() * 10000)}`,
      channelId,
      type,
      title,
      completed: false,
    };
    if (type === "code") task.code = generatePinCode();
    if (type === "sequence") task.sequence = generateSequence();
    tasks.push(task);
  }
  return tasks;
}

export function computeRealTaskProgress(players: PlayerDoc[]): number {
  const crewmates = players.filter((p) => p.among?.role === "crewmate");
  let total = 0;
  let done = 0;
  for (const c of crewmates) {
    for (const t of c.among?.tasks ?? []) {
      total += 1;
      if (t.completed) done += 1;
    }
  }
  if (total === 0) return 0;
  return Math.min(100, Math.round((done / total) * 100));
}

export function getRemainingKillCooldownMs(
  lastKillAt: number | null | undefined,
  nowMs: number = Date.now()
): number {
  if (!lastKillAt) return 0;
  return Math.max(
    0,
    lastKillAt + AMONG_TIMERS.KILL_COOLDOWN_MS - nowMs
  );
}

export function getRemainingTunnelCooldownMs(
  lastTunnelAt: number | null | undefined,
  nowMs: number = Date.now()
): number {
  if (!lastTunnelAt) return 0;
  return Math.max(
    0,
    lastTunnelAt + AMONG_TIMERS.TUNNEL_COOLDOWN_MS - nowMs
  );
}

export function getRemainingSabotageCooldownMs(
  lastSabotageEndedAt: Timestamp | null | undefined,
  nowMs: number = Date.now()
): number {
  if (!lastSabotageEndedAt) return 0;
  return Math.max(
    0,
    lastSabotageEndedAt.toMillis() + AMONG_TIMERS.SABOTAGE_COOLDOWN_MS - nowMs
  );
}

export async function sendAmongMessage(
  roomCode: string,
  payload: {
    channelId: string;
    meetingRound: number;
    senderId: string;
    senderName: string;
    text: string;
    isSystem?: boolean;
  }
): Promise<void> {
  const clean = payload.text.trim();
  if (!clean) return;
  await addDoc(collection(db, "rooms", roomCode, "amongMessages"), {
    channelId: payload.channelId,
    meetingRound: payload.meetingRound,
    senderId: payload.senderId,
    senderName: payload.senderName,
    text: clean,
    isSystem: Boolean(payload.isSystem),
    createdAt: serverTimestamp(),
  });
}

export async function addAmongLog(roomCode: string, text: string): Promise<void> {
  await addDoc(collection(db, "rooms", roomCode, "amongLogs"), {
    text,
    createdAt: serverTimestamp(),
  });
}

export async function startAmongGame(roomCode: string): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) throw new Error("Stanza non trovata.");
  const room = roomSnap.data() as RoomDoc;

  const playersSnap = await getDocs(collection(db, "rooms", roomCode, "players"));
  const players: PlayerDoc[] = playersSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<PlayerDoc, "id">),
  }));

  if (players.length < 4) {
    throw new Error("Servono almeno 4 giocatori per iniziare Among Chat.");
  }

  const settings = getEffectiveAmongSettings(room, players.length);
  const { channels, tasksPerPlayer } = getAmongChannelsAndTaskCount(
    players.length
  );

  const shuffled = shuffle(players);
  const impostorIds = new Set(
    shuffled.slice(0, settings.impostorCount).map((p) => p.id)
  );

  const [oldMsgs, oldLogs] = await Promise.all([
    getDocs(collection(db, "rooms", roomCode, "amongMessages")),
    getDocs(collection(db, "rooms", roomCode, "amongLogs")),
  ]);

  const batch = writeBatch(db);
  oldMsgs.forEach((d) => batch.delete(d.ref));
  oldLogs.forEach((d) => batch.delete(d.ref));

  const nowMs = Date.now();
  const initialLastKillAt =
    nowMs -
    (AMONG_TIMERS.KILL_COOLDOWN_MS - AMONG_TIMERS.INITIAL_KILL_COOLDOWN_MS);

  for (const p of players) {
    const isImp = impostorIds.has(p.id);
    const amongPlayer: AmongPlayerState = {
      role: isImp ? "impostor" : "crewmate",
      isAlive: true,
      currentChannel: "mensa",
      movingToChannel: null,
      moveCompletesAt: null,
      tasks: generateTasksForPlayer(channels, tasksPerPlayer, p.id),
      lastKillAt: isImp ? initialLastKillAt : null,
      lastTunnelAt: null,
      emergencyUsed: false,
      voteTarget: null,
    };
    batch.update(doc(db, "rooms", roomCode, "players", p.id), {
      among: amongPlayer,
    });
  }

  const amongState: AmongState = {
    phase: "OPERATIVE",
    meetingRound: 1,
    activeChannels: channels,
    bodies: [],
    sabotage: null,
    lastSabotageEndedAt: null,
    nextEmergencyAllowedAt: Timestamp.fromMillis(
      nowMs + AMONG_TIMERS.INITIAL_EMERGENCY_COOLDOWN_MS
    ),
    displayedTaskProgress: 0,
    syncRequests: {},
    meeting: null,
    winner: null,
    winReason: null,
  };

  batch.update(roomRef, {
    status: "PLAYING",
    gameType: "amongchat",
    amongSettings: settings,
    among: amongState,
    lastActivityAt: serverTimestamp(),
  });

  await batch.commit();

  await sendAmongMessage(roomCode, {
    channelId: "mensa",
    meetingRound: 1,
    senderId: "system",
    senderName: "Sistema",
    text: "📡 Missione avviata. Restate in silenzio e comunicate solo via chat. Completate le task o smascherate gli Impostori!",
    isSystem: true,
  });
}

export async function startChannelMove(
  roomCode: string,
  playerId: string,
  targetChannel: string
): Promise<void> {
  const playerRef = doc(db, "rooms", roomCode, "players", playerId);
  const nowMs = Date.now();
  await updateDoc(playerRef, {
    "among.movingToChannel": targetChannel,
    "among.moveCompletesAt": nowMs + AMONG_TIMERS.MOVE_MS,
  });
}

export async function cancelChannelMove(
  roomCode: string,
  playerId: string
): Promise<void> {
  await updateDoc(doc(db, "rooms", roomCode, "players", playerId), {
    "among.movingToChannel": null,
    "among.moveCompletesAt": null,
  });
}

export async function completeChannelMove(
  roomCode: string,
  playerId: string
): Promise<{
  moved: boolean;
  fromChannel?: string;
  toChannel?: string;
  meetingRound?: number;
  playerName?: string;
  isAlive?: boolean;
}> {
  const roomRef = doc(db, "rooms", roomCode);
  const playerRef = doc(db, "rooms", roomCode, "players", playerId);

  const result = await runTransaction(db, async (tx) => {
    const [roomSnap, playerSnap] = await Promise.all([
      tx.get(roomRef),
      tx.get(playerRef),
    ]);
    if (!roomSnap.exists() || !playerSnap.exists()) return { moved: false };
    const room = roomSnap.data() as RoomDoc;
    const player = playerSnap.data() as Omit<PlayerDoc, "id">;
    const among = room.among;
    const pAmong = player.among;
    if (!among || !pAmong || among.phase !== "OPERATIVE") {
      return { moved: false };
    }
    const target = pAmong.movingToChannel;
    if (!target || !among.activeChannels.includes(target)) {
      return { moved: false };
    }
    const fromChannel = pAmong.currentChannel;
    tx.update(playerRef, {
      "among.currentChannel": target,
      "among.movingToChannel": null,
      "among.moveCompletesAt": null,
    });
    return {
      moved: true,
      fromChannel,
      toChannel: target,
      meetingRound: among.meetingRound,
      playerName: player.nickname,
      isAlive: pAmong.isAlive,
    };
  });

  if (
    result.moved &&
    result.fromChannel &&
    result.toChannel &&
    result.fromChannel !== result.toChannel &&
    result.isAlive
  ) {
    const round = result.meetingRound ?? 1;
    const name = result.playerName ?? "Qualcuno";
    await Promise.all([
      sendAmongMessage(roomCode, {
        channelId: result.toChannel,
        meetingRound: round,
        senderId: "system",
        senderName: "Sistema",
        text: `→ ${name} è entrato in #${result.toChannel}`,
        isSystem: true,
      }),
      addAmongLog(
        roomCode,
        `${name}: #${result.fromChannel} → #${result.toChannel}`
      ),
    ]);
  }

  return result;
}

export async function tunnelToChannel(
  roomCode: string,
  playerId: string,
  targetChannel: string
): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const playerRef = doc(db, "rooms", roomCode, "players", playerId);
  const nowMs = Date.now();

  await runTransaction(db, async (tx) => {
    const [roomSnap, playerSnap] = await Promise.all([
      tx.get(roomRef),
      tx.get(playerRef),
    ]);
    if (!roomSnap.exists() || !playerSnap.exists()) {
      throw new Error("Stanza o giocatore non trovato.");
    }
    const room = roomSnap.data() as RoomDoc;
    const player = playerSnap.data() as Omit<PlayerDoc, "id">;
    const among = room.among;
    const pAmong = player.among;
    if (!among || !pAmong || among.phase !== "OPERATIVE") {
      throw new Error("Proxy non disponibile ora.");
    }
    if (pAmong.role !== "impostor" || !pAmong.isAlive) {
      throw new Error("Solo gli Impostori vivi possono usare il Proxy.");
    }
    if (!among.activeChannels.includes(targetChannel)) {
      throw new Error("Canale non valido.");
    }
    const cd = getRemainingTunnelCooldownMs(pAmong.lastTunnelAt, nowMs);
    if (cd > 0) {
      throw new Error(`Proxy in ricarica (${Math.ceil(cd / 1000)}s).`);
    }
    tx.update(playerRef, {
      "among.currentChannel": targetChannel,
      "among.movingToChannel": null,
      "among.moveCompletesAt": null,
      "among.lastTunnelAt": nowMs,
    });
  });
}

export async function requestSyncTask(
  roomCode: string,
  channelId: string,
  playerId: string,
  playerName: string
): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  await updateDoc(roomRef, {
    [`among.syncRequests.${channelId}`]: {
      playerId,
      playerName,
      expiresAt: Date.now() + AMONG_TIMERS.SYNC_REQUEST_WINDOW_MS,
    },
  });
}

export async function completeAmongTask(
  roomCode: string,
  playerId: string,
  taskId: string
): Promise<{ won: boolean; channelId?: string; meetingRound?: number; playerName?: string }> {
  const roomRef = doc(db, "rooms", roomCode);
  const playerRef = doc(db, "rooms", roomCode, "players", playerId);

  // Leggi la lista dei giocatori prima della transazione per calcolare la somma reale
  const playersSnap = await getDocs(collection(db, "rooms", roomCode, "players"));
  const allPlayers: PlayerDoc[] = playersSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<PlayerDoc, "id">),
  }));

  const txResult = await runTransaction(db, async (tx) => {
    const [roomSnap, playerSnap] = await Promise.all([
      tx.get(roomRef),
      tx.get(playerRef),
    ]);
    if (!roomSnap.exists() || !playerSnap.exists()) {
      return { won: false };
    }
    const room = roomSnap.data() as RoomDoc;
    const player = playerSnap.data() as Omit<PlayerDoc, "id">;
    const among = room.among;
    const pAmong = player.among;
    if (!among || !pAmong || among.winner) {
      return { won: false };
    }

    const updatedTasks = pAmong.tasks.map((t) =>
      t.id === taskId ? { ...t, completed: true } : t
    );
    const taskObj = pAmong.tasks.find((t) => t.id === taskId);
    const channelId = taskObj?.channelId ?? pAmong.currentChannel;

    tx.update(playerRef, {
      "among.tasks": updatedTasks,
    });

    let allCrewmatesDone = false;
    if (pAmong.role === "crewmate") {
      let total = 0;
      let done = 0;
      for (const p of allPlayers) {
        if (p.among?.role !== "crewmate") continue;
        const tasks = p.id === playerId ? updatedTasks : p.among.tasks;
        for (const t of tasks) {
          total += 1;
          if (t.completed) done += 1;
        }
      }
      allCrewmatesDone = total > 0 && done === total;
    }

    if (allCrewmatesDone) {
      tx.update(roomRef, {
        status: "WON",
        "among.displayedTaskProgress": 100,
        "among.winner": "CREWMATES",
        "among.winReason": "Tutte le task completate",
        "among.sabotage": null,
        "among.meeting": null,
      });
      return {
        won: true,
        channelId,
        meetingRound: among.meetingRound,
        playerName: player.nickname,
      };
    }

    return {
      won: false,
      channelId,
      meetingRound: among.meetingRound,
      playerName: player.nickname,
    };
  });

  if (txResult.channelId && txResult.playerName) {
    await sendAmongMessage(roomCode, {
      channelId: txResult.channelId,
      meetingRound: txResult.meetingRound ?? 1,
      senderId: "system",
      senderName: "Sistema",
      text: `⚙️ ${txResult.playerName} ha completato una diagnostica`,
      isSystem: true,
    });
  }

  return txResult;
}

export async function simulateAmongTask(
  roomCode: string,
  channelId: string,
  meetingRound: number,
  playerName: string
): Promise<void> {
  await sendAmongMessage(roomCode, {
    channelId,
    meetingRound,
    senderId: "system",
    senderName: "Sistema",
    text: `⚙️ ${playerName} ha completato una diagnostica`,
    isSystem: true,
  });
}

export async function killPlayer(
  roomCode: string,
  killerId: string,
  victimId: string
): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const killerRef = doc(db, "rooms", roomCode, "players", killerId);
  const victimRef = doc(db, "rooms", roomCode, "players", victimId);

  const playersSnap = await getDocs(collection(db, "rooms", roomCode, "players"));
  const allPlayers: PlayerDoc[] = playersSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<PlayerDoc, "id">),
  }));

  const nowMs = Date.now();
  const txResult = await runTransaction(db, async (tx) => {
    const [roomSnap, killerSnap, victimSnap] = await Promise.all([
      tx.get(roomRef),
      tx.get(killerRef),
      tx.get(victimRef),
    ]);
    if (!roomSnap.exists() || !killerSnap.exists() || !victimSnap.exists()) {
      throw new Error("Dati stanza non trovati.");
    }
    const room = roomSnap.data() as RoomDoc;
    const killer = killerSnap.data() as Omit<PlayerDoc, "id">;
    const victim = victimSnap.data() as Omit<PlayerDoc, "id">;
    const among = room.among;
    const kAmong = killer.among;
    const vAmong = victim.among;

    if (!among || !kAmong || !vAmong || among.phase !== "OPERATIVE" || among.winner) {
      throw new Error("Non puoi eliminare ora.");
    }
    if (kAmong.role !== "impostor" || !kAmong.isAlive) {
      throw new Error("Solo gli Impostori vivi possono eliminare.");
    }
    if (vAmong.role !== "crewmate" || !vAmong.isAlive) {
      throw new Error("Bersaglio non valido.");
    }
    if (kAmong.currentChannel !== vAmong.currentChannel) {
      throw new Error("Devi essere nello stesso canale della vittima.");
    }
    const cd = getRemainingKillCooldownMs(kAmong.lastKillAt, nowMs);
    if (cd > 0) {
      throw new Error(`Elimina in ricarica (${Math.ceil(cd / 1000)}s).`);
    }

    const body: AmongBody = {
      id: `body_${victimId}_${nowMs}`,
      victimId,
      victimName: victim.nickname,
      channelId: vAmong.currentChannel,
      reported: false,
    };

    tx.update(killerRef, {
      "among.lastKillAt": nowMs,
    });
    tx.update(victimRef, {
      "among.isAlive": false,
      "among.movingToChannel": null,
      "among.moveCompletesAt": null,
    });

    const nextBodies = [...among.bodies, body];

    let aliveImpostors = 0;
    let aliveCrewmates = 0;
    for (const p of allPlayers) {
      if (!p.among) continue;
      const alive = p.id === victimId ? false : p.among.isAlive;
      if (!alive) continue;
      if (p.among.role === "impostor") aliveImpostors += 1;
      else aliveCrewmates += 1;
    }

    if (aliveImpostors >= aliveCrewmates) {
      tx.update(roomRef, {
        status: "LOST",
        "among.bodies": nextBodies,
        "among.winner": "IMPOSTORS",
        "among.winReason": "Maggioranza Impostori",
        "among.sabotage": null,
        "among.meeting": null,
      });
    } else {
      tx.update(roomRef, {
        "among.bodies": nextBodies,
      });
    }

    return {
      channelId: vAmong.currentChannel,
      victimName: victim.nickname,
      meetingRound: among.meetingRound,
    };
  });

  await sendAmongMessage(roomCode, {
    channelId: txResult.channelId,
    meetingRound: txResult.meetingRound,
    senderId: "system",
    senderName: "Sistema",
    text: `⚠️ SEGNALE PERSO: ${txResult.victimName}`,
    isSystem: true,
  });
}

export async function triggerSabotage(
  roomCode: string,
  playerId: string,
  type: AmongSabotageType
): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const playerRef = doc(db, "rooms", roomCode, "players", playerId);
  const nowMs = Date.now();

  await runTransaction(db, async (tx) => {
    const [roomSnap, playerSnap] = await Promise.all([
      tx.get(roomRef),
      tx.get(playerRef),
    ]);
    if (!roomSnap.exists() || !playerSnap.exists()) {
      throw new Error("Stanza non trovata.");
    }
    const room = roomSnap.data() as RoomDoc;
    const player = playerSnap.data() as Omit<PlayerDoc, "id">;
    const among = room.among;
    const pAmong = player.among;

    if (!among || !pAmong || among.phase !== "OPERATIVE" || among.winner) {
      throw new Error("Sabotaggio non disponibile ora.");
    }
    if (pAmong.role !== "impostor" || !pAmong.isAlive) {
      throw new Error("Solo gli Impostori vivi possono sabotare.");
    }
    if (among.sabotage) {
      throw new Error("C'è già un sabotaggio attivo.");
    }
    const cd = getRemainingSabotageCooldownMs(among.lastSabotageEndedAt, nowMs);
    if (cd > 0) {
      throw new Error(`Sabotaggio in ricarica (${Math.ceil(cd / 1000)}s).`);
    }

    const durationMs =
      type === "blackout"
        ? AMONG_TIMERS.BLACKOUT_DURATION_MS
        : AMONG_TIMERS.REACTOR_DURATION_MS;

    tx.update(roomRef, {
      "among.sabotage": {
        type,
        startedAt: Timestamp.fromMillis(nowMs),
        endsAt: Timestamp.fromMillis(nowMs + durationMs),
        stabilizingIds: [],
      },
    });
  });
}

export async function toggleReactorStabilize(
  roomCode: string,
  playerId: string,
  active: boolean
): Promise<boolean> {
  const roomRef = doc(db, "rooms", roomCode);
  const playerRef = doc(db, "rooms", roomCode, "players", playerId);
  const nowMs = Date.now();

  return runTransaction(db, async (tx) => {
    const [roomSnap, playerSnap] = await Promise.all([
      tx.get(roomRef),
      tx.get(playerRef),
    ]);
    if (!roomSnap.exists() || !playerSnap.exists()) return false;
    const room = roomSnap.data() as RoomDoc;
    const player = playerSnap.data() as Omit<PlayerDoc, "id">;
    const among = room.among;
    const pAmong = player.among;
    if (
      !among ||
      !pAmong ||
      !among.sabotage ||
      among.sabotage.type !== "reactor" ||
      among.winner
    ) {
      return false;
    }
    if (!pAmong.isAlive || pAmong.currentChannel !== "reattore") return false;

    const current = new Set(among.sabotage.stabilizingIds ?? []);
    if (active) current.add(playerId);
    else current.delete(playerId);

    const nextIds = Array.from(current);
    if (nextIds.length >= 2) {
      tx.update(roomRef, {
        "among.sabotage": null,
        "among.lastSabotageEndedAt": Timestamp.fromMillis(nowMs),
      });
      return true;
    }
    tx.update(roomRef, {
      "among.sabotage.stabilizingIds": nextIds,
    });
    return false;
  });
}

export async function handleSabotageTimeout(roomCode: string): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const nowMs = Date.now();

  await runTransaction(db, async (tx) => {
    const roomSnap = await tx.get(roomRef);
    if (!roomSnap.exists()) return;
    const room = roomSnap.data() as RoomDoc;
    const among = room.among;
    if (!among || !among.sabotage || among.winner) return;
    if (among.sabotage.endsAt.toMillis() > nowMs) return;

    if (among.sabotage.type === "blackout") {
      tx.update(roomRef, {
        "among.sabotage": null,
        "among.lastSabotageEndedAt": Timestamp.fromMillis(nowMs),
      });
    } else if (among.sabotage.type === "reactor") {
      tx.update(roomRef, {
        status: "LOST",
        "among.sabotage": null,
        "among.winner": "IMPOSTORS",
        "among.winReason": "Sabotaggio critico",
        "among.meeting": null,
      });
    }
  });
}

export async function reportBody(
  roomCode: string,
  reporterId: string,
  bodyId: string
): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const reporterRef = doc(db, "rooms", roomCode, "players", reporterId);
  const nowMs = Date.now();

  const txResult = await runTransaction(db, async (tx) => {
    const [roomSnap, reporterSnap] = await Promise.all([
      tx.get(roomRef),
      tx.get(reporterRef),
    ]);
    if (!roomSnap.exists() || !reporterSnap.exists()) {
      throw new Error("Stanza non trovata.");
    }
    const room = roomSnap.data() as RoomDoc;
    const reporter = reporterSnap.data() as Omit<PlayerDoc, "id">;
    const among = room.among;
    const rAmong = reporter.among;

    if (!among || !rAmong || among.phase !== "OPERATIVE" || among.winner) {
      throw new Error("Impossibile segnalare ora.");
    }
    if (!rAmong.isAlive) {
      throw new Error("I fantasmi non possono segnalare corpi.");
    }
    const body = among.bodies.find((b) => b.id === bodyId && !b.reported);
    if (!body) {
      throw new Error("Corpo già segnalato.");
    }

    const discussionSeconds = room.amongSettings?.discussionSeconds ?? 60;
    const discussEndsAt = Timestamp.fromMillis(nowMs + discussionSeconds * 1000);
    const voteEndsAt = Timestamp.fromMillis(
      nowMs + (discussionSeconds + AMONG_TIMERS.MEETING_VOTE_SECONDS) * 1000
    );

    const updatedBodies = among.bodies.map((b) =>
      b.id === bodyId ? { ...b, reported: true } : b
    );

    tx.update(roomRef, {
      "among.phase": "MEETING_DISCUSS",
      "among.bodies": updatedBodies,
      "among.sabotage": null,
      "among.meeting": {
        type: "report",
        calledById: reporterId,
        calledByName: reporter.nickname,
        victimName: body.victimName,
        channelId: body.channelId,
        discussEndsAt,
        voteEndsAt,
      },
    });

    return {
      meetingRound: among.meetingRound,
      reporterName: reporter.nickname,
      victimName: body.victimName,
      channelId: body.channelId,
    };
  });

  await sendAmongMessage(roomCode, {
    channelId: "emergenza",
    meetingRound: txResult.meetingRound,
    senderId: "system",
    senderName: "Sistema",
    text: `🚨 ${txResult.reporterName} ha segnalato il corpo di ${txResult.victimName} in #${txResult.channelId}!`,
    isSystem: true,
  });
}

export async function callEmergency(
  roomCode: string,
  callerId: string
): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const callerRef = doc(db, "rooms", roomCode, "players", callerId);
  const nowMs = Date.now();

  const txResult = await runTransaction(db, async (tx) => {
    const [roomSnap, callerSnap] = await Promise.all([
      tx.get(roomRef),
      tx.get(callerRef),
    ]);
    if (!roomSnap.exists() || !callerSnap.exists()) {
      throw new Error("Stanza non trovata.");
    }
    const room = roomSnap.data() as RoomDoc;
    const caller = callerSnap.data() as Omit<PlayerDoc, "id">;
    const among = room.among;
    const cAmong = caller.among;

    if (!among || !cAmong || among.phase !== "OPERATIVE" || among.winner) {
      throw new Error("Riunione non disponibile ora.");
    }
    if (!cAmong.isAlive) {
      throw new Error("I fantasmi non possono convocare riunioni.");
    }
    if (cAmong.currentChannel !== "mensa") {
      throw new Error("Devi trovarti in #mensa.");
    }
    if (cAmong.emergencyUsed) {
      throw new Error("Hai già usato la tua riunione d'emergenza.");
    }
    if (among.sabotage) {
      throw new Error("Impossibile durante un sabotaggio attivo!");
    }
    if (
      among.nextEmergencyAllowedAt &&
      among.nextEmergencyAllowedAt.toMillis() > nowMs
    ) {
      const s = Math.ceil((among.nextEmergencyAllowedAt.toMillis() - nowMs) / 1000);
      throw new Error(`Pulsante emergenza in ricarica (${s}s).`);
    }

    const discussionSeconds = room.amongSettings?.discussionSeconds ?? 60;
    const discussEndsAt = Timestamp.fromMillis(nowMs + discussionSeconds * 1000);
    const voteEndsAt = Timestamp.fromMillis(
      nowMs + (discussionSeconds + AMONG_TIMERS.MEETING_VOTE_SECONDS) * 1000
    );

    tx.update(callerRef, {
      "among.emergencyUsed": true,
    });
    tx.update(roomRef, {
      "among.phase": "MEETING_DISCUSS",
      "among.meeting": {
        type: "emergency",
        calledById: callerId,
        calledByName: caller.nickname,
        discussEndsAt,
        voteEndsAt,
      },
    });

    return {
      meetingRound: among.meetingRound,
      callerName: caller.nickname,
    };
  });

  await sendAmongMessage(roomCode, {
    channelId: "emergenza",
    meetingRound: txResult.meetingRound,
    senderId: "system",
    senderName: "Sistema",
    text: `🚨 ${txResult.callerName} ha convocato una Riunione d'Emergenza!`,
    isSystem: true,
  });
}

export async function advanceMeetingToVote(roomCode: string): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const nowMs = Date.now();
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const room = snap.data() as RoomDoc;
    const among = room.among;
    if (!among || among.phase !== "MEETING_DISCUSS" || !among.meeting) return;
    if (among.meeting.discussEndsAt.toMillis() > nowMs) return;
    tx.update(roomRef, {
      "among.phase": "MEETING_VOTE",
    });
  });
}

export async function castVote(
  roomCode: string,
  voterId: string,
  targetId: string
): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const voterRef = doc(db, "rooms", roomCode, "players", voterId);

  const playersSnap = await getDocs(collection(db, "rooms", roomCode, "players"));
  const allPlayers: PlayerDoc[] = playersSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<PlayerDoc, "id">),
  }));

  const shouldResolve = await runTransaction(db, async (tx) => {
    const [roomSnap, voterSnap] = await Promise.all([
      tx.get(roomRef),
      tx.get(voterRef),
    ]);
    if (!roomSnap.exists() || !voterSnap.exists()) {
      throw new Error("Stanza non trovata.");
    }
    const room = roomSnap.data() as RoomDoc;
    const voter = voterSnap.data() as Omit<PlayerDoc, "id">;
    const among = room.among;
    const vAmong = voter.among;

    if (!among || !vAmong || among.phase !== "MEETING_VOTE" || among.winner) {
      throw new Error("La votazione non è aperta.");
    }
    if (!vAmong.isAlive) {
      throw new Error("I fantasmi non possono votare.");
    }
    if (vAmong.voteTarget) {
      throw new Error("Hai già votato.");
    }

    tx.update(voterRef, {
      "among.voteTarget": targetId,
    });

    const alivePlayers = allPlayers.filter((p) => p.among?.isAlive);
    const allVoted = alivePlayers.every((p) =>
      p.id === voterId ? true : Boolean(p.among?.voteTarget)
    );
    return allVoted;
  });

  if (shouldResolve) {
    await resolveMeeting(roomCode);
  }
}

export async function resolveMeeting(roomCode: string): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const playersSnap = await getDocs(collection(db, "rooms", roomCode, "players"));
  const allPlayers: PlayerDoc[] = playersSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<PlayerDoc, "id">),
  }));

  const nowMs = Date.now();
  await runTransaction(db, async (tx) => {
    const roomSnap = await tx.get(roomRef);
    if (!roomSnap.exists()) return;
    const room = roomSnap.data() as RoomDoc;
    const among = room.among;
    if (
      !among ||
      !among.meeting ||
      (among.phase !== "MEETING_VOTE" && among.phase !== "MEETING_DISCUSS") ||
      among.winner
    ) {
      return;
    }

    const alivePlayers = allPlayers.filter((p) => p.among?.isAlive);
    const votesBreakdown: Record<string, AmongVoteEntry[]> = {};
    const tally = new Map<string, number>();

    for (const p of alivePlayers) {
      const target = p.among?.voteTarget ?? "SKIP";
      if (!votesBreakdown[target]) votesBreakdown[target] = [];
      votesBreakdown[target].push({ voterId: p.id, voterName: p.nickname });
      tally.set(target, (tally.get(target) ?? 0) + 1);
    }

    let topTarget: string | null = null;
    let topCount = 0;
    let isTie = false;

    for (const [target, count] of tally.entries()) {
      if (count > topCount) {
        topCount = count;
        topTarget = target;
        isTie = false;
      } else if (count === topCount && count > 0) {
        isTie = true;
      }
    }

    let ejectedId: string | null = null;
    let ejectedName: string | null = null;
    let ejectedRole: AmongRole | null = null;

    if (!isTie && topTarget && topTarget !== "SKIP") {
      const targetPlayer = allPlayers.find((p) => p.id === topTarget);
      if (targetPlayer?.among) {
        ejectedId = targetPlayer.id;
        ejectedName = targetPlayer.nickname;
        ejectedRole = targetPlayer.among.role;
        tx.update(doc(db, "rooms", roomCode, "players", targetPlayer.id), {
          "among.isAlive": false,
          "among.movingToChannel": null,
          "among.moveCompletesAt": null,
        });
      }
    }

    const resultEndsAt = Timestamp.fromMillis(
      nowMs + AMONG_TIMERS.MEETING_RESULT_SECONDS * 1000
    );

    tx.update(roomRef, {
      "among.phase": "MEETING_RESULT",
      "among.meeting": {
        ...among.meeting,
        resultEndsAt,
        ejectedId,
        ejectedName,
        ejectedRole,
        isTie,
        votesBreakdown,
      },
    });
  });
}

export async function finishMeetingResult(roomCode: string): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const playersSnap = await getDocs(collection(db, "rooms", roomCode, "players"));
  const allPlayers: PlayerDoc[] = playersSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<PlayerDoc, "id">),
  }));

  const nowMs = Date.now();
  await runTransaction(db, async (tx) => {
    const roomSnap = await tx.get(roomRef);
    if (!roomSnap.exists()) return;
    const room = roomSnap.data() as RoomDoc;
    const among = room.among;
    if (!among || among.phase !== "MEETING_RESULT" || among.winner) return;

    let aliveImpostors = 0;
    let aliveCrewmates = 0;
    for (const p of allPlayers) {
      if (!p.among?.isAlive) continue;
      if (p.among.role === "impostor") aliveImpostors += 1;
      else aliveCrewmates += 1;
    }

    const realProgress = computeRealTaskProgress(allPlayers);

    if (aliveImpostors === 0) {
      tx.update(roomRef, {
        status: "WON",
        "among.displayedTaskProgress": realProgress,
        "among.winner": "CREWMATES",
        "among.winReason": "Impostori espulsi",
        "among.meeting": null,
        "among.sabotage": null,
      });
      return;
    }

    if (aliveImpostors >= aliveCrewmates) {
      tx.update(roomRef, {
        status: "LOST",
        "among.displayedTaskProgress": realProgress,
        "among.winner": "IMPOSTORS",
        "among.winReason": "Maggioranza Impostori",
        "among.meeting": null,
        "among.sabotage": null,
      });
      return;
    }

    const postMeetingLastKillAt =
      nowMs -
      (AMONG_TIMERS.KILL_COOLDOWN_MS -
        AMONG_TIMERS.POST_MEETING_KILL_COOLDOWN_MS);

    for (const p of allPlayers) {
      if (!p.among) continue;
      const updates: Record<string, unknown> = {
        "among.voteTarget": null,
        "among.movingToChannel": null,
        "among.moveCompletesAt": null,
      };
      if (p.among.isAlive) {
        updates["among.currentChannel"] = "mensa";
      }
      if (p.among.role === "impostor") {
        updates["among.lastKillAt"] = postMeetingLastKillAt;
      }
      tx.update(doc(db, "rooms", roomCode, "players", p.id), updates);
    }

    tx.update(roomRef, {
      "among.phase": "OPERATIVE",
      "among.meetingRound": among.meetingRound + 1,
      "among.bodies": [],
      "among.meeting": null,
      "among.sabotage": null,
      "among.syncRequests": {},
      "among.displayedTaskProgress": realProgress,
      "among.nextEmergencyAllowedAt": Timestamp.fromMillis(
        nowMs + AMONG_TIMERS.POST_MEETING_EMERGENCY_COOLDOWN_MS
      ),
    });
  });
}

export async function resetAmongRoomToLobby(roomCode: string): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const [playersSnap, msgsSnap, logsSnap] = await Promise.all([
    getDocs(collection(db, "rooms", roomCode, "players")),
    getDocs(collection(db, "rooms", roomCode, "amongMessages")),
    getDocs(collection(db, "rooms", roomCode, "amongLogs")),
  ]);

  const batch = writeBatch(db);
  msgsSnap.forEach((d) => batch.delete(d.ref));
  logsSnap.forEach((d) => batch.delete(d.ref));
  playersSnap.forEach((d) => {
    batch.update(d.ref, {
      among: null,
    });
  });
  batch.update(roomRef, {
    status: "LOBBY",
    among: null,
    lastActivityAt: serverTimestamp(),
  });
  await batch.commit();
}
