# Victorian Gaslamp Escape — scenery playbook

Open-world / outdoor maps: grass, dirt, trees, rocks, bushes. Characters out of scope.

## GitHub

https://github.com/bradshafi-tech/victorian-gaslamp-escape

## Live update

```bash
npm run deploy:pages
```

Builds shared + client and deploys to Cloudflare Pages (`victorian-gaslamp-escape`).  
Live URL: https://victorian-gaslamp-escape.pages.dev/

Hard-refresh after deploy (no in-game 60s kick — this build is static Pages).

Local: `npm run dev`

## Blender drop folders

| Path | Purpose |
|------|---------|
| `client/public/models/world/` | Enhanced `.glb` trees/rocks/grass/bushes |
| `client/public/textures/world/` | `grass_repeat.png`, `dirt_path.png`, … |

Export rules: see READMEs in those folders.  
Overrides: `client/src/config/worldAssets.ts`

## Note on `assets/local`

`client/public/assets/local/` **is tracked on GitHub** (~1.5k Questbound/KayKit GLBs). Put **new** Blender overhaul art in `models/world/` / `textures/world/` and wire via `worldAssets.ts`.

See also **[AGENTS.md](AGENTS.md)** for install/build/code-map for ChatGPT Work.

## Hotspots

| What | Code |
|------|------|
| Outdoor floor atlas | `client/src/game/RoomScene.tsx` → `InstancedFloor` |
| Prop GLB pick | `client/src/config/assetRegistry.ts` + `worldAssets.ts` |
| Themes | `shared/src/themeProfiles.ts` (misty_forest, haunted_graveyard, saffron_bazaar, …) |

## Day loop

1. `git pull`  
2. Blender → export to `models/world/` or `textures/world/`  
3. Uncomment overrides in `worldAssets.ts` if needed  
4. `git push`  
5. `npm run deploy:pages`
