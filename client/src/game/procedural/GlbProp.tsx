import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { heightForRole, normalizeModel } from "../normalizeModel";

export function GlbProp({
  url,
  footprint,
  role = "default",
  open = false,
}: {
  url: string;
  footprint: { w: number; d: number };
  role?: string;
  open?: boolean;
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

  const lid = useMemo(() => scene.getObjectByName("WardLid"), [scene]);
  useFrame((_, dt) => {
    if (lid) lid.rotation.x = THREE.MathUtils.damp(lid.rotation.x, open ? -1.18 : 0, 7, dt);
  });

  // Mesh clones share buffers with the cached GLTF and other instances.
  return <primitive object={scene} dispose={null} />;
}
