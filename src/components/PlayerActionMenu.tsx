"use client";

import { useRef, useState } from "react";
import { Menu } from "@base-ui/react/menu";
import { AtSign, Gavel, UserMinus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { getPlayerHexColor } from "@/lib/avatar";
import { removeMember, sendInvite, startKickVote } from "@/lib/gameLogic";
import type { PlayerDoc, TeamDoc } from "@/types/game";
import { cn } from "@/lib/utils";

interface PlayerActionMenuProps {
  roomCode: string;
  targetId: string;
  targetName: string;
  targetPlayer?: PlayerDoc;
  currentPlayer?: PlayerDoc;
  myTeam?: TeamDoc | null;
  onMention: (nickname: string) => void;
}

export function PlayerActionMenu({
  roomCode,
  targetId,
  targetName,
  targetPlayer,
  currentPlayer,
  myTeam = null,
  onMention,
}: PlayerActionMenuProps) {
  const [busy, setBusy] = useState(false);
  const mentionSelectedRef = useRef(false);

  const isCaptain = Boolean(
    currentPlayer &&
      myTeam &&
      currentPlayer.isCaptain &&
      myTeam.captainId === currentPlayer.id
  );
  const isTargetInMyTeam = Boolean(myTeam && myTeam.memberIds.includes(targetId));
  const isTargetCaptain = Boolean(
    targetPlayer?.isCaptain || (myTeam && myTeam.captainId === targetId)
  );
  const isMyTeamFull = Boolean(myTeam && myTeam.memberIds.length >= myTeam.targetSize);
  const alreadyInvitedByMe = Boolean(
    myTeam && targetPlayer?.pendingInvite?.teamId === myTeam.id
  );
  const hasActiveKickVote = Boolean(myTeam?.activeKickVote);

  const canInvite = Boolean(
    targetPlayer && myTeam && isCaptain && !isTargetCaptain && !isTargetInMyTeam
  );
  const canKick = Boolean(
    targetPlayer && myTeam && isCaptain && isTargetInMyTeam && !isTargetCaptain
  );
  const canStartVote = Boolean(
    targetPlayer &&
      currentPlayer &&
      myTeam &&
      isTargetInMyTeam &&
      !isTargetCaptain &&
      !hasActiveKickVote
  );

  const hasTeamActions = canInvite || canKick || canStartVote;
  const displayName = targetPlayer?.nickname ?? targetName;

  const handleMentionClick = () => {
    mentionSelectedRef.current = true;
    onMention(displayName);
  };

  const handleInvite = async () => {
    if (!myTeam || !targetPlayer || busy || isMyTeamFull || alreadyInvitedByMe) {
      return;
    }
    setBusy(true);
    try {
      await sendInvite(roomCode, targetPlayer.id, myTeam);
      toast.success(`Invito inviato a ${targetPlayer.nickname}!`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossibile inviare l'invito."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleKick = async () => {
    if (!myTeam || !targetPlayer || busy) return;
    setBusy(true);
    try {
      await removeMember(roomCode, myTeam.id, targetPlayer.id);
      toast.info(`${targetPlayer.nickname} rimosso dalla squadra.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore nella rimozione.");
    } finally {
      setBusy(false);
    }
  };

  const handleStartVote = async () => {
    if (!myTeam || !currentPlayer || !targetPlayer || busy) return;
    setBusy(true);
    try {
      const result = await startKickVote(
        roomCode,
        myTeam.id,
        currentPlayer.id,
        targetPlayer.id
      );
      if (result === "kicked") {
        toast.info(`${targetPlayer.nickname} è stato espulso dalla squadra.`);
      } else {
        toast.info(`Votazione avviata per espellere ${targetPlayer.nickname}.`);
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossibile avviare la votazione."
      );
    } finally {
      setBusy(false);
    }
  };

  const itemBaseClass =
    "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium outline-none select-none transition-colors data-[highlighted]:bg-[#2B5278]/50 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45";

  return (
    <Menu.Root>
      <Menu.Trigger
        type="button"
        style={{ color: getPlayerHexColor(targetId) }}
        className="mb-0.5 block text-left text-[13px] font-semibold leading-tight hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#2AABEE] rounded-sm"
      >
        {targetName}
      </Menu.Trigger>

      <Menu.Portal>
        <Menu.Positioner
          side="bottom"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          className="z-50"
        >
          <Menu.Popup
            finalFocus={() => {
              if (mentionSelectedRef.current) {
                mentionSelectedRef.current = false;
                return false;
              }
              return true;
            }}
            className={cn(
              "min-w-[196px] max-w-[min(260px,calc(100vw-16px))] rounded-xl border border-[#242F3D] bg-[#1E2C3A] p-1.5 text-[#F5F5F5] shadow-lg outline-none",
              "origin-[var(--transform-origin)]",
              "motion-safe:transition-[opacity,transform] motion-safe:duration-100",
              "data-[starting-style]:opacity-0 data-[starting-style]:scale-95",
              "data-[ending-style]:opacity-0 data-[ending-style]:scale-95"
            )}
          >
            <Menu.Group>
              <Menu.GroupLabel className="truncate px-2.5 py-1 text-[11px] font-semibold text-[#7F91A4]">
                {displayName}
              </Menu.GroupLabel>

              <Menu.Item
                onClick={handleMentionClick}
                className={cn(itemBaseClass, "text-[#F5F5F5]")}
              >
                <AtSign className="size-4 shrink-0 text-[#2AABEE]" />
                <span>Cita</span>
              </Menu.Item>
            </Menu.Group>

            {hasTeamActions && (
              <>
                <Menu.Separator className="my-1 h-px bg-[#242F3D]" />

                <Menu.Group>
                  {canInvite && (
                    <Menu.Item
                      disabled={busy || isMyTeamFull || alreadyInvitedByMe}
                      onClick={handleInvite}
                      className={cn(itemBaseClass, "text-[#2AABEE]")}
                    >
                      <UserPlus className="size-4 shrink-0" />
                      <span>
                        {alreadyInvitedByMe
                          ? "Invito già inviato"
                          : isMyTeamFull
                            ? "Squadra al completo"
                            : "Aggiungi alla squadra"}
                      </span>
                    </Menu.Item>
                  )}

                  {canStartVote && (
                    <Menu.Item
                      disabled={busy}
                      onClick={handleStartVote}
                      className={cn(itemBaseClass, "text-[#F5B041]")}
                    >
                      <Gavel className="size-4 shrink-0" />
                      <span>Manda ai voti</span>
                    </Menu.Item>
                  )}

                  {canKick && (
                    <Menu.Item
                      disabled={busy}
                      onClick={handleKick}
                      className={cn(itemBaseClass, "text-[#E53935]")}
                    >
                      <UserMinus className="size-4 shrink-0" />
                      <span>Espelli dalla squadra</span>
                    </Menu.Item>
                  )}
                </Menu.Group>
              </>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
