import type { Difficulty, ItemDef, MissionStep, PuzzleState } from "./types";

export type PuzzleModuleId =
  | "clue"
  | "clock"
  | "safe"
  | "books"
  | "valves"
  | "color_mix"
  | "music"
  | "balance"
  | "candles"
  | "gears"
  | "astrolabe"
  | "cipher"
  | "portrait_dial"
  | "deliver"
  | "hearth"
  | "mend_key"
  | "cache"
  | "push_crate"
  | "emote_rite"
  | "sliding_portrait"
  | "pipe_flow"
  | "cryptex"
  | "deduction_lock"
  | "organ_chime"
  | "gear_train"
  | "potion_balance"
  | "switchboard"
  | "relic"
  | "lantern"
  | "coop_plates"
  | "coop_levers"
  | "coop_peri";

function tally(n: number) {
  return "●".repeat(Math.max(0, Math.min(9, n)));
}

function hourPhrase(h: number, m: number): string {
  if (m === 45) return `a quarter to ${(h % 12) + 1}`;
  if (m === 0) return `${h} sharp`;
  if (m === 15) return `a quarter past ${h}`;
  return `half past ${h}`;
}

function caesar(word: string, shift: number) {
  return word
    .toUpperCase()
    .split("")
    .map((ch) => {
      if (ch < "A" || ch > "Z") return ch;
      return String.fromCharCode(((ch.charCodeAt(0) - 65 + shift) % 26) + 65);
    })
    .join("");
}

function solfege(n: string) {
  return ({ C: "do", E: "mi", G: "sol", A: "la", D: "re", F: "fa" } as Record<string, string>)[n] ?? n;
}

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

function pickN<T>(pool: T[], n: number, rand: () => number): T[] {
  return shuffle(pool, rand).slice(0, n);
}

/** Modules that grant a gear_cog when solved. */
const COG_SOURCES: PuzzleModuleId[] = [
  "books",
  "astrolabe",
  "hearth",
  "push_crate",
  "pipe_flow",
];

/**
 * Inject missing provider modules so requiresItemId / item_combine chains
 * are always satisfiable for the selected seed.
 */
function ensureItemProviders(modules: PuzzleModuleId[], rand: () => number): void {
  const has = (id: PuzzleModuleId) => modules.includes(id);
  const add = (id: PuzzleModuleId) => {
    if (!has(id)) modules.push(id);
  };

  // relic exit key needs mainspring + key_bow
  if (has("relic")) {
    if (!has("candles") && !has("gear_train")) add("candles");
    if (!has("balance")) add("balance");
  }

  // lantern exit key needs empty lantern + oil
  if (has("lantern")) {
    if (!has("valves")) add("valves");
    if (!has("color_mix") && !has("potion_balance")) add("color_mix");
  }

  // gear train consumes a cog from another puzzle
  if (has("gear_train") && !COG_SOURCES.some(has)) {
    add(pickN(COG_SOURCES, 1, rand)[0]!);
  }
}

/** Modal / dial-style chamber puzzles */
const MODAL_POOL: PuzzleModuleId[] = [
  "clock",
  "safe",
  "books",
  "valves",
  "color_mix",
  "music",
  "balance",
  "candles",
  "gears",
  "astrolabe",
  "cipher",
  "portrait_dial",
];

/** Spatial: pick up, carry, place, mend, push, emote rites */
const SPATIAL_POOL: PuzzleModuleId[] = [
  "deliver",
  "hearth",
  "mend_key",
  "cache",
  "push_crate",
  "emote_rite",
];

/** Tactile mini-games — at most one of each type per seed */
const TACTILE_POOL: PuzzleModuleId[] = [
  "sliding_portrait",
  "pipe_flow",
  "cryptex",
  "deduction_lock",
  "organ_chime",
  "gear_train",
  "potion_balance",
  "switchboard",
];

const SOLO_POOL: PuzzleModuleId[] = [...MODAL_POOL, ...SPATIAL_POOL, ...TACTILE_POOL];

export type BuiltGraph = {
  puzzles: PuzzleState[];
  missions: MissionStep[];
  items: ItemDef[];
  exitRequires: string;
  modules: PuzzleModuleId[];
};

export function buildPuzzleGraph(
  difficulty: Difficulty,
  coopMode: boolean,
  rand: () => number,
  opts?: { testKitchen?: boolean; mapArea?: number; outdoor?: boolean }
): BuiltGraph {
  const modules: PuzzleModuleId[] = ["clue"];

  if (opts?.testKitchen) {
    // Every solo module — push crate, all tactiles, all spatial/modal + key chains
    const all: PuzzleModuleId[] = [
      ...SPATIAL_POOL,
      ...TACTILE_POOL,
      ...MODAL_POOL,
      "relic",
      "lantern",
    ];
    const seen = new Set<PuzzleModuleId>(["clue"]);
    for (const m of all) {
      if (!seen.has(m)) {
        seen.add(m);
        modules.push(m);
      }
    }
    if (coopMode) {
      modules.push("coop_plates", "coop_levers", "coop_peri");
    }
  } else {
    // Bigger maps / outdoor clearings carry more puzzle steps
    const area = opts?.mapArea ?? 90;
    const areaBonus =
      area >= 220 ? 3 : area >= 160 ? 2 : area >= 120 ? 1 : 0;
    const outdoorBonus = opts?.outdoor ? 1 : 0;
    const stepTarget =
      (difficulty === "apprentice" ? 3 + Math.floor(rand() * 2) : // 3–4
      difficulty === "investigator" ? 5 + Math.floor(rand() * 2) : // 5–6
      7 + Math.floor(rand() * 2)) + // 7–8
      areaBonus +
      outdoorBonus;

    // Guarantee spatial + tactile variety; never duplicate a tactile mini-game type
    // Bias toward physical interaction (push / emote / carry)
    const spatialNeed =
      difficulty === "apprentice"
        ? 1 + (rand() < 0.55 ? 1 : 0)
        : 2 + (rand() < 0.45 ? 1 : 0) + (areaBonus > 1 ? 1 : 0);
    const tactileNeed =
      difficulty === "apprentice" ? 1 : 1 + (rand() < 0.65 ? 1 : 0) + (outdoorBonus ? 1 : 0);
    const spatial = pickN(SPATIAL_POOL, Math.min(spatialNeed, stepTarget - 1), rand);
    const tactile = pickN(
      TACTILE_POOL,
      Math.min(tactileNeed, Math.max(0, stepTarget - 1 - spatial.length)),
      rand
    );
    const used = new Set<PuzzleModuleId>([...spatial, ...tactile]);
    const remaining = Math.max(0, stepTarget - 1 - used.size);
    const modal = pickN(
      MODAL_POOL.filter((m) => !used.has(m)),
      remaining,
      rand
    );
    modules.push(...shuffle([...spatial, ...tactile, ...modal], rand));

    if (difficulty !== "apprentice" && rand() < 0.55) {
      modules.push(rand() < 0.5 ? "relic" : "lantern");
    }
    if (coopMode) {
      const coopPool: PuzzleModuleId[] = ["coop_plates", "coop_levers", "coop_peri"];
      modules.push(...pickN(coopPool, 1 + (rand() < 0.4 ? 1 : 0), rand));
    }
  }

  // Item-gated modules must ship with a provider — otherwise rooms soft-lock
  // (e.g. gear_train needs a cog, but cog only drops from other modules).
  ensureItemProviders(modules, rand);

  const puzzles: PuzzleState[] = [];
  const missions: MissionStep[] = [];
  const items: ItemDef[] = [
    { id: "brass_key", name: "Ornate Brass Key", icon: "🔑" },
    { id: "wax_letter", name: "Wax-Sealed Letter", icon: "✉" },
    { id: "gear_cog", name: "Gear Cog", icon: "⚙" },
    { id: "broken_key", name: "Broken Key", icon: "🗝" },
    { id: "brass_handle", name: "Brass Handle", icon: "🔩" },
    { id: "empty_lantern", name: "Empty Lantern", icon: "🕯" },
    { id: "oil_flask", name: "Phosphor Oil", icon: "🛢" },
    { id: "lit_lantern", name: "UV Lantern", icon: "🏮" },
    { id: "mended_key", name: "Mended Brass Key", icon: "🔑" },
    { id: "interior_key", name: "Study Key", icon: "🗝️" },
    { id: "mainspring", name: "Clockwork Mainspring", icon: "🌀" },
    { id: "key_bow", name: "Octagonal Key Bow", icon: "⬡" },
    { id: "key_bit", name: "Engraved Bit", icon: "⚜" },
    { id: "forged_relic", name: "Assembled Relic Key", icon: "🗝️" },
    { id: "sealed_parcel", name: "Wax-Sealed Parcel", icon: "📦" },
    { id: "coal_bucket", name: "Coal Scuttle", icon: "⛏" },
    { id: "hidden_scroll", name: "Hidden Scroll", icon: "📜" },
  ];

  // Shared seeded solutions
  const digitLen = difficulty === "apprentice" ? 3 : 4;
  const combo = Array.from({ length: digitLen }, () => 1 + Math.floor(rand() * 9));
  const hour = 1 + Math.floor(rand() * 11);
  const minute = [0, 15, 30, 45][Math.floor(rand() * 4)]!;
  const valves = [1 + Math.floor(rand() * 3), 1 + Math.floor(rand() * 3), 1 + Math.floor(rand() * 3)];
  const colors = shuffle(["crimson", "viridian", "amber"], rand);
  const booksPool = ["Avarice", "Charity", "Memory", "Industry", "Mercy"];
  const bookCount = difficulty === "mastermind" ? 5 : difficulty === "investigator" ? 4 : 3;
  const bookOrder = shuffle(booksPool.slice(0, bookCount), rand);
  const notesScale = ["C", "D", "E", "F", "G", "A"];
  const musicLen = difficulty === "mastermind" ? 5 : 4;
  const musicSeq = Array.from({ length: musicLen }, () => notesScale[Math.floor(rand() * notesScale.length)]!);
  const weights = [1, 2, 3, 5];
  const targetWeight =
    weights[Math.floor(rand() * weights.length)]! + weights[Math.floor(rand() * weights.length)]!;
  const candleCount = 3 + Math.floor(rand() * 2);
  const candleOrder = shuffle(
    Array.from({ length: candleCount }, (_, i) => i),
    rand
  );
  const gearPath = Array.from({ length: 3 }, () => Math.floor(rand() * 4));
  const astro = {
    planet: ["Mars", "Venus", "Saturn", "Jupiter"][Math.floor(rand() * 4)]!,
    degree: Math.floor(rand() * 12) * 30,
  };
  const cipherShift = 1 + Math.floor(rand() * 5);
  const cipherWord = ["GHOST", "LEDGER", "ORBIT", "FOG", "VAULT"][Math.floor(rand() * 5)]!;
  const dialFacing = Math.floor(rand() * 4); // 0–3

  // Clue aggregates hints without handing answers raw
  const clueBits: string[] = [];

  let grantChain: string = "brass_key";

  for (const mod of modules) {
    if (mod === "clue") {
      puzzles.push({
        id: "clue_ledger",
        kind: "inspect_clue",
        label: "Examine the Scattered Notes",
        solved: false,
        minPlayers: 1,
        clueText: "", // filled after loop
        solution: {},
        progress: {},
      });
      missions.push({ id: "m_clue", label: "Investigate clues hidden about the chamber", done: false });
    }

    if (mod === "clock") {
      clueBits.push(`A torn pocket-watch scrap: "Set the tall clock to ${hourPhrase(hour, minute)}."`);
      puzzles.push({
        id: "clock_set",
        kind: "clock_hands",
        label: "Grandfather Clock Astronomical Riddle",
        solved: false,
        minPlayers: 1,
        solution: { hour, minute },
        progress: { hour: 12, minute: 0 },
        grantsItemId: "wax_letter",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_clock", label: "Set the grandfather clock", done: false });
    }

    if (mod === "safe") {
      clueBits.push(
        `Coal-sack tallies inked in the margin — vault tumblers: ${combo.map(tally).join(" / ")}.`
      );
      puzzles.push({
        id: "safe_combo",
        kind: "combo_safe",
        label: "Victorian Cipher Safe",
        solved: false,
        minPlayers: 1,
        solution: { digits: combo },
        progress: { digits: Array(digitLen).fill(0) },
        grantsItemId: grantChain,
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_safe", label: "Crack the brass combination safe", done: false });
    }

    if (mod === "books") {
      const hints: Record<string, string> = {
        Charity: "the kindly virtue",
        Avarice: "the grasping vice",
        Memory: "remembrance of things past",
        Industry: "the diligent craft",
        Mercy: "the gentle pardon",
      };
      clueBits.push(
        `Portrait epitaph names natures, not titles — pull ${bookOrder.map((b) => hints[b] ?? b).join(", then ")}.`
      );
      puzzles.push({
        id: "book_order",
        kind: "book_order",
        label: "Bookcase Tome Ordering",
        solved: false,
        minPlayers: 1,
        solution: { order: bookOrder },
        progress: { order: shuffle([...bookOrder], rand) },
        grantsItemId: "gear_cog",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_books", label: "Order the mahogany book levers", done: false });
    }

    if (mod === "valves") {
      clueBits.push(`Dropper bottles drip left→right rings: ${valves.map(tally).join(" · ")}.`);
      puzzles.push({
        id: "gas_valve",
        kind: "gas_valve",
        label: "Steam Valve Network",
        solved: false,
        minPlayers: 1,
        solution: { valves },
        progress: { valves: [0, 0, 0] },
        grantsItemId: "empty_lantern",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_valves", label: "Balance the gas valves", done: false });
    }

    if (mod === "color_mix") {
      clueBits.push(
        `Alchemist's flyleaf: distill ${colors[0]} first, then ${colors[1]}, finish with ${colors[2]}.`
      );
      puzzles.push({
        id: "color_mix",
        kind: "color_mix",
        label: "Alchemist Distillation & Color Mixing",
        solved: false,
        minPlayers: 1,
        solution: { colors },
        progress: { colors: [] as string[] },
        grantsItemId: "oil_flask",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_mix", label: "Mix the alchemical formula", done: false });
    }

    if (mod === "music") {
      clueBits.push(`Candle stubs sing solfège: ${musicSeq.map(solfege).join(" – ")}.`);
      puzzles.push({
        id: "music",
        kind: "music_sequence",
        label: "Pipe Organ / Music-Box Melody",
        solved: false,
        minPlayers: 1,
        solution: { notes: musicSeq },
        progress: { notes: [] as string[] },
        grantsItemId: "interior_key",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_music", label: "Play the hidden melody", done: false });
    }

    if (mod === "balance") {
      clueBits.push(`Merchant's blotter: the locked pedestal tips true at ${targetWeight} ounces.`);
      puzzles.push({
        id: "balance",
        kind: "balance_scale",
        label: "Brass Balance Scale",
        solved: false,
        minPlayers: 1,
        solution: { target: targetWeight },
        progress: { weights: [] as number[] },
        grantsItemId: "key_bow",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_bal", label: `Balance the scale to ${targetWeight}`, done: false });
    }

    if (mod === "candles") {
      clueBits.push(
        `Tapestry verse numbers the sconces: light order ${candleOrder.map((i) => i + 1).join("→")}.`
      );
      puzzles.push({
        id: "candles",
        kind: "candle_sequence",
        label: "Candlestick Illumination Sequence",
        solved: false,
        minPlayers: 1,
        solution: { order: candleOrder },
        progress: { lit: [] as number[] },
        grantsItemId: "mainspring",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_candles", label: "Light the sconces in order", done: false });
    }

    if (mod === "gears") {
      clueBits.push(`Boiler chalk marks gear notches: ${gearPath.join("-")} (quarter-turns).`);
      puzzles.push({
        id: "gears",
        kind: "gear_network",
        label: "Rotating Brass Gear Network",
        solved: false,
        minPlayers: 1,
        solution: { path: gearPath },
        progress: { path: [0, 0, 0] },
        grantsItemId: "key_bit",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_gears", label: "Route the brass gear network", done: false });
    }

    if (mod === "astrolabe") {
      const nick =
        astro.planet === "Mars"
          ? "crimson wanderer"
          : astro.planet === "Venus"
            ? "evening star"
            : astro.planet === "Jupiter"
              ? "kingly giant"
              : "ringed giant";
      clueBits.push(`Star chart: seek the ${nick} at ${astro.degree}° from north.`);
      puzzles.push({
        id: "astrolabe",
        kind: "astrolabe",
        label: "Celestial Astrolabe",
        solved: false,
        minPlayers: 1,
        solution: astro,
        progress: { planet: "Mars", degree: 0 },
        grantsItemId: "gear_cog",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_astro", label: "Align the celestial astrolabe", done: false });
    }

    if (mod === "cipher") {
      clueBits.push(
        `Wheel advanced +${cipherShift}. Scrap reads "${caesar(cipherWord, cipherShift)}" — reverse the shift.`
      );
      puzzles.push({
        id: "cipher",
        kind: "cipher_wheel",
        label: "Victorian Cipher Wheel",
        solved: false,
        minPlayers: 1,
        solution: { shift: cipherShift, word: cipherWord },
        progress: { guess: "" },
        grantsItemId: "wax_letter",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_cipher", label: "Decode the cipher wheel", done: false });
    }

    if (mod === "portrait_dial") {
      const dirs = ["north wall hearth", "east bay window", "south exit arch", "west bookshelves"];
      clueBits.push(`Bust plaque: turn every gaze toward the ${dirs[dialFacing]}.`);
      puzzles.push({
        id: "portrait_dial",
        kind: "portrait_dial",
        label: "Portrait Gaze / Compass Dial",
        solved: false,
        minPlayers: 1,
        solution: { facing: dialFacing },
        progress: { facing: 0 },
        grantsItemId: "interior_key",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_dial", label: "Align the portrait dials", done: false });
    }

    if (mod === "deliver") {
      clueBits.push(
        "A porter's chalk note: 'Carry the wax-sealed parcel to the marble pedestal by the door.'"
      );
      puzzles.push({
        id: "pickup_parcel",
        kind: "world_pickup",
        label: "Wax-Sealed Parcel",
        solved: false,
        minPlayers: 1,
        solution: { itemId: "sealed_parcel", bulky: true },
        progress: {},
        grantsItemId: "sealed_parcel",
      });
      puzzles.push({
        id: "deliver_parcel",
        kind: "deliver_item",
        label: "Marble Delivery Pedestal",
        solved: false,
        minPlayers: 1,
        requiresItemId: "sealed_parcel",
        solution: { itemId: "sealed_parcel" },
        progress: {},
        grantsItemId: "wax_letter",
        dependsOn: ["pickup_parcel"],
      });
      missions.push({
        id: "m_deliver",
        label: "Carry the sealed parcel to the pedestal",
        done: false,
      });
    }

    if (mod === "hearth") {
      clueBits.push(
        "Ash on the hearthstone: 'Feed the grate with the coal scuttle from the coat-rack corner.'"
      );
      puzzles.push({
        id: "pickup_coal",
        kind: "world_pickup",
        label: "Coal Scuttle",
        solved: false,
        minPlayers: 1,
        solution: { itemId: "coal_bucket", bulky: true },
        progress: {},
        grantsItemId: "coal_bucket",
      });
      puzzles.push({
        id: "hearth_feed",
        kind: "deliver_item",
        label: "Hungry Fireplace Grate",
        solved: false,
        minPlayers: 1,
        requiresItemId: "coal_bucket",
        solution: { itemId: "coal_bucket" },
        progress: {},
        grantsItemId: "gear_cog",
        dependsOn: ["pickup_coal"],
      });
      missions.push({ id: "m_hearth", label: "Carry coal to the fireplace", done: false });
    }

    if (mod === "mend_key") {
      clueBits.push(
        "A jeweller's scrap: 'Broken bit under the vitrine; brass bow by the desk — mend them at the workbench.'"
      );
      puzzles.push({
        id: "pickup_broken_key",
        kind: "world_pickup",
        label: "Broken Key Fragment",
        solved: false,
        minPlayers: 1,
        solution: { itemId: "broken_key", bulky: false },
        progress: {},
        grantsItemId: "broken_key",
      });
      puzzles.push({
        id: "pickup_brass_handle",
        kind: "world_pickup",
        label: "Brass Key Bow",
        solved: false,
        minPlayers: 1,
        solution: { itemId: "brass_handle", bulky: false },
        progress: {},
        grantsItemId: "brass_handle",
      });
      puzzles.push({
        id: "mend_key",
        kind: "item_combine",
        label: "Mend the Broken Key",
        solved: false,
        minPlayers: 1,
        solution: { a: "broken_key", b: "brass_handle", result: "mended_key" },
        progress: {},
        grantsItemId: "mended_key",
        dependsOn: ["pickup_broken_key", "pickup_brass_handle"],
      });
      missions.push({
        id: "m_mend",
        label: "Find both key halves and mend them at the bench",
        done: false,
      });
      grantChain = "mended_key";
    }

    if (mod === "cache") {
      clueBits.push("A servant's whisper: 'Something is tucked behind the cluttered chair.'");
      puzzles.push({
        id: "pickup_cache",
        kind: "world_pickup",
        label: "Hidden Cache Scroll",
        solved: false,
        minPlayers: 1,
        clueText: "A yellowed scroll was wedged behind the chair legs.",
        solution: { itemId: "hidden_scroll", bulky: false },
        progress: {},
        grantsItemId: "hidden_scroll",
      });
      missions.push({ id: "m_cache", label: "Discover the hidden cache", done: false });
    }

    if (mod === "push_crate") {
      clueBits.push(
        "Stevedore chalk: 'Shove the heavy crate onto the glowing brass floor plate — only north, south, east or west.'"
      );
      puzzles.push({
        id: "push_crate",
        kind: "push_crate",
        label: "Push the Heavy Crate",
        solved: false,
        minPlayers: 1,
        clueText: "Grip the crate anytime and slide it onto the glowing brass plate.",
        // targetX/targetZ filled during generateRoom placement
        solution: { targetX: -1, targetZ: -1, propId: "push_crate_prop" },
        progress: {},
        grantsItemId: "gear_cog",
        // Freely shoveable — never gated on other puzzles
      });
      missions.push({ id: "m_push", label: "Push the crate onto the marked plate", done: false });
    }

    if (mod === "emote_rite") {
      const rites = [
        { emote: "wave", label: "Wave at the marble bust", hint: "wave" },
        { emote: "point", label: "Point toward the bust", hint: "point (nod)" },
        { emote: "kneel", label: "Kneel before the bust", hint: "kneel" },
        { emote: "think", label: "Ponder before the bust", hint: "think" },
        { emote: "dance", label: "Dance for the bust", hint: "dance" },
        { emote: "talk", label: "Address the bust", hint: "talk" },
      ] as const;
      const rite = rites[Math.floor(rand() * rites.length)]!;
      clueBits.push(
        `Etched under the bust: 'Stand close and ${rite.hint} — the chamber watches manners.'`
      );
      puzzles.push({
        id: "emote_rite",
        kind: "emote_rite",
        label: rite.label,
        solved: false,
        minPlayers: 1,
        clueText: `Stand beside the bust and perform: ${rite.emote}.`,
        solution: { emote: rite.emote, propId: "emote_bust" },
        progress: {},
        grantsItemId: "wax_letter",
        dependsOn: ["clue_ledger"],
      });
      missions.push({
        id: "m_emote",
        label: `Perform the rite: ${rite.emote}`,
        done: false,
      });
    }

    if (mod === "sliding_portrait") {
      clueBits.push("A conservator's note: 'Restore the shattered oil portrait — empty tile bottom-right.'");
      puzzles.push({
        id: "sliding_portrait",
        kind: "sliding_portrait",
        label: "Shattered Oil Portrait",
        solved: false,
        minPlayers: 1,
        solution: { n: difficulty === "apprentice" ? 4 : 5 },
        progress: {},
        grantsItemId: "interior_key",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_slide", label: "Restore the sliding portrait", done: false });
    }

    if (mod === "pipe_flow") {
      clueBits.push("Boiler chalk: 'Route steam inlet→outlet — elbows and tees must pressurize the line.'");
      puzzles.push({
        id: "pipe_flow",
        kind: "pipe_flow",
        label: "Brass Steam Manifold",
        solved: false,
        minPlayers: 1,
        solution: { size: difficulty === "mastermind" ? 5 : 4 },
        progress: {},
        grantsItemId: "gear_cog",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_pipe", label: "Pressurize the steam pipes", done: false });
    }

    if (mod === "cryptex") {
      clueBits.push(`Cryptex scrap: align the rings to spell "${cipherWord}".`);
      puzzles.push({
        id: "cryptex",
        kind: "cryptex",
        label: "Brass Cryptex Cylinder",
        solved: false,
        minPlayers: 1,
        solution: { word: cipherWord },
        progress: {},
        grantsItemId: "wax_letter",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_cryptex", label: "Open the cryptex", done: false });
    }

    if (mod === "deduction_lock") {
      const code = Array.from({ length: 4 }, () => Math.floor(rand() * 6));
      clueBits.push("Vault primer: brass pins = exact; silver = present but misplaced.");
      puzzles.push({
        id: "deduction_lock",
        kind: "deduction_lock",
        label: "Deduction Vault Lock",
        solved: false,
        minPlayers: 1,
        solution: { code },
        progress: {},
        grantsItemId: "brass_key",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_deduce", label: "Crack the deduction lock", done: false });
    }

    if (mod === "organ_chime") {
      clueBits.push(`Organ folio: play ${musicSeq.slice(0, 3).join(" – ")}.`);
      puzzles.push({
        id: "organ_chime",
        kind: "organ_chime",
        label: "Parlor Organ Chimes",
        solved: false,
        minPlayers: 1,
        solution: { notes: musicSeq.slice(0, Math.min(4, musicSeq.length)) },
        progress: {},
        grantsItemId: "wax_letter",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_organ", label: "Play the organ chime sequence", done: false });
    }

    if (mod === "gear_train") {
      clueBits.push(
        "Clockwork plate: find a gear cog elsewhere in the chamber, then seat small→medium→large on the three pegs."
      );
      puzzles.push({
        id: "gear_train",
        kind: "gear_train",
        label: "Escapement Gear Train",
        solved: false,
        minPlayers: 1,
        requiresItemId: "gear_cog",
        solution: { pegs: [0, 1, 2] },
        progress: {},
        grantsItemId: "mainspring",
        dependsOn: ["clue_ledger"],
      });
      missions.push({
        id: "m_gears2",
        label: "Fit the gear train (needs a cog from another puzzle)",
        done: false,
      });
    }

    if (mod === "potion_balance") {
      clueBits.push("Apothecary: measure exactly 4 from jugs of 3 and 5.");
      puzzles.push({
        id: "potion_balance",
        kind: "potion_balance",
        label: "Graduated Flask Puzzle",
        solved: false,
        minPlayers: 1,
        solution: { jugs: [3, 5], target: 4 },
        progress: {},
        grantsItemId: "oil_flask",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_potion", label: "Measure the exact draught", done: false });
    }

    if (mod === "switchboard") {
      const mask = 1 + Math.floor(rand() * 14);
      clueBits.push(`Telegraph ledger: energize fuse pattern #${mask}.`);
      puzzles.push({
        id: "switchboard",
        kind: "switchboard",
        label: "Galvanic Switchboard",
        solved: false,
        minPlayers: 1,
        solution: { mask, bits: 4 },
        progress: {},
        grantsItemId: "interior_key",
        dependsOn: ["clue_ledger"],
      });
      missions.push({ id: "m_switch", label: "Align the galvanic switches", done: false });
    }

    if (mod === "relic") {
      puzzles.push({
        id: "relic_forge",
        kind: "item_combine",
        label: "Forge the Relic Key",
        solved: false,
        minPlayers: 1,
        solution: { a: "mainspring", b: "key_bow", result: "forged_relic" },
        progress: {},
        grantsItemId: "forged_relic",
      });
      missions.push({ id: "m_relic", label: "Assemble mainspring + key bow at the workbench", done: false });
      grantChain = "forged_relic";
    }

    if (mod === "lantern") {
      puzzles.push({
        id: "lantern_uv",
        kind: "item_combine",
        label: "Fuel the UV Lantern",
        solved: false,
        minPlayers: 1,
        solution: { a: "empty_lantern", b: "oil_flask", result: "lit_lantern" },
        progress: {},
        grantsItemId: "lit_lantern",
      });
      missions.push({ id: "m_lantern", label: "Combine Empty Lantern + Phosphor Oil", done: false });
      grantChain = "lit_lantern";
    }

    if (mod === "coop_plates") {
      puzzles.push({
        id: "dual_plates",
        kind: "dual_plates",
        label: "Dual Brass Pressure Plates",
        solved: false,
        minPlayers: 2,
        coopOnly: true,
        solution: { need: 2 },
        progress: { pressed: [] as string[] },
        grantsItemId: "gear_cog",
      });
      missions.push({ id: "m_coop", label: "Complete a co-op mechanism (2 players)", done: false });
    }
    if (mod === "coop_levers") {
      puzzles.push({
        id: "dual_levers",
        kind: "dual_levers",
        label: "Simultaneous Wall Chains",
        solved: false,
        minPlayers: 2,
        coopOnly: true,
        solution: { need: 2 },
        progress: { pulled: [] as string[] },
        grantsItemId: "wax_letter",
      });
      if (!missions.some((m) => m.id === "m_coop")) {
        missions.push({ id: "m_coop", label: "Complete a co-op mechanism (2 players)", done: false });
      }
    }
    if (mod === "coop_peri") {
      puzzles.push({
        id: "periscope_coop",
        kind: "periscope_coop",
        label: "Periscope Cipher Relay",
        solved: false,
        minPlayers: 2,
        coopOnly: true,
        clueText: "One holds the periscope; the other enters the hidden cipher.",
        solution: { code: combo.slice(0, 3).join("") },
        progress: { holding: false, code: "" },
        grantsItemId: "interior_key",
      });
      if (!missions.some((m) => m.id === "m_coop")) {
        missions.push({ id: "m_coop", label: "Complete a co-op mechanism (2 players)", done: false });
      }
    }
  }

  // Fill clue text
  const clue = puzzles.find((p) => p.id === "clue_ledger");
  if (clue) {
    clue.clueText =
      clueBits.length > 0
        ? clueBits.join(" ")
        : "Dusty margins hint at clock, vault, and virtue — look harder.";
  }

  // Ensure something grants the exit key — never steal intermediate item grants
  // (overwriting hearth's gear_cog with brass_key soft-locked gear_train).
  const safe = puzzles.find((p) => p.id === "safe_combo");
  if (modules.includes("relic")) {
    grantChain = "forged_relic";
  } else if (modules.includes("lantern")) {
    grantChain = "lit_lantern";
  } else if (modules.includes("mend_key")) {
    grantChain = "mended_key";
  } else {
    grantChain = "brass_key";
    const alreadyGrantsKey = puzzles.some((p) => p.grantsItemId === "brass_key");
    if (!alreadyGrantsKey) {
      const neededItems = new Set<string>();
      for (const p of puzzles) {
        if (p.requiresItemId) neededItems.add(p.requiresItemId);
        if (p.kind === "item_combine") {
          neededItems.add(String(p.solution.a ?? ""));
          neededItems.add(String(p.solution.b ?? ""));
        }
      }
      neededItems.delete("");
      const canTakeGrant = (p: PuzzleState) =>
        p.kind !== "world_pickup" &&
        p.kind !== "exit_door" &&
        p.id !== "clue_ledger" &&
        (!p.grantsItemId || !neededItems.has(String(p.grantsItemId)));

      if (safe && canTakeGrant(safe)) {
        safe.grantsItemId = "brass_key";
      } else {
        const grantor =
          puzzles.find((p) => !p.grantsItemId && canTakeGrant(p)) ||
          puzzles.find((p) => canTakeGrant(p) && p.grantsItemId !== "brass_key");
        if (grantor) {
          grantor.grantsItemId = "brass_key";
        } else {
          puzzles.push({
            id: "pickup_brass_key",
            kind: "world_pickup",
            label: "Spare Brass Key",
            solved: false,
            minPlayers: 1,
            clueText: "A spare brass key rests on a side table.",
            solution: { itemId: "brass_key", bulky: false },
            progress: {},
            grantsItemId: "brass_key",
          });
          missions.push({ id: "m_spare_key", label: "Collect the spare brass key", done: false });
        }
      }
    }
  }

  // Wire gear_train → cog donor AFTER exit-key assignment (so grants stay intact)
  {
    const gt = puzzles.find((p) => p.id === "gear_train");
    if (gt) {
      let donor = puzzles.find((p) => p.grantsItemId === "gear_cog" && p.id !== "gear_train");
      if (!donor) {
        donor = {
          id: "pickup_gear_cog",
          kind: "world_pickup",
          label: "Loose Gear Cog",
          solved: false,
          minPlayers: 1,
          clueText: "A spare brass cog rests on the floorboards.",
          solution: { itemId: "gear_cog", bulky: false },
          progress: {},
          grantsItemId: "gear_cog",
        };
        puzzles.push(donor);
        missions.push({ id: "m_cog", label: "Collect the loose gear cog", done: false });
        clueBits.push("A spare brass cog lies somewhere on the chamber floor.");
        if (clue) clue.clueText = clueBits.join(" ");
      }
      const deps = new Set(gt.dependsOn ?? []);
      deps.add("clue_ledger");
      deps.add(donor.id);
      gt.dependsOn = [...deps];
      const donorLabel = donor.label || donor.id.replace(/_/g, " ");
      gt.clueText = `Requires a gear cog (from: ${donorLabel}). Then seat small → medium → large.`;
    }
  }

  puzzles.push({
    id: "exit",
    kind: "exit_door",
    label: "Iron Exit Door",
    solved: false,
    minPlayers: 1,
    requiresItemId: grantChain,
    solution: {},
    progress: {},
  });
  missions.push({ id: "m_exit", label: "Unlock the iron-bound exit", done: false });

  return { puzzles, missions, items, exitRequires: grantChain, modules };
}

/** Which prop kinds a module wants placed */
export function propNeedsForModules(modules: PuzzleModuleId[]): Set<string> {
  const need = new Set<string>(["door", "rug", "sconce", "fireplace"]);
  for (const m of modules) {
    if (m === "clue") need.add("desk");
    if (m === "clock") need.add("clock");
    if (m === "safe") need.add("safe");
    if (m === "books") need.add("bookshelf");
    if (m === "valves") need.add("valve_bank");
    if (m === "color_mix") {
      need.add("alembic");
      need.add("cabinet");
    }
    if (m === "music") {
      need.add("organ");
      need.add("music_box");
    }
    if (m === "balance") need.add("scales");
    if (m === "candles") need.add("candle_bank");
    if (m === "gears") need.add("gear_panel");
    if (m === "astrolabe") need.add("astrolabe");
    if (m === "cipher") need.add("cipher_wheel");
    if (m === "portrait_dial") {
      need.add("portrait");
      need.add("compass_dial");
    }
    if (m === "relic") need.add("workbench");
    if (m === "lantern") need.add("chest");
    if (m === "deliver") {
      need.add("parcel");
      need.add("pedestal");
    }
    if (m === "hearth") {
      need.add("coal_bucket");
      need.add("fireplace");
    }
    if (m === "mend_key") {
      need.add("workbench");
      need.add("world_pickup");
    }
    if (m === "cache") need.add("chair");
    if (m === "push_crate") {
      need.add("parcel");
      need.add("pressure_plate");
    }
    if (m === "emote_rite") need.add("bust");
    if (m === "sliding_portrait") need.add("portrait");
    if (m === "pipe_flow") need.add("gear_panel");
    if (m === "cryptex") need.add("cipher_wheel");
    if (m === "deduction_lock") need.add("safe");
    if (m === "organ_chime") need.add("organ");
    if (m === "gear_train") need.add("gear_panel");
    if (m === "potion_balance") need.add("alembic");
    if (m === "switchboard") need.add("gear_panel");
    if (m === "coop_plates") need.add("pressure_plate");
    if (m === "coop_levers") need.add("lever");
    if (m === "coop_peri") need.add("periscope");
  }
  return need;
}
