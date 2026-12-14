import assert from "node:assert/strict";
import {generateRoom,createRuntime,applyPuzzleInput,facingToward,buildBlockedGrid,
  hasLineOfSight,adjacentStandTile,findPath} from "../shared/src/index.ts";
let rooms=0,tables=0,chests=0,registers=0;
for(const theme of ["counting_house","apothecary","library_vault","misty_forest","saffron_bazaar","haunted_graveyard","dungeon_crypt"])
for(const difficulty of ["apprentice","investigator","mastermind"])
for(let seed=1;seed<=25;seed++) {
  const options={theme,difficulty,seed,coopMode:seed%2===0};
  const l=generateRoom(options);
  assert.deepEqual(generateRoom(options),l);
  rooms++;
  const table=l.props.find(p=>p.id==="tea_table");
  const seats=l.props.filter(p=>p.id.startsWith("tea_chair_"));
  assert.equal(seats.length,table?2:0);
  const grid=buildBlockedGrid(l.width,l.depth,l.props,{walkMask:l.walkMask});
  const {x,z}=l.spawn;
  assert(hasLineOfSight(grid,l.spawn,l.spawn),JSON.stringify(options));
  const empty=(x,z)=>!l.props.some(p=>!["pressure_plate","rug","path","grass","sconce"].includes(p.kind) &&
    x>=p.x && x<p.x+p.footprint.w && z>=p.z && z<p.z+p.footprint.d);
  assert(empty(x,z),JSON.stringify(options));
  assert([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>empty(x+dx,z+dz) &&
    hasLineOfSight(grid,l.spawn,{x:x+dx,z:z+dz})),JSON.stringify(options));
  if(table){
    tables++;
    assert.notEqual(theme,"misty_forest");
    for(const seat of seats){
      assert.equal(seat.rotY,facingToward(seat,table));
      assert.equal(Math.hypot(seat.x-table.x,seat.z-table.z),1);
      assert(!hasLineOfSight(grid,l.spawn,seat));
    }
  }
  if(l.props.some(p=>p.puzzleId==="ward_register")){
    registers++;
    const s=createRuntime(l),p=s.puzzles.ward_register;
    assert(!applyPuzzleInput(s,p.id,{order:p.progress.order}).ok);
    const names=p.clueText.match(/Nell|Ada|Kit|Silas/g);
    assert(applyPuzzleInput(s,p.id,{order:[names[2],names[1],names[0],names[3]]}).ok);
    assert(p.solved);
  }
  const chest=l.props.find(p=>p.puzzleId==="ward_receipts");
  if(chest){
    chests++;
    const stand=adjacentStandTile(grid,chest,l.spawn);
    assert(stand && findPath(grid,l.spawn,stand).length);
    const s=createRuntime(l),p=s.puzzles.ward_receipts;
    assert(!applyPuzzleInput(s,p.id,{digits:[0,0,0]}).ok);
    const slips=Array.from(p.clueText.matchAll(/(\d) shillings/g),m=>Number(m[1]));
    assert(applyPuzzleInput(s,p.id,{digits:[slips[1],slips[2],slips[0]]}).ok);
    assert(p.solved);
  }
}
console.log({rooms,tables,chests,registers});
assert(tables>0 && chests>0 && registers>0);
