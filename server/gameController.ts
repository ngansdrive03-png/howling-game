import { MIN_PLAYERS } from '../shared/roles';
import { dealRound, validateDeck } from '../shared/engine/deck';
import {
  advanceNightStep,
  applyNightAction,
  autoResolveStepTimeout,
  hideNightScreen,
  isNightComplete,
  populateStepKnowledge,
} from '../shared/engine/night';
import { getPlayerView } from '../shared/engine/projection';
import { castVote, resolveResults } from '../shared/engine/voting';
import type {
  ActionAck,
  NightActionInput,
  RoleId,
  RoomAck,
  RoomErrorCode,
  RoomPlayer,
  RoomState,
  ServerToClientEvents,
} from '../shared/types';
import { RoomManager } from './roomManager';

export const DEFAULT_STEP_DURATION_MS = 15_000;
export const DEFAULT_DISCUSSION_DURATION_MS = 300_000;
/** How long a disconnected guest keeps their lobby seat. */
export const DEFAULT_LOBBY_GRACE_MS = 60_000;
/** How long Reveal and Vote wait for a disconnected player before continuing without them. */
export const DEFAULT_ROUND_GRACE_MS = 30_000;

export interface TransportSink {
  emitToSocket: <E extends keyof ServerToClientEvents>(
    socketId: string,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ) => void;
  disconnectSocket?: (socketId: string) => void;
}

export interface GameControllerOptions {
  stepDurationMs?: number;
  discussionDurationMs?: number;
  lobbyGraceMs?: number;
  roundGraceMs?: number;
  rng?: () => number;
  now?: () => number;
}

export class GameController {
  private readonly stepTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly discussionTimers = new Map<string, ReturnType<typeof setTimeout>>();

  private readonly absenceTimers = new Map<string, ReturnType<typeof setTimeout>>();

  private readonly lobbyGraceMs: number;
  private readonly roundGraceMs: number;
  private readonly stepDurationMs: number;
  private readonly discussionDurationMs: number;
  private readonly rng: () => number;
  private readonly now: () => number;

  constructor(
    private readonly roomManager: RoomManager,
    private readonly transport: TransportSink,
    options: GameControllerOptions = {},
  ) {
    this.stepDurationMs = options.stepDurationMs ?? DEFAULT_STEP_DURATION_MS;
    this.discussionDurationMs = options.discussionDurationMs ?? DEFAULT_DISCUSSION_DURATION_MS;
    this.lobbyGraceMs = options.lobbyGraceMs ?? DEFAULT_LOBBY_GRACE_MS;
    this.roundGraceMs = options.roundGraceMs ?? DEFAULT_ROUND_GRACE_MS;
    this.rng = options.rng ?? Math.random;
    this.now = options.now ?? (() => Date.now());

    this.roomManager.setIdleExpiredHandler((room) => {
      this.clearRoomTimers(room.code);
      this.emitClosedToConnectedPlayers(room, 'idle_timeout');
    });
  }

  handleCreateRoom(
    socketId: string,
    payload: { nickname?: unknown; avatar?: unknown } | undefined,
  ): RoomAck {
    const res = this.roomManager.createRoom(socketId, payload);
    if (!res.ok) {
      this.emitError(socketId, res.error);
      return res;
    }

    const room = this.roomManager.getRoom(res.code);
    if (room) {
      this.broadcastViews(room);
    }
    return res;
  }

  handleJoinRoom(
    socketId: string,
    payload: { code?: unknown; nickname?: unknown; avatar?: unknown } | undefined,
  ): RoomAck {
    const res = this.roomManager.joinRoom(socketId, payload);
    if (!res.ok) {
      this.emitError(socketId, res.error);
      return res;
    }

    const room = this.roomManager.getRoom(res.code);
    if (room) {
      this.broadcastViews(room);
    }
    return res;
  }

  handleReconnect(
    socketId: string,
    payload: { code?: unknown; sessionToken?: unknown; onlyIfAway?: unknown } | undefined,
  ): RoomAck {
    const res = this.roomManager.reconnectPlayer(socketId, payload);
    if (!res.ok) {
      this.emitError(socketId, res.error);
      return { ok: false, error: res.error };
    }

    this.broadcastViews(res.room);
    this.settleAbsences(res.room);
    return {
      ok: true,
      code: res.room.code,
      playerId: res.player.id,
      sessionToken: res.player.sessionToken,
    };
  }

  handleLeaveRoom(socketId: string): void {
    const result = this.roomManager.leaveRoom(socketId);
    if (!result) return;

    if (result.kind === 'host_closed') {
      this.clearRoomTimers(result.room.code);
      this.emitClosedToConnectedPlayers(result.room, 'host_left');
      return;
    }

    this.broadcastViews(result.room);
    this.settleAbsences(result.room);
  }

  handleDisconnect(socketId: string): void {
    const disconnected = this.roomManager.disconnectSocket(socketId);
    if (!disconnected) return;

    this.broadcastViews(disconnected.room);
    this.settleAbsences(disconnected.room);
  }

  handleToggleReady(socketId: string): void {
    const binding = this.roomManager.getBindingBySocket(socketId);
    if (!binding) return;

    const { room, player } = binding;
    if (room.phase !== 'LOBBY' || player.isHost) return;

    player.ready = !player.ready;
    this.roomManager.touchRoom(room.code);
    this.broadcastViews(room);
  }

  handleUpdateRoles(
    socketId: string,
    payload: { deck?: unknown } | undefined,
  ): ActionAck {
    const binding = this.roomManager.getBindingBySocket(socketId);
    if (!binding) {
      this.emitError(socketId, 'unauthorized');
      return { ok: false, error: 'unauthorized' };
    }

    const { room, player } = binding;
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'invalid_action' };
    }

    if (player.id !== room.hostId) {
      this.emitError(socketId, 'unauthorized');
      return { ok: false, error: 'unauthorized' };
    }

    if (!payload || !Array.isArray(payload.deck)) {
      this.emitError(socketId, 'invalid_deck');
      return { ok: false, error: 'invalid_deck' };
    }

    const deck = payload.deck as RoleId[];
    const validation = validateDeck(room.players.length, deck);
    if (!validation.ok) {
      this.emitError(socketId, 'invalid_deck');
      return { ok: false, error: 'invalid_deck' };
    }

    room.selectedDeck = [...deck];
    this.roomManager.markDeckCustomized(room.code);
    this.roomManager.touchRoom(room.code);
    this.broadcastViews(room);
    return { ok: true };
  }

  handleUpdateVoteMode(
    socketId: string,
    payload: { voteMode?: unknown } | undefined,
  ): ActionAck {
    const binding = this.roomManager.getBindingBySocket(socketId);
    if (!binding || binding.player.id !== binding.room.hostId) {
      this.emitError(socketId, 'unauthorized');
      return { ok: false, error: 'unauthorized' };
    }

    const { room } = binding;
    const voteMode = payload?.voteMode;
    if (room.phase !== 'LOBBY' || (voteMode !== 'blind' && voteMode !== 'open')) {
      return { ok: false, error: 'invalid_action' };
    }

    room.voteMode = voteMode;
    this.roomManager.touchRoom(room.code);
    this.broadcastViews(room);
    return { ok: true };
  }

  handleStartGame(socketId: string): ActionAck {
    const binding = this.roomManager.getBindingBySocket(socketId);
    if (!binding) {
      this.emitError(socketId, 'unauthorized');
      return { ok: false, error: 'unauthorized' };
    }

    const { room, player } = binding;

    // Idempotent guard against double-clicked Start game or stale requests once round began
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'game_started' };
    }

    if (player.id !== room.hostId) {
      this.emitError(socketId, 'unauthorized');
      return { ok: false, error: 'unauthorized' };
    }

    if (room.players.length < MIN_PLAYERS) {
      this.emitError(socketId, 'min_players');
      return { ok: false, error: 'min_players' };
    }

    if (!room.players.every((p) => p.isHost || (p.ready && p.connected))) {
      this.emitError(socketId, 'not_ready');
      return { ok: false, error: 'not_ready' };
    }

    if (!validateDeck(room.players.length, room.selectedDeck).ok) {
      this.emitError(socketId, 'invalid_deck');
      return { ok: false, error: 'invalid_deck' };
    }

    room.roundNumber += 1;
    const playerIds = room.players.map((p) => p.id);
    room.round = dealRound(playerIds, room.selectedDeck, this.rng, room.roundNumber);
    room.phase = 'REVEAL';
    this.roomManager.touchRoom(room.code);
    this.broadcastViews(room);
    return { ok: true };
  }

  handleRevealReady(socketId: string): void {
    const binding = this.roomManager.getBindingBySocket(socketId);
    if (!binding) return;

    const { room, player } = binding;
    if (room.phase !== 'REVEAL' || !room.round) return;
    if (room.round.revealReady[player.id]) return;

    room.round.revealReady[player.id] = true;
    this.roomManager.touchRoom(room.code);

    if (!this.settleAbsences(room)) {
      this.broadcastViews(room);
    }
  }

  handleSubmitNightAction(socketId: string, payload: NightActionInput | undefined): ActionAck {
    const binding = this.roomManager.getBindingBySocket(socketId);
    if (!binding) {
      this.emitError(socketId, 'unauthorized');
      return { ok: false, error: 'unauthorized' };
    }

    const { room, player } = binding;
    if (room.phase !== 'NIGHT' || !room.round || !payload || typeof payload.type !== 'string') {
      return { ok: false, error: 'invalid_action' };
    }

    try {
      room.round = applyNightAction(room.round, player.id, payload);
    } catch {
      return { ok: false, error: 'invalid_action' };
    }

    this.roomManager.touchRoom(room.code);
    // Emit only to the acting player so no timing side-channel leaks to other sockets
    this.emitPlayerView(room, player);
    return { ok: true };
  }

  handleHideScreen(socketId: string): void {
    const binding = this.roomManager.getBindingBySocket(socketId);
    if (!binding) return;

    const { room, player } = binding;
    if (room.phase !== 'NIGHT' || !room.round) return;

    try {
      room.round = hideNightScreen(room.round, player.id);
    } catch {
      return;
    }

    this.roomManager.touchRoom(room.code);
    // Anti-telltale: emit only to that player; NEVER shorten or cancel the step timer
    this.emitPlayerView(room, player);
  }

  handleEndDiscussionEarly(socketId: string): void {
    const binding = this.roomManager.getBindingBySocket(socketId);
    if (!binding) return;

    const { room, player } = binding;
    if (room.phase !== 'DISCUSS' || !room.round) return;

    if (player.id !== room.hostId) {
      this.emitError(socketId, 'unauthorized');
      return;
    }

    this.roomManager.touchRoom(room.code);
    this.enterVotePhase(room);
  }

  handleVoteSubmit(
    socketId: string,
    payload: { targetPlayerId?: unknown } | undefined,
  ): ActionAck {
    const binding = this.roomManager.getBindingBySocket(socketId);
    if (!binding) {
      this.emitError(socketId, 'unauthorized');
      return { ok: false, error: 'unauthorized' };
    }

    const { room, player } = binding;
    const targetId = typeof payload?.targetPlayerId === 'string' ? payload.targetPlayerId : '';
    if (!room.round || !targetId) {
      return { ok: false, error: 'invalid_action' };
    }

    // Idempotent guard if concurrent/double-tapped final vote already resolved RESULTS
    if (room.phase === 'RESULTS') {
      return room.round.votes[player.id] === targetId
        ? { ok: true }
        : { ok: false, error: 'invalid_action' };
    }

    if (room.phase !== 'VOTE') {
      return { ok: false, error: 'invalid_action' };
    }

    const existingVote = room.round.votes[player.id];
    if (existingVote) {
      return existingVote === targetId
        ? { ok: true }
        : { ok: false, error: 'invalid_action' };
    }

    try {
      room.round = castVote(room.round, player.id, targetId);
    } catch {
      return { ok: false, error: 'invalid_action' };
    }

    this.roomManager.touchRoom(room.code);

    if (!this.settleAbsences(room)) {
      this.broadcastViews(room);
    }
    return { ok: true };
  }

  handlePlayAgain(socketId: string): ActionAck {
    const binding = this.roomManager.getBindingBySocket(socketId);
    if (!binding) {
      this.emitError(socketId, 'unauthorized');
      return { ok: false, error: 'unauthorized' };
    }

    const { room, player } = binding;
    if (player.id !== room.hostId) {
      this.emitError(socketId, 'unauthorized');
      return { ok: false, error: 'unauthorized' };
    }

    // Idempotent guard for double-clicked Play again
    if (room.phase === 'LOBBY' && room.round === null && room.roundNumber >= 1) {
      return { ok: true };
    }

    if (room.phase !== 'RESULTS') {
      return { ok: false, error: 'invalid_action' };
    }

    this.clearRoomTimers(room.code);
    this.roomManager.purgeLeftGuestsAfterResults(room);
    room.round = null;
    room.phase = 'LOBBY';
    for (const p of room.players) {
      p.ready = p.isHost;
      // Restart the lobby grace period for anyone still away from the last round
      if (!p.connected) p.disconnectedAt = this.now();
    }

    this.roomManager.touchRoom(room.code);
    this.broadcastViews(room);
    this.settleAbsences(room);
    return { ok: true };
  }

  close(): void {
    for (const timer of this.absenceTimers.values()) {
      clearTimeout(timer);
    }
    this.absenceTimers.clear();
    for (const timer of this.stepTimers.values()) {
      clearTimeout(timer);
    }
    for (const timer of this.discussionTimers.values()) {
      clearTimeout(timer);
    }
    this.stepTimers.clear();
    this.discussionTimers.clear();
  }

  /**
   * Stops disconnected players from blocking the room: frees expired lobby seats, and lets
   * Reveal / Vote continue once everyone still missing has been gone past the grace period.
   * Re-arms itself for the next expiry. Returns true if it already broadcast a new state.
   */
  private settleAbsences(room: RoomState): boolean {
    this.clearAbsenceTimer(room.code);

    if (room.phase === 'LOBBY') {
      const removed = this.roomManager.removeExpiredLobbyGuests(room, this.lobbyGraceMs);
      if (removed) this.broadcastViews(room);
      this.armAbsenceTimer(
        room,
        room.players.filter((p) => !p.isHost && !p.connected),
        this.lobbyGraceMs,
      );
      return removed;
    }

    if (!room.round || (room.phase !== 'REVEAL' && room.phase !== 'VOTE')) return false;

    const done = room.phase === 'REVEAL' ? room.round.revealReady : room.round.votes;
    const pending = room.players.filter((p) => !done[p.id]);
    if (pending.length > 0) {
      // Someone present still has to act, or nobody is here to continue with
      if (pending.some((p) => p.connected) || !room.players.some((p) => p.connected)) return false;

      const cutoff = this.now() - this.roundGraceMs;
      const waitingFor = pending.filter((p) => (p.disconnectedAt ?? 0) > cutoff);
      if (waitingFor.length > 0) {
        this.armAbsenceTimer(room, waitingFor, this.roundGraceMs);
        return false;
      }
    }

    if (room.phase === 'VOTE') {
      this.enterResultsPhase(room);
    } else if (isNightComplete(room.round)) {
      this.enterDiscussPhase(room);
    } else {
      this.enterNightPhase(room);
    }
    return true;
  }

  private armAbsenceTimer(room: RoomState, absent: RoomPlayer[], graceMs: number): void {
    if (absent.length === 0) return;
    const nextExpiry = Math.min(...absent.map((p) => (p.disconnectedAt ?? 0) + graceMs));
    const timer = setTimeout(
      () => {
        this.absenceTimers.delete(room.code);
        this.settleAbsences(room);
      },
      Math.max(1, nextExpiry - this.now()),
    );
    this.absenceTimers.set(room.code, timer);
  }

  private enterResultsPhase(room: RoomState): void {
    if (!room.round) return;
    const results = resolveResults(room.round);
    room.round = {
      ...room.round,
      eliminatedIds: [...results.eliminatedIds],
      results,
    };
    room.phase = 'RESULTS';
    this.broadcastViews(room);
  }

  private enterNightPhase(room: RoomState): void {
    if (!room.round) return;
    this.clearRoomTimers(room.code);

    room.phase = 'NIGHT';
    room.round = populateStepKnowledge(room.round);
    room.round.stepEndsAt = this.now() + this.stepDurationMs;

    this.armNightStepTimer(room);
    this.broadcastViews(room);
  }

  private armNightStepTimer(room: RoomState): void {
    if (!room.round) return;
    this.clearStepTimer(room.code);

    const expectedRoundNumber = room.round.roundNumber;
    const expectedStepIndex = room.round.nightStepIndex;
    const timer = setTimeout(() => {
      this.handleNightStepTimeout(room.code, expectedRoundNumber, expectedStepIndex);
    }, this.stepDurationMs);
    this.stepTimers.set(room.code, timer);
  }

  private handleNightStepTimeout(
    code: string,
    expectedRoundNumber: number,
    expectedStepIndex: number,
  ): void {
    this.stepTimers.delete(code);
    const room = this.roomManager.getRoom(code);
    if (!room || room.phase !== 'NIGHT' || !room.round) return;
    if (
      room.round.roundNumber !== expectedRoundNumber ||
      room.round.nightStepIndex !== expectedStepIndex
    ) {
      return;
    }

    let nextRound = autoResolveStepTimeout(room.round, this.rng);
    nextRound = advanceNightStep(nextRound);
    room.round = nextRound;
    this.roomManager.touchRoom(code);

    if (isNightComplete(nextRound)) {
      this.enterDiscussPhase(room);
      return;
    }

    room.round.stepEndsAt = this.now() + this.stepDurationMs;
    this.armNightStepTimer(room);
    this.broadcastViews(room);
  }

  private enterDiscussPhase(room: RoomState): void {
    if (!room.round) return;
    this.clearRoomTimers(room.code);

    room.phase = 'DISCUSS';
    room.round.stepEndsAt = null;
    room.round.discussionEndsAt = this.now() + this.discussionDurationMs;

    const expectedRoundNumber = room.round.roundNumber;
    const timer = setTimeout(() => {
      this.handleDiscussionTimeout(room.code, expectedRoundNumber);
    }, this.discussionDurationMs);
    this.discussionTimers.set(room.code, timer);

    this.broadcastViews(room);
  }

  private handleDiscussionTimeout(code: string, expectedRoundNumber: number): void {
    this.discussionTimers.delete(code);
    const room = this.roomManager.getRoom(code);
    if (!room || room.phase !== 'DISCUSS' || !room.round) return;
    if (room.round.roundNumber !== expectedRoundNumber) return;

    this.roomManager.touchRoom(code);
    this.enterVotePhase(room);
  }

  private enterVotePhase(room: RoomState): void {
    if (!room.round) return;
    this.clearDiscussionTimer(room.code);

    room.phase = 'VOTE';
    room.round.discussionEndsAt = null;
    this.broadcastViews(room);
    this.settleAbsences(room);
  }

  private broadcastViews(room: RoomState): void {
    for (const player of room.players) {
      this.emitPlayerView(room, player);
    }
  }

  private emitPlayerView(room: RoomState, player: RoomPlayer): void {
    if (player.connected && player.socketId) {
      const view = getPlayerView(room, player.id);
      this.transport.emitToSocket(player.socketId, 'state:update', view);
    }
  }

  private emitError(socketId: string, code: RoomErrorCode): void {
    this.transport.emitToSocket(socketId, 'room:error', { code });
  }

  private emitClosedToConnectedPlayers(
    room: RoomState,
    reason: 'host_left' | 'idle_timeout',
  ): void {
    const targets: Array<{ player: RoomPlayer; socketId: string; view: ReturnType<typeof getPlayerView> }> = [];
    for (const player of room.players) {
      if (player.connected && player.socketId) {
        targets.push({
          player,
          socketId: player.socketId,
          view: getPlayerView(room, player.id),
        });
      }
    }

    for (const { player, socketId, view } of targets) {
      this.transport.emitToSocket(socketId, 'state:update', view);
      this.transport.emitToSocket(socketId, 'room:closed', { reason });
      player.connected = false;
      player.socketId = null;
    }
  }

  private clearStepTimer(code: string): void {
    const timer = this.stepTimers.get(code);
    if (timer) {
      clearTimeout(timer);
      this.stepTimers.delete(code);
    }
  }

  private clearDiscussionTimer(code: string): void {
    const timer = this.discussionTimers.get(code);
    if (timer) {
      clearTimeout(timer);
      this.discussionTimers.delete(code);
    }
  }

  private clearAbsenceTimer(code: string): void {
    const timer = this.absenceTimers.get(code);
    if (timer) {
      clearTimeout(timer);
      this.absenceTimers.delete(code);
    }
  }

  private clearRoomTimers(code: string): void {
    this.clearAbsenceTimer(code);
    this.clearStepTimer(code);
    this.clearDiscussionTimer(code);
  }
}
