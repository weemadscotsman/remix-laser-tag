// ============================================================
// REMIX: MASSIVE MULTIPLAYER LASER TAG - SERVER
// ============================================================

import express from 'express';
import { createServer } from 'http';
import { Server, Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import { GameRoom } from './gameRoom';
import { Matchmaker } from './matchmaker';
import { NanCommentator } from './nanCommentator';
import { 
  GAME_CONSTANTS, 
  GameMode, 
  Team, 
  PlayerClass,
  ClientToServerEvents,
  ServerToClientEvents,
  Vector3,
  PlayerState
} from '../../shared/types';

const app = express();
const httpServer = createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: ['http://localhost:3000', 'https://remix-laser-tag.netlify.app'],
    methods: ['GET', 'POST'],
    credentials: true
  },
  pingInterval: 10000,
  pingTimeout: 5000,
});

// Redis setup for scaling
const pubClient = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
const subClient = pubClient.duplicate();

io.adapter(createAdapter(pubClient, subClient));

// Game state
const rooms = new Map<string, GameRoom>();
const playerRooms = new Map<string, string>(); // playerId -> roomId
const matchmaker = new Matchmaker(io);

// Nan commentator for each room
const nanCommentators = new Map<string, NanCommentator>();

// Health check
app.get('/health', (_, res) => {
  res.json({ 
    status: 'ok', 
    rooms: rooms.size,
    players: Array.from(rooms.values()).reduce((sum, room) => sum + room.players.size, 0)
  });
});

app.get('/rooms', (_, res) => {
  const roomList = Array.from(rooms.values()).map(room => ({
    id: room.id,
    name: room.name,
    mode: room.mode,
    state: room.state,
    playerCount: room.players.size,
    maxPlayers: room.maxPlayers,
    isPublic: room.isPublic
  }));
  res.json(roomList);
});

// ============================================================
// SOCKET.IO CONNECTION HANDLING
// ============================================================

io.on('connection', (socket: Socket<ClientToServerEvents, ServerToClientEvents>) => {
  console.log(`[CONNECT] ${socket.id} connected`);
  
  let currentPlayerId: string | null = null;
  let currentRoomId: string | null = null;

  // ---- AUTH ----
  socket.on('auth', (data) => {
    currentPlayerId = data.playerId || socket.id;
    socket.emit('auth_result', { success: true, playerId: currentPlayerId });
    console.log(`[AUTH] ${currentPlayerId} authenticated`);
  });

  // ---- MATCHMAKING ----
  socket.on('join_queue', (data) => {
    if (!currentPlayerId) {
      socket.emit('error', { code: 'NOT_AUTHED', message: 'Must authenticate first' });
      return;
    }
    
    matchmaker.addToQueue({
      playerId: currentPlayerId,
      playerName: data.name,
      preferredMode: data.mode,
      skillRating: 1000, // TODO: Fetch from DB
      createdAt: Date.now()
    });
    
    socket.emit('queue_joined', { ticketId: currentPlayerId, position: matchmaker.getQueuePosition(currentPlayerId) });
    console.log(`[QUEUE] ${data.name} joined ${data.mode} queue`);
  });

  socket.on('leave_queue', () => {
    if (currentPlayerId) {
      matchmaker.removeFromQueue(currentPlayerId);
      socket.emit('queue_left');
    }
  });

  // ---- ROOM MANAGEMENT ----
  socket.on('create_room', (data) => {
    if (!currentPlayerId) return;
    
    const room = new GameRoom({
      id: `room_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: data.name,
      mode: data.mode,
      maxPlayers: data.maxPlayers,
      isPublic: data.isPublic
    });
    
    rooms.set(room.id, room);
    nanCommentators.set(room.id, new NanCommentator(room.id, io));
    
    room.addPlayer(currentPlayerId, socket, {
      name: 'Host',
      team: GAME_CONSTANTS.TEAM_RED,
      class: GAME_CONSTANTS.CLASS_SCOUT
    });
    
    playerRooms.set(currentPlayerId, room.id);
    currentRoomId = room.id;
    
    socket.join(room.id);
    socket.emit('room_joined', { room: room.serialize(), playerId: currentPlayerId });
    
    console.log(`[ROOM] ${room.name} created by ${currentPlayerId}`);
  });

  socket.on('join_room', (data) => {
    if (!currentPlayerId) return;
    
    const room = rooms.get(data.roomId);
    if (!room) {
      socket.emit('error', { code: 'ROOM_NOT_FOUND', message: 'Room does not exist' });
      return;
    }
    
    if (room.players.size >= room.maxPlayers) {
      socket.emit('error', { code: 'ROOM_FULL', message: 'Room is full' });
      return;
    }
    
    // Leave current room if in one
    if (currentRoomId) {
      socket.leave(currentRoomId);
      const currentRoom = rooms.get(currentRoomId);
      if (currentRoom) {
        currentRoom.removePlayer(currentPlayerId);
      }
    }
    
    room.addPlayer(currentPlayerId, socket, {
      name: `Player${Math.floor(Math.random() * 9999)}`,
      team: room.getAutoBalanceTeam(),
      class: GAME_CONSTANTS.CLASS_SCOUT
    });
    
    playerRooms.set(currentPlayerId, room.id);
    currentRoomId = room.id;
    
    socket.join(room.id);
    socket.emit('room_joined', { room: room.serialize(), playerId: currentPlayerId });
    socket.to(room.id).emit('player_joined', { 
      player: room.players.get(currentPlayerId)! 
    });
    
    // Start game if enough players
    if (room.players.size >= 2 && room.state === 'lobby') {
      room.startCountdown();
    }
    
    console.log(`[ROOM] ${currentPlayerId} joined ${room.name}`);
  });

  socket.on('leave_room', () => {
    if (!currentPlayerId || !currentRoomId) return;
    
    const room = rooms.get(currentRoomId);
    if (room) {
      room.removePlayer(currentPlayerId);
      socket.to(room.id).emit('player_left', { playerId: currentPlayerId, reason: 'left' });
      
      if (room.players.size === 0) {
        rooms.delete(room.id);
        nanCommentators.delete(room.id);
        console.log(`[ROOM] ${room.name} deleted (empty)`);
      }
    }
    
    socket.leave(currentRoomId);
    playerRooms.delete(currentPlayerId);
    currentRoomId = null;
  });

  // ---- GAMEPLAY ----
  socket.on('player_input', (data) => {
    if (!currentPlayerId || !currentRoomId) return;
    
    const room = rooms.get(currentRoomId);
    if (!room || room.state !== 'playing') return;
    
    room.handlePlayerInput(currentPlayerId, data);
  });

  socket.on('player_shoot', (data) => {
    if (!currentPlayerId || !currentRoomId) return;
    
    const room = rooms.get(currentRoomId);
    if (!room || room.state !== 'playing') return;
    
    const shot = room.handlePlayerShoot(currentPlayerId, data.direction);
    if (shot) {
      io.to(currentRoomId).emit('shot_fired', { shot });
    }
  });

  socket.on('player_hit', (data) => {
    if (!currentPlayerId || !currentRoomId) return;
    
    const room = rooms.get(currentRoomId);
    if (!room || room.state !== 'playing') return;
    
    const result = room.handlePlayerHit(data.shotId, data.targetId);
    if (result) {
      io.to(currentRoomId).emit('player_hit', {
        shooterId: result.shooterId,
        targetId: result.targetId,
        damage: result.damage,
        health: result.health,
        killed: result.killed
      });
      
      // Trigger Nan commentary
      const nan = nanCommentators.get(currentRoomId);
      if (nan) {
        if (result.killed) {
          nan.onEvent('player_kill', { shooterId: result.shooterId, victimId: result.targetId });
        } else {
          nan.onEvent('player_hit', { shooterId: result.shooterId, targetId: result.targetId });
        }
      }
    }
  });

  socket.on('collect_powerup', (data) => {
    if (!currentPlayerId || !currentRoomId) return;
    
    const room = rooms.get(currentRoomId);
    if (!room) return;
    
    const collected = room.handlePowerUpCollection(currentPlayerId, data.powerUpId);
    if (collected) {
      io.to(currentRoomId).emit('powerup_collected', {
        powerUpId: data.powerUpId,
        collectorId: currentPlayerId,
        type: collected.type
      });
    }
  });

  socket.on('use_ability', (data) => {
    if (!currentPlayerId || !currentRoomId) return;
    
    const room = rooms.get(currentRoomId);
    if (!room) return;
    
    room.handleAbilityUse(currentPlayerId, data.abilityIndex);
  });

  // ---- SETTINGS ----
  socket.on('set_class', (data) => {
    if (!currentPlayerId || !currentRoomId) return;
    
    const room = rooms.get(currentRoomId);
    if (!room) return;
    
    const player = room.players.get(currentPlayerId);
    if (player && room.state === 'lobby') {
      player.class = data.class;
      io.to(currentRoomId).emit('player_state', { player });
    }
  });

  socket.on('set_team', (data) => {
    if (!currentPlayerId || !currentRoomId) return;
    
    const room = rooms.get(currentRoomId);
    if (!room) return;
    
    const player = room.players.get(currentPlayerId);
    if (player && room.state === 'lobby') {
      player.team = data.team;
      io.to(currentRoomId).emit('player_state', { player });
    }
  });

  // ---- CHAT ----
  socket.on('send_message', (data) => {
    if (!currentPlayerId || !currentRoomId) return;
    
    const room = rooms.get(currentRoomId);
    if (!room) return;
    
    const player = room.players.get(currentPlayerId);
    if (!player) return;
    
    const message = {
      playerId: currentPlayerId,
      playerName: player.name,
      text: data.text.slice(0, 200), // Limit message length
      channel: data.channel,
      timestamp: Date.now()
    };
    
    if (data.channel === 'team') {
      // Send to team members only
      room.players.forEach((p, id) => {
        if (p.team === player.team) {
          io.to(id).emit('chat_message', message);
        }
      });
    } else {
      io.to(currentRoomId).emit('chat_message', message);
    }
  });

  // ---- DISCONNECT ----
  socket.on('disconnect', () => {
    console.log(`[DISCONNECT] ${socket.id} disconnected`);
    
    if (currentPlayerId && currentRoomId) {
      const room = rooms.get(currentRoomId);
      if (room) {
        room.removePlayer(currentPlayerId);
        socket.to(currentRoomId).emit('player_left', { playerId: currentPlayerId, reason: 'disconnect' });
        
        if (room.players.size === 0) {
          rooms.delete(currentRoomId);
          nanCommentators.delete(currentRoomId);
        }
      }
      playerRooms.delete(currentPlayerId);
    }
    
    matchmaker.removeFromQueue(socket.id);
  });
});

// ============================================================
// GAME LOOP
// ============================================================

const TICK_RATE = GAME_CONSTANTS.SERVER_TICK_RATE;
const TICK_INTERVAL = 1000 / TICK_RATE;

setInterval(() => {
  // Update all active rooms
  rooms.forEach((room) => {
    if (room.state === 'playing') {
      room.update();
      
      // Broadcast game state at lower rate
      if (Math.random() < 0.5) { // ~10 times per second
        io.to(room.id).emit('game_state', {
          state: room.state,
          timeRemaining: room.timeRemaining,
          scores: room.scores
        });
      }
      
      // Check win condition
      if (room.scores.red >= GAME_CONSTANTS.WIN_SCORE || room.scores.blue >= GAME_CONSTANTS.WIN_SCORE) {
        const winner = room.scores.red >= GAME_CONSTANTS.WIN_SCORE ? GAME_CONSTANTS.TEAM_RED : GAME_CONSTANTS.TEAM_BLUE;
        room.endGame(winner);
        io.to(room.id).emit('game_ended', { winner, scores: room.scores });
        
        const nan = nanCommentators.get(room.id);
        if (nan) {
          nan.onEvent('game_end', { winner });
        }
      }
    }
  });
}, TICK_INTERVAL);

// ============================================================
// MATCHMAKING LOOP
// ============================================================

setInterval(() => {
  matchmaker.processQueue();
}, 2000);

// ============================================================
// START SERVER
// ============================================================

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║                                                           ║
║   🎯 REMIX: MASSIVE MULTIPLAYER LASER TAG - SERVER 🎯    ║
║                                                           ║
║   Running on port ${PORT}                                    ║
║   Rooms: 0 | Tick Rate: ${TICK_RATE}Hz                         ║
║                                                           ║
╚═══════════════════════════════════════════════════════════╝
  `);
});
