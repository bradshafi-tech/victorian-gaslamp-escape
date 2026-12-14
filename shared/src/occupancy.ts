import {
  adjacentStandTile,
  buildBlockedGrid,
  findPath,
  idx,
  inBounds,
  type Grid,
} from "./pathfinding";
import type { Facing, Footprint, PropDef, Vec2, WalkMask } from "./types";

export type Occupancy = {
  width: number;
  depth: number;
  walkMask?: WalkMask;
  /** Soft-blocked for new props (includes clearance strips) */
  reserved: Set<string>;
  props: PropDef[];
};

function key(x: number, z: number) {
  return `${x},${z}`;
}

export function createOccupancy(width: number, depth: number, walkMask?: WalkMask): Occupancy {
  const reserved = new Set<string>();
  if (walkMask) {
    for (let z = 0; z < depth; z++) {
      for (let x = 0; x < width; x++) {
        if (!walkMask[z]?.[x]) reserved.add(key(x, z));
      }
    }
  }
  return { width, depth, walkMask, reserved, props: [] };
}

export function footprintTiles(x: number, z: number, fp: Footprint): Vec2[] {
  const out: Vec2[] = [];
  for (let dz = 0; dz < fp.d; dz++) {
    for (let dx = 0; dx < fp.w; dx++) out.push({ x: x + dx, z: z + dz });
  }
  return out;
}

/** One-tile clearance in front of interaction face */
export function clearanceTiles(x: number, z: number, fp: Footprint, rotY: Facing): Vec2[] {
  const tiles: Vec2[] = [];
  if (rotY === 0) {
    for (let dx = 0; dx < fp.w; dx++) tiles.push({ x: x + dx, z: z + fp.d });
  } else if (rotY === 2) {
    for (let dx = 0; dx < fp.w; dx++) tiles.push({ x: x + dx, z: z - 1 });
  } else if (rotY === 1) {
    for (let dz = 0; dz < fp.d; dz++) tiles.push({ x: x + fp.w, z: z + dz });
  } else {
    for (let dz = 0; dz < fp.d; dz++) tiles.push({ x: x - 1, z: z + dz });
  }
  return tiles;
}

function free(occ: Occupancy, tiles: Vec2[]): boolean {
  for (const t of tiles) {
    if (t.x < 0 || t.z < 0 || t.x >= occ.width || t.z >= occ.depth) return false;
    if (occ.walkMask && !occ.walkMask[t.z]?.[t.x]) return false;
    if (occ.reserved.has(key(t.x, t.z))) return false;
  }
  return true;
}

/**
 * Place prop if footprint (+ optional interactive clearance) is free.
 * Body tiles are ALWAYS reserved for placement exclusivity (no visual overlap),
 * even for non-blocking clutter. Pathfinding still uses prop.blocked.
 * Clearance reserved so other props can't sit in the stand tile.
 */
export function tryPlace(
  occ: Occupancy,
  prop: PropDef,
  opts?: { clearance?: boolean }
): boolean {
  // Clamp footprint inside room
  if (
    prop.x < 0 ||
    prop.z < 0 ||
    prop.x + prop.footprint.w > occ.width ||
    prop.z + prop.footprint.d > occ.depth
  ) {
    return false;
  }

  const body = footprintTiles(prop.x, prop.z, prop.footprint);
  const needClear = opts?.clearance === true && !!prop.interactive && !prop.clutter;
  const clear = needClear ? clearanceTiles(prop.x, prop.z, prop.footprint, prop.rotY) : [];
  if (!free(occ, body)) return false;
  if (needClear && !free(occ, clear)) return false;

  // Rugs / plates share floor visually but still claim their tile for exclusivity
  // except rugs may stack under furniture: skip reserve for rugs only
  const reserveBody = prop.kind !== "rug";
  if (reserveBody) {
    for (const t of body) occ.reserved.add(key(t.x, t.z));
  }
  for (const t of clear) occ.reserved.add(key(t.x, t.z));
  occ.props.push(prop);
  return true;
}

export function placeNear(
  occ: Occupancy,
  base: Omit<PropDef, "x" | "z"> & Partial<Pick<PropDef, "x" | "z">>,
  preferred: Vec2,
  opts?: { clearance?: boolean }
): PropDef | null {
  const candidates: Vec2[] = [];
  for (let r = 0; r < Math.max(occ.width, occ.depth); r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (r > 0 && Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        candidates.push({ x: preferred.x + dx, z: preferred.z + dz });
      }
    }
  }
  for (const c of candidates) {
    const prop: PropDef = { ...base, x: c.x, z: c.z } as PropDef;
    if (tryPlace(occ, prop, opts)) return prop;
  }
  return null;
}

/** Floor dressing that may share a tile with a pickup without burying it. */
const FLOOR_SHARE = new Set(["rug", "path", "grass", "pressure_plate"]);

function footprintsOverlap(a: PropDef, b: PropDef): boolean {
  return !(
    a.x + a.footprint.w <= b.x ||
    b.x + b.footprint.w <= a.x ||
    a.z + a.footprint.d <= b.z ||
    b.z + b.footprint.d <= a.z
  );
}

/** Rebuild reserved tiles from walkMask + current props (after manual moves). */
export function rebuildReserved(occ: Occupancy, extraFootpaths: Vec2[] = []): void {
  occ.reserved = new Set();
  if (occ.walkMask) {
    for (let z = 0; z < occ.depth; z++) {
      for (let x = 0; x < occ.width; x++) {
        if (!occ.walkMask[z]?.[x]) occ.reserved.add(key(x, z));
      }
    }
  }
  for (const t of extraFootpaths) {
    if (t.x < 0 || t.z < 0 || t.x >= occ.width || t.z >= occ.depth) continue;
    if (occ.walkMask && !occ.walkMask[t.z]?.[t.x]) continue;
    occ.reserved.add(key(t.x, t.z));
  }
  for (const prop of occ.props) {
    if (prop.kind !== "rug") {
      for (const t of footprintTiles(prop.x, prop.z, prop.footprint)) {
        occ.reserved.add(key(t.x, t.z));
      }
    }
    if (prop.interactive && !prop.clutter) {
      for (const t of clearanceTiles(prop.x, prop.z, prop.footprint, prop.rotY)) {
        if (t.x < 0 || t.z < 0 || t.x >= occ.width || t.z >= occ.depth) continue;
        occ.reserved.add(key(t.x, t.z));
      }
    }
  }
}

/**
 * Move an existing prop to a free tile near `preferred`.
 * Updates occupancy reserved set so later décor cannot bury it.
 */
export function relocateProp(
  occ: Occupancy,
  prop: PropDef,
  preferred: Vec2,
  opts?: { clearance?: boolean; minDistFrom?: Vec2; minDist?: number }
): boolean {
  const idx = occ.props.findIndex((p) => p.id === prop.id);
  if (idx < 0) return false;
  occ.props.splice(idx, 1);
  rebuildReserved(occ);

  const minDist = opts?.minDist ?? 0;
  const anchor = opts?.minDistFrom;
  const candidates: Vec2[] = [];
  for (let r = 0; r < Math.max(occ.width, occ.depth); r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (r > 0 && Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = preferred.x + dx;
        const z = preferred.z + dz;
        if (anchor && Math.abs(x - anchor.x) + Math.abs(z - anchor.z) < minDist) continue;
        candidates.push({ x, z });
      }
    }
  }
  // Prefer candidates farther from the keep-away anchor
  if (anchor && minDist > 0) {
    candidates.sort((a, b) => {
      const da = Math.abs(a.x - anchor.x) + Math.abs(a.z - anchor.z);
      const db = Math.abs(b.x - anchor.x) + Math.abs(b.z - anchor.z);
      return db - da;
    });
  }

  for (const c of candidates) {
    prop.x = c.x;
    prop.z = c.z;
    if (tryPlace(occ, prop, { clearance: opts?.clearance })) return true;
  }

  // Restore original spot if nowhere else works
  if (tryPlace(occ, prop, { clearance: false })) return false;
  occ.props.push(prop);
  rebuildReserved(occ);
  return false;
}

/** True if another solid prop shares this prop's footprint tiles. */
export function isBuried(occ: Occupancy, prop: PropDef): boolean {
  return occ.props.some(
    (o) => o.id !== prop.id && !FLOOR_SHARE.has(o.kind) && footprintsOverlap(prop, o)
  );
}

/**
 * Lift world pickups (keys, scrolls, etc.) out from under furniture / décor / each other.
 */
export function unburyWorldPickups(
  occ: Occupancy,
  preferredOpen: Vec2[],
  rand: () => number = Math.random
): void {
  const pickups = occ.props.filter(
    (p) =>
      p.kind === "world_pickup" ||
      (p.puzzleId?.startsWith("pickup_") ?? false) ||
      !!p.pickupItemId
  );
  const pickSpot = (fallback: Vec2) =>
    preferredOpen[Math.floor(rand() * Math.max(1, preferredOpen.length))] ?? fallback;

  for (const pickup of pickups) {
    if (!isBuried(occ, pickup)) continue;
    relocateProp(occ, pickup, pickSpot({ x: pickup.x, z: pickup.z }), { clearance: true });
  }
  // Second pass — stacked pickups on the same tile after first moves
  for (const pickup of pickups) {
    if (!isBuried(occ, pickup)) continue;
    relocateProp(
      occ,
      pickup,
      pickSpot({ x: Math.max(1, occ.width - 2), z: Math.max(1, occ.depth - 2) }),
      { clearance: true }
    );
  }
}

export function standTileInFront(prop: PropDef): Vec2 {
  const clears = clearanceTiles(prop.x, prop.z, prop.footprint, prop.rotY);
  return clears[Math.floor(clears.length / 2)] ?? { x: prop.x, z: prop.z + prop.footprint.d };
}

export function reachable(occ: Occupancy, from: Vec2, to: Vec2): boolean {
  const grid: Grid = buildBlockedGrid(occ.width, occ.depth, occ.props, {
    walkMask: occ.walkMask,
  });
  if (inBounds(grid, to.x, to.z)) grid.blocked[idx(grid, to.x, to.z)] = false;
  if (inBounds(grid, from.x, from.z)) grid.blocked[idx(grid, from.x, from.z)] = false;
  return findPath(grid, from, to).length > 0;
}

/** True if player can path from spawn to any adjacent stand tile of the prop. */
export function propReachable(occ: Occupancy, spawn: Vec2, prop: PropDef): boolean {
  const grid = buildBlockedGrid(occ.width, occ.depth, occ.props, {
    walkMask: occ.walkMask,
  });
  // Ignore the prop's own footprint so wall-flush pieces don't self-block stands
  const self = buildBlockedGrid(occ.width, occ.depth, occ.props, {
    walkMask: occ.walkMask,
    ignorePropIds: new Set([prop.id]),
  });
  const stand = adjacentStandTile(self, prop, spawn);
  if (!stand) return false;
  if (inBounds(grid, spawn.x, spawn.z)) grid.blocked[idx(grid, spawn.x, spawn.z)] = false;
  if (inBounds(grid, stand.x, stand.z)) grid.blocked[idx(grid, stand.x, stand.z)] = false;
  return findPath(grid, spawn, stand).length > 0;
}

export function verifyReachable(occ: Occupancy, spawn: Vec2, interactive: PropDef[]): boolean {
  return interactive.every((p) => propReachable(occ, spawn, p));
}

/** Stand tiles that must stay walkable forever (doors, interactives, spawn). */
export function reserveFootpath(occ: Occupancy, tiles: Vec2[]) {
  for (const t of tiles) {
    if (t.x < 0 || t.z < 0 || t.x >= occ.width || t.z >= occ.depth) continue;
    if (occ.walkMask && !occ.walkMask[t.z]?.[t.x]) continue;
    occ.reserved.add(key(t.x, t.z));
  }
}

function footprintHits(prop: PropDef, x: number, z: number): boolean {
  return (
    x >= prop.x &&
    z >= prop.z &&
    x < prop.x + prop.footprint.w &&
    z < prop.z + prop.footprint.d
  );
}

/** Manhattan corridor tiles from a → b (inclusive). */
function corridorTiles(a: Vec2, b: Vec2): Vec2[] {
  const out: Vec2[] = [];
  let x = a.x;
  let z = a.z;
  out.push({ x, z });
  while (x !== b.x) {
    x += x < b.x ? 1 : -1;
    out.push({ x, z });
  }
  while (z !== b.z) {
    z += z < b.z ? 1 : -1;
    out.push({ x, z });
  }
  return out;
}

/**
 * After all placement: force clutter non-blocking, then remove/unblock anything
 * that soft-locks spawn → interactive stands. Always leaves a walkable corridor.
 */
export function enforceOpenFootpaths(occ: Occupancy, spawn: Vec2, exitProp?: PropDef | null): void {
  for (const p of occ.props) {
    if (p.clutter || p.kind === "rug" || p.kind === "pressure_plate" || p.kind === "sconce") {
      p.blocked = false;
    }
  }

  const targets = () => {
    const list = occ.props.filter(
      (p) => p.interactive && p.puzzleId && p.puzzleId !== "red_herring" && !p.taken
    );
    if (exitProp && !list.some((p) => p.id === exitProp.id)) list.push(exitProp);
    return list;
  };

  let guard = 0;
  while (guard++ < 80) {
    const stuck = targets().filter((p) => !propReachable(occ, spawn, p));
    if (!stuck.length) break;

    const victimProp = stuck[0]!;
    const prefer = standTileInFront(victimProp);
    const corridor = corridorTiles(spawn, prefer);

    // 1) Cull décor / unblock puzzle props on the corridor or beside the stand
    let changed = false;
    const toRemove: string[] = [];
    for (const p of occ.props) {
      if (p.blocked === false || p.clutter) continue;
      if (p.kind === "door" || p.kind === "interior_door") continue;
      if (p.id === victimProp.id) continue;
      const hitsCorridor = corridor.some((t) => footprintHits(p, t.x, t.z));
      const nearStand = Math.abs(p.x - prefer.x) + Math.abs(p.z - prefer.z) <= 2;
      if (!hitsCorridor && !nearStand) continue;
      if (!p.puzzleId) {
        toRemove.push(p.id);
        changed = true;
      } else {
        p.blocked = false;
        changed = true;
      }
    }
    if (toRemove.length) {
      const drop = new Set(toRemove);
      occ.props = occ.props.filter((x) => !drop.has(x.id));
    }
    if (changed) continue;

    // 2) Force preferred stand + corridor walkable in mask
    for (const t of corridor) {
      if (occ.walkMask?.[t.z] && t.x >= 0 && t.x < occ.width) {
        occ.walkMask[t.z]![t.x] = true;
      }
    }
    reserveFootpath(occ, corridor);

    // 3) Last resort — unblock the stuck prop itself (wall-flush interact)
    if (victimProp.blocked !== false) {
      victimProp.blocked = false;
      continue;
    }

    // 4) Unblock every remaining blocking prop (keep meshes, open all paths)
    const anyBlock = occ.props.filter(
      (p) => p.blocked !== false && p.kind !== "door" && p.kind !== "interior_door"
    );
    if (!anyBlock.length) break;
    for (const p of anyBlock) p.blocked = false;
  }
}
