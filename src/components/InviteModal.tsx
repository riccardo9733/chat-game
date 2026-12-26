"use client";

import { useState } from "react";
import { Shield, Check, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { respondInvite } from "@/lib/gameLogic";
import type { PendingInvite } from "@/types/game";

interface InviteModalProps {
  roomCode: string;
  playerId: string;
  pendingInvite: PendingInvite | null;
  currentTeamName: string | null;
}

export function InviteModal({
  roomCode,
  playerId,
  pendingInvite,
  currentTeamName,
}: InviteModalProps) {
  const [loading, setLoading] = useState<"accept" | "reject" | null>(null);

  const handleResponse = async (accept: boolean) => {
    if (!pendingInvite) return;
    setLoading(accept ? "accept" : "reject");
    try {
      await respondInvite(roomCode, playerId, accept);
      if (accept) {
        toast.success(`Sei entrato in ${pendingInvite.teamName}!`);
      } else {
        toast.info("Invito rifiutato.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore nella risposta all'invito.");
    } finally {
      setLoading(null);
    }
  };

  return (
    <Dialog open={Boolean(pendingInvite)}>
      <DialogContent
        className="bg-[#111b21] border-[#2a3942] text-[#e9edef] max-w-[92vw] sm:max-w-sm rounded-2xl"
        showCloseButton={false}
      >
        <DialogHeader className="items-center text-center">
          <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-[#00a884]/15 text-[#00a884]">
            <Shield className="size-6" />
          </div>
          <DialogTitle className="text-lg font-bold text-[#e9edef]">
            Invito in squadra!
          </DialogTitle>
          <DialogDescription className="text-[#8696a0] text-sm">
            <span className="font-semibold text-[#e9edef]">
              {pendingInvite?.captainName}
            </span>{" "}
            ti ha invitato a entrare in{" "}
            <span className="font-semibold text-[#00a884]">
              {pendingInvite?.teamName}
            </span>
            .
            {currentTeamName && (
              <span className="mt-2 block text-xs text-amber-400">
                Se accetti, lascerai {currentTeamName}.
              </span>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-row gap-2 sm:justify-center mt-2">
          <Button
            type="button"
            variant="outline"
            disabled={loading !== null}
            onClick={() => handleResponse(false)}
            className="flex-1 bg-[#202c33] border-[#2a3942] text-[#e9edef] hover:bg-[#2a3942]"
          >
            <X className="size-4 mr-1.5" />
            Rifiuta
          </Button>
          <Button
            type="button"
            disabled={loading !== null}
            onClick={() => handleResponse(true)}
            className="flex-1 bg-[#00a884] text-[#0b141a] hover:bg-[#00c49a] font-semibold"
          >
            <Check className="size-4 mr-1.5" />
            Accetta
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
