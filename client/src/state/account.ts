export type AccountPublic = {
  username: string;
  lanternMarks: number;
  superiorStreak: number;
};

const TOKEN_KEY = "ve_auth_token";
const FREE_MARKS_KEY = "ve_free_marks";
const FREE_STREAK_KEY = "ve_free_streak";
/** Browser-local accounts when Cloudflare Pages has no /api server */
const LOCAL_ACCOUNTS_KEY = "ve_local_accounts_v1";
const LOCAL_TOKEN_PREFIX = "local:";

export const HINT_COST = 100;
export const HINT_TIME_PENALTY_MS = 30_000;

type LocalAccount = AccountPublic & {
  salt: string;
  hash: string;
  token: string;
};

type LocalStore = { accounts: LocalAccount[] };

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

export function loadFreeMarks(): { lanternMarks: number; superiorStreak: number } {
  try {
    const marks = Number(localStorage.getItem(FREE_MARKS_KEY) ?? "150");
    const streak = Number(localStorage.getItem(FREE_STREAK_KEY) ?? "0");
    return {
      lanternMarks: Number.isFinite(marks) ? marks : 150,
      superiorStreak: Number.isFinite(streak) ? streak : 0,
    };
  } catch {
    return { lanternMarks: 150, superiorStreak: 0 };
  }
}

export function saveFreeMarks(lanternMarks: number, superiorStreak: number) {
  try {
    localStorage.setItem(FREE_MARKS_KEY, String(lanternMarks));
    localStorage.setItem(FREE_STREAK_KEY, String(superiorStreak));
  } catch {
    /* ignore */
  }
}

function normalizeUser(name: string) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\-]/g, "")
    .slice(0, 16);
}

function loadLocalStore(): LocalStore {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return { accounts: [] };
    const parsed = JSON.parse(raw) as LocalStore;
    return { accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [] };
  } catch {
    return { accounts: [] };
  }
}

function saveLocalStore(store: LocalStore) {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(store));
  } catch {
    /* ignore */
  }
}

function publicOf(a: LocalAccount): AccountPublic {
  return {
    username: a.username,
    lanternMarks: a.lanternMarks,
    superiorStreak: a.superiorStreak,
  };
}

async function sha256Hex(text: string) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return (
    LOCAL_TOKEN_PREFIX +
    [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")
  );
}

async function authFetch(path: string, init?: RequestInit & { token?: string }) {
  const headers = new Headers(init?.headers);
  headers.set("Content-Type", "application/json");
  const token = init?.token ?? getStoredToken();
  if (token) headers.set("x-auth-token", token);
  const res = await fetch(path, { ...init, headers });
  const text = await res.text();
  const trimmed = text.trim();
  // Pages SPA fallback returns HTML for /api/* — treat as unavailable
  if (trimmed.startsWith("<!") || trimmed.startsWith("<html")) {
    return { res, data: { error: "api_unavailable" } as Record<string, unknown>, apiOk: false };
  }
  let data: Record<string, unknown> = {};
  try {
    data = trimmed ? (JSON.parse(trimmed) as Record<string, unknown>) : {};
  } catch {
    return { res, data: { error: "api_unavailable" }, apiOk: false };
  }
  return { res, data, apiOk: true };
}

function apiUnavailable(data: Record<string, unknown>) {
  return data.error === "api_unavailable";
}

async function registerLocal(usernameRaw: string, password: string): Promise<AccountPublic> {
  const username = normalizeUser(usernameRaw);
  if (username.length < 3) throw new Error("Username needs at least 3 letters.");
  if (!password || password.length < 4) throw new Error("Password needs at least 4 characters.");
  const store = loadLocalStore();
  if (store.accounts.some((a) => a.username === username)) {
    throw new Error("That calling card is already claimed.");
  }
  const salt = randomToken().slice(LOCAL_TOKEN_PREFIX.length, LOCAL_TOKEN_PREFIX.length + 16);
  const hash = await sha256Hex(`${salt}:${password}`);
  const token = randomToken();
  const free = loadFreeMarks();
  const rec: LocalAccount = {
    username,
    salt,
    hash,
    token,
    lanternMarks: free.lanternMarks || 150,
    superiorStreak: free.superiorStreak || 0,
  };
  store.accounts.push(rec);
  saveLocalStore(store);
  setStoredToken(token);
  return publicOf(rec);
}

async function loginLocal(usernameRaw: string, password: string): Promise<AccountPublic> {
  const username = normalizeUser(usernameRaw);
  const store = loadLocalStore();
  const rec = store.accounts.find((a) => a.username === username);
  if (!rec) throw new Error("Unknown investigator.");
  const attempt = await sha256Hex(`${rec.salt}:${password}`);
  if (attempt !== rec.hash) throw new Error("Wrong password.");
  rec.token = randomToken();
  saveLocalStore(store);
  setStoredToken(rec.token);
  return publicOf(rec);
}

function localAccountByToken(token: string | null): LocalAccount | null {
  if (!token || !token.startsWith(LOCAL_TOKEN_PREFIX)) return null;
  const store = loadLocalStore();
  return store.accounts.find((a) => a.token === token) ?? null;
}

function updateLocalAccount(token: string, mut: (a: LocalAccount) => void): AccountPublic | null {
  const store = loadLocalStore();
  const rec = store.accounts.find((a) => a.token === token);
  if (!rec) return null;
  mut(rec);
  saveLocalStore(store);
  return publicOf(rec);
}

/** True only for validation messages from a live auth server (not Pages 404/HTML). */
function isServerValidationError(msg: string) {
  return /already claimed|Password needs|Username needs|at least \d|Wrong password|Unknown investigator/i.test(
    msg
  );
}

export async function registerAccount(username: string, password: string) {
  // Validate locally first so Pages (no /api) still gives clear errors
  const normalized = normalizeUser(username);
  if (normalized.length < 3) throw new Error("Username needs at least 3 letters.");
  if (!password || password.length < 4) throw new Error("Password needs at least 4 characters.");

  try {
    const { res, data, apiOk } = await authFetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    if (apiOk && res.ok && data.token && data.account) {
      setStoredToken(String(data.token));
      return data.account as AccountPublic;
    }
    // Live server rejected the form (duplicate user, etc.)
    if (apiOk && res.status >= 400 && res.status < 500 && data.error && !apiUnavailable(data)) {
      const msg = String(data.error);
      if (isServerValidationError(msg)) throw new Error(msg);
    }
  } catch (e) {
    if (e instanceof Error && isServerValidationError(e.message)) throw e;
    // Network / Pages SPA / 404 JSON → browser ledger
  }
  return registerLocal(username, password);
}

export async function loginAccount(username: string, password: string) {
  const normalized = normalizeUser(username);
  if (normalized.length < 3) throw new Error("Username needs at least 3 letters.");
  if (!password) throw new Error("Enter your password.");

  try {
    const { res, data, apiOk } = await authFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    if (apiOk && res.ok && data.token && data.account) {
      setStoredToken(String(data.token));
      return data.account as AccountPublic;
    }
  } catch {
    /* fall through to local */
  }
  return loginLocal(username, password);
}

export async function fetchMe(): Promise<AccountPublic | null> {
  const token = getStoredToken();
  if (!token) return null;

  const local = localAccountByToken(token);
  if (local) return publicOf(local);

  try {
    const { res, data, apiOk } = await authFetch("/api/auth/me", { method: "GET", token });
    if (apiOk && res.ok && data.account) return data.account as AccountPublic;
  } catch {
    /* ignore */
  }
  // Stale remote token on Pages — clear
  setStoredToken(null);
  return null;
}

export async function spendHintRemote(): Promise<AccountPublic> {
  const token = getStoredToken();
  const local = localAccountByToken(token);
  if (local) {
    if (local.lanternMarks < HINT_COST) {
      throw new Error(`Need ${HINT_COST} Lantern Marks (you have ${local.lanternMarks}).`);
    }
    const updated = updateLocalAccount(token!, (a) => {
      a.lanternMarks -= HINT_COST;
    });
    if (!updated) throw new Error("Sign in to spend Lantern Marks.");
    saveFreeMarks(updated.lanternMarks, updated.superiorStreak);
    return updated;
  }

  const { res, data, apiOk } = await authFetch("/api/marks/hint", { method: "POST", body: "{}" });
  if (!apiOk || !res.ok) throw new Error(String(data.error || "Could not spend marks"));
  return data.account as AccountPublic;
}

export async function awardClearRemote(hintsUsed: number): Promise<{
  account: AccountPublic;
  gained: number;
  superior: boolean;
} | null> {
  const token = getStoredToken();
  if (!token) return null;

  const local = localAccountByToken(token);
  if (local) {
    const superior = hintsUsed <= 0;
    let gained = 100;
    const updated = updateLocalAccount(token, (a) => {
      if (superior) {
        a.superiorStreak += 1;
        gained += 50 * a.superiorStreak;
      } else {
        a.superiorStreak = 0;
      }
      a.lanternMarks += gained;
    });
    if (!updated) return null;
    saveFreeMarks(updated.lanternMarks, updated.superiorStreak);
    return { account: updated, gained, superior };
  }

  try {
    const { res, data, apiOk } = await authFetch("/api/marks/clear", {
      method: "POST",
      body: JSON.stringify({ hintsUsed }),
    });
    if (!apiOk || !res.ok) return null;
    return {
      account: data.account as AccountPublic,
      gained: Number(data.gained) || 0,
      superior: !!data.superior,
    };
  } catch {
    return null;
  }
}

/** Free-play local spend */
export function spendHintLocal(marks: number): { ok: true; lanternMarks: number } | { ok: false; error: string } {
  if (marks < HINT_COST) {
    return { ok: false, error: `Need ${HINT_COST} Lantern Marks (you have ${marks}).` };
  }
  return { ok: true, lanternMarks: marks - HINT_COST };
}

export function awardClearLocal(
  marks: number,
  streak: number,
  hintsUsed: number
): { lanternMarks: number; superiorStreak: number; gained: number; superior: boolean } {
  const superior = hintsUsed <= 0;
  let gained = 100;
  let nextStreak = 0;
  if (superior) {
    nextStreak = streak + 1;
    gained += 50 * nextStreak;
  }
  return {
    lanternMarks: marks + gained,
    superiorStreak: nextStreak,
    gained,
    superior,
  };
}
