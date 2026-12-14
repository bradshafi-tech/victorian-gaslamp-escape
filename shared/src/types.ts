export type RoomTheme =
  | "counting_house"
  | "apothecary"
  | "library_vault"
  | "haunted_graveyard"
  | "misty_forest"
  | "dungeon_crypt"
  | "saffron_bazaar";

export type Difficulty = "apprentice" | "investigator" | "mastermind";

export type RoomShape =
  | "square"
  | "rect"
  | "l_shape"
  | "t_shape"
  | "u_shape"
  | "stepped"
  | "partitioned"
  | "outdoor_clearing"
  | "outdoor_winding"
  | "cave_chambers";

export type WallpaperStyle =
  | "burgundy_damask"
  | "emerald_stripe"
  | "midnight_navy"
  | "aged_parchment"
  | "ivy_stone"
  | "cave_basalt"
  | "night_mist";
export type FloorStyle =
  | "oak_plank"
  | "checkerboard"
  | "herringbone"
  | "grass"
  | "dirt_path"
  | "cave_stone";
export type LightingMood = "gaslight_warm" | "moonlit_fog" | "hearth_glow" | "forest_dusk" | "crypt_gloom";

export type TileSurface = "floor" | "grass" | "path" | "water" | "dirt" | "stone";

export type RoomMood = {
  wallpaper: WallpaperStyle;
  wallpaperColor: string;
  wallTrim: string;
  floor: FloorStyle;
  floorA: string;
  floorB: string;
  lighting: LightingMood;
  ambient: string;
  accent: string;
  /** Outdoor maps skip damask walls and use open sky fog */
  exterior?: boolean;
  sky?: string;
};

export type Vec2 = { x: number; z: number };

export type Facing = 0 | 1 | 2 | 3;

export type PropKind =
  | "desk"
  | "safe"
  | "clock"
  | "bookshelf"
  | "chest"
  | "fireplace"
  | "alembic"
  | "cabinet"
  | "portrait"
  | "organ"
  | "door"
  | "scales"
  | "rug"
  | "lamp"
  | "pressure_plate"
  | "lever"
  | "gramophone"
  | "chart"
  | "chair"
  | "settee"
  | "telescope"
  | "music_box"
  | "astrolabe"
  | "cipher_wheel"
  | "periscope"
  | "sconce"
  | "interior_door"
  | "herring"
  | "coat_rack"
  | "candelabra"
  | "globe"
  | "flask"
  | "scrolls"
  | "inkwell"
  | "stanchion"
  | "vitrine"
  | "workbench"
  | "divan"
  | "gear_panel"
  | "candle_bank"
  | "compass_dial"
  | "clutter_books"
  | "pedestal"
  | "parcel"
  | "coal_bucket"
  | "bust"
  | "world_pickup"
  | "tree"
  | "bush"
  | "grass"
  | "rock"
  | "fence"
  | "grave"
  | "path"
  | "crypt"
  | "pumpkin"
  | "column";

export type Footprint = { w: number; d: number };

export type PropDef = {
  id: string;
  kind: PropKind;
  label: string;
  x: number;
  z: number;
  rotY: Facing;
  footprint: Footprint;
  interactive?: boolean;
  puzzleId?: string;
  assetRole?: string;
  /** Seeded GLTF/GLB url from Gaslamp/Questbound prop packs */
  modelUrl?: string;
  blocked?: boolean;
  redHerring?: boolean;
  /** Decorative surface clutter — never blocks pathfinding */
  clutter?: boolean;
  /** Click-to-pick: grants this inventory item and marks prop taken */
  pickupItemId?: string;
  /** Runtime: already collected from the world */
  taken?: boolean;
  /** When true, carrying this pickup shows a held mesh + carry walk */
  bulky?: boolean;
  /** Cardinal push (N/S/E/W) — crates that slide on the floor */
  pushable?: boolean;
};

export type PuzzleKind =
  | "combo_safe"
  | "clock_hands"
  | "book_order"
  | "gas_valve"
  | "dual_plates"
  | "dual_levers"
  | "inspect_clue"
  | "exit_door"
  | "item_combine"
  | "music_sequence"
  | "astrolabe"
  | "cipher_wheel"
  | "balance_scale"
  | "interior_lock"
  | "periscope_coop"
  | "candle_sequence"
  | "gear_network"
  | "portrait_dial"
  | "color_mix"
  | "deliver_item"
  | "world_pickup"
  | "sliding_portrait"
  | "pipe_flow"
  | "cryptex"
  | "deduction_lock"
  | "organ_chime"
  | "gear_train"
  | "potion_balance"
  | "switchboard"
  | "push_crate"
  | "emote_rite";

export type PuzzleState = {
  id: string;
  kind: PuzzleKind;
  label: string;
  solved: boolean;
  clueText?: string;
  solution: Record<string, unknown>;
  progress: Record<string, unknown>;
  grantsItemId?: string;
  requiresItemId?: string;
  /** Minimum players required — 1 = solo-safe, 2 = co-op only */
  minPlayers: 1 | 2;
  /** Depends on these puzzle ids being solved first (soft — exit gate uses requiredMission) */
  dependsOn?: string[];
  coopOnly?: boolean;
};

export type ItemDef = {
  id: string;
  name: string;
  icon: string;
};

export type MissionStep = {
  id: string;
  label: string;
  done: boolean;
};

/** Mask of walkable tiles; undefined = full rectangle */
export type WalkMask = boolean[][]; // [z][x]

/** Lobby / match mode — Solo is local; multiplayer splits Co-Op vs Ranked Versus */
export type PlayMode = "solo" | "coop" | "versus";

export type RoomLayout = {
  seed: number;
  theme: RoomTheme;
  difficulty: Difficulty;
  shape: RoomShape;
  name: string;
  width: number;
  depth: number;
  walkMask?: WalkMask;
  /** Per-tile ground look for outdoor / cave maps */
  surfaces?: TileSurface[][];
  props: PropDef[];
  puzzles: PuzzleState[];
  items: ItemDef[];
  missions: MissionStep[];
  spawn: Vec2;
  exitPropId: string;
  coopMode: boolean;
  /** Canonical fingerprint `${seed}:${difficulty}:${theme}` */
  seedKey: string;
  mood: RoomMood;
  /** QA test kitchen — fully lit, all puzzle modules */
  testKitchen?: boolean;
  /** Preferred Gaslamp housing packs for mesh picks */
  propPacks?: string[];
};

export type HatStyle = "top_hat" | "bowler" | "bonnet" | "deerstalker" | "none";

export type BodyType = "female" | "male";

export type PlayerAppearance = {
  coat: string;
  hat: string;
  hair: string;
  hatStyle: HatStyle;
  name: string;
  /** Questbound Ranger body; defaults to female when omitted (older saves). */
  body?: BodyType;
};

export type PlayerPublic = {
  id: string;
  appearance: PlayerAppearance;
  x: number;
  z: number;
  facing: Facing;
  /** Continuous yaw (radians) for smooth 8-dir diagonal facing; falls back to facing*π/2 */
  yaw?: number;
  moving?: boolean;
  bubble?: { text: string; emote?: string; at: number };
  /** Bulky world item currently carried in-hands (also in inventory) */
  heldItemId?: string | null;
};

export type InventorySlot = string | null;

export type RoomRuntimeState = {
  layout: RoomLayout;
  puzzles: Record<string, PuzzleState>;
  inventory: InventorySlot[];
  missions: MissionStep[];
  escaped: boolean;
  startedAt: number;
  players: Record<string, PlayerPublic>;
};

/** Legacy shortcuts + freeform UAL clip names from the Animations menu */
export type ChatEmote = string;

export type GenerateOpts = {
  theme?: RoomTheme;
  seed?: number;
  difficulty?: Difficulty;
  coopMode?: boolean;
  /** Versus races force solo-safe puzzles (minPlayers === 1) */
  versusMode?: boolean;
  /** QA: every puzzle module, oversized bright chamber */
  testKitchen?: boolean;
};

export type ClientToServer =
  | {
      type: "create_room";
      appearance: PlayerAppearance;
      difficulty?: Difficulty;
      theme?: RoomTheme;
      /** Default coop when omitted */
      playMode?: "coop" | "versus";
      /** Compete-on-this-map: pin exact seed */
      seed?: number;
    }
  | { type: "join_room"; code: string; appearance: PlayerAppearance }
  | { type: "leave_room" }
  | { type: "move_to"; x: number; z: number; facing?: Facing }
  | { type: "interact"; propId: string }
  | { type: "puzzle_input"; puzzleId: string; input: Record<string, unknown> }
  | { type: "chat"; text: string }
  | { type: "emote"; emote: ChatEmote }
  | { type: "regen"; theme?: RoomTheme; difficulty?: Difficulty; seed?: number }
  | { type: "versus_ready" }
  | { type: "submit_hiscore"; category: "solo" | "group" | "versus"; players: string[]; timeMs: number };

export type VersusRivalProgress = {
  playerId: string;
  name: string;
  clues: number;
  cluesTotal: number;
  solvedPct: number;
  escaped: boolean;
  elapsedMs?: number;
};

export type ServerToClient =
  | {
      type: "room_created";
      code: string;
      state: RoomRuntimeState;
      playerId: string;
      playMode?: "coop" | "versus";
    }
  | {
      type: "room_joined";
      code: string;
      state: RoomRuntimeState;
      playerId: string;
      playMode?: "coop" | "versus";
    }
  | { type: "state"; state: RoomRuntimeState }
  | { type: "error"; message: string }
  | { type: "chat"; playerId: string; text: string; emote?: ChatEmote }
  | { type: "versus_countdown"; endsAt: number }
  | { type: "versus_go"; startedAt: number }
  | { type: "versus_progress"; rivals: VersusRivalProgress[] }
  | {
      type: "versus_winner";
      playerId: string;
      name: string;
      timeMs: number;
      ratingDelta?: number;
    }
  | { type: "hiscore_saved"; id: string };
