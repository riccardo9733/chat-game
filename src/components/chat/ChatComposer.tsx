"use client";

import { useState, type RefObject } from "react";
import { Send, Smile, X } from "lucide-react";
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
  inputRef?: RefObject<HTMLInputElement | null>;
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

  const handleInsertEmoji = (emoji: string) => {
    if (value.length + emoji.length <= maxLength) {
      onChange(`${value}${emoji}`);
    }
    inputRef?.current?.focus();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    setEmojiOpen(false);
    onSubmit(e);
  };

  return (
    <div className={cn("shrink-0 w-full", className)}>
      {/* Pannello Emoticon compatto stile Telegram */}
      {emojiOpen && (
        <div className="mx-auto mb-2 max-w-2xl px-2.5">
          <div className="rounded-2xl border border-[#242F3D] bg-[#17212B]/98 p-2.5">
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
        </div>
      )}

      {/* Pill Composer galleggiante stile Telegram (Emoji + Input + Invio interno) */}
      <form
        onSubmit={handleFormSubmit}
        className="mx-auto max-w-2xl px-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-1"
      >
        <div className="flex items-center gap-1 rounded-full border border-[#2B3B4B] bg-[#1E2C3A]/95 p-1 backdrop-blur-sm focus-within:border-[#2AABEE]/70 transition-colors">
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setEmojiOpen((prev) => !prev)}
            aria-label="Scegli emoticon"
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-45",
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
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => {
              onInputFocusChange?.(true);
            }}
            onBlur={() => {
              onInputFocusChange?.(false);
            }}
            placeholder={placeholder}
            maxLength={maxLength}
            className="flex-1 min-w-0 bg-transparent px-1 py-1.5 text-base text-[#F5F5F5] placeholder:text-[#7F91A4] outline-none disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={disabled || !value.trim() || sending}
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
