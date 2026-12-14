# Agent guide — Victorian Gaslamp Escape

For ChatGPT Work / Cursor / other agents working from GitHub.

## What this is

Isometric (cutaway) Victorian escape-room game. Solo works fully client-side. Co-op needs the Node socket server.

**Repo:** https://github.com/bradshafi-tech/victorian-gaslamp-escape  
**Live (static Pages):** https://victorian-gaslamp-escape.pages.dev/

## Install / run / build

```bash
npm install
npm run dev          # client :5174 + server :8788
npm run typecheck
npm run build        # shared → client → server
npm run deploy:pages # Cloudflare Pages (needs wrangler auth)
```

Solo Escape does **not** require the server. Co-op Create/Join does.

## Environment

Copy `server/.env.example` → `server/.env` if needed:

| Variable | Required | Purpose |
|----------|----------|---------|
| `PORT` | no (default 8788) | API / Socket.io |
| `POLY_PIZZA_KEY` | no | Optional Poly Pizza asset search |

Never commit real `.env` files.

## Scenery / Blender pipeline

Read **`SCENERY.md`** first.

| Path | Role |
|------|------|
| `client/public/models/world/` | Blender-enhanced outdoor `.glb` drop folder |
| `client/public/textures/world/` | `grass_repeat.png`, `dirt_path.png`, … |
| `client/src/config/worldAssets.ts` | `WORLD_PROP_OVERRIDE` URL map |
| `client/public/assets/local/` | Imported Questbound/KayKit nature + furniture GLBs (tracked) |

After exporting Blender art, uncomment overrides in `worldAssets.ts`, commit, push, then `npm run deploy:pages`.

## Important code map

| Area | Location |
|------|----------|
| Room generation / outdoor themes | `shared/src/generateRoom.ts`, `shared/src/themeProfiles.ts` |
| Puzzle graph / logic | `shared/src/puzzleGraph.ts`, `shared/src/roomLogic.ts` |
| 3D scene / fog / outdoor floor | `client/src/game/RoomScene.tsx` |
| Iso camera | `client/src/game/IsoCamera.tsx` |
| Click-to-move / path | `client/src/state/gameStore.ts` + `shared/src/pathfinding.ts` |
| Prop meshes (GLB + procedural) | `client/src/game/procedural/Furniture.tsx`, `GlbProp.tsx` |
| Asset registry | `client/src/config/assetRegistry.ts`, `importedAssets.generated.ts` |
| Lobby / themes UI | `client/src/ui/Lobby.tsx` |
| Puzzle UI modals | `client/src/components/puzzles/` |
| Co-op server | `server/src/index.ts` |

## Graphics overhaul scope (current intent)

- **In:** outdoor ground, trees, rocks, grass, bushes, textures; optional first-person mode (new work).
- **Out unless asked:** unrelated balance changes; deleting co-op or puzzle systems.

`importedAssets.generated.ts` calls `setPreferImportedMeshes(true)` — missing GLBs fall back via `GlbBoundary` to procedural meshes.

## Known limitations

- First-person review mode is optional (V). See DEVELOPMENT_PROGRESS.md for checks and limitations.
- Co-op on Pages deploy has no socket server — local `npm run dev` for Host/Join.
- Large binaries are under GitHub’s 100MB/file limit (no LFS required as of this audit).
