import { brokenModels } from "../preloadRoom";
import { useGame } from "../../state/gameStore";
import { Component, Suspense, useRef, useMemo, useEffect, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { PropDef } from "@victorian/shared";
import { assetFromUrl } from "../../config/assetRegistry";
import { GlbProp } from "./GlbProp";

class GlbBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

const TILE = 1;

const MAT = {
  wood: "#5a3218",
  woodDark: "#2a1810",
  brass: "#e0b84a",
  iron: "#3a4048",
  velvet: "#6b1220",
  crimson: "#7a1428",
  leather: "#5c2e1a",
  glass: "#7ec8a8",
  brick: "#6a3024",
  cream: "#f0e2c4",
  hearth: "#ff6b1a",
};

function RegisterCabinet({ open }: { open: boolean }) {
  const drawer=useRef<THREE.Group>(null);
  useFrame((_,dt)=>{
    const g=drawer.current;
    if(g) g.position.z=THREE.MathUtils.damp(g.position.z,open ? .29 : 0,6,dt);
  });
  return <group>
    <mesh position={[0,.91,-.16]} castShadow>
      <boxGeometry args={[.85,1.82,.26]}/><meshStandardMaterial map={finish()} color="#512c1c"/>
    </mesh>
    {[.08,.61,.94,1.7,1.81].map(y=><mesh key={y} position-y={y} castShadow>
      <boxGeometry args={[.91,.083,.59]}/><meshStandardMaterial map={finish()} color="#94552f"/>
    </mesh>)}
    {[-1,1].map(s=><group key={s}>
      <mesh position={[s*.395,.9,.12]} castShadow>
        <boxGeometry args={[.067,1.73,.3]}/><meshStandardMaterial map={finish()} color="#94552f"/>
      </mesh>
      <mesh position={[s*.17,.345,.17]}>
        <boxGeometry args={[.32,.43,.13]}/><meshStandardMaterial map={finish()} color="#512c1c"/>
      </mesh>
    </group>)}
    {["#773031","#375750","#a05a2f","#303952"].map((color,i)=>
      <group key={i} position={[(i-1.5)*.166,1.31,.135]}>
        <mesh castShadow><boxGeometry args={[.155,.645,.27]}/><meshStandardMaterial color={color}/></mesh>
        {[-.2,.2].map(y=><mesh key={y} position={[0,y,.138]}>
          <boxGeometry args={[.148,.025,.012]}/><meshStandardMaterial color={MAT.brass}/>
        </mesh>)}
      </group>)}
    <group ref={drawer}>
      <mesh position={[0,.67,.08]}><boxGeometry args={[.69,.04,.35]}/><meshStandardMaterial map={finish()} color="#512c1c"/></mesh>
      <mesh position={[0,.696,.11]}><boxGeometry args={[.32,.012,.21]}/><meshStandardMaterial color={MAT.cream}/></mesh>
      <mesh position={[0,.77,.247]}><boxGeometry args={[.69,.22,.04]}/><meshStandardMaterial map={finish()} color="#94552f"/></mesh>
      <mesh position={[0,.77,.29]}><sphereGeometry args={[.048,10,8]}/><meshStandardMaterial color={MAT.brass}/></mesh>
    </group>
  </group>;
}

function StudyDoor({ unlocked }: { unlocked: boolean }) {
  const pivots = useRef<(THREE.Group | null)[]>([]);
  useFrame((_, dt) => {
    pivots.current.forEach((g,i) => {
      if (g) g.rotation.y = THREE.MathUtils.damp(g.rotation.y,
        unlocked ? (i === 0 ? -1 : 1) * Math.PI/2 : 0, 7, dt);
    });
  });
  return <>{[-1,1].map((side,i) =>
    <group key={side} ref={g => { pivots.current[i]=g; }} position-x={side*.94}>
      <group position-x={-side*.47}>
        <mesh position-y={1.19} castShadow>
          <boxGeometry args={[.935,2.38,.09]} />
          <meshStandardMaterial map={finish()} color="#512c1c" />
        </mesh>
        {[.54,1.67].map(y=><mesh key={y} position-y={y}>
          <boxGeometry args={[.714,y < 1 ? .72 : 1.04,.116]} />
          <meshStandardMaterial map={finish()} color="#94552f" roughness={.52} />
        </mesh>)}
        {[.16,1.02,2.18].map(y=><mesh key={y} position={[side*.29,y,0]}>
          <boxGeometry args={[.34,.065,.137]} />
          <meshStandardMaterial color={MAT.iron} metalness={.46} />
        </mesh>)}
        {[-1,1].map(face=><mesh key={face} position={[-side*.32,1.02,face*.09]}>
          <sphereGeometry args={[.063,10,8]} />
          <meshStandardMaterial color={MAT.brass} roughness={.28} metalness={.58} />
        </mesh>)}
      </group>
    </group>)}</>;
}

export function ProceduralProp({
  prop,
  highlighted,
  lit = false,
}: {
  prop: PropDef;
  highlighted?: boolean;
  lit?: boolean;
}) {
  const role = prop.assetRole || prop.kind;
  const asset = assetFromUrl(role, prop.kind === "chest" ? "/models/world/ward.glb" : prop.modelUrl);
  const candles = prop.kind === "candelabra" || prop.kind === "candle_bank";
  const open = useGame((s) => (prop.kind === "chest" || prop.kind === "cabinet") && !!prop.puzzleId &&
    (!!s.state?.puzzles[prop.puzzleId]?.solved ||
      (s.activePuzzle?.propId === prop.id && !s.path.length &&
       s.state?.puzzles[prop.puzzleId]?.kind === "inspect_clue")));
  const px = (prop.x + prop.footprint.w / 2) * TILE;
  const pz = (prop.z + prop.footprint.d / 2) * TILE;
  const rot = (prop.rotY * Math.PI) / 2;
  const groupRef = useRef<THREE.Group>(null);
  const snapped = useRef(false);

  // Pushable crates lerp tile-to-tile so they never "teleport vanish"
  useFrame((_, dt) => {
    const g = groupRef.current;
    if (!g) return;
    if (!prop.pushable) {
      g.position.set(px, 0, pz);
      return;
    }
    if (!snapped.current) {
      g.position.set(px, 0, pz);
      snapped.current = true;
      return;
    }
    // Smooth slide — slightly slower so push/pull reads clearly
    const k = Math.min(1, dt * 8);
    g.position.x += (px - g.position.x) * k;
    g.position.z += (pz - g.position.z) * k;
    g.position.y = 0;
  });

  const highlight = highlighted ? (
    <HighlightRing w={prop.footprint.w} d={prop.footprint.d} />
  ) : null;

  if (prop.puzzleId === "ward_register") {
    return <group position={[px,0,pz]} rotation={[0,rot,0]}>
      <RegisterCabinet open={open} />
      {highlight}
    </group>;
  }

  if (prop.kind === "interior_door") {
    return <group position={[px,0,pz]} rotation={[0,rot,0]}>
      <StudyDoor unlocked={prop.blocked === false} />
      {highlight}
    </group>;
  }

  if (prop.id.startsWith("tea_")) {
    return <group position={[px,0,pz]} rotation={[0,rot,0]}>
      {prop.kind === "chair" ? <PropMesh kind="chair" footprint={prop.footprint} /> :
        <group>
          <mesh position-y={.62} castShadow receiveShadow>
            <cylinderGeometry args={[.47,.45,.075,24]} />
            <meshStandardMaterial map={finish()} color="#915136" roughness={.38} />
          </mesh>
          <mesh position-y={.577}>
            <cylinderGeometry args={[.452,.44,.018,24]} />
            <meshStandardMaterial color={MAT.brass} metalness={.55} />
          </mesh>
          <mesh position-y={.32} castShadow>
            <cylinderGeometry args={[.068,.115,.52,12]} />
            <meshStandardMaterial map={finish()} color="#512c1c" />
          </mesh>
          <mesh position-y={.055} castShadow>
            <cylinderGeometry args={[.19,.32,.11,16]} />
            <meshStandardMaterial map={finish()} color="#94552f" />
          </mesh>
          {[-1,1].map(s=><group key={s} position={[0,.665,s*.29]}>
            <mesh><cylinderGeometry args={[.115,.09,.018,16]} /><meshStandardMaterial color={MAT.cream}/></mesh>
            <mesh position-y={.05}><cylinderGeometry args={[.065,.043,.085,16]} /><meshStandardMaterial color="#e9d1a7"/></mesh>
            <mesh position-y={.094}><cylinderGeometry args={[.057,.057,.004,16]} /><meshStandardMaterial color="#512619"/></mesh>
          </group>)}
        </group>}
    </group>;
  }

  // Pushable crates stay procedural — GLB remounts were flashing/vanishing on move
  if (prop.pushable) {
    return (
      <group ref={groupRef} position={[px, 0, pz]} rotation={[0, rot, 0]}>
        <PropMesh kind="parcel" footprint={prop.footprint} lit={lit} />
        {highlight}
      </group>
    );
  }

  if(prop.kind==="column" && /veranda/i.test(prop.label))return <group position={[px,0,pz]}>
    <mesh position-y={1.4} castShadow><cylinderGeometry args={[.118,.16,2.8,12]}/><meshStandardMaterial map={finish()} color="#a6602d"/></mesh>
    {[.12,.35,2.42,2.67].map(y=><group key={y} position-y={y}>
      <mesh><cylinderGeometry args={[.206,.21,.21,8]}/><meshStandardMaterial map={finish()} color="#86431e"/></mesh>
      <mesh position-y={.084}><cylinderGeometry args={[.22,.22,.035,8]}/><meshStandardMaterial color="#cf9241" metalness={.48}/></mesh>
    </group>)}{highlight}</group>;
  const saffron=prop.label==="Saffron Lantern";
  if (role === "streetlamp" || saffron || prop.label==="Oil Lamp Post") return <group position={[px,0,pz]} scale-y={saffron ? .68 : 1}>
    <mesh position-y={.14} castShadow><cylinderGeometry args={[.105,.19,.28,12]}/><meshStandardMaterial color="#252522"/></mesh>
    <mesh position-y={1.13} castShadow><cylinderGeometry args={[.035,.069,1.9,12]}/><meshStandardMaterial color="#344041" metalness={.36}/></mesh>
    {[.29,.45,1.88,2.04,2.49].map((y,i)=><mesh key={y} position-y={y}>
      <cylinderGeometry args={[i>2?.19:.08,i>2?.17:.08,.048,8]}/><meshStandardMaterial color="#a47a3e" metalness={.38}/>
    </mesh>)}
    <mesh position-y={2.27}><cylinderGeometry args={[.18,.13,.42,6]}/>
      <meshStandardMaterial color={lit?"#ffe8aa":"#79634b"} emissive={lit?(saffron?"#ff6b13":"#ffac3c"):"#000"} emissiveIntensity={1.5}/>
    </mesh>
    {Array.from({length:6},(_,i)=><group key={i} rotation-y={i*Math.PI/3}>
      <mesh position={[0,2.27,.157]} rotation-x={.12}><boxGeometry args={[.02,.46,.024]}/><meshStandardMaterial color="#272c27"/></mesh>
    </group>)}
    <mesh position-y={2.63}><coneGeometry args={[.235,.26,6]}/><meshStandardMaterial color={saffron?"#be6827":"#273c39"}/></mesh>
    <mesh position-y={2.79}><sphereGeometry args={[.055,12,8]}/><meshStandardMaterial color="#d69843" metalness={.45}/></mesh>
    <mesh position-y={2.84}><torusGeometry args={[.071,.013,6,18]}/><meshStandardMaterial color="#bd883d"/></mesh>
    {lit && <pointLight position={[0,2.24,0]} intensity={5} distance={6} decay={2} color="#ffb357"/>}
    {highlight}
  </group>;

  // Logical bounds have already been rotated by the generator.
  const localFootprint = prop.rotY%2 ? {w:prop.footprint.d,d:prop.footprint.w} : prop.footprint;
  const mesh = (
    <>
      <PropMesh kind={prop.kind} footprint={localFootprint} lit={lit} />
      {highlight}
    </>
  );

  const pickupMark =
    prop.kind === "world_pickup" || !!prop.pickupItemId ? <PickupBeacon /> : null;

  // Gaslamp house-editor props are mostly .gltf — load both formats
  // Some imported packs label mannequins as pedestals and bedside lamps as writing desks.
  const mismatch = !["tree","grass","bush","rock","chest","grave","crypt","column","fence","pumpkin","path"].includes(prop.kind)
    && !(prop.kind==="world_pickup" && /key|scroll|book/i.test(asset.url??""));
  if (!mismatch && asset.source !== "procedural" && asset.url && !brokenModels.has(asset.url) && /\.(glb|gltf)($|\?)/i.test(asset.url)) {
    return (
      <group ref={groupRef} position={[px, 0, pz]} rotation={[0, rot, 0]}>
        <GlbBoundary
          fallback={
            <>
              <PropMesh kind={prop.kind} footprint={prop.footprint} lit={lit} />
              {pickupMark}
              {highlight}
            </>
          }
        >
          <Suspense
            fallback={
              <>
                <PropMesh kind={prop.kind} footprint={prop.footprint} lit={lit} />
                {pickupMark}
                {highlight}
              </>
            }
          >
            {pickupMark}
            <group position={[0, pickupMark ? 0.1 : 0, 0]}>
              <GlbProp url={asset.url} footprint={prop.rotY % 2
                ? { w: prop.footprint.d, d: prop.footprint.w } : prop.footprint} role={role} open={open} />
            </group>
            {highlight}
            {lit && (
              <pointLight
                position={[0, candles ? 0.72 : role === "streetlamp" ? 2.3 : 1.15, 0]}
                intensity={candles ? 0.48 : role === "streetlamp" ? 1.6 : 1.1}
                distance={candles ? 1.9 : role === "streetlamp" ? 4.6 : 3.2}
                decay={2}
                color="#ff9d3b"
              />
            )}
          </Suspense>
        </GlbBoundary>
      </group>
    );
  }
  return (
    <group ref={groupRef} position={[px, 0, pz]} rotation={[0, rot, 0]}>
      <group position-z={prop.kind==="portrait" ? -.39 : prop.kind==="sconce" ? -.22 :
        prop.kind==="bookshelf" || prop.kind==="cabinet" ? -.15 : 0}>
        {mesh}
      </group>
      {pickupMark}
    </group>
  );
}

/** Soft brass glow so key halves stay findable even in cluttered chambers. */
function PickupBeacon() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[0.28, 20]} />
        <meshBasicMaterial color="#c9a227" transparent opacity={0.35} />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.12, 0.16, 0.08, 12]} />
        <meshStandardMaterial color="#5a3218" roughness={0.7} />
      </mesh>
      <pointLight position={[0, 0.35, 0]} intensity={0.45} distance={1.6} decay={2} color="#ffd27a" />
    </group>
  );
}

function HighlightRing({ w, d }: { w: number; d: number }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
      <ringGeometry args={[Math.max(w, d) * 0.35, Math.max(w, d) * 0.48, 24]} />
      <meshBasicMaterial color="#c9a227" transparent opacity={0.85} />
    </mesh>
  );
}

export function bookSpines(){
    const c=document.createElement("canvas");c.width=512;c.height=1024;
    const ctx=c.getContext("2d")!;
    ctx.fillStyle="#20120c";ctx.fillRect(0,0,512,1024);
    let n=117;
    const r=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);
    for(let row=0;row<5;row++){
      const y=1018-row*204;
      for(let x=6;x<485;){
        const b=19+Math.floor(r()*27),h=115+Math.floor(r()*69);
        const tone=["#96352c","#34594c","#7f4628","#354457","#5d2326","#ad713d"][Math.floor(r()*6)];
        const g=ctx.createLinearGradient(x,0,x+b,0);
        g.addColorStop(0,"#1f130d");g.addColorStop(.2,tone);g.addColorStop(.7,tone);g.addColorStop(1,"#29160f");
        ctx.fillStyle=g;ctx.fillRect(x,y-h,b,h);
        ctx.fillStyle="#d1a557";
        for(const t of [8,14,47,h-16,h-10])ctx.fillRect(x+3,y-h+t,b-6,2);
        for(let i=0;i<4;i++)ctx.fillRect(x+6,y-h+22+i*5,(b-11)*(.6+r()*.4),2);
        x+=b+1;
      }
    }
    const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}
function Bookcase({width:w}:{width:number}){
  const texture=useMemo(bookSpines,[]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  return <group>
    <mesh position-y={1.15} castShadow><boxGeometry args={[w,2.3,.43]}/><meshStandardMaterial color="#4a2516"/></mesh>
    <mesh position={[0,1.16,.218]}><planeGeometry args={[w*.9,2.08]}/><meshStandardMaterial map={texture}/></mesh>
    {Array.from({length:6},(_,i)=><mesh key={i} position={[0,.12+i*.416,.22]}>
      <boxGeometry args={[w,.045,.105]}/><meshStandardMaterial color="#88512d"/>
    </mesh>)}
    {[-1,1].map(s=><mesh key={s} position={[s*w*.46,1.15,.24]}>
      <boxGeometry args={[.067,2.22,.1]}/><meshStandardMaterial color="#794229"/>
    </mesh>)}
    <mesh position-y={2.3}><boxGeometry args={[w*1.04,.095,.59]}/><meshStandardMaterial color="#713c1f"/></mesh>
    <mesh position-y={2.235}><boxGeometry args={[w,.026,.57]}/><meshStandardMaterial color={MAT.brass}/></mesh>
  </group>;
}

function PropMesh({
  kind,
  footprint,
  lit = false,
}: {
  kind: PropDef["kind"];
  footprint: PropDef["footprint"];
  lit?: boolean;
}) {
  const w = footprint.w * TILE * 0.9;
  const d = footprint.d * TILE * 0.9;

  switch (kind) {
    case "desk":
      return (
        <group>
          <mesh position={[0, 0.48, 0]} castShadow>
            <boxGeometry args={[w, 0.1, d]} />
            <meshStandardMaterial map={finish()} color="#94552f" roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.38, 0]} castShadow>
            <boxGeometry args={[w * 0.95, 0.12, d * 0.9]} />
            <meshStandardMaterial map={finish()} color="#512c1c" roughness={0.6} />
          </mesh>
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([sx, sz], i) => (
            <mesh key={i} position={[(sx * w) / 2.4, 0.2, (sz * d) / 2.4]} castShadow>
              <boxGeometry args={[0.09, 0.4, 0.09]} />
              <meshStandardMaterial map={finish()} color="#512c1c" />
            </mesh>
          ))}
          {/* Ledger + tea set composed on the tabletop (not separate floor props) */}
          <mesh position={[0.28, 0.56, 0.05]}>
            <boxGeometry args={[0.32, 0.03, 0.24]} />
            <meshStandardMaterial color={MAT.cream} />
          </mesh>
          <mesh position={[0.28, 0.6, 0.05]}>
            <boxGeometry args={[0.26, 0.02, 0.18]} />
            <meshStandardMaterial color="#5a2a18" />
          </mesh>
          <mesh position={[-0.35, 0.55, 0.08]}>
            <cylinderGeometry args={[0.07, 0.06, 0.08, 12]} />
            <meshStandardMaterial color={MAT.cream} />
          </mesh>
          <mesh position={[-0.22, 0.54, -0.08]}>
            <cylinderGeometry args={[0.045, 0.04, 0.07, 10]} />
            <meshStandardMaterial color="#c4a060" metalness={0.35} />
          </mesh>
          <group position={[-0.05, 0.55, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.04, 0.055, 0.16, 8]} />
              <meshStandardMaterial color={MAT.brass} metalness={0.85} />
            </mesh>
            {[-0.07, 0, 0.07].map((x, i) => (
              <mesh key={i} position={[x, 0.14, 0]}>
                <cylinderGeometry args={[0.015, 0.015, 0.1, 6]} />
                <meshStandardMaterial color={MAT.cream} />
              </mesh>
            ))}
          </group>
        </group>
      );
    case "chair":
      return (
        <group>
          {/* Tufted crimson velvet seat */}
          <mesh position={[0, 0.32, 0.02]} castShadow>
            <boxGeometry args={[0.58, 0.12, 0.56]} />
            <meshStandardMaterial map={finish("velvet")} bumpMap={finish("velvet")} bumpScale={.012} color="#a42a40" roughness={0.78} />
          </mesh>
          <mesh position={[0,.79,-.257]} castShadow><boxGeometry args={[.65,.92,.112]}/><meshStandardMaterial color="#824525" map={finish()}/></mesh>
          <mesh position={[0,1.225,-.24]} scale={[.325,.103,.065]}><sphereGeometry args={[1,24,12]}/><meshStandardMaterial color="#884b28" map={finish()}/></mesh>
          {[-1,1].map(k=><group key={k}>
            <mesh position={[k*.28,.42,.17]}><cylinderGeometry args={[.036,.045,.26,10]}/><meshStandardMaterial color="#774123" map={finish()}/></mesh>
            <mesh position={[k*.294,1.26,-.24]}><sphereGeometry args={[.038,12,8]}/><meshStandardMaterial color="#cd9748" metalness={.45}/></mesh>
          </group>)}
          <mesh position={[0, 0.78, -0.22]} castShadow>
            <boxGeometry args={[0.58, 0.85, 0.12]} />
            <meshStandardMaterial map={finish("velvet")} bumpMap={finish("velvet")} bumpScale={.012} color="#a42a40" roughness={0.75} />
          </mesh>
          {/* Wing / arm rolls */}
          {[-0.28, 0.28].map((x) => (
            <mesh key={x} position={[x, .53, 0]} rotation-x={Math.PI/2} castShadow>
              <capsuleGeometry args={[0.07, 0.28, 4, 8]} />
              <meshStandardMaterial map={finish("velvet")} bumpMap={finish("velvet")} bumpScale={.012} color="#a42a40" roughness={0.75} />
            </mesh>
          ))}
          {/* Button tufting */}
          {[-0.14, 0, 0.14].map((x) =>
            [0.55, 0.75, 0.95].map((y) => (
              <mesh key={`${x}-${y}`} position={[x, y, -0.15]}>
                <sphereGeometry args={[0.016, 8, 8]} />
                <meshStandardMaterial color="#c59048" metalness={.38} />
              </mesh>
            ))
          )}
          {/* Dark wood legs */}
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([sx, sz], i) => (
            <mesh key={i} position={[sx * 0.22, 0.13, sz * 0.2]} castShadow>
              <cylinderGeometry args={[0.035, 0.04, 0.26, 8]} />
              <meshStandardMaterial map={finish()} color="#512c1c" />
            </mesh>
          ))}
          <mesh position={[0, 0.62, -0.28]}>
            <boxGeometry args={[0.52, 0.04, 0.04]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.8} />
          </mesh>
        </group>
      );
    case "safe":
      return (
        <group>
          <mesh position={[0, 0.55, 0]} castShadow>
            <boxGeometry args={[0.75, 1.1, 0.6]} />
            <meshStandardMaterial color={MAT.iron} metalness={0.65} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.55, 0.31]}>
            <cylinderGeometry args={[0.12, 0.12, 0.06, 20]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.9} roughness={0.2} />
          </mesh>
          <mesh position={[0.22, 0.55, 0.32]}>
            <boxGeometry args={[0.08, 0.08, 0.05]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.9} />
          </mesh>
          <mesh position={[0, 0.05, 0]}>
            <boxGeometry args={[0.85, 0.1, 0.7]} />
            <meshStandardMaterial map={finish()} color="#512c1c" />
          </mesh>
        </group>
      );
    case "clock":
      return <GrandfatherClock />;
    case "bookshelf":
      return <Bookcase width={w}/>;
    case "chest":
      return (
        <group>
          <mesh position={[0, 0.28, 0]} castShadow>
            <boxGeometry args={[0.95, 0.52, 0.58]} />
            <meshStandardMaterial map={finish()} color="#512c1c" roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.58, 0]} castShadow>
            <boxGeometry args={[0.98, 0.14, 0.6]} />
            <meshStandardMaterial map={finish()} color="#94552f" roughness={0.6} />
          </mesh>
          {/* Iron binding straps */}
          {[-0.3, 0, 0.3].map((x) => (
            <mesh key={x} position={[x, 0.28, 0]}>
              <boxGeometry args={[0.06, 0.54, 0.62]} />
              <meshStandardMaterial color={MAT.iron} metalness={0.75} roughness={0.4} />
            </mesh>
          ))}
          <mesh position={[0, 0.28, 0]}>
            <boxGeometry args={[0.98, 0.05, 0.62]} />
            <meshStandardMaterial color={MAT.iron} metalness={0.7} roughness={0.45} />
          </mesh>
          {/* Brass lock plate */}
          <mesh position={[0, 0.36, 0.3]}>
            <boxGeometry args={[0.18, 0.12, 0.05]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.9} />
          </mesh>
          {/* Corner studs */}
          {[-0.42, 0.42].map((x) =>
            [-0.22, 0.22].map((z) => (
              <mesh key={`${x}-${z}`} position={[x, 0.5, z]}>
                <sphereGeometry args={[0.03, 6, 6]} />
                <meshStandardMaterial color={MAT.iron} metalness={0.8} />
              </mesh>
            ))
          )}
        </group>
      );
    case "fireplace":
      return <RoaringFireplace w={w} />;
    case "alembic":
      return (
        <group>
          <mesh position-y={.1} castShadow><cylinderGeometry args={[.34,.37,.2,16]}/><meshStandardMaterial map={finish()} color="#814827"/></mesh>
          {[.195,.325,.675].map(y=><mesh key={y} position-y={y} rotation-x={Math.PI/2}>
            <torusGeometry args={[y<.2 ? .335 : .143,.016,8,28]}/><meshStandardMaterial color="#db9d48" metalness={.4}/></mesh>)}
          <mesh position-y={.5}><sphereGeometry args={[.205,24,16,0,Math.PI*2,1.48,1.66]}/><meshStandardMaterial color="#17705d" emissive="#10a585"/></mesh>
          <mesh position-y={.745}><cylinderGeometry args={[.059,.075,.132,14]}/><meshStandardMaterial color="#bb8240" metalness={.42}/></mesh>
          <mesh position={[0, 0.23, 0]} castShadow>
            <cylinderGeometry args={[0.22, 0.28, 0.15, 12]} />
            <meshStandardMaterial map={finish()} color="#512c1c" />
          </mesh>
          <mesh position={[0, 0.5, 0]} castShadow>
            <sphereGeometry args={[0.22, 16, 16]} />
            <meshStandardMaterial
              color={MAT.glass}
              transparent
              opacity={0.55}
              emissive="#3dffaa"
              emissiveIntensity={0.4}
              roughness={0.15}
              metalness={0.1}
            />
          </mesh>
          <mesh position={[0.28, 0.65, 0]} rotation={[0, 0, 0.5]} castShadow>
            <cylinderGeometry args={[0.04, 0.05, 0.5, 8]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.85} />
          </mesh>
          <mesh position={[0.29, 0.325, 0]}>
            <cylinderGeometry args={[0.08, 0.1, 0.25, 10]} />
            <meshStandardMaterial color={MAT.glass} transparent opacity={0.5} emissive="#88ffcc" emissiveIntensity={0.3} />
          </mesh>
          <pointLight position={[0, 0.55, 0]} intensity={0.7} distance={4} color="#66ffaa" />
        </group>
      );
    case "cabinet":
      return (
        <group>
          <mesh position={[0, 0.95, 0]} castShadow>
            <boxGeometry args={[w, 1.9, 0.5]} />
            <meshStandardMaterial map={finish()} color="#94552f" roughness={0.55} />
          </mesh>
          {[0.4, 0.95, 1.5].map((y) => (
            <mesh key={y} position={[0, y, 0.26]}>
              <boxGeometry args={[w * 0.4, 0.35, 0.04]} />
              <meshStandardMaterial map={finish()} color="#512c1c" />
            </mesh>
          ))}
          <mesh position={[0.15, 0.95, 0.28]}>
            <sphereGeometry args={[0.03, 8, 8]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.9} />
          </mesh>
        </group>
      );
    case "portrait":
      return (
        <group>
          {/* Ornate gilded frame */}
          <mesh position={[0, 1.55, -0.02]} castShadow>
            <boxGeometry args={[1.05, 0.95, 0.08]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.7} roughness={0.32} />
          </mesh>
          <mesh position={[0, 1.55, 0.03]}>
            <planeGeometry args={[0.82, 0.72]} />
            <meshStandardMaterial color="#1a2030" />
          </mesh>
          {/* Dark cityscape suggestion */}
          <mesh position={[0, 1.42, 0.04]}>
            <boxGeometry args={[0.75, 0.28, 0.01]} />
            <meshStandardMaterial color="#0e1218" />
          </mesh>
          {[-0.25, -0.08, 0.1, 0.28].map((x, i) => (
            <mesh key={i} position={[x, 1.52 + (i % 2) * 0.08, 0.045]}>
              <boxGeometry args={[0.1, 0.22 + (i % 3) * 0.06, 0.01]} />
              <meshStandardMaterial color="#151a24" />
            </mesh>
          ))}
          <mesh position={[0, 1.72, 0.04]}>
            <planeGeometry args={[0.8, 0.28]} />
            <meshStandardMaterial color="#2a2438" />
          </mesh>
        </group>
      );
    case "organ":
      return (
        <group>
          <mesh position={[0, 0.75, 0]} castShadow>
            <boxGeometry args={[w, 1.5, 0.65]} />
            <meshStandardMaterial color="#1a1210" roughness={0.5} />
          </mesh>
          {[-0.4, -0.2, 0, 0.2, 0.4].map((x, i) => (
            <mesh key={i} position={[x, 1.7, 0]} castShadow>
              <cylinderGeometry args={[0.045, 0.045, 0.55 + i * 0.1, 8]} />
              <meshStandardMaterial color={MAT.brass} metalness={0.7} roughness={0.3} />
            </mesh>
          ))}
        </group>
      );
    case "gramophone":
    case "music_box":
      return (
        <group>
          <mesh position={[0, 0.22, 0]} castShadow>
            <boxGeometry args={[0.4, 0.18, 0.4]} />
            <meshStandardMaterial map={finish()} color="#94552f" />
          </mesh>
          <mesh position={[0, 0.38, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.14, 0.04, 16]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.75} />
          </mesh>
          <mesh position={[0.12, 0.48, 0.05]} rotation={[0.35, 0.4, 0.15]} castShadow>
            <coneGeometry args={[0.16, 0.28, 14]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.8} roughness={0.25} />
          </mesh>
        </group>
      );
    case "door":
    case "interior_door":
      return (
        <group>
          {/* Heavy studded oak planks */}
          <mesh position={[0, 1.2, 0]} castShadow>
            <boxGeometry args={[Math.max(w, 1.4), 2.4, 0.18]} />
            <meshStandardMaterial map={finish()} color="#512c1c" roughness={0.55} />
          </mesh>
          {[-0.4, -0.15, 0.15, 0.4].map((x) => (
            <mesh key={x} position={[x, 1.2, 0.02]}>
              <boxGeometry args={[0.08, 2.25, 0.04]} />
              <meshStandardMaterial color="#1a100c" roughness={0.6} />
            </mesh>
          ))}
          {/* Iron cross bands */}
          {[0.45, 1.2, 1.95].map((y) => (
            <mesh key={y} position={[0, y, 0.08]}>
              <boxGeometry args={[Math.max(w, 1.4) * 0.95, 0.08, 0.05]} />
              <meshStandardMaterial color={MAT.iron} metalness={0.7} roughness={0.4} />
            </mesh>
          ))}
          {/* Studs */}
          {[-0.45, -0.15, 0.15, 0.45].map((x) =>
            [0.45, 1.2, 1.95].map((y) => (
              <mesh key={`${x}-${y}`} position={[x, y, 0.12]}>
                <sphereGeometry args={[0.035, 6, 6]} />
                <meshStandardMaterial color={MAT.iron} metalness={0.8} />
              </mesh>
            ))
          )}
          {/* Brass ring knocker */}
          <mesh position={[0.35, 1.15, 0.14]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.08, 0.018, 8, 16]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.9} roughness={0.25} />
          </mesh>
          <mesh position={[0.35, 1.28, 0.12]}>
            <sphereGeometry args={[0.04, 8, 8]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.9} />
          </mesh>
        </group>
      );
    case "scales":
      return (
        <group>
          <mesh position={[0, 0.15, 0]}>
            <cylinderGeometry args={[0.18, 0.22, 0.1, 12]} />
            <meshStandardMaterial map={finish()} color="#512c1c" />
          </mesh>
          <mesh position={[0, 0.55, 0]}>
            <cylinderGeometry args={[0.035, 0.035, 0.7, 8]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.85} />
          </mesh>
          <mesh position={[0, 0.9, 0]} rotation={[0, 0, 0]}>
            <boxGeometry args={[0.7, 0.04, 0.04]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.85} />
          </mesh>
          {[-0.3, 0.3].map((x) => (
            <mesh key={x} position={[x, 0.75, 0]}>
              <cylinderGeometry args={[0.14, 0.14, 0.04, 16]} />
              <meshStandardMaterial color={MAT.brass} metalness={0.8} />
            </mesh>
          ))}
        </group>
      );
    case "lamp":
      return (
        <group>
          <mesh position={[0, 0.7, 0]} castShadow>
            <cylinderGeometry args={[0.05, 0.08, 1.1, 10]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, 1.35, 0]}>
            <sphereGeometry args={[0.14, 14, 14]} />
            <meshStandardMaterial
              color={lit ? "#ffe6a8" : "#5a5048"}
              emissive={lit ? "#ffaa44" : "#000"}
              emissiveIntensity={lit ? 1.6 : 0}
            />
          </mesh>
          {lit && (
            <pointLight position={[0, 1.4, 0]} intensity={2.3} distance={3.9} decay={2} color="#ff8c24" castShadow />
          )}
        </group>
      );
    case "sconce":
      return (
        <group>
          {/* Wall plate */}
          <mesh position={[0, 1.55, -0.18]} castShadow>
            <boxGeometry args={[0.35, 0.28, 0.04]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.85} roughness={0.3} />
          </mesh>
          {/* Arm */}
          <mesh position={[0, 1.5, -0.08]} rotation={[0.4, 0, 0]} castShadow>
            <cylinderGeometry args={[0.025, 0.03, 0.22, 8]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.85} />
          </mesh>
          {/* 3-candle brass holder */}
          {[-0.12, 0, 0.12].map((x, i) => (
            <group key={i} position={[x, 1.62, 0]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.035, 0.04, 0.05, 8]} />
                <meshStandardMaterial color={MAT.brass} metalness={0.85} />
              </mesh>
              <mesh position={[0, 0.1, 0]} castShadow>
                <cylinderGeometry args={[0.022, 0.025, 0.16, 8]} />
                <meshStandardMaterial color="#efe6d0" roughness={0.7} />
              </mesh>
              <mesh position={[0, 0.2, 0]}>
                <sphereGeometry args={[0.03, 8, 8]} />
                <meshStandardMaterial
                  color={lit ? "#ffe6a8" : "#5a5048"}
                  emissive={lit ? MAT.hearth : "#000"}
                  emissiveIntensity={lit ? 1.8 : 0}
                />
              </mesh>
            </group>
          ))}
          {lit && (
            <pointLight position={[0, 1.85, 0.05]} intensity={2.1} distance={3.6} decay={2} color="#ff8c24" castShadow />
          )}
        </group>
      );
    case "rug":
      return (
        <group>
          {/* Ornate Persian hearth rug — deep crimson field */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} receiveShadow>
            <planeGeometry args={[w, d]} />
            <meshStandardMaterial color="#5a1018" roughness={0.88} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
            <planeGeometry args={[w * 0.88, d * 0.82]} />
            <meshStandardMaterial color="#8a1c28" roughness={0.86} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
            <planeGeometry args={[w * 0.55, d * 0.48]} />
            <meshStandardMaterial color="#c9a227" roughness={0.82} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.028, 0]}>
            <planeGeometry args={[w * 0.32, d * 0.28]} />
            <meshStandardMaterial color="#3a0c14" roughness={0.85} />
          </mesh>
        </group>
      );
    case "pressure_plate":
      return (
        <group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
            <circleGeometry args={[0.42, 28]} />
            <meshStandardMaterial
              color={MAT.brass}
              metalness={0.82}
              roughness={0.28}
              emissive="#c9a227"
              emissiveIntensity={lit ? 1.4 : 0.55}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
            <ringGeometry args={[0.28, 0.4, 28]} />
            <meshBasicMaterial color="#ffe08a" transparent opacity={lit ? 0.85 : 0.45} />
          </mesh>
          {lit && (
            <pointLight position={[0, 0.35, 0]} intensity={0.85} distance={2.4} decay={2} color="#ffc45a" />
          )}
        </group>
      );
    case "lever":
      return (
        <group>
          <mesh position={[0, 0.9, -0.1]} castShadow>
            <boxGeometry args={[0.15, 0.4, 0.1]} />
            <meshStandardMaterial color={MAT.iron} />
          </mesh>
          <mesh position={[0, 1.15, 0.05]} rotation={[0.6, 0, 0]} castShadow>
            <cylinderGeometry args={[0.035, 0.035, 0.55, 8]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.8} />
          </mesh>
        </group>
      );
    case "chart":
      return (
        <mesh position={[0, 1.2, 0]}>
          <planeGeometry args={[0.75, 0.95]} />
          <meshStandardMaterial color={MAT.cream} side={THREE.DoubleSide} />
        </mesh>
      );
    case "telescope":
    case "periscope":
      return (
        <group>
          <mesh position={[0, 0.15, 0]}>
            <cylinderGeometry args={[0.15, 0.2, 0.12, 12]} />
            <meshStandardMaterial map={finish()} color="#512c1c" />
          </mesh>
          <mesh position={[0, 0.55, 0]} rotation={[0.4, 0.2, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.09, 0.85, 12]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[0.15, 0.9, 0.25]}>
            <cylinderGeometry args={[0.1, 0.1, 0.08, 12]} />
            <meshStandardMaterial color="#223" metalness={0.5} />
          </mesh>
        </group>
      );
    case "astrolabe":
      return (
        <group>
          <mesh position={[0, 0.55, 0]} castShadow>
            <torusGeometry args={[0.35, 0.04, 10, 28]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.85} />
          </mesh>
          <mesh position={[0, 0.55, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.25, 0.03, 8, 24]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.8} />
          </mesh>
          <mesh position={[0, 0.2, 0]}>
            <cylinderGeometry args={[0.12, 0.18, 0.2, 10]} />
            <meshStandardMaterial map={finish()} color="#512c1c" />
          </mesh>
        </group>
      );
    case "cipher_wheel":
      return (
        <group>
          <mesh position={[0, 0.55, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.35, 0.35, 0.12, 28]} />
            <meshStandardMaterial map={finish()} color="#94552f" />
          </mesh>
          <mesh position={[0, 0.55, 0.08]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.25, 0.25, 0.08, 28]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.7} />
          </mesh>
        </group>
      );
    case "settee":
    case "divan":
      return (
        <group>
          <mesh position={[0, 0.32, 0]} castShadow>
            <boxGeometry args={[w, 0.22, d * 0.85]} />
            <meshStandardMaterial color={MAT.leather} roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.55, -d * 0.28]} castShadow>
            <boxGeometry args={[w * 0.95, 0.45, 0.12]} />
            <meshStandardMaterial color={MAT.leather} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[(s * w) / 2.2, 0.48, 0]} castShadow>
              <boxGeometry args={[0.1, 0.35, d * 0.7]} />
              <meshStandardMaterial color={MAT.leather} />
            </mesh>
          ))}
        </group>
      );
    case "coat_rack":
      return (
        <group>
          <mesh position={[0, 0.9, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.06, 1.8, 8]} />
            <meshStandardMaterial map={finish()} color="#512c1c" />
          </mesh>
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[0.22, 0.22, 0.06, 12]} />
            <meshStandardMaterial color={MAT.iron} />
          </mesh>
          {/* Pegs + hats firmly attached to the pole */}
          {[
            { peg: [0.14, 1.55, 0] as const, hat: [0.2, 1.62, 0] as const, color: "#111" },
            { peg: [-0.12, 1.42, 0.08] as const, hat: [-0.18, 1.49, 0.08] as const, color: "#2a1a10" },
            { peg: [0.05, 1.68, -0.12] as const, hat: [0.08, 1.75, -0.14] as const, color: "#1a1a1a" },
          ].map((h, i) => (
            <group key={i}>
              <mesh position={[...h.peg]} castShadow>
                <cylinderGeometry args={[0.02, 0.025, 0.16, 6]} />
                <meshStandardMaterial color={MAT.brass} metalness={0.8} />
              </mesh>
              <group position={[...h.hat]}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.11, 0.12, 0.14, 12]} />
                  <meshStandardMaterial color={h.color} />
                </mesh>
                <mesh position={[0, -0.08, 0]} castShadow>
                  <cylinderGeometry args={[0.18, 0.18, 0.03, 12]} />
                  <meshStandardMaterial color={h.color} />
                </mesh>
              </group>
            </group>
          ))}
        </group>
      );
    case "candelabra":
      return (
        <group>
          <mesh position={[0, 0.18, 0]} castShadow>
            <cylinderGeometry args={[0.05, 0.08, 0.22, 10]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.85} />
          </mesh>
          {[-0.08, 0, 0.08].map((x, i) => (
            <group key={i} position={[x, 0.34, 0]}>
              <mesh>
                <cylinderGeometry args={[0.018, 0.018, 0.12, 8]} />
                <meshStandardMaterial color={MAT.cream} />
              </mesh>
              <mesh position={[0, 0.08, 0]}>
                <sphereGeometry args={[0.025, 8, 8]} />
                <meshStandardMaterial
                  color={lit ? "#ffaa44" : "#6a6058"}
                  emissive={lit ? "#ff8800" : "#000"}
                  emissiveIntensity={lit ? 1.4 : 0}
                />
              </mesh>
            </group>
          ))}
          {lit && <pointLight position={[0, 0.42, 0]} intensity={.85} distance={2.45} decay={2} color="#ff9d3b" />}
        </group>
      );
    case "globe":
      return (
        <group>
          {/* Small side table */}
          <mesh position={[0, 0.42, 0]} castShadow>
            <cylinderGeometry args={[0.28, 0.3, 0.06, 12]} />
            <meshStandardMaterial map={finish()} color="#94552f" roughness={0.55} />
          </mesh>
          {[
            [-0.18, -0.18],
            [0.18, -0.18],
            [-0.18, 0.18],
            [0.18, 0.18],
          ].map(([x, z], i) => (
            <mesh key={i} position={[x, 0.2, z]} castShadow>
              <cylinderGeometry args={[0.03, 0.03, 0.4, 6]} />
              <meshStandardMaterial map={finish()} color="#512c1c" />
            </mesh>
          ))}
          {/* Brass globe */}
          <mesh position={[0, 0.68, 0]} castShadow>
            <sphereGeometry args={[0.18, 16, 16]} />
            <meshStandardMaterial color="#2a4a6a" roughness={0.45} metalness={0.2} />
          </mesh>
          <mesh position={[0, 0.68, 0]} rotation={[0, 0, 0.3]}>
            <torusGeometry args={[0.2, 0.012, 8, 24]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.85} />
          </mesh>
          <mesh position={[0, 0.48, 0]}>
            <cylinderGeometry args={[0.04, 0.08, 0.08, 8]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.8} />
          </mesh>
          {/* Books stacked beside */}
          <mesh position={[0.22, 0.5, 0.05]} castShadow>
            <boxGeometry args={[0.14, 0.04, 0.18]} />
            <meshStandardMaterial color="#6b1c1c" />
          </mesh>
          <mesh position={[0.22, 0.54, 0.05]} castShadow>
            <boxGeometry args={[0.13, 0.035, 0.17]} />
            <meshStandardMaterial color="#1c3a6b" />
          </mesh>
        </group>
      );
    case "flask":
      return (
        <group>
          <mesh position={[0, 0.18, 0]} castShadow>
            <cylinderGeometry args={[0.06, 0.08, 0.22, 12]} />
            <meshStandardMaterial
              color={MAT.glass}
              transparent
              opacity={0.5}
              emissive="#44ff88"
              emissiveIntensity={0.35}
            />
          </mesh>
          <mesh position={[0, 0.32, 0]} castShadow>
            <cylinderGeometry args={[0.03, 0.04, 0.08, 8]} />
            <meshStandardMaterial color={MAT.glass} transparent opacity={0.55} />
          </mesh>
          <pointLight position={[0, 0.22, 0]} intensity={0.25} distance={1.8} color="#66ffaa" />
        </group>
      );
    case "scrolls":
    case "clutter_books":
      return (
        <group>
          {[0, 0.08, 0.16].map((y, i) => (
            <mesh key={i} position={[0.05 * i, 0.12 + y, 0]} rotation={[0, i * 0.2, 0]} castShadow>
              <boxGeometry args={[0.35, 0.07, 0.22]} />
              <meshStandardMaterial color={["#6b1c1c", "#1c3a6b", "#2a5a2a"][i]} />
            </mesh>
          ))}
        </group>
      );
    case "inkwell":
      return (
        <group>
          <mesh position={[0, 0.12, 0]} castShadow>
            <cylinderGeometry args={[0.08, 0.1, 0.14, 10]} />
            <meshStandardMaterial color="#1a1a1a" metalness={0.4} />
          </mesh>
          <mesh position={[0.12, 0.2, 0]} rotation={[0, 0, 0.5]}>
            <cylinderGeometry args={[0.015, 0.015, 0.35, 6]} />
            <meshStandardMaterial color="#c4a060" />
          </mesh>
        </group>
      );
    case "stanchion":
      return (
        <group>
          <mesh position={[0, 0.55, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.05, 1.1, 8]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.8} />
          </mesh>
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[0.16, 0.16, 0.05, 12]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.7} />
          </mesh>
        </group>
      );
    case "vitrine":
      return (
        <group>
          <mesh position={[0, 0.7, 0]} castShadow>
            <boxGeometry args={[0.7, 1.2, 0.45]} />
            <meshStandardMaterial map={finish()} color="#512c1c" />
          </mesh>
          <mesh position={[0, 0.85, 0.2]}>
            <boxGeometry args={[0.55, 0.7, 0.04]} />
            <meshStandardMaterial color={MAT.glass} transparent opacity={0.35} />
          </mesh>
        </group>
      );
    case "workbench":
      return (
        <group>
          <mesh position={[0, 0.45, 0]} castShadow>
            <boxGeometry args={[w, 0.12, d]} />
            <meshStandardMaterial map={finish()} color="#94552f" />
          </mesh>
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([sx, sz], i) => (
            <mesh key={i} position={[(sx * w) / 2.5, 0.2, (sz * d) / 2.5]} castShadow>
              <boxGeometry args={[0.1, 0.4, 0.1]} />
              <meshStandardMaterial map={finish()} color="#512c1c" />
            </mesh>
          ))}
          <mesh position={[0.2, 0.55, 0]}>
            <boxGeometry args={[0.25, 0.08, 0.2]} />
            <meshStandardMaterial color={MAT.iron} metalness={0.6} />
          </mesh>
        </group>
      );
    case "gear_panel":
      return <group>
        <mesh position-y={.66} castShadow><boxGeometry args={[.76,1.32,.23]}/><meshStandardMaterial map={finish()} color="#734127"/></mesh>
        <mesh position={[0,.72,.117]}><boxGeometry args={[.66,1.06,.025]}/><meshStandardMaterial color="#243133"/></mesh>
        {[.12,1.29].map(y=><mesh key={y} position-y={y}><boxGeometry args={[.81,.052,.3]}/><meshStandardMaterial color="#cf964c" metalness={.46}/></mesh>)}
        <group position={[-.078,.48,.14]}><Wheel teeth={20} speed={.12}/></group>
        <group position={[.106,.78,.14]}><Wheel teeth={12} speed={-.2}/></group>
        <group position={[-.094,1.014,.14]}><Wheel teeth={16} speed={.15}/></group>
      </group>;
    case "candle_bank":
      return (
        <group>
          <mesh position={[0, 1.15, -0.05]} castShadow>
            <boxGeometry args={[Math.min(w, 1.4), 0.1, 0.18]} />
            <meshStandardMaterial map={finish()} color="#512c1c" />
          </mesh>
          <mesh position={[0, 0.7, -0.08]} castShadow>
            <boxGeometry args={[0.08, 0.9, 0.08]} />
            <meshStandardMaterial map={finish()} color="#94552f" />
          </mesh>
          {[-0.4, -0.14, 0.14, 0.4].map((x, i) => (
            <group key={i} position={[x, 1.28, -0.05]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.025, 0.028, 0.16, 8]} />
                <meshStandardMaterial color={MAT.cream} />
              </mesh>
              <mesh position={[0, 0.1, 0]}>
                <sphereGeometry args={[0.03, 8, 8]} />
                <meshStandardMaterial
                  color={lit ? "#ffb040" : "#6a6058"}
                  emissive={lit ? "#ff8800" : "#000"}
                  emissiveIntensity={lit ? 1.5 : 0}
                />
              </mesh>
            </group>
          ))}
          {lit && <pointLight position={[0, 1.4, 0]} intensity={1.3} distance={2.85} decay={2} color="#ff9d3b" />}
        </group>
      );
    case "compass_dial":
      return (
        <group>
          <mesh position={[0, 0.9, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.35, 0.35, 0.08, 28]} />
            <meshStandardMaterial map={finish()} color="#94552f" />
          </mesh>
          <mesh position={[0, 0.9, 0.05]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.28, 0.28, 0.04, 28]} />
            <meshStandardMaterial color={MAT.cream} />
          </mesh>
          <mesh position={[0, 0.95, 0.08]}>
            <boxGeometry args={[0.04, 0.22, 0.02]} />
            <meshStandardMaterial color="#a22" />
          </mesh>
        </group>
      );
    case "pedestal":
      return (
        <group>
          <mesh position={[0, 0.08, 0]} castShadow>
            <cylinderGeometry args={[0.28, 0.32, 0.16, 16]} />
            <meshStandardMaterial color="#d8d0c4" roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.55, 0]} castShadow>
            <cylinderGeometry args={[0.12, 0.16, 0.8, 12]} />
            <meshStandardMaterial color="#cfc6b8" roughness={0.4} />
          </mesh>
          <mesh position={[0, 1.0, 0]} castShadow>
            <cylinderGeometry args={[0.26, 0.24, 0.1, 16]} />
            <meshStandardMaterial color="#ebe4d6" metalness={0.15} roughness={0.35} />
          </mesh>
          <mesh position={[0, 1.08, 0]}>
            <boxGeometry args={[0.18, 0.04, 0.18]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.7} roughness={0.3} />
          </mesh>
        </group>
      );
    case "parcel":
      return (
        <group>
          <mesh position={[0, 0.22, 0]} castShadow>
            <boxGeometry args={[0.38, 0.28, 0.3]} />
            <meshStandardMaterial map={finish()} color="#aa7849" roughness={0.75} />
          </mesh>
          <mesh position={[0, 0.37, 0]}>
            <boxGeometry args={[0.4, 0.04, 0.08]} />
            <meshStandardMaterial color="#c9a227" metalness={0.4} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.22, 0]}>
            <boxGeometry args={[0.08, 0.3, 0.32]} />
            <meshStandardMaterial color="#c9a227" metalness={0.4} roughness={0.4} />
          </mesh>
          <mesh position={[0.12, 0.4, 0.08]}>
            <sphereGeometry args={[0.04, 8, 8]} />
            <meshStandardMaterial color="#5c1219" />
          </mesh>
        </group>
      );
    case "coal_bucket":
      return (
        <group>
          <mesh position={[0, 0.22, 0]} castShadow>
            <cylinderGeometry args={[0.18, 0.14, 0.36, 12]} />
            <meshStandardMaterial color={MAT.iron} metalness={0.65} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.42, 0]}>
            <torusGeometry args={[0.16, 0.02, 6, 16]} />
            <meshStandardMaterial color={MAT.iron} metalness={0.7} />
          </mesh>
          <mesh position={[0, 0.5, 0]}>
            <torusGeometry args={[0.1, 0.015, 6, 12, Math.PI]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.8} />
          </mesh>
          {[0, 1, 2, 3].map((i) => (
            <mesh
              key={i}
              position={[Math.sin(i) * 0.06, 0.34, Math.cos(i * 1.7) * 0.06]}
              rotation={[0.4, i, 0.2]}
              castShadow
            >
              <boxGeometry args={[0.06, 0.05, 0.08]} />
              <meshStandardMaterial color="#1a120c" roughness={0.95} />
            </mesh>
          ))}
        </group>
      );
    case "bust": return <Ancestor/>;
    case "world_pickup":
      return (
        <group>
          <mesh position={[0, 0.08, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.18, 0.1, 12]} />
            <meshStandardMaterial color="#5a3218" roughness={0.65} />
          </mesh>
          <mesh position={[0.02, 0.22, 0]} rotation={[0.2, 0.4, 0.9]} castShadow>
            <boxGeometry args={[0.28, 0.05, 0.08]} />
            <meshStandardMaterial color="#e0b84a" metalness={0.75} roughness={0.35} />
          </mesh>
          <mesh position={[-0.06, 0.26, 0.02]} rotation={[0.2, 0.4, 0.9]}>
            <torusGeometry args={[0.06, 0.018, 8, 14]} />
            <meshStandardMaterial color="#e0b84a" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      );
    default:
      return (
        <mesh position={[0, 0.35, 0]} castShadow>
          <boxGeometry args={[0.5, 0.7, 0.5]} />
          <meshStandardMaterial map={finish()} color="#94552f" />
        </mesh>
      );
  }
}

function GrandfatherClock() {
  const pend = useRef<THREE.Mesh>(null);
  const hand = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (pend.current) pend.current.rotation.z = Math.sin(t * 2.2) * 0.35;
    if (hand.current) hand.current.rotation.z = -t * 0.15;
  });
  return (
    <group>
      <mesh position={[0, 1.05, 0]} castShadow>
        <boxGeometry args={[0.5, 2.1, 0.38]} />
        <meshStandardMaterial map={finish()} color="#512c1c" roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.65, 0.2]}>
        <circleGeometry args={[0.18, 28]} />
        <meshStandardMaterial color={MAT.cream} />
      </mesh>
      <mesh ref={hand} position={[0, 1.65, 0.22]}>
        <boxGeometry args={[0.02, 0.14, 0.01]} />
        <meshStandardMaterial color="#222" />
      </mesh>
      <group position={[0, 0.9, 0.05]}>
        <mesh ref={pend} position={[0, -0.25, 0]}>
          <boxGeometry args={[0.04, 0.55, 0.02]} />
          <meshStandardMaterial color={MAT.brass} metalness={0.8} />
        </mesh>
      </group>
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[0.6, 0.2, 0.45]} />
        <meshStandardMaterial map={finish()} color="#94552f" />
      </mesh>
      <mesh position={[0, 2.15, 0]}>
        <boxGeometry args={[0.55, 0.12, 0.42]} />
        <meshStandardMaterial color={MAT.brass} metalness={0.5} />
      </mesh>
    </group>
  );
}

function RoaringFireplace({ w }: { w: number }) {
  const flame = useRef<THREE.Mesh>(null);
  const flame2 = useRef<THREE.Mesh>(null);
  const firelight = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (flame.current) flame.current.scale.set(1, 0.85 + Math.sin(t * 11) * 0.22, 1);
    if (firelight.current) firelight.current.intensity = 3.8 + .33*Math.sin(t*11) + .19*Math.sin(t*14+1);
    if (flame2.current) flame2.current.scale.set(1, 0.9 + Math.sin(t * 14 + 1) * 0.18, 1);
  });
  const bw = Math.max(w, 1.6);
  return (
    <group>
      {/* Dark oak / brick surround */}
      <mesh position={[0, 0.9, -0.05]} castShadow>
        <boxGeometry args={[bw, 1.8, 0.52]} />
        <meshStandardMaterial color={MAT.brick} roughness={0.88} />
      </mesh>
      <mesh position={[0, 0.9, 0.08]} castShadow>
        <boxGeometry args={[bw * 1.02, 1.85, 0.12]} />
        <meshStandardMaterial map={finish()} color="#512c1c" roughness={0.55} />
      </mesh>
      {/* Carved oak mantel */}
      <mesh position={[0, 1.78, 0.08]} castShadow>
        <boxGeometry args={[bw * 1.18, 0.16, 0.58]} />
        <meshStandardMaterial map={finish()} color="#512c1c" roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.6, 0.12]} castShadow>
        <boxGeometry args={[bw * 1.08, 0.22, 0.22]} />
        <meshStandardMaterial map={finish()} color="#94552f" roughness={0.48} />
      </mesh>
      {/* Mantel clock + brass candlesticks */}
      <mesh position={[0, 1.95, 0.15]} castShadow>
        <boxGeometry args={[0.18, 0.22, 0.12]} />
        <meshStandardMaterial map={finish()} color="#512c1c" />
      </mesh>
      <mesh position={[0, 2.1, 0.15]}>
        <sphereGeometry args={[0.06, 10, 10]} />
        <meshStandardMaterial color={MAT.cream} />
      </mesh>
      {[-0.45, 0.45].map((x) => (
        <group key={x} position={[x, 1.9, 0.18]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.04, 0.05, 0.08, 8]} />
            <meshStandardMaterial color={MAT.brass} metalness={0.85} />
          </mesh>
          <mesh position={[0, 0.12, 0]}>
            <cylinderGeometry args={[0.02, 0.022, 0.18, 6]} />
            <meshStandardMaterial color="#efe6d0" />
          </mesh>
          <mesh position={[0, 0.24, 0]}>
            <sphereGeometry args={[0.025, 6, 6]} />
            <meshStandardMaterial color="#ffe6a8" emissive={MAT.hearth} emissiveIntensity={1.2} />
          </mesh>
        </group>
      ))}
      {/* Gilded oil painting above mantel */}
      <mesh position={[0, 2.45, 0.05]} castShadow>
        <boxGeometry args={[0.9, 0.7, 0.06]} />
        <meshStandardMaterial color={MAT.brass} metalness={0.65} roughness={0.35} />
      </mesh>
      <mesh position={[0, 2.45, 0.09]}>
        <planeGeometry args={[0.72, 0.52]} />
        <meshStandardMaterial color="#1a2030" />
      </mesh>
      {/* Hearth opening + iron grate */}
      <mesh position={[0, 0.45, 0.14]}>
        <boxGeometry args={[bw * 0.55, 0.75, 0.35]} />
        <meshStandardMaterial color="#080402" />
      </mesh>
      {[-0.18, -0.06, 0.06, 0.18].map((x) => (
        <mesh key={x} position={[x, 0.35, 0.28]}>
          <boxGeometry args={[0.03, 0.5, 0.03]} />
          <meshStandardMaterial color={MAT.iron} metalness={0.7} />
        </mesh>
      ))}
      {[-0.22, 0.22].map((x) => (
        <mesh key={x} position={[x, 0.18, 0.2]} castShadow>
          <boxGeometry args={[0.06, 0.2, 0.28]} />
          <meshStandardMaterial color={MAT.iron} metalness={0.6} />
        </mesh>
      ))}
      <mesh ref={flame} position={[0, 0.45, 0.24]}>
        <coneGeometry args={[0.18, 0.48, 8]} />
        <meshStandardMaterial color={MAT.hearth} emissive="#ff4500" emissiveIntensity={2.4} toneMapped={false} />
      </mesh>
      <mesh ref={flame2} position={[0.08, 0.52, 0.26]}>
        <coneGeometry args={[0.1, 0.32, 6]} />
        <meshStandardMaterial color="#ffcc44" emissive="#ffaa00" emissiveIntensity={1.8} toneMapped={false} />
      </mesh>
      <pointLight ref={firelight} position={[0, .65, .52]} intensity={3.8} distance={5} decay={2} color="#ff873d" castShadow />
      <mesh position={[0, 0.04, 0.3]} receiveShadow>
        <boxGeometry args={[bw * 0.72, 0.08, 0.42]} />
        <meshStandardMaterial color="#3a3430" roughness={0.9} />
      </mesh>
    </group>
  );
}

// Shared relief maps, generated once on first use.
const finishes = new Map<string,THREE.CanvasTexture>();
function finish(kind="walnut"){
  const cached=finishes.get(kind);
  if(cached)return cached;
  const c=document.createElement("canvas");c.width=c.height=256;
  const ctx=c.getContext("2d")!, img=ctx.createImageData(256,256);
  let seed=76;
  const sin=Math.sin;
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const u=x*Math.PI/128,v=y*Math.PI/128;
    const n=(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const g=v*8+sin(u+sin(v*2))+.4*sin(u*3+v*2);
    const seam=(a:number)=>Math.pow(Math.abs(Math.cos(a)),32);
    const b=kind==="stone"?229-56*seam(u+2*v+sin(v*3)+.2*sin(7*u+5*v)+n*.12):
      kind==="velvet"?218-75*(seam(2*u+3*v)+seam(2*u-3*v))+22*sin(2*u+3*v)*sin(2*u-3*v):
      203+22*sin(g)+13*sin(g*5)-44*seam(g*2);
    const i=(y*256+x)*4;
    img.data[i]=img.data[i+1]=img.data[i+2]=b+24*n;img.data[i+3]=255;
  }
  ctx.putImageData(img,0,0);
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
  finishes.set(kind,map);return map;
}

function Wheel({teeth,speed}:{teeth:number,speed:number}){
  const ref=useRef<THREE.Mesh>(null);
  useFrame(({clock})=>{if(ref.current)ref.current.rotation.z=clock.elapsedTime*speed});
  const shape=useMemo(()=>{
    const s=new THREE.Shape();
    const r=teeth*.011;
    for(let i=0;i<teeth*4;i++){
      const a=i*Math.PI/(2*teeth),d=r+(i%4<2 ? .014 : -.014);
      const x=Math.cos(a)*d,y=Math.sin(a)*d;
      if(i)s.lineTo(x,y);else s.moveTo(x,y);
    }
    s.closePath();
    for(let i=0;i<6;i++){
      const hole=new THREE.Path(),a=i*Math.PI/3;
      hole.absarc(.54*r*Math.cos(a),.54*r*Math.sin(a),.195*r,0,Math.PI*2,true);
      s.holes.push(hole);
    }
    return s;
  },[teeth]);
  return <group>
    <mesh ref={ref}><extrudeGeometry args={[shape,{depth:.032,bevelEnabled:false,curveSegments:5}]}/>
      <meshStandardMaterial color={speed>0?"#e7ac54":"#ba6b3d"} metalness={.42} roughness={.35}/></mesh>
    <mesh position-z={.04}><sphereGeometry args={[.031,10,8]}/><meshStandardMaterial color="#efd18d" metalness={.4}/></mesh>
  </group>
}

function Ancestor(){
  const stone=<meshStandardMaterial map={finish("stone")} color="#f1e6d5" roughness={.46}/>;
  return <group>
    <mesh position-y={.27}><cylinderGeometry args={[.18,.235,.54,8]}/><meshStandardMaterial map={finish()} color="#6a3921"/></mesh>
    {[.045,.52].map(y=><mesh key={y} position-y={y}><cylinderGeometry args={[.25,.26,.085,8]}/>{stone}</mesh>)}
    <mesh position-y={.63}><cylinderGeometry args={[.18,.12,.16,20]}/>{stone}</mesh>
    <mesh position-y={.79} scale={[.32,.15,.17]}><sphereGeometry/>{stone}</mesh>
    <mesh position-y={.94}><cylinderGeometry args={[.086,.13,.26,16]}/>{stone}</mesh>
    <group position-y={1.12} rotation-y={-.29}>
      {[[0,0,0,.133,.175,.14],[0,-.076,.055,.106,.108,.105],[0,.075,-.035,.15,.13,.15],
        [0,-.026,.151,.027,.054,.035],[0,-.096,.154,.043,.009,.01]].map(([x,y,z,a,b,c],i)=>
        <mesh key={i} position={[x,y,z]} scale={[a,b,c]}><sphereGeometry args={[1,16,12]}/>{stone}</mesh>)}
      {[-1,1].map(k=><group key={k}>
        <mesh position={[k*.054,.019,.128]} scale={[.048,.016,.022]} rotation-z={k*.15}><sphereGeometry args={[1,12,8]}/>{stone}</mesh>
        <mesh position={[k*.053,-.006,.129]} scale={[.027,.01,.012]}><sphereGeometry args={[1,10,6]}/><meshStandardMaterial color="#998e81"/></mesh>
        <mesh position={[k*.13,-.02,0]} scale={[.026,.048,.027]}><sphereGeometry args={[1,10,8]}/>{stone}</mesh>
      </group>)}
    </group>
  </group>
}
