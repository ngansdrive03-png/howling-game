import { describe, expect, it } from 'vitest';
import type { RoleId, RoundState } from '../../shared/types';
import { dealRound } from '../../shared/engine/deck';
import {
  advanceNightStep,
  applyNightAction,
  autoResolveStepTimeout,
  buildNightSchedule,
  getCurrentNightStep,
  hideNightScreen,
  isNightComplete,
  isPlayerActiveInNightStep,
} from '../../shared/engine/night';

function makeRound(
  initialRoles: Record<string, RoleId>,
  centreCards: [RoleId, RoleId, RoleId],
): RoundState {
  const playerIds = Object.keys(initialRoles);
  const deck: RoleId[] = [...Object.values(initialRoles), ...centreCards];
  const base = dealRound(playerIds, deck, () => 0);
  const nightSchedule = buildNightSchedule(deck);
  return {
    ...base,
    deck,
    initialRoles: { ...initialRoles },
    currentRoles: { ...initialRoles },
    centreCards: [...centreCards] as [RoleId, RoleId, RoleId],
    nightSchedule,
    nightStepIndex: 0,
    nightActionsDone: {},
    nightHidden: {},
    nightKnowledge: {},
    doppelgangerCopied: {},
    doppelgangerSubActionPending: {},
    overnightLog: [],
  };
}

function advanceToRole(round: RoundState, role: RoleId): RoundState {
  let state = round;
  while (!isNightComplete(state)) {
    const step = getCurrentNightStep(state);
    if (step?.role === role) return state;
    state = advanceNightStep(state);
  }
  throw new Error(`Role ${role} not in night schedule`);
}

describe('buildNightSchedule', () => {
  it('omits passive roles, deduplicates active roles, and orders dynamically 1..total', () => {
    const deck: RoleId[] = [
      'villager',
      'troublemaker',
      'werewolf',
      'tanner',
      'werewolf',
      'hunter',
      'seer',
      'mason',
      'mason',
    ];
    expect(buildNightSchedule(deck)).toEqual([
      { role: 'werewolf', order: 1 },
      { role: 'mason', order: 2 },
      { role: 'seer', order: 3 },
      { role: 'troublemaker', order: 4 },
    ]);
  });

  it('orders all 9 active roles in canonical ONUW sequence', () => {
    const allActive: RoleId[] = [
      'insomniac',
      'drunk',
      'troublemaker',
      'robber',
      'seer',
      'mason',
      'minion',
      'werewolf',
      'doppelganger',
      'villager',
    ];
    expect(buildNightSchedule(allActive)).toEqual([
      { role: 'doppelganger', order: 1 },
      { role: 'werewolf', order: 2 },
      { role: 'minion', order: 3 },
      { role: 'mason', order: 4 },
      { role: 'seer', order: 5 },
      { role: 'robber', order: 6 },
      { role: 'troublemaker', order: 7 },
      { role: 'drunk', order: 8 },
      { role: 'insomniac', order: 9 },
    ]);
  });

  it('returns empty schedule when only passive roles are in deck', () => {
    expect(buildNightSchedule(['villager', 'villager', 'villager', 'hunter', 'tanner', 'villager'])).toEqual([]);
  });
});

describe('Werewolf & Lone Werewolf', () => {
  it('lets paired Werewolves see each other and rejects peeking centre', () => {
    const round = makeRound(
      { w1: 'werewolf', w2: 'werewolf', p3: 'seer', p4: 'villager' },
      ['robber', 'troublemaker', 'villager'],
    );
    const step = advanceToRole(round, 'werewolf');
    expect(isPlayerActiveInNightStep(step, 'w1')).toBe(true);
    expect(isPlayerActiveInNightStep(step, 'w2')).toBe(true);
    expect(isPlayerActiveInNightStep(step, 'p3')).toBe(false);

    expect(() => applyNightAction(step, 'w1', { type: 'werewolf_peek', centreIndex: 0 })).toThrow();
  });

  it('lets Lone Werewolf peek 1 centre card without changing role', () => {
    const round = makeRound(
      { w1: 'werewolf', p2: 'seer', p3: 'villager', p4: 'hunter' },
      ['werewolf', 'tanner', 'robber'],
    );
    const step = advanceToRole(round, 'werewolf');
    const afterPeek = applyNightAction(step, 'w1', { type: 'werewolf_peek', centreIndex: 1 });

    expect(afterPeek.currentRoles.w1).toBe('werewolf');
    expect(afterPeek.nightKnowledge.w1?.peekedCentre).toEqual([{ centreIndex: 1, role: 'tanner' }]);
    expect(afterPeek.nightActionsDone.w1).toBe(true);
    expect(afterPeek.overnightLog).toContainEqual({
      kind: 'werewolf_peek',
      actorId: 'w1',
      centreIndex: 1,
      seenRole: 'tanner',
    });
    // Input round not mutated
    expect(round.nightKnowledge.w1).toBeUndefined();
  });

  it('lets Lone Werewolf skip without logging a peek', () => {
    const round = makeRound(
      { w1: 'werewolf', p2: 'seer', p3: 'villager' },
      ['werewolf', 'tanner', 'robber'],
    );
    const step = advanceToRole(round, 'werewolf');
    const afterSkip = applyNightAction(step, 'w1', { type: 'skip' });
    expect(afterSkip.nightActionsDone.w1).toBe(true);
    expect(afterSkip.overnightLog).toHaveLength(0);
  });
});

describe('Minion & Mason', () => {
  it('activates Minion step and Mason step cleanly even when lone or 0 wolves', () => {
    const round = makeRound(
      { m1: 'minion', ma1: 'mason', p3: 'villager', p4: 'seer' },
      ['werewolf', 'werewolf', 'mason'],
    );
    const minionStep = advanceToRole(round, 'minion');
    expect(isPlayerActiveInNightStep(minionStep, 'm1')).toBe(true);
    expect(isPlayerActiveInNightStep(minionStep, 'ma1')).toBe(false);

    const masonStep = advanceToRole(round, 'mason');
    expect(isPlayerActiveInNightStep(masonStep, 'ma1')).toBe(true);
  });
});

describe('Seer', () => {
  it('peeks 1 other player or 2 centre cards and rejects invalid targets', () => {
    const round = makeRound(
      { s: 'seer', p2: 'werewolf', p3: 'tanner', p4: 'villager' },
      ['werewolf', 'robber', 'drunk'],
    );
    const step = advanceToRole(round, 'seer');

    const peekPlayer = applyNightAction(step, 's', { type: 'seer_player', targetPlayerId: 'p3' });
    expect(peekPlayer.nightKnowledge.s?.peekedPlayer).toEqual({ playerId: 'p3', role: 'tanner' });
    expect(peekPlayer.overnightLog).toContainEqual({
      kind: 'seer_player',
      actorId: 's',
      targetId: 'p3',
      seenRole: 'tanner',
    });

    const peekCentre = applyNightAction(step, 's', { type: 'seer_centre', centreIndices: [0, 2] });
    expect(peekCentre.nightKnowledge.s?.peekedCentre).toEqual([
      { centreIndex: 0, role: 'werewolf' },
      { centreIndex: 2, role: 'drunk' },
    ]);
    expect(peekCentre.overnightLog).toContainEqual({
      kind: 'seer_centre',
      actorId: 's',
      centreIndices: [0, 2],
      seenRoles: ['werewolf', 'drunk'],
    });

    expect(() => applyNightAction(step, 's', { type: 'seer_player', targetPlayerId: 's' })).toThrow();
    expect(() =>
      applyNightAction(step, 's', { type: 'seer_centre', centreIndices: [1, 1] }),
    ).toThrow();
    expect(() =>
      applyNightAction(step, 's', {
        type: 'seer_player',
        targetPlayerId: 'p2',
        centreIndices: [0, 1],
      } as unknown as Parameters<typeof applyNightAction>[2]),
    ).toThrow();
  });
});

describe('Robber', () => {
  it('swaps with 1 other player, sees new role, and does NOT wake for stolen role', () => {
    const round = makeRound(
      { r: 'robber', p2: 'troublemaker', p3: 'werewolf', p4: 'villager' },
      ['werewolf', 'seer', 'insomniac'],
    );
    const robberStep = advanceToRole(round, 'robber');
    const afterRob = applyNightAction(robberStep, 'r', {
      type: 'robber_swap',
      targetPlayerId: 'p2',
    });

    expect(afterRob.currentRoles.r).toBe('troublemaker');
    expect(afterRob.currentRoles.p2).toBe('robber');
    expect(afterRob.nightKnowledge.r?.robberResult).toEqual({
      targetId: 'p2',
      newRole: 'troublemaker',
    });
    expect(afterRob.overnightLog).toContainEqual({
      kind: 'robber_swap',
      actorId: 'r',
      targetId: 'p2',
      actorFromRole: 'robber',
      actorToRole: 'troublemaker',
      targetFromRole: 'troublemaker',
      targetToRole: 'robber',
    });

    const tmStep = advanceToRole(afterRob, 'troublemaker');
    expect(isPlayerActiveInNightStep(tmStep, 'r')).toBe(false);
    expect(isPlayerActiveInNightStep(tmStep, 'p2')).toBe(true);

    expect(() => applyNightAction(robberStep, 'r', { type: 'robber_swap', targetPlayerId: 'r' })).toThrow();
  });
});

describe('Troublemaker', () => {
  it('swaps 2 other players blindly and rejects self or duplicate targets', () => {
    const round = makeRound(
      { tm: 'troublemaker', p2: 'werewolf', p3: 'villager', p4: 'seer' },
      ['werewolf', 'robber', 'drunk'],
    );
    const tmStep = advanceToRole(round, 'troublemaker');
    const afterTm = applyNightAction(tmStep, 'tm', {
      type: 'troublemaker_swap',
      targetPlayerIds: ['p2', 'p3'],
    });

    expect(afterTm.currentRoles.p2).toBe('villager');
    expect(afterTm.currentRoles.p3).toBe('werewolf');
    expect(afterTm.nightKnowledge.tm?.troublemakerResult).toEqual({
      targetAId: 'p2',
      targetBId: 'p3',
    });
    // Blind swap: Troublemaker knowledge does not expose roles
    expect(JSON.stringify(afterTm.nightKnowledge.tm)).not.toContain('werewolf');
    expect(JSON.stringify(afterTm.nightKnowledge.tm)).not.toContain('villager');
    expect(afterTm.overnightLog).toContainEqual({
      kind: 'troublemaker_swap',
      actorId: 'tm',
      targetAId: 'p2',
      targetBId: 'p3',
      targetAFromRole: 'werewolf',
      targetAToRole: 'villager',
      targetBFromRole: 'villager',
      targetBToRole: 'werewolf',
    });

    expect(() =>
      applyNightAction(tmStep, 'tm', {
        type: 'troublemaker_swap',
        targetPlayerIds: ['tm', 'p2'],
      }),
    ).toThrow();
    expect(() =>
      applyNightAction(tmStep, 'tm', {
        type: 'troublemaker_swap',
        targetPlayerIds: ['p2', 'p2'],
      }),
    ).toThrow();
  });
});

describe('Drunk', () => {
  it('swaps own card with 1 centre card blindly and rejects skip', () => {
    const round = makeRound(
      { d: 'drunk', p2: 'werewolf', p3: 'villager' },
      ['werewolf', 'tanner', 'seer'],
    );
    const drunkStep = advanceToRole(round, 'drunk');

    expect(() => applyNightAction(drunkStep, 'd', { type: 'skip' })).toThrow();

    const afterDrunk = applyNightAction(drunkStep, 'd', {
      type: 'drunk_swap',
      centreIndex: 1,
    });
    expect(afterDrunk.currentRoles.d).toBe('tanner');
    expect(afterDrunk.centreCards[1]).toBe('drunk');
    expect(afterDrunk.nightKnowledge.d?.drunkResult).toEqual({ centreIndex: 1 });
    expect(JSON.stringify(afterDrunk.nightKnowledge.d)).not.toContain('tanner');
    expect(afterDrunk.overnightLog).toContainEqual({
      kind: 'drunk_swap',
      actorId: 'd',
      centreIndex: 1,
      actorFromRole: 'drunk',
      actorToRole: 'tanner',
    });
  });

  it('auto-swaps random centre card via autoResolveStepTimeout if timer expires', () => {
    const round = makeRound(
      { d: 'drunk', p2: 'werewolf', p3: 'villager' },
      ['werewolf', 'tanner', 'seer'],
    );
    const drunkStep = advanceToRole(round, 'drunk');
    const resolved = autoResolveStepTimeout(drunkStep, () => 0.99);

    expect(resolved.nightActionsDone.d).toBe(true);
    expect(resolved.currentRoles.d).toBe('seer');
    expect(resolved.centreCards[2]).toBe('drunk');
    expect(resolved.overnightLog).toContainEqual({
      kind: 'drunk_swap',
      actorId: 'd',
      centreIndex: 2,
      actorFromRole: 'drunk',
      actorToRole: 'seer',
    });
  });
});

describe('Insomniac', () => {
  it('reads final card at end of Night (unchanged vs changed)', () => {
    const round = makeRound(
      { tm: 'troublemaker', ins: 'insomniac', p3: 'werewolf', p4: 'villager' },
      ['werewolf', 'seer', 'robber'],
    );

    const insBefore = advanceToRole(round, 'insomniac');
    expect(insBefore.nightKnowledge.ins?.insomniacRole).toBe('insomniac');

    const tmStep = advanceToRole(round, 'troublemaker');
    const swapped = applyNightAction(tmStep, 'tm', {
      type: 'troublemaker_swap',
      targetPlayerIds: ['ins', 'p3'],
    });
    // Insomniac role not yet computed before Insomniac step
    expect(swapped.nightKnowledge.ins?.insomniacRole).toBeUndefined();

    const insAfter = advanceToRole(swapped, 'insomniac');
    expect(insAfter.nightKnowledge.ins?.insomniacRole).toBe('werewolf');
  });
});

describe('Doppelganger compound flows', () => {
  it('copies active role (seer/robber/troublemaker/drunk) and takes immediate sub-action', () => {
    const round = makeRound(
      { dg: 'doppelganger', p2: 'robber', p3: 'werewolf', p4: 'drunk' },
      ['werewolf', 'tanner', 'villager'],
    );

    const copied = applyNightAction(round, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 'p2',
    });
    expect(copied.doppelgangerCopied.dg).toBe('robber');
    expect(copied.doppelgangerSubActionPending.dg).toBe(true);
    expect(copied.nightActionsDone.dg).toBe(false);

    // Rejects wrong sub-action or self-copy
    expect(() => applyNightAction(round, 'dg', { type: 'doppelganger_copy', targetPlayerId: 'dg' })).toThrow();
    expect(() =>
      applyNightAction(copied, 'dg', { type: 'seer_player', targetPlayerId: 'p3' }),
    ).toThrow();

    const subDone = applyNightAction(copied, 'dg', {
      type: 'robber_swap',
      targetPlayerId: 'p3',
    });
    expect(subDone.doppelgangerSubActionPending.dg).toBe(false);
    expect(subDone.nightActionsDone.dg).toBe(true);
    expect(subDone.currentRoles.dg).toBe('werewolf');
    expect(subDone.currentRoles.p3).toBe('doppelganger');
    expect(subDone.nightKnowledge.dg?.robberResult).toEqual({
      targetId: 'p3',
      newRole: 'werewolf',
    });
    expect(subDone.overnightLog).toEqual([
      { kind: 'doppelganger_copy', actorId: 'dg', targetId: 'p2', copiedRole: 'robber' },
      {
        kind: 'robber_swap',
        actorId: 'dg',
        targetId: 'p3',
        actorFromRole: 'doppelganger',
        actorToRole: 'werewolf',
        targetFromRole: 'werewolf',
        targetToRole: 'doppelganger',
        viaDoppelganger: true,
      },
    ]);

    // Doppelganger-Robber does not wake again during Robber step
    const robberStep = advanceToRole(subDone, 'robber');
    expect(isPlayerActiveInNightStep(robberStep, 'dg')).toBe(false);
    expect(isPlayerActiveInNightStep(robberStep, 'p2')).toBe(true);
  });

  it('auto-resolves Doppelganger-Drunk mandatory swap on step timeout', () => {
    const round = makeRound(
      { dg: 'doppelganger', p2: 'drunk', p3: 'werewolf' },
      ['werewolf', 'hunter', 'seer'],
    );
    const copied = applyNightAction(round, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 'p2',
    });
    expect(copied.doppelgangerSubActionPending.dg).toBe(true);
    expect(() => applyNightAction(copied, 'dg', { type: 'skip' })).toThrow();

    const resolved = autoResolveStepTimeout(copied, () => 0.34);
    expect(resolved.doppelgangerSubActionPending.dg).toBe(false);
    expect(resolved.nightActionsDone.dg).toBe(true);
    expect(resolved.currentRoles.dg).toBe('hunter');
    expect(resolved.centreCards[1]).toBe('doppelganger');
    expect(resolved.overnightLog).toContainEqual({
      kind: 'drunk_swap',
      actorId: 'dg',
      centreIndex: 1,
      actorFromRole: 'doppelganger',
      actorToRole: 'hunter',
      viaDoppelganger: true,
    });
  });

  it('copies werewolf and wakes with Werewolves (disabling Lone Werewolf) and appears to Minion', () => {
    const round = makeRound(
      { dg: 'doppelganger', w1: 'werewolf', m1: 'minion', p4: 'villager' },
      ['werewolf', 'seer', 'robber'],
    );
    const copied = applyNightAction(round, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 'w1',
    });
    expect(copied.doppelgangerSubActionPending.dg).toBe(false);
    expect(copied.nightActionsDone.dg).toBe(true);

    const wolfStep = advanceToRole(copied, 'werewolf');
    expect(isPlayerActiveInNightStep(wolfStep, 'dg')).toBe(true);
    expect(isPlayerActiveInNightStep(wolfStep, 'w1')).toBe(true);
    expect(wolfStep.nightKnowledge.dg?.fellowWerewolves).toEqual(['w1']);
    expect(wolfStep.nightKnowledge.w1?.fellowWerewolves).toEqual(['dg']);
    // Not a lone werewolf anymore
    expect(() => applyNightAction(wolfStep, 'w1', { type: 'werewolf_peek', centreIndex: 0 })).toThrow();

    const minionStep = advanceToRole(wolfStep, 'minion');
    expect(minionStep.nightKnowledge.m1?.seenWerewolves?.sort()).toEqual(['dg', 'w1']);
  });

  it('copies minion and sees Werewolves immediately on copy', () => {
    const round = makeRound(
      { dg: 'doppelganger', m1: 'minion', w1: 'werewolf', p4: 'villager' },
      ['werewolf', 'seer', 'robber'],
    );
    const copied = applyNightAction(round, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 'm1',
    });
    expect(copied.doppelgangerSubActionPending.dg).toBe(false);
    expect(copied.nightActionsDone.dg).toBe(true);
    expect(copied.nightKnowledge.dg?.seenWerewolves).toEqual(['w1']);

    const minionStep = advanceToRole(copied, 'minion');
    expect(isPlayerActiveInNightStep(minionStep, 'dg')).toBe(false);
    expect(isPlayerActiveInNightStep(minionStep, 'm1')).toBe(true);
  });

  it('copies mason and insomniac and wakes on their steps', () => {
    const round = makeRound(
      { dg: 'doppelganger', ma1: 'mason', tm: 'troublemaker', p4: 'villager' },
      ['werewolf', 'werewolf', 'mason'],
    );
    const copiedMason = applyNightAction(round, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 'ma1',
    });
    const masonStep = advanceToRole(copiedMason, 'mason');
    expect(isPlayerActiveInNightStep(masonStep, 'dg')).toBe(true);
    expect(masonStep.nightKnowledge.dg?.fellowMasons).toEqual(['ma1']);
    expect(masonStep.nightKnowledge.ma1?.fellowMasons).toEqual(['dg']);

    const roundIns = makeRound(
      { dg: 'doppelganger', ins: 'insomniac', tm: 'troublemaker', p4: 'tanner' },
      ['werewolf', 'werewolf', 'villager'],
    );
    const copiedIns = applyNightAction(roundIns, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 'ins',
    });
    const tmStep = advanceToRole(copiedIns, 'troublemaker');
    const swapped = applyNightAction(tmStep, 'tm', {
      type: 'troublemaker_swap',
      targetPlayerIds: ['dg', 'p4'],
    });
    const insStep = advanceToRole(swapped, 'insomniac');
    expect(isPlayerActiveInNightStep(insStep, 'dg')).toBe(true);
    expect(insStep.nightKnowledge.dg?.insomniacRole).toBe('tanner');
    expect(insStep.nightKnowledge.ins?.insomniacRole).toBe('insomniac');
  });

  it('copies passive roles (villager, hunter, tanner) and ends turn passively', () => {
    const round = makeRound(
      { dg: 'doppelganger', p2: 'tanner', p3: 'werewolf' },
      ['werewolf', 'villager', 'hunter'],
    );
    const copied = applyNightAction(round, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 'p2',
    });
    expect(copied.doppelgangerCopied.dg).toBe('tanner');
    expect(copied.doppelgangerSubActionPending.dg).toBe(false);
    expect(copied.nightActionsDone.dg).toBe(true);
  });

  it('supports Doppelganger-Seer and Doppelganger-Troublemaker affecting later Seer step without mutating input', () => {
    const round = makeRound(
      { dg: 'doppelganger', tm: 'troublemaker', s: 'seer', w1: 'werewolf', v1: 'villager' },
      ['werewolf', 'drunk', 'robber'],
    );
    const snapshot = JSON.stringify(round);

    const copied = applyNightAction(round, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 'tm',
    });
    const swapped = applyNightAction(copied, 'dg', {
      type: 'troublemaker_swap',
      targetPlayerIds: ['w1', 'v1'],
    });
    expect(swapped.doppelgangerSubActionPending.dg).toBe(false);
    expect(swapped.nightActionsDone.dg).toBe(true);
    expect(swapped.currentRoles.w1).toBe('villager');
    expect(swapped.currentRoles.v1).toBe('werewolf');

    // Original round remained untouched
    expect(JSON.stringify(round)).toBe(snapshot);

    // Later Seer sees current card after Doppelganger-Troublemaker swap
    const seerStep = advanceToRole(swapped, 'seer');
    const seerPeek = applyNightAction(seerStep, 's', {
      type: 'seer_player',
      targetPlayerId: 'w1',
    });
    expect(seerPeek.nightKnowledge.s?.peekedPlayer).toEqual({
      playerId: 'w1',
      role: 'villager',
    });
  });

  it('auto-resolves unacted Doppelganger on timeout including chaining to Drunk', () => {
    const round = makeRound(
      { dg: 'doppelganger', p2: 'drunk', p3: 'werewolf' },
      ['werewolf', 'seer', 'hunter'],
    );
    // rng returns 0 -> picks first candidate 'p2' (drunk), then centre card index 0 (werewolf)
    const resolved = autoResolveStepTimeout(round, () => 0);
    expect(resolved.doppelgangerCopied.dg).toBe('drunk');
    expect(resolved.doppelgangerSubActionPending.dg).toBe(false);
    expect(resolved.nightActionsDone.dg).toBe(true);
    expect(resolved.currentRoles.dg).toBe('werewolf');
    expect(resolved.centreCards[0]).toBe('doppelganger');
    // Idempotent if called again
    expect(autoResolveStepTimeout(resolved, () => 0)).toEqual(resolved);
  });

  it('auto-skips unfinished Doppelganger-Seer sub-action on timeout and supports hideNightScreen purely', () => {
    const round = makeRound(
      { dg: 'doppelganger', p2: 'seer', p3: 'werewolf' },
      ['werewolf', 'tanner', 'villager'],
    );
    const copied = applyNightAction(round, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 'p2',
    });
    const timedOut = autoResolveStepTimeout(copied);
    expect(timedOut.doppelgangerSubActionPending.dg).toBe(false);
    expect(timedOut.nightActionsDone.dg).toBe(true);
    expect(timedOut.nightKnowledge.dg?.doppelgangerCopied?.subActionDone).toBe(true);

    const hidden = hideNightScreen(timedOut, 'dg');
    expect(hidden.nightHidden.dg).toBe(true);
    expect(timedOut.nightHidden.dg).toBeUndefined();
    expect(() => hideNightScreen(timedOut, 'missing')).toThrow();
  });
});
