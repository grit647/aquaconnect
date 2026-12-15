// อาหารเปลี่ยนสภาพ (feedOld): ให้ 5 กก. มื้อเดียว กินสดกี่ กก. + เก็บกินของที่เปลี่ยนสภาพกี่ กก. ใน 24 ชม. (จำลองการเน่า fresh→old→ของเสีย ตามเวลา)
const Shrimp=require('../../public/shrimp.js');global.ShrimpPop=require('../../public/shrimp_pop.js');
const nx=24,nz=24,N=nx*nz,mask=new Uint8Array(N).fill(1),grid={nx,nz,x0:-24,z0:-24,cs:2,N,mask};
function run(kg,n){const p=Shrimp.create({n,strain:'cpf',w0:4.9,seed:5,grid,popEngine:true});const doL=new Float32Array(N).fill(6.5),feed=new Float32Array(N),feedOld=new Float32Array(N),pB=new Float32Array(N);
 const env={grid,doL,feed,feedOld,refuge:new Float32Array(N).fill(0.2),T:30,sal:5,pH:7.8,nh3:0.02,no2:0.1,tan:0.3,tox:0,nat:0.1,dmm:1,protein:0.38,risk:0,depth:1.2,ca:150e3,mg:200e3,alk:150e3,hour:12,digCell:new Float32Array(N)};
 for(let q=0;q<8;q++)Shrimp.stepSlice(p,env,1800,0,1);
 for(let c=0;c<N;c+=7)feed[c]+=kg*1000/Math.ceil(N/7);const st0=[p.stats.fed,p.stats.fedOld||0,p.stats.natEaten||0];const out=[];
 for(let q=1;q<=48;q++){Shrimp.stepSlice(p,env,1800,0,1);for(let c=0;c<N;c++){const df=feed[c]*(1-Math.exp(-1800/21600));feed[c]-=df;feedOld[c]+=df;const dO=feedOld[c]*(1-Math.exp(-1800/21600));feedOld[c]-=dO;pB[c]+=dO;}
  if([2,4,12,24,48].includes(q))out.push(`${q/2}ชม: สด ${((p.stats.fed-st0[0])/1000).toFixed(2)} เก่า ${(((p.stats.fedOld||0)-st0[1])/1000).toFixed(2)} ธรรมชาติ ${(((p.stats.natEaten||0)-st0[2])/1000).toFixed(2)}`);}
 let le=0,lo=0;for(let c=0;c<N;c++){le+=feed[c];lo+=feedOld[c];}return out.join(' | ')+`  (เหลือสด ${(le/1000).toFixed(2)} เก่า ${(lo/1000).toFixed(2)})`;}
for(const [kg,n] of [[5,100000],[10,100000],[30,100000]])console.log(`ให้ ${kg} กก. กุ้ง ${n}:`,run(kg,n));
