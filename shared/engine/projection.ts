import type {
  NightPlayerView,
  PlayerView,
  PublicPlayerView,
  RevealPlayerView,
  RoomPlayer,
  RoomState,
  RoundState,
  VotePlayerView,
} from '../types';
import {
  cloneKnowledge,
  computeStepPassiveKnowledge,
  getCurrentNightStep,
  isPlayerActiveInNightStep,
} from './night';

function toPublicPlayer(player: RoomPlayer): PublicPlayerView {
  return {
    id: player.id,
    nickname: player.nickname,
    avatar: player.avatar,
    isHost: player.isHost,
    ready: player.ready,
    connected: player.connected,
    seatIndex: player.seatIndex,
  };
}

function buildRevealView(room: RoomState, round: RoundState, playerId: string): RevealPlayerView {
  const readyCount = room.players.reduce(
    (sum, p) => sum + (round.revealReady[p.id] ? 1 : 0),
    0,
  );
  return {
    myRole: round.initialRoles[playerId],
    readyCount,
    totalPlayers: room.players.length,
    isReady: Boolean(round.revealReady[playerId]),
  };
}

function buildNightView(round: RoundState, playerId: string): NightPlayerView {
  const step = getCurrentNightStep(round);
  const totalSteps = round.nightSchedule.length;
  const screenHidden = Boolean(round.nightHidden[playerId]);
  const isMyTurn = step ? isPlayerActiveInNightStep(round, playerId, step.role) : false;

  if (!step || !isMyTurn || screenHidden) {
    return {
      stepIndex: round.nightStepIndex,
      totalSteps,
      activeRole: null,
      stepEndsAt: round.stepEndsAt,
      isMyTurn,
      actionDone: isMyTurn ? Boolean(round.nightActionsDone[playerId]) : false,
      screenHidden,
      doppelgangerActionRequired: false,
      copiedRole: null,
      knowledge: null,
    };
  }

  const copiedRole =
    round.initialRoles[playerId] === 'doppelganger'
      ? (round.doppelgangerCopied[playerId] ?? null)
      : null;
  const doppelgangerActionRequired = Boolean(round.doppelgangerSubActionPending[playerId]);

  const stored = round.nightKnowledge[playerId];
  const passive = computeStepPassiveKnowledge(round, playerId, step.role);
  const merged = {
    ...(stored ?? {}),
    ...passive,
  };
  const knowledge = Object.keys(merged).length > 0 ? cloneKnowledge(merged) : null;

  return {
    stepIndex: round.nightStepIndex,
    totalSteps,
    activeRole: step.role,
    stepEndsAt: round.stepEndsAt,
    isMyTurn: true,
    actionDone: Boolean(round.nightActionsDone[playerId]),
    screenHidden: false,
    doppelgangerActionRequired,
    copiedRole,
    knowledge,
  };
}

function buildVoteView(room: RoomState, round: RoundState, playerId: string): VotePlayerView {
  const submittedCount = room.players.reduce(
    (sum, p) => sum + (round.votes[p.id] ? 1 : 0),
    0,
  );
  return {
    submittedCount,
    totalPlayers: room.players.length,
    myTargetId: round.votes[playerId] ?? null,
    openVotes: room.voteMode === 'open' ? { ...round.votes } : null,
  };
}

/** Projects a RoomState into a strictly zero-leak PlayerView tailored for a single player. */
export function getPlayerView(room: RoomState, playerId: string): PlayerView {
  const me = room.players.find((p) => p.id === playerId);
  if (!me) {
    throw new Error(`Player ${playerId} not found in room ${room.code}`);
  }

  const round = room.round;

  const view: PlayerView = {
    code: room.code,
    phase: room.phase,
    roundNumber: room.roundNumber,
    myPlayerId: playerId,
    isHost: me.id === room.hostId,
    players: room.players.map(toPublicPlayer),
    selectedDeck: [...room.selectedDeck],
    voteMode: room.voteMode,
    reveal: room.phase === 'REVEAL' && round ? buildRevealView(room, round, playerId) : null,
    night: room.phase === 'NIGHT' && round ? buildNightView(round, playerId) : null,
    discussionEndsAt: room.phase === 'DISCUSS' && round ? round.discussionEndsAt : null,
    vote: room.phase === 'VOTE' && round ? buildVoteView(room, round, playerId) : null,
    results: room.phase === 'RESULTS' && round ? round.results : null,
  };

  if (room.phase === 'CLOSED' && room.closedReason) {
    view.closedReason = room.closedReason;
  }

  return view;
}
