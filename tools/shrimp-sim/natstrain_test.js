// อาหารธรรมชาติตามเงื่อนไขหลังบ้านของสายพันธุ์ (STRAINS.nat %) + จำกัดด้วยของที่มีอยู่จริง (natAvail)
const Shrimp=require('../../public/shrimp.js');global.ShrimpPop=require('../../public/shrimp_pop.js');
const nx=24,nz=24,N=nx*nz,mask=new Uint8Array(N).fill(1),grid={nx,nz,x0:-24,z0:-24,cs:2,N,mask};
function run(natPct,avail){Shrimp.STRAINS.cpf.nat=natPct;const p=Shrimp.create({n:100000,strain:'cpf',w0:2,seed:5,grid,popEngine:true});const doL=new Float32Array(N).fill(6.5),feed=new Float32Array(N),feedOld=new Float32Array(N);
 const env={grid,doL,feed,feedOld,refuge:new Float32Array(N).fill(0.2),T:30,sal:5,pH:7.8,nh3:0.02,no2:0.1,tan:0.3,tox:0,nat:0.8,dmm:1,protein:0.38,risk:0,depth:1.2,ca:150e3,mg:200e3,alk:150e3,hour:12,digCell:new Float32Array(N)};
 if(avail!=null){env.natAvail=avail;env.natAvailBy={phy:avail*0.3,zoo:avail*0.3,ben:avail*0.2,det:avail*0.2};}
 for(let q=0;q<96;q++)Shrimp.stepSlice(p,env,1800,0,1);const sm=Shrimp.summary(p);return `ธรรมชาติกิน ${((p.stats.natEaten||0)/1000).toFixed(2)} กก./2วัน ไซส์ ${sm.mean.toFixed(2)} ADG ${((sm.mean-2)/2).toFixed(3)}`;}
for(const pct of [100,50,0])console.log(`สายพันธุ์ nat=${pct}% ไม่จำกัดของ :`,run(pct,null),'| มีของ 0.5 กก./วัน :',run(pct,500));
