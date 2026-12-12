import { describe, expect, it } from 'vitest';
import { dealRound } from '../../shared/engine/deck';
import {
  advanceNightStep,
  applyNightAction,
  getCurrentNightStep,
  isNightComplete,
} from '../../shared/engine/night';
import { castVote, resolveEffectiveRole, resolveResults } from '../../shared/engine/voting';
import type { RoleId, RoundState } from '../../shared/types';

function makeRound(
  currentRoles: Record<string, RoleId>,
  centreCards: [RoleId, RoleId, RoleId] = ['villager', 'villager', 'villager'],
  overrides: Partial<RoundState> = {},
): RoundState {
  const playerIds = Object.keys(currentRoles);
  const initialRoles = overrides.initialRoles ?? { ...currentRoles };
  const deck: RoleId[] = [...Object.values(initialRoles), ...centreCards];
  const base = dealRound(playerIds, deck, () => 0);

  return {
    ...base,
    deck,
    initialRoles: { ...initialRoles },
    currentRoles: { ...currentRoles },
    centreCards: [...centreCards] as [RoleId, RoleId, RoleId],
    votes: {},
    eliminatedIds: [],
    results: null,
    ...overrides,
  };
}

function advanceToRole(round: RoundState, role: RoleId): RoundState {
  let state = round;
  while (!isNightComplete(state)) {
    if (getCurrentNightStep(state)?.role === role) {
      return state;
    }
    state = advanceNightStep(state);
  }
  throw new Error(`Role ${role} not in night schedule`);
}

function castVotes(round: RoundState, ballot: Record<string, string>): RoundState {
  let state = round;
  for (const [voterId, targetId] of Object.entries(ballot)) {
    state = castVote(state, voterId, targetId);
  }
  return state;
}

describe('castVote', () => {
  it('records valid votes purely without mutating the input round', () => {
    const round = makeRound({ p1: 'villager', p2: 'werewolf', p3: 'seer' });
    const snapshot = JSON.stringify(round);

    const afterFirst = castVote(round, 'p1', 'p2');
    expect(afterFirst.votes).toEqual({ p1: 'p2' });
    expect(JSON.stringify(round)).toBe(snapshot);

    const afterSecond = castVote(afterFirst, 'p2', 'p3');
    expect(afterSecond.votes).toEqual({ p1: 'p2', p2: 'p3' });
    expect(afterFirst.votes).toEqual({ p1: 'p2' });
  });

  it('rejects self-votes and unknown player IDs', () => {
    const round = makeRound({ p1: 'villager', p2: 'werewolf', p3: 'seer' });

    expect(() => castVote(round, 'p1', 'p1')).toThrow();
    expect(() => castVote(round, 'ghost', 'p1')).toThrow();
    expect(() => castVote(round, 'p1', 'ghost')).toThrow();
    expect(() => castVote(round, 'p1', '__proto__')).toThrow();
  });

  it('is idempotent when a player has already voted (votes are final)', () => {
    const round = makeRound({ p1: 'villager', p2: 'werewolf', p3: 'seer' });
    const voted = castVote(round, 'p1', 'p2');

    const repeatedSame = castVote(voted, 'p1', 'p2');
    expect(repeatedSame.votes).toEqual({ p1: 'p2' });

    const attemptedChange = castVote(voted, 'p1', 'p3');
    expect(attemptedChange.votes).toEqual({ p1: 'p2' });
  });
});

describe('resolveResults — ONUW Victory Matrix & Edge Cases', () => {
  it('Scenario 1: Standard Village win when Werewolf is eliminated (Minion loses, Village wins)', () => {
    const round = makeRound({
      w1: 'werewolf',
      m1: 'minion',
      v1: 'villager',
      v2: 'seer',
      v3: 'robber',
    });
    const voted = castVotes(round, {
      v1: 'w1',
      v2: 'w1',
      v3: 'w1',
      m1: 'v1',
      w1: 'v1',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('village');
    expect(results.eliminatedIds).toEqual(['w1']);
    expect(results.reason).toBe('werewolf_eliminated');
    expect(results.voteCounts).toEqual({
      w1: 3,
      m1: 0,
      v1: 2,
      v2: 0,
      v3: 0,
    });
    expect(results.playerOutcomes).toEqual({
      w1: false,
      m1: false,
      v1: true,
      v2: true,
      v3: true,
    });
    expect(results.hunterKill).toBeUndefined();
  });

  it('Scenario 2: Standard Werewolf win when Villager is eliminated (Werewolves & Minion win)', () => {
    const round = makeRound({
      w1: 'werewolf',
      m1: 'minion',
      v1: 'villager',
      v2: 'seer',
      v3: 'robber',
    });
    const voted = castVotes(round, {
      w1: 'v1',
      m1: 'v1',
      v2: 'v1',
      v1: 'w1',
      v3: 'm1',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('werewolf');
    expect(results.eliminatedIds).toEqual(['v1']);
    expect(results.reason).toBe('villager_eliminated');
    expect(results.playerOutcomes).toEqual({
      w1: true,
      m1: true,
      v1: false,
      v2: false,
      v3: false,
    });
  });

  it('lets Minion win alongside surviving Werewolf even if Minion is eliminated', () => {
    const round = makeRound({
      w1: 'werewolf',
      m1: 'minion',
      v1: 'villager',
      v2: 'seer',
    });
    const voted = castVotes(round, {
      v1: 'm1',
      v2: 'm1',
      w1: 'm1',
      m1: 'v1',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('werewolf');
    expect(results.eliminatedIds).toEqual(['m1']);
    expect(results.playerOutcomes).toEqual({
      w1: true,
      m1: true,
      v1: false,
      v2: false,
    });
  });

  it('Scenario 3: Tanner win when Tanner is eliminated (ONLY Tanner wins; Village & Werewolves lose)', () => {
    const round = makeRound({
      t1: 'tanner',
      w1: 'werewolf',
      m1: 'minion',
      v1: 'villager',
      v2: 'seer',
      v3: 'robber',
    });
    const voted = castVotes(round, {
      w1: 't1',
      m1: 't1',
      v1: 't1',
      v2: 't1',
      v3: 't1',
      t1: 'w1',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('tanner');
    expect(results.eliminatedIds).toEqual(['t1']);
    expect(results.reason).toBe('tanner_eliminated');
    expect(results.playerOutcomes).toEqual({
      t1: true,
      w1: false,
      m1: false,
      v1: false,
      v2: false,
      v3: false,
    });
  });

  it('gives Tanner sole victory if both Tanner and Werewolf die in a tie', () => {
    const round = makeRound({
      t1: 'tanner',
      w1: 'werewolf',
      v1: 'villager',
      v2: 'seer',
      v3: 'robber',
    });
    const tied = castVotes(round, {
      v1: 't1',
      v2: 't1',
      t1: 'w1',
      v3: 'w1',
      w1: 'v1',
    });

    const results = resolveResults(tied);
    expect(results.winningTeam).toBe('tanner');
    expect(results.eliminatedIds).toEqual(['t1', 'w1']);
    expect(results.reason).toBe('tanner_eliminated');
    expect(results.playerOutcomes).toEqual({
      t1: true,
      w1: false,
      v1: false,
      v2: false,
      v3: false,
    });
  });

  it('Scenario 4a: No elimination (1 vote each) with >=1 Werewolf in play -> Werewolf wins', () => {
    const round = makeRound({
      w1: 'werewolf',
      v1: 'villager',
      v2: 'seer',
      v3: 'robber',
    });
    const voted = castVotes(round, {
      w1: 'v1',
      v1: 'v2',
      v2: 'v3',
      v3: 'w1',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('werewolf');
    expect(results.eliminatedIds).toEqual([]);
    expect(results.reason).toBe('no_elimination_werewolf_win');
    expect(results.voteCounts).toEqual({ w1: 1, v1: 1, v2: 1, v3: 1 });
    expect(results.playerOutcomes).toEqual({
      w1: true,
      v1: false,
      v2: false,
      v3: false,
    });
  });

  it('Scenario 4b: No elimination (1 vote each) with 0 Werewolves in play -> Village wins and Minion loses', () => {
    const round = makeRound(
      {
        m1: 'minion',
        v1: 'villager',
        v2: 'seer',
        v3: 'robber',
      },
      ['werewolf', 'werewolf', 'villager'],
    );
    const voted = castVotes(round, {
      m1: 'v1',
      v1: 'v2',
      v2: 'v3',
      v3: 'm1',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('village');
    expect(results.eliminatedIds).toEqual([]);
    expect(results.reason).toBe('no_elimination_village_win');
    expect(results.playerOutcomes).toEqual({
      m1: false,
      v1: true,
      v2: true,
      v3: true,
    });
  });

  it('Scenario 5a: Minion with 0 Werewolves in play + Villager eliminated + Minion survives -> Minion wins', () => {
    const round = makeRound(
      {
        m1: 'minion',
        v1: 'villager',
        v2: 'seer',
        v3: 'robber',
      },
      ['werewolf', 'werewolf', 'villager'],
    );
    const voted = castVotes(round, {
      m1: 'v1',
      v2: 'v1',
      v3: 'v1',
      v1: 'm1',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('werewolf');
    expect(results.eliminatedIds).toEqual(['v1']);
    expect(results.reason).toBe('minion_no_werewolf_win');
    expect(results.playerOutcomes).toEqual({
      m1: true,
      v1: false,
      v2: false,
      v3: false,
    });
  });

  it('Scenario 5b: Minion with 0 Werewolves in play eliminated alone -> Village wins and Minion loses', () => {
    const round = makeRound(
      {
        m1: 'minion',
        v1: 'villager',
        v2: 'seer',
        v3: 'robber',
      },
      ['werewolf', 'werewolf', 'villager'],
    );
    const voted = castVotes(round, {
      v1: 'm1',
      v2: 'm1',
      v3: 'm1',
      m1: 'v1',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('village');
    expect(results.eliminatedIds).toEqual(['m1']);
    expect(results.playerOutcomes).toEqual({
      m1: false,
      v1: true,
      v2: true,
      v3: true,
    });
  });

  it('Scenario 5c: 0 Werewolves and 0 Minions in play + Villager eliminated -> Village loses', () => {
    const round = makeRound(
      {
        v1: 'villager',
        v2: 'seer',
        v3: 'robber',
        v4: 'mason',
      },
      ['werewolf', 'werewolf', 'mason'],
    );
    const voted = castVotes(round, {
      v2: 'v1',
      v3: 'v1',
      v4: 'v1',
      v1: 'v2',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('werewolf');
    expect(results.eliminatedIds).toEqual(['v1']);
    expect(results.reason).toBe('villager_eliminated');
    expect(results.playerOutcomes).toEqual({
      v1: false,
      v2: false,
      v3: false,
      v4: false,
    });
  });

  it('Scenario 6a: Hunter eliminated alone shoots Werewolf -> both eliminated, Village wins', () => {
    const round = makeRound({
      h1: 'hunter',
      w1: 'werewolf',
      v1: 'villager',
      v2: 'seer',
    });
    const voted = castVotes(round, {
      w1: 'h1',
      v1: 'h1',
      v2: 'h1',
      h1: 'w1',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('village');
    expect(results.eliminatedIds).toEqual(['h1', 'w1']);
    expect(results.hunterKill).toEqual({
      hunterId: 'h1',
      targetId: 'w1',
      targetRole: 'werewolf',
    });
    expect(results.reason).toBe('hunter_chain');
    expect(results.playerOutcomes).toEqual({
      h1: true,
      w1: false,
      v1: true,
      v2: true,
    });
  });

  it('Scenario 6b: Hunter eliminated in a 2-way tie shoots Werewolf -> all 3 eliminated, Village wins', () => {
    const round = makeRound({
      h1: 'hunter',
      v1: 'villager',
      w1: 'werewolf',
      v2: 'seer',
      v3: 'robber',
      v4: 'mason',
    });
    const voted = castVotes(round, {
      w1: 'h1',
      v2: 'h1',
      v3: 'v1',
      v4: 'v1',
      v1: 'v2',
      h1: 'w1',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('village');
    expect(results.eliminatedIds).toEqual(['h1', 'v1', 'w1']);
    expect(results.hunterKill).toEqual({
      hunterId: 'h1',
      targetId: 'w1',
      targetRole: 'werewolf',
    });
    expect(results.reason).toBe('hunter_chain');
  });

  it('Scenario 6c: Hunter shoots Tanner -> Tanner wins alone', () => {
    const round = makeRound({
      h1: 'hunter',
      t1: 'tanner',
      w1: 'werewolf',
      v1: 'villager',
    });
    const voted = castVotes(round, {
      t1: 'h1',
      w1: 'h1',
      v1: 'h1',
      h1: 't1',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('tanner');
    expect(results.eliminatedIds).toEqual(['h1', 't1']);
    expect(results.hunterKill).toEqual({
      hunterId: 'h1',
      targetId: 't1',
      targetRole: 'tanner',
    });
    expect(results.reason).toBe('hunter_chain');
    expect(results.playerOutcomes).toEqual({
      h1: false,
      t1: true,
      w1: false,
      v1: false,
    });
  });

  it('Scenario 7: Multi-way tie (>=2 votes each) eliminates all tied top players simultaneously', () => {
    const round = makeRound({
      v1: 'villager',
      v2: 'seer',
      w1: 'werewolf',
      w2: 'werewolf',
      v3: 'robber',
      v4: 'mason',
    });
    const voted = castVotes(round, {
      w1: 'v1',
      w2: 'v1',
      v1: 'v2',
      v3: 'v2',
      v2: 'w1',
      v4: 'w1',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('village');
    expect(results.eliminatedIds).toEqual(['v1', 'v2', 'w1']);
    expect(results.reason).toBe('tied_elimination');
    expect(results.voteCounts).toEqual({
      v1: 2,
      v2: 2,
      w1: 2,
      w2: 0,
      v3: 0,
      v4: 0,
    });
    expect(results.playerOutcomes).toEqual({
      v1: true,
      v2: true,
      w1: false,
      w2: false,
      v3: true,
      v4: true,
    });
  });

  it('Scenario 7b: Multi-way tie of Villagers with Werewolf surviving -> Werewolf wins with tied_elimination', () => {
    const round = makeRound({
      v1: 'villager',
      v2: 'seer',
      v3: 'robber',
      w1: 'werewolf',
      m1: 'minion',
    });
    const voted = castVotes(round, {
      w1: 'v1',
      m1: 'v1',
      v1: 'v2',
      v3: 'v2',
      v2: 'w1',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('werewolf');
    expect(results.eliminatedIds).toEqual(['v1', 'v2']);
    expect(results.reason).toBe('tied_elimination');
    expect(results.playerOutcomes).toEqual({
      v1: false,
      v2: false,
      v3: false,
      w1: true,
      m1: true,
    });
  });

  it('does not duplicate eliminatedId or set hunterKill if tied Hunter shot an already-tied player', () => {
    const round = makeRound({
      h1: 'hunter',
      v1: 'villager',
      w1: 'werewolf',
      v2: 'seer',
      v3: 'robber',
    });
    const voted = castVotes(round, {
      w1: 'h1',
      v2: 'h1',
      h1: 'v1',
      v3: 'v1',
      v1: 'w1',
    });

    const results = resolveResults(voted);
    expect(results.eliminatedIds).toEqual(['h1', 'v1']);
    expect(results.hunterKill).toBeUndefined();
    expect(results.reason).toBe('tied_elimination');
    expect(results.winningTeam).toBe('werewolf');
  });
});

describe('resolveResults — Personal Outcomes After Swaps & Doppelganger', () => {
  it('evaluates personal outcome using final role after Robber & Troublemaker swaps', () => {
    // Run actual Night phase: p1 (Robber) steals p2 (Werewolf)
    const round = makeRound(
      { p1: 'robber', p2: 'werewolf', p3: 'villager', p4: 'seer' },
      ['villager', 'mason', 'tanner'],
    );
    const robberStep = advanceToRole(round, 'robber');
    expect(getCurrentNightStep(robberStep)?.role).toBe('robber');
    const afterRob = applyNightAction(robberStep, 'p1', {
      type: 'robber_swap',
      targetPlayerId: 'p2',
    });
    expect(afterRob.currentRoles.p1).toBe('werewolf');
    expect(afterRob.currentRoles.p2).toBe('robber');

    // Vote out p3 (Villager): p1 (now Werewolf) wins, p2 (now Robber) loses!
    const voted = castVotes(afterRob, {
      p1: 'p3',
      p2: 'p3',
      p4: 'p3',
      p3: 'p2',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('werewolf');
    expect(results.initialRoles).toEqual({
      p1: 'robber',
      p2: 'werewolf',
      p3: 'villager',
      p4: 'seer',
    });
    expect(results.finalRoles).toEqual({
      p1: 'werewolf',
      p2: 'robber',
      p3: 'villager',
      p4: 'seer',
    });
    expect(results.playerOutcomes).toEqual({
      p1: true,
      p2: false,
      p3: false,
      p4: false,
    });
    expect(results.overnightLog).toHaveLength(1);
    expect(results.centreCards).toEqual(['villager', 'mason', 'tanner']);
  });

  it('treats Doppelganger-Werewolf as Werewolf in play and resolves win/loss accordingly', () => {
    const round = makeRound(
      { dg: 'doppelganger', w1: 'werewolf', v1: 'villager', v2: 'seer' },
      ['villager', 'mason', 'robber'],
    );
    const copied = applyNightAction(round, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 'w1',
    });
    expect(resolveEffectiveRole(copied, copied.currentRoles.dg, 'dg')).toBe('werewolf');

    // Suppose w1 is swapped away? No, test eliminating dg (Doppelganger-Werewolf) -> Village wins!
    const votedDgOut = castVotes(copied, {
      w1: 'dg',
      v1: 'dg',
      v2: 'dg',
      dg: 'v1',
    });
    const resultsVillageWin = resolveResults(votedDgOut);
    expect(resultsVillageWin.winningTeam).toBe('village');
    expect(resultsVillageWin.eliminatedIds).toEqual(['dg']);
    expect(resultsVillageWin.doppelgangerCopiedRoles).toEqual({ dg: 'werewolf' });
    expect(resultsVillageWin.playerOutcomes).toEqual({
      dg: false,
      w1: false,
      v1: true,
      v2: true,
    });

    // And if v1 is eliminated instead -> both dg and w1 win!
    const votedV1Out = castVotes(copied, {
      dg: 'v1',
      w1: 'v1',
      v2: 'v1',
      v1: 'w1',
    });
    const resultsWolfWin = resolveResults(votedV1Out);
    expect(resultsWolfWin.winningTeam).toBe('werewolf');
    expect(resultsWolfWin.playerOutcomes).toEqual({
      dg: true,
      w1: true,
      v1: false,
      v2: false,
    });
  });

  it('handles Doppelganger-Tanner winning when eliminated and Doppelganger-Hunter chaining', () => {
    // Doppelganger-Tanner eliminated
    const tannerRound = makeRound(
      { dg: 'doppelganger', t1: 'tanner', w1: 'werewolf', v1: 'villager' },
      ['villager', 'mason', 'seer'],
    );
    const copiedTanner = applyNightAction(tannerRound, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 't1',
    });
    const tannerVoted = castVotes(copiedTanner, {
      t1: 'dg',
      w1: 'dg',
      v1: 'dg',
      dg: 'w1',
    });
    const tannerResults = resolveResults(tannerVoted);
    expect(tannerResults.winningTeam).toBe('tanner');
    expect(tannerResults.playerOutcomes).toEqual({
      dg: true,
      t1: true,
      w1: false,
      v1: false,
    });

    // Hunter -> Doppelganger-Hunter -> Werewolf chain kill!
    const chainRound = makeRound(
      { dg: 'doppelganger', h1: 'hunter', w1: 'werewolf', v1: 'villager' },
      ['villager', 'mason', 'seer'],
    );
    const copiedHunter = applyNightAction(chainRound, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 'h1',
    });
    const chainVoted = castVotes(copiedHunter, {
      w1: 'h1',
      v1: 'h1',
      dg: 'w1',
      h1: 'dg',
    });
    const chainResults = resolveResults(chainVoted);
    expect(chainResults.eliminatedIds).toEqual(['h1', 'dg', 'w1']);
    expect(chainResults.winningTeam).toBe('village');
    expect(chainResults.reason).toBe('hunter_chain');
    expect(chainResults.playerOutcomes).toEqual({
      dg: true,
      h1: true,
      w1: false,
      v1: true,
    });
  });

  it('resolves copied role after Robber swaps with Doppelganger', () => {
    // dg starts Doppelganger, copies Werewolf; later Robber swaps with dg so Robber holds 'doppelganger'!
    const round = makeRound(
      { dg: 'doppelganger', r1: 'robber', w1: 'werewolf', v1: 'villager' },
      ['villager', 'mason', 'seer'],
    );
    const copied = applyNightAction(round, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 'w1',
    });
    const robberStep = advanceToRole(copied, 'robber');
    expect(getCurrentNightStep(robberStep)?.role).toBe('robber');
    const swapped = applyNightAction(robberStep, 'r1', {
      type: 'robber_swap',
      targetPlayerId: 'dg',
    });
    expect(swapped.currentRoles.r1).toBe('doppelganger');
    expect(swapped.currentRoles.dg).toBe('robber');
    expect(resolveEffectiveRole(swapped, swapped.currentRoles.r1, 'r1')).toBe('werewolf');
    expect(resolveEffectiveRole(swapped, swapped.currentRoles.dg, 'dg')).toBe('robber');

    // Vote out r1 (now holding Doppelganger-Werewolf) -> Village (including original dg!) wins!
    const voted = castVotes(swapped, {
      dg: 'r1',
      v1: 'r1',
      w1: 'r1',
      r1: 'v1',
    });
    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('village');
    expect(results.eliminatedIds).toEqual(['r1']);
    expect(results.playerOutcomes).toEqual({
      dg: true,
      r1: false,
      w1: false,
      v1: true,
    });
  });

  it('counts Drunk swapping into a Werewolf from centre as a Werewolf in play', () => {
    const round = makeRound(
      { dr: 'drunk', v1: 'villager', v2: 'seer', v3: 'robber' },
      ['werewolf', 'mason', 'tanner'],
    );
    // Advance to drunk step
    const step = advanceToRole(round, 'drunk');
    const afterDrunk = applyNightAction(step, 'dr', { type: 'drunk_swap', centreIndex: 0 });
    expect(afterDrunk.currentRoles.dr).toBe('werewolf');

    // No one eliminated (1 vote each): because dr is now Werewolf, Werewolf team wins!
    const voted = castVotes(afterDrunk, {
      dr: 'v1',
      v1: 'v2',
      v2: 'v3',
      v3: 'dr',
    });
    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('werewolf');
    expect(results.playerOutcomes).toEqual({
      dr: true,
      v1: false,
      v2: false,
      v3: false,
    });
  });

  it('does not mutate input round and includes cloned recap fields', () => {
    const round = makeRound(
      { w1: 'werewolf', v1: 'villager', v2: 'seer' },
      ['robber', 'drunk', 'mason'],
    );
    const voted = castVotes(round, {
      v1: 'w1',
      v2: 'w1',
      w1: 'v1',
    });
    const snapshot = JSON.stringify(voted);

    const results = resolveResults(voted);
    expect(JSON.stringify(voted)).toBe(snapshot);

    results.eliminatedIds.push('fake');
    results.centreCards[0] = 'tanner';
    results.votes.v1 = 'v2';
    results.finalRoles.w1 = 'villager';

    expect(voted.centreCards).toEqual(['robber', 'drunk', 'mason']);
    expect(voted.votes.v1).toBe('w1');
    expect(voted.currentRoles.w1).toBe('werewolf');
  });

  it('resolves Hunter shooting Doppelganger-Werewolf using effective role and awards Village win', () => {
    const round = makeRound(
      { dg: 'doppelganger', h1: 'hunter', w1: 'werewolf', v1: 'villager' },
      ['villager', 'mason', 'seer'],
    );
    const copied = applyNightAction(round, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 'w1',
    });
    const voted = castVotes(copied, {
      dg: 'h1',
      w1: 'h1',
      v1: 'h1',
      h1: 'dg',
    });

    const results = resolveResults(voted);
    expect(results.eliminatedIds).toEqual(['h1', 'dg']);
    expect(results.hunterKill).toEqual({
      hunterId: 'h1',
      targetId: 'dg',
      targetRole: 'werewolf',
    });
    expect(results.winningTeam).toBe('village');
    expect(results.reason).toBe('hunter_chain');
  });

  it('lets Doppelganger-Minion win with 0 Werewolves in play when a Villager is eliminated', () => {
    const round = makeRound(
      { dg: 'doppelganger', m1: 'minion', v1: 'villager', v2: 'seer' },
      ['werewolf', 'werewolf', 'mason'],
    );
    const copied = applyNightAction(round, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 'm1',
    });
    const voted = castVotes(copied, {
      dg: 'v1',
      m1: 'v1',
      v2: 'v1',
      v1: 'm1',
    });

    const results = resolveResults(voted);
    expect(results.winningTeam).toBe('werewolf');
    expect(results.reason).toBe('minion_no_werewolf_win');
    expect(results.playerOutcomes).toEqual({
      dg: true,
      m1: true,
      v1: false,
      v2: false,
    });
  });

  it('handles zero votes submitted gracefully as no elimination', () => {
    const round = makeRound(
      { v1: 'villager', v2: 'seer', v3: 'robber' },
      ['werewolf', 'werewolf', 'mason'],
    );

    const results = resolveResults(round);
    expect(results.eliminatedIds).toEqual([]);
    expect(results.voteCounts).toEqual({ v1: 0, v2: 0, v3: 0 });
    expect(results.winningTeam).toBe('village');
    expect(results.reason).toBe('no_elimination_village_win');
  });
});
