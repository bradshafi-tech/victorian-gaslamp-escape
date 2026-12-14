import { damask, panels, groundTile, masonry } from "./finishes";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Html } from "@react-three/drei";
import { yawToward, type PropDef, type RoomRuntimeState } from "@victorian/shared";
import { useGame } from "../state/gameStore";
import { IsoCameraControls } from "./IsoCamera";
import { ProceduralProp, bookSpines } from "./procedural/Furniture";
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
  const mist = theme==="misty_forest" ? "#12282c" : theme==="saffron_bazaar" ? "#24161e"
    : theme==="dungeon_crypt" ? "#0f1018" : exterior ? "#141c2c" : "#0c0d16";
  const voidColor = bright ? "#1a1410" : first ? mist : state.layout.mood?.sky ?? "#03040a";
  // Thicker exp fog — lantern / hearth pools still punch through locally.
  const density = first ? (exterior ? .24 : .16) : (exterior ? .028 : .02);
  return (
    <>
      <RoomReadyGate />
      <ViewBridgeSync />
      {first ? <FirstPerson /> : <IsoCameraControls />}
      <color attach="background" args={[voidColor]} />
      {bright ? <fog attach="fog" args={[voidColor,70,120]} />
        : <fogExp2 attach="fog" args={[mist,density]} />}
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
          {/* Darker void — lantern + hearth carry readability */}
          <ambientLight intensity={.11} color="#8ea3c4" />
          <hemisphereLight args={["#7e94bc", "#4a3842", .2]} />
          <directionalLight position={[-5,9,6]} color="#9eb0d8" intensity={.2} />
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
        !first && <SnowOutside width={state.layout.width} depth={state.layout.depth} />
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
        intensity={crypt ? .14 : bazaar ? .2 : .15}
        color={ambient}
      />
      <hemisphereLight args={["#a8c0e4", "#4a3838", crypt ? .2 : bazaar ? .26 : .22]} />
      {/* Cool moon rim only — denser fog + lower fill keep lantern pools readable. */}
      <directionalLight
        position={crypt ? [4, 14, -6] : bazaar ? [6, 18, 4] : [-8, 22, 10]}
        intensity={crypt ? .42 : bazaar ? .62 : .72}
        color={moon}
        castShadow={false}
      />
      <directionalLight
        position={[6, 8, -10]}
        intensity={bazaar ? .16 : .1}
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
    return <GroundFog width={width} depth={depth} color="#657693" density={28} height={0.38} />;
  }
  if (theme === "misty_forest") {
    return (
      <>
        <GroundFog width={width} depth={depth} color="#628887" density={26} height={0.48} />
        <DriftingMotes width={width} depth={depth} color="#c8e0b8" count={48} />
      </>
    );
  }
  if (theme === "dungeon_crypt") {
    return (
      <>
        <GroundFog width={width} depth={depth} color="#626382" density={22} height={0.3} />
        <DriftingMotes width={width} depth={depth} color="#ffb060" count={28} yMin={0.4} yMax={2.2} />
      </>
    );
  }
  if (theme === "saffron_bazaar") {
    return (
      <>
        <GroundFog width={width} depth={depth} color="#906d67" density={20} height={0.34} />
        <DriftingMotes
          width={width}
          depth={depth}
          color="#ffc060"
          count={48}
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
        baseOp: .28 + Math.random() * .16,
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

type Layout = RoomRuntimeState["layout"];
type Edge = THREE.Matrix4;

function RoomShell({layout}:{layout:Layout}) {
  const first=useView(s=>s.first);
  const corner=useGame(s=>s.cameraCorner);
  const {width:w,depth:d,theme,mood,walkMask:mask,surfaces}=layout;
  const outside=!!mood.exterior && theme!=="dungeon_crypt";
  const stone=!!mood.exterior;
  const paper=useMemo(()=>damask(mood.wallpaperColor??"#712333"),[mood.wallpaperColor]);
  const wood=useMemo(panels,[]);
  const brick=useMemo(masonry,[]);
  useEffect(()=>()=>{paper.dispose();},[paper]);
  useEffect(()=>()=>{wood.dispose();brick.dispose();},[wood,brick]);
  const books=useMemo(()=>theme==="library_vault"?bookSpines():undefined,[theme]);
  useEffect(()=>()=>books?.dispose(),[books]);
  const {walls,cut,posts,bars,lights,windows,stacks}=useMemo(()=>{
    const stacks:Edge[]=[];
    const walls:Edge[]=[],cut:Edge[]=[],posts:Edge[]=[],bars:Edge[]=[],lights:Edge[]=[],windows:Edge[]=[];
    const angle=corner*Math.PI/2+Math.PI/4;
    const floor=(x:number,z:number)=>x>=0&&x<w&&z>=0&&z<d&&(!mask||mask[z]?.[x]);
    for(let z=0;z<d;z++)for(let x=0;x<w;x++){
      if(!floor(x,z))continue;
      for(let i=0;i<4;i++){
        const a=i*Math.PI/2, dx=Math.round(Math.sin(a)), dz=Math.round(Math.cos(a));
        if(floor(x+dx,z+dz))continue;
        const m=new THREE.Matrix4().makeRotationY(a).setPosition(x+.5+dx*.5,0,z+.5+dz*.5);
        if(!first && dx*Math.sin(angle)+dz*Math.cos(angle)>0){cut.push(m);continue;}
        walls.push(m);
        const along=dx?z:x;
        if(outside){
          for(let k=0;k<6;k++) bars.push(m.clone().multiply(new THREE.Matrix4().makeTranslation(k/6-.5,0,0)));
          if(along%3===0)posts.push(m);
        }
        if(along%5===2)lights.push(m.clone().multiply(new THREE.Matrix4().makeTranslation(0,0,-.13)));
        else if(books && along%5!==0 && !layout.props.some(p=>x>=p.x&&x<p.x+p.footprint.w&&z>=p.z&&z<p.z+p.footprint.d))
          stacks.push(m.clone().multiply(new THREE.Matrix4().makeTranslation(0,0,-.09)));
        else if(!stone && along%5===0)windows.push(m.clone().multiply(new THREE.Matrix4().makeTranslation(0,0,-.052)));
      }
    }
    return {walls,cut,posts,bars,lights,windows,stacks};
  },[w,d,mask,corner,first,stone,outside,books,layout.props]);
  return <>
    <InstancedFloor layout={layout} mask={mask} surfaces={surfaces} />
    <group userData={{barrier:true}}>
      <Band edges={cut} y={.11} h={.22} depth={.12} color="#563624" />
      {first && !outside && <mesh position={[w/2,3.26,d/2]}>
        <boxGeometry args={[w,.12,d]}/><meshStandardMaterial color="#947356"/>
      </mesh>}
      {outside ? <>
        <Band edges={walls} y={.53} h={1.06} depth={.18} map={brick}/>
        <Band edges={walls} y={1.09} h={.1} depth={.24} color="#b4a186"/>
        <Band edges={bars} y={1.69} h={1.14} depth={.028} span={.028} color="#1c272b"/>
        <Band edges={bars} y={2.24} h={.07} depth={.055} span={.055} color="#b48b46"/>
        <Band edges={walls} y={2.09} h={.046} depth={.048} color="#28323a"/>
        <Band edges={walls} y={1.29} h={.046} depth={.048} color="#28323a"/>
        <Band edges={posts} y={1.16} h={2.32} depth={.28} span={.28} map={brick}/>
        <Band edges={posts} y={2.34} h={.11} depth={.35} span={.35} color="#bca681"/>
        {first && <DistantGrove w={w} d={d}/>}
      </> : <>
        <Band edges={walls} y={2} h={2.4} depth={.08} map={stone?brick:paper}/>
        <Band edges={walls} y={.41} h={.82} depth={.14} map={stone?brick:wood}/>
        <Band edges={walls} y={.84} h={.085} depth={.2} color="#673820"/>
        <Band edges={walls} y={.892} h={.021} depth={.21} color="#e3b668"/>
        <Band edges={walls} y={.064} h={.128} depth={.2} color="#422115"/>
        <Band edges={walls} y={3.11} h={.19} depth={.23} color="#724029"/>
        <Band edges={walls} y={2.995} h={.039} depth={.25} color="#d7a15a"/>
        <Band edges={walls} y={2.87} h={.036} depth={.13} color="#af824c"/>
        {books && <>
          <Band edges={stacks} y={1.7} h={2.26} depth={.14} color="#432219"/>
          <Band edges={stacks} y={1.7} h={2.1} span={.91} depth={.15} map={books}/>
          {Array.from({length:6},(_,i)=><Band key={i} edges={stacks} y={.65+i*.42} h={.047} depth={.21} color="#805034"/>)}
        </>}
        <Band edges={windows} y={1.94} h={1.75} span={.88} depth={.048} color="#41231a"/>
        <Band edges={windows} y={1.94} h={1.58} span={.74} depth={.061} color="#263755" glow="#182338"/>
        <Band edges={windows} y={1.94} h={1.61} span={.042} depth={.084} color="#3b261d"/>
        {[1.55,1.95,2.35].map(y=><Band key={y} edges={windows} y={y} h={.034} span={.79} depth={.08} color="#452b1b"/>)}
        <Band edges={windows} y={1.09} h={.068} span={.96} depth={.22} color="#865937"/>
      </>}
      <Band edges={lights} y={2.05} h={.59} depth={.18} span={.07} color="#553522"/>
      <Band edges={lights} y={2.05} h={.29} depth={.21} span={.155} color="#ffe2a6" glow="#ffbd63"/>
      {[1.88,2.22].map(y=><Band key={y} edges={lights} y={y} h={.06} depth={.25} span={.225} color="#946135"/>)}
      {lights.filter((_,i)=>i%Math.max(1,Math.ceil(lights.length/4))===0).map((m,i)=>
        <group key={i} matrix={m} matrixAutoUpdate={false}>
          <pointLight position={[0,2,-.36]} intensity={2.55} distance={3.65} color="#ffb459"/>
        </group>)}
    </group>
  </>;
}

function Band({ edges, y, h, depth, color="#ffffff", span=1.001, map, glow="#000" }: {
  edges: Edge[]; y: number; h: number; depth: number; color?: string; map?: THREE.Texture; span?:number; glow?:string;
}) {
  const ref=useRef<THREE.InstancedMesh>(null);
  useEffect(()=>{
    const mesh=ref.current;
    if(!mesh)return;
    edges.forEach((m,i)=>mesh.setMatrixAt(i,m));
    mesh.instanceMatrix.needsUpdate=true;
    mesh.computeBoundingSphere();
  },[edges]);
  if(!edges.length)return null;
  return <instancedMesh ref={ref} args={[undefined,undefined,edges.length]} position-y={y} receiveShadow>
    <boxGeometry args={[span,h,depth]}/>
    <meshStandardMaterial map={map} color={color} emissive={glow} roughness={.72}/>
  </instancedMesh>;
}

function DistantGrove({w,d}:{w:number;d:number}) {
  const ref=useRef<THREE.InstancedMesh>(null);
  useEffect(()=>{
    const mesh=ref.current!,o=new THREE.Object3D();
    for(let i=0;i<180;i++){
      const a=i*2.39996, r=1.5+((i*17)%37)*.17;
      const height=3+(i*13%19)*.32;
      o.position.set(w/2+Math.cos(a)*(w*.73+r),height/2-1,d/2+Math.sin(a)*(d*.73+r));
      o.scale.set(1.2,height,1.2);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  },[w,d]);
  return <instancedMesh ref={ref} args={[undefined,undefined,180]}>
    <coneGeometry args={[1,1,9]}/><meshStandardMaterial color="#223f3a" flatShading/>
  </instancedMesh>;
}

function InstancedFloor({layout,mask,surfaces}:{
  layout:Layout;mask:Layout["walkMask"];surfaces:Layout["surfaces"];
}) {
  const w=layout.width,d=layout.depth;
  const exterior=!!layout.mood.exterior;
  const crypt=layout.theme==="dungeon_crypt";
  const tex=useMemo(()=>{
    const scale=Math.min(128,Math.floor(2048/Math.max(w,d)));
    const canvas=document.createElement("canvas");
    canvas.width=w*scale;canvas.height=d*scale;
    const ctx=canvas.getContext("2d")!;
    const tiles=new Map<string,HTMLCanvasElement>();
    for(let z=0;z<d;z++) for(let x=0;x<w;x++){
      const surf=surfaces?.[z]?.[x];
      if(surf==="water" || (mask&&!mask[z]?.[x]))continue;
      const type=!exterior?"oak":crypt||surf==="stone"?"stone":surf==="grass"?"grass":"dirt";
      const variant=(x*17+z*7+x*z)%5;
      const key=type+variant;
      if(!tiles.has(key))tiles.set(key,groundTile(type,variant));
      ctx.drawImage(tiles.get(key)!,x*scale,z*scale,scale,scale);
    }
    // Contact shadows sit in the atlas and don't require shadow maps per lamp.
    for(const p of layout.props){
      if(p.pushable||p.clutter||p.pickupItemId||["sconce","rug","portrait","pressure_plate","interior_door"].includes(p.kind))continue;
      ctx.save();ctx.translate((p.x+p.footprint.w/2)*scale,(p.z+p.footprint.d/2)*scale);
      ctx.scale(scale*p.footprint.w*.76,scale*p.footprint.d*.67);
      const g=ctx.createRadialGradient(0,0,.08,0,0,1);
      g.addColorStop(0,"#110805cf");g.addColorStop(.6,"#11080575");g.addColorStop(1,"#11080500");
      ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
    return t;
  },[w,d,layout.seed,layout.theme,layout.difficulty,layout.testKitchen,exterior,crypt]);
  useEffect(()=>()=>tex.dispose(),[tex]);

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
        <meshStandardMaterial map={tex} alphaTest={.1} roughness={exterior ? 0.9 : 0.72} metalness={0.04} />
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
  // Flat clutter (rugs/plates) stays non-clickable; solid décor can register wrong clicks.
  const missable =
    !openedDoor &&
    !clickable &&
    !prop.clutter &&
    prop.kind !== "rug" &&
    prop.kind !== "pressure_plate" &&
    prop.kind !== "path" &&
    prop.kind !== "grass";
  const highlighted =
    ((active || (clickable && hoverId === prop.id)) && canSee) || (isCratePlate && pushing);
  return (
    <group
      userData={{ propId: openedDoor ? undefined : prop.id }}
      onClick={(e) => {
        if (openedDoor || useView.getState().first) return;
        e.stopPropagation();
        if (clickable || missable) clickProp(prop);
      }}
      onPointerOver={(e) => {
        if (useView.getState().first || (!clickable && !missable)) return;
        e.stopPropagation();
        document.body.style.cursor = clickable
          ? canSee
            ? "pointer"
            : "not-allowed"
          : "help";
        setHoverProp({
          id: prop.id,
          label: clickable
            ? canSee
              ? prop.pushable
                ? `${prop.label} — click to shove`
                : prop.label
              : "Too dark to inspect — walk closer with your lantern"
            : prop.label,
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
              <pointLight position={[0,1.08,0]} intensity={3.35*flareBoost}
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
