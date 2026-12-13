import { afterEach, describe, expect, it } from 'vitest';
import { io as ioClient, type Socket } from 'socket.io-client';
import type {
  ActionAck,
  AvatarId,
  ClientToServerEvents,
  PlayerView,
  RoleId,
  RoomAck,
  RoomErrorCode,
  ServerToClientEvents,
} from '../../shared/types';
import { MAX_PLAYERS } from '../../shared/roles';
import { createGameServer, type GameServer } from '../../server/index';

type TestClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

interface TrackedClient {
  socket: TestClientSocket;
  views: PlayerView[];
  errors: Array<{ code: RoomErrorCode; message?: string }>;
  latestView: () => PlayerView;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor<T>(
  predicate: () => T | false | null | undefined,
  timeoutMs = 5000,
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

function emitWithAck<TRes>(emitFn: (ack: (res: TRes) => void) => void): Promise<TRes> {
  return new Promise((resolve) => emitFn(resolve));
}

describe('Full Round Socket.IO End-to-End Flows', () => {
  const serversToClose: GameServer[] = [];
  const socketsToClose: TestClientSocket[] = [];

  afterEach(async () => {
    for (const s of socketsToClose.splice(0)) {
      if (s.connected) {
        s.disconnect();
      }
      s.close();
    }
    for (const srv of serversToClose.splice(0)) {
      await srv.close();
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

    socket.on('state:update', (view) => {
      views.push(view);
    });
    socket.on('room:error', (err) => {
      errors.push(err);
    });

    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', (err) => reject(err));
    });

    return {
      socket,
      views,
      errors,
      latestView: () => {
        if (views.length === 0) {
          throw new Error('No state:update received yet');
        }
        return views[views.length - 1];
      },
    };
  }

  function createRoom(
    client: TrackedClient,
    nickname: string,
    avatar: AvatarId = 'wolf',
  ): Promise<RoomAck> {
    return emitWithAck((ack) => client.socket.emit('room:create', { nickname, avatar }, ack));
  }

  function joinRoom(
    client: TrackedClient,
    code: string,
    nickname: string,
    avatar: AvatarId = 'moon',
  ): Promise<RoomAck> {
    return emitWithAck((ack) => client.socket.emit('room:join', { code, nickname, avatar }, ack));
  }

  function reconnectRoom(
    client: TrackedClient,
    code: string,
    sessionToken: string,
  ): Promise<RoomAck> {
    return emitWithAck((ack) =>
      client.socket.emit('room:reconnect', { code, sessionToken }, ack),
    );
  }

  it('plays a complete 6-player round end-to-end with Doppelganger, swaps, zero-leak projection, voting, results, and Play Again', async () => {
    const { url } = await startTestServer({
      stepDurationMs: 750,
      discussionDurationMs: 10_000,
      rng: () => 0,
    });

    const host = await connectClient(url);
    const guests = await Promise.all([
      connectClient(url),
      connectClient(url),
      connectClient(url),
      connectClient(url),
      connectClient(url),
    ]);
    const clients = [host, ...guests];

    const cAck = await createRoom(host, 'Alice', 'wolf');
    expect(cAck.ok).toBe(true);
    if (!cAck.ok) return;
    const code = cAck.code;

    const avatars: AvatarId[] = ['moon', 'star', 'sun', 'leaf', 'flame'];
    const names = ['Bob', 'Cara', 'Dan', 'Eva', 'Finn'];
    const playerIds: string[] = [cAck.playerId];
    for (let i = 0; i < guests.length; i += 1) {
      const jAck = await joinRoom(guests[i], code, names[i], avatars[i]);
      expect(jAck.ok).toBe(true);
      if (jAck.ok) {
        playerIds.push(jAck.playerId);
      }
    }

    await waitFor(() => host.views.at(-1)?.players.length === 6, 2000, '6 players in lobby');

    // With rng=() => 0, shuffleCards shifts index 0 to the end of centre:
    // players[0..5] = doppelganger, werewolf, seer, robber, troublemaker, drunk
    // centre[0..2]  = minion, insomniac, villager
    const customDeck: RoleId[] = [
      'villager',
      'doppelganger',
      'werewolf',
      'seer',
      'robber',
      'troublemaker',
      'drunk',
      'minion',
      'insomniac',
    ];
    const updateRes = await emitWithAck<ActionAck>((ack) =>
      host.socket.emit('lobby:updateRoles', { deck: customDeck }, ack),
    );
    expect(updateRes).toEqual({ ok: true });

    for (const g of guests) {
      g.socket.emit('lobby:toggleReady');
    }
    await waitFor(
      () => host.views.at(-1)?.players.every((p) => p.isHost || p.ready),
      2000,
      'all guests ready',
    );

    const startRes = await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:startGame', ack));
    expect(startRes).toEqual({ ok: true });

    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.phase === 'REVEAL'),
      2000,
      'all clients in REVEAL',
    );

    const expectedInitialRoles: RoleId[] = [
      'doppelganger',
      'werewolf',
      'seer',
      'robber',
      'troublemaker',
      'drunk',
    ];
    for (let i = 0; i < clients.length; i += 1) {
      const view = clients[i].latestView();
      expect(view.reveal?.myRole).toBe(expectedInitialRoles[i]);
      // Zero-leak: reveal view never reveals another player's secret role
      const scrubbed = JSON.stringify({ ...view, selectedDeck: [] });
      for (let j = 0; j < clients.length; j += 1) {
        if (i !== j) {
          expect(scrubbed).not.toContain(expectedInitialRoles[j]);
        }
      }
      clients[i].socket.emit('reveal:markReady');
    }

    // Step 0: Doppelganger (P0) copies Seer (P2), then immediately performs Seer peek on P1 (Werewolf)
    await waitFor(
      () =>
        clients.every(
          (c) => c.views.at(-1)?.phase === 'NIGHT' && c.views.at(-1)?.night?.stepIndex === 0,
        ),
      3000,
      'step 0 doppelganger',
    );
    expect(clients[0].latestView().night?.isMyTurn).toBe(true);
    expect(clients[0].latestView().night?.activeRole).toBe('doppelganger');
    for (const nonActor of clients.slice(1)) {
      expect(nonActor.latestView().night?.isMyTurn).toBe(false);
      expect(nonActor.latestView().night?.activeRole).toBeNull();
      expect(nonActor.latestView().night?.knowledge).toBeNull();
    }

    expect(
      await emitWithAck<ActionAck>((ack) =>
        clients[0].socket.emit('night:submitAction', { type: 'doppelganger_copy', targetPlayerId: playerIds[2] }, ack),
      ),
    ).toEqual({ ok: true });
    await waitFor(
      () => clients[0].views.at(-1)?.night?.copiedRole === 'seer',
      2000,
      'doppelganger copied seer',
    );
    expect(clients[0].latestView().night?.doppelgangerActionRequired).toBe(true);

    expect(
      await emitWithAck<ActionAck>((ack) =>
        clients[0].socket.emit('night:submitAction', { type: 'seer_player', targetPlayerId: playerIds[1] }, ack),
      ),
    ).toEqual({ ok: true });
    await waitFor(
      () => clients[0].views.at(-1)?.night?.knowledge?.peekedPlayer?.role === 'werewolf',
      2000,
      'doppelganger-seer saw werewolf',
    );

    // Step 1: Lone Werewolf (P1) peeks centre card 0 (Minion), then hides screen
    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.night?.stepIndex === 1),
      3000,
      'step 1 werewolf',
    );
    expect(clients[1].latestView().night?.isMyTurn).toBe(true);
    expect(clients[1].latestView().night?.activeRole).toBe('werewolf');
    for (const nonActor of [clients[0], ...clients.slice(2)]) {
      expect(nonActor.latestView().night?.isMyTurn).toBe(false);
      expect(nonActor.latestView().night?.activeRole).toBeNull();
      expect(nonActor.latestView().night?.knowledge).toBeNull();
    }
    expect(
      await emitWithAck<ActionAck>((ack) =>
        clients[1].socket.emit('night:submitAction', { type: 'werewolf_peek', centreIndex: 0 }, ack),
      ),
    ).toEqual({ ok: true });
    await waitFor(
      () => clients[1].views.at(-1)?.night?.knowledge?.peekedCentre?.[0]?.role === 'minion',
      2000,
      'lone werewolf peeked centre 0',
    );
    clients[1].socket.emit('night:hideScreen');
    await waitFor(
      () => clients[1].views.at(-1)?.night?.screenHidden === true,
      1000,
      'werewolf hid screen',
    );
    expect(clients[1].latestView().night?.knowledge).toBeNull();

    // Step 2: Minion (in centre) — all 6 clients must wait with activeRole === null
    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.night?.stepIndex === 2),
      3000,
      'step 2 minion (centre)',
    );
    for (const c of clients) {
      expect(c.latestView().night?.isMyTurn).toBe(false);
      expect(c.latestView().night?.activeRole).toBeNull();
      expect(c.latestView().night?.knowledge).toBeNull();
    }

    // Step 3: Seer (P2) peeks 2 centre cards [0, 1] -> minion, insomniac
    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.night?.stepIndex === 3),
      3000,
      'step 3 seer',
    );
    expect(clients[2].latestView().night?.isMyTurn).toBe(true);
    for (const nonActor of clients.filter((_, idx) => idx !== 2)) {
      expect(nonActor.latestView().night?.activeRole).toBeNull();
      expect(nonActor.latestView().night?.knowledge).toBeNull();
    }
    expect(
      await emitWithAck<ActionAck>((ack) =>
        clients[2].socket.emit('night:submitAction', { type: 'seer_centre', centreIndices: [0, 1] }, ack),
      ),
    ).toEqual({ ok: true });
    await waitFor(
      () => clients[2].views.at(-1)?.night?.knowledge?.peekedCentre?.length === 2,
      2000,
      'seer peeked 2 centre cards',
    );

    // Step 4: Robber (P3) steals Werewolf from P1 -> P3=werewolf, P1=robber
    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.night?.stepIndex === 4),
      3000,
      'step 4 robber',
    );
    expect(clients[3].latestView().night?.isMyTurn).toBe(true);
    expect(
      await emitWithAck<ActionAck>((ack) =>
        clients[3].socket.emit('night:submitAction', { type: 'robber_swap', targetPlayerId: playerIds[1] }, ack),
      ),
    ).toEqual({ ok: true });
    await waitFor(
      () => clients[3].views.at(-1)?.night?.knowledge?.robberResult?.newRole === 'werewolf',
      2000,
      'robber saw stolen werewolf',
    );

    // Step 5: Troublemaker (P4) swaps P2 (seer) and P5 (drunk)
    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.night?.stepIndex === 5),
      3000,
      'step 5 troublemaker',
    );
    expect(clients[4].latestView().night?.isMyTurn).toBe(true);
    expect(
      await emitWithAck<ActionAck>((ack) =>
        clients[4].socket.emit(
          'night:submitAction',
          { type: 'troublemaker_swap', targetPlayerIds: [playerIds[2], playerIds[5]] },
          ack,
        ),
      ),
    ).toEqual({ ok: true });

    // Step 6: Drunk (P5) swaps their card (currently seer!) with centre card 2 (villager)
    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.night?.stepIndex === 6),
      3000,
      'step 6 drunk',
    );
    expect(clients[5].latestView().night?.isMyTurn).toBe(true);
    expect(
      await emitWithAck<ActionAck>((ack) =>
        clients[5].socket.emit('night:submitAction', { type: 'drunk_swap', centreIndex: 2 }, ack),
      ),
    ).toEqual({ ok: true });

    // Step 7: Insomniac (in centre) -> waits and transitions to DISCUSS
    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.phase === 'DISCUSS'),
      4000,
      'all clients enter DISCUSS',
    );
    for (const c of clients) {
      expect(c.latestView().discussionEndsAt).toBeTypeOf('number');
      expect(c.latestView().night).toBeNull();
    }

    // Host ends discussion early -> VOTE
    host.socket.emit('discuss:endEarly');
    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.phase === 'VOTE'),
      2000,
      'all clients enter VOTE',
    );

    // Self-vote is rejected
    expect(
      await emitWithAck<ActionAck>((ack) =>
        host.socket.emit('vote:submit', { targetPlayerId: playerIds[0] }, ack),
      ),
    ).toEqual({ ok: false, error: 'invalid_action' });

    // Everyone votes for P3 (who stole Werewolf) except P3 votes for P1
    expect(
      await emitWithAck<ActionAck>((ack) =>
        clients[0].socket.emit('vote:submit', { targetPlayerId: playerIds[3] }, ack),
      ),
    ).toEqual({ ok: true });
    await waitFor(() => clients[1].views.at(-1)?.vote?.submittedCount === 1, 2000, 'vote count 1');
    // Secret vote projection: other players see submittedCount=1 but NOT who P0 voted for
    expect(clients[0].latestView().vote?.myTargetId).toBe(playerIds[3]);
    expect(clients[1].latestView().vote?.myTargetId).toBeNull();
    expect(JSON.stringify(clients[1].latestView().vote)).not.toContain(playerIds[3]);

    await emitWithAck<ActionAck>((ack) =>
      clients[1].socket.emit('vote:submit', { targetPlayerId: playerIds[3] }, ack),
    );
    await emitWithAck<ActionAck>((ack) =>
      clients[2].socket.emit('vote:submit', { targetPlayerId: playerIds[3] }, ack),
    );
    await emitWithAck<ActionAck>((ack) =>
      clients[3].socket.emit('vote:submit', { targetPlayerId: playerIds[1] }, ack),
    );
    await emitWithAck<ActionAck>((ack) =>
      clients[4].socket.emit('vote:submit', { targetPlayerId: playerIds[3] }, ack),
    );
    await emitWithAck<ActionAck>((ack) =>
      clients[5].socket.emit('vote:submit', { targetPlayerId: playerIds[3] }, ack),
    );

    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.phase === 'RESULTS'),
      2000,
      'all clients in RESULTS',
    );

    const results = host.latestView().results!;
    expect(results.winningTeam).toBe('village');
    expect(results.reason).toBe('werewolf_eliminated');
    expect(results.eliminatedIds).toEqual([playerIds[3]]);
    expect(results.voteCounts[playerIds[3]]).toBe(5);
    expect(results.voteCounts[playerIds[1]]).toBe(1);
    expect(results.finalRoles).toEqual({
      [playerIds[0]]: 'doppelganger',
      [playerIds[1]]: 'robber',
      [playerIds[2]]: 'drunk',
      [playerIds[3]]: 'werewolf',
      [playerIds[4]]: 'troublemaker',
      [playerIds[5]]: 'villager',
    });
    expect(results.doppelgangerCopiedRoles).toEqual({ [playerIds[0]]: 'seer' });
    expect(results.centreCards).toEqual(['minion', 'insomniac', 'seer']);
    expect(results.playerOutcomes).toEqual({
      [playerIds[0]]: true, // Doppelganger-Seer -> Village
      [playerIds[1]]: true, // Original Werewolf became Robber -> Village wins!
      [playerIds[2]]: true, // Drunk -> Village
      [playerIds[3]]: false, // Robber became Werewolf -> loses!
      [playerIds[4]]: true, // Troublemaker -> Village
      [playerIds[5]]: true, // Villager -> Village
    });
    expect(results.overnightLog.map((e) => e.kind)).toEqual([
      'doppelganger_copy',
      'seer_player',
      'werewolf_peek',
      'seer_centre',
      'robber_swap',
      'troublemaker_swap',
      'drunk_swap',
    ]);

    // Host clicks Play again -> returns all 6 to Lobby with guests unready
    expect(
      await emitWithAck<ActionAck>((ack) => host.socket.emit('results:playAgain', ack)),
    ).toEqual({ ok: true });
    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.phase === 'LOBBY'),
      2000,
      'back in lobby',
    );
    expect(host.latestView().roundNumber).toBe(1);
    expect(host.latestView().players.every((p) => (p.isHost ? true : !p.ready))).toBe(true);
  }, 15_000);

  it('supports full 15-player capacity (18-card deck, rejects 16th with room_full) through a full round', async () => {
    const { url } = await startTestServer({
      stepDurationMs: 50,
      discussionDurationMs: 10_000,
    });

    const host = await connectClient(url);
    const created = await createRoom(host, 'Host01', 'wolf');
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const code = created.code;

    const clients: TrackedClient[] = [host];
    const playerIds: string[] = [created.playerId];
    for (let i = 2; i <= MAX_PLAYERS; i += 1) {
      const c = await connectClient(url);
      clients.push(c);
      const joined = await joinRoom(c, code, `Player${String(i).padStart(2, '0')}`, 'star');
      expect(joined.ok).toBe(true);
      if (joined.ok) {
        playerIds.push(joined.playerId);
      }
    }

    await waitFor(
      () => host.views.at(-1)?.players.length === MAX_PLAYERS,
      3000,
      '15 players joined',
    );
    expect(host.latestView().selectedDeck).toHaveLength(MAX_PLAYERS + 3);

    // 16th player receives room_full
    const overflow = await connectClient(url);
    expect(await joinRoom(overflow, code, 'Player16', 'flame')).toEqual({
      ok: false,
      error: 'room_full',
    });

    for (const guest of clients.slice(1)) {
      guest.socket.emit('lobby:toggleReady');
    }
    await waitFor(
      () => host.views.at(-1)?.players.every((p) => p.isHost || p.ready),
      3000,
      '14 guests ready',
    );

    expect(
      await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:startGame', ack)),
    ).toEqual({ ok: true });
    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.phase === 'REVEAL'),
      3000,
      'all 15 in reveal',
    );
    for (const c of clients) {
      c.socket.emit('reveal:markReady');
    }

    // Night auto-resolves across all active roles -> DISCUSS
    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.phase === 'DISCUSS'),
      5000,
      'all 15 enter discuss',
    );

    host.socket.emit('discuss:endEarly');
    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.phase === 'VOTE'),
      3000,
      'all 15 enter vote',
    );

    await Promise.all(
      clients.map((c, idx) =>
        emitWithAck<ActionAck>((ack) =>
          c.socket.emit(
            'vote:submit',
            { targetPlayerId: playerIds[(idx + 1) % MAX_PLAYERS] },
            ack,
          ),
        ),
      ),
    );

    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.phase === 'RESULTS'),
      3000,
      'all 15 enter results',
    );
    const totalVotes = Object.values(host.latestView().results!.voteCounts).reduce(
      (a, b) => a + b,
      0,
    );
    expect(totalVotes).toBe(MAX_PLAYERS);

    expect(
      await emitWithAck<ActionAck>((ack) => host.socket.emit('results:playAgain', ack)),
    ).toEqual({ ok: true });
    await waitFor(
      () => clients.every((c) => c.views.at(-1)?.phase === 'LOBBY'),
      3000,
      'all 15 back in lobby',
    );
  });

  it('restores exact private state with zero leaks on mid-NIGHT and mid-VOTE reconnects', async () => {
    const { url } = await startTestServer({
      stepDurationMs: 800,
      discussionDurationMs: 10_000,
      rng: () => 0,
    });

    const host = await connectClient(url);
    const g1 = await connectClient(url);
    const g2 = await connectClient(url);
    const g3 = await connectClient(url);

    const cAck = await createRoom(host, 'Alice', 'wolf');
    if (!cAck.ok) throw new Error('create failed');
    const code = cAck.code;
    const j1 = await joinRoom(g1, code, 'Bob', 'moon');
    const j2 = await joinRoom(g2, code, 'Cara', 'star');
    const j3 = await joinRoom(g3, code, 'Dan', 'sun');
    if (!j1.ok || !j2.ok || !j3.ok) throw new Error('join failed');

    // rng=0 deals P0=werewolf, P1=seer, P2=robber, P3=insomniac, centre=[mason, tanner, villager]
    const deck: RoleId[] = ['villager', 'werewolf', 'seer', 'robber', 'insomniac', 'mason', 'tanner'];
    expect(
      await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:updateRoles', { deck }, ack)),
    ).toEqual({ ok: true });

    g1.socket.emit('lobby:toggleReady');
    g2.socket.emit('lobby:toggleReady');
    g3.socket.emit('lobby:toggleReady');
    await waitFor(() => host.views.at(-1)?.players.every((p) => p.isHost || p.ready), 2000, 'ready');
    await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:startGame', ack));
    await waitFor(() => host.views.at(-1)?.phase === 'REVEAL', 2000, 'reveal');

    host.socket.emit('reveal:markReady');
    g1.socket.emit('reveal:markReady');
    g2.socket.emit('reveal:markReady');
    g3.socket.emit('reveal:markReady');

    // Step 0=werewolf, Step 1=mason (centre), Step 2=seer (g1)
    await waitFor(
      () =>
        g1.views.at(-1)?.phase === 'NIGHT' &&
        g1.views.at(-1)?.night?.isMyTurn === true &&
        g1.views.at(-1)?.night?.activeRole === 'seer',
      4000,
      'seer step',
    );
    expect(
      await emitWithAck<ActionAck>((ack) =>
        g1.socket.emit('night:submitAction', { type: 'seer_player', targetPlayerId: cAck.playerId }, ack),
      ),
    ).toEqual({ ok: true });
    await waitFor(
      () => g1.views.at(-1)?.night?.knowledge?.peekedPlayer?.role === 'werewolf',
      2000,
      'g1 saw werewolf',
    );

    // g1 drops mid-NIGHT and reconnects on a new socket
    g1.socket.disconnect();
    await waitFor(
      () => !host.views.at(-1)?.players.find((p) => p.id === j1.playerId)?.connected,
      2000,
      'g1 offline',
    );
    const g1Reconnected = await connectClient(url);
    expect(await reconnectRoom(g1Reconnected, code, j1.sessionToken)).toEqual({
      ok: true,
      code,
      playerId: j1.playerId,
      sessionToken: j1.sessionToken,
    });
    const restoredNight = await waitFor(
      () => g1Reconnected.views.at(-1),
      2000,
      'g1 restored night view',
    );
    expect(restoredNight.phase).toBe('NIGHT');
    expect(restoredNight.night?.isMyTurn).toBe(true);
    expect(restoredNight.night?.actionDone).toBe(true);
    expect(restoredNight.night?.knowledge?.peekedPlayer).toEqual({
      playerId: cAck.playerId,
      role: 'werewolf',
    });
    // g2 still sees zero leaked info
    expect(g2.latestView().night?.activeRole).toBeNull();
    expect(g2.latestView().night?.knowledge).toBeNull();

    // Advance to DISCUSS -> VOTE
    await waitFor(() => host.views.at(-1)?.phase === 'DISCUSS', 5000, 'discuss');
    host.socket.emit('discuss:endEarly');
    await waitFor(() => host.views.at(-1)?.phase === 'VOTE', 2000, 'vote');

    // g2 votes for host, disconnects, and reconnects mid-VOTE
    expect(
      await emitWithAck<ActionAck>((ack) =>
        g2.socket.emit('vote:submit', { targetPlayerId: cAck.playerId }, ack),
      ),
    ).toEqual({ ok: true });
    await waitFor(() => g2.views.at(-1)?.vote?.myTargetId === cAck.playerId, 2000, 'g2 voted');

    g2.socket.disconnect();
    await waitFor(
      () => !host.views.at(-1)?.players.find((p) => p.id === j2.playerId)?.connected,
      2000,
      'g2 offline in vote',
    );
    const g2Reconnected = await connectClient(url);
    expect(await reconnectRoom(g2Reconnected, code, j2.sessionToken)).toEqual({
      ok: true,
      code,
      playerId: j2.playerId,
      sessionToken: j2.sessionToken,
    });
    const restoredVote = await waitFor(
      () => g2Reconnected.views.at(-1),
      2000,
      'g2 restored vote view',
    );
    expect(restoredVote.phase).toBe('VOTE');
    expect(restoredVote.vote?.myTargetId).toBe(cAck.playerId);
    expect(restoredVote.vote?.submittedCount).toBe(1);
    expect(g3.latestView().vote?.myTargetId).toBeNull();
  }, 12_000);

  it('resolves Hunter chain-kill, Minion 0-Werewolf win, and No-elimination 1-vote tie across consecutive rounds', async () => {
    const { url } = await startTestServer({
      stepDurationMs: 40,
      discussionDurationMs: 10_000,
      rng: () => 0,
    });

    const host = await connectClient(url);
    const g1 = await connectClient(url);
    const g2 = await connectClient(url);
    const clients = [host, g1, g2];

    const cAck = await createRoom(host, 'Alice', 'wolf');
    if (!cAck.ok) throw new Error('create failed');
    const code = cAck.code;
    const j1 = await joinRoom(g1, code, 'Bob', 'moon');
    const j2 = await joinRoom(g2, code, 'Cara', 'star');
    if (!j1.ok || !j2.ok) throw new Error('join failed');

    // Round 1: Hunter chain-kill (P0=hunter, P1=werewolf, P2=villager)
    const hunterDeck: RoleId[] = ['tanner', 'hunter', 'werewolf', 'villager', 'villager', 'villager'];
    await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:updateRoles', { deck: hunterDeck }, ack));
    g1.socket.emit('lobby:toggleReady');
    g2.socket.emit('lobby:toggleReady');
    await waitFor(() => host.views.at(-1)?.players.every((p) => p.isHost || p.ready), 2000, 'r1 ready');
    await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:startGame', ack));
    await waitFor(() => clients.every((c) => c.views.at(-1)?.phase === 'REVEAL'), 2000, 'r1 reveal');
    for (const c of clients) c.socket.emit('reveal:markReady');
    await waitFor(() => clients.every((c) => c.views.at(-1)?.phase === 'DISCUSS'), 2000, 'r1 discuss');
    host.socket.emit('discuss:endEarly');
    await waitFor(() => clients.every((c) => c.views.at(-1)?.phase === 'VOTE'), 2000, 'r1 vote');

    // Hunter (P0) votes for Werewolf (P1), while P1 & P2 vote for Hunter (P0)
    await emitWithAck<ActionAck>((ack) => host.socket.emit('vote:submit', { targetPlayerId: j1.playerId }, ack));
    await emitWithAck<ActionAck>((ack) => g1.socket.emit('vote:submit', { targetPlayerId: cAck.playerId }, ack));
    await emitWithAck<ActionAck>((ack) => g2.socket.emit('vote:submit', { targetPlayerId: cAck.playerId }, ack));

    await waitFor(() => host.views.at(-1)?.phase === 'RESULTS', 2000, 'r1 results');
    const r1 = host.latestView().results!;
    expect(r1.reason).toBe('hunter_chain');
    expect(r1.winningTeam).toBe('village');
    expect(r1.eliminatedIds).toEqual([cAck.playerId, j1.playerId]);
    expect(r1.hunterKill).toEqual({
      hunterId: cAck.playerId,
      targetId: j1.playerId,
      targetRole: 'werewolf',
    });

    // Play again -> Round 2: Minion 0-Werewolf win (P0=minion, P1=villager, P2=villager, werewolf in centre)
    await emitWithAck<ActionAck>((ack) => host.socket.emit('results:playAgain', ack));
    await waitFor(() => clients.every((c) => c.views.at(-1)?.phase === 'LOBBY'), 2000, 'r2 lobby');

    const minionDeck: RoleId[] = ['werewolf', 'minion', 'villager', 'villager', 'villager', 'tanner'];
    await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:updateRoles', { deck: minionDeck }, ack));
    g1.socket.emit('lobby:toggleReady');
    g2.socket.emit('lobby:toggleReady');
    await waitFor(() => host.views.at(-1)?.players.every((p) => p.isHost || p.ready), 2000, 'r2 ready');
    await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:startGame', ack));
    await waitFor(() => clients.every((c) => c.views.at(-1)?.phase === 'REVEAL'), 2000, 'r2 reveal');
    for (const c of clients) c.socket.emit('reveal:markReady');
    await waitFor(() => clients.every((c) => c.views.at(-1)?.phase === 'DISCUSS'), 2000, 'r2 discuss');
    host.socket.emit('discuss:endEarly');
    await waitFor(() => clients.every((c) => c.views.at(-1)?.phase === 'VOTE'), 2000, 'r2 vote');

    // Villager P1 is eliminated while Minion P0 survives with 0 Werewolves in play -> Werewolf team wins!
    await emitWithAck<ActionAck>((ack) => host.socket.emit('vote:submit', { targetPlayerId: j1.playerId }, ack));
    await emitWithAck<ActionAck>((ack) => g1.socket.emit('vote:submit', { targetPlayerId: j2.playerId }, ack));
    await emitWithAck<ActionAck>((ack) => g2.socket.emit('vote:submit', { targetPlayerId: j1.playerId }, ack));

    await waitFor(() => host.views.at(-1)?.phase === 'RESULTS', 2000, 'r2 results');
    const r2 = host.latestView().results!;
    expect(r2.winningTeam).toBe('werewolf');
    expect(r2.reason).toBe('minion_no_werewolf_win');
    expect(r2.eliminatedIds).toEqual([j1.playerId]);
    expect(r2.playerOutcomes).toEqual({
      [cAck.playerId]: true,
      [j1.playerId]: false,
      [j2.playerId]: false,
    });

    // Play again -> Round 3: 1-vote-each tie -> No elimination, Werewolf in play wins
    await emitWithAck<ActionAck>((ack) => host.socket.emit('results:playAgain', ack));
    await waitFor(() => clients.every((c) => c.views.at(-1)?.phase === 'LOBBY'), 2000, 'r3 lobby');

    const circleTieDeck: RoleId[] = ['tanner', 'werewolf', 'villager', 'villager', 'villager', 'villager'];
    await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:updateRoles', { deck: circleTieDeck }, ack));
    g1.socket.emit('lobby:toggleReady');
    g2.socket.emit('lobby:toggleReady');
    await waitFor(() => host.views.at(-1)?.players.every((p) => p.isHost || p.ready), 2000, 'r3 ready');
    await emitWithAck<ActionAck>((ack) => host.socket.emit('lobby:startGame', ack));
    await waitFor(() => clients.every((c) => c.views.at(-1)?.phase === 'REVEAL'), 2000, 'r3 reveal');
    for (const c of clients) c.socket.emit('reveal:markReady');
    await waitFor(() => clients.every((c) => c.views.at(-1)?.phase === 'DISCUSS'), 2000, 'r3 discuss');
    host.socket.emit('discuss:endEarly');
    await waitFor(() => clients.every((c) => c.views.at(-1)?.phase === 'VOTE'), 2000, 'r3 vote');

    // Circular 1-vote each: P0 -> P1, P1 -> P2, P2 -> P0
    await emitWithAck<ActionAck>((ack) => host.socket.emit('vote:submit', { targetPlayerId: j1.playerId }, ack));
    await emitWithAck<ActionAck>((ack) => g1.socket.emit('vote:submit', { targetPlayerId: j2.playerId }, ack));
    await emitWithAck<ActionAck>((ack) => g2.socket.emit('vote:submit', { targetPlayerId: cAck.playerId }, ack));

    await waitFor(() => host.views.at(-1)?.phase === 'RESULTS', 2000, 'r3 results');
    const r3 = host.latestView().results!;
    expect(r3.eliminatedIds).toEqual([]);
    expect(r3.winningTeam).toBe('werewolf');
    expect(r3.reason).toBe('no_elimination_werewolf_win');
  });
});
