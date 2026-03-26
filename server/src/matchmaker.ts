// ============================================================
// MATCHMAKER - Queue-based matchmaking system
// ============================================================

import { Server } from 'socket.io';
import { MatchmakingTicket, GameMode, ServerToClientEvents, ClientToServerEvents } from '../../shared/types';
import { GameRoom } from './gameRoom';

const QUEUE_PROCESS_INTERVAL = 2000;
const SKILL_TOLERANCE = 200;
const TEAM_SIZE_TOLERANCE = 2;

export class Matchmaker {
  private io: Server<ClientToServerEvents, ServerToClientEvents>;
  private queue: Map<GameMode, MatchmakingTicket[]> = new Map();
  private roomCreator: (mode: GameMode) => GameRoom | null;
  
  constructor(
    io: Server<ClientToServerEvents, ServerToClientEvents>,
    roomCreator: (mode: GameMode) => GameRoom | null
  ) {
    this.io = io;
    this.roomCreator = roomCreator;
    
    // Initialize queue for each mode
    Object.values([
      'tdm', 'domination', 'ctf', 'boss'
    ]).forEach(mode => {
      this.queue.set(mode as GameMode, []);
    });
  }

  // ============================================================
  // QUEUE MANAGEMENT
  // ============================================================

  addToQueue(ticket: MatchmakingTicket) {
    const modeQueue = this.queue.get(ticket.preferredMode);
    if (!modeQueue) {
      this.queue.set(ticket.preferredMode, []);
    }
    
    this.queue.get(ticket.preferredMode)!.push(ticket);
    console.log(`[MATCHMAKER] ${ticket.playerName} joined ${ticket.preferredMode} queue. Queue size: ${this.queue.get(ticket.preferredMode)!.length}`);
  }

  removeFromQueue(playerId: string) {
    this.queue.forEach((queue, mode) => {
      const index = queue.findIndex(t => t.playerId === playerId);
      if (index !== -1) {
        queue.splice(index, 1);
        console.log(`[MATCHMAKER] ${playerId} left ${mode} queue`);
      }
    });
  }

  getQueuePosition(playerId: string): number {
    for (const [mode, queue] of this.queue) {
      const index = queue.findIndex(t => t.playerId === playerId);
      if (index !== -1) {
        return index + 1;
      }
    }
    return -1;
  }

  // ============================================================
  // MATCHMAKING LOGIC
  // ============================================================

  processQueue() {
    // Process each mode queue
    this.queue.forEach((queue, mode) => {
      if (queue.length < 2) return;
      
      // Sort by skill rating
      queue.sort((a, b) => a.skillRating - b.skillRating);
      
      // Try to form matches
      while (queue.length >= 2) {
        const match = this.findMatch(queue, mode);
        if (!match) break;
        
        this.createMatch(match, mode);
        
        // Remove matched players from queue
        match.forEach(ticket => {
          const index = queue.indexOf(ticket);
          if (index !== -1) {
            queue.splice(index, 1);
          }
        });
      }
    });
  }

  private findMatch(queue: MatchmakingTicket[], mode: GameMode): MatchmakingTicket[] | null {
    // Simple match: take first two players close in skill
    if (queue.length < 2) return null;
    
    const p1 = queue[0];
    const p2 = queue[1];
    
    if (Math.abs(p1.skillRating - p2.skillRating) <= SKILL_TOLERANCE) {
      return [p1, p2];
    }
    
    // If no close match, pair the first two anyway (casual mode)
    if (mode === 'tdm') {
      return [p1, p2];
    }
    
    return null;
  }

  private createMatch(tickets: MatchmakingTicket[], mode: GameMode) {
    // Create a new room
    const roomName = `AutoMatch ${mode} ${Date.now()}`;
    
    // In a real implementation, this would create the room via the game server
    // For now, we'll emit to the players to join a pre-created room
    
    console.log(`[MATCHMAKER] Creating match: ${roomName}`);
    
    // Notify players
    tickets.forEach(ticket => {
      this.io.emit('match_found', { roomId: `match_${ticket.playerId}` });
    });
  }

  // ============================================================
  // SKILL-BASED MATCHMAKING
  // ============================================================

  updateSkillRating(playerId: string, actual: number, expected: number) {
    // Elo-style rating update
    const K = 32; // Adjustment factor
    const newRating = actual + K * (expected - actual);
    
    // In a real implementation, save to database
    console.log(`[MATCHMAKER] Player ${playerId} rating updated to ${newRating}`);
    
    return newRating;
  }

  // ============================================================
  // TEAM BALANCING
  // ============================================================

  balanceTeams(players: MatchmakingTicket[]): { red: string[]; blue: string[] } {
    // Sort by skill
    const sorted = [...players].sort((a, b) => b.skillRating - a.skillRating);
    
    const red: string[] = [];
    const blue: string[] = [];
    
    sorted.forEach((player, index) => {
      if (index % 2 === 0) {
        red.push(player.playerId);
      } else {
        blue.push(player.playerId);
      }
    });
    
    return { red, blue };
  }
}
