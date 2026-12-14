import { generateRoom } from "../shared/src/generateRoom";

const g = generateRoom({ testKitchen: true, seed: 42 });
const pz = Array.isArray(g.puzzles) ? g.puzzles : Object.values(g.puzzles);
console.log("name", g.name, "testKitchen", g.testKitchen);
console.log(
  "puzzle ids",
  pz.map((p) => p.id).join(", ")
);
console.log(
  "has push puzzle",
  pz.some((p) => p.id === "push_crate" || p.kind === "push_crate")
);
console.log(
  "interactive",
  g.props.filter((p) => p.interactive).map((p) => `${p.puzzleId}:${p.label}`)
);
console.log("size", g.width, "x", g.depth, "props", g.props.length);
console.log(
  "crate",
  g.props.find((p) => p.pushable || p.id === "push_crate_prop" || p.puzzleId === "push_crate")
);
