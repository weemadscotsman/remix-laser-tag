// ============================================================
// GAME ROOM - Authoritative game state management
// ============================================================

import { Socket } from 'socket.io';
import { 
  GAME_CONSTANTS,
  GameMode,
  GameState,
  Team,
  PlayerClass,
  PlayerState,
  LaserShot,
  PowerUp,
  Arena,
  Vector3,
  SerializedGameRoom,
  CLASS_STATS
} from '../../shared/types';
import { ArenaGenerator } from './arenaGenerator';

interface RoomConfig {
  id: string;
  name: string;
  mode: GameMode;
  maxPlayers: number;
  isPublic: boolean;
}

interface PlayerConnection {
  socket: Socket;
  state: PlayerState;
}

export class GameRoom {
  id: string;
  name: string;
  mode: GameMode;
  state: GameState = 'lobby';
  arena: Arena;
  players = new Map<string, PlayerConnection>();
  spectators = new Set<string>();
  shots: LaserShot[] = [];
  powerUps: PowerUp[] = [];
  scores = { red: 0, blue: 0 };
  timeRemaining = 0;
  maxPlayers: number;
  isPublic: boolean;
  createdAt: number;
  
  // Countdown
  private countdownTimer: NodeJS.Timeout | null = null;
  private countdownValue = 0;
  
  // Game loop
  private updateInterval: NodeJS.Timeout | null = null;
  
  // Input buffers
  private inputBuffers = new Map<string, any>();
  
  // Power-up spawning
  private powerUpSpawnTimer: NodeJS.Timeout | null = null;

  constructor(config: RoomConfig) {
    this.id = config.id;
    this.name = config.name;
    this.mode = config.mode;
    this.maxPlayers = config.maxPlayers;
    this.isPublic = config.isPublic;
    this.createdAt = Date.now();
    
    // Generate arena
    const generator = new ArenaGenerator();
    this.arena = generator.generate({
      seed: Date.now(),
      size: { width: GAME_CONSTANTS.ARENA_SIZE, depth: GAME_CONSTANTS.ARENA_SIZE },
      gridSize: GAME_CONSTANTS.ARENA_GRID_SIZE,
      theme: 'neon_city',
      complexity: 'medium',
      spawnPointCount: 8,
      coverDensity: 0.3,
      verticalLevels: 2,
      destructibleRatio: 0.2
    });
    
    // Start power-up spawner
    this.startPowerUpSpawner();
  }

  // ============================================================
  // PLAYER MANAGEMENT
  // ============================================================

  addPlayer(playerId: string, socket: Socket, options: { name: string; team: Team; class: PlayerClass }) {
    const classStats = CLASS_STATS[options.class];
    const spawnPoint = this.getSpawnPoint(options.team);
    
    const player: PlayerState = {
      id: playerId,
      name: options.name,
      team: options.team,
      class: options.class,
      position: spawnPoint,
      rotation: 0,
      health: classStats.health || GAME_CONSTANTS.PLAYER_HEALTH,
      score: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      powerUps: [],
      isAlive: true,
      isInvulnerable: true,
      respawnTime: null,
      lastShotTime: 0,
      connectionQuality: 'good'
    };
    
    this.players.set(playerId, { socket, state: player });
    
    // Remove invulnerability after delay
    setTimeout(() => {
      const p = this.players.get(playerId);
      if (p) p.state.isInvulnerable = false;
    }, GAME_CONSTANTS.PLAYER_INVULNERABLE_TIME);
    
    return player;
  }

  removePlayer(playerId: string) {
    this.players.delete(playerId);
    
    // If game in progress and no players left on a team, end game
    if (this.state === 'playing') {
      const redCount = this.getTeamCount(GAME_CONSTANTS.TEAM_RED);
      const blueCount = this.getTeamCount(GAME_CONSTANTS.TEAM_BLUE);
      
      if (redCount === 0 || blueCount === 0) {
        const winner = redCount > 0 ? GAME_CONSTANTS.TEAM_RED : GAME_CONSTANTS.TEAM_BLUE;
        this.endGame(winner);
      }
    }
  }

  getTeamCount(team: Team): number {
    let count = 0;
    this.players.forEach(p => {
      if (p.state.team === team) count++;
    });
    return count;
  }

  getAutoBalanceTeam(): Team {
    const redCount = this.getTeamCount(GAME_CONSTANTS.TEAM_RED);
    const blueCount = this.getTeamCount(GAME_CONSTANTS.TEAM_BLUE);
    return redCount <= blueCount ? GAME_CONSTANTS.TEAM_RED : GAME_CONSTANTS.TEAM_BLUE;
  }

  // ============================================================
  // SPAWN SYSTEM
  // ============================================================

  getSpawnPoint(team: Team): Vector3 {
    const spawns = team === GAME_CONSTANTS.TEAM_RED 
      ? this.arena.spawnPoints.red 
      : this.arena.spawnPoints.blue;
    
    if (spawns.length === 0) {
      return { x: team === GAME_CONSTANTS.TEAM_RED ? -20 : 20, y: 0, z: 0 };
    }
    
    const spawn = spawns[Math.floor(Math.random() * spawns.length)];
    return { ...spawn };
  }

  respawnPlayer(playerId: string) {
    const player = this.players.get(playerId);
    if (!player) return;
    
    const classStats = CLASS_STATS[player.state.class];
    const spawnPoint = this.getSpawnPoint(player.state.team);
    
    player.state.position = spawnPoint;
    player.state.health = classStats.health || GAME_CONSTANTS.PLAYER_HEALTH;
    player.state.isAlive = true;
    player.state.isInvulnerable = true;
    player.state.respawnTime = null;
    
    setTimeout(() => {
      const p = this.players.get(playerId);
      if (p) p.state.isInvulnerable = false;
    }, GAME_CONSTANTS.PLAYER_INVULNERABLE_TIME);
    
    // Emit respawn event
    player.socket.emit('player_respawned', { playerId, position: spawnPoint });
  }

  // ============================================================
  // GAME FLOW
  // ============================================================

  startCountdown() {
    if (this.countdownTimer) return;
    
    this.state = 'countdown';
    this.countdownValue = 5;
    
    const tick = () => {
      if (this.countdownValue > 0) {
        // Emit countdown
        this.broadcast('game_countdown', { count: this.countdownValue });
        this.countdownValue--;
        this.countdownTimer = setTimeout(tick, 1000);
      } else {
        this.startGame();
      }
    };
    
    tick();
  }

  startGame() {
    if (this.countdownTimer) {
      clearTimeout(this.countdownTimer);
      this.countdownTimer = null;
    }
    
    this.state = 'playing';
    this.scores = { red: 0, blue: 0 };
    this.timeRemaining = this.getGameDuration();
    this.shots = [];
    this.powerUps = [];
    
    // Reset all players
    this.players.forEach((player, id) => {
      const spawnPoint = this.getSpawnPoint(player.state.team);
      player.state.position = spawnPoint;
      player.state.health = GAME_CONSTANTS.PLAYER_HEALTH;
      player.state.score = 0;
      player.state.kills = 0;
      player.state.deaths = 0;
      player.state.isAlive = true;
      player.state.isInvulnerable = false;
    });
    
    this.broadcast('game_started', {});
    this.broadcast('arena_update', { arena: this.arena });
    
    console.log(`[GAME] ${this.name} started`);
  }

  endGame(winner: Team) {
    this.state = 'ended';
    
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }
    
    // Reset to lobby after delay
    setTimeout(() => {
      this.state = 'lobby';
      this.broadcast('game_state', { state: 'lobby', timeRemaining: 0, scores: this.scores });
    }, 10000);
    
    console.log(`[GAME] ${this.name} ended. Winner: ${winner}`);
  }

  getGameDuration(): number {
    switch (this.mode) {
      case GAME_CONSTANTS.MODE_TDM:
        return 10 * 60 * 1000; // 10 minutes
      case GAME_CONSTANTS.MODE_DOMINATION:
        return 15 * 60 * 1000;
      case GAME_CONSTANTS.MODE_CTF:
        return 12 * 60 * 1000;
      default:
        return 10 * 60 * 1000;
    }
  }

  // ============================================================
  // GAME UPDATE LOOP
  // ============================================================

  update() {
    if (this.state !== 'playing') return;
    
    const deltaTime = 1 / GAME_CONSTANTS.SERVER_TICK_RATE;
    
    // Update time
    this.timeRemaining -= deltaTime * 1000;
    if (this.timeRemaining <= 0) {
      // Time's up - team with most kills wins
      const winner = this.scores.red >= this.scores.blue ? GAME_CONSTANTS.TEAM_RED : GAME_CONSTANTS.TEAM_BLUE;
      this.endGame(winner);
      return;
    }
    
    // Process player inputs
    this.inputBuffers.forEach((input, playerId) => {
      this.processPlayerMovement(playerId, input, deltaTime);
    });
    
    // Update shots
    this.updateShots(deltaTime);
    
    // Update power-ups
    this.updatePowerUps(deltaTime);
    
    // Check respawns
    this.checkRespawns();
    
    // Broadcast player positions (at lower rate)
    this.broadcastPlayersSnapshot();
  }

  private processPlayerMovement(playerId: string, input: any, deltaTime: number) {
    const player = this.players.get(playerId);
    if (!player || !player.state.isAlive) return;
    
    const classStats = CLASS_STATS[player.state.class];
    const speed = classStats.speed || GAME_CONSTANTS.PLAYER_SPEED;
    
    // Apply sprint
    let actualSpeed = speed;
    if (input.sprint) actualSpeed *= GAME_CONSTANTS.PLAYER_SPRINT_MULTIPLIER;
    
    // Apply speed boost
    const speedBoost = player.state.powerUps.find(p => p.type === 'speed');
    if (speedBoost) actualSpeed *= GAME_CONSTANTS.SPEED_BOOST_MULTIPLIER;
    
    // Calculate movement direction
    let moveX = 0;
    let moveZ = 0;
    
    if (input.forward) moveZ -= 1;
    if (input.backward) moveZ += 1;
    if (input.left) moveX -= 1;
    if (input.right) moveX += 1;
    
    // Normalize diagonal movement
    const magnitude = Math.sqrt(moveX * moveX + moveZ * moveZ);
    if (magnitude > 0) {
      moveX = (moveX / magnitude) * actualSpeed * deltaTime;
      moveZ = (moveZ / magnitude) * actualSpeed * deltaTime;
    }
    
    // Apply rotation
    player.state.rotation = input.lookDirection;
    
    // Simple collision detection with walls
    const newX = player.state.position.x + moveX;
    const newZ = player.state.position.z + moveZ;
    
    // Check bounds
    const halfArena = GAME_CONSTANTS.ARENA_SIZE / 2;
    if (Math.abs(newX) < halfArena && Math.abs(newZ) < halfArena) {
      // Check wall collision
      const gridX = Math.floor((newX + halfArena) / GAME_CONSTANTS.ARENA_GRID_SIZE);
      const gridZ = Math.floor((newZ + halfArena) / GAME_CONSTANTS.ARENA_GRID_SIZE);
      
      if (gridX >= 0 && gridX < this.arena.tiles.length && gridZ >= 0 && gridZ < this.arena.tiles[0].length) {
        const tile = this.arena.tiles[gridX][gridZ];
        if (tile.type !== 'wall') {
          player.state.position.x = newX;
          player.state.position.z = newZ;
        }
      }
    }
  }

  private updateShots(deltaTime: number) {
    const toRemove: string[] = [];
    
    this.shots.forEach(shot => {
      if (!shot.isActive) {
        toRemove.push(shot.id);
        return;
      }
      
      // Move shot
      shot.position.x += shot.direction.x * shot.speed * deltaTime;
      shot.position.z += shot.direction.z * shot.speed * deltaTime;
      
      // Check range
      if (Date.now() - shot.createdAt > 3000) {
        shot.isActive = false;
        toRemove.push(shot.id);
        return;
      }
      
      // Check wall collision
      const gridX = Math.floor((shot.position.x + GAME_CONSTANTS.ARENA_SIZE / 2) / GAME_CONSTANTS.ARENA_GRID_SIZE);
      const gridZ = Math.floor((shot.position.z + GAME_CONSTANTS.ARENA_SIZE / 2) / GAME_CONSTANTS.ARENA_GRID_SIZE);
      
      if (gridX >= 0 && gridX < this.arena.tiles.length && gridZ >= 0 && gridZ < this.arena.tiles[0].length) {
        const tile = this.arena.tiles[gridX][gridZ];
        if (tile.type === 'wall') {
          shot.isActive = false;
          toRemove.push(shot.id);
          return;
        }
      }
      
      // Check player collision
      this.players.forEach((target) => {
        if (target.state.id === shot.ownerId) return;
        if (!target.state.isAlive || target.state.isInvulnerable) return;
        
        const dx = target.state.position.x - shot.position.x;
        const dz = target.state.position.z - shot.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        
        if (dist < GAME_CONSTANTS.PLAYER_RADIUS) {
          // Hit!
          this.handlePlayerHit(shot.id, target.state.id);
          shot.isActive = false;
          toRemove.push(shot.id);
        }
      });
    });
    
    // Clean up inactive shots
    this.shots = this.shots.filter(s => !toRemove.includes(s.id));
  }

  private updatePowerUps(deltaTime: number) {
    const now = Date.now();
    
    this.powerUps.forEach(powerUp => {
      if (powerUp.isCollected) return;
      
      // Check player collision
      this.players.forEach((player) => {
        if (!player.state.isAlive) return;
        
        const dx = player.state.position.x - powerUp.position.x;
        const dz = player.state.position.z - powerUp.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        
        if (dist < 1) {
          // Collected!
          powerUp.isCollected = true;
          this.applyPowerUp(player.state.id, powerUp);
        }
      });
      
      // Expire after 30 seconds
      if (now - powerUp.spawnTime > 30000) {
        powerUp.isCollected = true;
      }
    });
    
    // Remove collected/expired
    this.powerUps = this.powerUps.filter(p => !p.isCollected);
  }

  private checkRespawns() {
    const now = Date.now();
    
    this.players.forEach((player) => {
      if (!player.state.isAlive && player.state.respawnTime && now >= player.state.respawnTime) {
        this.respawnPlayer(player.state.id);
      }
    });
  }

  private broadcastPlayersSnapshot() {
    const snapshot = Array.from(this.players.values()).map(p => p.state);
    this.broadcast('players_snapshot', { players: snapshot });
  }

  private broadcast(event: string, data: any) {
    this.players.forEach(player => {
      player.socket.emit(event as any, data);
    });
  }

  // ============================================================
  // COMBAT
  // ============================================================

  handlePlayerInput(playerId: string, input: any) {
    this.inputBuffers.set(playerId, input);
  }

  handlePlayerShoot(playerId: string, direction: Vector3): LaserShot | null {
    const player = this.players.get(playerId);
    if (!player || !player.state.isAlive) return null;
    
    const now = Date.now();
    const classStats = CLASS_STATS[player.state.class];
    const cooldown = classStats.fireRate || GAME_CONSTANTS.LASER_COOLDOWN;
    
    // Check rapid fire power-up
    const rapidFire = player.state.powerUps.find(p => p.type === 'rapid');
    const actualCooldown = rapidFire ? GAME_CONSTANTS.RAPID_FIRE_COOLDOWN : cooldown;
    
    if (now - player.state.lastShotTime < actualCooldown) return null;
    
    player.state.lastShotTime = now;
    
    const shot: LaserShot = {
      id: `shot_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      ownerId: playerId,
      position: { ...player.state.position },
      direction: this.normalizeVector(direction),
      speed: GAME_CONSTANTS.LASER_SPEED,
      damage: GAME_CONSTANTS.LASER_DAMAGE,
      isActive: true,
      createdAt: now
    };
    
    this.shots.push(shot);
    return shot;
  }

  handlePlayerHit(shotId: string, targetId: string): { shooterId: string; targetId: string; damage: number; health: number; killed: boolean } | null {
    const shot = this.shots.find(s => s.id === shotId);
    if (!shot || !shot.isActive) return null;
    
    const shooter = this.players.get(shot.ownerId);
    const target = this.players.get(targetId);
    if (!shooter || !target) return null;
    
    if (target.state.isInvulnerable) return null;
    
    // Check damage boost
    let damage = shot.damage;
    const damageBoost = shooter.state.powerUps.find(p => p.type === 'damage');
    if (damageBoost) damage *= GAME_CONSTANTS.DAMAGE_BOOST_MULTIPLIER;
    
    target.state.health -= damage;
    
    // Check if killed
    let killed = false;
    if (target.state.health <= 0) {
      target.state.health = 0;
      target.state.isAlive = false;
      target.state.deaths++;
      target.state.respawnTime = Date.now() + GAME_CONSTANTS.PLAYER_RESPAWN_TIME;
      killed = true;
      
      shooter.state.kills++;
      shooter.state.score += GAME_CONSTANTS.POINTS_PER_TAG;
      
      // Update team score
      this.scores[shooter.state.team]++;
      
      shooter.socket.emit('player_score', {
        playerId: shooter.state.id,
        score: shooter.state.score,
        totalScore: this.scores[shooter.state.team]
      });
    }
    
    return {
      shooterId: shot.ownerId,
      targetId,
      damage,
      health: target.state.health,
      killed
    };
  }

  handlePowerUpCollection(playerId: string, powerUpId: string) {
    const powerUp = this.powerUps.find(p => p.id === powerUpId);
    if (!powerUp || powerUp.isCollected) return null;
    
    const player = this.players.get(playerId);
    if (!player) return null;
    
    powerUp.isCollected = true;
    this.applyPowerUp(playerId, powerUp);
    
    return powerUp;
  }

  private applyPowerUp(playerId: string, powerUp: PowerUp) {
    const player = this.players.get(playerId);
    if (!player) return;
    
    const effect: PowerUp['type'] = powerUp.type;
    
    switch (effect) {
      case 'health':
        player.state.health = Math.min(player.state.health + 1, GAME_CONSTANTS.PLAYER_HEALTH);
        break;
      case 'speed':
      case 'rapid':
      case 'damage':
      case 'shield':
        player.state.powerUps.push({
          type: effect,
          expiresAt: Date.now() + GAME_CONSTANTS.POWERUP_DURATION
        });
        break;
    }
    
    // Remove expired power-ups
    player.state.powerUps = player.state.powerUps.filter(p => Date.now() < p.expiresAt);
  }

  handleAbilityUse(playerId: string, abilityIndex: number) {
    const player = this.players.get(playerId);
    if (!player || !player.state.isAlive) return;
    
    const classStats = CLASS_STATS[player.state.class];
    
    switch (classStats.specialAbility) {
      case 'dash':
        // Quick forward movement
        player.state.position.x += Math.sin(player.state.rotation) * 5;
        player.state.position.z += Math.cos(player.state.rotation) * 5;
        break;
      case 'heal_pulse':
        // Heal nearby allies
        this.players.forEach(p => {
          if (p.state.team === player.state.team && p.state.id !== playerId) {
            const dx = p.state.position.x - player.state.position.x;
            const dz = p.state.position.z - player.state.position.z;
            if (Math.sqrt(dx * dx + dz * dz) < 10) {
              p.state.health = Math.min(p.state.health + 1, GAME_CONSTANTS.PLAYER_HEALTH);
            }
          }
        });
        break;
    }
  }

  // ============================================================
  // POWER-UP SPAWNER
  // ============================================================

  private startPowerUpSpawner() {
    const spawn = () => {
      if (this.state === 'playing' && this.powerUps.length < 5) {
        this.spawnPowerUp();
      }
      this.powerUpSpawnTimer = setTimeout(spawn, GAME_CONSTANTS.POWERUP_SPAWN_INTERVAL);
    };
    
    this.powerUpSpawnTimer = setTimeout(spawn, GAME_CONSTANTS.POWERUP_SPAWN_INTERVAL);
  }

  private spawnPowerUp() {
    const halfArena = GAME_CONSTANTS.ARENA_SIZE / 2 - 5;
    const types: PowerUp['type'][] = ['speed', 'rapid', 'shield', 'health', 'damage'];
    
    const powerUp: PowerUp = {
      id: `powerup_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: types[Math.floor(Math.random() * types.length)],
      position: {
        x: (Math.random() * halfArena * 2) - halfArena,
        y: 0.5,
        z: (Math.random() * halfArena * 2) - halfArena
      },
      isCollected: false,
      spawnTime: Date.now()
    };
    
    this.powerUps.push(powerUp);
    this.broadcast('powerup_spawned', { powerUp });
  }

  // ============================================================
  // UTILITIES
  // ============================================================

  private normalizeVector(v: Vector3): Vector3 {
    const mag = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    if (mag === 0) return { x: 0, y: 0, z: 1 };
    return { x: v.x / mag, y: v.y / mag, z: v.z / mag };
  }

  serialize(): SerializedGameRoom {
    return {
      id: this.id,
      name: this.name,
      mode: this.mode,
      state: this.state,
      arena: this.arena,
      players: Array.from(this.players.values()).map(p => p.state),
      spectators: Array.from(this.spectators),
      shots: this.shots,
      powerUps: this.powerUps,
      scores: this.scores,
      timeRemaining: this.timeRemaining,
      maxPlayers: this.maxPlayers,
      isPublic: this.isPublic,
      createdAt: this.createdAt
    };
  }
}
