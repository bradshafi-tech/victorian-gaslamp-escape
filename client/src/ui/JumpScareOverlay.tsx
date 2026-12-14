import { useEffect } from "react";
import { useGame } from "../state/gameStore";

/** Full-bleed scare flash after repeated wrong clicks. */
export function JumpScareOverlay() {
  const scare = useGame((s) => s.jumpscare);
  const dismissJumpscare = useGame((s) => s.dismissJumpscare);

  useEffect(() => {
    if (!scare) return;
    const t = window.setTimeout(() => dismissJumpscare(), 2100);
    return () => window.clearTimeout(t);
  }, [scare, dismissJumpscare]);

  if (!scare) return null;

  return (
    <div
      className="jumpscare"
      role="alert"
      aria-live="assertive"
      onClick={() => dismissJumpscare()}
      onKeyDown={(e) => {
        if (e.key === "Escape" || e.key === "Enter" || e.key === " ") dismissJumpscare();
      }}
    >
      <img className="jumpscare-img" src={scare.image} alt="" draggable={false} />
      <div className="jumpscare-vignette" aria-hidden />
    </div>
  );
}
