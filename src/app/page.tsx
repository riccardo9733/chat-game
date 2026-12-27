"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquareLock, Plus, LogIn, AlertTriangle, ClipboardPaste } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toast } from "sonner";
import { isFirebaseConfigured } from "@/lib/firebase";
import { createRoom, joinRoom, normalizeRoomCode } from "@/lib/gameLogic";
import {
  getOrCreatePlayerId,
  getSavedNickname,
  saveNickname,
} from "@/lib/playerSession";
import { cn } from "@/lib/utils";

export default function HomePage() {
  const router = useRouter();
  const nicknameRef = useRef<HTMLInputElement | null>(null);
  const [nickname, setNickname] = useState("");
  const [nicknameError, setNicknameError] = useState(false);
  const [roomCode, setRoomCode] = useState("");
  const [busy, setBusy] = useState<"create" | "join" | null>(null);

  useEffect(() => {
    const saved = getSavedNickname();
    if (saved) setNickname(saved);
  }, []);

  const requireNickname = (): string | null => {
    const cleanName = nickname.trim();
    if (!cleanName) {
      setNicknameError(true);
      nicknameRef.current?.focus();
      toast.error("Inserisci prima il tuo nickname (serve per creare o entrare).");
      return null;
    }
    setNicknameError(false);
    return cleanName;
  };

  const handleCreate = async () => {
    const cleanName = requireNickname();
    if (!cleanName) return;
    if (!isFirebaseConfigured) {
      toast.error("Configura prima le variabili Firebase in .env.local.");
      return;
    }
    setBusy("create");
    try {
      saveNickname(cleanName);
      const playerId = getOrCreatePlayerId();
      const code = await createRoom(playerId, cleanName);
      router.push(`/room/${code}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Errore nella creazione della stanza."
      );
      setBusy(null);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = requireNickname();
    if (!cleanName) return;
    const code = normalizeRoomCode(roomCode);
    if (code.length !== 6) {
      toast.error("Inserisci un codice stanza valido di 6 cifre.");
      return;
    }
    if (!isFirebaseConfigured) {
      toast.error("Configura prima le variabili Firebase in .env.local.");
      return;
    }
    setBusy("join");
    try {
      saveNickname(cleanName);
      const playerId = getOrCreatePlayerId();
      await joinRoom(code, playerId, cleanName);
      router.push(`/room/${code}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossibile entrare nella stanza."
      );
      setBusy(null);
    }
  };

  const handlePasteCode = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const normalized = normalizeRoomCode(text);
      if (normalized.length === 0) {
        toast.error("Nessun codice numerico negli appunti.");
        return;
      }
      setRoomCode(normalized);
      toast.success("Codice stanza incollato.");
    } catch {
      toast.error("Impossibile leggere gli appunti.");
    }
  };

  const hasNickname = nickname.trim().length > 0;

  return (
    <main className="chat-wallpaper pt-safe pb-safe flex min-h-[100dvh] flex-col items-center justify-center p-3.5 sm:p-4">
      <div className="w-full max-w-sm flex flex-col gap-3">
        {/* Branding compatto per restare above-the-fold su smartphone piccoli */}
        <div className="flex flex-col items-center text-center gap-1.5 mb-0.5">
          <div className="flex size-12 sm:size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <MessageSquareLock className="size-7 sm:size-8" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Incognito Chat
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-xs leading-snug">
            Trova la tua squadra segreta con indizi e bluff prima che scada il
            tempo. Da 4 a 20+ giocatori.
          </p>
        </div>

        {/* Avviso configurazione Firebase */}
        {!isFirebaseConfigured && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#F5B041]/40 bg-[#F5B041]/10 p-3 text-xs text-[#F5B041]">
            <AlertTriangle className="size-4 shrink-0 mt-0.5" />
            <p>
              Variabili Firebase mancanti. Copia{" "}
              <code className="font-mono font-semibold">.env.local.example</code>{" "}
              in <code className="font-mono font-semibold">.env.local</code> e
              inserisci le credenziali del tuo progetto Firestore.
            </p>
          </div>
        )}

        {/* Step 1: Nickname valido per entrambe le azioni */}
        <Card className="bg-card border-border py-3.5 gap-2.5 shadow-none">
          <CardHeader className="px-4 pb-0">
            <div className="flex items-center gap-2">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                1
              </span>
              <CardTitle className="text-base font-semibold text-foreground">
                Il tuo nickname
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-muted-foreground pl-8">
              Serve sia per <strong className="text-foreground">creare</strong> che
              per <strong className="text-foreground">entrare</strong> in una stanza.
            </CardDescription>
          </CardHeader>

          <CardContent className="px-4 flex flex-col gap-1.5">
            <Input
              ref={nicknameRef}
              id="nickname"
              value={nickname}
              onChange={(e) => {
                setNickname(e.target.value);
                if (nicknameError && e.target.value.trim()) {
                  setNicknameError(false);
                }
              }}
              placeholder="Es. Marco"
              maxLength={20}
              autoComplete="nickname"
              aria-invalid={nicknameError}
              className={cn(
                "h-12 rounded-xl bg-background text-base text-foreground placeholder:text-muted-foreground focus-visible:ring-ring",
                nicknameError
                  ? "border-destructive ring-1 ring-destructive"
                  : "border-border"
              )}
            />
            {nicknameError && (
              <p className="text-xs font-medium text-destructive">
                Inserisci un nickname per continuare.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Step 2: Crea o Entra */}
        <Card className="bg-card border-border py-3.5 gap-3 shadow-none">
          <CardHeader className="px-4 pb-0">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors",
                  hasNickname
                    ? "bg-primary text-primary-foreground"
                    : "bg-border text-muted-foreground"
                )}
              >
                2
              </span>
              <CardTitle className="text-base font-semibold text-foreground">
                Crea o entra in una stanza
              </CardTitle>
            </div>
          </CardHeader>

          <CardContent className="px-4 flex flex-col gap-3">
            {/* Crea Nuova Stanza */}
            <Button
              type="button"
              disabled={busy !== null}
              onClick={handleCreate}
              className="w-full h-12 rounded-xl bg-primary text-primary-foreground hover:bg-[#229ED9] font-semibold text-base"
            >
              <Plus className="size-5 mr-2" />
              {busy === "create" ? "Creazione in corso…" : "Crea Nuova Stanza"}
            </Button>

            {/* Separatore */}
            <div className="relative flex items-center">
              <div className="flex-grow border-t border-border" />
              <span className="mx-3 shrink-0 text-[11px] uppercase tracking-wider text-muted-foreground">
                oppure
              </span>
              <div className="flex-grow border-t border-border" />
            </div>

            {/* Entra in stanza */}
            <form onSubmit={handleJoin} className="flex flex-col gap-2.5">
              <div className="relative flex items-center">
                <Input
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={roomCode}
                  onChange={(e) => setRoomCode(normalizeRoomCode(e.target.value))}
                  placeholder="Codice 6 cifre (es. 482910)"
                  maxLength={6}
                  className="h-12 rounded-xl bg-background border-border pr-12 text-center font-mono text-base tracking-[0.2em] text-foreground placeholder:tracking-normal placeholder:font-sans placeholder:text-muted-foreground focus-visible:ring-ring"
                />
                <button
                  type="button"
                  onClick={handlePasteCode}
                  aria-label="Incolla codice stanza"
                  title="Incolla codice"
                  className="absolute right-1.5 flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                >
                  <ClipboardPaste className="size-4" />
                </button>
              </div>
              <Button
                type="submit"
                variant="outline"
                disabled={busy !== null}
                className="w-full h-11 rounded-xl bg-accent border-border text-foreground hover:bg-border font-semibold text-base"
              >
                <LogIn className="size-4 mr-2 text-primary" />
                {busy === "join" ? "Connessione…" : "Entra in Stanza"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
