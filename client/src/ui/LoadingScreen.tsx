import { useGame } from "../state/gameStore";

export function LoadingScreen() {
  const message = useGame((s) => s.loadingMessage) || "Creating map & puzzles…";
  const progress = useGame((s) => s.loadingProgress);

  return (
    <div className="loading-screen" role="status" aria-live="polite" aria-busy="true">
      <div className="loading-panel panel">
        <div className="loading-eyebrow">Victorian Gaslamp Escape</div>
        <h2 className="loading-title">{message}</h2>
        <div className="loading-bar" aria-hidden>
          <div
            className="loading-bar-fill"
            style={{ width: `${Math.max(8, Math.min(100, progress))}%` }}
          />
        </div>
        <p className="loading-hint">Lighting lamps · laying footpaths · seeding riddles</p>
      </div>
    </div>
  );
}
