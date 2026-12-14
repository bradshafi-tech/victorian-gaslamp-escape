import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect } from "react";
import { RoomScene } from "./game/RoomScene";
import { Hud } from "./ui/Hud";
import { useGame } from "./state/gameStore";
import { preloadJumpscareImages } from "./game/jumpscare";
import { soundscape } from "./audio/soundscape";

function MoveTicker() {
  const tickMove = useGame((s) => s.tickMove);
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      tickMove(dt);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [tickMove]);
  return null;
}

export default function App() {
  const hasState = useGame((s) => !!s.state && !s.lobbyOpen);
  const roomLoading = useGame((s) => s.roomLoading);
  const unlockAudio = useGame((s) => s.unlockAudio);
  const hydrateAccount = useGame((s) => s.hydrateAccount);

  useEffect(() => {
    void hydrateAccount();
  }, [hydrateAccount]);

  useEffect(() => {
    preloadJumpscareImages();
    const unlock = () => {
      unlockAudio();
      soundscape.preloadJumpscares();
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [unlockAudio]);

  return (
    <div className="game-root">
      <div className="canvas-wrap">
        {hasState && (
          <Canvas
            shadows
            dpr={roomLoading ? [1, 1] : [1, 1.5]}
            gl={{ antialias: !roomLoading, powerPreference: "high-performance" }}
          >
            <Suspense fallback={null}>
              <RoomScene />
            </Suspense>
          </Canvas>
        )}
      </div>
      <MoveTicker />
      <Hud />
    </div>
  );
}
