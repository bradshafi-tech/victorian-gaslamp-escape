import { generateRoom } from "../shared/src/generateRoom.ts";

function overlaps(
  a: { x: number; z: number; footprint: { w: number; d: number } },
  b: { x: number; z: number; footprint: { w: number; d: number } }
) {
  return !(
    a.x + a.footprint.w <= b.x ||
    b.x + b.footprint.w <= a.x ||
    a.z + a.footprint.d <= b.z ||
    b.z + b.footprint.d <= a.z
  );
}

let overlapCount = 0;
let missing = 0;
let mendRooms = 0;
const examples: unknown[] = [];
const modelStats: Record<string, number> = {};

for (let seed = 0; seed < 150; seed++) {
  const room = generateRoom({ seed, difficulty: "investigator" });
  const keyPickups = room.props.filter(
    (p) =>
      p.kind === "world_pickup" ||
      p.puzzleId === "pickup_broken_key" ||
      p.puzzleId === "pickup_brass_handle" ||
      p.puzzleId === "pickup_brass_key" ||
      p.puzzleId === "pickup_cache" ||
      p.puzzleId === "pickup_gear_cog"
  );
  for (const k of keyPickups) {
    const url = (k.modelUrl || "").split("/").pop() || "none";
    modelStats[url] = (modelStats[url] || 0) + 1;
    for (const o of room.props) {
      if (o.id === k.id) continue;
      if (o.kind === "rug" || o.kind === "pressure_plate" || o.kind === "path" || o.kind === "grass")
        continue;
      if (overlaps(k, o)) {
        overlapCount++;
        if (examples.length < 12) {
          examples.push({
            seed,
            key: k.puzzleId || k.id,
            under: o.kind,
            label: o.label,
            kx: k.x,
            kz: k.z,
            ox: o.x,
            oz: o.z,
          });
        }
      }
    }
  }
  const hasMend = room.props.some((p) => p.puzzleId === "mend_key");
  if (hasMend) {
    mendRooms++;
    const bk = room.props.some((p) => p.puzzleId === "pickup_broken_key");
    const bh = room.props.some((p) => p.puzzleId === "pickup_brass_handle");
    if (!bk || !bh) missing++;
  }
}

console.log(JSON.stringify({ overlapCount, missing, mendRooms, examples, modelStats }, null, 2));
