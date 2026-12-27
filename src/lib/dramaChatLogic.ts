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
  type DramaMidGameEvent,
  type DramaSettings,
  type DramaSpecialAction,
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

export function buildSlotMapFromCast(
  cast: DramaCastEntry[]
): Record<string, string> {
  const slotMap: Record<string, string> = {};
  for (const entry of cast) {
    if (entry.slot) {
      slotMap[entry.slot] = entry.nickname;
    }
  }
  return slotMap;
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

export function areCluePrereqsMet(
  requiresClues: string[] | undefined,
  clues: Record<string, DramaClueState>
): boolean {
  if (!requiresClues || requiresClues.length === 0) return true;
  return requiresClues.every((reqId) => {
    const req = clues[reqId];
    return req !== undefined && req.status !== "LOCKED";
  });
}

export function getUnlockableClues(
  clues: Record<string, DramaClueState>
): DramaClueState[] {
  return Object.values(clues).filter(
    (c) => c.status === "LOCKED" && areCluePrereqsMet(c.requiresClues, clues)
  );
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
  const [roomSnap, playersSnap, oldMessagesSnap, oldBriefingsSnap] =
    await Promise.all([
      getDoc(roomRef),
      getDocs(collection(db, "rooms", roomCode, "players")),
      getDocs(collection(db, "rooms", roomCode, "dramaMessages")),
      getDocs(collection(db, "rooms", roomCode, "privateBriefings")),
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
  const rawBriefings: { playerId: string; slot: string | null; text: string }[] =
    [];

  shuffledPlayers.forEach((player, index) => {
    const role = orderedRoles[index];
    if (role) {
      slotMap[role.slot] = player.nickname;
      slotToPlayer[role.slot] = player;
      const castEntry: DramaCastEntry = {
        playerId: player.id,
        nickname: player.nickname,
        slot: role.slot,
        roleTitle: role.title,
        publicBio: role.publicBio,
      };
      if (role.specialAction) {
        castEntry.specialAction = { ...role.specialAction };
      }
      rawCast.push(castEntry);
      rawBriefings.push({
        playerId: player.id,
        slot: role.slot,
        text: role.privateBriefing,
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
      rawBriefings.push({
        playerId: player.id,
        slot: null,
        text: "Osserva le contraddizioni tra i partecipanti: non hai segreti da nascondere, quindi puoi fare le domande più scomode fin da subito.",
      });
    }
  });

  // Interpolate publicBio and specialAction announcement after slotMap is complete
  const cast: DramaCastEntry[] = rawCast.map((entry) => {
    const updated: DramaCastEntry = {
      ...entry,
      publicBio: interpolateCaseText(entry.publicBio, slotMap),
    };
    if (entry.specialAction) {
      const sa: DramaSpecialAction = {
        ...entry.specialAction,
        chatAnnouncement: interpolateCaseText(
          entry.specialAction.chatAnnouncement,
          slotMap
        ),
      };
      updated.specialAction = sa;
    }
    return updated;
  });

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
    const stateEntry: DramaClueState = {
      id: clue.id,
      ownerId: owner.id,
      ownerName: owner.nickname,
      ownerSlot: clue.ownerSlot,
      label: interpolateCaseText(clue.label, slotMap),
      text: interpolateCaseText(clue.text, slotMap),
      topicHint: interpolateCaseText(clue.topicHint, slotMap),
      triggerHint: interpolateCaseText(clue.triggerHint, slotMap),
      status: "LOCKED",
      unlockedByName: null,
      visibility: clue.visibility ?? "private",
      tier: clue.tier ?? 1,
      requiresClues: clue.requiresClues ?? [],
      clueType: clue.clueType ?? "core",
      optional: clue.optional ?? false,
      triggerMode: clue.triggerMode ?? "peer_required",
    };
    if (clue.publicText) {
      stateEntry.publicText = interpolateCaseText(clue.publicText, slotMap);
    }
    cluesState[clue.id] = stateEntry;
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
    startedAtMs: nowMs,
    endsAt,
    clues: cluesState,
    usedSpecialActions: {},
    triggeredMidGameEvents: [],
    lastSolutionFeedback: null,
    finalTheory: null,
  };

  const batch = writeBatch(db);
  oldMessagesSnap.forEach((d) => batch.delete(d.ref));
  oldBriefingsSnap.forEach((d) => batch.delete(d.ref));

  batch.update(roomRef, {
    status: "PLAYING",
    gameType: "dramachat",
    dramaSettings: settings,
    drama: dramaState,
    endsAt,
    lastActivityAt: serverTimestamp(),
  });

  // Store each player's privateBriefing in a separate doc outside shared room.drama.cast
  for (const briefing of rawBriefings) {
    const briefingRef = doc(
      db,
      "rooms",
      roomCode,
      "privateBriefings",
      briefing.playerId
    );
    batch.set(briefingRef, {
      playerId: briefing.playerId,
      slot: briefing.slot,
      privateBriefing: interpolateCaseText(briefing.text, slotMap),
    });
  }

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

export async function checkAndTriggerMidGameEvents(
  roomCode: string
): Promise<void> {
  const roomRef = doc(db, "rooms", roomCode);
  let eventsToPost: DramaMidGameEvent[] = [];

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const room = snap.data() as RoomDoc;
      if (room.status !== "PLAYING" || !room.drama) return;

      const selectedCase = getDramaCaseById(room.drama.caseId);
      const caseEvents = selectedCase.midGameEvents ?? [];
      if (caseEvents.length === 0) return;

      const alreadyTriggered = new Set(room.drama.triggeredMidGameEvents ?? []);
      const unlockedCount = Object.values(room.drama.clues).filter(
        (c) => c.status !== "LOCKED"
      ).length;
      const startedAtMs = room.drama.startedAtMs ?? Date.now();
      const elapsedMinutes = (Date.now() - startedAtMs) / 60_000;
      const slotMap = buildSlotMapFromCast(room.drama.cast);

      const newlyTriggered: DramaMidGameEvent[] = [];
      for (const ev of caseEvents) {
        if (alreadyTriggered.has(ev.id)) continue;
        const clueCond =
          typeof ev.triggerAfterCluesCount === "number" &&
          unlockedCount >= ev.triggerAfterCluesCount;
        const timeCond =
          typeof ev.triggerAfterMinutes === "number" &&
          elapsedMinutes >= ev.triggerAfterMinutes;
        if (clueCond || timeCond) {
          newlyTriggered.push({
            ...ev,
            senderName: interpolateCaseText(ev.senderName, slotMap),
            senderRole: interpolateCaseText(ev.senderRole, slotMap),
            text: interpolateCaseText(ev.text, slotMap),
          });
          alreadyTriggered.add(ev.id);
        }
      }

      if (newlyTriggered.length === 0) return;
      eventsToPost = newlyTriggered;

      tx.update(roomRef, {
        "drama.triggeredMidGameEvents": Array.from(alreadyTriggered),
        lastActivityAt: serverTimestamp(),
      });
    });

    if (eventsToPost.length > 0) {
      const msgsCol = collection(db, "rooms", roomCode, "dramaMessages");
      for (const ev of eventsToPost) {
        await addDoc(msgsCol, {
          senderId: "external",
          senderName: ev.senderName,
          senderRole: ev.senderRole,
          text: ev.text,
          type: "external_event",
          createdAt: serverTimestamp(),
        });
      }
    }
  } catch {
    // Non-blocking: ignore contention or transient failures
  }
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

  const senderCast = params.drama.cast.find(
    (c) => c.playerId === params.senderId
  );
  const senderSlot = senderCast?.slot ?? null;

  const unlockedClueIds = Object.values(params.drama.clues)
    .filter((c) => c.status !== "LOCKED")
    .map((c) => c.id);

  // Pre-filter candidates by prerequisites AND triggerMode before calling API
  const unlockableClues = getUnlockableClues(params.drama.clues).filter(
    (c) => {
      const isSameOwner =
        (senderSlot && c.ownerSlot && senderSlot === c.ownerSlot) ||
        (c.ownerId !== null && c.ownerId === params.senderId);
      if (c.triggerMode === "peer_required" && isSameOwner) {
        return false;
      }
      return true;
    }
  );
  if (unlockableClues.length === 0) return;

  const contextMessages = [
    ...params.recentMessages
      .filter(
        (m) =>
          m.type === "chat" ||
          m.type === "initial_clue" ||
          m.type === "shared_clue" ||
          m.type === "confrontation" ||
          m.type === "external_event"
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
        senderSlot,
        difficulty: params.drama.difficulty,
        cast: params.drama.cast.map((c) => ({
          nickname: c.nickname,
          slot: c.slot,
          roleTitle: c.roleTitle,
        })),
        recentMessages: contextMessages,
        unlockedClueIds,
        lockedClues: unlockableClues.map((c) => ({
          id: c.id,
          ownerId: c.ownerId,
          ownerName: c.ownerName,
          ownerSlot: c.ownerSlot,
          triggerHint: c.triggerHint,
          triggerMode: c.triggerMode,
          requiresClues: c.requiresClues,
          visibility: c.visibility,
          tier: c.tier,
        })),
      }),
    });

    if (!res.ok) return;
    const data = (await res.json()) as { unlockClueId?: string | null };
    const clueId = data.unlockClueId;
    if (!clueId) return;

    const roomRef = doc(db, "rooms", params.roomCode);
    let confrontationPayload: {
      label: string;
      text: string;
      ownerName: string;
    } | null = null;

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const room = snap.data() as RoomDoc;
      if (room.status !== "PLAYING" || !room.drama) return;
      const target = room.drama.clues[clueId];
      if (!target || target.status !== "LOCKED") return;

      // Double-check prerequisites
      if (!areCluePrereqsMet(target.requiresClues, room.drama.clues)) return;

      // Double-check triggerMode
      const isSameOwner =
        (senderSlot && target.ownerSlot && senderSlot === target.ownerSlot) ||
        (target.ownerId !== null && target.ownerId === params.senderId);
      if (target.triggerMode === "peer_required" && isSameOwner) return;

      if (target.visibility === "public_confrontation") {
        // Inject directly into public chat as a confrontation event (never sent privately to culprit)
        confrontationPayload = {
          label: target.label,
          text: target.publicText ?? target.text,
          ownerName: target.ownerName ?? "Sistema",
        };
        tx.update(roomRef, {
          [`drama.clues.${clueId}.status`]: "SHARED",
          [`drama.clues.${clueId}.unlockedByName`]: params.senderName,
          lastActivityAt: serverTimestamp(),
        });
      } else {
        // Private clue: unlock only for the owner to inspect and share
        tx.update(roomRef, {
          [`drama.clues.${clueId}.status`]: "UNLOCKED",
          [`drama.clues.${clueId}.unlockedByName`]: params.senderName,
          lastActivityAt: serverTimestamp(),
        });
      }
    });

    if (confrontationPayload !== null) {
      const payload = confrontationPayload as {
        label: string;
        text: string;
        ownerName: string;
      };
      await addDoc(msgsCol, {
        senderId: "system",
        senderName: "Svolta nel caso",
        text: payload.text,
        type: "confrontation",
        clueLabel: payload.label,
        clueId,
        createdAt: serverTimestamp(),
      });
    }

    await checkAndTriggerMidGameEvents(params.roomCode);
  } catch {
    // Non-blocking: chat works even if judge API fails
  }
}

export async function triggerDramaSpecialAction(params: {
  roomCode: string;
  playerId: string;
  playerName: string;
}): Promise<void> {
  const roomRef = doc(db, "rooms", params.roomCode);
  let announcement: string | null = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) throw new Error("Stanza non trovata.");
    const room = snap.data() as RoomDoc;
    if (room.status !== "PLAYING" || !room.drama) {
      throw new Error("Partita Drama non attiva.");
    }

    const castEntry = room.drama.cast.find(
      (c) => c.playerId === params.playerId
    );
    const action = castEntry?.specialAction;
    if (!action) {
      throw new Error("Il tuo ruolo non ha un'azione speciale.");
    }

    const used = room.drama.usedSpecialActions ?? {};
    if (used[action.id]) {
      throw new Error("Hai già utilizzato questa azione speciale.");
    }

    if (!areCluePrereqsMet(action.requiresClues, room.drama.clues)) {
      throw new Error(
        "Devi prima attendere che emergano le prove preliminari."
      );
    }

    const targetClue = room.drama.clues[action.targetClueId];
    const updates: Record<string, unknown> = {
      [`drama.usedSpecialActions.${action.id}`]: true,
      lastActivityAt: serverTimestamp(),
    };

    if (targetClue && targetClue.status === "LOCKED") {
      updates[`drama.clues.${action.targetClueId}.status`] = "UNLOCKED";
      updates[`drama.clues.${action.targetClueId}.unlockedByName`] =
        `${params.playerName} (azione speciale)`;
    }

    announcement = action.chatAnnouncement;
    tx.update(roomRef, updates);
  });

  if (announcement) {
    await addDoc(collection(db, "rooms", params.roomCode, "dramaMessages"), {
      senderId: "system",
      senderName: params.playerName,
      text: announcement,
      type: "system",
      createdAt: serverTimestamp(),
    });
  }

  await checkAndTriggerMidGameEvents(params.roomCode);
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
    if (clueState.visibility === "public_confrontation") {
      throw new Error(
        "Questo indizio si sblocca solo tramite confronto pubblico in chat."
      );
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
    await checkAndTriggerMidGameEvents(params.roomCode);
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

    // Only pick from currently unlockable clues, prioritizing the lowest available tier
    const unlockable = getUnlockableClues(room.drama.clues);
    if (unlockable.length === 0) {
      throw new Error("Tutti gli indizi sono già stati sbloccati!");
    }

    const lowestTier = Math.min(...unlockable.map((c) => c.tier));
    const priorityPool = unlockable.filter((c) => c.tier === lowestTier);
    const picked =
      priorityPool[Math.floor(Math.random() * priorityPool.length)];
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
  const [msgsSnap, briefingsSnap] = await Promise.all([
    getDocs(collection(db, "rooms", roomCode, "dramaMessages")),
    getDocs(collection(db, "rooms", roomCode, "privateBriefings")),
  ]);
  const batch = writeBatch(db);
  msgsSnap.forEach((d) => batch.delete(d.ref));
  briefingsSnap.forEach((d) => batch.delete(d.ref));
  batch.update(roomRef, {
    status: "LOBBY",
    endsAt: null,
    drama: null,
    lastActivityAt: serverTimestamp(),
  });
  await batch.commit();
}
