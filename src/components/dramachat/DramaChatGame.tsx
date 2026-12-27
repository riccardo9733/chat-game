"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import {
  ArrowLeft,
  Gavel,
  Info,
  Lightbulb,
  LogOut,
  MoreVertical,
  RotateCcw,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { db } from "@/lib/firebase";
import { formatCountdown, getAvatarStyle, getInitials } from "@/lib/avatar";
import { leaveRoom } from "@/lib/gameLogic";
import {
  areCluePrereqsMet,
  checkAndTriggerMidGameEvents,
  handleDramaTimeUp,
  manualUnlockAndShareClue,
  requestDramaHint,
  resetDramaRoomToLobby,
  sendDramaMessage,
  shareUnlockedClue,
  submitDramaSolution,
  triggerDramaSpecialAction,
} from "@/lib/dramaChatLogic";
import {
  DRAMA_CONSTANTS,
  type DramaMessageDoc,
  type DramaPrivateBriefingDoc,
} from "@/types/dramaChat";
import type { PlayerDoc, RoomDoc } from "@/types/game";
import { DramaChatView } from "@/components/dramachat/DramaChatView";
import {
  CaseRecapModal,
  type CaseInfoTab,
} from "@/components/dramachat/CaseRecapModal";
import { cn } from "@/lib/utils";

interface DramaChatGameProps {
  roomCode: string;
  room: RoomDoc;
  currentPlayer: PlayerDoc;
}

export function DramaChatGame({
  roomCode,
  room,
  currentPlayer,
}: DramaChatGameProps) {
  const router = useRouter();
  const [messages, setMessages] = useState<DramaMessageDoc[]>([]);
  const [privateBriefing, setPrivateBriefing] = useState<string | null>(null);
  const [briefingDismissed, setBriefingDismissed] = useState(false);
  const [specialActionBusy, setSpecialActionBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [remainingMs, setRemainingMs] = useState(0);
  const [hintBusy, setHintBusy] = useState(false);
  const [hintCooldownSec, setHintCooldownSec] = useState(0);
  const [solveOpen, setSolveOpen] = useState(false);
  const [recapOpen, setRecapOpen] = useState(false);
  const [recapTab, setRecapTab] = useState<CaseInfoTab>("membri");
  const [menuOpen, setMenuOpen] = useState(false);
  const [theoryDraft, setTheoryDraft] = useState("");
  const [solveBusy, setSolveBusy] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [exitBusy, setExitBusy] = useState<"leave" | "lobby" | null>(null);
  const [viewportStyle, setViewportStyle] = useState<
    React.CSSProperties | undefined
  >(undefined);

  const timeoutTriggeredRef = useRef(false);
  const prevRevealedIdsRef = useRef<Set<string> | null>(null);
  const lastMidEventCheckRef = useRef(0);

  const drama = room.drama;
  const isHost = room.hostId === currentPlayer.id;

  // Sync mobile visualViewport for keyboard resize
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const vv = window.visualViewport;
    const updateViewport = () => {
      setViewportStyle({
        height: `${vv.height}px`,
        top: `${vv.offsetTop}px`,
      });
    };
    updateViewport();
    vv.addEventListener("resize", updateViewport);
    vv.addEventListener("scroll", updateViewport);
    return () => {
      vv.removeEventListener("resize", updateViewport);
      vv.removeEventListener("scroll", updateViewport);
    };
  }, []);

  // Subscribe to dramaMessages
  useEffect(() => {
    const q = query(
      collection(db, "rooms", roomCode, "dramaMessages"),
      orderBy("createdAt", "asc")
    );
    const unsub = onSnapshot(q, (snap) => {
      setMessages(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DramaMessageDoc, "id">),
        }))
      );
    });
    return () => unsub();
  }, [roomCode]);

  // Subscribe ONLY to current player's own privateBriefing document
  useEffect(() => {
    const briefingRef = doc(
      db,
      "rooms",
      roomCode,
      "privateBriefings",
      currentPlayer.id
    );
    const unsub = onSnapshot(briefingRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data() as DramaPrivateBriefingDoc;
        setPrivateBriefing(data.privateBriefing ?? null);
      } else {
        setPrivateBriefing(null);
      }
    });
    return () => unsub();
  }, [roomCode, currentPlayer.id]);

  // Timer + hint cooldown tick
  useEffect(() => {
    if (!drama?.endsAt || room.status !== "PLAYING") {
      timeoutTriggeredRef.current = false;
      return;
    }
    const endMs = drama.endsAt.toMillis();
    const tick = () => {
      const left = Math.max(0, endMs - Date.now());
      setRemainingMs(left);
      if (drama.lastHintAt) {
        const cdLeft = Math.max(
          0,
          Math.ceil(
            (DRAMA_CONSTANTS.HINT_COOLDOWN_MS -
              (Date.now() - drama.lastHintAt)) /
              1000
          )
        );
        setHintCooldownSec(cdLeft);
      } else {
        setHintCooldownSec(0);
      }
      if (left === 0 && !timeoutTriggeredRef.current) {
        timeoutTriggeredRef.current = true;
        handleDramaTimeUp(roomCode).catch(() => {
          timeoutTriggeredRef.current = false;
        });
      }
      // Periodically check time-based mid-game events (every 15s)
      const now = Date.now();
      if (now - lastMidEventCheckRef.current >= 15_000) {
        lastMidEventCheckRef.current = now;
        checkAndTriggerMidGameEvents(roomCode).catch(() => {});
      }
    };
    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [drama?.endsAt, drama?.lastHintAt, room.status, roomCode]);

  // Toast when a clue is automatically unlocked & shared in chat
  useEffect(() => {
    if (!drama) return;
    const revealed = new Set(
      Object.values(drama.clues)
        .filter((c) => c.status !== "LOCKED")
        .map((c) => c.id)
    );
    if (prevRevealedIdsRef.current !== null) {
      for (const id of revealed) {
        if (!prevRevealedIdsRef.current.has(id)) {
          toast.success(
            "🔓 Indizio sbloccato e inoltrato automaticamente in chat!"
          );
          break;
        }
      }
    }
    prevRevealedIdsRef.current = revealed;
  }, [drama]);

  if (!drama) return null;

  const allClues = Object.values(drama.clues);
  const unlockedCountForMe = allClues.filter(
    (c) =>
      c.ownerId === currentPlayer.id &&
      c.status === "UNLOCKED" &&
      c.visibility !== "public_confrontation"
  ).length;
  const lowTime = remainingMs < 60_000;

  const myCastEntry = drama.cast.find((c) => c.playerId === currentPlayer.id);
  const mySpecialAction = myCastEntry?.specialAction;
  const usedActions = drama.usedSpecialActions ?? {};
  const availableSpecialAction =
    mySpecialAction &&
    !usedActions[mySpecialAction.id] &&
    areCluePrereqsMet(mySpecialAction.requiresClues, drama.clues) &&
    drama.clues[mySpecialAction.targetClueId]?.status === "LOCKED"
      ? mySpecialAction
      : null;

  const handleUseSpecialAction = async () => {
    if (specialActionBusy || !availableSpecialAction) return;
    setSpecialActionBusy(true);
    try {
      await triggerDramaSpecialAction({
        roomCode,
        playerId: currentPlayer.id,
        playerName: currentPlayer.nickname,
      });
      toast.success("Azione speciale usata! Controlla i tuoi indizi.");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossibile usare l'azione speciale."
      );
    } finally {
      setSpecialActionBusy(false);
    }
  };

  const handleSend = async (text: string) => {
    setSending(true);
    try {
      await sendDramaMessage({
        roomCode,
        senderId: currentPlayer.id,
        senderName: currentPlayer.nickname,
        text,
        recentMessages: messages.slice(-4),
        drama,
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Errore nell'invio del messaggio."
      );
    } finally {
      setSending(false);
    }
  };

  const handleShareClue = async (clueId: string) => {
    try {
      await shareUnlockedClue({
        roomCode,
        playerId: currentPlayer.id,
        playerName: currentPlayer.nickname,
        clueId,
      });
      toast.success("Prova inoltrata in chat!");
      setRecapOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossibile inoltrare la prova."
      );
    }
  };

  const handleManualUnlockClue = async (clueId: string) => {
    try {
      await manualUnlockAndShareClue({
        roomCode,
        playerId: currentPlayer.id,
        playerName: currentPlayer.nickname,
        clueId,
      });
      toast.success("Indizio sbloccato manualmente e inoltrato in chat!");
      setRecapOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossibile sbloccare manualmente l'indizio."
      );
    }
  };

  const handleRequestHint = async () => {
    if (hintBusy) return;
    setHintBusy(true);
    try {
      await requestDramaHint(roomCode);
      toast.success("Dritta pubblicata in chat!");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossibile richiedere una dritta."
      );
    } finally {
      setHintBusy(false);
    }
  };

  const handleSubmitSolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (solveBusy) return;
    setSolveBusy(true);
    try {
      const res = await submitDramaSolution({
        roomCode,
        drama,
        theory: theoryDraft,
      });
      setSolveOpen(false);
      setTheoryDraft("");
      if (res.solved) {
        toast.success("Caso risolto! Avete vinto!");
      } else {
        toast.error(
          `Tentativo respinto (${res.matchedCount}/${res.totalPoints} punti centrati).`
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Errore durante la verifica."
      );
    } finally {
      setSolveBusy(false);
    }
  };

  const handleLeaveGame = async () => {
    setExitBusy("leave");
    try {
      await leaveRoom(roomCode, currentPlayer.id);
      router.push("/");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore nell'uscita.");
      setExitBusy(null);
    }
  };

  const handleReturnToLobby = async () => {
    setExitBusy("lobby");
    try {
      await resetDramaRoomToLobby(roomCode);
      setExitOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossibile tornare in Lobby."
      );
    } finally {
      setExitBusy(null);
    }
  };

  const openInfo = (tab: CaseInfoTab = "membri") => {
    setMenuOpen(false);
    setRecapTab(tab);
    setRecapOpen(true);
  };

  return (
    <div
      style={viewportStyle}
      className="fixed inset-x-0 top-0 h-[100dvh] flex flex-col bg-[#0E1621] text-[#F5F5F5] overflow-hidden"
    >
      {/* Header pulito stile Telegram */}
      <header className="relative shrink-0 h-14 bg-[#17212B] border-b border-[#242F3D] px-1.5 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setExitOpen(true)}
          aria-label="Esci dalla partita"
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-[#F5F5F5] hover:bg-[#1E2C3A] transition-colors"
        >
          <ArrowLeft className="size-5" />
        </button>

        <button
          type="button"
          onClick={() => openInfo("membri")}
          className="flex flex-1 min-w-0 items-center gap-2.5 rounded-xl px-1.5 py-1 text-left hover:bg-[#1E2C3A]/70 transition-colors"
          aria-label={`Apri info di ${drama.caseTitle}`}
        >
          <div className="relative shrink-0">
            <Avatar className="size-9">
              <AvatarFallback
                style={getAvatarStyle(drama.caseId)}
                className="text-xs font-bold"
              >
                {getInitials(drama.caseTitle)}
              </AvatarFallback>
            </Avatar>
            {unlockedCountForMe > 0 && (
              <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full bg-[#4DCD5E] ring-2 ring-[#17212B]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold text-[#F5F5F5] leading-tight">
              {drama.caseTitle}
            </p>
            <p className="truncate text-xs text-[#7F91A4] leading-tight mt-0.5 flex items-center gap-1">
              <span>{drama.cast.length} membri</span>
              <span>·</span>
              <span
                className={cn(
                  "tabular-nums",
                  lowTime && "text-[#E53935] font-semibold animate-pulse"
                )}
              >
                {formatCountdown(remainingMs)}
              </span>
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Opzioni chat"
          aria-expanded={menuOpen}
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-[#7F91A4] hover:bg-[#1E2C3A] hover:text-[#F5F5F5] transition-colors"
        >
          <MoreVertical className="size-5" />
        </button>

        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setMenuOpen(false)}
            />
            <div className="absolute right-2 top-13 z-40 w-52 rounded-xl bg-[#1E2C3A] border border-[#242F3D] py-1.5 shadow-xl">
              <button
                type="button"
                onClick={() => openInfo("membri")}
                className="flex w-full items-center gap-3 px-3.5 py-2.5 text-sm text-[#F5F5F5] hover:bg-[#243447] transition-colors"
              >
                <Info className="size-4 text-[#7F91A4]" />
                <span>Info chat</span>
              </button>
              {isHost && (
                <>
                  <button
                    type="button"
                    disabled={
                      drama.hintsLeft <= 0 || hintCooldownSec > 0 || hintBusy
                    }
                    onClick={() => {
                      setMenuOpen(false);
                      handleRequestHint();
                    }}
                    className="flex w-full items-center gap-3 px-3.5 py-2.5 text-sm text-[#F5F5F5] hover:bg-[#243447] transition-colors disabled:opacity-45"
                  >
                    <Lightbulb className="size-4 text-[#F5B041]" />
                    <span className="tabular-nums">
                      {hintCooldownSec > 0
                        ? `Dritta (${hintCooldownSec}s)`
                        : `Chiedi dritta (${drama.hintsLeft})`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setSolveOpen(true);
                    }}
                    className="flex w-full items-center gap-3 px-3.5 py-2.5 text-sm text-[#2AABEE] font-medium hover:bg-[#243447] transition-colors"
                  >
                    <Gavel className="size-4" />
                    <span>Chiudi il caso</span>
                  </button>
                </>
              )}
              <div className="my-1 border-t border-[#242F3D]" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setExitOpen(true);
                }}
                className="flex w-full items-center gap-3 px-3.5 py-2.5 text-sm text-[#FF8A80] hover:bg-[#243447] transition-colors"
              >
                <LogOut className="size-4" />
                <span>Esci dalla stanza</span>
              </button>
            </div>
          </>
        )}
      </header>

      {/* Area Chat a tutto schermo */}
      <DramaChatView
        messages={messages}
        cast={drama.cast}
        currentPlayerId={currentPlayer.id}
        unlockedCountForMe={unlockedCountForMe}
        sending={sending}
        myRoleTitle={myCastEntry?.roleTitle}
        myPublicBio={myCastEntry?.publicBio}
        myPrivateBriefing={!briefingDismissed ? privateBriefing : null}
        onDismissBriefing={() => setBriefingDismissed(true)}
        specialAction={availableSpecialAction}
        specialActionBusy={specialActionBusy}
        onUseSpecialAction={handleUseSpecialAction}
        onSendMessage={handleSend}
        onOpenMyClues={() => openInfo("indizi")}
      />

      {/* Info Chat a tutto schermo stile Telegram */}
      {recapOpen && (
        <CaseRecapModal
          key={recapTab}
          open={recapOpen}
          onOpenChange={setRecapOpen}
          drama={drama}
          messages={messages}
          currentPlayerId={currentPlayer.id}
          privateBriefing={privateBriefing}
          hostId={room.hostId}
          isHost={isHost}
          remainingMs={remainingMs}
          hintCooldownSec={hintCooldownSec}
          hintBusy={hintBusy}
          initialTab={recapTab}
          onShareClue={handleShareClue}
          onManualUnlockClue={handleManualUnlockClue}
          onRequestHint={handleRequestHint}
          onOpenSolve={() => setSolveOpen(true)}
          onOpenExit={() => setExitOpen(true)}
        />
      )}

      {/* Modale Chiudi il Caso (Host) */}
      {solveOpen && (
        <Dialog open={solveOpen} onOpenChange={setSolveOpen}>
          <DialogContent className="bg-[#1E2C3A] border-[#242F3D] text-[#F5F5F5] max-w-[94vw] sm:max-w-md rounded-2xl shadow-none">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold flex items-center gap-2">
                <Gavel className="size-4 text-[#2AABEE]" />
                Chiudi il Caso
              </DialogTitle>
              <DialogDescription className="text-xs text-[#7F91A4]">
                Scrivi la ricostruzione completa del gruppo (chi, cosa e perché).
                Tentativi rimasti: {drama.attemptsLeft}/
                {DRAMA_CONSTANTS.MAX_ATTEMPTS}.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmitSolution} className="flex flex-col gap-3">
              <textarea
                value={theoryDraft}
                onChange={(e) => setTheoryDraft(e.target.value)}
                placeholder="Es. Lorenzo è scappato perché…"
                maxLength={DRAMA_CONSTANTS.MAX_THEORY_LENGTH}
                rows={5}
                className="w-full rounded-xl bg-[#0E1621] border border-[#242F3D] p-3 text-base text-[#F5F5F5] placeholder:text-[#7F91A4] focus:outline-none focus:ring-2 focus:ring-[#2AABEE] resize-none"
              />
              <p className="text-[11px] text-[#7F91A4] text-right tabular-nums">
                {theoryDraft.length}/{DRAMA_CONSTANTS.MAX_THEORY_LENGTH}
              </p>
              <DialogFooter className="flex-row gap-2 sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  disabled={solveBusy}
                  onClick={() => setSolveOpen(false)}
                  className="flex-1 bg-[#17212B] border-[#242F3D] text-[#F5F5F5] hover:bg-[#242F3D]"
                >
                  Annulla
                </Button>
                <Button
                  type="submit"
                  disabled={solveBusy || theoryDraft.trim().length < 15}
                  className="flex-1 bg-[#2AABEE] text-white hover:bg-[#229ED9] font-semibold"
                >
                  {solveBusy ? "Verifico…" : "Invia Soluzione"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Dialog Uscita */}
      {exitOpen && (
        <Dialog open={exitOpen} onOpenChange={setExitOpen}>
          <DialogContent className="bg-[#1E2C3A] border-[#242F3D] text-[#F5F5F5] max-w-[92vw] sm:max-w-sm rounded-2xl shadow-none">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold">
                Uscire dalla partita?
              </DialogTitle>
              <DialogDescription className="text-xs text-[#7F91A4]">
                {isHost
                  ? "Puoi riportare tutti in Lobby per scegliere un altro caso, oppure uscire solo tu."
                  : "Se esci, lascerai la stanza."}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex-col gap-2 sm:flex-col">
              {isHost && (
                <Button
                  type="button"
                  disabled={exitBusy !== null}
                  onClick={handleReturnToLobby}
                  className="w-full h-10 rounded-xl bg-[#2AABEE] text-white hover:bg-[#229ED9] font-semibold"
                >
                  <RotateCcw className="size-4 mr-2" />
                  {exitBusy === "lobby"
                    ? "Ritorno in Lobby…"
                    : "Termina e torna in Lobby"}
                </Button>
              )}
              <Button
                type="button"
                disabled={exitBusy !== null}
                onClick={handleLeaveGame}
                className="w-full h-10 rounded-xl bg-[#E53935] text-white hover:bg-[#E53935]/90 font-semibold"
              >
                <LogOut className="size-4 mr-2" />
                {exitBusy === "leave" ? "Uscita…" : "Esci dalla stanza"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={exitBusy !== null}
                onClick={() => setExitOpen(false)}
                className="w-full h-10 rounded-xl bg-[#17212B] border-[#242F3D] text-[#F5F5F5] hover:bg-[#242F3D]"
              >
                Annulla
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
