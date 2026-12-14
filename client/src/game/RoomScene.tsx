import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Html } from "@react-three/drei";
import { yawToward, type PropDef, type RoomRuntimeState } from "@victorian/shared";
import { useGame } from "../state/gameStore";
import { IsoCameraControls } from "./IsoCamera";
import { ProceduralProp } from "./procedural/Furniture";
import { VictorianAvatar } from "./procedural/Character";
import { FirstPerson, useView } from "./FirstPerson";
import { viewBridge } from "./viewBridge";

const TILE = 1;

function ViewBridgeSync() {
  const { camera, size } = useThree();
  useFrame(() => {
    viewBridge.camera = camera;
    viewBridge.width = size.width;
    viewBridge.height = size.height;
  });
  return null;
}

export function RoomScene() {
  const first = useView(s => s.first);
  const state = useGame((s) => s.state);
  const path = useGame((s) => s.path);
  const activePuzzle = useGame((s) => s.activePuzzle);
  const localId = useGame((s) => s.localPlayerId);
  if (!state) return null;
  const moving = path.length > 0;
  const bright = !!state.layout.testKitchen;
  const exterior = !!state.layout.mood?.exterior;
  const theme = state.layout.theme;
  const voidColor = bright
    ? "#1a1410"
    : exterior
      ? state.layout.mood?.sky ?? "#05060c"
      : "#05060a";
  return (
    <>
      <RoomReadyGate />
      <ViewBridgeSync />
      {first ? <FirstPerson /> : <IsoCameraControls />}
      <color attach="background" args={[voidColor]} />
      {/* Distance darkness — Exp2 outdoors so unlit areas fall into midnight without grey patches.
          Linear indoors so the cutaway room doesn't wash out under the distant iso camera. */}
      {bright ? (
        <fog attach="fog" args={[voidColor, 70, 120]} />
      ) : exterior ? (
        <fogExp2 attach="fog" args={[voidColor, 0.024]} />
      ) : (
        <fog attach="fog" args={[voidColor, 48, 90]} />
      )}
      {bright ? (
        <>
          <ambientLight intensity={0.85} color="#fff4e0" />
          <hemisphereLight args={["#ffe8c8", "#3a2818", 0.55]} />
          <directionalLight
            position={[8, 14, 6]}
            intensity={0.65}
            color="#ffe0b0"
            castShadow={false}
          />
        </>
      ) : exterior ? (
        <MoonlitExterior mood={state.layout.mood} theme={theme} />
      ) : (
        <>
          {/* Dim void — lantern + hearth do the reading light */}
          <ambientLight intensity={0.52} color="#f2ceb6" />
          <hemisphereLight args={["#ffe4c4", "#a97a61", .82]} />
          <directionalLight position={[-5,9,6]} color="#bdcaff" intensity={.86} />
        </>
      )}
      <RoomShell layout={state.layout} />
      {!first && <FloorGrid layout={state.layout} />}
      {state.layout.props
        .filter((p) => !p.taken)
        .map((p) => (
          <PropClickable key={p.id} prop={p} />
        ))}
      <HintWorldArrow />
      <CrateTargetBeacon layout={state.layout} />
      {!first && <Reticle />}
      <Players
        state={state}
        localId={localId}
        localMoving={moving}
        inspecting={!!activePuzzle}
      />
      {exterior ? (
        <ThemedAtmosphere
          theme={theme}
          width={state.layout.width}
          depth={state.layout.depth}
        />
      ) : (
        <SnowOutside width={state.layout.width} depth={state.layout.depth} />
      )}
    </>
  );
}

/**
 * Hold the loading overlay until the chamber has actually rendered —
 * not just until map generation finished.
 */
function RoomReadyGate() {
  const roomLoading = useGame((s) => s.roomLoading);
  const finishRoomLoad = useGame((s) => s.finishRoomLoad);
  const frames = useRef(0);
  const startedAt = useRef(0);

  useEffect(() => {
    if (!roomLoading) return;
    frames.current = 0;
    startedAt.current = 0;
    // Safety so a failed GLB never traps the player on the overlay
    const t = window.setTimeout(() => finishRoomLoad(), 14000);
    return () => window.clearTimeout(t);
  }, [roomLoading, finishRoomLoad]);

  useFrame(() => {
    if (!roomLoading) return;
    if (!startedAt.current) {
      startedAt.current = performance.now();
      useGame.setState({
        loadingMessage: "Entering the chamber…",
        loadingProgress: 96,
      });
    }
    frames.current += 1;
    const elapsed = performance.now() - startedAt.current;
    // Stay until the room has been rendering ~1.6s (player is actually in-scene)
    if (frames.current >= 28 && elapsed >= 1600) {
      finishRoomLoad();
    } else if (frames.current % 12 === 0 && elapsed > 400) {
      useGame.setState({ loadingProgress: Math.min(99, 92 + Math.floor(elapsed / 200)) });
    }
  });

  return null;
}

/** Dark moonlight — cool rim only; player lantern / lit lamps do visibility. */
function MoonlitExterior({
  mood,
  theme,
}: {
  mood: RoomRuntimeState["layout"]["mood"];
  theme: RoomRuntimeState["layout"]["theme"];
}) {
  const moon = mood?.accent ?? "#a8b8e0";
  const ambient = mood?.ambient ?? "#7a88a8";
  const sky = mood?.sky ?? "#05060c";
  const crypt = theme === "dungeon_crypt";
  const bazaar = theme === "saffron_bazaar";
  return (
    <>
      <ambientLight
        intensity={crypt ? .42 : bazaar ? .72 : .63}
        color={ambient}
      />
      <hemisphereLight args={["#c1dafa", "#695858", crypt ? .65 : bazaar ? .92 : .8]} />
      {/* High cool moon — silhouettes props without washing the lantern pools.
          Bazaar uses a warm saffron “moon” so the street reads lantern-lit. */}
      <directionalLight
        position={crypt ? [4, 14, -6] : bazaar ? [6, 18, 4] : [-8, 22, 10]}
        intensity={crypt ? 1.1 : bazaar ? 1.9 : 1.7}
        color={moon}
        castShadow={false}
      />
      {/* Soft fill opposite the moon */}
      <directionalLight
        position={[6, 8, -10]}
        intensity={bazaar ? .65 : .44}
        color={ambient}
        castShadow={false}
      />
    </>
  );
}

/** Soft radial alpha disc — edges fade to 0 so mesh bounds never read as squares. */
function makeMistPuffTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  // Multi-stop Gaussian-ish falloff — fully transparent well before the edge
  g.addColorStop(0.0, "rgba(255,255,255,0.7)");
  g.addColorStop(0.22, "rgba(255,255,255,0.38)");
  g.addColorStop(0.48, "rgba(255,255,255,0.14)");
  g.addColorStop(0.72, "rgba(255,255,255,0.035)");
  g.addColorStop(1.0, "rgba(255,255,255,0)");
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let mistPuffTex: THREE.CanvasTexture | null | undefined;

function getMistPuffTexture() {
  if (mistPuffTex === undefined) mistPuffTex = makeMistPuffTexture();
  return mistPuffTex;
}

/** Ground fog / mist / crypt dust keyed to outdoor themes. */
function ThemedAtmosphere({
  theme,
  width,
  depth,
}: {
  theme: RoomRuntimeState["layout"]["theme"];
  width: number;
  depth: number;
}) {
  if (theme === "haunted_graveyard") {
    return <GroundFog width={width} depth={depth} color="#161e2e" density={16} height={0.22} />;
  }
  if (theme === "misty_forest") {
    return (
      <>
        <GroundFog width={width} depth={depth} color="#142018" density={14} height={0.32} />
        <DriftingMotes width={width} depth={depth} color="#c8e0b8" count={36} />
      </>
    );
  }
  if (theme === "dungeon_crypt") {
    return (
      <>
        <GroundFog width={width} depth={depth} color="#1a1410" density={12} height={0.18} />
        <DriftingMotes width={width} depth={depth} color="#ffb060" count={24} yMin={0.4} yMax={2.2} />
      </>
    );
  }
  if (theme === "saffron_bazaar") {
    return (
      <>
        <GroundFog width={width} depth={depth} color="#2a1810" density={10} height={0.2} />
        <DriftingMotes
          width={width}
          depth={depth}
          color="#ffc060"
          count={42}
          yMin={0.6}
          yMax={3.4}
        />
      </>
    );
  }
  return null;
}

function GroundFog({
  width,
  depth,
  color,
  density,
  height = 0.24,
}: {
  width: number;
  depth: number;
  color: string;
  density: number;
  height?: number;
}) {
  const group = useRef<THREE.Group>(null);
  const tex = useMemo(() => getMistPuffTexture(), []);
  const patches = useMemo(() => {
    const out: { x: number; z: number; s: number; phase: number; baseOp: number; spin: number }[] =
      [];
    for (let i = 0; i < density; i++) {
      out.push({
        x: Math.random() * width,
        z: Math.random() * depth,
        s: 2.8 + Math.random() * 4.2,
        phase: Math.random() * Math.PI * 2,
        baseOp: 0.09 + Math.random() * 0.07,
        spin: (Math.random() - 0.5) * 0.08,
      });
    }
    return out;
  }, [width, depth, density]);

  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    const t = clock.elapsedTime;
    g.children.forEach((child, i) => {
      const p = patches[i];
      if (!p || !(child instanceof THREE.Mesh)) return;
      const mat = child.material as THREE.MeshBasicMaterial;
      mat.opacity = p.baseOp + Math.sin(t * 0.28 + p.phase) * 0.035;
      child.position.x = (((p.x + Math.sin(t * 0.09 + p.phase) * 0.85) % width) + width) % width;
      child.position.z = (((p.z + Math.cos(t * 0.07 + p.phase) * 0.7) % depth) + depth) % depth;
      child.position.y = height + Math.sin(t * 0.2 + p.phase) * 0.04;
      child.rotation.z = p.phase + t * p.spin;
    });
  });

  if (!tex) return null;

  return (
    <group ref={group}>
      {patches.map((p, i) => (
        <mesh
          key={i}
          rotation={[-Math.PI / 2, 0, p.phase]}
          position={[p.x, height, p.z]}
          renderOrder={2}
        >
          <planeGeometry args={[p.s, p.s]} />
          <meshBasicMaterial
            map={tex}
            color={color}
            transparent
            opacity={p.baseOp}
            depthWrite={false}
            depthTest
            side={THREE.DoubleSide}
            blending={THREE.NormalBlending}
            fog
          />
        </mesh>
      ))}
    </group>
  );
}

function DriftingMotes({
  width,
  depth,
  color,
  count,
  yMin = 0.2,
  yMax = 1.6,
}: {
  width: number;
  depth: number;
  color: string;
  count: number;
  yMin?: number;
  yMax?: number;
}) {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const a = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      a[i * 3] = Math.random() * width;
      a[i * 3 + 1] = yMin + Math.random() * (yMax - yMin);
      a[i * 3 + 2] = Math.random() * depth;
    }
    return a;
  }, [width, depth, count, yMin, yMax]);

  useFrame(({ clock }) => {
    const pts = ref.current;
    if (!pts) return;
    const arr = pts.geometry.attributes.position?.array as Float32Array | undefined;
    if (!arr) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] = yMin + ((arr[i * 3 + 1]! - yMin + t * 0.03 + i * 0.01) % (yMax - yMin));
      arr[i * 3]! = (arr[i * 3]! + Math.sin(t * 0.2 + i) * 0.002 + width) % width;
    }
    pts.geometry.attributes.position!.needsUpdate = true;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color={color}
        size={0.06}
        transparent
        opacity={0.45}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  );
}

function surfaceColor(
  surface: string | undefined,
  x: number,
  z: number,
  floorA: string,
  floorB: string
): { color: string; roughness: number; metalness: number; opacity?: number } {
  switch (surface) {
    case "grass":
      return {
        color: (x + z) % 2 === 0 ? "#2f4a2a" : "#274022",
        roughness: 0.92,
        metalness: 0,
      };
    case "path":
      return {
        color: (x + z) % 2 === 0 ? "#6a5a48" : "#5a4a3a",
        roughness: 0.85,
        metalness: 0.02,
      };
    case "dirt":
      return {
        color: (x + z) % 2 === 0 ? "#3a3228" : "#2e2820",
        roughness: 0.9,
        metalness: 0,
      };
    case "stone":
      return {
        color: (x + z) % 2 === 0 ? "#3a383c" : "#2a282c",
        roughness: 0.78,
        metalness: 0.06,
      };
    case "water":
      return { color: "#1a3a4a", roughness: 0.15, metalness: 0.35, opacity: 0.92 };
    default:
      return {
        color: (x + z) % 2 === 0 ? floorA : floorB,
        roughness: 0.62,
        metalness: 0.08,
      };
  }
}

/** One instance per exposed tile edge, including the sides of internal archways. */
function EnclosedRoom({ layout, paper, trim }: {
  layout: RoomRuntimeState["layout"]; paper: THREE.Texture; trim: string;
}) {
  const { width, depth, seed } = layout;
  const edges = useMemo(() => {
    const list: THREE.Matrix4[] = [];
    const floor = (x: number, z: number) => x >= 0 && z >= 0 && x < width && z < depth &&
      (!layout.walkMask || !!layout.walkMask[z]?.[x]);
    for (let z=0; z<depth; z++) for (let x=0; x<width; x++) {
      if (!floor(x,z)) continue;
      for (let i=0; i<4; i++) {
        const a = i*Math.PI/2, dx = Math.round(Math.sin(a)), dz = Math.round(Math.cos(a));
        if (floor(x+dx,z+dz)) continue;
        list.push(new THREE.Matrix4().makeRotationY(a).setPosition(x+.5+dx*.5,0,z+.5+dz*.5));
      }
    }
    return list;
  }, [width,depth,seed,layout.shape,layout.testKitchen]);
  return <group userData={{barrier:true}}>
    <mesh position={[width/2,3.24,depth/2]}>
      <boxGeometry args={[width,.08,depth]} /><meshStandardMaterial color="#574133" />
    </mesh>
    <WallBand edges={edges} y={2} h={2.4} depth={.05} color="#fff1df" map={paper} />
    <WallBand edges={edges} y={.4} h={.8} depth={.09} color={trim} />
    <WallBand edges={edges} y={.82} h={.065} depth={.14} color="#8a5833" />
    <WallBand edges={edges} y={.08} h={.14} depth={.13} color="#281710" />
    <WallBand edges={edges} y={3.1} h={.17} depth={.18} color={trim} />
    <WallBand edges={edges} y={3} h={.028} depth={.15} color="#b88b51" />
  </group>;
}

function WallBand({ edges, y, h, depth, color, map }: {
  edges: THREE.Matrix4[]; y: number; h: number; depth: number; color: string; map?: THREE.Texture;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = ref.current!;
    edges.forEach((m,i) => mesh.setMatrixAt(i,m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [edges]);
  return <instancedMesh ref={ref} args={[undefined,undefined,edges.length]} position-y={y} receiveShadow>
    <boxGeometry args={[1.001,h,depth]} />
    <meshStandardMaterial color={color} map={map} roughness={.72} />
  </instancedMesh>;
}

function RoomShell({ layout }: { layout: RoomRuntimeState["layout"] }) {
  const first = useView(s => s.first);
  const w = layout.width * TILE;
  const d = layout.depth * TILE;
  const wallH = 3.2;
  const wainscotH = 0.85;
  const mask = layout.walkMask;
  const surfaces = layout.surfaces;
  const mood = layout.mood;
  const exterior = !!mood?.exterior;
  /** Image 2 palette defaults — terracotta / ebony checker + burgundy damask */
  const paper = mood?.wallpaperColor ?? "#3b1218";
  const trim = mood?.wallTrim ?? "#1a100c";
  const floorA = mood?.floorA ?? "#5c2e1e";
  const floorB = mood?.floorB ?? "#181414";
  const damask = useMemo(() => makeDamaskTexture(paper), [paper]);

  return (
    <group>
      <InstancedFloor
        layout={layout}
        floorA={floorA}
        floorB={floorB}
        mask={mask}
        surfaces={surfaces}
      />

      {first && !exterior ? (
        <EnclosedRoom layout={layout} paper={damask} trim={trim} />
      ) : exterior ? (
        <>
          {/* Low perimeter hedge / stone curb instead of full indoor walls */}
          <mesh position={[w / 2, 0.18, -0.15]} castShadow receiveShadow>
            <boxGeometry args={[w + 0.8, 0.36, 0.28]} />
            <meshStandardMaterial color={trim} roughness={0.8} />
          </mesh>
          <mesh position={[w / 2, 0.18, d + 0.15]} castShadow receiveShadow>
            <boxGeometry args={[w + 0.8, 0.36, 0.28]} />
            <meshStandardMaterial color={trim} roughness={0.8} />
          </mesh>
          <mesh position={[-0.15, 0.18, d / 2]} castShadow receiveShadow>
            <boxGeometry args={[0.28, 0.36, d + 0.8]} />
            <meshStandardMaterial color={trim} roughness={0.8} />
          </mesh>
          <mesh position={[w + 0.15, 0.18, d / 2]} castShadow receiveShadow>
            <boxGeometry args={[0.28, 0.36, d + 0.8]} />
            <meshStandardMaterial color={trim} roughness={0.8} />
          </mesh>
        </>
      ) : (
        <>
          {/* Structural wall shells */}
          <mesh position={[w / 2, wallH / 2, 0.08]} castShadow receiveShadow>
            <boxGeometry args={[w + 0.2, wallH, 0.16]} />
            <meshStandardMaterial color="#2a1814" />
          </mesh>
          <mesh position={[0.08, wallH / 2, d / 2]} castShadow receiveShadow>
            <boxGeometry args={[0.16, wallH, d + 0.2]} />
            <meshStandardMaterial color="#2a1814" />
          </mesh>
          {/* Burgundy damask wallpaper (above wainscoting) */}
          <mesh position={[w / 2, wainscotH + (wallH - wainscotH) / 2, 0.17]}>
            <planeGeometry args={[w * 0.98, wallH - wainscotH - 0.08]} />
            <meshStandardMaterial map={damask} color={paper} roughness={0.82} />
          </mesh>
          <mesh
            position={[0.17, wainscotH + (wallH - wainscotH) / 2, d / 2]}
            rotation={[0, Math.PI / 2, 0]}
          >
            <planeGeometry args={[d * 0.98, wallH - wainscotH - 0.08]} />
            <meshStandardMaterial map={damask} color={paper} roughness={0.82} />
          </mesh>
          {/* Dark carved wood wainscoting y: 0 → 0.85 */}
          <mesh position={[w / 2, wainscotH / 2, 0.2]} castShadow>
            <boxGeometry args={[w, wainscotH, 0.06]} />
            <meshStandardMaterial color={trim} roughness={0.55} />
          </mesh>
          <mesh position={[0.2, wainscotH / 2, d / 2]} castShadow>
            <boxGeometry args={[0.06, wainscotH, d]} />
            <meshStandardMaterial color={trim} roughness={0.55} />
          </mesh>
          {/* Panel grooves on wainscoting */}
          {[0.2, 0.45, 0.7].map((y) => (
            <mesh key={`rail-b-${y}`} position={[w / 2, y, 0.24]}>
              <boxGeometry args={[w * 0.98, 0.02, 0.02]} />
              <meshStandardMaterial color="#0e0908" roughness={0.6} />
            </mesh>
          ))}
          {[0.2, 0.45, 0.7].map((y) => (
            <mesh key={`rail-s-${y}`} position={[0.24, y, d / 2]}>
              <boxGeometry args={[0.02, 0.02, d * 0.98]} />
              <meshStandardMaterial color="#0e0908" roughness={0.6} />
            </mesh>
          ))}
          {/* Dado rail */}
          <mesh position={[w / 2, wainscotH, 0.23]}>
            <boxGeometry args={[w, 0.06, 0.08]} />
            <meshStandardMaterial color="#2a1810" roughness={0.5} />
          </mesh>
          <mesh position={[0.23, wainscotH, d / 2]}>
            <boxGeometry args={[0.08, 0.06, d]} />
            <meshStandardMaterial color="#2a1810" roughness={0.5} />
          </mesh>
          {/* Crown trim */}
          <mesh position={[w / 2, wallH - 0.08, 0.2]}>
            <boxGeometry args={[w, 0.1, 0.08]} />
            <meshStandardMaterial color={trim} />
          </mesh>
          <mesh position={[0.2, wallH - 0.08, d / 2]}>
            <boxGeometry args={[0.08, 0.1, d]} />
            <meshStandardMaterial color={trim} />
          </mesh>
          {/* Baseboards */}
          <mesh position={[w / 2, 0.05, 0.22]}>
            <boxGeometry args={[w, 0.1, 0.06]} />
            <meshStandardMaterial color="#120c0a" />
          </mesh>
          <mesh position={[0.22, 0.05, d / 2]}>
            <boxGeometry args={[0.06, 0.1, d]} />
            <meshStandardMaterial color="#120c0a" />
          </mesh>
          {/* Partition wall for 2-room */}
          {layout.shape === "partitioned" && (
            <group>
              <mesh position={[6, wallH / 2, d / 2]} castShadow>
                <boxGeometry args={[0.2, wallH, d * 0.35]} />
                <meshStandardMaterial color="#2a1814" />
              </mesh>
              <mesh position={[6, wallH / 2, d * 0.85]} castShadow>
                <boxGeometry args={[0.2, wallH, d * 0.25]} />
                <meshStandardMaterial color="#2a1814" />
              </mesh>
            </group>
          )}
        </>
      )}
    </group>
  );
}

function makeDamaskTexture(base: string) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "rgba(80, 30, 40, 0.45)";
  ctx.fillStyle = "rgba(90, 35, 48, 0.28)";
  ctx.lineWidth = 1.5;
  for (let y = 0; y < 128; y += 32) {
    for (let x = 0; x < 128; x += 32) {
      const cx = x + 16;
      const cy = y + 16;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 10);
      ctx.quadraticCurveTo(cx + 8, cy - 2, cx, cy + 10);
      ctx.quadraticCurveTo(cx - 8, cy - 2, cx, cy - 10);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft noise so outdoor floors aren't flat checkerboards until Blender PNGs load. */
function paintOutdoorNoise(
  ctx: CanvasRenderingContext2D,
  x: number,
  z: number,
  base: string,
  seed: number
) {
  ctx.fillStyle = base;
  ctx.fillRect(x, z, 1, 1);
  const r = parseInt(base.slice(1, 3), 16);
  const g = parseInt(base.slice(3, 5), 16);
  const b = parseInt(base.slice(5, 7), 16);
  if (!Number.isFinite(r)) return;
  const n = ((seed * 1103515245 + 12345) >>> 0) % 24;
  const nr = Math.max(0, Math.min(255, r + (n % 7) - 3));
  const ng = Math.max(0, Math.min(255, g + ((n >> 2) % 7) - 3));
  const nb = Math.max(0, Math.min(255, b + ((n >> 4) % 5) - 2));
  ctx.fillStyle = `rgb(${nr},${ng},${nb})`;
  ctx.fillRect(x, z, 1, 1);
}

/** One textured plane for the whole floor — avoids hundreds of tile draw calls. */
function InstancedFloor({
  layout,
  floorA,
  floorB,
  mask,
  surfaces,
}: {
  layout: RoomRuntimeState["layout"];
  floorA: string;
  floorB: string;
  mask: RoomRuntimeState["layout"]["walkMask"];
  surfaces: RoomRuntimeState["layout"]["surfaces"];
}) {
  const w = layout.width;
  const d = layout.depth;
  const exterior = !!layout.mood?.exterior;
  const tex = useMemo(() => {
    // Higher res outdoor atlas so grass/dirt reads less blocky
    const scale = 32;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, w * scale);
    canvas.height = Math.max(1, d * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let z = 0; z < d; z++) {
      for (let x = 0; x < w; x++) {
        const surf = surfaces?.[z]?.[x];
        if (surf !== "water" && mask && !mask[z]?.[x]) continue;
        const mat = surfaceColor(surf, x, z, floorA, floorB);
        if (exterior && scale > 1) {
          for (let sz = 0; sz < scale; sz++) {
            for (let sx = 0; sx < scale; sx++) {
              paintOutdoorNoise(
                ctx,
                x * scale + sx,
                z * scale + sz,
                mat.color,
                x * 31 + z * 17 + sx * 3 + sz * 7
              );
            }
          }
        } else {
          const u=x*scale, v=z*scale;
          ctx.fillStyle = mat.color;
          ctx.fillRect(u,v,scale,scale);
          ctx.fillStyle="rgba(0,0,0,.31)";
          ctx.fillRect(u,v,scale,1);
          ctx.fillRect(u,v,1,scale);
          ctx.fillStyle="rgba(255,216,158,.12)";
          ctx.fillRect(u+1,v+1,scale-2,1);
          for(let i=0;i<18;i++) {
            const h = Math.imul((x*131+z*197+i*31+1), 2654435761) >>> 0;
            ctx.fillStyle=i%2 ? "rgba(255,220,163,.045)" : "rgba(23,9,4,.09)";
            ctx.fillRect(u+2+h%18,v+2+(h>>>8)%28,2+(h>>>16)%10,1);
          }
        }
      }
    }
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  }, [w, d, mask, surfaces, floorA, floorB, exterior]);

  useEffect(() => () => { tex?.dispose(); }, [tex]);

  // Optional Blender tile overlays for the dominant outdoor surface
  useEffect(() => {
    if (!exterior || !tex) return;
    const dominant = (() => {
      const counts: Record<string, number> = {};
      for (let z = 0; z < d; z++) {
        for (let x = 0; x < w; x++) {
          if (mask && !mask[z]?.[x]) continue;
          const s = surfaces?.[z]?.[x] ?? "floor";
          counts[s] = (counts[s] ?? 0) + 1;
        }
      }
      return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "grass";
    })();
    const url =
      dominant === "dirt" || dominant === "path"
        ? "/textures/world/dirt_path.png"
        : dominant === "stone"
          ? "/textures/world/stone_repeat.png"
          : "/textures/world/grass_repeat.png";
    const loader = new THREE.TextureLoader();
    let cancelled = false;
    loader.load(
      url,
      (tile) => {
        if (cancelled) {
          tile.dispose();
          return;
        }
        // Stamp tile into the atlas at a soft opacity so path colours still read
        const canvas = document.createElement("canvas");
        canvas.width = tex.image.width;
        canvas.height = tex.image.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(tex.image as CanvasImageSource, 0, 0);
        const pat = ctx.createPattern(tile.image as CanvasImageSource, "repeat");
        if (pat) {
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = pat;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.globalAlpha = 1;
        }
        tex.image = canvas;
        tex.needsUpdate = true;
        tile.dispose();
      },
      undefined,
      () => {
        /* keep procedural atlas */
      }
    );
    return () => {
      cancelled = true;
    };
  }, [exterior, tex, w, d, mask, surfaces]);

  const waterTiles = useMemo(() => {
    const out: { x: number; z: number }[] = [];
    if (!surfaces) return out;
    for (let z = 0; z < d; z++) {
      for (let x = 0; x < w; x++) {
        if (surfaces[z]?.[x] === "water") out.push({ x, z });
      }
    }
    return out;
  }, [surfaces, w, d]);

  if (!tex) return null;

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[w / 2, 0, d / 2]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial map={tex} roughness={exterior ? 0.9 : 0.72} metalness={0.04} />
      </mesh>
      {waterTiles.map(({ x, z }) => (
        <mesh
          key={`w-${x}-${z}`}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[x + 0.5, -0.03, z + 0.5]}
          receiveShadow
        >
          <planeGeometry args={[1, 1]} />
          <meshStandardMaterial
            color="#1a3a4a"
            roughness={0.15}
            metalness={0.35}
            transparent
            opacity={0.88}
          />
        </mesh>
      ))}
    </group>
  );
}

function FloorGrid({ layout }: { layout: RoomRuntimeState["layout"] }) {
  const clickTile = useGame((s) => s.clickTile);
  const mask = layout.walkMask;
  const tiles: { x: number; z: number }[] = [];
  for (let z = 0; z < layout.depth; z++) {
    for (let x = 0; x < layout.width; x++) {
      if (mask && !mask[z]?.[x]) continue;
      tiles.push({ x, z });
    }
  }
  return (
    <group>
      {tiles.map(({ x, z }) => (
        <mesh
          key={`${x}-${z}`}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[x + 0.5, 0.02, z + 0.5]}
          onClick={(e) => {
            e.stopPropagation();
            clickTile(x, z);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            document.body.style.cursor = "default";
          }}
        >
          <planeGeometry args={[0.92, 0.92]} />
          <meshBasicMaterial transparent opacity={0} />
        </mesh>
      ))}
    </group>
  );
}

function PropClickable({ prop }: { prop: PropDef }) {
  const clickProp = useGame((s) => s.clickProp);
  const setHoverProp = useGame((s) => s.setHoverProp);
  const hoverId = useGame((s) => s.hoverProp?.id);
  const activePuzzle = useGame((s) => s.activePuzzle);
  const state = useGame((s) => s.state);
  const active = activePuzzle?.propId === prop.id;
  const pushing =
    !!activePuzzle && state?.puzzles[activePuzzle.puzzleId]?.kind === "push_crate";
  const isCratePlate =
    prop.id === "push_crate_plate" ||
    (prop.kind === "pressure_plate" &&
      prop.label.toLowerCase().includes("crate") &&
      pushing);
  const litStore = useGame((s) => !!s.litProps[prop.id]);
  const lit = litStore || (isCratePlate && pushing);
  const canSee = useGame((s) => s.isPropIlluminated(prop));
  const ignitable = prop.kind === "sconce" || prop.kind === "candelabra" || prop.kind === "candle_bank" || prop.kind === "lamp";
  const openedDoor = prop.kind === "interior_door" && prop.blocked === false;
  const clickable = !openedDoor && (prop.interactive || ignitable);
  const highlighted =
    ((active || (clickable && hoverId === prop.id)) && canSee) || (isCratePlate && pushing);
  return (
    <group
      userData={{ propId: openedDoor ? undefined : prop.id }}
      onClick={(e) => {
        if (openedDoor || useView.getState().first) return;
        e.stopPropagation();
        if (clickable) clickProp(prop);
      }}
      onPointerOver={(e) => {
        if (useView.getState().first || !clickable) return;
        e.stopPropagation();
        document.body.style.cursor = canSee ? "pointer" : "not-allowed";
        setHoverProp({
          id: prop.id,
          label: canSee
            ? prop.pushable
              ? `${prop.label} — click to shove`
              : prop.label
            : "Too dark to inspect — walk closer with your lantern",
        });
      }}
      onPointerOut={() => {
        document.body.style.cursor = "default";
        setHoverProp(null);
      }}
    >
      <ProceduralProp prop={prop} highlighted={highlighted} lit={lit} />
    </group>
  );
}

/** Glowing column over the brass plate while gripping a crate. */
function CrateTargetBeacon({ layout }: { layout: RoomRuntimeState["layout"] }) {
  const activePuzzle = useGame((s) => s.activePuzzle);
  const pushing =
    !!activePuzzle && layout.puzzles.find((p) => p.id === activePuzzle.puzzleId)?.kind === "push_crate";
  const puzzle = layout.puzzles.find((p) => p.id === "push_crate" || p.kind === "push_crate");
  const plate = layout.props.find((p) => p.id === "push_crate_plate");
  const tx = plate?.x ?? Number(puzzle?.solution.targetX);
  const tz = plate?.z ?? Number(puzzle?.solution.targetZ);
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!group.current) return;
    const t = clock.elapsedTime;
    group.current.position.y = 0.15 + Math.sin(t * 2.4) * 0.06;
    group.current.rotation.y = t * 0.8;
  });
  if (!pushing || !Number.isFinite(tx) || !Number.isFinite(tz) || puzzle?.solved) return null;
  return (
    <group ref={group} position={[tx + 0.5, 0.15, tz + 0.5]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.35, 0.55, 32]} />
        <meshBasicMaterial color="#ffd76a" transparent opacity={0.85} />
      </mesh>
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 1.8, 8]} />
        <meshBasicMaterial color="#ffe08a" transparent opacity={0.35} />
      </mesh>
      <Html center pointerEvents="none" style={{ pointerEvents: "none" }} zIndexRange={[25, 0]}>
        <div className="crate-target-label">Drop crate here</div>
      </Html>
      <pointLight position={[0, 0.5, 0]} intensity={1.1} distance={3.2} decay={2} color="#ffc45a" />
    </group>
  );
}

function HintWorldArrow() {
  const hintPropId = useGame((s) => s.hintPropId);
  const hintLevel = useGame((s) => s.hintLevel);
  const state = useGame((s) => s.state);
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!group.current) return;
    group.current.position.y = 1.55 + (hintLevel >= 3 ? 0.2 : 0) + Math.sin(clock.elapsedTime * 3.2) * 0.12;
  });
  if (!hintPropId || hintLevel < 2 || !state) return null;
  const prop = state.layout.props.find((p) => p.id === hintPropId && !p.taken);
  if (!prop) return null;
  const x = prop.x + (prop.footprint?.w ?? 1) / 2;
  const z = prop.z + (prop.footprint?.d ?? 1) / 2;
  return (
    <group ref={group} position={[x, 1.55, z]}>
      <Html center pointerEvents="none" style={{ pointerEvents: "none" }} zIndexRange={[20, 0]}>
        <div className={`hint-world-arrow level-${hintLevel}`} aria-hidden>
          ▼
        </div>
      </Html>
    </group>
  );
}

function Reticle() {
  const reticle = useGame((s) => s.reticle);
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) {
      const s = 0.9 + Math.sin(clock.elapsedTime * 5) * 0.05;
      ref.current.scale.setScalar(s);
    }
  });
  if (!reticle) return null;
  return (
    <mesh
      ref={ref}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[reticle.x + 0.5, 0.06, reticle.z + 0.5]}
    >
      <ringGeometry args={[0.28, 0.4, 4]} />
      <meshBasicMaterial color="#c9a227" transparent opacity={0.9} />
    </mesh>
  );
}

/** Soft ambient bounce only — primary lantern PointLight lives on the handheld model. */
function PlayerLanternAura({ boost = 1 }: { boost?: number }) {
  const light = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    if (!light.current) return;
    const t = clock.elapsedTime;
    const flicker = 0.9 + Math.sin(t * 17) * 0.05 + Math.sin(t * 29) * 0.03;
    light.current.intensity = 0.55 * flicker * boost;
  });
  return (
    <pointLight
      ref={light}
      position={[0, 0.2, 0]}
      intensity={0.55}
      distance={2.4}
      decay={2}
      color="#ffb060"
    />
  );
}

function Players({
  state,
  localId,
  localMoving,
  inspecting,
}: {
  state: RoomRuntimeState;
  localId: string;
  localMoving: boolean;
  inspecting: boolean;
}) {
  const flareUntil = useGame((s) => s.flareUntil);
  const activePuzzle = useGame((s) => s.activePuzzle);
  const flareBoost = Date.now() < flareUntil ? 1.85 : 1;
  const first = useView(s => s.first);
  const gripping =
    !!activePuzzle && state.puzzles[activePuzzle.puzzleId]?.kind === "push_crate";
  const gripProp = gripping
    ? state.layout.props.find((pr) => pr.id === activePuzzle!.propId)
    : undefined;

  return (
    <>
      {Object.values(state.players).map((p) => {
        const localGrip = p.id === localId && gripping && gripProp;
        const faceYaw = localGrip
          ? yawToward(
              { x: p.x, z: p.z },
              { x: gripProp.x + gripProp.footprint.w / 2 - 0.5, z: gripProp.z + gripProp.footprint.d / 2 - 0.5 }
            )
          : p.yaw ?? (p.facing * Math.PI) / 2;
        return (
          <group key={p.id} position={[p.x + 0.5, 0, p.z + 0.5]}>
            <PlayerLanternAura boost={p.id === localId ? flareBoost : 1} />
            {first && p.id === localId && (
              <pointLight position={[0,1.08,0]} intensity={2.6*flareBoost}
                distance={5} decay={2} color="#ffbd70" />
            )}
            {(!first || p.id !== localId) && <VictorianAvatar
              appearance={p.appearance}
              facing={faceYaw}
              moving={localGrip ? false : p.id === localId ? localMoving : !!p.moving}
              inspecting={p.id === localId ? inspecting : false}
              emote={
                localGrip
                  ? "push"
                  : p.bubble && p.bubble.emote && Date.now() - p.bubble.at < 2800
                    ? p.bubble.emote
                    : null
              }
              heldItemId={p.heldItemId}
              lantern
              flareBoost={p.id === localId ? flareBoost : 1}
            />}
          </group>
        );
      })}
    </>
  );
}

function SnowOutside({ width, depth }: { width: number; depth: number }) {
  const pts = useMemo(() => {
    const a: THREE.Vector3[] = [];
    for (let i = 0; i < 80; i++) {
      a.push(
        new THREE.Vector3(Math.random() * width, 1 + Math.random() * 4, -1 - Math.random() * 3)
      );
    }
    return a;
  }, [width, depth]);
  const ref = useRef<THREE.Points>(null);
  useFrame((_, dt) => {
    if (!ref.current) return;
    const pos = ref.current.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) - dt * 0.6;
      if (y < 0) y = 4;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  });
  const geo = useMemo(() => new THREE.BufferGeometry().setFromPoints(pts), [pts]);
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial color="#eef6ff" size={0.06} transparent opacity={0.7} />
    </points>
  );
}
