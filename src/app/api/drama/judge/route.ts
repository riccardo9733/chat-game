import { NextResponse } from "next/server";
import casesData from "@/data/cases.json";
import type {
  DramaCase,
  DramaClueTriggerMode,
  DramaClueVisibility,
  DramaDifficulty,
} from "@/types/dramaChat";

const OPENROUTER_DECISIONS_URL = "https://openrouter.ai/api/v1/decisions";
const MIN_MESSAGE_LENGTH = 10;
const MAX_MESSAGE_LENGTH = 350;

const DIFFICULTY_THRESHOLDS: Record<
  DramaDifficulty,
  { targetedThreshold: number; clueUnlockThreshold: number }
> = {
  easy: {
    targetedThreshold: 0.52,
    clueUnlockThreshold: 0.6,
  },
  hard: {
    targetedThreshold: 0.6,
    clueUnlockThreshold: 0.68,
  },
};

const SOLUTION_POINT_THRESHOLD = 0.62;
const SOLUTION_COHERENCE_THRESHOLD = 0.6;

interface RecentMessage {
  senderName: string;
  text: string;
}

interface CastSummary {
  playerId?: string;
  nickname: string;
  slot: string | null;
  roleTitle: string;
}

interface CheckClueRequest {
  action: "check_clue";
  roomCode?: string;
  caseId: string;
  senderId: string;
  senderSlot?: string | null;
  difficulty: DramaDifficulty;
  cast?: CastSummary[];
  recentMessages: RecentMessage[];
  unlockedClueIds?: string[];
}

interface CheckSolutionRequest {
  action: "check_solution";
  roomCode?: string;
  caseId: string;
  cast?: CastSummary[];
  theory: string;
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

function getThresholds(difficulty: DramaDifficulty | undefined) {
  return difficulty === "hard"
    ? DIFFICULTY_THRESHOLDS.hard
    : DIFFICULTY_THRESHOLDS.easy;
}

function isMessageEligible(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < MIN_MESSAGE_LENGTH) return false;
  if (trimmed.length > MAX_MESSAGE_LENGTH) return false;
  return /[\p{L}\p{N}]/u.test(trimmed);
}

function interpolatePlaceholders(
  text: string,
  cast: CastSummary[] | undefined,
  includeRole = false
): string {
  if (!Array.isArray(cast) || cast.length === 0) return text;
  const slotMap = new Map<string, CastSummary>();
  for (const member of cast) {
    if (member.slot) {
      slotMap.set(member.slot, member);
    }
  }
  return text.replace(/\{\{(P\d+)\}\}/g, (match, slot: string) => {
    const entry = slotMap.get(slot);
    if (!entry) return match;
    if (includeRole && entry.roleTitle) {
      return `${entry.nickname} (${entry.roleTitle})`;
    }
    return entry.nickname;
  });
}

function formatCastContext(cast: CastSummary[] | undefined): string {
  if (!Array.isArray(cast) || cast.length === 0) return "";
  return cast.map((c) => `${c.nickname} (${c.roleTitle})`).join(", ");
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
  solved: boolean,
  coherencePassed: boolean
): string {
  if (solved) {
    return "Caso risolto! Avete ricostruito correttamente tutti i punti chiave della vicenda.";
  }
  if (matchedCount === total && !coherencePassed) {
    return "Avete toccato i punti giusti, ma la vostra ricostruzione contiene ipotesi alternative o contraddittorie. Impegnatevi su una sola versione precisa e coerente dei fatti!";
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
      if (!selectedCase) {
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
      if (!lastMsg || typeof lastMsg.text !== "string" || !isMessageEligible(lastMsg.text)) {
        console.log("[drama/judge] skipped: ineligible message", {
          length: typeof lastMsg?.text === "string" ? lastMsg.text.trim().length : 0,
        });
        return NextResponse.json(
          { unlockClueId: null },
          { headers: { "x-drama-judge-reason": "ineligible-message" } }
        );
      }

      const cast = Array.isArray(body.cast) ? body.cast : [];
      const castBySlot = new Map<string, CastSummary>();
      for (const member of cast) {
        if (member.slot) {
          castBySlot.set(member.slot, member);
        }
      }

      const unlockedSet = new Set(
        Array.isArray(body.unlockedClueIds) ? body.unlockedClueIds : []
      );
      const senderSlot = body.senderSlot ?? null;
      const difficulty: DramaDifficulty =
        body.difficulty === "hard" ? "hard" : "easy";
      const { targetedThreshold, clueUnlockThreshold } =
        getThresholds(difficulty);

      // Authoritative server-side filtering from cases.json BEFORE calling OpenRouter:
      // 1. Exclude clues already unlocked
      // 2. Exclude clues whose requiresClues are not all unlocked
      // 3. Exclude clues with triggerMode === "peer_required" when sender is the owner
      //    (allow self-unlock when triggerMode === "any")
      // 4. When cast is provided, only consider clues whose ownerSlot is active in the room
      const candidateDetails = selectedCase.clues
        .filter((clue) => {
          if (unlockedSet.has(clue.id)) return false;

          if (castBySlot.size > 0 && !castBySlot.has(clue.ownerSlot)) {
            return false;
          }

          const requires = clue.requiresClues ?? [];
          if (!requires.every((reqId) => unlockedSet.has(reqId))) {
            return false;
          }

          const triggerMode: DramaClueTriggerMode =
            clue.triggerMode ?? "peer_required";
          const ownerEntry = castBySlot.get(clue.ownerSlot);
          const isSameOwner =
            (senderSlot !== null && senderSlot === clue.ownerSlot) ||
            (ownerEntry?.playerId !== undefined &&
              ownerEntry.playerId === body.senderId);

          if (triggerMode === "peer_required" && isSameOwner) {
            return false;
          }

          return Boolean(clue.triggerHint);
        })
        .map((clue) => {
          const ownerEntry = castBySlot.get(clue.ownerSlot);
          const triggerMode: DramaClueTriggerMode =
            clue.triggerMode ?? "peer_required";
          const visibility: DramaClueVisibility = clue.visibility ?? "private";
          return {
            id: clue.id,
            ownerName: ownerEntry?.nickname ?? clue.ownerSlot,
            ownerSlot: clue.ownerSlot,
            triggerMode,
            visibility,
            triggerHint: interpolatePlaceholders(clue.triggerHint, cast),
          };
        });

      if (candidateDetails.length === 0) {
        console.log("[drama/judge] skipped: no eligible locked clues", {
          difficulty,
          unlockedCount: unlockedSet.size,
        });
        return NextResponse.json(
          { unlockClueId: null },
          { headers: { "x-drama-judge-reason": "no-eligible-clues" } }
        );
      }

      const questionMarkCount = (lastMsg.text.match(/\?/g) ?? []).length;
      const contieneElencoMultiplo = questionMarkCount >= 3;

      const castLine = formatCastContext(cast);
      const questions: Record<string, DecisionNoulQuestion> = {
        is_targeted_hypothesis: {
          type: "noul",
          instructions:
            "L'ultimoMessaggioDaValutare è una domanda, osservazione o ipotesi mirata su un singolo aspetto specifico del caso (usa ultimiMessaggi solo per risolvere pronomi o riferimenti impliciti)?",
        },
      };

      for (const clue of candidateDetails) {
        questions[`clue_${clue.id}`] = {
          type: "noul",
          instructions: `L'ultimoMessaggioDaValutare riguarda ${clue.ownerName} (ownerSlot: ${clue.ownerSlot}) e chiede o ipotizza: ${clue.triggerHint} (usa ultimiMessaggi solo per risolvere pronomi; se rivolto a un altro personaggio, risposta bassa).`,
        };
      }

      const statePayload: Record<string, unknown> = {
        caso: selectedCase.title,
        ultimoMittenteSlot: senderSlot,
        sbloccatiCount: unlockedSet.size,
        contieneElencoMultiplo,
        candidati: candidateDetails.map((c) => ({
          id: c.id,
          ownerName: c.ownerName,
          ownerSlot: c.ownerSlot,
          triggerMode: c.triggerMode,
        })),
        ultimiMessaggi: recent,
        ultimoMessaggioDaValutare: lastMsg,
      };
      if (castLine) {
        statePayload.cast = castLine;
      }

      const decision = await callOpenRouterDecisions(statePayload, questions);

      const answers = decision.answers ?? {};
      const modelUsed = decision.model ?? process.env.OPENROUTER_MODEL ?? "unknown";
      const targetedProb =
        typeof answers.is_targeted_hypothesis?.noul === "number"
          ? answers.is_targeted_hypothesis.noul
          : 0;

      const scoredClues = candidateDetails
        .map((clue) => ({
          clue,
          prob:
            typeof answers[`clue_${clue.id}`]?.noul === "number"
              ? (answers[`clue_${clue.id}`].noul as number)
              : 0,
        }))
        .sort((a, b) => b.prob - a.prob);

      const top3 = scoredClues.slice(0, 3).map((s) => ({
        id: s.clue.id,
        owner: s.clue.ownerName,
        ownerSlot: s.clue.ownerSlot,
        noul: s.prob,
      }));

      console.log("[drama/judge] check_clue scores", {
        model: modelUsed,
        caseId: selectedCase.id,
        difficulty,
        ultimoMittenteSlot: senderSlot,
        sbloccatiCount: unlockedSet.size,
        contieneElencoMultiplo,
        targetedNoul: targetedProb,
        targetedThreshold,
        clueUnlockThreshold,
        candidateCount: candidateDetails.length,
        top3,
      });

      if (targetedProb < targetedThreshold) {
        return NextResponse.json(
          { unlockClueId: null },
          { headers: { "x-drama-judge-reason": "untargeted-message" } }
        );
      }

      const best = scoredClues[0];
      if (best && best.prob >= clueUnlockThreshold) {
        return NextResponse.json(
          {
            unlockClueId: best.clue.id,
            visibility: best.clue.visibility,
          },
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
    if (!selectedCase || selectedCase.solutionChecklist.length === 0) {
      return NextResponse.json(
        { error: "Caso o checklist non trovati." },
        { status: 400 }
      );
    }

    const cast = Array.isArray(body.cast) ? body.cast : [];
    const checklist = selectedCase.solutionChecklist.map((point) =>
      interpolatePlaceholders(point, cast)
    );
    const theory = typeof body.theory === "string" ? body.theory.trim() : "";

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
      const questions: Record<string, DecisionNoulQuestion> = {
        is_single_coherent_theory: {
          type: "noul",
          instructions:
            "La teoriaDelGruppo sostiene una ricostruzione unica, chiara e coerente del caso?",
        },
      };

      checklist.forEach((point, idx) => {
        questions[`point_${idx}`] = {
          type: "noul",
          instructions: `La teoriaDelGruppo copre chiaramente e correttamente questo punto: ${point}`,
        };
      });

      const statePayload: Record<string, unknown> = {
        caso: selectedCase.title,
        checklistCount: checklist.length,
        teoriaDelGruppo: theory,
      };
      const castLine = formatCastContext(cast);
      if (castLine) {
        statePayload.cast = castLine;
      }

      const decision = await callOpenRouterDecisions(statePayload, questions);

      const answers = decision.answers ?? {};
      const modelUsed = decision.model ?? process.env.OPENROUTER_MODEL ?? "unknown";
      const coherenceProb =
        typeof answers.is_single_coherent_theory?.noul === "number"
          ? answers.is_single_coherent_theory.noul
          : 0;
      const coherencePassed = coherenceProb >= SOLUTION_COHERENCE_THRESHOLD;

      let matchedCount = 0;
      const pointScores: { idx: number; noul: number }[] = [];
      checklist.forEach((_, idx) => {
        const prob =
          typeof answers[`point_${idx}`]?.noul === "number"
            ? (answers[`point_${idx}`].noul as number)
            : 0;
        pointScores.push({ idx, noul: prob });
        if (prob >= SOLUTION_POINT_THRESHOLD) {
          matchedCount += 1;
        }
      });

      const solved = matchedCount === checklist.length && coherencePassed;
      const feedback = buildSolutionFeedback(
        matchedCount,
        checklist.length,
        solved,
        coherencePassed
      );

      console.log("[drama/judge] check_solution scores", {
        model: modelUsed,
        caseId: selectedCase.id,
        coherenceNoul: coherenceProb,
        coherenceThreshold: SOLUTION_COHERENCE_THRESHOLD,
        pointThreshold: SOLUTION_POINT_THRESHOLD,
        matchedCount,
        total: checklist.length,
        solved,
        pointScores,
      });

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
