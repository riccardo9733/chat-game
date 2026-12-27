"use client";

import type { ReactNode } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { getAvatarStyle, getInitials } from "@/lib/avatar";
import { cn } from "@/lib/utils";

type TimestampLike = { toDate: () => Date } | null | undefined;

export function formatChatTime(ts: TimestampLike): string {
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

export function renderChatText(text: string, currentPlayerName?: string): ReactNode {
  if (!currentPlayerName) return text;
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

interface ChatMessageBubbleProps {
  isMine: boolean;
  senderId: string;
  senderName: string;
  senderRole?: string;
  text: string;
  timestamp?: TimestampLike;
  currentPlayerName?: string;
  showAvatar?: boolean;
  grouped?: boolean;
  headerSlot?: ReactNode;
}

export function ChatMessageBubble({
  isMine,
  senderId,
  senderName,
  senderRole,
  text,
  timestamp,
  currentPlayerName,
  showAvatar = true,
  grouped = false,
  headerSlot,
}: ChatMessageBubbleProps) {
  const timeStr = formatChatTime(timestamp);

  return (
    <div
      className={cn(
        "flex items-end gap-2",
        isMine ? "justify-end" : "justify-start",
        grouped && "-mt-1"
      )}
    >
      {!isMine && showAvatar && (
        grouped ? (
          <div className="w-7 shrink-0" aria-hidden="true" />
        ) : (
          <Avatar className="size-7 shrink-0 mb-0.5">
            <AvatarFallback
              style={getAvatarStyle(senderId)}
              className="text-[11px] font-bold"
            >
              {getInitials(senderName)}
            </AvatarFallback>
          </Avatar>
        )
      )}
      <div
        className={cn(
          "max-w-[82%] sm:max-w-[78%] rounded-2xl px-3 py-2 text-[15px] leading-snug",
          isMine
            ? "bg-[#2B5278] text-foreground rounded-br-sm"
            : "bg-secondary text-foreground border border-border/60 rounded-bl-sm",
          grouped && (isMine ? "rounded-tr-md" : "rounded-tl-md")
        )}
      >
        {!isMine &&
          !grouped &&
          (headerSlot ?? (
            <p className="mb-0.5 flex flex-wrap items-baseline gap-x-1.5 leading-tight">
              <span className="text-xs font-semibold text-primary">
                {senderName}
              </span>
              {senderRole && (
                <span className="text-[11px] font-normal text-muted-foreground">
                  {senderRole}
                </span>
              )}
            </p>
          ))}
        <p className="break-words whitespace-pre-wrap">
          {renderChatText(text, currentPlayerName)}
        </p>
        {timeStr && (
          <p
            className={cn(
              "mt-1 text-[11px] text-right tabular-nums leading-none",
              isMine ? "text-[#B8D4EE]/80" : "text-muted-foreground"
            )}
          >
            {timeStr}
          </p>
        )}
      </div>
    </div>
  );
}

interface ChatSystemBubbleProps {
  children: ReactNode;
  variant?: "pill" | "card";
}

export function ChatSystemBubble({
  children,
  variant = "card",
}: ChatSystemBubbleProps) {
  return (
    <div className="flex justify-center my-0.5">
      <div
        className={cn(
          "text-center text-xs",
          variant === "pill"
            ? "rounded-full bg-[#1E2C3A]/95 px-3 py-1 text-[#B0BEC5]"
            : "max-w-[92%] rounded-xl bg-[#1E2C3A]/95 border border-[#F5B041]/30 px-3 py-2 text-[#F5F5F5] leading-relaxed"
        )}
      >
        {children}
      </div>
    </div>
  );
}

interface ChatThreadProps {
  children: ReactNode;
  className?: string;
}

export function ChatThread({ children, className }: ChatThreadProps) {
  return (
    <div
      className={cn(
        "flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3",
        className
      )}
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
        {children}
      </div>
    </div>
  );
}
