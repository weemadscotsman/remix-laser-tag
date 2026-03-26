// ============================================================
// REMIX: MASSIVE MULTIPLAYER LASER TAG - SHARED TYPES
// ============================================================

export const GAME_CONSTANTS = {
  // Player
  PLAYER_HEIGHT: 1.8,
  PLAYER_RADIUS: 0.4,
  PLAYER_SPEED: 8,
  PLAYER_SPRINT_MULTIPLIER: 1.5,
  PLAYER_HEALTH: 3,
  PLAYER_RESPAWN_TIME: 5000,
  PLAYER_INVULNERABLE_TIME: 2000,
  
  // Weapons
  LASER_DAMAGE: 1,
  LASER_COOLDOWN: 300,
  LASER_RANGE: 100,
  LASER_SPEED: 50,
  RAPID_FIRE_COOLDOWN: 100,
  
  // Scoring
  POINTS_PER_TAG: 1,
  POINTS_PER_POWERUP: 2,
  WIN_SCORE: 50,
  
  // Power-ups
  POWERUP_SPAWN_INTERVAL: 15000,
  POWERUP_DURATION: 8000,
  SPEED_BOOST_MULTIPLIER: 2,
  DAMAGE_BOOST_MULTIPLIER: 2,
  SHIELD_DURATION: 3000,
  
  // Arena
  ARENA_SIZE: 100,
  ARENA_GRID_SIZE: 5,
  
  // Networking
  TICK_RATE: 60,
  SERVER_TICK_RATE: 20,
  CLIENT_INTERPOLATION_DELAY: 100,
  
  // Teams
  TEAM_RED: 'red',
  TEAM_BLUE: 'blue',
  TEAM_SPECTATOR: 'spectator',
  
  // Classes
  CLASS_SCOUT: 'scout',
  CLASS_SENTINEL: 'sentinel',
  CLASS_WARDEN: 'warden',
  CLASS_PHANTOM: 'phantom',
  
  // Game modes
  MODE_TDM: 'tdm',
  MODE_DOMINATION: 'domination',
  MODE_CTF: 'ctf',
  MODE_BOSS: 'boss',
} as const;

export type Team = typeof GAME_CONSTANTS.TEAM_RED | typeof GAME_CONSTANTS.TEAM_BLUE | typeof GAME_CONSTANTS.TEAM_SPECTATOR;
export type PlayerClass = typeof GAME_CONSTANTS.CLASS_SCOUT | typeof GAME_CONSTANTS.CLASS_SENTINEL | typeof GAME_CONSTANTS.CLASS_WARDEN | typeof GAME_CONSTANTS.CLASS_PHANTOM;
export type GameMode = typeof GAME_CONSTANTS.MODE_TDM | typeof GAME_CONSTANTS.MODE_DOMINATION | typeof GAME_CONSTANTS.MODE_CTF | typeof GAME_CONSTANTS.MODE_BOSS;
export type PowerUpType = 'speed' | 'rapid' | 'shield' | 'health' | 'damage';
export type GameState = 'lobby' | 'countdown' | 'playing' | 'paused' | 'ended';

export interface Vector3 {
  x: number;
  y: number;
  z: number;
}

export interface PlayerState {
  id: string;
  name: string;
  team: Team;
  class: PlayerClass;
  position: Vector3;
  rotation: number; // Y-axis rotation in radians
  health: number;
  score: number;
  kills: number;
  deaths: number;
  assists: number;
  powerUps: ActivePowerUp[];
  isAlive: boolean;
  isInvulnerable: boolean;
  respawnTime: number | null;
  lastShotTime: number;
  connectionQuality: 'good' | 'medium' | 'poor';
}

export interface ActivePowerUp {
  type: PowerUpType;
  expiresAt: number;
}

export interface LaserShot {
  id: string;
  ownerId: string;
  position: Vector3;
  direction: Vector3;
  speed: number;
  damage: number;
  isActive: boolean;
  createdAt: number;
}

export interface PowerUp {
  id: string;
  type: PowerUpType;
  position: Vector3;
  isCollected: boolean;
  spawnTime: number;
}

export interface ArenaTile {
  x: number;
  z: number;
  type: 'floor' | 'wall' | 'cover' | 'spawn_red' | 'spawn_blue' | 'powerup_spawn' | 'objective';
  height: number;
  destructible: boolean;
  health: number | null;
}

export interface Arena {
  id: string;
  name: string;
  theme: 'neon_city' | 'cyber_garden' | 'the_grid' | 'alien_hive' | 'desert_factory';
  seed: number;
  tiles: ArenaTile[][];
  size: { width: number; depth: number };
  spawnPoints: {
    red: Vector3[];
    blue: Vector3[];
  };
  powerUpSpawns: Vector3[];
  objectives: Objective[];
}

export interface Objective {
  id: string;
  type: 'domination_point' | 'flag' | 'boss_spawn';
  position: Vector3;
  team: Team | null;
  progress: number;
  isCaptured: boolean;
}

export interface GameRoom {
  id: string;
  name: string;
  mode: GameMode;
  state: GameState;
  arena: Arena;
  players: Map<string, PlayerState>;
  spectators: string[];
  shots: LaserShot[];
  powerUps: PowerUp[];
  scores: { red: number; blue: number };
  timeRemaining: number;
  maxPlayers: number;
  isPublic: boolean;
  createdAt: number;
}

export interface MatchmakingTicket {
  playerId: string;
  playerName: string;
  preferredMode: GameMode;
  skillRating: number;
  createdAt: number;
}

export interface PlayerClassStats {
  speed: number;
  health: number;
  fireRate: number;
  damage: number;
  specialAbility: string;
  description: string;
}

export const CLASS_STATS: Record<PlayerClass, PlayerClassStats> = {
  [GAME_CONSTANTS.CLASS_SCOUT]: {
    speed: 12,
    health: 2,
    fireRate: 200,
    damage: 1,
    specialAbility: 'dash',
    description: 'Fast mover, high fire rate, low health'
  },
  [GAME_CONSTANTS.CLASS_SENTINEL]: {
    speed: 5,
    health: 5,
    fireRate: 500,
    damage: 1,
    specialAbility: 'barrier',
    description: 'Slow, tanky, deployable shield'
  },
  [GAME_CONSTANTS.CLASS_WARDEN]: {
    speed: 7,
    health: 3,
    fireRate: 400,
    damage: 1,
    specialAbility: 'heal_pulse',
    description: 'Balanced, can heal nearby allies'
  },
  [GAME_CONSTANTS.CLASS_PHANTOM]: {
    speed: 9,
    health: 2,
    fireRate: 350,
    damage: 2,
    specialAbility: 'cloak',
    description: 'Stealthy, high damage, fragile'
  }
};

// ============================================================
// NETWORK EVENTS (Client <-> Server)
// ============================================================

export interface ClientToServerEvents {
  // Auth
  'auth': (data: { playerId: string; token: string }) => void;
  
  // Matchmaking
  'join_queue': (data: { mode: GameMode; name: string }) => void;
  'leave_queue': () => void;
  'create_room': (data: { name: string; mode: GameMode; isPublic: boolean; maxPlayers: number }) => void;
  'join_room': (data: { roomId: string }) => void;
  'leave_room': () => void;
  
  // Gameplay
  'player_input': (data: { 
    movement: { forward: boolean; backward: boolean; left: boolean; right: boolean; sprint: boolean };
    lookDirection: number;
  }) => void;
  'player_shoot': (data: { direction: Vector3 }) => void;
  'player_hit': (data: { shotId: string; targetId: string }) => void;
  'collect_powerup': (data: { powerUpId: string }) => void;
  'use_ability': (data: { abilityIndex: number }) => void;
  
  // Chat
  'send_message': (data: { text: string; channel: 'all' | 'team' }) => void;
  
  // Settings
  'set_class': (data: { class: PlayerClass }) => void;
  'set_team': (data: { team: Team }) => void;
  
  // Debug
  'debug_command': (data: { command: string }) => void;
}

export interface ServerToClientEvents {
  // Auth
  'auth_result': (data: { success: boolean; playerId?: string; error?: string }) => void;
  
  // Matchmaking
  'queue_joined': (data: { ticketId: string; position: number }) => void;
  'queue_left': () => void;
  'queue_update': (data: { position: number; estimatedWait: number }) => void;
  'match_found': (data: { roomId: string }) => void;
  
  // Room
  'room_joined': (data: { room: SerializedGameRoom; playerId: string }) => void;
  'room_left': (data: { reason: string }) => void;
  'room_update': (data: Partial<GameRoom>) => void;
  'player_joined': (data: { player: PlayerState }) => void;
  'player_left': (data: { playerId: string; reason: string }) => void;
  
  // Game state
  'game_state': (data: { 
    state: GameState;
    timeRemaining: number;
    scores: { red: number; blue: number };
  }) => void;
  'game_countdown': (data: { count: number }) => void;
  'game_started': () => void;
  'game_ended': (data: { winner: Team; scores: { red: number; blue: number } }) => void;
  
  // Players
  'player_state': (data: { player: PlayerState }) => void;
  'players_snapshot': (data: { players: PlayerState[] }) => void;
  'player_hit': (data: { shooterId: string; targetId: string; damage: number; health: number; killed: boolean }) => void;
  'player_killed': (data: { killerId: string; victimId: string; killstreak: number }) => void;
  'player_respawned': (data: { playerId: string; position: Vector3 }) => void;
  'player_score': (data: { playerId: string; score: number; totalScore: number }) => void;
  
  // Combat
  'shot_fired': (data: { shot: LaserShot }) => void;
  'shot_hit': (data: { shotId: string; hitPosition: Vector3 }) => void;
  'shot_missed': (data: { shotId: string }) => void;
  
  // Power-ups
  'powerup_spawned': (data: { powerUp: PowerUp }) => void;
  'powerup_collected': (data: { powerUpId: string; collectorId: string; type: PowerUpType }) => void;
  'powerup_expired': (data: { powerUpId: string }) => void;
  'powerup_effect': (data: { playerId: string; powerUp: ActivePowerUp }) => void;
  
  // Arena
  'arena_update': (data: { arena: Arena }) => void;
  'tile_destroyed': (data: { x: number; z: number; newType: string }) => void;
  
  // Chat
  'chat_message': (data: { playerId: string; playerName: string; text: string; channel: 'all' | 'team'; timestamp: number }) => void;
  
  // Error
  'error': (data: { code: string; message: string }) => void;
  
  // Nan Commentary
  'nan_event': (data: { nanName: string; event: string; intensity: number }) => void;
}

export interface SerializedGameRoom extends Omit<GameRoom, 'players' | 'spectators' | 'shots' | 'powerUps' | 'arena'> {
  players: PlayerState[];
  spectators: string[];
  shots: LaserShot[];
  powerUps: PowerUp[];
  arena: Arena;
}

// ============================================================
// PROCEDURAL GENERATION TYPES
// ============================================================

export interface ProceduralConfig {
  seed: number;
  size: { width: number; depth: number };
  gridSize: number;
  theme: Arena['theme'];
  complexity: 'simple' | 'medium' | 'complex';
  spawnPointCount: number;
  coverDensity: number;
  verticalLevels: number;
  destructibleRatio: number;
}

export interface GenerationStep {
  name: string;
  progress: number;
  data: unknown;
}

// ============================================================
// PROGRESSION & ECONOMY
// ============================================================

export interface PlayerProfile {
  id: string;
  name: string;
  level: number;
  xp: number;
  totalKills: number;
  totalDeaths: number;
  totalWins: number;
  totalMatches: number;
  favoriteClass: PlayerClass | null;
  skins: string[];
  achievements: string[];
  stats: {
    bestKillstreak: number;
    bestScore: number;
    totalDamageDealt: number;
    totalHealing: number;
    totalTimePlayed: number;
  };
}

export interface Skin {
  id: string;
  name: string;
  class: PlayerClass | 'universal';
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  cost: number;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  pattern: 'solid' | 'striped' | 'camouflage' | 'neon' | 'holographic';
}

export interface Achievement {
  id: string;
  name: string;
  description: string;
  icon: string;
  xpReward: number;
  requirement: {
    type: string;
    value: number;
  };
}

// ============================================================
// NANS COMMENTARY SYSTEM
// ============================================================

export interface NanComment {
  id: string;
  nanName: 'ethel' | 'margaret' | 'maureen' | 'nonna' | 'dorothy' | 'gran';
  lines: string[];
  trigger: NanEventType;
  minInterval: number;
  probability: number;
}

export type NanEventType = 
  | 'player_shoot'
  | 'player_hit'
  | 'player_kill'
  | 'player_death'
  | 'killstreak_3'
  | 'killstreak_5'
  | 'killstreak_10'
  | 'team_capture'
  | 'powerup_collect'
  | 'low_health'
  | 'spawn'
  | 'game_start'
  | 'game_end'
  | 'boss_spawn'
  | 'boss_killed';

// ============================================================
// EXPORT ALL
// ============================================================

export default {
  GAME_CONSTANTS,
  CLASS_STATS,
  CLASS_STATS,
  type Vector3,
  type Team,
  type PlayerClass,
  type GameMode,
  type PowerUpType,
  type GameState,
  type PlayerState,
  type LaserShot,
  type PowerUp,
  type ArenaTile,
  type Arena,
  type Objective,
  type GameRoom,
  type MatchmakingTicket,
  type PlayerClassStats,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SerializedGameRoom,
  type ProceduralConfig,
  type GenerationStep,
  type PlayerProfile,
  type Skin,
  type Achievement,
  type NanComment,
  type NanEventType,
};
