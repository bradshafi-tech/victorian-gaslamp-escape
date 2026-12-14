import type { Difficulty, RoomMood, RoomShape, TileSurface, WalkMask } from "./types";

export type Floorplan = {
  width: number;
  depth: number;
  shape: RoomShape;
  mask: WalkMask;
  surfaces?: TileSurface[][];
  /** Preferred wall-anchored slots (x,z, facing inward) */
  wallSlots: { x: number; z: number; rotY: 0 | 1 | 2 | 3 }[];
  /** Open interior tiles for clusters */
  openTiles: { x: number; z: number }[];
  exitCandidates: { x: number; z: number; rotY: 0 | 1 | 2 | 3 }[];
  /** Partition archway when shape is partitioned (or forced divider) */
  partition?: { divx: number; archZ: number };
};

function fullMask(w: number, d: number): WalkMask {
  return Array.from({ length: d }, () => Array.from({ length: w }, () => true));
}

function carveRect(mask: WalkMask, x0: number, z0: number, x1: number, z1: number, walk: boolean) {
  for (let z = z0; z < z1; z++) {
    for (let x = x0; x < x1; x++) {
      if (mask[z]?.[x] !== undefined) mask[z]![x] = walk;
    }
  }
}

function pickShape(difficulty: Difficulty, rand: () => number, outdoor = false): RoomShape {
  if (outdoor) {
    if (difficulty === "apprentice") {
      const opts: RoomShape[] = ["outdoor_clearing", "rect", "l_shape"];
      return opts[Math.floor(rand() * opts.length)]!;
    }
    if (difficulty === "investigator") {
      const opts: RoomShape[] = ["outdoor_winding", "outdoor_clearing", "cave_chambers", "u_shape"];
      return opts[Math.floor(rand() * opts.length)]!;
    }
    const opts: RoomShape[] = ["outdoor_winding", "cave_chambers", "outdoor_clearing", "stepped"];
    return opts[Math.floor(rand() * opts.length)]!;
  }
  if (difficulty === "apprentice") {
    const opts: RoomShape[] = ["square", "rect", "l_shape", "t_shape"];
    return opts[Math.floor(rand() * opts.length)]!;
  }
  if (difficulty === "investigator") {
    // Prefer partitioned suites so zone doors appear often
    const opts: RoomShape[] = ["partitioned", "rect", "l_shape", "t_shape", "u_shape", "stepped"];
    return opts[Math.floor(rand() * opts.length)]!;
  }
  const opts: RoomShape[] = ["partitioned", "l_shape", "t_shape", "u_shape", "stepped", "partitioned"];
  return opts[Math.floor(rand() * opts.length)]!;
}

function dimsFor(shape: RoomShape, difficulty: Difficulty, rand: () => number): { w: number; d: number } {
  const outdoor =
    shape === "outdoor_clearing" || shape === "outdoor_winding" || shape === "cave_chambers";
  // Bigger maps on higher difficulty — outdoor maps run larger still
  const base =
    difficulty === "mastermind" ? 14 : difficulty === "investigator" ? 11 : 8;
  const jitter = () => base + Math.floor(rand() * (outdoor ? 6 : 4));
  if (shape === "square") {
    const n = Math.max(8, base - 1 + Math.floor(rand() * 3));
    return { w: n, d: n };
  }
  if (shape === "rect") {
    return {
      w: base + 1 + Math.floor(rand() * 4),
      d: Math.max(7, base - 2 + Math.floor(rand() * 3)),
    };
  }
  if (shape === "partitioned") {
    return {
      w: base + 2 + Math.floor(rand() * 3),
      d: Math.max(8, base - 1 + Math.floor(rand() * 3)),
    };
  }
  if (shape === "outdoor_clearing") {
    const n = jitter();
    return { w: n, d: n };
  }
  if (shape === "outdoor_winding" || shape === "cave_chambers") {
    return { w: jitter() + 2, d: jitter() };
  }
  return { w: jitter(), d: jitter() };
}

function buildMask(
  shape: RoomShape,
  w: number,
  d: number,
  rand: () => number
): { mask: WalkMask; partition?: { divx: number; archZ: number } } {
  const mask = fullMask(w, d);
  let partition: { divx: number; archZ: number } | undefined;

  if (shape === "l_shape") {
    const cutW = 3 + Math.floor(rand() * Math.min(4, w - 5));
    const cutD = 3 + Math.floor(rand() * Math.min(4, d - 5));
    // Cut NE or NW randomly
    if (rand() < 0.5) carveRect(mask, w - cutW, 0, w, cutD, false);
    else carveRect(mask, 0, 0, cutW, cutD, false);
  } else if (shape === "t_shape") {
    const stem = 3 + Math.floor(rand() * 2);
    const arm = Math.floor(d * (0.35 + rand() * 0.2));
    // Void left & right of stem at bottom
    const mid = Math.floor((w - stem) / 2);
    carveRect(mask, 0, d - arm, mid, d, false);
    carveRect(mask, mid + stem, d - arm, w, d, false);
  } else if (shape === "u_shape") {
    const gap = 2 + Math.floor(rand() * 2);
    const depth = 3 + Math.floor(rand() * Math.min(3, d - 4));
    const mid = Math.floor((w - gap) / 2);
    carveRect(mask, mid, 0, mid + gap, depth, false);
  } else if (shape === "stepped") {
    // Raised alcove = still walkable, but carve a notch for visual variety
    const aw = 3 + Math.floor(rand() * 2);
    const ad = 2 + Math.floor(rand() * 2);
    if (rand() < 0.5) carveRect(mask, w - aw, d - ad, w, d, false);
    else carveRect(mask, 0, d - ad, aw, d, false);
    // Keep a bay alcove walkable on the opposite side by ensuring center open
  } else if (shape === "partitioned") {
    // Divider column with archway — mark wall tiles as non-walk for a 1-tile spine
    const divx = Math.floor(w * (0.4 + rand() * 0.2));
    const archZ = Math.max(1, Math.min(d - 3, Math.floor(d * (0.35 + rand() * 0.3))));
    for (let z = 0; z < d; z++) {
      if (z === archZ || z === archZ + 1) continue;
      if (mask[z]) mask[z]![divx] = false;
    }
    partition = { divx, archZ };
  } else if (shape === "outdoor_clearing") {
    // Soft irregular edge — carve corners into void for an organic clearing
    const cut = 2 + Math.floor(rand() * 2);
    carveRect(mask, 0, 0, cut, cut, false);
    carveRect(mask, w - cut, 0, w, cut, false);
    carveRect(mask, 0, d - cut, cut, d, false);
    carveRect(mask, w - cut, d - cut, w, d, false);
  } else if (shape === "outdoor_winding") {
    // Meandering voids + a river/channel strip
    const cut = 2 + Math.floor(rand() * 2);
    if (rand() < 0.5) carveRect(mask, w - cut - 1, 1, w, Math.floor(d * 0.4), false);
    else carveRect(mask, 0, Math.floor(d * 0.55), cut + 1, d - 1, false);
    carveRect(mask, Math.floor(w * 0.35), 0, Math.floor(w * 0.35) + cut, cut + 1, false);
  } else if (shape === "cave_chambers") {
    // Two chambers linked by a corridor
    const midX = Math.floor(w * 0.45);
    const midZ = Math.floor(d * 0.4);
    carveRect(mask, midX, 0, midX + 2, midZ, false);
    carveRect(mask, midX, midZ + 2, w, midZ + 3, false);
    partition = { divx: midX + 1, archZ: midZ };
  }

  // Ensure at least 60% walkable — if carve went too hard, fill center back
  let walk = 0;
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) if (mask[z]![x]) walk++;
  if (walk < w * d * 0.55) {
    for (let z = 1; z < d - 1; z++) for (let x = 1; x < w - 1; x++) mask[z]![x] = true;
  }
  return { mask, partition };
}

function paintSurfaces(
  mask: WalkMask,
  w: number,
  d: number,
  base: TileSurface,
  rand: () => number,
  withRiver: boolean
): TileSurface[][] {
  const surfaces: TileSurface[][] = Array.from({ length: d }, (_, z) =>
    Array.from({ length: w }, (_, x) => (mask[z]?.[x] ? base : base))
  );

  // Footpath ribbon across the map
  const pathZ = Math.max(1, Math.min(d - 2, Math.floor(d * (0.4 + rand() * 0.2))));
  for (let x = 0; x < w; x++) {
    if (!mask[pathZ]?.[x]) continue;
    surfaces[pathZ]![x] = "path";
    if (pathZ + 1 < d && mask[pathZ + 1]?.[x] && rand() < 0.55) surfaces[pathZ + 1]![x] = "path";
  }
  // Occasional dirt patches
  for (let i = 0; i < 4 + Math.floor(rand() * 5); i++) {
    const x = 1 + Math.floor(rand() * Math.max(1, w - 2));
    const z = 1 + Math.floor(rand() * Math.max(1, d - 2));
    if (mask[z]?.[x] && surfaces[z]![x] !== "path") surfaces[z]![x] = "dirt";
  }

  if (withRiver) {
    // Winding water channel — non-walkable
    let cx = Math.floor(w * (0.25 + rand() * 0.2));
    for (let z = 0; z < d; z++) {
      cx = Math.max(1, Math.min(w - 2, cx + (rand() < 0.5 ? -1 : 1)));
      for (const x of [cx, cx + 1]) {
        if (x < 0 || x >= w) continue;
        surfaces[z]![x] = "water";
        if (mask[z]) mask[z]![x] = false;
      }
    }
  }
  return surfaces;
}

function collectSlots(mask: WalkMask, w: number, d: number): Floorplan["wallSlots"] {
  const slots: Floorplan["wallSlots"] = [];
  const walk = (x: number, z: number) => !!mask[z]?.[x];
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      if (!walk(x, z)) continue;
      // Against void/edge → wall-anchored, face inward
      if (z === 0 || !walk(x, z - 1)) slots.push({ x, z, rotY: 0 });
      else if (z === d - 1 || !walk(x, z + 1)) slots.push({ x, z, rotY: 2 });
      else if (x === 0 || !walk(x - 1, z)) slots.push({ x, z, rotY: 1 });
      else if (x === w - 1 || !walk(x + 1, z)) slots.push({ x, z, rotY: 3 });
    }
  }
  return slots;
}

function collectOpen(mask: WalkMask, w: number, d: number): Floorplan["openTiles"] {
  const out: Floorplan["openTiles"] = [];
  const walk = (x: number, z: number) => !!mask[z]?.[x];
  for (let z = 1; z < d - 1; z++) {
    for (let x = 1; x < w - 1; x++) {
      if (!walk(x, z)) continue;
      // Prefer tiles with open neighbors (interior)
      let n = 0;
      if (walk(x + 1, z)) n++;
      if (walk(x - 1, z)) n++;
      if (walk(x, z + 1)) n++;
      if (walk(x, z - 1)) n++;
      if (n >= 3) out.push({ x, z });
    }
  }
  return out;
}

export function carveFloorplan(
  difficulty: Difficulty,
  rand: () => number,
  opts?: { outdoor?: boolean; surface?: TileSurface; river?: boolean }
): Floorplan {
  const outdoor = !!opts?.outdoor;
  const shape = pickShape(difficulty, rand, outdoor);
  const { w, d } = dimsFor(shape, difficulty, rand);
  const { mask, partition } = buildMask(shape, w, d, rand);
  const surfaces =
    outdoor || opts?.surface
      ? paintSurfaces(
          mask,
          w,
          d,
          opts?.surface ?? "grass",
          rand,
          !!opts?.river || shape === "outdoor_winding"
        )
      : undefined;
  const wallSlots = collectSlots(mask, w, d);
  const openTiles = collectOpen(mask, w, d);

  const exitCandidates: Floorplan["exitCandidates"] = [];
  for (let x = 1; x < w - 2; x++) {
    if (mask[d - 1]?.[x] && mask[d - 2]?.[x]) exitCandidates.push({ x, z: d - 1, rotY: 0 });
  }
  if (!exitCandidates.length) {
    for (let z = 1; z < d - 1; z++) {
      if (mask[z]?.[w - 1]) exitCandidates.push({ x: w - 2, z, rotY: 3 });
    }
  }
  if (!exitCandidates.length) exitCandidates.push({ x: Math.floor(w / 2), z: Math.max(0, d - 1), rotY: 0 });

  return { width: w, depth: d, shape, mask, surfaces, wallSlots, openTiles, exitCandidates, partition };
}

/** Large open rectangle so every QA puzzle prop can fit with shove room. */
export function carveTestKitchenFloorplan(): Floorplan {
  const w = 18;
  const d = 14;
  const mask = fullMask(w, d);
  const wallSlots = collectSlots(mask, w, d);
  const openTiles = collectOpen(mask, w, d);
  const exitCandidates: Floorplan["exitCandidates"] = [
    { x: Math.floor(w / 2), z: d - 1, rotY: 0 },
  ];
  return {
    width: w,
    depth: d,
    shape: "rect",
    mask,
    wallSlots,
    openTiles,
    exitCandidates,
  };
}

const WALLPAPERS: { id: RoomMood["wallpaper"]; color: string; trim: string }[] = [
  { id: "burgundy_damask", color: "#3b1218", trim: "#1a100c" },
  { id: "burgundy_damask", color: "#3b1218", trim: "#1a100c" },
  { id: "burgundy_damask", color: "#42151c", trim: "#1a100c" },
  { id: "emerald_stripe", color: "#1a4a38", trim: "#0e2a20" },
  { id: "midnight_navy", color: "#1a2744", trim: "#0c1428" },
];

/** Image 2 theatrical checkerboard — warm terracotta × charcoal ebony */
const FLOORS: { id: RoomMood["floor"]; a: string; b: string }[] = [
  { id: "checkerboard", a: "#5c2e1e", b: "#181414" },
  { id: "checkerboard", a: "#5c2e1e", b: "#181414" },
  { id: "checkerboard", a: "#623420", b: "#141210" },
  { id: "oak_plank", a: "#4a2c1a", b: "#2a1810" },
  { id: "herringbone", a: "#5a3018", b: "#1a1210" },
];

const LIGHTS: { id: RoomMood["lighting"]; ambient: string; accent: string }[] = [
  { id: "gaslight_warm", ambient: "#ffe8c8", accent: "#ff8c24" },
  { id: "hearth_glow", ambient: "#ffe0b0", accent: "#ff6b1a" },
  { id: "gaslight_warm", ambient: "#ffe8c8", accent: "#ff8c24" },
];

export function pickMood(rand: () => number): RoomMood {
  const wp = WALLPAPERS[Math.floor(rand() * WALLPAPERS.length)]!;
  const fl = FLOORS[Math.floor(rand() * FLOORS.length)]!;
  const lt = LIGHTS[Math.floor(rand() * LIGHTS.length)]!;
  return {
    wallpaper: wp.id,
    wallpaperColor: wp.color,
    wallTrim: wp.trim,
    floor: fl.id,
    floorA: fl.a,
    floorB: fl.b,
    lighting: lt.id,
    ambient: lt.ambient,
    accent: lt.accent,
  };
}
