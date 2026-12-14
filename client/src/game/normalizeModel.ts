import * as THREE from "three";

/** Canonical heights relative to character ≈ 1.35 */
export const PROP_HEIGHTS: Record<string, number> = {
  desk: 0.75,
  chair: 0.95,
  settee: 0.95,
  divan: 0.9,
  lamp: 1.1,
  streetlamp: 2.65,
  sconce: 0.45,
  safe: 1.05,
  clock: 2.05,
  bookshelf: 2.1,
  chest: 0.65,
  fireplace: 1.7,
  alembic: 0.95,
  cabinet: 1.85,
  portrait: 1.1,
  organ: 1.9,
  door: 2.35,
  interior_door: 2.35,
  scales: 0.95,
  rug: 0.04,
  telescope: 1.15,
  periscope: 1.15,
  astrolabe: 0.9,
  cipher_wheel: 0.7,
  music_box: 0.55,
  gramophone: 0.85,
  chart: 1.0,
  lever: 1.2,
  pressure_plate: 0.05,
  coat_rack: 1.8,
  candelabra: 0.7,
  globe: 0.85,
  flask: 0.55,
  scrolls: 0.25,
  inkwell: 0.25,
  stanchion: 1.1,
  vitrine: 1.4,
  workbench: 0.75,
  gear_panel: 1.3,
  candle_bank: 1.2,
  compass_dial: 1.0,
  clutter_books: 0.3,
  // Outdoor / env
  tree: 4.2,
  bush: 1.05,
  grass: 0.55,
  rock: 0.85,
  fence: 2.15,
  grave: 1.45,
  path: 0.06,
  crypt: 2.35,
  pumpkin: 0.5,
  column: 2.6,
  pedestal: 1.1,
  parcel: 0.85,
  world_pickup: 0.38,
  default: 1.0,
};

/** Tall props scale by height (trees/lamps/gates) — XZ may spill past the tile a bit. */
const TALL_ROLES = new Set([
  "tree",
  "streetlamp",
  "fence",
  "column",
  "crypt",
  "door",
  "interior_door",
  "clock",
  "bookshelf",
  "coat_rack",
  "fireplace",
  "cabinet",
]);

/** Flat ground dressing — almost no height, fill footprint. */
const FLAT_ROLES = new Set(["rug", "path", "grass", "pressure_plate"]);

export function heightForRole(role: string): number {
  return PROP_HEIGHTS[role] ?? PROP_HEIGHTS.default!;
}

export function scaleModeForRole(role: string): "tall" | "flat" | "fit" {
  if (FLAT_ROLES.has(role)) return "flat";
  if (TALL_ROLES.has(role)) return "tall";
  return "fit";
}

/** Floor-center at y=0 and scale to footprint + role height. */
export function normalizeModel(
  root: THREE.Object3D,
  footprint: { w: number; d: number },
  targetHeight = 1.0,
  role = "default"
) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  const center = new THREE.Vector3();
  box.getCenter(center);

  root.position.sub(center);
  root.position.y += size.y / 2;

  const maxXZ = Math.max(size.x || 0.01, size.z || 0.01);
  const targetXZ = Math.max(footprint.w, footprint.d) * 0.88;
  const scaleXZ = targetXZ / maxXZ;
  const scaleY = size.y > 0.01 ? targetHeight / size.y : scaleXZ;
  const mode = scaleModeForRole(role);

  let s: number;
  if (mode === "tall") {
    // Prefer realistic height; allow canopy / lamp head to overhang the tile
    s = scaleY;
    const overflow = role === "tree" ? 1.75 : role === "streetlamp" ? 1.2 : 1.35;
    const maxAllowedXZ = Math.max(footprint.w, footprint.d) * overflow;
    if (maxXZ * s > maxAllowedXZ * 1.8) {
      // Extreme wide mesh — soft clamp but keep at least ~85% of target height
      const capped = maxAllowedXZ / maxXZ;
      s = Math.max(capped, scaleY * 0.85);
    }
  } else if (mode === "flat") {
    s = scaleXZ;
  } else {
    // Furniture: fit both footprint and height without pillar-stretching
    s = Math.min(scaleXZ, scaleY);
  }

  root.scale.multiplyScalar(s);

  root.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(root);
  root.position.y -= box2.min.y;
}
