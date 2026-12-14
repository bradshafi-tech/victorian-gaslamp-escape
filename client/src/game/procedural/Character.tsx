import {
  Component,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal, useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { PlayerAppearance } from "@victorian/shared";

const QB = "/assets/characters/questbound";
/** Uncompressed Quaternius — meshopt/webp heads hang the loader */
const FEMALE_RANGER_URL = `${QB}/Female_Ranger.gltf`;
const MALE_RANGER_URL = `${QB}/Male_Ranger.gltf`;
const FEMALE_HEAD_URL = `${QB}/Superhero_Female_FullBody.gltf`;
const MALE_HEAD_URL = `${QB}/Superhero_Male_FullBody.gltf`;
const FEMALE_HAIR_URL = `${QB}/Hair_BuzzedFemale.gltf`;
const MALE_HAIR_URL = `${QB}/Hair_Buzzed.gltf`;
const UAL1_URL = `${QB}/UAL1_Standard.glb`;
const UAL2_URL = `${QB}/UAL2_Standard.glb`;

useGLTF.preload(FEMALE_RANGER_URL);
useGLTF.preload(MALE_RANGER_URL);
useGLTF.preload(FEMALE_HEAD_URL);
useGLTF.preload(MALE_HEAD_URL);
useGLTF.preload(FEMALE_HAIR_URL);
useGLTF.preload(MALE_HAIR_URL);
useGLTF.preload(UAL1_URL);
useGLTF.preload(UAL2_URL);

/** Social emote aliases → verified non-combat UAL clips. */
const EMOTE_ALIASES: Record<string, string[]> = {
  inspect: ["PickUp_Table", "Chest_Open", "Interact"],
  examine: ["PickUp_Table", "Chest_Open", "Interact"],
  // Yes clip is the nod / point gesture in this UAL pack
  point: ["Yes"],
  nod: ["Yes"],
  dance: ["Dance_Loop"],
  cheer: ["Dance_Loop"],
  wave: ["Idle_Rail_Call"],
  talk: ["Idle_Talking_Loop"],
  gesture: ["Spell_Simple_Enter", "Idle_Talking_Loop"],
  think: ["Idle_FoldArms_Loop", "Idle_Loop"],
  ponder: ["Idle_FoldArms_Loop", "Idle_Loop"],
  no: ["Idle_No_Loop"],
  shake: ["Idle_No_Loop"],
  lean: ["Idle_Rail_Loop", "Idle_Rail_Call"],
  kneel: ["Fixing_Kneeling"],
  sit: ["Sitting_Idle_Loop", "Sitting_Enter"],
  drink: ["Consume"],
  open: ["Chest_Open", "Interact"],
  push: ["Push_Loop"],
  shove: ["Push_Loop"],
  interact: ["Interact", "PickUp_Table"],
};

const BULKY_HELD = new Set(["sealed_parcel", "coal_bucket"]);

/**
 * Bulky cargo sits in torso space (not hand bone) so Walk_Carry_Loop frames it
 * between the arms instead of floating off the palm.
 */
function HeldCargoMesh({ itemId }: { itemId: string }) {
  if (itemId === "coal_bucket") {
    return (
      <group>
        <mesh castShadow position={[0, 0.02, 0]}>
          <cylinderGeometry args={[0.13, 0.11, 0.26, 12]} />
          <meshStandardMaterial color="#3a3a40" metalness={0.55} roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.14, 0]}>
          <torusGeometry args={[0.1, 0.018, 6, 12]} />
          <meshStandardMaterial color="#8a7018" metalness={0.6} roughness={0.35} />
        </mesh>
      </group>
    );
  }
  // sealed_parcel
  return (
    <group>
      <mesh castShadow>
        <boxGeometry args={[0.28, 0.2, 0.24]} />
        <meshStandardMaterial color="#8a6a3a" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.11, 0]}>
        <boxGeometry args={[0.3, 0.03, 0.05]} />
        <meshStandardMaterial color="#c9a227" metalness={0.45} />
      </mesh>
      <mesh position={[0, 0, 0.12]}>
        <boxGeometry args={[0.05, 0.22, 0.02]} />
        <meshStandardMaterial color="#c9a227" metalness={0.45} />
      </mesh>
    </group>
  );
}

const LANTERN_FLAME = "#ff8c24";
const BRASS = "#c9a227";
const BRASS_DARK = "#8a7018";
const HEAD_BONE_RE = /^(Head|head|neck_01|neck_02)$/i;
/**
 * Quaternius hand_r: +Y toward fingers.
 * Lantern local +Y is the bail — socket origin = grip on the bail so the cage hangs below the fist.
 */
/** Hand_r: +Y toward fingers — nudge into the palm and slightly out. */
const LANTERN_HAND_POS: [number, number, number] = [0.02, 0.14, 0.06];
const LANTERN_HAND_ROT: [number, number, number] = [0.15, 0, -Math.PI / 2];
/** Bail at local y≈0.22 — extra drop so the fist holds the top loop, cage below. */
const LANTERN_GRIP_Y = -0.34;

type ClipPack = { animations: THREE.AnimationClip[] };

class AvatarErrorBoundary extends Component<
  { children: ReactNode; fallback?: ReactNode },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    if (this.state.error) return this.props.fallback ?? null;
    return this.props.children;
  }
}

function findBone(root: THREE.Object3D, names: string[]): THREE.Bone | null {
  for (const n of names) {
    const hit = root.getObjectByName(n);
    if (hit) return hit as THREE.Bone;
  }
  return null;
}

function findSkeleton(root: THREE.Object3D): THREE.Skeleton | null {
  let skel: THREE.Skeleton | null = null;
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh && m.skeleton) skel = m.skeleton;
  });
  return skel;
}

function mapBonesToHost(srcSkeleton: THREE.Skeleton, hostSkeleton: THREE.Skeleton): THREE.Bone[] | null {
  const boneMap = new Map<string, THREE.Bone>();
  for (const b of hostSkeleton.bones) boneMap.set(b.name, b);
  const headFallback = boneMap.get("Head") ?? boneMap.get("head") ?? hostSkeleton.bones[0];
  if (!headFallback) return null;
  return srcSkeleton.bones.map((b) => boneMap.get(b.name) ?? headFallback);
}

/**
 * Quaternius outfits need head-only from the base body.
 * Keep tris whose dominant skin bone is Head / neck.
 */
function cullToHeadBones(
  geometry: THREE.BufferGeometry,
  skeleton: THREE.Skeleton
): THREE.BufferGeometry | null {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const skinIndex = geo.getAttribute("skinIndex") as THREE.BufferAttribute | undefined;
  const skinWeight = geo.getAttribute("skinWeight") as THREE.BufferAttribute | undefined;
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  if (!skinIndex || !skinWeight || !pos) return null;

  const headIdx = new Set<number>();
  skeleton.bones.forEach((b, i) => {
    if (HEAD_BONE_RE.test(b.name)) headIdx.add(i);
  });
  if (!headIdx.size) return null;

  const keepVert = new Uint8Array(pos.count);
  let kept = 0;
  for (let i = 0; i < pos.count; i++) {
    let bestBone = 0;
    let bestW = -1;
    let headW = 0;
    for (let k = 0; k < 4; k++) {
      const b = Math.round(skinIndex.getComponent(i, k));
      const w = skinWeight.getComponent(i, k);
      if (w > bestW) {
        bestW = w;
        bestBone = b;
      }
      if (headIdx.has(b)) headW += w;
    }
    const ok = headIdx.has(bestBone) || headW >= 0.18;
    keepVert[i] = ok ? 1 : 0;
    if (ok) kept++;
  }
  if (kept < 80) return null;

  const keepTris: number[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    if (keepVert[i] || keepVert[i + 1] || keepVert[i + 2]) {
      keepTris.push(i, i + 1, i + 2);
    }
  }
  if (keepTris.length < 30) return null;

  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(geo.attributes)) {
    // Skip spare UV/color channels — Quaternius packs dummy TEXCOORD_1..4 / COLOR_1..2
    if (/^(TEXCOORD_[1-9]|COLOR_[1-9])$/.test(name)) continue;
    const attr = geo.getAttribute(name) as THREE.BufferAttribute;
    const itemSize = attr.itemSize;
    const SrcArray = attr.array.constructor as new (length: number) => ArrayLike<number> & {
      [i: number]: number;
    };
    const arr = new SrcArray(keepTris.length * itemSize) as ArrayLike<number> & { [i: number]: number };
    const src = attr.array as ArrayLike<number>;
    let dst = 0;
    for (const vi of keepTris) {
      for (let c = 0; c < itemSize; c++) arr[dst++] = src[vi * itemSize + c]!;
    }
    // Preserve typed array + normalized flag. Copying COLOR_0 (uint8 255) into a
    // non-normalized Float32 attribute was blowing the face to glowing white.
    out.setAttribute(name, new THREE.BufferAttribute(arr as THREE.TypedArray, itemSize, attr.normalized));
  }
  return out;
}

function graftSkinnedParts(
  partsRoot: THREE.Object3D,
  hostRoot: THREE.Object3D,
  hostSkeleton: THREE.Skeleton
) {
  const meshes: THREE.SkinnedMesh[] = [];
  partsRoot.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) meshes.push(m);
  });

  for (const src of meshes) {
    const bones = mapBonesToHost(src.skeleton, hostSkeleton);
    if (!bones) continue;

    // Female: Superhero_Female / Eyes / Eyebrows
    // Male: Sphere.*Retopology (body) / Face / Face.001 (brows/eyes)
    const isFacePart = /^(Eyes|Eyebrows|Face(\.\d+)?)$/i.test(src.name);
    const needsHeadCull =
      !isFacePart && (/^Superhero_/i.test(src.name) || /Retopology/i.test(src.name));
    let geo: THREE.BufferGeometry | null = src.geometry.clone();

    if (needsHeadCull) {
      geo = cullToHeadBones(src.geometry, src.skeleton);
      if (!geo) continue;
    }

    const mats = Array.isArray(src.material)
      ? src.material.map((m) => m.clone())
      : (src.material as THREE.Material).clone();

    const mesh = new THREE.SkinnedMesh(geo, mats);
    mesh.name = src.name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.bindMatrix.copy(src.bindMatrix);
    mesh.bind(new THREE.Skeleton(bones, src.skeleton.boneInverses.slice()), mesh.bindMatrix);
    // Quaternius head/eyes must not glow white under the lantern
    sanitizeFaceMaterials(mesh);
    hostRoot.add(mesh);
  }
}

function sanitizeFaceMaterials(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    // Vertex colors are white fillers; keep them from multiplying the albedo.
    if (mesh.geometry?.hasAttribute("color")) {
      mesh.geometry.deleteAttribute("color");
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial;
      if (!std?.isMeshStandardMaterial) continue;
      std.vertexColors = false;
      std.emissive?.setHex(0x000000);
      std.emissiveIntensity = 0;
      std.metalness = 0;
      std.roughness = Math.max(std.roughness ?? 0.7, 0.65);
      std.color.set("#ffffff");
      if (std.map) {
        std.map.colorSpace = THREE.SRGBColorSpace;
        std.map.needsUpdate = true;
      } else if (/superhero|eye|brow|hair|face|retopology/i.test(mesh.name)) {
        std.color.set("#c9956c");
      }
      std.envMapIntensity = 0.35;
      std.toneMapped = true;
      std.needsUpdate = true;
    }
  });
}

function hardenOutfitMaterials(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const n = mesh.name || "";
    if (/superhero|eye|brow|hair/i.test(n)) return;
    if (!/ranger|body|arms|legs|feet|belt|pauldron|bracer|hood/i.test(n)) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial;
      if (!std) continue;
      std.depthWrite = true;
      std.polygonOffset = true;
      std.polygonOffsetFactor = -1;
      std.polygonOffsetUnits = -1;
      std.needsUpdate = true;
    }
  });
}

function groundAndScale(model: THREE.Object3D, scale: number) {
  model.scale.setScalar(scale);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  if (Number.isFinite(box.min.y)) model.position.y -= box.min.y;
}

function tintOutfit(root: THREE.Object3D, coatHex: string, hairHex: string) {
  const coat = new THREE.Color(coatHex);
  const hair = new THREE.Color(hairHex);
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const n = mesh.name.toLowerCase();
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial;
      if (!std?.color) continue;
      if (/hair/i.test(n)) {
        std.color.copy(hair);
        std.needsUpdate = true;
        continue;
      }
      if (
        /body|arms|legs|feet|belt|pauldron|bracer/i.test(n) &&
        !/head|eye|brow|superhero/i.test(n)
      ) {
        std.color.copy(coat);
        std.needsUpdate = true;
      }
    }
  });
}

function hideWeaponsAndHood(root: THREE.Object3D) {
  root.traverse((o) => {
    const n = o.name || "";
    if (/bow|arrow|sword|shield|quiver|weapon/i.test(n)) o.visible = false;
    if (/hood/i.test(n)) o.visible = false;
  });
}

function pickClip(anims: THREE.AnimationClip[], hints: string[]): THREE.AnimationClip | null {
  for (const hint of hints) {
    const exact = anims.find((a) => a.name === hint);
    if (exact) return exact;
    const soft = anims.find((a) => a.name.toLowerCase().includes(hint.toLowerCase()));
    if (soft) return soft;
  }
  return anims[0] ?? null;
}

function stripRootMotion(clip: THREE.AnimationClip): THREE.AnimationClip {
  const c = clip.clone();
  c.tracks = c.tracks.filter((t) => !/(^|[|/.])root\.(position|scale)$/i.test(t.name));
  return c;
}

/** Right arm + fingers — keep lantern grip while legs walk. */
const RIGHT_ARM_BONE_RE =
  /^(clavicle_r|upperarm_r|lowerarm_r|hand_r|(thumb|index|middle|ring|pinky)_[\w]+_r)\./i;

function filterClipTracks(
  clip: THREE.AnimationClip,
  keep: (trackName: string) => boolean,
  nameSuffix: string
): THREE.AnimationClip {
  const c = clip.clone();
  c.name = `${clip.name}${nameSuffix}`;
  c.tracks = c.tracks.filter((t) => keep(t.name));
  return c;
}

function withoutRightArm(clip: THREE.AnimationClip) {
  return filterClipTracks(clip, (n) => !RIGHT_ARM_BONE_RE.test(n), "_NoRArm");
}

function onlyRightArm(clip: THREE.AnimationClip) {
  return filterClipTracks(clip, (n) => RIGHT_ARM_BONE_RE.test(n), "_RArmOnly");
}

/** Portal into a group parented on a live skeleton bone. */
function BoneSocket({
  bone,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  children,
}: {
  bone: THREE.Object3D | null;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  children: ReactNode;
}) {
  const group = useMemo(() => new THREE.Group(), []);

  useLayoutEffect(() => {
    if (!bone) return;
    bone.add(group);
    group.position.set(position[0], position[1], position[2]);
    group.rotation.set(rotation[0], rotation[1], rotation[2]);
    group.scale.setScalar(scale);
    return () => {
      bone.remove(group);
    };
  }, [bone, group, position, rotation, scale]);

  if (!bone) return null;
  return createPortal(children, group);
}

function HurricaneLantern({ flareBoost = 1 }: { flareBoost?: number }) {
  const flame = useRef<THREE.Mesh>(null);
  const core = useRef<THREE.Mesh>(null);
  const point = useRef<THREE.PointLight>(null);
  const fill = useRef<THREE.PointLight>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const flicker =
      0.88 + Math.sin(t * 17.3) * 0.07 + Math.sin(t * 31.7) * 0.045 + Math.sin(t * 53.1) * 0.025;
    if (flame.current) flame.current.scale.setScalar(0.92 + flicker * 0.18);
    if (core.current) core.current.scale.setScalar(0.95 + flicker * 0.12);
    if (point.current) point.current.intensity = 1.6 * flicker * flareBoost;
    if (fill.current) fill.current.intensity = 0.45 * flicker * flareBoost;
  });

  return (
    <group position={[0, LANTERN_GRIP_Y, 0]}>
      <mesh position={[0, 0.22, 0]} castShadow>
        <torusGeometry args={[0.055, 0.008, 6, 16, Math.PI]} />
        <meshStandardMaterial color={BRASS} metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.16, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 0.1, 6]} />
        <meshStandardMaterial color={BRASS_DARK} metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.12, 0]} castShadow>
        <cylinderGeometry args={[0.035, 0.05, 0.04, 10]} />
        <meshStandardMaterial color={BRASS} metalness={0.88} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.155, 0]} castShadow>
        <cylinderGeometry args={[0.02, 0.028, 0.035, 8]} />
        <meshStandardMaterial color={BRASS_DARK} metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.08, 0]} castShadow>
        <torusGeometry args={[0.055, 0.01, 6, 16]} />
        <meshStandardMaterial color={BRASS} metalness={0.88} roughness={0.28} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.sin(a) * 0.055, 0.01, Math.cos(a) * 0.055]} castShadow>
            <cylinderGeometry args={[0.007, 0.007, 0.14, 6]} />
            <meshStandardMaterial color={BRASS} metalness={0.85} roughness={0.3} />
          </mesh>
        );
      })}
      <mesh position={[0, 0.01, 0]}>
        <sphereGeometry args={[0.052, 16, 14]} />
        <meshStandardMaterial
          color="#ffe8c0"
          transparent
          opacity={0.28}
          emissive={LANTERN_FLAME}
          emissiveIntensity={0.55}
          roughness={0.15}
        />
      </mesh>
      <mesh ref={core} position={[0, 0.02, 0]}>
        <sphereGeometry args={[0.018, 10, 10]} />
        <meshStandardMaterial color="#fff8e8" emissive="#ffd080" emissiveIntensity={1.8} toneMapped={false} />
      </mesh>
      <mesh ref={flame} position={[0, 0.04, 0]}>
        <coneGeometry args={[0.022, 0.07, 8]} />
        <meshStandardMaterial
          color={LANTERN_FLAME}
          emissive="#ff6a1a"
          emissiveIntensity={1.8}
          transparent
          opacity={0.9}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, -0.06, 0]} castShadow>
        <torusGeometry args={[0.055, 0.01, 6, 16]} />
        <meshStandardMaterial color={BRASS} metalness={0.88} roughness={0.28} />
      </mesh>
      <mesh position={[0, -0.1, 0]} castShadow>
        <cylinderGeometry args={[0.065, 0.058, 0.07, 12]} />
        <meshStandardMaterial color={BRASS_DARK} metalness={0.82} roughness={0.32} />
      </mesh>
      <mesh position={[0, -0.14, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.065, 0.025, 12]} />
        <meshStandardMaterial color={BRASS} metalness={0.88} roughness={0.28} />
      </mesh>
      <pointLight
        ref={point}
        position={[0, 0.02, 0]}
        intensity={1.6}
        distance={5}
        decay={2}
        color={LANTERN_FLAME}
        castShadow
      />
      <pointLight ref={fill} position={[0, -0.35, 0]} intensity={0.45} distance={2.6} decay={2} color="#ffb060" />
    </group>
  );
}

function RangerAvatarInner({
  appearance,
  facing,
  moving = false,
  inspecting = false,
  emote = null,
  heldItemId = null,
  lantern = false,
  flareBoost = 1,
}: {
  appearance: PlayerAppearance;
  facing: number;
  moving?: boolean;
  inspecting?: boolean;
  emote?: string | null;
  heldItemId?: string | null;
  lantern?: boolean;
  flareBoost?: number;
}) {
  const carryingBulky = !!heldItemId && BULKY_HELD.has(heldItemId);
  const useLanternPose = lantern && !carryingBulky;
  const body = appearance.body === "male" ? "male" : "female";
  const femaleRanger = useGLTF(FEMALE_RANGER_URL);
  const maleRanger = useGLTF(MALE_RANGER_URL);
  const femaleHead = useGLTF(FEMALE_HEAD_URL);
  const maleHead = useGLTF(MALE_HEAD_URL);
  const femaleHair = useGLTF(FEMALE_HAIR_URL);
  const maleHair = useGLTF(MALE_HAIR_URL);
  const ual1 = useGLTF(UAL1_URL) as unknown as ClipPack;
  const ual2 = useGLTF(UAL2_URL) as unknown as ClipPack;

  const rangerGltf = body === "male" ? maleRanger : femaleRanger;
  const headGltf = body === "male" ? maleHead : femaleHead;
  const hairGltf = body === "male" ? maleHair : femaleHair;

  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<{
    idle: THREE.AnimationAction | null;
    walk: THREE.AnimationAction | null;
    lanternArm: THREE.AnimationAction | null;
    interact: THREE.AnimationAction | null;
    /** Every UAL clip by exact name + shortcut aliases */
    clips: Record<string, THREE.AnimationAction>;
  }>({ idle: null, walk: null, lanternArm: null, interact: null, clips: {} });
  const modeRef = useRef<"idle" | "walk" | "interact" | "emote">("idle");
  const lastEmoteRef = useRef<string | null>(null);
  const [handR, setHandR] = useState<THREE.Bone | null>(null);

  const model = useMemo(() => {
    const cloned = skeletonClone(rangerGltf.scene) as THREE.Object3D;
    hideWeaponsAndHood(cloned);
    hardenOutfitMaterials(cloned);
    const skel = findSkeleton(cloned);
    if (skel) {
      graftSkinnedParts(headGltf.scene, cloned, skel);
      graftSkinnedParts(hairGltf.scene, cloned, skel);
    }
    groundAndScale(cloned, 0.92);
    return cloned;
  }, [rangerGltf.scene, headGltf.scene, hairGltf.scene]);

  useEffect(() => {
    tintOutfit(model, appearance.coat || "#2a2c34", appearance.hair || "#3a2a1a");
  }, [model, appearance.coat, appearance.hair]);

  useEffect(() => {
    const mixer = new THREE.AnimationMixer(model);
    mixerRef.current = mixer;

    const allClips = [...(ual1.animations ?? []), ...(ual2.animations ?? [])].map(stripRootMotion);

    const idleSrc = pickClip(
      allClips,
      carryingBulky
        ? ["Idle_FoldArms_Loop", "Idle_Loop"]
        : useLanternPose
          ? ["Idle_Lantern_Loop", "Idle_Torch_Loop", "Idle_Loop"]
          : ["Idle_Loop", "Idle_Lantern_Loop"]
    );
    const walkSrc = pickClip(
      allClips,
      carryingBulky
        ? ["Walk_Carry_Loop", "Walk_Formal_Loop", "Walk_Loop"]
        : ["Walk_Loop", "Walk_Formal_Loop", "Walk"]
    );
    const interactClip = pickClip(allClips, ["PickUp_Table", "Interact", "Chest_Open"]);

    // Lantern: legs walk + lantern right-arm. Bulky cargo: full Walk_Carry (box pose is correct then).
    const idleClip = idleSrc;
    const walkClip =
      useLanternPose && walkSrc && !carryingBulky ? withoutRightArm(walkSrc) : walkSrc;
    const lanternArmClip =
      useLanternPose && idleSrc && !carryingBulky ? onlyRightArm(idleSrc) : null;

    const idle = idleClip ? mixer.clipAction(idleClip) : null;
    const walk = walkClip ? mixer.clipAction(walkClip) : null;
    const lanternArm = lanternArmClip ? mixer.clipAction(lanternArmClip) : null;
    const interact = interactClip ? mixer.clipAction(interactClip) : null;

    const clips: Record<string, THREE.AnimationAction> = {};
    for (const clip of allClips) {
      if (clips[clip.name]) continue;
      const action = mixer.clipAction(clip);
      const looping = /Loop$/i.test(clip.name);
      action.setLoop(looping ? THREE.LoopRepeat : THREE.LoopOnce, looping ? Infinity : 1);
      action.clampWhenFinished = !looping;
      // clipAction returns the SAME action for a given clip — do NOT zero the
      // idle/walk actions here or the avatar freezes in bind pose (T-pose).
      if (action !== idle && action !== walk && action !== lanternArm && action !== interact) {
        action.setEffectiveWeight(0);
      }
      clips[clip.name] = action;
    }
    for (const [alias, hints] of Object.entries(EMOTE_ALIASES)) {
      const clip = pickClip(allClips, hints);
      if (clip && clips[clip.name]) clips[alias] = clips[clip.name]!;
    }

    // Force Idle immediately so lobby / first spawn never show bind-pose T-pose
    if (idle) {
      idle.setLoop(THREE.LoopRepeat, Infinity);
      idle.enabled = true;
      idle.setEffectiveWeight(1);
      idle.setEffectiveTimeScale(1);
      idle.play();
      idle.reset();
    }
    if (walk) {
      walk.setLoop(THREE.LoopRepeat, Infinity);
      walk.setEffectiveWeight(0);
    }
    if (lanternArm) {
      lanternArm.setLoop(THREE.LoopRepeat, Infinity);
      lanternArm.setEffectiveWeight(0);
    }
    if (interact) {
      interact.setLoop(THREE.LoopOnce, 1);
      interact.clampWhenFinished = true;
      interact.setEffectiveWeight(0);
    }

    actionsRef.current = { idle, walk, lanternArm, interact, clips };
    modeRef.current = "idle";
    lastEmoteRef.current = null;
    setHandR(findBone(model, ["hand_r", "Hand_R"]));

    // Apply one mixer tick so the first rendered frame is already in Idle
    mixer.update(1 / 30);

    return () => {
      mixer.stopAllAction();
      mixerRef.current = null;
    };
  }, [model, ual1.animations, ual2.animations, useLanternPose, carryingBulky]);

  const playWalk = (fade: number) => {
    const { idle, walk, lanternArm, interact } = actionsRef.current;
    idle?.fadeOut(fade);
    interact?.fadeOut(fade);
    walk?.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (walk) walk.timeScale = 1.05;
    if (lanternArm) {
      lanternArm.reset().setEffectiveWeight(1).fadeIn(fade).play();
    }
    modeRef.current = "walk";
  };

  const playIdle = (fade: number) => {
    const { idle, walk, lanternArm, interact } = actionsRef.current;
    walk?.fadeOut(fade);
    lanternArm?.fadeOut(fade);
    interact?.fadeOut(fade);
    idle?.reset().setEffectiveWeight(1).fadeIn(fade).play();
    modeRef.current = "idle";
  };

  const returnToLocomotion = (fade: number) => {
    if (moving && actionsRef.current.walk) playWalk(fade);
    else if (actionsRef.current.idle) playIdle(fade);
  };

  useEffect(() => {
    const { idle, walk, lanternArm, interact, clips } = actionsRef.current;
    const fade = 0.12;

    if (emote && emote !== lastEmoteRef.current) {
      lastEmoteRef.current = emote;
      const action = clips[emote] ?? (emote === "inspect" ? interact : null);
      if (action) {
        idle?.fadeOut(fade);
        walk?.fadeOut(fade);
        lanternArm?.fadeOut(fade);
        interact?.fadeOut(fade);
        for (const a of Object.values(clips)) {
          if (a !== action) a.fadeOut(fade);
        }
        action.reset().setEffectiveWeight(1).fadeIn(fade).play();
        modeRef.current = "emote";

        const looping = action.loop === THREE.LoopRepeat;
        if (looping) {
          // Hold looping clips (e.g. Push_Loop) until `emote` prop clears —
          // social one-shots still use the finished path below.
        } else {
          const onFinished = (e: { action: THREE.AnimationAction }) => {
            if (e.action !== action) return;
            mixerRef.current?.removeEventListener("finished", onFinished);
            action.fadeOut(fade);
            lastEmoteRef.current = null;
            returnToLocomotion(fade);
          };
          mixerRef.current?.addEventListener("finished", onFinished);
        }
      }
      return;
    }

    // Emote prop cleared while still in emote mode (release crate grip, etc.)
    if (!emote && modeRef.current === "emote") {
      lastEmoteRef.current = null;
      for (const a of Object.values(clips)) a.fadeOut(fade);
      returnToLocomotion(fade);
      return;
    }

    if (modeRef.current === "emote") return;

    if (inspecting && interact) {
      if (modeRef.current !== "interact") {
        idle?.fadeOut(fade);
        walk?.fadeOut(fade);
        lanternArm?.fadeOut(fade);
        interact.reset().setEffectiveWeight(1).fadeIn(fade).play();
        modeRef.current = "interact";
        const onFinished = (e: { action: THREE.AnimationAction }) => {
          if (e.action !== interact) return;
          mixerRef.current?.removeEventListener("finished", onFinished);
          interact.fadeOut(fade);
          returnToLocomotion(fade);
        };
        mixerRef.current?.addEventListener("finished", onFinished);
      }
      return;
    }

    if (moving && walk) {
      if (modeRef.current !== "walk") playWalk(fade);
      return;
    }

    if (idle && modeRef.current !== "idle") playIdle(fade);
  }, [moving, inspecting, emote]);

  useFrame((_, dt) => {
    mixerRef.current?.update(dt);
  });

  return (
    <group rotation={[0, facing, 0]}>
      <primitive object={model} />
      {useLanternPose && (
        <BoneSocket
          bone={handR}
          position={LANTERN_HAND_POS}
          rotation={LANTERN_HAND_ROT}
          scale={0.78}
        >
          <HurricaneLantern flareBoost={flareBoost} />
        </BoneSocket>
      )}
      {carryingBulky && heldItemId && (
        <group position={[0.06, 0.98, 0.32]} rotation={[0.15, 0.1, 0.05]} scale={0.95}>
          <HeldCargoMesh itemId={heldItemId} />
        </group>
      )}
    </group>
  );
}

function RangerFallback({ facing }: { facing: number }) {
  return (
    <group rotation={[0, facing, 0]}>
      <mesh position={[0, 0.9, 0]} castShadow>
        <capsuleGeometry args={[0.25, 0.9, 6, 12]} />
        <meshStandardMaterial color="#2a2c34" />
      </mesh>
    </group>
  );
}

/**
 * Questbound Male/Female Ranger + Quaternius head + UAL AnimationMixer.
 */
export function VictorianAvatar(props: {
  appearance: PlayerAppearance;
  facing: number;
  moving?: boolean;
  inspecting?: boolean;
  emote?: string | null;
  heldItemId?: string | null;
  lantern?: boolean;
  flareBoost?: number;
}) {
  return (
    <AvatarErrorBoundary fallback={<RangerFallback facing={props.facing} />}>
      <Suspense fallback={<RangerFallback facing={props.facing} />}>
        <RangerAvatarInner {...props} />
      </Suspense>
    </AvatarErrorBoundary>
  );
}
