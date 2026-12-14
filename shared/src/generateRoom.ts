import { settleRoom, dressWalls, settlePushables } from "./settleRoom";
import { furnishParlour } from "./parlour";
import { mulberry32, pickSeed } from "./mulberry32";
import { carveFloorplan, carveTestKitchenFloorplan } from "./floorplan";
import {
  isCenterZone,
  isWallFlushKind,
  placeWallFlush,
  tileInFront,
  type WallSlot,
} from "./interiorArchitect";
import {
  createOccupancy,
  enforceOpenFootpaths,
  placeNear,
  relocateProp,
  reserveFootpath,
  standTileInFront,
  tryPlace,
  unburyWorldPickups,
  verifyReachable,
  type Occupancy,
} from "./occupancy";
import { repairSoftLocks } from "./softLock";
import { makeSeedKey } from "./seedKey";
import { buildPuzzleGraph, propNeedsForModules } from "./puzzleGraph";
import { pickPropUrl, PROP_URLS_BY_ROLE } from "./propCatalog.generated";
import {
  ambientPalette,
  defaultSurfaceForTheme,
  isExteriorTheme,
  moodForTheme,
  outdoorPropRemap,
  THEME_NAMES,
  THEME_PACKS,
} from "./themeProfiles";
import type {
  Facing,
  GenerateOpts,
  PropDef,
  PropKind,
  RoomLayout,
  RoomTheme,
} from "./types";

function shuffleInPlace<T>(a: T[], rand: () => number) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

function place(occ: Occupancy, p: PropDef, wantClearance = !!p.interactive && !p.clutter): boolean {
  if (wantClearance && tryPlace(occ, p, { clearance: true })) return true;
  return tryPlace(occ, p, { clearance: false });
}

function placeDecor(
  occ: Occupancy,
  base: Omit<PropDef, "x" | "z"> & Partial<Pick<PropDef, "x" | "z">>,
  preferred: { x: number; z: number },
  wantClearance = false
): PropDef | null {
  if (wantClearance) {
    const withClear = placeNear(occ, base, preferred, { clearance: true });
    if (withClear) return withClear;
  }
  return placeNear(occ, base, preferred, { clearance: false });
}

function makeId(kind: string, n: number) {
  return `${kind}_${n}`;
}

type Spec = {
  kind: PropKind;
  label: string;
  footprint: { w: number; d: number };
  interactive?: boolean;
  puzzleId?: string;
  assetRole?: string;
  blocked?: boolean;
  clutter?: boolean;
  wall?: boolean;
};

export function generateRoom(themeOrOpts?: RoomTheme | GenerateOpts, seedArg?: number): RoomLayout {
  const opts: GenerateOpts =
    typeof themeOrOpts === "object" && themeOrOpts !== null
      ? themeOrOpts
      : { theme: themeOrOpts as RoomTheme | undefined, seed: seedArg };

  const seed = pickSeed(opts.seed);
  const rand = mulberry32(seed);
  const themes: RoomTheme[] = [
    "counting_house",
    "apothecary",
    "library_vault",
    "haunted_graveyard",
    "misty_forest",
    "dungeon_crypt",
    "saffron_bazaar",
  ];
  const testKitchen = !!opts.testKitchen;
  const theme = opts.theme ?? themes[Math.floor(rand() * themes.length)]!;
  const exterior = !testKitchen && isExteriorTheme(theme);
  const propPacks = THEME_PACKS[theme];
  // Test kitchen uses mastermind footprint so every prop can fit
  const difficulty = testKitchen ? "mastermind" : opts.difficulty ?? "apprentice";
  // Versus races are solo-safe chambers (no co-op-only mechanisms)
  const coopMode = !!opts.coopMode && !opts.versusMode;
  let mood = moodForTheme(theme, rand);
  if (testKitchen) {
    mood = {
      ...mood,
      lighting: "gaslight_warm",
      ambient: "#fff6e8",
      accent: "#ffb347",
      floorA: "#8a5a38",
      floorB: "#3a2820",
      wallpaperColor: "#5a3038",
      exterior: false,
    };
  }
  const plan = testKitchen
    ? carveTestKitchenFloorplan()
    : carveFloorplan(difficulty, rand, {
        outdoor: exterior,
        surface: defaultSurfaceForTheme(theme),
        river: theme === "misty_forest" && rand() < 0.7,
      });
  const { width, depth, mask, shape, wallSlots, openTiles, exitCandidates, partition, surfaces } =
    plan;

  const name = testKitchen
    ? "QA Test Kitchen — All Puzzles (Bright)"
    : THEME_NAMES[theme][Math.floor(rand() * THEME_NAMES[theme].length)]! +
      (difficulty === "mastermind" ? " — Mastermind Wing" : "");

  // Larger maps get more puzzle modules
  const mapArea = width * depth;
  const graph = buildPuzzleGraph(difficulty, coopMode, rand, {
    testKitchen,
    mapArea,
    outdoor: exterior,
  });
  const needs = propNeedsForModules(graph.modules);
  const occ = createOccupancy(width, depth, mask);

  let idn = 0;
  const nextId = (k: string) => makeId(k, idn++);
  const wallQueue: WallSlot[] = shuffleInPlace([...wallSlots], rand);
  const usedWall = new Set<string>();

  const wallPlace = (spec: Spec): PropDef | null =>
    placeWallFlush(
      occ,
      wallQueue,
      usedWall,
      {
        id: nextId(spec.kind),
        kind: spec.kind,
        label: spec.label,
        footprint: spec.footprint,
        interactive: spec.interactive,
        puzzleId: spec.puzzleId,
        assetRole: spec.assetRole,
        blocked: spec.blocked,
        clutter: spec.clutter,
      },
      { clearance: !!spec.interactive && !spec.clutter }
    );

  // --- Exit door (wall-flush) ---
  const exitSpot = exitCandidates[Math.floor(rand() * Math.max(1, exitCandidates.length))] ?? {
    x: Math.max(0, width - 3),
    z: Math.max(0, depth - 2),
    rotY: 0 as Facing,
  };
  {
    const door = wallPlace({
      kind: "door",
      label: "Heavy Iron-Bound Exit",
      footprint: { w: 2, d: 1 },
      interactive: true,
      puzzleId: "exit",
      assetRole: "door",
      wall: true,
    });
    if (door) door.id = "door1";
    else {
      place(occ, {
        id: "door1",
        kind: "door",
        label: "Heavy Iron-Bound Exit",
        x: Math.min(exitSpot.x, Math.max(0, width - 2)),
        z: Math.min(exitSpot.z, Math.max(0, depth - 1)),
        rotY: exitSpot.rotY,
        footprint: { w: 2, d: 1 },
        interactive: true,
        puzzleId: "exit",
        assetRole: "door",
        blocked: false, // door mesh is wall-flush; stand tile must stay walkable
      });
    }
    const exitDoor = occ.props.find((p) => p.id === "door1");
    if (exitDoor) {
      exitDoor.blocked = false;
      reserveFootpath(occ, [
        standTileInFront(exitDoor),
        { x: exitDoor.x, z: exitDoor.z },
      ]);
    }
  }

  // --- Zone interior door (partitioned suites / investigator+) ---
  const wantZoneDoor =
    !!partition && (difficulty !== "apprentice" || shape === "partitioned");
  if (wantZoneDoor && partition) {
    const { divx, archZ } = partition;
    const doorX = Math.max(0, Math.min(width - 1, divx));
    const doorZ = Math.max(0, Math.min(depth - 2, archZ));
    // Clear arch walk tiles so the door stand is always pathable once unlocked
    if (mask[doorZ]) mask[doorZ]![doorX] = true;
    if (mask[doorZ + 1]) mask[doorZ + 1]![doorX] = true;
    place(occ, {
      id: "int_door1",
      kind: "interior_door",
      label: "Locked Study Door",
      x: doorX,
      z: doorZ,
      rotY: 1,
      footprint: { w: 1, d: 2 },
      interactive: true,
      puzzleId: "interior_study",
      assetRole: "door",
      blocked: true, // blocks footpath until unlocked
    });
    reserveFootpath(occ, [
      { x: Math.max(0, doorX - 1), z: doorZ },
      { x: Math.min(width - 1, doorX + 1), z: doorZ },
      { x: Math.max(0, doorX - 1), z: doorZ + 1 },
      { x: Math.min(width - 1, doorX + 1), z: doorZ + 1 },
    ]);
    // Inject interior lock into the graph if generation didn't already
    if (!graph.puzzles.some((p) => p.id === "interior_study")) {
      const earlyGrant =
        graph.puzzles.find((p) => p.id === "clue_ledger")?.id ??
        graph.puzzles.find((p) => p.minPlayers === 1 && p.kind !== "exit_door")?.id;
      graph.puzzles.push({
        id: "interior_study",
        kind: "interior_lock",
        label: "Study Door Lock",
        solved: false,
        minPlayers: 1,
        requiresItemId: "interior_key",
        dependsOn: earlyGrant ? [earlyGrant] : undefined,
        solution: {},
        progress: {},
      });
      graph.missions.push({ id: "m_int", label: "Unlock the study door", done: false });
      // Ensure some early puzzle grants the study key
      const grantor =
        graph.puzzles.find((p) => p.id === "clock_set" || p.id === "safe_combo" || p.id === "book_order") ||
        graph.puzzles.find((p) => p.kind !== "exit_door" && p.kind !== "interior_lock" && p.id !== "clue_ledger");
      if (grantor && !grantor.grantsItemId) grantor.grantsItemId = "interior_key";
      else if (grantor && grantor.grantsItemId !== "interior_key") {
        // Prefer dual-grant via clue mission: stash key on a mid puzzle that already grants
        const alt = graph.puzzles.find(
          (p) =>
            p !== grantor &&
            !p.grantsItemId &&
            p.kind !== "exit_door" &&
            p.kind !== "interior_lock" &&
            p.kind !== "world_pickup"
        );
        if (alt) alt.grantsItemId = "interior_key";
        else grantor.grantsItemId = "interior_key";
      }
    }
  }

  // ========== WALL ARCHITECTURE (flush only) ==========
  // Outdoor maps never get indoor hearths / parlour cabinets on the lawn
  const wallSpecs: Spec[] = [];
  if (needs.has("fireplace") && !exterior)
    wallSpecs.push({
      kind: "fireplace",
      label: "Brick & Carved-Oak Fireplace",
      footprint: { w: 2, d: 1 },
      wall: true,
      assetRole: "fireplace",
      interactive: true,
      puzzleId: graph.modules.includes("hearth") ? "hearth_feed" : "clue_frag_hearth",
    });
  if (needs.has("bookshelf") && !exterior) {
    wallSpecs.push({
      kind: "bookshelf",
      label: "Mahogany Bookshelf",
      footprint: { w: 2, d: 1 },
      interactive: true,
      puzzleId: graph.modules.includes("books") ? "book_order" : "clue_frag_book",
      wall: true,
      assetRole: "bookshelf",
    });
    wallSpecs.push({
      kind: "bookshelf",
      label: "Mahogany Bookcase",
      footprint: { w: 2, d: 1 },
      wall: true,
      assetRole: "bookshelf",
      interactive: true,
      puzzleId: "clue_frag_tome",
    });
  }
  if ((needs.has("cabinet") || theme === "apothecary") && !exterior)
    wallSpecs.push({
      kind: "cabinet",
      label: "Apothecary Cabinet",
      footprint: { w: 2, d: 1 },
      wall: true,
      assetRole: "cabinet",
      interactive: true,
      puzzleId: "clue_frag_vial",
    });
  // Outdoor hearth still needs a fire — iron brazier, not a parlour fireplace
  if (exterior && (needs.has("fireplace") || graph.modules.includes("hearth"))) {
    wallSpecs.push({
      kind: "lamp",
      label: "Iron Brazier",
      footprint: { w: 1, d: 1 },
      interactive: true,
      puzzleId: graph.modules.includes("hearth") ? "hearth_feed" : "clue_frag_hearth",
      assetRole: "lamp",
    });
  }
  if (needs.has("organ"))
    wallSpecs.push({
      kind: "organ",
      label: "Victorian Pipe Organ",
      footprint: { w: 2, d: 1 },
      interactive: true,
      puzzleId: graph.modules.includes("music") ? "music" : "clue_frag_sheet",
      wall: true,
      assetRole: "organ",
    });
  if (needs.has("portrait") || true)
    wallSpecs.push({
      kind: "portrait",
      label: "Gilded Oil Portrait",
      footprint: { w: 1, d: 1 },
      interactive: true,
      puzzleId: graph.modules.includes("portrait_dial") ? "portrait_dial" : "clue_frag_portrait",
      wall: true,
      assetRole: "portrait",
    });
  if (needs.has("clock"))
    wallSpecs.push({
      kind: "clock",
      label: "Ornate Grandfather Clock",
      footprint: { w: 1, d: 1 },
      interactive: true,
      puzzleId: "clock_set",
      wall: true,
      assetRole: "clock",
    });
  if (needs.has("safe"))
    wallSpecs.push({
      kind: "safe",
      label: "Iron Combination Safe",
      footprint: { w: 1, d: 1 },
      interactive: true,
      puzzleId: "safe_combo",
      wall: true,
      assetRole: "safe",
    });
  if (needs.has("candle_bank"))
    wallSpecs.push({
      kind: "candle_bank",
      label: "Wall Candlestick Bank",
      footprint: { w: 2, d: 1 },
      interactive: true,
      puzzleId: "candles",
      wall: true,
      assetRole: "lamp",
    });
  if (needs.has("compass_dial"))
    wallSpecs.push({
      kind: "compass_dial",
      label: "Wall Compass Dial",
      footprint: { w: 1, d: 1 },
      interactive: true,
      puzzleId: "portrait_dial",
      wall: true,
      assetRole: "compass_dial",
    });
  if (needs.has("gear_panel"))
    wallSpecs.push({
      kind: "gear_panel",
      label: "Brass Gear & Steam Panel",
      footprint: { w: 1, d: 1 },
      interactive: true,
      puzzleId: "gears",
      wall: true,
      assetRole: "gear_panel",
    });
  wallSpecs.push(
    {
      kind: "sconce",
      label: "Gaslamp Sconce",
      footprint: { w: 1, d: 1 },
      blocked: false,
      clutter: true,
      wall: true,
      assetRole: "lamp",
    },
    {
      kind: "sconce",
      label: "Gaslamp Sconce",
      footprint: { w: 1, d: 1 },
      blocked: false,
      clutter: true,
      wall: true,
      assetRole: "lamp",
    }
  );
  if (rand() < 0.65)
    wallSpecs.push({
      kind: "coat_rack",
      label: "Coat Rack with Top Hats",
      footprint: { w: 1, d: 1 },
      wall: true,
      assetRole: "coat_rack",
    });

  // Place statement wall pieces first (fireplace, books, organ, etc.)
  const priority = ["fireplace", "bookshelf", "organ", "cabinet", "clock", "safe", "candle_bank", "gear_panel", "portrait", "compass_dial"];
  wallSpecs.sort((a, b) => {
    const ai = priority.indexOf(a.kind);
    const bi = priority.indexOf(b.kind);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });

  let fireplace: PropDef | null = null;
  for (const spec of wallSpecs) {
    const p = wallPlace(spec);
    if (p?.kind === "fireplace") fireplace = p;
  }

  // ========== FIRESIDE LOUNGE (curated accents only — keep center open) ==========
  if (fireplace) {
    const front = tileInFront(fireplace, 1);
    const sideA = tileInFront(fireplace, 1);
    // Offset armchair to the side of the hearth, not deeper into the room
    const along =
      fireplace.rotY === 0 || fireplace.rotY === 2
        ? { x: front.x + 1, z: front.z }
        : { x: front.x, z: front.z + 1 };
    const along2 =
      fireplace.rotY === 0 || fireplace.rotY === 2
        ? { x: Math.max(0, front.x - 1), z: front.z }
        : { x: front.x, z: Math.max(0, front.z - 1) };

    placeDecor(
      occ,
      {
        id: nextId("rug"),
        kind: "rug",
        label: "Ornate Persian Hearth Rug",
        rotY: fireplace.rotY,
        footprint: { w: 2, d: 1 },
        blocked: false,
        clutter: true,
        assetRole: "rug",
      },
      { x: Math.max(0, front.x), z: Math.max(0, front.z) },
      false
    );
    const faceFire = ((fireplace.rotY + 2) % 4) as Facing;
    // 1–2 tufted crimson armchairs angled beside the fireplace
    placeDecor(
      occ,
      {
        id: nextId("chair"),
        kind: "chair",
        label: "Tufted Crimson Velvet Armchair",
        rotY: faceFire,
        footprint: { w: 1, d: 1 },
        assetRole: "chair",
        blocked: false,
        clutter: true,
      },
      along,
      false
    );
    if (rand() < 0.65) {
      placeDecor(
        occ,
        {
          id: nextId("chair"),
          kind: "chair",
          label: "Tufted Crimson Velvet Armchair",
          rotY: faceFire,
          footprint: { w: 1, d: 1 },
          assetRole: "chair",
          blocked: false,
          clutter: true,
        },
        along2,
        false
      );
    }
    placeDecor(
      occ,
      {
        id: nextId("globe"),
        kind: "globe",
        label: "Side Table with Globe & Books",
        rotY: faceFire,
        footprint: { w: 1, d: 1 },
        assetRole: "globe",
        blocked: false,
        clutter: true,
      },
      sideA.x === along.x && sideA.z === along.z ? along2 : along,
      false
    );
  }

  // Study desk — perimeter only, never mid-floor dining set
  {
    const deskPlaced = wallPlace({
      kind: "desk",
      label: needs.has("desk") ? "Brass-and-Oak Study Desk" : "Mahogany Writing Desk",
      footprint: { w: 2, d: 1 },
      interactive: true,
      puzzleId: "clue_ledger",
      assetRole: "desk",
      wall: true,
    });
    if (!deskPlaced) {
      const edgeSpot =
        openTiles.find((t) => !isCenterZone(t.x, t.z, width, depth)) ??
        { x: 1, z: 1 };
      placeDecor(
        occ,
        {
          id: nextId("desk"),
          kind: "desk",
          label: "Brass-and-Oak Study Desk",
          rotY: 0,
          footprint: { w: 2, d: 1 },
          interactive: true,
          puzzleId: "clue_ledger",
          assetRole: "desk",
        },
        edgeSpot,
        true
      );
    }
  }

  // ========== APOTHECARY / WORKSHOP CORNER ==========
  if (theme === "apothecary" || needs.has("alembic") || needs.has("valve_bank") || needs.has("scales") || needs.has("workbench")) {
    const cornerSlots = wallQueue.filter((s) => s.x <= 2 || s.z <= 2 || s.x >= width - 3 || s.z >= depth - 3);
    const workshopAnchor = cornerSlots[0] ?? wallQueue[0] ?? { x: 1, z: 1, rotY: 0 as Facing };
    if (needs.has("workbench") || theme === "apothecary") {
      placeDecor(
        occ,
        {
          id: nextId("workbench"),
          kind: "workbench",
          label: "Distillation Workbench",
          rotY: workshopAnchor.rotY,
          footprint: { w: 2, d: 1 },
          interactive: graph.modules.includes("relic"),
          puzzleId: graph.modules.includes("relic") ? "relic_forge" : "clue_frag_bench",
          assetRole: "desk",
        },
        tileInFront(
          { ...workshopAnchor, footprint: { w: 1, d: 1 }, id: "", kind: "desk", label: "" } as PropDef,
          1
        ),
        true
      );
    }
    if (needs.has("valve_bank"))
      placeDecor(
        occ,
        {
          id: nextId("alembic"),
          kind: "alembic",
          label: "Steam Valve Cluster",
          rotY: workshopAnchor.rotY,
          footprint: { w: 1, d: 1 },
          interactive: true,
          puzzleId: "gas_valve",
          assetRole: "alembic",
        },
        { x: workshopAnchor.x + 1, z: workshopAnchor.z + 1 },
        true
      );
    if (needs.has("alembic"))
      placeDecor(
        occ,
        {
          id: nextId("alembic"),
          kind: "alembic",
          label: "Glowing Alembic Stand",
          rotY: workshopAnchor.rotY,
          footprint: { w: 1, d: 1 },
          interactive: true,
          puzzleId: "color_mix",
          assetRole: "alembic",
        },
        { x: workshopAnchor.x + 2, z: workshopAnchor.z + 1 },
        true
      );
    if (needs.has("scales"))
      placeDecor(
        occ,
        {
          id: nextId("scales"),
          kind: "scales",
          label: "Brass Balance Scale",
          rotY: 0,
          footprint: { w: 1, d: 1 },
          interactive: true,
          puzzleId: "balance",
          assetRole: "scales",
        },
        { x: workshopAnchor.x + 1, z: workshopAnchor.z + 2 },
        true
      );
  }

  // ========== REMAINING FREESTANDING — perimeter ring only (clean center) ==========
  const perimeterTiles = openTiles.filter((t) => !isCenterZone(t.x, t.z, width, depth));
  const openQ = shuffleInPlace(
    [...(perimeterTiles.length ? perimeterTiles : openTiles)],
    rand
  );
  const takeOpen = () => openQ.pop();

  const freestanding: Spec[] = [];
  if (needs.has("astrolabe"))
    freestanding.push({
      kind: "astrolabe",
      label: "Celestial Astrolabe",
      footprint: { w: 1, d: 1 },
      interactive: true,
      puzzleId: "astrolabe",
      assetRole: "astrolabe",
    });
  if (needs.has("cipher_wheel"))
    freestanding.push({
      kind: "cipher_wheel",
      label: "Victorian Cipher Wheel",
      footprint: { w: 1, d: 1 },
      interactive: true,
      puzzleId: "cipher",
      assetRole: "cipher_wheel",
    });
  if (needs.has("music_box") && !occ.props.some((p) => p.puzzleId === "music"))
    freestanding.push({
      kind: "gramophone",
      label: "Gramophone & Sheet Stand",
      footprint: { w: 1, d: 1 },
      interactive: true,
      puzzleId: graph.modules.includes("music") ? "music" : "clue_frag_sheet",
      assetRole: "gramophone",
    });
  {
    const chestPuzzle = graph.modules.includes("lantern")
      ? "lantern_uv"
      : "clue_frag_chest";
    // Iron-bound chest sits flush on the wall like Image 2
    wallPlace({
      kind: "chest",
      label: "Iron-Bound Wooden Chest",
      footprint: { w: 1, d: 1 },
      interactive: true,
      puzzleId: chestPuzzle,
      assetRole: "chest",
      wall: true,
    });
  }
  if (rand() < 0.25)
    freestanding.push({
      kind: "vitrine",
      label: "Glass Display Vitrine",
      footprint: { w: 1, d: 1 },
      assetRole: "cabinet",
    });

  for (const spec of freestanding) {
    if (isWallFlushKind(spec.kind)) {
      wallPlace(spec);
      continue;
    }
    if (spec.puzzleId && occ.props.some((p) => p.puzzleId === spec.puzzleId)) continue;
    const spot = takeOpen() ?? perimeterTiles[0] ?? { x: 1, z: 1 };
    const ok = place(
      occ,
      {
        id: nextId(spec.kind),
        kind: spec.kind,
        label: spec.label,
        x: spot.x,
        z: spot.z,
        rotY: (Math.floor(rand() * 4) as Facing),
        footprint: spec.footprint,
        interactive: spec.interactive,
        puzzleId: spec.puzzleId,
        assetRole: spec.assetRole,
      },
      !!spec.interactive
    );
    if (!ok && spec.interactive) {
      placeDecor(
        occ,
        {
          id: nextId(spec.kind),
          kind: spec.kind,
          label: spec.label,
          rotY: 0,
          footprint: spec.footprint,
          interactive: true,
          puzzleId: spec.puzzleId,
          assetRole: spec.assetRole,
        },
        spot,
        true
      );
    }
  }

  // Co-op
  if (needs.has("pressure_plate")) {
    for (const label of ["Brass Floor Plate A", "Brass Floor Plate B"]) {
      const spot = takeOpen() ?? { x: 2, z: depth - 2 };
      place(occ, {
        id: nextId("plate"),
        kind: "pressure_plate",
        label,
        x: spot.x,
        z: spot.z,
        rotY: 0,
        footprint: { w: 1, d: 1 },
        interactive: true,
        puzzleId: "dual_plates",
        blocked: false,
      });
    }
  }
  if (needs.has("lever")) {
    wallPlace({
      kind: "lever",
      label: "Wall Chain A",
      footprint: { w: 1, d: 1 },
      interactive: true,
      puzzleId: "dual_levers",
      wall: true,
    });
    wallPlace({
      kind: "lever",
      label: "Wall Chain B",
      footprint: { w: 1, d: 1 },
      interactive: true,
      puzzleId: "dual_levers",
      wall: true,
    });
  }
  if (needs.has("periscope")) {
    const spot = takeOpen() ?? { x: Math.floor(width / 2), z: 2 };
    place(occ, {
      id: nextId("peri"),
      kind: "periscope",
      label: "Periscope Mirror",
      x: spot.x,
      z: spot.z,
      rotY: 0,
      footprint: { w: 1, d: 1 },
      interactive: true,
      puzzleId: "periscope_coop",
      assetRole: "telescope",
    });
  }

  // ========== GUARANTEE PUZZLE PROPS (wall-flush kinds stay on walls) ==========
  const puzzlePropSpec: Record<
    string,
    { kind: PropKind; label: string; footprint: { w: number; d: number }; assetRole?: string }
  > = {
    clue_ledger: { kind: "desk", label: "Brass-and-Oak Study Desk", footprint: { w: 2, d: 1 }, assetRole: "desk" },
    clock_set: { kind: "clock", label: "Ornate Grandfather Clock", footprint: { w: 1, d: 1 }, assetRole: "clock" },
    safe_combo: { kind: "safe", label: "Iron Combination Safe", footprint: { w: 1, d: 1 }, assetRole: "safe" },
    book_order: {
      kind: "bookshelf",
      label: "Mahogany Bookshelf",
      footprint: { w: 2, d: 1 },
      assetRole: "bookshelf",
    },
    gas_valve: { kind: "alembic", label: "Steam Valve Cluster", footprint: { w: 1, d: 1 }, assetRole: "alembic" },
    color_mix: { kind: "alembic", label: "Glowing Alembic", footprint: { w: 1, d: 1 }, assetRole: "alembic" },
    music: { kind: "gramophone", label: "Gramophone & Sheet Stand", footprint: { w: 1, d: 1 }, assetRole: "gramophone" },
    balance: { kind: "scales", label: "Brass Balance Scale", footprint: { w: 1, d: 1 }, assetRole: "scales" },
    candles: { kind: "candle_bank", label: "Wall Candlestick Bank", footprint: { w: 2, d: 1 }, assetRole: "lamp" },
    gears: { kind: "gear_panel", label: "Brass Gear & Steam Panel", footprint: { w: 1, d: 1 }, assetRole: "gear_panel" },
    astrolabe: { kind: "astrolabe", label: "Celestial Astrolabe", footprint: { w: 1, d: 1 }, assetRole: "astrolabe" },
    cipher: { kind: "cipher_wheel", label: "Cipher Wheel", footprint: { w: 1, d: 1 }, assetRole: "cipher_wheel" },
    portrait_dial: {
      kind: "portrait",
      label: "Gilded Oil Portrait",
      footprint: { w: 1, d: 1 },
      assetRole: "portrait",
    },
    relic_forge: { kind: "workbench", label: "Clockwork Workbench", footprint: { w: 2, d: 1 }, assetRole: "desk" },
    lantern_uv: { kind: "chest", label: "Locked Brass Chest", footprint: { w: 1, d: 1 }, assetRole: "chest" },
    pickup_parcel: {
      kind: "parcel",
      label: "Wax-Sealed Parcel",
      footprint: { w: 1, d: 1 },
      assetRole: "chest",
    },
    deliver_parcel: {
      kind: "pedestal",
      label: "Marble Delivery Pedestal",
      footprint: { w: 1, d: 1 },
      assetRole: "pedestal",
    },
    pickup_coal: {
      kind: "coal_bucket",
      label: "Coal Scuttle",
      footprint: { w: 1, d: 1 },
      assetRole: "coal_bucket",
    },
    hearth_feed: {
      kind: "fireplace",
      label: "Hungry Fireplace Grate",
      footprint: { w: 2, d: 1 },
      assetRole: "fireplace",
    },
    pickup_broken_key: {
      kind: "world_pickup",
      label: "Broken Key Fragment",
      footprint: { w: 1, d: 1 },
      assetRole: "world_pickup",
    },
    pickup_brass_handle: {
      kind: "world_pickup",
      label: "Brass Key Bow",
      footprint: { w: 1, d: 1 },
      assetRole: "world_pickup",
    },
    mend_key: { kind: "workbench", label: "Jeweller's Workbench", footprint: { w: 2, d: 1 }, assetRole: "desk" },
    pickup_cache: {
      kind: "world_pickup",
      label: "Hidden Cache Scroll",
      footprint: { w: 1, d: 1 },
      assetRole: "scrolls",
    },
    pickup_gear_cog: {
      kind: "world_pickup",
      label: "Loose Gear Cog",
      footprint: { w: 1, d: 1 },
      assetRole: "world_pickup",
    },
    pickup_brass_key: {
      kind: "world_pickup",
      label: "Spare Brass Key",
      footprint: { w: 1, d: 1 },
      assetRole: "world_pickup",
    },
    push_crate: {
      kind: "parcel",
      label: "Heavy Shipping Crate",
      footprint: { w: 1, d: 1 },
      assetRole: "parcel",
    },
    emote_rite: {
      kind: "bust",
      label: "Marble Ancestor Bust",
      footprint: { w: 1, d: 1 },
      assetRole: "bust",
    },
    sliding_portrait: {
      kind: "portrait",
      label: "Shattered Oil Portrait",
      footprint: { w: 1, d: 1 },
      assetRole: "portrait",
    },
    pipe_flow: {
      kind: "gear_panel",
      label: "Brass Steam Manifold",
      footprint: { w: 1, d: 1 },
      assetRole: "gear_panel",
    },
    cryptex: {
      kind: "cipher_wheel",
      label: "Brass Cryptex Cylinder",
      footprint: { w: 1, d: 1 },
      assetRole: "cipher_wheel",
    },
    deduction_lock: {
      kind: "safe",
      label: "Deduction Vault Lock",
      footprint: { w: 1, d: 1 },
      assetRole: "safe",
    },
    organ_chime: {
      kind: "organ",
      label: "Parlor Organ Chimes",
      footprint: { w: 2, d: 1 },
      assetRole: "organ",
    },
    gear_train: {
      kind: "gear_panel",
      label: "Escapement Gear Train",
      footprint: { w: 1, d: 1 },
      assetRole: "gear_panel",
    },
    potion_balance: {
      kind: "alembic",
      label: "Graduated Flask Puzzle",
      footprint: { w: 1, d: 1 },
      assetRole: "alembic",
    },
    switchboard: {
      kind: "gear_panel",
      label: "Galvanic Switchboard",
      footprint: { w: 1, d: 1 },
      assetRole: "gear_panel",
    },
  };

  // Test kitchen: place puzzle props on a spaced grid so push/tactiles always appear
  let kitchenSlot = 0;
  const kitchenSpot = () => {
    const cols = Math.max(4, Math.floor((width - 4) / 2));
    const col = kitchenSlot % cols;
    const row = Math.floor(kitchenSlot / cols);
    kitchenSlot++;
    return {
      x: Math.min(width - 3, 2 + col * 2),
      z: Math.min(depth - 3, 2 + row * 2),
    };
  };

  for (const pz of graph.puzzles) {
    if ((pz.minPlayers ?? 1) >= 2 && !coopMode) continue;
    if (pz.kind === "exit_door" || pz.id === "red_herring") continue;
    if (occ.props.some((p) => p.puzzleId === pz.id)) continue;
    const raw = puzzlePropSpec[pz.id];
    if (!raw) continue;
    const remapped = exterior
      ? outdoorPropRemap(raw.kind, raw.label, raw.assetRole, theme)
      : { kind: raw.kind, label: raw.label, assetRole: raw.assetRole };
    const spec = {
      kind: remapped.kind as PropKind,
      label: remapped.label,
      footprint: remapped.footprint ?? raw.footprint,
      assetRole: remapped.assetRole ?? raw.assetRole,
    };
    if (isWallFlushKind(spec.kind) && !testKitchen && !exterior) {
      wallPlace({
        ...spec,
        interactive: true,
        puzzleId: pz.id,
        wall: true,
      });
    } else {
      const isPush = pz.kind === "push_crate";
      // Pushables need an open shove ring — prefer spacious interior tiles, never the wall rim.
      const shoveSpots = isPush
        ? openTiles.filter((t) => {
            const dirs = [
              [0, 1],
              [1, 0],
              [0, -1],
              [-1, 0],
            ] as const;
            return dirs.every(([dx, dz]) => {
              const x = t.x + dx;
              const z = t.z + dz;
              if (x < 0 || z < 0 || x >= width || z >= depth) return false;
              if (mask && !mask[z]?.[x]) return false;
              return !occ.reserved.has(`${x},${z}`);
            });
          })
        : [];
      const centerTiles = openTiles.filter((t) => isCenterZone(t.x, t.z, width, depth));
      const rim = testKitchen
        ? kitchenSpot()
        : isPush
          ? shoveSpots[Math.floor(rand() * Math.max(1, shoveSpots.length))] ??
            centerTiles[Math.floor(rand() * Math.max(1, centerTiles.length))] ??
            openTiles[Math.floor(rand() * Math.max(1, openTiles.length))] ?? { x: 2, z: 2 }
          : perimeterTiles[Math.floor(rand() * Math.max(1, perimeterTiles.length))] ?? { x: 1, z: 1 };
      const fixedId =
        pz.id === "push_crate" ? "push_crate_prop" : pz.id === "emote_rite" ? "emote_bust" : nextId(spec.kind);
      const placed = placeDecor(
        occ,
        {
          id: fixedId,
          kind: spec.kind,
          label: spec.label,
          rotY: 0,
          footprint: spec.footprint,
          interactive: true,
          puzzleId: pz.id,
          assetRole: spec.assetRole,
          pushable: isPush,
          blocked: isPush ? true : undefined,
        },
        rim,
        !testKitchen
      );
      // Hold a one-tile shove ring so later décor cannot box the crate in.
      if (isPush && placed) {
        for (const [dx, dz] of [
          [0, 1],
          [1, 0],
          [0, -1],
          [-1, 0],
        ] as const) {
          const x = placed.x + dx;
          const z = placed.z + dz;
          if (x >= 0 && z >= 0 && x < width && z < depth) occ.reserved.add(`${x},${z}`);
        }
      }
    }
  }

  // Push-crate: place a marked floor plate and stamp target coords into the puzzle
  {
    const pushPz = graph.puzzles.find((p) => p.id === "push_crate");
    const crate = occ.props.find((p) => p.id === "push_crate_prop" || p.puzzleId === "push_crate");
    if (pushPz && crate) {
      // Prefer same row/column so the crate can be shoved in a straight line
      const aligned = openTiles.filter(
        (t) =>
          (t.x === crate.x || t.z === crate.z) &&
          !(t.x === crate.x && t.z === crate.z) &&
          Math.abs(t.x - crate.x) + Math.abs(t.z - crate.z) >= 2 &&
          Math.abs(t.x - crate.x) + Math.abs(t.z - crate.z) <= 6
      );
      const loose = openTiles.filter(
        (t) =>
          (Math.abs(t.x - crate.x) + Math.abs(t.z - crate.z) >= 3) &&
          (Math.abs(t.x - crate.x) + Math.abs(t.z - crate.z) <= 7) &&
          !(t.x === crate.x && t.z === crate.z)
      );
      const pool =
        aligned.length > 0
          ? aligned
          : loose.length > 0
            ? loose
            : openTiles.filter((t) => t.x !== crate.x || t.z !== crate.z);
      const target = pool[Math.floor(rand() * Math.max(1, pool.length))] ?? {
        x: Math.min(width - 2, crate.x + 3),
        z: crate.z,
      };
      const plate = placeDecor(
        occ,
        {
          id: "push_crate_plate",
          kind: "pressure_plate",
          label: "Brass Floor Plate — slide the crate here",
          rotY: 0,
          footprint: { w: 1, d: 1 },
          blocked: false,
          clutter: true,
          assetRole: "pressure_plate",
        },
        target,
        false
      );
      const tx = plate?.x ?? target.x;
      const tz = plate?.z ?? target.z;
      pushPz.solution = {
        ...pushPz.solution,
        targetX: tx,
        targetZ: tz,
        propId: crate.id,
        platePropId: "push_crate_plate",
      };
      pushPz.clueText =
        "Grip the crate anytime and slide it onto the glowing brass plate on the floor.";
    }
  }

  // Separate carry/deliver pairs so pickup is never right next to the drop-off
  {
    const pairs: [string, string][] = [
      ["pickup_parcel", "deliver_parcel"],
      ["pickup_coal", "hearth_feed"],
      ["pickup_broken_key", "mend_key"],
      ["pickup_brass_handle", "mend_key"],
    ];
    const minSep = Math.max(5, Math.floor(Math.min(width, depth) * 0.45));
    for (const [fromId, toId] of pairs) {
      const from = occ.props.find((p) => p.puzzleId === fromId);
      const to = occ.props.find((p) => p.puzzleId === toId);
      if (!from || !to) continue;
      const dist = Math.abs(from.x - to.x) + Math.abs(from.z - to.z);
      if (dist >= minSep) continue;
      const far = openTiles
        .filter((t) => Math.abs(t.x - to.x) + Math.abs(t.z - to.z) >= minSep)
        .sort((a, b) => {
          const da = Math.abs(a.x - to.x) + Math.abs(a.z - to.z);
          const db = Math.abs(b.x - to.x) + Math.abs(b.z - to.z);
          return db - da;
        });
      const spot = far[Math.floor(rand() * Math.min(6, Math.max(1, far.length)))] ?? far[0];
      if (!spot) continue;
      // Proper occupancy move — never leave pickups on occupied tiles
      relocateProp(occ, from, spot, {
        clearance: true,
        minDistFrom: { x: to.x, z: to.z },
        minDist: minSep,
      });
    }
  }

  // Stamp world-pickup metadata onto placed props
  for (const p of occ.props) {
    const pz = graph.puzzles.find((x) => x.id === p.puzzleId);
    if (pz?.kind === "world_pickup") {
      p.pickupItemId = String(pz.solution.itemId ?? pz.grantsItemId ?? "");
      p.bulky = Boolean(pz.solution.bulky);
    }
  }

  // ========== DISTRIBUTE CLUE FRAGMENTS across chamber ==========
  const fragmentPlan: {
    id: string;
    label: string;
    kinds: PropKind[];
    text: string;
  }[] = [
    {
      id: "clue_frag_portrait",
      label: "Tilted Oil Painting",
      kinds: ["portrait"],
      text: "The frame tilts — an engraved plaque hides behind the canvas.",
    },
    {
      id: "clue_frag_clock",
      label: "Pendulum Case Plaque",
      kinds: ["clock"],
      text: "Inside the pendulum case, a chime plaque is scratched with cipher marks.",
    },
    {
      id: "clue_frag_book",
      label: "Hollowed Mahogany Tome",
      kinds: ["bookshelf"],
      text: "A hollowed-out book on the shelf cradles a folded scrap of ledger.",
    },
    {
      id: "clue_frag_tome",
      label: "Hidden Shelf Cache",
      kinds: ["bookshelf"],
      text: "Behind a false spine: soot-smudged arithmetic in a clerk's hand.",
    },
    {
      id: "clue_frag_hearth",
      label: "Hearth Ashes",
      kinds: ["fireplace"],
      text: "Stoked ashes yield a charred parchment fragment and brass filings.",
    },
    {
      id: "clue_frag_desk",
      label: "Magnifying Glass & Watch",
      kinds: ["desk"],
      text: "Under the magnifying glass, micro-engraving on a pocket watch gleams.",
    },
    {
      id: "clue_frag_vial",
      label: "Apothecary Vial Labels",
      kinds: ["cabinet", "alembic"],
      text: "Glowing vial labels spell a distillation order in faded ink.",
    },
    {
      id: "clue_frag_sheet",
      label: "Sheet Music Stand",
      kinds: ["gramophone", "organ", "music_box"],
      text: "Sheet music on the stand circles solfège syllables in the margin.",
    },
    {
      id: "clue_frag_chest",
      label: "Brass Chest Lining",
      kinds: ["chest", "safe"],
      text: "The chest lining conceals a stamped key-ward diagram.",
    },
    {
      id: "clue_frag_bench",
      label: "Workbench Blotter",
      kinds: ["workbench"],
      text: "Oil stains on the blotter outline mainspring and key-bow silhouettes.",
    },
  ];

  // Merge seeded clue bits into fragments
  const ledger = graph.puzzles.find((p) => p.id === "clue_ledger");
  const bits = (ledger?.clueText || "")
    .split(/(?<=\.)\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (let i = 0; i < fragmentPlan.length; i++) {
    const frag = fragmentPlan[i]!;
    if (bits[i]) frag.text = `${frag.text} ${bits[i]}`;
  }

  const usedFragIds = new Set<string>();
  for (const frag of fragmentPlan) {
    // Attach to existing prop of preferred kind if it has no puzzle yet, or matching frag id
    let host = occ.props.find(
      (p) => frag.kinds.includes(p.kind) && (!p.puzzleId || p.puzzleId === frag.id)
    );
    if (!host) {
      host = occ.props.find(
        (p) => frag.kinds.includes(p.kind) && p.puzzleId?.startsWith("clue_")
      );
    }
    if (!host) continue;
    if (host.puzzleId && !host.puzzleId.startsWith("clue_") && host.puzzleId !== frag.id) {
      // Keep primary puzzle; skip attaching frag to busy mechanism
      continue;
    }
    host.interactive = true;
    host.puzzleId = frag.id;
    if (!host.label || host.label.length < 3) host.label = frag.label;
    usedFragIds.add(frag.id);
    if (!graph.puzzles.some((p) => p.id === frag.id)) {
      graph.puzzles.push({
        id: frag.id,
        kind: "inspect_clue",
        label: frag.label,
        solved: false,
        minPlayers: 1,
        clueText: frag.text,
        solution: {},
        progress: {},
      });
    }
  }

  // Ensure ledger exists on desk
  if (!occ.props.some((p) => p.puzzleId === "clue_ledger")) {
    const desk = occ.props.find((p) => p.kind === "desk");
    if (desk) {
      desk.interactive = true;
      desk.puzzleId = "clue_ledger";
    }
  }

  // At most one edge accent — keep theatrical open floor (Image 2)
  {
    const edgeClutter = openTiles.filter(
      (t) => !isCenterZone(t.x, t.z, width, depth) && (t.x <= 1 || t.z <= 1 || t.x >= width - 2 || t.z >= depth - 2)
    );
    if (rand() < 0.4 && edgeClutter.length) {
      const spot = edgeClutter[Math.floor(rand() * edgeClutter.length)]!;
      placeDecor(
        occ,
        {
          id: nextId("scrolls"),
          kind: "clutter_books",
          label: "Stacked Leather Tomes",
          rotY: (Math.floor(rand() * 4) as Facing),
          footprint: { w: 1, d: 1 },
          blocked: false,
          clutter: true,
        },
        spot,
        false
      );
    }
  }

  if (difficulty !== "apprentice" && rand() < 0.5) {
    const p = placeDecor(
      occ,
      {
        id: nextId("herring"),
        kind: "chest",
        label: "Empty Coal Bin",
        rotY: 0,
        footprint: { w: 1, d: 1 },
        interactive: true,
        puzzleId: "red_herring",
        redHerring: true,
        assetRole: "chest",
      },
      { x: 2, z: Math.max(1, depth - 3) },
      true
    );
    if (p) {
      graph.puzzles.push({
        id: "red_herring",
        kind: "inspect_clue",
        label: "Poke the Coal Bin",
        solved: false,
        minPlayers: 1,
        clueText: "Nothing but soot. A red herring.",
        solution: {},
        progress: {},
      });
    }
  }

  // Ambient décor BEFORE path verification — density scales with map size + theme
  // Test kitchen: skip clutter so puzzle props stay reachable
  // Keep ambience dense but capped — too many unique GLBs hitch the first frame
  const sizeBonus = Math.floor(Math.max(0, mapArea - 80) / 22);
  const ambientBudget = testKitchen
    ? 0
    : Math.min(
        exterior ? 28 : 22,
        (difficulty === "mastermind" ? 12 : difficulty === "investigator" ? 9 : 6) +
          sizeBonus +
          (exterior ? 6 : 0)
      );
  const ambientKinds = ambientPalette(theme);
  // Graveyards bias hard toward headstones; forests toward trees
  const weightedAmbient = (): (typeof ambientKinds)[number] => {
    if (theme === "haunted_graveyard" && rand() < 0.55) {
      const graves = ambientKinds.filter((a) => a.kind === "grave");
      if (graves.length) return graves[Math.floor(rand() * graves.length)]!;
    }
    if (theme === "misty_forest" && rand() < 0.45) {
      const trees = ambientKinds.filter((a) => a.kind === "tree");
      if (trees.length) return trees[Math.floor(rand() * trees.length)]!;
    }
    if (theme === "saffron_bazaar" && rand() < 0.5) {
      const stalls = ambientKinds.filter(
        (a) => a.kind === "parcel" || a.kind === "lamp" || a.kind === "chest"
      );
      if (stalls.length) return stalls[Math.floor(rand() * stalls.length)]!;
    }
    return ambientKinds[Math.floor(rand() * ambientKinds.length)]!;
  };
  for (let i = 0; i < ambientBudget; i++) {
    const pick = weightedAmbient();
    const preferRim = !!pick.solid || pick.kind === "tree" || pick.kind === "fence" || pick.kind === "crypt";
    const rim =
      (preferRim
        ? perimeterTiles[Math.floor(rand() * Math.max(1, perimeterTiles.length))]
        : openTiles[Math.floor(rand() * Math.max(1, openTiles.length))]) ??
      perimeterTiles[Math.floor(rand() * Math.max(1, perimeterTiles.length))] ??
      { x: 1, z: 1 };
    const solid = !!pick.solid;
    const overlap = !!pick.overlapOk;
    placeDecor(
      occ,
      {
        id: nextId(`amb_${pick.kind}`),
        kind: pick.kind as PropKind,
        label: pick.label,
        rotY: Math.floor(rand() * 4) as Facing,
        footprint: pick.fp,
        clutter: !solid || overlap,
        blocked: solid && !overlap,
        assetRole: pick.role,
        modelUrl:
          pickPropUrl(pick.role, rand, propPacks) ??
          (pick.role === "settee"
            ? pickPropUrl("chair", rand, propPacks)
            : pick.role === "streetlamp"
              ? pickPropUrl("lamp", rand, propPacks)
              : undefined),
      },
      rim,
      false
    );
  }

  // Ambient décor can land on tiles that pickups were teleported onto — lift keys/scrolls clear
  unburyWorldPickups(occ, openTiles.length ? openTiles : perimeterTiles, rand);

  // Spawn — far from exit, then enforce footpaths no matter what
  let spawn = { x: Math.min(width - 2, 2), z: Math.min(depth - 2, 2) };
  for (const t of openTiles) {
    if (Math.abs(t.x - exitSpot.x) + Math.abs(t.z - exitSpot.z) > 3) {
      spawn = t;
      break;
    }
  }
  reserveFootpath(occ, [spawn, { x: spawn.x + 1, z: spawn.z }, { x: spawn.x, z: spawn.z + 1 }]);

  const exitDoorProp = occ.props.find((p) => p.id === "door1") ?? null;
  // Path verification treats zone doors as open (they unlock mid-run); restore after.
  const zoneDoors = occ.props.filter((p) => p.kind === "interior_door");
  for (const d of zoneDoors) d.blocked = false;
  enforceOpenFootpaths(occ, spawn, exitDoorProp);

  const interactive = occ.props.filter((p) => p.interactive && p.puzzleId && p.puzzleId !== "red_herring");
  if (!verifyReachable(occ, spawn, interactive)) {
    for (const t of openTiles) {
      if (verifyReachable(occ, t, interactive)) {
        spawn = t;
        break;
      }
    }
    enforceOpenFootpaths(occ, spawn, exitDoorProp);
  }
  for (const d of zoneDoors) d.blocked = true;

  const propPuzzleIds = new Set(
    occ.props.filter((p) => p.interactive && p.puzzleId).map((p) => p.puzzleId!)
  );
  const puzzles = graph.puzzles.filter((p) => {
    if (!coopMode && (p.minPlayers ?? 1) >= 2) return false;
    if (p.kind === "exit_door") return true;
    if (p.kind === "interior_lock") return propPuzzleIds.has(p.id) || occ.props.some((pr) => pr.puzzleId === p.id);
    return propPuzzleIds.has(p.id);
  });

  // Zone DAG: puzzles whose prop sits past the divider depend on unlocking the study door
  if (partition && puzzles.some((p) => p.id === "interior_study")) {
    const divx = partition.divx;
    const farIds = new Set(
      occ.props
        .filter((p) => p.interactive && p.puzzleId && p.x > divx && p.puzzleId !== "interior_study")
        .map((p) => p.puzzleId!)
    );
    for (const p of puzzles) {
      if (!farIds.has(p.id) && p.id !== "exit") continue;
      if (p.id === "interior_study") continue;
      const deps = new Set(p.dependsOn ?? []);
      deps.add("interior_study");
      p.dependsOn = [...deps];
    }
    // Study key must be granted by a NEAR-side puzzle (else soft-lock)
    const intPuzzle = puzzles.find((p) => p.id === "interior_study");
    const keyId = intPuzzle?.requiresItemId ?? "interior_key";
    const keyGrantor = puzzles.find((p) => p.grantsItemId === keyId);
    if (keyGrantor && farIds.has(keyGrantor.id)) {
      keyGrantor.grantsItemId = undefined;
      const nearGrant =
        puzzles.find(
          (p) =>
            !farIds.has(p.id) &&
            p.id !== "interior_study" &&
            p.id !== "exit" &&
            p.kind !== "world_pickup" &&
            !p.grantsItemId
        ) || puzzles.find((p) => p.id === "clue_ledger");
      if (nearGrant) nearGrant.grantsItemId = keyId;
    }
    // Prefer spawn on the near (low-x) side of the divider
    const nearSpawn = openTiles.find((t) => t.x < divx - 1);
    if (nearSpawn) spawn = nearSpawn;
  }

  // Soft-lock BFS — drop impossible dependsOn so every puzzle is solvable
  repairSoftLocks(puzzles);
  // Crate shove is always free — never wait on ledger / other gates
  const pushFree = puzzles.find((p) => p.kind === "push_crate");
  if (pushFree?.dependsOn) delete pushFree.dependsOn;

  const puzzleIds = new Set(puzzles.map((p) => p.id));
  const props = occ.props.filter((p) => !p.puzzleId || puzzleIds.has(p.puzzleId));

  // Assign seeded Gaslamp/Questbound mesh variants so rooms don't reuse one table forever
  const keyMeshUrls = (PROP_URLS_BY_ROLE.world_pickup ?? []).filter((u) => /key/i.test(u));
  const pickKeyMesh = (preferRing: boolean) => {
    if (!keyMeshUrls.length) return undefined;
    const rings = keyMeshUrls.filter((u) => /keyring/i.test(u));
    const solids = keyMeshUrls.filter((u) => !/keyring/i.test(u));
    const pool = preferRing && rings.length ? rings : solids.length ? solids : keyMeshUrls;
    return pool[Math.floor(rand() * pool.length)];
  };
  for (const p of props) {
    if (p.modelUrl) continue;
    const role = p.assetRole || p.kind;
    const keyPickup =
      p.puzzleId === "pickup_broken_key" ||
      p.puzzleId === "pickup_brass_handle" ||
      p.puzzleId === "pickup_brass_key" ||
      (!!p.pickupItemId && /key|handle|bow/i.test(p.pickupItemId));
    let url = keyPickup
      ? pickKeyMesh(p.puzzleId === "pickup_brass_handle")
      : undefined;
    if (!url) {
      url =
        pickPropUrl(role, rand, propPacks) ??
        pickPropUrl(role, rand) ??
        (role === "settee" || role === "divan" ? pickPropUrl("chair", rand, propPacks) : undefined);
    }
    // Themed packs sometimes only ship coins for world_pickup — never leave a key as a coin pile
    if (keyPickup && url && !/key/i.test(url)) {
      url = pickKeyMesh(p.puzzleId === "pickup_brass_handle") ?? url;
    }
    if (url) p.modelUrl = url;
  }

  if (!exterior && !testKitchen) {
    const bonus = furnishParlour({ props, width, depth, spawn, seed, walkMask: mask });
    if (bonus) puzzles.push(bonus);
  }

  const finalPlan = { props, width, depth, spawn, walkMask: mask };
  if (!exterior && !testKitchen) dressWalls(finalPlan);
  settlePushables(finalPlan);
  spawn = settleRoom(finalPlan);

  // Mission keep — clue mission stays if any clue* present
  const hasClue = puzzles.some((p) => p.kind === "inspect_clue" && p.id !== "red_herring");
  const missionKeep = new Set<string>();
  if (hasClue) missionKeep.add("m_clue");
  for (const p of puzzles) {
    const map: Record<string, string> = {
      clue_ledger: "m_clue",
      clock_set: "m_clock",
      safe_combo: "m_safe",
      book_order: "m_books",
      gas_valve: "m_valves",
      color_mix: "m_mix",
      music: "m_music",
      balance: "m_bal",
      candles: "m_candles",
      gears: "m_gears",
      astrolabe: "m_astro",
      cipher: "m_cipher",
      portrait_dial: "m_dial",
      relic_forge: "m_relic",
      lantern_uv: "m_lantern",
      deliver_parcel: "m_deliver",
      pickup_parcel: "m_deliver",
      hearth_feed: "m_hearth",
      pickup_coal: "m_hearth",
      mend_key: "m_mend",
      pickup_broken_key: "m_mend",
      pickup_brass_handle: "m_mend",
      pickup_cache: "m_cache",
      pickup_gear_cog: "m_cog",
      pickup_brass_key: "m_spare_key",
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
      dual_plates: "m_coop",
      dual_levers: "m_coop",
      periscope_coop: "m_coop",
      interior_study: "m_int",
      exit: "m_exit",
    };
    const mid = map[p.id];
    if (mid) missionKeep.add(mid);
  }

  // Relabel clue mission
  const missions = graph.missions
    .filter((m) => missionKeep.has(m.id))
    .map((m) =>
      m.id === "m_clue"
        ? { ...m, label: "Investigate clues hidden about the chamber" }
        : m
    );

  return {
    seed,
    theme,
    difficulty,
    shape,
    name,
    width,
    depth,
    walkMask: mask,
    surfaces,
    props,
    puzzles,
    items: graph.items,
    missions,
    spawn,
    exitPropId: "door1",
    coopMode,
    seedKey: makeSeedKey(seed, difficulty, theme),
    mood,
    testKitchen: testKitchen || undefined,
    propPacks,
  };
}
