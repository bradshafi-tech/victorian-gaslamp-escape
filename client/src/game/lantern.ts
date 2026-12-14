import type { PropDef, PropKind } from "@victorian/shared";

/** Base lantern reach in world tiles */
export const LANTERN_RADIUS = 3.4;
/** Flare widens reach briefly */
export const FLARE_RADIUS = 6.2;
export const FLARE_MS = 3000;
export const FLARE_COOLDOWN_MS = 8000;
/** Lit sconce / candelabra pool */
export const SCONCE_RADIUS = 2.2;

export const IGNITABLE = new Set<PropKind>(["sconce", "candelabra", "candle_bank", "lamp"]);

export function propCenter(prop: PropDef) {
  return {
    x: prop.x + prop.footprint.w / 2,
    z: prop.z + prop.footprint.d / 2,
  };
}

export function dist2(ax: number, az: number, bx: number, bz: number) {
  const dx = ax - bx;
  const dz = az - bz;
  return Math.hypot(dx, dz);
}

export function isIgnitable(prop: PropDef) {
  return IGNITABLE.has(prop.kind);
}

/** Outdoor maps: pre-light path lamps so warm gaslamp pools sit under moonlight. */
export function seedAmbientLights(
  props: PropDef[],
  exterior: boolean
): Record<string, true> {
  const lit: Record<string, true> = {};
  if (!exterior) return lit;
  let lampN = 0;
  for (const p of props) {
    if (!isIgnitable(p)) continue;
    // Skip every 3rd lamp so moonlight still rules the open dark
    if (p.kind === "lamp") {
      lampN++;
      if (lampN % 3 === 0) continue;
    }
    lit[p.id] = true;
  }
  return lit;
}

export function lanternReach(flareUntil: number, now = Date.now()) {
  return now < flareUntil ? FLARE_RADIUS : LANTERN_RADIUS;
}

/** True if a world point is lit by any player lantern or permanent sconce pool. */
export function isPointIlluminated(
  x: number,
  z: number,
  opts: {
    players: { x: number; z: number }[];
    litCenters: { x: number; z: number }[];
    flareUntil: number;
    now?: number;
  }
) {
  const now = opts.now ?? Date.now();
  const reach = lanternReach(opts.flareUntil, now);
  for (const p of opts.players) {
    if (dist2(x, z, p.x + 0.5, p.z + 0.5) <= reach) return true;
  }
  for (const c of opts.litCenters) {
    if (dist2(x, z, c.x, c.z) <= SCONCE_RADIUS) return true;
  }
  return false;
}
