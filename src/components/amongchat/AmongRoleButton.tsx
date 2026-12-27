"use client";

import { useState } from "react";
import { Eye, EyeOff, Ghost, Shield, Skull } from "lucide-react";
import type { AmongRole } from "@/types/amongChat";
import { cn } from "@/lib/utils";

interface AmongRoleButtonProps {
  role: AmongRole;
  isAlive: boolean;
  impostorPartners: string[];
}

export function AmongRoleButton({
  role,
  isAlive,
  impostorPartners,
}: AmongRoleButtonProps) {
  const [revealed, setRevealed] = useState(false);

  const isImpostor = role === "impostor";

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onPointerDown={() => setRevealed(true)}
        onPointerUp={() => setRevealed(false)}
        onPointerLeave={() => setRevealed(false)}
        onPointerCancel={() => setRevealed(false)}
        className={cn(
          "no-select flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
          revealed
            ? isImpostor
              ? "border-[#E53935] bg-[#E53935]/20 text-[#FF8A80]"
              : "border-[#4DCD5E] bg-[#4DCD5E]/20 text-[#86EFAC]"
            : "border-[#242F3D] bg-[#1E2C3A] text-[#F5F5F5]"
        )}
        aria-label="Tieni premuto per vedere il ruolo"
      >
        {revealed ? (
          <Eye className="size-3.5 shrink-0" />
        ) : (
          <EyeOff className="size-3.5 shrink-0 text-[#7F91A4]" />
        )}
        <span className="max-w-[110px] truncate">
          {revealed ? (isImpostor ? "IMPOSTORE" : "INNOCENTE") : "Ruolo"}
        </span>
      </button>

      {revealed && (
        <div
          className={cn(
            "pointer-events-none absolute right-0 top-11 z-50 w-56 rounded-2xl border p-3 shadow-lg",
            isImpostor
              ? "border-[#E53935]/50 bg-[#1E1418] text-[#F5F5F5]"
              : "border-[#4DCD5E]/40 bg-[#132018] text-[#F5F5F5]"
          )}
        >
          <div className="flex items-center gap-2">
            {isImpostor ? (
              <Skull className="size-4 text-[#E53935]" />
            ) : (
              <Shield className="size-4 text-[#4DCD5E]" />
            )}
            <span className="text-sm font-bold">
              {isImpostor ? "IMPOSTORE" : "INNOCENTE"}
            </span>
            {!isAlive && (
              <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#242F3D] px-1.5 py-0.5 text-[10px] text-[#7F91A4]">
                <Ghost className="size-3" />
                Fantasma
              </span>
            )}
          </div>
          {isImpostor && (
            <p className="mt-1.5 text-[11px] text-[#FFCDD2]">
              {impostorPartners.length > 0
                ? `Compagni: ${impostorPartners.join(", ")}`
                : "Sei l'unico Impostore."}
            </p>
          )}
          {!isImpostor && (
            <p className="mt-1.5 text-[11px] text-[#BBF7D0]">
              {isAlive
                ? "Completa le task e smaschera gli Impostori."
                : "Sei un Fantasma: puoi ancora completare le task!"}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
