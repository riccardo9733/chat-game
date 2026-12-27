"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Delete, Fingerprint, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AmongSyncRequest, AmongTask } from "@/types/amongChat";
import { cn } from "@/lib/utils";

interface AmongTaskModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: AmongTask | null;
  simulateMode?: boolean;
  isAlive: boolean;
  currentPlayerId: string;
  syncRequest: AmongSyncRequest | null;
  onRequestSync: () => Promise<void>;
  onComplete: () => Promise<void>;
}

const SEQ_COLORS = [
  { label: "Rosso", className: "bg-[#E53935] active:bg-[#B71C1C]" },
  { label: "Blu", className: "bg-[#2AABEE] active:bg-[#1976D2]" },
  { label: "Verde", className: "bg-[#4DCD5E] active:bg-[#2E7D32]" },
  { label: "Giallo", className: "bg-[#F5B041] active:bg-[#B7791F] text-[#0E1621]" },
];

export function AmongTaskModal({
  open,
  onOpenChange,
  task,
  simulateMode = false,
  isAlive,
  currentPlayerId,
  syncRequest,
  onRequestSync,
  onComplete,
}: AmongTaskModalProps) {
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState(false);

  const [holdProgress, setHoldProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  const [seqStep, setSeqStep] = useState(0);
  const [seqError, setSeqError] = useState(false);

  const [syncSentAt, setSyncSentAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const effectiveType =
    simulateMode || (task?.type === "sync" && !isAlive)
      ? "hold"
      : (task?.type ?? "hold");
  const holdDurationMs = simulateMode ? 3000 : 4000;

  useEffect(() => {
    if (!open) {
      setPin("");
      setPinError(false);
      setHoldProgress(0);
      setHolding(false);
      setSeqStep(0);
      setSeqError(false);
      setSyncSentAt(null);
      setBusy(false);
      if (holdTimerRef.current) {
        window.clearInterval(holdTimerRef.current);
        holdTimerRef.current = null;
      }
    }
  }, [open, task?.id]);

  const finish = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onComplete();
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  // Hold logic
  const startHold = () => {
    if (busy) return;
    setHolding(true);
    holdStartRef.current = Date.now();
    if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
    holdTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - holdStartRef.current;
      const pct = Math.min(100, Math.round((elapsed / holdDurationMs) * 100));
      setHoldProgress(pct);
      if (elapsed >= holdDurationMs) {
        if (holdTimerRef.current) {
          window.clearInterval(holdTimerRef.current);
          holdTimerRef.current = null;
        }
        setHolding(false);
        void finish();
      }
    }, 60);
  };

  const stopHold = () => {
    if (holdTimerRef.current) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHolding(false);
    if (holdProgress < 100) setHoldProgress(0);
  };

  // Sync check: se un altro giocatore ha sincronizzato mentre avevamo inviato la richiesta
  useEffect(() => {
    if (
      open &&
      effectiveType === "sync" &&
      syncSentAt &&
      syncRequest &&
      syncRequest.playerId !== currentPlayerId &&
      syncRequest.expiresAt > Date.now()
    ) {
      void finish();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncRequest, open, effectiveType, syncSentAt, currentPlayerId]);

  const handlePinKey = (digit: string) => {
    if (busy) return;
    const expected = task?.code ?? "1234";
    const next = (pin + digit).slice(0, 4);
    setPin(next);
    setPinError(false);
    if (next.length === 4) {
      if (next === expected) {
        void finish();
      } else {
        setPinError(true);
        setTimeout(() => setPin(""), 350);
      }
    }
  };

  const handleSeqPress = (idx: number) => {
    if (busy) return;
    const seq = task?.sequence ?? [0, 1, 2, 3];
    if (seq[seqStep] === idx) {
      const nextStep = seqStep + 1;
      setSeqStep(nextStep);
      setSeqError(false);
      if (nextStep >= seq.length) {
        void finish();
      }
    } else {
      setSeqError(true);
      setSeqStep(0);
      setTimeout(() => setSeqError(false), 400);
    }
  };

  const handleSyncButton = async () => {
    if (busy) return;
    // Se un altro ha già una richiesta attiva, completiamo subito!
    if (
      syncRequest &&
      syncRequest.playerId !== currentPlayerId &&
      syncRequest.expiresAt > Date.now()
    ) {
      await onRequestSync();
      await finish();
      return;
    }
    await onRequestSync();
    setSyncSentAt(Date.now());
  };

  const title = simulateMode
    ? "Simula Diagnostica"
    : (task?.title ?? "Diagnostica");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#17212B] border-[#242F3D] text-[#F5F5F5] max-w-[92vw] sm:max-w-xs rounded-2xl shadow-none p-5">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-center">
            {title}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#7F91A4] text-center">
            {simulateMode
              ? "Tieni premuto 3 secondi per emettere una falsa diagnostica."
              : effectiveType === "code"
                ? "Digita il codice di 4 cifre mostrato qui sotto."
                : effectiveType === "hold"
                  ? "Tieni premuto senza staccare il dito per 4 secondi."
                  : effectiveType === "sequence"
                    ? "Premi i 4 colori nell'ordine indicato."
                    : "Serve un altro giocatore nello stesso canale che prema Sincronizza entro 6s."}
          </DialogDescription>
        </DialogHeader>

        {/* CODE MINI-GAME */}
        {effectiveType === "code" && (
          <div className="flex flex-col gap-3 mt-2">
            <div className="rounded-xl bg-[#0E1621] border border-[#242F3D] py-2.5 text-center">
              <span className="text-[10px] uppercase tracking-widest text-[#7F91A4] block">
                Codice richiesto
              </span>
              <span className="font-mono text-2xl font-bold tracking-[0.25em] text-[#2AABEE]">
                {task?.code ?? "1234"}
              </span>
            </div>

            <div
              className={cn(
                "rounded-xl border py-2 text-center font-mono text-xl tracking-[0.35em] min-h-11",
                pinError
                  ? "border-[#E53935] bg-[#E53935]/10 text-[#FF8A80]"
                  : "border-[#242F3D] bg-[#1E2C3A] text-[#F5F5F5]"
              )}
            >
              {pin.padEnd(4, "•")}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handlePinKey(d)}
                  className="h-11 rounded-xl bg-[#1E2C3A] border border-[#242F3D] text-base font-bold text-[#F5F5F5] active:bg-[#2AABEE] active:text-white"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPin("")}
                className="h-11 rounded-xl bg-[#0E1621] border border-[#242F3D] text-xs font-semibold text-[#7F91A4]"
              >
                C
              </button>
              <button
                type="button"
                onClick={() => handlePinKey("0")}
                className="h-11 rounded-xl bg-[#1E2C3A] border border-[#242F3D] text-base font-bold text-[#F5F5F5] active:bg-[#2AABEE] active:text-white"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPin((p) => p.slice(0, -1))}
                className="flex items-center justify-center h-11 rounded-xl bg-[#0E1621] border border-[#242F3D] text-[#7F91A4]"
                aria-label="Cancella cifra"
              >
                <Delete className="size-4" />
              </button>
            </div>
          </div>
        )}

        {/* HOLD MINI-GAME */}
        {effectiveType === "hold" && (
          <div className="flex flex-col items-center gap-4 mt-3">
            <button
              type="button"
              onPointerDown={startHold}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              className={cn(
                "no-select flex size-32 flex-col items-center justify-center rounded-full border-4 transition-transform",
                holding
                  ? "scale-95 border-[#2AABEE] bg-[#2AABEE]/20 text-[#2AABEE]"
                  : "border-[#242F3D] bg-[#1E2C3A] text-[#F5F5F5]"
              )}
            >
              <Fingerprint className="size-10 mb-1" />
              <span className="text-xs font-bold">
                {busy ? "Invio…" : holding ? `${holdProgress}%` : "TIENI PREMUTO"}
              </span>
            </button>
            <div className="w-full h-2.5 rounded-full bg-[#0E1621] overflow-hidden border border-[#242F3D]">
              <div
                className="h-full bg-[#2AABEE] transition-all duration-75"
                style={{ width: `${holdProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* SEQUENCE MINI-GAME */}
        {effectiveType === "sequence" && (
          <div className="flex flex-col gap-3 mt-2">
            <div className="flex items-center justify-center gap-2 rounded-xl bg-[#0E1621] border border-[#242F3D] p-2.5">
              {(task?.sequence ?? [0, 1, 2, 3]).map((colorIdx, i) => (
                <div
                  key={`${colorIdx}-${i}`}
                  className={cn(
                    "size-7 rounded-full border-2 flex items-center justify-center text-[10px] font-bold",
                    SEQ_COLORS[colorIdx]?.className,
                    i < seqStep
                      ? "opacity-40 border-[#4DCD5E]"
                      : i === seqStep
                        ? "border-white scale-110"
                        : "border-transparent"
                  )}
                >
                  {i < seqStep ? <Check className="size-3.5 text-white" /> : i + 1}
                </div>
              ))}
            </div>
            {seqError && (
              <p className="text-center text-xs font-semibold text-[#E53935]">
                Ordine errato! Riprova dall&apos;inizio.
              </p>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              {SEQ_COLORS.map((col, idx) => (
                <button
                  key={col.label}
                  type="button"
                  onClick={() => handleSeqPress(idx)}
                  className={cn(
                    "h-14 rounded-xl font-bold text-sm text-white transition-transform active:scale-95",
                    col.className
                  )}
                >
                  {col.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* SYNC MINI-GAME */}
        {effectiveType === "sync" && (
          <div className="flex flex-col items-center gap-3 mt-3">
            <div className="flex size-16 items-center justify-center rounded-2xl bg-[#2AABEE]/15 text-[#2AABEE]">
              <RefreshCw
                className={cn("size-8", syncSentAt && "animate-spin")}
              />
            </div>

            {syncRequest &&
            syncRequest.playerId !== currentPlayerId &&
            syncRequest.expiresAt > Date.now() ? (
              <p className="text-xs text-center text-[#4DCD5E] font-medium">
                {syncRequest.playerName} è pronto! Premi subito per sincronizzare.
              </p>
            ) : syncSentAt ? (
              <p className="text-xs text-center text-[#F5B041]">
                In attesa di un altro giocatore nel canale (6s)…
              </p>
            ) : (
              <p className="text-xs text-center text-[#7F91A4]">
                Premi per inviare il segnale di sincronizzazione al canale.
              </p>
            )}

            <Button
              type="button"
              disabled={busy}
              onClick={handleSyncButton}
              className="w-full h-11 rounded-xl bg-[#2AABEE] text-white hover:bg-[#229ED9] font-semibold"
            >
              <ShieldCheck className="size-4 mr-2" />
              {syncRequest &&
              syncRequest.playerId !== currentPlayerId &&
              syncRequest.expiresAt > Date.now()
                ? "Sincronizza ora"
                : syncSentAt
                  ? "Invia di nuovo"
                  : "Avvia Sincronizzazione"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
