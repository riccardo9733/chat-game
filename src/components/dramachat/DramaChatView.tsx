"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  EyeOff,
  FileText,
  Pin,
  Radio,
  Sparkles,
  Unlock,
  X,
  Zap,
} from "lucide-react";
import {
  ChatComposer,
  ChatMessageBubble,
  ChatSystemBubble,
  ChatThread,
  formatChatTime,
} from "@/components/chat";
import { cn } from "@/lib/utils";
import type {
  DramaCastEntry,
  DramaMessageDoc,
  DramaSpecialAction,
} from "@/types/dramaChat";

interface DramaChatViewProps {
  messages: DramaMessageDoc[];
  cast?: DramaCastEntry[];
  currentPlayerId: string;
  unlockedCountForMe: number;
  sending: boolean;
  myRoleTitle?: string;
  myPublicBio?: string;
  myPrivateBriefing?: string | null;
  onDismissBriefing?: () => void;
  specialAction?: DramaSpecialAction | null;
  specialActionBusy?: boolean;
  onUseSpecialAction?: () => Promise<void>;
  onSendMessage: (text: string) => Promise<void>;
  onOpenMyClues: () => void;
}

export function DramaChatView({
  messages,
  cast = [],
  currentPlayerId,
  unlockedCountForMe,
  sending,
  myRoleTitle,
  myPublicBio,
  myPrivateBriefing,
  onDismissBriefing,
  specialAction,
  specialActionBusy = false,
  onUseSpecialAction,
  onSendMessage,
  onOpenMyClues,
}: DramaChatViewProps) {
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);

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

      {/* Card compatta di ingresso con ruolo e briefing privato ("Solo per te") */}
      {myPrivateBriefing && (
        <div className="shrink-0 bg-[#17212B] border-b border-[#2AABEE]/30 px-3 py-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-semibold text-[#F5F5F5]">
                  {myRoleTitle ?? "Il tuo ruolo"}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#2AABEE]/15 px-2 py-0.5 text-[10px] font-semibold text-[#2AABEE]">
                  <EyeOff className="size-2.5" />
                  Solo per te
                </span>
              </div>
              {myPublicBio && (
                <p className="mt-1 text-[11px] text-[#7F91A4] line-clamp-2 leading-snug">
                  {myPublicBio}
                </p>
              )}
              <p className="mt-1 text-[11px] text-[#F5F5F5]/95 leading-snug border-l-2 border-[#2AABEE]/60 pl-2">
                {myPrivateBriefing}
              </p>
            </div>
            {onDismissBriefing && (
              <button
                type="button"
                onClick={onDismissBriefing}
                aria-label="Chiudi scheda ruolo"
                className="flex size-6 shrink-0 items-center justify-center rounded-full text-[#7F91A4] hover:bg-[#1E2C3A] hover:text-[#F5F5F5] transition-colors"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>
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

          {messages.map((msg, idx) => {
            if (msg.type === "system") {
              return (
                <ChatSystemBubble key={msg.id}>
                  <Sparkles className="inline size-3.5 mr-1 text-[#F5B041] -mt-0.5" />
                  {msg.text}
                </ChatSystemBubble>
              );
            }

            if (msg.type === "confrontation") {
              return (
                <div key={msg.id} className="flex justify-center my-2">
                  <div className="w-full max-w-[95%] rounded-2xl border border-[#F5B041]/60 bg-[#2A2013]/95 p-3.5 shadow-sm">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F5B041]/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#F5B041]">
                        <AlertTriangle className="size-3" />
                        Svolta nel caso
                      </span>
                      <span className="text-[10px] text-[#B8A488] tabular-nums">
                        {formatChatTime(msg.createdAt)}
                      </span>
                    </div>
                    {msg.clueLabel && (
                      <p className="text-xs font-semibold text-[#F5B041] mb-1">
                        {msg.clueLabel}
                      </p>
                    )}
                    <p className="text-sm text-[#FFF3E0] leading-relaxed">
                      {msg.text}
                    </p>
                  </div>
                </div>
              );
            }

            if (msg.type === "external_event") {
              return (
                <div key={msg.id} className="flex justify-center my-1.5">
                  <div className="w-full max-w-[92%] rounded-2xl border border-[#7E57C2]/50 bg-[#1B1930]/95 p-3">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#7E57C2]/25 px-2 py-0.5 text-[10px] font-semibold text-[#D1C4E9]">
                          <Radio className="size-3" />
                          Esterno
                        </span>
                        <span className="truncate text-xs font-semibold text-[#EDE7F6]">
                          {msg.senderName}
                        </span>
                        {msg.senderRole && (
                          <span className="truncate text-[10px] text-[#9E97C2]">
                            · {msg.senderRole}
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 text-[10px] text-[#9E97C2] tabular-nums">
                        {formatChatTime(msg.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-[#F3E5F5] leading-relaxed">
                      {msg.text}
                    </p>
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
                          (isInitial
                            ? "Archivio / Prova Iniziale"
                            : "Prova condivisa")}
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

            const prevMsg = idx > 0 ? messages[idx - 1] : null;
            const grouped = Boolean(
              prevMsg &&
                prevMsg.type === "chat" &&
                prevMsg.senderId === msg.senderId
            );
            return (
              <ChatMessageBubble
                key={msg.id}
                isMine={msg.senderId === currentPlayerId}
                senderId={msg.senderId}
                senderName={msg.senderName}
                senderRole={roleByPlayerId.get(msg.senderId)}
                text={msg.text}
                timestamp={msg.createdAt}
                grouped={grouped}
              />
            );
          })}
          <div ref={bottomRef} />
        </ChatThread>

        {/* Bottone Azione Speciale (ruoli opzionali, uso singolo) */}
        {specialAction && onUseSpecialAction && (
          <div className="shrink-0 px-3 pt-1 pb-0.5 flex justify-center">
            <button
              type="button"
              disabled={specialActionBusy}
              onClick={onUseSpecialAction}
              title={specialAction.description}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#2AABEE]/15 border border-[#2AABEE]/50 px-3.5 py-1.5 text-xs font-semibold text-[#52B5F7] hover:bg-[#2AABEE]/25 transition-colors disabled:opacity-50"
            >
              <Zap className="size-3.5 shrink-0 text-[#F5B041]" />
              <span className="truncate">
                {specialActionBusy
                  ? "Attivazione…"
                  : `Usa azione: ${specialAction.label}`}
              </span>
            </button>
          </div>
        )}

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
