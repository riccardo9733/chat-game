"use client";

import { FileText, Pin, ShieldAlert, UserCheck, Users } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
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
}

export function CaseRecapModal({
  open,
  onOpenChange,
  drama,
  messages,
  currentPlayerId,
}: CaseRecapModalProps) {
  const initialProofs = messages.filter((m) => m.type === "initial_clue");
  const isInternal = drama.culpritType === "internal";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#17212B] border-[#242F3D] text-[#F5F5F5] max-w-[94vw] sm:max-w-md max-h-[85dvh] flex flex-col p-0 gap-0 rounded-2xl shadow-none overflow-hidden">
        <DialogHeader className="shrink-0 px-4 pt-4 pb-3 border-b border-[#242F3D]">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold text-[#F5F5F5]">
            <FileText className="size-4 text-[#2AABEE] shrink-0" />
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
          </div>
        </DialogHeader>

        <ScrollArea className="flex-1 min-h-0 overscroll-contain">
          <div className="flex flex-col gap-4 p-4">
            {/* Sinossi */}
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

            {/* Prove iniziali fissate */}
            {initialProofs.length > 0 && (
              <section className="flex flex-col gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#7F91A4] flex items-center gap-1.5">
                  <Pin className="size-3.5 text-[#2AABEE]" />
                  Prove iniziali fissate
                </h3>
                <div className="flex flex-col gap-2">
                  {initialProofs.map((proof) => (
                    <div
                      key={proof.id}
                      className="rounded-xl bg-[#1E2C3A] border border-[#2AABEE]/30 p-3 flex flex-col gap-1"
                    >
                      <span className="text-[10px] font-semibold text-[#2AABEE]">
                        {proof.clueLabel ?? "Archivio"}
                      </span>
                      <p className="text-xs text-[#F5F5F5] leading-relaxed">
                        {proof.text}
                      </p>
                      <span className="text-[10px] text-[#7F91A4]">
                        Da: {proof.senderName}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
