// ให้อาหาร X กก./วัน (แบ่งมื้อ) กับกุ้ง ~100k ตัว 4.8 ก. : กินกี่ % ของที่ให้ + ความหิวที่เหลือ (เครื่องยนต์ใหม่)
const Shrimp=require('../../public/shrimp.js');global.ShrimpPop=require('../../public/shrimp_pop.js');
const nx=24,nz=24,N=nx*nz,mask=new Uint8Array(N).fill(1),grid={nx,nz,x0:-24,z0:-24,cs:2,N,mask};
function run(perDay,meals,spotsN,days,dt){const n=100000;const p=Shrimp.create({n,strain:'cpf',w0:4.8,seed:5,grid,popEngine:true});
 const doL=new Float32Array(N).fill(6.5),feed=new Float32Array(N);const env={grid,doL,feed,refuge:new Float32Array(N).fill(0.2),T:30,sal:5,pH:7.8,nh3:0.02,no2:0.1,tan:0.3,tox:0,nat:0,dmm:1,protein:0.38,risk:0,depth:1.2,ca:150e3,mg:200e3,alk:150e3,hour:12,digCell:new Float32Array(N)};
 const spots=[[5,5],[18,5],[5,18],[18,18],[12,12],[12,4],[4,12],[19,12]].slice(0,spotsN);let given=0;const mealH=[6,10,14,18,8,12,16,20].slice(0,meals);
 for(let h=0;h<24*days;h++){ if(mealH.includes(h%24)){const kg=perDay/meals;given+=kg;spots.forEach(([sx,sz])=>{for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)if(dx*dx+dz*dz<=5)feed[(sz+dz)*nx+sx+dx]+=kg*1000/spots.length/21;});}
  for(let q=0;q<3600/dt;q++){Shrimp.stepSlice(p,env,dt,0,1);for(let c=0;c<N;c++)feed[c]*=Math.exp(-dt/21600);} }
 const sm=Shrimp.summary(p);let left=0;for(let c=0;c<N;c++)left+=feed[c];return `ให้ ${given.toFixed(1)} กิน ${(p.stats.fed/1000).toFixed(1)} (${(p.stats.fed/1000/given*100).toFixed(0)}%) เหลือพื้น ${(left/1000).toFixed(2)} ความหิว ${(sm.hungry*100).toFixed(0)}% อยากกิน/วัน ${sm.wantKg.toFixed(1)} กก.`;}
for(const [perDay,meals,spots] of [[3,2,4],[10,2,4],[10,4,8],[30,4,8],[3,1,4]])console.log(`${perDay} กก./วัน ${meals} มื้อ ${spots} จุด :`,run(perDay,meals,spots,3,1800));
