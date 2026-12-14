# Victorian Gaslamp Escape

Isometric cutaway escape rooms with a Dickensian / Scrooge-era gaslamp atmosphere.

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

## Solo

Open the client and play immediately — no server required for Solo Escape.

## Co-op

Start the server, then **Create Room** / **Join** with a 4-letter code (2–6 players).

## Assets

```bash
npm run import-assets
```

Optional: set `POLY_PIZZA_KEY` in `server/.env` for web asset search.
