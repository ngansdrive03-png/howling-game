import { CENTRE_CARD_COUNT, ROLE_META } from '../roles';
import type {
  CentreIndex,
  NightActionInput,
  NightStep,
  OvernightEvent,
  PrivateNightKnowledge,
  RoleId,
  RoundState,
} from '../types';

const DOPPELGANGER_IMMEDIATE_ROLES = new Set<RoleId>([
  'seer',
  'robber',
  'troublemaker',
  'drunk',
]);

/** Builds the canonical dynamic Night schedule from unique active roles in deck. */
export function buildNightSchedule(deck: RoleId[]): NightStep[] {
  const uniqueActive = new Set<RoleId>();
  for (const role of deck) {
    const meta = ROLE_META[role];
    if (meta && meta.hasNightAction && meta.nightOrder !== null) {
      uniqueActive.add(role);
    }
  }

  return Array.from(uniqueActive)
    .sort((a, b) => (ROLE_META[a].nightOrder ?? 0) - (ROLE_META[b].nightOrder ?? 0))
    .map((role, index) => ({
      role,
      order: index + 1,
    }));
}

/** Returns the active NightStep, or null once Night is complete. */
export function getCurrentNightStep(round: RoundState): NightStep | null {
  return round.nightSchedule[round.nightStepIndex] ?? null;
}

/** Returns true when all Night steps have completed. */
export function isNightComplete(round: RoundState): boolean {
  return round.nightStepIndex >= round.nightSchedule.length;
}

/** Returns player IDs whose initial role or Doppelganger-copied role is Werewolf. */
export function getWerewolfPlayerIds(round: RoundState): string[] {
  return Object.keys(round.initialRoles).filter(
    (id) => round.initialRoles[id] === 'werewolf' || round.doppelgangerCopied[id] === 'werewolf',
  );
}

/** Returns player IDs whose initial role or Doppelganger-copied role is Mason. */
export function getMasonPlayerIds(round: RoundState): string[] {
  return Object.keys(round.initialRoles).filter(
    (id) => round.initialRoles[id] === 'mason' || round.doppelgangerCopied[id] === 'mason',
  );
}

/** Checks whether playerId wakes during the specified (or current) Night step. */
export function isPlayerActiveInNightStep(
  round: RoundState,
  playerId: string,
  stepRole?: RoleId,
): boolean {
  const role = stepRole ?? getCurrentNightStep(round)?.role;
  if (!role || !Object.prototype.hasOwnProperty.call(round.initialRoles, playerId)) {
    return false;
  }

  const initialRole = round.initialRoles[playerId];
  if (initialRole === role) {
    return true;
  }

  // Doppelganger wakes on copied role's step ONLY for werewolf, mason, and insomniac.
  if (initialRole === 'doppelganger') {
    const copied = round.doppelgangerCopied[playerId];
    return copied === role && (copied === 'werewolf' || copied === 'mason' || copied === 'insomniac');
  }

  return false;
}

/** Computes passive step-entry knowledge (Werewolf pack, Minion wolves, Masons, Insomniac card). */
export function computeStepPassiveKnowledge(
  round: RoundState,
  playerId: string,
  stepRole: RoleId,
): Partial<PrivateNightKnowledge> {
  if (!isPlayerActiveInNightStep(round, playerId, stepRole)) {
    return {};
  }

  switch (stepRole) {
    case 'werewolf':
      return {
        fellowWerewolves: getWerewolfPlayerIds(round).filter((id) => id !== playerId),
      };
    case 'minion':
      return {
        seenWerewolves: getWerewolfPlayerIds(round),
      };
    case 'mason':
      return {
        fellowMasons: getMasonPlayerIds(round).filter((id) => id !== playerId),
      };
    case 'insomniac':
      return {
        insomniacRole: round.currentRoles[playerId],
      };
    default:
      return {};
  }
}

/** Clones round and merges passive knowledge for all players active on the current Night step. */
export function populateStepKnowledge(round: RoundState): RoundState {
  const step = getCurrentNightStep(round);
  if (!step) {
    return round;
  }

  const nextKnowledge: Record<string, PrivateNightKnowledge> = { ...round.nightKnowledge };
  let changed = false;

  for (const playerId of Object.keys(round.initialRoles)) {
    const passive = computeStepPassiveKnowledge(round, playerId, step.role);
    if (Object.keys(passive).length > 0) {
      nextKnowledge[playerId] = {
        ...cloneKnowledge(round.nightKnowledge[playerId]),
        ...passive,
      };
      changed = true;
    }
  }

  return changed ? { ...round, nightKnowledge: nextKnowledge } : round;
}

export function cloneKnowledge(entry?: PrivateNightKnowledge): PrivateNightKnowledge {
  if (!entry) return {};
  return {
    ...entry,
    ...(entry.fellowWerewolves ? { fellowWerewolves: [...entry.fellowWerewolves] } : {}),
    ...(entry.seenWerewolves ? { seenWerewolves: [...entry.seenWerewolves] } : {}),
    ...(entry.fellowMasons ? { fellowMasons: [...entry.fellowMasons] } : {}),
    ...(entry.peekedPlayer ? { peekedPlayer: { ...entry.peekedPlayer } } : {}),
    ...(entry.peekedCentre
      ? { peekedCentre: entry.peekedCentre.map((item) => ({ ...item })) }
      : {}),
    ...(entry.robberResult ? { robberResult: { ...entry.robberResult } } : {}),
    ...(entry.troublemakerResult ? { troublemakerResult: { ...entry.troublemakerResult } } : {}),
    ...(entry.drunkResult ? { drunkResult: { ...entry.drunkResult } } : {}),
    ...(entry.doppelgangerCopied ? { doppelgangerCopied: { ...entry.doppelgangerCopied } } : {}),
  };
}

function cloneRoundForMutation(round: RoundState, playerId: string): RoundState {
  return {
    ...round,
    initialRoles: { ...round.initialRoles },
    currentRoles: { ...round.currentRoles },
    centreCards: [...round.centreCards] as [RoleId, RoleId, RoleId],
    nightActionsDone: { ...round.nightActionsDone },
    nightHidden: { ...round.nightHidden },
    nightKnowledge: {
      ...round.nightKnowledge,
      [playerId]: cloneKnowledge(round.nightKnowledge[playerId]),
    },
    doppelgangerCopied: { ...round.doppelgangerCopied },
    doppelgangerSubActionPending: { ...round.doppelgangerSubActionPending },
    overnightLog: [...round.overnightLog],
  };
}

function assertValidCentreIndex(index: number): asserts index is CentreIndex {
  if (!Number.isInteger(index) || index < 0 || index >= CENTRE_CARD_COUNT) {
    throw new Error(`Invalid centre card index: ${index}`);
  }
}

function assertOtherPlayer(round: RoundState, actorId: string, targetId: string): void {
  if (
    typeof targetId !== 'string' ||
    !Object.prototype.hasOwnProperty.call(round.initialRoles, targetId)
  ) {
    throw new Error(`Unknown target player: ${targetId}`);
  }
  if (targetId === actorId) {
    throw new Error('Cannot target yourself with this night action');
  }
}

function applyWerewolfAction(
  round: RoundState,
  playerId: string,
  action: NightActionInput,
): RoundState {
  const wolfIds = getWerewolfPlayerIds(round);
  if (wolfIds.length !== 1) {
    throw new Error('Only a lone werewolf may perform a peek action');
  }

  if (action.type === 'skip') {
    const next = cloneRoundForMutation(round, playerId);
    next.nightKnowledge[playerId].fellowWerewolves = [];
    next.nightActionsDone[playerId] = true;
    return next;
  }

  if (action.type !== 'werewolf_peek') {
    throw new Error(`Invalid action ${action.type} for lone werewolf`);
  }

  assertValidCentreIndex(action.centreIndex);
  const seenRole = round.centreCards[action.centreIndex];
  const next = cloneRoundForMutation(round, playerId);
  next.nightKnowledge[playerId].fellowWerewolves = [];
  next.nightKnowledge[playerId].peekedCentre = [{ centreIndex: action.centreIndex, role: seenRole }];
  next.nightActionsDone[playerId] = true;
  next.overnightLog.push({
    kind: 'werewolf_peek',
    actorId: playerId,
    centreIndex: action.centreIndex,
    seenRole,
  });
  return next;
}

function applySeerAction(
  round: RoundState,
  playerId: string,
  action: NightActionInput,
  viaDoppelganger: boolean,
): RoundState {
  if (action.type === 'skip') {
    const next = cloneRoundForMutation(round, playerId);
    next.nightActionsDone[playerId] = true;
    return next;
  }

  if (action.type === 'seer_player') {
    if ('centreIndices' in action && action.centreIndices !== undefined) {
      throw new Error('Cannot mix player and centre targets in Seer action');
    }
    assertOtherPlayer(round, playerId, action.targetPlayerId);
    const seenRole = round.currentRoles[action.targetPlayerId];
    const next = cloneRoundForMutation(round, playerId);
    next.nightKnowledge[playerId].peekedPlayer = {
      playerId: action.targetPlayerId,
      role: seenRole,
    };
    next.nightActionsDone[playerId] = true;
    const event: OvernightEvent = {
      kind: 'seer_player',
      actorId: playerId,
      targetId: action.targetPlayerId,
      seenRole,
      ...(viaDoppelganger ? { viaDoppelganger: true } : {}),
    };
    next.overnightLog.push(event);
    return next;
  }

  if (action.type === 'seer_centre') {
    if ('targetPlayerId' in action && action.targetPlayerId !== undefined) {
      throw new Error('Cannot mix player and centre targets in Seer action');
    }
    if (!Array.isArray(action.centreIndices) || action.centreIndices.length !== 2) {
      throw new Error('Seer must choose 2 centre cards');
    }
    const [idxA, idxB] = action.centreIndices;
    assertValidCentreIndex(idxA);
    assertValidCentreIndex(idxB);
    if (idxA === idxB) {
      throw new Error('Seer must choose 2 distinct centre cards');
    }
    const roleA = round.centreCards[idxA];
    const roleB = round.centreCards[idxB];
    const next = cloneRoundForMutation(round, playerId);
    next.nightKnowledge[playerId].peekedCentre = [
      { centreIndex: idxA, role: roleA },
      { centreIndex: idxB, role: roleB },
    ];
    next.nightActionsDone[playerId] = true;
    next.overnightLog.push({
      kind: 'seer_centre',
      actorId: playerId,
      centreIndices: [idxA, idxB],
      seenRoles: [roleA, roleB],
      ...(viaDoppelganger ? { viaDoppelganger: true } : {}),
    });
    return next;
  }

  throw new Error(`Invalid action ${action.type} for seer`);
}

function applyRobberAction(
  round: RoundState,
  playerId: string,
  action: NightActionInput,
  viaDoppelganger: boolean,
): RoundState {
  if (action.type === 'skip') {
    const next = cloneRoundForMutation(round, playerId);
    next.nightActionsDone[playerId] = true;
    return next;
  }

  if (action.type !== 'robber_swap') {
    throw new Error(`Invalid action ${action.type} for robber`);
  }

  assertOtherPlayer(round, playerId, action.targetPlayerId);
  const actorFromRole = round.currentRoles[playerId];
  const targetFromRole = round.currentRoles[action.targetPlayerId];

  const next = cloneRoundForMutation(round, playerId);
  next.currentRoles[playerId] = targetFromRole;
  next.currentRoles[action.targetPlayerId] = actorFromRole;
  next.nightKnowledge[playerId].robberResult = {
    targetId: action.targetPlayerId,
    newRole: targetFromRole,
  };
  next.nightActionsDone[playerId] = true;
  next.overnightLog.push({
    kind: 'robber_swap',
    actorId: playerId,
    targetId: action.targetPlayerId,
    actorFromRole,
    actorToRole: targetFromRole,
    targetFromRole,
    targetToRole: actorFromRole,
    ...(viaDoppelganger ? { viaDoppelganger: true } : {}),
  });
  return next;
}

function applyTroublemakerAction(
  round: RoundState,
  playerId: string,
  action: NightActionInput,
  viaDoppelganger: boolean,
): RoundState {
  if (action.type === 'skip') {
    const next = cloneRoundForMutation(round, playerId);
    next.nightActionsDone[playerId] = true;
    return next;
  }

  if (action.type !== 'troublemaker_swap') {
    throw new Error(`Invalid action ${action.type} for troublemaker`);
  }

  if (!Array.isArray(action.targetPlayerIds) || action.targetPlayerIds.length !== 2) {
    throw new Error('Troublemaker must select 2 other players');
  }

  const [targetAId, targetBId] = action.targetPlayerIds;
  assertOtherPlayer(round, playerId, targetAId);
  assertOtherPlayer(round, playerId, targetBId);
  if (targetAId === targetBId) {
    throw new Error('Troublemaker must select 2 distinct players');
  }

  const targetAFromRole = round.currentRoles[targetAId];
  const targetBFromRole = round.currentRoles[targetBId];

  const next = cloneRoundForMutation(round, playerId);
  next.currentRoles[targetAId] = targetBFromRole;
  next.currentRoles[targetBId] = targetAFromRole;
  next.nightKnowledge[playerId].troublemakerResult = { targetAId, targetBId };
  next.nightActionsDone[playerId] = true;
  next.overnightLog.push({
    kind: 'troublemaker_swap',
    actorId: playerId,
    targetAId,
    targetBId,
    targetAFromRole,
    targetAToRole: targetBFromRole,
    targetBFromRole,
    targetBToRole: targetAFromRole,
    ...(viaDoppelganger ? { viaDoppelganger: true } : {}),
  });
  return next;
}

function applyDrunkAction(
  round: RoundState,
  playerId: string,
  action: NightActionInput,
  viaDoppelganger: boolean,
): RoundState {
  if (action.type !== 'drunk_swap') {
    throw new Error(`Drunk must swap with a centre card (got ${action.type})`);
  }

  assertValidCentreIndex(action.centreIndex);
  const actorFromRole = round.currentRoles[playerId];
  const actorToRole = round.centreCards[action.centreIndex];

  const next = cloneRoundForMutation(round, playerId);
  next.currentRoles[playerId] = actorToRole;
  next.centreCards[action.centreIndex] = actorFromRole;
  next.nightKnowledge[playerId].drunkResult = { centreIndex: action.centreIndex };
  next.nightActionsDone[playerId] = true;
  next.overnightLog.push({
    kind: 'drunk_swap',
    actorId: playerId,
    centreIndex: action.centreIndex,
    actorFromRole,
    actorToRole,
    ...(viaDoppelganger ? { viaDoppelganger: true } : {}),
  });
  return next;
}

function applyDoppelgangerCopy(
  round: RoundState,
  playerId: string,
  action: NightActionInput,
): RoundState {
  if (action.type !== 'doppelganger_copy') {
    throw new Error(`Doppelganger must choose a player to copy (got ${action.type})`);
  }

  assertOtherPlayer(round, playerId, action.targetPlayerId);
  const copiedRole = round.initialRoles[action.targetPlayerId];
  const actionRequired = DOPPELGANGER_IMMEDIATE_ROLES.has(copiedRole);

  const next = cloneRoundForMutation(round, playerId);
  next.doppelgangerCopied[playerId] = copiedRole;
  next.overnightLog.push({
    kind: 'doppelganger_copy',
    actorId: playerId,
    targetId: action.targetPlayerId,
    copiedRole,
  });

  if (actionRequired) {
    next.doppelgangerSubActionPending[playerId] = true;
    next.nightActionsDone[playerId] = false;
    next.nightKnowledge[playerId].doppelgangerCopied = {
      targetId: action.targetPlayerId,
      copiedRole,
      actionRequired: true,
      subActionDone: false,
    };
  } else if (copiedRole === 'minion') {
    next.doppelgangerSubActionPending[playerId] = false;
    next.nightActionsDone[playerId] = true;
    next.nightKnowledge[playerId].seenWerewolves = getWerewolfPlayerIds(next);
    next.nightKnowledge[playerId].doppelgangerCopied = {
      targetId: action.targetPlayerId,
      copiedRole: 'minion',
      actionRequired: false,
      subActionDone: true,
    };
  } else {
    next.doppelgangerSubActionPending[playerId] = false;
    next.nightActionsDone[playerId] = true;
    next.nightKnowledge[playerId].doppelgangerCopied = {
      targetId: action.targetPlayerId,
      copiedRole,
      actionRequired: false,
    };
  }

  return next;
}

function executeRoleAction(
  round: RoundState,
  playerId: string,
  role: RoleId,
  action: NightActionInput,
  viaDoppelganger: boolean,
): RoundState {
  switch (role) {
    case 'werewolf':
      return applyWerewolfAction(round, playerId, action);
    case 'seer':
      return applySeerAction(round, playerId, action, viaDoppelganger);
    case 'robber':
      return applyRobberAction(round, playerId, action, viaDoppelganger);
    case 'troublemaker':
      return applyTroublemakerAction(round, playerId, action, viaDoppelganger);
    case 'drunk':
      return applyDrunkAction(round, playerId, action, viaDoppelganger);
    default:
      throw new Error(`Role ${role} does not accept night action ${action.type}`);
  }
}

/** Applies a player's Night action for the active NightStep, returning a new RoundState. */
export function applyNightAction(
  round: RoundState,
  playerId: string,
  action: NightActionInput,
): RoundState {
  const step = getCurrentNightStep(round);
  if (!step) {
    throw new Error('Night phase has already ended');
  }
  if (!isPlayerActiveInNightStep(round, playerId, step.role)) {
    throw new Error(`It is not ${playerId}'s turn during ${step.role} step`);
  }
  if (round.nightActionsDone[playerId]) {
    throw new Error(`Player ${playerId} has already completed their action`);
  }

  if (step.role === 'doppelganger') {
    const copiedRole = round.doppelgangerCopied[playerId];
    if (!copiedRole) {
      return applyDoppelgangerCopy(round, playerId, action);
    }
    if (!round.doppelgangerSubActionPending[playerId]) {
      throw new Error(`Player ${playerId} has already completed their Doppelganger action`);
    }
    const next = executeRoleAction(round, playerId, copiedRole, action, true);
    next.doppelgangerSubActionPending[playerId] = false;
    if (next.nightKnowledge[playerId]?.doppelgangerCopied) {
      next.nightKnowledge[playerId].doppelgangerCopied = {
        ...next.nightKnowledge[playerId].doppelgangerCopied,
        subActionDone: true,
      };
    }
    return next;
  }

  return executeRoleAction(round, playerId, step.role, action, false);
}

function pickRandomIndex(length: number, rng: () => number): number {
  const raw = rng();
  const clamped = Number.isFinite(raw) ? Math.min(0.999999999999, Math.max(0, raw)) : 0;
  return Math.floor(clamped * length);
}

/** Auto-resolves unfinished mandatory or optional actions when a Night step timer expires. */
export function autoResolveStepTimeout(
  round: RoundState,
  rng: () => number = Math.random,
): RoundState {
  const step = getCurrentNightStep(round);
  if (!step) {
    return round;
  }

  let next = round;
  const activePlayers = Object.keys(round.initialRoles).filter((id) =>
    isPlayerActiveInNightStep(round, id, step.role),
  );

  for (const playerId of activePlayers) {
    if (next.nightActionsDone[playerId]) {
      continue;
    }

    if (step.role === 'drunk') {
      const centreIndex = pickRandomIndex(CENTRE_CARD_COUNT, rng) as CentreIndex;
      next = applyNightAction(next, playerId, { type: 'drunk_swap', centreIndex });
    } else if (step.role === 'doppelganger') {
      if (!next.doppelgangerCopied[playerId]) {
        const candidates = Object.keys(next.initialRoles).filter((id) => id !== playerId);
        const targetPlayerId = candidates[pickRandomIndex(candidates.length, rng)];
        next = applyNightAction(next, playerId, { type: 'doppelganger_copy', targetPlayerId });
      }
      if (next.doppelgangerSubActionPending[playerId]) {
        if (next.doppelgangerCopied[playerId] === 'drunk') {
          const centreIndex = pickRandomIndex(CENTRE_CARD_COUNT, rng) as CentreIndex;
          next = applyNightAction(next, playerId, { type: 'drunk_swap', centreIndex });
        } else {
          next = applyNightAction(next, playerId, { type: 'skip' });
        }
      }
    } else if (step.role === 'werewolf' && getWerewolfPlayerIds(next).length === 1) {
      next = applyNightAction(next, playerId, { type: 'skip' });
    } else if (step.role === 'seer' || step.role === 'robber' || step.role === 'troublemaker') {
      next = applyNightAction(next, playerId, { type: 'skip' });
    }
  }

  return next;
}

/** Advances Night to the next scheduled step, resetting per-step flags and populating passive info. */
export function advanceNightStep(round: RoundState): RoundState {
  if (isNightComplete(round)) {
    return round;
  }

  const nextRound: RoundState = {
    ...round,
    nightStepIndex: round.nightStepIndex + 1,
    stepEndsAt: null,
    nightActionsDone: {},
    nightHidden: {},
  };

  return populateStepKnowledge(nextRound);
}

/** Marks a player's Night screen as hidden without shortening or advancing the step timer. */
export function hideNightScreen(round: RoundState, playerId: string): RoundState {
  if (!Object.prototype.hasOwnProperty.call(round.initialRoles, playerId)) {
    throw new Error(`Unknown player: ${playerId}`);
  }
  return {
    ...round,
    nightHidden: {
      ...round.nightHidden,
      [playerId]: true,
    },
  };
}
