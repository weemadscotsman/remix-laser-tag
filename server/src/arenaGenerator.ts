// ============================================================
// PROCEDURAL ARENA GENERATOR
// Fully generative, infinite replayability
// ============================================================

import { 
  Arena, 
  ArenaTile, 
  ProceduralConfig, 
  Vector3,
  Objective
} from '../../shared/types';

export class ArenaGenerator {
  private seedrandom: any;
  
  constructor() {
    // Simple seeded random - in production use a proper PRNG
    this.seedrandom = this.createSeededRandom;
  }

  // ============================================================
  // MAIN GENERATION PIPELINE
  // ============================================================

  generate(config: ProceduralConfig): Arena {
    const random = this.seededRandom(config.seed);
    
    // Step 1: Generate base grid
    const gridWidth = Math.floor(config.size.width / config.gridSize);
    const gridDepth = Math.floor(config.size.depth / config.gridSize);
    const tiles = this.generateBaseGrid(gridWidth, gridDepth, config, random);
    
    // Step 2: Create paths/corridors using random walk
    this.carvePaths(tiles, gridWidth, gridDepth, config, random);
    
    // Step 3: Place spawn points
    const spawnPoints = this.placeSpawnPoints(tiles, gridWidth, gridDepth, config, random);
    
    // Step 4: Place cover objects
    this.placeCover(tiles, gridWidth, gridDepth, config, random);
    
    // Step 5: Add vertical elements (platforms, ramps)
    this.addVerticalElements(tiles, gridWidth, gridDepth, config, random);
    
    // Step 6: Place power-up spawn zones
    const powerUpSpawns = this.placePowerUpSpawns(tiles, gridWidth, gridDepth, random);
    
    // Step 7: Add objectives (for specific modes)
    const objectives = this.generateObjectives(config, tiles, gridWidth, gridDepth, random);
    
    // Step 8: Apply theme (textures, colors, decorations)
    this.applyTheme(tiles, gridWidth, gridDepth, config);
    
    return {
      id: `arena_${config.seed}`,
      name: this.generateArenaName(config.theme, random),
      theme: config.theme,
      seed: config.seed,
      tiles,
      size: config.size,
      spawnPoints,
      powerUpSpawns,
      objectives
    };
  }

  // ============================================================
  // STEP 1: BASE GRID
  // ============================================================

  private generateBaseGrid(width: number, depth: number, config: ProceduralConfig, random: () => number): ArenaTile[][] {
    const tiles: ArenaTile[][] = [];
    
    for (let x = 0; x < width; x++) {
      tiles[x] = [];
      for (let z = 0; z < depth; z++) {
        const isEdge = x === 0 || x === width - 1 || z === 0 || z === depth - 1;
        
        tiles[x][z] = {
          x,
          z,
          type: isEdge ? 'wall' : 'floor',
          height: isEdge ? 3 : 0,
          destructible: false,
          health: null
        };
      }
    }
    
    return tiles;
  }

  // ============================================================
  // STEP 2: PATH CARVING (Random Walk + BSP)
  // ============================================================

  private carvePaths(tiles: ArenaTile[][], width: number, depth: number, config: ProceduralConfig, random: () => number) {
    const pathWidth = 2;
    const numPaths = 3 + Math.floor(random() * 3);
    
    // Random walk paths
    for (let p = 0; p < numPaths; p++) {
      let x = Math.floor(width / 2);
      let z = Math.floor(depth / 2);
      const pathLength = Math.floor((width + depth) * 0.6);
      
      for (let i = 0; i < pathLength; i++) {
        // Carve path
        for (let dx = -pathWidth; dx <= pathWidth; dx++) {
          for (let dz = -pathWidth; dz <= pathWidth; dz++) {
            const nx = x + dx;
            const nz = z + dz;
            if (nx > 0 && nx < width - 1 && nz > 0 && nz < depth - 1) {
              if (tiles[nx][nz].type === 'wall') {
                tiles[nx][nz] = {
                  x: nx,
                  z: nz,
                  type: 'floor',
                  height: 0,
                  destructible: false,
                  health: null
                };
              }
            }
          }
        }
        
        // Random direction change
        const dir = Math.floor(random() * 4);
        switch (dir) {
          case 0: x++; break;
          case 1: x--; break;
          case 2: z++; break;
          case 3: z--; break;
        }
        
        // Keep in bounds
        x = Math.max(1, Math.min(width - 2, x));
        z = Math.max(1, Math.min(depth - 2, z));
      }
    }
    
    // Central arena
    const centerX = Math.floor(width / 2);
    const centerZ = Math.floor(depth / 2);
    const arenaRadius = 4;
    
    for (let dx = -arenaRadius; dx <= arenaRadius; dx++) {
      for (let dz = -arenaRadius; dz <= arenaRadius; dz++) {
        const nx = centerX + dx;
        const nz = centerZ + dz;
        if (nx > 0 && nx < width - 1 && nz > 0 && nz < depth - 1) {
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist <= arenaRadius) {
            tiles[nx][nz] = {
              x: nx,
              z: nz,
              type: 'floor',
              height: 0,
              destructible: false,
              health: null
            };
          }
        }
      }
    }
  }

  // ============================================================
  // STEP 3: SPAWN POINTS
  // ============================================================

  private placeSpawnPoints(tiles: ArenaTile[][], width: number, depth: number, config: ProceduralConfig, random: () => number): { red: Vector3[]; blue: Vector3[] } {
    const spawnPoints = { red: [] as Vector3[], blue: [] as Vector3[] };
    const gridSize = config.gridSize;
    
    // Red team - left side
    const redZ = Math.floor(depth / 2);
    for (let i = 0; i < config.spawnPointCount / 2; i++) {
      const z = redZ + (i - 2) * 3;
      spawnPoints.red.push({
        x: (-width / 2 + 3) * gridSize,
        y: 0,
        z: (z - depth / 2) * gridSize
      });
    }
    
    // Blue team - right side
    const blueZ = Math.floor(depth / 2);
    for (let i = 0; i < config.spawnPointCount / 2; i++) {
      const z = blueZ + (i - 2) * 3;
      spawnPoints.blue.push({
        x: (width / 2 - 3) * gridSize,
        y: 0,
        z: (z - depth / 2) * gridSize
      });
    }
    
    return spawnPoints;
  }

  // ============================================================
  // STEP 4: COVER OBJECTS
  // ============================================================

  private placeCover(tiles: ArenaTile[][], width: number, depth: number, config: ProceduralConfig, random: () => number) {
    const numCover = Math.floor(width * depth * config.coverDensity);
    
    for (let i = 0; i < numCover; i++) {
      const x = 1 + Math.floor(random() * (width - 2));
      const z = 1 + Math.floor(random() * (depth - 2));
      
      if (tiles[x][z].type !== 'floor') continue;
      
      // Check if near spawn
      const nearRedSpawn = x < width * 0.2 && z > depth * 0.3 && z < depth * 0.7;
      const nearBlueSpawn = x > width * 0.8 && z > depth * 0.3 && z < depth * 0.7;
      if (nearRedSpawn || nearBlueSpawn) continue;
      
      // Place cover
      const coverType = random() > 0.5 ? 'cover' : 'wall';
      const isDestructible = random() < config.destructibleRatio;
      
      tiles[x][z] = {
        x,
        z,
        type: coverType,
        height: coverType === 'cover' ? 1.2 : 2.5,
        destructible: isDestructible,
        health: isDestructible ? 3 : null
      };
    }
  }

  // ============================================================
  // STEP 5: VERTICAL ELEMENTS
  // ============================================================

  private addVerticalElements(tiles: ArenaTile[][], width: number, depth: number, config: ProceduralConfig, random: () => number) {
    if (config.verticalLevels < 2) return;
    
    const numPlatforms = 2 + Math.floor(random() * 3);
    
    for (let i = 0; i < numPlatforms; i++) {
      // Find a good spot (open area)
      let bestX = Math.floor(width / 2);
      let bestZ = Math.floor(depth / 2);
      let bestScore = 0;
      
      for (let x = 3; x < width - 3; x++) {
        for (let z = 3; z < depth - 3; z++) {
          if (tiles[x][z].type !== 'floor') continue;
          
          // Score based on openness
          let score = 0;
          for (let dx = -2; dx <= 2; dx++) {
            for (let dz = -2; dz <= 2; dz++) {
              if (tiles[x + dx] && tiles[x + dx][z + dz] && tiles[x + dx][z + dz].type === 'floor') {
                score++;
              }
            }
          }
          
          if (score > bestScore) {
            bestScore = score;
            bestX = x;
            bestZ = z;
          }
        }
      }
      
      // Create raised platform
      const platformSize = 2 + Math.floor(random() * 2);
      for (let dx = -platformSize; dx <= platformSize; dx++) {
        for (let dz = -platformSize; dz <= platformSize; dz++) {
          const nx = bestX + dx;
          const nz = bestZ + dz;
          if (nx > 0 && nx < width - 1 && nz > 0 && nz < depth - 1) {
            tiles[nx][nz].height = 1.5 + Math.floor(random() * 2);
          }
        }
      }
      
      // Add ramp
      const rampDir = Math.floor(random() * 4);
      const rampX = bestX + (rampDir === 0 ? 3 : rampDir === 1 ? -3 : 0);
      const rampZ = bestZ + (rampDir === 2 ? 3 : rampDir === 3 ? -3 : 0);
      
      if (rampX > 0 && rampX < width - 1 && rampZ > 0 && rampZ < depth - 1) {
        tiles[rampX][rampZ].height = 0.5;
      }
    }
  }

  // ============================================================
  // STEP 6: POWER-UP SPAWNS
  // ============================================================

  private placePowerUpSpawns(tiles: ArenaTile[][], width: number, depth: number, random: () => number): Vector3[] {
    const spawns: Vector3[] = [];
    const numSpawns = 5 + Math.floor(random() * 5);
    const gridSize = 5;
    
    for (let i = 0; i < numSpawns; i++) {
      let attempts = 0;
      while (attempts < 20) {
        const x = 2 + Math.floor(random() * (width - 4));
        const z = 2 + Math.floor(random() * (depth - 4));
        
        if (tiles[x][z].type === 'floor' && tiles[x][z].height === 0) {
          spawns.push({
            x: (x - width / 2) * gridSize,
            y: 0.5,
            z: (z - depth / 2) * gridSize
          });
          break;
        }
        attempts++;
      }
    }
    
    return spawns;
  }

  // ============================================================
  // STEP 7: OBJECTIVES
  // ============================================================

  private generateObjectives(config: ProceduralConfig, tiles: ArenaTile[][], width: number, depth: number, random: () => number): Objective[] {
    const objectives: Objective[] = [];
    const gridSize = config.gridSize;
    
    // Center domination point
    const centerX = Math.floor(width / 2);
    const centerZ = Math.floor(depth / 2);
    
    objectives.push({
      id: 'dom_point_center',
      type: 'domination_point',
      position: {
        x: (centerX - width / 2) * gridSize,
        y: 1,
        z: (centerZ - depth / 2) * gridSize
      },
      team: null,
      progress: 0,
      isCaptured: false
    });
    
    // Side points
    const sidePoints = [
      { x: Math.floor(width * 0.25), z: Math.floor(depth * 0.25) },
      { x: Math.floor(width * 0.75), z: Math.floor(depth * 0.75) },
      { x: Math.floor(width * 0.25), z: Math.floor(depth * 0.75) },
      { x: Math.floor(width * 0.75), z: Math.floor(depth * 0.25) }
    ];
    
    sidePoints.forEach((pos, i) => {
      objectives.push({
        id: `dom_point_${i}`,
        type: 'domination_point',
        position: {
          x: (pos.x - width / 2) * gridSize,
          y: 1,
          z: (pos.z - depth / 2) * gridSize
        },
        team: null,
        progress: 0,
        isCaptured: false
      });
    });
    
    return objectives;
  }

  // ============================================================
  // STEP 8: THEME APPLICATION
  // ============================================================

  private applyTheme(tiles: ArenaTile[][], width: number, depth: number, config: ProceduralConfig) {
    // Theme data is primarily handled client-side with colors/materials
    // Server just marks tiles - client applies visual styling
  }

  // ============================================================
  // ARENA NAME GENERATION
  // ============================================================

  private generateArenaName(theme: string, random: () => number): string {
    const prefixes: Record<string, string[]> = {
      'neon_city': ['Cyber', 'Neon', 'Electric', 'Laser', 'Digital', 'Pixel', 'Holographic'],
      'cyber_garden': ['Bio', 'Organic', 'Verdant', 'Garden', 'Growing', 'Living'],
      'the_grid': ['System', 'Data', 'Binary', 'Code', 'Logic', 'Core'],
      'alien_hive': ['Xenon', 'Alien', 'Creepy', 'Organic', 'Hivemind', 'Symbiotic'],
      'desert_factory': ['Industrial', 'Rusted', 'Abandoned', 'Forgotten', 'Steel', 'Manufactured']
    };
    
    const suffixes: Record<string, string[]> = {
      'neon_city': ['City', 'District', 'Sector', 'Zone', 'Block', 'Quarter'],
      'cyber_garden': ['Gardens', 'Sanctuary', 'Haven', 'Forest', 'Meadow', 'Grove'],
      'the_grid': ['Array', 'Matrix', 'Network', 'Grid', 'Nexus', 'Core'],
      'alien_hive': ['Hive', 'Nest', 'Colony', 'Warren', 'Burrow', 'Complex'],
      'desert_factory': ['Factory', 'Plant', 'Mill', 'Works', 'Foundry', 'Warehouse']
    };
    
    const prefixList = prefixes[theme] || prefixes['neon_city'];
    const suffixList = suffixes[theme] || suffixes['neon_city'];
    
    const prefix = prefixList[Math.floor(random() * prefixList.length)];
    const suffix = suffixList[Math.floor(random() * suffixList.length)];
    
    return `${prefix} ${suffix}`;
  }

  // ============================================================
  // SEEDED RANDOM
  // ============================================================

  private seededRandom(seed: number): () => number {
    let state = seed;
    return () => {
      state = (state * 1103515245 + 12345) & 0x7fffffff;
      return state / 0x7fffffff;
    };
  }

  private createSeededRandom(seed: number): () => number {
    return this.seededRandom(seed);
  }
}
