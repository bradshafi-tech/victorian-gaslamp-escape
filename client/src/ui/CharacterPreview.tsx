import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { PlayerAppearance } from "@victorian/shared";
import { VictorianAvatar } from "../game/procedural/Character";

function DustMotes() {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const arr = new Float32Array(48 * 3);
    for (let i = 0; i < 48; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 2;
      arr[i * 3 + 1] = Math.random() * 2.2;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 2;
    }
    return arr;
  }, []);
  useFrame((_, dt) => {
    if (!ref.current) return;
    ref.current.rotation.y += dt * 0.04;
    const pos = ref.current.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) + dt * 0.07;
      if (y > 2.2) y = 0;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#f3e6c8" size={0.022} transparent opacity={0.4} depthWrite={false} />
    </points>
  );
}

function Pedestal() {
  return (
    <group>
      <mesh position={[0, 0.08, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.5, 0.56, 0.14, 24]} />
        <meshStandardMaterial color="#4a4034" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.16, 0]} receiveShadow>
        <cylinderGeometry args={[0.44, 0.46, 0.035, 24]} />
        <meshStandardMaterial color="#c9a227" metalness={0.75} roughness={0.3} />
      </mesh>
      {[
        [-0.16, 0.185, -0.1],
        [0.1, 0.185, -0.12],
        [-0.06, 0.185, 0.12],
        [0.16, 0.185, 0.06],
        [0, 0.185, 0],
      ].map((p, i) => (
        <mesh key={i} position={p as [number, number, number]} receiveShadow>
          <boxGeometry args={[0.2, 0.025, 0.16]} />
          <meshStandardMaterial color={i % 2 ? "#5a5044" : "#6a6054"} roughness={0.9} />
        </mesh>
      ))}
      <group position={[-0.72, 0, 0.18]} scale={0.65}>
        <mesh position={[0, 0.42, 0]} castShadow>
          <cylinderGeometry args={[0.03, 0.04, 0.84, 8]} />
          <meshStandardMaterial color="#8a7018" metalness={0.7} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.88, 0]}>
          <sphereGeometry args={[0.075, 12, 12]} />
          <meshStandardMaterial
            color="#ffc070"
            emissive="#ff9a3a"
            emissiveIntensity={1.6}
            transparent
            opacity={0.85}
          />
        </mesh>
        <pointLight position={[0.35, 0.9, 0.45]} intensity={1.15} distance={4} color="#ffb060" />
      </group>
    </group>
  );
}

function Turntable({ appearance }: { appearance: PlayerAppearance }) {
  const group = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!group.current) return;
    group.current.rotation.y += dt * 0.3;
  });
  return (
    <group ref={group} position={[0, 0.18, 0]} scale={0.9}>
      <VictorianAvatar appearance={appearance} facing={0} moving={false} inspecting={false} lantern />
    </group>
  );
}

/** Keep full figure framed with breathing room. */
function FrameCamera() {
  const { camera, size } = useThree();
  const target = useMemo(() => new THREE.Vector3(0, 0.95, 0), []);

  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    // Pull back further on short/wide preview boxes
    const aspect = size.width / Math.max(1, size.height);
    const dist = Math.max(3.65, 2.35 / Math.max(.2,aspect));
    persp.position.set(1.4, 1.4, dist);
    persp.fov = 34;
    persp.near = 0.1;
    persp.far = 40;
    persp.up.set(0, 1, 0);
    persp.lookAt(target);
    persp.updateProjectionMatrix();
  }, [camera, size.width, size.height, target]);

  useFrame(() => {
    camera.lookAt(target);
  });

  return null;
}

export function CharacterPreview({ appearance }: { appearance: PlayerAppearance }) {
  return (
    <div className="char-preview">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [1.45, 1.35, 5.0], fov: 36, near: 0.1, far: 40 }}
        gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
        onCreated={({ camera }) => {
          camera.lookAt(0, 0.95, 0);
        }}
      >
        <FrameCamera />
        <directionalLight position={[-2,3,-3]} intensity={3} color="#a6dce5" />
        <fog attach="fog" args={["#120c08", 9, 18]} />
        <ambientLight intensity={1.3} color="#ffd8a8" />
        <directionalLight
          position={[2.0, 4.2, 3.2]}
          intensity={2.65}
          color="#fff0d0"
          castShadow
          shadow-mapSize={[512, 512]}
        />
        <directionalLight position={[0.3, 3.8, 2.0]} intensity={0.8} color="#ffe8b0" />
        <directionalLight position={[-1.4, 2.2, 1.2]} intensity={0.5} color="#c9a227" />
        <pointLight position={[0.45, 2.1, 1.7]} intensity={0.9} color="#ffc070" distance={6} />
        <Suspense fallback={null}>
          <Pedestal />
          <Turntable appearance={appearance} />
          <DustMotes />
        </Suspense>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <circleGeometry args={[1.4, 32]} />
          <meshStandardMaterial color="#1a120c" roughness={1} />
        </mesh>
      </Canvas>
    </div>
  );
}
