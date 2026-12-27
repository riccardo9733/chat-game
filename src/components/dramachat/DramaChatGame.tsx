"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  collection,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import {
  Clock,
  FileSearch,
  FileText,
  Gavel,
  Lightbulb,
  LogOut,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import { formatCountdown } from "@/lib/avatar";
import { leaveRoom } from "@/lib/gameLogic";
import {
  handleDramaTimeUp,
  requestDramaHint,
  resetDramaRoomToLobby,
  sendDramaMessage,
  shareUnlockedClue,
  submitDramaSolution,
} from "@/lib/dramaChatLogic";
import {
  DRAMA_CONSTANTS,
  type DramaMessageDoc,
} from "@/types/dramaChat";
import type { PlayerDoc, RoomDoc } from "@/types/game";
import { DramaChatView } from "@/components/dramachat/DramaChatView";
import { MyCluesView } from "@/components/dramachat/MyCluesView";
import { CaseRecapModal } from "@/components/dramachat/CaseRecapModal";
import { cn } from "@/lib/utils";

interface DramaChatGameProps {
  roomCode: string;
  room: RoomDoc;
  currentPlayer: PlayerDoc;
}

type ActiveTab = "chat" | "clues";

export function DramaChatGame({
  roomCode,
  room,
  currentPlayer,
}: DramaChatGameProps) {
  const router = useRouter();
  const [messages, setMessages] = useState<DramaMessageDoc[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTab>("chat");
  const [sending, setSending] = useState(false);
  const [remainingMs, setRemainingMs] = useState(0);
  const [hintBusy, setHintBusy] = useState(false);
  const [hintCooldownSec, setHintCooldownSec] = useState(0);
  const [solveOpen, setSolveOpen] = useState(false);
  const [recapOpen, setRecapOpen] = useState(false);
  const [theoryDraft, setTheoryDraft] = useState("");
  const [solveBusy, setSolveBusy] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [exitBusy, setExitBusy] = useState<"leave" | "lobby" | null>(null);
  const [viewportStyle, setViewportStyle] = useState<
    React.CSSProperties | undefined
  >(undefined);

  const timeoutTriggeredRef = useRef(false);
  const prevUnlockedIdsRef = useRef<Set<string> | null>(null);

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
    };
    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [drama?.endsAt, drama?.lastHintAt, room.status, roomCode]);

  // Toast when a clue owned by me transitions to UNLOCKED
  useEffect(() => {
    if (!drama) return;
    const myUnlocked = new Set(
      Object.values(drama.clues)
        .filter(
          (c) => c.ownerId === currentPlayer.id && c.status === "UNLOCKED"
        )
        .map((c) => c.id)
    );
    if (prevUnlockedIdsRef.current !== null) {
      for (const id of myUnlocked) {
        if (!prevUnlockedIdsRef.current.has(id)) {
          toast.success(
            "🔓 Hai sbloccato un indizio! Vai su 'I Miei Indizi' per inoltrarlo."
          );
          break;
        }
      }
    }
    prevUnlockedIdsRef.current = myUnlocked;
  }, [drama, currentPlayer.id]);

  if (!drama) return null;

  const allClues = Object.values(drama.clues);
  const revealedCount = allClues.filter((c) => c.status !== "LOCKED").length;
  const totalClues = allClues.length;
  const unlockedCountForMe = allClues.filter(
    (c) => c.ownerId === currentPlayer.id && c.status === "UNLOCKED"
  ).length;
  const lowTime = remainingMs < 60_000;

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
      setActiveTab("chat");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossibile inoltrare la prova."
      );
    }
  };

  const handleRequestHint = async () => {
    if (hintBusy) return;
    setHintBusy(true);
    try {
      await requestDramaHint(roomCode);
      toast.success("Dritta pubblicata in chat!");
      setActiveTab("chat");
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
        setActiveTab("chat");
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

  return (
    <div
      style={viewportStyle}
      className="fixed inset-x-0 top-0 h-[100dvh] flex flex-col bg-[#0E1621] text-[#F5F5F5] overflow-hidden"
    >
      {/* Header fisso h-14 */}
      <header className="shrink-0 h-14 bg-[#17212B] border-b border-[#242F3D] px-2 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={() => setExitOpen(true)}
            aria-label="Esci dalla partita"
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-[#7F91A4] hover:bg-[#1E2C3A] hover:text-[#F5F5F5]"
          >
            <LogOut className="size-4" />
          </button>
          <div className="flex items-center gap-1">
            <Clock
              className={cn(
                "size-3.5 shrink-0",
                lowTime ? "text-[#E53935] animate-pulse" : "text-[#7F91A4]"
              )}
            />
            <span
              className={cn(
                "font-mono text-sm font-bold tabular-nums",
                lowTime ? "text-[#E53935] animate-pulse" : "text-[#F5F5F5]"
              )}
            >
              {formatCountdown(remainingMs)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setRecapOpen(true)}
            className="h-8 px-2 rounded-lg bg-[#1E2C3A] border-[#242F3D] text-[#F5F5F5] hover:bg-[#242F3D] text-[11px] font-semibold gap-1"
            title="Apri riepilogo del caso e cast"
          >
            <FileText className="size-3.5 text-[#2AABEE]" />
            Caso
          </Button>
          <Badge className="bg-[#1E2C3A] text-[#F5B041] border-[#F5B041]/30 text-[10px] px-1.5 py-0.5 tabular-nums gap-1">
            <ShieldAlert className="size-3" />
            {drama.attemptsLeft}/{DRAMA_CONSTANTS.MAX_ATTEMPTS}
          </Badge>
          <Badge className="bg-[#1E2C3A] text-[#4DCD5E] border-[#4DCD5E]/30 text-[10px] px-1.5 py-0.5 tabular-nums">
            {revealedCount}/{totalClues}
          </Badge>
        </div>

        {isHost && (
          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={
                drama.hintsLeft <= 0 || hintCooldownSec > 0 || hintBusy
              }
              onClick={handleRequestHint}
              className="h-8 px-2 rounded-lg bg-[#1E2C3A] border-[#242F3D] text-[#F5B041] hover:bg-[#242F3D] text-[11px] font-semibold gap-1 disabled:opacity-45"
              title="Pubblica una dritta anti-stallo"
            >
              <Lightbulb className="size-3.5" />
              {hintCooldownSec > 0
                ? `${hintCooldownSec}s`
                : `Dritta (${drama.hintsLeft})`}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setSolveOpen(true)}
              className="h-8 px-2.5 rounded-lg bg-[#2AABEE] text-white hover:bg-[#229ED9] text-[11px] font-semibold gap-1"
            >
              <Gavel className="size-3.5" />
              Chiudi
            </Button>
          </div>
        )}
      </header>

      {/* Body Tab */}
      {activeTab === "chat" ? (
        <DramaChatView
          messages={messages}
          currentPlayerId={currentPlayer.id}
          unlockedCountForMe={unlockedCountForMe}
          sending={sending}
          onSendMessage={handleSend}
          onOpenMyClues={() => setActiveTab("clues")}
        />
      ) : (
        <MyCluesView
          drama={drama}
          messages={messages}
          currentPlayerId={currentPlayer.id}
          onShareClue={handleShareClue}
        />
      )}

      {/* Bottom Tab Bar */}
      <nav className="shrink-0 grid grid-cols-2 bg-[#17212B] border-t border-[#242F3D] h-12">
        <button
          type="button"
          onClick={() => setActiveTab("chat")}
          className={cn(
            "flex items-center justify-center gap-2 text-xs font-semibold transition-colors",
            activeTab === "chat"
              ? "text-[#2AABEE] bg-[#1E2C3A]/60"
              : "text-[#7F91A4] hover:text-[#F5F5F5]"
          )}
        >
          <MessageSquare className="size-4" />
          Chat Indagine
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("clues")}
          className={cn(
            "relative flex items-center justify-center gap-2 text-xs font-semibold transition-colors",
            activeTab === "clues"
              ? "text-[#2AABEE] bg-[#1E2C3A]/60"
              : "text-[#7F91A4] hover:text-[#F5F5F5]"
          )}
        >
          <FileSearch className="size-4" />
          I Miei Indizi
          {unlockedCountForMe > 0 && (
            <span className="inline-flex size-4 items-center justify-center rounded-full bg-[#4DCD5E] text-[10px] font-bold text-[#0E1621]">
              {unlockedCountForMe}
            </span>
          )}
        </button>
      </nav>

      {/* Modale Recap del Caso e Cast */}
      {recapOpen && (
        <CaseRecapModal
          open={recapOpen}
          onOpenChange={setRecapOpen}
          drama={drama}
          messages={messages}
          currentPlayerId={currentPlayer.id}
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
