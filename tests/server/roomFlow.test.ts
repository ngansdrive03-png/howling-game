import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { io as ioClient, type Socket } from 'socket.io-client';
import type {
  ActionAck,
  ClientToServerEvents,
  PlayerView,
  RoleId,
  RoomAck,
  RoomErrorCode,
  ServerToClientEvents,
} from '../../shared/types';
import { createGameServer, type GameServer } from '../../server/index';
import { RoomManager } from '../../server/roomManager';
import { GameController, type TransportSink } from '../../server/gameController';

type TestClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

interface TrackedClient {
  socket: TestClientSocket;
  views: PlayerView[];
  errors: Array<{ code: RoomErrorCode; message?: string }>;
  closedEvents: Array<{ reason: 'host_left' | 'idle_timeout' }>;
  latestView: () => PlayerView;
}

const VALID_CODE_REGEX = /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor<T>(
  predicate: () => T | false | null | undefined,
  timeoutMs = 2000,
  label = 'condition',
): Promise<T> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const res = predicate();
    if (res) return res;
    await sleep(10);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

describe('Authoritative Room Server, Timers & Reconnection', () => {
  const serversToClose: GameServer[] = [];
  const socketsToClose: TestClientSocket[] = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    vi.useRealTimers();
    for (const s of socketsToClose.splice(0)) {
      if (s.connected) {
        s.disconnect();
      }
      s.close();
    }
    for (const srv of serversToClose.splice(0)) {
      await srv.close();
    }
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  async function startTestServer(options?: Parameters<typeof createGameServer>[0]) {
    const srv = createGameServer(options);
    serversToClose.push(srv);
    const port = await srv.listen(0, '127.0.0.1');
    return { srv, url: `http://127.0.0.1:${port}` };
  }

  async function connectClient(url: string): Promise<TrackedClient> {
    const socket: TestClientSocket = ioClient(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    socketsToClose.push(socket);

    const views: PlayerView[] = [];
    const errors: Array<{ code: RoomErrorCode; message?: string }> = [];
    const closedEvents: Array<{ reason: 'host_left' | 'idle_timeout' }> = [];

    socket.on('state:update', (view) => {
      views.push(view);
    });
    socket.on('room:error', (err) => {
      errors.push(err);
    });
    socket.on('room:closed', (payload) => {
      closedEvents.push(payload);
    });

    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', (err) => reject(err));
    });

    return {
      socket,
      views,
      errors,
      closedEvents,
      latestView: () => {
        if (views.length === 0) {
          throw new Error('No state:update received yet');
        }
        return views[views.length - 1];
      },
    };
  }

  function createRoomAck(
    client: TrackedClient,
    nickname: string,
    avatar: 'wolf' | 'moon' | 'star' | 'sun' | 'leaf' | 'flame' = 'wolf',
  ): Promise<RoomAck> {
    return new Promise((resolve) => {
      client.socket.emit('room:create', { nickname, avatar }, (res) => resolve(res));
    });
  }

  function joinRoomAck(
    client: TrackedClient,
    code: string,
    nickname: string,
    avatar: 'wolf' | 'moon' | 'star' | 'sun' | 'leaf' | 'flame' = 'moon',
  ): Promise<RoomAck> {
    return new Promise((resolve) => {
      client.socket.emit('room:join', { code, nickname, avatar }, (res) => resolve(res));
    });
  }

  function reconnectAck(
    client: TrackedClient,
    code: string,
    sessionToken: string,
  ): Promise<RoomAck> {
    return new Promise((resolve) => {
      client.socket.emit('room:reconnect', { code, sessionToken }, (res) => resolve(res));
    });
  }

  function emitWithAck<TRes>(
    emitFn: (ack: (res: TRes) => void) => void,
  ): Promise<TRes> {
    return new Promise((resolve) => emitFn(resolve));
  }

  async function setupThreePlayerLobby(
    url: string,
    customDeck?: RoleId[],
  ): Promise<{
    code: string;
    host: TrackedClient;
    g1: TrackedClient;
    g2: TrackedClient;
    tokens: Record<string, { playerId: string; sessionToken: string }>;
  }> {
    const host = await connectClient(url);
    const g1 = await connectClient(url);
    const g2 = await connectClient(url);

    const cAck = await createRoomAck(host, 'Alice', 'wolf');
    if (!cAck.ok) throw new Error(`Create failed: ${cAck.error}`);
    const code = cAck.code;

    const j1 = await joinRoomAck(g1, code, 'Bob', 'moon');
    const j2 = await joinRoomAck(g2, code, 'Cara', 'star');
    if (!j1.ok || !j2.ok) throw new Error('Join failed');

    if (customDeck) {
      const upd = await emitWithAck<ActionAck>((ack) =>
        host.socket.emit('lobby:updateRoles', { deck: customDeck }, ack),
      );
      if (!upd.ok) throw new Error(`Update roles failed: ${upd.error}`);
    }

    g1.socket.emit('lobby:toggleReady');
    g2.socket.emit('lobby:toggleReady');

    await waitFor(
      () => host.latestView().players.every((p) => p.isHost || p.ready),
      2000,
      'all guests ready',
    );

    return {
      code,
      host,
      g1,
      g2,
      tokens: {
        host: { playerId: cAck.playerId, sessionToken: cAck.sessionToken },
        g1: { playerId: j1.playerId, sessionToken: j1.sessionToken },
        g2: { playerId: j2.playerId, sessionToken: j2.sessionToken },
      },
    };
  }

  it('creates rooms with unique 4-letter codes (no I/O) and returns sessionToken', async () => {
    const { url } = await startTestServer();
    const c1 = await connectClient(url);
    const c2 = await connectClient(url);

    const ack1 = await createRoomAck(c1, '  Alice  ', 'wolf');
    const ack2 = await createRoomAck(c2, 'Bob', 'moon');

    expect(ack1.ok).toBe(true);
    expect(ack2.ok).toBe(true);
    if (!ack1.ok || !ack2.ok) return;

    expect(ack1.code).toMatch(VALID_CODE_REGEX);
    expect(ack2.code).toMatch(VALID_CODE_REGEX);
    expect(ack1.code).not.toBe(ack2.code);
    expect(ack1.sessionToken.length).toBeGreaterThan(10);
    expect(ack2.sessionToken.length).toBeGreaterThan(10);

    const view1 = await waitFor(() => c1.views[0], 2000, 'host initial view');
    expect(view1.code).toBe(ack1.code);
    expect(view1.phase).toBe('LOBBY');
    expect(view1.isHost).toBe(true);
    expect(view1.players).toHaveLength(1);
    expect(view1.players[0].nickname).toBe('Alice');
    expect(view1.selectedDeck).toHaveLength(6); // default 3-player deck (3+3)
  });

  it('enforces exact join validation error codes: empty_nickname, wrong_code, dup_nickname, room_full (15/15), game_started', async () => {
    const { url } = await startTestServer();
    const host = await connectClient(url);

    const emptyCreate = await createRoomAck(host, '   ', 'wolf');
    expect(emptyCreate).toEqual({ ok: false, error: 'empty_nickname' });

    const created = await createRoomAck(host, 'HostPlayer', 'wolf');
    if (!created.ok) throw new Error('Expected create ok');
    const code = created.code;

    const tester = await connectClient(url);
    expect(await joinRoomAck(tester, 'ZZZZ', 'ValidName')).toEqual({
      ok: false,
      error: 'wrong_code',
    });
    expect(await joinRoomAck(tester, code, '   ')).toEqual({
      ok: false,
      error: 'empty_nickname',
    });
    expect(await joinRoomAck(tester, code.toLowerCase(), '  hostplayer ')).toEqual({
      ok: false,
      error: 'dup_nickname',
    });

    // Fill room up to 15/15 players
    const guests: TrackedClient[] = [];
    for (let i = 2; i <= 15; i += 1) {
      const g = await connectClient(url);
      guests.push(g);
      const j = await joinRoomAck(g, code, `Player${i}`, 'star');
      expect(j.ok).toBe(true);
    }

    await waitFor(
      () => host.latestView().players.length === 15 && host.latestView(),
      2000,
      '15 players joined',
    );
    // Default deck should auto-adjust to 15 + 3 = 18 cards
    expect(host.latestView().selectedDeck).toHaveLength(18);

    // 16th player rejected with room_full
    const overflow = await connectClient(url);
    expect(await joinRoomAck(overflow, code, 'Player16', 'flame')).toEqual({
      ok: false,
      error: 'room_full',
    });

    // Ready all guests and start game -> late join fails with game_started
    for (const g of guests) {
      g.socket.emit('lobby:toggleReady');
    }
    await waitFor(
      () => host.latestView().players.every((p) => p.isHost || p.ready),
      2000,
      '14 guests ready',
    );

    const startRes = await emitWithAck<ActionAck>((ack) =>
      host.socket.emit('lobby:startGame', ack),
    );
    expect(startRes).toEqual({ ok: true });

    const lateJoiner = await connectClient(url);
    // Even if a guest leaves/room had <15, active round rejects with game_started;
    // let's also verify on a 3-player active room directly below!
    expect(await joinRoomAck(lateJoiner, code, 'LatePlayer', 'leaf')).toEqual({
      ok: false,
      error: 'game_started',
    });
  });

  it('rejects join with game_started on a non-full active room and validates lobby start preconditions', async () => {
    const { url } = await startTestServer();
    const host = await connectClient(url);
    const g1 = await connectClient(url);
    const g2 = await connectClient(url);

    const cAck = await createRoomAck(host, 'Alice');
    if (!cAck.ok) throw new Error('create failed');
    const code = cAck.code;

    // < 3 players -> min_players
    expect(
      await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:startGame', ack)),
    ).toEqual({ ok: false, error: 'min_players' });

    await joinRoomAck(g1, code, 'Bob');
    await joinRoomAck(g2, code, 'Cara');

    // Non-host -> unauthorized
    expect(
      await emitWithAck<ActionAck>((ack) => g1.socket.emit('lobby:startGame', ack)),
    ).toEqual({ ok: false, error: 'unauthorized' });

    // Guest not ready -> not_ready
    expect(
      await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:startGame', ack)),
    ).toEqual({ ok: false, error: 'not_ready' });

    // Invalid deck update -> invalid_deck
    expect(
      await emitWithAck<ActionAck>((ack) =>
        host.socket.emit('lobby:updateRoles', { deck: ['werewolf', 'seer'] }, ack),
      ),
    ).toEqual({ ok: false, error: 'invalid_deck' });

    // Ready and start
    g1.socket.emit('lobby:toggleReady');
    g2.socket.emit('lobby:toggleReady');
    await waitFor(
      () => host.latestView().players.every((p) => p.isHost || p.ready),
      2000,
      'guests ready',
    );
    expect(
      await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:startGame', ack)),
    ).toEqual({ ok: true });

    const intruder = await connectClient(url);
    expect(await joinRoomAck(intruder, code, 'Dave')).toEqual({
      ok: false,
      error: 'game_started',
    });
  });

  it('emits room:closed (host_left) to all guests when host leaves in Lobby and auto-adjusts deck when guest leaves', async () => {
    const { url } = await startTestServer();
    const host = await connectClient(url);
    const g1 = await connectClient(url);
    const g2 = await connectClient(url);
    const g3 = await connectClient(url);

    const created = await createRoomAck(host, 'Alice');
    if (!created.ok) throw new Error('create failed');
    const code = created.code;

    await joinRoomAck(g1, code, 'Bob');
    await joinRoomAck(g2, code, 'Cara');
    await joinRoomAck(g3, code, 'Dan');

    await waitFor(
      () => host.latestView().selectedDeck.length === 7 && host.latestView(),
      2000,
      '4-player auto deck',
    );

    // Guest leaves -> deck returns to 6 cards (3 players + 3 centre)
    g3.socket.emit('room:leave');
    await waitFor(
      () => host.latestView().players.length === 3 && host.latestView().selectedDeck.length === 6,
      2000,
      '3-player auto deck after guest leave',
    );

    // Host leaves -> remaining guests receive room:closed('host_left') and CLOSED PlayerView
    host.socket.emit('room:leave');
    await waitFor(
      () => g1.closedEvents.length > 0 && g2.closedEvents.length > 0,
      2000,
      'guests received room:closed',
    );
    expect(g1.closedEvents[0]).toEqual({ reason: 'host_left' });
    expect(g2.closedEvents[0]).toEqual({ reason: 'host_left' });
    expect(g1.latestView().phase).toBe('CLOSED');
    expect(g1.latestView().closedReason).toBe('host_left');
  });

  it('Review Focus #1: reconnects dropped player mid-NIGHT and mid-DISCUSS with exact seat and PlayerView', async () => {
    const { url } = await startTestServer({
      stepDurationMs: 120,
      discussionDurationMs: 5000,
    });
    const passiveAndSeerDeck: RoleId[] = [
      'seer',
      'villager',
      'villager',
      'werewolf',
      'werewolf',
      'tanner',
    ];
    const { code, host, g1, g2, tokens } = await setupThreePlayerLobby(url, passiveAndSeerDeck);

    const startRes = await emitWithAck<ActionAck>((ack) =>
      host.socket.emit('lobby:startGame', ack),
    );
    expect(startRes).toEqual({ ok: true });

    await waitFor(() => host.latestView().phase === 'REVEAL', 2000, 'reveal phase');
    host.socket.emit('reveal:markReady');
    g1.socket.emit('reveal:markReady');
    g2.socket.emit('reveal:markReady');

    await waitFor(
      () =>
        host.latestView().phase === 'NIGHT' &&
        g1.latestView().phase === 'NIGHT' &&
        g2.latestView().phase === 'NIGHT',
      2000,
      'night phase',
    );

    // Drop g1 mid-NIGHT
    const g1OriginalSeat = g1.latestView().players.find((p) => p.id === tokens.g1.playerId)!.seatIndex;
    g1.socket.disconnect();
    await waitFor(
      () => !host.latestView().players.find((p) => p.id === tokens.g1.playerId)?.connected,
      2000,
      'g1 marked disconnected',
    );

    // Reconnect g1 on a brand-new socket using room:reconnect
    const g1Reconnected = await connectClient(url);
    const recNight = await reconnectAck(g1Reconnected, code, tokens.g1.sessionToken);
    expect(recNight).toEqual({
      ok: true,
      code,
      playerId: tokens.g1.playerId,
      sessionToken: tokens.g1.sessionToken,
    });

    const restoredNightView = await waitFor(
      () => g1Reconnected.views[g1Reconnected.views.length - 1],
      2000,
      'restored night view',
    );
    expect(restoredNightView.myPlayerId).toBe(tokens.g1.playerId);
    expect(
      restoredNightView.players.find((p) => p.id === tokens.g1.playerId)?.seatIndex,
    ).toBe(g1OriginalSeat);
    expect(restoredNightView.players.find((p) => p.id === tokens.g1.playerId)?.connected).toBe(
      true,
    );

    // Wait for Night step (120ms) to expire and enter DISCUSS
    await waitFor(() => host.latestView().phase === 'DISCUSS', 2000, 'discuss phase');

    // Drop g2 mid-DISCUSS and reconnect
    g2.socket.disconnect();
    await waitFor(
      () => !host.latestView().players.find((p) => p.id === tokens.g2.playerId)?.connected,
      2000,
      'g2 marked disconnected in discuss',
    );

    const g2Reconnected = await connectClient(url);
    const recDiscuss = await reconnectAck(g2Reconnected, code, tokens.g2.sessionToken);
    expect(recDiscuss).toEqual({
      ok: true,
      code,
      playerId: tokens.g2.playerId,
      sessionToken: tokens.g2.sessionToken,
    });

    const restoredDiscussView = await waitFor(
      () => g2Reconnected.views[g2Reconnected.views.length - 1],
      2000,
      'restored discuss view',
    );
    expect(restoredDiscussView.phase).toBe('DISCUSS');
    expect(restoredDiscussView.myPlayerId).toBe(tokens.g2.playerId);
    expect(restoredDiscussView.discussionEndsAt).toBeTypeOf('number');
  });

  it('Review Focus #2: emits strictly zero-leak per-player state:update payloads during REVEAL, NIGHT, DISCUSS, and VOTE', async () => {
    const { url } = await startTestServer({
      stepDurationMs: 120,
      discussionDurationMs: 5000,
    });
    const deck: RoleId[] = [
      'werewolf',
      'seer',
      'villager',
      'robber',
      'troublemaker',
      'tanner',
    ];
    const { host, g1, g2 } = await setupThreePlayerLobby(url, deck);

    await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:startGame', ack));
    await waitFor(
      () =>
        host.latestView().phase === 'REVEAL' &&
        g1.latestView().phase === 'REVEAL' &&
        g2.latestView().phase === 'REVEAL',
      2000,
      'all clients reveal',
    );

    const revealClients = [host, g1, g2];
    const assignedRoles = revealClients.map((c) => c.latestView().reveal!.myRole);

    // Each player's REVEAL payload must never contain another player's secret role (when distinct)
    for (let i = 0; i < revealClients.length; i += 1) {
      const payloadWithoutDeck = JSON.stringify({
        ...revealClients[i].latestView(),
        selectedDeck: [],
      });
      for (let j = 0; j < revealClients.length; j += 1) {
        if (i !== j && assignedRoles[j] !== assignedRoles[i]) {
          expect(payloadWithoutDeck).not.toContain(assignedRoles[j]);
        }
      }
    }

    host.socket.emit('reveal:markReady');
    g1.socket.emit('reveal:markReady');
    g2.socket.emit('reveal:markReady');

    await waitFor(
      () =>
        host.latestView().phase === 'NIGHT' &&
        g1.latestView().phase === 'NIGHT' &&
        g2.latestView().phase === 'NIGHT',
      2000,
      'all clients night',
    );

    // During NIGHT, only the player whose turn it is receives activeRole & knowledge
    const nightViews = [host.latestView(), g1.latestView(), g2.latestView()];
    const activeClients = nightViews.filter((v) => v.night?.isMyTurn);
    const waitingClients = nightViews.filter((v) => !v.night?.isMyTurn);
    for (const w of waitingClients) {
      expect(w.night?.activeRole).toBeNull();
      expect(w.night?.knowledge).toBeNull();
    }
    for (const a of activeClients) {
      expect(a.night?.activeRole).not.toBeNull();
    }

    await waitFor(() => host.latestView().phase === 'DISCUSS', 3000, 'discuss');
    host.socket.emit('discuss:endEarly');
    await waitFor(() => host.latestView().phase === 'VOTE', 2000, 'vote');

    // Submit host vote for g1 -> g1 and g2 must NOT see who host voted for
    const g1Id = g1.latestView().myPlayerId;
    const hostId = host.latestView().myPlayerId;
    await emitWithAck<ActionAck>((ack) =>
      host.socket.emit('vote:submit', { targetPlayerId: g1Id }, ack),
    );
    await waitFor(() => g1.latestView().vote?.submittedCount === 1, 2000, 'vote count 1');

    expect(host.latestView().vote?.myTargetId).toBe(g1Id);
    expect(g1.latestView().vote?.myTargetId).toBeNull();
    expect(g2.latestView().vote?.myTargetId).toBeNull();
    expect(JSON.stringify(g2.latestView().vote)).not.toContain(hostId);
  });

  it('Review Focus #3: anti-telltale Night timer never advances on hideScreen or early action, and centre-role steps wait the full 10s', async () => {
    vi.useFakeTimers();
    const emitted: Record<string, PlayerView[]> = {};
    const transport: TransportSink = {
      emitToSocket: (socketId, event, payload) => {
        if (event === 'state:update') {
          emitted[socketId] = emitted[socketId] ?? [];
          emitted[socketId].push(payload as PlayerView);
        }
      },
      disconnectSocket: () => {},
    };

    const roomManager = new RoomManager({
      now: () => Date.now(),
    });
    // Deterministic deck: [p1=seer, p2=villager, p3=villager], centre=[werewolf, drunk, tanner]
    // Notice werewolf and drunk are BOTH in the centre (0 active players)!
    const controller = new GameController(roomManager, transport, {
      stepDurationMs: 10_000,
      discussionDurationMs: 300_000,
      rng: () => 0,
      now: () => Date.now(),
    });

    const latest = (socketId: string): PlayerView => {
      const list = emitted[socketId] ?? [];
      return list[list.length - 1];
    };

    const cHost = controller.handleCreateRoom('sock-1', { nickname: 'Alice', avatar: 'wolf' });
    if (!cHost.ok) throw new Error('create failed');
    const code = cHost.code;
    controller.handleJoinRoom('sock-2', { code, nickname: 'Bob', avatar: 'moon' });
    controller.handleJoinRoom('sock-3', { code, nickname: 'Cara', avatar: 'star' });

    const deck: RoleId[] = ['werewolf', 'seer', 'drunk', 'villager', 'villager', 'tanner'];
    // With rng=() => 0 on ['werewolf', 'seer', 'drunk', 'villager', 'villager', 'tanner']:
    // p1='seer', p2='drunk', p3='villager', centre=['villager', 'tanner', 'werewolf']
    expect(controller.handleUpdateRoles('sock-1', { deck })).toEqual({ ok: true });
    controller.handleToggleReady('sock-2');
    controller.handleToggleReady('sock-3');
    expect(controller.handleStartGame('sock-1')).toEqual({ ok: true });

    expect(latest('sock-1').reveal?.myRole).toBe('seer');
    expect(latest('sock-2').reveal?.myRole).toBe('drunk');
    expect(latest('sock-3').reveal?.myRole).toBe('villager');

    controller.handleRevealReady('sock-1');
    controller.handleRevealReady('sock-2');
    controller.handleRevealReady('sock-3');

    // Step 0 is Werewolf (sitting in the centre: 0 active players!)
    const step0 = latest('sock-1').night!;
    expect(step0.stepIndex).toBe(0);
    expect(step0.totalSteps).toBe(3); // werewolf, seer, drunk
    expect(latest('sock-1').night?.isMyTurn).toBe(false);
    expect(latest('sock-2').night?.isMyTurn).toBe(false);
    expect(latest('sock-3').night?.isMyTurn).toBe(false);

    // Calling hideScreen during a centre-role step hides only that socket and does NOT advance early
    await vi.advanceTimersByTimeAsync(2_000);
    const countBeforeHide = emitted['sock-2'].length;
    controller.handleHideScreen('sock-1');
    expect(latest('sock-1').night?.screenHidden).toBe(true);
    expect(emitted['sock-2'].length).toBe(countBeforeHide);
    expect(latest('sock-1').night?.stepIndex).toBe(0);

    // Even at 9,999 ms, centre-role step MUST still wait the full 10s
    await vi.advanceTimersByTimeAsync(7_999);
    expect(latest('sock-1').night?.stepIndex).toBe(0);

    // At exactly 10,000 ms, stepIndex advances to 1 (Seer = sock-1)
    await vi.advanceTimersByTimeAsync(1);
    expect(latest('sock-1').night?.stepIndex).toBe(1);
    expect(latest('sock-1').night?.isMyTurn).toBe(true);
    expect(latest('sock-1').night?.activeRole).toBe('seer');

    // Seer acts early at t=1s and immediately calls hideScreen -> still waits full 10s!
    await vi.advanceTimersByTimeAsync(1_000);
    const sock2CountBeforeSeer = emitted['sock-2'].length;
    expect(
      controller.handleSubmitNightAction('sock-1', {
        type: 'seer_centre',
        centreIndices: [0, 2],
      }),
    ).toEqual({ ok: true });
    expect(latest('sock-1').night?.knowledge?.peekedCentre).toEqual([
      { centreIndex: 0, role: 'villager' },
      { centreIndex: 2, role: 'werewolf' },
    ]);
    controller.handleHideScreen('sock-1');
    expect(latest('sock-1').night?.screenHidden).toBe(true);
    expect(latest('sock-1').night?.knowledge).toBeNull();
    expect(latest('sock-1').night?.activeRole).toBeNull();
    expect(emitted['sock-2'].length).toBe(sock2CountBeforeSeer);

    await vi.advanceTimersByTimeAsync(8_999);
    expect(latest('sock-1').night?.stepIndex).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(latest('sock-1').night?.stepIndex).toBe(2);
    expect(latest('sock-2').night?.isMyTurn).toBe(true);
    expect(latest('sock-2').night?.activeRole).toBe('drunk');

    // Step 2 (Drunk) does NOT submit an action -> full 10s timeout auto-resolves Drunk swap before DISCUSS
    await vi.advanceTimersByTimeAsync(9_999);
    expect(latest('sock-1').phase).toBe('NIGHT');
    await vi.advanceTimersByTimeAsync(1);
    expect(latest('sock-1').phase).toBe('DISCUSS');
    expect(latest('sock-1').discussionEndsAt).toBe(Date.now() + 300_000);

    // Discussion lasts full 5 minutes (300_000ms) unless Host ends early
    await vi.advanceTimersByTimeAsync(299_999);
    expect(latest('sock-1').phase).toBe('DISCUSS');
    await vi.advanceTimersByTimeAsync(1);
    expect(latest('sock-1').phase).toBe('VOTE');

    // Finish votes and verify Drunk timeout auto-swap was recorded in overnightLog
    const p1Id = latest('sock-1').myPlayerId;
    const p2Id = latest('sock-2').myPlayerId;
    expect(controller.handleVoteSubmit('sock-1', { targetPlayerId: p2Id })).toEqual({ ok: true });
    expect(controller.handleVoteSubmit('sock-2', { targetPlayerId: p1Id })).toEqual({ ok: true });
    expect(controller.handleVoteSubmit('sock-3', { targetPlayerId: p1Id })).toEqual({ ok: true });

    const results = latest('sock-1').results!;
    expect(results.overnightLog.some((ev) => ev.kind === 'drunk_swap' && ev.actorId === p2Id)).toBe(
      true,
    );

    controller.close();
    roomManager.close();
  });

  it('Review Focus #3 (Socket.IO): early hideScreen / action / centre-role step waits full step timer over real Socket.IO', async () => {
    // Use real sockets with fast 150ms step timer to confirm real-time anti-telltale timer behavior end-to-end
    const { url } = await startTestServer({
      stepDurationMs: 150,
      discussionDurationMs: 5_000,
    });
    // Only 1 active role ('seer') + 5 passive roles: if seer lands in centre OR on a player,
    // either way we verify hideScreen / action does not shorten the 150ms timer!
    const deck: RoleId[] = [
      'seer',
      'villager',
      'villager',
      'villager',
      'tanner',
      'hunter',
    ];
    const { host, g1, g2 } = await setupThreePlayerLobby(url, deck);

    await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:startGame', ack));
    await waitFor(() => host.latestView().phase === 'REVEAL', 2000, 'reveal');
    host.socket.emit('reveal:markReady');
    g1.socket.emit('reveal:markReady');
    g2.socket.emit('reveal:markReady');

    await waitFor(() => host.latestView().phase === 'NIGHT', 2000, 'night');
    const nightStartedAt = Date.now();

    const activeClient = [host, g1, g2].find((c) => c.latestView().night?.isMyTurn);
    if (activeClient) {
      await emitWithAck<ActionAck>((ack) =>
        activeClient.socket.emit('night:submitAction', { type: 'seer_centre', centreIndices: [0, 1] }, ack),
      );
      activeClient.socket.emit('night:hideScreen');
      await waitFor(() => activeClient.latestView().night?.screenHidden === true, 1000, 'hidden');
    } else {
      // Even when Seer is in the centre, clicking hideScreen on any player must not advance early
      host.socket.emit('night:hideScreen');
      await waitFor(() => host.latestView().night?.screenHidden === true, 1000, 'hidden');
    }

    // Immediately after hideScreen, still in NIGHT
    expect(host.latestView().phase).toBe('NIGHT');

    await waitFor(() => host.latestView().phase === 'DISCUSS', 2000, 'discuss after step timer');
    expect(Date.now() - nightStartedAt).toBeGreaterThanOrEqual(120);
  });

  it('Review Focus #5: handles simultaneous final vote:submit and double-clicked lobby:startGame / results:playAgain idempotently', async () => {
    const { url } = await startTestServer({
      stepDurationMs: 40,
      discussionDurationMs: 5_000,
    });
    const passiveDeck: RoleId[] = [
      'villager',
      'villager',
      'villager',
      'villager',
      'tanner',
      'hunter',
    ];
    const { host, g1, g2, tokens } = await setupThreePlayerLobby(url, passiveDeck);

    // Double-click lobby:startGame simultaneously
    const [startA, startB] = await Promise.all([
      emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:startGame', ack)),
      emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:startGame', ack)),
    ]);
    expect(startA).toEqual({ ok: true });
    expect(startB.ok).toBe(false);

    await waitFor(() => host.latestView().phase === 'REVEAL', 2000, 'reveal');
    expect(host.latestView().roundNumber).toBe(1);

    host.socket.emit('reveal:markReady');
    g1.socket.emit('reveal:markReady');
    g2.socket.emit('reveal:markReady');

    // Passive deck skips empty Night straight to DISCUSS
    await waitFor(() => host.latestView().phase === 'DISCUSS', 2000, 'discuss');

    // Guest cannot end discussion early
    g1.socket.emit('discuss:endEarly');
    await sleep(40);
    expect(host.latestView().phase).toBe('DISCUSS');

    // Host double-clicks discuss:endEarly
    host.socket.emit('discuss:endEarly');
    host.socket.emit('discuss:endEarly');
    await waitFor(() => host.latestView().phase === 'VOTE', 2000, 'vote');

    // g1 and g2 vote first; then host fires TWO simultaneous final vote:submit calls
    await emitWithAck<ActionAck>((ack) =>
      g1.socket.emit('vote:submit', { targetPlayerId: tokens.host.playerId }, ack),
    );
    await emitWithAck<ActionAck>((ack) =>
      g2.socket.emit('vote:submit', { targetPlayerId: tokens.host.playerId }, ack),
    );

    const [voteA, voteB] = await Promise.all([
      emitWithAck<ActionAck>((ack) =>
        host.socket.emit('vote:submit', { targetPlayerId: tokens.g1.playerId }, ack),
      ),
      emitWithAck<ActionAck>((ack) =>
        host.socket.emit('vote:submit', { targetPlayerId: tokens.g1.playerId }, ack),
      ),
    ]);
    expect(voteA).toEqual({ ok: true });
    expect(voteB).toEqual({ ok: true });

    await waitFor(() => host.latestView().phase === 'RESULTS', 2000, 'results');
    const results = host.latestView().results!;
    const totalVotes = Object.values(results.voteCounts).reduce((a, b) => a + b, 0);
    expect(totalVotes).toBe(3); // Never double-counted
    expect(results.voteCounts[tokens.host.playerId]).toBe(2);
    expect(results.voteCounts[tokens.g1.playerId]).toBe(1);

    // Double-click results:playAgain
    const [againA, againB] = await Promise.all([
      emitWithAck<ActionAck>((ack) => host.socket.emit('results:playAgain', ack)),
      emitWithAck<ActionAck>((ack) => host.socket.emit('results:playAgain', ack)),
    ]);
    expect(againA).toEqual({ ok: true });
    expect(againB).toEqual({ ok: true });

    await waitFor(() => host.latestView().phase === 'LOBBY', 2000, 'back in lobby');
    expect(host.latestView().roundNumber).toBe(1);
    expect(host.latestView().players.find((p) => p.id === tokens.g1.playerId)?.ready).toBe(false);
    expect(host.latestView().players.find((p) => p.id === tokens.g2.playerId)?.ready).toBe(false);
  });

  it('auto-cleans idle rooms after idleTimeoutMs and serves static SPA in production mode', async () => {
    vi.useFakeTimers();
    const emitted: Array<{ socketId: string; event: string; payload: unknown }> = [];
    const roomManager = new RoomManager({
      idleTimeoutMs: 2 * 60 * 60 * 1000,
      now: () => Date.now(),
    });
    const controller = new GameController(
      roomManager,
      {
        emitToSocket: (socketId, event, payload) => {
          emitted.push({ socketId, event, payload });
        },
        disconnectSocket: () => {},
      },
      { now: () => Date.now() },
    );

    const created = controller.handleCreateRoom('sock-host', { nickname: 'Alice', avatar: 'wolf' });
    if (!created.ok) throw new Error('create failed');
    const code = created.code;

    // 1h59m59s later: still alive
    await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000 - 1000);
    expect(roomManager.getRoom(code)).toBeDefined();

    // 1s later (full 2h idle): room closes and cleans up
    await vi.advanceTimersByTimeAsync(1000);
    expect(roomManager.getRoom(code)).toBeUndefined();
    expect(
      emitted.some(
        (e) =>
          e.event === 'room:closed' &&
          (e.payload as { reason: string }).reason === 'idle_timeout',
      ),
    ).toBe(true);

    controller.close();
    roomManager.close();
    vi.useRealTimers();

    // Also verify Express static & SPA fallback serving
    const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'howling-dist-'));
    tempDirs.push(tmpDist);
    fs.writeFileSync(path.join(tmpDist, 'index.html'), '<html><body>HowlingSPA</body></html>');

    const { url } = await startTestServer({
      serveStatic: true,
      clientDistDir: tmpDist,
    });
    const healthRes = await fetch(`${url}/health`);
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({ ok: true });

    const spaRes = await fetch(`${url}/some/deep/link`);
    expect(spaRes.status).toBe(200);
    expect(await spaRes.text()).toContain('HowlingSPA');
  });

  it('handles reconnect errors, stale disconnect race after reconnect, and custom deck auto-adjustment + results leave', async () => {
    const { url } = await startTestServer({
      stepDurationMs: 40,
      discussionDurationMs: 5_000,
    });
    const host = await connectClient(url);
    const g1 = await connectClient(url);
    const g2 = await connectClient(url);

    const cAck = await createRoomAck(host, 'Alice');
    if (!cAck.ok) throw new Error('create failed');
    const code = cAck.code;
    const j1 = await joinRoomAck(g1, code, 'Bob');
    const j2 = await joinRoomAck(g2, code, 'Cara');
    if (!j1.ok || !j2.ok) throw new Error('join failed');

    // Host sets a custom 6-card deck for 3 players
    const customSix: RoleId[] = [
      'werewolf',
      'werewolf',
      'villager',
      'villager',
      'tanner',
      'hunter',
    ];
    expect(
      await emitWithAck<ActionAck>((ack) =>
        host.socket.emit('lobby:updateRoles', { deck: customSix }, ack),
      ),
    ).toEqual({ ok: true });

    // Non-host cannot update roles
    expect(
      await emitWithAck<ActionAck>((ack) =>
        g1.socket.emit('lobby:updateRoles', { deck: customSix }, ack),
      ),
    ).toEqual({ ok: false, error: 'unauthorized' });

    // 4th player joins -> deck size 6 no longer matches 4 + 3 = 7, so auto-adjusts to default 7-card deck
    const g3 = await connectClient(url);
    const j3 = await joinRoomAck(g3, code, 'Dan');
    if (!j3.ok) throw new Error('join 4 failed');
    await waitFor(
      () => host.latestView().players.length === 4 && host.latestView().selectedDeck.length === 7,
      2000,
      'auto-adjusted 7-card deck',
    );

    // Invalid reconnect errors
    const tester = await connectClient(url);
    expect(await reconnectAck(tester, 'ZZZZ', j1.sessionToken)).toEqual({
      ok: false,
      error: 'wrong_code',
    });
    expect(await reconnectAck(tester, code, 'bad-token')).toEqual({
      ok: false,
      error: 'unauthorized',
    });

    // Reconnect g1 on a new socket BEFORE old g1 socket disconnects -> old disconnect must not mark g1 offline!
    const g1New = await connectClient(url);
    expect(await reconnectAck(g1New, code, j1.sessionToken)).toEqual({
      ok: true,
      code,
      playerId: j1.playerId,
      sessionToken: j1.sessionToken,
    });
    g1.socket.disconnect();
    await sleep(40);
    expect(host.latestView().players.find((p) => p.id === j1.playerId)?.connected).toBe(true);

    // Ready all and play passive deck through to RESULTS
    expect(
      await emitWithAck<ActionAck>((ack) =>
        host.socket.emit(
          'lobby:updateRoles',
          { deck: ['villager', 'villager', 'villager', 'villager', 'villager', 'tanner', 'hunter'] },
          ack,
        ),
      ),
    ).toEqual({ ok: true });
    g1New.socket.emit('lobby:toggleReady');
    g2.socket.emit('lobby:toggleReady');
    g3.socket.emit('lobby:toggleReady');
    await waitFor(
      () => host.latestView().players.every((p) => p.isHost || p.ready),
      2000,
      'all ready',
    );
    await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:startGame', ack));
    await waitFor(() => host.latestView().phase === 'REVEAL', 2000, 'reveal');
    host.socket.emit('reveal:markReady');
    g1New.socket.emit('reveal:markReady');
    g2.socket.emit('reveal:markReady');
    g3.socket.emit('reveal:markReady');
    await waitFor(() => host.latestView().phase === 'DISCUSS', 2000, 'discuss');
    host.socket.emit('discuss:endEarly');
    await waitFor(() => host.latestView().phase === 'VOTE', 2000, 'vote');

    // Reject self-vote and changing a locked vote
    expect(
      await emitWithAck<ActionAck>((ack) =>
        host.socket.emit('vote:submit', { targetPlayerId: cAck.playerId }, ack),
      ),
    ).toEqual({ ok: false, error: 'invalid_action' });
    expect(
      await emitWithAck<ActionAck>((ack) =>
        host.socket.emit('vote:submit', { targetPlayerId: j1.playerId }, ack),
      ),
    ).toEqual({ ok: true });
    expect(
      await emitWithAck<ActionAck>((ack) =>
        host.socket.emit('vote:submit', { targetPlayerId: j2.playerId }, ack),
      ),
    ).toEqual({ ok: false, error: 'invalid_action' });

    await emitWithAck<ActionAck>((ack) =>
      g1New.socket.emit('vote:submit', { targetPlayerId: cAck.playerId }, ack),
    );
    await emitWithAck<ActionAck>((ack) =>
      g2.socket.emit('vote:submit', { targetPlayerId: cAck.playerId }, ack),
    );
    await emitWithAck<ActionAck>((ack) =>
      g3.socket.emit('vote:submit', { targetPlayerId: cAck.playerId }, ack),
    );
    await waitFor(() => host.latestView().phase === 'RESULTS', 2000, 'results');

    // g3 leaves in RESULTS -> stays visible during RESULTS, then removed when host clicks playAgain
    g3.socket.emit('room:leave');
    await waitFor(
      () => !host.latestView().players.find((p) => p.id === j3.playerId)?.connected,
      2000,
      'g3 disconnected in results',
    );
    await emitWithAck<ActionAck>((ack) => host.socket.emit('results:playAgain', ack));
    await waitFor(
      () => host.latestView().phase === 'LOBBY' && host.latestView().players.length === 3,
      2000,
      'back in lobby with 3 players',
    );
    expect(host.latestView().selectedDeck).toHaveLength(6);

    // Host leaves -> reconnect returns host_left
    host.socket.emit('room:leave');
    await waitFor(() => g1New.closedEvents.length > 0, 2000, 'host closed');
    const afterClose = await connectClient(url);
    expect(await reconnectAck(afterClose, code, j1.sessionToken)).toEqual({
      ok: false,
      error: 'host_left',
    });
  });

  const PASSIVE_DECK: RoleId[] = [
    'villager',
    'villager',
    'villager',
    'werewolf',
    'tanner',
    'hunter',
  ];

  async function startRound(host: TrackedClient) {
    const ack = await emitWithAck<ActionAck>((done) => host.socket.emit('lobby:startGame', done));
    expect(ack).toEqual({ ok: true });
    await waitFor(() => host.latestView().phase === 'REVEAL', 2000, 'reveal');
  }

  async function startVote(clients: TrackedClient[]) {
    await startRound(clients[0]);
    for (const c of clients) c.socket.emit('reveal:markReady');
    await waitFor(() => clients[0].latestView().phase === 'DISCUSS', 2000, 'discuss');
    clients[0].socket.emit('discuss:endEarly');
    await waitFor(() => clients.every((c) => c.latestView().phase === 'VOTE'), 2000, 'vote');
  }

  function vote(client: TrackedClient, targetPlayerId: string) {
    return emitWithAck<ActionAck>((ack) =>
      client.socket.emit('vote:submit', { targetPlayerId }, ack),
    );
  }

  it('frees a lobby seat once a disconnected guest exceeds the grace period, but never the host', async () => {
    const { url } = await startTestServer({ lobbyGraceMs: 60 });
    const { code, host, g1, g2, tokens } = await setupThreePlayerLobby(url);

    g1.socket.disconnect();
    await waitFor(() => host.latestView().players.length === 2, 2000, 'ghost removed');
    expect(host.latestView().players.map((p) => p.nickname)).toEqual(['Alice', 'Cara']);
    const back = await connectClient(url);
    expect(await reconnectAck(back, code, tokens.g1.sessionToken)).toEqual({
      ok: false,
      error: 'unauthorized',
    });

    host.socket.disconnect();
    await sleep(120);
    expect(g2.latestView().players.map((p) => p.nickname)).toEqual(['Alice', 'Cara']);
  });

  it('gives a disconnected guest their lobby seat back when they rejoin with the same nickname', async () => {
    const { url } = await startTestServer();
    const { code, host, g1, tokens } = await setupThreePlayerLobby(url);

    const again = await connectClient(url);
    expect(await joinRoomAck(again, code, 'bob')).toEqual({ ok: false, error: 'dup_nickname' });

    g1.socket.disconnect();
    await waitFor(() => host.latestView().players.some((p) => !p.connected), 2000, 'g1 away');
    const ack = await joinRoomAck(again, code, 'bob');
    expect(ack).toMatchObject({ ok: true, playerId: tokens.g1.playerId });
    expect(ack.ok && ack.sessionToken).not.toBe(tokens.g1.sessionToken);
    await waitFor(() => host.latestView().players.every((p) => p.connected), 2000, 'g1 back');
    expect(host.latestView().players).toHaveLength(3);
  });

  it('refuses to start while a ready guest is disconnected', async () => {
    const { url } = await startTestServer();
    const { host, g1 } = await setupThreePlayerLobby(url);
    g1.socket.disconnect();
    await waitFor(() => host.latestView().players.some((p) => !p.connected), 2000, 'g1 away');
    expect(
      await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:startGame', ack)),
    ).toEqual({ ok: false, error: 'not_ready' });
  });

  it('refuses an onlyIfAway reconnect while the seat is online and allows it once away', async () => {
    const { url } = await startTestServer();
    const { code, host, g1, tokens } = await setupThreePlayerLobby(url);
    const tab = await connectClient(url);
    const restore = () =>
      emitWithAck<RoomAck>((ack) =>
        tab.socket.emit(
          'room:reconnect',
          { code, sessionToken: tokens.g1.sessionToken, onlyIfAway: true },
          ack,
        ),
      );
    expect(await restore()).toEqual({ ok: false, error: 'seat_active' });
    g1.socket.disconnect();
    await waitFor(() => host.latestView().players.some((p) => !p.connected), 2000, 'g1 away');
    expect(await restore()).toMatchObject({ ok: true, playerId: tokens.g1.playerId });
  });

  it('finishes voting without a player who left and never came back', async () => {
    const { url } = await startTestServer({ roundGraceMs: 150, stepDurationMs: 20 });
    const { host, g1, g2, tokens } = await setupThreePlayerLobby(url, PASSIVE_DECK);
    await startVote([host, g1, g2]);

    g2.socket.disconnect();
    await vote(host, tokens.g1.playerId);
    await vote(g1, tokens.host.playerId);
    expect(host.latestView().phase).toBe('VOTE');

    await waitFor(() => host.latestView().phase === 'RESULTS', 2000, 'results without g2');
    expect(host.latestView().results?.votes).toEqual({
      [tokens.host.playerId]: tokens.g1.playerId,
      [tokens.g1.playerId]: tokens.host.playerId,
    });
  });

  it('keeps waiting for a voter who reconnects within the grace period', async () => {
    const { url } = await startTestServer({ roundGraceMs: 150, stepDurationMs: 20 });
    const { code, host, g1, g2, tokens } = await setupThreePlayerLobby(url, PASSIVE_DECK);
    await startVote([host, g1, g2]);
    g2.socket.disconnect();
    await vote(host, tokens.g1.playerId);
    await vote(g1, tokens.host.playerId);

    const g2Back = await connectClient(url);
    expect((await reconnectAck(g2Back, code, tokens.g2.sessionToken)).ok).toBe(true);
    await sleep(250);
    expect(host.latestView().phase).toBe('VOTE');
    await vote(g2Back, tokens.g1.playerId);
    await waitFor(() => host.latestView().phase === 'RESULTS', 2000, 'results');
    expect(host.latestView().results?.voteCounts[tokens.g1.playerId]).toBe(2);
  });

  it('continues from Reveal without a player who left', async () => {
    const { url } = await startTestServer({ roundGraceMs: 80, stepDurationMs: 20 });
    const { host, g1, g2 } = await setupThreePlayerLobby(url, PASSIVE_DECK);
    await startRound(host);
    g2.socket.disconnect();
    host.socket.emit('reveal:markReady');
    g1.socket.emit('reveal:markReady');
    await waitFor(() => host.latestView().phase === 'DISCUSS', 2000, 'moved past reveal');
  });

  it('lets only the host set the vote mode, and shares votes live in open mode', async () => {
    const { url } = await startTestServer({ stepDurationMs: 20 });
    const { host, g1, g2, tokens } = await setupThreePlayerLobby(url, PASSIVE_DECK);
    const setMode = (client: TrackedClient) =>
      emitWithAck<ActionAck>((ack) =>
        client.socket.emit('lobby:updateVoteMode', { voteMode: 'open' }, ack),
      );
    expect(await setMode(g1)).toEqual({ ok: false, error: 'unauthorized' });
    expect(await setMode(host)).toEqual({ ok: true });
    await startVote([host, g1, g2]);

    await vote(host, tokens.g1.playerId);
    await waitFor(() => g2.latestView().vote?.submittedCount === 1, 2000, 'first vote');
    expect(g2.latestView().vote?.openVotes).toEqual({
      [tokens.host.playerId]: tokens.g1.playerId,
    });
  });
});
