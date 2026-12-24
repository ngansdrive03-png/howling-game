import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  ActionAck,
  AvatarId,
  ClientToServerEvents,
  NightActionInput,
  PlayerView,
  RoleId,
  RoomAck,
  RoomErrorCode,
  ServerToClientEvents,
  VoteMode,
} from '@shared/types';

export const SESSION_STORAGE_KEY = 'howling.session';
const ACK_TIMEOUT_MS = 10_000;

export interface SavedSession {
  roomCode: string;
  sessionToken: string;
  nickname?: string;
  avatar?: AvatarId;
}

export interface SocketErrorState {
  code: RoomErrorCode | string;
  message?: string;
}

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function getStorage(kind: 'tab' | 'device'): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return kind === 'tab' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

function readStorage(kind: 'tab' | 'device'): SavedSession | null {
  try {
    const raw = getStorage(kind)?.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      parsed.roomCode.length > 0 &&
      typeof parsed.sessionToken === 'string' &&
      parsed.sessionToken.length > 0
    ) {
      return {
        roomCode: parsed.roomCode,
        sessionToken: parsed.sessionToken,
        nickname: typeof parsed.nickname === 'string' ? parsed.nickname : undefined,
        avatar: parsed.avatar,
      };
    }
  } catch {
    // Ignore storage parse/access errors
  }
  return null;
}

/**
 * This tab's own session wins. Otherwise fall back to the device copy, which is what
 * survives closing the tab or leaving the site. An invite link to another room beats both.
 */
function readSavedSession(): { session: SavedSession; fromDevice: boolean } | null {
  if (typeof window === 'undefined') return null;
  const invited = new URLSearchParams(window.location.search).get('room')?.trim().toUpperCase();
  const tab = readStorage('tab');
  const session = tab ?? readStorage('device');
  if (!session || (invited && invited !== session.roomCode)) return null;
  return { session, fromDevice: !tab };
}

function writeSavedSession(session: SavedSession): void {
  for (const kind of ['tab', 'device'] as const) {
    try {
      getStorage(kind)?.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage access errors
    }
  }
}

function clearSavedSession(session: SavedSession | null): void {
  try {
    getStorage('tab')?.removeItem(SESSION_STORAGE_KEY);
    // Another tab may have saved a different seat since; leave that one alone
    if (session && readStorage('device')?.sessionToken === session.sessionToken) {
      getStorage('device')?.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

function emitWithAck<T>(
  socket: GameSocket | null,
  invoke: (activeSocket: GameSocket, done: (res: T) => void) => void,
  fallback: T,
): Promise<T> {
  if (!socket) {
    return Promise.resolve(fallback);
  }
  if (!socket.connected) {
    socket.connect();
  }
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ACK_TIMEOUT_MS);

    invoke(socket, (res) => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(res);
      }
    });
  });
}

export interface UseGameSocketReturn {
  playerView: PlayerView | null;
  connected: boolean;
  reconnecting: boolean;
  error: SocketErrorState | null;
  clearError: () => void;
  createRoom: (nickname: string, avatar: AvatarId) => Promise<RoomAck>;
  joinRoom: (code: string, nickname: string, avatar: AvatarId) => Promise<RoomAck>;
  reconnectRoom: (code: string, sessionToken: string) => Promise<RoomAck>;
  leaveRoom: () => void;
  toggleReady: () => void;
  updateRoles: (deck: RoleId[]) => Promise<ActionAck>;
  updateVoteMode: (voteMode: VoteMode) => void;
  startGame: () => Promise<ActionAck>;
  markRevealReady: () => void;
  submitNightAction: (action: NightActionInput) => Promise<ActionAck>;
  hideNightScreen: () => void;
  endDiscussionEarly: () => void;
  submitVote: (targetPlayerId: string) => Promise<ActionAck>;
  playAgain: () => Promise<ActionAck>;
}

/**
 * Manages the Socket.IO connection, saved-session recovery,
 * authoritative PlayerView updates, and typed room/gameplay actions.
 */
export function useGameSocket(): UseGameSocketReturn {
  const socketRef = useRef<GameSocket | null>(null);
  const sessionRef = useRef<SavedSession | null>(null);
  /** True until the stored session has been tried, so a tab sitting on Home never grabs a seat later. */
  const shouldRestoreRef = useRef(true);
  const playerViewRef = useRef<PlayerView | null>(null);

  const [playerView, setPlayerView] = useState<PlayerView | null>(null);
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(() => readSavedSession() !== null);
  const [error, setError] = useState<SocketErrorState | null>(null);

  useEffect(() => {
    playerViewRef.current = playerView;
  }, [playerView]);

  useEffect(() => {
    const socket: GameSocket = io({
      autoConnect: true,
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    let reconnectTimer: number | null = null;
    let cancelPendingReconnect: (() => void) | null = null;

    const clearPendingReconnect = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (cancelPendingReconnect) {
        cancelPendingReconnect();
        cancelPendingReconnect = null;
      }
    };

    const finishReconnect = (saved: SavedSession, res: RoomAck) => {
      setReconnecting(false);
      if (res.ok) {
        const nextSession = { ...saved, roomCode: res.code, sessionToken: res.sessionToken };
        sessionRef.current = nextSession;
        writeSavedSession(nextSession);
        return;
      }
      if (res.error === 'seat_active') {
        // Still being played in another tab: start this one fresh
        sessionRef.current = null;
        setError(null);
        return;
      }
      clearSavedSession(saved);
      sessionRef.current = null;
      setPlayerView(null);
      if (res.error !== 'host_left') {
        setError(null);
      }
    };

    const handleConnect = () => {
      setConnected(true);
      clearPendingReconnect();
      const stored =
        !sessionRef.current && shouldRestoreRef.current ? readSavedSession() : null;
      const saved = sessionRef.current ?? stored?.session;
      if (!saved) {
        shouldRestoreRef.current = false;
        setReconnecting(false);
        return;
      }

      setReconnecting(true);
      let settled = false;
      cancelPendingReconnect = () => {
        settled = true;
      };
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        if (!settled) {
          settled = true;
          cancelPendingReconnect = null;
          setReconnecting(false);
        }
      }, ACK_TIMEOUT_MS);

      const settle = (res: RoomAck) => {
        if (settled) return;
        settled = true;
        shouldRestoreRef.current = false;
        if (reconnectTimer !== null) {
          window.clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        cancelPendingReconnect = null;
        finishReconnect(saved, res);
      };

      socket.emit(
        'room:reconnect',
        {
          code: saved.roomCode,
          sessionToken: saved.sessionToken,
          onlyIfAway: stored?.fromDevice ?? false,
        },
        (res) => {
          if (settled) return;
          if (!res.ok && res.error === 'unauthorized' && saved.nickname) {
            // The lobby seat expired while this phone was away: take a new one
            socket.emit(
              'room:join',
              {
                code: saved.roomCode,
                nickname: saved.nickname,
                avatar: saved.avatar ?? 'wolf',
              },
              settle,
            );
            return;
          }
          settle(res);
        },
      );
    };

    // Leaving the page: tell the server now instead of waiting for its ping timeout
    const handlePageHide = () => {
      socket.disconnect();
    };

    // Restored from the back/forward cache: this page may predate the seat it should show
    const handlePageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      shouldRestoreRef.current = true;
      socket.connect();
    };

    const handleDisconnect = () => {
      clearPendingReconnect();
      setConnected(false);
      setReconnecting(false);
    };

    const handleConnectError = () => {
      clearPendingReconnect();
      setConnected(false);
      setReconnecting(false);
    };

    const handleStateUpdate = (view: PlayerView) => {
      setPlayerView(view);
      setError(null);
      setReconnecting(false);
    };

    const handleRoomError = (err: { code: RoomErrorCode; message?: string }) => {
      setError(err);
    };

    const handleRoomClosed = (payload: { reason: 'host_left' | 'idle_timeout' }) => {
      clearSavedSession(sessionRef.current);
      sessionRef.current = null;
      setReconnecting(false);
      setPlayerView((prev) =>
        prev
          ? {
              ...prev,
              phase: 'CLOSED',
              closedReason: payload.reason,
            }
          : prev,
      );
    };

    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);
    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on('state:update', handleStateUpdate);
    socket.on('room:error', handleRoomError);
    socket.on('room:closed', handleRoomClosed);

    return () => {
      clearPendingReconnect();
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('state:update', handleStateUpdate);
      socket.off('room:error', handleRoomError);
      socket.off('room:closed', handleRoomClosed);
      socket.disconnect();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
    };
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const createRoom = useCallback(async (nickname: string, avatar: AvatarId): Promise<RoomAck> => {
    setError(null);
    const res = await emitWithAck<RoomAck>(
      socketRef.current,
      (s, done) => s.emit('room:create', { nickname, avatar }, done),
      { ok: false, error: 'unauthorized' },
    );
    if (res.ok) {
      const nextSession = { roomCode: res.code, sessionToken: res.sessionToken, nickname, avatar };
      sessionRef.current = nextSession;
      writeSavedSession(nextSession);
      setError(null);
    } else {
      setError({ code: res.error });
    }
    return res;
  }, []);

  const joinRoom = useCallback(
    async (code: string, nickname: string, avatar: AvatarId): Promise<RoomAck> => {
      setError(null);
      const res = await emitWithAck<RoomAck>(
        socketRef.current,
        (s, done) => s.emit('room:join', { code, nickname, avatar }, done),
        { ok: false, error: 'wrong_code' },
      );
      if (res.ok) {
        const nextSession = { roomCode: res.code, sessionToken: res.sessionToken, nickname, avatar };
        sessionRef.current = nextSession;
        writeSavedSession(nextSession);
        setError(null);
      } else {
        setError({ code: res.error });
      }
      return res;
    },
    [],
  );

  const reconnectRoom = useCallback(
    async (code: string, sessionToken: string): Promise<RoomAck> => {
      setError(null);
      const res = await emitWithAck<RoomAck>(
        socketRef.current,
        (s, done) => s.emit('room:reconnect', { code, sessionToken }, done),
        { ok: false, error: 'unauthorized' },
      );
      if (res.ok) {
        const nextSession = { roomCode: res.code, sessionToken: res.sessionToken };
        sessionRef.current = nextSession;
        writeSavedSession(nextSession);
        setError(null);
      } else {
        setError({ code: res.error });
      }
      return res;
    },
    [],
  );

  const leaveRoom = useCallback(() => {
    const wasClosed = playerViewRef.current?.phase === 'CLOSED';
    clearSavedSession(sessionRef.current);
    sessionRef.current = null;
    setPlayerView(null);
    setError(null);
    setReconnecting(false);
    if (!wasClosed && socketRef.current?.connected) {
      socketRef.current.emit('room:leave');
    }
  }, []);

  const toggleReady = useCallback(() => {
    socketRef.current?.emit('lobby:toggleReady');
  }, []);

  const updateRoles = useCallback(async (deck: RoleId[]): Promise<ActionAck> => {
    setError(null);
    const res = await emitWithAck<ActionAck>(
      socketRef.current,
      (s, done) => s.emit('lobby:updateRoles', { deck }, done),
      { ok: false, error: 'invalid_deck' },
    );
    if (!res.ok) {
      setError({ code: res.error });
    }
    return res;
  }, []);

  const updateVoteMode = useCallback((voteMode: VoteMode) => {
    socketRef.current?.emit('lobby:updateVoteMode', { voteMode });
  }, []);

  const startGame = useCallback(async (): Promise<ActionAck> => {
    setError(null);
    const res = await emitWithAck<ActionAck>(
      socketRef.current,
      (s, done) => s.emit('lobby:startGame', done),
      { ok: false, error: 'unauthorized' },
    );
    if (!res.ok) {
      setError({ code: res.error });
    }
    return res;
  }, []);

  const markRevealReady = useCallback(() => {
    socketRef.current?.emit('reveal:markReady');
  }, []);

  const submitNightAction = useCallback(async (action: NightActionInput): Promise<ActionAck> => {
    const res = await emitWithAck<ActionAck>(
      socketRef.current,
      (s, done) => s.emit('night:submitAction', action, done),
      { ok: false, error: 'invalid_action' },
    );
    if (!res.ok) {
      setError({ code: res.error });
    }
    return res;
  }, []);

  const hideNightScreen = useCallback(() => {
    socketRef.current?.emit('night:hideScreen');
  }, []);

  const endDiscussionEarly = useCallback(() => {
    socketRef.current?.emit('discuss:endEarly');
  }, []);

  const submitVote = useCallback(async (targetPlayerId: string): Promise<ActionAck> => {
    const res = await emitWithAck<ActionAck>(
      socketRef.current,
      (s, done) => s.emit('vote:submit', { targetPlayerId }, done),
      { ok: false, error: 'invalid_action' },
    );
    if (!res.ok) {
      setError({ code: res.error });
    }
    return res;
  }, []);

  const playAgain = useCallback(async (): Promise<ActionAck> => {
    const res = await emitWithAck<ActionAck>(
      socketRef.current,
      (s, done) => s.emit('results:playAgain', done),
      { ok: false, error: 'invalid_action' },
    );
    if (!res.ok) {
      setError({ code: res.error });
    }
    return res;
  }, []);

  return useMemo(
    () => ({
      playerView,
      connected,
      reconnecting,
      error,
      clearError,
      createRoom,
      joinRoom,
      reconnectRoom,
      leaveRoom,
      toggleReady,
      updateRoles,
      updateVoteMode,
      startGame,
      markRevealReady,
      submitNightAction,
      hideNightScreen,
      endDiscussionEarly,
      submitVote,
      playAgain,
    }),
    [
      playerView,
      connected,
      reconnecting,
      error,
      clearError,
      createRoom,
      joinRoom,
      reconnectRoom,
      leaveRoom,
      toggleReady,
      updateRoles,
      updateVoteMode,
      startGame,
      markRevealReady,
      submitNightAction,
      hideNightScreen,
      endDiscussionEarly,
      submitVote,
      playAgain,
    ],
  );
}
