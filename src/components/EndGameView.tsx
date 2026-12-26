"use client";

import { useState } from "react";
import { Trophy, Clock, RotateCcw, Crown, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { resetRoomToLobby } from "@/lib/gameLogic";
import type { PlayerDoc, RoomDoc, TeamDoc } from "@/types/game";
import { cn } from "@/lib/utils";

interface EndGameViewProps {
  roomCode: string;
  room: RoomDoc;
  players: PlayerDoc[];
  teams: TeamDoc[];
  currentPlayerId: string;
}

export function EndGameView({
  roomCode,
  room,
  players,
  teams,
  currentPlayerId,
}: EndGameViewProps) {
  const [resetting, setResetting] = useState(false);
  const won = room.status === "WON";
  const isHost = room.hostId === currentPlayerId;

  // Raggruppa per trueTeamIndex (squadre reali)
  const trueGroups = new Map<number, PlayerDoc[]>();
  for (const p of players) {
    if (p.trueTeamIndex === null || p.trueTeamIndex === undefined) continue;
    const list = trueGroups.get(p.trueTeamIndex) ?? [];
    list.push(p);
    trueGroups.set(p.trueTeamIndex, list);
  }

  const sortedIndices = Array.from(trueGroups.keys()).sort((a, b) => a - b);

  const handleReset = async () => {
    setResetting(true);
    try {
      await resetRoomToLobby(roomCode);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore nel ritorno in Lobby.");
      setResetting(false);
    }
  };

  return (
    <div className="flex h-[100dvh] flex-col bg-[#0b141a] text-[#e9edef]">
      <ScrollArea className="flex-1 min-h-0">
        <div className="mx-auto flex w-full max-w-md flex-col gap-4 p-4 pb-8">
          {/* Banner finale */}
          <div
            className={cn(
              "rounded-2xl border p-6 text-center flex flex-col items-center gap-2",
              won
                ? "border-[#00a884]/50 bg-[#00a884]/15"
                : "border-red-500/40 bg-red-500/10"
            )}
          >
            <div
              className={cn(
                "flex size-14 items-center justify-center rounded-full mb-1",
                won
                  ? "bg-[#00a884]/25 text-[#00a884]"
                  : "bg-red-500/20 text-red-400"
              )}
            >
              {won ? (
                <Trophy className="size-8" />
              ) : (
                <Clock className="size-8" />
              )}
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              {won ? "VITTORIA!" : "TEMPO SCADUTO!"}
            </h1>
            <p className="text-sm text-[#e9edef]/80">
              {won
                ? "Tutte le squadre sono state composte correttamente. Ottimo lavoro!"
                : "Non siete riusciti a riunire tutte le squadre in tempo."}
            </p>
          </div>

          {/* Reveal squadre reali */}
          <div className="flex flex-col gap-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#8696a0] px-1">
              Squadre reali e parole segrete
            </h2>
            {sortedIndices.map((idx) => {
              const members = trueGroups.get(idx) ?? [];
              const secretWord =
                members.find((m) => m.secretWord)?.secretWord ?? "—";
              const captain = members.find((m) => m.isCaptain);
              const teamDoc = teams.find((t) => t.id === `team_${idx}`);

              return (
                <Card
                  key={idx}
                  className="bg-[#111b21] border-[#2a3942] py-4 gap-3"
                >
                  <CardHeader className="px-4 pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="flex items-center gap-2 text-sm font-bold">
                        <Shield className="size-4 text-[#00a884]" />
                        {teamDoc?.name ?? `Squadra ${idx + 1}`}
                      </CardTitle>
                      <Badge className="bg-[#00a884]/20 text-[#00a884] border-[#00a884]/40 font-bold uppercase">
                        {secretWord}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="px-4 flex flex-wrap gap-1.5">
                    {members.map((m) => (
                      <span
                        key={m.id}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium",
                          m.id === captain?.id
                            ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                            : "bg-[#202c33] text-[#e9edef]"
                        )}
                      >
                        {m.id === captain?.id && <Crown className="size-3" />}
                        {m.nickname}
                      </span>
                    ))}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </ScrollArea>

      {/* Footer fisso */}
      <div className="shrink-0 border-t border-[#2a3942] bg-[#202c33] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-md">
          {isHost ? (
            <Button
              type="button"
              disabled={resetting}
              onClick={handleReset}
              className="w-full h-12 rounded-xl bg-[#00a884] text-[#0b141a] hover:bg-[#00c49a] font-bold text-base"
            >
              <RotateCcw className="size-5 mr-2" />
              {resetting ? "Ritorno in Lobby…" : "Torna in Lobby"}
            </Button>
          ) : (
            <p className="text-center text-sm text-[#8696a0] py-2">
              In attesa che l&apos;Host avvii una nuova partita…
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
