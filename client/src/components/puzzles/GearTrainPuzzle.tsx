import { useEffect, useRef, useState } from "react";
import { playGearMesh, playSuccessChime } from "./foley";
import styles from "./puzzles.module.css";
import type { GearTrainPayload, GearTrainSolution, PuzzleModalProps } from "./types";

const SIZES = ["Small", "Medium", "Large"] as const;

export function GearTrainPuzzle({
  solution,
  onSolved,
  onClose,
}: PuzzleModalProps<GearTrainPayload, GearTrainSolution>) {
  const target = (solution.pegs ?? [0, 1, 2]) as [number, number, number];
  const [pegs, setPegs] = useState<[number, number, number]>([2, 0, 1]);
  const solvedRef = useRef(false);
  const [solved, setSolved] = useState(false);

  const meshOk =
    pegs[0]! < pegs[1]! && pegs[1]! < pegs[2]! && new Set(pegs).size === 3;
  const matches = pegs.every((v, i) => v === target[i]);

  useEffect(() => {
    if (!matches || solvedRef.current) return;
    solvedRef.current = true;
    setSolved(true);
    playSuccessChime();
    onSolved();
  }, [matches, onSolved]);

  return (
    <div className={`${styles.wrap} ${solved ? styles.wrapSolved : ""}`}>
      <p className={styles.hint}>
        Seat one gear on each peg so sizes ascend left to right (small → medium → large) and all three mesh.
      </p>
      <p className={`${styles.meta} ${meshOk ? styles.metaOk : styles.metaWarn}`}>
        {meshOk ? "Teeth engage — train turns smoothly." : "Gears clash or skip — reorder sizes."}
      </p>
      {solved && <p className={styles.solvedBanner}>Drive train engaged</p>}
      <div className={`${styles.interactiveZone} ${styles.ringRow}`}>
        {pegs.map((p, i) => (
          <label key={i} style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
            <span style={{ color: "var(--brass)", fontSize: "0.85rem" }}>Peg {i + 1}</span>
            <select
              className={styles.gearSelect}
              disabled={solved}
              value={p}
              onChange={(e) => {
                const v = Number(e.target.value) as 0 | 1 | 2;
                setPegs((prev) => {
                  const next: [number, number, number] = [...prev];
                  next[i] = v;
                  return next;
                });
                playGearMesh();
              }}
            >
              {SIZES.map((label, idx) => (
                <option key={label} value={idx}>
                  {label}
                </option>
              ))}
            </select>
          </label>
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