"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, Check, Crown, Send, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { getAvatarStyle, getInitials } from "@/lib/avatar";
import { sendInvite, updatePlayerClue } from "@/lib/gameLogic";
import type { PlayerDoc, TeamDoc } from "@/types/game";
import { cn } from "@/lib/utils";

const MAX_CLUE_LENGTH = 80;

interface ClueBoardViewProps {
  roomCode: string;
  currentPlayer: PlayerDoc;
  players: PlayerDoc[];
  teams: TeamDoc[];
  onInputFocusChange?: (focused: boolean) => void;
}

export function ClueBoardView({
  roomCode,
  currentPlayer,
  players,
  teams,
  onInputFocusChange,
}: ClueBoardViewProps) {
  const [clueInput, setClueInput] = useState(currentPlayer.clue ?? "");
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [invitingId, setInvitingId] = useState<string | null>(null);

  const hasPublishedClue = Boolean(currentPlayer.clue?.trim());

  useEffect(() => {
    if (!currentPlayer.clue) {
      setClueInput("");
    }
  }, [currentPlayer.clue]);

  const myTeam = useMemo(() => {
    if (currentPlayer.currentTeamId) {
      return teams.find((t) => t.id === currentPlayer.currentTeamId) ?? null;
    }
    return teams.find((t) => t.memberIds.includes(currentPlayer.id)) ?? null;
  }, [currentPlayer.currentTeamId, currentPlayer.id, teams]);

  const isCaptain =
    currentPlayer.isCaptain && myTeam?.captainId === currentPlayer.id;
  const isMyTeamFull = myTeam
    ? myTeam.memberIds.length >= myTeam.targetSize
    : false;

  const showSearch = players.length > 8;

  const orderedPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? players.filter((p) => p.nickname.toLowerCase().includes(q))
      : players;

    return [...filtered].sort((a, b) => {
      if (a.id === currentPlayer.id) return -1;
      if (b.id === currentPlayer.id) return 1;
      return 0;
    });
  }, [players, searchQuery, currentPlayer.id]);

  const publishedCount = useMemo(
    () => players.filter((p) => Boolean(p.clue?.trim())).length,
    [players]
  );

  const handleSubmitClue = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = clueInput.trim().slice(0, MAX_CLUE_LENGTH);
    if (!trimmed) {
      toast.error("Scrivi un indizio prima di pubblicarlo.");
      return;
    }
    setSaving(true);
    try {
      await updatePlayerClue(roomCode, currentPlayer.id, trimmed);
      setClueInput(trimmed);
      toast.success(hasPublishedClue ? "Indizio aggiornato!" : "Indizio pubblicato!");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Errore nel salvataggio dell'indizio."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickInvite = async (target: PlayerDoc) => {
    if (!myTeam) return;
    setInvitingId(target.id);
    try {
      await sendInvite(roomCode, target.id, myTeam);
      toast.success(`Invito inviato a ${target.nickname}!`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossibile inviare l'invito."
      );
    } finally {
      setInvitingId(null);
    }
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      {/* Barra fissa stile "Messaggio Fissato" Telegram */}
      <div className="shrink-0 border-b border-[#242F3D] bg-[#17212B] p-3 flex flex-col gap-2">
        <form onSubmit={handleSubmitClue} className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <Input
              value={clueInput}
              onChange={(e) =>
                setClueInput(e.target.value.slice(0, MAX_CLUE_LENGTH))
              }
              onFocus={() => onInputFocusChange?.(true)}
              onBlur={() => onInputFocusChange?.(false)}
              placeholder="Il tuo indizio (max 80 caratteri)…"
              maxLength={MAX_CLUE_LENGTH}
              className="flex-1 h-10 rounded-full bg-[#0E1621] border-[#242F3D] px-4 text-base text-[#F5F5F5] placeholder:text-[#7F91A4] focus-visible:ring-[#2AABEE]"
            />
            <Button
              type="submit"
              disabled={!clueInput.trim() || saving}
              onMouseDown={(e) => e.preventDefault()}
              className="h-10 shrink-0 rounded-full bg-[#2AABEE] text-white hover:bg-[#229ED9] font-semibold px-3.5 disabled:opacity-45"
            >
              <Send className="size-3.5 mr-1.5" />
              {hasPublishedClue ? "Aggiorna" : "Pubblica"}
            </Button>
          </div>
          <div className="flex items-center justify-between px-1 text-[11px] text-[#7F91A4] tabular-nums">
            <span>
              Indizi pubblicati:{" "}
              <strong className="text-[#F5F5F5]">
                {publishedCount}/{players.length}
              </strong>
            </span>
            <span
              className={cn(
                "font-mono",
                clueInput.length >= MAX_CLUE_LENGTH && "text-[#F5B041] font-semibold"
              )}
            >
              {clueInput.length}/{MAX_CLUE_LENGTH}
            </span>
          </div>
        </form>

        {showSearch && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#7F91A4]" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => onInputFocusChange?.(true)}
              onBlur={() => onInputFocusChange?.(false)}
              placeholder="Cerca giocatore per nome…"
              className="h-10 rounded-full bg-[#0E1621] border-[#242F3D] pl-9 pr-9 text-base text-[#F5F5F5] placeholder:text-[#7F91A4] focus-visible:ring-[#2AABEE]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Cancella ricerca"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7F91A4] hover:text-[#F5F5F5]"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bacheca scorrevole */}
      <ScrollArea className="chat-wallpaper flex-1 min-h-0 overscroll-contain">
        <div className="mx-auto w-full max-w-2xl p-3 pb-6">
          {orderedPlayers.length === 0 ? (
            <div className="mx-auto mt-6 max-w-xs rounded-full bg-[#182533]/80 px-4 py-2 text-center text-xs text-[#7F91A4]">
              Nessun giocatore trovato con &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {orderedPlayers.map((p) => {
                const isMe = p.id === currentPlayer.id;
                const clueText = p.clue?.trim() ?? "";
                const inMyTeam = myTeam ? myTeam.memberIds.includes(p.id) : false;
                const alreadyInvitedByMe =
                  Boolean(myTeam) && p.pendingInvite?.teamId === myTeam?.id;
                const canInvite =
                  isCaptain && !isMe && !p.isCaptain && !inMyTeam;

                return (
                  <div
                    key={p.id}
                    className={cn(
                      "rounded-xl border p-3 flex flex-col gap-2 transition-colors",
                      isMe
                        ? "bg-[#2B5278]/35 border-[#2AABEE]/70"
                        : "bg-[#17212B] border-[#242F3D]"
                    )}
                  >
                    {/* Intestazione card */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="size-9 shrink-0">
                          <AvatarFallback
                            style={getAvatarStyle(p.id)}
                            className="text-xs font-bold"
                          >
                            {getInitials(p.nickname)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-[#F5F5F5] leading-tight">
                            {p.nickname}
                            {isMe && (
                              <span className="ml-1 text-[11px] font-normal text-[#2AABEE]">
                                (tu)
                              </span>
                            )}
                          </p>
                          {p.isCaptain && (
                            <p className="flex items-center gap-0.5 text-[11px] font-semibold text-[#F5B041]">
                              <Crown className="size-3" /> Capo
                            </p>
                          )}
                        </div>
                      </div>

                      {canInvite && (
                        <button
                          type="button"
                          disabled={
                            isMyTeamFull ||
                            alreadyInvitedByMe ||
                            invitingId === p.id
                          }
                          onClick={() => handleQuickInvite(p)}
                          className={cn(
                            "rounded-full px-2.5 py-1 text-xs font-semibold shrink-0 transition-colors disabled:opacity-45",
                            alreadyInvitedByMe
                              ? "bg-[#1E2C3A] text-[#7F91A4] border border-[#242F3D]"
                              : "bg-[#2AABEE]/15 text-[#2AABEE] hover:bg-[#2AABEE]/25"
                          )}
                        >
                          {alreadyInvitedByMe ? (
                            <span className="inline-flex items-center gap-1">
                              <Check className="size-3" /> Invitato
                            </span>
                          ) : (
                            "+ Invita"
                          )}
                        </button>
                      )}

                      {isCaptain && !isMe && inMyTeam && (
                        <Badge className="bg-[#4DCD5E]/15 text-[#4DCD5E] border-[#4DCD5E]/30 text-[10px] shrink-0">
                          In squadra
                        </Badge>
                      )}
                    </div>

                    {/* Corpo indizio */}
                    <p
                      className={cn(
                        "leading-[1.35] break-words",
                        clueText
                          ? "text-[15px] text-[#F5F5F5]"
                          : "text-[13px] text-[#7F91A4] italic"
                      )}
                    >
                      {clueText || "Nessun indizio ancora..."}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
