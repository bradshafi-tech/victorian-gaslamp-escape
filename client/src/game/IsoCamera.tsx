import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useGame } from "../state/gameStore";

/** True isometric pitch ≈ 35.264° */
const ISO_PITCH = Math.atan(1 / Math.sqrt(2));

export function IsoCameraControls() {
  const corner = useGame((s) => s.cameraCorner);
  const rotate = useGame((s) => s.rotateCamera);
  const layout = useGame((s) => s.state?.layout);
  const { camera, gl, size, set } = useThree();
  const zoom = useRef(18);
  const pan = useRef(new THREE.Vector3(4, 0.8, 4));
  const roomCenter = useRef(new THREE.Vector3(4, 0.8, 4));
  const dragging = useRef(false);
  const last = useRef({ x: 0, y: 0 });
  const ready = useRef(false);

  // Re-anchor whenever room size changes
  useEffect(() => {
    if (!layout) return;
    const cx = layout.width / 2;
    const cz = layout.depth / 2;
    roomCenter.current.set(cx, 0.8, cz);
    pan.current.set(cx, 0.8, cz);
    // Fit zoom to room diagonal
    const span = Math.max(layout.width, layout.depth);
    zoom.current = THREE.MathUtils.clamp(span * 1.55, 14, 28);
  }, [layout?.width, layout?.depth, layout?.seed]);

  useEffect(() => {
    const cam = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200);
    cam.position.set(20, 20, 20);
    set({ camera: cam });
    ready.current = true;
    return () => {
      ready.current = false;
    };
  }, [set]);

  useEffect(() => {
    const el = gl.domElement;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom.current = THREE.MathUtils.clamp(zoom.current + e.deltaY * 0.035, 12, 36);
    };
    const onDown = (e: PointerEvent) => {
      if (e.button === 1 || e.button === 2 || e.shiftKey) {
        dragging.current = true;
        last.current = { x: e.clientX, y: e.clientY };
      }
    };
    const onUp = () => {
      dragging.current = false;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging.current) return;
      const dx = e.clientX - last.current.x;
      const dy = e.clientY - last.current.y;
      last.current = { x: e.clientX, y: e.clientY };
      const yaw = corner * (Math.PI / 2) + Math.PI / 4;
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      pan.current.addScaledVector(right, -dx * 0.02);
      pan.current.addScaledVector(forward, -dy * 0.02);
      // Clamp pan near room center so the diorama never leaves the frame
      const maxPan = Math.max(layout?.width ?? 8, layout?.depth ?? 8) * 0.35;
      pan.current.x = THREE.MathUtils.clamp(
        pan.current.x,
        roomCenter.current.x - maxPan,
        roomCenter.current.x + maxPan
      );
      pan.current.z = THREE.MathUtils.clamp(
        pan.current.z,
        roomCenter.current.z - maxPan,
        roomCenter.current.z + maxPan
      );
      pan.current.y = 0.8;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "q" || e.key === "Q") rotate(-1);
      if (e.key === "e" || e.key === "E") rotate(1);
    };
    const onCtx = (e: Event) => e.preventDefault();
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("keydown", onKey);
    el.addEventListener("contextmenu", onCtx);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("keydown", onKey);
      el.removeEventListener("contextmenu", onCtx);
    };
  }, [gl, corner, rotate, layout?.width, layout?.depth]);

  useFrame(() => {
    if (!ready.current) return;
    const cam = camera as THREE.OrthographicCamera;
    if (!(cam instanceof THREE.OrthographicCamera)) return;
    const aspect = size.width / Math.max(1, size.height);
    // Slight vertical bias so HUD top/bottom leave the diorama visually centered
    const viewSize = zoom.current;
    cam.left = (-viewSize * aspect) / 2;
    cam.right = (viewSize * aspect) / 2;
    cam.top = viewSize / 2 + 0.6;
    cam.bottom = -viewSize / 2 + 0.6;
    cam.zoom = 1;

    const yaw = corner * (Math.PI / 2) + Math.PI / 4;
    const dist = 32;
    const target = pan.current;
    cam.position.set(
      target.x + Math.sin(yaw) * dist,
      target.y + Math.tan(ISO_PITCH) * dist,
      target.z + Math.cos(yaw) * dist
    );
    cam.lookAt(target);
    cam.updateProjectionMatrix();
  });

  return null;
}
