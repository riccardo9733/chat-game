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
        className="bg-[#1E2C3A] border-[#2AABEE]/40 text-[#F5F5F5] max-w-[92vw] sm:max-w-sm rounded-2xl shadow-none"
        showCloseButton={false}
      >
        <DialogHeader className="items-center text-center">
          <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-[#2AABEE]/15 text-[#2AABEE]">
            <Shield className="size-6" />
          </div>
          <DialogTitle className="text-lg font-semibold text-[#F5F5F5]">
            Invito in squadra!
          </DialogTitle>
          <DialogDescription className="text-[#7F91A4] text-sm">
            <span className="font-semibold text-[#F5F5F5]">
              {pendingInvite?.captainName}
            </span>{" "}
            ti invita in{" "}
            <span className="font-semibold text-[#2AABEE]">
              {pendingInvite?.teamName}
            </span>
            .
            {currentTeamName && (
              <span className="mt-2 block text-xs text-[#F5B041]">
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
            className="flex-1 bg-[#17212B] border-[#242F3D] text-[#F5F5F5] hover:bg-[#242F3D]"
          >
            <X className="size-4 mr-1.5" />
            Rifiuta
          </Button>
          <Button
            type="button"
            disabled={loading !== null}
            onClick={() => handleResponse(true)}
            className="flex-1 bg-[#2AABEE] text-white hover:bg-[#229ED9] font-semibold"
          >
            <Check className="size-4 mr-1.5" />
            Accetta
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
