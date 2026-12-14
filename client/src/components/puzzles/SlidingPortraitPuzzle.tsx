import { useCallback, useEffect, useMemo, useState } from "react";
import { mulberry32, pickSeed } from "@victorian/shared";
import { playClick, playSlide, playSuccessChime } from "./foley";
import styles from "./puzzles.module.css";
import type { PuzzleModalProps, SlidingPortraitPayload, SlidingPortraitSolution } from "./types";

function shuffleBoard(n: number, moves: number, seed: number): number[] {
  const total = n * n;
  const blankVal = total - 1;
  const tiles = Array.from({ length: total }, (_, i) => i);
  let blankIdx = blankVal;
  const rand = mulberry32(pickSeed(seed));

  // Legal sliding moves only — always solvable; blankVal stays the empty tile id
  for (let m = 0; m < moves; m++) {
    const neighbors: number[] = [];
    const r = Math.floor(blankIdx / n);
    const c = blankIdx % n;
    if (r > 0) neighbors.push(blankIdx - n);
    if (r < n - 1) neighbors.push(blankIdx + n);
    if (c > 0) neighbors.push(blankIdx - 1);
    if (c < n - 1) neighbors.push(blankIdx + 1);
    const next = neighbors[Math.floor(rand() * neighbors.length)]!;
    tiles[blankIdx] = tiles[next]!;
    tiles[next] = blankVal;
    blankIdx = next;
  }
  return tiles;
}

function isSolved(tiles: number[]): boolean {
  return tiles.every((v, i) => v === i);
}

export function SlidingPortraitPuzzle({
  payload,
  onSolved,
  onClose,
  seed = 1,
}: PuzzleModalProps<SlidingPortraitPayload, SlidingPortraitSolution>) {
  const n = Math.max(3, Math.min(5, payload.n ?? 4));
  const shuffleMoves = payload.shuffleMoves ?? n * n * 12;
  const solvedLayout = useMemo(() => Array.from({ length: n * n }, (_, i) => i), [n]);
  const [tiles, setTiles] = useState(() => shuffleBoard(n, shuffleMoves, seed));
  const [moves, setMoves] = useState(0);
  const [preview, setPreview] = useState(false);
  const [won, setWon] = useState(false);
  const blank = tiles.indexOf(n * n - 1);

  const tryMove = useCallback(
    (index: number) => {
      if (preview || won) return;
      const r = Math.floor(index / n);
      const c = index % n;
      const br = Math.floor(blank / n);
      const bc = blank % n;
      const adjacent = (Math.abs(r - br) === 1 && c === bc) || (Math.abs(c - bc) === 1 && r === br);
      if (!adjacent) return;
      const next = [...tiles];
      next[blank] = next[index]!;
      next[index] = n * n - 1;
      setTiles(next);
      setMoves((m) => m + 1);
      playSlide();
      if (isSolved(next)) {
        setWon(true);
        playSuccessChime();
        onSolved();
      }
    },
    [blank, n, onSolved, preview, won, tiles],
  );

  const tryMoveBlankNeighbor = useCallback(
    (dr: number, dc: number) => {
      if (preview || won) return;
      const br = Math.floor(blank / n);
      const bc = blank % n;
      const nr = br + dr;
      const nc = bc + dc;
      if (nr < 0 || nc < 0 || nr >= n || nc >= n) return;
      tryMove(nr * n + nc);
    },
    [blank, n, preview, won, tryMove],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (won || preview) return;
      const map: Record<string, [number, number]> = {
        ArrowUp: [1, 0],
        ArrowDown: [-1, 0],
        ArrowLeft: [0, 1],
        ArrowRight: [0, -1],
      };
      const delta = map[e.key];
      if (!delta) return;
      e.preventDefault();
      tryMoveBlankNeighbor(delta[0], delta[1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview, won, tryMoveBlankNeighbor]);

  const display = preview ? solvedLayout : tiles;
  const cell = Math.min(72, Math.floor(280 / n));

  return (
    <div className={`${styles.wrap} ${won ? styles.wrapSolved : ""}`}>
      <p className={styles.hint}>
        Slide the brass portrait tiles into order (1 → {n * n - 1}); the empty square completes the frame.
      </p>
      <p className={styles.hintSub}>Tip: use arrow keys to slide tiles into the gap.</p>
      {won && <p className={styles.solvedBanner}>Portrait restored</p>}
      <div className={styles.meta}>
        <span>Moves: {moves}</span>
      </div>
      <div className={`${styles.interactiveZone} ${styles.grid}`} style={{ gridTemplateColumns: `repeat(${n}, ${cell}px)` }}>
        {display.map((v, i) => {
          const blankCell = v === n * n - 1;
          return (
            <button
              key={i}
              type="button"
              disabled={blankCell || preview || won}
              className={`${styles.tile} ${blankCell ? styles.tileBlank : ""} ${won ? styles.tileSolved : ""}`}
              style={{ width: cell, height: cell, fontSize: n > 4 ? "0.85rem" : "1rem" }}
              onClick={() => tryMove(i)}
            >
              {blankCell ? "" : v + 1}
            </button>
          );
        })}
      </div>
      <div className="row">
        <button
          type="button"
          className={`bar-btn ${preview ? styles.previewHold : ""}`}
          disabled={won}
          onPointerDown={() => setPreview(true)}
          onPointerUp={() => setPreview(false)}
          onPointerLeave={() => setPreview(false)}
          onPointerCancel={() => setPreview(false)}
        >
          Hold to preview
        </button>
        <button
          type="button"
          className="bar-btn"
          disabled={won}
          onClick={() => {
            setTiles(shuffleBoard(n, shuffleMoves, seed + moves));
            setMoves(0);
            playClick();
          }}
        >
          Reshuffle
        </button>
      </div>
      <div className="actions">
        <button type="button" className="bar-btn" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}