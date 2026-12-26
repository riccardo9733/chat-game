"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

interface SecretWordButtonProps {
  secretWord: string | null;
  isCaptain: boolean;
}

export function SecretWordButton({ secretWord, isCaptain }: SecretWordButtonProps) {
  const [revealed, setRevealed] = useState(false);

  const show = () => setRevealed(true);
  const hide = () => setRevealed(false);

  return (
    <button
      type="button"
      onPointerDown={show}
      onPointerUp={hide}
      onPointerLeave={hide}
      onPointerCancel={hide}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Tieni premuto per vedere la parola segreta"
      className={cn(
        "no-select touch-none w-full flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all active:scale-[0.98] border",
        revealed
          ? "bg-[#00a884] text-[#0b141a] border-[#00a884] shadow-lg shadow-[#00a884]/20"
          : "bg-[#202c33] text-[#e9edef] border-[#2a3942] hover:bg-[#2a3942]"
      )}
    >
      {revealed ? (
        <>
          <Eye className="size-4 shrink-0" />
          <span className="uppercase tracking-wide truncate">
            {secretWord ?? "—"}
          </span>
          {isCaptain && (
            <span className="ml-1 rounded-full bg-[#0b141a]/20 px-2 py-0.5 text-[10px] font-bold uppercase">
              Capo
            </span>
          )}
        </>
      ) : (
        <>
          <EyeOff className="size-4 shrink-0 text-[#00a884]" />
          <span>Tieni premuto per vedere la parola</span>
        </>
      )}
    </button>
  );
}
