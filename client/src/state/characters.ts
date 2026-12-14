import type { PlayerAppearance } from "@victorian/shared";

const ROSTER_KEY = "ve_characters_v1";
const ACTIVE_KEY = "ve_active_character";

export type SavedCharacter = PlayerAppearance & {
  id: string;
  updatedAt: number;
};

const DEFAULT_LOOK: PlayerAppearance = {
  name: "",
  coat: "#2c1810",
  hat: "#111111",
  hair: "#3a2a1a",
  hatStyle: "none",
  body: "male",
};

function uid() {
  return `det_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function defaultAppearance(): PlayerAppearance {
  return { ...DEFAULT_LOOK };
}

export function loadRoster(): SavedCharacter[] {
  try {
    const raw = localStorage.getItem(ROSTER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedCharacter[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c) => c && typeof c.id === "string")
      .map((c) => ({
        id: c.id,
        name: String(c.name || "").slice(0, 16),
        coat: String(c.coat || DEFAULT_LOOK.coat),
        hat: String(c.hat || DEFAULT_LOOK.hat),
        hair: String(c.hair || DEFAULT_LOOK.hair),
        hatStyle: (c.hatStyle as PlayerAppearance["hatStyle"]) || "none",
        body: (c.body === "female" ? "female" : "male") as PlayerAppearance["body"],
        updatedAt: Number(c.updatedAt) || Date.now(),
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

function writeRoster(list: SavedCharacter[]) {
  try {
    localStorage.setItem(ROSTER_KEY, JSON.stringify(list.slice(0, 24)));
  } catch {
    /* ignore quota */
  }
}

export function getActiveCharacterId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setActiveCharacterId(id: string | null) {
  try {
    if (id) localStorage.setItem(ACTIVE_KEY, id);
    else localStorage.removeItem(ACTIVE_KEY);
  } catch {
    /* ignore */
  }
}

export function loadActiveAppearance(): PlayerAppearance {
  const roster = loadRoster();
  const activeId = getActiveCharacterId();
  const found = activeId ? roster.find((c) => c.id === activeId) : roster[0];
  if (found) {
    setActiveCharacterId(found.id);
    const { id: _id, updatedAt: _u, ...look } = found;
    return look;
  }
  return defaultAppearance();
}

/** Create a blank detective and make it active. */
export function createCharacter(seed?: Partial<PlayerAppearance>): {
  appearance: PlayerAppearance;
  id: string;
} {
  const appearance: PlayerAppearance = {
    ...defaultAppearance(),
    ...seed,
    name: String(seed?.name ?? "").slice(0, 16),
  };
  const saved = upsertCharacter(appearance);
  return { appearance, id: saved.id };
}

/** Save / update the active detective (or a named slot). */
export function upsertCharacter(
  appearance: PlayerAppearance,
  id = getActiveCharacterId() ?? undefined
): SavedCharacter {
  const roster = loadRoster();
  const nextId = id && roster.some((c) => c.id === id) ? id : uid();
  const entry: SavedCharacter = {
    id: nextId,
    name: String(appearance.name || "").trim().slice(0, 16),
    coat: appearance.coat,
    hat: appearance.hat || DEFAULT_LOOK.hat!,
    hair: appearance.hair || DEFAULT_LOOK.hair!,
    hatStyle: appearance.hatStyle || "none",
    body: appearance.body === "female" ? "female" : "male",
    updatedAt: Date.now(),
  };
  const without = roster.filter((c) => c.id !== nextId);
  writeRoster([entry, ...without]);
  setActiveCharacterId(nextId);
  return entry;
}

export function selectCharacter(id: string): PlayerAppearance | null {
  const found = loadRoster().find((c) => c.id === id);
  if (!found) return null;
  setActiveCharacterId(id);
  const { id: _id, updatedAt: _u, ...look } = found;
  return look;
}

export function deleteCharacter(id: string): PlayerAppearance {
  const roster = loadRoster().filter((c) => c.id !== id);
  writeRoster(roster);
  if (getActiveCharacterId() === id) {
    setActiveCharacterId(roster[0]?.id ?? null);
  }
  return loadActiveAppearance();
}
