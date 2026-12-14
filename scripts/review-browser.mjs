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
  await page.waitForSelector(".cta-primary",{timeout:45000});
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
  const moved=await snapshot();
  await page.keyboard.press("v");
  await page.waitForFunction(()=>window.view.camera?.isOrthographicCamera);
  assert.equal(await snapshot(),moved);
  await page.evaluate(()=>game.getState().startSolo("misty_forest",17));
  await ready();
  await capture("forest");
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
