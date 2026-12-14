import { generateRoom } from "./generateRoom";
import type {
  Difficulty,
  Facing,
  GenerateOpts,
  InventorySlot,
  PlayerAppearance,
  PlayerPublic,
  PuzzleState,
  RoomLayout,
  RoomRuntimeState,
  RoomTheme,
} from "./types";

export function createRuntime(
  layout: RoomLayout,
  host?: { id: string; appearance: PlayerAppearance }
): RoomRuntimeState {
  const puzzles: Record<string, PuzzleState> = {};
  for (const p of layout.puzzles) {
    puzzles[p.id] = {
      ...p,
      progress: structuredClone(p.progress),
      solution: structuredClone(p.solution),
      minPlayers: p.minPlayers ?? (p.coopOnly ? 2 : 1),
    };
  }
  const players: Record<string, PlayerPublic> = {};
  if (host) {
    players[host.id] = {
      id: host.id,
      appearance: host.appearance,
      x: layout.spawn.x,
      z: layout.spawn.z,
      facing: 0,
    };
  }
  return {
    layout,
    puzzles,
    inventory: [null, null, null, null, null],
    missions: layout.missions.map((m) => ({ ...m })),
    escaped: false,
    startedAt: Date.now(),
    players,
  };
}

const defaultAppearance = (): PlayerAppearance => ({
  name: `Investigator #${100 + Math.floor(Math.random() * 900)}`,
  coat: "#2c1810",
  hat: "#1a1a1a",
  hair: "#3a2a1a",
  hatStyle: "none",
  body: "male",
});

export function freshSoloState(
  theme?: RoomTheme,
  seed?: number,
  difficulty: Difficulty = "apprentice"
): RoomRuntimeState {
  const layout = generateRoom({ theme, seed, difficulty, coopMode: false });
  return createRuntime(layout, { id: "local", appearance: defaultAppearance() });
}

/** Bright chamber with every puzzle module (push, pipes, gear train, etc.) for QA. */
export function freshTestKitchenState(seed?: number): RoomRuntimeState {
  const layout = generateRoom({
    theme: "library_vault",
    seed,
    difficulty: "mastermind",
    coopMode: false,
    testKitchen: true,
  });
  return createRuntime(layout, { id: "local", appearance: defaultAppearance() });
}

export function freshCoopLayout(
  theme?: RoomTheme,
  difficulty: Difficulty = "apprentice",
  seed?: number
): RoomLayout {
  return generateRoom({ theme, seed, difficulty, coopMode: true });
}

function grantItem(state: RoomRuntimeState, itemId: string): boolean {
  if (state.inventory.includes(itemId)) return true;
  const slot = state.inventory.findIndex((s) => s === null);
  if (slot >= 0) {
    state.inventory[slot] = itemId;
    return true;
  }
  // Hotbar full — drop filler so critical keychain items still land
  const critical = new Set([
    "brass_key",
    "forged_relic",
    "lit_lantern",
    "interior_key",
    "empty_lantern",
    "oil_flask",
    "mainspring",
    "key_bow",
    "key_bit",
    "mended_key",
    "sealed_parcel",
    "coal_bucket",
    "broken_key",
    "brass_handle",
  ]);
  const drop = state.inventory.findIndex((s) => s != null && !critical.has(s));
  const idx = drop >= 0 ? drop : 0;
  state.inventory[idx] = itemId;
  return true;
}

function hasItem(state: RoomRuntimeState, itemId: string) {
  return state.inventory.includes(itemId);
}

function markClueMission(state: RoomRuntimeState) {
  const clues = Object.values(state.puzzles).filter(
    (p) => p.kind === "inspect_clue" && p.id !== "red_herring"
  );
  if (!clues.length) return;
  const solved = clues.filter((p) => p.solved).length;
  const need = Math.min(3, clues.length);
  if (solved >= need) {
    const m = state.missions.find((x) => x.id === "m_clue");
    if (m) m.done = true;
  }
}

function markMission(state: RoomRuntimeState, puzzleId: string) {
  const map: Record<string, string> = {
    clue_ledger: "m_clue",
    clock_set: "m_clock",
    gas_valve: "m_valves",
    color_mix: "m_mix",
    book_order: "m_books",
    safe_combo: "m_safe",
    relic_forge: "m_relic",
    lantern_uv: "m_lantern",
    balance: "m_bal",
    astrolabe: "m_astro",
    cipher: "m_cipher",
    music: "m_music",
    candles: "m_candles",
    gears: "m_gears",
    portrait_dial: "m_dial",
    interior_lock: "m_int",
    dual_plates: "m_coop",
    dual_levers: "m_coop",
    periscope_coop: "m_coop",
    deliver_parcel: "m_deliver",
    hearth_feed: "m_hearth",
    mend_key: "m_mend",
    pickup_parcel: "m_deliver",
    pickup_coal: "m_hearth",
    pickup_broken_key: "m_mend",
    pickup_brass_handle: "m_mend",
    pickup_cache: "m_cache",
    push_crate: "m_push",
    emote_rite: "m_emote",
    sliding_portrait: "m_slide",
    pipe_flow: "m_pipe",
    cryptex: "m_cryptex",
    deduction_lock: "m_deduce",
    organ_chime: "m_organ",
    gear_train: "m_gears2",
    potion_balance: "m_potion",
    switchboard: "m_switch",
    exit: "m_exit",
  };

  if (puzzleId.startsWith("clue_") || puzzleId === "clue_ledger") {
    markClueMission(state);
    if (puzzleId === "clue_ledger") {
      const m = state.missions.find((x) => x.id === "m_clue");
      // Ledger alone still counts toward the three, but don't auto-complete unless enough
      if (m && Object.values(state.puzzles).filter((p) => p.kind === "inspect_clue" && p.solved && p.id !== "red_herring").length >= 3) {
        m.done = true;
      }
    }
    return;
  }

  const mid = map[puzzleId];
  if (mid) {
    const m = state.missions.find((x) => x.id === mid);
    if (m) m.done = true;
  }
}

function solvePuzzle(state: RoomRuntimeState, puzzle: PuzzleState) {
  if (puzzle.solved) return { ok: true, message: "Already solved." };
  puzzle.solved = true;
  markMission(state, puzzle.id);
  if (puzzle.grantsItemId) grantItem(state, puzzle.grantsItemId);
  if (puzzle.kind === "exit_door") state.escaped = true;
  // Unlock zone doors so footpaths open into the far chamber
  if (puzzle.kind === "interior_lock") {
    for (const p of state.layout.props) {
      if (p.puzzleId === puzzle.id || (p.kind === "interior_door" && p.puzzleId === puzzle.id)) {
        p.blocked = false;
      }
    }
  }
  if (puzzle.id === "ward_register") {
    return { ok: true, message: "A hidden drawer slides out. Nell’s register records a nightly delivery of lamp oil, paid for by the missing porter." };
  }
  if (puzzle.id === "ward_receipts") {
    return { ok: true, message: "A letter lies under the velvet. ‘I spent my wages keeping the infirmary lamps alight. Forgive me, Nell.’" };
  }
  return { ok: true, message: "Solved!" };
}

export type PuzzleResult = { ok: boolean; message: string; state: RoomRuntimeState };

export function applyPuzzleInput(
  state: RoomRuntimeState,
  puzzleId: string,
  input: Record<string, unknown>,
  opts?: { playerCount?: number; playerId?: string; propId?: string }
): PuzzleResult {
  const puzzle = state.puzzles[puzzleId];
  if (!puzzle) return { ok: false, message: "Unknown puzzle.", state };
  if (puzzle.solved) return { ok: true, message: "Already solved.", state };

  const minP = puzzle.minPlayers ?? (puzzle.coopOnly ? 2 : 1);
  if (minP >= 2 && (opts?.playerCount ?? 1) < 2) {
    return {
      ok: false,
      message: "This mechanism needs two souls. It was not placed in Solo Escape.",
      state,
    };
  }

  // Soft gate: warn if prerequisites unfinished (still allow inspect/pickup/crate shove)
  if (
    puzzle.dependsOn?.length &&
    puzzle.kind !== "inspect_clue" &&
    puzzle.kind !== "world_pickup" &&
    puzzle.kind !== "push_crate" &&
    puzzle.dependsOn.some((id) => !state.puzzles[id]?.solved)
  ) {
    return {
      ok: false,
      message: "Something earlier in the chamber still holds the answer.",
      state,
    };
  }

  if (puzzle.kind === "inspect_clue") {
    puzzle.progress = { ...puzzle.progress, revealed: true };
    return { ...solvePuzzle(state, puzzle), state };
  }

  if (puzzle.kind === "world_pickup") {
    const itemId = String(puzzle.solution.itemId ?? puzzle.grantsItemId ?? "");
    const bulky = Boolean(puzzle.solution.bulky);
    if (!itemId) return { ok: false, message: "Nothing to take.", state };
    if (opts?.propId) {
      const prop = state.layout.props.find((p) => p.id === opts.propId);
      if (prop?.taken) return { ok: true, message: "Already taken.", state };
      if (prop) prop.taken = true;
    }
    grantItem(state, itemId);
    if (bulky && opts?.playerId && state.players[opts.playerId]) {
      state.players[opts.playerId]!.heldItemId = itemId;
    }
    puzzle.grantsItemId = undefined;
    return {
      ...solvePuzzle(state, puzzle),
      message: bulky ? "Heaved up — carry it where it belongs." : "Taken.",
      state,
    };
  }

  if (puzzle.kind === "deliver_item") {
    const need = String(puzzle.requiresItemId ?? puzzle.solution.itemId ?? "");
    if (!need || !hasItem(state, need)) {
      return {
        ok: false,
        message: need ? `Place the ${need.replace(/_/g, " ")} here.` : "Nothing to deliver.",
        state,
      };
    }
    state.inventory = state.inventory.map((s) => (s === need ? null : s)) as InventorySlot[];
    for (const pl of Object.values(state.players)) {
      if (pl.heldItemId === need) pl.heldItemId = null;
    }
    return {
      ...solvePuzzle(state, puzzle),
      message: "Set in place. The mechanism settles.",
      state,
    };
  }

  if (puzzle.kind === "push_crate") {
    return applyPushCrate(state, puzzle, input, opts);
  }

  if (puzzle.kind === "emote_rite") {
    return applyEmoteRite(state, puzzle, input, opts);
  }

  if (puzzle.kind === "combo_safe") {
    const digits = (input.digits as number[]) ?? (puzzle.progress.digits as number[]);
    puzzle.progress = { ...puzzle.progress, digits };
    const want = puzzle.solution.digits as number[];
    if (digits.length === want.length && digits.every((d, i) => d === want[i])) {
      return { ...solvePuzzle(state, puzzle), state };
    }
    return { ok: false, message: "The tumblers refuse.", state };
  }

  if (puzzle.kind === "clock_hands") {
    const hour = Number(input.hour ?? puzzle.progress.hour);
    const minute = Number(input.minute ?? puzzle.progress.minute);
    puzzle.progress = { ...puzzle.progress, hour, minute };
    if (hour === puzzle.solution.hour && minute === puzzle.solution.minute) {
      return { ...solvePuzzle(state, puzzle), state };
    }
    return { ok: false, message: "The chimes disagree.", state };
  }

  if (puzzle.kind === "book_order") {
    const order = (input.order as string[]) ?? (puzzle.progress.order as string[]);
    puzzle.progress = { ...puzzle.progress, order };
    const want = puzzle.solution.order as string[];
    if (order.length === want.length && order.every((b, i) => b === want[i])) {
      return { ...solvePuzzle(state, puzzle), state };
    }
    return { ok: false, message: "The shelves groan — wrong order.", state };
  }

  if (puzzle.kind === "gas_valve") {
    const valves = (input.valves as number[]) ?? (puzzle.progress.valves as number[]);
    puzzle.progress = { ...puzzle.progress, valves };
    const want = puzzle.solution.valves as number[];
    if (valves.length === want.length && valves.every((v, i) => v === want[i])) {
      return { ...solvePuzzle(state, puzzle), state };
    }
    return { ok: false, message: "Pressure hisses — unbalanced.", state };
  }

  if (puzzle.kind === "item_combine") {
    const a = String(puzzle.solution.a);
    const b = String(puzzle.solution.b);
    const result = String(puzzle.solution.result);
    if (!hasItem(state, a) || !hasItem(state, b)) {
      const pretty = (id: string) => id.replace(/_/g, " ");
      const missing = [a, b].filter((id) => !hasItem(state, id)).map(pretty);
      return {
        ok: false,
        message:
          missing.length === 2
            ? `Bring the ${pretty(a)} and ${pretty(b)} to this bench.`
            : `Still need the ${missing[0]} — then use this bench to mend them.`,
        state,
      };
    }
    // consume a & b
    state.inventory = state.inventory.map((s) => (s === a || s === b ? null : s)) as InventorySlot[];
    grantItem(state, result);
    puzzle.grantsItemId = undefined;
    return { ...solvePuzzle(state, puzzle), state };
  }

  if (puzzle.kind === "balance_scale") {
    const weights = (input.weights as number[]) ?? [];
    puzzle.progress = { ...puzzle.progress, weights };
    const sum = weights.reduce((n, w) => n + w, 0);
    if (sum === Number(puzzle.solution.target)) {
      return { ...solvePuzzle(state, puzzle), state };
    }
    return { ok: false, message: `Scale reads ${sum}. Target ${puzzle.solution.target}.`, state };
  }

  if (puzzle.kind === "astrolabe") {
    const planet = String(input.planet ?? puzzle.progress.planet);
    const degree = Number(input.degree ?? puzzle.progress.degree);
    puzzle.progress = { planet, degree };
    if (planet === puzzle.solution.planet && degree === puzzle.solution.degree) {
      return { ...solvePuzzle(state, puzzle), state };
    }
    return { ok: false, message: "The heavens disagree.", state };
  }

  if (puzzle.kind === "cipher_wheel") {
    const guess = String(input.guess ?? puzzle.progress.guess ?? "")
      .toUpperCase()
      .trim();
    puzzle.progress = { ...puzzle.progress, guess };
    if (guess === String(puzzle.solution.word).toUpperCase()) {
      return { ...solvePuzzle(state, puzzle), state };
    }
    return { ok: false, message: "Cipher rejects the word.", state };
  }

  if (puzzle.kind === "music_sequence") {
    const notes = (input.notes as string[]) ?? (puzzle.progress.notes as string[]) ?? [];
    puzzle.progress = { ...puzzle.progress, notes };
    const want = puzzle.solution.notes as string[];
    if (notes.length === want.length && notes.every((n, i) => n === want[i])) {
      return { ...solvePuzzle(state, puzzle), state };
    }
    return { ok: false, message: `Sequence so far: ${notes.join("-") || "—"}`, state };
  }

  if (puzzle.kind === "candle_sequence") {
    const lit = (input.lit as number[]) ?? (puzzle.progress.lit as number[]) ?? [];
    puzzle.progress = { ...puzzle.progress, lit };
    const want = puzzle.solution.order as number[];
    if (lit.length === want.length && lit.every((n, i) => n === want[i])) {
      return { ...solvePuzzle(state, puzzle), state };
    }
    return { ok: false, message: `Lit so far: ${lit.map((i) => i + 1).join("→") || "—"}`, state };
  }

  if (puzzle.kind === "gear_network") {
    const path = (input.path as number[]) ?? (puzzle.progress.path as number[]) ?? [];
    puzzle.progress = { ...puzzle.progress, path };
    const want = puzzle.solution.path as number[];
    if (path.length === want.length && path.every((n, i) => n === want[i])) {
      return { ...solvePuzzle(state, puzzle), state };
    }
    return { ok: false, message: "Gears grind — wrong routing.", state };
  }

  if (puzzle.kind === "portrait_dial") {
    const facing = Number(input.facing ?? puzzle.progress.facing ?? 0);
    puzzle.progress = { ...puzzle.progress, facing };
    if (facing === Number(puzzle.solution.facing)) {
      return { ...solvePuzzle(state, puzzle), state };
    }
    return { ok: false, message: "The painted eyes stare elsewhere.", state };
  }

  if (puzzle.kind === "color_mix") {
    const colors = (input.colors as string[]) ?? (puzzle.progress.colors as string[]) ?? [];
    puzzle.progress = { ...puzzle.progress, colors };
    const want = puzzle.solution.colors as string[];
    if (colors.length === want.length && colors.every((c, i) => c === want[i])) {
      return { ...solvePuzzle(state, puzzle), state };
    }
    return { ok: false, message: "The alembic froths the wrong hue.", state };
  }

  if (puzzle.kind === "interior_lock") {
    const req = puzzle.requiresItemId;
    if (req && !hasItem(state, req)) {
      return { ok: false, message: "The study door wants a Study Key.", state };
    }
    return { ...solvePuzzle(state, puzzle), state };
  }

  if (puzzle.kind === "dual_plates" || puzzle.kind === "dual_levers") {
    const key = puzzle.kind === "dual_plates" ? "pressed" : "pulled";
    const set = new Set((puzzle.progress[key] as string[]) ?? []);
    if (opts?.propId) set.add(opts.propId);
    if (opts?.playerId) set.add(opts.playerId);
    puzzle.progress = { ...puzzle.progress, [key]: [...set] };
    const need = Number(puzzle.solution.need ?? 2);
    if (set.size >= need) return { ...solvePuzzle(state, puzzle), state };
    return {
      ok: false,
      message: `Awaiting partner (${set.size}/${need}).`,
      state,
    };
  }

  if (puzzle.kind === "periscope_coop") {
    if (input.holding) puzzle.progress = { ...puzzle.progress, holding: true };
    const code = String(input.code ?? puzzle.progress.code ?? "");
    puzzle.progress = { ...puzzle.progress, code };
    if (puzzle.progress.holding && code === String(puzzle.solution.code)) {
      return { ...solvePuzzle(state, puzzle), state };
    }
    return {
      ok: false,
      message: puzzle.progress.holding
        ? "Periscope held — partner must enter the cipher."
        : "Someone must hold the periscope.",
      state,
    };
  }

  const tactile = new Set([
    "sliding_portrait",
    "pipe_flow",
    "cryptex",
    "deduction_lock",
    "organ_chime",
    "gear_train",
    "potion_balance",
    "switchboard",
  ]);
  if (tactile.has(puzzle.kind)) {
    if (puzzle.requiresItemId && !hasItem(state, puzzle.requiresItemId)) {
      return {
        ok: false,
        message: `Missing ${puzzle.requiresItemId.replace(/_/g, " ")}.`,
        state,
      };
    }
    if (input.solved) {
      if (puzzle.requiresItemId === "gear_cog") {
        state.inventory = state.inventory.map((s) => (s === "gear_cog" ? null : s)) as InventorySlot[];
      }
      return { ...solvePuzzle(state, puzzle), message: "The mechanism yields.", state };
    }
    return { ok: false, message: "Keep working the mechanism.", state };
  }

  if (puzzle.kind === "exit_door") {
    const req = puzzle.requiresItemId;
    if (req && !hasItem(state, req)) {
      return { ok: false, message: `The iron door demands: ${req}.`, state };
    }
    const clueMission = state.missions.find((m) => m.id === "m_clue");
    if (clueMission && !clueMission.done) {
      return {
        ok: false,
        message: "Investigate more hidden clues about the chamber first.",
        state,
      };
    }
    const required = Object.values(state.puzzles).filter((p) => {
      if (p.kind === "exit_door") return false;
      if (p.kind === "inspect_clue") return false;
      if ((p.minPlayers ?? 1) >= 2) return false;
      if (p.id === "red_herring" || p.id === "ward_receipts" || p.id === "ward_register") return false;
      return true;
    });
    const blocking = required.filter((p) => !p.solved);
    if (blocking.length) {
      return {
        ok: false,
        message: `Mysteries remain: ${blocking
          .slice(0, 3)
          .map((p) => p.label)
          .join(", ")}${blocking.length > 3 ? "…" : ""}`,
        state,
      };
    }
    return { ...solvePuzzle(state, puzzle), state };
  }

  return { ok: false, message: "Nothing happens.", state };
}

const CARDINAL: Record<string, { dx: number; dz: number }> = {
  n: { dx: 0, dz: -1 },
  north: { dx: 0, dz: -1 },
  s: { dx: 0, dz: 1 },
  south: { dx: 0, dz: 1 },
  e: { dx: 1, dz: 0 },
  east: { dx: 1, dz: 0 },
  w: { dx: -1, dz: 0 },
  west: { dx: -1, dz: 0 },
};

function tileBlocked(
  state: RoomRuntimeState,
  x: number,
  z: number,
  ignorePropId?: string
): boolean {
  const { width, depth, walkMask, props } = state.layout;
  if (x < 0 || z < 0 || x >= width || z >= depth) return true;
  if (walkMask && !walkMask[z]?.[x]) return true;
  for (const p of props) {
    if (p.id === ignorePropId) continue;
    if (p.taken) continue;
    if (p.blocked === false || p.clutter) continue;
    if (p.kind === "rug" || p.kind === "pressure_plate" || p.kind === "sconce") continue;
    if (
      x >= p.x &&
      z >= p.z &&
      x < p.x + p.footprint.w &&
      z < p.z + p.footprint.d
    ) {
      return true;
    }
  }
  return false;
}

function faceFromDelta(dx: number, dz: number): Facing {
  if (dx === 1) return 1;
  if (dx === -1) return 3;
  if (dz === 1) return 0;
  return 2;
}

function applyPushCrate(
  state: RoomRuntimeState,
  puzzle: PuzzleState,
  input: Record<string, unknown>,
  opts?: { playerCount?: number; playerId?: string; propId?: string }
): PuzzleResult {
  const propId = String(puzzle.solution.propId ?? opts?.propId ?? "push_crate_prop");
  const prop = state.layout.props.find((p) => p.id === propId || p.puzzleId === puzzle.id);
  if (!prop) return { ok: false, message: "The crate is missing.", state };

  const dirRaw = String(input.dir ?? "").toLowerCase();
  const step = CARDINAL[dirRaw];
  if (!step) {
    return {
      ok: false,
      message: "Slide the crate with ↑ ↓ ← → (push, pull, or strafe).",
      state,
    };
  }

  const pl = opts?.playerId ? state.players[opts.playerId] : undefined;
  if (!pl) {
    return { ok: false, message: "Stand beside the crate to grip it.", state };
  }

  const px = Math.round(pl.x);
  const pz = Math.round(pl.z);
  const cx = prop.x;
  const cz = prop.z;
  const adj =
    (Math.abs(px - cx) === 1 && pz === cz) || (Math.abs(pz - cz) === 1 && px === cx);
  if (!adj) {
    return { ok: false, message: "Stand beside the crate, then slide it.", state };
  }

  const awayX = Math.sign(cx - px);
  const awayZ = Math.sign(cz - pz);
  const nx = cx + step.dx;
  const nz = cz + step.dz;

  // PUSH — crate moves away from player; player steps into vacated tile
  const isPush = step.dx === awayX && step.dz === awayZ;
  // PULL — crate moves onto player's tile; player steps back
  const isPull = step.dx === -awayX && step.dz === -awayZ;
  // STRAFE — both shift the same way, grip maintained
  const isStrafe = !isPush && !isPull;

  if (tileBlocked(state, nx, nz, prop.id)) {
    return { ok: false, message: "Blocked — try another direction.", state };
  }

  if (isPull || isStrafe) {
    const npx = px + step.dx;
    const npz = pz + step.dz;
    if (tileBlocked(state, npx, npz, prop.id)) {
      return {
        ok: false,
        message: isPull ? "No room to pull back." : "No room to sidestep.",
        state,
      };
    }
    pl.x = npx;
    pl.z = npz;
  } else {
    // push: occupy the tile the crate left
    pl.x = cx;
    pl.z = cz;
  }

  prop.x = nx;
  prop.z = nz;
  prop.pushable = true;
  puzzle.progress = { ...puzzle.progress, x: nx, z: nz };

  // Always face the crate while gripping
  const faceDx = Math.sign(prop.x - pl.x);
  const faceDz = Math.sign(prop.z - pl.z);
  pl.facing = faceFromDelta(faceDx || awayX, faceDz || awayZ);
  pl.yaw = (pl.facing * Math.PI) / 2;
  pl.moving = false;

  const tx = Number(puzzle.solution.targetX);
  const tz = Number(puzzle.solution.targetZ);
  if (Number.isFinite(tx) && Number.isFinite(tz) && prop.x === tx && prop.z === tz) {
    return {
      ...solvePuzzle(state, puzzle),
      message: "The crate settles on the brass plate — a latch clicks.",
      state,
    };
  }
  const verb = isPush ? "Pushed" : isPull ? "Pulled" : "Slid";
  return {
    ok: true,
    message: `${verb}…`,
    state,
  };
}

/** Cardinal direction from player tile into the crate (push direction). */
export function pushDirFromPlayer(
  player: { x: number; z: number },
  crate: { x: number; z: number }
): "n" | "s" | "e" | "w" | null {
  const px = Math.round(player.x);
  const pz = Math.round(player.z);
  const dx = crate.x - px;
  const dz = crate.z - pz;
  const adj =
    (Math.abs(dx) === 1 && dz === 0) || (Math.abs(dz) === 1 && dx === 0);
  if (!adj) return null;
  if (dx === 1) return "e";
  if (dx === -1) return "w";
  if (dz === 1) return "s";
  if (dz === -1) return "n";
  return null;
}

export type CrateSlideDir = "n" | "s" | "e" | "w";

function applyEmoteRite(
  state: RoomRuntimeState,
  puzzle: PuzzleState,
  input: Record<string, unknown>,
  opts?: { playerCount?: number; playerId?: string; propId?: string }
): PuzzleResult {
  const want = String(puzzle.solution.emote ?? "").toLowerCase();
  const got = String(input.emote ?? "").toLowerCase();
  if (!want || !got) {
    return {
      ok: false,
      message: puzzle.clueText || "Perform the required gesture beside the bust.",
      state,
    };
  }
  const aliases: Record<string, string[]> = {
    point: ["point", "nod", "yes"],
    nod: ["point", "nod", "yes"],
    yes: ["point", "nod", "yes"],
    dance: ["dance", "cheer"],
    cheer: ["dance", "cheer"],
    wave: ["wave"],
    talk: ["talk", "gesture"],
    think: ["think", "ponder"],
    kneel: ["kneel"],
    no: ["no", "shake"],
  };
  const matched =
    got === want ||
    (aliases[want] ?? [want]).includes(got) ||
    (aliases[got] ?? []).includes(want);
  if (!matched) {
    return {
      ok: false,
      message: `Wrong gesture — the bust wants: ${want}.`,
      state,
    };
  }

  const propId = String(puzzle.solution.propId ?? "emote_bust");
  const prop =
    state.layout.props.find((p) => p.id === propId || p.puzzleId === puzzle.id) ??
    (opts?.propId ? state.layout.props.find((p) => p.id === opts.propId) : undefined);

  if (opts?.playerId && prop) {
    const pl = state.players[opts.playerId];
    if (pl) {
      const dist =
        Math.abs(Math.round(pl.x) - prop.x) + Math.abs(Math.round(pl.z) - prop.z);
      if (dist > 2) {
        return {
          ok: false,
          message: "Too far — stand beside the bust to perform the rite.",
          state,
        };
      }
    }
  }

  return {
    ...solvePuzzle(state, puzzle),
    message: "The bust's eyes seem to approve.",
    state,
  };
}

/** Try to complete any unsolved emote_rite when a player performs an emote. */
export function tryEmoteRites(
  state: RoomRuntimeState,
  emote: string,
  playerId: string
): PuzzleResult | null {
  for (const puzzle of Object.values(state.puzzles)) {
    if (puzzle.kind !== "emote_rite" || puzzle.solved) continue;
    const result = applyPuzzleInput(state, puzzle.id, { emote }, { playerId });
    if (result.ok && result.state.puzzles[puzzle.id]?.solved) return result;
  }
  return null;
}

export function emptyInventory(): InventorySlot[] {
  return [null, null, null, null, null];
}

export function roomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let s = "";
  for (let i = 0; i < 4; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
  return s;
}

export type { GenerateOpts };
