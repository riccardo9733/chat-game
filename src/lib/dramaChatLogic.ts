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
import casesData from "@/data/cases.json";
import {
  DRAMA_CONSTANTS,
  type DramaCase,
  type DramaCastEntry,
  type DramaClueState,
  type DramaDifficulty,
  type DramaMessageDoc,
  type DramaSettings,
  type DramaState,
} from "@/types/dramaChat";
import type { PlayerDoc, RoomDoc } from "@/types/game";

const ALL_CASES = casesData as DramaCase[];

export function getDramaCases(): DramaCase[] {
  return ALL_CASES;
}

export function getDramaCaseById(caseId: string | undefined | null): DramaCase {
  return ALL_CASES.find((c) => c.id === caseId) ?? ALL_CASES[0];
}

export function interpolateCaseText(
  text: string,
  slotMap: Record<string, string>
): string {
  return text.replace(/\{\{(P\d+)\}\}/g, (match, slot: string) => {
    return slotMap[slot] ?? match;
  });
}

export function formatPlayerRange(dramaCase: DramaCase): string {
  if (dramaCase.minPlayers === dramaCase.maxPlayers) {
    return `${dramaCase.minPlayers} giocatori`;
  }
  return `${dramaCase.minPlayers}–${dramaCase.maxPlayers} giocatori`;
}

export function formatCulpritTypeLabel(
  culpritType: DramaCase["culpritType"]
): string {
  return culpritType === "internal" ? "Colpevole tra Voi" : "Colpevole Esterno";
}

export function getEffectiveDramaSettings(
  room: Pick<RoomDoc, "dramaSettings"> | null | undefined
): DramaSettings {
  const raw = room?.dramaSettings;
  const caseObj = getDramaCaseById(raw?.caseId);
  const difficulty: DramaDifficulty =
    raw?.difficulty === "hard" ? "hard" : "easy";
  const timerSeconds =
    raw?.timerSeconds &&
    (DRAMA_CONSTANTS.TIMER_OPTIONS as readonly number[]).includes(
      raw.timerSeconds
    )
      ? raw.timerSeconds
      : DRAMA_CONSTANTS.DEFAULT_TIMER_SECONDS;
  return {
    caseId: caseObj.id,
    difficulty,
    timerSeconds,
  };
}

export function isDramaMessageEligible(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < DRAMA_CONSTANTS.MIN_MESSAGE_LENGTH) return false;
  return /[\p{L}\p{N}]/u.test(trimmed);
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function updateDramaGameType(roomCode: string): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const defaultCase = ALL_CASES[0];
  const defaults: DramaSettings = {
    caseId: defaultCase.id,
    difficulty: "easy",
    timerSeconds: DRAMA_CONSTANTS.DEFAULT_TIMER_SECONDS,
  };
  await updateDoc(roomRef, {
    gameType: "dramachat",
    dramaSettings: defaults,
    lastActivityAt: serverTimestamp(),
  });
}

export async function updateDramaSettings(
  roomCode: string,
  updates: Partial<DramaSettings>
): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const snap = await getDoc(roomRef);
  if (!snap.exists()) return;
  const room = snap.data() as RoomDoc;
  const current = getEffectiveDramaSettings(room);
  const next: DramaSettings = {
    caseId: updates.caseId ? getDramaCaseById(updates.caseId).id : current.caseId,
    difficulty: updates.difficulty ?? current.difficulty,
    timerSeconds: updates.timerSeconds ?? current.timerSeconds,
  };
  await updateDoc(roomRef, {
    dramaSettings: next,
    lastActivityAt: serverTimestamp(),
  });
}

export async function startDramaGame(roomCode: string): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const [roomSnap, playersSnap, oldMessagesSnap] = await Promise.all([
    getDoc(roomRef),
    getDocs(collection(db, "rooms", roomCode, "players")),
    getDocs(collection(db, "rooms", roomCode, "dramaMessages")),
  ]);

  if (!roomSnap.exists()) {
    throw new Error("Stanza non trovata.");
  }

  const room = roomSnap.data() as RoomDoc;
  const settings = getEffectiveDramaSettings(room);
  const selectedCase = getDramaCaseById(settings.caseId);

  const players: PlayerDoc[] = playersSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<PlayerDoc, "id">),
  }));

  if (players.length < selectedCase.minPlayers) {
    throw new Error(
      `Questo caso richiede almeno ${selectedCase.minPlayers} giocatori.`
    );
  }

  const shuffledPlayers = shuffle(players);
  const coreRoles = selectedCase.roles.filter((r) => r.required);
  const extraRoles = selectedCase.roles.filter((r) => !r.required);
  const orderedRoles = [...coreRoles, ...extraRoles];

  const slotMap: Record<string, string> = {};
  const slotToPlayer: Record<string, PlayerDoc> = {};
  const rawCast: DramaCastEntry[] = [];

  shuffledPlayers.forEach((player, index) => {
    const role = orderedRoles[index];
    if (role) {
      slotMap[role.slot] = player.nickname;
      slotToPlayer[role.slot] = player;
      rawCast.push({
        playerId: player.id,
        nickname: player.nickname,
        slot: role.slot,
        roleTitle: role.title,
        publicBio: role.publicBio,
      });
    } else {
      rawCast.push({
        playerId: player.id,
        nickname: player.nickname,
        slot: null,
        roleTitle: "Investigatore",
        publicBio:
          "Non hai un ruolo diretto nella storia: fai domande mirate, collega le prove e smaschera la verità!",
      });
    }
  });

  // Interpolate publicBio after slotMap is complete
  const cast: DramaCastEntry[] = rawCast.map((entry) => ({
    ...entry,
    publicBio: interpolateCaseText(entry.publicBio, slotMap),
  }));

  const interpolatedSynopsis = interpolateCaseText(
    selectedCase.synopsis,
    slotMap
  );
  const interpolatedChecklist = selectedCase.solutionChecklist.map((point) =>
    interpolateCaseText(point, slotMap)
  );
  const interpolatedFullSolution = interpolateCaseText(
    selectedCase.fullSolution,
    slotMap
  );

  // Assign clues only for active slots (Core + active Extra)
  const cluesState: Record<string, DramaClueState> = {};
  for (const clue of selectedCase.clues) {
    const owner = slotToPlayer[clue.ownerSlot];
    if (!owner) continue;
    cluesState[clue.id] = {
      id: clue.id,
      ownerId: owner.id,
      ownerName: owner.nickname,
      label: interpolateCaseText(clue.label, slotMap),
      text: interpolateCaseText(clue.text, slotMap),
      topicHint: interpolateCaseText(clue.topicHint, slotMap),
      triggerHint: interpolateCaseText(clue.triggerHint, slotMap),
      status: "LOCKED",
      unlockedByName: null,
    };
  }

  const nowMs = Date.now();
  const endsAt = Timestamp.fromMillis(nowMs + settings.timerSeconds * 1000);
  const dramaState: DramaState = {
    caseId: selectedCase.id,
    caseTitle: selectedCase.title,
    caseCategory: selectedCase.category,
    culpritType: selectedCase.culpritType,
    interpolatedSynopsis,
    interpolatedChecklist,
    interpolatedFullSolution,
    cast,
    difficulty: settings.difficulty,
    attemptsLeft: DRAMA_CONSTANTS.MAX_ATTEMPTS,
    hintsLeft: DRAMA_CONSTANTS.MAX_HINTS,
    lastHintAt: null,
    endsAt,
    clues: cluesState,
    lastSolutionFeedback: null,
    finalTheory: null,
  };

  const batch = writeBatch(db);
  oldMessagesSnap.forEach((d) => batch.delete(d.ref));

  batch.update(roomRef, {
    status: "PLAYING",
    gameType: "dramachat",
    dramaSettings: settings,
    drama: dramaState,
    endsAt,
    lastActivityAt: serverTimestamp(),
  });

  // Pre-populate realistic chat bubbles written by active participants
  const msgsCol = collection(db, "rooms", roomCode, "dramaMessages");
  const activeInitialMessages = selectedCase.initialMessages.filter(
    (initMsg) => Boolean(slotToPlayer[initMsg.senderSlot])
  );
  const totalInitial = activeInitialMessages.length;

  activeInitialMessages.forEach((initMsg, index) => {
    const owner = slotToPlayer[initMsg.senderSlot];
    const fallbackOffsetMin = totalInitial - index;
    const offsetMin =
      typeof initMsg.offsetMinutes === "number"
        ? initMsg.offsetMinutes
        : fallbackOffsetMin;
    const createdAtMs = nowMs - offsetMin * 60_000 + index * 1_000;
    const variantText =
      initMsg.text[settings.difficulty] ?? initMsg.text.easy;

    const msgRef = doc(msgsCol);
    batch.set(msgRef, {
      senderId: owner.id,
      senderName: owner.nickname,
      text: interpolateCaseText(variantText, slotMap),
      type: "chat",
      createdAt: Timestamp.fromMillis(createdAtMs),
    });
  });

  await batch.commit();
}

export async function sendDramaMessage(params: {
  roomCode: string;
  senderId: string;
  senderName: string;
  text: string;
  recentMessages: Pick<DramaMessageDoc, "senderName" | "text" | "type">[];
  drama: DramaState;
}): Promise<void> {
  const clean = params.text.trim();
  if (!clean) return;

  const msgsCol = collection(db, "rooms", params.roomCode, "dramaMessages");
  await addDoc(msgsCol, {
    senderId: params.senderId,
    senderName: params.senderName,
    text: clean,
    type: "chat",
    createdAt: serverTimestamp(),
  });

  // Pre-filter client-side to save OpenRouter calls
  if (!isDramaMessageEligible(clean)) return;

  const lockedClues = Object.values(params.drama.clues).filter(
    (c) => c.status === "LOCKED"
  );
  if (lockedClues.length === 0) return;

  const contextMessages = [
    ...params.recentMessages
      .filter(
        (m) =>
          m.type === "chat" ||
          m.type === "initial_clue" ||
          m.type === "shared_clue"
      )
      .slice(-3)
      .map((m) => ({ senderName: m.senderName, text: m.text })),
    { senderName: params.senderName, text: clean },
  ].slice(-4);

  try {
    const res = await fetch("/api/drama/judge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "check_clue",
        roomCode: params.roomCode,
        caseId: params.drama.caseId,
        caseTitle: params.drama.caseTitle,
        senderId: params.senderId,
        difficulty: params.drama.difficulty,
        cast: params.drama.cast.map((c) => ({
          nickname: c.nickname,
          slot: c.slot,
          roleTitle: c.roleTitle,
        })),
        recentMessages: contextMessages,
        lockedClues: lockedClues.map((c) => ({
          id: c.id,
          ownerId: c.ownerId,
          ownerName: c.ownerName,
          triggerHint: c.triggerHint,
        })),
      }),
    });

    if (!res.ok) return;
    const data = (await res.json()) as { unlockClueId?: string | null };
    const clueId = data.unlockClueId;
    if (!clueId) return;

    const roomRef = doc(db, "rooms", params.roomCode);
    let sharedPayload: {
      ownerId: string;
      ownerName: string;
      label: string;
      text: string;
    } | null = null;

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const room = snap.data() as RoomDoc;
      if (room.status !== "PLAYING" || !room.drama) return;
      const target = room.drama.clues[clueId];
      if (!target || target.status !== "LOCKED") return;
      // Double-check anti-auto-sblocco in easy mode
      if (
        room.drama.difficulty === "easy" &&
        target.ownerId === params.senderId
      ) {
        return;
      }

      sharedPayload = {
        ownerId: target.ownerId ?? "system",
        ownerName: target.ownerName ?? "Sistema",
        label: target.label,
        text: target.text,
      };

      tx.update(roomRef, {
        [`drama.clues.${clueId}.status`]: "SHARED",
        [`drama.clues.${clueId}.unlockedByName`]: params.senderName,
        lastActivityAt: serverTimestamp(),
      });
    });

    if (sharedPayload !== null) {
      const payload = sharedPayload as {
        ownerId: string;
        ownerName: string;
        label: string;
        text: string;
      };
      await addDoc(msgsCol, {
        senderId: payload.ownerId,
        senderName: payload.ownerName,
        text: payload.text,
        type: "shared_clue",
        clueLabel: payload.label,
        clueId,
        createdAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking: chat works even if judge API fails
  }
}

export async function shareUnlockedClue(params: {
  roomCode: string;
  playerId: string;
  playerName: string;
  clueId: string;
}): Promise<void> {
  const roomRef = doc(db, "rooms", params.roomCode);
  let clueLabel = "📌 Prova condivisa";
  let clueText = "";

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) throw new Error("Stanza non trovata.");
    const room = snap.data() as RoomDoc;
    if (!room.drama) throw new Error("Partita Drama non attiva.");
    const clueState = room.drama.clues[params.clueId];
    if (!clueState) throw new Error("Indizio non trovato.");
    if (clueState.ownerId !== params.playerId) {
      throw new Error("Non possiedi questo indizio.");
    }
    if (clueState.status !== "UNLOCKED") {
      throw new Error("Questo indizio non è pronto per l'inoltro.");
    }

    clueLabel = clueState.label;
    clueText = clueState.text;

    tx.update(roomRef, {
      [`drama.clues.${params.clueId}.status`]: "SHARED",
      lastActivityAt: serverTimestamp(),
    });
  });

  if (clueText) {
    await addDoc(collection(db, "rooms", params.roomCode, "dramaMessages"), {
      senderId: params.playerId,
      senderName: params.playerName,
      text: clueText,
      type: "shared_clue",
      clueLabel,
      clueId: params.clueId,
      createdAt: serverTimestamp(),
    });
  }
}

export async function manualUnlockAndShareClue(params: {
  roomCode: string;
  playerId: string;
  playerName: string;
  clueId: string;
}): Promise<void> {
  const roomRef = doc(db, "rooms", params.roomCode);
  let clueLabel = "📌 Prova condivisa";
  let clueText = "";

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) throw new Error("Stanza non trovata.");
    const room = snap.data() as RoomDoc;
    if (room.status !== "PLAYING" || !room.drama) {
      throw new Error("Partita Drama non attiva.");
    }
    const clueState = room.drama.clues[params.clueId];
    if (!clueState) throw new Error("Indizio non trovato.");
    if (clueState.ownerId !== params.playerId) {
      throw new Error("Puoi sbloccare manualmente solo i tuoi indizi.");
    }
    if (clueState.status === "SHARED") {
      throw new Error("Questo indizio è già stato condiviso in chat.");
    }

    clueLabel = clueState.label;
    clueText = clueState.text;

    tx.update(roomRef, {
      [`drama.clues.${params.clueId}.status`]: "SHARED",
      [`drama.clues.${params.clueId}.unlockedByName`]: `${params.playerName} (manuale)`,
      lastActivityAt: serverTimestamp(),
    });
  });

  if (clueText) {
    await addDoc(collection(db, "rooms", params.roomCode, "dramaMessages"), {
      senderId: params.playerId,
      senderName: params.playerName,
      text: clueText,
      type: "shared_clue",
      clueLabel,
      clueId: params.clueId,
      createdAt: serverTimestamp(),
    });
  }
}

export async function requestDramaHint(roomCode: string): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  let chosenTopicHint: string | null = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) throw new Error("Stanza non trovata.");
    const room = snap.data() as RoomDoc;
    if (room.status !== "PLAYING" || !room.drama) {
      throw new Error("Partita non attiva.");
    }
    if (room.drama.hintsLeft <= 0) {
      throw new Error("Avete esaurito le dritte disponibili.");
    }
    const now = Date.now();
    if (
      room.drama.lastHintAt &&
      now - room.drama.lastHintAt < DRAMA_CONSTANTS.HINT_COOLDOWN_MS
    ) {
      const waitSec = Math.ceil(
        (DRAMA_CONSTANTS.HINT_COOLDOWN_MS - (now - room.drama.lastHintAt)) /
          1000
      );
      throw new Error(`Attendi ${waitSec}s prima di chiedere un'altra dritta.`);
    }

    const lockedClues = Object.values(room.drama.clues).filter(
      (c) => c.status === "LOCKED"
    );
    if (lockedClues.length === 0) {
      throw new Error("Tutti gli indizi sono già stati sbloccati!");
    }

    const picked = lockedClues[Math.floor(Math.random() * lockedClues.length)];
    chosenTopicHint = picked.topicHint;

    tx.update(roomRef, {
      "drama.hintsLeft": room.drama.hintsLeft - 1,
      "drama.lastHintAt": now,
      lastActivityAt: serverTimestamp(),
    });
  });

  if (chosenTopicHint) {
    await addDoc(collection(db, "rooms", roomCode, "dramaMessages"), {
      senderId: "system",
      senderName: "Giudice",
      text: `💡 Dritta: c'è ancora un dettaglio nascosto legato a ${chosenTopicHint}.`,
      type: "system",
      createdAt: serverTimestamp(),
    });
  }
}

export async function submitDramaSolution(params: {
  roomCode: string;
  drama: DramaState;
  theory: string;
}): Promise<{
  solved: boolean;
  matchedCount: number;
  totalPoints: number;
  feedback: string;
}> {
  const cleanTheory = params.theory
    .trim()
    .slice(0, DRAMA_CONSTANTS.MAX_THEORY_LENGTH);
  if (cleanTheory.length < 15) {
    throw new Error(
      "Scrivi una ricostruzione un po' più dettagliata (almeno 15 caratteri)."
    );
  }

  const checklist = params.drama.interpolatedChecklist;
  const totalPoints = checklist.length;

  const res = await fetch("/api/drama/judge", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "check_solution",
      roomCode: params.roomCode,
      caseId: params.drama.caseId,
      caseTitle: params.drama.caseTitle,
      cast: params.drama.cast.map((c) => ({
        nickname: c.nickname,
        slot: c.slot,
        roleTitle: c.roleTitle,
      })),
      theory: cleanTheory,
      checklist,
    }),
  });

  const data = (await res.json()) as {
    solved?: boolean;
    matchedCount?: number;
    feedback?: string;
    error?: string;
  };

  if (!res.ok) {
    throw new Error(data.error ?? "Errore nella valutazione della soluzione.");
  }

  const solved = Boolean(data.solved);
  const matchedCount =
    typeof data.matchedCount === "number" ? data.matchedCount : 0;
  const feedback =
    data.feedback ??
    (solved
      ? "Caso risolto!"
      : "Non è ancora la ricostruzione completa. Riprovate!");

  const roomRef = doc(db, "rooms", params.roomCode);
  let nextStatus: "WON_DRAMA" | "LOST_DRAMA" | "PLAYING" = "PLAYING";

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const room = snap.data() as RoomDoc;
    if (room.status !== "PLAYING" || !room.drama) return;

    if (solved) {
      nextStatus = "WON_DRAMA";
      tx.update(roomRef, {
        status: "WON_DRAMA",
        "drama.lastSolutionFeedback": feedback,
        "drama.finalTheory": cleanTheory,
        lastActivityAt: serverTimestamp(),
      });
    } else {
      const nextAttempts = Math.max(0, room.drama.attemptsLeft - 1);
      nextStatus = nextAttempts === 0 ? "LOST_DRAMA" : "PLAYING";
      tx.update(roomRef, {
        status: nextStatus,
        "drama.attemptsLeft": nextAttempts,
        "drama.lastSolutionFeedback": feedback,
        "drama.finalTheory": cleanTheory,
        lastActivityAt: serverTimestamp(),
      });
    }
  });

  if (nextStatus === "PLAYING") {
    await addDoc(collection(db, "rooms", params.roomCode, "dramaMessages"), {
      senderId: "system",
      senderName: "Giudice",
      text: `⚖️ Tentativo respinto (${matchedCount}/${totalPoints} punti centrati): ${feedback}`,
      type: "system",
      createdAt: serverTimestamp(),
    });
  }

  return { solved, matchedCount, totalPoints, feedback };
}

export async function handleDramaTimeUp(roomCode: string): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const room = snap.data() as RoomDoc;
    if (room.status !== "PLAYING" || room.gameType !== "dramachat") return;
    tx.update(roomRef, {
      status: "LOST_DRAMA",
      lastActivityAt: serverTimestamp(),
    });
  });
}

export async function resetDramaRoomToLobby(roomCode: string): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  const msgsSnap = await getDocs(
    collection(db, "rooms", roomCode, "dramaMessages")
  );
  const batch = writeBatch(db);
  msgsSnap.forEach((d) => batch.delete(d.ref));
  batch.update(roomRef, {
    status: "LOBBY",
    endsAt: null,
    drama: null,
    lastActivityAt: serverTimestamp(),
  });
  await batch.commit();
}
