import { useEffect, useRef, useState } from "react";
import { playOrganKey, playSuccessChime, playTick } from "./foley";
import styles from "./puzzles.module.css";
import type { OrganChimePayload, OrganChimeSolution, PuzzleModalProps } from "./types";

const DEFAULT_KEYS = ["C", "D", "E", "F", "G", "A"];

export function OrganChimePuzzle({
  payload,
  solution,
  onSolved,
  onClose,
}: PuzzleModalProps<OrganChimePayload, OrganChimeSolution>) {
  const target = (solution.notes ?? ["C", "E", "G"]).map((n) => n.toUpperCase());
  const keys = payload.keys ?? DEFAULT_KEYS;
  const [played, setPlayed] = useState<string[]>([]);
  const solvedRef = useRef(false);
  const [solved, setSolved] = useState(false);

  const push = (note: string) => {
    if (solvedRef.current) return;
    playOrganKey(note);
    setPlayed((prev) => {
      const next = [...prev, note];
      if (next.length > target.length) return next.slice(-target.length);
      return next;
    });
  };

  const matches =
    played.length === target.length && played.every((n, i) => n === target[i]);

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
      const digit = Number(e.key);
      if (digit >= 1 && digit <= keys.length) {
        e.preventDefault();
        push(keys[digit - 1]!);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keys]);

  return (
    <div className={`${styles.wrap} ${solved ? styles.wrapSolved : ""}`}>
      <p className={styles.hint}>
        Play the hymn on the pipe chimes — last {target.length} notes must match the clue.
      </p>
      <p className={styles.meta}>
        Sequence: {played.join(" · ") || "—"} ({played.length}/{target.length})
      </p>
      <p className={styles.hintSub}>Keys 1–{keys.length} map to chimes left to right.</p>
      {solved && <p className={styles.solvedBanner}>Hymn verified</p>}
      <div className={`${styles.interactiveZone} ${styles.organKeys}`}>
        {keys.map((n, i) => (
          <button
            key={n}
            type="button"
            className={`bar-btn ${styles.organKey}`}
            disabled={solved}
            onClick={() => push(n)}
            title={`${n} (key ${i + 1})`}
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          className="bar-btn"
          disabled={solved}
          onClick={() => {
            setPlayed([]);
            playTick();
          }}
        >
          Clear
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