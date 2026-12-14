import { create } from "zustand";
import {
  adjacentStandTile,
  applyPuzzleInput,
  buildBlockedGrid,
  facingToward,
  findPath,
  yawToward,
  freshSoloState,
  freshTestKitchenState,
  generateRoom,
  createRuntime,
  tryEmoteRites,
  pushDirFromPlayer,
  type ChatEmote,
  type Difficulty,
  type PlayerAppearance,
  type PropDef,
  type RoomRuntimeState,
  type RoomTheme,
  type Vec2,
  type VersusRivalProgress,
} from "@victorian/shared";
import { io, type Socket } from "socket.io-client";
import { soundscape } from "../audio/soundscape";
import {
  FLARE_COOLDOWN_MS,
  FLARE_MS,
  isIgnitable,
  isPointIlluminated,
  propCenter,
  seedAmbientLights,
} from "../game/lantern";
import { worldOverrideUrl } from "../config/worldAssets";
import { preloadRoomModels, yieldToPaint } from "../game/preloadRoom";
import {
  JUMPSCARE_COOLDOWN_MS,
  JUMPSCARE_STREAK,
  pickJumpscare,
} from "../game/jumpscare";
import {
  createCharacter as createSavedCharacter,
  deleteCharacter as deleteSavedCharacter,
  loadActiveAppearance,
  loadRoster,
  selectCharacter as selectSavedCharacter,
  upsertCharacter,
  type SavedCharacter,
} from "./characters";
import {
  type AccountPublic,
  HINT_COST,
  HINT_TIME_PENALTY_MS,
  awardClearLocal,
  awardClearRemote,
  fetchMe,
  getStoredToken,
  loadFreeMarks,
  loginAccount,
  registerAccount,
  saveFreeMarks,
  setStoredToken,
  spendHintLocal,
  spendHintRemote,
} from "./account";

type ActivePuzzle = {
  puzzleId: string;
  propId: string;
  label: string;
} | null;

type PlayMode = "solo" | "coop" | "versus";

function isMultiplayerMode(mode: "lobby" | "solo" | "coop" | "versus") {
  return mode === "coop" || mode === "versus";
}

type GameStore = {
  mode: "lobby" | "solo" | "coop" | "versus";
  playMode: PlayMode;
  mpSubMode: "coop" | "versus";
  appearance: PlayerAppearance;
  difficulty: Difficulty;
  state: RoomRuntimeState | null;
  localPlayerId: string;
  roomCode: string | null;
  cameraCorner: number;
  path: Vec2[];
  reticle: Vec2 | null;
  activePuzzle: ActivePuzzle;
  toast: string | null;
  puzzleResult: { ok: boolean; message: string } | null;
  assetDrawer: boolean;
  lobbyOpen: boolean;
  /** True while generating / warming a chamber */
  roomLoading: boolean;
  loadingMessage: string;
  loadingProgress: number;
  socket: Socket | null;
  hint: string | null;
  hoverProp: { id: string; label: string } | null;
  audioMuted: boolean;
  audioVolume: number;
  litProps: Record<string, true>;
  flareUntil: number;
  flareReadyAt: number;
  versusRivals: VersusRivalProgress[];
  versusCountdownEndsAt: number | null;
  versusWinner: {
    playerId: string;
    name: string;
    timeMs: number;
    ratingDelta?: number;
  } | null;
  ghostTarget: { name: string; timeMs: number } | null;
  hiscoreSubmitted: boolean;
  escapeTimeMs: number | null;
  /** Signed-in account, or null for free play */
  account: AccountPublic | null;
  authToken: string | null;
  lanternMarks: number;
  superiorStreak: number;
  hintsUsedThisRun: number;
  hintLevel: number;
  hintTargetPuzzleId: string | null;
  hintPropId: string | null;
  hintPenaltyMs: number;
  /** Recent spoken lines for the chat log (oldest → newest) */
  chatLog: { id: string; name: string; text: string; at: number }[];
  /** Consecutive wrong clicks / failed inputs before a jumpscare */
  wrongStreak: number;
  jumpscareReadyAt: number;
  jumpscare: { image: string; voice: "female" | "male"; at: number } | null;
  /** Count a dead-end click / failed puzzle; fires scare at streak threshold */
  noteWrongAction: () => void;
  /** Successful interact / solve resets the scare streak */
  noteGoodAction: () => void;
  dismissJumpscare: () => void;
  setAppearance: (a: Partial<PlayerAppearance>) => void;
  /** Persist current look into the local detective roster */
  saveCharacter: () => SavedCharacter;
  /** Start a blank detective (saved as a new slot) */
  createCharacter: () => void;
  /** Load a saved detective by id */
  loadCharacter: (id: string) => void;
  /** Remove a saved detective */
  removeCharacter: (id: string) => void;
  listCharacters: () => SavedCharacter[];
  register: (username: string, password: string) => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  playAsGuest: () => void;
  hydrateAccount: () => Promise<void>;
  setDifficulty: (d: Difficulty) => void;
  setMpSubMode: (m: "coop" | "versus") => void;
  startSolo: (theme?: RoomTheme, seed?: number) => void;
  /** Bright QA room with every puzzle (incl. push crate) */
  startTestKitchen: () => void;
  /** Clear loading overlay once the chamber is ready to show */
  finishRoomLoad: () => void;
  competeOnSeed: (opts: {
    seed: number;
    difficulty: Difficulty;
    theme: RoomTheme;
    as: "solo" | "coop" | "versus";
    ghostName?: string;
    ghostTimeMs?: number;
  }) => void;
  regen: (theme?: RoomTheme) => void;
  rotateCamera: (dir: -1 | 1) => void;
  clickTile: (x: number, z: number) => void;
  clickProp: (prop: PropDef) => void;
  /** Slide a gripped crate N/S/E/W (push, pull, or strafe) */
  shoveCrate: (propId: string, dir?: "n" | "s" | "e" | "w") => void;
  releaseCrate: () => void;
  setHoverProp: (p: { id: string; label: string } | null) => void;
  submitPuzzle: (input: Record<string, unknown>) => void;
  closePuzzle: () => void;
  clearPuzzleResult: () => void;
  chat: (text: string) => void;
  emote: (e: ChatEmote) => void;
  showToast: (msg: string) => void;
  setAssetDrawer: (v: boolean) => void;
  setLobbyOpen: (v: boolean) => void;
  lanternHint: () => void;
  createCoop: (opts?: {
    playMode?: "coop" | "versus";
    theme?: RoomTheme;
    seed?: number;
  }) => void;
  emitVersusReady: () => void;
  joinCoop: (code: string) => void;
  leaveCoop: () => void;
  tickMove: (dt: number) => void;
  setAudioMuted: (m: boolean) => void;
  setAudioVolume: (v: number) => void;
  unlockAudio: () => void;
  isPropIlluminated: (prop: PropDef) => boolean;
  flareLantern: () => void;
  igniteProp: (propId: string) => void;
};

function gridFor(state: RoomRuntimeState) {
  return buildBlockedGrid(state.layout.width, state.layout.depth, state.layout.props, {
    walkMask: state.layout.walkMask,
  });
}

/** Blank lobby names become a unique Investigator #NNN — never "Ebenezer". */
function resolvePlayerAppearance(a: PlayerAppearance): PlayerAppearance {
  const trimmed = (a.name || "").trim();
  if (trimmed && !/^ebenezer$/i.test(trimmed)) return { ...a, name: trimmed.slice(0, 16) };
  return {
    ...a,
    name: `Investigator #${100 + Math.floor(Math.random() * 900)}`,
  };
}

function postSoloHiscore(state: RoomRuntimeState, playerName: string, hintPenaltyMs: number) {
  const timeMs = Math.max(0, Date.now() - state.startedAt) + hintPenaltyMs;
  const { seed, difficulty, theme } = state.layout;
  void fetch("/api/hiscores", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      seed,
      difficulty,
      theme,
      category: "solo",
      players: [playerName],
      timeMs,
    }),
  })
    .then((r) => {
      if (r.ok) useGame.setState({ hiscoreSubmitted: true });
    })
    .catch(() => {});
  return timeMs;
}

async function bankClearRewards() {
  const { authToken, hintsUsedThisRun, lanternMarks, superiorStreak, account } = useGame.getState();
  if (authToken) {
    const result = await awardClearRemote(hintsUsedThisRun);
    if (result) {
      useGame.setState({
        account: result.account,
        lanternMarks: result.account.lanternMarks,
        superiorStreak: result.account.superiorStreak,
      });
      useGame.getState().showToast(
        result.superior
          ? `Superior clear! +${result.gained} Lantern Marks (streak ${result.account.superiorStreak})`
          : `Chamber cleared — +${result.gained} Lantern Marks`
      );
      return;
    }
  }
  const local = awardClearLocal(lanternMarks, superiorStreak, hintsUsedThisRun);
  saveFreeMarks(local.lanternMarks, local.superiorStreak);
  useGame.setState({
    lanternMarks: local.lanternMarks,
    superiorStreak: local.superiorStreak,
    account: account
      ? { ...account, lanternMarks: local.lanternMarks, superiorStreak: local.superiorStreak }
      : account,
  });
  useGame.getState().showToast(
    local.superior
      ? `Superior clear! +${local.gained} Lantern Marks (streak ${local.superiorStreak})`
      : `Chamber cleared — +${local.gained} Lantern Marks`
  );
}

function applyRoomJoin(msg: {
  type: string;
  code: string;
  state: RoomRuntimeState;
  playerId: string;
  playMode?: "coop" | "versus";
}) {
  const pm = msg.playMode === "versus" ? "versus" : "coop";
  useGame.setState({
    mode: pm,
    playMode: pm,
    roomCode: String(msg.code),
    state: msg.state,
    localPlayerId: String(msg.playerId),
    lobbyOpen: false,
    path: [],
    activePuzzle: null,
    litProps: {},
    flareUntil: 0,
    flareReadyAt: 0,
    versusRivals: [],
    versusCountdownEndsAt: null,
    versusWinner: null,
    hiscoreSubmitted: false,
    escapeTimeMs: null,
    hintsUsedThisRun: 0,
    hintLevel: 0,
    hintTargetPuzzleId: null,
    hintPropId: null,
    hintPenaltyMs: 0,
    chatLog: [],
  });
  if (pm === "versus") {
    const socket = useGame.getState().socket;
    socket?.emit("msg", { type: "versus_ready" });
  }
}

function ensureSocket(): Socket {
  const existing = useGame.getState().socket;
  if (existing) return existing;
  const socket = io("/", { path: "/socket.io", autoConnect: true });
  socket.on("msg", (msg: { type: string; [k: string]: unknown }) => {
    const g = useGame.getState();
    if (msg.type === "error") {
      g.showToast(String(msg.message || "Error"));
      return;
    }
    if (msg.type === "room_created") {
      applyRoomJoin(msg as Parameters<typeof applyRoomJoin>[0]);
      if ((msg as { playMode?: string }).playMode === "versus") {
        socket.emit("msg", { type: "versus_ready" });
      }
      return;
    }
    if (msg.type === "room_joined") {
      applyRoomJoin(msg as Parameters<typeof applyRoomJoin>[0]);
      return;
    }
    if (msg.type === "state") {
      const next = msg.state as RoomRuntimeState;
      const prev = useGame.getState();
      const ap = prev.activePuzzle;
      const patch: Partial<ReturnType<typeof useGame.getState>> = { state: next };
      // New chamber seed → reseed outdoor gaslamp pools
      if (prev.state?.layout.seed !== next.layout.seed) {
        patch.litProps = {
          ...seedAmbientLights(next.layout.props, !!next.layout.mood?.exterior),
        };
      }
      if (ap) {
        const pz = next.puzzles[ap.puzzleId];
        if (pz?.solved) {
          patch.activePuzzle = null;
          patch.puzzleResult = { ok: true, message: "Solved!" };
          setTimeout(() => useGame.setState({ puzzleResult: null }), 2800);
        }
      }
      useGame.setState(patch);
    }
    if (msg.type === "versus_countdown") {
      useGame.setState({ versusCountdownEndsAt: Number(msg.endsAt) });
      g.showToast("Ranked race begins in 3…");
    }
    if (msg.type === "versus_go") {
      const startedAt = Number(msg.startedAt);
      const st = g.state;
      if (st) {
        const next = structuredClone(st);
        next.startedAt = startedAt;
        useGame.setState({
          state: next,
          versusCountdownEndsAt: null,
        });
      }
      g.showToast("Go!");
    }
    if (msg.type === "versus_progress") {
      useGame.setState({
        versusRivals: (msg.rivals as VersusRivalProgress[]) ?? [],
      });
    }
    if (msg.type === "versus_winner") {
      useGame.setState({
        versusWinner: {
          playerId: String(msg.playerId),
          name: String(msg.name),
          timeMs: Number(msg.timeMs),
          ratingDelta: msg.ratingDelta != null ? Number(msg.ratingDelta) : undefined,
        },
      });
      const localId = g.localPlayerId;
      if (String(msg.playerId) === localId) {
        g.showToast("Victory — your time is logged to the ledger.");
      } else {
        g.showToast(`${String(msg.name)} escaped first.`);
      }
    }
    if (msg.type === "chat") {
      const text = String(msg.text || "").trim();
      const emote = msg.emote ? String(msg.emote) : "";
      if (!text || emote) return;
      const playerId = String(msg.playerId || "");
      const st = useGame.getState().state;
      const speaker = st?.players[playerId];
      const name = speaker?.appearance.name || "Investigator";
      // Skip duplicate of our own optimistic line
      const log = useGame.getState().chatLog;
      const last = log[log.length - 1];
      if (last && last.text === text && Date.now() - last.at < 800 && last.name === name) {
        return;
      }
      useGame.setState({
        chatLog: [
          ...log,
          { id: `${playerId}-${Date.now()}`, name, text: text.slice(0, 80), at: Date.now() },
        ].slice(-40),
      });
    }
  });
  useGame.setState({ socket });
  return socket;
}

export const useGame = create<GameStore>((set, get) => ({
  mode: "lobby",
  playMode: "solo",
  mpSubMode: "coop",
  appearance: loadActiveAppearance(),
  difficulty: "apprentice",
  state: null,
  localPlayerId: "local",
  roomCode: null,
  cameraCorner: 0,
  path: [],
  reticle: null,
  activePuzzle: null,
  toast: null,
  puzzleResult: null,
  assetDrawer: false,
  lobbyOpen: true,
  roomLoading: false,
  loadingMessage: "",
  loadingProgress: 0,
  socket: null,
  hint: null,
  hoverProp: null,
  audioMuted: false,
  audioVolume: 0.55,
  litProps: {},
  flareUntil: 0,
  flareReadyAt: 0,
  versusRivals: [],
  versusCountdownEndsAt: null,
  versusWinner: null,
  ghostTarget: null,
  hiscoreSubmitted: false,
  escapeTimeMs: null,
  account: null,
  authToken: getStoredToken(),
  lanternMarks: loadFreeMarks().lanternMarks,
  superiorStreak: loadFreeMarks().superiorStreak,
  hintsUsedThisRun: 0,
  hintLevel: 0,
  hintTargetPuzzleId: null,
  hintPropId: null,
  hintPenaltyMs: 0,
  chatLog: [],
  wrongStreak: 0,
  jumpscareReadyAt: 0,
  jumpscare: null,

  noteWrongAction: () => {
    const { lobbyOpen, roomLoading, jumpscare, jumpscareReadyAt, wrongStreak } = get();
    if (lobbyOpen || roomLoading || jumpscare) return;
    const now = Date.now();
    if (now < jumpscareReadyAt) {
      set({ wrongStreak: Math.min(wrongStreak + 1, JUMPSCARE_STREAK - 1) });
      return;
    }
    const next = wrongStreak + 1;
    if (next < JUMPSCARE_STREAK) {
      set({ wrongStreak: next });
      return;
    }
    const card = pickJumpscare(now);
    soundscape.unlock();
    // Sound starts in JumpScareOverlay on the same paint as the image (preloaded).
    set({
      wrongStreak: 0,
      jumpscare: { image: card.image, voice: card.voice, at: now },
      jumpscareReadyAt: now + JUMPSCARE_COOLDOWN_MS,
    });
  },

  noteGoodAction: () => set({ wrongStreak: 0 }),

  dismissJumpscare: () => set({ jumpscare: null }),

  setAppearance: (a) => {
    const appearance = { ...get().appearance, ...a };
    set({ appearance });
    // Autosave wardrobe edits into the active slot so reloads keep the look.
    upsertCharacter(appearance);
  },

  saveCharacter: () => {
    const saved = upsertCharacter(get().appearance);
    get().showToast(`Saved detective “${saved.name || "unnamed"}”`);
    return saved;
  },

  createCharacter: () => {
    const { appearance } = createSavedCharacter({ name: "" });
    set({ appearance });
    get().showToast("New detective — set a calling card and wardrobe");
  },

  loadCharacter: (id) => {
    const look = selectSavedCharacter(id);
    if (!look) {
      get().showToast("Detective not found.");
      return;
    }
    set({ appearance: look });
    get().showToast(`Loaded “${look.name || "unnamed"}”`);
  },

  removeCharacter: (id) => {
    const appearance = deleteSavedCharacter(id);
    set({ appearance });
    get().showToast("Detective retired from the ledger.");
  },

  listCharacters: () => loadRoster(),

  setDifficulty: (d) => set({ difficulty: d }),
  setMpSubMode: (m) => set({ mpSubMode: m }),

  hydrateAccount: async () => {
    const me = await fetchMe();
    if (me) {
      // Keep wardrobe from local save; only fill blank calling cards from the account.
      const look = get().appearance;
      const appearance = {
        ...look,
        name: (look.name || "").trim() || me.username.slice(0, 16),
      };
      upsertCharacter(appearance);
      set({
        account: me,
        authToken: getStoredToken(),
        lanternMarks: me.lanternMarks,
        superiorStreak: me.superiorStreak,
        appearance,
      });
    }
  },

  register: async (username, password) => {
    const account = await registerAccount(username, password);
    const appearance = {
      ...get().appearance,
      name: account.username.slice(0, 16),
    };
    upsertCharacter(appearance);
    set({
      account,
      authToken: getStoredToken(),
      lanternMarks: account.lanternMarks,
      superiorStreak: account.superiorStreak,
      appearance,
    });
  },

  login: async (username, password) => {
    const account = await loginAccount(username, password);
    const look = get().appearance;
    const appearance = {
      ...look,
      name: (look.name || "").trim() || account.username.slice(0, 16),
    };
    upsertCharacter(appearance);
    set({
      account,
      authToken: getStoredToken(),
      lanternMarks: account.lanternMarks,
      superiorStreak: account.superiorStreak,
      appearance,
    });
  },

  logout: () => {
    setStoredToken(null);
    const free = loadFreeMarks();
    set({
      account: null,
      authToken: null,
      lanternMarks: free.lanternMarks,
      superiorStreak: free.superiorStreak,
    });
  },

  playAsGuest: () => {
    setStoredToken(null);
    const free = loadFreeMarks();
    set({
      account: null,
      authToken: null,
      lanternMarks: free.lanternMarks,
      superiorStreak: free.superiorStreak,
    });
  },

  unlockAudio: () => soundscape.unlock(),
  setAudioMuted: (m) => {
    soundscape.setMuted(m);
    set({ audioMuted: m });
  },
  setAudioVolume: (v) => {
    soundscape.setVolume(v);
    set({ audioVolume: v, audioMuted: v <= 0.001 });
  },

  isPropIlluminated: (prop) => {
    const { state, litProps, flareUntil } = get();
    if (!state) return false;
    // Test kitchen is fully lit — never "too dark to inspect"
    if (state.layout.testKitchen) return true;
    const c = propCenter(prop);
    const players = Object.values(state.players).map((p) => ({ x: p.x, z: p.z }));
    const litCenters = state.layout.props
      .filter((p) => litProps[p.id])
      .map((p) => propCenter(p));
    return isPointIlluminated(c.x, c.z, { players, litCenters, flareUntil });
  },

  igniteProp: (propId) => {
    set((s) => ({ litProps: { ...s.litProps, [propId]: true } }));
    soundscape.play("success");
    get().noteGoodAction();
  },

  flareLantern: () => {
    const now = Date.now();
    const { flareReadyAt } = get();
    if (now < flareReadyAt) {
      get().showToast("Lantern flare recharging…");
      return;
    }
    soundscape.play("vial");
    set({
      flareUntil: now + FLARE_MS,
      flareReadyAt: now + FLARE_COOLDOWN_MS,
    });
    get().showToast("Lantern flare!");
  },

  setHoverProp: (p) => {
    const prev = get().hoverProp;
    if (p && (!prev || prev.id !== p.id) && !p.label.startsWith("Too dark")) {
      soundscape.play("ui_hover");
    }
    set({ hoverProp: p });
  },

  finishRoomLoad: () => set({ roomLoading: false, loadingMessage: "", loadingProgress: 100 }),

  startSolo: (theme, seed) => {
    soundscape.unlock();
    const appearance = resolvePlayerAppearance(get().appearance);
    if (appearance.name !== get().appearance.name) {
      set({ appearance });
    }
    set({
      roomLoading: true,
      loadingMessage: "Creating map & puzzles…",
      loadingProgress: 6,
      lobbyOpen: false,
      mode: "solo",
      playMode: "solo",
      state: null,
      path: [],
      reticle: null,
      activePuzzle: null,
      chatLog: [],
      wrongStreak: 0,
      jumpscare: null,
    });
    void (async () => {
      await yieldToPaint(2);
      set({ loadingMessage: "Carving chambers & footpaths…", loadingProgress: 22 });
      await yieldToPaint(1);
      const state = freshSoloState(theme, seed, get().difficulty);
      state.players.local!.appearance = appearance;
      set({ loadingMessage: "Furnishing the chamber…", loadingProgress: 48 });
      await yieldToPaint(1);
      await preloadRoomModels(
        state.layout.props.map((p) => p.kind === "chest" ? "/models/world/ward.glb" :
          worldOverrideUrl(p.assetRole || p.kind) ?? p.modelUrl),
        {
          concurrency: 8,
          limit: 56,
          onProgress: (done, total) => {
            set({
              loadingMessage: "Warming lamps & props…",
              loadingProgress: 48 + Math.floor((done / Math.max(1, total)) * 40),
            });
          },
        }
      );
      const litProps = seedAmbientLights(state.layout.props, !!state.layout.mood?.exterior);
      // Keep overlay up — RoomReadyGate clears it once the 3D chamber is actually rendering
      set({
        state,
        localPlayerId: "local",
        roomCode: null,
        litProps,
        flareUntil: 0,
        flareReadyAt: 0,
        versusRivals: [],
        versusCountdownEndsAt: null,
        versusWinner: null,
        hiscoreSubmitted: false,
        escapeTimeMs: null,
        hintsUsedThisRun: 0,
        hintLevel: 0,
        hintTargetPuzzleId: null,
        hintPropId: null,
        hintPenaltyMs: 0,
        loadingMessage: "Entering the chamber…",
        loadingProgress: 92,
        roomLoading: true,
      });
    })();
  },

  startTestKitchen: () => {
    soundscape.unlock();
    const appearance = resolvePlayerAppearance(get().appearance);
    if (appearance.name !== get().appearance.name) {
      set({ appearance });
    }
    set({
      roomLoading: true,
      loadingMessage: "Creating map & puzzles…",
      loadingProgress: 10,
      lobbyOpen: false,
      state: null,
      wrongStreak: 0,
      jumpscare: null,
    });
    void (async () => {
      await yieldToPaint(2);
      const state = freshTestKitchenState();
      state.players.local!.appearance = appearance;
      const litProps: Record<string, true> = {};
      for (const p of state.layout.props) {
        if (isIgnitable(p)) litProps[p.id] = true;
      }
      set({ loadingMessage: "Warming every mechanism…", loadingProgress: 55 });
      await preloadRoomModels(
        state.layout.props.map((p) => p.kind === "chest" ? "/models/world/ward.glb" :
          worldOverrideUrl(p.assetRole || p.kind) ?? p.modelUrl),
        { concurrency: 8, limit: 48 }
      );
      set({
        mode: "solo",
        playMode: "solo",
        state,
        localPlayerId: "local",
        roomCode: null,
        path: [],
        reticle: null,
        activePuzzle: null,
        hint: null,
        litProps,
        flareUntil: Date.now() + 60 * 60 * 1000,
        flareReadyAt: 0,
        versusRivals: [],
        versusCountdownEndsAt: null,
        versusWinner: null,
        hiscoreSubmitted: false,
        escapeTimeMs: null,
        hintsUsedThisRun: 0,
        hintLevel: 0,
        hintTargetPuzzleId: null,
        hintPropId: null,
        hintPenaltyMs: 0,
        chatLog: [],
        loadingMessage: "Entering the chamber…",
        loadingProgress: 92,
        roomLoading: true,
      });
      get().showToast("QA Test Kitchen — all puzzles, full light");
    })();
  },

  competeOnSeed: (opts) => {
    const { seed, difficulty, theme, as, ghostName, ghostTimeMs } = opts;
    set({ difficulty });
    if (ghostName && ghostTimeMs != null) {
      set({ ghostTarget: { name: ghostName, timeMs: ghostTimeMs } });
    } else {
      set({ ghostTarget: null });
    }
    if (as === "solo") {
      get().startSolo(theme, seed);
      return;
    }
    get().createCoop({ playMode: as, theme, seed });
  },

  regen: (theme) => {
    const { mode, socket, roomCode, difficulty } = get();
    set({
      hintsUsedThisRun: 0,
      hintLevel: 0,
      hintTargetPuzzleId: null,
      hintPropId: null,
      hintPenaltyMs: 0,
      hint: null,
    });
    if (isMultiplayerMode(mode) && socket && roomCode) {
      socket.emit("msg", { type: "regen", theme, difficulty });
      return;
    }
    get().startSolo(theme);
  },

  rotateCamera: (dir) => set((s) => ({ cameraCorner: (s.cameraCorner + dir + 4) % 4 })),

  clickTile: (x, z) => {
    const { state, localPlayerId } = get();
    if (!state) return;
    const me = state.players[localPlayerId];
    if (!me) return;
    const grid = gridFor(state);
    const path = findPath(grid, { x: Math.round(me.x), z: Math.round(me.z) }, { x, z });
    if (!path.length) {
      get().showToast("No path.");
      return;
    }
    set({ path, reticle: { x, z }, activePuzzle: null });
  },

  clickProp: (prop) => {
    const { state, localPlayerId, litProps } = get();
    if (!state) return;
    if (prop.taken) {
      get().showToast("Already taken.");
      get().noteWrongAction();
      return;
    }
    const ignitable = isIgnitable(prop);
    // Decorative furniture / dead ends still count as “wrong” clicks toward the scare
    if (!prop.interactive && !ignitable) {
      soundscape.unlock();
      soundscape.play("fail");
      get().noteWrongAction();
      get().showToast("Nothing useful here…");
      return;
    }

    if (!get().isPropIlluminated(prop)) {
      get().showToast("Too dark to inspect — walk closer with your lantern");
      get().noteWrongAction();
      return;
    }

    // Light wall sconces / candelabras permanently
    if (ignitable && !litProps[prop.id]) {
      get().igniteProp(prop.id);
      if (!prop.interactive || !prop.puzzleId) return;
    }

    if (!prop.interactive) return;

    soundscape.unlock();
    soundscape.play("ui_click");
    const me = state.players[localPlayerId];
    if (!me) return;
    const grid = gridFor(state);
    const stand = adjacentStandTile(grid, prop, { x: Math.round(me.x), z: Math.round(me.z) });
    if (!stand) {
      get().showToast("Cannot reach.");
      get().noteWrongAction();
      return;
    }
    get().noteGoodAction();
    const from = { x: Math.round(me.x), z: Math.round(me.z) };
    const path = findPath(grid, from, stand);
    const activePuzzle = prop.puzzleId
      ? { puzzleId: prop.puzzleId, propId: prop.id, label: prop.label }
      : null;
    const kind = activePuzzle ? state.puzzles[activePuzzle.puzzleId]?.kind : undefined;
    if (kind === "inspect_clue") soundscape.play("parchment");
    else if (kind === "gear_network") soundscape.play("gear");
    else if (kind === "combo_safe") soundscape.play("tumbler");
    else if (kind === "music_sequence") soundscape.play("organ_note");
    else if (kind === "color_mix" || kind === "gas_valve") soundscape.play("vial");
    // Push crates: walk beside and grip — D-pad / arrows slide (push, pull, strafe)
    if (kind === "push_crate" && activePuzzle) {
      set({ path, reticle: stand, activePuzzle });
      if (from.x === stand.x && from.z === stand.z) {
        get().showToast("Grip the crate — ↑↓←→ to slide (push or pull)");
      }
      return;
    }

    set({ path, reticle: stand, activePuzzle });

    const alreadyThere = from.x === stand.x && from.z === stand.z;
    if (alreadyThere && activePuzzle) {
      const puzzle = state.puzzles[activePuzzle.puzzleId];
      if (
        puzzle &&
        (puzzle.kind === "inspect_clue" ||
          puzzle.kind === "exit_door" ||
          puzzle.kind === "dual_plates" ||
          puzzle.kind === "dual_levers" ||
          puzzle.kind === "item_combine" ||
          puzzle.kind === "interior_lock" ||
          puzzle.kind === "world_pickup" ||
          puzzle.kind === "deliver_item")
      ) {
        queueMicrotask(() => get().submitPuzzle({}));
      }
    }
  },

  releaseCrate: () => {
    const { activePuzzle, state } = get();
    if (!activePuzzle || !state) return;
    if (state.puzzles[activePuzzle.puzzleId]?.kind !== "push_crate") return;
    set({ activePuzzle: null });
    get().showToast("Released the crate.");
  },

  shoveCrate: (propId, dirArg) => {
    const { state, localPlayerId, mode, socket, activePuzzle } = get();
    if (!state) return;
    const prop = state.layout.props.find((p) => p.id === propId);
    if (!prop || (!prop.pushable && prop.puzzleId !== "push_crate")) {
      get().showToast("Nothing to slide.");
      return;
    }
    const me = state.players[localPlayerId];
    if (!me) return;
    const dir = dirArg ?? pushDirFromPlayer(me, prop);
    if (!dir) {
      get().showToast("Stand beside the crate, then use ↑↓←→.");
      return;
    }
    const puzzleId = prop.puzzleId || "push_crate";
    // Keep grip UI open
    const grip =
      activePuzzle?.propId === propId
        ? activePuzzle
        : { puzzleId, propId: prop.id, label: prop.label };

    if (isMultiplayerMode(mode) && socket) {
      socket.emit("msg", { type: "puzzle_input", puzzleId, input: { dir } });
      set({ activePuzzle: grip });
      return;
    }
    const result = applyPuzzleInput(structuredClone(state), puzzleId, { dir }, {
      playerCount: Object.keys(state.players).length,
      playerId: localPlayerId,
      propId: prop.id,
    });
    const puzzle = result.state.puzzles[puzzleId];
    if (result.ok) {
      soundscape.play(puzzle?.solved ? "success" : "ui_click");
      get().noteGoodAction();
    } else {
      soundscape.play("fail");
      get().noteWrongAction();
    }
    set({
      state: result.state,
      toast: result.message,
      activePuzzle: puzzle?.solved ? null : grip,
      path: [],
      reticle: null,
      puzzleResult: puzzle?.solved ? { ok: true, message: result.message } : null,
    });
    setTimeout(() => set({ toast: null }), 1200);
    if (puzzle?.solved) setTimeout(() => set({ puzzleResult: null }), 3200);
  },

  submitPuzzle: (input) => {
    const { state, activePuzzle, mode, socket, localPlayerId } = get();
    if (!state || !activePuzzle) return;
    if (isMultiplayerMode(mode) && socket) {
      socket.emit("msg", {
        type: "puzzle_input",
        puzzleId: activePuzzle.puzzleId,
        input,
      });
      const kind = state.puzzles[activePuzzle.puzzleId]?.kind;
      // Keep push pad open while waiting for server state (crate slides live via broadcast)
      if (kind === "inspect_clue" || kind === "push_crate") return;
      set({
        activePuzzle: null,
        puzzleResult: { ok: true, message: "Mechanism engaged…" },
      });
      setTimeout(() => set({ puzzleResult: null }), 2800);
      return;
    }
    const playerCount = Object.keys(state.players).length;
    const result = applyPuzzleInput(structuredClone(state), activePuzzle.puzzleId, input, {
      playerCount,
      playerId: localPlayerId,
      propId: activePuzzle.propId,
    });
    const puzzle = result.state.puzzles[activePuzzle.puzzleId];
    const pushPartial =
      result.ok && puzzle?.kind === "push_crate" && !puzzle.solved;
    const keepOpen =
      (result.ok && puzzle?.kind === "inspect_clue") || pushPartial;
    if (result.state.escaped) soundscape.play("escape");
    else if (result.ok && puzzle?.kind === "combo_safe") soundscape.play("safe_open");
    else if (result.ok && !pushPartial) soundscape.play("success");
    else if (!result.ok) soundscape.play("fail");
    if (result.ok) get().noteGoodAction();
    else get().noteWrongAction();
    let escapeTimeMs: number | null = get().escapeTimeMs;
    if (result.state.escaped && mode === "solo" && !get().state?.escaped) {
      const penalty = get().hintPenaltyMs;
      escapeTimeMs = Math.max(0, Date.now() - result.state.startedAt) + penalty;
      set({ hiscoreSubmitted: false });
      postSoloHiscore(result.state, get().appearance.name, penalty);
      void bankClearRewards();
    }
    set({
      state: result.state,
      toast: result.message,
      activePuzzle: keepOpen ? activePuzzle : null,
      puzzleResult: keepOpen || pushPartial
        ? null
        : { ok: result.ok, message: result.message || (result.ok ? "Solved!" : "That isn't right.") },
      escapeTimeMs,
    });
    setTimeout(() => set({ toast: null }), 2200);
    if (!keepOpen) setTimeout(() => set({ puzzleResult: null }), 3200);
  },

  closePuzzle: () => set({ activePuzzle: null }),
  clearPuzzleResult: () => set({ puzzleResult: null }),

  chat: (text) => {
    const trimmed = text.trim().slice(0, 80);
    if (!trimmed) return;
    const { mode, socket, state, localPlayerId, chatLog } = get();
    if (!state) return;
    const me = state.players[localPlayerId];
    const name = me?.appearance.name || "Investigator";
    const at = Date.now();
    const entry = {
      id: `${localPlayerId}-${at}`,
      name,
      text: trimmed,
      at,
    };
    const log = [...chatLog, entry].slice(-40);

    if (isMultiplayerMode(mode) && socket) {
      // Optimistic local bubble + log; server state will refresh bubble for everyone
      const next = structuredClone(state);
      const local = next.players[localPlayerId];
      if (local) local.bubble = { text: trimmed, at };
      set({ state: next, chatLog: log });
      socket.emit("msg", { type: "chat", text: trimmed });
      return;
    }
    const next = structuredClone(state);
    const local = next.players[localPlayerId];
    if (local) local.bubble = { text: trimmed, at };
    set({ state: next, chatLog: log });
  },

  emote: (e) => {
    const { mode, socket, state, localPlayerId } = get();
    if (!state) return;
    if (isMultiplayerMode(mode) && socket) {
      socket.emit("msg", { type: "emote", emote: e });
      return;
    }
    const next = structuredClone(state);
    const me = next.players[localPlayerId];
    // Emotes are avatar animations only — no giant *points* speech bubble
    if (me) me.bubble = { text: "", emote: e, at: Date.now() };
    const rite = tryEmoteRites(next, e, localPlayerId);
    if (rite?.ok && rite.state.puzzles.emote_rite?.solved) {
      soundscape.play("success");
      set({
        state: rite.state,
        toast: rite.message,
        activePuzzle: null,
        puzzleResult: { ok: true, message: rite.message },
      });
      setTimeout(() => set({ toast: null }), 2200);
      setTimeout(() => set({ puzzleResult: null }), 3200);
      return;
    }
    set({ state: next });
  },

  showToast: (msg) => {
    set({ toast: msg });
    setTimeout(() => set({ toast: null }), 2200);
  },

  setAssetDrawer: (v) => set({ assetDrawer: v }),
  setLobbyOpen: (v) => set({ lobbyOpen: v }),

  lanternHint: () => {
    void (async () => {
      const { state, hintTargetPuzzleId, hintLevel, authToken, lanternMarks } = get();
      if (!state) return;
      const unsolved = Object.values(state.puzzles).filter(
        (p) =>
          !p.solved &&
          (p.minPlayers ?? 1) < 2 &&
          p.id !== "red_herring" && p.id !== "ward_receipts" && p.id !== "ward_register" &&
          p.kind !== "exit_door"
      );
      const frontier = unsolved.filter(
        (p) => !(p.dependsOn ?? []).some((id) => !state.puzzles[id]?.solved)
      );
      const next = frontier[0] ?? unsolved[0];
      if (!next) {
        const exit = state.puzzles.exit;
        const exitProp = state.layout.props.find((p) => p.puzzleId === "exit" || p.kind === "door");
        if (exit && !exit.solved) {
          const need = exit.requiresItemId?.replace(/_/g, " ") ?? "the exit key";
          set({
            hint: `All mechanisms rest. Bring ${need} to the iron door.`,
            hintPropId: exitProp?.id ?? null,
            hintLevel: 1,
            hintTargetPuzzleId: "exit",
          });
        } else {
          set({ hint: "All required mysteries are settled.", hintPropId: null });
        }
        setTimeout(() => set({ hint: null }), 6000);
        return;
      }

      const sameTarget = hintTargetPuzzleId === next.id;
      const nextLevel = sameTarget ? Math.min(3, hintLevel + 1) : 1;

      // Charge marks + time on every hint press
      if (authToken) {
        try {
          const account = await spendHintRemote();
          set({
            account,
            lanternMarks: account.lanternMarks,
            superiorStreak: account.superiorStreak,
          });
        } catch (e) {
          get().showToast(e instanceof Error ? e.message : "Need more Lantern Marks");
          return;
        }
      } else {
        const spent = spendHintLocal(lanternMarks);
        if (!spent.ok) {
          get().showToast(spent.error);
          return;
        }
        saveFreeMarks(spent.lanternMarks, get().superiorStreak);
        set({ lanternMarks: spent.lanternMarks });
      }

      const prop =
        state.layout.props.find((p) => p.puzzleId === next.id && !p.taken) ??
        state.layout.props.find((p) => p.interactive && p.puzzleId === next.id);

      let text: string;
      if (nextLevel === 1) {
        if (next.requiresItemId && !state.inventory.includes(next.requiresItemId)) {
          text = `"${next.label}" waits — gather ${next.requiresItemId.replace(/_/g, " ")} first.`;
        } else if (next.clueText) {
          text = next.clueText;
        } else {
          text = `A mechanism stirs near "${next.label}".`;
        }
      } else if (nextLevel === 2) {
        text = `Lantern marks the prop: "${next.label}". Follow the brass arrow. (−${HINT_COST} marks, +30s)`;
      } else {
        text = `Stand at "${next.label}" and interact — that lock yields next. (−${HINT_COST} marks, +30s)`;
      }

      set({
        hint: text,
        hintLevel: nextLevel,
        hintTargetPuzzleId: next.id,
        hintPropId: prop?.id ?? null,
        hintsUsedThisRun: get().hintsUsedThisRun + 1,
        hintPenaltyMs: get().hintPenaltyMs + HINT_TIME_PENALTY_MS,
      });
      get().showToast(`Hint ${nextLevel}/3 · −${HINT_COST} Lantern Marks · +30s`);
      setTimeout(() => set({ hint: null }), 8000);
    })();
  },

  createCoop: (opts) => {
    const socket = ensureSocket();
    const playMode = opts?.playMode ?? get().mpSubMode;
    const appearance = resolvePlayerAppearance(get().appearance);
    set({ appearance });
    socket.emit("msg", {
      type: "create_room",
      appearance,
      difficulty: get().difficulty,
      theme: opts?.theme,
      playMode,
      seed: opts?.seed,
    });
  },

  emitVersusReady: () => {
    const { socket, playMode } = get();
    if (playMode !== "versus" || !socket) return;
    socket.emit("msg", { type: "versus_ready" });
  },

  joinCoop: (code) => {
    const socket = ensureSocket();
    const appearance = resolvePlayerAppearance(get().appearance);
    set({ appearance });
    socket.emit("msg", {
      type: "join_room",
      code: code.toUpperCase(),
      appearance,
    });
  },

  leaveCoop: () => {
    const { socket } = get();
    socket?.emit("msg", { type: "leave_room" });
    set({
      mode: "lobby",
      playMode: "solo",
      state: null,
      roomCode: null,
      lobbyOpen: true,
      roomLoading: false,
      loadingMessage: "",
      loadingProgress: 0,
      path: [],
      versusRivals: [],
      versusCountdownEndsAt: null,
      versusWinner: null,
    });
  },

  tickMove: (dt) => {
    const { path, state, localPlayerId, mode, socket, activePuzzle } = get();
    if (!state || !path.length) return;
    const me = state.players[localPlayerId];
    if (!me) return;
    const speed = 3.2;
    let remain = speed * dt;
    const nextPath = [...path];
    let x = me.x;
    let z = me.z;
    let facing = me.facing;
    let yaw = me.yaw ?? (facing * Math.PI) / 2;

    while (remain > 0 && nextPath.length) {
      const target = nextPath[0]!;
      const dx = target.x - x;
      const dz = target.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.001) {
        nextPath.shift();
        continue;
      }
      // Smooth 8-dir facing via atan2 (diagonal + cardinal)
      yaw = yawToward({ x, z }, target);
      facing = facingToward({ x, z }, target);
      if (dist <= remain) {
        x = target.x;
        z = target.z;
        remain -= dist;
        nextPath.shift();
      } else {
        x += (dx / dist) * remain;
        z += (dz / dist) * remain;
        remain = 0;
      }
    }

    // Movement only changes one player. Preserve layout identity so walking
    // doesn't rebuild the floor atlas or restart its texture fetch each frame.
    const next = { ...state, players: { ...state.players } };
    const moving = nextPath.length > 0;
    next.players[localPlayerId] = { ...me, x, z, facing, yaw, moving };
    const arrived = nextPath.length === 0;
    soundscape.footstep(dt, moving || path.length > 0);
    set({ state: next, path: nextPath });

    if (arrived && isMultiplayerMode(mode) && socket) {
      socket.emit("msg", { type: "move_to", x: Math.round(x), z: Math.round(z), facing });
    }

    if (arrived && activePuzzle) {
      const puzzle = next.puzzles[activePuzzle.puzzleId];
      if (!puzzle) {
        set({ activePuzzle: null });
        return;
      }
      if (puzzle.kind === "push_crate") {
        // Arrived beside crate — grip only; wait for arrow / D-pad
        get().showToast("Grip the crate — ↑↓←→ to slide (push or pull)");
        return;
      }
      if (
        puzzle.kind === "inspect_clue" ||
        puzzle.kind === "exit_door" ||
        puzzle.kind === "dual_plates" ||
        puzzle.kind === "dual_levers" ||
        puzzle.kind === "item_combine" ||
        puzzle.kind === "interior_lock" ||
        puzzle.kind === "world_pickup" ||
        puzzle.kind === "deliver_item"
      ) {
        get().submitPuzzle({});
      }
    }
  },
}));

export function newRoomPreview(theme?: RoomTheme) {
  return createRuntime(generateRoom(theme));
}
