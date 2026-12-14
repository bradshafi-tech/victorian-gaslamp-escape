import { useLayoutEffect, useEffect } from "react";
import { soundscape } from "../audio/soundscape";
import { useGame } from "../state/gameStore";

/** Full-bleed scare flash after repeated wrong clicks. */
export function JumpScareOverlay() {
  const scare = useGame((s) => s.jumpscare);
  const dismissJumpscare = useGame((s) => s.dismissJumpscare);

  // Fire scream in the same frame the image mounts (before browser paint).
  useLayoutEffect(() => {
    if (!scare) return;
    soundscape.playJumpscare(scare.voice);
  }, [scare]);

  useEffect(() => {
    if (!scare) return;
    const t = window.setTimeout(() => dismissJumpscare(), 3200);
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
      <div className="jumpscare-flash jumpscare-flash-white" aria-hidden />
      <div className="jumpscare-flash jumpscare-flash-red" aria-hidden />
      <img className="jumpscare-img" src={scare.image} alt="" draggable={false} />
      <div className="jumpscare-vignette" aria-hidden />
      <div className="jumpscare-grain" aria-hidden />
    </div>
  );
}
