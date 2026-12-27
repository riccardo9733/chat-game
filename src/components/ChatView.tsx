"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Send, Smile, X } from "lucide-react";
import { toast } from "sonner";
import { PlayerActionMenu } from "@/components/PlayerActionMenu";
import { sendChatMessage } from "@/lib/gameLogic";
import type { MessageDoc, PlayerDoc, TeamDoc } from "@/types/game";
import { cn } from "@/lib/utils";

const QUICK_EMOJIS = [
  "😂", "🤣", "😅", "🤔", "🤨", "🧐", "😎", "😏",
  "😱", "🤯", "🤫", "🤐", "🤥", "👀", "🕵️", "🎭",
  "🔥", "💀", "⚠️", "🚨", "❓", "❗", "✅", "❌",
  "👍", "👎", "🙏", "👏", "🤝", "✌️", "🤞", "🫶",
  "🍕", "🍔", "☕", "🍺", "⚽", "🎵", "✈️", "🌍",
  "☀️", "🌧️", "❄️", "🐶", "🐱", "🦁", "❤️", "⭐",
];

interface ChatViewProps {
  roomCode: string;
  currentPlayerId: string;
  currentPlayerName: string;
  messages: MessageDoc[];
  players?: PlayerDoc[];
  currentPlayer?: PlayerDoc;
  myTeam?: TeamDoc | null;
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
  players = [],
  currentPlayer,
  myTeam = null,
  teamId = null,
  placeholder = "Messaggio",
  emptyMessage,
  onInputFocusChange,
}: ChatViewProps) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const playersById = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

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
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const handleInsertEmoji = (emoji: string) => {
    setText((prev) => (prev.length + emoji.length <= 240 ? `${prev}${emoji}` : prev));
    inputRef.current?.focus();
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || sending) return;
    setSending(true);
    setText("");
    setEmojiOpen(false);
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
    <div className="chat-wallpaper flex flex-1 min-h-0 flex-col">
      {/* Area messaggi scrollabile */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-1.5">
        {messages.length === 0 ? (
          <div className="mx-auto mt-6 max-w-xs rounded-full bg-[#182533]/80 px-4 py-2 text-center text-xs text-[#7F91A4]">
            {emptyMessage ? (
              emptyMessage
            ) : (
              <>
                Scrivi un indizio senza dire la parola. Tocca un nome per{" "}
                <span className="font-semibold text-[#64B5F6]">azioni</span> e{" "}
                <span className="font-semibold text-[#64B5F6]">@menzioni</span>.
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
                    <PlayerActionMenu
                      roomCode={roomCode}
                      targetId={msg.senderId}
                      targetName={msg.senderName}
                      targetPlayer={playersById.get(msg.senderId)}
                      currentPlayer={currentPlayer}
                      myTeam={myTeam}
                      onMention={handleMention}
                    />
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

      {/* Pannello Emoticon compatto stile Telegram */}
      {emojiOpen && (
        <div className="shrink-0 mx-2.5 mb-2 rounded-2xl border border-[#242F3D] bg-[#17212B]/98 p-2.5">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7F91A4]">
              Emoticon
            </span>
            <button
              type="button"
              onClick={() => setEmojiOpen(false)}
              aria-label="Chiudi emoticon"
              className="text-[#7F91A4] hover:text-[#F5F5F5]"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="grid grid-cols-8 gap-1">
            {QUICK_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleInsertEmoji(emoji)}
                className="flex aspect-square items-center justify-center rounded-lg text-xl hover:bg-[#1E2C3A] active:scale-90 transition-transform"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Pill Composer galleggiante stile Telegram (Emoji + Input + Invio interno) */}
      <form
        onSubmit={handleSend}
        className="shrink-0 px-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-1"
      >
        <div className="flex items-center gap-1 rounded-full border border-[#2B3B4B] bg-[#1E2C3A]/95 p-1 backdrop-blur-sm focus-within:border-[#2AABEE]/70 transition-colors">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setEmojiOpen((prev) => !prev)}
            aria-label="Scegli emoticon"
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full transition-colors",
              emojiOpen
                ? "text-[#2AABEE] bg-[#2AABEE]/15"
                : "text-[#7F91A4] hover:text-[#F5F5F5]"
            )}
          >
            <Smile className="size-5" />
          </button>

          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={() => {
              onInputFocusChange?.(true);
            }}
            onBlur={() => {
              onInputFocusChange?.(false);
            }}
            placeholder={placeholder}
            maxLength={240}
            className="flex-1 min-w-0 bg-transparent px-1 py-1.5 text-base text-[#F5F5F5] placeholder:text-[#7F91A4] outline-none"
          />

          <button
            type="submit"
            disabled={!text.trim() || sending}
            onMouseDown={(e) => e.preventDefault()}
            aria-label="Invia messaggio"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#2AABEE] text-white transition-all hover:bg-[#229ED9] active:scale-95 disabled:opacity-45"
          >
            <Send className="size-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
