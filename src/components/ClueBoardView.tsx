"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, UserPlus, Check, Crown, Send, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { getAvatarColor, getInitials } from "@/lib/avatar";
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

  // Sincronizza l'input quando l'indizio viene resettato (es. nuova partita)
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

    // La propria card sempre per prima per trovarsi subito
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
      {/* Barra fissa in alto: proprio indizio + filtro ricerca */}
      <div className="shrink-0 border-b border-[#2a3942] bg-[#111b21] px-3 py-2.5 flex flex-col gap-2">
        <form onSubmit={handleSubmitClue} className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <Input
              value={clueInput}
              onChange={(e) =>
                setClueInput(e.target.value.slice(0, MAX_CLUE_LENGTH))
              }
              onFocus={() => onInputFocusChange?.(true)}
              onBlur={() => onInputFocusChange?.(false)}
              placeholder="Scrivi il tuo indizio (senza dire la parola)…"
              maxLength={MAX_CLUE_LENGTH}
              className="flex-1 h-11 rounded-xl bg-[#202c33] border-[#2a3942] text-base text-[#e9edef] placeholder:text-[#8696a0] focus-visible:ring-[#00a884]"
            />
            <Button
              type="submit"
              disabled={!clueInput.trim() || saving}
              onMouseDown={(e) => e.preventDefault()}
              className="h-11 shrink-0 rounded-xl bg-[#00a884] text-[#0b141a] hover:bg-[#00c49a] font-bold px-3.5 disabled:opacity-45"
            >
              <Send className="size-4 mr-1.5" />
              {hasPublishedClue ? "Aggiorna" : "Pubblica"}
            </Button>
          </div>
          <div className="flex items-center justify-between px-0.5 text-[11px] text-[#8696a0]">
            <span>
              Indizi pubblicati:{" "}
              <strong className="text-[#e9edef]">
                {publishedCount}/{players.length}
              </strong>
            </span>
            <span
              className={cn(
                "font-mono",
                clueInput.length >= MAX_CLUE_LENGTH && "text-amber-400 font-semibold"
              )}
            >
              {clueInput.length}/{MAX_CLUE_LENGTH}
            </span>
          </div>
        </form>

        {showSearch && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#8696a0]" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => onInputFocusChange?.(true)}
              onBlur={() => onInputFocusChange?.(false)}
              placeholder="Cerca giocatore per nome…"
              className="h-10 rounded-xl bg-[#202c33] border-[#2a3942] pl-9 pr-9 text-base text-[#e9edef] placeholder:text-[#8696a0] focus-visible:ring-[#00a884]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Cancella ricerca"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8696a0] hover:text-[#e9edef]"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bacheca scorrevole */}
      <ScrollArea className="chat-wallpaper flex-1 min-h-0">
        <div className="mx-auto w-full max-w-2xl p-3 pb-6">
          {orderedPlayers.length === 0 ? (
            <div className="mx-auto mt-6 max-w-xs rounded-xl bg-[#182229] px-4 py-3 text-center text-xs text-[#8696a0]">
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
                  <Card
                    key={p.id}
                    className={cn(
                      "py-3 gap-2 border transition-colors",
                      isMe
                        ? "bg-[#005c4b]/30 border-[#00a884]/70"
                        : "bg-[#111b21]/95 border-[#2a3942]"
                    )}
                  >
                    <CardContent className="px-3 flex flex-col gap-2">
                      {/* Intestazione card */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar className="size-8 shrink-0">
                            <AvatarFallback
                              className={cn(
                                "text-xs font-bold",
                                getAvatarColor(p.id)
                              )}
                            >
                              {getInitials(p.nickname)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#e9edef] leading-tight">
                              {p.nickname}
                              {isMe && (
                                <span className="ml-1 text-[11px] font-normal text-[#00a884]">
                                  (tu)
                                </span>
                              )}
                            </p>
                            {p.isCaptain && (
                              <p className="flex items-center gap-0.5 text-[10px] font-semibold text-amber-400">
                                <Crown className="size-2.5" /> Capo
                              </p>
                            )}
                          </div>
                        </div>

                        {canInvite && (
                          <Button
                            type="button"
                            size="sm"
                            disabled={
                              isMyTeamFull ||
                              alreadyInvitedByMe ||
                              invitingId === p.id
                            }
                            onClick={() => handleQuickInvite(p)}
                            className={cn(
                              "h-7 rounded-lg px-2.5 text-xs font-semibold shrink-0",
                              alreadyInvitedByMe
                                ? "bg-[#202c33] text-[#8696a0] border border-[#2a3942]"
                                : "bg-[#00a884] text-[#0b141a] hover:bg-[#00c49a]"
                            )}
                          >
                            {alreadyInvitedByMe ? (
                              <>
                                <Check className="size-3 mr-1" />
                                Invitato
                              </>
                            ) : (
                              <>
                                <UserPlus className="size-3 mr-1" />
                                + Invita
                              </>
                            )}
                          </Button>
                        )}

                        {isCaptain && !isMe && inMyTeam && (
                          <Badge className="bg-[#00a884]/15 text-[#00a884] border-[#00a884]/30 text-[10px] shrink-0">
                            In squadra
                          </Badge>
                        )}
                      </div>

                      {/* Corpo indizio */}
                      <div
                        className={cn(
                          "rounded-lg px-2.5 py-2 text-sm leading-snug break-words",
                          clueText
                            ? "bg-[#202c33] text-[#e9edef] font-medium"
                            : "bg-[#182229] text-[#8696a0] italic text-xs"
                        )}
                      >
                        {clueText || "Nessun indizio ancora..."}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
