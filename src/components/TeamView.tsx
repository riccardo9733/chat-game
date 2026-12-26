"use client";

import { useEffect, useState } from "react";
import {
  Shield,
  UserPlus,
  UserMinus,
  CheckCircle2,
  Clock,
  Crown,
  AlertTriangle,
  Users,
  MessageCircle,
  Gavel,
  ThumbsUp,
  ThumbsDown,
  X,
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
import {
  cancelKickVote,
  castKickVote,
  getKickVoteMajority,
  removeMember,
  sendInvite,
  startKickVote,
  verifyTeams,
} from "@/lib/gameLogic";
import { ChatView } from "@/components/ChatView";
import type { MessageDoc, PlayerDoc, RoomDoc, TeamDoc } from "@/types/game";
import { cn } from "@/lib/utils";

interface TeamViewProps {
  roomCode: string;
  room: RoomDoc;
  currentPlayer: PlayerDoc;
  players: PlayerDoc[];
  teams: TeamDoc[];
  teamMessages: MessageDoc[];
  onInputFocusChange?: (focused: boolean) => void;
}

export function TeamView({
  roomCode,
  room,
  currentPlayer,
  players,
  teams,
  teamMessages,
  onInputFocusChange,
}: TeamViewProps) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [subView, setSubView] = useState<"members" | "chat">("members");
  const [lastSeenCount, setLastSeenCount] = useState(0);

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

  const myTeamMessages = myTeam
    ? teamMessages.filter((m) => m.teamId === myTeam.id)
    : [];
  const unreadCount =
    subView === "members"
      ? Math.max(0, myTeamMessages.length - lastSeenCount)
      : 0;

  useEffect(() => {
    if (subView === "chat") {
      setLastSeenCount(myTeamMessages.length);
    }
  }, [subView, myTeamMessages.length]);

  useEffect(() => {
    if (!myTeam && subView === "chat") {
      setSubView("members");
    }
  }, [myTeam, subView]);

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

  const handleStartKickVote = async (target: PlayerDoc) => {
    if (!myTeam) return;
    setBusyId(target.id);
    try {
      const result = await startKickVote(
        roomCode,
        myTeam.id,
        currentPlayer.id,
        target.id
      );
      if (result === "kicked") {
        toast.info(`${target.nickname} è stato espulso dalla squadra.`);
      } else {
        toast.info(`Votazione avviata per espellere ${target.nickname}.`);
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossibile avviare la votazione."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCastKickVote = async (voteKick: boolean) => {
    if (!myTeam) return;
    setBusyId("vote");
    try {
      const result = await castKickVote(
        roomCode,
        myTeam.id,
        currentPlayer.id,
        voteKick
      );
      if (result === "kicked") {
        toast.warning("Espulsione approvata dalla maggioranza!");
      } else if (result === "kept") {
        toast.success("Espulsione respinta: il giocatore resta in squadra.");
      } else {
        toast.info("Voto registrato.");
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Errore nella votazione."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelKickVote = async () => {
    if (!myTeam) return;
    setBusyId("cancel-vote");
    try {
      await cancelKickVote(roomCode, myTeam.id, currentPlayer.id);
      toast.info("Votazione annullata.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossibile annullare la votazione."
      );
    } finally {
      setBusyId(null);
    }
  };

  const activeVote = myTeam?.activeKickVote ?? null;
  const voteMajority = myTeam
    ? getKickVoteMajority(myTeam.memberIds.length)
    : 1;
  const isVoteTarget = activeVote?.targetId === currentPlayer.id;
  const myVoteYes = Boolean(activeVote?.votesYes.includes(currentPlayer.id));
  const myVoteNo = Boolean(activeVote?.votesNo.includes(currentPlayer.id));
  const canCancelVote = Boolean(
    activeVote &&
      (activeVote.startedById === currentPlayer.id || isCaptain)
  );

  const renderActiveVoteBanner = () => {
    if (!activeVote || !myTeam) return null;
    return (
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <Gavel className="size-4 shrink-0 text-amber-400 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-amber-200 leading-snug">
                {activeVote.startedByName} propone di espellere{" "}
                <span className="text-white">{activeVote.targetName}</span>
              </p>
              <p className="text-[11px] text-amber-200/80">
                Espelli: <strong>{activeVote.votesYes.length}/{voteMajority}</strong>
                {" · "}
                Tieni: <strong>{activeVote.votesNo.length}</strong>
              </p>
            </div>
          </div>
          {canCancelVote && (
            <button
              type="button"
              disabled={busyId === "cancel-vote"}
              onClick={handleCancelKickVote}
              aria-label="Annulla votazione"
              className="text-amber-300/80 hover:text-white shrink-0"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        {isVoteTarget ? (
          <p className="text-[11px] text-red-300 font-medium">
            I tuoi compagni stanno votando se tenerti in squadra.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              size="sm"
              disabled={busyId === "vote"}
              onClick={() => handleCastKickVote(true)}
              className={cn(
                "h-8 text-xs font-semibold",
                myVoteYes
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : "bg-[#202c33] text-red-300 border border-red-500/40 hover:bg-red-500/20"
              )}
            >
              <ThumbsDown className="size-3.5 mr-1" />
              Espelli
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={busyId === "vote"}
              onClick={() => handleCastKickVote(false)}
              className={cn(
                "h-8 text-xs font-semibold",
                myVoteNo
                  ? "bg-[#00a884] text-[#0b141a] hover:bg-[#00c49a]"
                  : "bg-[#202c33] text-[#e9edef] border border-[#2a3942] hover:bg-[#2a3942]"
              )}
            >
              <ThumbsUp className="size-3.5 mr-1" />
              Tieni
            </Button>
          </div>
        )}
      </div>
    );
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
    <div className="flex flex-1 min-h-0 flex-col">
      {/* Selettore Membri / Chat Squadra (solo quando si è in una squadra) */}
      {myTeam && (
        <div className="shrink-0 grid grid-cols-2 gap-1.5 border-b border-[#2a3942] bg-[#111b21] px-3 py-2">
          <button
            type="button"
            onClick={() => setSubView("members")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors",
              subView === "members"
                ? "bg-[#00a884]/20 text-[#00a884] border border-[#00a884]/40"
                : "bg-[#202c33] text-[#8696a0] border border-[#2a3942]"
            )}
          >
            <Users className="size-3.5" />
            Membri ({myTeam.memberIds.length}/{myTeam.targetSize})
          </button>
          <button
            type="button"
            onClick={() => {
              setSubView("chat");
              setLastSeenCount(myTeamMessages.length);
            }}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors relative",
              subView === "chat"
                ? "bg-[#00a884]/20 text-[#00a884] border border-[#00a884]/40"
                : "bg-[#202c33] text-[#8696a0] border border-[#2a3942]"
            )}
          >
            <MessageCircle className="size-3.5" />
            Chat Squadra
            {unreadCount > 0 && (
              <span className="ml-0.5 flex min-w-4 h-4 items-center justify-center rounded-full bg-[#00a884] px-1 text-[10px] font-bold text-[#0b141a]">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      )}

      {myTeam && subView === "chat" ? (
        <div className="flex flex-1 min-h-0 flex-col">
          {activeVote && (
            <div className="shrink-0 px-3 pt-2 bg-[#0b141a]">
              {renderActiveVoteBanner()}
            </div>
          )}
          <ChatView
            roomCode={roomCode}
            currentPlayerId={currentPlayer.id}
            currentPlayerName={currentPlayer.nickname}
            messages={myTeamMessages}
            teamId={myTeam.id}
            placeholder={`Scrivi a ${myTeam.name}…`}
            emptyMessage={`Chat privata di ${myTeam.name}: solo i membri attuali possono leggere questi messaggi. Usala per confrontarvi o segnalare possibili Impostori!`}
            onInputFocusChange={onInputFocusChange}
          />
        </div>
      ) : (
        <ScrollArea className="flex-1 min-h-0">
          <div className="mx-auto flex w-full max-w-md flex-col gap-4 p-4 pb-8">
            {activeVote && renderActiveVoteBanner()}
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

                      <div className="flex items-center gap-1 shrink-0">
                        {!memberIsCaptain &&
                          member.id !== currentPlayer.id &&
                          !activeVote && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={busyId === member.id}
                              onClick={() => handleStartKickVote(member)}
                              className="text-amber-400 hover:bg-amber-500/15 hover:text-amber-300 h-8 px-2 text-xs"
                            >
                              <Gavel className="size-3.5 mr-1" />
                              Vota
                            </Button>
                          )}

                        {isCaptain && !memberIsCaptain && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={busyId === member.id}
                            onClick={() => handleRemove(member)}
                            className="text-red-400 hover:bg-red-500/15 hover:text-red-300 h-8 px-2 text-xs"
                          >
                            <UserMinus className="size-3.5 mr-1" />
                            Rimuovi
                          </Button>
                        )}
                      </div>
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
      )}
    </div>
  );
}
