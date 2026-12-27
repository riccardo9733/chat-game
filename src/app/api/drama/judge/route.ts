import { NextResponse } from "next/server";
import casesData from "@/data/cases.json";
import type { DramaCase, DramaDifficulty } from "@/types/dramaChat";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MIN_MESSAGE_LENGTH = 10;

interface RecentMessage {
  senderName: string;
  text: string;
}

interface LockedClueCandidate {
  id: string;
  ownerId: string | null;
}

interface CheckClueRequest {
  action: "check_clue";
  roomCode?: string;
  caseId: string;
  senderId: string;
  difficulty: DramaDifficulty;
  recentMessages: RecentMessage[];
  lockedClues: LockedClueCandidate[];
}

interface CheckSolutionRequest {
  action: "check_solution";
  roomCode?: string;
  caseId: string;
  theory: string;
  checklist?: string[];
}

type JudgeRequest = CheckClueRequest | CheckSolutionRequest;

const cases = casesData as DramaCase[];

function findCase(caseId: string): DramaCase | undefined {
  return cases.find((c) => c.id === caseId);
}

function isMessageEligible(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < MIN_MESSAGE_LENGTH) return false;
  // Ignore messages made only of emoji, spaces, or punctuation
  return /[\p{L}\p{N}]/u.test(trimmed);
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      const parsed = JSON.parse(match[0]);
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
}

async function callOpenRouterJson(
  systemPrompt: string,
  userPrompt: string
): Promise<Record<string, unknown>> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;

  if (!apiKey || !model) {
    throw new Error("OPENROUTER_NOT_CONFIGURED");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "X-Title": "Drama Chat",
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`OPENROUTER_HTTP_${res.status}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content || typeof content !== "string") {
      throw new Error("OPENROUTER_EMPTY_RESPONSE");
    }

    const parsed = extractJsonObject(content);
    if (!parsed) {
      throw new Error("OPENROUTER_INVALID_JSON");
    }
    return parsed;
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(request: Request) {
  let body: JudgeRequest;
  try {
    body = (await request.json()) as JudgeRequest;
  } catch {
    return NextResponse.json({ error: "Richiesta JSON non valida." }, { status: 400 });
  }

  if (body.action === "check_clue") {
    try {
      const selectedCase = findCase(body.caseId);
      if (!selectedCase) {
        return NextResponse.json({ unlockClueId: null });
      }

      const recent = Array.isArray(body.recentMessages)
        ? body.recentMessages.slice(-4)
        : [];
      const lastMsg = recent[recent.length - 1];
      if (!lastMsg || !isMessageEligible(lastMsg.text)) {
        return NextResponse.json({ unlockClueId: null });
      }

      const lockedList = Array.isArray(body.lockedClues) ? body.lockedClues : [];
      // Anti-Auto-Sblocco in easy mode
      const eligibleCandidates = lockedList.filter((item) => {
        if (body.difficulty === "easy" && item.ownerId === body.senderId) {
          return false;
        }
        return true;
      });

      if (eligibleCandidates.length === 0) {
        return NextResponse.json({ unlockClueId: null });
      }

      const eligibleIds = new Set(eligibleCandidates.map((c) => c.id));
      const candidateDetails = selectedCase.clues
        .filter((clue) => eligibleIds.has(clue.id))
        .map((clue) => ({
          id: clue.id,
          triggerHint: clue.triggerHint,
        }));

      if (candidateDetails.length === 0) {
        return NextResponse.json({ unlockClueId: null });
      }

      const systemPrompt = [
        "Sei il Giudice Semantico del gioco cooperativo investigativo 'Drama Chat'.",
        "Il tuo unico compito è valutare se l'ultimo messaggio (nel contesto degli ultimi 4 messaggi della chat) fa una domanda, un'osservazione o un'ipotesi concreta che corrisponde al 'triggerHint' di uno degli indizi ancora bloccati.",
        "REGOLE RIGIDE:",
        "1. Puoi sbloccare al massimo 1 solo indizio per chiamata.",
        "2. REGOLA ANTI-PESCA A STRASCICO: NON sbloccare MAI su elenchi generici di parole (es. 'soldi, hotel, auto, chiavi, ex?'), domande vaghe ('che è successo?', 'avete indizi?', 'dimmi tutto') o saluti/battute.",
        "3. Sblocca SOLO se c'è un'ipotesi o una domanda mirata e coerente con il 'triggerHint'.",
        "4. Rispondi esclusivamente in formato JSON valido: {\"unlockClueId\": \"<id>\"} oppure {\"unlockClueId\": null}.",
      ].join("\n");

      const userPrompt = JSON.stringify({
        caso: selectedCase.title,
        ultimiMessaggi: recent,
        ultimoMessaggioDaValutare: lastMsg,
        indiziBloccatiCandidati: candidateDetails,
      });

      const result = await callOpenRouterJson(systemPrompt, userPrompt);
      const unlockId =
        typeof result.unlockClueId === "string" ? result.unlockClueId : null;

      if (unlockId && eligibleIds.has(unlockId)) {
        return NextResponse.json({ unlockClueId: unlockId });
      }
      return NextResponse.json({ unlockClueId: null });
    } catch {
      // Never block the chat if OpenRouter fails, times out, or isn't configured
      return NextResponse.json({ unlockClueId: null });
    }
  }

  if (body.action === "check_solution") {
    const selectedCase = findCase(body.caseId);
    const checklist =
      selectedCase?.solutionChecklist ??
      (Array.isArray(body.checklist) ? body.checklist : []);
    const theory = typeof body.theory === "string" ? body.theory.trim() : "";

    if (!selectedCase || checklist.length === 0) {
      return NextResponse.json(
        { error: "Caso o checklist non trovati." },
        { status: 400 }
      );
    }

    if (theory.length < 15) {
      return NextResponse.json(
        {
          solved: false,
          matchedCount: 0,
          feedback:
            "La ricostruzione è troppo breve. Spiegate meglio cosa è successo, chi è coinvolto e perché.",
        },
        { status: 200 }
      );
    }

    try {
      const systemPrompt = [
        "Sei il Giudice Finale del gioco investigativo 'Drama Chat'.",
        "Confronta la teoria proposta dal gruppo con i 3 punti fermi della soluzione ufficiale ('checklist').",
        "Valuta il senso semantico (non serve che usino le stesse identiche parole).",
        "REGOLE:",
        "1. Conta quanti dei punti della checklist sono chiaramente coperti e corretti ('matchedCount', intero da 0 a " +
          checklist.length +
          ").",
        "2. 'solved' deve essere true SOLO se tutti i punti sono coperti (matchedCount === " +
          checklist.length +
          ").",
        "3. Scrivi 'feedback' in italiano, breve (max 2 frasi), utile ma SENZA fare spoiler sui dettagli che ancora mancano.",
        "4. Rispondi esclusivamente in formato JSON valido: {\"solved\": boolean, \"matchedCount\": number, \"feedback\": string}.",
      ].join("\n");

      const userPrompt = JSON.stringify({
        caso: selectedCase.title,
        checklist,
        teoriaDelGruppo: theory,
      });

      const result = await callOpenRouterJson(systemPrompt, userPrompt);
      const rawMatched =
        typeof result.matchedCount === "number"
          ? Math.round(result.matchedCount)
          : 0;
      const matchedCount = Math.min(Math.max(0, rawMatched), checklist.length);
      const solved = matchedCount === checklist.length && result.solved === true;
      const feedback =
        typeof result.feedback === "string" && result.feedback.trim().length > 0
          ? result.feedback.trim()
          : solved
            ? "Caso risolto! Avete ricostruito ogni dettaglio della vicenda."
            : "Ci siete vicini, ma manca ancora un pezzo importante della storia.";

      return NextResponse.json({
        solved,
        matchedCount,
        feedback,
      });
    } catch (err) {
      const message =
        err instanceof Error && err.message === "OPENROUTER_NOT_CONFIGURED"
          ? "OpenRouter non configurato lato server (mancano OPENROUTER_API_KEY o OPENROUTER_MODEL)."
          : "Il Giudice Semantico non ha risposto in tempo. Riprova tra qualche secondo.";
      return NextResponse.json({ error: message }, { status: 503 });
    }
  }

  return NextResponse.json({ error: "Azione non supportata." }, { status: 400 });
}
