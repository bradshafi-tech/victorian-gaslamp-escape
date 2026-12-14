import { applyPuzzleInput, freshSoloState, generateRoom } from "../shared/src/index.ts";

for (const theme of ["counting_house", "apothecary", "library_vault"] as const) {
  let s = freshSoloState(theme, 99, "apprentice");
  const hasDuo = Object.values(s.puzzles).some((p) => (p.minPlayers ?? 1) >= 2);
  console.log(theme, "solo duo-puzzles?", hasDuo);
  // Seed 99 needs the parcel, its delivery, a cache, and the switchboard UI completion event.
  for (const p of Object.values(s.puzzles)) {
    if (p.kind === "exit_door" || p.id === "ward_receipts") continue;
    const propId = s.layout.props.find(prop => prop.puzzleId === p.id)?.id;
    const result = applyPuzzleInput(s, p.id, p.kind === "switchboard" ? { solved: true } : p.solution,
      { playerId: "local", propId });
    if (!result.ok) throw Error(theme + " " + p.id + ": " + result.message);
    s = result.state;
  }
  const r = applyPuzzleInput(s, "exit", {});
  if (!r.ok || !r.state.escaped || hasDuo) throw Error(theme + ": " + r.message);
  console.log(theme, "escaped without bonus chest");
}

const coop = generateRoom({ theme: "counting_house", difficulty: "investigator", coopMode: true, seed: 7 });
console.log(
  "coop has dual?",
  coop.puzzles.some((p) => p.kind === "dual_plates"),
  "shape",
  coop.shape,
  "diff",
  coop.difficulty
);

const mm = generateRoom({ theme: "library_vault", difficulty: "mastermind", coopMode: false, seed: 3 });
console.log(
  "mastermind solo duo?",
  mm.puzzles.some((p) => (p.minPlayers ?? 1) >= 2),
  "shape",
  mm.shape,
  "puzzles",
  mm.puzzles.map((p) => p.kind).join(",")
);
