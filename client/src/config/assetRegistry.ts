/** Central registry for local / web / procedural furniture roles. */

import { worldOverrideUrl } from "./worldAssets";

export type AssetEntry = {
  id: string;
  role: string;
  source: "local" | "web" | "procedural";
  url?: string;
  label: string;
  licence?: string;
  /** Gaslamp housing pack key (furniture, forest, halloween, …) */
  pack?: string;
};

/** Filled by import-assets script output + runtime web cache. */
export const assetRegistry: AssetEntry[] = [
  // Procedural defaults — always available
  { id: "proc_desk", role: "desk", source: "procedural", label: "Procedural Oak Desk" },
  { id: "proc_safe", role: "safe", source: "procedural", label: "Procedural Iron Safe" },
  { id: "proc_clock", role: "clock", source: "procedural", label: "Procedural Grandfather Clock" },
  { id: "proc_bookshelf", role: "bookshelf", source: "procedural", label: "Procedural Bookshelf" },
  { id: "proc_chest", role: "chest", source: "procedural", label: "Procedural Chest" },
  { id: "proc_door", role: "door", source: "procedural", label: "Procedural Iron Door" },
  { id: "proc_lamp", role: "lamp", source: "procedural", label: "Procedural Gaslamp" },
  { id: "proc_fireplace", role: "fireplace", source: "procedural", label: "Procedural Fireplace" },
  { id: "proc_alembic", role: "alembic", source: "procedural", label: "Procedural Alembic" },
  { id: "proc_cabinet", role: "cabinet", source: "procedural", label: "Procedural Cabinet" },
  { id: "proc_portrait", role: "portrait", source: "procedural", label: "Procedural Portrait" },
  { id: "proc_organ", role: "organ", source: "procedural", label: "Procedural Organ" },
  { id: "proc_character", role: "character", source: "procedural", label: "Procedural Victorian" },
];

export function registerAsset(entry: AssetEntry) {
  const i = assetRegistry.findIndex((a) => a.id === entry.id);
  if (i >= 0) assetRegistry[i] = entry;
  else assetRegistry.push(entry);
}

export function assetsForRole(role: string): AssetEntry[] {
  return assetRegistry.filter((a) => a.role === role);
}

/** Prefer procedural Victorian kits by default — imported GLBs often ignore scale. */
export let preferImportedMeshes = false;

export function setPreferImportedMeshes(v: boolean) {
  preferImportedMeshes = v;
}

export function bestAssetForRole(role: string): AssetEntry {
  const worldUrl = worldOverrideUrl(role);
  if (worldUrl) {
    return {
      id: `world_${role}`,
      role,
      source: "local",
      url: worldUrl,
      label: `World ${role}`,
      pack: "world",
    };
  }
  const list = assetsForRole(role);
  const imported = list.filter((a) => a.source !== "procedural" && a.url);
  if (preferImportedMeshes && imported.length) {
    return imported[0]!;
  }
  return (
    list.find((a) => a.source === "procedural") ||
    imported[0] || {
      id: `proc_${role}`,
      role,
      source: "procedural",
      label: `Procedural ${role}`,
    }
  );
}

/** Pick a specific imported mesh by url, else fall back. */
export function assetFromUrl(role: string, modelUrl?: string): AssetEntry {
  const worldUrl = worldOverrideUrl(role);
  // Blender world pack wins over per-prop modelUrl for scenery roles
  if (worldUrl && ["tree", "grass", "rock", "bush", "path", "fence"].includes(role)) {
    return {
      id: `world_${role}`,
      role,
      source: "local",
      url: worldUrl,
      label: `World ${role}`,
      pack: "world",
    };
  }
  if (modelUrl) {
    const hit = assetRegistry.find((a) => a.url === modelUrl);
    if (hit) return hit;
    return {
      id: `url_${role}`,
      role,
      source: "local",
      url: modelUrl,
      label: modelUrl.split("/").pop() || role,
    };
  }
  return bestAssetForRole(role);
}

/** Keyword → role mapping used by import-assets CLI */
export const ROLE_KEYWORDS: Record<string, string[]> = {
  desk: ["desk", "table", "writing"],
  lamp: ["lamp", "lantern", "candle", "candelabra", "light"],
  bookshelf: ["bookshelf", "bookcase", "shelf", "books"],
  clock: ["clock", "grandfather"],
  chest: ["chest", "trunk", "crate"],
  door: ["door", "gate"],
  rug: ["rug", "carpet", "mat"],
  character: ["character", "player", "human", "man", "woman", "tophat", "victorian"],
  safe: ["safe", "vault"],
  fireplace: ["fireplace", "hearth", "chimney"],
  alembic: ["alembic", "flask", "potion", "bottle"],
  cabinet: ["cabinet", "cupboard", "apothecary"],
  portrait: ["portrait", "painting", "frame"],
  organ: ["organ", "piano"],
  gramophone: ["gramophone", "phonograph", "record"],
  scales: ["scale", "scales", "balance"],
  chair: ["chair", "seat"],
  pedestal: ["pedestal", "plinth", "stand"],
  parcel: ["parcel", "crate", "package", "box"],
  coal_bucket: ["coal", "bucket", "scuttle"],
  world_pickup: ["key", "scroll", "pickup", "prop_key", "prop_scroll"],
  scrolls: ["scroll", "paper", "document"],
};
