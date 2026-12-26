"use client";

import { Shield, Users, Crown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { getAvatarStyle, getInitials } from "@/lib/avatar";
import type { PlayerDoc, RoomDoc, TeamDoc } from "@/types/game";
import { cn } from "@/lib/utils";

interface GeneralInfoViewProps {
  room: RoomDoc;
  players: PlayerDoc[];
  teams: TeamDoc[];
  currentPlayerId: string;
}

export function GeneralInfoView({
  room,
  players,
  teams,
  currentPlayerId,
}: GeneralInfoViewProps) {
  const teamsById = new Map(teams.map((t) => [t.id, t]));

  return (
    <ScrollArea className="flex-1 min-h-0 overscroll-contain bg-[#0E1621]">
      <div className="mx-auto flex w-full max-w-md flex-col gap-4 p-4 pb-8">
        {/* Stato di tutte le squadre */}
        <Card className="bg-[#17212B] border-[#242F3D] py-0 gap-0 overflow-hidden shadow-none">
          <CardHeader className="px-4 py-3 border-b border-[#242F3D]/60">
            <CardTitle className="flex items-center justify-between text-sm font-semibold">
              <span className="flex items-center gap-2">
                <Shield className="size-4 text-[#2AABEE]" />
                Squadre
              </span>
              <span className="text-[11px] font-normal text-[#7F91A4] tabular-nums">
                {teams.length} squadre
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {teams.map((t) => {
              const complete = t.memberIds.length === t.targetSize;
              const pct = Math.min(
                100,
                Math.round((t.memberIds.length / Math.max(1, t.targetSize)) * 100)
              );
              return (
                <div
                  key={t.id}
                  className="px-3.5 py-3 border-b border-[#242F3D]/60 last:border-b-0 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F5F5F5] truncate">
                        {t.name}
                      </p>
                      <p className="text-[11px] text-[#7F91A4] truncate">
                        Capo: {t.captainName}
                      </p>
                    </div>
                    <Badge
                      className={cn(
                        "font-mono text-xs shrink-0 tabular-nums",
                        complete
                          ? "bg-[#4DCD5E]/15 text-[#4DCD5E] border-[#4DCD5E]/30"
                          : "bg-[#1E2C3A] text-[#F5F5F5] border-[#242F3D]"
                      )}
                    >
                      {t.memberIds.length}/{t.targetSize}
                    </Badge>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#242F3D]">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        complete ? "bg-[#4DCD5E]" : "bg-[#2AABEE]"
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Tutti i partecipanti alla lobby */}
        <Card className="bg-[#17212B] border-[#242F3D] py-0 gap-0 overflow-hidden shadow-none">
          <CardHeader className="px-4 py-3 border-b border-[#242F3D]/60">
            <CardTitle className="flex items-center justify-between text-sm font-semibold">
              <span className="flex items-center gap-2">
                <Users className="size-4 text-[#2AABEE]" />
                Partecipanti
              </span>
              <span className="text-[11px] font-normal text-[#7F91A4] tabular-nums">
                {players.length}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {players.map((p) => {
              const team = p.currentTeamId ? teamsById.get(p.currentTeamId) : null;
              return (
                <div
                  key={p.id}
                  className={cn(
                    "flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#242F3D]/60 last:border-b-0",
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
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#F5F5F5]">
                        {p.nickname}
                        {p.id === currentPlayerId && (
                          <span className="ml-1.5 text-xs text-[#2AABEE]">
                            (tu)
                          </span>
                        )}
                      </p>
                      <p className="truncate text-[11px] text-[#7F91A4]">
                        {team ? team.name : "Senza squadra"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {p.id === room.hostId && (
                      <Badge className="bg-[#2AABEE]/15 text-[#2AABEE] border-[#2AABEE]/30 text-[10px]">
                        Host
                      </Badge>
                    )}
                    {p.isCaptain && (
                      <Badge className="bg-[#F5B041]/15 text-[#F5B041] border-[#F5B041]/30 gap-1 text-[10px]">
                        <Crown className="size-2.5" />
                        Capo
                      </Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </ScrollArea>
  );
}
