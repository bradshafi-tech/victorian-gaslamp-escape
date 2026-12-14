# Victorian Escape review checkpoint

Work is isolated on `feature/escape-lantern-view` in [draft PR 1](https://github.com/bradshafi-tech/victorian-gaslamp-escape/pull/1), based on `541c1a4`. No deployment or database changes. The MMORPG remains untouched.

## December room pass

The final layout pass fits movable ambient furniture to wall runs and selects a clear connected start. First person scores the opening sight lines on room change. Inspect the full perimeter in V and rotate the cutaway to check visibility. Library stacks, damask, timber, stone, floorboards and ground textures use generated canvas maps. The browser review includes woodland, crypt, library and apothecary views. Run the layout regression with `node --import ./scripts/node-ts.mjs scripts/check-parlour.mjs`.

## Try the room

Run `npm ci`, then `npm run dev`. Use the Vite URL on port 5174. Solo needs no login. The deterministic review route uses counting_house, apprentice, seed 99. The browser test calls startSolo with those arguments directly.

- V switches between the cutaway and the walkable view. Open the control panel for FOV, look speed and invert. Preferences persist in escape.view.v1.
- Click to capture, Escape to release. Right-drag or arrows provide alternate look. Move with WASD. E or captured left-click inspects the centre target within 2.75 world units. F retains the lantern flare. Touch users can drag to look and tap to inspect.
- Navigation takes one eight-way grid step at a time. It uses the shared blocked grid, checks both sides of a diagonal and retains the original movement ticker and network messages. A released key finishes the current step. No new movement protocol.
- Floor-mask edges drive the first-person walls, including alcoves. The lid and register drawer follow solved state. Study doors swing when their shared block flag clears. The original isometric camera remains the default.

## Art and gameplay

Sambourne House interiors and the Victor Mansion and JustCreate3D study references informed the panel heights, dark wood, oxblood upholstery and brass accents. No reference artwork was imported. Keep the warm pools readable against a cool outside fill.

From the root, run Blender 5 in background with `blender -b --factory-startup -P scripts/ward.py` and repeat with `scripts/moor.py`, then `scripts/estate_oak.py` last to replace the blockout tree. Exports go to client/public/models/world. The Blender studio previews are in docs. WardLid rotates about local X on the rear seam. Keep the node name on re-export. The other four GLBs resolve through worldAssets.ts. The Vite configuration checks external glTF resources at startup and build time. Restart Vite after repairing any original buffers.

Parlour generation runs after existing puzzle and mesh selection. Facing 0/1/2/3 means +Z/+X/−Z/−X. A free ring surrounds each table and its opposing seats. Crate rooms skip the table. Spare reachable chests carry the wages puzzle. Otherwise a spare cabinet can take the register puzzle. Both use existing shared puzzle kinds and are excluded from required exit checks and paid hints. No new inventory slot or reward currency.

## Reproduce checks

Use Node 24 or newer. Run `npm run build`, `npm run typecheck`, then the following from the repository root.

```sh
node --import ./scripts/node-ts.mjs scripts/check-parlour.mjs
node --import ./scripts/node-ts.mjs scripts/smoke-puzzles.ts
node --import ./scripts/node-ts.mjs scripts/verify-item-chains.mjs
```

The branch-only review workflow installs Playwright Core in the runner, starts Vite and runs scripts/review-browser.mjs against Chrome. See the PR checks for the exact tested commit and downloadable screenshots. It drives real keyboard input and pointer lock, uses the movement API to approach props and advances the movement clock for test speed. The clue chest uses the centre ray. Other interactions use the normal clickProp action and puzzle DOM. This is a solo integration test. A human playthrough and a two-client session are separate checks.

## Next review

Test a partitioned co-op study with two clients and an unlocked divider. Check touch targets on a phone, alternate room themes, inventory-heavy routes and frame times on real hardware. Check imported collection variants before enabling more animation bindings. A sample of 11 local chest, cabinet and door glTFs had no embedded clips. There is no exhaustive animation audit or complete bedroom and library redesign yet. Do not deploy as part of testing.
