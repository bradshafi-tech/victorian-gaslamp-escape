# World scenery (Blender drop folder) — Victorian Gaslamp Escape

Enhanced outdoor meshes go here. Characters stay under `assets/characters/`.

## Suggested names

| File | Role |
|------|------|
| `tree.glb` | Forest / graveyard trees |
| `tree_pine.glb` | Pine variant |
| `tree_dead.glb` | Dead / twisted tree |
| `rock.glb` | Boulders |
| `bush.glb` | Bushes |
| `grass.glb` | Tall grass tufts |

Wire overrides in `client/src/config/worldAssets.ts` → `WORLD_PROP_OVERRIDE`.

## Blender export

1. Export **glTF Binary (.glb)**, Y-up, apply scale  
2. Keep size similar to Questbound / KayKit nature props (~1–2 m)  
3. Albedo 1024–2048 max  
4. Optional material names: `Leaf`, `Trunk`, `Rock`

## Loop

```text
git pull
# Blender → export here
# uncomment WORLD_PROP_OVERRIDE paths
git add client/public/models/world/
git commit -m "art: escape world scenery"
git push
npm run deploy:pages
```

Live: https://victorian-gaslamp-escape.pages.dev/
