import type { PropDef, Vec2, WalkMask } from "./types";

export type Grid = {
  width: number;
  depth: number;
  blocked: boolean[];
};

export function idx(g: Grid, x: number, z: number) {
  return z * g.width + x;
}

export function inBounds(g: Grid, x: number, z: number) {
  return x >= 0 && z >= 0 && x < g.width && z < g.depth;
}

export function buildBlockedGrid(
  width: number,
  depth: number,
  props: PropDef[],
  opts?: { ignorePropIds?: Set<string>; walkMask?: WalkMask }
): Grid {
  const blocked = new Array(width * depth).fill(false);
  const g: Grid = { width, depth, blocked };
  if (opts?.walkMask) {
    for (let z = 0; z < depth; z++) {
      for (let x = 0; x < width; x++) {
        if (!opts.walkMask[z]?.[x]) blocked[idx(g, x, z)] = true;
      }
    }
  }
  for (const p of props) {
    if (opts?.ignorePropIds?.has(p.id)) continue;
    // Clutter / rugs / explicitly open props never block footpaths
    if (p.blocked === false || p.clutter) continue;
    if (p.kind === "pressure_plate" || p.kind === "rug" || p.kind === "sconce") continue;
    const w = p.footprint.w;
    const d = p.footprint.d;
    for (let dz = 0; dz < d; dz++) {
      for (let dx = 0; dx < w; dx++) {
        const x = p.x + dx;
        const z = p.z + dz;
        if (inBounds(g, x, z)) blocked[idx(g, x, z)] = true;
      }
    }
  }
  return g;
}

/** 8-directional steps: orthogonal cost 1, diagonal cost √2 */
const DIRS8: { x: number; z: number; cost: number }[] = [
  { x: 1, z: 0, cost: 1 },
  { x: -1, z: 0, cost: 1 },
  { x: 0, z: 1, cost: 1 },
  { x: 0, z: -1, cost: 1 },
  { x: 1, z: 1, cost: Math.SQRT2 },
  { x: 1, z: -1, cost: Math.SQRT2 },
  { x: -1, z: 1, cost: Math.SQRT2 },
  { x: -1, z: -1, cost: Math.SQRT2 },
];

function isWalkable(g: Grid, x: number, z: number) {
  return inBounds(g, x, z) && !g.blocked[idx(g, x, z)];
}

/** Octile distance — admissible heuristic for 8-connected grids */
function heuristic(a: Vec2, b: Vec2) {
  const dx = Math.abs(a.x - b.x);
  const dz = Math.abs(a.z - b.z);
  return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
}

/**
 * Grid line-of-sight (supercover-style): every tile the segment crosses must be walkable.
 * Used to skip stair-step waypoints after A*.
 */
export function hasLineOfSight(g: Grid, a: Vec2, b: Vec2): boolean {
  let x0 = a.x;
  let z0 = a.z;
  const x1 = b.x;
  const z1 = b.z;
  const dx = Math.abs(x1 - x0);
  const dz = Math.abs(z1 - z0);
  const sx = x0 < x1 ? 1 : -1;
  const sz = z0 < z1 ? 1 : -1;
  let err = dx - dz;

  while (true) {
    if (!isWalkable(g, x0, z0)) return false;
    if (x0 === x1 && z0 === z1) break;
    const e2 = 2 * err;
    // When both step (diagonal ray), also require flanking cardinals clear
    // so LOS never cuts a blocked corner.
    const stepX = e2 > -dz;
    const stepZ = e2 < dx;
    if (stepX && stepZ) {
      if (!isWalkable(g, x0 + sx, z0) || !isWalkable(g, x0, z0 + sz)) return false;
    }
    if (stepX) {
      err -= dz;
      x0 += sx;
    }
    if (stepZ) {
      err += dx;
      z0 += sz;
    }
  }
  return true;
}

/** Collapse A* tile path into long diagonal/cardinal runs where LOS is clear. */
export function smoothPath(g: Grid, path: Vec2[]): Vec2[] {
  if (path.length <= 2) return path;
  const out: Vec2[] = [path[0]!];
  let i = 0;
  while (i < path.length - 1) {
    let best = i + 1;
    for (let j = path.length - 1; j > i + 1; j--) {
      if (hasLineOfSight(g, path[i]!, path[j]!)) {
        best = j;
        break;
      }
    }
    out.push(path[best]!);
    i = best;
  }
  return out;
}

export function findPath(g: Grid, start: Vec2, goal: Vec2): Vec2[] {
  if (!inBounds(g, start.x, start.z) || !inBounds(g, goal.x, goal.z)) return [];
  if (g.blocked[idx(g, goal.x, goal.z)]) return [];
  if (start.x === goal.x && start.z === goal.z) return [start];

  const open: string[] = [];
  const came = new Map<string, string>();
  const gScore = new Map<string, number>();
  const fScore = new Map<string, number>();
  const key = (p: Vec2) => `${p.x},${p.z}`;
  const parse = (k: string): Vec2 => {
    const [x, z] = k.split(",").map(Number);
    return { x: x!, z: z! };
  };

  const sk = key(start);
  open.push(sk);
  gScore.set(sk, 0);
  fScore.set(sk, heuristic(start, goal));

  while (open.length) {
    open.sort((a, b) => (fScore.get(a) ?? 1e9) - (fScore.get(b) ?? 1e9));
    const current = open.shift()!;
    const cur = parse(current);
    if (cur.x === goal.x && cur.z === goal.z) {
      const path: Vec2[] = [cur];
      let c = current;
      while (came.has(c)) {
        c = came.get(c)!;
        path.push(parse(c));
      }
      path.reverse();
      return smoothPath(g, path);
    }

    for (const d of DIRS8) {
      const nx = cur.x + d.x;
      const nz = cur.z + d.z;
      if (!isWalkable(g, nx, nz)) continue;

      // Strict corner-cutting: diagonal only if both flanking cardinals are clear
      if (d.x !== 0 && d.z !== 0) {
        if (!isWalkable(g, cur.x + d.x, cur.z) || !isWalkable(g, cur.x, cur.z + d.z)) continue;
      }

      const nk = key({ x: nx, z: nz });
      const tentative = (gScore.get(current) ?? 1e9) + d.cost;
      if (tentative < (gScore.get(nk) ?? 1e9)) {
        came.set(nk, current);
        gScore.set(nk, tentative);
        fScore.set(nk, tentative + heuristic({ x: nx, z: nz }, goal));
        if (!open.includes(nk)) open.push(nk);
      }
    }
  }
  return [];
}

export function adjacentStandTile(g: Grid, prop: PropDef, from: Vec2): Vec2 | null {
  const candidates: Vec2[] = [];
  const w = prop.footprint.w;
  const d = prop.footprint.d;
  for (let dx = -1; dx <= w; dx++) {
    for (let dz = -1; dz <= d; dz++) {
      const onEdge = dx === -1 || dz === -1 || dx === w || dz === d;
      if (!onEdge) continue;
      const x = prop.x + dx;
      const z = prop.z + dz;
      if (!inBounds(g, x, z)) continue;
      if (g.blocked[idx(g, x, z)]) continue;
      candidates.push({ x, z });
    }
  }
  if (!candidates.length) return null;
  candidates.sort(
    (a, b) =>
      Math.abs(a.x - from.x) +
      Math.abs(a.z - from.z) -
      (Math.abs(b.x - from.x) + Math.abs(b.z - from.z))
  );
  for (const c of candidates) {
    if (findPath(g, from, c).length) return c;
  }
  return candidates[0] ?? null;
}

/**
 * Character mesh faces +Z at yaw 0. Map movement onto Facing so
 * face/eyes always point along the path (never backwards).
 * 0=+Z, 1=+X, 2=-Z, 3=-X
 */
export function facingToward(from: Vec2, to: Vec2): 0 | 1 | 2 | 3 {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  if (Math.abs(dx) < 1e-6 && Math.abs(dz) < 1e-6) return 0;
  const angle = Math.atan2(dx, dz);
  const quarter = ((Math.round(angle / (Math.PI / 2)) % 4) + 4) % 4;
  return quarter as 0 | 1 | 2 | 3;
}

/** Continuous yaw (radians) for smooth 8-dir facing — face +Z at 0. */
export function yawToward(from: Vec2, to: Vec2): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  if (Math.abs(dx) < 1e-6 && Math.abs(dz) < 1e-6) return 0;
  return Math.atan2(dx, dz);
}
