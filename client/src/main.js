// ============================================================
// REMIX: MASSIVE MULTIPLAYER LASER TAG - CLIENT
// ============================================================

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import io from 'socket.io-client';
import { GAME_CONSTANTS, CLASS_STATS } from '../../shared/types.js';

// ============================================================
// GAME STATE
// ============================================================

const state = {
  // Player
  playerId: null,
  playerName: 'Player',
  team: 'red',
  playerClass: 'scout',
  health: 3,
  maxHealth: 3,
  score: 0,
  kills: 0,
  deaths: 0,
  isAlive: true,
  position: new THREE.Vector3(0, 0, 0),
  rotation: 0,
  powerUps: [],
  
  // Input
  input: {
    forward: false,
    backward: false,
    left: false,
    right: false,
    sprint: false,
    lookDirection: 0
  },
  shooting: false,
  lastShotTime: 0,
  
  // Game
  gameState: 'lobby', // lobby, countdown, playing, ended
  timeRemaining: 0,
  scores: { red: 0, blue: 0 },
  players: new Map(),
  shots: [],
  powerUpItems: [],
  
  // Connection
  socket: null,
  connected: false,
  
  // Settings
  selectedMode: 'tdm',
  sensitivity: 0.002,
  fov: 75
};

// ============================================================
// THREE.JS SETUP
// ============================================================

const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0a1a);
scene.fog = new THREE.FogExp2(0x0a0a1a, 0.015);

const camera = new THREE.PerspectiveCamera(state.fov, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// Post-processing
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.8, // strength
  0.4, // radius
  0.85 // threshold
);
composer.addPass(bloomPass);

// Lighting
const ambientLight = new THREE.AmbientLight(0x404060, 0.4);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
directionalLight.position.set(50, 100, 50);
directionalLight.castShadow = true;
directionalLight.shadow.mapSize.width = 2048;
directionalLight.shadow.mapSize.height = 2048;
directionalLight.shadow.camera.near = 0.5;
directionalLight.shadow.camera.far = 500;
directionalLight.shadow.camera.left = -100;
directionalLight.shadow.camera.right = 100;
directionalLight.shadow.camera.top = 100;
directionalLight.shadow.camera.bottom = -100;
scene.add(directionalLight);

// ============================================================
// MATERIALS & TEXTURES
// ============================================================

const materials = {
  floor: new THREE.MeshStandardMaterial({ 
    color: 0x1a1a2e,
    roughness: 0.8,
    metalness: 0.2
  }),
  wall: new THREE.MeshStandardMaterial({ 
    color: 0x2d2d44,
    roughness: 0.6,
    metalness: 0.3
  }),
  cover: new THREE.MeshStandardMaterial({ 
    color: 0x3d3d5c,
    roughness: 0.5,
    metalness: 0.4
  }),
  redSpawn: new THREE.MeshStandardMaterial({ 
    color: 0xff0000,
    emissive: 0xff0000,
    emissiveIntensity: 0.3
  }),
  blueSpawn: new THREE.MeshStandardMaterial({ 
    color: 0x0000ff,
    emissive: 0x0000ff,
    emissiveIntensity: 0.3
  }),
  redPlayer: new THREE.MeshStandardMaterial({ 
    color: 0xff4444,
    emissive: 0xff2222,
    emissiveIntensity: 0.5
  }),
  bluePlayer: new THREE.MeshStandardMaterial({ 
    color: 0x4444ff,
    emissive: 0x2222ff,
    emissiveIntensity: 0.5
  }),
  shot: new THREE.MeshBasicMaterial({ 
    color: 0xffff00,
    transparent: true,
    opacity: 0.8
  }),
  powerUpSpeed: new THREE.MeshStandardMaterial({ 
    color: 0x00ff00,
    emissive: 0x00ff00,
    emissiveIntensity: 0.8
  }),
  powerUpRapid: new THREE.MeshStandardMaterial({ 
    color: 0xff8800,
    emissive: 0xff8800,
    emissiveIntensity: 0.8
  }),
  powerUpShield: new THREE.MeshStandardMaterial({ 
    color: 0x00ffff,
    emissive: 0x00ffff,
    emissiveIntensity: 0.8
  }),
  powerUpHealth: new THREE.MeshStandardMaterial({ 
    color: 0xff00ff,
    emissive: 0xff00ff,
    emissiveIntensity: 0.8
  })
};

// Geometries
const playerGeometry = new THREE.CapsuleGeometry(0.3, 0.8, 4, 8);
const shotGeometry = new THREE.SphereGeometry(0.1, 8, 8);
const powerUpGeometry = new THREE.OctahedronGeometry(0.3, 0);
const coverGeometry = new THREE.BoxGeometry(1, 1.2, 1);
const wallGeometry = new THREE.BoxGeometry(1, 2.5, 1);
const floorGeometry = new THREE.PlaneGeometry(100, 100);

// ============================================================
// GAME OBJECTS
// ============================================================

// Floor
const floor = new THREE.Mesh(floorGeometry, materials.floor);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// Grid helper
const gridHelper = new THREE.GridHelper(100, 20, 0x00ffff, 0x222233);
gridHelper.position.y = 0.01;
scene.add(gridHelper);

// Player object
const playerMesh = new THREE.Mesh(playerGeometry, materials.redPlayer);
playerMesh.castShadow = true;
scene.add(playerMesh);

// Other players
const otherPlayers = new Map();

// Shots
const shotMeshes = new Map();

// Power-ups
const powerUpMeshes = new Map();

// Arena walls (border)
const arenaWalls = [];
const wallPositions = [
  { x: 0, z: -50, rotY: 0 },
  { x: 0, z: 50, rotY: 0 },
  { x: -50, z: 0, rotY: Math.PI / 2 },
  { x: 50, z: 0, rotY: Math.PI / 2 }
];

wallPositions.forEach(pos => {
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(100, 5, 1),
    materials.wall
  );
  wall.position.set(pos.x, 2.5, pos.z);
  wall.rotation.y = pos.rotY;
  wall.castShadow = true;
  wall.receiveShadow = true;
  scene.add(wall);
  arenaWalls.push(wall);
});

// Neon strips (decorative)
for (let i = 0; i < 20; i++) {
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.1, 10),
    new THREE.MeshBasicMaterial({ color: Math.random() > 0.5 ? 0x00ffff : 0xff0080 })
  );
  strip.position.set(
    Math.random() * 80 - 40,
    0.1,
    Math.random() * 80 - 40
  );
  scene.add(strip);
}

// ============================================================
// PARTICLE SYSTEM
// ============================================================

class ParticleSystem {
  constructor() {
    this.particles = [];
    this.geometry = new THREE.BufferGeometry();
    this.material = new THREE.PointsMaterial({
      color: 0xffff00,
      size: 0.2,
      transparent: true,
      opacity: 0.8
    });
    this.points = new THREE.Points(this.geometry, this.material);
    scene.add(this.points);
  }

  emit(position, count = 20, color = 0xffff00) {
    const positions = [];
    
    for (let i = 0; i < count; i++) {
      positions.push(
        position.x + (Math.random() - 0.5) * 2,
        position.y + Math.random() * 2,
        position.z + (Math.random() - 0.5) * 2
      );
    }
    
    // Simple flash effect
    const flash = new THREE.PointLight(color, 2, 5);
    flash.position.copy(position);
    scene.add(flash);
    
    setTimeout(() => {
      scene.remove(flash);
    }, 100);
  }

  update() {
    // Update particles here if needed
  }
}

const particles = new ParticleSystem();

// ============================================================
// INPUT HANDLING
// ============================================================

const keys = {};

document.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    state.input.sprint = true;
  }
  
  if (e.code === 'KeyE') {
    // Use ability
    if (state.socket && state.connected) {
      state.socket.emit('use_ability', { abilityIndex: 0 });
    }
  }
});

document.addEventListener('keyup', (e) => {
  keys[e.code] = false;
  
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    state.input.sprint = false;
  }
});

document.addEventListener('mousemove', (e) => {
  if (!document.pointerLockElement) return;
  
  state.input.lookDirection -= e.movementX * state.sensitivity;
});

document.addEventListener('mousedown', (e) => {
  if (e.button === 0) {
    state.shooting = true;
    
    if (!document.pointerLockElement) {
      renderer.domElement.requestPointerLock();
    }
  }
});

document.addEventListener('mouseup', (e) => {
  if (e.button === 0) {
    state.shooting = false;
  }
});

// ============================================================
// SOCKET.IO CONNECTION
// ============================================================

function connectToServer() {
  state.socket = io('http://localhost:3001', {
    transports: ['websocket', 'polling']
  });
  
  state.socket.on('connect', () => {
    console.log('[SOCKET] Connected to server');
    state.connected = true;
    state.playerId = state.socket.id;
    
    // Authenticate
    state.socket.emit('auth', { playerId: state.playerId });
  });
  
  state.socket.on('disconnect', () => {
    console.log('[SOCKET] Disconnected');
    state.connected = false;
  });
  
  state.socket.on('auth_result', (data) => {
    if (data.success) {
      console.log('[AUTH] Authenticated as', data.playerId);
    }
  });
  
  // Matchmaking
  state.socket.on('queue_joined', (data) => {
    console.log('[QUEUE] Joined queue, position:', data.position);
    showNotification(`Searching for match... (Position ${data.position})`);
  });
  
  state.socket.on('match_found', (data) => {
    console.log('[MATCH] Found match:', data.roomId);
    state.socket.emit('join_room', { roomId: data.roomId });
  });
  
  // Room events
  state.socket.on('room_joined', (data) => {
    console.log('[ROOM] Joined room:', data.roomId);
    state.playerId = data.playerId;
    hideLobbyUI();
    showNotification('Match found! Get ready...');
  });
  
  state.socket.on('player_joined', (data) => {
    console.log('[PLAYER] Joined:', data.player.name);
    addKillFeedEntry(`${data.player.name} joined the game`, 'system');
  });
  
  state.socket.on('player_left', (data) => {
    console.log('[PLAYER] Left:', data.playerId);
    removePlayer(data.playerId);
  });
  
  // Game state
  state.socket.on('game_countdown', (data) => {
    showNotification(`Game starting in ${data.count}...`);
    state.gameState = 'countdown';
  });
  
  state.socket.on('game_started', () => {
    console.log('[GAME] Started!');
    state.gameState = 'playing';
    hideNotification();
  });
  
  state.socket.on('game_ended', (data) => {
    console.log('[GAME] Ended! Winner:', data.winner);
    state.gameState = 'ended';
    showNotification(`${data.winner.toUpperCase()} TEAM WINS!`);
  });
  
  // Player updates
  state.socket.on('players_snapshot', (data) => {
    data.players.forEach(playerData => {
      updatePlayer(playerData);
    });
  });
  
  state.socket.on('player_hit', (data) => {
    particles.emit(getPlayerPosition(data.targetId), 15, data.killed ? 0xff0000 : 0xffff00);
    
    if (data.killed) {
      addKillFeedEntry(
        `${getPlayerName(data.shooterId)} tagged`,
        `${getPlayerName(data.targetId)}`,
        'laser'
      );
    }
    
    // Update health display
    if (data.targetId === state.playerId) {
      state.health = data.health;
      updateHealthUI();
    }
  });
  
  state.socket.on('player_respawned', (data) => {
    if (data.playerId === state.playerId) {
      state.health = state.maxHealth;
      state.isAlive = true;
      updateHealthUI();
    }
  });
  
  state.socket.on('shot_fired', (data) => {
    createShot(data.shot);
  });
  
  // Power-ups
  state.socket.on('powerup_spawned', (data) => {
    createPowerUp(data.powerUp);
  });
  
  state.socket.on('powerup_collected', (data) => {
    removePowerUp(data.powerUpId);
    
    if (data.collectorId === state.playerId) {
      showNotification(`Picked up ${data.type.toUpperCase()}!`);
      state.powerUps.push({ type: data.type, expiresAt: Date.now() + 8000 });
      updatePowerUpUI();
    }
  });
  
  // Nan commentary
  state.socket.on('nan_event', (data) => {
    showNanCommentary(data.line, data.nanName);
  });
  
  // Chat
  state.socket.on('chat_message', (data) => {
    addChatMessage(data.playerName, data.text);
  });
  
  // Game state updates
  state.socket.on('game_state', (data) => {
    state.gameState = data.state;
    state.timeRemaining = data.timeRemaining;
    state.scores = data.scores;
    updateScoreUI();
  });
}

// ============================================================
// PLAYER MANAGEMENT
// ============================================================

function updatePlayer(playerData) {
  if (playerData.id === state.playerId) {
    // Local player
    state.position.set(playerData.position.x, playerData.position.y, playerData.position.z);
    state.rotation = playerData.rotation;
    state.health = playerData.health;
    state.isAlive = playerData.isAlive;
    state.team = playerData.team;
    state.score = playerData.score;
    state.powerUps = playerData.powerUps || [];
    
    updateHealthUI();
    updatePowerUpUI();
  } else {
    // Other player
    let mesh = otherPlayers.get(playerData.id);
    
    if (!mesh) {
      // Create new player mesh
      mesh = new THREE.Mesh(
        playerGeometry,
        playerData.team === 'red' ? materials.redPlayer : materials.bluePlayer
      );
      mesh.castShadow = true;
      scene.add(mesh);
      otherPlayers.set(playerData.id, mesh);
    }
    
    mesh.position.set(playerData.position.x, playerData.position.y + 0.9, playerData.position.z);
    mesh.rotation.y = -playerData.rotation;
    
    // Update in local state
    state.players.set(playerData.id, playerData);
  }
}

function removePlayer(playerId) {
  const mesh = otherPlayers.get(playerId);
  if (mesh) {
    scene.remove(mesh);
    otherPlayers.delete(playerId);
  }
  state.players.delete(playerId);
}

function getPlayerPosition(playerId) {
  if (playerId === state.playerId) {
    return state.position.clone();
  }
  
  const player = state.players.get(playerId);
  if (player) {
    return new THREE.Vector3(player.position.x, player.position.y, player.position.z);
  }
  
  return new THREE.Vector3();
}

function getPlayerName(playerId) {
  if (playerId === state.playerId) {
    return state.playerName;
  }
  
  const player = state.players.get(playerId);
  return player ? player.name : 'Unknown';
}

// ============================================================
// SHOT MANAGEMENT
// ============================================================

function createShot(shotData) {
  const mesh = new THREE.Mesh(shotGeometry, materials.shot);
  mesh.position.set(shotData.position.x, shotData.position.y + 0.9, shotData.position.z);
  scene.add(mesh);
  shotMeshes.set(shotData.id, { mesh, data: shotData });
}

function updateShots(deltaTime) {
  const toRemove = [];
  
  shotMeshes.forEach((shot, id) => {
    // Move shot
    shot.data.position.x += shot.data.direction.x * shot.data.speed * deltaTime;
    shot.data.position.z += shot.data.direction.z * shot.data.speed * deltaTime;
    
    shot.mesh.position.copy(shot.data.position);
    
    // Check age
    if (Date.now() - shot.data.createdAt > 3000) {
      toRemove.push(id);
    }
  });
  
  toRemove.forEach(id => {
    const shot = shotMeshes.get(id);
    if (shot) {
      scene.remove(shot.mesh);
      shotMeshes.delete(id);
    }
  });
}

// ============================================================
// POWER-UP MANAGEMENT
// ============================================================

function createPowerUp(powerUpData) {
  const mat = materials[`powerUp${capitalize(powerUpData.type)}`] || materials.powerUpSpeed;
  const mesh = new THREE.Mesh(powerUpGeometry, mat);
  mesh.position.set(powerUpData.position.x, powerUpData.position.y + 0.5, powerUpData.position.z);
  mesh.userData.id = powerUpData.id;
  scene.add(mesh);
  powerUpMeshes.set(powerUpData.id, mesh);
}

function removePowerUp(powerUpId) {
  const mesh = powerUpMeshes.get(powerUpId);
  if (mesh) {
    scene.remove(mesh);
    powerUpMeshes.delete(powerUpId);
  }
}

function updatePowerUps(time) {
  powerUpMeshes.forEach((mesh, id) => {
    mesh.rotation.y += 0.02;
    mesh.position.y = 0.5 + Math.sin(time * 0.003) * 0.2;
  });
  
  // Check collection
  state.powerUps.forEach(powerUp => {
    if (Date.now() > powerUp.expiresAt) {
      // Power-up expired
      state.powerUps = state.powerUps.filter(p => p !== powerUp);
      updatePowerUpUI();
    }
  });
}

// ============================================================
// UI FUNCTIONS
// ============================================================

function updateHealthUI() {
  const healthFill = document.getElementById('health-fill');
  const healthText = document.getElementById('health-text');
  
  const percentage = (state.health / state.maxHealth) * 100;
  healthFill.style.width = `${percentage}%`;
  healthText.textContent = `${state.health} HP`;
  
  // Color based on health
  if (percentage > 60) {
    healthFill.style.background = 'linear-gradient(90deg, #00ff88, #00cc66)';
  } else if (percentage > 30) {
    healthFill.style.background = 'linear-gradient(90deg, #ffaa00, #ff8800)';
  } else {
    healthFill.style.background = 'linear-gradient(90deg, #ff4444, #cc0000)';
  }
}

function updateScoreUI() {
  document.getElementById('red-score').textContent = `RED: ${state.scores.red}`;
  document.getElementById('blue-score').textContent = `BLUE: ${state.scores.blue}`;
  
  const minutes = Math.floor(state.timeRemaining / 60000);
  const seconds = Math.floor((state.timeRemaining % 60000) / 1000);
  document.getElementById('time-remaining').textContent = 
    `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function updatePowerUpUI() {
  const container = document.getElementById('powerup-indicator');
  container.innerHTML = '';
  
  state.powerUps.forEach(powerUp => {
    const el = document.createElement('div');
    el.className = 'powerup-active';
    el.textContent = powerUp.type.toUpperCase();
    container.appendChild(el);
  });
}

function addKillFeedEntry(killer, victim, weapon) {
  const feed = document.getElementById('kill-feed');
  const entry = document.createElement('div');
  entry.className = 'kill-entry';
  entry.innerHTML = `<span class="killer">${killer}</span> → <span class="victim">${victim}</span> <span class="weapon">[${weapon}]</span>`;
  feed.insertBefore(entry, feed.firstChild);
  
  // Limit entries
  while (feed.children.length > 5) {
    feed.removeChild(feed.lastChild);
  }
  
  // Auto-remove after 5 seconds
  setTimeout(() => {
    if (entry.parentNode) {
      entry.parentNode.removeChild(entry);
    }
  }, 5000);
}

function addChatMessage(name, text) {
  const container = document.getElementById('chat-messages');
  const msg = document.createElement('div');
  msg.className = 'chat-message';
  msg.innerHTML = `<span class="name">${escapeHtml(name)}:</span> <span class="text">${escapeHtml(text)}</span>`;
  container.appendChild(msg);
  
  while (container.children.length > 20) {
    container.removeChild(container.firstChild);
  }
  
  container.scrollTop = container.scrollHeight;
}

let notificationTimeout;
function showNotification(text) {
  // Simple approach - just log for now
  console.log('[NOTIFICATION]', text);
}

function hideNotification() {
  clearTimeout(notificationTimeout);
}

function showNanCommentary(line, nanName) {
  const container = document.getElementById('nan-commentary');
  container.innerHTML = `<strong>[${nanName.toUpperCase()}]</strong><br>${line}`;
  container.classList.add('show');
  
  setTimeout(() => {
    container.classList.remove('show');
  }, 3000);
}

function hideLobbyUI() {
  document.getElementById('lobby-ui').classList.add('hidden');
  renderer.domElement.requestPointerLock();
}

function showLobbyUI() {
  document.getElementById('lobby-ui').classList.remove('hidden');
  document.exitPointerLock();
}

// ============================================================
// UTILITIES
// ============================================================

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ============================================================
// GAME LOOP
// ============================================================

let lastTime = 0;

function gameLoop(time) {
  requestAnimationFrame(gameLoop);
  
  const deltaTime = Math.min((time - lastTime) / 1000, 0.1);
  lastTime = time;
  
  // Update input state
  state.input.forward = keys['KeyW'] || false;
  state.input.backward = keys['KeyS'] || false;
  state.input.left = keys['KeyA'] || false;
  state.input.right = keys['KeyD'] || false;
  
  // Send input to server
  if (state.socket && state.connected && state.gameState === 'playing') {
    state.socket.emit('player_input', {
      movement: state.input,
      lookDirection: state.input.lookDirection
    });
    
    // Handle shooting
    if (state.shooting && state.isAlive) {
      const now = Date.now();
      if (now - state.lastShotTime > 300) {
        state.lastShotTime = now;
        
        // Get aim direction from camera
        const direction = new THREE.Vector3();
        camera.getWorldDirection(direction);
        
        state.socket.emit('player_shoot', {
          direction: { x: direction.x, y: direction.y, z: direction.z }
        });
      }
    }
  }
  
  // Update local player mesh
  if (state.isAlive) {
    playerMesh.position.set(state.position.x, state.position.y + 0.9, state.position.z);
    playerMesh.rotation.y = -state.rotation;
    
    // Update camera
    camera.position.set(
      state.position.x,
      state.position.y + 1.5,
      state.position.z
    );
    camera.rotation.y = -state.rotation;
  }
  
  // Update other players
  otherPlayers.forEach((mesh, id) => {
    const player = state.players.get(id);
    if (player) {
      // Simple interpolation
      mesh.position.lerp(
        new THREE.Vector3(player.position.x, player.position.y + 0.9, player.position.z),
        0.1
      );
    }
  });
  
  // Update shots
  updateShots(deltaTime);
  
  // Update power-ups
  updatePowerUps(time);
  
  // Update particles
  particles.update();
  
  // Render
  composer.render();
}

// ============================================================
// RESIZE HANDLER
// ============================================================

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// ============================================================
// UI EVENT HANDLERS
// ============================================================

document.getElementById('player-name-input').addEventListener('change', (e) => {
  state.playerName = e.target.value || 'Player';
});

document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    state.selectedMode = btn.dataset.mode;
  });
});

document.getElementById('start-btn').addEventListener('click', () => {
  state.playerName = document.getElementById('player-name-input').value || 'Player';
  
  if (!state.connected) {
    connectToServer();
  }
  
  // Wait for connection, then join queue
  setTimeout(() => {
    if (state.socket && state.connected) {
      state.socket.emit('join_queue', {
        mode: state.selectedMode,
        name: state.playerName
      });
    }
  }, 500);
});

document.getElementById('chat-input').addEventListener('keypress', (e) => {
  if (e.key === 'Enter' && e.target.value.trim()) {
    if (state.socket && state.connected) {
      state.socket.emit('send_message', {
        text: e.target.value.trim(),
        channel: 'all'
      });
    }
    e.target.value = '';
  }
});

// ============================================================
// INITIALIZATION
// ============================================================

console.log(`
╔═══════════════════════════════════════════════════════════╗
║                                                           ║
║   🎯 REMIX: MASSIVE MULTIPLAYER LASER TAG - CLIENT 🎯    ║
║                                                           ║
║   Loading...                                              ║
║                                                           ║
╚═══════════════════════════════════════════════════════════╝
`);

// Start game loop
requestAnimationFrame(gameLoop);

// Initial setup
document.getElementById('loading').classList.add('hidden');
