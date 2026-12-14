import type { RoomMood, RoomTheme, TileSurface } from "./types";

/** Gaslamp housing packs preferred per chamber theme */
export const THEME_PACKS: Record<RoomTheme, string[]> = {
  counting_house: ["quaternius", "furniture", "holiday", "blocks", "questbound", "restaurant"],
  apothecary: ["quaternius", "dungeon", "dungeon_remastered", "furniture", "blocks", "questbound"],
  library_vault: ["quaternius", "furniture", "dungeon", "dungeon_remastered", "holiday", "blocks", "questbound"],
  haunted_graveyard: ["quaternius", "halloween", "forest", "questbound_nature", "questbound"],
  misty_forest: ["forest", "questbound_nature", "halloween", "questbound"],
  dungeon_crypt: ["quaternius", "dungeon", "dungeon_remastered", "halloween", "blocks", "questbound"],
  /** Market crates, lamps, restaurant stalls — colonial night bazaar */
  saffron_bazaar: ["quaternius", "furniture", "restaurant", "holiday", "blocks", "questbound"],
};

export const OUTDOOR_THEMES = new Set<RoomTheme>([
  "haunted_graveyard",
  "misty_forest",
  "dungeon_crypt",
  "saffron_bazaar",
]);

export function isExteriorTheme(theme: RoomTheme): boolean {
  return OUTDOOR_THEMES.has(theme);
}

/** Roles that belong outdoors (and crypt) — indoor furniture must not use these packs alone. */
export const OUTDOOR_ROLES = new Set([
  "tree",
  "bush",
  "grass",
  "rock",
  "fence",
  "grave",
  "path",
  "crypt",
  "pumpkin",
  "column",
  "lamp",
  "parcel",
  "chest",
  "pedestal",
]);

export const THEME_NAMES: Record<RoomTheme, string[]> = {
  counting_house: [
    "Ebenezer's Counting House",
    "Marley's Ledger Room",
    "Cold Hearth Counting Office",
    "Scrooge & Marley Partners' Suite",
  ],
  apothecary: [
    "Victorian Apothecary & Alchemist's Parlor",
    "Mrs. Dilber's Physic Shop",
    "Gaslamp Tincture Parlour",
    "Phosphor & Quicksilver Laboratory",
  ],
  library_vault: [
    "Gaslamp Manor Library & Secret Vault",
    "Fezziwig's Mahogany Library",
    "Iron-Barred Ancestral Vault",
    "Octagonal Reading Gallery",
  ],
  haunted_graveyard: [
    "Marley's Moonlit Graveyard",
    "St. Dunstan's Churchyard",
    "Iron-Gate Burial Ground",
    "Fogbound Crypt Lawn",
  ],
  misty_forest: [
    "Blackthorn Mistwood",
    "Lantern-Lit Bramble Path",
    "Weeping Willow Copse",
    "Gaslamp Forest Clearing",
  ],
  dungeon_crypt: [
    "Catacomb of Cold Keys",
    "Basalt Candle Crypt",
    "Under-Manor Cave Vault",
    "Ossuary of Brass Locks",
  ],
  saffron_bazaar: [
    "Saffron Lane Night Bazaar",
    "Marigold & Monsoon Street",
    "Calcutta Gaslamp Chowk",
    "Spice-Quarter Lantern Walk",
  ],
};

export function moodForTheme(theme: RoomTheme, rand: () => number): RoomMood {
  if (theme === "haunted_graveyard") {
    return {
      wallpaper: "night_mist",
      wallpaperColor: "#1a1e28",
      wallTrim: "#0c1018",
      floor: "dirt_path",
      floorA: "#2a3228",
      floorB: "#1c2418",
      lighting: "moonlit_fog",
      ambient: "#7a88a8",
      accent: "#a8b8e0",
      exterior: true,
      sky: "#05060c",
    };
  }
  if (theme === "misty_forest") {
    return {
      wallpaper: "ivy_stone",
      wallpaperColor: "#152218",
      wallTrim: "#0c1410",
      floor: "grass",
      floorA: "#2d4a28",
      floorB: "#243820",
      lighting: "forest_dusk",
      ambient: "#6a7a68",
      accent: "#8aa888",
      exterior: true,
      sky: "#060a08",
    };
  }
  if (theme === "dungeon_crypt") {
    return {
      wallpaper: "cave_basalt",
      wallpaperColor: "#1a181c",
      wallTrim: "#0e0c10",
      floor: "cave_stone",
      floorA: "#2a2628",
      floorB: "#181416",
      lighting: "crypt_gloom",
      ambient: "#6a5848",
      accent: "#c87840",
      exterior: true,
      sky: "#040306",
    };
  }
  if (theme === "saffron_bazaar") {
    return {
      wallpaper: "night_mist",
      wallpaperColor: "#2a1810",
      wallTrim: "#140c08",
      floor: "dirt_path",
      floorA: "#5a3a22",
      floorB: "#3a2818",
      lighting: "gaslight_warm",
      ambient: "#c89860",
      accent: "#ffb040",
      exterior: true,
      sky: "#0a0610",
    };
  }
  const indoor: RoomMood[] = [
    {
      wallpaper: "burgundy_damask",
      wallpaperColor: theme === "apothecary" ? "#2a1a28" : "#3b1218",
      wallTrim: "#1a100c",
      floor: "checkerboard",
      floorA: "#5c2e1e",
      floorB: "#181414",
      lighting: "gaslight_warm",
      ambient: "#ffe8c8",
      accent: "#ff8c24",
    },
    {
      wallpaper: theme === "library_vault" ? "midnight_navy" : "emerald_stripe",
      wallpaperColor: theme === "library_vault" ? "#1a2744" : "#1a4a38",
      wallTrim: "#0e2a20",
      floor: "oak_plank",
      floorA: "#4a2c1a",
      floorB: "#2a1810",
      lighting: "hearth_glow",
      ambient: "#ffe0b0",
      accent: "#ff6b1a",
    },
  ];
  return indoor[Math.floor(rand() * indoor.length)]!;
}

export type AmbientSpec = {
  kind:
    | "chair"
    | "settee"
    | "divan"
    | "lamp"
    | "cabinet"
    | "rug"
    | "chest"
    | "desk"
    | "bookshelf"
    | "portrait"
    | "parcel"
    | "alembic"
    | "tree"
    | "bush"
    | "grass"
    | "rock"
    | "fence"
    | "grave"
    | "path"
    | "crypt"
    | "pumpkin"
    | "column";
  role: string;
  label: string;
  fp: { w: number; d: number };
  /** Blocks walk when true (trees, graves, rocks, fences) */
  solid?: boolean;
  /** Soft ground dressing may stack on walkable tiles */
  overlapOk?: boolean;
};

export function ambientPalette(theme: RoomTheme): AmbientSpec[] {
  const indoor: AmbientSpec[] = [
    { kind: "chair", role: "chair", label: "Parlour Chair", fp: { w: 1, d: 1 } },
    { kind: "settee", role: "settee", label: "Drawing-Room Sofa", fp: { w: 2, d: 1 }, solid: true },
    { kind: "divan", role: "settee", label: "Day Bed", fp: { w: 2, d: 1 }, solid: true },
    { kind: "lamp", role: "lamp", label: "Standing Lamp", fp: { w: 1, d: 1 } },
    { kind: "cabinet", role: "cabinet", label: "Side Cabinet", fp: { w: 1, d: 1 } },
    { kind: "rug", role: "rug", label: "Floor Rug", fp: { w: 2, d: 2 }, overlapOk: true },
    { kind: "chest", role: "chest", label: "Storage Trunk", fp: { w: 1, d: 1 } },
    { kind: "desk", role: "desk", label: "Side Table", fp: { w: 1, d: 1 } },
    { kind: "bookshelf", role: "bookshelf", label: "Wall Shelf", fp: { w: 1, d: 1 } },
    { kind: "portrait", role: "portrait", label: "Framed Portrait", fp: { w: 1, d: 1 } },
    { kind: "parcel", role: "parcel", label: "Crate Stack", fp: { w: 1, d: 1 } },
    { kind: "alembic", role: "alembic", label: "Bottle Cluster", fp: { w: 1, d: 1 } },
  ];

  if (theme === "haunted_graveyard") {
    return [
      { kind: "grave", role: "grave", label: "Weathered Gravestone", fp: { w: 1, d: 1 }, solid: true },
      { kind: "grave", role: "grave", label: "Crooked Headstone", fp: { w: 1, d: 1 }, solid: true },
      { kind: "grave", role: "grave", label: "Family Marker", fp: { w: 1, d: 1 }, solid: true },
      { kind: "grave", role: "grave", label: "Mossy Grave", fp: { w: 1, d: 1 }, solid: true },
      { kind: "fence", role: "fence", label: "Cemetery Gate", fp: { w: 2, d: 1 }, solid: true },
      { kind: "fence", role: "fence", label: "Iron Fence", fp: { w: 1, d: 1 }, solid: true },
      { kind: "tree", role: "tree", label: "Dead Yew", fp: { w: 2, d: 2 }, solid: true },
      { kind: "lamp", role: "streetlamp", label: "Graveyard Lamp Post", fp: { w: 1, d: 1 }, solid: true },
      { kind: "pumpkin", role: "pumpkin", label: "Jack-o'-Lantern", fp: { w: 1, d: 1 }, overlapOk: true },
      { kind: "bush", role: "bush", label: "Bramble", fp: { w: 1, d: 1 }, overlapOk: true },
      { kind: "path", role: "path", label: "Stone Path", fp: { w: 1, d: 1 }, overlapOk: true },
      { kind: "crypt", role: "crypt", label: "Family Crypt", fp: { w: 2, d: 2 }, solid: true },
      { kind: "column", role: "column", label: "Cemetery Pillar", fp: { w: 1, d: 1 }, solid: true },
      { kind: "chair", role: "chair", label: "Stone Bench", fp: { w: 2, d: 1 } },
      { kind: "rock", role: "rock", label: "Mossy Rock", fp: { w: 1, d: 1 }, solid: true },
    ];
  }
  if (theme === "misty_forest") {
    return [
      { kind: "tree", role: "tree", label: "Forest Tree", fp: { w: 2, d: 2 }, solid: true },
      { kind: "tree", role: "tree", label: "Pine", fp: { w: 2, d: 2 }, solid: true },
      { kind: "tree", role: "tree", label: "Old Oak", fp: { w: 2, d: 2 }, solid: true },
      { kind: "bush", role: "bush", label: "Undergrowth", fp: { w: 1, d: 1 }, overlapOk: true },
      { kind: "grass", role: "grass", label: "Tall Grass", fp: { w: 1, d: 1 }, overlapOk: true },
      { kind: "rock", role: "rock", label: "Boulder", fp: { w: 1, d: 1 }, solid: true },
      { kind: "lamp", role: "streetlamp", label: "Path Lamp Post", fp: { w: 1, d: 1 }, solid: true },
      { kind: "path", role: "path", label: "Forest Path", fp: { w: 1, d: 1 }, overlapOk: true },
      { kind: "fence", role: "fence", label: "Woodland Gate", fp: { w: 2, d: 1 }, solid: true },
      { kind: "parcel", role: "parcel", label: "Wood Crate", fp: { w: 1, d: 1 } },
      { kind: "chest", role: "chest", label: "Lost Trunk", fp: { w: 1, d: 1 } },
    ];
  }
  if (theme === "dungeon_crypt") {
    return [
      { kind: "column", role: "column", label: "Stone Column", fp: { w: 1, d: 1 }, solid: true },
      { kind: "lamp", role: "lamp", label: "Wall Torch", fp: { w: 1, d: 1 } },
      { kind: "chest", role: "chest", label: "Dungeon Chest", fp: { w: 1, d: 1 } },
      { kind: "parcel", role: "parcel", label: "Barrel", fp: { w: 1, d: 1 } },
      { kind: "rock", role: "rock", label: "Cave Rock", fp: { w: 1, d: 1 }, solid: true },
      { kind: "grave", role: "grave", label: "Ossuary Niche", fp: { w: 1, d: 1 }, solid: true },
      { kind: "alembic", role: "alembic", label: "Potion Rack", fp: { w: 1, d: 1 } },
      { kind: "fence", role: "fence", label: "Iron Gate", fp: { w: 2, d: 1 }, solid: true },
      { kind: "crypt", role: "crypt", label: "Sealed Crypt", fp: { w: 2, d: 2 }, solid: true },
      { kind: "desk", role: "desk", label: "Stone Table", fp: { w: 2, d: 1 } },
      { kind: "chair", role: "chair", label: "Dungeon Stool", fp: { w: 1, d: 1 } },
    ];
  }
  if (theme === "saffron_bazaar") {
    return [
      { kind: "parcel", role: "parcel", label: "Spice Crate Stack", fp: { w: 1, d: 1 } },
      { kind: "parcel", role: "parcel", label: "Tea Chest", fp: { w: 1, d: 1 } },
      { kind: "parcel", role: "parcel", label: "Marigold Basket", fp: { w: 1, d: 1 } },
      { kind: "chest", role: "chest", label: "Locked Spice Trunk", fp: { w: 1, d: 1 } },
      { kind: "chest", role: "chest", label: "Merchant Strongbox", fp: { w: 1, d: 1 } },
      { kind: "lamp", role: "streetlamp", label: "Brass Gaslamp", fp: { w: 1, d: 1 }, solid: true },
      { kind: "lamp", role: "lamp", label: "Saffron Lantern", fp: { w: 1, d: 1 } },
      { kind: "lamp", role: "lamp", label: "Oil Lamp Post", fp: { w: 1, d: 1 }, solid: true },
      { kind: "column", role: "column", label: "Carved Veranda Pillar", fp: { w: 1, d: 1 }, solid: true },
      { kind: "fence", role: "fence", label: "Stall Awning Frame", fp: { w: 2, d: 1 }, solid: true },
      { kind: "desk", role: "desk", label: "Spice Merchant Counter", fp: { w: 2, d: 1 } },
      { kind: "cabinet", role: "cabinet", label: "Cloth Merchant Cupboard", fp: { w: 1, d: 1 } },
      { kind: "chair", role: "chair", label: "Charpoy Bench", fp: { w: 2, d: 1 } },
      { kind: "path", role: "path", label: "Market Flagstones", fp: { w: 1, d: 1 }, overlapOk: true },
      { kind: "bush", role: "bush", label: "Potted Frangipani", fp: { w: 1, d: 1 }, overlapOk: true },
      { kind: "rock", role: "rock", label: "Well Stone", fp: { w: 1, d: 1 }, solid: true },
      { kind: "alembic", role: "alembic", label: "Perfume Flask Rack", fp: { w: 1, d: 1 } },
      { kind: "column", role: "column", label: "Idol Pedestal", fp: { w: 1, d: 1 }, solid: true },
    ];
  }
  if (theme === "apothecary") {
    return [
      ...indoor,
      { kind: "alembic", role: "alembic", label: "Tincture Bottles", fp: { w: 1, d: 1 } },
      { kind: "lamp", role: "lamp", label: "Lab Candle", fp: { w: 1, d: 1 } },
    ];
  }
  return indoor;
}

export function defaultSurfaceForTheme(theme: RoomTheme): TileSurface {
  if (theme === "misty_forest") return "grass";
  if (theme === "haunted_graveyard") return "dirt";
  if (theme === "dungeon_crypt") return "stone";
  if (theme === "saffron_bazaar") return "dirt";
  return "floor";
}

/** Remap indoor puzzle furniture to outdoor-sensible stand-ins. */
export function outdoorPropRemap(
  kind: string,
  label: string,
  assetRole?: string,
  theme?: RoomTheme
): { kind: string; label: string; assetRole?: string; footprint?: { w: number; d: number } } {
  const bazaar = theme === "saffron_bazaar";
  if (kind === "fireplace") {
    return {
      kind: "lamp",
      label: bazaar ? "Brass Oil Brazier" : "Iron Brazier",
      assetRole: "lamp",
      footprint: { w: 1, d: 1 },
    };
  }
  if (kind === "bookshelf" || kind === "cabinet") {
    return bazaar
      ? {
          kind: "parcel",
          label: "Cloth & Spice Stall",
          assetRole: "parcel",
          footprint: { w: 1, d: 1 },
        }
      : {
          kind: "column",
          label: "Stone Pillar Niche",
          assetRole: "column",
          footprint: { w: 1, d: 1 },
        };
  }
  if (kind === "clock" || kind === "organ" || kind === "gramophone") {
    return bazaar
      ? {
          kind: "column",
          label: "Carved Temple Pillar",
          assetRole: "column",
          footprint: { w: 1, d: 1 },
        }
      : {
          kind: "crypt",
          label: "Stone Reliquary",
          assetRole: "crypt",
          footprint: { w: 2, d: 2 },
        };
  }
  if (kind === "portrait") {
    return bazaar
      ? {
          kind: "lamp",
          label: "Hanging Lantern Sign",
          assetRole: "lamp",
          footprint: { w: 1, d: 1 },
        }
      : {
          kind: "grave",
          label: "Etched Memorial Plaque",
          assetRole: "grave",
          footprint: { w: 1, d: 1 },
        };
  }
  if (kind === "settee" || kind === "divan") {
    return {
      kind: "chair",
      label: bazaar ? "Charpoy Bench" : "Stone Bench",
      assetRole: "chair",
      footprint: { w: 2, d: 1 },
    };
  }
  if (kind === "rug") {
    return {
      kind: "path",
      label: bazaar ? "Market Flagstones" : "Worn Path Stones",
      assetRole: "path",
      footprint: { w: 2, d: 2 },
    };
  }
  return { kind, label, assetRole };
}
