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
  MessageCircle,
  ClipboardList,
  Shield,
  Clock,
  ArrowLeft,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { db } from "@/lib/firebase";
import { formatCountdown } from "@/lib/avatar";
import {
  getRoomMode,
  handleTimeUp,
  joinRoom,
  normalizeRoomCode,
} from "@/lib/gameLogic";
import {
  getOrCreatePlayerId,
  getSavedNickname,
  saveNickname,
} from "@/lib/playerSession";
import { LobbyView } from "@/components/LobbyView";
import { ChatView } from "@/components/ChatView";
import { ClueBoardView } from "@/components/ClueBoardView";
import { TeamView } from "@/components/TeamView";
import { SecretWordButton } from "@/components/SecretWordButton";
import { InviteModal } from "@/components/InviteModal";
import { EndGameView } from "@/components/EndGameView";
import type { MessageDoc, PlayerDoc, RoomDoc, TeamDoc } from "@/types/game";
import { cn } from "@/lib/utils";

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
  const [activeTab, setActiveTab] = useState("chat");
  const [isTyping, setIsTyping] = useState(false);
  const [viewportStyle, setViewportStyle] = useState<React.CSSProperties | undefined>(undefined);
  const [remainingMs, setRemainingMs] = useState<number>(0);

  const timeoutTriggeredRef = useRef(false);
  const prevErrorCountRef = useRef<number | null>(null);

  useEffect(() => {
    setPlayerId(getOrCreatePlayerId());
    setNicknameDraft(getSavedNickname());
  }, []);

  // Sincronizza l'altezza del contenitore con la visualViewport quando si apre la tastiera mobile
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const vv = window.visualViewport;
    const updateViewport = () => {
      setViewportStyle({
        height: `${vv.height}px`,
        top: `${vv.offsetTop}px`,
      });
    };
    updateViewport();
    vv.addEventListener("resize", updateViewport);
    vv.addEventListener("scroll", updateViewport);
    return () => {
      vv.removeEventListener("resize", updateViewport);
      vv.removeEventListener("scroll", updateViewport);
    };
  }, []);

  // Sottoscrizioni real-time Firestore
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

  // Countdown live + passaggio automatico a LOST allo scadere
  useEffect(() => {
    if (!room || room.status !== "PLAYING" || !room.endsAt) {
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

  // Notifica toast quando la verifica fallisce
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

  const currentTeamName = useMemo(() => {
    if (!currentPlayer?.currentTeamId) return null;
    return teams.find((t) => t.id === currentPlayer.currentTeamId)?.name ?? null;
  }, [currentPlayer, teams]);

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
      <div className="flex h-[100dvh] flex-col items-center justify-center gap-3 bg-[#0b141a] text-[#8696a0]">
        <Loader2 className="size-8 animate-spin text-[#00a884]" />
        <p className="text-sm">Connessione alla stanza {roomCode}…</p>
      </div>
    );
  }

  if (notFound || !room) {
    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center gap-4 bg-[#0b141a] p-4 text-center">
        <AlertTriangle className="size-10 text-amber-400" />
        <div>
          <h1 className="text-lg font-bold text-[#e9edef]">
            Stanza non trovata
          </h1>
          <p className="mt-1 text-sm text-[#8696a0]">
            Il codice <span className="font-mono font-semibold">{roomCode}</span>{" "}
            non esiste o è stato eliminato.
          </p>
        </div>
        <Button
          onClick={() => router.push("/")}
          className="bg-[#00a884] text-[#0b141a] hover:bg-[#00c49a] font-semibold"
        >
          <ArrowLeft className="size-4 mr-2" />
          Torna alla Home
        </Button>
      </div>
    );
  }

  // Se il giocatore apre direttamente il link /room/123456 senza essere ancora registrato
  if (!currentPlayer) {
    return (
      <div className="chat-wallpaper flex h-[100dvh] items-center justify-center p-4">
        <Card className="w-full max-w-sm bg-[#111b21] border-[#2a3942] py-5">
          <CardHeader className="px-5 pb-2">
            <CardTitle className="text-base font-bold text-[#e9edef]">
              Entra nella stanza {roomCode}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5">
            {room.status !== "LOBBY" ? (
              <div className="flex flex-col gap-3 text-center">
                <p className="text-sm text-[#8696a0]">
                  Questa partita è già in corso. Torna alla Home per crearne una
                  nuova.
                </p>
                <Button
                  onClick={() => router.push("/")}
                  className="bg-[#00a884] text-[#0b141a] hover:bg-[#00c49a] font-semibold"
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
                  className="h-12 rounded-xl bg-[#202c33] border-[#2a3942] text-base text-[#e9edef]"
                />
                <Button
                  type="submit"
                  disabled={joining}
                  className="h-11 rounded-xl bg-[#00a884] text-[#0b141a] hover:bg-[#00c49a] font-bold"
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

  // LOBBY
  if (room.status === "LOBBY") {
    return (
      <LobbyView
        roomCode={roomCode}
        room={room}
        players={players}
        currentPlayerId={currentPlayer.id}
      />
    );
  }

  // FINE PARTITA
  if (
    room.status === "WON" ||
    room.status === "WON_TEAMS" ||
    room.status === "WON_IMPOSTORS" ||
    room.status === "LOST"
  ) {
    return (
      <EndGameView
        roomCode={roomCode}
        room={room}
        players={players}
        teams={teams}
        currentPlayerId={currentPlayer.id}
      />
    );
  }

  // FASE DI GIOCO (PLAYING)
  const lowTime = remainingMs <= 60_000;
  const effectiveMode = getRoomMode(room);
  const isLiveMode = effectiveMode === "live";
  const generalMessages = messages.filter((m) => !m.teamId);
  const teamMessages = messages.filter((m) => Boolean(m.teamId));

  return (
    <div
      style={viewportStyle}
      className="fixed inset-x-0 top-0 h-[100dvh] flex flex-col bg-[#0b141a] text-[#e9edef] overflow-hidden"
    >
      {/* Header fisso */}
      <header className="shrink-0 bg-[#202c33] border-b border-[#2a3942] px-3 pt-2.5 pb-2.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge
              className={cn(
                "font-mono text-sm font-bold px-2.5 py-1 gap-1.5",
                lowTime
                  ? "bg-red-500/20 text-red-300 border-red-500/40 animate-pulse"
                  : "bg-[#111b21] text-[#e9edef] border-[#2a3942]"
              )}
            >
              <Clock className="size-3.5" />
              {formatCountdown(remainingMs)}
            </Badge>
            <span className="text-xs text-[#8696a0] font-mono">
              #{roomCode}
            </span>
          </div>

          <Badge
            className={cn(
              "text-xs font-semibold gap-1",
              readyTeamsCount === teams.length && teams.length > 0
                ? "bg-[#00a884]/20 text-[#00a884] border-[#00a884]/40"
                : "bg-[#111b21] text-[#e9edef] border-[#2a3942]"
            )}
          >
            <Shield className="size-3" />
            {readyTeamsCount}/{teams.length} pronte
          </Badge>
        </div>

        <SecretWordButton
          secretWord={currentPlayer.secretWord}
          isCaptain={currentPlayer.isCaptain}
          isImpostor={Boolean(currentPlayer.isImpostor)}
        />
      </header>

      {/* Tabs: Chat Generale | La Mia Squadra */}
      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="flex flex-1 min-h-0 flex-col gap-0"
      >
        <TabsContent
          value="chat"
          className="mt-0 flex flex-1 min-h-0 flex-col data-[state=inactive]:hidden"
        >
          {isLiveMode ? (
            <ClueBoardView
              roomCode={roomCode}
              currentPlayer={currentPlayer}
              players={players}
              teams={teams}
              onInputFocusChange={setIsTyping}
            />
          ) : (
            <ChatView
              roomCode={roomCode}
              currentPlayerId={currentPlayer.id}
              currentPlayerName={currentPlayer.nickname}
              messages={generalMessages}
              onInputFocusChange={setIsTyping}
            />
          )}
        </TabsContent>

        <TabsContent
          value="team"
          className="mt-0 flex flex-1 min-h-0 flex-col data-[state=inactive]:hidden"
        >
          <TeamView
            roomCode={roomCode}
            room={room}
            currentPlayer={currentPlayer}
            players={players}
            teams={teams}
            teamMessages={teamMessages}
            onInputFocusChange={setIsTyping}
          />
        </TabsContent>

        {/* Bottom Tab Bar (nascosta mentre si digita in chat per non schiacciare lo schermo) */}
        <TabsList
          className={cn(
            "shrink-0 grid grid-cols-2 w-full h-14 rounded-none border-t border-[#2a3942] bg-[#202c33] p-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]",
            isTyping && "hidden"
          )}
        >
          <TabsTrigger
            value="chat"
            className="h-full rounded-xl gap-1.5 text-xs font-semibold data-[state=active]:bg-[#00a884]/15 data-[state=active]:text-[#00a884] text-[#8696a0]"
          >
            {isLiveMode ? (
              <>
                <ClipboardList className="size-4" />
                Bacheca
              </>
            ) : (
              <>
                <MessageCircle className="size-4" />
                Chat
              </>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="team"
            className="h-full rounded-xl gap-1.5 text-xs font-semibold data-[state=active]:bg-[#00a884]/15 data-[state=active]:text-[#00a884] text-[#8696a0] relative"
          >
            <Shield className="size-4" />
            La Mia Squadra
            {readyTeamsCount === teams.length && teams.length > 0 && (
              <span className="size-2 rounded-full bg-[#00a884]" />
            )}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Modale invito immediato */}
      <InviteModal
        roomCode={roomCode}
        playerId={currentPlayer.id}
        pendingInvite={currentPlayer.pendingInvite}
        currentTeamName={currentTeamName}
      />
    </div>
  );
}

export default function RoomPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[100dvh] flex-col items-center justify-center gap-3 bg-[#0b141a] text-[#8696a0]">
          <Loader2 className="size-8 animate-spin text-[#00a884]" />
          <p className="text-sm">Caricamento stanza…</p>
        </div>
      }
    >
      <RoomPageContent />
    </Suspense>
  );
}
