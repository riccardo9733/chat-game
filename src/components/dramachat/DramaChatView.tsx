"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Unlock, FileText, Pin, Sparkles } from "lucide-react";
import {
  ChatComposer,
  ChatMessageBubble,
  ChatSystemBubble,
  ChatThread,
  formatChatTime,
} from "@/components/chat";
import { cn } from "@/lib/utils";
import type { DramaCastEntry, DramaMessageDoc } from "@/types/dramaChat";

interface DramaChatViewProps {
  messages: DramaMessageDoc[];
  cast?: DramaCastEntry[];
  currentPlayerId: string;
  unlockedCountForMe: number;
  sending: boolean;
  onSendMessage: (text: string) => Promise<void>;
  onOpenMyClues: () => void;
}

export function DramaChatView({
  messages,
  cast = [],
  currentPlayerId,
  unlockedCountForMe,
  sending,
  onSendMessage,
  onOpenMyClues,
}: DramaChatViewProps) {
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const roleByPlayerId = useMemo(
    () => new Map(cast.map((c) => [c.playerId, c.roleTitle])),
    [cast]
  );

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

      {/* Area Messaggi + Composer galleggiante condivisi stile Telegram */}
      <div className="chat-wallpaper flex flex-1 min-h-0 flex-col">
        <ChatThread>
          {messages.length === 0 && (
            <div className="mx-auto my-6 max-w-xs rounded-xl bg-[#182533]/90 border border-[#242F3D] px-4 py-3 text-center text-xs text-[#7F91A4]">
              Fate domande mirate e confrontate le ipotesi per sbloccare gli
              indizi nascosti!
            </div>
          )}

          {messages.map((msg) => {
            if (msg.type === "system") {
              return (
                <ChatSystemBubble key={msg.id}>
                  <Sparkles className="inline size-3.5 mr-1 text-[#F5B041] -mt-0.5" />
                  {msg.text}
                </ChatSystemBubble>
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
                        {formatChatTime(msg.createdAt)}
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

            return (
              <ChatMessageBubble
                key={msg.id}
                isMine={msg.senderId === currentPlayerId}
                senderId={msg.senderId}
                senderName={msg.senderName}
                senderRole={roleByPlayerId.get(msg.senderId)}
                text={msg.text}
                timestamp={msg.createdAt}
              />
            );
          })}
          <div ref={bottomRef} />
        </ChatThread>

        <ChatComposer
          value={draft}
          onChange={setDraft}
          onSubmit={handleSubmit}
          placeholder="Fai una domanda o un'ipotesi sul caso…"
          maxLength={300}
          sending={sending}
          inputRef={inputRef}
        />
      </div>
    </div>
  );
}
