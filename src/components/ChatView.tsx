"use client";

import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { getSenderTextColor } from "@/lib/avatar";
import { sendChatMessage } from "@/lib/gameLogic";
import type { MessageDoc } from "@/types/game";
import { cn } from "@/lib/utils";

interface ChatViewProps {
  roomCode: string;
  currentPlayerId: string;
  currentPlayerName: string;
  messages: MessageDoc[];
  teamId?: string | null;
  placeholder?: string;
  emptyMessage?: string;
  onInputFocusChange?: (focused: boolean) => void;
}

function renderMessageText(text: string, currentPlayerName: string) {
  const parts = text.split(/(@[^\s@,.;:!?]+)/g);
  const myTag = `@${currentPlayerName.toLowerCase()}`;

  return parts.map((part, idx) => {
    if (part.startsWith("@")) {
      const isMe = part.toLowerCase() === myTag;
      return (
        <span
          key={idx}
          className={cn(
            "font-semibold rounded px-0.5",
            isMe
              ? "bg-amber-400/25 text-amber-200"
              : "text-sky-300"
          )}
        >
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function formatMessageTime(ts: MessageDoc["createdAt"]): string {
  if (!ts) return "";
  try {
    const date = ts.toDate();
    return date.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export function ChatView({
  roomCode,
  currentPlayerId,
  currentPlayerName,
  messages,
  teamId = null,
  placeholder = "Scrivi un indizio…",
  emptyMessage,
  onInputFocusChange,
}: ChatViewProps) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleMention = (senderName: string) => {
    const tag = `@${senderName} `;
    setText((prev) => (prev.includes(tag) ? prev : `${prev}${prev && !prev.endsWith(" ") ? " " : ""}${tag}`));
    inputRef.current?.focus();
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || sending) return;
    setSending(true);
    setText("");
    try {
      await sendChatMessage(
        roomCode,
        currentPlayerId,
        currentPlayerName,
        clean,
        teamId
      );
    } catch (err) {
      setText(clean);
      toast.error(err instanceof Error ? err.message : "Errore nell'invio del messaggio.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      {/* Area messaggi scrollabile */}
      <div className="chat-wallpaper flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-2">
        {messages.length === 0 ? (
          <div className="mx-auto mt-6 max-w-xs rounded-xl bg-[#182229] px-4 py-3 text-center text-xs text-[#8696a0] shadow">
            {emptyMessage ? (
              emptyMessage
            ) : (
              <>
                Scrivi un indizio sulla tua parola segreta — senza dirla! Tocca
                il nome di un giocatore per menzionarlo con{" "}
                <span className="font-semibold text-[#00a884]">@Nome</span>.
              </>
            )}
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderId === currentPlayerId;
            return (
              <div
                key={msg.id}
                className={cn(
                  "flex w-full",
                  isMine ? "justify-end" : "justify-start"
                )}
              >
                <div
                  className={cn(
                    "max-w-[82%] rounded-2xl px-3 py-2 shadow-sm break-words",
                    isMine
                      ? "bg-[#005c4b] text-[#e9edef] rounded-tr-sm"
                      : "bg-[#202c33] text-[#e9edef] rounded-tl-sm"
                  )}
                >
                  {!isMine && (
                    <button
                      type="button"
                      onClick={() => handleMention(msg.senderName)}
                      className={cn(
                        "mb-0.5 block text-left text-xs font-bold hover:underline",
                        getSenderTextColor(msg.senderId)
                      )}
                    >
                      {msg.senderName}
                    </button>
                  )}
                  <p className="text-[15px] leading-snug whitespace-pre-wrap">
                    {renderMessageText(msg.text, currentPlayerName)}
                  </p>
                  <div className="mt-0.5 text-right text-[10px] text-[#e9edef]/55">
                    {formatMessageTime(msg.createdAt)}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Barra input fissa */}
      <form
        onSubmit={handleSend}
        className="shrink-0 flex items-center gap-2 border-t border-[#2a3942] bg-[#202c33] px-3 py-2"
      >
        <Input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => onInputFocusChange?.(true)}
          onBlur={() => onInputFocusChange?.(false)}
          placeholder={placeholder}
          maxLength={240}
          className="flex-1 h-11 rounded-full bg-[#2a3942] border-transparent text-base text-[#e9edef] placeholder:text-[#8696a0] px-4 focus-visible:ring-[#00a884]"
        />
        <Button
          type="submit"
          size="icon"
          disabled={!text.trim() || sending}
          onMouseDown={(e) => e.preventDefault()}
          aria-label="Invia messaggio"
          className="size-11 shrink-0 rounded-full bg-[#00a884] text-[#0b141a] hover:bg-[#00c49a] disabled:opacity-40"
        >
          <Send className="size-5" />
        </Button>
      </form>
    </div>
  );
}
