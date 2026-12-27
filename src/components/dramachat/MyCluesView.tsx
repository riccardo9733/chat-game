"use client";

import { useState } from "react";
import {
  CheckCircle2,
  EyeOff,
  FileText,
  Lock,
  Pin,
  Search,
  Send,
  Unlock,
  User,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import type { DramaMessageDoc, DramaState } from "@/types/dramaChat";

interface MyCluesViewProps {
  drama: DramaState;
  messages: DramaMessageDoc[];
  currentPlayerId: string;
  privateBriefing?: string | null;
  onShareClue: (clueId: string) => Promise<void>;
}

export function MyCluesView({
  drama,
  messages,
  currentPlayerId,
  privateBriefing,
  onShareClue,
}: MyCluesViewProps) {
  const [sharingId, setSharingId] = useState<string | null>(null);

  const myRole = drama.cast.find((c) => c.playerId === currentPlayerId);
  const myClues = Object.values(drama.clues).filter(
    (clue) =>
      clue.ownerId === currentPlayerId &&
      !(clue.visibility === "public_confrontation" && clue.status === "LOCKED")
  );

  const collectedProofs = messages.filter(
    (m) => m.type === "shared_clue" || m.type === "confrontation"
  );

  const handleShare = async (clueId: string) => {
    setSharingId(clueId);
    try {
      await onShareClue(clueId);
    } finally {
      setSharingId(null);
    }
  };

  return (
    <ScrollArea className="flex-1 min-h-0 overscroll-contain bg-[#0E1621]">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 p-4 pb-8">
        {/* Mini-card del proprio ruolo */}
        {myRole && (
          <Card className="bg-[#17212B] border-[#2AABEE]/40 py-3 shadow-none">
            <CardContent className="px-3.5 flex items-start gap-2.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#2AABEE]/15 text-[#2AABEE]">
                <User className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#2AABEE]">
                    Il tuo ruolo
                  </span>
                </div>
                <p className="text-sm font-semibold text-[#F5F5F5] leading-snug mt-0.5">
                  {myRole.roleTitle}
                </p>
                <p className="text-xs text-[#7F91A4] leading-relaxed mt-0.5">
                  {myRole.publicBio}
                </p>
                {privateBriefing && (
                  <div className="mt-2 rounded-xl bg-[#0E1621] border border-[#2AABEE]/25 px-3 py-2">
                    <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#2AABEE] mb-0.5">
                      <EyeOff className="size-3" />
                      Solo per te
                    </p>
                    <p className="text-xs text-[#F5F5F5]/90 leading-relaxed">
                      {privateBriefing}
                    </p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Sezione: I Miei Indizi */}
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#7F91A4]">
              I tuoi indizi privati
            </h2>
            <Badge className="bg-[#1E2C3A] text-[#7F91A4] border-[#242F3D] text-[10px]">
              {drama.difficulty === "hard" ? "Difficile" : "Facile"}
            </Badge>
          </div>

          {myClues.length === 0 ? (
            <Card className="bg-[#17212B] border-[#242F3D] py-4 shadow-none">
              <CardContent className="px-4 flex items-start gap-3">
                <Search className="size-5 shrink-0 text-[#2AABEE] mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[#F5F5F5]">
                    Sei un Investigatore
                  </p>
                  <p className="mt-1 text-xs text-[#7F91A4] leading-relaxed">
                    Non hai indizi privati assegnati: il tuo ruolo è fare domande
                    mirate in chat, collegare le prove raccolte e smontare i
                    falsi sospetti!
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="flex flex-col gap-2.5">
              {myClues.map((clue) => {
                const isLocked = clue.status === "LOCKED";
                const isUnlocked = clue.status === "UNLOCKED";
                const isShared = clue.status === "SHARED";
                const isEncrypted = isLocked && drama.difficulty === "hard";

                return (
                  <Card
                    key={clue.id}
                    className={cn(
                      "py-3.5 shadow-none border transition-colors",
                      isUnlocked && "bg-[#17212B] border-[#4DCD5E]",
                      isLocked && "bg-[#17212B] border-[#242F3D]",
                      isShared && "bg-[#17212B]/60 border-[#242F3D]/70"
                    )}
                  >
                    <CardContent className="px-3.5 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#F5F5F5]">
                          {isEncrypted ? "🔒 Allegato criptato" : clue.label}
                        </span>
                        {isLocked && (
                          <Badge className="bg-[#1E2C3A] text-[#F5B041] border-[#F5B041]/30 gap-1 text-[10px]">
                            <Lock className="size-3" />
                            Bloccato
                          </Badge>
                        )}
                        {isUnlocked && (
                          <Badge className="bg-[#4DCD5E]/15 text-[#4DCD5E] border-[#4DCD5E]/40 gap-1 text-[10px]">
                            <Unlock className="size-3" />
                            Sbloccato
                          </Badge>
                        )}
                        {isShared && (
                          <Badge className="bg-[#2AABEE]/15 text-[#2AABEE] border-[#2AABEE]/30 gap-1 text-[10px]">
                            <CheckCircle2 className="size-3" />
                            Condiviso in chat
                          </Badge>
                        )}
                      </div>

                      {isEncrypted ? (
                        <div className="rounded-xl bg-[#0E1621] border border-dashed border-[#242F3D] px-3 py-3 text-xs text-[#7F91A4] leading-relaxed">
                          Questo allegato resta criptato finché qualcuno in chat
                          non fa la domanda o l&apos;ipotesi giusta.
                        </div>
                      ) : (
                        <p
                          className={cn(
                            "text-sm leading-relaxed",
                            isShared ? "text-[#7F91A4]" : "text-[#F5F5F5]"
                          )}
                        >
                          {clue.text}
                        </p>
                      )}

                      {isLocked && drama.difficulty === "easy" && (
                        <p className="text-[11px] text-[#7F91A4]">
                          🔒 In attesa della domanda giusta. Guida la chat senza
                          fare spoiler!
                        </p>
                      )}

                      {isUnlocked && (
                        <>
                          {clue.unlockedByName && (
                            <p className="text-[11px] text-[#4DCD5E]">
                              Sbloccato grazie a {clue.unlockedByName}
                            </p>
                          )}
                          <Button
                            type="button"
                            disabled={sharingId === clue.id}
                            onClick={() => handleShare(clue.id)}
                            className="w-full h-10 rounded-xl bg-[#4DCD5E] text-[#0E1621] hover:bg-[#4DCD5E]/90 font-semibold text-sm"
                          >
                            <Send className="size-4 mr-2" />
                            {sharingId === clue.id
                              ? "Inoltro…"
                              : "Inoltra in chat come prova"}
                          </Button>
                        </>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        {/* Sezione: Prove Raccolte */}
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#7F91A4]">
              Prove raccolte
            </h2>
            <span className="text-[11px] text-[#7F91A4] tabular-nums">
              {collectedProofs.length}
            </span>
          </div>

          {collectedProofs.length === 0 ? (
            <p className="text-xs text-[#7F91A4] rounded-xl bg-[#17212B] border border-[#242F3D] px-3.5 py-3">
              Nessuna prova ancora emersa in chat.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {collectedProofs.map((proof) => {
                const isInitial = proof.type === "initial_clue";
                return (
                  <Card
                    key={proof.id}
                    className={cn(
                      "bg-[#1E2C3A] py-3 shadow-none border",
                      isInitial
                        ? "border-[#2AABEE]/30"
                        : "border-[#4DCD5E]/30"
                    )}
                  >
                    <CardContent className="px-3.5 flex flex-col gap-1.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                        {isInitial ? (
                          <Pin className="size-3.5 text-[#2AABEE]" />
                        ) : (
                          <FileText className="size-3.5 text-[#4DCD5E]" />
                        )}
                        <span
                          className={
                            isInitial ? "text-[#2AABEE]" : "text-[#4DCD5E]"
                          }
                        >
                          {proof.clueLabel ?? "Prova"}
                        </span>
                      </div>
                      <p className="text-xs text-[#F5F5F5] leading-relaxed">
                        {proof.text}
                      </p>
                      <p className="text-[10px] text-[#7F91A4]">
                        {isInitial
                          ? `Da: ${proof.senderName}`
                          : `Condiviso da: ${proof.senderName}`}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </ScrollArea>
  );
}
