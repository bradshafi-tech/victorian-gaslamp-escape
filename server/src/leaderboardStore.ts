import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Difficulty, RoomTheme } from "@victorian/shared";
import { makeSeedKey, type HiscoreCategory, type HiscoreRecord } from "@victorian/shared";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "data");
const STORE_PATH = join(DATA_DIR, "hiscores.json");

type StoreFile = {
  records: HiscoreRecord[];
  /** player name → rating for Ranked Versus */
  ratings: Record<string, number>;
};

function emptyStore(): StoreFile {
  return { records: [], ratings: {} };
}

function load(): StoreFile {
  try {
    if (!existsSync(STORE_PATH)) return emptyStore();
    const raw = readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as StoreFile;
    return {
      records: Array.isArray(parsed.records) ? parsed.records : [],
      ratings: parsed.ratings && typeof parsed.ratings === "object" ? parsed.ratings : {},
    };
  } catch {
    return emptyStore();
  }
}

function save(store: StoreFile) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf8");
}

function uid() {
  return `hs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function addHiscore(input: {
  seed: number;
  difficulty: Difficulty;
  theme: RoomTheme;
  category: HiscoreCategory;
  players: string[];
  timeMs: number;
}): HiscoreRecord {
  const store = load();
  const seedKey = makeSeedKey(input.seed, input.difficulty, input.theme);
  const rec: HiscoreRecord = {
    id: uid(),
    seedKey,
    seed: input.seed,
    difficulty: input.difficulty,
    theme: input.theme,
    category: input.category,
    players: input.players.map((p) => String(p).slice(0, 24)),
    timeMs: Math.max(0, Math.floor(input.timeMs)),
    createdAt: Date.now(),
  };
  store.records.push(rec);
  // Cap store size — keep fastest 5000 overall
  if (store.records.length > 5000) {
    store.records.sort((a, b) => a.timeMs - b.timeMs);
    store.records = store.records.slice(0, 5000);
  }
  save(store);
  return rec;
}

export function mapLeaderboard(seedKey: string, limit = 25): HiscoreRecord[] {
  const store = load();
  return store.records
    .filter((r) => r.seedKey === seedKey)
    .sort((a, b) => a.timeMs - b.timeMs)
    .slice(0, limit);
}

export function categoryLeaderboard(
  category: HiscoreCategory,
  opts?: { difficulty?: Difficulty; limit?: number }
): HiscoreRecord[] {
  const store = load();
  const limit = opts?.limit ?? 25;
  return store.records
    .filter((r) => r.category === category)
    .filter((r) => !opts?.difficulty || r.difficulty === opts.difficulty)
    .sort((a, b) => a.timeMs - b.timeMs)
    .slice(0, limit);
}

export function featuredSeeds(limit = 12): {
  seedKey: string;
  seed: number;
  difficulty: Difficulty;
  theme: RoomTheme;
  attempts: number;
  bestMs: number;
  bestPlayers: string[];
}[] {
  const store = load();
  const byKey = new Map<
    string,
    { seed: number; difficulty: Difficulty; theme: RoomTheme; attempts: number; best: HiscoreRecord }
  >();
  for (const r of store.records) {
    const cur = byKey.get(r.seedKey);
    if (!cur) {
      byKey.set(r.seedKey, {
        seed: r.seed,
        difficulty: r.difficulty,
        theme: r.theme,
        attempts: 1,
        best: r,
      });
    } else {
      cur.attempts++;
      if (r.timeMs < cur.best.timeMs) cur.best = r;
    }
  }
  return [...byKey.values()]
    .sort((a, b) => b.attempts - a.attempts || a.best.timeMs - b.best.timeMs)
    .slice(0, limit)
    .map((v) => ({
      seedKey: makeSeedKey(v.seed, v.difficulty, v.theme),
      seed: v.seed,
      difficulty: v.difficulty,
      theme: v.theme,
      attempts: v.attempts,
      bestMs: v.best.timeMs,
      bestPlayers: v.best.players,
    }));
}

const DEFAULT_RATING = 1000;

export function getRating(name: string): number {
  const store = load();
  return store.ratings[name] ?? DEFAULT_RATING;
}

/** Simple Elo: winner gains, loser(s) lose. Returns delta applied to winner. */
export function applyVersusRatings(winnerName: string, loserNames: string[]): number {
  const store = load();
  const K = 24;
  const w = store.ratings[winnerName] ?? DEFAULT_RATING;
  let totalDelta = 0;
  for (const loser of loserNames) {
    if (loser === winnerName) continue;
    const l = store.ratings[loser] ?? DEFAULT_RATING;
    const expected = 1 / (1 + Math.pow(10, (l - w) / 400));
    const delta = Math.round(K * (1 - expected));
    store.ratings[winnerName] = (store.ratings[winnerName] ?? DEFAULT_RATING) + delta;
    store.ratings[loser] = Math.max(100, (store.ratings[loser] ?? DEFAULT_RATING) - delta);
    totalDelta += delta;
  }
  if (!loserNames.length) {
    store.ratings[winnerName] = (store.ratings[winnerName] ?? DEFAULT_RATING) + 8;
    totalDelta = 8;
  }
  save(store);
  return totalDelta;
}

export function versusChampions(limit = 25): { name: string; rating: number }[] {
  const store = load();
  return Object.entries(store.ratings)
    .map(([name, rating]) => ({ name, rating }))
    .sort((a, b) => b.rating - a.rating)
    .slice(0, limit);
}
