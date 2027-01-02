// Regresja ścieżki TELEFONU: WASM (kołki/integracja) + JS stepBall externalIntegrate,
// dokładnie jak game.js nativeStep. Symulacja JS-only nie widziała przyklejania
// kulek na telefonie Kamila (v2.45.3): sweep CCD cofał kulkę uciekającą z modułu,
// a WASM anti-stuck był słabszy niż JS slideOffTop. Kryterium: settle<=8s,
// stanie(sp<25)<=0.35s, siedzenie w promieniu 30px<=1.2s.
import {createRequire} from "node:module";import fs from "node:fs";
const require=createRequire(import.meta.url);const C=require("../src/core.js");
const src=fs.readFileSync(new URL("../src/native-wasm.js",import.meta.url),"utf8");
const b64=src.match(/"([A-Za-z0-9+/=]+)"/)[1];
const {instance}=await WebAssembly.instantiate(Buffer.from(b64,"base64"),{});
const ex=instance.exports,mem=ex.memory;
function run(state,board,ball){
 const pegPtr=ex.plinko_pegs_ptr(),ps=ex.plinko_peg_stride(),dv=new DataView(mem.buffer);
 board.pegs.slice(0,ex.plinko_max_pegs()).forEach((p,i)=>{const o=pegPtr+i*ps;dv.setFloat32(o,p.x,true);dv.setFloat32(o+4,p.y,true);dv.setFloat32(o+8,p.r,true);});
 const runtime={bubbles:{},rng:C.mulberry32(12345)};const DT=1/120;
 let low=0,lowMax=0,lowAt=null,ax=ball.x,ay=ball.y,at=0,atMax=0,atAt=null;
 while(!ball.settled&&ball.age<20){
  // nativeStep replica (game.js)
  const base=ex.plinko_balls_ptr()>>2,stride=ex.plinko_ball_stride()>>2;
  const f32=new Float32Array(mem.buffer),i32=new Int32Array(mem.buffer);
  const galaxy=C.GALAXIES[state.galaxy]||C.GALAXIES.none;
  const heavyAir=state.activeContract&&state.activeContract.rule==="heavy_air"?1.3:1;
  const mutGrav=state.activeMutation==="heavy_air_rich"?1.25:1;
  const mat=C.MATERIALS[ball.material];
  ball._prevX=ball.x;ball._prevY=ball.y;
  f32[base]=ball.x;f32[base+1]=ball.y;f32[base+2]=ball.vx;f32[base+3]=ball.vy;f32[base+4]=ball.r;
  f32[base+5]=C.pegRestitution(state,ball.material,galaxy);
  f32[base+6]=mat.gravity*galaxy.gravity*heavyAir*mutGrav*(ball.gravityScale||1)*(1+Math.max(0,ball.age-3.5)*0.55);
  i32[base+7]=1;i32[base+8]=0;i32[base+9]=ball.fieldInside?1:0;i32[base+10]=0;
  f32[base+11]=ball.fieldTime||0;f32[base+12]=ball.fieldCooldown||0;
  if(stride>13)i32[base+13]=ball._verticalContacts||0;
  ex.plinko_set_counts(1,Math.min(board.pegs.length,ex.plinko_max_pegs()));
  if(ex.plinko_set_field){const cfg=C.fieldConfig(state);const type=!cfg?0:cfg.law.id==="sticky"?1:cfg.law.id==="mirror"?2:3;
   ex.plinko_set_field(type,cfg?cfg.zone.x0:0,cfg?cfg.zone.x1:0,cfg?cfg.zone.y0:0,cfg?cfg.zone.y1:0,cfg?cfg.direction:1,state.heat||0);}
  let magnetic=state.galaxy==="magnetic"?(state.stage%2?34:-34):0;
  if(state.activeMutation==="magnetic_drift")magnetic+=42;
  ex.plinko_step(DT,620,magnetic,C.BOARD.width);
  ball.x=f32[base];ball.y=f32[base+1];ball.vx=f32[base+2];ball.vy=f32[base+3];
  const pegHits=i32[base+8],fieldHits=i32[base+10];
  const nft=f32[base+11];const ftd=Math.max(0,nft-(ball.fieldTime||0));ball.fieldTime=nft;
  ball.fieldInside=i32[base+9]!==0;ball.fieldCooldown=f32[base+12];
  if(stride>13)ball._verticalContacts=i32[base+13];
  if(ball.material==="light")ball.vx+=Math.sin(ball.age*5.1)*18*DT;
  if(state.activeMutation==="gravity_well"&&ball.y>400)ball.vx+=(210-ball.x)*1.1*DT;
  C.stepBall(state,board,ball,DT,runtime,ball.captured<=0?{externalIntegrate:true,pegHits,fieldHits,fieldTimeDelta:ftd}:undefined);
  const sp=Math.hypot(ball.vx,ball.vy);
  if(ball.age>0.4&&ball.captured<=0&&sp<25&&ball.y<C.BOARD.settleY-4){low+=DT;if(low>lowMax){lowMax=low;lowAt=[Math.round(ball.x),Math.round(ball.y)];}}else low=0;
  if(ball.age>0.4&&Math.hypot(ball.x-ax,ball.y-ay)>30){ax=ball.x;ay=ball.y;at=0;}
  else if(ball.age>0.4){at+=DT;if(at>atMax){atMax=at;atAt=[Math.round(ball.x),Math.round(ball.y)];}}
 }
 return{age:ball.age,lowMax,lowAt,atMax,atAt,settled:ball.settled};
}
function mk(stage,layout,mutation=null,galaxy="none"){const s=C.defaultState(0);s.stage=stage;s.highestStage=Math.max(stage,5);s.activeMutation=mutation;s.galaxy=galaxy;s.heat=0;s.placedModules={};
 if(layout)for(const sock of C.SOCKETS){const t=typeof layout==="function"?layout(sock):layout;if(t)s.placedModules[sock.id]={type:t,hp:99999};}return s;}
const MIXED=["bumper","bubble","cooler","gate","rotor","pocket","portal","magnet","splitter"];
const layouts={empty:null,mixed:s=>MIXED[C.SOCKETS.indexOf(s)%9],screenshot:s=>({s1:"bumper",s4:"bubble",s9:"cooler"}[s.id]||null)};
for(const t of MIXED)layouts["all-"+t]=t;
let total=0,bad=0;const worst=[];
for(const stage of[1,5,12])for(const[lname,layout]of Object.entries(layouts))
 for(let x=40;x<=380;x+=14)for(const power of[0,0.5,1]){
  const s=mk(stage,layout),board=C.createBoard(s);
  const ball=C.createBall(s,{x,material:"standard",power,countsForContract:false,rng:C.mulberry32(x*7+power*100)});
  const r=run(s,board,ball);total++;
  if(!r.settled||r.age>8||r.lowMax>0.35||r.atMax>1.2){bad++;worst.push({stage,lname,x,power,age:+r.age.toFixed(2),low:+r.lowMax.toFixed(2),lowAt:r.lowAt,anchor:+r.atMax.toFixed(2),atAt:r.atAt});}
 }
worst.sort((a,b)=>b.anchor-a.anchor);
console.log("WASM path total",total,"bad",bad);console.log(JSON.stringify(worst.slice(0,25),null,1));

if(bad)process.exit(1);
console.log("PHYSICS-WASM PASS");
