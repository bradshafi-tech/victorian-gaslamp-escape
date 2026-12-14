import { applyPuzzleInput, freshSoloState, generateRoom } from "../shared/src/index.ts";

for (const theme of ["counting_house", "apothecary", "library_vault"] as const) {
  let s = freshSoloState(theme, 99, "apprentice");
  const hasDuo = Object.values(s.puzzles).some((p) => (p.minPlayers ?? 1) >= 2);
  console.log(theme, "solo duo-puzzles?", hasDuo);
  const clue = Object.values(s.puzzles).find((p) => p.kind === "inspect_clue" && p.id !== "red_herring")!;
  let r = applyPuzzleInput(s, clue.id, {});
  for (const [id, p] of Object.entries(r.state.puzzles)) {
    if (p.solved || (p.minPlayers ?? 1) >= 2 || p.kind === "exit_door" || p.kind === "inspect_clue")
      continue;
    if (p.kind === "clock_hands") r = applyPuzzleInput(r.state, id, { ...p.solution });
    else if (p.kind === "combo_safe") r = applyPuzzleInput(r.state, id, { digits: p.solution.digits });
    else if (p.kind === "book_order") r = applyPuzzleInput(r.state, id, { order: p.solution.order });
    else if (p.kind === "gas_valve") r = applyPuzzleInput(r.state, id, { valves: p.solution.valves });
  }
  r = applyPuzzleInput(r.state, "exit", {});
  console.log(theme, "EXIT", r.ok, "escaped=", r.state.escaped);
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
