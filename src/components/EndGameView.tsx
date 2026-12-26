"use client";

import { useState } from "react";
import { Trophy, Clock, RotateCcw, Crown, Shield, Skull } from "lucide-react";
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
  const wonTeams = room.status === "WON_TEAMS" || room.status === "WON";
  const wonImpostors = room.status === "WON_IMPOSTORS";
  const isHost = room.hostId === currentPlayerId;

  const teamsById = new Map(teams.map((t) => [t.id, t]));
  const impostors = players.filter((p) => Boolean(p.isImpostor));
  const showImpostorsSection =
    impostors.length > 0 || (room.impostorCount ?? 0) > 0;

  // Raggruppa solo i giocatori reali per trueTeamIndex (squadre reali)
  const trueGroups = new Map<number, PlayerDoc[]>();
  for (const p of players) {
    if (p.isImpostor) continue;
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
              wonTeams
                ? "border-[#00a884]/50 bg-[#00a884]/15"
                : wonImpostors
                  ? "border-red-500/50 bg-red-500/15"
                  : "border-amber-500/40 bg-amber-500/10"
            )}
          >
            <div
              className={cn(
                "flex size-14 items-center justify-center rounded-full mb-1",
                wonTeams
                  ? "bg-[#00a884]/25 text-[#00a884]"
                  : wonImpostors
                    ? "bg-red-500/25 text-red-400"
                    : "bg-amber-500/20 text-amber-400"
              )}
            >
              {wonTeams ? (
                <Trophy className="size-8" />
              ) : wonImpostors ? (
                <Skull className="size-8" />
              ) : (
                <Clock className="size-8" />
              )}
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              {wonTeams
                ? "Vittoria delle Squadre!"
                : wonImpostors
                  ? "Vittoria degli Impostori!"
                  : "Tempo Scaduto"}
            </h1>
            <p className="text-sm text-[#e9edef]/85">
              {wonTeams
                ? "Tutte le squadre reali sono state composte correttamente senza Impostori!"
                : wonImpostors
                  ? "Almeno un Impostore è riuscito a rimanere infiltrato in una squadra allo scadere del tempo!"
                  : "Gli Impostori sono rimasti fuori, ma le squadre non sono state verificate in tempo."}
            </p>
          </div>

          {/* Sezione dedicata: Gli Impostori */}
          {showImpostorsSection && (
            <div className="flex flex-col gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-red-300 px-1 flex items-center gap-1.5">
                <Skull className="size-3.5" />
                Gli Impostori
              </h2>
              <Card className="bg-[#111b21] border-red-500/35 py-4 gap-2.5">
                <CardContent className="px-4 flex flex-col gap-2">
                  {impostors.map((imp) => {
                    const infiltratedTeam = imp.currentTeamId
                      ? teamsById.get(imp.currentTeamId)
                      : null;
                    return (
                      <div
                        key={imp.id}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-xl px-3 py-2 border",
                          infiltratedTeam
                            ? "bg-red-500/15 border-red-500/40"
                            : "bg-[#202c33] border-[#2a3942]"
                        )}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Skull
                            className={cn(
                              "size-4 shrink-0",
                              infiltratedTeam ? "text-red-400" : "text-[#8696a0]"
                            )}
                          />
                          <span className="truncate text-sm font-semibold text-[#e9edef]">
                            {imp.nickname}
                          </span>
                        </div>
                        <Badge
                          className={cn(
                            "text-[10px] font-semibold shrink-0",
                            infiltratedTeam
                              ? "bg-red-500/25 text-red-200 border-red-500/40"
                              : "bg-[#2a3942] text-[#8696a0] border-[#3b4a54]"
                          )}
                        >
                          {infiltratedTeam
                            ? `Infiltrato in ${infiltratedTeam.name}`
                            : "Fuori dalle squadre"}
                        </Badge>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </div>
          )}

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
