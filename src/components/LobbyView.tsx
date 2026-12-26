"use client";

import { useState } from "react";
import {
  Copy,
  Check,
  Crown,
  Users,
  Play,
  Clock,
  Sparkles,
  Settings2,
  ClipboardList,
  MessageCircle,
  Skull,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { getAvatarColor, getInitials } from "@/lib/avatar";
import {
  getMaxImpostors,
  getRoomMode,
  getValidTeamCounts,
  startGame,
  updateRoomConfig,
} from "@/lib/gameLogic";
import type { Difficulty, GameMode, PlayerDoc, RoomDoc } from "@/types/game";
import { cn } from "@/lib/utils";

interface LobbyViewProps {
  roomCode: string;
  room: RoomDoc;
  players: PlayerDoc[];
  currentPlayerId: string;
}

const DIFFICULTY_OPTIONS: { value: Difficulty; label: string; desc: string }[] = [
  { value: "easy", label: "Facile", desc: "Parole ben distinte" },
  { value: "medium", label: "Media", desc: "Categorie vicine" },
  { value: "hard", label: "Difficile", desc: "Sinonimi sottili" },
];

const TIMER_OPTIONS: { value: number; label: string }[] = [
  { value: 300, label: "5 min" },
  { value: 420, label: "7 min" },
  { value: 600, label: "10 min" },
];

const MODE_OPTIONS: {
  value: GameMode;
  label: string;
  desc: string;
}[] = [
  {
    value: "live",
    label: "Dal Vivo (Bacheca)",
    desc: "1 indizio per giocatore + dibattito a voce",
  },
  {
    value: "chat",
    label: "Solo Chat",
    desc: "Chat generale stile WhatsApp",
  },
];

export function LobbyView({
  roomCode,
  room,
  players,
  currentPlayerId,
}: LobbyViewProps) {
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);

  const isHost = room.hostId === currentPlayerId;
  const currentMode = getRoomMode(room);
  const teamOptions = getValidTeamCounts(players.length);
  const selectedTeamCount = teamOptions.some((o) => o.teamCount === room.teamCount)
    ? room.teamCount
    : (teamOptions[0]?.teamCount ?? 2);
  const maxImpostors = getMaxImpostors(players.length, selectedTeamCount);
  const currentImpostors = Math.min(Math.max(0, room.impostorCount ?? 0), maxImpostors);
  const impostorLabel =
    currentImpostors === 0
      ? "Nessun Impostore"
      : currentImpostors === 1
        ? "1 Impostore"
        : `${currentImpostors} Impostori`;
  const canStart = players.length >= 4;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      toast.success("Codice stanza copiato!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Impossibile copiare automaticamente.");
    }
  };

  const handleConfigChange = async (
    updates: Partial<
      Pick<RoomDoc, "difficulty" | "teamCount" | "timerSeconds" | "mode" | "impostorCount">
    >
  ) => {
    try {
      await updateRoomConfig(roomCode, updates);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore nell'aggiornamento.");
    }
  };

  const handleStart = async () => {
    setStarting(true);
    try {
      await startGame(roomCode);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossibile avviare la partita.");
      setStarting(false);
    }
  };

  return (
    <div className="flex h-[100dvh] flex-col bg-[#0b141a] text-[#e9edef]">
      {/* Header */}
      <header className="shrink-0 bg-[#202c33] border-b border-[#2a3942] px-4 py-3 flex items-center justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-[#8696a0] font-medium">
            Incognito Chat · Lobby
          </p>
          <h1 className="text-lg font-bold leading-tight">Stanza d&apos;attesa</h1>
        </div>
        <Badge className="bg-[#00a884]/15 text-[#00a884] border-[#00a884]/30 gap-1">
          <Users className="size-3.5" />
          {players.length}
        </Badge>
      </header>

      {/* Main Content */}
      <ScrollArea className="flex-1 min-h-0">
        <div className="mx-auto flex w-full max-w-md flex-col gap-4 p-4 pb-8">
          {/* Codice Stanza */}
          <Card className="bg-[#111b21] border-[#2a3942] py-4">
            <CardContent className="flex flex-col items-center gap-2 px-4">
              <span className="text-xs uppercase tracking-widest text-[#8696a0]">
                Codice stanza
              </span>
              <div className="flex items-center gap-3">
                <span className="font-mono text-4xl font-extrabold tracking-[0.2em] text-[#00a884]">
                  {roomCode}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={handleCopy}
                  aria-label="Copia codice stanza"
                  className="bg-[#202c33] border-[#2a3942] text-[#e9edef] hover:bg-[#2a3942]"
                >
                  {copied ? (
                    <Check className="size-4 text-[#00a884]" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                </Button>
              </div>
              <p className="text-xs text-[#8696a0] text-center">
                Condividi questo codice con gli altri giocatori per farli entrare.
              </p>
            </CardContent>
          </Card>

          {/* Pannello Host */}
          {isHost ? (
            <Card className="bg-[#111b21] border-[#2a3942] py-4 gap-4">
              <CardHeader className="px-4 pb-0">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-[#e9edef]">
                  <Settings2 className="size-4 text-[#00a884]" />
                  Impostazioni partita (Host)
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 flex flex-col gap-4">
                {/* Modalità di gioco */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-[#8696a0]">
                    Modalità di gioco
                  </span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {MODE_OPTIONS.map((opt) => {
                      const active = currentMode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleConfigChange({ mode: opt.value })}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors",
                            active
                              ? "border-[#00a884] bg-[#00a884]/15 text-[#e9edef]"
                              : "border-[#2a3942] bg-[#202c33] text-[#8696a0] hover:text-[#e9edef]"
                          )}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            {opt.value === "live" ? (
                              <ClipboardList
                                className={cn(
                                  "size-4 shrink-0 mt-0.5",
                                  active ? "text-[#00a884]" : "text-[#8696a0]"
                                )}
                              />
                            ) : (
                              <MessageCircle
                                className={cn(
                                  "size-4 shrink-0 mt-0.5",
                                  active ? "text-[#00a884]" : "text-[#8696a0]"
                                )}
                              />
                            )}
                            <div className="min-w-0">
                              <div className="text-sm font-semibold leading-tight">
                                {opt.label}
                              </div>
                              <div className="text-[11px] text-[#8696a0] mt-0.5">
                                {opt.desc}
                              </div>
                            </div>
                          </div>
                          {active && (
                            <Check className="size-4 shrink-0 text-[#00a884]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Numero squadre */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-[#8696a0]">
                    Numero di squadre
                  </span>
                  {teamOptions.length === 0 ? (
                    <p className="rounded-lg bg-[#202c33] px-3 py-2 text-xs text-amber-400">
                      Servono almeno 4 giocatori per scegliere le squadre.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-1.5">
                      {teamOptions.map((option) => (
                        <button
                          key={option.teamCount}
                          type="button"
                          onClick={() => {
                            const nextMax = getMaxImpostors(
                              players.length,
                              option.teamCount
                            );
                            const nextImpostors = Math.min(
                              room.impostorCount ?? 0,
                              nextMax
                            );
                            handleConfigChange({
                              teamCount: option.teamCount,
                              impostorCount: nextImpostors,
                            });
                          }}
                          className={cn(
                            "flex items-center justify-between rounded-xl border px-3 py-2 text-left text-sm transition-colors",
                            selectedTeamCount === option.teamCount
                              ? "border-[#00a884] bg-[#00a884]/15 text-[#e9edef] font-semibold"
                              : "border-[#2a3942] bg-[#202c33] text-[#8696a0] hover:text-[#e9edef]"
                          )}
                        >
                          <span>{option.label}</span>
                          {selectedTeamCount === option.teamCount && (
                            <Check className="size-4 text-[#00a884]" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Numero di Impostori */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#8696a0] flex items-center gap-1">
                      <Skull className="size-3.5" /> Numero di Impostori
                    </span>
                    <span className="text-[11px] font-mono text-[#8696a0]">
                      max {maxImpostors}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from({ length: maxImpostors + 1 }, (_, n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => handleConfigChange({ impostorCount: n })}
                        className={cn(
                          "min-w-11 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors",
                          currentImpostors === n
                            ? n === 0
                              ? "border-[#00a884] bg-[#00a884]/15 text-[#e9edef]"
                              : "border-red-500/70 bg-red-500/20 text-red-200"
                            : "border-[#2a3942] bg-[#202c33] text-[#8696a0] hover:text-[#e9edef]"
                        )}
                      >
                        {n === 0 ? "0" : n}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#8696a0]">
                    {currentImpostors === 0
                      ? "Modalità 100% cooperativa: tutti hanno una parola."
                      : `${impostorLabel} senza parola che cercher${currentImpostors === 1 ? "à" : "anno"} di infiltrarsi nelle squadre.`}
                  </p>
                </div>

                {/* Difficoltà */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-[#8696a0] flex items-center gap-1">
                    <Sparkles className="size-3.5" /> Difficoltà parole
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {DIFFICULTY_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          handleConfigChange({ difficulty: opt.value })
                        }
                        className={cn(
                          "rounded-xl border px-2 py-2 text-center transition-colors",
                          room.difficulty === opt.value
                            ? "border-[#00a884] bg-[#00a884]/15 text-[#e9edef]"
                            : "border-[#2a3942] bg-[#202c33] text-[#8696a0]"
                        )}
                      >
                        <div className="text-xs font-semibold">{opt.label}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Timer */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-[#8696a0] flex items-center gap-1">
                    <Clock className="size-3.5" /> Durata timer
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {TIMER_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          handleConfigChange({ timerSeconds: opt.value })
                        }
                        className={cn(
                          "rounded-xl border px-2 py-2 text-center text-xs font-semibold transition-colors",
                          room.timerSeconds === opt.value
                            ? "border-[#00a884] bg-[#00a884]/15 text-[#e9edef]"
                            : "border-[#2a3942] bg-[#202c33] text-[#8696a0]"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="rounded-xl border border-[#2a3942] bg-[#111b21] px-4 py-3 flex flex-col items-center gap-2 text-center text-sm text-[#8696a0]">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Badge className="bg-[#00a884]/15 text-[#00a884] border-[#00a884]/30 gap-1.5 py-1 px-2.5">
                  {currentMode === "live" ? (
                    <>
                      <ClipboardList className="size-3.5" />
                      Dal Vivo (Bacheca)
                    </>
                  ) : (
                    <>
                      <MessageCircle className="size-3.5" />
                      Solo Chat
                    </>
                  )}
                </Badge>
                <Badge
                  className={cn(
                    "gap-1.5 py-1 px-2.5",
                    currentImpostors > 0
                      ? "bg-red-500/15 text-red-300 border-red-500/30"
                      : "bg-[#202c33] text-[#8696a0] border-[#2a3942]"
                  )}
                >
                  <Skull className="size-3.5" />
                  {impostorLabel}
                </Badge>
              </div>
              <span>In attesa che l&apos;Host avvii la partita…</span>
            </div>
          )}

          {/* Lista giocatori */}
          <Card className="bg-[#111b21] border-[#2a3942] py-4 gap-3">
            <CardHeader className="px-4 pb-0">
              <CardTitle className="flex items-center justify-between text-sm font-semibold">
                <span>Giocatori connessi</span>
                <span className="text-xs font-normal text-[#8696a0]">
                  {players.length} / min 4
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 flex flex-col gap-2">
              {players.map((p) => (
                <div
                  key={p.id}
                  className={cn(
                    "flex items-center justify-between rounded-xl px-3 py-2 bg-[#202c33]",
                    p.id === currentPlayerId && "ring-1 ring-[#00a884]/50"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar className="size-9 shrink-0">
                      <AvatarFallback
                        className={cn(
                          "text-xs font-bold",
                          getAvatarColor(p.id)
                        )}
                      >
                        {getInitials(p.nickname)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate text-sm font-medium text-[#e9edef]">
                      {p.nickname}
                      {p.id === currentPlayerId && (
                        <span className="ml-1.5 text-xs text-[#8696a0]">(tu)</span>
                      )}
                    </span>
                  </div>
                  {p.id === room.hostId && (
                    <Badge className="bg-amber-500/15 text-amber-400 border-amber-500/30 gap-1 shrink-0">
                      <Crown className="size-3" />
                      Host
                    </Badge>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </ScrollArea>

      {/* Footer fisso per Host */}
      {isHost && (
        <div className="shrink-0 border-t border-[#2a3942] bg-[#202c33] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-md">
            <Button
              type="button"
              disabled={!canStart || starting}
              onClick={handleStart}
              className="w-full h-12 rounded-xl bg-[#00a884] text-[#0b141a] hover:bg-[#00c49a] font-bold text-base"
            >
              <Play className="size-5 mr-2 fill-current" />
              {starting
                ? "Avvio in corso…"
                : canStart
                  ? "Inizia Partita"
                  : `Servono altri ${4 - players.length} giocatori`}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
