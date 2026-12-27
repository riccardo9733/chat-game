"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Lock,
  RotateCcw,
  Trophy,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import {
  getDramaCaseById,
  resetDramaRoomToLobby,
} from "@/lib/dramaChatLogic";
import type { RoomDoc } from "@/types/game";
import { cn } from "@/lib/utils";

interface DramaEndGameViewProps {
  roomCode: string;
  room: RoomDoc;
  currentPlayerId: string;
}

export function DramaEndGameView({
  roomCode,
  room,
  currentPlayerId,
}: DramaEndGameViewProps) {
  const [returning, setReturning] = useState(false);

  const isWin = room.status === "WON_DRAMA";
  const isHost = room.hostId === currentPlayerId;
  const drama = room.drama;
  const selectedCase = getDramaCaseById(
    drama?.caseId ?? room.dramaSettings?.caseId
  );

  const fullSolution = drama?.interpolatedFullSolution ?? selectedCase.fullSolution;
  const solutionChecklist =
    drama?.interpolatedChecklist ?? selectedCase.solutionChecklist;
  const cluesList = drama
    ? Object.values(drama.clues)
    : selectedCase.clues.map((c) => ({
        id: c.id,
        label: c.label,
        text: c.text,
        status: "LOCKED" as const,
        ownerName: null as string | null,
        clueType: c.clueType,
        optional: c.optional,
      }));

  const handleReturn = async () => {
    setReturning(true);
    try {
      await resetDramaRoomToLobby(roomCode);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Errore nel ritorno in Lobby."
      );
      setReturning(false);
    }
  };

  return (
    <div className="flex h-[100dvh] flex-col bg-[#0E1621] text-[#F5F5F5]">
      <ScrollArea className="flex-1 min-h-0 overscroll-contain">
        <div className="mx-auto flex w-full max-w-md flex-col gap-4 p-4 pb-8">
          {/* Banner Esito */}
          <Card
            className={cn(
              "py-5 shadow-none border",
              isWin
                ? "bg-[#4DCD5E]/10 border-[#4DCD5E]/40"
                : "bg-[#E53935]/10 border-[#E53935]/40"
            )}
          >
            <CardContent className="px-4 flex flex-col items-center text-center gap-2">
              {isWin ? (
                <Trophy className="size-10 text-[#4DCD5E]" />
              ) : (
                <XCircle className="size-10 text-[#E53935]" />
              )}
              <h1 className="text-xl font-bold">
                {isWin ? "Caso Risolto!" : "Caso Irresolto"}
              </h1>
              <p className="text-xs text-[#7F91A4]">{selectedCase.title}</p>
              {drama?.lastSolutionFeedback && (
                <p className="mt-1 text-xs text-[#F5F5F5] leading-relaxed">
                  {drama.lastSolutionFeedback}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Soluzione Completa */}
          <Card className="bg-[#17212B] border-[#242F3D] py-4 gap-2 shadow-none">
            <CardHeader className="px-4 pb-0">
              <CardTitle className="text-sm font-semibold text-[#2AABEE]">
                La vera storia
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 flex flex-col gap-3">
              <p className="text-sm text-[#F5F5F5] leading-relaxed">
                {fullSolution}
              </p>
              <div className="flex flex-col gap-1.5 border-t border-[#242F3D] pt-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7F91A4]">
                  Punti chiave
                </span>
                {solutionChecklist.map((point, idx) => (
                  <p
                    key={idx}
                    className="text-xs text-[#F5F5F5]/90 leading-relaxed flex gap-2"
                  >
                    <span className="text-[#4DCD5E] font-bold">•</span>
                    <span>{point}</span>
                  </p>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Riepilogo di tutti gli indizi */}
          <Card className="bg-[#17212B] border-[#242F3D] py-4 gap-3 shadow-none">
            <CardHeader className="px-4 pb-0">
              <CardTitle className="text-sm font-semibold">
                Tutti gli indizi del caso
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 flex flex-col gap-2.5">
              {cluesList.map((clue) => {
                const wasLocked = clue.status === "LOCKED";
                return (
                  <div
                    key={clue.id}
                    className={cn(
                      "rounded-xl border p-3 flex flex-col gap-1.5",
                      wasLocked
                        ? "bg-[#0E1621] border-[#F5B041]/30"
                        : "bg-[#1E2C3A] border-[#242F3D]"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col gap-1 min-w-0">
                        <span className="text-xs font-semibold text-[#F5F5F5]">
                          {clue.label}
                        </span>
                        {(clue.clueType === "red_herring" || clue.optional) && (
                          <div className="flex flex-wrap items-center gap-1">
                            {clue.clueType === "red_herring" && (
                              <Badge className="bg-[#E53935]/15 text-[#FF8A80] border-[#E53935]/30 text-[10px]">
                                Falso indizio
                              </Badge>
                            )}
                            {clue.optional && (
                              <Badge className="bg-[#7E57C2]/15 text-[#D1C4E9] border-[#7E57C2]/30 text-[10px]">
                                Indizio extra
                              </Badge>
                            )}
                          </div>
                        )}
                      </div>
                      {wasLocked ? (
                        <Badge className="bg-[#F5B041]/15 text-[#F5B041] border-[#F5B041]/30 text-[10px] gap-1 shrink-0">
                          <Lock className="size-3" />
                          Bloccato
                        </Badge>
                      ) : (
                        <Badge className="bg-[#4DCD5E]/15 text-[#4DCD5E] border-[#4DCD5E]/30 text-[10px] gap-1 shrink-0">
                          <CheckCircle2 className="size-3" />
                          Svelato
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-[#F5F5F5]/85 leading-relaxed">
                      {clue.text}
                    </p>
                    {clue.ownerName && (
                      <p className="text-[10px] text-[#7F91A4]">
                        Assegnato a: {clue.ownerName}
                      </p>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </ScrollArea>

      {isHost && (
        <div className="shrink-0 border-t border-[#242F3D] bg-[#17212B] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-md">
            <Button
              type="button"
              disabled={returning}
              onClick={handleReturn}
              className="w-full h-12 rounded-xl bg-[#2AABEE] text-white hover:bg-[#229ED9] font-semibold text-base"
            >
              <RotateCcw className="size-4 mr-2" />
              {returning ? "Ritorno in Lobby…" : "Torna in Lobby"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
