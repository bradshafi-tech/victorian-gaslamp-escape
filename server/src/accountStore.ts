import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "data");
const STORE_PATH = join(DATA_DIR, "accounts.json");

export const HINT_COST = 100;
export const CLEAR_REWARD = 100;
export const SUPERIOR_STREAK_BONUS = 50;

export type AccountPublic = {
  username: string;
  lanternMarks: number;
  superiorStreak: number;
};

type AccountRecord = AccountPublic & {
  salt: string;
  hash: string;
  token: string;
  updatedAt: number;
};

type StoreFile = { accounts: AccountRecord[] };

function emptyStore(): StoreFile {
  return { accounts: [] };
}

function load(): StoreFile {
  try {
    if (!existsSync(STORE_PATH)) return emptyStore();
    const parsed = JSON.parse(readFileSync(STORE_PATH, "utf8")) as StoreFile;
    return { accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [] };
  } catch {
    return emptyStore();
  }
}

function save(store: StoreFile) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf8");
}

function hashPassword(password: string, salt: string) {
  return scryptSync(password, salt, 64).toString("hex");
}

function publicOf(a: AccountRecord): AccountPublic {
  return {
    username: a.username,
    lanternMarks: a.lanternMarks,
    superiorStreak: a.superiorStreak,
  };
}

function normalizeUser(name: string) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\-]/g, "")
    .slice(0, 16);
}

export function registerAccount(usernameRaw: string, password: string): { ok: true; account: AccountPublic; token: string } | { ok: false; error: string } {
  const username = normalizeUser(usernameRaw);
  if (username.length < 3) return { ok: false, error: "Username needs at least 3 letters." };
  if (!password || password.length < 4) return { ok: false, error: "Password needs at least 4 characters." };
  const store = load();
  if (store.accounts.some((a) => a.username === username)) {
    return { ok: false, error: "That calling card is already claimed." };
  }
  const salt = randomBytes(16).toString("hex");
  const hash = hashPassword(password, salt);
  const token = createHash("sha256").update(randomBytes(32)).digest("hex");
  const rec: AccountRecord = {
    username,
    salt,
    hash,
    token,
    lanternMarks: 150,
    superiorStreak: 0,
    updatedAt: Date.now(),
  };
  store.accounts.push(rec);
  save(store);
  return { ok: true, account: publicOf(rec), token };
}

export function loginAccount(usernameRaw: string, password: string): { ok: true; account: AccountPublic; token: string } | { ok: false; error: string } {
  const username = normalizeUser(usernameRaw);
  const store = load();
  const rec = store.accounts.find((a) => a.username === username);
  if (!rec) return { ok: false, error: "Unknown investigator." };
  const attempt = Buffer.from(hashPassword(password, rec.salt), "hex");
  const expected = Buffer.from(rec.hash, "hex");
  if (attempt.length !== expected.length || !timingSafeEqual(attempt, expected)) {
    return { ok: false, error: "Wrong password." };
  }
  rec.token = createHash("sha256").update(randomBytes(32)).digest("hex");
  rec.updatedAt = Date.now();
  save(store);
  return { ok: true, account: publicOf(rec), token: rec.token };
}

export function accountByToken(token: string | undefined | null): AccountPublic | null {
  if (!token) return null;
  const store = load();
  const rec = store.accounts.find((a) => a.token === token);
  return rec ? publicOf(rec) : null;
}

export function trySpendHintMarks(token: string): { ok: true; account: AccountPublic } | { ok: false; error: string } {
  const store = load();
  const rec = store.accounts.find((a) => a.token === token);
  if (!rec) return { ok: false, error: "Sign in to spend Lantern Marks." };
  if (rec.lanternMarks < HINT_COST) {
    return { ok: false, error: `Need ${HINT_COST} Lantern Marks (you have ${rec.lanternMarks}).` };
  }
  rec.lanternMarks -= HINT_COST;
  rec.updatedAt = Date.now();
  save(store);
  return { ok: true, account: publicOf(rec) };
}

/** Award clear; superior (0 hints used) bumps streak and bonus. */
export function awardClear(
  token: string,
  opts: { hintsUsed: number }
): { account: AccountPublic; gained: number; superior: boolean } | null {
  const store = load();
  const rec = store.accounts.find((a) => a.token === token);
  if (!rec) return null;
  const superior = opts.hintsUsed <= 0;
  let gained = CLEAR_REWARD;
  if (superior) {
    rec.superiorStreak += 1;
    gained += SUPERIOR_STREAK_BONUS * rec.superiorStreak;
  } else {
    rec.superiorStreak = 0;
  }
  rec.lanternMarks += gained;
  rec.updatedAt = Date.now();
  save(store);
  return { account: publicOf(rec), gained, superior };
}
