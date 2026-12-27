"use client";

import { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  EyeOff,
  FileText,
  Gavel,
  Lightbulb,
  Lock,
  LogOut,
  MessageCircle,
  MoreVertical,
  Pin,
  Search,
  Send,
  ShieldAlert,
  Unlock,
  User,
  UserCheck,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCountdown, getAvatarStyle, getInitials } from "@/lib/avatar";
import { formatCulpritTypeLabel } from "@/lib/dramaChatLogic";
import { cn } from "@/lib/utils";
import {
  DRAMA_CONSTANTS,
  type DramaMessageDoc,
  type DramaState,
} from "@/types/dramaChat";

export type CaseInfoTab = "membri" | "indizi" | "prove" | "caso";

interface CaseRecapModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  drama: DramaState;
  messages: DramaMessageDoc[];
  currentPlayerId: string;
  privateBriefing?: string | null;
  hostId?: string;
  isHost?: boolean;
  remainingMs?: number;
  hintCooldownSec?: number;
  hintBusy?: boolean;
  initialTab?: CaseInfoTab;
  onShareClue?: (clueId: string) => Promise<void>;
  onManualUnlockClue?: (clueId: string) => Promise<void>;
  onRequestHint?: () => void;
  onOpenSolve?: () => void;
  onOpenExit?: () => void;
}

export function CaseRecapModal({
  open,
  onOpenChange,
  drama,
  messages,
  currentPlayerId,
  privateBriefing,
  hostId,
  isHost = false,
  remainingMs = 0,
  hintCooldownSec = 0,
  hintBusy = false,
  initialTab = "membri",
  onShareClue,
  onManualUnlockClue,
  onRequestHint,
  onOpenSolve,
  onOpenExit,
}: CaseRecapModalProps) {
  const [activeTab, setActiveTab] = useState<CaseInfoTab>(initialTab);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [manualUnlockId, setManualUnlockId] = useState<string | null>(null);

  if (!open) return null;

  const isInternal = drama.culpritType === "internal";
  const myRole = drama.cast.find((c) => c.playerId === currentPlayerId);
  const allClues = Object.values(drama.clues);
  const revealedCount = allClues.filter((c) => c.status !== "LOCKED").length;
  const totalClues = allClues.length;
  const myClues = allClues.filter(
    (clue) =>
      clue.ownerId === currentPlayerId &&
      !(clue.visibility === "public_confrontation" && clue.status === "LOCKED")
  );
  const unlockedForMeCount = myClues.filter(
    (clue) => clue.status === "UNLOCKED"
  ).length;
  const collectedProofs = messages.filter(
    (m) =>
      m.type === "shared_clue" ||
      m.type === "initial_clue" ||
      m.type === "confrontation"
  );
  const lowTime = remainingMs > 0 && remainingMs < 60_000;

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

  const tabs: { id: CaseInfoTab; label: string; count?: number; highlight?: boolean }[] = [
    { id: "membri", label: "Membri" },
    {
      id: "indizi",
      label: "Indizi",
      count: unlockedForMeCount > 0 ? unlockedForMeCount : myClues.length || undefined,
      highlight: unlockedForMeCount > 0,
    },
    {
      id: "prove",
      label: "Prove",
      count: collectedProofs.length > 0 ? collectedProofs.length : undefined,
    },
    { id: "caso", label: "Caso" },
  ];

  const hintDisabled = drama.hintsLeft <= 0 || hintCooldownSec > 0 || hintBusy;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Info su ${drama.caseTitle}`}
      className="fixed inset-0 z-50 flex flex-col bg-[#0E1621] text-[#F5F5F5] animate-in fade-in duration-150"
    >
      {/* Top bar stile Telegram: freccia indietro + menu contestuale */}
      <div className="shrink-0 flex items-center justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          aria-label="Torna alla chat"
          className="flex size-10 items-center justify-center rounded-full bg-[#1C2836] text-[#F5F5F5] transition-colors hover:bg-[#243447]"
        >
          <ArrowLeft className="size-5" />
        </button>

        {onOpenExit && (
          <button
            type="button"
            onClick={onOpenExit}
            aria-label="Altre opzioni"
            className="flex size-10 items-center justify-center rounded-full bg-[#1C2836] text-[#F5F5F5] transition-colors hover:bg-[#243447]"
          >
            <MoreVertical className="size-5" />
          </button>
        )}
      </div>

      {/* Contenuto scrollabile full-screen */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <div className="mx-auto flex w-full max-w-md flex-col px-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
          {/* Hero gruppo centrato stile Telegram */}
          <div className="flex flex-col items-center text-center pt-1 pb-5">
            <Avatar className="size-24 mb-3 ring-2 ring-[#242F3D]">
              <AvatarFallback
                style={getAvatarStyle(drama.caseId)}
                className="text-2xl font-bold tracking-tight"
              >
                {getInitials(drama.caseTitle)}
              </AvatarFallback>
            </Avatar>
            <h2 className="text-xl font-bold tracking-tight text-[#F5F5F5] px-2 leading-tight">
              {drama.caseTitle}
            </h2>
            <p className="mt-1 text-sm text-[#7F91A4] flex items-center gap-1.5">
              <span>{drama.cast.length} membri</span>
              {remainingMs > 0 && (
                <>
                  <span>·</span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 tabular-nums",
                      lowTime && "text-[#E53935] font-semibold animate-pulse"
                    )}
                  >
                    <Clock className="size-3.5" />
                    {formatCountdown(remainingMs)}
                  </span>
                </>
              )}
            </p>
          </div>

          {/* Riga 3 bottoni azione arrotondati stile Telegram */}
          <div className="grid grid-cols-3 gap-2.5 mb-3">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-[#17212B] py-3 px-2 text-[#F5F5F5] transition-colors hover:bg-[#1E2C3A]"
            >
              <MessageCircle className="size-5 text-[#F5F5F5]" />
              <span className="text-[11px] font-medium">Messaggio</span>
            </button>

            {isHost && onRequestHint ? (
              <button
                type="button"
                disabled={hintDisabled}
                onClick={onRequestHint}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-[#17212B] py-3 px-2 text-[#F5F5F5] transition-colors hover:bg-[#1E2C3A] disabled:opacity-45"
              >
                <Lightbulb className="size-5 text-[#F5B041]" />
                <span className="text-[11px] font-medium tabular-nums">
                  {hintCooldownSec > 0
                    ? `Dritta (${hintCooldownSec}s)`
                    : `Dritta (${drama.hintsLeft})`}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab("indizi")}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-[#17212B] py-3 px-2 text-[#F5F5F5] transition-colors hover:bg-[#1E2C3A]"
              >
                <Unlock
                  className={cn(
                    "size-5",
                    unlockedForMeCount > 0 ? "text-[#4DCD5E]" : "text-[#2AABEE]"
                  )}
                />
                <span className="text-[11px] font-medium">
                  {unlockedForMeCount > 0
                    ? `Indizi (${unlockedForMeCount})`
                    : "Indizi"}
                </span>
              </button>
            )}

            {isHost && onOpenSolve ? (
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onOpenSolve();
                }}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-[#17212B] py-3 px-2 text-[#F5F5F5] transition-colors hover:bg-[#1E2C3A]"
              >
                <Gavel className="size-5 text-[#2AABEE]" />
                <span className="text-[11px] font-medium">Chiudi caso</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenExit}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-[#17212B] py-3 px-2 text-[#F5F5F5] transition-colors hover:bg-[#1E2C3A]"
              >
                <LogOut className="size-5 text-[#F5F5F5]" />
                <span className="text-[11px] font-medium">Lascia</span>
              </button>
            )}
          </div>

          {/* Card "Il tuo ruolo" compatta con briefing privato "Solo per te" */}
          {myRole && (
            <div className="mb-4 flex flex-col gap-2.5 rounded-2xl bg-[#17212B] px-3.5 py-3">
              <div className="flex items-start gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#2AABEE]/15 text-[#2AABEE]">
                  <User className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#F5F5F5] truncate">
                    {myRole.roleTitle}
                  </p>
                  <p className="text-[11px] text-[#7F91A4] leading-snug mt-0.5">
                    {myRole.publicBio}
                  </p>
                </div>
                <Badge className="shrink-0 bg-[#0E1621] text-[#2AABEE] border-[#242F3D] text-[10px]">
                  Tu
                </Badge>
              </div>
              {privateBriefing && (
                <div className="rounded-xl bg-[#0E1621] border border-[#2AABEE]/25 px-3 py-2">
                  <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#2AABEE] mb-1">
                    <EyeOff className="size-3" />
                    Solo per te
                  </p>
                  <p className="text-[11px] text-[#F5F5F5]/90 leading-relaxed">
                    {privateBriefing}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Barra Tab pill stile Telegram */}
          <div className="mb-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-[#243447] text-[#52B5F7]"
                      : "text-[#7F91A4] hover:text-[#F5F5F5] hover:bg-[#17212B]"
                  )}
                >
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0 text-[10px] font-bold tabular-nums leading-4",
                        tab.highlight
                          ? "bg-[#4DCD5E] text-[#0E1621]"
                          : active
                            ? "bg-[#2AABEE]/20 text-[#52B5F7]"
                            : "bg-[#1E2C3A] text-[#7F91A4]"
                      )}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Contenuto Tab: MEMBRI */}
          {activeTab === "membri" && (
            <div className="rounded-2xl bg-[#17212B] overflow-hidden divide-y divide-[#242F3D]/70">
              {drama.cast.map((member) => {
                const isMe = member.playerId === currentPlayerId;
                const isMemberHost = hostId === member.playerId;
                return (
                  <div
                    key={member.playerId}
                    className="flex items-center gap-3 px-3.5 py-2.5"
                  >
                    <Avatar className="size-10 shrink-0">
                      <AvatarFallback
                        style={getAvatarStyle(member.playerId)}
                        className="text-xs font-bold"
                      >
                        {getInitials(member.nickname)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-[#F5F5F5] truncate">
                          {member.nickname}
                        </span>
                        {isMe && (
                          <span className="text-[10px] font-medium text-[#2AABEE]">
                            (tu)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#7F91A4] truncate">
                        {member.roleTitle}
                      </p>
                    </div>
                    {isMemberHost && (
                      <span className="shrink-0 rounded-full bg-[#7E57C2]/20 px-2.5 py-0.5 text-[11px] font-medium text-[#B39DDB]">
                        Host
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Contenuto Tab: INDIZI */}
          {activeTab === "indizi" && (
            <div className="flex flex-col gap-2.5">
              {myClues.length === 0 ? (
                <div className="rounded-2xl bg-[#17212B] p-4 flex items-start gap-3">
                  <Search className="size-5 shrink-0 text-[#2AABEE] mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-[#F5F5F5]">
                      Nessun indizio privato
                    </p>
                    <p className="mt-1 text-xs text-[#7F91A4] leading-relaxed">
                      Fai domande mirate in chat e collega le prove che emergono
                      dagli altri giocatori!
                    </p>
                  </div>
                </div>
              ) : (
                myClues.map((clue) => {
                  const isLocked = clue.status === "LOCKED";
                  const isUnlocked = clue.status === "UNLOCKED";
                  const isShared = clue.status === "SHARED";
                  const isEncrypted = isLocked && drama.difficulty === "hard";

                  return (
                    <div
                      key={clue.id}
                      className={cn(
                        "rounded-2xl border p-3.5 flex flex-col gap-2",
                        isUnlocked && "bg-[#17212B] border-[#4DCD5E]/70",
                        isLocked && "bg-[#17212B] border-[#242F3D]",
                        isShared && "bg-[#17212B]/70 border-[#242F3D]/60"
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
                          Si sblocca automaticamente quando arriva la domanda
                          giusta.
                        </p>
                      )}

                      {isLocked &&
                        onManualUnlockClue &&
                        clue.visibility !== "public_confrontation" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={manualUnlockId === clue.id}
                          onClick={() => handleManualUnlock(clue.id)}
                          className="w-full h-9 rounded-xl bg-[#1E2C3A] border-[#F5B041]/40 text-[#F5B041] hover:bg-[#F5B041]/15 font-medium text-xs"
                        >
                          <Unlock className="size-3.5 mr-1.5" />
                          {manualUnlockId === clue.id
                            ? "Sblocco e inoltro…"
                            : "Sblocca manualmente"}
                        </Button>
                      )}

                      {isUnlocked && onShareClue && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={sharingId === clue.id}
                          onClick={() => handleShare(clue.id)}
                          className="w-full h-9 rounded-xl bg-[#4DCD5E] text-[#0E1621] hover:bg-[#4DCD5E]/90 font-semibold text-xs"
                        >
                          <Send className="size-3.5 mr-1.5" />
                          {sharingId === clue.id
                            ? "Inoltro…"
                            : "Inoltra in chat"}
                        </Button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Contenuto Tab: PROVE */}
          {activeTab === "prove" && (
            <div className="flex flex-col gap-2.5">
              {collectedProofs.length === 0 ? (
                <div className="rounded-2xl bg-[#17212B] p-4 text-center text-xs text-[#7F91A4]">
                  Nessuna prova ancora emersa in chat.
                </div>
              ) : (
                <div className="rounded-2xl bg-[#17212B] overflow-hidden divide-y divide-[#242F3D]/70">
                  {collectedProofs.map((proof) => {
                    const isInitial = proof.type === "initial_clue";
                    return (
                      <div key={proof.id} className="p-3.5 flex flex-col gap-1">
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
                            {proof.clueLabel ??
                              (isInitial ? "Prova iniziale" : "Prova condivisa")}
                          </span>
                        </div>
                        <p className="text-xs text-[#F5F5F5] leading-relaxed">
                          {proof.text}
                        </p>
                        <span className="text-[10px] text-[#7F91A4]">
                          {isInitial
                            ? `Da: ${proof.senderName}`
                            : proof.type === "confrontation"
                              ? "Svolta nel caso"
                              : `Condiviso da: ${proof.senderName}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Contenuto Tab: CASO */}
          {activeTab === "caso" && (
            <div className="flex flex-col gap-3">
              {/* Stats compatte */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl bg-[#17212B] p-3 text-center">
                  <p className="text-base font-bold tabular-nums text-[#F5B041]">
                    {drama.attemptsLeft}/{DRAMA_CONSTANTS.MAX_ATTEMPTS}
                  </p>
                  <p className="text-[10px] text-[#7F91A4] mt-0.5">Tentativi</p>
                </div>
                <div className="rounded-2xl bg-[#17212B] p-3 text-center">
                  <p className="text-base font-bold tabular-nums text-[#4DCD5E]">
                    {revealedCount}/{totalClues}
                  </p>
                  <p className="text-[10px] text-[#7F91A4] mt-0.5">Indizi</p>
                </div>
                <div className="rounded-2xl bg-[#17212B] p-3 text-center">
                  <p className="text-base font-bold tabular-nums text-[#2AABEE]">
                    {drama.hintsLeft}/{DRAMA_CONSTANTS.MAX_HINTS}
                  </p>
                  <p className="text-[10px] text-[#7F91A4] mt-0.5">Dritte</p>
                </div>
              </div>

              {/* Badge categoria/tipo/difficoltà */}
              <div className="rounded-2xl bg-[#17212B] p-3.5 flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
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

                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#7F91A4] mb-1">
                    Descrizione
                  </h3>
                  <p className="text-xs text-[#F5F5F5] leading-relaxed">
                    {drama.interpolatedSynopsis}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
