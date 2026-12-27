"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { PlayerActionMenu } from "@/components/PlayerActionMenu";
import {
  ChatComposer,
  ChatMessageBubble,
  ChatThread,
} from "@/components/chat";
import { sendChatMessage } from "@/lib/gameLogic";
import type { MessageDoc, PlayerDoc, TeamDoc } from "@/types/game";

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

function ChatViewInner({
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
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);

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
    <div className="chat-wallpaper flex flex-1 min-h-0 flex-col">
      {/* Area messaggi scrollabile condivisa stile Telegram */}
      <ChatThread>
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
          messages.map((msg, idx) => {
            const isMine = msg.senderId === currentPlayerId;
            const prevMsg = idx > 0 ? messages[idx - 1] : null;
            const grouped = Boolean(prevMsg && prevMsg.senderId === msg.senderId);
            return (
              <ChatMessageBubble
                key={msg.id}
                isMine={isMine}
                senderId={msg.senderId}
                senderName={msg.senderName}
                text={msg.text}
                timestamp={msg.createdAt}
                currentPlayerName={currentPlayerName}
                grouped={grouped}
                headerSlot={
                  !isMine && !grouped ? (
                    <PlayerActionMenu
                      roomCode={roomCode}
                      targetId={msg.senderId}
                      targetName={msg.senderName}
                      targetPlayer={playersById.get(msg.senderId)}
                      currentPlayer={currentPlayer}
                      myTeam={myTeam}
                      onMention={handleMention}
                    />
                  ) : undefined
                }
              />
            );
          })
        )}
        <div ref={bottomRef} />
      </ChatThread>

      {/* Pill Composer galleggiante condiviso stile Telegram */}
      <ChatComposer
        value={text}
        onChange={setText}
        onSubmit={handleSend}
        placeholder={placeholder}
        maxLength={240}
        sending={sending}
        inputRef={inputRef}
        onInputFocusChange={onInputFocusChange}
      />
    </div>
  );
}

export const ChatView = ChatViewInner;
