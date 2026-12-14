/**
 * Blender drop-in overrides for outdoor scenery.
 * Paths are under /models/world/ (tracked on GitHub — not gitignored like assets/local).
 */

export type WorldPropRole = "tree" | "grass" | "rock" | "bush" | "path" | "fence";

/**
 * Uncomment after you export GLBs into client/public/models/world/.
 * When set, assetFromUrl / bestAssetForRole prefer these over procedural / local packs.
 */
export const WORLD_PROP_OVERRIDE: Partial<Record<WorldPropRole, string>> = {
  // tree: "/models/world/tree.glb",
  // grass: "/models/world/grass.glb",
  // rock: "/models/world/rock.glb",
  // bush: "/models/world/bush.glb",
};

/** Outdoor floor tiles — Blender PNGs under /textures/world/ */
export const WORLD_FLOOR_TEXTURES = {
  grass: "/textures/world/grass_repeat.png",
  dirt: "/textures/world/dirt_path.png",
  path: "/textures/world/dirt_path.png",
  stone: "/textures/world/stone_repeat.png",
} as const;

export function worldOverrideUrl(role: string): string | undefined {
  const key = role as WorldPropRole;
  return WORLD_PROP_OVERRIDE[key];
}
