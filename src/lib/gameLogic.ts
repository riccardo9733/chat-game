import {
  Timestamp,
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";

const ROOM_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 ore
const CLEANUP_MAX_ROOMS = 5;
const BATCH_CHUNK_SIZE = 450;

async function deleteRefsInChunks(refs: DocumentReference[]): Promise<void> {
  for (let i = 0; i < refs.length; i += BATCH_CHUNK_SIZE) {
    const chunk = refs.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const ref of chunk) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

/**
 * Elimina completamente una stanza e tutte le sue sottocollezioni
 * (players, teams, messages).
 */
export async function deleteRoomCompletely(roomCode: string): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const [playersSnap, teamsSnap, messagesSnap] = await Promise.all([
    getDocs(collection(db, "rooms", roomCode, "players")),
    getDocs(collection(db, "rooms", roomCode, "teams")),
    getDocs(collection(db, "rooms", roomCode, "messages")),
  ]);

  const refs: DocumentReference[] = [
    ...playersSnap.docs.map((d) => d.ref),
    ...teamsSnap.docs.map((d) => d.ref),
    ...messagesSnap.docs.map((d) => d.ref),
    roomRef,
  ];

  await deleteRefsInChunks(refs);
}

/**
 * Pulisce al massimo `maxRooms` stanze create da più di `maxAgeMs` ms
 * (saltando quelle che hanno avuto attività recente tramite `lastActivityAt`).
 * Funziona sul piano gratuito Spark senza TTL né Cloud Functions.
 */
export async function cleanupExpiredRooms(
  maxAgeMs: number = ROOM_MAX_AGE_MS,
  maxRooms: number = CLEANUP_MAX_ROOMS
): Promise<number> {
  const cutoffMs = Date.now() - maxAgeMs;
  const cutoffTs = Timestamp.fromMillis(cutoffMs);

  const expiredQuery = query(
    collection(db, "rooms"),
    where("createdAt", "<", cutoffTs),
    limit(maxRooms)
  );
  const snap = await getDocs(expiredQuery);
  if (snap.empty) return 0;

  let deletedCount = 0;
  for (const roomDoc of snap.docs) {
    const data = roomDoc.data() as Partial<RoomDoc>;
    if (data.lastActivityAt && data.lastActivityAt.toMillis() > cutoffMs) {
      continue;
    }
    await deleteRoomCompletely(roomDoc.id);
    deletedCount += 1;
  }

  return deletedCount;
}
import wordsData from "@/data/words.json";
import { db } from "@/lib/firebase";
import type {
  Difficulty,
  GameMode,
  KickVote,
  PlayerDoc,
  RoomDoc,
  TeamCountOption,
  TeamDoc,
} from "@/types/game";

export function getRoomMode(room: Pick<RoomDoc, "mode"> | null | undefined): GameMode {
  return room?.mode === "live" ? "live" : "chat";
}

export function getMaxImpostors(playerCount: number, teamCount: number): number {
  return Math.max(0, playerCount - teamCount * 2);
}

const WORDS_BY_DIFFICULTY = wordsData as Record<Difficulty, string[][]>;

const TEAM_NAMES = [
  "Squadra Alfa",
  "Squadra Beta",
  "Squadra Gamma",
  "Squadra Delta",
  "Squadra Omega",
];

export function normalizeRoomCode(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 6);
}

export function generateRoomCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export function distributeSizes(playerCount: number, teamCount: number): number[] {
  const base = Math.floor(playerCount / teamCount);
  const remainder = playerCount % teamCount;
  return Array.from({ length: teamCount }, (_, i) => (i < remainder ? base + 1 : base));
}

/**
 * Calcola opzioni valide di numero squadre (min 2, max 5) per playerCount >= 4.
 * Ogni squadra deve avere almeno 2 giocatori.
 */
export function getValidTeamCounts(playerCount: number): TeamCountOption[] {
  if (playerCount < 4) return [];
  const maxTeams = Math.min(5, Math.floor(playerCount / 2));
  const options: TeamCountOption[] = [];

  for (let count = 2; count <= maxTeams; count++) {
    const sizes = distributeSizes(playerCount, count);
    const allEqual = sizes.every((s) => s === sizes[0]);
    const breakdown = allEqual ? `${sizes[0]} per squadra` : sizes.join("+");
    options.push({
      teamCount: count,
      sizes,
      label: `${count} squadre (${breakdown})`,
    });
  }

  return options;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function createRoom(hostId: string, nickname: string): Promise<string> {
  const trimmedName = nickname.trim();
  if (!trimmedName) throw new Error("Inserisci un nickname.");

  let code = generateRoomCode();
  for (let attempt = 0; attempt < 10; attempt++) {
    const snap = await getDoc(doc(db, "rooms", code));
    if (!snap.exists()) break;
    code = generateRoomCode();
  }

  const batch = writeBatch(db);
  const roomRef = doc(db, "rooms", code);
  const playerRef = doc(db, "rooms", code, "players", hostId);

  batch.set(roomRef, {
    status: "LOBBY",
    gameType: "incognito",
    mode: "live" as GameMode,
    hostId,
    difficulty: "easy" as Difficulty,
    teamCount: 2,
    impostorCount: 0,
    timerSeconds: 300,
    endsAt: null,
    lastErrorCount: null,
    wordSetUsed: [],
    createdAt: serverTimestamp(),
    lastActivityAt: serverTimestamp(),
  });

  batch.set(playerRef, {
    nickname: trimmedName,
    isHost: true,
    isCaptain: false,
    isImpostor: false,
    secretWord: null,
    trueTeamIndex: null,
    currentTeamId: null,
    pendingInvite: null,
    clue: null,
    clueUpdatedAt: null,
    joinedAt: serverTimestamp(),
  });

  await batch.commit();
  // Pulizia opportunistica in background: non blocca la creazione della stanza
  void cleanupExpiredRooms().catch((err) => {
    console.warn("Pulizia automatica stanze scadute non riuscita:", err);
  });
  return code;
}

export async function joinRoom(
  roomCode: string,
  playerId: string,
  nickname: string
): Promise<void> {
  const code = normalizeRoomCode(roomCode);
  if (code.length !== 6) throw new Error("Inserisci un codice stanza di 6 cifre.");
  const trimmedName = nickname.trim();
  if (!trimmedName) throw new Error("Inserisci un nickname.");

  const roomRef = doc(db, "rooms", code);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) {
    throw new Error("Stanza non trovata. Controlla il codice.");
  }

  const room = roomSnap.data() as RoomDoc;
  const playerRef = doc(db, "rooms", code, "players", playerId);
  const playerSnap = await getDoc(playerRef);

  // Rientro consentito se il giocatore era già nella stanza
  if (playerSnap.exists()) {
    await updateDoc(playerRef, { nickname: trimmedName });
    return;
  }

  if (room.status !== "LOBBY") {
    throw new Error("La partita è già iniziata. Non puoi entrare ora.");
  }

  const batch = writeBatch(db);
  batch.set(playerRef, {
    nickname: trimmedName,
    isHost: room.hostId === playerId,
    isCaptain: false,
    isImpostor: false,
    secretWord: null,
    trueTeamIndex: null,
    currentTeamId: null,
    pendingInvite: null,
    clue: null,
    clueUpdatedAt: null,
    joinedAt: serverTimestamp(),
  });
  batch.update(roomRef, { lastActivityAt: serverTimestamp() });
  await batch.commit();
}

export async function updateRoomConfig(
  roomCode: string,
  updates: Partial<
    Pick<RoomDoc, "difficulty" | "teamCount" | "timerSeconds" | "mode" | "impostorCount">
  >
): Promise<void> {
  await updateDoc(doc(db, "rooms", roomCode), {
    ...updates,
    lastActivityAt: serverTimestamp(),
  });
}

export async function updatePlayerClue(
  roomCode: string,
  playerId: string,
  rawClue: string
): Promise<void> {
  const cleaned = rawClue.trim().slice(0, 80);
  await updateDoc(doc(db, "rooms", roomCode, "players", playerId), {
    clue: cleaned || null,
    clueUpdatedAt: cleaned ? serverTimestamp() : null,
  });
}

export async function startGame(roomCode: string): Promise<void> {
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
    throw new Error("Servono almeno 4 giocatori per iniziare.");
  }

  const validOptions = getValidTeamCounts(players.length);
  const chosenOption =
    validOptions.find((o) => o.teamCount === room.teamCount) ?? validOptions[0];
  const teamCount = chosenOption.teamCount;

  const maxImpostors = getMaxImpostors(players.length, teamCount);
  const rawImpostors = Math.max(0, room.impostorCount ?? 0);
  const impostorCount = Math.min(rawImpostors, maxImpostors);

  const pool = WORDS_BY_DIFFICULTY[room.difficulty] ?? WORDS_BY_DIFFICULTY.easy;
  const randomSet = pool[Math.floor(Math.random() * pool.length)];
  const selectedWords = shuffle(randomSet).slice(0, teamCount);

  const shuffledPlayers = shuffle(players);
  const impostors = shuffledPlayers.slice(0, impostorCount);
  const realPlayers = shuffledPlayers.slice(impostorCount);
  const realSizes = distributeSizes(realPlayers.length, teamCount);

  // Rimuovi eventuali squadre/messaggi residui
  const [oldTeamsSnap, oldMessagesSnap] = await Promise.all([
    getDocs(collection(db, "rooms", roomCode, "teams")),
    getDocs(collection(db, "rooms", roomCode, "messages")),
  ]);

  const batch = writeBatch(db);
  oldTeamsSnap.forEach((d) => batch.delete(d.ref));
  oldMessagesSnap.forEach((d) => batch.delete(d.ref));

  // Assegna il ruolo di Impostore ai primi `impostorCount` giocatori
  for (const imp of impostors) {
    batch.update(doc(db, "rooms", roomCode, "players", imp.id), {
      secretWord: null,
      trueTeamIndex: null,
      isCaptain: false,
      isImpostor: true,
      currentTeamId: null,
      pendingInvite: null,
      clue: null,
      clueUpdatedAt: null,
    });
  }

  let cursor = 0;
  for (let i = 0; i < teamCount; i++) {
    const size = realSizes[i];
    const groupMembers = realPlayers.slice(cursor, cursor + size);
    cursor += size;

    const captainIndex = Math.floor(Math.random() * groupMembers.length);
    const captain = groupMembers[captainIndex];
    const teamId = `team_${i}`;
    const teamName = TEAM_NAMES[i] ?? `Squadra ${i + 1}`;
    const secretWord = selectedWords[i];

    batch.set(doc(db, "rooms", roomCode, "teams", teamId), {
      name: teamName,
      captainId: captain.id,
      captainName: captain.nickname,
      targetSize: size,
      memberIds: [captain.id],
    });

    for (const member of groupMembers) {
      const isCaptain = member.id === captain.id;
      batch.update(doc(db, "rooms", roomCode, "players", member.id), {
        secretWord,
        trueTeamIndex: i,
        isCaptain,
        isImpostor: false,
        currentTeamId: isCaptain ? teamId : null,
        pendingInvite: null,
        clue: null,
        clueUpdatedAt: null,
      });
    }
  }

  const endsAt = Timestamp.fromMillis(Date.now() + room.timerSeconds * 1000);
  batch.update(roomRef, {
    status: "PLAYING",
    teamCount,
    impostorCount,
    endsAt,
    lastErrorCount: null,
    wordSetUsed: selectedWords,
    lastActivityAt: serverTimestamp(),
  });

  await batch.commit();
}

export async function sendChatMessage(
  roomCode: string,
  senderId: string,
  senderName: string,
  text: string,
  teamId?: string | null
): Promise<void> {
  const clean = text.trim();
  if (!clean) return;
  await addDoc(collection(db, "rooms", roomCode, "messages"), {
    senderId,
    senderName,
    text: clean,
    teamId: teamId ?? null,
    createdAt: serverTimestamp(),
  });
}

export async function sendInvite(
  roomCode: string,
  targetPlayerId: string,
  team: TeamDoc
): Promise<void> {
  const targetRef = doc(db, "rooms", roomCode, "players", targetPlayerId);
  const targetSnap = await getDoc(targetRef);
  if (!targetSnap.exists()) throw new Error("Giocatore non trovato.");
  const target = targetSnap.data() as Omit<PlayerDoc, "id">;

  if (target.isCaptain) {
    throw new Error("Non puoi invitare un altro Capo squadra.");
  }

  if (team.memberIds.includes(targetPlayerId)) {
    throw new Error("Questo giocatore è già nella tua squadra.");
  }

  if (team.memberIds.length >= team.targetSize) {
    throw new Error("La tua squadra è già al completo.");
  }

  await updateDoc(targetRef, {
    pendingInvite: {
      teamId: team.id,
      teamName: team.name,
      captainName: team.captainName,
    },
  });
}

export async function respondInvite(
  roomCode: string,
  playerId: string,
  accept: boolean
): Promise<void> {
  const playerRef = doc(db, "rooms", roomCode, "players", playerId);

  await runTransaction(db, async (tx) => {
    const playerSnap = await tx.get(playerRef);
    if (!playerSnap.exists()) throw new Error("Giocatore non trovato.");
    const player = playerSnap.data() as Omit<PlayerDoc, "id">;
    const invite = player.pendingInvite;
    if (!invite) return;

    if (!accept) {
      tx.update(playerRef, { pendingInvite: null });
      return;
    }

    if (player.isCaptain) {
      tx.update(playerRef, { pendingInvite: null });
      throw new Error("I Capi non possono cambiare squadra.");
    }

    const newTeamRef = doc(db, "rooms", roomCode, "teams", invite.teamId);
    const newTeamSnap = await tx.get(newTeamRef);
    if (!newTeamSnap.exists()) {
      tx.update(playerRef, { pendingInvite: null });
      throw new Error("La squadra non esiste più.");
    }

    const newTeam = newTeamSnap.data() as Omit<TeamDoc, "id">;
    const alreadyInNewTeam = newTeam.memberIds.includes(playerId);

    if (!alreadyInNewTeam && newTeam.memberIds.length >= newTeam.targetSize) {
      tx.update(playerRef, { pendingInvite: null });
      throw new Error(`${newTeam.name} è già al completo.`);
    }

    // Se era in un'altra squadra, rimuovilo prima (max 1 squadra per giocatore)
    if (player.currentTeamId && player.currentTeamId !== invite.teamId) {
      const oldTeamRef = doc(db, "rooms", roomCode, "teams", player.currentTeamId);
      const oldTeamSnap = await tx.get(oldTeamRef);
      if (oldTeamSnap.exists()) {
        tx.update(oldTeamRef, { memberIds: arrayRemove(playerId) });
      }
    }

    if (!alreadyInNewTeam) {
      tx.update(newTeamRef, { memberIds: arrayUnion(playerId) });
    }

    tx.update(playerRef, {
      currentTeamId: invite.teamId,
      pendingInvite: null,
    });
  });
}

export async function removeMember(
  roomCode: string,
  teamId: string,
  targetPlayerId: string
): Promise<void> {
  const teamRef = doc(db, "rooms", roomCode, "teams", teamId);
  const playerRef = doc(db, "rooms", roomCode, "players", targetPlayerId);

  await runTransaction(db, async (tx) => {
    const [teamSnap, playerSnap] = await Promise.all([
      tx.get(teamRef),
      tx.get(playerRef),
    ]);
    if (!teamSnap.exists() || !playerSnap.exists()) return;

    const team = teamSnap.data() as Omit<TeamDoc, "id">;
    if (team.captainId === targetPlayerId) {
      throw new Error("Il Capo non può essere rimosso dalla propria squadra.");
    }

    tx.update(teamRef, {
      memberIds: arrayRemove(targetPlayerId),
      ...(team.activeKickVote?.targetId === targetPlayerId ||
      team.activeKickVote?.startedById === targetPlayerId
        ? { activeKickVote: null }
        : {}),
    });
    const player = playerSnap.data() as Omit<PlayerDoc, "id">;
    if (player.currentTeamId === teamId) {
      tx.update(playerRef, { currentTeamId: null });
    }
  });
}

export function getKickVoteMajority(teamMemberCount: number): number {
  const eligible = Math.max(1, teamMemberCount - 1);
  return Math.floor(eligible / 2) + 1;
}

export async function startKickVote(
  roomCode: string,
  teamId: string,
  starterId: string,
  targetId: string
): Promise<"started" | "kicked"> {
  const teamRef = doc(db, "rooms", roomCode, "teams", teamId);
  const starterRef = doc(db, "rooms", roomCode, "players", starterId);
  const targetRef = doc(db, "rooms", roomCode, "players", targetId);

  return runTransaction(db, async (tx) => {
    const [teamSnap, starterSnap, targetSnap] = await Promise.all([
      tx.get(teamRef),
      tx.get(starterRef),
      tx.get(targetRef),
    ]);
    if (!teamSnap.exists() || !starterSnap.exists() || !targetSnap.exists()) {
      throw new Error("Squadra o giocatore non trovato.");
    }

    const team = teamSnap.data() as Omit<TeamDoc, "id">;
    const starter = starterSnap.data() as Omit<PlayerDoc, "id">;
    const target = targetSnap.data() as Omit<PlayerDoc, "id">;

    if (!team.memberIds.includes(starterId)) {
      throw new Error("Solo i membri della squadra possono avviare una votazione.");
    }
    if (!team.memberIds.includes(targetId)) {
      throw new Error("Il giocatore non è più nella squadra.");
    }
    if (team.captainId === targetId) {
      throw new Error("Il Capo non può essere espulso dalla propria squadra.");
    }
    if (starterId === targetId) {
      throw new Error("Non puoi votare per espellere te stesso.");
    }
    if (team.activeKickVote) {
      throw new Error("C'è già una votazione in corso in questa squadra.");
    }

    const majority = getKickVoteMajority(team.memberIds.length);
    if (1 >= majority) {
      tx.update(teamRef, {
        memberIds: arrayRemove(targetId),
        activeKickVote: null,
      });
      if (target.currentTeamId === teamId) {
        tx.update(targetRef, { currentTeamId: null });
      }
      return "kicked";
    }

    const vote: KickVote = {
      targetId,
      targetName: target.nickname,
      startedById: starterId,
      startedByName: starter.nickname,
      votesYes: [starterId],
      votesNo: [],
    };
    tx.update(teamRef, { activeKickVote: vote });
    return "started";
  });
}

export async function castKickVote(
  roomCode: string,
  teamId: string,
  voterId: string,
  voteKick: boolean
): Promise<"pending" | "kicked" | "kept"> {
  const teamRef = doc(db, "rooms", roomCode, "teams", teamId);

  return runTransaction(db, async (tx) => {
    const teamSnap = await tx.get(teamRef);
    if (!teamSnap.exists()) throw new Error("Squadra non trovata.");
    const team = teamSnap.data() as Omit<TeamDoc, "id">;
    const vote = team.activeKickVote;
    if (!vote) throw new Error("Nessuna votazione attiva.");
    if (!team.memberIds.includes(voterId)) {
      throw new Error("Solo i membri della squadra possono votare.");
    }
    if (voterId === vote.targetId) {
      throw new Error("Non puoi votare sulla tua stessa espulsione.");
    }

    const votesYes = vote.votesYes.filter((id) => id !== voterId);
    const votesNo = vote.votesNo.filter((id) => id !== voterId);
    if (voteKick) {
      votesYes.push(voterId);
    } else {
      votesNo.push(voterId);
    }

    const validEligible = team.memberIds.filter((id) => id !== vote.targetId);
    const eligibleCount = Math.max(1, validEligible.length);
    const majority = Math.floor(eligibleCount / 2) + 1;
    const validYesCount = votesYes.filter((id) => validEligible.includes(id)).length;
    const validNoCount = votesNo.filter((id) => validEligible.includes(id)).length;
    const maxPossibleNoToBlock = eligibleCount - majority + 1;

    if (validYesCount >= majority) {
      const targetRef = doc(db, "rooms", roomCode, "players", vote.targetId);
      const targetSnap = await tx.get(targetRef);
      tx.update(teamRef, {
        memberIds: arrayRemove(vote.targetId),
        activeKickVote: null,
      });
      if (targetSnap.exists()) {
        const target = targetSnap.data() as Omit<PlayerDoc, "id">;
        if (target.currentTeamId === teamId) {
          tx.update(targetRef, { currentTeamId: null });
        }
      }
      return "kicked";
    }

    if (validNoCount >= maxPossibleNoToBlock) {
      tx.update(teamRef, { activeKickVote: null });
      return "kept";
    }

    tx.update(teamRef, {
      activeKickVote: {
        ...vote,
        votesYes,
        votesNo,
      },
    });
    return "pending";
  });
}

export async function cancelKickVote(
  roomCode: string,
  teamId: string,
  requesterId: string
): Promise<void> {
  const teamRef = doc(db, "rooms", roomCode, "teams", teamId);
  await runTransaction(db, async (tx) => {
    const teamSnap = await tx.get(teamRef);
    if (!teamSnap.exists()) return;
    const team = teamSnap.data() as Omit<TeamDoc, "id">;
    const vote = team.activeKickVote;
    if (!vote) return;
    if (vote.startedById !== requesterId && team.captainId !== requesterId) {
      throw new Error("Solo chi ha avviato la votazione o il Capo può annullarla.");
    }
    tx.update(teamRef, { activeKickVote: null });
  });
}

export async function verifyTeams(roomCode: string): Promise<number> {
  const roomRef = doc(db, "rooms", roomCode);
  const [playersSnap, teamsSnap] = await Promise.all([
    getDocs(collection(db, "rooms", roomCode, "players")),
    getDocs(collection(db, "rooms", roomCode, "teams")),
  ]);

  const playersById = new Map<string, PlayerDoc>();
  playersSnap.forEach((d) => {
    playersById.set(d.id, {
      id: d.id,
      ...(d.data() as Omit<PlayerDoc, "id">),
    });
  });

  const teams: TeamDoc[] = teamsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<TeamDoc, "id">),
  }));

  const allFull = teams.length > 0 && teams.every((t) => t.memberIds.length === t.targetSize);
  if (!allFull) {
    throw new Error("Completa tutte le squadre prima di verificare.");
  }

  let errorCount = 0;
  for (const team of teams) {
    const captain = playersById.get(team.captainId);
    if (!captain) continue;
    for (const memberId of team.memberIds) {
      if (memberId === team.captainId) continue;
      const member = playersById.get(memberId);
      if (
        !member ||
        Boolean(member.isImpostor) ||
        member.trueTeamIndex !== captain.trueTeamIndex
      ) {
        errorCount += 1;
      }
    }
  }

  if (errorCount === 0) {
    await updateDoc(roomRef, {
      status: "WON_TEAMS",
      lastErrorCount: 0,
    });
  } else {
    await updateDoc(roomRef, {
      lastErrorCount: errorCount,
    });
  }

  return errorCount;
}

export async function handleTimeUp(roomCode: string): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const playersSnap = await getDocs(collection(db, "rooms", roomCode, "players"));
  const anyImpostorInfiltrated = playersSnap.docs.some((d) => {
    const data = d.data() as Omit<PlayerDoc, "id">;
    return Boolean(data.isImpostor) && data.currentTeamId !== null;
  });

  await runTransaction(db, async (tx) => {
    const roomSnap = await tx.get(roomRef);
    if (!roomSnap.exists()) return;
    const room = roomSnap.data() as RoomDoc;
    if (room.status !== "PLAYING") return;

    tx.update(roomRef, {
      status: anyImpostorInfiltrated ? "WON_IMPOSTORS" : "LOST",
    });
  });
}

export async function markGameLost(roomCode: string): Promise<void> {
  await handleTimeUp(roomCode);
}

export async function resetRoomToLobby(roomCode: string): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const [playersSnap, teamsSnap, messagesSnap] = await Promise.all([
    getDocs(collection(db, "rooms", roomCode, "players")),
    getDocs(collection(db, "rooms", roomCode, "teams")),
    getDocs(collection(db, "rooms", roomCode, "messages")),
  ]);

  const batch = writeBatch(db);
  teamsSnap.forEach((d) => batch.delete(d.ref));
  messagesSnap.forEach((d) => batch.delete(d.ref));
  playersSnap.forEach((d) => {
    batch.update(d.ref, {
      isCaptain: false,
      isImpostor: false,
      secretWord: null,
      trueTeamIndex: null,
      currentTeamId: null,
      pendingInvite: null,
      clue: null,
      clueUpdatedAt: null,
    });
  });

  batch.update(roomRef, {
    status: "LOBBY",
    endsAt: null,
    lastErrorCount: null,
    wordSetUsed: [],
    lastActivityAt: serverTimestamp(),
  });

  await batch.commit();
}

export async function leaveRoom(
  roomCode: string,
  playerId: string
): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const playerRef = doc(db, "rooms", roomCode, "players", playerId);

  const [playersSnap, teamsSnap] = await Promise.all([
    getDocs(collection(db, "rooms", roomCode, "players")),
    getDocs(collection(db, "rooms", roomCode, "teams")),
  ]);

  const remainingPlayers = playersSnap.docs.filter((d) => d.id !== playerId);

  // Se era l'ultimo giocatore nella stanza, elimina subito stanza e sottocollezioni
  if (remainingPlayers.length === 0) {
    await deleteRoomCompletely(roomCode);
    return;
  }

  const batch = writeBatch(db);
  batch.delete(playerRef);

  // Rimuovi il giocatore da eventuali squadre in cui si trova
  teamsSnap.forEach((teamDoc) => {
    const team = teamDoc.data() as Omit<TeamDoc, "id">;
    if (team.memberIds.includes(playerId)) {
      batch.update(teamDoc.ref, {
        memberIds: arrayRemove(playerId),
        ...(team.activeKickVote?.targetId === playerId ||
        team.activeKickVote?.startedById === playerId
          ? { activeKickVote: null }
          : {}),
      });
    }
  });

  // Se era l'Host, trasferisci il ruolo al primo giocatore rimasto
  const roomSnap = await getDoc(roomRef);
  if (roomSnap.exists()) {
    const room = roomSnap.data() as RoomDoc;
    if (room.hostId === playerId) {
      const nextHost = remainingPlayers[0];
      if (nextHost) {
        batch.update(roomRef, {
          hostId: nextHost.id,
          lastActivityAt: serverTimestamp(),
        });
        batch.update(nextHost.ref, { isHost: true });
      }
    }
  }

  await batch.commit();
}
