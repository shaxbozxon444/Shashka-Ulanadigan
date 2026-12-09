import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  applyMove,
  checkGameWinner,
  createInitialBoard,
  getLegalMoves,
} from './src/engine/checkers.ts';
import type {
  GameCategory,
  Move,
  OnlineRoom,
  PlayerColor,
} from './src/types/game.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface PlayerPayload {
  id: string;
  name: string;
  countryCode: string;
  elo: number;
}

interface ClientMeta {
  ws: WebSocket;
  roomId: string | null;
  playerId: string | null;
}

const rooms = new Map<string, OnlineRoom>();
const clients = new Set<ClientMeta>();

function generateRoomCode(): string {
  for (let i = 0; i < 30; i++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    const exists = Array.from(rooms.values()).some(
      (r) => r.code === code && r.status !== 'finished'
    );
    if (!exists) return code;
  }
  return String(Math.floor(10000 + Math.random() * 90000));
}

function normalizeCode(input: string): string {
  return input.trim().toUpperCase().replace(/^SH-/, '');
}

function findRoomByCodeOrId(codeOrId: string): OnlineRoom | undefined {
  if (rooms.has(codeOrId)) return rooms.get(codeOrId);
  const norm = normalizeCode(codeOrId);
  return Array.from(rooms.values()).find(
    (r) => normalizeCode(r.code) === norm || r.id === codeOrId
  );
}

function getLobbyList(): OnlineRoom[] {
  const now = Date.now();
  // Clean up finished/stale rooms older than 2 hours
  for (const [id, room] of rooms.entries()) {
    if (now - room.updatedAt > 2 * 60 * 60 * 1000) {
      rooms.delete(id);
    }
  }
  return Array.from(rooms.values()).sort((a, b) => b.createdAt - a.createdAt);
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastLobby() {
  const list = getLobbyList();
  for (const client of clients) {
    sendJson(client.ws, { type: 'lobby:update', rooms: list });
  }
}

function broadcastRoom(room: OnlineRoom) {
  for (const client of clients) {
    if (client.roomId === room.id) {
      sendJson(client.ws, { type: 'room:state', room });
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getLobbyList() });
  });

  app.get('/api/rooms/:codeOrId', (req, res) => {
    const room = findRoomByCodeOrId(req.params.codeOrId);
    if (!room) {
      res.status(404).json({ error: 'Xona topilmadi' });
      return;
    }
    res.json({ room });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const meta: ClientMeta = { ws, roomId: null, playerId: null };
    clients.add(meta);

    // Send initial lobby snapshot on connect
    sendJson(ws, { type: 'lobby:update', rooms: getLobbyList() });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'lobby:subscribe') {
        sendJson(ws, { type: 'lobby:update', rooms: getLobbyList() });
        return;
      }

      if (type === 'room:create') {
        const player = msg.player as PlayerPayload | undefined;
        const category = msg.category as GameCategory | undefined;
        if (!player?.id || !player?.name) {
          sendJson(ws, { type: 'error', messageUz: 'Ismingizni kiriting.' });
          return;
        }
        const timeLimitSeconds = Math.max(60, Number(category?.timeLimitSeconds) || 300);
        const code = generateRoomCode();
        const now = Date.now();
        const room: OnlineRoom = {
          id: `room_${now}_${Math.random().toString(36).slice(2, 6)}`,
          code,
          categoryId: category?.id || 'classic',
          categoryNameUz: category?.nameUz || 'Klassik',
          timeLimitSeconds,
          status: 'waiting',
          hostId: player.id,
          hostName: player.name.slice(0, 24),
          hostCountry: player.countryCode || 'UZ',
          hostElo: Number(player.elo) || 1200,
          guestId: null,
          guestName: null,
          guestCountry: null,
          guestElo: null,
          board: createInitialBoard(),
          turn: 'white',
          whiteTimeLeft: timeLimitSeconds,
          blackTimeLeft: timeLimitSeconds,
          lastMove: null,
          moveHistory: [],
          winner: null,
          winReasonUz: null,
          chat: [],
          updatedAt: now,
          createdAt: now,
        };
        rooms.set(room.id, room);
        meta.roomId = room.id;
        meta.playerId = player.id;
        sendJson(ws, { type: 'room:created', room });
        broadcastLobby();
        return;
      }

      if (type === 'room:join') {
        const codeOrId = String(msg.codeOrId || '');
        const player = msg.player as PlayerPayload | undefined;
        if (!player?.id || !player?.name) {
          sendJson(ws, { type: 'error', messageUz: 'Avval ismingizni kiriting.' });
          return;
        }
        const room = findRoomByCodeOrId(codeOrId);
        if (!room) {
          sendJson(ws, {
            type: 'error',
            messageUz: 'Bunday kodli xona topilmadi. Kodni tekshiring.',
          });
          return;
        }

        // Reconnect as host or guest
        if (room.hostId === player.id) {
          room.hostName = player.name.slice(0, 24);
          room.hostCountry = player.countryCode || room.hostCountry;
          meta.roomId = room.id;
          meta.playerId = player.id;
          sendJson(ws, { type: 'room:joined', room });
          broadcastRoom(room);
          return;
        }
        if (room.guestId === player.id) {
          room.guestName = player.name.slice(0, 24);
          room.guestCountry = player.countryCode || room.guestCountry;
          meta.roomId = room.id;
          meta.playerId = player.id;
          sendJson(ws, { type: 'room:joined', room });
          broadcastRoom(room);
          return;
        }

        if (room.status !== 'waiting' || room.guestId !== null) {
          sendJson(ws, {
            type: 'error',
            messageUz: 'Bu xona allaqachon band.',
          });
          return;
        }

        room.guestId = player.id;
        room.guestName = player.name.slice(0, 24);
        room.guestCountry = player.countryCode || 'UZ';
        room.guestElo = Number(player.elo) || 1200;
        room.status = 'playing';
        room.updatedAt = Date.now();

        meta.roomId = room.id;
        meta.playerId = player.id;
        sendJson(ws, { type: 'room:joined', room });
        broadcastRoom(room);
        broadcastLobby();
        return;
      }

      if (type === 'room:watch') {
        const roomId = String(msg.roomId || '');
        const room = findRoomByCodeOrId(roomId);
        if (!room) return;
        meta.roomId = room.id;
        meta.playerId = msg.playerId ? String(msg.playerId) : meta.playerId;
        sendJson(ws, { type: 'room:state', room });
        return;
      }

      if (type === 'room:leave') {
        meta.roomId = null;
        return;
      }

      if (type === 'room:move') {
        const roomId = String(msg.roomId || '');
        const playerId = String(msg.playerId || '');
        const clientMove = msg.move as Move | undefined;
        const room = rooms.get(roomId);
        if (!room || room.status !== 'playing' || !clientMove) return;

        const expectedPlayerId = room.turn === 'white' ? room.hostId : room.guestId;
        if (playerId !== expectedPlayerId) return;

        // Server-authoritative move verification
        const legalMoves = getLegalMoves(room.board, room.turn);
        const verifiedMove = legalMoves.find(
          (m) => m.notation === clientMove.notation
        );
        if (!verifiedMove) {
          sendJson(ws, { type: 'room:state', room });
          return;
        }

        const now = Date.now();
        const elapsed = Math.max(0, Math.floor((now - room.updatedAt) / 1000));
        if (room.turn === 'white') {
          room.whiteTimeLeft = Math.max(0, room.whiteTimeLeft - elapsed);
        } else {
          room.blackTimeLeft = Math.max(0, room.blackTimeLeft - elapsed);
        }

        const nextBoard = applyMove(room.board, verifiedMove);
        const nextTurn: PlayerColor = room.turn === 'white' ? 'black' : 'white';
        const outcome = checkGameWinner(nextBoard, nextTurn);

        room.board = nextBoard;
        room.turn = nextTurn;
        room.lastMove = verifiedMove;
        room.moveHistory = [...room.moveHistory, verifiedMove.notation];
        room.updatedAt = now;

        if (outcome.finished) {
          room.status = 'finished';
          room.winner = outcome.winner;
          room.winReasonUz = outcome.reasonUz;
        }

        broadcastRoom(room);
        broadcastLobby();
        return;
      }

      if (type === 'room:resign') {
        const roomId = String(msg.roomId || '');
        const playerId = String(msg.playerId || '');
        const room = rooms.get(roomId);
        if (!room || room.status === 'finished') return;

        let winner: PlayerColor | null = null;
        if (playerId === room.hostId) winner = 'black';
        else if (playerId === room.guestId) winner = 'white';
        if (!winner) return;

        room.status = 'finished';
        room.winner = winner;
        room.winReasonUz = "O'yinchi taslim bo'ldi";
        room.updatedAt = Date.now();

        broadcastRoom(room);
        broadcastLobby();
        return;
      }

      if (type === 'room:chat') {
        const roomId = String(msg.roomId || '');
        const senderId = String(msg.senderId || '');
        const senderName = String(msg.senderName || 'O‘yinchi').slice(0, 24);
        const text = String(msg.text || '').trim().slice(0, 120);
        const room = rooms.get(roomId);
        if (!room || !text) return;

        room.chat = [
          ...room.chat.slice(-29),
          {
            id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            senderId,
            senderName,
            text,
            timestamp: Date.now(),
          },
        ];
        room.updatedAt = Date.now();
        broadcastRoom(room);
        return;
      }

      if (type === 'room:delete') {
        const roomId = String(msg.roomId || '');
        const playerId = String(msg.playerId || '');
        const room = rooms.get(roomId);
        if (!room || room.hostId !== playerId) return;
        rooms.delete(roomId);
        broadcastLobby();
        return;
      }
    });

    ws.on('close', () => {
      clients.delete(meta);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Shashka Arena server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
