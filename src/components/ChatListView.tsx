"use client";

import { useState } from "react";
import {
  MessageCircle,
  ClipboardList,
  Shield,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Gavel,
  ChevronRight,
  Crown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { verifyTeams } from "@/lib/gameLogic";
import type { MessageDoc, PlayerDoc, RoomDoc, TeamDoc } from "@/types/game";
import { cn } from "@/lib/utils";

interface ChatListViewProps {
  roomCode: string;
  room: RoomDoc;
  currentPlayer: PlayerDoc;
  players: PlayerDoc[];
  teams: TeamDoc[];
  isLiveMode: boolean;
  generalMessages: MessageDoc[];
  teamMessages: MessageDoc[];
  myTeam: TeamDoc | null;
  generalUnread: number;
  teamUnread: number;
  onOpenGeneral: () => void;
  onOpenTeamChat: () => void;
  onOpenTeamInfo: () => void;
}

function formatShortTime(ts: MessageDoc["createdAt"]): string {
  if (!ts) return "";
  try {
    return ts
      .toDate()
      .toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export function ChatListView({
  roomCode,
  room,
  currentPlayer,
  players,
  teams,
  isLiveMode,
  generalMessages,
  teamMessages,
  myTeam,
  generalUnread,
  teamUnread,
  onOpenGeneral,
  onOpenTeamChat,
  onOpenTeamInfo,
}: ChatListViewProps) {
  const [verifying, setVerifying] = useState(false);

  const isHost = room.hostId === currentPlayer.id;
  const allTeamsFull =
    teams.length > 0 && teams.every((t) => t.memberIds.length === t.targetSize);

  const lastGeneralMsg = generalMessages[generalMessages.length - 1] ?? null;
  const myTeamMsgs = myTeam
    ? teamMessages.filter((m) => m.teamId === myTeam.id)
    : [];
  const lastTeamMsg = myTeamMsgs[myTeamMsgs.length - 1] ?? null;
  const publishedCluesCount = players.filter((p) => Boolean(p.clue?.trim())).length;
  const hasActiveVote = Boolean(myTeam?.activeKickVote);

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const errorCount = await verifyTeams(roomCode);
      if (errorCount === 0) {
        toast.success("Tutte le squadre sono corrette! Vittoria!");
      } else {
        toast.error(
          `Ci sono ${errorCount} giocatori nella squadra sbagliata! Correggete prima che scada il tempo.`
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore nella verifica.");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#0E1621]">
      {/* Lista chat stile Telegram */}
      <div className="divide-y divide-[#242F3D]/60 border-b border-[#242F3D]/60 bg-[#17212B]">
        {/* Riga 1: Chat Generale / Bacheca Indizi */}
        <button
          type="button"
          onClick={onOpenGeneral}
          className="w-full flex items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[#1E2C3A] active:bg-[#1E2C3A]"
        >
          <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#2AABEE] text-white">
            {isLiveMode ? (
              <ClipboardList className="size-6" />
            ) : (
              <MessageCircle className="size-6" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[15px] font-semibold text-[#F5F5F5]">
                {isLiveMode ? "Bacheca Indizi" : "Chat Generale"}
              </span>
              {!isLiveMode && lastGeneralMsg && (
                <span className="shrink-0 text-[11px] text-[#7F91A4] tabular-nums">
                  {formatShortTime(lastGeneralMsg.createdAt)}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-2">
              <p className="truncate text-[13px] text-[#7F91A4]">
                {isLiveMode ? (
                  <>
                    <span className="text-[#F5F5F5]/85 font-medium">
                      {publishedCluesCount}/{players.length}
                    </span>{" "}
                    indizi pubblicati · Tocca per aprire
                  </>
                ) : lastGeneralMsg ? (
                  <>
                    <span className="text-[#F5F5F5]/85 font-medium">
                      {lastGeneralMsg.senderId === currentPlayer.id
                        ? "Tu"
                        : lastGeneralMsg.senderName}
                      :
                    </span>{" "}
                    {lastGeneralMsg.text}
                  </>
                ) : (
                  "Scrivi un indizio per trovare i tuoi compagni…"
                )}
              </p>
              {!isLiveMode && generalUnread > 0 && (
                <span className="flex min-w-5 h-5 items-center justify-center rounded-full bg-[#2AABEE] px-1.5 text-[11px] font-bold text-white shrink-0 tabular-nums">
                  {generalUnread}
                </span>
              )}
            </div>
          </div>
        </button>

        {/* Riga 2: Chat Privata della Mia Squadra */}
        {myTeam ? (
          <button
            type="button"
            onClick={onOpenTeamChat}
            className="w-full flex items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[#1E2C3A] active:bg-[#1E2C3A]"
          >
            <div className="relative flex size-12 shrink-0 items-center justify-center rounded-full bg-[#2B5278] text-[#F5F5F5]">
              <Shield className="size-6 text-[#2AABEE]" />
              {currentPlayer.isCaptain && (
                <span className="absolute -bottom-0.5 -right-0.5 flex size-4.5 items-center justify-center rounded-full bg-[#F5B041] text-[#0E1621] ring-2 ring-[#17212B]">
                  <Crown className="size-2.5" />
                </span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[15px] font-semibold text-[#F5F5F5]">
                  {myTeam.name}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={cn(
                      "font-mono text-[11px] font-semibold tabular-nums",
                      myTeam.memberIds.length === myTeam.targetSize
                        ? "text-[#4DCD5E]"
                        : "text-[#7F91A4]"
                    )}
                  >
                    {myTeam.memberIds.length}/{myTeam.targetSize}
                  </span>
                  {lastTeamMsg && (
                    <span className="text-[11px] text-[#7F91A4] tabular-nums">
                      {formatShortTime(lastTeamMsg.createdAt)}
                    </span>
                  )}
                </div>
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-2">
                <p className="truncate text-[13px] text-[#7F91A4]">
                  {hasActiveVote ? (
                    <span className="inline-flex items-center gap-1 text-[#F5B041] font-medium">
                      <Gavel className="size-3.5 shrink-0" />
                      Votazione espulsione in corso!
                    </span>
                  ) : lastTeamMsg ? (
                    <>
                      <span className="text-[#F5F5F5]/85 font-medium">
                        {lastTeamMsg.senderId === currentPlayer.id
                          ? "Tu"
                          : lastTeamMsg.senderName}
                        :
                      </span>{" "}
                      {lastTeamMsg.text}
                    </>
                  ) : (
                    "Chat privata di squadra · Tocca per scrivere"
                  )}
                </p>
                {teamUnread > 0 && (
                  <span className="flex min-w-5 h-5 items-center justify-center rounded-full bg-[#2AABEE] px-1.5 text-[11px] font-bold text-white shrink-0 tabular-nums">
                    {teamUnread}
                  </span>
                )}
              </div>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenTeamInfo}
            className="w-full flex items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[#1E2C3A] active:bg-[#1E2C3A]"
          >
            <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#1E2C3A] text-[#7F91A4]">
              <Clock className="size-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[15px] font-semibold text-[#F5F5F5]">
                  La Mia Squadra
                </span>
                <ChevronRight className="size-4 text-[#7F91A4]" />
              </div>
              <p className="mt-0.5 truncate text-[13px] text-[#7F91A4]">
                In attesa di invito da un Capo squadra…
              </p>
            </div>
          </button>
        )}
      </div>

      {/* Solo alert errore verifica e bottone verifica finale quando tutte le squadre sono piene */}
      {(allTeamsFull || (room.lastErrorCount !== null && room.lastErrorCount > 0)) && (
        <div className="mx-auto flex w-full max-w-md flex-col gap-3 p-3.5">
          {room.lastErrorCount !== null && room.lastErrorCount > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#E53935]/40 bg-[#E53935]/10 p-3 text-sm text-[#F5F5F5]">
              <AlertTriangle className="size-5 shrink-0 text-[#E53935] mt-0.5" />
              <div>
                <p className="font-semibold text-[#E53935]">Verifica fallita</p>
                <p className="text-xs text-[#F5F5F5]/85">
                  Ci sono <strong>{room.lastErrorCount}</strong> giocatori nella
                  squadra sbagliata! Correggete prima che scada il tempo.
                </p>
              </div>
            </div>
          )}

          {allTeamsFull && (
            <div className="rounded-xl border border-[#4DCD5E]/50 bg-[#4DCD5E]/10 p-4 flex flex-col gap-2 items-center text-center">
              <CheckCircle2 className="size-6 text-[#4DCD5E]" />
              <p className="text-sm font-semibold text-[#F5F5F5]">
                Tutte le squadre sono al completo!
              </p>
              {isHost ? (
                <Button
                  type="button"
                  disabled={verifying}
                  onClick={handleVerify}
                  className="mt-1 w-full h-11 rounded-xl bg-[#4DCD5E] text-[#0E1621] hover:bg-[#4DCD5E]/90 font-bold"
                >
                  {verifying ? "Verifica in corso…" : "VERIFICA TUTTE LE SQUADRE"}
                </Button>
              ) : (
                <p className="text-xs text-[#7F91A4]">
                  In attesa che l&apos;Host avvii la verifica finale…
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
