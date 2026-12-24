import crypto from 'node:crypto';
import {
  AVATAR_IDS,
  CENTRE_CARD_COUNT,
  MAX_PLAYERS,
  MIN_PLAYERS,
} from '../shared/roles';
import { getDefaultDeck } from '../shared/engine/deck';
import type {
  AvatarId,
  RoomAck,
  RoomErrorCode,
  RoomPlayer,
  RoomState,
} from '../shared/types';

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const ROOM_CODE_LENGTH = 4;
export const DEFAULT_IDLE_TIMEOUT_MS = 2 * 60 * 60 * 1000;

export interface RoomManagerOptions {
  idleTimeoutMs?: number;
  now?: () => number;
  rng?: () => number;
  onRoomIdleExpired?: (room: RoomState) => void;
}

export interface RoomSocketBinding {
  code: string;
  playerId: string;
}

export type LeaveRoomResult =
  | { kind: 'host_closed'; room: RoomState }
  | { kind: 'guest_left_lobby'; room: RoomState }
  | { kind: 'guest_left_results'; room: RoomState }
  | { kind: 'disconnected_mid_round'; room: RoomState };

export class RoomManager {
  private readonly rooms = new Map<string, RoomState>();
  private readonly customizedDecks = new Set<string>();
  private readonly leftAfterResults = new Map<string, Set<string>>();
  private readonly idleTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly socketToBinding = new Map<string, RoomSocketBinding>();

  private readonly idleTimeoutMs: number;
  private readonly now: () => number;
  private readonly rng: () => number;
  private onRoomIdleExpired?: (room: RoomState) => void;

  constructor(options: RoomManagerOptions = {}) {
    this.idleTimeoutMs = options.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS;
    this.now = options.now ?? (() => Date.now());
    this.rng = options.rng ?? Math.random;
    this.onRoomIdleExpired = options.onRoomIdleExpired;
  }

  setIdleExpiredHandler(handler: (room: RoomState) => void): void {
    this.onRoomIdleExpired = handler;
  }

  getRoom(code: string): RoomState | undefined {
    return this.rooms.get(this.normalizeCode(code));
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  getBindingBySocket(socketId: string): { room: RoomState; player: RoomPlayer } | null {
    const binding = this.socketToBinding.get(socketId);
    if (!binding) return null;

    const room = this.rooms.get(binding.code);
    if (!room || room.phase === 'CLOSED') {
      return null;
    }

    const player = room.players.find((p) => p.id === binding.playerId);
    if (!player) {
      return null;
    }

    return { room, player };
  }

  createRoom(
    socketId: string,
    payload: { nickname?: unknown; avatar?: unknown } | undefined,
  ): RoomAck {
    const nickname = this.normalizeNickname(payload?.nickname);
    if (!nickname) {
      return { ok: false, error: 'empty_nickname' };
    }

    this.detachSocketBeforeBind(socketId);

    const code = this.generateUniqueCode();
    const playerId = crypto.randomUUID();
    const sessionToken = crypto.randomUUID();
    const timestamp = this.now();

    const hostPlayer: RoomPlayer = {
      id: playerId,
      nickname,
      avatar: this.normalizeAvatar(payload?.avatar),
      isHost: true,
      ready: true,
      connected: true,
      seatIndex: 0,
      sessionToken,
      socketId,
    };

    const room: RoomState = {
      code,
      phase: 'LOBBY',
      hostId: playerId,
      players: [hostPlayer],
      selectedDeck: getDefaultDeck(MIN_PLAYERS),
      voteMode: 'blind',
      round: null,
      roundNumber: 0,
      createdAt: timestamp,
      lastActivityAt: timestamp,
    };

    this.rooms.set(code, room);
    this.socketToBinding.set(socketId, { code, playerId });
    this.touchRoom(code);

    return { ok: true, code, playerId, sessionToken };
  }

  joinRoom(
    socketId: string,
    payload: { code?: unknown; nickname?: unknown; avatar?: unknown } | undefined,
  ): RoomAck {
    const nickname = this.normalizeNickname(payload?.nickname);
    if (!nickname) {
      return { ok: false, error: 'empty_nickname' };
    }

    const code = this.normalizeCode(payload?.code);
    const room = this.rooms.get(code);
    if (!room || room.phase === 'CLOSED') {
      return { ok: false, error: 'wrong_code' };
    }

    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'game_started' };
    }

    const lowerNickname = nickname.toLowerCase();
    const sameName = room.players.find((p) => p.nickname.toLowerCase() === lowerNickname);
    if (sameName && !sameName.isHost && !sameName.connected) {
      return this.reclaimLobbySeat(socketId, room, sameName, payload?.avatar);
    }

    if (room.players.length >= MAX_PLAYERS) {
      return { ok: false, error: 'room_full' };
    }

    if (sameName) {
      return { ok: false, error: 'dup_nickname' };
    }

    this.detachSocketBeforeBind(socketId);

    const playerId = crypto.randomUUID();
    const sessionToken = crypto.randomUUID();

    const guest: RoomPlayer = {
      id: playerId,
      nickname,
      avatar: this.normalizeAvatar(payload?.avatar),
      isHost: false,
      ready: false,
      connected: true,
      seatIndex: room.players.length,
      sessionToken,
      socketId,
    };

    room.players.push(guest);
    this.syncDefaultDeckIfNeeded(room);
    this.socketToBinding.set(socketId, { code, playerId });
    this.touchRoom(code);

    return { ok: true, code, playerId, sessionToken };
  }

  reconnectPlayer(
    socketId: string,
    payload: { code?: unknown; sessionToken?: unknown; onlyIfAway?: unknown } | undefined,
  ): { ok: true; room: RoomState; player: RoomPlayer } | { ok: false; error: RoomErrorCode } {
    const code = this.normalizeCode(payload?.code);
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'wrong_code' };
    }

    if (room.phase === 'CLOSED') {
      return {
        ok: false,
        error: room.closedReason === 'host_left' ? 'host_left' : 'wrong_code',
      };
    }

    const sessionToken = typeof payload?.sessionToken === 'string' ? payload.sessionToken : '';
    if (!sessionToken) {
      return { ok: false, error: 'unauthorized' };
    }

    const player = room.players.find((p) => p.sessionToken === sessionToken);
    if (!player || this.leftAfterResults.get(code)?.has(player.id)) {
      return { ok: false, error: 'unauthorized' };
    }

    if (payload?.onlyIfAway === true && player.connected && player.socketId !== socketId) {
      return { ok: false, error: 'seat_active' };
    }

    this.detachSocketBeforeBind(socketId);

    if (player.socketId && player.socketId !== socketId) {
      this.socketToBinding.delete(player.socketId);
    }

    player.socketId = socketId;
    player.connected = true;
    player.disconnectedAt = null;
    this.socketToBinding.set(socketId, { code, playerId: player.id });
    this.touchRoom(code);

    return { ok: true, room, player };
  }

  disconnectSocket(socketId: string): { room: RoomState; player: RoomPlayer } | null {
    const binding = this.socketToBinding.get(socketId);
    if (!binding) return null;

    this.socketToBinding.delete(socketId);
    const room = this.rooms.get(binding.code);
    if (!room || room.phase === 'CLOSED') {
      return null;
    }

    const player = room.players.find((p) => p.id === binding.playerId);
    if (!player || player.socketId !== socketId) {
      return null;
    }

    player.connected = false;
    player.socketId = null;
    player.disconnectedAt = this.now();
    return { room, player };
  }

  leaveRoom(socketId: string): LeaveRoomResult | null {
    const binding = this.socketToBinding.get(socketId);
    if (!binding) return null;

    const room = this.rooms.get(binding.code);
    if (!room || room.phase === 'CLOSED') {
      this.socketToBinding.delete(socketId);
      return null;
    }

    const playerIndex = room.players.findIndex((p) => p.id === binding.playerId);
    if (playerIndex === -1) {
      this.socketToBinding.delete(socketId);
      return null;
    }

    const player = room.players[playerIndex];

    if (room.phase === 'LOBBY') {
      if (player.id === room.hostId) {
        this.closeRoomHostLeft(room);
        return { kind: 'host_closed', room };
      }

      this.socketToBinding.delete(socketId);
      room.players.splice(playerIndex, 1);
      this.reindexSeats(room);
      this.syncDefaultDeckIfNeeded(room);
      this.touchRoom(room.code);
      return { kind: 'guest_left_lobby', room };
    }

    if (room.phase === 'RESULTS') {
      if (player.id === room.hostId) {
        this.closeRoomHostLeft(room);
        return { kind: 'host_closed', room };
      }

      this.socketToBinding.delete(socketId);
      player.connected = false;
      player.socketId = null;
      player.disconnectedAt = this.now();
      let leftSet = this.leftAfterResults.get(room.code);
      if (!leftSet) {
        leftSet = new Set<string>();
        this.leftAfterResults.set(room.code, leftSet);
      }
      leftSet.add(player.id);
      this.touchRoom(room.code);
      return { kind: 'guest_left_results', room };
    }

    // Mid-round (REVEAL, NIGHT, DISCUSS, VOTE): preserve player seat for reconnect stability
    this.socketToBinding.delete(socketId);
    player.connected = false;
    player.socketId = null;
    player.disconnectedAt = this.now();
    return { kind: 'disconnected_mid_round', room };
  }

  /** Frees the lobby seats of guests who have been gone for at least `graceMs`. */
  removeExpiredLobbyGuests(room: RoomState, graceMs: number): boolean {
    if (room.phase !== 'LOBBY') return false;
    const cutoff = this.now() - graceMs;
    const remaining = room.players.filter(
      (p) => p.isHost || p.connected || (p.disconnectedAt ?? 0) > cutoff,
    );
    if (remaining.length === room.players.length) return false;

    room.players = remaining;
    this.reindexSeats(room);
    this.syncDefaultDeckIfNeeded(room);
    return true;
  }

  markDeckCustomized(code: string): void {
    this.customizedDecks.add(code);
  }

  purgeLeftGuestsAfterResults(room: RoomState): void {
    const leftSet = this.leftAfterResults.get(room.code);
    if (!leftSet || leftSet.size === 0) return;

    room.players = room.players.filter((p) => !leftSet.has(p.id));
    this.leftAfterResults.delete(room.code);
    this.reindexSeats(room);
    this.syncDefaultDeckIfNeeded(room);
  }

  touchRoom(code: string): void {
    const room = this.rooms.get(code);
    if (!room) return;

    room.lastActivityAt = this.now();
    this.clearIdleTimer(code);

    const timer = setTimeout(() => {
      this.expireIdleRoom(code);
    }, this.idleTimeoutMs);
    this.idleTimers.set(code, timer);
  }

  close(): void {
    for (const timer of this.idleTimers.values()) {
      clearTimeout(timer);
    }
    this.idleTimers.clear();
    this.socketToBinding.clear();
    this.customizedDecks.clear();
    this.leftAfterResults.clear();
    this.rooms.clear();
  }

  /** Gives a disconnected guest's lobby seat to someone rejoining under the same nickname. */
  private reclaimLobbySeat(
    socketId: string,
    room: RoomState,
    seat: RoomPlayer,
    avatar: unknown,
  ): RoomAck {
    this.detachSocketBeforeBind(socketId);
    seat.sessionToken = crypto.randomUUID();
    seat.avatar = this.normalizeAvatar(avatar);
    seat.ready = false;
    seat.connected = true;
    seat.disconnectedAt = null;
    seat.socketId = socketId;
    this.socketToBinding.set(socketId, { code: room.code, playerId: seat.id });
    this.touchRoom(room.code);
    return { ok: true, code: room.code, playerId: seat.id, sessionToken: seat.sessionToken };
  }

  private closeRoomHostLeft(room: RoomState): void {
    room.phase = 'CLOSED';
    room.closedReason = 'host_left';
    const host = room.players.find((p) => p.id === room.hostId);
    if (host) {
      host.connected = false;
      host.socketId = null;
    }
    this.unbindAllSocketsForRoom(room.code);
    this.customizedDecks.delete(room.code);
    this.leftAfterResults.delete(room.code);
    this.touchRoom(room.code);
  }

  private expireIdleRoom(code: string): void {
    this.idleTimers.delete(code);
    const room = this.rooms.get(code);
    if (!room) return;

    this.unbindAllSocketsForRoom(code);
    this.customizedDecks.delete(code);
    this.leftAfterResults.delete(code);
    this.rooms.delete(code);

    if (room.phase === 'CLOSED') {
      return;
    }

    room.phase = 'CLOSED';
    room.closedReason = 'idle_timeout';
    this.onRoomIdleExpired?.(room);
  }

  private unbindAllSocketsForRoom(code: string): void {
    for (const [sockId, binding] of this.socketToBinding.entries()) {
      if (binding.code === code) {
        this.socketToBinding.delete(sockId);
      }
    }
  }

  private detachSocketBeforeBind(socketId: string): void {
    const existing = this.socketToBinding.get(socketId);
    if (!existing) return;

    const room = this.rooms.get(existing.code);
    if (!room || room.phase === 'CLOSED') {
      this.socketToBinding.delete(socketId);
      return;
    }

    this.disconnectSocket(socketId);
  }

  private clearIdleTimer(code: string): void {
    const existing = this.idleTimers.get(code);
    if (existing) {
      clearTimeout(existing);
      this.idleTimers.delete(code);
    }
  }

  private reindexSeats(room: RoomState): void {
    room.players.forEach((p, idx) => {
      p.seatIndex = idx;
    });
  }

  private syncDefaultDeckIfNeeded(room: RoomState): void {
    const effectiveCount = Math.max(MIN_PLAYERS, room.players.length);
    const targetSize = effectiveCount + CENTRE_CARD_COUNT;
    if (!this.customizedDecks.has(room.code) || room.selectedDeck.length !== targetSize) {
      room.selectedDeck = getDefaultDeck(effectiveCount);
      this.customizedDecks.delete(room.code);
    }
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 5000; attempt += 1) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
        const raw = this.rng();
        const clamped = Number.isFinite(raw) ? Math.min(0.999999999999, Math.max(0, raw)) : 0;
        const idx = Math.floor(clamped * ROOM_CODE_ALPHABET.length);
        code += ROOM_CODE_ALPHABET[idx];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new Error('Failed to generate unique room code');
  }

  private normalizeCode(code: unknown): string {
    return typeof code === 'string' ? code.trim().toUpperCase() : '';
  }

  private normalizeNickname(nickname: unknown): string {
    return typeof nickname === 'string' ? nickname.trim() : '';
  }

  private normalizeAvatar(avatar: unknown): AvatarId {
    if (typeof avatar === 'string' && AVATAR_IDS.includes(avatar as AvatarId)) {
      return avatar as AvatarId;
    }
    return 'wolf';
  }
}
