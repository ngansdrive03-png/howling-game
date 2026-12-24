import fs from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '../shared/types';
import { GameController } from './gameController';
import { RoomManager } from './roomManager';

export interface GameServerOptions {
  stepDurationMs?: number;
  discussionDurationMs?: number;
  lobbyGraceMs?: number;
  roundGraceMs?: number;
  idleTimeoutMs?: number;
  rng?: () => number;
  now?: () => number;
  clientDistDir?: string;
  serveStatic?: boolean;
  corsOrigin?: string | string[] | boolean;
}

export interface GameServer {
  app: express.Express;
  httpServer: HttpServer;
  io: Server<ClientToServerEvents, ServerToClientEvents>;
  roomManager: RoomManager;
  controller: GameController;
  listen: (port?: number, host?: string) => Promise<number>;
  close: () => Promise<void>;
}

const currentFilePath = fileURLToPath(import.meta.url);
const currentDirPath = path.dirname(currentFilePath);

export function createGameServer(options: GameServerOptions = {}): GameServer {
  const app = express();
  const httpServer = createServer(app);

  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: options.corsOrigin !== undefined ? { origin: options.corsOrigin } : { origin: true },
  });

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  const clientDistDir = options.clientDistDir ?? path.resolve(currentDirPath, '../client/dist');
  const indexHtmlPath = path.join(clientDistDir, 'index.html');
  const shouldServeStatic = options.serveStatic ?? process.env.NODE_ENV === 'production';

  if (shouldServeStatic && fs.existsSync(indexHtmlPath)) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  }

  const roomManager = new RoomManager({
    idleTimeoutMs: options.idleTimeoutMs,
    now: options.now,
    rng: options.rng,
  });

  const controller = new GameController(
    roomManager,
    {
      emitToSocket: (socketId, event, ...args) => {
        io.to(socketId).emit(event, ...args);
      },
      disconnectSocket: (socketId) => {
        io.sockets.sockets.get(socketId)?.disconnect(true);
      },
    },
    {
      stepDurationMs: options.stepDurationMs,
      discussionDurationMs: options.discussionDurationMs,
      lobbyGraceMs: options.lobbyGraceMs,
      roundGraceMs: options.roundGraceMs,
      rng: options.rng,
      now: options.now,
    },
  );

  io.on('connection', (socket) => {
    socket.on('room:create', (payload, ack) => {
      const res = controller.handleCreateRoom(socket.id, payload);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('room:join', (payload, ack) => {
      const res = controller.handleJoinRoom(socket.id, payload);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('room:reconnect', (payload, ack) => {
      const res = controller.handleReconnect(socket.id, payload);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('room:leave', () => {
      controller.handleLeaveRoom(socket.id);
    });

    socket.on('lobby:toggleReady', () => {
      controller.handleToggleReady(socket.id);
    });

    socket.on('lobby:updateRoles', (payload, ack) => {
      const res = controller.handleUpdateRoles(socket.id, payload);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('lobby:updateVoteMode', (payload, ack) => {
      const res = controller.handleUpdateVoteMode(socket.id, payload);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('lobby:startGame', (ack) => {
      const res = controller.handleStartGame(socket.id);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('reveal:markReady', () => {
      controller.handleRevealReady(socket.id);
    });

    socket.on('night:submitAction', (payload, ack) => {
      const res = controller.handleSubmitNightAction(socket.id, payload);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('night:hideScreen', () => {
      controller.handleHideScreen(socket.id);
    });

    socket.on('discuss:endEarly', () => {
      controller.handleEndDiscussionEarly(socket.id);
    });

    socket.on('vote:submit', (payload, ack) => {
      const res = controller.handleVoteSubmit(socket.id, payload);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('results:playAgain', (ack) => {
      const res = controller.handlePlayAgain(socket.id);
      if (typeof ack === 'function') ack(res);
    });

    socket.on('disconnect', () => {
      controller.handleDisconnect(socket.id);
    });
  });

  const listen = (port = Number(process.env.PORT) || 3001, host = '0.0.0.0'): Promise<number> => {
    return new Promise((resolve, reject) => {
      const onError = (err: Error) => {
        httpServer.off('listening', onListening);
        reject(err);
      };
      const onListening = () => {
        httpServer.off('error', onError);
        const addr = httpServer.address();
        if (addr && typeof addr === 'object') {
          resolve(addr.port);
        } else {
          resolve(port);
        }
      };
      httpServer.once('error', onError);
      httpServer.once('listening', onListening);
      httpServer.listen(port, host);
    });
  };

  const close = async (): Promise<void> => {
    controller.close();
    roomManager.close();
    for (const socket of io.sockets.sockets.values()) {
      socket.disconnect(true);
    }
    await new Promise<void>((resolve) => {
      io.close(() => resolve());
    });
  };

  return {
    app,
    httpServer,
    io,
    roomManager,
    controller,
    listen,
    close,
  };
}

function isExecutedDirectly(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return fs.realpathSync(path.resolve(entry)) === fs.realpathSync(currentFilePath);
  } catch {
    return path.resolve(entry) === currentFilePath;
  }
}

export function getLocalLanUrls(port: number): string[] {
  try {
    const interfaces = os.networkInterfaces();
    const urls: string[] = [];
    for (const entries of Object.values(interfaces)) {
      if (!entries) continue;
      for (const entry of entries) {
        if (entry.family === 'IPv4' && !entry.internal) {
          urls.push(`http://${entry.address}:${port}`);
        }
      }
    }
    return urls;
  } catch {
    return [];
  }
}

if (isExecutedDirectly()) {
  const port = Number(process.env.PORT) || 3001;
  const host = process.env.HOST || '0.0.0.0';
  const server = createGameServer();
  server
    .listen(port, host)
    .then((boundPort) => {
      const localHost = host === '0.0.0.0' || host === '::' ? 'localhost' : host;
      console.log(`Howling server listening on http://${host}:${boundPort}`);
      console.log(`  Local:   http://${localHost}:${boundPort}`);
      if (host === '0.0.0.0' || host === '::') {
        const lanUrls = getLocalLanUrls(boundPort);
        for (const lanUrl of lanUrls) {
          console.log(`  Wi-Fi:   ${lanUrl}`);
        }
      }
      if (process.env.NODE_ENV === 'production') {
        const indexHtmlPath = path.resolve(currentDirPath, '../client/dist/index.html');
        if (!fs.existsSync(indexHtmlPath)) {
          console.warn(
            `  Warning: client build missing at ${indexHtmlPath}. Run "npm run build" first.`,
          );
        }
      }
    })
    .catch((err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        console.error(
          `Port ${port} is already in use. Stop the other process or run with PORT=${port + 1}.`,
        );
      } else {
        console.error('Failed to start Howling server:', err);
      }
      process.exitCode = 1;
    });
}
