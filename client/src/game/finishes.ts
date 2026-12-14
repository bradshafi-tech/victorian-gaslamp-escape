import * as THREE from "three";

function randomStream(seed:number) {
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}
type Brush=CanvasRenderingContext2D;
function sheet(w:number,h:number,paint:(ctx:Brush)=>void) {
  const c=document.createElement("canvas"); c.width=w;c.height=h;
  const ctx=c.getContext("2d")!;
  paint(ctx);
  const img=ctx.getImageData(0,0,w,h),r=randomStream(983);
  for(let i=0;i<img.data.length;i+=4){
    const n=(r()-.5)*15;
    for(let j=0;j<3;j++) img.data[i+j]+=n;
  }
  ctx.putImageData(img,0,0);
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  return map;
}

export function damask(base:string) {
  return sheet(512,1024,c=>{
    const field=base==="#1a2744"?"#284763":base==="#1a4a38"?"#21534e":"#712333";
    c.fillStyle=field;c.fillRect(0,0,512,1024);
    for(let x=0;x<512;x+=8){
      c.fillStyle="rgba(255,208,143,.07)";c.fillRect(x,0,2,1024);
    }
    for(let j=0;j<=8;j++) for(let i=-1;i<=2;i++){
      c.save();c.translate(i*256+(j%2)*128,j*128);
      for(const side of [1,-1]){
        c.save();c.scale(side,1);
        c.lineWidth=3;c.strokeStyle="rgba(238,179,99,.58)";
        c.fillStyle="rgba(240,183,113,.43)";
        c.beginPath();c.moveTo(0,-122);
        c.bezierCurveTo(25,-57,86,-45,123,0);
        c.bezierCurveTo(85,51,26,52,0,122);c.stroke();
        c.beginPath();c.moveTo(0,91);c.bezierCurveTo(4,40,104,27,66,-12);
        c.bezierCurveTo(43,-31,26,3,49,9);c.stroke();
        for(const [x,y,a] of [[0,55,.33],[2,21,.74],[9,-16,.56],[36,44,1.24],[46,-32,2.06],[7,-63,-.09]]){
          c.save();c.translate(x,y);c.rotate(a);
          c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-14,-24,0,-42);
          c.quadraticCurveTo(16,-23,0,0);c.fill();c.restore();
        }
        c.restore();
      }
      c.restore();
    }
    const shade=c.createLinearGradient(0,0,0,1024);
    shade.addColorStop(0,"#140905ac");shade.addColorStop(.27,"#1b0c0500");
    shade.addColorStop(.8,"#1b0c0500");shade.addColorStop(1,"#12080590");
    c.fillStyle=shade;c.fillRect(0,0,512,1024);
  });
}

function grain(c:Brush,w:number,h:number,rand:()=>number) {
  for(let j=0;j<h*1.6;j++){
    const y=rand()*h,x=rand()*w;
    c.strokeStyle=rand()>.44?"rgba(21,6,3,.22)":"rgba(251,198,117,.12)";
    c.lineWidth=.4+rand()*1.6;
    c.beginPath();c.moveTo(x-w*.45,y);c.bezierCurveTo(x,y+4,x,y-4,x+w*.55,y+rand()*3);c.stroke();
  }
}
export function panels(){
  return sheet(512,384,c=>{
    c.fillStyle="#603921";c.fillRect(0,0,512,384);
    grain(c,512,384,randomStream(99));
    for(let x=0;x<512;x+=256){
      for(const [i,col] of ["#21120d","#c08749","#694329","#281408","#a97542","#422617"].entries()){
        const a=i*5+17;
        c.strokeStyle=col;c.lineWidth=5;c.strokeRect(x+a,a,256-2*a,384-2*a);
      }
      c.fillStyle="#1a090750";c.fillRect(x+45,45,166,294);
    }
  });
}

export function masonry(){
  return sheet(512,512,c=>{
    const rand=randomStream(81);
    c.fillStyle="#382f2b";c.fillRect(0,0,512,512);
    for(let y=0;y<512;y+=64) for(let i=-1;i<3;i++){
      const x=i*256+(y%128?128:0);
      const v=rand()*22;
      c.fillStyle="rgb("+(111+v)+","+(88+v)+","+(73+v)+")";
      c.fillRect(x+2,y+3,251,59);c.fillStyle="#eedfc443";c.fillRect(x+2,y+3,248,3);
      for(let a=0;a<170;a++){
        c.fillStyle=rand()>.5?"#23191322":"#ebc99c25";
        c.fillRect(x+rand()*249,y+rand()*61,1+rand()*8,1+rand()*4);
      }
    }
  });
}

export function groundTile(surface:string,variant:number){
  const r=randomStream(411+variant*971);
  const c=document.createElement("canvas");c.width=c.height=192;
  const ctx=c.getContext("2d")!;
  if(surface==="oak"){
    ctx.fillStyle="#28170f";ctx.fillRect(0,0,192,192);
    for(let j=0;j<6;j++){
      ctx.save();ctx.translate(0,j*32);ctx.beginPath();ctx.rect(0,0,192,31);ctx.clip();
      ctx.fillStyle=["#98603b","#7d492d","#a06a42","#89522f"][Math.floor(r()*4)];
      ctx.fillRect(0,0,192,32);grain(ctx,192,32,r);
      ctx.fillStyle="#f6ca9655";ctx.fillRect(0,0,192,1);
      const x=Math.floor(r()*190);
      ctx.fillStyle="#27130acc";ctx.fillRect(x,0,1,32);
      for(const y of [6,25])ctx.fillRect(x+4,y,1.6,1.6);
      ctx.restore();
    }
  }else if(surface==="stone"){
    ctx.fillStyle="#514844";ctx.fillRect(0,0,192,192);
    for(let j=0;j<4;j++) for(let i=-1;i<2;i++){
      const x=i*96+j%2*48,y=j*48;
      ctx.fillStyle=["#97897c","#82776c","#8d8279"][Math.floor(r()*3)];
      ctx.beginPath();ctx.roundRect(x+1,y+1,93,45,4);ctx.fill();
      ctx.fillStyle="#edcea450";ctx.fillRect(x+4,y+2,87,2);
    }
  }else{
    const grass=surface==="grass";
    ctx.fillStyle=grass?"#425733":"#795f43";ctx.fillRect(0,0,192,192);
    for(let i=0;i<5200;i++){
      const x=r()*192,y=r()*192;
      ctx.fillStyle=r()<.5?"#201b1344":grass?"#c1cb6838":"#debd8d4a";
      ctx.fillRect(x,y,1+r()*3,1+r()*5);
    }
    for(let i=0;i<52;i++){
      ctx.fillStyle=r()<.5?"#c78a3977":"#48261677";ctx.beginPath();
      ctx.ellipse(r()*192,r()*192,1.5,4,r()*Math.PI,0,Math.PI*2);ctx.fill();
    }
  }
  return c;
}
