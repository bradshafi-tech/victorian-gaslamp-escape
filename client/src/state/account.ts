export type AccountPublic = {
  username: string;
  lanternMarks: number;
  superiorStreak: number;
};

const TOKEN_KEY = "ve_auth_token";
const FREE_MARKS_KEY = "ve_free_marks";
const FREE_STREAK_KEY = "ve_free_streak";

export const HINT_COST = 100;
export const HINT_TIME_PENALTY_MS = 30_000;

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

async function authFetch(path: string, init?: RequestInit & { token?: string }) {
  const headers = new Headers(init?.headers);
  headers.set("Content-Type", "application/json");
  const token = init?.token ?? getStoredToken();
  if (token) headers.set("x-auth-token", token);
  const res = await fetch(path, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

export async function registerAccount(username: string, password: string) {
  const { res, data } = await authFetch("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw new Error(data.error || "Register failed");
  setStoredToken(data.token);
  return data.account as AccountPublic;
}

export async function loginAccount(username: string, password: string) {
  const { res, data } = await authFetch("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw new Error(data.error || "Login failed");
  setStoredToken(data.token);
  return data.account as AccountPublic;
}

export async function fetchMe(): Promise<AccountPublic | null> {
  const token = getStoredToken();
  if (!token) return null;
  const { res, data } = await authFetch("/api/auth/me", { method: "GET", token });
  if (!res.ok) {
    setStoredToken(null);
    return null;
  }
  return data.account as AccountPublic;
}

export async function spendHintRemote(): Promise<AccountPublic> {
  const { res, data } = await authFetch("/api/marks/hint", { method: "POST", body: "{}" });
  if (!res.ok) throw new Error(data.error || "Could not spend marks");
  return data.account as AccountPublic;
}

export async function awardClearRemote(hintsUsed: number): Promise<{
  account: AccountPublic;
  gained: number;
  superior: boolean;
} | null> {
  const token = getStoredToken();
  if (!token) return null;
  const { res, data } = await authFetch("/api/marks/clear", {
    method: "POST",
    body: JSON.stringify({ hintsUsed }),
  });
  if (!res.ok) return null;
  return {
    account: data.account as AccountPublic,
    gained: Number(data.gained) || 0,
    superior: !!data.superior,
  };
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
