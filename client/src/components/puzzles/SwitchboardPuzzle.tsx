import { useEffect, useMemo, useRef, useState } from "react";
import { playClick, playSuccessChime, playSwitchToggle } from "./foley";
import styles from "./puzzles.module.css";
import type { PuzzleModalProps, SwitchboardPayload, SwitchboardSolution } from "./types";

export function SwitchboardPuzzle({
  payload,
  solution,
  onSolved,
  onClose,
}: PuzzleModalProps<SwitchboardPayload, SwitchboardSolution>) {
  const bits = Math.max(4, Math.min(12, payload.bits ?? 8));
  const mask = (solution.mask ?? 0) & ((1 << bits) - 1);
  const [state, setState] = useState(0);
  const solvedRef = useRef(false);
  const [solved, setSolved] = useState(false);

  const matches = useMemo(() => state === mask, [mask, state]);

  useEffect(() => {
    if (!matches || solvedRef.current) return;
    solvedRef.current = true;
    setSolved(true);
    playSuccessChime();
    onSolved();
  }, [matches, onSolved]);

  const toggle = (bit: number) => {
    if (solvedRef.current) return;
    setState((s) => s ^ (1 << bit));
    playSwitchToggle();
  };

  return (
    <div className={`${styles.wrap} ${solved ? styles.wrapSolved : ""}`}>
      <p className={styles.hint}>
        Throw each knife switch to match the cipher diagram. Outlined slots hint the target pattern.
      </p>
      <p className={styles.meta}>
        Live: <code>{state.toString(2).padStart(bits, "0")}</code> · Target:{" "}
        <code>{mask.toString(2).padStart(bits, "0")}</code>
      </p>
      {solved && <p className={styles.solvedBanner}>Circuit aligned</p>}
      <div className={`${styles.interactiveZone} ${styles.switchRow}`}>
        {Array.from({ length: bits }, (_, bit) => {
          const on = (state >> bit) & 1;
          const want = (mask >> bit) & 1;
          return (
            <button
              key={bit}
              type="button"
              className={`bar-btn ${styles.switchBtn} ${on ? styles.switchOn : ""} ${want ? styles.switchTargetHint : ""}`}
              disabled={solved}
              onClick={() => toggle(bit)}
              aria-pressed={!!on}
              title={`Switch ${bit + 1}${want ? " (target ON)" : ""}`}
            >
              {bit + 1}
            </button>
          );
        })}
        <button
          type="button"
          className="bar-btn"
          disabled={solved}
          onClick={() => {
            setState(0);
            playClick();
          }}
        >
          All off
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