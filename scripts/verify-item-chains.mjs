import { createRequire } from "module";
import { pathToFileURL } from "url";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

const { buildPuzzleGraph } = await import(
  pathToFileURL(join(root, "shared/dist/puzzleGraph.js")).href
);
const { mulberry32 } = await import(
  pathToFileURL(join(root, "shared/dist/mulberry32.js")).href
);

function check(diff, coop, n = 300) {
  let badCog = 0,
    badRelic = 0,
    badLantern = 0,
    gearN = 0,
    relicN = 0,
    lanN = 0;
  for (let i = 0; i < n; i++) {
    const rand = mulberry32(
      (i + 1) * 9973 +
        (diff === "mastermind" ? 3 : diff === "investigator" ? 2 : 1) * 100 +
        (coop ? 50 : 0)
    );
    const g = buildPuzzleGraph(diff, coop, rand);
    const ids = new Set(g.puzzles.map((p) => p.id));
    if (ids.has("gear_train")) {
      gearN++;
      const hasCog = g.puzzles.some((p) => p.grantsItemId === "gear_cog" && p.id !== "gear_train");
      if (!hasCog) badCog++;
    }
    if (ids.has("relic_forge")) {
      relicN++;
      const spring = g.puzzles.some((p) => p.grantsItemId === "mainspring");
      const bow = g.puzzles.some((p) => p.grantsItemId === "key_bow");
      if (!spring || !bow) badRelic++;
    }
    if (ids.has("lantern_uv")) {
      lanN++;
      const empty = g.puzzles.some((p) => p.grantsItemId === "empty_lantern");
      const oil = g.puzzles.some((p) => p.grantsItemId === "oil_flask");
      if (!empty || !oil) badLantern++;
    }
  }
  console.log(diff, coop ? "coop" : "solo", {
    gearN,
    badCog,
    relicN,
    badRelic,
    lanN,
    badLantern,
  });
}

for (const d of ["apprentice", "investigator", "mastermind"]) {
  check(d, false);
  check(d, true);
}
