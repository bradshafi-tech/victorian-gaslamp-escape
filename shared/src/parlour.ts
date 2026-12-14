import { adjacentStandTile, buildBlockedGrid, findPath, facingToward } from "./pathfinding";
import { footprintTiles } from "./occupancy";
import type { PropDef, PuzzleState, RoomLayout } from "./types";

type Plan = Pick<RoomLayout, "props" | "width" | "depth" | "walkMask" | "spawn" | "seed">;

export function furnishParlour(l: Plan): PuzzleState | undefined {
  const { props, width, depth, spawn, walkMask } = l;
  const grid = buildBlockedGrid(width,depth,props,{walkMask});
  const available = (x: number,z: number) => x>=0 && z>=0 && x<width && z<depth &&
    !grid.blocked[z*width+x];
  const occupied = new Set(props.flatMap(p => footprintTiles(p.x,p.z,p.footprint))
    .map(t => t.z*width+t.x));
  occupied.add(spawn.z*width+spawn.x);

  // Leave a full walking ring. No chair can consume an approach tile or split a passage.
  // Crate routes need additional clearance, so leave those rooms alone.
  if (!props.some(p => p.pushable || p.puzzleId === "push_crate")) {
    const spots: {x:number;z:number;dx:number;dz:number;score:number}[] = [];
    for (let x=1;x<width-1;x++) for (let z=1;z<depth-1;z++) {
      for (const dx of [0,1]) {
        const dz=1-dx;
        let free=true;
        for (let i=-1-dx;i<=1+dx && free;i++) for (let j=-1-dz;j<=1+dz;j++) {
          if (!available(x+i,z+j) || occupied.has((z+j)*width+x+i)) { free=false; break; }
        }
        if (free) spots.push({x,z,dx,dz,score:Math.hypot(x+.5-width/2,z+.5-depth/2)});
      }
    }
    const best = spots.sort((a,b) => a.score-b.score).find(t=>findPath(grid,spawn,t).length);
    if (best) {
      const {x,z,dx,dz}=best;
      props.push({id:"tea_table",kind:"desk",label:"Rosewood tea table",x,z,rotY:dx?1:0,
        footprint:{w:1,d:1},blocked:true});
      for (const side of [-1,1]) {
        const seat={x:x+side*dx,z:z+side*dz};
        props.push({id:"tea_chair_"+side,kind:"chair",label:"Velvet dining chair",...seat,
          rotY:facingToward(seat,best),footprint:{w:1,d:1},blocked:true});
      }
    }
  }

  const finalGrid=buildBlockedGrid(width,depth,props,{walkMask});
  for (const p of props) {
    if (p.kind==="chair" && !p.id.startsWith("tea_")) {
      const fire=props.find(f=>f.kind==="fireplace");
      if (fire) p.rotY=facingToward(p,{x:fire.x+(fire.footprint.w-1)/2,z:fire.z+(fire.footprint.d-1)/2});
    }
    if (p.interactive || p.puzzleId || (p.clutter && p.kind!=="chest") || p.footprint.w!==1 || p.footprint.d!==1 ||
        !["cabinet","bookshelf","desk","chest","settee","divan","lamp"].includes(p.kind)) continue;
    for (const [dx,dz] of [[0,1],[1,0],[0,-1],[-1,0]]) {
      const x=p.x-dx,z=p.z-dz;
      if ((x<0||z<0||x>=width||z>=depth|| (walkMask && !walkMask[z]?.[x])) &&
          available(p.x+dx,p.z+dz)) {
        p.rotY=facingToward(p,{x:p.x+dx,z:p.z+dz});
        break;
      }
    }
  }

  // Reuse a spare chest without replacing a clue, moving a blocker or consuming puzzle RNG.
  const chest=props.find(p=>{
    if (p.kind!=="chest" || p.puzzleId || p.interactive || p.pickupItemId || p.pushable) return false;
    const stand=adjacentStandTile(finalGrid,p,spawn);
    return !!stand && !!findPath(finalGrid,spawn,stand).length;
  });
  if (!chest) {
    const cabinet=props.find(p=>{
      if(p.kind!=="cabinet" || p.interactive || p.puzzleId || p.pickupItemId ||
        p.footprint.w!==1 || p.footprint.d!==1) return false;
      const stand=adjacentStandTile(finalGrid,p,spawn);
      if(!stand || !findPath(finalGrid,spawn,stand).length) return false;
      p.rotY=facingToward(p,stand);
      return true;
    });
    if(!cabinet) return;
    cabinet.interactive=true;
    cabinet.label="The night porter’s register";
    cabinet.puzzleId="ward_register";
    const order=(l.seed&1) ? ["Nell","Ada","Silas","Kit"] : ["Ada","Kit","Nell","Silas"];
    return {id:cabinet.puzzleId,kind:"book_order",label:"The infirmary rounds · Optional",
      minPlayers:1,solved:false,solution:{order},progress:{order:[...order].reverse()},
      clueText:"The register has four false book spines. Set them in arrival order. "+
        order[2]+" came immediately after "+order[1]+". "+order[0]+" opened the gates. "+
        order[3]+" was the last to arrive."};
  }
  chest.interactive=true;
  chest.label="The lamplighter’s pay chest";
  chest.puzzleId="ward_receipts";
  const n=l.seed>>>0;
  const digits=[1+n%3,4+Math.floor(n/3)%3,7+Math.floor(n/9)%3];
  return {id:chest.puzzleId,kind:"combo_safe",label:"The missing wages · Optional",
    minPlayers:1,solved:false,solution:{digits},progress:{digits:[0,0,0]},
    clueText:"A note beneath the clasp reads ‘Set my wages in order, earliest night first.’ " +
      "Three slips remain. Friday — "+digits[2]+" shillings. Monday — "+digits[0]+
      " shillings. Wednesday — "+digits[1]+" shillings."};
}
