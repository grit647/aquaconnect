// รวมกินทุกแหล่งต่อวัน (เม็ดสด + เม็ดเปลี่ยนสภาพ + อาหารธรรมชาติ) ต้องไม่เกินความต้องการกินต่อวัน แม้ให้เกินมาก
const Shrimp=require('../../public/shrimp.js');global.ShrimpPop=require('../../public/shrimp_pop.js');
const nx=24,nz=24,N=nx*nz,mask=new Uint8Array(N).fill(1),grid={nx,nz,x0:-24,z0:-24,cs:2,N,mask};
function run(perDay,nat,days){const n=100000;const p=Shrimp.create({n,strain:'cpf',w0:5.5,seed:5,grid,popEngine:true});const doL=new Float32Array(N).fill(6.5),feed=new Float32Array(N),feedOld=new Float32Array(N);
 const env={grid,doL,feed,feedOld,refuge:new Float32Array(N).fill(0.2),T:30,sal:5,pH:7.8,nh3:0.02,no2:0.1,tan:0.3,tox:0,nat,dmm:1,protein:0.38,risk:0,depth:1.2,ca:150e3,mg:200e3,alk:150e3,hour:12,digCell:new Float32Array(N)};const rows=[];let prev=[0,0,0];
 for(let h=0;h<24*days;h++){ if([6,10,14,18].includes(h%24)){for(let c=0;c<N;c+=5)feed[c]+=perDay/4*1000/Math.ceil(N/5);}
  for(let q=0;q<2;q++){Shrimp.stepSlice(p,env,1800,0,1);for(let c=0;c<N;c++){const df=feed[c]*(1-Math.exp(-1800/21600));feed[c]-=df;feedOld[c]+=df;const dO=feedOld[c]*(1-Math.exp(-1800/21600));feedOld[c]-=dO;}}
  if(h%24===23){const sm=Shrimp.summary(p),cur=[p.stats.fed/1000,(p.stats.fedOld||0)/1000,(p.stats.natEaten||0)/1000];const d=cur.map((v,i)=>v-prev[i]);prev=cur;rows.push(`วัน${Math.floor(h/24)+1}: สด ${d[0].toFixed(1)} เก่า ${d[1].toFixed(1)} ธรรมชาติ ${d[2].toFixed(1)} รวม ${(d[0]+d[1]+d[2]).toFixed(1)} | ความต้องการ ${sm.wantKg.toFixed(1)} กก. ความหิว ${(sm.hungry*100).toFixed(0)}%`);}}
 return rows.join('\n  ');}
for(const [perDay,nat] of [[60,0.3],[30,0.3],[10,0.3],[60,0]])console.log(`ให้ ${perDay} กก./วัน ธรรมชาติ ${nat}:\n  `+run(perDay,nat,3));
