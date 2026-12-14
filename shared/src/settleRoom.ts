import { buildBlockedGrid, facingToward } from "./pathfinding";
import { footprintTiles } from "./occupancy";
import type { RoomLayout, Vec2, PropDef } from "./types";

const directions = [[0,1],[1,0],[0,-1],[-1,0]];
const flat = new Set(["pressure_plate","rug","path","grass","sconce"]);
const movable = new Set(["desk","bookshelf","settee","divan","cabinet","portrait","lamp","chest","parcel","alembic","chair"]);
type Layout = Pick<RoomLayout,"width"|"depth"|"walkMask"|"props"|"spawn">;

/** Choose a clear start inside the accessible chamber, after all generation passes. */
export function settleRoom(l:Layout):Vec2 {
  const {width:w,depth:d,props,spawn,walkMask}=l;
  const index=(x:number,z:number)=>z*w+x;
  const floor=(x:number,z:number)=>x>=0 && z>=0 && x<w && z<d && (!walkMask || walkMask[z]?.[x]);
  const cells=(p:PropDef)=>footprintTiles(p.x,p.z,p.footprint).map(t=>index(t.x,t.z));
  const door=props.find(p=>p.kind==="interior_door" && p.blocked!==false);
  const starts:Vec2[]=[];
  for(let z=0;z<d;z++) for(let x=0;x<w;x++) if(floor(x,z)) starts.push({x,z});
  const grid=buildBlockedGrid(w,d,props,{walkMask});
  const used=new Set<number>();
  for(const p of props) if(!flat.has(p.kind)) for(const k of cells(p)) used.add(k);
  const clear=(x:number,z:number)=>floor(x,z)&&!used.has(index(x,z))&&!grid.blocked[index(x,z)];
  const free=(x:number,z:number)=>floor(x,z)&&!grid.blocked[index(x,z)];
  const count=(t:Vec2,ok:typeof clear)=>directions.filter(([a,b])=>ok(t.x+a,t.z+b)).length;
  // Prefer connected areas over isolated pockets, and never spawn beyond a locked arch.
  const area=new Map<number,number>();
  for(const tile of starts){
    if(!free(tile.x,tile.z)||area.has(index(tile.x,tile.z)))continue;
    const queue=[tile];area.set(index(tile.x,tile.z),0);
    for(const t of queue) for(const [dx,dz] of directions){
      const x=t.x+dx,z=t.z+dz,k=index(x,z);
      if(free(x,z)&&!area.has(k)){area.set(k,0);queue.push({x,z});}
    }
    for(const t of queue) area.set(index(t.x,t.z),queue.length);
  }
  let best=-Infinity, chosen=spawn;
  for(const t of starts){
    if(!free(t.x,t.z)||!count(t,free)) continue;
    const buffer=[...directions,[1,1],[1,-1],[-1,1],[-1,-1]]
      .filter(([a,b])=>clear(t.x+a,t.z+b)).length;
    const score=buffer*3+(door && t.x>=door.x ? -100000 : 0) +
      (clear(t.x,t.z)?10000:0)+(count(t,clear)>0?2000:0)+
      (area.get(index(t.x,t.z))??0)*5+count(t,clear)*6-
      Math.hypot(t.x-spawn.x,t.z-spawn.z)*3;
    if(score>best){best=score;chosen=t;}
  }
  return chosen;
}

/** Rehouse ambient furniture on wall runs with clear fronts. Retain the original
 * connected walk space around each newly solid footprint, even with doors locked. */
export function dressWalls(l:Layout) {
  const {width:w,depth:d,walkMask,props}=l;
  const key=(x:number,z:number)=>z*w+x;
  const floor=(x:number,z:number)=>x>=0&&z>=0&&x<w&&z<d&&(!walkMask||walkMask[z]?.[x]);
  const pending=props.filter(p=>p.id.startsWith("amb_") && !p.interactive && !p.puzzleId &&
    !p.pickupItemId && movable.has(p.kind) && (p.clutter || p.blocked===false));
  const fixed=props.filter(p=>!pending.includes(p));
  const grid=buildBlockedGrid(w,d,fixed,{walkMask});
  const occupied=new Set<number>();
  for(const p of fixed)for(const t of footprintTiles(p.x,p.z,p.footprint)) occupied.add(key(t.x,t.z));
  const open=(x:number,z:number)=>floor(x,z)&&!grid.blocked[key(x,z)];
  const clear=(x:number,z:number)=>open(x,z)&&!occupied.has(key(x,z));
  const reserve=(x:number,z:number)=>{if(floor(x,z))occupied.add(key(x,z));};
  for(const t of [l.spawn,...fixed.filter(p=>p.interactive||p.pushable)]) {
    const fp="footprint" in t ? (t as PropDef).footprint : {w:1,d:1};
    for(const tile of footprintTiles(t.x,t.z,fp))
      for(const [a,b] of directions)reserve(tile.x+a,tile.z+b);
    reserve(t.x,t.z);
  }
  for(const p of pending){
    const span=Math.max(p.footprint.w,p.footprint.d);
    const thick=Math.min(p.footprint.w,p.footprint.d);
    let best:PropDef|undefined,cost=Infinity;
    for(const [dx,dz] of directions) for(let z=0;z<d;z++) for(let x=0;x<w;x++){
      if(floor(x-dx,z-dz)||!clear(x,z)) continue;
      let ok=true;
      // A continuous, clear strip along the front provides a bypass.
      for(let i=-1;i<=span && ok;i++){
        const u=x+i*Math.abs(dz),v=z+i*Math.abs(dx);
        if(i>=0&&i<span&&floor(u-dx,v-dz)){ok=false;break;}
        for(let j=0;j<=thick;j++){
          const a=u+dx*j,b=v+dz*j;
          if(i<0||i===span){if(floor(a,b)&&!open(a,b))ok=false;}
          else if(!clear(a,b))ok=false;
        }
      }
      const dist=Math.abs(x-p.x)+Math.abs(z-p.z);
      if(!ok||dist>=cost)continue;
      cost=dist;
      best={...p,x:x+Math.min(0,dx)*(thick-1),z:z+Math.min(0,dz)*(thick-1),
        footprint:{w:dx?thick:span,d:dz?thick:span},rotY:facingToward({x:0,z:0},{x:dx,z:dz}),
        clutter:false,blocked:true};
    }
    if(!best){props.splice(props.indexOf(p),1);continue;}
    Object.assign(p,best);
    const [a,b]=directions[p.rotY];
    for(const t of footprintTiles(p.x,p.z,p.footprint)){
      grid.blocked[key(t.x,t.z)]=true;
      reserve(t.x,t.z);reserve(t.x+a,t.z+b);
    }
  }
}

const shoveIgnore = new Set(["pressure_plate", "rug", "path", "grass", "sconce"]);

/** True when a tile is solid for crate shoving (mirrors roomLogic.tileBlocked). */
function solidTile(
  l: Layout,
  x: number,
  z: number,
  ignoreId?: string
): boolean {
  const { width: w, depth: d, walkMask, props } = l;
  if (x < 0 || z < 0 || x >= w || z >= d) return true;
  if (walkMask && !walkMask[z]?.[x]) return true;
  for (const p of props) {
    if (p.id === ignoreId || p.taken) continue;
    if (p.blocked === false || p.clutter) continue;
    if (shoveIgnore.has(p.kind)) continue;
    for (const t of footprintTiles(p.x, p.z, p.footprint)) {
      if (t.x === x && t.z === z) return true;
    }
  }
  return false;
}

function floorTile(l: Layout, x: number, z: number): boolean {
  const { width: w, depth: d, walkMask } = l;
  return x >= 0 && z >= 0 && x < w && z < d && (!walkMask || !!walkMask[z]?.[x]);
}

/** Cardinal neighbors are all walkable floor — never flush against a wall. */
function awayFromWalls(l: Layout, x: number, z: number): boolean {
  return directions.every(([dx, dz]) => floorTile(l, x + dx, z + dz));
}

/** How many cardinal directions the crate can shove into. */
function freeShoveDirs(l: Layout, x: number, z: number, ignoreId: string): number {
  return directions.filter(([dx, dz]) => !solidTile(l, x + dx, z + dz, ignoreId)).length;
}

/**
 * Relocate pushables so they never sit against walls or other solids, and always
 * have at least one free shove direction (prefer a full open ring).
 */
export function settlePushables(l: Layout): void {
  const { width: w, depth: d, props, spawn } = l;
  const pushables = props.filter((p) => p.pushable);
  if (!pushables.length) return;

  const plateTiles = new Set(
    props
      .filter((p) => p.kind === "pressure_plate" || p.id.includes("push_crate_plate"))
      .map((p) => `${p.x},${p.z}`)
  );

  for (const crate of pushables) {
    const id = crate.id;
    const good =
      awayFromWalls(l, crate.x, crate.z) &&
      freeShoveDirs(l, crate.x, crate.z, id) === 4 &&
      !solidTile(l, crate.x, crate.z, id);
    if (good) continue;

    let best: Vec2 | undefined;
    let bestScore = -Infinity;
    for (let z = 0; z < d; z++) {
      for (let x = 0; x < w; x++) {
        if (!floorTile(l, x, z)) continue;
        if (solidTile(l, x, z, id)) continue;
        if (x === spawn.x && z === spawn.z) continue;
        if (!awayFromWalls(l, x, z)) continue;
        const free = freeShoveDirs(l, x, z, id);
        if (free < 1) continue;
        const onPlate = plateTiles.has(`${x},${z}`);
        const score =
          free * 100 +
          (free === 4 ? 500 : 0) +
          (onPlate ? -1000 : 0) -
          Math.hypot(x - crate.x, z - crate.z) * 2;
        if (score > bestScore) {
          bestScore = score;
          best = { x, z };
        }
      }
    }

    // Fallback: max free shove dirs even if one side is a wall (still movable).
    if (!best) {
      for (let z = 0; z < d; z++) {
        for (let x = 0; x < w; x++) {
          if (!floorTile(l, x, z) || solidTile(l, x, z, id)) continue;
          if (x === spawn.x && z === spawn.z) continue;
          const free = freeShoveDirs(l, x, z, id);
          if (free < 1) continue;
          const onPlate = plateTiles.has(`${x},${z}`);
          const score = free * 100 + (onPlate ? -1000 : 0) - Math.hypot(x - crate.x, z - crate.z);
          if (score > bestScore) {
            bestScore = score;
            best = { x, z };
          }
        }
      }
    }

    if (best) {
      crate.x = best.x;
      crate.z = best.z;
    }
  }
}
