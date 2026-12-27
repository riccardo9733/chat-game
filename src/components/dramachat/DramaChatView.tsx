"use client";

import { useEffect, useRef, useState } from "react";
import { Send, Unlock, FileText, Pin, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { getAvatarStyle, getInitials } from "@/lib/avatar";
import { cn } from "@/lib/utils";
import type { DramaMessageDoc } from "@/types/dramaChat";

interface DramaChatViewProps {
  messages: DramaMessageDoc[];
  currentPlayerId: string;
  unlockedCountForMe: number;
  sending: boolean;
  onSendMessage: (text: string) => Promise<void>;
  onOpenMyClues: () => void;
}

function formatMsgTime(ts: DramaMessageDoc["createdAt"]): string {
  if (!ts) return "";
  try {
    return ts.toDate().toLocaleTimeString("it-IT", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function DramaChatView({
  messages,
  currentPlayerId,
  unlockedCountForMe,
  sending,
  onSendMessage,
  onOpenMyClues,
}: DramaChatViewProps) {
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;
    setDraft("");
    await onSendMessage(clean);
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      {/* Banner indizio appena sbloccato */}
      {unlockedCountForMe > 0 && (
        <button
          type="button"
          onClick={onOpenMyClues}
          className="shrink-0 flex items-center justify-between gap-2 bg-[#4DCD5E]/15 border-b border-[#4DCD5E]/40 px-3 py-2 text-left transition-colors hover:bg-[#4DCD5E]/20"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Unlock className="size-4 shrink-0 text-[#4DCD5E]" />
            <span className="truncate text-xs font-semibold text-[#4DCD5E]">
              {unlockedCountForMe === 1
                ? "Hai sbloccato un indizio! Tocca per inoltrarlo in chat."
                : `Hai ${unlockedCountForMe} indizi sbloccati pronti da inoltrare!`}
            </span>
          </div>
          <span className="shrink-0 rounded-full bg-[#4DCD5E] px-2 py-0.5 text-[10px] font-bold text-[#0E1621]">
            Apri
          </span>
        </button>
      )}

      {/* Area Messaggi */}
      <div className="chat-wallpaper flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2.5">
          {messages.length === 0 && (
            <div className="mx-auto my-6 max-w-xs rounded-xl bg-[#182533]/90 border border-[#242F3D] px-4 py-3 text-center text-xs text-[#7F91A4]">
              Fate domande mirate e confrontate le ipotesi per sbloccare gli
              indizi nascosti!
            </div>
          )}

          {messages.map((msg) => {
            if (msg.type === "system") {
              return (
                <div key={msg.id} className="flex justify-center my-0.5">
                  <div className="max-w-[92%] rounded-xl bg-[#1E2C3A]/95 border border-[#F5B041]/30 px-3 py-2 text-center text-xs text-[#F5F5F5] leading-relaxed">
                    <Sparkles className="inline size-3.5 mr-1 text-[#F5B041] -mt-0.5" />
                    {msg.text}
                  </div>
                </div>
              );
            }

            if (msg.type === "initial_clue" || msg.type === "shared_clue") {
              const isInitial = msg.type === "initial_clue";
              return (
                <div key={msg.id} className="flex justify-center my-1">
                  <div
                    className={cn(
                      "w-full max-w-[94%] rounded-2xl border p-3 bg-[#1E2C3A]",
                      isInitial
                        ? "border-[#2AABEE]/40"
                        : "border-[#4DCD5E]/45"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                          isInitial
                            ? "bg-[#2AABEE]/15 text-[#2AABEE]"
                            : "bg-[#4DCD5E]/15 text-[#4DCD5E]"
                        )}
                      >
                        {isInitial ? (
                          <Pin className="size-3" />
                        ) : (
                          <FileText className="size-3" />
                        )}
                        {msg.clueLabel ??
                          (isInitial ? "Archivio / Prova Iniziale" : "Prova condivisa")}
                      </span>
                      <span className="text-[10px] text-[#7F91A4] tabular-nums">
                        {formatMsgTime(msg.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-[#F5F5F5] leading-relaxed">
                      {msg.text}
                    </p>
                    <p className="mt-1.5 text-[11px] text-[#7F91A4]">
                      {isInitial
                        ? `Da: ${msg.senderName}`
                        : `Inoltrato da: ${msg.senderName}`}
                    </p>
                  </div>
                </div>
              );
            }

            const isMine = msg.senderId === currentPlayerId;
            return (
              <div
                key={msg.id}
                className={cn(
                  "flex items-end gap-2",
                  isMine ? "justify-end" : "justify-start"
                )}
              >
                {!isMine && (
                  <Avatar className="size-7 shrink-0 mb-0.5">
                    <AvatarFallback
                      style={getAvatarStyle(msg.senderId)}
                      className="text-[10px] font-bold"
                    >
                      {getInitials(msg.senderName)}
                    </AvatarFallback>
                  </Avatar>
                )}
                <div
                  className={cn(
                    "max-w-[78%] rounded-2xl px-3 py-2 text-sm leading-relaxed",
                    isMine
                      ? "bg-[#2B5278] text-[#F5F5F5] rounded-br-sm"
                      : "bg-[#182533] text-[#F5F5F5] border border-[#242F3D]/60 rounded-bl-sm"
                  )}
                >
                  {!isMine && (
                    <p className="text-[11px] font-semibold text-[#2AABEE] mb-0.5 leading-tight">
                      {msg.senderName}
                    </p>
                  )}
                  <p className="break-words whitespace-pre-wrap">{msg.text}</p>
                  <p
                    className={cn(
                      "mt-1 text-[10px] text-right tabular-nums leading-none",
                      isMine ? "text-[#B8D4EE]/80" : "text-[#7F91A4]"
                    )}
                  >
                    {formatMsgTime(msg.createdAt)}
                  </p>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="shrink-0 bg-[#17212B] border-t border-[#242F3D] px-2.5 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="mx-auto flex w-full max-w-2xl items-center gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Fai una domanda o un'ipotesi sul caso…"
            maxLength={300}
            className="h-11 rounded-full bg-[#0E1621] border-[#242F3D] px-4 text-base text-[#F5F5F5] placeholder:text-[#7F91A4] focus-visible:ring-[#2AABEE]"
          />
          <Button
            type="submit"
            size="icon"
            disabled={!draft.trim() || sending}
            aria-label="Invia messaggio"
            className="size-11 shrink-0 rounded-full bg-[#2AABEE] text-white hover:bg-[#229ED9] disabled:opacity-45"
          >
            <Send className="size-5" />
          </Button>
        </div>
      </form>
    </div>
  );
}
