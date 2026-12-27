"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import {
  Shield,
  Clock,
  ArrowLeft,
  Loader2,
  AlertTriangle,
  ChevronRight,
  LogOut,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { formatCountdown } from "@/lib/avatar";
import { hapticTap } from "@/lib/haptics";
import { useMobileViewport } from "@/lib/useMobileViewport";
import {
  getRoomMode,
  handleTimeUp,
  joinRoom,
  leaveRoom,
  normalizeRoomCode,
  resetRoomToLobby,
} from "@/lib/gameLogic";
import {
  getOrCreatePlayerId,
  getSavedNickname,
  saveNickname,
} from "@/lib/playerSession";
import { LobbyView } from "@/components/LobbyView";
import { ChatListView } from "@/components/ChatListView";
import { ChatView } from "@/components/ChatView";
import { ClueBoardView } from "@/components/ClueBoardView";
import { GeneralInfoView } from "@/components/GeneralInfoView";
import { KickVoteBanner, TeamView } from "@/components/TeamView";
import { SecretWordButton } from "@/components/SecretWordButton";
import { InviteModal } from "@/components/InviteModal";
import { EndGameView } from "@/components/EndGameView";
import { AmongChatGame } from "@/components/amongchat/AmongChatGame";
import { AmongEndGameView } from "@/components/amongchat/AmongEndGameView";
import { DramaChatGame } from "@/components/dramachat/DramaChatGame";
import { DramaEndGameView } from "@/components/dramachat/DramaEndGameView";
import type { MessageDoc, PlayerDoc, RoomDoc, TeamDoc } from "@/types/game";
import { cn } from "@/lib/utils";

type PlayingView = "list" | "general" | "generalInfo" | "team" | "teamInfo";

function RoomPageContent() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const roomCode = normalizeRoomCode(params?.code ?? "");

  const [playerId, setPlayerId] = useState("");
  const [nicknameDraft, setNicknameDraft] = useState("");
  const [room, setRoom] = useState<RoomDoc | null>(null);
  const [players, setPlayers] = useState<PlayerDoc[]>([]);
  const [teams, setTeams] = useState<TeamDoc[]>([]);
  const [messages, setMessages] = useState<MessageDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [joining, setJoining] = useState(false);
  const [activeView, setActiveView] = useState<PlayingView>("list");
  const [exitOpen, setExitOpen] = useState(false);
  const [exitBusy, setExitBusy] = useState<"leave" | "lobby" | null>(null);
  const [seenGeneralCount, setSeenGeneralCount] = useState(0);
  const [seenTeamCount, setSeenTeamCount] = useState(0);
  const viewportStyle = useMobileViewport();
  const [remainingMs, setRemainingMs] = useState<number>(0);

  const timeoutTriggeredRef = useRef(false);
  const prevErrorCountRef = useRef<number | null>(null);

  useEffect(() => {
    setPlayerId(getOrCreatePlayerId());
    setNicknameDraft(getSavedNickname());
  }, []);

  // Sincronizza activeView con la cronologia browser così il tasto/swipe Indietro mobile
  // torna alla lista chat invece di uscire dalla stanza.
  const navigateView = (next: PlayingView) => {
    if (next === activeView) return;
    if (typeof window !== "undefined") {
      if (next === "list") {
        if (window.history.state?.roomView) {
          window.history.back();
          return;
        }
      } else {
        window.history.pushState({ roomView: next }, "");
      }
    }
    setActiveView(next);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = (e: PopStateEvent) => {
      const view = e.state?.roomView as PlayingView | undefined;
      setActiveView(view ?? "list");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (roomCode.length !== 6) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    const roomRef = doc(db, "rooms", roomCode);
    const unsubRoom = onSnapshot(
      roomRef,
      (snap) => {
        if (!snap.exists()) {
          setRoom(null);
          setNotFound(true);
        } else {
          setRoom(snap.data() as RoomDoc);
          setNotFound(false);
        }
        setLoading(false);
      },
      (err) => {
        toast.error(`Errore stanza: ${err.message}`);
        setLoading(false);
      }
    );

    const playersQuery = query(
      collection(db, "rooms", roomCode, "players"),
      orderBy("joinedAt", "asc")
    );
    const unsubPlayers = onSnapshot(playersQuery, (snap) => {
      setPlayers(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PlayerDoc, "id">),
        }))
      );
    });

    const unsubTeams = onSnapshot(
      collection(db, "rooms", roomCode, "teams"),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TeamDoc, "id">),
        }));
        list.sort((a, b) => a.id.localeCompare(b.id));
        setTeams(list);
      }
    );

    const messagesQuery = query(
      collection(db, "rooms", roomCode, "messages"),
      orderBy("createdAt", "asc")
    );
    const unsubMessages = onSnapshot(messagesQuery, (snap) => {
      setMessages(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MessageDoc, "id">),
        }))
      );
    });

    return () => {
      unsubRoom();
      unsubPlayers();
      unsubTeams();
      unsubMessages();
    };
  }, [roomCode]);

  useEffect(() => {
    if (
      !room ||
      room.status !== "PLAYING" ||
      room.gameType === "dramachat" ||
      !room.endsAt
    ) {
      timeoutTriggeredRef.current = false;
      return;
    }

    const endMs = room.endsAt.toMillis();
    const tick = () => {
      const left = Math.max(0, endMs - Date.now());
      setRemainingMs(left);
      if (left === 0 && !timeoutTriggeredRef.current) {
        timeoutTriggeredRef.current = true;
        handleTimeUp(roomCode).catch(() => {
          timeoutTriggeredRef.current = false;
        });
      }
    };

    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [room, playerId, roomCode]);

  useEffect(() => {
    if (!room || room.status !== "PLAYING") {
      prevErrorCountRef.current = null;
      return;
    }
    if (
      room.lastErrorCount !== null &&
      room.lastErrorCount > 0 &&
      room.lastErrorCount !== prevErrorCountRef.current
    ) {
      hapticTap([30, 40, 30]);
      toast.error(
        `Ci sono ${room.lastErrorCount} giocatori nella squadra sbagliata! Correggete prima che scada il tempo.`
      );
    }
    prevErrorCountRef.current = room.lastErrorCount;
  }, [room]);

  const currentPlayer = useMemo(
    () => players.find((p) => p.id === playerId) ?? null,
    [players, playerId]
  );

  const myTeam = useMemo(() => {
    if (!currentPlayer) return null;
    if (currentPlayer.currentTeamId) {
      return teams.find((t) => t.id === currentPlayer.currentTeamId) ?? null;
    }
    return teams.find((t) => t.memberIds.includes(currentPlayer.id)) ?? null;
  }, [currentPlayer, teams]);

  const generalMessages = useMemo(
    () => messages.filter((m) => !m.teamId),
    [messages]
  );
  const teamMessages = useMemo(
    () => messages.filter((m) => Boolean(m.teamId)),
    [messages]
  );
  const myTeamMessages = useMemo(
    () => (myTeam ? teamMessages.filter((m) => m.teamId === myTeam.id) : []),
    [myTeam, teamMessages]
  );

  useEffect(() => {
    if (activeView === "general") {
      setSeenGeneralCount(generalMessages.length);
    }
  }, [activeView, generalMessages.length]);

  useEffect(() => {
    if (activeView === "team") {
      setSeenTeamCount(myTeamMessages.length);
    }
  }, [activeView, myTeamMessages.length]);

  useEffect(() => {
    if (!myTeam && activeView === "team") {
      setActiveView("list");
    }
  }, [myTeam, activeView]);

  const readyTeamsCount = useMemo(
    () => teams.filter((t) => t.memberIds.length === t.targetSize).length,
    [teams]
  );

  const handleQuickJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nicknameDraft.trim();
    if (!clean) {
      toast.error("Inserisci un nickname.");
      return;
    }
    setJoining(true);
    try {
      saveNickname(clean);
      const pid = playerId || getOrCreatePlayerId();
      await joinRoom(roomCode, pid, clean);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossibile entrare nella stanza.");
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center gap-3 bg-[#0E1621] text-[#7F91A4]">
        <Loader2 className="size-8 animate-spin text-[#2AABEE]" />
        <p className="text-sm">Connessione alla stanza {roomCode}…</p>
      </div>
    );
  }

  if (notFound || !room) {
    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center gap-4 bg-[#0E1621] p-4 text-center">
        <AlertTriangle className="size-10 text-[#F5B041]" />
        <div>
          <h1 className="text-lg font-semibold text-[#F5F5F5]">
            Stanza non trovata
          </h1>
          <p className="mt-1 text-sm text-[#7F91A4]">
            Il codice <span className="font-mono font-semibold">{roomCode}</span>{" "}
            non esiste o è stato eliminato.
          </p>
        </div>
        <Button
          onClick={() => router.push("/")}
          className="bg-[#2AABEE] text-white hover:bg-[#229ED9] font-semibold"
        >
          <ArrowLeft className="size-4 mr-2" />
          Torna alla Home
        </Button>
      </div>
    );
  }

  if (!currentPlayer) {
    return (
      <div className="chat-wallpaper flex h-[100dvh] items-center justify-center p-4">
        <Card className="w-full max-w-sm bg-[#17212B] border-[#242F3D] py-5 shadow-none">
          <CardHeader className="px-5 pb-2">
            <CardTitle className="text-base font-semibold text-[#F5F5F5]">
              Entra nella stanza {roomCode}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5">
            {room.status !== "LOBBY" ? (
              <div className="flex flex-col gap-3 text-center">
                <p className="text-sm text-[#7F91A4]">
                  Questa partita è già in corso. Torna alla Home per crearne una
                  nuova.
                </p>
                <Button
                  onClick={() => router.push("/")}
                  className="bg-[#2AABEE] text-white hover:bg-[#229ED9] font-semibold"
                >
                  Torna alla Home
                </Button>
              </div>
            ) : (
              <form onSubmit={handleQuickJoin} className="flex flex-col gap-3">
                <Input
                  value={nicknameDraft}
                  onChange={(e) => setNicknameDraft(e.target.value)}
                  placeholder="Il tuo nickname"
                  maxLength={20}
                  className="h-12 rounded-xl bg-[#0E1621] border-[#242F3D] text-base text-[#F5F5F5] focus-visible:ring-[#2AABEE]"
                />
                <Button
                  type="submit"
                  disabled={joining}
                  className="h-11 rounded-xl bg-[#2AABEE] text-white hover:bg-[#229ED9] font-semibold"
                >
                  {joining ? "Entro…" : "Entra ora"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (room.status === "LOBBY") {
    return (
      <LobbyView
        key="lobby"
        roomCode={roomCode}
        room={room}
        players={players}
        currentPlayerId={currentPlayer.id}
      />
    );
  }

  if (room.gameType === "dramachat") {
    if (room.status === "WON_DRAMA" || room.status === "LOST_DRAMA") {
      return (
        <DramaEndGameView
          key="drama-endgame"
          roomCode={roomCode}
          room={room}
          currentPlayerId={currentPlayer.id}
        />
      );
    }
    return (
      <DramaChatGame
        key="drama-playing"
        roomCode={roomCode}
        room={room}
        currentPlayer={currentPlayer}
      />
    );
  }

  if (room.gameType === "amongchat") {
    if (room.among?.winner) {
      return (
        <AmongEndGameView
          key="among-endgame"
          roomCode={roomCode}
          room={room}
          players={players}
          currentPlayerId={currentPlayer.id}
        />
      );
    }
    return (
      <AmongChatGame
        key="among-playing"
        roomCode={roomCode}
        room={room}
        players={players}
        currentPlayer={currentPlayer}
      />
    );
  }

  if (
    room.status === "WON" ||
    room.status === "WON_TEAMS" ||
    room.status === "WON_IMPOSTORS" ||
    room.status === "LOST"
  ) {
    return (
      <EndGameView
        key="endgame"
        roomCode={roomCode}
        room={room}
        players={players}
        teams={teams}
        currentPlayerId={currentPlayer.id}
      />
    );
  }

  const handleLeaveGame = async () => {
    setExitBusy("leave");
    try {
      await leaveRoom(roomCode, currentPlayer.id);
      router.push("/");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore nell'uscita.");
      setExitBusy(null);
    }
  };

  const handleReturnToLobby = async () => {
    setExitBusy("lobby");
    try {
      await resetRoomToLobby(roomCode);
      setExitOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossibile tornare in Lobby."
      );
    } finally {
      setExitBusy(null);
    }
  };

  // FASE DI GIOCO (PLAYING) — Navigazione nativa stile Telegram
  const isHost = room.hostId === currentPlayer.id;
  const lowTime = remainingMs < 30_000;
  const effectiveMode = getRoomMode(room);
  const isLiveMode = effectiveMode === "live";
  const allReady = readyTeamsCount === teams.length && teams.length > 0;
  const generalUnread =
    activeView === "general"
      ? 0
      : Math.max(0, generalMessages.length - seenGeneralCount);
  const teamUnread =
    activeView === "team"
      ? 0
      : Math.max(0, myTeamMessages.length - seenTeamCount);

  return (
    <div
      key="playing"
      style={viewportStyle}
      className="fixed inset-x-0 top-0 h-[100dvh] flex flex-col bg-[#0E1621] text-[#F5F5F5] overflow-hidden"
    >
      {/* Header fisso safe-area contestuale stile Telegram */}
      <header className="header-safe shrink-0 bg-card border-b border-border px-2 flex items-center justify-between gap-2">
        {activeView === "list" ? (
          <>
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={() => setExitOpen(true)}
                aria-label="Esci dalla partita"
                className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <LogOut className="size-4" />
              </button>
              <Clock
                className={cn(
                  "size-4 shrink-0",
                  lowTime ? "text-[#E53935] animate-pulse" : "text-[#7F91A4]"
                )}
              />
              <span
                className={cn(
                  "font-mono text-base font-bold tabular-nums",
                  lowTime ? "text-[#E53935] animate-pulse" : "text-[#F5F5F5]"
                )}
              >
                {formatCountdown(remainingMs)}
              </span>
            </div>

            <SecretWordButton
              secretWord={currentPlayer.secretWord}
              isCaptain={currentPlayer.isCaptain}
              isImpostor={Boolean(currentPlayer.isImpostor)}
            />

            <Badge
              className={cn(
                "text-[11px] font-semibold gap-1 tabular-nums shrink-0",
                allReady
                  ? "bg-[#4DCD5E]/15 text-[#4DCD5E] border-[#4DCD5E]/30"
                  : "bg-[#1E2C3A] text-[#F5F5F5] border-[#242F3D]"
              )}
            >
              <Shield className="size-3" />
              {readyTeamsCount}/{teams.length}
            </Badge>
          </>
        ) : (
          <>
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() =>
                  navigateView(
                    activeView === "teamInfo" && myTeam
                      ? "team"
                      : activeView === "generalInfo"
                        ? "general"
                        : "list"
                  )
                }
                aria-label="Indietro"
                className="flex size-10 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-accent"
              >
                <ArrowLeft className="size-5" />
              </button>

              {activeView === "team" && myTeam ? (
                <button
                  type="button"
                  onClick={() => navigateView("teamInfo")}
                  className="min-w-0 flex-1 text-left rounded-lg px-1.5 py-0.5 hover:bg-accent transition-colors"
                >
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="truncate text-[15px] font-semibold text-[#F5F5F5] leading-tight">
                      {myTeam.name}
                    </span>
                    <ChevronRight className="size-3.5 shrink-0 text-[#7F91A4]" />
                  </div>
                  <p className="truncate text-[11px] text-[#7F91A4] leading-tight tabular-nums">
                    {myTeam.memberIds.length}/{myTeam.targetSize} · Tocca per info
                  </p>
                </button>
              ) : activeView === "teamInfo" ? (
                <div className="min-w-0 px-1">
                  <p className="truncate text-[15px] font-semibold text-[#F5F5F5] leading-tight">
                    Info Squadra
                  </p>
                  <p className="truncate text-[11px] text-[#7F91A4] leading-tight">
                    {myTeam ? myTeam.name : "Stato squadre"}
                  </p>
                </div>
              ) : activeView === "generalInfo" ? (
                <div className="min-w-0 px-1">
                  <p className="truncate text-[15px] font-semibold text-[#F5F5F5] leading-tight">
                    Info Stanza
                  </p>
                  <p className="truncate text-[11px] text-[#7F91A4] leading-tight tabular-nums">
                    {teams.length} squadre · {players.length} partecipanti
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => navigateView("generalInfo")}
                  className="min-w-0 flex-1 text-left rounded-lg px-1.5 py-0.5 hover:bg-accent transition-colors"
                >
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="truncate text-[15px] font-semibold text-[#F5F5F5] leading-tight">
                      {isLiveMode ? "Bacheca Indizi" : "Chat Generale"}
                    </span>
                    <ChevronRight className="size-3.5 shrink-0 text-[#7F91A4]" />
                  </div>
                  <p className="truncate text-[11px] text-[#7F91A4] leading-tight tabular-nums">
                    {players.length} giocatori · Tocca per info
                  </p>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={cn(
                  "font-mono text-xs font-bold tabular-nums",
                  lowTime ? "text-[#E53935] animate-pulse" : "text-[#7F91A4]"
                )}
              >
                {formatCountdown(remainingMs)}
              </span>
              <SecretWordButton
                secretWord={currentPlayer.secretWord}
                isCaptain={currentPlayer.isCaptain}
                isImpostor={Boolean(currentPlayer.isImpostor)}
              />
            </div>
          </>
        )}
      </header>

      {/* Corpo vista attiva */}
      {activeView === "list" && (
        <ChatListView
          roomCode={roomCode}
          room={room}
          currentPlayer={currentPlayer}
          players={players}
          teams={teams}
          isLiveMode={isLiveMode}
          generalMessages={generalMessages}
          teamMessages={teamMessages}
          myTeam={myTeam}
          generalUnread={generalUnread}
          teamUnread={teamUnread}
          onOpenGeneral={() => {
            setSeenGeneralCount(generalMessages.length);
            navigateView("general");
          }}
          onOpenTeamChat={() => {
            setSeenTeamCount(myTeamMessages.length);
            navigateView("team");
          }}
          onOpenTeamInfo={() => navigateView("teamInfo")}
        />
      )}

      {activeView === "general" &&
        (isLiveMode ? (
          <ClueBoardView
            roomCode={roomCode}
            currentPlayer={currentPlayer}
            players={players}
            teams={teams}
          />
        ) : (
          <ChatView
            roomCode={roomCode}
            currentPlayerId={currentPlayer.id}
            currentPlayerName={currentPlayer.nickname}
            messages={generalMessages}
            players={players}
            currentPlayer={currentPlayer}
            myTeam={myTeam}
          />
        ))}

      {activeView === "team" && myTeam && (
        <div className="flex flex-1 min-h-0 flex-col">
          {myTeam.activeKickVote && (
            <div className="shrink-0 px-3 pt-2 bg-[#0E1621]">
              <KickVoteBanner
                roomCode={roomCode}
                team={myTeam}
                currentPlayer={currentPlayer}
              />
            </div>
          )}
          <ChatView
            roomCode={roomCode}
            currentPlayerId={currentPlayer.id}
            currentPlayerName={currentPlayer.nickname}
            messages={myTeamMessages}
            players={players}
            currentPlayer={currentPlayer}
            myTeam={myTeam}
            teamId={myTeam.id}
            placeholder={`Scrivi a ${myTeam.name}…`}
            emptyMessage={`Chat privata di ${myTeam.name}: tocca un nome per azioni rapide, o il titolo in alto per gestire la squadra.`}
          />
        </div>
      )}

      {activeView === "generalInfo" && (
        <GeneralInfoView
          room={room}
          players={players}
          teams={teams}
          currentPlayerId={currentPlayer.id}
        />
      )}

      {activeView === "teamInfo" && (
        <TeamView
          roomCode={roomCode}
          room={room}
          currentPlayer={currentPlayer}
          players={players}
          teams={teams}
        />
      )}

      <InviteModal
        roomCode={roomCode}
        playerId={currentPlayer.id}
        pendingInvite={currentPlayer.pendingInvite}
        currentTeamName={myTeam?.name ?? null}
      />

      {/* Dialog uscita / termina partita (montato solo se aperto) */}
      {exitOpen && (
        <Dialog open={exitOpen} onOpenChange={setExitOpen}>
          <DialogContent className="mobile-sheet bg-popover border-border text-foreground sm:max-w-sm rounded-2xl shadow-none">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold">
                Uscire dalla partita?
              </DialogTitle>
              <DialogDescription className="text-xs text-[#7F91A4]">
                {isHost
                  ? "Puoi riportare tutti in Lobby per ricominciare, oppure uscire solo tu (l'Host passerà a un altro giocatore)."
                  : "Se esci, verrai rimosso dalla partita e dalla tua squadra."}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex-col gap-2 sm:flex-col">
              {isHost && (
                <Button
                  type="button"
                  disabled={exitBusy !== null}
                  onClick={handleReturnToLobby}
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
              <Button
                type="button"
                variant="outline"
                disabled={exitBusy !== null}
                onClick={() => setExitOpen(false)}
                className="w-full h-10 rounded-xl bg-[#17212B] border-[#242F3D] text-[#F5F5F5] hover:bg-[#242F3D]"
              >
                Annulla
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

export default function RoomPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[100dvh] flex-col items-center justify-center gap-3 bg-[#0E1621] text-[#7F91A4]">
          <Loader2 className="size-8 animate-spin text-[#2AABEE]" />
          <p className="text-sm">Caricamento stanza…</p>
        </div>
      }
    >
      <RoomPageContent />
    </Suspense>
  );
}
