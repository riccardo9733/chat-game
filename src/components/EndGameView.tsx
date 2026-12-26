"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Trophy,
  Clock,
  RotateCcw,
  Crown,
  Shield,
  Skull,
  LogOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { leaveRoom, resetRoomToLobby } from "@/lib/gameLogic";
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
  const router = useRouter();
  const [resetting, setResetting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const wonTeams = room.status === "WON_TEAMS" || room.status === "WON";
  const wonImpostors = room.status === "WON_IMPOSTORS";
  const isHost = room.hostId === currentPlayerId;

  const teamsById = new Map(teams.map((t) => [t.id, t]));
  const impostors = players.filter((p) => Boolean(p.isImpostor));
  const showImpostorsSection =
    impostors.length > 0 || (room.impostorCount ?? 0) > 0;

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

  return (
    <div className="flex h-[100dvh] flex-col bg-[#0E1621] text-[#F5F5F5]">
      <ScrollArea className="flex-1 min-h-0 overscroll-contain">
        <div className="mx-auto flex w-full max-w-md flex-col gap-4 p-4 pb-8">
          {/* Banner finale */}
          <div
            className={cn(
              "rounded-2xl border p-6 text-center flex flex-col items-center gap-2",
              wonTeams
                ? "border-[#4DCD5E]/50 bg-[#4DCD5E]/15"
                : wonImpostors
                  ? "border-[#E53935]/50 bg-[#E53935]/15"
                  : "border-[#F5B041]/40 bg-[#F5B041]/10"
            )}
          >
            <div
              className={cn(
                "flex size-14 items-center justify-center rounded-full mb-1",
                wonTeams
                  ? "bg-[#4DCD5E]/25 text-[#4DCD5E]"
                  : wonImpostors
                    ? "bg-[#E53935]/25 text-[#E53935]"
                    : "bg-[#F5B041]/20 text-[#F5B041]"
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
            <h1 className="text-2xl font-bold tracking-tight">
              {wonTeams
                ? "Vittoria delle Squadre!"
                : wonImpostors
                  ? "Vittoria degli Impostori!"
                  : "Tempo Scaduto"}
            </h1>
            <p className="text-sm text-[#F5F5F5]/85">
              {wonTeams
                ? "Tutte le squadre reali sono state composte correttamente senza Impostori!"
                : wonImpostors
                  ? "Almeno un Impostore è riuscito a rimanere infiltrato allo scadere del tempo!"
                  : "Gli Impostori sono rimasti fuori, ma le squadre non sono state verificate in tempo."}
            </p>
          </div>

          {/* Sezione dedicata: Gli Impostori */}
          {showImpostorsSection && (
            <div className="flex flex-col gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E53935] px-1 flex items-center gap-1.5">
                <Skull className="size-3.5" />
                Gli Impostori
              </h2>
              <Card className="bg-[#17212B] border-[#E53935]/35 py-0 gap-0 overflow-hidden shadow-none">
                <CardContent className="p-0">
                  {impostors.map((imp) => {
                    const infiltratedTeam = imp.currentTeamId
                      ? teamsById.get(imp.currentTeamId)
                      : null;
                    return (
                      <div
                        key={imp.id}
                        className={cn(
                          "flex items-center justify-between gap-2 px-3 py-2.5 border-b border-[#242F3D]/60 last:border-b-0",
                          infiltratedTeam && "bg-[#E53935]/10"
                        )}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Skull
                            className={cn(
                              "size-4 shrink-0",
                              infiltratedTeam ? "text-[#E53935]" : "text-[#7F91A4]"
                            )}
                          />
                          <span className="truncate text-sm font-semibold text-[#F5F5F5]">
                            {imp.nickname}
                          </span>
                        </div>
                        <Badge
                          className={cn(
                            "text-[10px] font-semibold shrink-0",
                            infiltratedTeam
                              ? "bg-[#E53935]/20 text-[#E53935] border-[#E53935]/40"
                              : "bg-[#1E2C3A] text-[#7F91A4] border-[#242F3D]"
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
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#7F91A4] px-1">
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
                  className="bg-[#17212B] border-[#242F3D] py-4 gap-3 shadow-none"
                >
                  <CardHeader className="px-4 pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                        <Shield className="size-4 text-[#2AABEE]" />
                        {teamDoc?.name ?? `Squadra ${idx + 1}`}
                      </CardTitle>
                      <Badge className="bg-[#2B5278] text-[#F5F5F5] border-[#2AABEE]/40 font-bold uppercase">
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
                            ? "bg-[#F5B041]/20 text-[#F5B041] border border-[#F5B041]/30"
                            : "bg-[#1E2C3A] text-[#F5F5F5]"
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
      <div className="shrink-0 border-t border-[#242F3D] bg-[#17212B] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-md flex flex-col gap-2">
          {isHost ? (
            <Button
              type="button"
              disabled={resetting || leaving}
              onClick={handleReset}
              className="w-full h-11 rounded-xl bg-[#2AABEE] text-white hover:bg-[#229ED9] font-semibold text-base"
            >
              <RotateCcw className="size-4 mr-2" />
              {resetting ? "Ritorno in Lobby…" : "Torna in Lobby"}
            </Button>
          ) : (
            <p className="text-center text-xs text-[#7F91A4] py-1">
              In attesa che l&apos;Host avvii una nuova partita…
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={leaving || resetting}
            onClick={handleLeave}
            className="w-full h-10 rounded-xl bg-[#1E2C3A] border-[#242F3D] text-[#F5F5F5] hover:bg-[#242F3D] font-semibold text-sm"
          >
            <LogOut className="size-4 mr-2 text-[#E53935]" />
            {leaving ? "Uscita…" : "Esci alla Home"}
          </Button>
        </div>
      </div>
    </div>
  );
}
