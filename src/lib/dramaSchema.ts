import type { DramaCase } from "@/types/dramaChat";

export interface CaseValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateDramaCase(dramaCase: DramaCase): CaseValidationResult {
  const errors: string[] = [];
  const prefix = `[${dramaCase.id}]`;

  const roleMap = new Map(dramaCase.roles.map((r) => [r.slot, r]));
  const clueMap = new Map(dramaCase.clues.map((c) => [c.id, c]));

  if (clueMap.size !== dramaCase.clues.length) {
    errors.push(`${prefix} Duplicate clue IDs detected.`);
  }

  // Validate roles
  for (const role of dramaCase.roles) {
    if (!role.privateBriefing || !role.privateBriefing.trim()) {
      errors.push(`${prefix} Role ${role.slot} is missing privateBriefing.`);
    }
    if (role.specialAction) {
      const sa = role.specialAction;
      if (!clueMap.has(sa.targetClueId)) {
        errors.push(
          `${prefix} Role ${role.slot} specialAction '${sa.id}' targets unknown clue '${sa.targetClueId}'.`
        );
      }
      if (sa.requiresClues) {
        for (const reqId of sa.requiresClues) {
          if (!clueMap.has(reqId)) {
            errors.push(
              `${prefix} Role ${role.slot} specialAction '${sa.id}' requires unknown clue '${reqId}'.`
            );
          }
        }
      }
    }
  }

  // Validate clues
  for (const clue of dramaCase.clues) {
    const ownerRole = roleMap.get(clue.ownerSlot);
    if (!ownerRole) {
      errors.push(
        `${prefix} Clue '${clue.id}' references unknown ownerSlot '${clue.ownerSlot}'.`
      );
    } else {
      const expectedOptional = !ownerRole.required;
      if (clue.optional !== expectedOptional) {
        errors.push(
          `${prefix} Clue '${clue.id}' has optional=${clue.optional}, expected ${expectedOptional} for role ${ownerRole.slot}.`
        );
      }
    }

    if (clue.tier !== 1 && clue.tier !== 2 && clue.tier !== 3) {
      errors.push(`${prefix} Clue '${clue.id}' has invalid tier: ${clue.tier}.`);
    }

    const requiresClues = clue.requiresClues ?? [];
    const triggerMode = clue.triggerMode ?? "peer_required";

    if (clue.tier === 1 && requiresClues.length > 0) {
      errors.push(
        `${prefix} Tier 1 clue '${clue.id}' should have empty requiresClues.`
      );
    }

    const vis = clue.visibility ?? "private";
    if (vis !== "private" && vis !== "public_confrontation") {
      errors.push(
        `${prefix} Clue '${clue.id}' has invalid visibility '${String(vis)}'.`
      );
    }

    if (clue.clueType !== "core" && clue.clueType !== "red_herring") {
      errors.push(
        `${prefix} Clue '${clue.id}' has invalid clueType '${String(clue.clueType)}'.`
      );
    }

    if (triggerMode !== "any" && triggerMode !== "peer_required") {
      errors.push(
        `${prefix} Clue '${clue.id}' has invalid triggerMode '${String(triggerMode)}'.`
      );
    }

    // Check stripped labels
    if (/\((Falso indizio|Extra|Compromettente)/i.test(clue.label)) {
      errors.push(
        `${prefix} Clue '${clue.id}' label still contains metadata tag: '${clue.label}'.`
      );
    }

    for (const reqId of requiresClues) {
      if (reqId === clue.id) {
        errors.push(`${prefix} Clue '${clue.id}' depends on itself.`);
        continue;
      }
      const reqClue = clueMap.get(reqId);
      if (!reqClue) {
        errors.push(
          `${prefix} Clue '${clue.id}' requires unknown clue '${reqId}'.`
        );
      } else if (!clue.optional && reqClue.optional) {
        errors.push(
          `${prefix} Core clue '${clue.id}' cannot depend on optional clue '${reqId}'.`
        );
      }
    }
  }

  // Detect circular dependencies in requiresClues via DFS
  const visiting = new Set<string>();
  const visited = new Set<string>();

  const dfs = (clueId: string, stack: string[]) => {
    if (visiting.has(clueId)) {
      const cycleStart = stack.indexOf(clueId);
      const cycle = [...stack.slice(cycleStart), clueId].join(" -> ");
      errors.push(`${prefix} Circular clue dependency detected: ${cycle}`);
      return;
    }
    if (visited.has(clueId)) return;

    visiting.add(clueId);
    stack.push(clueId);
    const clue = clueMap.get(clueId);
    if (clue) {
      for (const reqId of clue.requiresClues ?? []) {
        if (clueMap.has(reqId)) {
          dfs(reqId, stack);
        }
      }
    }
    stack.pop();
    visiting.delete(clueId);
    visited.add(clueId);
  };

  for (const clue of dramaCase.clues) {
    if (!visited.has(clue.id)) {
      dfs(clue.id, []);
    }
  }

  // Validate midGameEvents
  if (dramaCase.midGameEvents) {
    const seenEventIds = new Set<string>();
    for (const ev of dramaCase.midGameEvents) {
      if (seenEventIds.has(ev.id)) {
        errors.push(`${prefix} Duplicate midGameEvent id '${ev.id}'.`);
      }
      seenEventIds.add(ev.id);
      if (
        typeof ev.triggerAfterCluesCount !== "number" &&
        typeof ev.triggerAfterMinutes !== "number"
      ) {
        errors.push(
          `${prefix} midGameEvent '${ev.id}' must define triggerAfterCluesCount or triggerAfterMinutes.`
        );
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function validateAllDramaCases(cases: DramaCase[]): CaseValidationResult {
  const allErrors: string[] = [];
  for (const c of cases) {
    const result = validateDramaCase(c);
    allErrors.push(...result.errors);
  }
  return { valid: allErrors.length === 0, errors: allErrors };
}
