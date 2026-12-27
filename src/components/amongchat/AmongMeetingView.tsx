"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Ghost,
  Send,
  ShieldAlert,
  SkipForward,
  Users,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { formatCountdown, getAvatarStyle, getInitials } from "@/lib/avatar";
import {
  advanceMeetingToVote,
  castVote,
  finishMeetingResult,
  resolveMeeting,
  sendAmongMessage,
} from "@/lib/amongChatLogic";
import type { AmongMessageDoc, AmongState } from "@/types/amongChat";
import type { PlayerDoc } from "@/types/game";
import { cn } from "@/lib/utils";

interface AmongMeetingViewProps {
  roomCode: string;
  among: AmongState;
  revealRoleOnEject: boolean;
  players: PlayerDoc[];
  currentPlayer: PlayerDoc;
  messages: AmongMessageDoc[];
}

export function AmongMeetingView({
  roomCode,
  among,
  revealRoleOnEject,
  players,
  currentPlayer,
  messages,
}: AmongMeetingViewProps) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [voting, setVoting] = useState(false);
  const [remainingMs, setRemainingMs] = useState(0);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const phaseTriggeredRef = useRef<string>("");

  const meeting = among.meeting;
  const isAlive = Boolean(currentPlayer.among?.isAlive);
  const myVote = currentPlayer.among?.voteTarget ?? null;

  const alivePlayers = players.filter((p) => p.among?.isAlive);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    if (!meeting) return;
    const targetMs =
      among.phase === "MEETING_DISCUSS"
        ? meeting.discussEndsAt.toMillis()
        : among.phase === "MEETING_VOTE"
          ? meeting.voteEndsAt.toMillis()
          : (meeting.resultEndsAt?.toMillis() ?? Date.now());

    const tick = () => {
      const left = Math.max(0, targetMs - Date.now());
      setRemainingMs(left);
      if (left === 0) {
        const key = `${among.meetingRound}_${among.phase}`;
        if (phaseTriggeredRef.current === key) return;
        phaseTriggeredRef.current = key;
        if (among.phase === "MEETING_DISCUSS") {
          advanceMeetingToVote(roomCode).catch(() => {
            phaseTriggeredRef.current = "";
          });
        } else if (among.phase === "MEETING_VOTE") {
          resolveMeeting(roomCode).catch(() => {
            phaseTriggeredRef.current = "";
          });
        } else if (among.phase === "MEETING_RESULT") {
          finishMeetingResult(roomCode).catch(() => {
            phaseTriggeredRef.current = "";
          });
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 400);
    return () => window.clearInterval(id);
  }, [among.phase, among.meetingRound, meeting, roomCode]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || !isAlive || sending) return;
    setSending(true);
    try {
      setDraft("");
      await sendAmongMessage(roomCode, {
        channelId: "emergenza",
        meetingRound: among.meetingRound,
        senderId: currentPlayer.id,
        senderName: currentPlayer.nickname,
        text: clean,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore invio messaggio.");
    } finally {
      setSending(false);
    }
  };

  const handleVote = async (targetId: string) => {
    if (!isAlive || myVote || voting || among.phase !== "MEETING_VOTE") return;
    setVoting(true);
    try {
      await castVote(roomCode, currentPlayer.id, targetId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore nel voto.");
    } finally {
      setVoting(false);
    }
  };

  const phaseLabel =
    among.phase === "MEETING_DISCUSS"
      ? "DISCUSSIONE"
      : among.phase === "MEETING_VOTE"
        ? "VOTAZIONE"
        : "RISULTATO";

  const breakdown = meeting?.votesBreakdown ?? {};
  const playerNameMap = new Map(players.map((p) => [p.id, p.nickname]));

  return (
    <div className="flex flex-1 min-h-0 flex-col bg-[#0E1621]">
      {/* Banner Riunione */}
      <div className="shrink-0 border-b border-[#E53935]/40 bg-[#2A1519] px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="size-4 shrink-0 text-[#E53935]" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#FFCDD2] truncate">
                #emergenza · {phaseLabel}
              </p>
              <p className="text-[11px] text-[#EF9A9A] truncate">
                {meeting?.type === "report"
                  ? `${meeting.calledByName} ha segnalato ${meeting.victimName ?? "un corpo"}`
                  : `${meeting?.calledByName ?? "Qualcuno"} ha convocato la riunione`}
              </p>
            </div>
          </div>
          <Badge className="bg-[#E53935]/20 text-[#FFCDD2] border-[#E53935]/40 font-mono text-xs tabular-nums shrink-0 gap-1">
            <Clock className="size-3" />
            {formatCountdown(remainingMs)}
          </Badge>
        </div>
      </div>

      {/* Contenuto */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-3 overscroll-contain">
        {/* RESULT VIEW */}
        {among.phase === "MEETING_RESULT" && meeting && (
          <div className="rounded-2xl border border-[#242F3D] bg-[#17212B] p-4 space-y-3">
            <div className="text-center">
              {meeting.ejectedId ? (
                <>
                  <p className="text-lg font-bold text-[#F5F5F5]">
                    {meeting.ejectedName} è stato espulso!
                  </p>
                  {revealRoleOnEject ? (
                    <p
                      className={cn(
                        "mt-1 text-sm font-semibold",
                        meeting.ejectedRole === "impostor"
                          ? "text-[#4DCD5E]"
                          : "text-[#F5B041]"
                      )}
                    >
                      Era un{" "}
                      {meeting.ejectedRole === "impostor"
                        ? "IMPOSTORE"
                        : "INNOCENTE"}
                      .
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-[#7F91A4]">
                      Il suo ruolo resta segreto.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="text-lg font-bold text-[#F5F5F5]">
                    Nessuno è stato espulso
                  </p>
                  <p className="mt-1 text-xs text-[#7F91A4]">
                    {meeting.isTie
                      ? "Pareggio nei voti."
                      : "Maggioranza per Salta Voto."}
                  </p>
                </>
              )}
            </div>

            <div className="space-y-2 border-t border-[#242F3D] pt-3">
              <p className="text-[11px] uppercase tracking-wider text-[#7F91A4] font-semibold">
                Dettaglio voti
              </p>
              {Object.entries(breakdown).map(([targetId, voters]) => (
                <div
                  key={targetId}
                  className="rounded-xl bg-[#0E1621] border border-[#242F3D] px-3 py-2"
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-[#F5F5F5]">
                      {targetId === "SKIP"
                        ? "⏭️ Salta Voto"
                        : (playerNameMap.get(targetId) ?? "Giocatore")}
                    </span>
                    <span className="text-[#2AABEE] tabular-nums">
                      {voters.length}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#7F91A4]">
                    {voters.map((v) => v.voterName).join(", ")}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* VOTE PANEL */}
        {among.phase === "MEETING_VOTE" && (
          <div className="rounded-2xl border border-[#242F3D] bg-[#17212B] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F5F5F5] flex items-center gap-1.5">
                <Users className="size-3.5 text-[#2AABEE]" />
                {isAlive
                  ? myVote
                    ? "Voto registrato! Attendi gli altri…"
                    : "Vota chi espellere"
                  : "Solo i vivi possono votare"}
              </span>
              <span className="text-[11px] text-[#7F91A4] tabular-nums">
                {alivePlayers.filter((p) => p.among?.voteTarget).length}/
                {alivePlayers.length}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {alivePlayers.map((p) => {
                const hasVoted = Boolean(p.among?.voteTarget);
                const isSelected = myVote === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!isAlive || Boolean(myVote) || voting}
                    onClick={() => handleVote(p.id)}
                    className={cn(
                      "flex items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors",
                      isSelected
                        ? "border-[#2AABEE] bg-[#2AABEE]/20"
                        : "border-[#242F3D] bg-[#1E2C3A] hover:border-[#2AABEE]/50",
                      (!isAlive || myVote) && "cursor-default"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar className="size-8 shrink-0">
                        <AvatarFallback
                          style={getAvatarStyle(p.id)}
                          className="text-[11px] font-bold"
                        >
                          {getInitials(p.nickname)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="truncate text-sm font-medium text-[#F5F5F5]">
                        {p.nickname}
                        {p.id === currentPlayer.id && (
                          <span className="ml-1 text-xs text-[#2AABEE]">(tu)</span>
                        )}
                      </span>
                    </div>
                    {hasVoted && (
                      <Badge className="bg-[#4DCD5E]/15 text-[#4DCD5E] border-[#4DCD5E]/30 text-[10px] gap-1 shrink-0">
                        <CheckCircle2 className="size-3" />
                        Ha votato
                      </Badge>
                    )}
                  </button>
                );
              })}

              <button
                type="button"
                disabled={!isAlive || Boolean(myVote) || voting}
                onClick={() => handleVote("SKIP")}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors",
                  myVote === "SKIP"
                    ? "border-[#F5B041] bg-[#F5B041]/20 text-[#FDE68A]"
                    : "border-[#242F3D] bg-[#0E1621] text-[#7F91A4] hover:text-[#F5F5F5]"
                )}
              >
                <SkipForward className="size-4" />
                Salta Voto
              </button>
            </div>
          </div>
        )}

        {/* Chat #emergenza */}
        <div className="space-y-1.5 pb-2">
          {messages.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#7F91A4]">
              Discutete in #emergenza per scoprire chi mente!
            </p>
          ) : (
            messages.map((m) => {
              if (m.isSystem) {
                return (
                  <div key={m.id} className="flex justify-center py-0.5">
                    <span className="rounded-full bg-[#1E2C3A] px-3 py-1 text-[11px] text-[#B0BEC5] text-center">
                      {m.text}
                    </span>
                  </div>
                );
              }
              const mine = m.senderId === currentPlayer.id;
              return (
                <div
                  key={m.id}
                  className={cn("flex", mine ? "justify-end" : "justify-start")}
                >
                  <div
                    className={cn(
                      "max-w-[82%] rounded-2xl px-3 py-2 text-sm",
                      mine
                        ? "bg-[#2B5278] text-[#F5F5F5]"
                        : "bg-[#182533] text-[#F5F5F5]"
                    )}
                  >
                    {!mine && (
                      <p className="text-[11px] font-semibold text-[#2AABEE] mb-0.5">
                        {m.senderName}
                      </p>
                    )}
                    <p className="break-words leading-snug">{m.text}</p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Input chat #emergenza */}
      <div className="shrink-0 border-t border-[#242F3D] bg-[#17212B] p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        {isAlive ? (
          <form onSubmit={handleSend} className="flex items-center gap-2">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Scrivi in #emergenza…"
              maxLength={240}
              className="h-11 rounded-full bg-[#0E1621] border-[#242F3D] text-base text-[#F5F5F5] placeholder:text-[#7F91A4] px-4 focus-visible:ring-[#2AABEE]"
            />
            <Button
              type="submit"
              size="icon"
              disabled={!draft.trim() || sending}
              className="size-11 shrink-0 rounded-full bg-[#2AABEE] text-white hover:bg-[#229ED9]"
              aria-label="Invia messaggio"
            >
              <Send className="size-4" />
            </Button>
          </form>
        ) : (
          <div className="flex items-center justify-center gap-2 py-1.5 text-xs text-[#7F91A4]">
            <Ghost className="size-4" />
            Sei un Fantasma: puoi leggere ma non scrivere in #emergenza.
          </div>
        )}
      </div>
    </div>
  );
}
