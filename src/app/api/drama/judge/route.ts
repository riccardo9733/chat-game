import { NextResponse } from "next/server";
import casesData from "@/data/cases.json";
import type { DramaCase, DramaDifficulty } from "@/types/dramaChat";

const OPENROUTER_DECISIONS_URL = "https://openrouter.ai/api/v1/decisions";
const MIN_MESSAGE_LENGTH = 10;

const TARGETED_QUESTION_THRESHOLD = 0.45;
const CLUE_UNLOCK_THRESHOLD = 0.52;
const SOLUTION_POINT_THRESHOLD = 0.6;

interface RecentMessage {
  senderName: string;
  text: string;
}

interface CastSummary {
  nickname: string;
  slot: string | null;
  roleTitle: string;
}

interface LockedClueCandidate {
  id: string;
  ownerId: string | null;
  ownerName?: string | null;
  triggerHint?: string;
}

interface CheckClueRequest {
  action: "check_clue";
  roomCode?: string;
  caseId: string;
  caseTitle?: string;
  senderId: string;
  difficulty: DramaDifficulty;
  cast?: CastSummary[];
  recentMessages: RecentMessage[];
  lockedClues: LockedClueCandidate[];
}

interface CheckSolutionRequest {
  action: "check_solution";
  roomCode?: string;
  caseId: string;
  caseTitle?: string;
  cast?: CastSummary[];
  theory: string;
  checklist?: string[];
}

type JudgeRequest = CheckClueRequest | CheckSolutionRequest;

interface DecisionNoulQuestion {
  type: "noul";
  instructions: string;
}

interface DecisionResponse {
  id?: string;
  model?: string;
  answers?: Record<
    string,
    {
      type?: string;
      noul?: number;
      choice?: string;
      probabilities?: Record<string, number>;
    }
  >;
}

const cases = casesData as DramaCase[];

function findCase(caseId: string): DramaCase | undefined {
  return cases.find((c) => c.id === caseId);
}

function isMessageEligible(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < MIN_MESSAGE_LENGTH) return false;
  return /[\p{L}\p{N}]/u.test(trimmed);
}

function formatCastContext(cast: CastSummary[] | undefined): string {
  if (!Array.isArray(cast) || cast.length === 0) return "";
  return cast
    .map((c) => `${c.nickname} (${c.roleTitle})`)
    .join(", ");
}

async function callOpenRouterDecisions(
  state: Record<string, unknown>,
  questions: Record<string, DecisionNoulQuestion>
): Promise<DecisionResponse> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;

  if (!apiKey || !model) {
    console.warn("[drama/judge] OPENROUTER_NOT_CONFIGURED", {
      hasApiKey: Boolean(apiKey),
      hasModel: Boolean(model),
    });
    throw new Error("OPENROUTER_NOT_CONFIGURED");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    console.log("[drama/judge] Calling OpenRouter Decisions API", { model });
    const res = await fetch(OPENROUTER_DECISIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "X-Title": "Drama Chat",
      },
      body: JSON.stringify({
        model,
        state,
        questions,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("[drama/judge] OpenRouter Decisions HTTP error", {
        status: res.status,
        model,
        body: errText.slice(0, 300),
      });
      throw new Error(`OPENROUTER_HTTP_${res.status}`);
    }

    return (await res.json()) as DecisionResponse;
  } finally {
    clearTimeout(timeout);
  }
}

function buildSolutionFeedback(
  matchedCount: number,
  total: number,
  solved: boolean
): string {
  if (solved) {
    return "Caso risolto! Avete ricostruito correttamente tutti i punti chiave della vicenda.";
  }
  if (matchedCount === 0) {
    return `Avete centrato 0 punti chiave su ${total}. Rileggete bene le prove raccolte e provate a collegare meglio chi ha agito, come e perché.`;
  }
  if (matchedCount === total - 1) {
    return `Ci siete quasi! Avete centrato ${matchedCount} punti chiave su ${total}, ma manca ancora un tassello fondamentale della storia.`;
  }
  return `Siete sulla pista giusta: avete centrato ${matchedCount} punti chiave su ${total}. Continuate a indagare per completare la ricostruzione.`;
}

export async function POST(request: Request) {
  let body: JudgeRequest;
  try {
    body = (await request.json()) as JudgeRequest;
  } catch {
    return NextResponse.json(
      { error: "Richiesta JSON non valida." },
      { status: 400 }
    );
  }

  if (body.action === "check_clue") {
    try {
      const selectedCase = findCase(body.caseId);
      const caseTitle = body.caseTitle ?? selectedCase?.title;
      if (!caseTitle) {
        console.warn("[drama/judge] case not found", { caseId: body.caseId });
        return NextResponse.json(
          { unlockClueId: null },
          { headers: { "x-drama-judge-reason": "case-not-found" } }
        );
      }

      const recent = Array.isArray(body.recentMessages)
        ? body.recentMessages.slice(-4)
        : [];
      const lastMsg = recent[recent.length - 1];
      if (!lastMsg || !isMessageEligible(lastMsg.text)) {
        console.log("[drama/judge] skipped: ineligible message");
        return NextResponse.json(
          { unlockClueId: null },
          { headers: { "x-drama-judge-reason": "ineligible-message" } }
        );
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
        console.log("[drama/judge] skipped: no eligible locked clues", {
          difficulty: body.difficulty,
          lockedCount: lockedList.length,
        });
        return NextResponse.json(
          { unlockClueId: null },
          { headers: { "x-drama-judge-reason": "no-eligible-clues" } }
        );
      }

      // Prefer interpolated triggerHint sent by client; fall back to cases.json
      const candidateDetails = eligibleCandidates
        .map((candidate) => {
          const fallback = selectedCase?.clues.find(
            (c) => c.id === candidate.id
          );
          const triggerHint = candidate.triggerHint ?? fallback?.triggerHint;
          if (!triggerHint) return null;
          return {
            id: candidate.id,
            ownerName: candidate.ownerName ?? null,
            triggerHint,
          };
        })
        .filter((c): c is { id: string; ownerName: string | null; triggerHint: string } => c !== null);

      if (candidateDetails.length === 0) {
        return NextResponse.json(
          { unlockClueId: null },
          { headers: { "x-drama-judge-reason": "no-eligible-clues" } }
        );
      }

      const castLine = formatCastContext(body.cast);
      const questions: Record<string, DecisionNoulQuestion> = {
        is_targeted_hypothesis: {
          type: "noul",
          instructions:
            "L'ultimo messaggio da valutare è una domanda, un'osservazione o un'ipotesi su un aspetto specifico del caso (es. movimenti, incontri, stato d'animo, soldi, oggetti, orari, luoghi, social, alibi) — anche se scritto in italiano colloquiale, con errori di battitura o senza nominare esplicitamente il destinatario o il soggetto — e NON un elenco generico di parole chiave (es. 'soldi, hotel, auto, chiavi?'), un saluto, una battuta o una frase totalmente vaga (es. 'che è successo?', 'avete indizi?').",
        },
      };

      for (const clue of candidateDetails) {
        const ownerSuffix = clue.ownerName
          ? ` (Indizio posseduto da ${clue.ownerName})`
          : "";
        questions[`clue_${clue.id}`] = {
          type: "noul",
          instructions: `Considerando il contesto della chat, il cast e soprattutto l'ultimo messaggio, l'utente sta chiedendo o facendo un'ipotesi sullo stesso tema di questa condizione di sblocco?${ownerSuffix} Condizione: ${clue.triggerHint} Nota: sii flessibile con sinonimi, italiano colloquiale, errori di battitura, tempi verbali diversi e nomi sottintesi (es. se il destinatario o la persona indagata sono impliciti dal contesto della chat, considerali validi).`,
        };
      }

      const statePayload: Record<string, unknown> = {
        caso: caseTitle,
        ultimiMessaggi: recent,
        ultimoMessaggioDaValutare: lastMsg,
      };
      if (castLine) {
        statePayload.cast = castLine;
      }

      const decision = await callOpenRouterDecisions(statePayload, questions);

      const answers = decision.answers ?? {};
      const targetedProb =
        typeof answers.is_targeted_hypothesis?.noul === "number"
          ? answers.is_targeted_hypothesis.noul
          : 0;

      if (targetedProb < TARGETED_QUESTION_THRESHOLD) {
        console.log("[drama/judge] rejected as untargeted", { targetedProb });
        return NextResponse.json(
          { unlockClueId: null },
          { headers: { "x-drama-judge-reason": "untargeted-message" } }
        );
      }

      let bestClueId: string | null = null;
      let bestProb = 0;

      for (const clue of candidateDetails) {
        const prob =
          typeof answers[`clue_${clue.id}`]?.noul === "number"
            ? (answers[`clue_${clue.id}`].noul as number)
            : 0;
        if (prob > bestProb) {
          bestProb = prob;
          bestClueId = clue.id;
        }
      }

      console.log("[drama/judge] decision result", {
        targetedProb,
        bestClueId,
        bestProb,
      });

      if (bestClueId && bestProb >= CLUE_UNLOCK_THRESHOLD) {
        return NextResponse.json(
          { unlockClueId: bestClueId },
          { headers: { "x-drama-judge-reason": "unlocked" } }
        );
      }

      return NextResponse.json(
        { unlockClueId: null },
        { headers: { "x-drama-judge-reason": "no-match" } }
      );
    } catch (err) {
      const reason =
        err instanceof Error && err.message === "OPENROUTER_NOT_CONFIGURED"
          ? "not-configured"
          : "openrouter-error";
      console.error("[drama/judge] check_clue error:", err);
      return NextResponse.json(
        { unlockClueId: null },
        { headers: { "x-drama-judge-reason": reason } }
      );
    }
  }

  if (body.action === "check_solution") {
    const selectedCase = findCase(body.caseId);
    const caseTitle = body.caseTitle ?? selectedCase?.title ?? "Caso";
    // Prefer interpolated checklist sent by client; fall back to cases.json
    const checklist =
      Array.isArray(body.checklist) && body.checklist.length > 0
        ? body.checklist
        : (selectedCase?.solutionChecklist ?? []);
    const theory = typeof body.theory === "string" ? body.theory.trim() : "";

    if (checklist.length === 0) {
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
      const questions: Record<string, DecisionNoulQuestion> = {};
      checklist.forEach((point, idx) => {
        questions[`point_${idx}`] = {
          type: "noul",
          instructions: `La teoria proposta dal gruppo copre chiaramente e correttamente questo punto chiave della soluzione (anche usando parole diverse)? Punto chiave: ${point}`,
        };
      });

      const statePayload: Record<string, unknown> = {
        caso: caseTitle,
        teoriaDelGruppo: theory,
      };
      const castLine = formatCastContext(body.cast);
      if (castLine) {
        statePayload.cast = castLine;
      }

      const decision = await callOpenRouterDecisions(statePayload, questions);

      const answers = decision.answers ?? {};
      let matchedCount = 0;
      checklist.forEach((_, idx) => {
        const prob =
          typeof answers[`point_${idx}`]?.noul === "number"
            ? (answers[`point_${idx}`].noul as number)
            : 0;
        if (prob >= SOLUTION_POINT_THRESHOLD) {
          matchedCount += 1;
        }
      });

      const solved = matchedCount === checklist.length;
      const feedback = buildSolutionFeedback(
        matchedCount,
        checklist.length,
        solved
      );

      return NextResponse.json({
        solved,
        matchedCount,
        feedback,
      });
    } catch (err) {
      console.error("[drama/judge] check_solution error:", err);
      const message =
        err instanceof Error && err.message === "OPENROUTER_NOT_CONFIGURED"
          ? "OpenRouter non configurato lato server (mancano OPENROUTER_API_KEY o OPENROUTER_MODEL)."
          : "Il Giudice Semantico non ha risposto in tempo. Riprova tra qualche secondo.";
      return NextResponse.json({ error: message }, { status: 503 });
    }
  }

  return NextResponse.json({ error: "Azione non supportata." }, { status: 400 });
}
