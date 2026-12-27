"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  EyeOff,
  Flame,
  Ghost,
  Hash,
  LogOut,
  MessageSquare,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
  Skull,
  Sparkles,
  Users,
  Wrench,
  Zap,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { db } from "@/lib/firebase";
import { formatCountdown, getAvatarStyle, getInitials } from "@/lib/avatar";
import { leaveRoom } from "@/lib/gameLogic";
import {
  callEmergency,
  cancelChannelMove,
  completeAmongTask,
  completeChannelMove,
  getRemainingKillCooldownMs,
  getRemainingSabotageCooldownMs,
  getRemainingTunnelCooldownMs,
  handleSabotageTimeout,
  killPlayer,
  reportBody,
  requestSyncTask,
  resetAmongRoomToLobby,
  sendAmongMessage,
  simulateAmongTask,
  startChannelMove,
  toggleReactorStabilize,
  triggerSabotage,
  tunnelToChannel,
} from "@/lib/amongChatLogic";
import {
  AMONG_CHANNEL_META,
  type AmongLogDoc,
  type AmongMessageDoc,
  type AmongTask,
} from "@/types/amongChat";
import type { PlayerDoc, RoomDoc } from "@/types/game";
import { AmongRoleButton } from "@/components/amongchat/AmongRoleButton";
import { AmongTaskModal } from "@/components/amongchat/AmongTaskModal";
import { AmongMeetingView } from "@/components/amongchat/AmongMeetingView";
import { cn } from "@/lib/utils";

interface AmongChatGameProps {
  roomCode: string;
  room: RoomDoc;
  players: PlayerDoc[];
  currentPlayer: PlayerDoc;
}

type BottomTab = "channels" | "tasks";

export function AmongChatGame({
  roomCode,
  room,
  players,
  currentPlayer,
}: AmongChatGameProps) {
  const router = useRouter();
  const [messages, setMessages] = useState<AmongMessageDoc[]>([]);
  const [logs, setLogs] = useState<AmongLogDoc[]>([]);
  const [bottomTab, setBottomTab] = useState<BottomTab>("channels");
  const [viewingChannel, setViewingChannel] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [exitOpen, setExitOpen] = useState(false);
  const [exitBusy, setExitBusy] = useState<"leave" | "lobby" | null>(null);
  const [killModalOpen, setKillModalOpen] = useState(false);
  const [sabotageModalOpen, setSabotageModalOpen] = useState(false);
  const [activeTaskModal, setActiveTaskModal] = useState<{
    task: AmongTask | null;
    simulate: boolean;
  } | null>(null);
  const [viewportStyle, setViewportStyle] = useState<
    React.CSSProperties | undefined
  >(undefined);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const moveCompleteTriggeredRef = useRef<number | null>(null);
  const sabotageTimeoutRef = useRef<number | null>(null);

  const among = room.among;
  const pAmong = currentPlayer.among;
  const isHost = room.hostId === currentPlayer.id;
  const isAlive = Boolean(pAmong?.isAlive);
  const isImpostor = pAmong?.role === "impostor";
  const currentChannel = pAmong?.currentChannel ?? "mensa";

  // Visual viewport for mobile keyboard
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const vv = window.visualViewport;
    const update = () => {
      setViewportStyle({
        height: `${vv.height}px`,
        top: `${vv.offsetTop}px`,
      });
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  // Firestore listeners for amongMessages & amongLogs
  useEffect(() => {
    const msgsQuery = query(
      collection(db, "rooms", roomCode, "amongMessages"),
      orderBy("createdAt", "asc")
    );
    const unsubMsgs = onSnapshot(msgsQuery, (snap) => {
      setMessages(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AmongMessageDoc, "id">),
        }))
      );
    });

    const logsQuery = query(
      collection(db, "rooms", roomCode, "amongLogs"),
      orderBy("createdAt", "desc"),
      limit(15)
    );
    const unsubLogs = onSnapshot(logsQuery, (snap) => {
      setLogs(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AmongLogDoc, "id">),
        }))
      );
    });

    return () => {
      unsubMsgs();
      unsubLogs();
    };
  }, [roomCode]);

  // Ticker per cooldown, spostamenti e sabotaggi
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  // Completamento automatico spostamento da 3s
  useEffect(() => {
    if (!pAmong?.movingToChannel || !pAmong.moveCompletesAt) {
      moveCompleteTriggeredRef.current = null;
      return;
    }
    if (
      nowMs >= pAmong.moveCompletesAt &&
      moveCompleteTriggeredRef.current !== pAmong.moveCompletesAt
    ) {
      moveCompleteTriggeredRef.current = pAmong.moveCompletesAt;
      const target = pAmong.movingToChannel;
      completeChannelMove(roomCode, currentPlayer.id)
        .then((res) => {
          if (res.moved) setViewingChannel(target);
        })
        .catch(() => {
          moveCompleteTriggeredRef.current = null;
        });
    }
  }, [nowMs, pAmong?.movingToChannel, pAmong?.moveCompletesAt, roomCode, currentPlayer.id]);

  // Timeout sabotaggio
  useEffect(() => {
    if (!among?.sabotage) {
      sabotageTimeoutRef.current = null;
      return;
    }
    const endMs = among.sabotage.endsAt.toMillis();
    if (nowMs >= endMs && sabotageTimeoutRef.current !== endMs) {
      sabotageTimeoutRef.current = endMs;
      handleSabotageTimeout(roomCode).catch(() => {
        sabotageTimeoutRef.current = null;
      });
    }
  }, [nowMs, among?.sabotage, roomCode]);

  const impostorPartners = useMemo(() => {
    if (!isImpostor) return [];
    return players
      .filter((p) => p.id !== currentPlayer.id && p.among?.role === "impostor")
      .map((p) => p.nickname);
  }, [players, currentPlayer.id, isImpostor]);

  const activeChannels = useMemo(
    () => among?.activeChannels ?? ["mensa", "server", "reattore"],
    [among?.activeChannels]
  );

  // Canali speciali visibili
  const specialChannels = useMemo(() => {
    const list: string[] = [];
    if (isImpostor) list.push("ombra");
    if (!isAlive) list.push("aldila");
    return list;
  }, [isImpostor, isAlive]);

  const openChannelId = viewingChannel;
  const isSpecialChannel =
    openChannelId === "ombra" || openChannelId === "aldila";

  const visibleMessages = useMemo(() => {
    if (!among || !openChannelId) return [];
    return messages.filter((m) => {
      if (m.channelId !== openChannelId) return false;
      if (isSpecialChannel) return true;
      return m.meetingRound === among.meetingRound;
    });
  }, [messages, among, openChannelId, isSpecialChannel]);

  const emergencyMessages = useMemo(() => {
    if (!among) return [];
    return messages.filter(
      (m) =>
        m.channelId === "emergenza" && m.meetingRound === among.meetingRound
    );
  }, [messages, among]);

  useEffect(() => {
    if (openChannelId) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [visibleMessages.length, openChannelId]);

  if (!among || !pAmong) return null;

  const isMeeting = among.phase !== "OPERATIVE";
  const isBlackout = among.sabotage?.type === "blackout";
  const isReactor = among.sabotage?.type === "reactor";
  const blackoutForMe = isBlackout && !isImpostor;

  const sabotageRemainingMs = among.sabotage
    ? Math.max(0, among.sabotage.endsAt.toMillis() - nowMs)
    : 0;
  const killCdMs = getRemainingKillCooldownMs(pAmong.lastKillAt, nowMs);
  const tunnelCdMs = getRemainingTunnelCooldownMs(pAmong.lastTunnelAt, nowMs);
  const sabotageCdMs = getRemainingSabotageCooldownMs(
    among.lastSabotageEndedAt,
    nowMs
  );
  const emergencyCdMs = among.nextEmergencyAllowedAt
    ? Math.max(0, among.nextEmergencyAllowedAt.toMillis() - nowMs)
    : 0;

  const playersInCurrentChannel = players.filter(
    (p) => p.among?.isAlive && p.among.currentChannel === currentChannel
  );
  const killTargets = playersInCurrentChannel.filter(
    (p) => p.id !== currentPlayer.id && p.among?.role === "crewmate"
  );
  const bodiesHere = among.bodies.filter(
    (b) => !b.reported && b.channelId === currentChannel
  );

  const myTasksHere = pAmong.tasks.filter(
    (t) => t.channelId === currentChannel && !t.completed
  );
  const pendingCountByChannel = new Map<string, number>();
  for (const t of pAmong.tasks) {
    if (!t.completed) {
      pendingCountByChannel.set(
        t.channelId,
        (pendingCountByChannel.get(t.channelId) ?? 0) + 1
      );
    }
  }

  const isStabilizing = Boolean(
    isReactor && among.sabotage?.stabilizingIds.includes(currentPlayer.id)
  );
  const stabilizingCount = among.sabotage?.stabilizingIds.length ?? 0;

  const handleOpenChannel = (channelId: string) => {
    if (channelId === "ombra" || channelId === "aldila") {
      setViewingChannel(channelId);
      setBottomTab("channels");
      return;
    }
    // Se sono fantasma o già in quel canale, entro subito
    if (!isAlive || currentChannel === channelId) {
      setViewingChannel(channelId);
      setBottomTab("channels");
      return;
    }
    // Avvia spostamento normale di 3 secondi
    startChannelMove(roomCode, currentPlayer.id, channelId).catch((err) => {
      toast.error(err instanceof Error ? err.message : "Errore spostamento.");
    });
  };

  const handleTunnel = async (channelId: string) => {
    try {
      await tunnelToChannel(roomCode, currentPlayer.id, channelId);
      setViewingChannel(channelId);
      toast.success(`Proxy completato verso #${channelId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Proxy non disponibile.");
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || !openChannelId || sending) return;
    if (!isSpecialChannel && !isAlive) {
      toast.error("Da Fantasma puoi scrivere solo in #aldila.");
      return;
    }
    setSending(true);
    try {
      setDraft("");
      await sendAmongMessage(roomCode, {
        channelId: openChannelId,
        meetingRound: among.meetingRound,
        senderId: currentPlayer.id,
        senderName: currentPlayer.nickname,
        text: clean,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore invio.");
    } finally {
      setSending(false);
    }
  };

  const handleLeaveGame = async () => {
    setExitBusy("leave");
    try {
      await leaveRoom(roomCode, currentPlayer.id);
      router.push("/");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore uscita.");
      setExitBusy(null);
    }
  };

  const handleReturnLobby = async () => {
    setExitBusy("lobby");
    try {
      await resetAmongRoomToLobby(roomCode);
      setExitOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore ritorno Lobby.");
    } finally {
      setExitBusy(null);
    }
  };

  const openMeta = openChannelId ? AMONG_CHANNEL_META[openChannelId] : null;
  const moveRemainingSec = pAmong.moveCompletesAt
    ? Math.max(0, Math.ceil((pAmong.moveCompletesAt - nowMs) / 1000))
    : 0;

  return (
    <div
      style={viewportStyle}
      className="fixed inset-x-0 top-0 h-[100dvh] flex flex-col bg-[#0E1621] text-[#F5F5F5] overflow-hidden"
    >
      {/* Header fisso */}
      <header className="shrink-0 bg-[#17212B] border-b border-[#242F3D]">
        <div className="h-14 px-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {openChannelId && !isMeeting ? (
              <button
                type="button"
                onClick={() => setViewingChannel(null)}
                aria-label="Torna ai canali"
                className="flex size-9 shrink-0 items-center justify-center rounded-full text-[#F5F5F5] hover:bg-[#1E2C3A]"
              >
                <ArrowLeft className="size-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setExitOpen(true)}
                aria-label="Esci"
                className="flex size-9 shrink-0 items-center justify-center rounded-full text-[#7F91A4] hover:bg-[#1E2C3A] hover:text-[#F5F5F5]"
              >
                <LogOut className="size-4" />
              </button>
            )}

            <div className="min-w-0 flex-1">
              {openChannelId && !isMeeting ? (
                <>
                  <p className="truncate text-[15px] font-semibold leading-tight">
                    {openMeta?.emoji} #{openChannelId}
                  </p>
                  <p className="truncate text-[11px] text-[#7F91A4] leading-tight">
                    {isSpecialChannel
                      ? openChannelId === "ombra"
                        ? "Chat segreta Impostori"
                        : "Chat riservata Fantasmi"
                      : blackoutForMe
                        ? "Segnale oscurato…"
                        : `${playersInCurrentChannel.length} vivi presenti`}
                  </p>
                </>
              ) : (
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span
                    className={cn(
                      "inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide",
                      isMeeting
                        ? "bg-[#4DCD5E]/15 text-[#4DCD5E]"
                        : "bg-[#1E2C3A] text-[#B0BEC5]"
                    )}
                  >
                    {isMeeting
                      ? "🎙️ MEETING — Discussione aperta"
                      : "🔇 SILENZIO — Solo Chat"}
                  </span>
                  {!isAlive && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-[#7F91A4]">
                      <Ghost className="size-3" /> Modalità Fantasma
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <AmongRoleButton
            role={pAmong.role}
            isAlive={isAlive}
            impostorPartners={impostorPartners}
          />
        </div>

        {/* Barra progresso task globale */}
        <div className="px-3 pb-2 flex items-center gap-2">
          <div className="flex-1 h-2 rounded-full bg-[#0E1621] overflow-hidden border border-[#242F3D]">
            <div
              className="h-full bg-[#4DCD5E] transition-all duration-500"
              style={{ width: `${among.displayedTaskProgress}%` }}
            />
          </div>
          <span className="text-[10px] font-mono font-semibold text-[#86EFAC] tabular-nums w-8 text-right">
            {among.displayedTaskProgress}%
          </span>
        </div>

        {/* Banner sabotaggio attivo */}
        {among.sabotage && !isMeeting && (
          <div
            className={cn(
              "px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold border-t",
              isReactor
                ? "bg-[#B71C1C]/35 border-[#E53935]/50 text-[#FFCDD2] animate-pulse"
                : "bg-[#1E2C3A] border-[#F5B041]/40 text-[#FDE68A]"
            )}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              {isReactor ? (
                <Flame className="size-4 shrink-0 text-[#E53935]" />
              ) : (
                <EyeOff className="size-4 shrink-0 text-[#F5B041]" />
              )}
              <span className="truncate">
                {isReactor
                  ? `ALLARME REATTORE (${stabilizingCount}/2 in #reattore)`
                  : "OSCURAMENTO ATTIVO"}
              </span>
            </div>
            <span className="font-mono tabular-nums shrink-0">
              {formatCountdown(sabotageRemainingMs)}
            </span>
          </div>
        )}

        {/* Banner spostamento in corso (3s) */}
        {pAmong.movingToChannel && !isMeeting && (
          <div className="px-3 py-2 bg-[#2AABEE]/15 border-t border-[#2AABEE]/30 flex items-center justify-between gap-2 text-xs">
            <span className="text-[#93C5FD] font-medium truncate">
              Connessione a #{pAmong.movingToChannel}… ({moveRemainingSec}s)
            </span>
            <button
              type="button"
              onClick={() => cancelChannelMove(roomCode, currentPlayer.id)}
              className="text-[11px] font-semibold text-[#F5F5F5] underline shrink-0"
            >
              Annulla
            </button>
          </div>
        )}
      </header>

      {/* BODY: Meeting forzato */}
      {isMeeting ? (
        <AmongMeetingView
          roomCode={roomCode}
          among={among}
          revealRoleOnEject={room.amongSettings?.revealRoleOnEject ?? true}
          players={players}
          currentPlayer={currentPlayer}
          messages={emergencyMessages}
        />
      ) : openChannelId ? (
        /* VISTA CHAT DEL CANALE */
        <div className="flex flex-1 min-h-0 flex-col">
          {/* Header presenze + azioni canale */}
          {!isSpecialChannel && (
            <div className="shrink-0 border-b border-[#242F3D] bg-[#131C26] px-3 py-2 space-y-2">
              {/* Presenze */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <Users className="size-3.5 shrink-0 text-[#7F91A4]" />
                {blackoutForMe ? (
                  <span className="text-[11px] text-[#FDE68A] italic">
                    Sensori offline — identità nascoste
                  </span>
                ) : (
                  playersInCurrentChannel.map((p) => (
                    <span
                      key={p.id}
                      className="shrink-0 rounded-full bg-[#1E2C3A] px-2 py-0.5 text-[11px] text-[#F5F5F5]"
                    >
                      {p.nickname}
                      {p.id === currentPlayer.id ? " (tu)" : ""}
                    </span>
                  ))
                )}
              </div>

              {/* Box live #sicurezza */}
              {openChannelId === "sicurezza" && (
                <div className="rounded-xl border border-[#242F3D] bg-[#0E1621] p-2 max-h-28 overflow-y-auto">
                  <p className="text-[10px] uppercase tracking-wider text-[#2AABEE] font-semibold mb-1 flex items-center gap-1">
                    <Radio className="size-3" /> Feed Movimenti (ultimi 15)
                  </p>
                  {logs.length === 0 ? (
                    <p className="text-[11px] text-[#7F91A4]">
                      Nessun movimento registrato.
                    </p>
                  ) : (
                    <ul className="space-y-0.5">
                      {logs.map((l) => (
                        <li
                          key={l.id}
                          className="text-[11px] font-mono text-[#B0BEC5]"
                        >
                          {l.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Pulsanti azione contestuali */}
              <div className="flex flex-wrap gap-1.5">
                {/* Segnala corpo */}
                {isAlive &&
                  bodiesHere.map((body) => (
                    <Button
                      key={body.id}
                      type="button"
                      size="sm"
                      onClick={() =>
                        reportBody(roomCode, currentPlayer.id, body.id).catch(
                          (err) =>
                            toast.error(
                              err instanceof Error
                                ? err.message
                                : "Errore segnalazione."
                            )
                        )
                      }
                      className="h-8 rounded-xl bg-[#E53935] text-white hover:bg-[#C62828] text-xs font-bold"
                    >
                      <ShieldAlert className="size-3.5 mr-1" />
                      SEGNALA {body.victimName}
                    </Button>
                  ))}

                {/* Stabilizza reattore */}
                {isAlive && isReactor && openChannelId === "reattore" && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      toggleReactorStabilize(
                        roomCode,
                        currentPlayer.id,
                        !isStabilizing
                      ).catch(() => {})
                    }
                    className={cn(
                      "h-8 rounded-xl text-xs font-bold",
                      isStabilizing
                        ? "bg-[#4DCD5E] text-[#0E1621] hover:bg-[#4DCD5E]/90"
                        : "bg-[#F5B041] text-[#0E1621] hover:bg-[#F5B041]/90"
                    )}
                  >
                    <Flame className="size-3.5 mr-1" />
                    {isStabilizing
                      ? `Stabilizzando (${stabilizingCount}/2)`
                      : "Stabilizza Reattore"}
                  </Button>
                )}

                {/* Riunione d'emergenza in #mensa */}
                {isAlive && openChannelId === "mensa" && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      pAmong.emergencyUsed ||
                      Boolean(among.sabotage) ||
                      emergencyCdMs > 0
                    }
                    onClick={() =>
                      callEmergency(roomCode, currentPlayer.id).catch((err) =>
                        toast.error(
                          err instanceof Error
                            ? err.message
                            : "Riunione non disponibile."
                        )
                      )
                    }
                    className="h-8 rounded-xl bg-[#F5B041] text-[#0E1621] hover:bg-[#F5B041]/90 text-xs font-bold disabled:opacity-45"
                  >
                    <AlertTriangle className="size-3.5 mr-1" />
                    {pAmong.emergencyUsed
                      ? "Emergenza usata"
                      : emergencyCdMs > 0
                        ? `Emergenza (${Math.ceil(emergencyCdMs / 1000)}s)`
                        : "Riunione d'Emergenza"}
                  </Button>
                )}

                {/* Task del canale (Innocenti o Fantasmi) */}
                {!isImpostor && myTasksHere.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      setActiveTaskModal({
                        task: myTasksHere[0],
                        simulate: false,
                      })
                    }
                    className="h-8 rounded-xl bg-[#2AABEE] text-white hover:bg-[#229ED9] text-xs font-semibold"
                  >
                    <Wrench className="size-3.5 mr-1" />
                    Task ({myTasksHere.length})
                  </Button>
                )}

                {/* Azioni Impostore */}
                {isImpostor && isAlive && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        setActiveTaskModal({ task: null, simulate: true })
                      }
                      className="h-8 rounded-xl bg-[#1E2C3A] border border-[#242F3D] text-[#F5F5F5] text-xs"
                    >
                      <Sparkles className="size-3.5 mr-1 text-[#2AABEE]" />
                      Simula Task
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      disabled={killCdMs > 0 || killTargets.length === 0}
                      onClick={() => setKillModalOpen(true)}
                      className="h-8 rounded-xl bg-[#E53935] text-white hover:bg-[#C62828] text-xs font-bold disabled:opacity-45"
                    >
                      <Skull className="size-3.5 mr-1" />
                      {killCdMs > 0
                        ? `Elimina (${Math.ceil(killCdMs / 1000)}s)`
                        : "Elimina"}
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      disabled={Boolean(among.sabotage) || sabotageCdMs > 0}
                      onClick={() => setSabotageModalOpen(true)}
                      className="h-8 rounded-xl bg-[#F5B041]/20 border border-[#F5B041]/40 text-[#FDE68A] text-xs font-semibold disabled:opacity-45"
                    >
                      <Zap className="size-3.5 mr-1" />
                      {sabotageCdMs > 0
                        ? `Sabota (${Math.ceil(sabotageCdMs / 1000)}s)`
                        : "Sabota"}
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Lista messaggi */}
          <div className="chat-wallpaper flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-1.5 overscroll-contain">
            {visibleMessages.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#7F91A4]">
                Nessun messaggio in #{openChannelId}.
              </p>
            ) : (
              visibleMessages.map((m) => {
                if (m.isSystem) {
                  return (
                    <div key={m.id} className="flex justify-center py-0.5">
                      <span className="rounded-full bg-[#1E2C3A] px-3 py-1 text-[11px] text-[#B0BEC5] text-center">
                        {m.text}
                      </span>
                    </div>
                  );
                }
                const mine = m.senderId === currentPlayer.id;
                const displayName =
                  !isSpecialChannel && blackoutForMe && !mine
                    ? "Anonimo"
                    : m.senderName;
                return (
                  <div
                    key={m.id}
                    className={cn("flex", mine ? "justify-end" : "justify-start")}
                  >
                    <div
                      className={cn(
                        "max-w-[82%] rounded-2xl px-3 py-2 text-sm",
                        mine
                          ? "bg-[#2B5278] text-[#F5F5F5]"
                          : "bg-[#182533] text-[#F5F5F5]"
                      )}
                    >
                      {!mine && (
                        <p className="text-[11px] font-semibold text-[#2AABEE] mb-0.5">
                          {displayName}
                        </p>
                      )}
                      <p className="break-words leading-snug">{m.text}</p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input messaggio */}
          <div className="shrink-0 border-t border-[#242F3D] bg-[#17212B] p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
            {isSpecialChannel || isAlive ? (
              <form onSubmit={handleSend} className="flex items-center gap-2">
                <Input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Scrivi in #${openChannelId}…`}
                  maxLength={240}
                  className="h-11 rounded-full bg-[#0E1621] border-[#242F3D] text-base text-[#F5F5F5] placeholder:text-[#7F91A4] px-4 focus-visible:ring-[#2AABEE]"
                />
                <Button
                  type="submit"
                  size="icon"
                  disabled={!draft.trim() || sending}
                  className="size-11 shrink-0 rounded-full bg-[#2AABEE] text-white hover:bg-[#229ED9]"
                  aria-label="Invia"
                >
                  <Send className="size-4" />
                </Button>
              </form>
            ) : (
              <div className="flex items-center justify-center gap-2 py-1.5 text-xs text-[#7F91A4]">
                <Ghost className="size-4" />
                Da Fantasma puoi scrivere solo nel canale #aldila.
              </div>
            )}
          </div>
        </div>
      ) : bottomTab === "channels" ? (
        /* LISTA CANALI STILE TELEGRAM */
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          <div className="divide-y divide-[#242F3D]/60">
            {activeChannels.map((ch) => {
              const meta = AMONG_CHANNEL_META[ch];
              const isHere = currentChannel === ch;
              const pendingTasks = pendingCountByChannel.get(ch) ?? 0;
              const hasBody = among.bodies.some(
                (b) => !b.reported && b.channelId === ch
              );

              return (
                <div
                  key={ch}
                  className={cn(
                    "flex items-center gap-3 px-3.5 py-3 transition-colors",
                    isHere ? "bg-[#2B5278]/25" : "hover:bg-[#17212B]"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenChannel(ch)}
                    className="flex flex-1 items-center gap-3 min-w-0 text-left"
                  >
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#1E2C3A] text-lg">
                      {meta?.emoji ?? <Hash className="size-5" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-[#F5F5F5]">
                          #{ch}
                        </span>
                        {isHere && (
                          <Badge className="bg-[#2AABEE]/20 text-[#2AABEE] border-[#2AABEE]/30 text-[10px] py-0 px-1.5">
                            Sei qui
                          </Badge>
                        )}
                        {hasBody && isHere && (
                          <Badge className="bg-[#E53935]/20 text-[#FF8A80] border-[#E53935]/40 text-[10px] py-0 px-1.5">
                            Corpo!
                          </Badge>
                        )}
                      </div>
                      <p className="truncate text-xs text-[#7F91A4]">
                        {meta?.shortDesc}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {pendingTasks > 0 && !isImpostor && (
                      <span className="flex size-6 items-center justify-center rounded-full bg-[#2AABEE] text-[11px] font-bold text-white tabular-nums">
                        {pendingTasks}
                      </span>
                    )}
                    {isImpostor && isAlive && !isHere && (
                      <button
                        type="button"
                        disabled={tunnelCdMs > 0}
                        onClick={() => handleTunnel(ch)}
                        className="rounded-lg border border-[#E53935]/40 bg-[#E53935]/15 px-2 py-1 text-[10px] font-bold text-[#FF8A80] disabled:opacity-40"
                      >
                        {tunnelCdMs > 0
                          ? `${Math.ceil(tunnelCdMs / 1000)}s`
                          : "Proxy"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Canali speciali */}
            {specialChannels.map((ch) => {
              const meta = AMONG_CHANNEL_META[ch];
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => handleOpenChannel(ch)}
                  className={cn(
                    "w-full flex items-center gap-3 px-3.5 py-3 text-left transition-colors",
                    ch === "ombra"
                      ? "bg-[#E53935]/10 hover:bg-[#E53935]/15"
                      : "bg-[#67E8F9]/5 hover:bg-[#67E8F9]/10"
                  )}
                >
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#1E2C3A] text-lg">
                    {meta?.emoji}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-sm font-semibold text-[#F5F5F5]">
                      #{ch}
                    </span>
                    <p className="truncate text-xs text-[#7F91A4]">
                      {meta?.shortDesc}
                    </p>
                  </div>
                  <Badge className="bg-[#1E2C3A] text-[#7F91A4] border-[#242F3D] text-[10px]">
                    Privato
                  </Badge>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* TAB CHECKLIST TASK */
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2 overscroll-contain">
          {isImpostor && (
            <div className="rounded-xl border border-[#E53935]/30 bg-[#E53935]/10 p-3 text-xs text-[#FFCDD2]">
              Queste sono <strong>finte task</strong> per aiutarti a muoverti in
              modo credibile. Nei canali puoi usare <strong>Simula Task</strong>.
            </div>
          )}
          {pAmong.tasks.map((task) => (
            <button
              key={task.id}
              type="button"
              onClick={() => handleOpenChannel(task.channelId)}
              className={cn(
                "w-full flex items-center justify-between gap-3 rounded-xl border px-3 py-3 text-left transition-colors",
                task.completed
                  ? "border-[#4DCD5E]/30 bg-[#13261B]/60 opacity-75"
                  : "border-[#242F3D] bg-[#17212B] hover:border-[#2AABEE]/50"
              )}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {task.completed ? (
                  <CheckCircle2 className="size-4 shrink-0 mt-0.5 text-[#4DCD5E]" />
                ) : (
                  <Clock className="size-4 shrink-0 mt-0.5 text-[#2AABEE]" />
                )}
                <div className="min-w-0">
                  <p
                    className={cn(
                      "text-sm font-medium",
                      task.completed && "line-through text-[#7F91A4]"
                    )}
                  >
                    {task.title}
                  </p>
                  <p className="text-[11px] text-[#7F91A4]">
                    Canale #{task.channelId} · Tipo: {task.type}
                  </p>
                </div>
              </div>
              <Badge className="bg-[#1E2C3A] text-[#2AABEE] border-[#242F3D] text-[10px] shrink-0">
                Vai
              </Badge>
            </button>
          ))}
        </div>
      )}

      {/* Bottom Tab Bar (nascosta dentro chat canale o meeting) */}
      {!isMeeting && !openChannelId && (
        <nav className="shrink-0 grid grid-cols-2 border-t border-[#242F3D] bg-[#17212B] pb-[env(safe-area-inset-bottom)]">
          <button
            type="button"
            onClick={() => setBottomTab("channels")}
            className={cn(
              "flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold",
              bottomTab === "channels" ? "text-[#2AABEE]" : "text-[#7F91A4]"
            )}
          >
            <MessageSquare className="size-5" />
            Canali
          </button>
          <button
            type="button"
            onClick={() => setBottomTab("tasks")}
            className={cn(
              "flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold",
              bottomTab === "tasks" ? "text-[#2AABEE]" : "text-[#7F91A4]"
            )}
          >
            <ClipboardCheck className="size-5" />
            Task
          </button>
        </nav>
      )}

      {/* Modale Task / Simula Task */}
      <AmongTaskModal
        open={Boolean(activeTaskModal)}
        onOpenChange={(open) => {
          if (!open) setActiveTaskModal(null);
        }}
        task={activeTaskModal?.task ?? null}
        simulateMode={Boolean(activeTaskModal?.simulate)}
        isAlive={isAlive}
        currentPlayerId={currentPlayer.id}
        syncRequest={among.syncRequests?.[currentChannel] ?? null}
        onRequestSync={() =>
          requestSyncTask(
            roomCode,
            currentChannel,
            currentPlayer.id,
            currentPlayer.nickname
          )
        }
        onComplete={async () => {
          if (activeTaskModal?.simulate) {
            await simulateAmongTask(
              roomCode,
              currentChannel,
              among.meetingRound,
              currentPlayer.nickname
            );
            toast.success("Falsa diagnostica inviata!");
          } else if (activeTaskModal?.task) {
            await completeAmongTask(
              roomCode,
              currentPlayer.id,
              activeTaskModal.task.id
            );
            toast.success("Task completata!");
          }
        }}
      />

      {/* Modale Elimina (Impostore) */}
      <Dialog open={killModalOpen} onOpenChange={setKillModalOpen}>
        <DialogContent className="bg-[#1E2C3A] border-[#242F3D] text-[#F5F5F5] max-w-[92vw] sm:max-w-xs rounded-2xl shadow-none">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              Scegli bersaglio
            </DialogTitle>
            <DialogDescription className="text-xs text-[#7F91A4]">
              Innocenti vivi presenti in #{currentChannel}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            {killTargets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={async () => {
                  setKillModalOpen(false);
                  try {
                    await killPlayer(roomCode, currentPlayer.id, t.id);
                    toast.success(`${t.nickname} eliminato.`);
                  } catch (err) {
                    toast.error(
                      err instanceof Error
                        ? err.message
                        : "Impossibile eliminare."
                    );
                  }
                }}
                className="w-full flex items-center gap-2.5 rounded-xl border border-[#E53935]/40 bg-[#E53935]/15 px-3 py-2.5 text-left hover:bg-[#E53935]/25"
              >
                <Avatar className="size-8 shrink-0">
                  <AvatarFallback
                    style={getAvatarStyle(t.id)}
                    className="text-[11px] font-bold"
                  >
                    {getInitials(t.nickname)}
                  </AvatarFallback>
                </Avatar>
                <span className="text-sm font-semibold text-[#F5F5F5]">
                  {t.nickname}
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Modale Sabotaggio (Impostore) */}
      <Dialog open={sabotageModalOpen} onOpenChange={setSabotageModalOpen}>
        <DialogContent className="bg-[#1E2C3A] border-[#242F3D] text-[#F5F5F5] max-w-[92vw] sm:max-w-xs rounded-2xl shadow-none">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              Attiva Sabotaggio
            </DialogTitle>
            <DialogDescription className="text-xs text-[#7F91A4]">
              Scegli quale sistema compromettere.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              onClick={async () => {
                setSabotageModalOpen(false);
                try {
                  await triggerSabotage(roomCode, currentPlayer.id, "blackout");
                  toast.success("Oscuramento attivato!");
                } catch (err) {
                  toast.error(
                    err instanceof Error ? err.message : "Errore sabotaggio."
                  );
                }
              }}
              className="w-full h-11 rounded-xl bg-[#17212B] border border-[#F5B041]/40 text-[#FDE68A] hover:bg-[#242F3D] justify-start"
            >
              <EyeOff className="size-4 mr-2" />
              Oscuramento (15s) — anonimizza chat
            </Button>
            <Button
              type="button"
              onClick={async () => {
                setSabotageModalOpen(false);
                try {
                  await triggerSabotage(roomCode, currentPlayer.id, "reactor");
                  toast.success("Allarme Reattore attivato!");
                } catch (err) {
                  toast.error(
                    err instanceof Error ? err.message : "Errore sabotaggio."
                  );
                }
              }}
              className="w-full h-11 rounded-xl bg-[#E53935]/20 border border-[#E53935]/50 text-[#FFCDD2] hover:bg-[#E53935]/30 justify-start"
            >
              <Flame className="size-4 mr-2" />
              Allarme Critico (35s) — #reattore
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog uscita */}
      {exitOpen && (
        <Dialog open={exitOpen} onOpenChange={setExitOpen}>
          <DialogContent className="bg-[#1E2C3A] border-[#242F3D] text-[#F5F5F5] max-w-[92vw] sm:max-w-sm rounded-2xl shadow-none">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold">
                Uscire dalla partita?
              </DialogTitle>
              <DialogDescription className="text-xs text-[#7F91A4]">
                {isHost
                  ? "Puoi riportare tutti in Lobby o uscire solo tu."
                  : "Se esci, verrai rimosso dalla stanza."}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex-col gap-2 sm:flex-col">
              {isHost && (
                <Button
                  type="button"
                  disabled={exitBusy !== null}
                  onClick={handleReturnLobby}
                  className="w-full h-10 rounded-xl bg-[#2AABEE] text-white hover:bg-[#229ED9] font-semibold"
                >
                  <RotateCcw className="size-4 mr-2" />
                  {exitBusy === "lobby"
                    ? "Ritorno in Lobby…"
                    : "Termina e torna in Lobby"}
                </Button>
              )}
              <Button
                type="button"
                disabled={exitBusy !== null}
                onClick={handleLeaveGame}
                className="w-full h-10 rounded-xl bg-[#E53935] text-white hover:bg-[#E53935]/90 font-semibold"
              >
                <LogOut className="size-4 mr-2" />
                {exitBusy === "leave" ? "Uscita…" : "Esci dalla stanza"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
