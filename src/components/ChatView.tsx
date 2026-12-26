"use client";

import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { getPlayerHexColor } from "@/lib/avatar";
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
            "font-semibold rounded px-1",
            isMe
              ? "bg-[#F5B041]/20 text-[#F5B041]"
              : "bg-[#2AABEE]/15 text-[#64B5F6]"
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
    setText((prev) =>
      prev.includes(tag)
        ? prev
        : `${prev}${prev && !prev.endsWith(" ") ? " " : ""}${tag}`
    );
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
      <div className="chat-wallpaper flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-1.5">
        {messages.length === 0 ? (
          <div className="mx-auto mt-6 max-w-xs rounded-full bg-[#182533]/80 px-4 py-2 text-center text-xs text-[#7F91A4]">
            {emptyMessage ? (
              emptyMessage
            ) : (
              <>
                Scrivi un indizio senza dire la parola. Tocca un nome per{" "}
                <span className="font-semibold text-[#64B5F6]">@menzionare</span>.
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
                    "max-w-[82%] px-3 py-1.5 break-words",
                    isMine
                      ? "ml-auto rounded-2xl rounded-br-sm bg-[#2B5278] text-[#F5F5F5]"
                      : "mr-auto rounded-2xl rounded-bl-sm bg-[#182533] text-[#F5F5F5]"
                  )}
                >
                  {!isMine && (
                    <button
                      type="button"
                      onClick={() => handleMention(msg.senderName)}
                      style={{ color: getPlayerHexColor(msg.senderId) }}
                      className="mb-0.5 block text-left text-[13px] font-semibold leading-tight hover:underline"
                    >
                      {msg.senderName}
                    </button>
                  )}
                  <p className="text-[15px] leading-[1.35] whitespace-pre-wrap">
                    {renderMessageText(msg.text, currentPlayerName)}
                    <span className="float-right ml-2 mt-1 text-[11px] leading-none text-[#7F91A4]/90 tabular-nums">
                      {formatMessageTime(msg.createdAt)}
                    </span>
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer stile Telegram */}
      <form
        onSubmit={handleSend}
        className="shrink-0 flex items-center gap-2 border-t border-[#242F3D] bg-[#17212B] px-3 py-2"
      >
        <Input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => onInputFocusChange?.(true)}
          onBlur={() => onInputFocusChange?.(false)}
          placeholder={placeholder}
          maxLength={240}
          className="flex-1 h-10 rounded-full bg-[#0E1621] border-[#242F3D] text-base text-[#F5F5F5] placeholder:text-[#7F91A4] px-4 focus-visible:ring-[#2AABEE]"
        />
        <Button
          type="submit"
          size="icon"
          disabled={!text.trim() || sending}
          onMouseDown={(e) => e.preventDefault()}
          aria-label="Invia messaggio"
          className="size-10 shrink-0 rounded-full bg-[#2AABEE] text-white hover:bg-[#229ED9] disabled:opacity-40"
        >
          <Send className="size-4" />
        </Button>
      </form>
    </div>
  );
}
