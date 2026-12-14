import type { PuzzleState } from "./types";

/**
 * Soft-lock BFS: every puzzle must become reachable by solving a frontier
 * of puzzles whose dependsOn are already satisfied (or empty).
 * Returns null if OK, or the ids that can never be unlocked.
 */
export function findSoftLockedPuzzles(puzzles: PuzzleState[]): string[] | null {
  const byId = new Map(puzzles.map((p) => [p.id, p]));
  const solved = new Set<string>();
  // Treat world_pickups / inspect with no deps as immediately solvable seeds
  let progressed = true;
  while (progressed) {
    progressed = false;
    for (const p of puzzles) {
      if (solved.has(p.id)) continue;
      const deps = p.dependsOn ?? [];
      const missing = deps.filter((d) => !solved.has(d) && byId.has(d));
      // Deps that aren't in the puzzle set are ignored (filtered props)
      if (missing.length === 0) {
        solved.add(p.id);
        progressed = true;
      }
    }
  }
  const locked = puzzles.filter((p) => !solved.has(p.id)).map((p) => p.id);
  return locked.length ? locked : null;
}

/** True when the DAG admits a total solve order (no soft-lock cycles / missing deps). */
export function verifyNoSoftLock(puzzles: PuzzleState[]): boolean {
  return findSoftLockedPuzzles(puzzles) === null;
}

/**
 * Repair soft-locks by dropping dependsOn edges that reference missing or
 * mutually unreachable puzzles, then clearing deps on anything still stuck.
 */
export function repairSoftLocks(puzzles: PuzzleState[]): PuzzleState[] {
  const ids = new Set(puzzles.map((p) => p.id));
  for (const p of puzzles) {
    if (!p.dependsOn?.length) continue;
    p.dependsOn = p.dependsOn.filter((d) => ids.has(d) && d !== p.id);
    if (!p.dependsOn.length) delete p.dependsOn;
  }

  let guard = 0;
  while (guard++ < 32) {
    const locked = findSoftLockedPuzzles(puzzles);
    if (!locked) break;
    // Drop one dependency edge from the first soft-locked puzzle
    const victim = puzzles.find((p) => p.id === locked[0]);
    if (!victim?.dependsOn?.length) {
      // Orphan with impossible deps already cleared — force unlock
      if (victim) delete victim.dependsOn;
      break;
    }
    victim.dependsOn = victim.dependsOn.slice(0, -1);
    if (!victim.dependsOn.length) delete victim.dependsOn;
  }
  return puzzles;
}
