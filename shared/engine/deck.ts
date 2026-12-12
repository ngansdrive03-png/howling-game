import { CENTRE_CARD_COUNT, MAX_PLAYERS, MIN_PLAYERS, ROLE_META } from '../roles';
import type { RoleId, RoundState } from '../types';
import { buildNightSchedule, populateStepKnowledge } from './night';

const DEFAULT_DECKS: Record<number, readonly RoleId[]> = {
  3: ['werewolf', 'werewolf', 'seer', 'robber', 'troublemaker', 'villager'],
  4: ['werewolf', 'werewolf', 'seer', 'robber', 'troublemaker', 'villager', 'villager'],
  5: ['werewolf', 'werewolf', 'seer', 'robber', 'troublemaker', 'drunk', 'insomniac', 'villager'],
  6: [
    'werewolf',
    'werewolf',
    'minion',
    'seer',
    'robber',
    'troublemaker',
    'drunk',
    'insomniac',
    'villager',
  ],
  7: [
    'werewolf',
    'werewolf',
    'minion',
    'mason',
    'mason',
    'seer',
    'robber',
    'troublemaker',
    'drunk',
    'insomniac',
  ],
  8: [
    'werewolf',
    'werewolf',
    'minion',
    'mason',
    'mason',
    'seer',
    'robber',
    'troublemaker',
    'drunk',
    'insomniac',
    'tanner',
  ],
  9: [
    'werewolf',
    'werewolf',
    'minion',
    'mason',
    'mason',
    'seer',
    'robber',
    'troublemaker',
    'drunk',
    'insomniac',
    'hunter',
    'tanner',
  ],
  10: [
    'werewolf',
    'werewolf',
    'minion',
    'mason',
    'mason',
    'seer',
    'robber',
    'troublemaker',
    'drunk',
    'insomniac',
    'hunter',
    'tanner',
    'doppelganger',
  ],
  11: [
    'werewolf',
    'werewolf',
    'werewolf',
    'minion',
    'mason',
    'mason',
    'seer',
    'robber',
    'troublemaker',
    'drunk',
    'insomniac',
    'hunter',
    'tanner',
    'doppelganger',
  ],
  12: [
    'werewolf',
    'werewolf',
    'werewolf',
    'minion',
    'mason',
    'mason',
    'seer',
    'robber',
    'troublemaker',
    'drunk',
    'insomniac',
    'hunter',
    'tanner',
    'doppelganger',
    'villager',
  ],
  13: [
    'werewolf',
    'werewolf',
    'werewolf',
    'minion',
    'mason',
    'mason',
    'seer',
    'robber',
    'troublemaker',
    'drunk',
    'insomniac',
    'hunter',
    'tanner',
    'doppelganger',
    'villager',
    'villager',
  ],
  14: [
    'werewolf',
    'werewolf',
    'werewolf',
    'minion',
    'mason',
    'mason',
    'seer',
    'robber',
    'troublemaker',
    'drunk',
    'insomniac',
    'hunter',
    'tanner',
    'doppelganger',
    'villager',
    'villager',
    'villager',
  ],
  15: [
    'werewolf',
    'werewolf',
    'werewolf',
    'minion',
    'mason',
    'mason',
    'seer',
    'robber',
    'troublemaker',
    'drunk',
    'insomniac',
    'hunter',
    'tanner',
    'doppelganger',
    'villager',
    'villager',
    'villager',
    'villager',
  ],
};

/** Returns a balanced default ONUW role deck (playerCount + 3 cards) for 3-15 players. */
export function getDefaultDeck(playerCount: number): RoleId[] {
  if (!Number.isInteger(playerCount) || playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) {
    throw new RangeError(
      `Player count must be an integer between ${MIN_PLAYERS} and ${MAX_PLAYERS}, got ${playerCount}`,
    );
  }
  return [...DEFAULT_DECKS[playerCount]];
}

/** Validates that deck matches playerCount + 3 cards and obeys all role bounds/caps. */
export function validateDeck(
  playerCount: number,
  deck: RoleId[],
): { ok: true } | { ok: false; diff: number } {
  const targetCount = playerCount + CENTRE_CARD_COUNT;
  const diff = deck.length - targetCount;
  if (diff !== 0) {
    return { ok: false, diff };
  }

  if (!Number.isInteger(playerCount) || playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) {
    return { ok: false, diff: 0 };
  }

  const counts: Partial<Record<RoleId, number>> = {};
  for (const role of deck) {
    if (!Object.prototype.hasOwnProperty.call(ROLE_META, role)) {
      return { ok: false, diff: 0 };
    }
    const nextCount = (counts[role] ?? 0) + 1;
    if (nextCount > ROLE_META[role].maxCount) {
      return { ok: false, diff: 0 };
    }
    counts[role] = nextCount;
  }

  return { ok: true };
}

function shuffleCards(deck: readonly RoleId[], rng: () => number): RoleId[] {
  const cards = [...deck];
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const raw = rng();
    const clamped = Number.isFinite(raw) ? Math.min(0.999999999999, Math.max(0, raw)) : 0;
    const j = Math.floor(clamped * (i + 1));
    const tmp = cards[i];
    cards[i] = cards[j];
    cards[j] = tmp;
  }
  return cards;
}

/** Deals a new ONUW round without mutating playerIds or deck. */
export function dealRound(
  playerIds: string[],
  deck: RoleId[],
  rng: () => number = Math.random,
  roundNumber = 1,
): RoundState {
  if (playerIds.length < MIN_PLAYERS || playerIds.length > MAX_PLAYERS) {
    throw new RangeError(
      `Player count must be between ${MIN_PLAYERS} and ${MAX_PLAYERS}, got ${playerIds.length}`,
    );
  }
  const uniqueIds = new Set(playerIds);
  if (uniqueIds.size !== playerIds.length || playerIds.some((id) => id.length === 0)) {
    throw new Error('Player IDs must be non-empty and unique');
  }

  const validation = validateDeck(playerIds.length, deck);
  if (!validation.ok) {
    throw new Error(`Invalid deck for ${playerIds.length} players (diff: ${validation.diff})`);
  }

  const dealt = shuffleCards(deck, rng);
  const initialRoles: Record<string, RoleId> = {};
  const revealReady: Record<string, boolean> = {};

  for (let i = 0; i < playerIds.length; i += 1) {
    const id = playerIds[i];
    initialRoles[id] = dealt[i];
    revealReady[id] = false;
  }

  const centreCards: [RoleId, RoleId, RoleId] = [
    dealt[playerIds.length],
    dealt[playerIds.length + 1],
    dealt[playerIds.length + 2],
  ];

  const baseRound: RoundState = {
    roundNumber,
    deck: [...deck],
    initialRoles,
    currentRoles: { ...initialRoles },
    centreCards,
    nightSchedule: buildNightSchedule(deck),
    nightStepIndex: 0,
    stepEndsAt: null,
    nightActionsDone: {},
    nightHidden: {},
    nightKnowledge: {},
    doppelgangerCopied: {},
    doppelgangerSubActionPending: {},
    overnightLog: [],
    revealReady,
    discussionEndsAt: null,
    votes: {},
    eliminatedIds: [],
    results: null,
  };

  return populateStepKnowledge(baseRound);
}
