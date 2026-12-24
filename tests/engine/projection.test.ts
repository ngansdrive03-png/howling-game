import { describe, expect, it } from 'vitest';
import type { GamePhase, RoleId, RoomPlayer, RoomState, RoundState } from '../../shared/types';
import { dealRound } from '../../shared/engine/deck';
import { advanceNightStep, applyNightAction, buildNightSchedule } from '../../shared/engine/night';
import { getPlayerView } from '../../shared/engine/projection';

function makeRoom(phase: GamePhase): RoomState {
  const roles: Record<string, RoleId> = {
    p1: 'villager',
    p2: 'werewolf',
    p3: 'seer',
    p4: 'robber',
    p5: 'tanner',
    p6: 'hunter',
  };
  const centreCards: [RoleId, RoleId, RoleId] = ['werewolf', 'drunk', 'insomniac'];
  const deck: RoleId[] = [...Object.values(roles), ...centreCards];
  const baseRound = dealRound(Object.keys(roles), deck, () => 0);
  const round: RoundState = {
    ...baseRound,
    deck,
    initialRoles: { ...roles },
    currentRoles: { ...roles },
    centreCards,
    nightSchedule: buildNightSchedule(deck),
    nightStepIndex: 0,
    stepEndsAt: 1700000010000,
    revealReady: { p1: true, p2: false, p3: false, p4: false, p5: false, p6: false },
    discussionEndsAt: phase === 'DISCUSS' ? 1700000300000 : null,
    votes: phase === 'VOTE' ? { p1: 'p2', p2: 'p5', p3: 'p2' } : {},
  };

  const players: RoomPlayer[] = Object.keys(roles).map((id, idx) => ({
    id,
    nickname: `Player${idx + 1}`,
    avatar: 'wolf',
    isHost: idx === 0,
    ready: true,
    connected: true,
    seatIndex: idx,
    sessionToken: `secret-token-${id}`,
    socketId: `socket-${id}`,
  }));

  return {
    code: 'XJFD',
    phase,
    hostId: 'p1',
    players,
    selectedDeck: deck,
    voteMode: 'blind',
    round,
    roundNumber: 1,
    createdAt: 1700000000000,
    lastActivityAt: 1700000000000,
  };
}

describe('getPlayerView zero-leak projection', () => {
  it('never leaks other players roles, centre cards, votes, or session tokens for Villager across REVEAL, NIGHT, DISCUSS, VOTE', () => {
    const otherAndCentreRoles: RoleId[] = [
      'werewolf',
      'seer',
      'robber',
      'tanner',
      'hunter',
      'drunk',
      'insomniac',
    ];

    for (const phase of ['REVEAL', 'NIGHT', 'DISCUSS', 'VOTE'] as const) {
      const room = makeRoom(phase);
      const view = getPlayerView(room, 'p1');

      // Strip public room config selectedDeck before checking zero-leak serialization
      const privatePayload = JSON.stringify({ ...view, selectedDeck: [] });

      for (const secretRole of otherAndCentreRoles) {
        expect(privatePayload).not.toContain(secretRole);
      }

      // Never leaks any sessionToken or socketId
      for (const p of room.players) {
        expect(privatePayload).not.toContain(p.sessionToken);
        if (p.socketId) {
          expect(privatePayload).not.toContain(p.socketId);
        }
      }

      // Never leaks other players' votes
      if (phase === 'VOTE') {
        expect(view.vote).toEqual({
          submittedCount: 3,
          totalPlayers: 6,
          myTargetId: 'p2',
          openVotes: null,
        });
        expect(JSON.stringify(view.vote)).not.toContain('p5');
      } else {
        expect(view.vote).toBeNull();
      }

      expect(view.results).toBeNull();
    }
  });

  it('hides Night activeRole when !isMyTurn and hides knowledge when screenHidden is true', () => {
    const room = makeRoom('NIGHT');
    // Step 0 is werewolf (p2 is Lone Werewolf)
    const villagerView = getPlayerView(room, 'p1');
    expect(villagerView.night?.isMyTurn).toBe(false);
    expect(villagerView.night?.activeRole).toBeNull();
    expect(villagerView.night?.knowledge).toBeNull();

    const wolfView = getPlayerView(room, 'p2');
    expect(wolfView.night?.isMyTurn).toBe(true);
    expect(wolfView.night?.activeRole).toBe('werewolf');
    expect(wolfView.night?.knowledge?.fellowWerewolves).toEqual([]);

    // Advance to Seer (step 1) and peek p5 (tanner)
    const seerStep = advanceNightStep(room.round!);
    const afterPeek = applyNightAction(seerStep, 'p3', {
      type: 'seer_player',
      targetPlayerId: 'p5',
    });
    const seerRoom: RoomState = { ...room, round: afterPeek };

    const seerView = getPlayerView(seerRoom, 'p3');
    expect(seerView.night?.isMyTurn).toBe(true);
    expect(seerView.night?.activeRole).toBe('seer');
    expect(seerView.night?.knowledge?.peekedPlayer).toEqual({
      playerId: 'p5',
      role: 'tanner',
    });

    // When screenHidden is true, knowledge & activeRole are suppressed
    const hiddenRoom: RoomState = {
      ...seerRoom,
      round: { ...afterPeek, nightHidden: { p3: true } },
    };
    const hiddenSeerView = getPlayerView(hiddenRoom, 'p3');
    expect(hiddenSeerView.night?.screenHidden).toBe(true);
    expect(hiddenSeerView.night?.knowledge).toBeNull();
    expect(hiddenSeerView.night?.activeRole).toBeNull();

    // During DISCUSS, memory-based: night view is null even for Seer
    const discussRoom: RoomState = { ...seerRoom, phase: 'DISCUSS' };
    const discussView = getPlayerView(discussRoom, 'p3');
    expect(discussView.night).toBeNull();
    expect(JSON.stringify({ ...discussView, selectedDeck: [] })).not.toContain('tanner');
  });

  it('projects Doppelganger active sub-turn and copied role accurately', () => {
    const roles: Record<string, RoleId> = {
      dg: 'doppelganger',
      p2: 'seer',
      p3: 'werewolf',
    };
    const centre: [RoleId, RoleId, RoleId] = ['werewolf', 'tanner', 'villager'];
    const deck: RoleId[] = [...Object.values(roles), ...centre];
    const baseRound = dealRound(['dg', 'p2', 'p3'], deck, () => 0);
    const round: RoundState = {
      ...baseRound,
      deck,
      initialRoles: roles,
      currentRoles: { ...roles },
      centreCards: centre,
      nightSchedule: buildNightSchedule(deck),
      nightStepIndex: 0,
    };

    const players: RoomPlayer[] = ['dg', 'p2', 'p3'].map((id, i) => ({
      id,
      nickname: id,
      avatar: 'moon',
      isHost: i === 0,
      ready: true,
      connected: true,
      seatIndex: i,
      sessionToken: `tok-${id}`,
      socketId: null,
    }));

    const room: RoomState = {
      code: 'ABCD',
      phase: 'NIGHT',
      hostId: 'dg',
      players,
      selectedDeck: deck,
      voteMode: 'blind',
      round,
      roundNumber: 1,
      createdAt: 1,
      lastActivityAt: 1,
    };

    const copiedRound = applyNightAction(round, 'dg', {
      type: 'doppelganger_copy',
      targetPlayerId: 'p2',
    });
    const copiedView = getPlayerView({ ...room, round: copiedRound }, 'dg');
    expect(copiedView.night?.isMyTurn).toBe(true);
    expect(copiedView.night?.doppelgangerActionRequired).toBe(true);
    expect(copiedView.night?.copiedRole).toBe('seer');
    expect(copiedView.night?.actionDone).toBe(false);

    const peekedRound = applyNightAction(copiedRound, 'dg', {
      type: 'seer_player',
      targetPlayerId: 'p3',
    });
    const peekedView = getPlayerView({ ...room, round: peekedRound }, 'dg');
    expect(peekedView.night?.doppelgangerActionRequired).toBe(false);
    expect(peekedView.night?.actionDone).toBe(true);
    expect(peekedView.night?.knowledge?.peekedPlayer).toEqual({
      playerId: 'p3',
      role: 'werewolf',
    });
  });

  it('exposes who voted for whom only in open vote mode', () => {
    const room = makeRoom('VOTE');
    expect(getPlayerView(room, 'p4').vote?.openVotes).toBeNull();
    expect(getPlayerView({ ...room, voteMode: 'open' }, 'p4').vote?.openVotes).toEqual({
      p1: 'p2',
      p2: 'p5',
      p3: 'p2',
    });
  });

  it('throws when projecting for an unknown player', () => {
    const room = makeRoom('LOBBY');
    expect(() => getPlayerView(room, 'unknown')).toThrow();
  });
});
