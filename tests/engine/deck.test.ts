import { describe, expect, it } from 'vitest';
import { MAX_PLAYERS, MIN_PLAYERS, ROLE_META } from '../../shared/roles';
import type { RoleId } from '../../shared/types';
import { dealRound, getDefaultDeck, validateDeck } from '../../shared/engine/deck';

describe('getDefaultDeck', () => {
  it('generates valid decks for every player count from 3 to 15', () => {
    for (let count = MIN_PLAYERS; count <= MAX_PLAYERS; count += 1) {
      const deck = getDefaultDeck(count);
      expect(deck).toHaveLength(count + 3);
      expect(validateDeck(count, deck)).toEqual({ ok: true });

      const counts: Partial<Record<RoleId, number>> = {};
      for (const role of deck) {
        counts[role] = (counts[role] ?? 0) + 1;
      }

      // 2 Werewolves for 3-10 players, 3 Werewolves for 11-15 players
      expect(counts.werewolf).toBe(count <= 10 ? 2 : 3);

      for (const [role, roleCount] of Object.entries(counts) as Array<[RoleId, number]>) {
        expect(roleCount).toBeLessThanOrEqual(ROLE_META[role].maxCount);
      }
    }
  });

  it('returns a fresh array on each call and rejects out-of-range counts', () => {
    const first = getDefaultDeck(4);
    first.push('villager');
    expect(getDefaultDeck(4)).toHaveLength(7);

    expect(() => getDefaultDeck(2)).toThrow();
    expect(() => getDefaultDeck(16)).toThrow();
    expect(() => getDefaultDeck(4.5)).toThrow();
  });
});

describe('validateDeck', () => {
  const nineCards: RoleId[] = [
    'werewolf',
    'werewolf',
    'minion',
    'seer',
    'robber',
    'troublemaker',
    'drunk',
    'insomniac',
    'villager',
  ];

  it('validates deck size equal to players + 3 with exact diff', () => {
    expect(validateDeck(6, nineCards)).toEqual({ ok: true });
    expect(validateDeck(6, nineCards.slice(0, 7))).toEqual({ ok: false, diff: -2 });
    expect(validateDeck(6, [...nineCards, 'tanner'])).toEqual({ ok: false, diff: 1 });
  });

  it('rejects decks that violate per-role caps or player bounds', () => {
    const fourWolves: RoleId[] = [
      'werewolf',
      'werewolf',
      'werewolf',
      'werewolf',
      'seer',
      'robber',
    ];
    expect(validateDeck(3, fourWolves)).toEqual({ ok: false, diff: 0 });

    const twoSeers: RoleId[] = [
      'werewolf',
      'werewolf',
      'seer',
      'seer',
      'robber',
      'troublemaker',
    ];
    expect(validateDeck(3, twoSeers)).toEqual({ ok: false, diff: 0 });

    const threeMasons: RoleId[] = [
      'werewolf',
      'werewolf',
      'mason',
      'mason',
      'mason',
      'seer',
    ];
    expect(validateDeck(3, threeMasons)).toEqual({ ok: false, diff: 0 });

    expect(validateDeck(2, ['werewolf', 'werewolf', 'seer', 'robber', 'villager'])).toEqual({
      ok: false,
      diff: 0,
    });
  });

  it('rejects unknown role IDs even if length matches', () => {
    const invalid = ['werewolf', 'werewolf', 'seer', 'robber', 'troublemaker', 'bogus'] as RoleId[];
    expect(validateDeck(3, invalid)).toEqual({ ok: false, diff: 0 });
  });
});

describe('dealRound', () => {
  it('deals 1 card per player and 3 centre cards without mutating inputs', () => {
    const playerIds = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
    const deck = getDefaultDeck(6);
    const deckSnapshot = [...deck];
    const playersSnapshot = [...playerIds];

    const round = dealRound(playerIds, deck, () => 0.42);

    expect(playerIds).toEqual(playersSnapshot);
    expect(deck).toEqual(deckSnapshot);

    expect(Object.keys(round.initialRoles)).toHaveLength(6);
    expect(Object.keys(round.currentRoles)).toHaveLength(6);
    expect(round.currentRoles).toEqual(round.initialRoles);
    expect(round.currentRoles).not.toBe(round.initialRoles);
    expect(round.centreCards).toHaveLength(3);

    const dealtCards = [...Object.values(round.initialRoles), ...round.centreCards].sort();
    expect(dealtCards).toEqual([...deck].sort());
  });

  it('is deterministic when given a deterministic rng', () => {
    const players = ['a', 'b', 'c', 'd'];
    const deck = getDefaultDeck(4);
    const makeRng = () => {
      let seed = 1337;
      return () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
    };

    const r1 = dealRound(players, deck, makeRng());
    const r2 = dealRound(players, deck, makeRng());

    expect(r1.initialRoles).toEqual(r2.initialRoles);
    expect(r1.centreCards).toEqual(r2.centreCards);
  });

  it('rejects duplicate player IDs or invalid deck', () => {
    expect(() => dealRound(['p1', 'p1', 'p2'], getDefaultDeck(3))).toThrow();
    expect(() => dealRound(['p1', 'p2', 'p3'], ['werewolf', 'seer'])).toThrow();
  });
});
