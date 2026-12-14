import { useEffect, useRef, useState } from "react";
import { playClunk, playPour, playSuccessChime, playTick } from "./foley";
import styles from "./puzzles.module.css";
import type { PotionBalancePayload, PotionBalanceSolution, PuzzleModalProps } from "./types";

type Jugs = [number, number];

export function PotionBalancePuzzle({
  payload,
  onSolved,
  onClose,
}: PuzzleModalProps<PotionBalancePayload, PotionBalanceSolution>) {
  const capA = payload.jugs?.[0] ?? 8;
  const capB = payload.jugs?.[1] ?? 5;
  const target = payload.target ?? 4;
  const [levels, setLevels] = useState<Jugs>([0, 0]);
  const solvedRef = useRef(false);
  const [solved, setSolved] = useState(false);

  const matches = levels[0] === target || levels[1] === target;

  useEffect(() => {
    if (!matches || solvedRef.current) return;
    solvedRef.current = true;
    setSolved(true);
    playSuccessChime();
    onSolved();
  }, [matches, onSolved]);

  const fill = (which: 0 | 1) => {
    if (solvedRef.current) return;
    setLevels((l) => {
      const next: Jugs = [...l];
      next[which] = which === 0 ? capA : capB;
      return next;
    });
    playTick();
  };

  const empty = (which: 0 | 1) => {
    if (solvedRef.current) return;
    setLevels((l) => {
      const next: Jugs = [...l];
      next[which] = 0;
      return next;
    });
    playClunk();
  };

  const pour = (from: 0 | 1, to: 0 | 1) => {
    if (solvedRef.current) return;
    setLevels((l) => {
      const next: Jugs = [...l];
      const destCap = to === 0 ? capA : capB;
      const room = destCap - next[to]!;
      const amount = Math.min(next[from]!, room);
      next[from]! -= amount;
      next[to]! += amount;
      return next;
    });
    playPour();
  };

  const renderJug = (which: 0 | 1, cap: number) => {
    const level = levels[which]!;
    const pct = cap > 0 ? (level / cap) * 100 : 0;
    const atTarget = level === target;
    return (
      <div className={styles.jug}>
        <div className={styles.jugVessel}>
          <div
            className={styles.jugFill}
            style={{
              height: `${pct}%`,
              opacity: atTarget ? 1 : 0.92,
              boxShadow: atTarget ? "inset 0 0 8px rgba(232, 200, 74, 0.35)" : undefined,
            }}
          />
        </div>
        <p style={{ margin: "0.35rem 0 0", color: "var(--brass)" }}>
          Jug {which === 0 ? "A" : "B"}: {level} / {cap}
        </p>
      </div>
    );
  };

  return (
    <div className={`${styles.wrap} ${solved ? styles.wrapSolved : ""}`}>
      <p className={styles.hint}>
        Measure exactly <strong>{target}</strong> drams in either alembic using fill, empty, and pour.
      </p>
      <p className={styles.hintSub}>Capacities: A = {capA}, B = {capB}.</p>
      {solved && <p className={styles.solvedBanner}>Balance achieved</p>}
      <div className={`${styles.interactiveZone} ${styles.jugRow}`}>
        {renderJug(0, capA)}
        {renderJug(1, capB)}
      </div>
      <div className="row" style={{ flexWrap: "wrap", justifyContent: "center" }}>
        <button type="button" className="bar-btn" disabled={solved} onClick={() => fill(0)}>
          Fill A
        </button>
        <button type="button" className="bar-btn" disabled={solved} onClick={() => fill(1)}>
          Fill B
        </button>
        <button type="button" className="bar-btn" disabled={solved} onClick={() => empty(0)}>
          Empty A
        </button>
        <button type="button" className="bar-btn" disabled={solved} onClick={() => empty(1)}>
          Empty B
        </button>
        <button type="button" className="bar-btn" disabled={solved} onClick={() => pour(0, 1)}>
          A → B
        </button>
        <button type="button" className="bar-btn" disabled={solved} onClick={() => pour(1, 0)}>
          B → A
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