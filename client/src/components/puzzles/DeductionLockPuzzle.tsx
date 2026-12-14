import { useState } from "react";
import { playClunk, playSuccessChime, playTick, playWrongBuzz } from "./foley";
import styles from "./puzzles.module.css";
import type { DeductionLockPayload, DeductionLockSolution, PuzzleModalProps } from "./types";

const SYMBOLS = ["◆", "●", "▲", "■", "✦", "◎"];
const SYMBOL_COLORS = ["#c94a4a", "#4a8ac9", "#4ac96a", "#c9a227", "#9a4ac9", "#c96a4a"];

type Guess = number[];

type Feedback = { brass: number; silver: number };

function score(guess: Guess, code: number[]): Feedback {
  let brass = 0;
  const codeCounts = new Map<number, number>();
  const guessCounts = new Map<number, number>();
  for (let i = 0; i < 4; i++) {
    if (guess[i] === code[i]) brass++;
    else {
      codeCounts.set(code[i]!, (codeCounts.get(code[i]!) ?? 0) + 1);
      guessCounts.set(guess[i]!, (guessCounts.get(guess[i]!) ?? 0) + 1);
    }
  }
  let silver = 0;
  for (const [sym, n] of guessCounts) {
    silver += Math.min(n, codeCounts.get(sym) ?? 0);
  }
  return { brass, silver };
}

export function DeductionLockPuzzle({
  solution,
  onSolved,
  onClose,
}: PuzzleModalProps<DeductionLockPayload, DeductionLockSolution>) {
  const code = (solution.code ?? [0, 1, 2, 3]).slice(0, 4).map((n) => Math.max(0, Math.min(5, n)));
  const [draft, setDraft] = useState<Guess>([0, 0, 0, 0]);
  const [history, setHistory] = useState<{ guess: Guess; fb: Feedback }[]>([]);
  const [won, setWon] = useState(false);

  const attemptsLeft = 7 - history.length;

  const cycleSlot = (i: number) => {
    if (won || attemptsLeft <= 0) return;
    setDraft((d) => {
      const next = [...d];
      next[i] = ((next[i]! + 1) % 6) as number;
      return next;
    });
    playTick();
  };

  const submit = () => {
    if (won || attemptsLeft <= 0) return;
    const fb = score(draft, code);
    setHistory((h) => [...h, { guess: [...draft], fb }]);
    if (fb.brass === 4) {
      playClunk();
      setWon(true);
      playSuccessChime();
      onSolved();
    } else {
      playWrongBuzz();
    }
  };

  return (
    <div className={`${styles.wrap} ${won ? styles.wrapSolved : ""}`}>
      <p className={styles.hint}>
        Cycle each dial, then set the pins. Gold pegs = correct symbol and position; silver = correct symbol only.
      </p>
      <p className={styles.meta}>{attemptsLeft > 0 ? `${attemptsLeft} attempts remaining` : "No attempts left"}</p>
      {won && <p className={styles.solvedBanner}>Lock disengaged</p>}
      <div className={`${styles.interactiveZone} ${styles.guessRow}`}>
        {draft.map((sym, i) => (
          <button
            key={i}
            type="button"
            className={styles.pinSlot}
            disabled={won || attemptsLeft <= 0}
            style={{ color: "#fff", background: SYMBOL_COLORS[sym] }}
            onClick={() => cycleSlot(i)}
            aria-label={`Slot ${i + 1}`}
          >
            {SYMBOLS[sym]}
          </button>
        ))}
        <button type="button" className="bar-btn" onClick={submit} disabled={won || attemptsLeft <= 0}>
          Set pins
        </button>
      </div>
      {history.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
          {history.map((row, i) => (
            <div key={i} className={styles.guessRow}>
              {row.guess.map((sym, j) => (
                <span key={j} className={styles.pinSlot} style={{ background: SYMBOL_COLORS[sym], cursor: "default" }}>
                  {SYMBOLS[sym]}
                </span>
              ))}
              <span className={styles.meta}>
                {Array.from({ length: row.fb.brass }, (_, k) => (
                  <span key={`b${k}`} className={`${styles.feedbackPeg} ${styles.pinBrass}`} />
                ))}
                {Array.from({ length: row.fb.silver }, (_, k) => (
                  <span key={`s${k}`} className={`${styles.feedbackPeg} ${styles.pinSilver}`} />
                ))}
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="actions">
        <button type="button" className="bar-btn" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}