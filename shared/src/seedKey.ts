import type { Difficulty, RoomTheme } from "./types";

/** Canonical map fingerprint — deterministic across unlimited generated rooms. */
export type SeedKeyParts = {
  seed: number;
  difficulty: Difficulty;
  theme: RoomTheme;
};

export function makeSeedKey(seed: number, difficulty: Difficulty, theme: RoomTheme): string {
  return `${seed}:${difficulty}:${theme}`;
}

export function parseSeedKey(seedKey: string): SeedKeyParts | null {
  const parts = seedKey.split(":");
  if (parts.length !== 3) return null;
  const seed = Number(parts[0]);
  const difficulty = parts[1] as Difficulty;
  const theme = parts[2] as RoomTheme;
  if (!Number.isFinite(seed)) return null;
  if (!["apprentice", "investigator", "mastermind"].includes(difficulty)) return null;
  if (!["counting_house", "apothecary", "library_vault"].includes(theme)) return null;
  return { seed, difficulty, theme };
}

export type HiscoreCategory = "solo" | "group" | "versus";

export type HiscoreRecord = {
  id: string;
  seedKey: string;
  seed: number;
  difficulty: Difficulty;
  theme: RoomTheme;
  category: HiscoreCategory;
  players: string[];
  timeMs: number;
  createdAt: number;
  /** Ranked Versus ELO delta applied (optional) */
  ratingDelta?: number;
};
