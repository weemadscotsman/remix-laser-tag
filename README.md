# REMIX: MASSIVE MULTIPLAYER LASER TAG 🎯

A browser-native, fully procedural, massively multiplayer laser tag game built with Three.js, Socket.IO, and way too much caffeine.

![Remix Laser Tag](https://via.placeholder.com/800x400/0a0a1a/00ffff?text=REMIX+LASER+TAG)

## Features

### Core Gameplay
- **Real-time Multiplayer** - Up to 32+ players per arena
- **Team Deathmatch** - Red vs Blue, first to 50 wins
- **Domination Mode** - Capture and hold objectives
- **Capture The Flag** - Steal and defend the enemy banner

### Procedural Generation
- **Infinite Arena Variety** - Every match generates a unique layout
- **5 Biomes** - Neon City, Cyber Garden, The Grid, Alien Hive, Desert Factory
- **Dynamic Cover** - Destructible obstacles that respawn
- **Multiple Vertical Levels** - Ramps, platforms, elevated positions

### Combat System
- **4 Classes** - Scout, Sentinel, Warden, Phantom (each with unique abilities)
- **5 Power-ups** - Speed, Rapid Fire, Shield, Health, Damage Boost
- **Killstreaks** - 3/5/10 kill announcements
- **Respawn System** - 5 second respawn with invulnerability

### Nan Commentary System
The legendary cast of Ethel, Margaret, Maureen, Nonna Ki, and Dorothy roast your gameplay in real-time:
- "Five pounds for a laser? Daylight robbery!" - Ethel
- "Aye, you missed. Not worth a Yorkshire pudding." - Margaret
- "Mamma mia! You got tagged!" - Nonna

### Visual Excellence
- **WebGL Rendering** - Three.js with custom shaders
- **Post-Processing** - Bloom, bloom, and more bloom
- **Particle Systems** - Hit effects, power-up sparkles
- **Neon Aesthetic** - Cyberpunk visuals that glow

### Technical Architecture
- **Server-Authoritative** - Anti-cheat ready
- **Client Prediction** - Smooth movement even with latency
- **Redis Adapter** - Horizontal scaling ready
- **WebSocket + HTTP** - Fallback connections

## Quick Start

### Prerequisites
- Node.js 18+
- Redis (optional, for scaling)
- npm or yarn

### Installation

```bash
# Clone the repository
git clone https://github.com/weemadscotsman/remix-laser-tag.git
cd remix-laser-tag

# Install root dependencies
npm install

# Install server dependencies
cd server && npm install && cd ..

# Install client dependencies  
cd client && npm install && cd ..
```

### Running Locally

```bash
# Start server (port 3001)
cd server && npm run dev

# In another terminal, start client (port 3000)
cd client && npm run dev

# Open http://localhost:3000
```

### Deployment

```bash
# Build everything
npm run build

# Deploy frontend to Netlify
npm run deploy:client

# Deploy backend to Railway/Render
cd server && railway up
```

## Controls

| Key | Action |
|-----|--------|
| WASD | Move |
| Mouse | Aim |
| Left Click | Shoot |
| Shift | Sprint |
| E | Use Ability |
| Enter | Chat |

## Architecture

```
remix-laser-tag/
├── shared/
│   └── types.ts          # Shared TypeScript types & constants
├── server/
│   └── src/
│       ├── index.ts      # Main server entry point
│       ├── gameRoom.ts   # Game state management
│       ├── arenaGenerator.ts  # Procedural generation
│       ├── matchmaker.ts # Queue-based matchmaking
│       └── nanCommentator.ts  # Voice lines system
├── client/
│   ├── index.html        # Entry HTML
│   └── src/
│       └── main.js       # Three.js game client
└── package.json
```

## Game Constants

| Constant | Value | Description |
|----------|-------|-------------|
| TICK_RATE | 60 | Client render rate |
| SERVER_TICK_RATE | 20 | Server simulation rate |
| PLAYER_HEALTH | 3 | Hits to kill |
| RESPAWN_TIME | 5000ms | Time to respawn |
| WIN_SCORE | 50 | Points to win |
| ARENA_SIZE | 100 | Arena dimensions |

## Class Breakdown

### Scout
- Speed: 12 (fast)
- Health: 2
- Fire Rate: 200ms
- Ability: Dash

### Sentinel
- Speed: 5 (slow)
- Health: 5
- Fire Rate: 500ms
- Ability: Deploy Shield

### Warden
- Speed: 7 (medium)
- Health: 3
- Fire Rate: 400ms
- Ability: Heal Pulse

### Phantom
- Speed: 9 (medium-fast)
- Health: 2
- Fire Rate: 350ms
- Ability: Cloak

## Nan Commentary Events

| Event | Probability | Cooldown |
|-------|-------------|----------|
| player_shoot | 15% | 3s |
| player_hit | 30% | 5s |
| player_kill | 50% | 8s |
| killstreak_3 | 60% | 12s |
| killstreak_5 | 70% | 15s |
| killstreak_10 | 90% | 20s |
| game_start | 80% | - |
| game_end | 80% | - |

## API Events

### Client → Server
- `auth` - Authenticate player
- `join_queue` - Enter matchmaking
- `join_room` - Join specific room
- `player_input` - Movement/look data
- `player_shoot` - Fire weapon
- `player_hit` - Report hit
- `collect_powerup` - Grab power-up
- `send_message` - Chat message

### Server → Client
- `game_started` - Match begins
- `game_ended` - Match complete
- `players_snapshot` - All player states
- `shot_fired` - New projectile
- `player_hit` - Damage dealt
- `powerup_spawned` - New pickup
- `nan_event` - Commentary trigger

## Roadmap

- [x] Core game loop
- [x] Procedural arenas
- [x] 4 player classes
- [x] Power-up system
- [x] Nan commentary
- [ ] WebXR/VR support
- [ ] Mobile touch controls
- [ ] Leaderboards
- [ ] Battle pass
- [ ] Clan system
- [ ] Tournament mode

## Contributing

1. Fork it
2. Create your feature branch
3. Commit your changes
4. Push to the branch
5. Open a PR

## License

MIT - Do whatever you want with it.

## The Badge

```
🔫🎯 "Teddy builds Remix Laser Tag. 
32 players. Procedural arenas. 
Nan commentary. 
WebGL. WebSocket. 
Browser-native. 
Anyone jumps in. 
The Nans roast. 
The lasers fly. 
GOOP GOOP GOOP."
```

---

**Built with chaos, coffee, and an unhealthy amount of spite toward static game design.**
