// Use an isolated Vite dev server and Chrome. No account or live API required.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
const page=await browser.newPage({viewport:{width:1180,height:720}});
const errors=[];
page.on("pageerror",e=>{errors.push(e.message); console.log("PAGE",e.message.slice(0,220))});
page.on("response",r=>{if(r.status()>=400 && /models|assets/.test(r.url()))console.log("ASSET",r.status(),r.url())});
fs.mkdirSync("proof",{recursive:true});
async function shot(name) {
  await page.waitForTimeout(1300);
  await page.screenshot({path:"proof/"+name+".png",timeout:30000});
  const thumbnail=await page.evaluate(async()=>{
    const c=document.createElement("canvas"); c.width=540;c.height=330;
    const img=new Image();img.src=window.capture;
    await img.decode();c.getContext("2d").drawImage(img,0,0,c.width,c.height);
    return c.toDataURL("image/jpeg",.64);
  });
  console.log("REVIEW_"+name+" "+thumbnail);
}
async function capture(name){
  const jpg=await page.screenshot({type:"jpeg",quality:82,timeout:30000});
  await page.evaluate(s=>{window.capture=s},"data:image/jpeg;base64,"+jpg.toString("base64"));
  await shot(name);
}
async function ready() {
  await page.waitForFunction(()=>window.game.getState().state && !window.game.getState().roomLoading && window.view.camera,null,{timeout:90000});
}
try{
  await page.goto("http://127.0.0.1:5174");
  await page.getByText("Continue as guest",{exact:false}).waitFor({timeout:45000});
  await capture("entry");
  await page.getByText("Continue as guest",{exact:false}).click();
  await page.waitForTimeout(1800);
  await capture("menu");
  for(const [width,height] of [[980,944],[390,844],[844,390],[1180,720]]){
    await page.setViewportSize({width,height});
    for(const label of ["Character","Difficulty","Maps","Multiplayer","Options"]){
      await page.locator(".folio button").filter({hasText:label}).first().click({timeout:5000});
      await page.waitForTimeout(230);
      assert(await page.locator(".folio button").evaluateAll(bs=>bs.every(b=>{
        const r=b.getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0&&r.left>=0&&r.right<=innerWidth
      })),label+" "+width);
      if(label==="Maps")await page.getByText("Misty Forest",{exact:true}).last().click();
      else if(label==="Difficulty")await page.locator(".folio button").filter({hasText:"Apprentice"}).click();
      else await page.locator(".folio button").filter({hasText:"Back"}).click();
    }
  }
  await page.evaluate(async()=>{
    window.game=(await import("/src/state/gameStore.ts")).useGame;
    window.view=(await import("/src/game/viewBridge.ts")).viewBridge;
    game.setState({difficulty:"apprentice"});
    game.getState().startSolo("counting_house",99);
  });
  await ready();
  await capture("isometric");
  const snapshot=()=>page.evaluate(()=>{const g=game.getState(),s=g.state;
    return JSON.stringify([s.players.local.x,s.players.local.z,s.inventory,s.layout.seed,s.puzzles])});
  const original=await snapshot();
  await page.keyboard.press("v");
  await page.waitForFunction(()=>window.view.camera?.isPerspectiveCamera);
  assert.equal(await snapshot(),original);
  await capture("first");
  await page.mouse.click(586,360);
  console.log("POINTER_LOCK",await page.evaluate(()=>!!document.pointerLockElement));
  await page.evaluate(()=>document.exitPointerLock());
  const before=await page.evaluate(()=>view.camera.rotation.y);
  await page.keyboard.down("ArrowRight");
  await page.waitForFunction(y=>view.camera.rotation.y!==y,before);
  await page.keyboard.up("ArrowRight");
  for(const key of ["w","a","d","s"]) {
    await page.keyboard.down(key);await page.waitForTimeout(750);await page.keyboard.up(key);
    await page.waitForFunction(()=>!game.getState().path.length);
    if(await snapshot()!==original) break;
  }
  assert.notEqual(await snapshot(),original,"Could not walk from spawn");
  // Drive the public movement API to approach props. Exercise the actual
  // camera ray and E on the clue chest, then the interaction API and DOM
  // for the other puzzle types. No state edits or solution bypasses.
  async function visit(id) {
    console.log("VISIT",id);
    await page.waitForFunction(()=>!game.getState().puzzleResult && !game.getState().activePuzzle);
    await page.evaluate(id=>{
      const g=game.getState(), l=g.state.layout;
      const prop=l.props.find(p=>p.puzzleId===id);
      const me=g.state.players.local;
      const spots=[];
      for(let x=prop.x-1;x<=prop.x+prop.footprint.w;x++)
      for(let z=prop.z-1;z<=prop.z+prop.footprint.d;z++){
        if(x>=prop.x && x<prop.x+prop.footprint.w && z>=prop.z && z<prop.z+prop.footprint.d) continue;
        spots.push({x,z,dist:Math.hypot(x-me.x,z-me.z)+(id==='clue_frag_chest' && (x!==prop.x||z!==prop.z-1) ? 50:0)});
      }
      for(const {x,z} of spots.sort((a,b)=>a.dist-b.dist)){
        g.clickTile(x,z);
        if(game.getState().path.length){g.tickMove(30);return}
      }
      throw Error("No approach for "+id);
    },id);
    await page.waitForTimeout(650);
    if(id==="clue_frag_chest"){
      await page.evaluate(id=>{
        const g=game.getState(), prop=g.state.layout.props.find(p=>p.puzzleId===id);
        const me=g.state.players.local;
        const dx=prop.x-me.x,dz=prop.z-me.z;
        const yaw=Math.atan2(-dx,-dz),pitch=Math.atan2(-.92,Math.hypot(dx,dz));
        const el=document.querySelector(".canvas-wrap canvas");
        el.dispatchEvent(new MouseEvent("mousedown",{button:2,bubbles:true}));
        window.dispatchEvent(new MouseEvent("mousemove",{movementX:Math.round((view.camera.rotation.y-yaw)/.002),
          movementY:Math.round((view.camera.rotation.x-pitch)/.002)}));
        window.dispatchEvent(new MouseEvent("mouseup",{button:2}));
      },id);
      await page.waitForTimeout(1400);
      await capture("target");
      await page.keyboard.press("e");
    }else{
      await page.evaluate(id=>{
        const g=game.getState(); g.clickProp(g.state.layout.props.find(p=>p.puzzleId===id));
      },id);
    }
    if(id==="switchboard"){
      for(let i=0;i<3;i++) await page.locator(".modal button[aria-pressed]").nth(i).click();
    }
    if(id==="ward_receipts"){
      const slips=await page.locator(".modal p").first().innerText();
      const values=Array.from(slips.matchAll(/(\d) shillings/g),m=>m[1]);
      for(const [i,d] of [values[1],values[2],values[0]].entries())
        await page.locator(".modal input").nth(i).fill(d);
      await page.getByText("Try Combination",{exact:true}).click();
    }
    await page.waitForFunction(id=>game.getState().state.puzzles[id]?.solved,id,{timeout:15000}).catch(async e=>{
      console.log("DETAIL", await page.evaluate(()=>[game.getState().activePuzzle,game.getState().toast,game.getState().puzzleResult,document.body.innerText.slice(-350)]));
      throw e;
    });
    if(id.startsWith("clue_")) await page.locator(".modal .actions button").first().click({timeout:10000});
    if(id==="clue_frag_chest") await capture("opened");
  }
  const moved=await snapshot();
  await page.keyboard.press("v");
  await page.waitForFunction(()=>window.view.camera?.isOrthographicCamera);
  assert.equal(await snapshot(),moved);
  await page.keyboard.press("v");
  await page.waitForFunction(()=>view.camera?.isPerspectiveCamera);
  for(const id of ["clue_frag_chest","clue_frag_portrait","clue_ledger","pickup_parcel",
    "deliver_parcel","pickup_cache","ward_receipts","switchboard","exit"]) await visit(id);
  await page.getByText("You Have Escaped",{exact:true}).waitFor();
  await capture("escape");
  await page.evaluate(async()=>{
    const {useView}=await import("/src/game/FirstPerson.tsx");
    useView.setState({first:false});
    game.getState().startSolo("misty_forest",17);
  });
  await ready();
  await capture("forest");
  await page.keyboard.press("v");
  await page.waitForFunction(()=>view.camera?.isPerspectiveCamera);
  await capture("woodland");
  for(const theme of ["library_vault","dungeon_crypt","apothecary"]){
    await page.evaluate(theme=>game.getState().startSolo(theme,31),theme);
    await ready();
    await capture(theme);
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
