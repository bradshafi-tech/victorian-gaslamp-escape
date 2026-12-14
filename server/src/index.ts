import cors from "cors";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import {
  applyPuzzleInput,
  createRuntime,
  generateRoom,
  roomCode,
  tryEmoteRites,
  type ClientToServer,
  type PlayerAppearance,
  type PlayerPublic,
  type PropDef,
  type RoomRuntimeState,
  type Difficulty,
  type RoomTheme,
  type VersusRivalProgress,
} from "@victorian/shared";
import { searchPolyPizza, downloadAndCache } from "./assets";
import {
  addHiscore,
  applyVersusRatings,
  categoryLeaderboard,
  featuredSeeds,
  mapLeaderboard,
  versusChampions,
} from "./leaderboardStore";
import {
  accountByToken,
  awardClear,
  HINT_COST,
  loginAccount,
  registerAccount,
  trySpendHintMarks,
} from "./accountStore";

const PORT = Number(process.env.PORT || 8788);

type PlayMode = "coop" | "versus";

type Room = {
  code: string;
  hostId: string;
  playMode: PlayMode;
  difficulty: Difficulty;
  theme?: RoomTheme;
  seed: number;
  /** Shared co-op chamber */
  state: RoomRuntimeState;
  /** Versus: isolated parallel runtimes per socket id */
  versusStates: Record<string, RoomRuntimeState>;
  versusStartedAt: number | null;
  versusCountdownEndsAt: number | null;
  versusWinnerId: string | null;
  ready: Set<string>;
};

const rooms = new Map<string, Room>();
const socketRoom = new Map<string, string>();

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

app.post("/api/auth/register", (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  const result = registerAccount(String(username ?? ""), String(password ?? ""));
  if (!result.ok) return res.status(400).json({ error: result.error });
  res.json({ account: result.account, token: result.token, hintCost: HINT_COST });
});

app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  const result = loginAccount(String(username ?? ""), String(password ?? ""));
  if (!result.ok) return res.status(401).json({ error: result.error });
  res.json({ account: result.account, token: result.token, hintCost: HINT_COST });
});

app.get("/api/auth/me", (req, res) => {
  const token = String(req.headers["x-auth-token"] || req.query.token || "");
  const account = accountByToken(token);
  if (!account) return res.status(401).json({ error: "Not signed in." });
  res.json({ account, hintCost: HINT_COST });
});

app.post("/api/marks/hint", (req, res) => {
  const token = String(req.headers["x-auth-token"] || req.body?.token || "");
  const result = trySpendHintMarks(token);
  if (!result.ok) return res.status(400).json({ error: result.error });
  res.json({ account: result.account, hintCost: HINT_COST });
});

app.post("/api/marks/clear", (req, res) => {
  const token = String(req.headers["x-auth-token"] || req.body?.token || "");
  const hintsUsed = Math.max(0, Number(req.body?.hintsUsed ?? 0));
  const result = awardClear(token, { hintsUsed });
  if (!result) return res.status(401).json({ error: "Sign in to bank Lantern Marks." });
  res.json({
    account: result.account,
    gained: result.gained,
    superior: result.superior,
    hintCost: HINT_COST,
  });
});

app.get("/api/hiscores/map/:seedKey", (req, res) => {
  const seedKey = decodeURIComponent(req.params.seedKey);
  res.json({ seedKey, records: mapLeaderboard(seedKey, 25) });
});

app.get("/api/hiscores", (req, res) => {
  const category = String(req.query.category || "solo") as "solo" | "group" | "versus";
  const difficulty = req.query.difficulty
    ? (String(req.query.difficulty) as Difficulty)
    : undefined;
  if (category === "versus" && req.query.view === "ratings") {
    return res.json({ champions: versusChampions(25) });
  }
  res.json({
    category,
    records: categoryLeaderboard(category, { difficulty, limit: 25 }),
  });
});

app.get("/api/hiscores/featured", (_req, res) => {
  res.json({ featured: featuredSeeds(12) });
});

app.post("/api/hiscores", (req, res) => {
  try {
    const body = req.body as {
      seed?: number;
      difficulty?: Difficulty;
      theme?: RoomTheme;
      category?: "solo" | "group" | "versus";
      players?: string[];
      timeMs?: number;
    };
    if (
      body.seed == null ||
      !body.difficulty ||
      !body.theme ||
      !body.category ||
      !Array.isArray(body.players) ||
      body.timeMs == null
    ) {
      return res.status(400).json({ error: "missing fields" });
    }
    const rec = addHiscore({
      seed: body.seed,
      difficulty: body.difficulty,
      theme: body.theme,
      category: body.category,
      players: body.players,
      timeMs: body.timeMs,
    });
    res.json({ ok: true, record: rec });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "save failed" });
  }
});

app.get("/api/assets/search", async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    if (!q) return res.status(400).json({ error: "q required" });
    const results = await searchPolyPizza(q);
    res.json({ results });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "search failed" });
  }
});

app.post("/api/assets/fetch", async (req, res) => {
  try {
    const { id, download, name } = req.body as {
      id?: string;
      download?: string;
      name?: string;
    };
    if (!download || !id) return res.status(400).json({ error: "id and download required" });
    const cached = await downloadAndCache(id, download, name || id);
    res.json({ ok: true, ...cached });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "fetch failed" });
  }
});

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*" },
});

function defaultAppearance(): PlayerAppearance {
  const coats = ["#2c1810", "#1e3a5f", "#3d1f1f", "#2f4f2f"];
  return {
    name: `Investigator #${100 + Math.floor(Math.random() * 900)}`,
    coat: coats[Math.floor(Math.random() * coats.length)]!,
    hat: "#111111",
    hair: "#3a2a1a",
    hatStyle: "none",
    body: Math.random() < 0.5 ? "male" : "female",
  };
}

function playerState(room: Room, socketId: string): RoomRuntimeState | null {
  if (room.playMode === "versus") return room.versusStates[socketId] ?? null;
  return room.state;
}

function broadcastState(code: string, socketId?: string) {
  const room = rooms.get(code);
  if (!room) return;
  if (room.playMode === "versus") {
    if (socketId) {
      const st = room.versusStates[socketId];
      if (st) io.sockets.sockets.get(socketId)?.emit("msg", { type: "state", state: st });
    } else {
      for (const id of Object.keys(room.versusStates)) {
        const st = room.versusStates[id];
        if (st) io.sockets.sockets.get(id)?.emit("msg", { type: "state", state: st });
      }
    }
    broadcastVersusProgress(code);
    return;
  }
  io.to(code).emit("msg", { type: "state", state: room.state });
}

function rivalSnapshot(room: Room): VersusRivalProgress[] {
  const rivals: VersusRivalProgress[] = [];
  for (const [id, st] of Object.entries(room.versusStates)) {
    const puzzles = Object.values(st.puzzles);
    const solvable = puzzles.filter((p) => p.kind !== "exit_door");
    const solved = solvable.filter((p) => p.solved).length;
    const cluesTotal = solvable.filter((p) => p.kind === "inspect_clue").length || 3;
    const clues = solvable.filter((p) => p.kind === "inspect_clue" && p.solved).length;
    const name = st.players[id]?.appearance.name ?? "Rival";
    rivals.push({
      playerId: id,
      name,
      clues,
      cluesTotal,
      solvedPct: solvable.length ? Math.round((solved / solvable.length) * 100) : 0,
      escaped: st.escaped,
      elapsedMs:
        st.escaped && room.versusStartedAt
          ? Math.max(0, Date.now() - room.versusStartedAt)
          : undefined,
    });
  }
  return rivals;
}

function broadcastVersusProgress(code: string) {
  const room = rooms.get(code);
  if (!room || room.playMode !== "versus") return;
  io.to(code).emit("msg", { type: "versus_progress", rivals: rivalSnapshot(room) });
}

function cloneLayoutForVersus(seed: number, difficulty: Difficulty, theme?: RoomTheme) {
  return generateRoom({
    seed,
    difficulty,
    theme,
    versusMode: true,
    coopMode: false,
  });
}

function startVersusCountdown(code: string) {
  const room = rooms.get(code);
  if (!room || room.playMode !== "versus") return;
  const endsAt = Date.now() + 3000;
  room.versusCountdownEndsAt = endsAt;
  io.to(code).emit("msg", { type: "versus_countdown", endsAt });
  setTimeout(() => {
    const r = rooms.get(code);
    if (!r || r.playMode !== "versus") return;
    const startedAt = Date.now();
    r.versusStartedAt = startedAt;
    r.versusCountdownEndsAt = null;
    for (const st of Object.values(r.versusStates)) {
      st.startedAt = startedAt;
      st.escaped = false;
    }
    io.to(code).emit("msg", { type: "versus_go", startedAt });
    broadcastVersusProgress(code);
  }, 3000);
}

io.on("connection", (socket) => {
  socket.on("msg", (raw: ClientToServer) => {
    try {
      handle(socket.id, raw);
    } catch (e) {
      socket.emit("msg", {
        type: "error",
        message: e instanceof Error ? e.message : "error",
      });
    }
  });

  socket.on("disconnect", () => {
    const code = socketRoom.get(socket.id);
    if (!code) return;
    const room = rooms.get(code);
    socketRoom.delete(socket.id);
    if (!room) return;
    delete room.state.players[socket.id];
    delete room.versusStates[socket.id];
    room.ready.delete(socket.id);
    if (!Object.keys(room.state.players).length && !Object.keys(room.versusStates).length) {
      rooms.delete(code);
      return;
    }
    broadcastState(code);
  });
});

function handle(socketId: string, msg: ClientToServer) {
  if (msg.type === "create_room") {
    let code = roomCode();
    while (rooms.has(code)) code = roomCode();
    const appearance = { ...defaultAppearance(), ...msg.appearance };
    const difficulty = (msg.difficulty || "apprentice") as Difficulty;
    const playMode: PlayMode = msg.playMode === "versus" ? "versus" : "coop";
    const seed = msg.seed ?? Math.floor(Math.random() * 1_000_000);
    const layout =
      playMode === "versus"
        ? cloneLayoutForVersus(seed, difficulty, msg.theme)
        : generateRoom({
            theme: msg.theme,
            difficulty,
            seed,
            coopMode: true,
          });

    const state = createRuntime(layout, { id: socketId, appearance });
    const versusStates: Record<string, RoomRuntimeState> = {};
    if (playMode === "versus") {
      versusStates[socketId] = createRuntime(structuredClone(layout), {
        id: socketId,
        appearance,
      });
    }

    rooms.set(code, {
      code,
      hostId: socketId,
      playMode,
      difficulty,
      theme: msg.theme,
      seed: layout.seed,
      state,
      versusStates,
      versusStartedAt: null,
      versusCountdownEndsAt: null,
      versusWinnerId: null,
      ready: new Set(),
    });
    socketRoom.set(socketId, code);
    const sock = io.sockets.sockets.get(socketId);
    sock?.join(code);
    const emitState = playMode === "versus" ? versusStates[socketId]! : state;
    sock?.emit("msg", {
      type: "room_created",
      code,
      state: emitState,
      playerId: socketId,
      playMode,
    });
    return;
  }

  if (msg.type === "join_room") {
    const code = msg.code.toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      io.sockets.sockets.get(socketId)?.emit("msg", {
        type: "error",
        message: "Room not found.",
      });
      return;
    }
    const count =
      room.playMode === "versus"
        ? Object.keys(room.versusStates).length
        : Object.keys(room.state.players).length;
    if (count >= 6) {
      io.sockets.sockets.get(socketId)?.emit("msg", {
        type: "error",
        message: "Room full (max 6).",
      });
      return;
    }
    const appearance = msg.appearance || defaultAppearance();
    if (room.playMode === "versus") {
      const layout = cloneLayoutForVersus(room.seed, room.difficulty, room.theme);
      room.versusStates[socketId] = createRuntime(layout, { id: socketId, appearance });
      // Mirror roster on lobby state for HUD names
      room.state.players[socketId] = {
        id: socketId,
        appearance,
        x: layout.spawn.x,
        z: layout.spawn.z,
        facing: 0,
      };
    } else {
      room.state.players[socketId] = {
        id: socketId,
        appearance,
        x: room.state.layout.spawn.x,
        z: room.state.layout.spawn.z,
        facing: 0,
      };
    }
    socketRoom.set(socketId, code);
    io.sockets.sockets.get(socketId)?.join(code);
    const emitState =
      room.playMode === "versus" ? room.versusStates[socketId]! : room.state;
    io.sockets.sockets.get(socketId)?.emit("msg", {
      type: "room_joined",
      code,
      state: emitState,
      playerId: socketId,
      playMode: room.playMode,
    });
    broadcastState(code);
    return;
  }

  const code = socketRoom.get(socketId);
  if (!code) return;
  const room = rooms.get(code);
  if (!room) return;

  if (msg.type === "leave_room") {
    delete room.state.players[socketId];
    delete room.versusStates[socketId];
    room.ready.delete(socketId);
    socketRoom.delete(socketId);
    io.sockets.sockets.get(socketId)?.leave(code);
    if (!Object.keys(room.state.players).length && !Object.keys(room.versusStates).length) {
      rooms.delete(code);
    } else broadcastState(code);
    return;
  }

  if (msg.type === "versus_ready") {
    if (room.playMode !== "versus") return;
    room.ready.add(socketId);
    const need = Object.keys(room.versusStates).length;
    if (need >= 2 && room.ready.size >= need && !room.versusStartedAt) {
      startVersusCountdown(code);
    }
    return;
  }

  if (msg.type === "submit_hiscore") {
    const st = playerState(room, socketId);
    if (!st) return;
    const layout = st.layout;
    const rec = addHiscore({
      seed: layout.seed,
      difficulty: layout.difficulty,
      theme: layout.theme,
      category: msg.category,
      players: msg.players,
      timeMs: msg.timeMs,
    });
    io.sockets.sockets.get(socketId)?.emit("msg", { type: "hiscore_saved", id: rec.id });
    return;
  }

  const state = playerState(room, socketId);
  if (!state) return;
  const player = state.players[socketId];
  if (!player) return;

  // Versus: block interactions until GO
  if (
    room.playMode === "versus" &&
    !room.versusStartedAt &&
    (msg.type === "move_to" || msg.type === "interact" || msg.type === "puzzle_input")
  ) {
    io.sockets.sockets.get(socketId)?.emit("msg", {
      type: "error",
      message: "Wait for the 3-2-1-GO countdown.",
    });
    return;
  }

  if (msg.type === "move_to") {
    player.x = msg.x;
    player.z = msg.z;
    if (msg.facing !== undefined) player.facing = msg.facing;
    broadcastState(code, socketId);
    return;
  }

  if (msg.type === "chat") {
    const text = String(msg.text || "").slice(0, 120);
    player.bubble = { text, at: Date.now() };
    io.to(code).emit("msg", { type: "chat", playerId: socketId, text });
    broadcastState(code, socketId);
    return;
  }

  if (msg.type === "emote") {
    player.bubble = { text: "", emote: msg.emote, at: Date.now() };
    io.to(code).emit("msg", {
      type: "chat",
      playerId: socketId,
      text: "",
      emote: msg.emote,
    });
    const rite = tryEmoteRites(state, msg.emote, socketId);
    if (rite) {
      if (room.playMode === "versus") room.versusStates[socketId] = rite.state;
      else room.state = rite.state;
      maybeFinishVersus(code, socketId, rite.state);
    }
    broadcastState(code, socketId);
    return;
  }

  if (msg.type === "interact") {
    const prop = state.layout.props.find((pr: PropDef) => pr.id === msg.propId);
    if (!prop?.puzzleId) return;
    const playerCount =
      room.playMode === "versus" ? 1 : Object.keys(room.state.players).length;
    const result = applyPuzzleInput(state, prop.puzzleId, {}, {
      playerCount,
      playerId: socketId,
      propId: prop.id,
    });
    if (room.playMode === "versus") room.versusStates[socketId] = result.state;
    else room.state = result.state;
    maybeFinishVersus(code, socketId, result.state);
    broadcastState(code, socketId);
    return;
  }

  if (msg.type === "puzzle_input") {
    const playerCount =
      room.playMode === "versus" ? 1 : Object.keys(room.state.players).length;
    const result = applyPuzzleInput(state, msg.puzzleId, msg.input, {
      playerCount,
      playerId: socketId,
    });
    if (room.playMode === "versus") room.versusStates[socketId] = result.state;
    else room.state = result.state;
    maybeFinishVersus(code, socketId, result.state);
    // Co-op group hiscore on shared escape
    if (room.playMode === "coop" && result.state.escaped) {
      const names = Object.values(result.state.players).map((p) => p.appearance.name);
      addHiscore({
        seed: result.state.layout.seed,
        difficulty: result.state.layout.difficulty,
        theme: result.state.layout.theme,
        category: "group",
        players: names,
        timeMs: Date.now() - result.state.startedAt,
      });
    }
    broadcastState(code, socketId);
    return;
  }

  if (msg.type === "regen") {
    if (socketId !== room.hostId) {
      io.sockets.sockets.get(socketId)?.emit("msg", {
        type: "error",
        message: "Only the host can regenerate the chamber.",
      });
      return;
    }
    const theme = (msg.theme as RoomTheme | undefined) ?? room.theme;
    const difficulty = (msg.difficulty || room.difficulty) as Difficulty;
    const seed = msg.seed ?? Math.floor(Math.random() * 1_000_000);
    room.seed = seed;
    room.difficulty = difficulty;
    room.theme = theme;
    room.versusStartedAt = null;
    room.versusWinnerId = null;
    room.ready.clear();

    if (room.playMode === "versus") {
      const layout = cloneLayoutForVersus(seed, difficulty, theme);
      for (const id of Object.keys(room.versusStates)) {
        const appearance =
          room.versusStates[id]?.players[id]?.appearance ?? defaultAppearance();
        room.versusStates[id] = createRuntime(structuredClone(layout), {
          id,
          appearance,
        });
      }
      room.state.layout = layout;
    } else {
      const layout = generateRoom({
        theme,
        difficulty,
        seed,
        coopMode: true,
      });
      const players: Record<string, PlayerPublic> = { ...room.state.players };
      room.state = createRuntime(layout);
      for (const [id, p] of Object.entries(players)) {
        room.state.players[id] = {
          id: p.id,
          appearance: p.appearance,
          x: layout.spawn.x,
          z: layout.spawn.z,
          facing: 0,
        };
      }
    }
    broadcastState(code);
  }
}

function maybeFinishVersus(code: string, socketId: string, state: RoomRuntimeState) {
  const room = rooms.get(code);
  if (!room || room.playMode !== "versus" || !state.escaped || room.versusWinnerId) return;
  room.versusWinnerId = socketId;
  const timeMs = Math.max(0, Date.now() - (room.versusStartedAt ?? state.startedAt));
  const winnerName = state.players[socketId]?.appearance.name ?? "Winner";
  const losers = Object.values(room.versusStates)
    .map((st, _i, _a) => {
      const pid = Object.keys(st.players)[0];
      return pid && pid !== socketId ? st.players[pid]?.appearance.name : null;
    })
    .filter((n): n is string => !!n);
  // Fix loser names properly
  const loserNames: string[] = [];
  for (const [id, st] of Object.entries(room.versusStates)) {
    if (id === socketId) continue;
    const n = st.players[id]?.appearance.name;
    if (n) loserNames.push(n);
  }
  const ratingDelta = applyVersusRatings(winnerName, loserNames);
  addHiscore({
    seed: state.layout.seed,
    difficulty: state.layout.difficulty,
    theme: state.layout.theme,
    category: "versus",
    players: [winnerName],
    timeMs,
  });
  io.to(code).emit("msg", {
    type: "versus_winner",
    playerId: socketId,
    name: winnerName,
    timeMs,
    ratingDelta,
  });
  broadcastVersusProgress(code);
  void losers;
}

httpServer.listen(PORT, () => {
  console.log(`Victorian escape server on http://127.0.0.1:${PORT}`);
});
