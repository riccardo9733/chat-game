"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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
  LogOut,
  MessageSquareLock,
  Radio,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { getAvatarStyle, getInitials } from "@/lib/avatar";
import {
  getMaxImpostors,
  getRoomMode,
  getValidTeamCounts,
  leaveRoom,
  startGame,
  updateRoomConfig,
} from "@/lib/gameLogic";
import {
  getEffectiveAmongSettings,
  getEffectiveGameType,
  getMaxAmongImpostors,
  startAmongGame,
  updateAmongSettings,
  updateGameType,
} from "@/lib/amongChatLogic";
import {
  formatCulpritTypeLabel,
  formatPlayerRange,
  getDramaCaseById,
  getDramaCases,
  getEffectiveDramaSettings,
  startDramaGame,
  updateDramaGameType,
  updateDramaSettings,
} from "@/lib/dramaChatLogic";
import type { GameType } from "@/types/amongChat";
import type { DramaCase, DramaDifficulty } from "@/types/dramaChat";
import type { Difficulty, GameMode, PlayerDoc, RoomDoc } from "@/types/game";
import { cn } from "@/lib/utils";

interface LobbyViewProps {
  roomCode: string;
  room: RoomDoc;
  players: PlayerDoc[];
  currentPlayerId: string;
}

const DIFFICULTY_OPTIONS: { value: Difficulty; label: string }[] = [
  { value: "easy", label: "Facile" },
  { value: "medium", label: "Media" },
  { value: "hard", label: "Difficile" },
];

const TIMER_OPTIONS: { value: number; label: string }[] = [
  { value: 300, label: "5 min" },
  { value: 420, label: "7 min" },
  { value: 600, label: "10 min" },
];

const MODE_OPTIONS: { value: GameMode; label: string; desc: string }[] = [
  {
    value: "live",
    label: "Dal Vivo (Bacheca)",
    desc: "1 indizio per giocatore + dibattito a voce",
  },
  {
    value: "chat",
    label: "Solo Chat",
    desc: "Chat generale stile Telegram",
  },
];

function formatLobbySynopsis(dramaCase: DramaCase): string {
  const roleMap = new Map(dramaCase.roles.map((r) => [r.slot, r.title]));
  return dramaCase.synopsis.replace(/\{\{(P\d+)\}\}/g, (_, slot: string) => {
    return roleMap.get(slot) ?? slot;
  });
}

export function LobbyView({
  roomCode,
  room,
  players,
  currentPlayerId,
}: LobbyViewProps) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const handleLeave = async () => {
    setLeaving(true);
    try {
      await leaveRoom(roomCode, currentPlayerId);
      router.push("/");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore nell'uscita.");
      setLeaving(false);
    }
  };

  const isHost = room.hostId === currentPlayerId;
  const gameType: GameType =
    room.gameType === "dramachat" ? "dramachat" : getEffectiveGameType(room);
  const isAmong = gameType === "amongchat";
  const isDrama = gameType === "dramachat";
  const amongSettings = getEffectiveAmongSettings(room, players.length);
  const maxAmongImpostors = getMaxAmongImpostors(players.length);
  const dramaCases = getDramaCases();
  const dramaSettings = getEffectiveDramaSettings(room);
  const selectedDramaCase = getDramaCaseById(dramaSettings.caseId);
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
  const minPlayers = isDrama ? selectedDramaCase.minPlayers : 4;
  const canStart = players.length >= minPlayers;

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

  const handleGameTypeChange = async (nextType: GameType) => {
    if (nextType === gameType) return;
    try {
      if (nextType === "dramachat") {
        await updateDramaGameType(roomCode);
      } else {
        await updateGameType(roomCode, nextType, players.length);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore cambio gioco.");
    }
  };

  const handleDramaConfigChange = async (
    updates: Partial<{
      caseId: string;
      difficulty: DramaDifficulty;
      timerSeconds: number;
    }>
  ) => {
    try {
      await updateDramaSettings(roomCode, updates);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore aggiornamento.");
    }
  };

  const handleAmongConfigChange = async (
    updates: Partial<{
      impostorCount: number;
      discussionSeconds: number;
      revealRoleOnEject: boolean;
    }>
  ) => {
    try {
      await updateAmongSettings(roomCode, updates, players.length);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore aggiornamento.");
    }
  };

  const handleStart = async () => {
    setStarting(true);
    try {
      if (isDrama) {
        await startDramaGame(roomCode);
      } else if (isAmong) {
        await startAmongGame(roomCode);
      } else {
        await startGame(roomCode);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossibile avviare la partita.");
      setStarting(false);
    }
  };

  return (
    <div className="flex h-[100dvh] flex-col bg-[#0E1621] text-[#F5F5F5]">
      {/* Header safe-area */}
      <header className="header-safe shrink-0 bg-card border-b border-border px-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setLeaveOpen(true)}
            aria-label="Esci dalla stanza"
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <LogOut className="size-4" />
          </button>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-[#7F91A4] font-medium leading-none">
              {isDrama
                ? "Drama Chat"
                : isAmong
                  ? "Among Chat"
                  : "Incognito Chat"}{" "}
              · Lobby
            </p>
            <h1 className="text-base font-semibold tracking-tight leading-tight mt-0.5 truncate">
              Stanza d&apos;attesa
            </h1>
          </div>
        </div>
        <Badge className="bg-[#2AABEE]/15 text-[#2AABEE] border-[#2AABEE]/30 gap-1 tabular-nums shrink-0">
          <Users className="size-3.5" />
          {players.length}
        </Badge>
      </header>

      {/* Main Content */}
      <ScrollArea className="flex-1 min-h-0 overscroll-contain">
        <div className="mx-auto flex w-full max-w-md flex-col gap-4 p-4 pb-8">
          {/* Codice Stanza */}
          <Card className="bg-[#17212B] border-[#242F3D] py-4 shadow-none">
            <CardContent className="flex flex-col items-center gap-2 px-4">
              <span className="text-[11px] uppercase tracking-widest text-[#7F91A4]">
                Codice stanza
              </span>
              <div className="flex items-center gap-3">
                <span className="font-mono text-3xl font-bold tracking-[0.2em] text-[#2AABEE] tabular-nums">
                  {roomCode}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={handleCopy}
                  aria-label="Copia codice stanza"
                  className="bg-[#1E2C3A] border-[#242F3D] text-[#F5F5F5] hover:bg-[#242F3D]"
                >
                  {copied ? (
                    <Check className="size-4 text-[#4DCD5E]" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                </Button>
              </div>
              <p className="text-xs text-[#7F91A4] text-center">
                Condividi questo codice per far entrare gli altri giocatori.
              </p>
            </CardContent>
          </Card>

          {/* Selettore Gioco (Multi-Gioco) */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                {
                  id: "incognito" as GameType,
                  title: "Incognito",
                  desc: "Parole e squadre",
                  icon: MessageSquareLock,
                },
                {
                  id: "amongchat" as GameType,
                  title: "Among",
                  desc: "Task e sabotaggi",
                  icon: Radio,
                },
                {
                  id: "dramachat" as GameType,
                  title: "Drama",
                  desc: "Indaga sul caso",
                  icon: Search,
                },
              ] as const
            ).map((g) => {
              const Icon = g.icon;
              const active = gameType === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => handleGameTypeChange(g.id)}
                  className={cn(
                    "flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-colors",
                    active
                      ? "border-[#2AABEE] bg-[#2AABEE]/15 text-[#F5F5F5]"
                      : "border-[#242F3D] bg-[#17212B] text-[#7F91A4]",
                    isHost && !active && "hover:text-[#F5F5F5]",
                    !isHost && "cursor-default"
                  )}
                >
                  <div className="flex w-full items-center justify-between">
                    <Icon
                      className={cn(
                        "size-4",
                        active ? "text-[#2AABEE]" : "text-[#7F91A4]"
                      )}
                    />
                    {active && <Check className="size-3.5 text-[#2AABEE]" />}
                  </div>
                  <span className="text-xs font-semibold leading-tight">
                    {g.title}
                  </span>
                  <span className="text-[10px] text-[#7F91A4] leading-tight">
                    {g.desc}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Pannello Host */}
          {isHost && isDrama ? (
            <Card className="bg-[#17212B] border-[#242F3D] py-4 gap-4 shadow-none">
              <CardHeader className="px-4 pb-0">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                  <Settings2 className="size-4 text-[#2AABEE]" />
                  Impostazioni Drama Chat (Host)
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 flex flex-col gap-4">
                {/* Selezione Caso */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-[#7F91A4]">
                    Caso da risolvere
                  </span>
                  <div className="flex flex-col gap-2">
                    {dramaCases.map((c) => {
                      const active = dramaSettings.caseId === c.id;
                      const isCompatible = players.length >= c.minPlayers;
                      const isInternal = c.culpritType === "internal";
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            handleDramaConfigChange({ caseId: c.id })
                          }
                          className={cn(
                            "flex flex-col gap-1.5 rounded-xl border p-3 text-left transition-colors",
                            active
                              ? isCompatible
                                ? "border-[#2AABEE] bg-[#2AABEE]/15 text-[#F5F5F5]"
                                : "border-[#F5B041] bg-[#F5B041]/10 text-[#F5F5F5]"
                              : isCompatible
                                ? "border-[#242F3D] bg-[#1E2C3A] text-[#7F91A4] hover:text-[#F5F5F5]"
                                : "border-[#242F3D]/60 bg-[#1E2C3A]/55 text-[#7F91A4]/75"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2 w-full">
                            <span className="text-sm font-semibold text-[#F5F5F5] leading-snug">
                              {c.title}
                            </span>
                            <Badge className="bg-[#0E1621] text-[#2AABEE] border-[#242F3D] text-[10px] shrink-0">
                              {c.category}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              className={cn(
                                "text-[10px] gap-1 tabular-nums",
                                isCompatible
                                  ? "bg-[#4DCD5E]/15 text-[#4DCD5E] border-[#4DCD5E]/30"
                                  : "bg-[#F5B041]/15 text-[#F5B041] border-[#F5B041]/30"
                              )}
                            >
                              <Users className="size-3" />
                              {formatPlayerRange(c)}
                            </Badge>
                            <Badge
                              className={cn(
                                "text-[10px]",
                                isInternal
                                  ? "bg-[#E53935]/15 text-[#FF8A80] border-[#E53935]/30"
                                  : "bg-[#2AABEE]/15 text-[#2AABEE] border-[#2AABEE]/30"
                              )}
                            >
                              {formatCulpritTypeLabel(c.culpritType)}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-[#7F91A4] leading-relaxed">
                            {formatLobbySynopsis(c)}
                          </p>
                          {!isCompatible && (
                            <p className="text-[10px] font-medium text-[#F5B041]">
                              Servono almeno {c.minPlayers} giocatori (attualmente {players.length}).
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Difficoltà */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-[#7F91A4]">
                    Difficoltà
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        {
                          value: "easy" as DramaDifficulty,
                          label: "Facile",
                          desc: "Leggi i tuoi indizi bloccati",
                        },
                        {
                          value: "hard" as DramaDifficulty,
                          label: "Difficile",
                          desc: "Indizi criptati finché sbloccati",
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          handleDramaConfigChange({ difficulty: opt.value })
                        }
                        className={cn(
                          "rounded-xl border px-3 py-2 text-left transition-colors",
                          dramaSettings.difficulty === opt.value
                            ? "border-[#2AABEE] bg-[#2AABEE]/15 text-[#F5F5F5]"
                            : "border-[#242F3D] bg-[#1E2C3A] text-[#7F91A4]"
                        )}
                      >
                        <div className="text-xs font-semibold">{opt.label}</div>
                        <div className="text-[10px] text-[#7F91A4] mt-0.5 leading-tight">
                          {opt.desc}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Timer */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-[#7F91A4] flex items-center gap-1">
                    <Clock className="size-3.5" /> Durata indagine
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { value: 600, label: "10 min" },
                      { value: 900, label: "15 min" },
                      { value: 1200, label: "20 min" },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          handleDramaConfigChange({ timerSeconds: opt.value })
                        }
                        className={cn(
                          "rounded-xl border px-2 py-2 text-center text-xs font-semibold transition-colors tabular-nums",
                          dramaSettings.timerSeconds === opt.value
                            ? "border-[#2AABEE] bg-[#2AABEE]/15 text-[#F5F5F5]"
                            : "border-[#242F3D] bg-[#1E2C3A] text-[#7F91A4]"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : isHost && isAmong ? (
            <Card className="bg-[#17212B] border-[#242F3D] py-4 gap-4 shadow-none">
              <CardHeader className="px-4 pb-0">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                  <Settings2 className="size-4 text-[#2AABEE]" />
                  Impostazioni Among Chat (Host)
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 flex flex-col gap-4">
                {/* Impostori */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#7F91A4] flex items-center gap-1">
                      <Skull className="size-3.5" /> Impostori
                    </span>
                    <span className="text-[11px] font-mono text-[#7F91A4] tabular-nums">
                      max {maxAmongImpostors}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from({ length: maxAmongImpostors }, (_, idx) => {
                      const n = idx + 1;
                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() =>
                            handleAmongConfigChange({ impostorCount: n })
                          }
                          className={cn(
                            "min-w-11 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors",
                            amongSettings.impostorCount === n
                              ? "border-[#E53935] bg-[#E53935]/20 text-[#F5F5F5]"
                              : "border-[#242F3D] bg-[#1E2C3A] text-[#7F91A4] hover:text-[#F5F5F5]"
                          )}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Tempo Discussione Meeting */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-[#7F91A4] flex items-center gap-1">
                    <Clock className="size-3.5" /> Tempo Discussione Meeting
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[45, 60, 90].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() =>
                          handleAmongConfigChange({ discussionSeconds: sec })
                        }
                        className={cn(
                          "rounded-xl border px-2 py-2 text-center text-xs font-semibold transition-colors tabular-nums",
                          amongSettings.discussionSeconds === sec
                            ? "border-[#2AABEE] bg-[#2AABEE]/15 text-[#F5F5F5]"
                            : "border-[#242F3D] bg-[#1E2C3A] text-[#7F91A4]"
                        )}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                {/* Rivela ruolo all'espulsione */}
                <div className="flex items-center justify-between rounded-xl border border-[#242F3D] bg-[#1E2C3A] px-3 py-2.5">
                  <div>
                    <p className="text-xs font-semibold text-[#F5F5F5]">
                      Rivela ruolo all&apos;espulsione
                    </p>
                    <p className="text-[10px] text-[#7F91A4]">
                      Mostra se chi viene espulso era Impostore
                    </p>
                  </div>
                  <div className="flex gap-1">
                    {[
                      { val: true, label: "Sì" },
                      { val: false, label: "No" },
                    ].map((opt) => (
                      <button
                        key={String(opt.val)}
                        type="button"
                        onClick={() =>
                          handleAmongConfigChange({
                            revealRoleOnEject: opt.val,
                          })
                        }
                        className={cn(
                          "rounded-lg border px-2.5 py-1 text-xs font-semibold",
                          amongSettings.revealRoleOnEject === opt.val
                            ? "border-[#2AABEE] bg-[#2AABEE]/20 text-[#F5F5F5]"
                            : "border-[#242F3D] bg-[#0E1621] text-[#7F91A4]"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : isHost ? (
            <Card className="bg-[#17212B] border-[#242F3D] py-4 gap-4 shadow-none">
              <CardHeader className="px-4 pb-0">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                  <Settings2 className="size-4 text-[#2AABEE]" />
                  Impostazioni partita (Host)
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 flex flex-col gap-4">
                {/* Modalità di gioco */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-[#7F91A4]">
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
                              ? "border-[#2AABEE] bg-[#2AABEE]/15 text-[#F5F5F5]"
                              : "border-[#242F3D] bg-[#1E2C3A] text-[#7F91A4] hover:text-[#F5F5F5]"
                          )}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            {opt.value === "live" ? (
                              <ClipboardList
                                className={cn(
                                  "size-4 shrink-0 mt-0.5",
                                  active ? "text-[#2AABEE]" : "text-[#7F91A4]"
                                )}
                              />
                            ) : (
                              <MessageCircle
                                className={cn(
                                  "size-4 shrink-0 mt-0.5",
                                  active ? "text-[#2AABEE]" : "text-[#7F91A4]"
                                )}
                              />
                            )}
                            <div className="min-w-0">
                              <div className="text-sm font-semibold leading-tight">
                                {opt.label}
                              </div>
                              <div className="text-[11px] text-[#7F91A4] mt-0.5">
                                {opt.desc}
                              </div>
                            </div>
                          </div>
                          {active && (
                            <Check className="size-4 shrink-0 text-[#2AABEE]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Numero squadre */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-[#7F91A4]">
                    Numero di squadre
                  </span>
                  {teamOptions.length === 0 ? (
                    <p className="rounded-xl bg-[#1E2C3A] border border-[#242F3D] px-3 py-2 text-xs text-[#F5B041]">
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
                              ? "border-[#2AABEE] bg-[#2AABEE]/15 text-[#F5F5F5] font-semibold"
                              : "border-[#242F3D] bg-[#1E2C3A] text-[#7F91A4] hover:text-[#F5F5F5]"
                          )}
                        >
                          <span>{option.label}</span>
                          {selectedTeamCount === option.teamCount && (
                            <Check className="size-4 text-[#2AABEE]" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Numero di Impostori */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#7F91A4] flex items-center gap-1">
                      <Skull className="size-3.5" /> Numero di Impostori
                    </span>
                    <span className="text-[11px] font-mono text-[#7F91A4] tabular-nums">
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
                              ? "border-[#2AABEE] bg-[#2AABEE]/15 text-[#F5F5F5]"
                              : "border-[#E53935] bg-[#E53935]/20 text-[#F5F5F5]"
                            : "border-[#242F3D] bg-[#1E2C3A] text-[#7F91A4] hover:text-[#F5F5F5]"
                        )}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#7F91A4]">
                    {currentImpostors === 0
                      ? "Modalità 100% cooperativa: tutti hanno una parola."
                      : `${impostorLabel} senza parola che cercher${currentImpostors === 1 ? "à" : "anno"} di infiltrarsi nelle squadre.`}
                  </p>
                </div>

                {/* Difficoltà */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-[#7F91A4] flex items-center gap-1">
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
                          "rounded-xl border px-2 py-2 text-center text-xs font-semibold transition-colors",
                          room.difficulty === opt.value
                            ? "border-[#2AABEE] bg-[#2AABEE]/15 text-[#F5F5F5]"
                            : "border-[#242F3D] bg-[#1E2C3A] text-[#7F91A4]"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Timer */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-[#7F91A4] flex items-center gap-1">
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
                          "rounded-xl border px-2 py-2 text-center text-xs font-semibold transition-colors tabular-nums",
                          room.timerSeconds === opt.value
                            ? "border-[#2AABEE] bg-[#2AABEE]/15 text-[#F5F5F5]"
                            : "border-[#242F3D] bg-[#1E2C3A] text-[#7F91A4]"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : isDrama ? (
            <div className="rounded-xl border border-[#242F3D] bg-[#17212B] px-4 py-3 flex flex-col items-center gap-2 text-center text-sm text-[#7F91A4]">
              <p className="text-sm font-semibold text-[#F5F5F5]">
                {selectedDramaCase.title}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <Badge className="bg-[#1E2C3A] text-[#F5F5F5] border-[#242F3D] gap-1 text-[10px] tabular-nums">
                  <Users className="size-3" />
                  {formatPlayerRange(selectedDramaCase)}
                </Badge>
                <Badge
                  className={cn(
                    "text-[10px]",
                    selectedDramaCase.culpritType === "internal"
                      ? "bg-[#E53935]/15 text-[#FF8A80] border-[#E53935]/30"
                      : "bg-[#2AABEE]/15 text-[#2AABEE] border-[#2AABEE]/30"
                  )}
                >
                  {formatCulpritTypeLabel(selectedDramaCase.culpritType)}
                </Badge>
              </div>
              <p className="text-xs leading-relaxed">
                {formatLobbySynopsis(selectedDramaCase)}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Badge className="bg-[#2AABEE]/15 text-[#2AABEE] border-[#2AABEE]/30 py-1 px-2.5">
                  {dramaSettings.difficulty === "hard" ? "Difficile" : "Facile"}
                </Badge>
                <Badge className="bg-[#1E2C3A] text-[#F5F5F5] border-[#242F3D] gap-1.5 py-1 px-2.5 tabular-nums">
                  <Clock className="size-3.5" />
                  {Math.round(dramaSettings.timerSeconds / 60)} min
                </Badge>
              </div>
              <span>In attesa che l&apos;Host avvii l&apos;indagine…</span>
            </div>
          ) : isAmong ? (
            <div className="rounded-xl border border-[#242F3D] bg-[#17212B] px-4 py-3 flex flex-col items-center gap-2 text-center text-sm text-[#7F91A4]">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Badge className="bg-[#E53935]/15 text-[#FF8A80] border-[#E53935]/30 gap-1.5 py-1 px-2.5">
                  <Skull className="size-3.5" />
                  {amongSettings.impostorCount}{" "}
                  {amongSettings.impostorCount === 1
                    ? "Impostore"
                    : "Impostori"}
                </Badge>
                <Badge className="bg-[#2AABEE]/15 text-[#2AABEE] border-[#2AABEE]/30 gap-1.5 py-1 px-2.5 tabular-nums">
                  <Clock className="size-3.5" />
                  Meeting {amongSettings.discussionSeconds}s
                </Badge>
                <Badge className="bg-[#1E2C3A] text-[#F5F5F5] border-[#242F3D] py-1 px-2.5">
                  Rivela ruolo: {amongSettings.revealRoleOnEject ? "Sì" : "No"}
                </Badge>
              </div>
              <span>In attesa che l&apos;Host avvii la partita…</span>
            </div>
          ) : (
            <div className="rounded-xl border border-[#242F3D] bg-[#17212B] px-4 py-3 flex flex-col items-center gap-2 text-center text-sm text-[#7F91A4]">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Badge className="bg-[#2AABEE]/15 text-[#2AABEE] border-[#2AABEE]/30 gap-1.5 py-1 px-2.5">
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
                      ? "bg-[#E53935]/15 text-[#E53935] border-[#E53935]/30"
                      : "bg-[#1E2C3A] text-[#7F91A4] border-[#242F3D]"
                  )}
                >
                  <Skull className="size-3.5" />
                  {impostorLabel}
                </Badge>
              </div>
              <span>In attesa che l&apos;Host avvii la partita…</span>
            </div>
          )}

          {/* Lista giocatori stile Telegram */}
          <Card className="bg-[#17212B] border-[#242F3D] py-0 gap-0 overflow-hidden shadow-none">
            <CardHeader className="px-4 py-3 border-b border-[#242F3D]/60">
              <CardTitle className="flex items-center justify-between text-sm font-semibold">
                <span>Giocatori connessi</span>
                <span className="text-[11px] font-normal text-[#7F91A4] tabular-nums">
                  {players.length} / min {minPlayers}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {players.map((p) => (
                <div
                  key={p.id}
                  className={cn(
                    "flex items-center justify-between px-3 py-2.5 border-b border-[#242F3D]/60 last:border-b-0",
                    p.id === currentPlayerId && "bg-[#2B5278]/20"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar className="size-9 shrink-0">
                      <AvatarFallback
                        style={getAvatarStyle(p.id)}
                        className="text-xs font-bold"
                      >
                        {getInitials(p.nickname)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate text-sm font-medium text-[#F5F5F5]">
                      {p.nickname}
                      {p.id === currentPlayerId && (
                        <span className="ml-1.5 text-xs text-[#2AABEE]">(tu)</span>
                      )}
                    </span>
                  </div>
                  {p.id === room.hostId && (
                    <Badge className="bg-[#F5B041]/15 text-[#F5B041] border-[#F5B041]/30 gap-1 shrink-0">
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
        <div className="shrink-0 border-t border-[#242F3D] bg-[#17212B] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-md">
            <Button
              type="button"
              disabled={!canStart || starting}
              onClick={handleStart}
              className="w-full h-12 rounded-xl bg-[#2AABEE] text-white hover:bg-[#229ED9] font-semibold text-base disabled:opacity-45"
            >
              <Play className="size-5 mr-2 fill-current" />
              {starting
                ? "Avvio in corso…"
                : canStart
                  ? "Inizia Partita"
                  : `Servono altri ${minPlayers - players.length} giocatori`}
            </Button>
          </div>
        </div>
      )}

      {/* Conferma uscita dalla Lobby (montato solo se aperto) */}
      {leaveOpen && (
        <Dialog open={leaveOpen} onOpenChange={setLeaveOpen}>
          <DialogContent className="bg-[#1E2C3A] border-[#242F3D] text-[#F5F5F5] max-w-[92vw] sm:max-w-sm rounded-2xl shadow-none">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold">
                Esci dalla stanza?
              </DialogTitle>
              <DialogDescription className="text-xs text-[#7F91A4]">
                {isHost
                  ? "Il ruolo di Host passerà automaticamente a un altro giocatore presente."
                  : "Tornerai alla schermata iniziale."}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex-row gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={leaving}
                onClick={() => setLeaveOpen(false)}
                className="flex-1 bg-[#17212B] border-[#242F3D] text-[#F5F5F5] hover:bg-[#242F3D]"
              >
                Annulla
              </Button>
              <Button
                type="button"
                disabled={leaving}
                onClick={handleLeave}
                className="flex-1 bg-[#E53935] text-white hover:bg-[#E53935]/90 font-semibold"
              >
                {leaving ? "Uscita…" : "Esci"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
