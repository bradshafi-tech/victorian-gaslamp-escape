import { useEffect, useState, type CSSProperties } from "react";
import * as THREE from "three";
import { useGame } from "../state/gameStore";
import { viewBridge } from "../game/viewBridge";

type ScreenLabel = {
  id: string;
  kind: "speech" | "name";
  name: string;
  text: string;
  left: number;
  top: number;
};

const _v = new THREE.Vector3();

/** RuneScape-style overhead labels — plain HUD DOM, never drei/CSS3D (that forced vertical glyphs). */
const BUBBLE_STYLE: CSSProperties = {
  position: "absolute",
  pointerEvents: "none",
  display: "block",
  boxSizing: "border-box",
  width: "max-content",
  maxWidth: "min(320px, 75vw)",
  padding: "5px 12px",
  borderRadius: 6,
  background: "rgba(18, 12, 8, 0.88)",
  border: "1px solid rgba(201, 162, 39, 0.55)",
  boxShadow: "0 2px 8px rgba(0, 0, 0, 0.45)",
  fontSize: 14,
  lineHeight: 1.25,
  fontFamily: '"Libre Baskerville", Georgia, serif',
  whiteSpace: "nowrap",
  wordBreak: "keep-all",
  overflowWrap: "normal",
  writingMode: "horizontal-tb",
  textOrientation: "mixed",
  direction: "ltr",
  textAlign: "left",
  transform: "translate(-50%, -100%)",
  zIndex: 1,
};

const NAME_STYLE: CSSProperties = {
  ...BUBBLE_STYLE,
  padding: "2px 6px",
  background: "transparent",
  border: "none",
  boxShadow: "none",
  fontSize: 11,
  color: "#c9a227",
  fontFamily: "Cinzel, Georgia, serif",
  letterSpacing: "0.04em",
  textShadow: "0 1px 2px rgba(0,0,0,0.9)",
};

export function SpeechOverlay() {
  const hasPlayers = useGame((s) => !!s.state);
  const [labels, setLabels] = useState<ScreenLabel[]>([]);

  useEffect(() => {
    if (!hasPlayers) {
      setLabels([]);
      return;
    }
    const tick = () => {
      const state = useGame.getState().state;
      const cam = viewBridge.camera;
      const w = viewBridge.width;
      const h = viewBridge.height;
      if (!state || !cam || w < 2 || h < 2) {
        setLabels((prev) => (prev.length ? [] : prev));
        return;
      }
      const now = Date.now();
      const next: ScreenLabel[] = [];
      for (const p of Object.values(state.players)) {
        const b = p.bubble;
        const speaking = !!(b && !b.emote && b.text && now - b.at < 4500);
        _v.set(p.x + 0.5, 1.85, p.z + 0.5).project(cam);
        if (_v.z > 1) continue;
        const left = (_v.x * 0.5 + 0.5) * w;
        const top = (-_v.y * 0.5 + 0.5) * h;
        const name = p.appearance.name || "Investigator";
        if (speaking) {
          next.push({
            id: `s-${p.id}`,
            kind: "speech",
            name,
            text: String(b!.text).slice(0, 80),
            left,
            top,
          });
        } else {
          next.push({
            id: `n-${p.id}`,
            kind: "name",
            name,
            text: "",
            left,
            top,
          });
        }
      }
      setLabels((prev) => {
        if (
          prev.length === next.length &&
          prev.every(
            (p, i) =>
              p.id === next[i]!.id &&
              p.kind === next[i]!.kind &&
              p.text === next[i]!.text &&
              p.name === next[i]!.name &&
              Math.abs(p.left - next[i]!.left) < 1.5 &&
              Math.abs(p.top - next[i]!.top) < 1.5
          )
        ) {
          return prev;
        }
        return next;
      });
    };
    tick();
    const id = window.setInterval(tick, 50);
    return () => clearInterval(id);
  }, [hasPlayers]);

  if (!labels.length) return null;

  return (
    <div
      className="speech-overlay"
      aria-hidden
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 4,
        overflow: "hidden",
      }}
    >
      {labels.map((b) =>
        b.kind === "speech" ? (
          <div key={b.id} style={{ ...BUBBLE_STYLE, left: b.left, top: b.top }}>
            <span style={{ color: "#c9a227", fontWeight: 700, fontFamily: "Cinzel, Georgia, serif" }}>
              {b.name}:
            </span>
            <span style={{ color: "#ffe9a8" }}> {b.text}</span>
          </div>
        ) : (
          <div key={b.id} style={{ ...NAME_STYLE, left: b.left, top: b.top }}>
            {b.name}
          </div>
        )
      )}
    </div>
  );
}
