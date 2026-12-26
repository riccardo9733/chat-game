"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquareLock, Plus, LogIn, AlertTriangle } from "lucide-react";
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

  const hasNickname = nickname.trim().length > 0;

  return (
    <main className="chat-wallpaper flex min-h-[100dvh] flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm flex flex-col gap-4">
        {/* Branding */}
        <div className="flex flex-col items-center text-center gap-2 mb-1">
          <div className="flex size-16 items-center justify-center rounded-2xl bg-[#2AABEE] text-white">
            <MessageSquareLock className="size-9" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-[#F5F5F5]">
            Incognito Chat
          </h1>
          <p className="text-sm text-[#7F91A4] max-w-xs">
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
        <Card className="bg-[#17212B] border-[#242F3D] py-4 gap-3 shadow-none">
          <CardHeader className="px-5 pb-0">
            <div className="flex items-center gap-2">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#2AABEE] text-xs font-bold text-white">
                1
              </span>
              <CardTitle className="text-base font-semibold text-[#F5F5F5]">
                Il tuo nickname
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-[#7F91A4] pl-8">
              Serve sia per <strong className="text-[#F5F5F5]">creare</strong> che
              per <strong className="text-[#F5F5F5]">entrare</strong> in una stanza.
            </CardDescription>
          </CardHeader>

          <CardContent className="px-5 flex flex-col gap-1.5">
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
                "h-12 rounded-xl bg-[#0E1621] text-base text-[#F5F5F5] placeholder:text-[#7F91A4] focus-visible:ring-[#2AABEE]",
                nicknameError
                  ? "border-[#E53935] ring-1 ring-[#E53935]"
                  : "border-[#242F3D]"
              )}
            />
            {nicknameError && (
              <p className="text-xs font-medium text-[#E53935]">
                Inserisci un nickname per continuare.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Step 2: Crea o Entra */}
        <Card className="bg-[#17212B] border-[#242F3D] py-4 gap-4 shadow-none">
          <CardHeader className="px-5 pb-0">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors",
                  hasNickname
                    ? "bg-[#2AABEE] text-white"
                    : "bg-[#242F3D] text-[#7F91A4]"
                )}
              >
                2
              </span>
              <CardTitle className="text-base font-semibold text-[#F5F5F5]">
                Crea o entra in una stanza
              </CardTitle>
            </div>
          </CardHeader>

          <CardContent className="px-5 flex flex-col gap-4">
            {/* Crea Nuova Stanza */}
            <Button
              type="button"
              disabled={busy !== null}
              onClick={handleCreate}
              className="w-full h-12 rounded-xl bg-[#2AABEE] text-white hover:bg-[#229ED9] font-semibold text-base"
            >
              <Plus className="size-5 mr-2" />
              {busy === "create" ? "Creazione in corso…" : "Crea Nuova Stanza"}
            </Button>

            {/* Separatore */}
            <div className="relative flex items-center">
              <div className="flex-grow border-t border-[#242F3D]" />
              <span className="mx-3 shrink-0 text-[11px] uppercase tracking-wider text-[#7F91A4]">
                oppure
              </span>
              <div className="flex-grow border-t border-[#242F3D]" />
            </div>

            {/* Entra in stanza */}
            <form onSubmit={handleJoin} className="flex flex-col gap-2.5">
              <Input
                inputMode="numeric"
                pattern="[0-9]*"
                value={roomCode}
                onChange={(e) => setRoomCode(normalizeRoomCode(e.target.value))}
                placeholder="Codice 6 cifre (es. 482910)"
                maxLength={6}
                className="h-12 rounded-xl bg-[#0E1621] border-[#242F3D] text-center font-mono text-base tracking-[0.2em] text-[#F5F5F5] placeholder:tracking-normal placeholder:font-sans placeholder:text-[#7F91A4] focus-visible:ring-[#2AABEE]"
              />
              <Button
                type="submit"
                variant="outline"
                disabled={busy !== null}
                className="w-full h-11 rounded-xl bg-[#1E2C3A] border-[#242F3D] text-[#F5F5F5] hover:bg-[#242F3D] font-semibold text-base"
              >
                <LogIn className="size-4 mr-2 text-[#2AABEE]" />
                {busy === "join" ? "Connessione…" : "Entra in Stanza"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
