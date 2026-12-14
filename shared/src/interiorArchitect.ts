import { clearanceTiles, tryPlace, type Occupancy } from "./occupancy";
import type { Facing, Footprint, PropDef, PropKind, WalkMask } from "./types";

export type WallSlot = { x: number; z: number; rotY: Facing };

/** Props that must sit flush on a wall — never mid-floor. */
export const WALL_FLUSH_KINDS = new Set<PropKind>([
  "fireplace",
  "bookshelf",
  "cabinet",
  "portrait",
  "organ",
  "sconce",
  "candle_bank",
  "coat_rack",
  "clock",
  "safe",
  "compass_dial",
  "gear_panel",
  "door",
  "lever",
  "chest",
]);

/** True if tile sits in the open theatrical center (keep ~60–65% clear). */
export function isCenterZone(x: number, z: number, width: number, depth: number): boolean {
  const mx = width * 0.18;
  const mz = depth * 0.18;
  return x >= mx && x < width - mx && z >= mz && z < depth - mz;
}

export function isWallFlushKind(kind: PropKind): boolean {
  return WALL_FLUSH_KINDS.has(kind);
}

function slotKey(s: { x: number; z: number; rotY: Facing }) {
  return `${s.x},${s.z},${s.rotY}`;
}

/** Axis-aligned footprint for a wall-facing prop (occupancy is not rotation-aware). */
export function wallFootprint(fp: Footprint, rotY: Facing): Footprint {
  if (rotY === 1 || rotY === 3) return { w: fp.d, d: fp.w };
  return { w: fp.w, d: fp.d };
}

/**
 * Place a prop flush against a wall using contiguous wall slots.
 * Never falls back to open-floor center placement.
 */
export function placeWallFlush(
  occ: Occupancy,
  wallQueue: WallSlot[],
  used: Set<string>,
  base: Omit<PropDef, "x" | "z" | "rotY" | "footprint"> & {
    footprint: Footprint;
    rotY?: Facing;
  },
  opts?: { clearance?: boolean }
): PropDef | null {
  const wantClear = opts?.clearance ?? (!!base.interactive && !base.clutter);
  const logical = base.footprint;

  const attempt = (start: WallSlot): PropDef | null => {
    const fp = wallFootprint(logical, start.rotY);
    const alongX = start.rotY === 0 || start.rotY === 2;
    const span = alongX ? fp.w : fp.d;
    for (let i = 0; i < span; i++) {
      const sx = alongX ? start.x + i : start.x;
      const sz = alongX ? start.z : start.z + i;
      if (used.has(slotKey({ x: sx, z: sz, rotY: start.rotY }))) return null;
      if (sx < 0 || sz < 0 || sx >= occ.width || sz >= occ.depth) return null;
      if (occ.walkMask && !occ.walkMask[sz]?.[sx]) return null;
    }

    const prop: PropDef = {
      ...(base as Omit<PropDef, "x" | "z" | "rotY" | "footprint">),
      x: start.x,
      z: start.z,
      rotY: start.rotY,
      footprint: fp,
    };

    if (!tryPlace(occ, prop, { clearance: wantClear })) {
      if (!wantClear) return null;
      if (!tryPlace(occ, prop, { clearance: false })) return null;
    }

    for (let i = 0; i < span; i++) {
      const sx = alongX ? start.x + i : start.x;
      const sz = alongX ? start.z : start.z + i;
      used.add(slotKey({ x: sx, z: sz, rotY: start.rotY }));
    }
    return prop;
  };

  for (let i = wallQueue.length - 1; i >= 0; i--) {
    const start = wallQueue[i]!;
    if (used.has(slotKey(start))) continue;
    const placed = attempt(start);
    if (placed) {
      wallQueue.splice(i, 1);
      return placed;
    }
  }

  return forceOntoWall(occ, base, wantClear, used);
}

function forceOntoWall(
  occ: Occupancy,
  base: Omit<PropDef, "x" | "z" | "rotY" | "footprint"> & { footprint: Footprint },
  wantClear: boolean,
  used: Set<string>
): PropDef | null {
  const mask = occ.walkMask;
  if (!mask) return null;
  const walk = (x: number, z: number) => !!mask[z]?.[x];
  const candidates: WallSlot[] = [];
  for (let z = 0; z < occ.depth; z++) {
    for (let x = 0; x < occ.width; x++) {
      if (!walk(x, z)) continue;
      if (z === 0 || !walk(x, z - 1)) candidates.push({ x, z, rotY: 0 });
      else if (z === occ.depth - 1 || !walk(x, z + 1)) candidates.push({ x, z, rotY: 2 });
      else if (x === 0 || !walk(x - 1, z)) candidates.push({ x, z, rotY: 1 });
      else if (x === occ.width - 1 || !walk(x + 1, z)) candidates.push({ x, z, rotY: 3 });
    }
  }

  for (const start of candidates) {
    if (used.has(slotKey(start))) continue;
    const fpFull = wallFootprint(base.footprint, start.rotY);
    const full: PropDef = {
      ...(base as Omit<PropDef, "x" | "z" | "rotY" | "footprint">),
      x: start.x,
      z: start.z,
      rotY: start.rotY,
      footprint: fpFull,
    };
    if (tryPlace(occ, full, { clearance: wantClear }) || tryPlace(occ, full, { clearance: false })) {
      used.add(slotKey(start));
      return full;
    }
    const slim: PropDef = { ...full, footprint: { w: 1, d: 1 } };
    if (tryPlace(occ, slim, { clearance: false })) {
      used.add(slotKey(start));
      return slim;
    }
  }
  return null;
}

export function facingTowardTile(from: { x: number; z: number }, to: { x: number; z: number }): Facing {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  if (Math.abs(dx) >= Math.abs(dz)) return dx >= 0 ? 1 : 3;
  return dz >= 0 ? 0 : 2;
}

/** Tile directly in front of a wall-flush prop (into the room). */
export function tileInFront(prop: PropDef, dist = 1): { x: number; z: number } {
  const clears = clearanceTiles(prop.x, prop.z, prop.footprint, prop.rotY);
  if (clears[0]) {
    if (dist <= 1) return clears[0];
    const dx = Math.sign(clears[0].x - prop.x);
    const dz = Math.sign(clears[0].z - prop.z);
    return { x: prop.x + dx * dist, z: prop.z + dz * dist };
  }
  if (prop.rotY === 0) return { x: prop.x + Math.floor(prop.footprint.w / 2), z: prop.z + dist };
  if (prop.rotY === 2) return { x: prop.x + Math.floor(prop.footprint.w / 2), z: prop.z - dist };
  if (prop.rotY === 1) return { x: prop.x + dist, z: prop.z + Math.floor(prop.footprint.d / 2) };
  return { x: prop.x - dist, z: prop.z + Math.floor(prop.footprint.d / 2) };
}

export function findOpenCluster(
  mask: WalkMask | undefined,
  width: number,
  depth: number,
  occ: Occupancy,
  rw: number,
  rd: number
): { x: number; z: number } | null {
  const free = (x: number, z: number) => {
    if (x < 0 || z < 0 || x >= width || z >= depth) return false;
    if (mask && !mask[z]?.[x]) return false;
    if (occ.reserved.has(`${x},${z}`)) return false;
    return true;
  };
  const centers: { x: number; z: number; score: number }[] = [];
  for (let z = 1; z <= depth - rd - 1; z++) {
    for (let x = 1; x <= width - rw - 1; x++) {
      let ok = true;
      for (let dz = 0; dz < rd && ok; dz++) {
        for (let dx = 0; dx < rw && ok; dx++) {
          if (!free(x + dx, z + dz)) ok = false;
        }
      }
      if (!ok) continue;
      const cx = x + rw / 2;
      const cz = z + rd / 2;
      const score = Math.abs(cx - width / 2) + Math.abs(cz - depth / 2);
      centers.push({ x, z, score });
    }
  }
  centers.sort((a, b) => a.score - b.score);
  return centers[0] ?? null;
}
