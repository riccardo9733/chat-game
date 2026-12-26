"use client";

import { useState } from "react";
import { Eye, EyeOff, Crown, Skull } from "lucide-react";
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

  const show = () => setRevealed(true);
  const hide = () => setRevealed(false);

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        onPointerDown={show}
        onPointerUp={hide}
        onPointerLeave={hide}
        onPointerCancel={hide}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="Tieni premuto per vedere la parola segreta"
        className={cn(
          "no-select touch-none w-full flex flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all active:scale-[0.98] border",
          revealed
            ? isImpostor
              ? "bg-red-600/90 text-white border-amber-400/80 shadow-lg shadow-red-600/30"
              : "bg-[#00a884] text-[#0b141a] border-[#00a884] shadow-lg shadow-[#00a884]/20"
            : "bg-[#202c33] text-[#e9edef] border-[#2a3942] hover:bg-[#2a3942]"
        )}
      >
        {revealed ? (
          isImpostor ? (
            <>
              <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-200">
                <Skull className="size-4 shrink-0" />
                SEI UN IMPOSTORE
              </span>
              <span className="text-[11px] font-medium text-white/95 leading-tight text-center">
                Nessuna parola. Infiltrati in una squadra!
              </span>
            </>
          ) : (
            <>
              <span className="text-[10px] font-semibold uppercase tracking-widest opacity-75">
                La tua parola segreta
              </span>
              <span className="flex items-center gap-1.5 text-base font-extrabold uppercase tracking-wide">
                <Eye className="size-4 shrink-0" />
                <span className="truncate">{secretWord ?? "—"}</span>
              </span>
            </>
          )
        ) : (
          <span className="flex items-center gap-2">
            <EyeOff className="size-4 shrink-0 text-[#00a884]" />
            <span>Tieni premuto per vedere la parola</span>
          </span>
        )}
      </button>

      {isCaptain && !isImpostor && (
        <div className="flex items-center justify-center gap-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
          <Crown className="size-3.5 shrink-0" />
          <span>Ruolo: sei il Capo squadra (recluta nella tab La Mia Squadra)</span>
        </div>
      )}
    </div>
  );
}
