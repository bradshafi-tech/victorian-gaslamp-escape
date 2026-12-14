import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { heightForRole, normalizeModel } from "../normalizeModel";

export function GlbProp({
  url,
  footprint,
  role = "default",
}: {
  url: string;
  footprint: { w: number; d: number };
  role?: string;
}) {
  const gltf = useGLTF(url);
  // Street posts only — candles / handheld lanterns stay compact
  const scaleRole =
    role === "streetlamp" || /streetlight|lightpost|post_lantern|lamp_post/i.test(url)
      ? "streetlamp"
      : role;
  const targetH = heightForRole(scaleRole);
  const scene = useMemo(() => {
    const clone = gltf.scene.clone(true);
    normalizeModel(clone, footprint, targetH, scaleRole);
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    return clone;
  }, [gltf.scene, footprint.w, footprint.d, targetH, scaleRole]);

  useEffect(() => {
    return () => {
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
    };
  }, [scene]);

  return <primitive object={scene} />;
}
