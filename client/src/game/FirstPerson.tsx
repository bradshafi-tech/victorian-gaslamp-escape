import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { buildBlockedGrid, hasLineOfSight, type PropDef } from "@victorian/shared";
import { useGame } from "../state/gameStore";
import { isIgnitable } from "./lantern";

export const useView = create(persist(() => ({
  first: false, fov: 70, sensitivity: 1, invert: false,
}), { name: "escape.view.v1" }));
export const useAim = create(() => ({ prompt: "", paused: false, locked: false }));
const touchKeys = new Set<string>();
function TouchPad() {
  return <div style={{position:"fixed",left:14,bottom:"23%",display:"grid",
    gridTemplateColumns:"repeat(3, 46px)",gap:3,pointerEvents:"auto",touchAction:"none"}}>
    {["","KeyW","","KeyA","KeyS","KeyD"].map((key,i) => key ?
      <button key={key} type="button" style={{height:44,touchAction:"none",opacity:.82}}
        aria-label={["","Forward","","Left","Back","Right"][i]}
        onPointerDown={e=>{ e.currentTarget.setPointerCapture(e.pointerId); touchKeys.add(key); }}
        onLostPointerCapture={()=>touchKeys.delete(key)}
        onPointerCancel={()=>touchKeys.delete(key)}
        onPointerUp={()=>touchKeys.delete(key)}>{["","▲","","◀","▼","▶"][i]}</button> :
      <span key={i}/>)}
  </div>;
}
let heading = 0;
export function compass() {
  return (Math.round(-heading / (Math.PI / 2)) % 4 + 4) % 4;
}
export function ViewSettings() {
  const v = useView();
  return <>
    <button type="button" onClick={() => useView.setState({ first: !v.first })}>
      {v.first ? "Isometric" : "First person"} · V
    </button>
    {v.first && <details>
      <summary>View settings</summary>
      <label>FOV {v.fov}° <input type="range" min="55" max="95" value={v.fov}
        onChange={e => useView.setState({ fov: +e.target.value })} /></label>
      <label>Look speed <input type="range" min=".25" max="3" step=".05" value={v.sensitivity}
        onChange={e => useView.setState({ sensitivity: +e.target.value })} /></label>
      <label><input type="checkbox" checked={v.invert}
        onChange={e => useView.setState({ invert: e.target.checked })} /> Invert pitch</label>
    </details>}
  </>;
}

export function Sight() {
  const { prompt, locked, paused } = useAim();
  if (paused) return null;
  const touch = navigator.maxTouchPoints > 0;
  return <>{touch && <TouchPad />}<div style={{position:"absolute", top:"50%", left:"50%", pointerEvents:"none",
    color:"#ffe3a4", textShadow:"0 1px 4px black", textAlign:"center", transform:"translate(-50%,-50%)"}}>
    <span style={{fontSize:22}}>⊙</span>
    {(prompt || (!locked && !touch)) && <div style={{position:"absolute", top:48, left:"50%", transform:"translateX(-50%)",
      background:"#170e0bc9", width:"max-content", maxWidth:"60vw", padding:"4px 10px", borderRadius:5}}>
      {touch ? (prompt.replace(/^E · /,"Tap · ") || "Drag to look · tap to inspect") :
        prompt || (locked ? "WASD · Esc for cursor" : "Click to look · WASD · arrows to turn · E to inspect")}
    </div>}
  </div></>;
}

export function FirstPerson() {
  const { gl, set, size, scene } = useThree();
  const cam = useMemo(() => new THREE.PerspectiveCamera(70, 1, .036, 150), []);
  const fov = useView(s => s.fov);
  const paused = useAim(s => s.paused);
  const controls = useMemo(() => ({
    keys: new Set<string>(), pitch: -.16, next: 0, ray: new THREE.Raycaster(),
    center: new THREE.Vector2(), drag: false,
  }), []);
  const roomKey=useGame(s=>s.state?.layout.seedKey);
  useEffect(() => {
    const game = useGame.getState();
    const me = game.state?.players[game.localPlayerId];
    const layout = game.state?.layout;
    heading = me && layout ? Math.atan2(me.x+.5-layout.width/2, me.z+.5-layout.depth/2) : 0;
    if(me && layout){
      const {width,depth,walkMask,props}=layout;
      const occupied=new Set<number>();
      for(const p of props){
        if(["rug","grass","path","pressure_plate"].includes(p.kind))continue;
        for(let i=0;i<p.footprint.w;i++)for(let j=0;j<p.footprint.d;j++)
          occupied.add((p.z+j)*width+p.x+i);
      }
      const distance=(a:number)=>{
        for(let r=.25;r<7;r+=.25){
          const x=Math.floor(me.x+.5-Math.sin(a)*r),z=Math.floor(me.z+.5-Math.cos(a)*r);
          if(x<0||z<0||x>=width||z>=depth||(walkMask&&!walkMask[z]?.[x])||occupied.has(z*width+x))return r;
        }
        return 7;
      };
      const center=heading;
      let best=-Infinity;
      for(let i=-16;i<16;i++){
        const a=center+i*Math.PI/16;
        const score=distance(a)+Math.min(distance(a-.46),distance(a+.46))*1.6+
          Math.min(distance(a-.8),distance(a+.8))-.14*Math.abs(i);
        if(score>best){best=score;heading=a;}
      }
      controls.pitch=-.16;
    }
    set({ camera: cam });
  }, [cam, set, roomKey, controls]);
  useEffect(() => {
    cam.aspect = size.width / Math.max(1, size.height);
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }, [cam, size.width, size.height, fov]);

  function target(): PropDef | undefined {
    const g = useGame.getState();
    if (!g.state || g.activePuzzle || g.roomLoading || g.state.escaped || useAim.getState().paused) return;
    const ray = controls.ray;
    ray.setFromCamera(controls.center, cam);
    ray.far = 2.75;
    for (const hit of ray.intersectObjects(scene.children, true)) {
      if (!(hit.object instanceof THREE.Mesh)) continue;
      let node: THREE.Object3D | null = hit.object;
      while (node && !node.userData.propId && !node.userData.barrier) node = node.parent;
      if (!node) continue;
      if (node.userData.barrier) return;
      const p = g.state.layout.props.find(x => x.id === node!.userData.propId);
      if (!p || p.taken) continue;
      if (p.interactive || isIgnitable(p)) return p;
      // Solid décor still aimable — wrong clicks feed the jumpscare streak
      if (
        !p.clutter &&
        p.kind !== "rug" &&
        p.kind !== "pressure_plate" &&
        p.kind !== "path" &&
        p.kind !== "grass"
      ) {
        return p;
      }
    }
  }

  useEffect(() => {
    const el = gl.domElement;
    const c = controls;
    const reset = () => {
      touchKeys.clear();
      c.keys.clear();
      c.drag = false;
      if (document.pointerLockElement === el) document.exitPointerLock();
      useAim.setState({ prompt: "", locked: false });
    };
    if (paused) { reset(); return; }
    const lock = () => {
      c.keys.clear();
      useAim.setState({ locked: document.pointerLockElement === el });
    };
    const inspect = () => {
      const p = target();
      const game = useGame.getState();
      if (p && !game.path.length) game.clickProp(p);
    };
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement || useGame.getState().activePuzzle) return;
      if (e.code === "KeyE" && !e.repeat) inspect();
      if (/^(Arrow|Key[WASD]$)/.test(e.code)) {
        e.preventDefault();
        c.keys.add(e.code);
      }
    };
    const up = (e: KeyboardEvent) => { c.keys.delete(e.code); };
    const turn = (dx: number,dy: number) => {
      const { sensitivity, invert } = useView.getState();
      heading -= dx * .002 * sensitivity;
      c.pitch = THREE.MathUtils.clamp(c.pitch + dy * .002 * sensitivity * (invert ? 1 : -1), -1.48, 1.4);
    };
    const look = (e: MouseEvent) => {
      if (document.pointerLockElement === el || c.drag) turn(e.movementX,e.movementY);
    };
    let finger: { id:number; x:number; y:number; travel:number } | undefined;
    const touch = (e: TouchEvent) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      if (!t) return;
      if (e.type === "touchstart" && !finger) {
        finger = {id:t.identifier,x:t.clientX,y:t.clientY,travel:0};
      } else if (finger && finger.id === t.identifier) {
        if (e.type === "touchmove") {
          const dx=t.clientX-finger.x, dy=t.clientY-finger.y;
          finger.travel += Math.hypot(dx,dy);
          turn(dx*2,dy*2);
          finger.x=t.clientX; finger.y=t.clientY;
        } else {
          if (e.type === "touchend" && finger.travel<8) inspect();
          finger=undefined;
        }
      }
    };
    const press = (e: MouseEvent) => {
      if (e.button === 2) { c.drag = true; return; }
      if (e.button !== 0) return;
      if (document.pointerLockElement === el) return inspect();
      try { void Promise.resolve(el.requestPointerLock()).catch(fallback); } catch { fallback(); }
    };
    const fallback = () => useGame.getState().showToast("Right-drag or use arrows to look · E to inspect");
    const release = () => { c.drag = false; };
    const prevent = (e: Event) => e.preventDefault();
    const focus = (e: FocusEvent) => { if (e.target instanceof HTMLInputElement) reset(); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", reset);
    window.addEventListener("focusin", focus);
    window.addEventListener("mousemove", look);
    window.addEventListener("mouseup", release);
    document.addEventListener("pointerlockchange", lock);
    const events = ["touchstart","touchmove","touchend","touchcancel"] as const;
    for (const event of events) el.addEventListener(event,touch,{passive:false});
    el.addEventListener("mousedown", press);
    el.addEventListener("contextmenu", prevent);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", reset);
      window.removeEventListener("focusin", focus);
      window.removeEventListener("mousemove", look);
      window.removeEventListener("mouseup", release);
      document.removeEventListener("pointerlockchange", lock);
      for (const event of events) el.removeEventListener(event,touch);
      el.removeEventListener("mousedown", press);
      el.removeEventListener("contextmenu", prevent);
      reset();
    };
  }, [gl, paused, controls, scene, cam]);

  useFrame((_, dt) => {
    const g = useGame.getState();
    const me = g.state?.players[g.localPlayerId];
    if (!me || !g.state) return;
    const c = controls;
    const key = (k: string) => Number(c.keys.has(k) || touchKeys.has(k));
    cam.position.set(me.x+.5, 1.21, me.z+.5);
    heading += (key("ArrowLeft")-key("ArrowRight")) * Math.min(dt,.05)*2;
    c.pitch = THREE.MathUtils.clamp(c.pitch + (key("ArrowUp")-key("ArrowDown"))*Math.min(dt,.05)*1.6,-1.48,1.4);
    cam.rotation.set(c.pitch, heading, 0, "YXZ");
    cam.updateMatrixWorld();
    if (paused || g.activePuzzle || g.roomLoading || g.state.escaped) return;
    c.next -= dt;
    if (c.next <= 0) {
      c.next = .09;
      const p = target();
      const prompt = p ? "E · " + (p.kind === "chest" ? "Search " : "") + p.label : "";
      if (useAim.getState().prompt !== prompt) useAim.setState({ prompt });
    }
    const f = key("KeyW")-key("KeyS"), r = key("KeyD")-key("KeyA");
    if ((!f && !r) || g.path.length) return;
    const angle = Math.round((Math.atan2(r,f)-heading)*4/Math.PI)*Math.PI/4;
    const from = { x: Math.round(me.x), z: Math.round(me.z) };
    const to = { x: from.x+Math.round(Math.sin(angle)), z: from.z-Math.round(Math.cos(angle)) };
    const l = g.state.layout;
    const grid = buildBlockedGrid(l.width,l.depth,l.props,{walkMask:l.walkMask});
    if (hasLineOfSight(grid,from,to)) g.clickTile(to.x,to.z);
    else if (to.x!==from.x && to.z!==from.z) {
      // Slide along a free face when the nearest diagonal hits a corner.
      const steps=[{x:to.x,z:from.z},{x:from.x,z:to.z}];
      if(Math.abs(Math.cos(Math.atan2(r,f)-heading))>Math.abs(Math.sin(Math.atan2(r,f)-heading))) steps.reverse();
      const step=steps.find(t=>hasLineOfSight(grid,from,t));
      if(step)g.clickTile(step.x,step.z);
    }
  });
  return null;
}
