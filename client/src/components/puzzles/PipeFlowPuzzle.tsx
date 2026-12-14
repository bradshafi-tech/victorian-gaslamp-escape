import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mulberry32, pickSeed } from "@victorian/shared";
import { playPipeRotate, playSuccessChime } from "./foley";
import styles from "./puzzles.module.css";
import type { PipeFlowPayload, PipeFlowSolution, PuzzleModalProps } from "./types";

type PipeKind = "empty" | "straight" | "corner" | "tee" | "cross" | "inlet" | "outlet";

const N = 1;
const E = 2;
const S = 4;
const W = 8;
const ALL = N | E | S | W;

const BASE: Record<PipeKind, number> = {
  empty: 0,
  straight: E | W,
  corner: N | E,
  tee: N | E | W,
  cross: ALL,
  inlet: E,
  outlet: W,
};

type Cell = { kind: PipeKind; rot: number };

function rotateMask(mask: number, rot: number): number {
  let m = mask;
  for (let i = 0; i < (rot % 4); i++) {
    m = ((m & N ? E : 0) | (m & E ? S : 0) | (m & S ? W : 0) | (m & W ? N : 0)) >>> 0;
  }
  return m;
}

function connections(cell: Cell): number {
  return rotateMask(BASE[cell.kind], cell.rot);
}

/** Kind grid + solved rotations — BFS-proven inlet → outlet (neighbor openings match). */
const LAYOUT_4: PipeKind[][] = [
  ["inlet", "straight", "corner", "empty"],
  ["tee", "corner", "straight", "corner"],
  ["corner", "straight", "corner", "tee"],
  ["corner", "straight", "straight", "outlet"],
];

const SOLVED_ROT_4: number[][] = [
  [0, 0, 2, 0],
  [0, 0, 1, 0],
  [1, 0, 3, 0],
  [0, 0, 0, 0],
];

const LAYOUT_5: PipeKind[][] = [
  ["inlet", "straight", "corner", "empty", "empty"],
  ["corner", "straight", "straight", "corner", "empty"],
  ["tee", "straight", "straight", "corner", "corner"],
  ["empty", "corner", "straight", "straight", "straight"],
  ["empty", "empty", "corner", "straight", "outlet"],
];

const SOLVED_ROT_5: number[][] = [
  [0, 0, 2, 0, 0],
  [3, 0, 1, 2, 0],
  [2, 0, 1, 1, 3],
  [0, 2, 1, 0, 0],
  [0, 0, 0, 0, 0],
];

function solvedGrid(size: 4 | 5): Cell[][] {
  const layout = size === 5 ? LAYOUT_5 : LAYOUT_4;
  const rots = size === 5 ? SOLVED_ROT_5 : SOLVED_ROT_4;
  return layout.map((row, r) => row.map((kind, c) => ({ kind, rot: rots[r]![c]! })));
}

function buildInitial(size: 4 | 5, seed: number): Cell[][] {
  const rand = mulberry32(pickSeed(seed));
  return solvedGrid(size).map((row) =>
    row.map((cell) => {
      if (cell.kind === "inlet" || cell.kind === "outlet" || cell.kind === "empty") {
        return { ...cell };
      }
      const scramble = 1 + Math.floor(rand() * 3);
      return { ...cell, rot: (cell.rot + scramble) % 4 };
    }),
  );
}

function findInlet(grid: Cell[][]): [number, number] | null {
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r]!.length; c++) {
      if (grid[r]![c]!.kind === "inlet") return [r, c];
    }
  }
  return null;
}

function findOutlet(grid: Cell[][]): [number, number] | null {
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r]!.length; c++) {
      if (grid[r]![c]!.kind === "outlet") return [r, c];
    }
  }
  return null;
}

function litCells(grid: Cell[][]): Set<string> {
  const size = grid.length;
  const start = findInlet(grid);
  const goal = findOutlet(grid);
  const lit = new Set<string>();
  if (!start || !goal) return lit;

  const q: [number, number][] = [start];
  const seen = new Set<string>([`${start[0]},${start[1]}`]);
  lit.add(`${start[0]},${start[1]}`);

  const deltas: [number, number, number, number][] = [
    [-1, 0, N, S],
    [0, 1, E, W],
    [1, 0, S, N],
    [0, -1, W, E],
  ];

  while (q.length) {
    const [r, c] = q.shift()!;
    const here = connections(grid[r]![c]!);
    for (const [dr, dc, outBit, inBit] of deltas) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
      if (!(here & outBit)) continue;
      const there = connections(grid[nr]![nc]!);
      if (!(there & inBit)) continue;
      const key = `${nr},${nc}`;
      if (seen.has(key)) continue;
      seen.add(key);
      lit.add(key);
      q.push([nr, nc]);
    }
  }
  return lit;
}

function reachesOutlet(grid: Cell[][]): boolean {
  const goal = findOutlet(grid);
  if (!goal) return false;
  return litCells(grid).has(`${goal[0]},${goal[1]}`);
}

if (import.meta.env.DEV) {
  for (const size of [4, 5] as const) {
    const grid = solvedGrid(size);
    if (!reachesOutlet(grid)) {
      console.error(`PipeFlowPuzzle: LAYOUT_${size} solved state does not connect inlet to outlet`);
    }
  }
}

function PipeGlyph({ cell, lit }: { cell: Cell; lit: boolean }) {
  const stroke = lit ? "#e8c84a" : "#6a5a3a";
  const fill = lit ? "rgba(201,162,39,0.35)" : "rgba(40,28,18,0.9)";
  const c = 50;
  const w = 14;
  const rot = cell.rot * 90;
  return (
    <svg viewBox="0 0 100 100" className={styles.pipeSvg} aria-hidden>
      <rect x="8" y="8" width="84" height="84" fill={fill} stroke={stroke} strokeWidth="2" rx="4" />
      <g transform={`rotate(${rot} ${c} ${c})`} fill="none" stroke={stroke} strokeWidth={w} strokeLinecap="round">
        {cell.kind === "straight" && <line x1="5" y1="50" x2="95" y2="50" />}
        {cell.kind === "corner" && <path d="M 50 5 L 50 50 L 95 50" />}
        {cell.kind === "tee" && <path d="M 5 50 L 95 50 M 50 50 L 50 5" />}
        {cell.kind === "cross" && <path d="M 5 50 L 95 50 M 50 5 L 50 95" />}
        {cell.kind === "inlet" && <path d="M 5 50 L 70 50" />}
        {cell.kind === "outlet" && <path d="M 30 50 L 95 50" />}
      </g>
    </svg>
  );
}

export function PipeFlowPuzzle({
  payload,
  onSolved,
  onClose,
  seed = 2,
}: PuzzleModalProps<PipeFlowPayload, PipeFlowSolution>) {
  const size = payload.size === 5 ? 5 : 4;
  const [grid, setGrid] = useState(() => buildInitial(size, seed));
  const solvedRef = useRef(false);
  const lit = useMemo(() => litCells(grid), [grid]);
  const cellPx = size === 5 ? 56 : 64;

  const rotate = useCallback((r: number, c: number) => {
    if (solvedRef.current) return;
    setGrid((g) => {
      const cell = g[r]![c]!;
      if (cell.kind === "inlet" || cell.kind === "outlet" || cell.kind === "empty") return g;
      const next = g.map((row) => row.map((x) => ({ ...x })));
      next[r]![c]!.rot = (next[r]![c]!.rot + 1) % 4;
      return next;
    });
    playPipeRotate();
  }, []);

  const connected = reachesOutlet(grid);
  const [solved, setSolved] = useState(false);

  useEffect(() => {
    if (!connected || solvedRef.current) return;
    solvedRef.current = true;
    setSolved(true);
    playSuccessChime();
    onSolved();
  }, [connected, onSolved]);

  return (
    <div className={`${styles.wrap} ${solved ? styles.wrapSolved : ""}`}>
      <p className={styles.hint}>
        Click a brass joint to rotate it 90°. Route pressurized steam from the inlet (left) to the outlet.
      </p>
      <p className={styles.hintSub}>Lit joints carry steam; darken means no flow yet.</p>
      {solved && <p className={styles.solvedBanner}>Boiler pressure stable</p>}
      <div
        className={`${styles.interactiveZone} ${styles.grid}`}
        style={{ gridTemplateColumns: `repeat(${size}, ${cellPx}px)` }}
      >
        {grid.map((row, r) =>
          row.map((cell, c) => {
            const key = `${r},${c}`;
            const isLit = lit.has(key);
            return (
              <button
                key={key}
                type="button"
                className={`${styles.tile} ${styles.pipeCell} ${isLit ? styles.tileLit : ""}`}
                style={{ width: cellPx, height: cellPx, padding: 0 }}
                disabled={solved}
                onClick={() => rotate(r, c)}
              >
                <PipeGlyph cell={cell} lit={isLit} />
              </button>
            );
          }),
        )}
      </div>
      <div className="actions">
        <button type="button" className="bar-btn" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}