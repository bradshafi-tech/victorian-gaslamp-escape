import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { playSuccessChime, playTick } from "./foley";
import styles from "./puzzles.module.css";
import type { CryptexPayload, CryptexSolution, PuzzleModalProps } from "./types";

const ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function wrapLetter(letter: string, delta: number): string {
  const i = ALPHA.indexOf(letter);
  if (i < 0) return "A";
  return ALPHA[((i + delta) % 26 + 26) % 26]!;
}

export function CryptexPuzzle({
  payload,
  solution,
  onSolved,
  onClose,
}: PuzzleModalProps<CryptexPayload, CryptexSolution>) {
  const word = (solution.word || "LOCK").toUpperCase().replace(/[^A-Z]/g, "");
  const ringCount = Math.max(4, Math.min(5, payload.rings ?? (word.length || 4)));
  const target = useMemo(() => {
    const w = word.padEnd(ringCount, "A").slice(0, ringCount);
    return w.split("");
  }, [ringCount, word]);

  const [rings, setRings] = useState(() => target.map((l) => wrapLetter(l, 5)));
  const [focusRing, setFocusRing] = useState(0);
  const solvedRef = useRef(false);
  const [solved, setSolved] = useState(false);

  const step = useCallback((index: number, delta: number) => {
    if (solvedRef.current) return;
    setRings((prev) => {
      const next = [...prev];
      next[index] = wrapLetter(next[index]!, delta);
      return next;
    });
    playTick();
  }, []);

  const matches = rings.every((l, i) => l === target[i]);

  useEffect(() => {
    if (!matches || solvedRef.current) return;
    solvedRef.current = true;
    setSolved(true);
    playSuccessChime();
    onSolved();
  }, [matches, onSolved]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (solvedRef.current) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setFocusRing((f) => Math.max(0, f - 1));
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setFocusRing((f) => Math.min(ringCount - 1, f + 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        step(focusRing, -1);
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        step(focusRing, 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focusRing, ringCount, step]);

  return (
    <div className={`${styles.wrap} ${solved ? styles.wrapSolved : ""}`}>
      <p className={styles.hint}>Align each engraved ring until the cipher word lines up on the brass index line.</p>
      <p className={styles.hintSub}>← → pick a ring; ↑ ↓ step its letter.</p>
      {solved && <p className={styles.solvedBanner}>Cryptex opens</p>}
      <div className={`${styles.interactiveZone} ${styles.ringRow}`}>
        {rings.map((letter, i) => (
          <div
            key={i}
            className={`${styles.ringColumn} ${i === focusRing ? styles.ringColumnFocused : ""}`}
          >
            <button
              type="button"
              className={`bar-btn ${styles.ringBtn}`}
              disabled={solved}
              onClick={() => step(i, -1)}
              aria-label={`Ring ${i + 1} previous letter`}
            >
              ▲
            </button>
            <span className={styles.ringDisplay} aria-live="polite">
              {letter}
            </span>
            <button
              type="button"
              className={`bar-btn ${styles.ringBtn}`}
              disabled={solved}
              onClick={() => step(i, 1)}
              aria-label={`Ring ${i + 1} next letter`}
            >
              ▼
            </button>
          </div>
        ))}
      </div>
      <div className="actions">
        <button type="button" className="bar-btn" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}