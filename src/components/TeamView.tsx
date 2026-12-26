"use client";

import { useState } from "react";
import {
  Shield,
  UserPlus,
  UserMinus,
  CheckCircle2,
  Clock,
  Crown,
  AlertTriangle,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { getAvatarColor, getInitials } from "@/lib/avatar";
import { removeMember, sendInvite, verifyTeams } from "@/lib/gameLogic";
import type { PlayerDoc, RoomDoc, TeamDoc } from "@/types/game";
import { cn } from "@/lib/utils";

interface TeamViewProps {
  roomCode: string;
  room: RoomDoc;
  currentPlayer: PlayerDoc;
  players: PlayerDoc[];
  teams: TeamDoc[];
}

export function TeamView({
  roomCode,
  room,
  currentPlayer,
  players,
  teams,
}: TeamViewProps) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const isHost = room.hostId === currentPlayer.id;
  const playersById = new Map(players.map((p) => [p.id, p]));
  const teamsById = new Map(teams.map((t) => [t.id, t]));

  const myTeam = currentPlayer.currentTeamId
    ? teamsById.get(currentPlayer.currentTeamId) ?? null
    : teams.find((t) => t.memberIds.includes(currentPlayer.id)) ?? null;

  const isCaptain = currentPlayer.isCaptain && myTeam?.captainId === currentPlayer.id;
  const isFull = myTeam ? myTeam.memberIds.length >= myTeam.targetSize : false;
  const allTeamsFull =
    teams.length > 0 && teams.every((t) => t.memberIds.length === t.targetSize);

  // Giocatori invitabili: tutti i non-Capi non ancora in questa squadra
  const invitablePlayers = myTeam
    ? players.filter((p) => !p.isCaptain && !myTeam.memberIds.includes(p.id))
    : [];

  const handleInvite = async (target: PlayerDoc) => {
    if (!myTeam) return;
    setBusyId(target.id);
    try {
      await sendInvite(roomCode, target.id, myTeam);
      toast.success(`Invito inviato a ${target.nickname}!`);
      setInviteOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossibile inviare l'invito.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (target: PlayerDoc) => {
    if (!myTeam) return;
    setBusyId(target.id);
    try {
      await removeMember(roomCode, myTeam.id, target.id);
      toast.info(`${target.nickname} rimosso dalla squadra.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore nella rimozione.");
    } finally {
      setBusyId(null);
    }
  };

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const errorCount = await verifyTeams(roomCode);
      if (errorCount === 0) {
        toast.success("Tutte le squadre sono corrette! Vittoria!");
      } else {
        toast.error(
          `Ci sono ${errorCount} giocatori nella squadra sbagliata! Correggete prima che scada il tempo.`
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore nella verifica.");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <ScrollArea className="flex-1 min-h-0">
      <div className="mx-auto flex w-full max-w-md flex-col gap-4 p-4 pb-8">
        {/* Banner ultimo errore verifica */}
        {room.lastErrorCount !== null && room.lastErrorCount > 0 && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200">
            <AlertTriangle className="size-5 shrink-0 text-red-400 mt-0.5" />
            <div>
              <p className="font-semibold text-red-300">Verifica fallita</p>
              <p className="text-xs text-red-200/90">
                Ci sono <strong>{room.lastErrorCount}</strong> giocatori nella
                squadra sbagliata! Correggete prima che scada il tempo.
              </p>
            </div>
          </div>
        )}

        {/* Pulsante Verifica Cooperativa quando tutte le squadre sono complete */}
        {allTeamsFull && (
          <Card className="border-[#00a884]/50 bg-[#00a884]/10 py-4">
            <CardContent className="px-4 flex flex-col gap-2 items-center text-center">
              <CheckCircle2 className="size-7 text-[#00a884]" />
              <p className="text-sm font-semibold text-[#e9edef]">
                Tutte le squadre sono al completo!
              </p>
              {isHost ? (
                <Button
                  type="button"
                  disabled={verifying}
                  onClick={handleVerify}
                  className="mt-1 w-full h-11 rounded-xl bg-[#00a884] text-[#0b141a] hover:bg-[#00c49a] font-bold"
                >
                  {verifying ? "Verifica in corso…" : "VERIFICA TUTTE LE SQUADRE"}
                </Button>
              ) : (
                <p className="text-xs text-[#8696a0]">
                  In attesa che l&apos;Host avvii la verifica finale…
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Vista principale Capo o Giocatore */}
        {myTeam ? (
          <Card className="bg-[#111b21] border-[#2a3942] py-4 gap-3">
            <CardHeader className="px-4 pb-0">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base font-bold">
                  <Shield className="size-5 text-[#00a884]" />
                  {myTeam.name}
                </CardTitle>
                <Badge
                  className={cn(
                    "font-mono text-xs",
                    isFull
                      ? "bg-[#00a884]/20 text-[#00a884] border-[#00a884]/40"
                      : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                  )}
                >
                  {myTeam.memberIds.length} / {myTeam.targetSize}
                </Badge>
              </div>
              <p className="text-xs text-[#8696a0]">
                {isCaptain
                  ? "Sei il Capo di questa squadra. Recluta i compagni con la tua stessa parola segreta."
                  : `Capo squadra: ${myTeam.captainName}`}
              </p>
            </CardHeader>

            <CardContent className="px-4 flex flex-col gap-2.5">
              {/* Lista membri */}
              <div className="flex flex-col gap-2">
                {myTeam.memberIds.map((memberId) => {
                  const member = playersById.get(memberId);
                  if (!member) return null;
                  const memberIsCaptain = member.id === myTeam.captainId;
                  return (
                    <div
                      key={member.id}
                      className="flex items-center justify-between rounded-xl bg-[#202c33] px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="size-9 shrink-0">
                          <AvatarFallback
                            className={cn(
                              "text-xs font-bold",
                              getAvatarColor(member.id)
                            )}
                          >
                            {getInitials(member.nickname)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#e9edef]">
                            {member.nickname}
                            {member.id === currentPlayer.id && (
                              <span className="ml-1.5 text-xs text-[#8696a0]">
                                (tu)
                              </span>
                            )}
                          </p>
                          {memberIsCaptain && (
                            <p className="flex items-center gap-1 text-[11px] font-semibold text-amber-400">
                              <Crown className="size-3" /> Capo
                            </p>
                          )}
                        </div>
                      </div>

                      {isCaptain && !memberIsCaptain && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busyId === member.id}
                          onClick={() => handleRemove(member)}
                          className="text-red-400 hover:bg-red-500/15 hover:text-red-300 h-8 px-2.5"
                        >
                          <UserMinus className="size-4 mr-1" />
                          Rimuovi
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Pulsante Invita (solo Capo) */}
              {isCaptain && (
                <Button
                  type="button"
                  disabled={isFull}
                  onClick={() => setInviteOpen(true)}
                  className="mt-1 w-full h-11 rounded-xl bg-[#00a884] text-[#0b141a] hover:bg-[#00c49a] font-semibold disabled:opacity-50"
                >
                  <UserPlus className="size-4 mr-2" />
                  {isFull ? "Squadra al completo" : "+ Invita giocatore"}
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card className="bg-[#111b21] border-[#2a3942] py-6">
            <CardContent className="px-4 flex flex-col items-center text-center gap-2">
              <div className="flex size-12 items-center justify-center rounded-full bg-[#202c33] text-[#00a884]">
                <Clock className="size-6" />
              </div>
              <h2 className="text-base font-bold text-[#e9edef]">
                In attesa di invito
              </h2>
              <p className="text-xs text-[#8696a0] max-w-xs">
                Scrivi in Chat Generale per farti riconoscere dal tuo Capo
                squadra. Quando riceverai un invito, apparirà subito qui.
              </p>
            </CardContent>
          </Card>
        )}

        {/* Riepilogo stato di tutte le squadre */}
        <Card className="bg-[#111b21] border-[#2a3942] py-4 gap-3">
          <CardHeader className="px-4 pb-0">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Users className="size-4 text-[#00a884]" />
              Stato squadre
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 flex flex-col gap-2">
            {teams.map((t) => {
              const complete = t.memberIds.length === t.targetSize;
              return (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-xl bg-[#202c33] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#e9edef] truncate">
                      {t.name}
                    </p>
                    <p className="text-[11px] text-[#8696a0] truncate">
                      Capo: {t.captainName}
                    </p>
                  </div>
                  <Badge
                    className={cn(
                      "font-mono text-xs shrink-0",
                      complete
                        ? "bg-[#00a884]/20 text-[#00a884] border-[#00a884]/40"
                        : "bg-[#2a3942] text-[#e9edef] border-[#3b4a54]"
                    )}
                  >
                    {t.memberIds.length}/{t.targetSize}
                  </Badge>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Modale Invita Giocatore (solo Capo) */}
        <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
          <DialogContent className="bg-[#111b21] border-[#2a3942] text-[#e9edef] max-w-[92vw] sm:max-w-sm rounded-2xl">
            <DialogHeader>
              <DialogTitle className="text-base font-bold">
                Invita in {myTeam?.name}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#8696a0]">
                I Capi squadra non possono essere invitati. Se un giocatore è già
                in un&apos;altra squadra, si sposterà solo se accetta.
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-[55dvh] overflow-y-auto flex flex-col gap-2 pr-1">
              {invitablePlayers.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#8696a0]">
                  Nessun giocatore disponibile da invitare.
                </p>
              ) : (
                invitablePlayers.map((p) => {
                  const otherTeam = p.currentTeamId
                    ? teamsById.get(p.currentTeamId)
                    : null;
                  const alreadyInvitedByMe =
                    p.pendingInvite?.teamId === myTeam?.id;

                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#202c33] px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="size-8 shrink-0">
                          <AvatarFallback
                            className={cn(
                              "text-xs font-bold",
                              getAvatarColor(p.id)
                            )}
                          >
                            {getInitials(p.nickname)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {p.nickname}
                          </p>
                          <p className="truncate text-[11px] text-[#8696a0]">
                            {alreadyInvitedByMe
                              ? "Invito già inviato"
                              : otherTeam
                                ? `In ${otherTeam.name}`
                                : "Senza squadra"}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId === p.id || alreadyInvitedByMe}
                        onClick={() => handleInvite(p)}
                        className="h-8 bg-[#00a884] text-[#0b141a] hover:bg-[#00c49a] font-semibold shrink-0 disabled:opacity-50"
                      >
                        {alreadyInvitedByMe ? "Inviato" : "Invita"}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </ScrollArea>
  );
}
