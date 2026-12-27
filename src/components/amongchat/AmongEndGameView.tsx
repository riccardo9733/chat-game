"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ghost, LogOut, RotateCcw, Shield, Skull, Trophy } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { getAvatarStyle, getInitials } from "@/lib/avatar";
import { resetAmongRoomToLobby } from "@/lib/amongChatLogic";
import { leaveRoom } from "@/lib/gameLogic";
import type { PlayerDoc, RoomDoc } from "@/types/game";
import { cn } from "@/lib/utils";

interface AmongEndGameViewProps {
  roomCode: string;
  room: RoomDoc;
  players: PlayerDoc[];
  currentPlayerId: string;
}

export function AmongEndGameView({
  roomCode,
  room,
  players,
  currentPlayerId,
}: AmongEndGameViewProps) {
  const router = useRouter();
  const [busy, setBusy] = useState<"lobby" | "leave" | null>(null);

  const isHost = room.hostId === currentPlayerId;
  const winner = room.among?.winner ?? "CREWMATES";
  const winReason = room.among?.winReason ?? "";
  const crewmatesWon = winner === "CREWMATES";

  const handleReturnLobby = async () => {
    setBusy("lobby");
    try {
      await resetAmongRoomToLobby(roomCode);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Errore nel ritorno in Lobby."
      );
      setBusy(null);
    }
  };

  const handleLeave = async () => {
    setBusy("leave");
    try {
      await leaveRoom(roomCode, currentPlayerId);
      router.push("/");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore nell'uscita.");
      setBusy(null);
    }
  };

  return (
    <div className="chat-wallpaper flex h-[100dvh] flex-col bg-[#0E1621] text-[#F5F5F5]">
      <ScrollArea className="flex-1 min-h-0">
        <div className="mx-auto flex w-full max-w-md flex-col gap-4 p-4 pb-8">
          {/* Banner vincitori */}
          <div
            className={cn(
              "rounded-2xl border p-5 text-center",
              crewmatesWon
                ? "border-[#4DCD5E]/40 bg-[#13261B]"
                : "border-[#E53935]/40 bg-[#2A1519]"
            )}
          >
            <div
              className={cn(
                "mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl",
                crewmatesWon
                  ? "bg-[#4DCD5E]/20 text-[#4DCD5E]"
                  : "bg-[#E53935]/20 text-[#E53935]"
              )}
            >
              {crewmatesWon ? (
                <Trophy className="size-8" />
              ) : (
                <Skull className="size-8" />
              )}
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              {crewmatesWon
                ? "Vittoria Innocenti!"
                : "Vittoria Impostori!"}
            </h1>
            {winReason && (
              <p className="mt-1 text-sm text-[#B0BEC5]">{winReason}</p>
            )}
          </div>

          {/* Lista ruoli reali */}
          <div className="rounded-2xl border border-[#242F3D] bg-[#17212B] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#242F3D]/60">
              <h2 className="text-sm font-semibold">Ruoli reali</h2>
            </div>
            <div>
              {players.map((p) => {
                const isImp = p.among?.role === "impostor";
                const alive = Boolean(p.among?.isAlive);
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-3 py-2.5 border-b border-[#242F3D]/60 last:border-b-0"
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
                        {!alive && (
                          <p className="flex items-center gap-1 text-[11px] text-[#7F91A4]">
                            <Ghost className="size-3" /> Eliminato
                          </p>
                        )}
                      </div>
                    </div>
                    <Badge
                      className={cn(
                        "gap-1 shrink-0 text-[11px]",
                        isImp
                          ? "bg-[#E53935]/15 text-[#FF8A80] border-[#E53935]/30"
                          : "bg-[#4DCD5E]/15 text-[#86EFAC] border-[#4DCD5E]/30"
                      )}
                    >
                      {isImp ? (
                        <>
                          <Skull className="size-3" /> Impostore
                        </>
                      ) : (
                        <>
                          <Shield className="size-3" /> Innocente
                        </>
                      )}
                    </Badge>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </ScrollArea>

      {/* Footer azioni */}
      <div className="shrink-0 border-t border-[#242F3D] bg-[#17212B] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-md flex flex-col gap-2">
          {isHost ? (
            <Button
              type="button"
              disabled={busy !== null}
              onClick={handleReturnLobby}
              className="w-full h-12 rounded-xl bg-[#2AABEE] text-white hover:bg-[#229ED9] font-semibold text-base"
            >
              <RotateCcw className="size-4 mr-2" />
              {busy === "lobby" ? "Ritorno in Lobby…" : "Torna in Lobby"}
            </Button>
          ) : (
            <p className="text-center text-xs text-[#7F91A4] py-1">
              In attesa che l&apos;Host riporti tutti in Lobby…
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={busy !== null}
            onClick={handleLeave}
            className="w-full h-10 rounded-xl bg-[#1E2C3A] border-[#242F3D] text-[#F5F5F5] hover:bg-[#242F3D]"
          >
            <LogOut className="size-4 mr-2" />
            {busy === "leave" ? "Uscita…" : "Esci dalla stanza"}
          </Button>
        </div>
      </div>
    </div>
  );
}
