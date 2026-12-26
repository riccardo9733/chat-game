"use client";

import { useEffect, useState } from "react";
import {
  Shield,
  UserPlus,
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
import { getAvatarStyle, getInitials } from "@/lib/avatar";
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
  const progressPct = myTeam
    ? Math.min(100, Math.round((myTeam.memberIds.length / myTeam.targetSize) * 100))
    : 0;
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
      toast.error(err instanceof Error ? err.message : "Errore nella votazione.");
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
    activeVote && (activeVote.startedById === currentPlayer.id || isCaptain)
  );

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

  const renderActiveVoteBanner = () => {
    if (!activeVote || !myTeam) return null;
    return (
      <div className="rounded-xl border border-[#F5B041]/40 bg-[#F5B041]/10 p-3 flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <Gavel className="size-4 shrink-0 text-[#F5B041] mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F5F5F5] leading-snug">
                {activeVote.startedByName} propone di espellere{" "}
                <span className="text-[#F5B041]">{activeVote.targetName}</span>
              </p>
              <p className="text-[11px] text-[#7F91A4] tabular-nums">
                Espelli: <strong className="text-[#F5F5F5]">{activeVote.votesYes.length}/{voteMajority}</strong>
                {" · "}
                Tieni: <strong className="text-[#F5F5F5]">{activeVote.votesNo.length}</strong>
              </p>
            </div>
          </div>
          {canCancelVote && (
            <button
              type="button"
              disabled={busyId === "cancel-vote"}
              onClick={handleCancelKickVote}
              aria-label="Annulla votazione"
              className="text-[#7F91A4] hover:text-[#F5F5F5] shrink-0"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        {isVoteTarget ? (
          <p className="text-[11px] text-[#E53935] font-medium">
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
                "h-8 text-xs font-semibold rounded-lg",
                myVoteYes
                  ? "bg-[#E53935] text-white hover:bg-[#E53935]/90"
                  : "bg-[#1E2C3A] text-[#E53935] border border-[#E53935]/40 hover:bg-[#E53935]/15"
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
                "h-8 text-xs font-semibold rounded-lg",
                myVoteNo
                  ? "bg-[#4DCD5E] text-[#0E1621] hover:bg-[#4DCD5E]/90"
                  : "bg-[#1E2C3A] text-[#F5F5F5] border border-[#242F3D] hover:bg-[#242F3D]"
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

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      {/* Selettore Membri / Chat Squadra */}
      {myTeam && (
        <div className="shrink-0 grid grid-cols-2 gap-1.5 border-b border-[#242F3D] bg-[#17212B] px-3 py-2">
          <button
            type="button"
            onClick={() => setSubView("members")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors tabular-nums",
              subView === "members"
                ? "bg-[#2AABEE]/15 text-[#2AABEE] border border-[#2AABEE]/40"
                : "bg-[#1E2C3A] text-[#7F91A4] border border-[#242F3D]"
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
              "flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors",
              subView === "chat"
                ? "bg-[#2AABEE]/15 text-[#2AABEE] border border-[#2AABEE]/40"
                : "bg-[#1E2C3A] text-[#7F91A4] border border-[#242F3D]"
            )}
          >
            <MessageCircle className="size-3.5" />
            Chat Squadra
            {unreadCount > 0 && (
              <span className="ml-0.5 flex min-w-4 h-4 items-center justify-center rounded-full bg-[#2AABEE] px-1 text-[10px] font-bold text-white tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      )}

      {myTeam && subView === "chat" ? (
        <div className="flex flex-1 min-h-0 flex-col">
          {activeVote && (
            <div className="shrink-0 px-3 pt-2 bg-[#0E1621]">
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
            emptyMessage={`Chat privata di ${myTeam.name}: solo i membri attuali possono leggere questi messaggi.`}
            onInputFocusChange={onInputFocusChange}
          />
        </div>
      ) : (
        <ScrollArea className="flex-1 min-h-0 overscroll-contain bg-[#0E1621]">
          <div className="mx-auto flex w-full max-w-md flex-col gap-4 p-4 pb-8">
            {activeVote && renderActiveVoteBanner()}

            {/* Banner ultimo errore verifica */}
            {room.lastErrorCount !== null && room.lastErrorCount > 0 && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#E53935]/40 bg-[#E53935]/10 p-3 text-sm text-[#F5F5F5]">
                <AlertTriangle className="size-5 shrink-0 text-[#E53935] mt-0.5" />
                <div>
                  <p className="font-semibold text-[#E53935]">Verifica fallita</p>
                  <p className="text-xs text-[#F5F5F5]/85">
                    Ci sono <strong>{room.lastErrorCount}</strong> giocatori nella
                    squadra sbagliata! Correggete prima che scada il tempo.
                  </p>
                </div>
              </div>
            )}

            {/* Pulsante Verifica Cooperativa */}
            {allTeamsFull && (
              <Card className="border-[#4DCD5E]/50 bg-[#4DCD5E]/10 py-4 shadow-none">
                <CardContent className="px-4 flex flex-col gap-2 items-center text-center">
                  <CheckCircle2 className="size-7 text-[#4DCD5E]" />
                  <p className="text-sm font-semibold text-[#F5F5F5]">
                    Tutte le squadre sono al completo!
                  </p>
                  {isHost ? (
                    <Button
                      type="button"
                      disabled={verifying}
                      onClick={handleVerify}
                      className="mt-1 w-full h-11 rounded-xl bg-[#4DCD5E] text-[#0E1621] hover:bg-[#4DCD5E]/90 font-bold"
                    >
                      {verifying ? "Verifica in corso…" : "VERIFICA TUTTE LE SQUADRE"}
                    </Button>
                  ) : (
                    <p className="text-xs text-[#7F91A4]">
                      In attesa che l&apos;Host avvii la verifica finale…
                    </p>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Vista principale stile "Info Gruppo Telegram" */}
            {myTeam ? (
              <Card className="bg-[#17212B] border-[#242F3D] py-0 gap-0 overflow-hidden shadow-none">
                <CardHeader className="px-4 py-3.5 border-b border-[#242F3D]/60">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-base font-semibold">
                      <Shield className="size-5 text-[#2AABEE]" />
                      {myTeam.name}
                    </CardTitle>
                    <span
                      className={cn(
                        "font-mono text-xs font-semibold tabular-nums",
                        isFull ? "text-[#4DCD5E]" : "text-[#2AABEE]"
                      )}
                    >
                      {myTeam.memberIds.length} / {myTeam.targetSize}
                    </span>
                  </div>
                  {/* Progress bar sottile stile Telegram */}
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#242F3D]">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        isFull ? "bg-[#4DCD5E]" : "bg-[#2AABEE]"
                      )}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-[#7F91A4]">
                    {isCaptain
                      ? "Sei il Capo di questa squadra. Recluta i compagni con la tua stessa parola segreta."
                      : `Capo squadra: ${myTeam.captainName}`}
                  </p>
                </CardHeader>

                <CardContent className="p-0">
                  {myTeam.memberIds.map((memberId) => {
                    const member = playersById.get(memberId);
                    if (!member) return null;
                    const memberIsCaptain = member.id === myTeam.captainId;
                    return (
                      <div
                        key={member.id}
                        className="flex items-center justify-between py-2.5 px-3 border-b border-[#242F3D]/60 last:border-b-0"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar className="size-9 shrink-0">
                            <AvatarFallback
                              style={getAvatarStyle(member.id)}
                              className="text-xs font-bold"
                            >
                              {getInitials(member.nickname)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#F5F5F5]">
                              {member.nickname}
                              {member.id === currentPlayer.id && (
                                <span className="ml-1.5 text-xs text-[#2AABEE]">
                                  (tu)
                                </span>
                              )}
                            </p>
                            {memberIsCaptain && (
                              <p className="flex items-center gap-1 text-[11px] font-semibold text-[#F5B041]">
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
                                className="text-[#F5B041] hover:bg-[#F5B041]/15 h-8 px-2 text-xs rounded-lg"
                              >
                                <Gavel className="size-3.5 mr-1" />
                                Vota
                              </Button>
                            )}

                          {isCaptain && !memberIsCaptain && (
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              disabled={busyId === member.id}
                              onClick={() => handleRemove(member)}
                              aria-label={`Rimuovi ${member.nickname}`}
                              className="text-[#E53935] hover:bg-[#E53935]/15 size-8 rounded-lg"
                            >
                              <X className="size-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {isCaptain && (
                    <div className="p-3 border-t border-[#242F3D]/60">
                      <Button
                        type="button"
                        disabled={isFull}
                        onClick={() => setInviteOpen(true)}
                        className="w-full h-10 rounded-xl bg-[#2AABEE] text-white hover:bg-[#229ED9] font-semibold disabled:opacity-45"
                      >
                        <UserPlus className="size-4 mr-2" />
                        {isFull ? "Squadra al completo" : "+ Invita giocatore"}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : (
              <Card className="bg-[#17212B] border-[#242F3D] py-6 shadow-none">
                <CardContent className="px-4 flex flex-col items-center text-center gap-2">
                  <div className="flex size-12 items-center justify-center rounded-full bg-[#1E2C3A] text-[#2AABEE]">
                    <Clock className="size-6" />
                  </div>
                  <h2 className="text-base font-semibold text-[#F5F5F5]">
                    In attesa di invito
                  </h2>
                  <p className="text-xs text-[#7F91A4] max-w-xs">
                    Fatti riconoscere dal tuo Capo squadra. Quando riceverai un
                    invito, apparirà subito qui.
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Riepilogo stato di tutte le squadre */}
            <Card className="bg-[#17212B] border-[#242F3D] py-0 gap-0 overflow-hidden shadow-none">
              <CardHeader className="px-4 py-3 border-b border-[#242F3D]/60">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <Users className="size-4 text-[#2AABEE]" />
                  Stato squadre
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {teams.map((t) => {
                  const complete = t.memberIds.length === t.targetSize;
                  return (
                    <div
                      key={t.id}
                      className="flex items-center justify-between py-2.5 px-3 border-b border-[#242F3D]/60 last:border-b-0"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#F5F5F5] truncate">
                          {t.name}
                        </p>
                        <p className="text-[11px] text-[#7F91A4] truncate">
                          Capo: {t.captainName}
                        </p>
                      </div>
                      <Badge
                        className={cn(
                          "font-mono text-xs shrink-0 tabular-nums",
                          complete
                            ? "bg-[#4DCD5E]/15 text-[#4DCD5E] border-[#4DCD5E]/30"
                            : "bg-[#1E2C3A] text-[#F5F5F5] border-[#242F3D]"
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
              <DialogContent className="bg-[#1E2C3A] border-[#2AABEE]/40 text-[#F5F5F5] max-w-[92vw] sm:max-w-sm rounded-2xl shadow-none">
                <DialogHeader>
                  <DialogTitle className="text-base font-semibold">
                    Invita in {myTeam?.name}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#7F91A4]">
                    I Capi squadra non possono essere invitati. Se un giocatore è
                    già in un&apos;altra squadra, si sposterà solo se accetta.
                  </DialogDescription>
                </DialogHeader>
                <div className="max-h-[55dvh] overflow-y-auto flex flex-col divide-y divide-[#242F3D]/60 pr-1">
                  {invitablePlayers.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#7F91A4]">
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
                          className="flex items-center justify-between gap-2 py-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar className="size-8 shrink-0">
                              <AvatarFallback
                                style={getAvatarStyle(p.id)}
                                className="text-xs font-bold"
                              >
                                {getInitials(p.nickname)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">
                                {p.nickname}
                              </p>
                              <p className="truncate text-[11px] text-[#7F91A4]">
                                {alreadyInvitedByMe
                                  ? "Invito già inviato"
                                  : otherTeam
                                    ? `In ${otherTeam.name}`
                                    : "Senza squadra"}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busyId === p.id || alreadyInvitedByMe}
                            onClick={() => handleInvite(p)}
                            className={cn(
                              "rounded-full px-3 py-1.5 text-xs font-semibold shrink-0 disabled:opacity-45 transition-colors",
                              alreadyInvitedByMe
                                ? "bg-[#17212B] text-[#7F91A4] border border-[#242F3D]"
                                : "bg-[#2AABEE] text-white hover:bg-[#229ED9]"
                            )}
                          >
                            {alreadyInvitedByMe ? "Inviato" : "+ Invita"}
                          </button>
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
