"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Send, Smile, X } from "lucide-react";
import { hapticTap } from "@/lib/haptics";
import { cn } from "@/lib/utils";

const QUICK_EMOJIS = [
  "😂", "🤣", "😅", "🤔", "🤨", "🧐", "😎", "😏",
  "😱", "🤯", "🤫", "🤐", "🤥", "👀", "🕵️", "🎭",
  "🔥", "💀", "⚠️", "🚨", "❓", "❗", "✅", "❌",
  "👍", "👎", "🙏", "👏", "🤝", "✌️", "🤞", "🫶",
  "🍕", "🍔", "☕", "🍺", "⚽", "🎵", "✈️", "🌍",
  "☀️", "🌧️", "❄️", "🐶", "🐱", "🦁", "❤️", "⭐",
];

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  placeholder?: string;
  maxLength?: number;
  disabled?: boolean;
  sending?: boolean;
  inputRef?: RefObject<HTMLTextAreaElement | HTMLInputElement | null>;
  onInputFocusChange?: (focused: boolean) => void;
  className?: string;
}

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  placeholder = "Messaggio",
  maxLength = 240,
  disabled = false,
  sending = false,
  inputRef,
  onInputFocusChange,
  className,
}: ChatComposerProps) {
  const [emojiOpen, setEmojiOpen] = useState(false);
  const localRef = useRef<HTMLTextAreaElement | null>(null);

  const setRefs = (el: HTMLTextAreaElement | null) => {
    localRef.current = el;
    if (inputRef) {
      inputRef.current = el;
    }
  };

  // Auto-espansione verticale della textarea fino a ~4 righe
  useEffect(() => {
    const el = localRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [value]);

  const handleInsertEmoji = (emoji: string) => {
    hapticTap(6);
    if (value.length + emoji.length <= maxLength) {
      onChange(`${value}${emoji}`);
    }
    localRef.current?.focus();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    setEmojiOpen(false);
    if (value.trim() && !disabled && !sending) {
      hapticTap(10);
    }
    onSubmit(e);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (value.trim() && !disabled && !sending) {
        hapticTap(10);
        setEmojiOpen(false);
        onSubmit(e as unknown as React.FormEvent);
      }
    }
  };

  return (
    <div className={cn("shrink-0 w-full", className)}>
      {/* Pannello Emoticon compatto stile Telegram con target touch più ampi */}
      {emojiOpen && (
        <div className="mx-auto mb-2 max-w-2xl px-2.5">
          <div className="rounded-2xl border border-border bg-card/98 p-2.5">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Emoticon
              </span>
              <button
                type="button"
                onClick={() => setEmojiOpen(false)}
                aria-label="Chiudi emoticon"
                className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="grid max-h-48 grid-cols-7 gap-1 overflow-y-auto overscroll-contain">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleInsertEmoji(emoji)}
                  className="flex aspect-square items-center justify-center rounded-xl text-2xl hover:bg-accent active:scale-90 transition-transform"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Pill Composer galleggiante stile Telegram (Emoji + Textarea auto-resize + Invio) */}
      <form
        onSubmit={handleFormSubmit}
        className="mx-auto max-w-2xl px-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-1"
      >
        <div className="flex items-end gap-1 rounded-3xl border border-[#2B3B4B] bg-popover/95 p-1 backdrop-blur-sm focus-within:border-primary/70 transition-colors">
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              hapticTap(6);
              setEmojiOpen((prev) => !prev);
            }}
            aria-label="Scegli emoticon"
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-45",
              emojiOpen
                ? "text-primary bg-primary/15"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Smile className="size-5" />
          </button>

          <textarea
            ref={setRefs}
            rows={1}
            value={value}
            disabled={disabled}
            enterKeyHint="send"
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              onInputFocusChange?.(true);
            }}
            onBlur={() => {
              onInputFocusChange?.(false);
            }}
            placeholder={placeholder}
            maxLength={maxLength}
            className="flex-1 min-w-0 max-h-28 resize-none bg-transparent px-1 py-2 text-base leading-snug text-foreground placeholder:text-muted-foreground outline-none disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={disabled || !value.trim() || sending}
            onMouseDown={(e) => e.preventDefault()}
            aria-label="Invia messaggio"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-all hover:bg-[#229ED9] active:scale-95 disabled:opacity-45"
          >
            <Send className="size-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
