"use client";

import { useState } from "react";
import {
  CheckCircle2,
  FileText,
  Info,
  Lock,
  Pin,
  Search,
  Send,
  ShieldAlert,
  Unlock,
  User,
  UserCheck,
  Users,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { getAvatarStyle, getInitials } from "@/lib/avatar";
import { formatCulpritTypeLabel } from "@/lib/dramaChatLogic";
import { cn } from "@/lib/utils";
import type { DramaMessageDoc, DramaState } from "@/types/dramaChat";

interface CaseRecapModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  drama: DramaState;
  messages: DramaMessageDoc[];
  currentPlayerId: string;
  onShareClue?: (clueId: string) => Promise<void>;
  onManualUnlockClue?: (clueId: string) => Promise<void>;
}

export function CaseRecapModal({
  open,
  onOpenChange,
  drama,
  messages,
  currentPlayerId,
  onShareClue,
  onManualUnlockClue,
}: CaseRecapModalProps) {
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [manualUnlockId, setManualUnlockId] = useState<string | null>(null);

  const isInternal = drama.culpritType === "internal";
  const myRole = drama.cast.find((c) => c.playerId === currentPlayerId);
  const myClues = Object.values(drama.clues).filter(
    (clue) => clue.ownerId === currentPlayerId
  );
  const collectedProofs = messages.filter(
    (m) => m.type === "initial_clue" || m.type === "shared_clue"
  );

  const handleShare = async (clueId: string) => {
    if (!onShareClue) return;
    setSharingId(clueId);
    try {
      await onShareClue(clueId);
    } finally {
      setSharingId(null);
    }
  };

  const handleManualUnlock = async (clueId: string) => {
    if (!onManualUnlockClue) return;
    setManualUnlockId(clueId);
    try {
      await onManualUnlockClue(clueId);
    } finally {
      setManualUnlockId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#17212B] border-[#242F3D] text-[#F5F5F5] max-w-[94vw] sm:max-w-md max-h-[85dvh] flex flex-col p-0 gap-0 rounded-2xl shadow-none overflow-hidden">
        <DialogHeader className="shrink-0 px-4 pt-4 pb-3 border-b border-[#242F3D]">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold text-[#F5F5F5]">
            <Info className="size-4 text-[#2AABEE] shrink-0" />
            <span className="truncate">{drama.caseTitle}</span>
          </DialogTitle>
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <Badge className="bg-[#0E1621] text-[#2AABEE] border-[#242F3D] text-[10px]">
              {drama.caseCategory}
            </Badge>
            <Badge
              className={cn(
                "text-[10px] gap-1",
                isInternal
                  ? "bg-[#E53935]/15 text-[#FF8A80] border-[#E53935]/30"
                  : "bg-[#2AABEE]/15 text-[#2AABEE] border-[#2AABEE]/30"
              )}
            >
              {isInternal ? (
                <ShieldAlert className="size-3" />
              ) : (
                <UserCheck className="size-3" />
              )}
              {formatCulpritTypeLabel(drama.culpritType)}
            </Badge>
            <Badge className="bg-[#1E2C3A] text-[#7F91A4] border-[#242F3D] text-[10px]">
              {drama.difficulty === "hard" ? "Difficile" : "Facile"}
            </Badge>
          </div>
        </DialogHeader>

        <ScrollArea className="flex-1 min-h-0 overscroll-contain">
          <div className="flex flex-col gap-5 p-4 pb-6">
            {/* Il tuo ruolo */}
            {myRole && (
              <section className="rounded-xl bg-[#0E1621] border border-[#2AABEE]/40 p-3 flex items-start gap-2.5">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#2AABEE]/15 text-[#2AABEE]">
                  <User className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#2AABEE]">
                    Il tuo ruolo
                  </span>
                  <p className="text-sm font-semibold text-[#F5F5F5] leading-snug mt-0.5">
                    {myRole.roleTitle}
                  </p>
                  <p className="text-xs text-[#7F91A4] leading-relaxed mt-0.5">
                    {myRole.publicBio}
                  </p>
                </div>
              </section>
            )}

            {/* I tuoi indizi privati */}
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#7F91A4]">
                  I tuoi indizi privati
                </h3>
                <span className="text-[10px] text-[#7F91A4] tabular-nums">
                  {myClues.length}
                </span>
              </div>

              {myClues.length === 0 ? (
                <div className="rounded-xl bg-[#0E1621] border border-[#242F3D] p-3 flex items-start gap-2.5">
                  <Search className="size-4 shrink-0 text-[#2AABEE] mt-0.5" />
                  <p className="text-xs text-[#7F91A4] leading-relaxed">
                    Non hai indizi privati assegnati: fai domande mirate in chat
                    e collega le prove emerse!
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {myClues.map((clue) => {
                    const isLocked = clue.status === "LOCKED";
                    const isUnlocked = clue.status === "UNLOCKED";
                    const isShared = clue.status === "SHARED";
                    const isEncrypted = isLocked && drama.difficulty === "hard";

                    return (
                      <div
                        key={clue.id}
                        className={cn(
                          "rounded-xl border p-3 flex flex-col gap-2",
                          isUnlocked && "bg-[#1E2C3A] border-[#4DCD5E]",
                          isLocked && "bg-[#0E1621] border-[#242F3D]",
                          isShared && "bg-[#0E1621]/60 border-[#242F3D]/70"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#F5F5F5]">
                            {isEncrypted ? "🔒 Allegato criptato" : clue.label}
                          </span>
                          {isLocked && (
                            <Badge className="bg-[#1E2C3A] text-[#F5B041] border-[#F5B041]/30 gap-1 text-[10px] shrink-0">
                              <Lock className="size-3" />
                              Bloccato
                            </Badge>
                          )}
                          {isUnlocked && (
                            <Badge className="bg-[#4DCD5E]/15 text-[#4DCD5E] border-[#4DCD5E]/40 gap-1 text-[10px] shrink-0">
                              <Unlock className="size-3" />
                              Sbloccato
                            </Badge>
                          )}
                          {isShared && (
                            <Badge className="bg-[#2AABEE]/15 text-[#2AABEE] border-[#2AABEE]/30 gap-1 text-[10px] shrink-0">
                              <CheckCircle2 className="size-3" />
                              In chat
                            </Badge>
                          )}
                        </div>

                        {isEncrypted ? (
                          <p className="text-xs text-[#7F91A4] leading-relaxed">
                            Resta criptato finché qualcuno in chat non fa la
                            domanda o l&apos;ipotesi giusta.
                          </p>
                        ) : (
                          <p
                            className={cn(
                              "text-xs leading-relaxed",
                              isShared ? "text-[#7F91A4]" : "text-[#F5F5F5]"
                            )}
                          >
                            {clue.text}
                          </p>
                        )}

                        {isLocked && drama.difficulty === "easy" && (
                          <p className="text-[10px] text-[#7F91A4]">
                            🔒 Si sblocca e si inoltra automaticamente quando
                            arriva la domanda giusta.
                          </p>
                        )}

                        {isLocked && onManualUnlockClue && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={manualUnlockId === clue.id}
                            onClick={() => handleManualUnlock(clue.id)}
                            className="w-full h-8 rounded-lg bg-[#1E2C3A] border-[#F5B041]/40 text-[#F5B041] hover:bg-[#F5B041]/15 font-medium text-[11px]"
                          >
                            <Unlock className="size-3.5 mr-1.5" />
                            {manualUnlockId === clue.id
                              ? "Sblocco e inoltro…"
                              : "Sblocca manualmente (se l'AI non capisce)"}
                          </Button>
                        )}

                        {isUnlocked && onShareClue && (
                          <Button
                            type="button"
                            size="sm"
                            disabled={sharingId === clue.id}
                            onClick={() => handleShare(clue.id)}
                            className="w-full h-9 rounded-lg bg-[#4DCD5E] text-[#0E1621] hover:bg-[#4DCD5E]/90 font-semibold text-xs"
                          >
                            <Send className="size-3.5 mr-1.5" />
                            {sharingId === clue.id
                              ? "Inoltro…"
                              : "Inoltra in chat"}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Descrizione del caso */}
            <section className="flex flex-col gap-1.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#7F91A4]">
                Descrizione del caso
              </h3>
              <p className="rounded-xl bg-[#0E1621] border border-[#242F3D] p-3 text-xs text-[#F5F5F5] leading-relaxed">
                {drama.interpolatedSynopsis}
              </p>
            </section>

            {/* Il Cast (Chi è Chi) */}
            <section className="flex flex-col gap-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#7F91A4] flex items-center gap-1.5">
                <Users className="size-3.5" />
                Chi è Chi ({drama.cast.length})
              </h3>
              <div className="flex flex-col gap-1.5">
                {drama.cast.map((member) => {
                  const isMe = member.playerId === currentPlayerId;
                  return (
                    <div
                      key={member.playerId}
                      className={cn(
                        "flex items-start gap-2.5 rounded-xl border p-2.5",
                        isMe
                          ? "bg-[#2B5278]/25 border-[#2AABEE]/45"
                          : "bg-[#1E2C3A] border-[#242F3D]"
                      )}
                    >
                      <Avatar className="size-8 shrink-0 mt-0.5">
                        <AvatarFallback
                          style={getAvatarStyle(member.playerId)}
                          className="text-[10px] font-bold"
                        >
                          {getInitials(member.nickname)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center flex-wrap gap-1.5">
                          <span className="text-xs font-semibold text-[#F5F5F5]">
                            {member.nickname}
                          </span>
                          {isMe && (
                            <Badge className="bg-[#2AABEE]/20 text-[#2AABEE] border-[#2AABEE]/40 text-[9px] px-1.5 py-0 leading-4">
                              Tu
                            </Badge>
                          )}
                          <span className="text-[11px] font-medium text-[#2AABEE]">
                            — {member.roleTitle}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#7F91A4] leading-snug">
                          {member.publicBio}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Prove raccolte */}
            {collectedProofs.length > 0 && (
              <section className="flex flex-col gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#7F91A4] flex items-center gap-1.5">
                  <Pin className="size-3.5 text-[#2AABEE]" />
                  Prove raccolte ({collectedProofs.length})
                </h3>
                <div className="flex flex-col gap-2">
                  {collectedProofs.map((proof) => {
                    const isInitial = proof.type === "initial_clue";
                    return (
                      <div
                        key={proof.id}
                        className={cn(
                          "rounded-xl bg-[#1E2C3A] border p-3 flex flex-col gap-1",
                          isInitial
                            ? "border-[#2AABEE]/30"
                            : "border-[#4DCD5E]/30"
                        )}
                      >
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                          {isInitial ? (
                            <Pin className="size-3 text-[#2AABEE]" />
                          ) : (
                            <FileText className="size-3 text-[#4DCD5E]" />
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
                        <span className="text-[10px] text-[#7F91A4]">
                          {isInitial
                            ? `Da: ${proof.senderName}`
                            : `Condiviso da: ${proof.senderName}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
