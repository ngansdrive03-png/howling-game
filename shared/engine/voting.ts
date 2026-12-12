import { ROLE_META } from '../roles';
import type {
  CentreIndex,
  OvernightEvent,
  ResultReason,
  RoleId,
  RoundResults,
  RoundState,
  TeamId,
} from '../types';

function hasOwn(obj: Record<string, unknown>, key: string): boolean {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);
}

/**
 * Resolves a player's effective role for elimination and victory checks.
 * Physical card slots retain `'doppelganger'` across swaps while `round.doppelgangerCopied`
 * tracks the copied identity.
 */
export function resolveEffectiveRole(
  round: RoundState,
  role: RoleId,
  playerId?: string,
): RoleId {
  if (role !== 'doppelganger') {
    return role;
  }
  if (playerId && hasOwn(round.doppelgangerCopied, playerId)) {
    return round.doppelgangerCopied[playerId];
  }
  const copied = Object.values(round.doppelgangerCopied);
  if (copied.length > 0) {
    return copied[0];
  }
  return role;
}

/** Resolves the effective ONUW TeamId (`'village' | 'werewolf' | 'tanner'`) for a role. */
export function resolveEffectiveTeam(
  round: RoundState,
  role: RoleId,
  playerId?: string,
): TeamId {
  const effective = resolveEffectiveRole(round, role, playerId);
  const team = ROLE_META[effective]?.team;
  if (team === 'werewolf' || team === 'tanner' || team === 'village') {
    return team;
  }
  return 'village';
}

/**
 * Records a player's vote purely without mutating `round`.
 * Rejects unknown players and self-votes; idempotent once `voterId` has already voted.
 */
export function castVote(round: RoundState, voterId: string, targetId: string): RoundState {
  if (!hasOwn(round.initialRoles, voterId)) {
    throw new Error(`Unknown voter: ${voterId}`);
  }
  if (!hasOwn(round.initialRoles, targetId)) {
    throw new Error(`Unknown vote target: ${targetId}`);
  }
  if (voterId === targetId) {
    throw new Error('Players cannot vote for themselves');
  }
  if (hasOwn(round.votes, voterId) && round.votes[voterId]) {
    return round;
  }

  return {
    ...round,
    votes: {
      ...round.votes,
      [voterId]: targetId,
    },
  };
}

function tallyVotes(round: RoundState, playerIds: string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const id of playerIds) {
    counts[id] = 0;
  }

  for (const [voterId, targetId] of Object.entries(round.votes)) {
    if (
      hasOwn(round.initialRoles, voterId) &&
      hasOwn(round.initialRoles, targetId) &&
      voterId !== targetId
    ) {
      counts[targetId] += 1;
    }
  }

  return counts;
}

function resolveHunterChain(
  round: RoundState,
  primaryEliminatedIds: string[],
  effectiveRoles: Record<string, RoleId>,
): {
  eliminatedIds: string[];
  hunterKill?: RoundResults['hunterKill'];
} {
  const eliminatedIds = [...primaryEliminatedIds];
  const eliminatedSet = new Set(primaryEliminatedIds);
  let hunterKill: RoundResults['hunterKill'] | undefined;

  for (let i = 0; i < eliminatedIds.length; i += 1) {
    const eliminatedId = eliminatedIds[i];
    if (effectiveRoles[eliminatedId] !== 'hunter') {
      continue;
    }

    const targetId = round.votes[eliminatedId];
    if (
      !targetId ||
      !hasOwn(round.initialRoles, targetId) ||
      targetId === eliminatedId ||
      eliminatedSet.has(targetId)
    ) {
      continue;
    }

    eliminatedSet.add(targetId);
    eliminatedIds.push(targetId);
    if (!hunterKill) {
      hunterKill = {
        hunterId: eliminatedId,
        targetId,
        targetRole: effectiveRoles[targetId],
      };
    }
  }

  return { eliminatedIds, hunterKill };
}

function evaluateVictory(
  playerIds: string[],
  eliminatedIds: string[],
  effectiveRoles: Record<string, RoleId>,
): { winningTeam: TeamId; minionNoWerewolfWin: boolean } {
  const eliminatedSet = new Set(eliminatedIds);
  const anyTannerEliminated = eliminatedIds.some((id) => effectiveRoles[id] === 'tanner');
  if (anyTannerEliminated) {
    return { winningTeam: 'tanner', minionNoWerewolfWin: false };
  }

  const anyWerewolfEliminated = eliminatedIds.some((id) => effectiveRoles[id] === 'werewolf');
  if (anyWerewolfEliminated) {
    return { winningTeam: 'village', minionNoWerewolfWin: false };
  }

  const wolvesInPlay = playerIds.some((id) => effectiveRoles[id] === 'werewolf');
  if (wolvesInPlay) {
    return { winningTeam: 'werewolf', minionNoWerewolfWin: false };
  }

  if (eliminatedIds.length === 0) {
    return { winningTeam: 'village', minionNoWerewolfWin: false };
  }

  const minionIds = playerIds.filter((id) => effectiveRoles[id] === 'minion');
  const survivingMinion = minionIds.some((id) => !eliminatedSet.has(id));
  const nonMinionEliminated = eliminatedIds.some((id) => effectiveRoles[id] !== 'minion');
  if (minionIds.length > 0 && survivingMinion && nonMinionEliminated) {
    return { winningTeam: 'werewolf', minionNoWerewolfWin: true };
  }

  const minionEliminated = minionIds.some((id) => eliminatedSet.has(id));
  if (minionEliminated) {
    return { winningTeam: 'village', minionNoWerewolfWin: false };
  }

  return { winningTeam: 'werewolf', minionNoWerewolfWin: false };
}

function determineResultReason(params: {
  winningTeam: TeamId;
  eliminatedIds: string[];
  primaryEliminatedIds: string[];
  effectiveRoles: Record<string, RoleId>;
  hunterKill?: RoundResults['hunterKill'];
  minionNoWerewolfWin: boolean;
}): ResultReason {
  const {
    winningTeam,
    eliminatedIds,
    primaryEliminatedIds,
    effectiveRoles,
    hunterKill,
    minionNoWerewolfWin,
  } = params;

  if (eliminatedIds.length === 0) {
    return winningTeam === 'village'
      ? 'no_elimination_village_win'
      : 'no_elimination_werewolf_win';
  }

  if (winningTeam === 'tanner') {
    const primaryKilledTanner = primaryEliminatedIds.some(
      (id) => effectiveRoles[id] === 'tanner',
    );
    if (hunterKill && !primaryKilledTanner) {
      return 'hunter_chain';
    }
    return 'tanner_eliminated';
  }

  if (hunterKill) {
    return 'hunter_chain';
  }

  if (primaryEliminatedIds.length > 1) {
    return 'tied_elimination';
  }

  if (winningTeam === 'village') {
    return 'werewolf_eliminated';
  }

  return minionNoWerewolfWin ? 'minion_no_werewolf_win' : 'villager_eliminated';
}

function cloneOvernightEvent(event: OvernightEvent): OvernightEvent {
  if (event.kind === 'seer_centre') {
    return {
      ...event,
      centreIndices: [...event.centreIndices] as [CentreIndex, CentreIndex],
      seenRoles: [...event.seenRoles] as [RoleId, RoleId],
    };
  }
  return { ...event };
}

/**
 * Resolves vote tallies, ties, Hunter chain-kills, ONUW win conditions,
 * per-player outcomes from final roles, and full overnight recap.
 */
export function resolveResults(round: RoundState): RoundResults {
  const playerIds = Object.keys(round.initialRoles);
  const effectiveRoles: Record<string, RoleId> = {};
  const effectiveTeams: Record<string, TeamId> = {};

  for (const id of playerIds) {
    const finalCard = round.currentRoles[id] ?? round.initialRoles[id];
    effectiveRoles[id] = resolveEffectiveRole(round, finalCard, id);
    effectiveTeams[id] = resolveEffectiveTeam(round, finalCard, id);
  }

  const voteCounts = tallyVotes(round, playerIds);
  const maxVotes = Math.max(0, ...Object.values(voteCounts));
  const primaryEliminatedIds =
    maxVotes >= 2 ? playerIds.filter((id) => voteCounts[id] === maxVotes) : [];

  const { eliminatedIds, hunterKill } = resolveHunterChain(
    round,
    primaryEliminatedIds,
    effectiveRoles,
  );

  const { winningTeam, minionNoWerewolfWin } = evaluateVictory(
    playerIds,
    eliminatedIds,
    effectiveRoles,
  );

  const reason = determineResultReason({
    winningTeam,
    eliminatedIds,
    primaryEliminatedIds,
    effectiveRoles,
    hunterKill,
    minionNoWerewolfWin,
  });

  const playerOutcomes: Record<string, boolean> = {};
  for (const id of playerIds) {
    playerOutcomes[id] = effectiveTeams[id] === winningTeam;
  }

  return {
    winningTeam,
    eliminatedIds,
    ...(hunterKill ? { hunterKill } : {}),
    voteCounts,
    votes: { ...round.votes },
    initialRoles: { ...round.initialRoles },
    finalRoles: { ...round.currentRoles },
    doppelgangerCopiedRoles: { ...round.doppelgangerCopied },
    playerOutcomes,
    reason,
    overnightLog: round.overnightLog.map(cloneOvernightEvent),
    centreCards: [...round.centreCards] as [RoleId, RoleId, RoleId],
  };
}
