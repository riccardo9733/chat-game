"use client";

import { useState } from "react";
import { Eye, EyeOff, Crown, Skull } from "lucide-react";
import { hapticTap } from "@/lib/haptics";
import { cn } from "@/lib/utils";

interface SecretWordButtonProps {
  secretWord: string | null;
  isCaptain: boolean;
  isImpostor?: boolean;
}

export function SecretWordButton({
  secretWord,
  isCaptain,
  isImpostor = false,
}: SecretWordButtonProps) {
  const [revealed, setRevealed] = useState(false);

  const show = () => {
    hapticTap(12);
    setRevealed(true);
  };
  const hide = () => setRevealed(false);

  return (
    <div className="relative">
      <button
        type="button"
        onPointerDown={show}
        onPointerUp={hide}
        onPointerLeave={hide}
        onPointerCancel={hide}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="Tieni premuto per vedere la parola segreta"
        className={cn(
          "no-select touch-none inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-all active:scale-95",
          revealed
            ? isImpostor
              ? "bg-destructive/20 border-destructive text-foreground"
              : "bg-[#2B5278] border-primary text-foreground"
            : "bg-popover border-border text-foreground hover:border-primary/60"
        )}
      >
        {revealed ? (
          isImpostor ? (
            <Skull className="size-3.5 shrink-0 text-[#E53935]" />
          ) : (
            <Eye className="size-3.5 shrink-0 text-[#2AABEE]" />
          )
        ) : (
          <EyeOff className="size-3.5 shrink-0 text-[#2AABEE]" />
        )}
        <span>Parola</span>
        {isCaptain && !isImpostor && (
          <Crown className="size-3 shrink-0 text-[#F5B041]" />
        )}
      </button>

      {/* Overlay compatto stile Spoiler Telegram (safe-area-aware) */}
      {revealed && (
        <div
          className={cn(
            "pointer-events-none fixed left-1/2 top-[calc(4rem+env(safe-area-inset-top))] z-50 w-[calc(100vw-2rem)] max-w-xs -translate-x-1/2 rounded-2xl border px-4 py-3 text-center backdrop-blur-sm",
            isImpostor
              ? "bg-[#1E1418]/95 border-[#E53935]"
              : "bg-[#2B5278]/95 border-[#2AABEE]"
          )}
        >
          {isImpostor ? (
            <div className="flex flex-col items-center gap-1">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#E53935]">
                <Skull className="size-4" />
                IMPOSTORE
              </span>
              <span className="text-sm font-medium text-[#F5F5F5]">
                Nessuna parola. Infiltrati!
              </span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-0.5">
              <span className="text-[11px] font-medium uppercase tracking-widest text-[#F5F5F5]/75">
                La tua parola segreta
              </span>
              <span className="text-xl font-bold uppercase tracking-wide text-[#F5F5F5]">
                {secretWord ?? "—"}
              </span>
              {isCaptain && (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#F5B041]/20 border border-[#F5B041]/40 px-2.5 py-0.5 text-[10px] font-semibold text-[#F5B041]">
                  <Crown className="size-3" />
                  Sei il Capo squadra
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
