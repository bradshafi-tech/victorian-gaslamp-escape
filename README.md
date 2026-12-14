# Victorian Gaslamp Escape

Isometric cutaway escape rooms with a Dickensian / Scrooge-era gaslamp atmosphere.

**GitHub:** https://github.com/bradshafi-tech/victorian-gaslamp-escape  
**Live:** https://victorian-gaslamp-escape.pages.dev/

Agents / ChatGPT Work: see **[AGENTS.md](AGENTS.md)** and **[SCENERY.md](SCENERY.md)**.

## Stack

- **Client:** Vite + React + TypeScript + Three.js (`@react-three/fiber`, `@react-three/drei`)
- **Server:** Node + Express + Socket.io
- **Shared:** Room seeds, A* grid, puzzle protocol

## Run

```bash
npm install
npm run dev
```

- Client: http://127.0.0.1:5174
- Server: http://127.0.0.1:8788

```bash
npm run typecheck
npm run build
npm run deploy:pages   # Cloudflare Pages (wrangler auth required)
```

## Solo

Open the client and play immediately — no server required for Solo Escape.

## Co-op

Start the server, then **Create Room** / **Join** with a 4-letter code (2–6 players).  
Static Pages deploys do not include the socket server.

## Assets

Imported GLBs live in `client/public/assets/local/` (tracked on GitHub).  
Blender overhaul drop folders: `client/public/models/world/`, `client/public/textures/world/` — configure in `client/src/config/worldAssets.ts`.

```bash
npm run import-assets
```

Optional: set `POLY_PIZZA_KEY` in `server/.env` (see `server/.env.example`).
