// ทดสอบกฎแอมโมเนีย/ไนไตรท์ (2026-12-15) ทั้ง 2 เครื่องยนต์ : TAN 0/1.6/2.2/3.2/4.5 + ไนไตรท์ที่ความเค็ม 5 (ทนได้ 2.5)
const Shrimp=require('../../public/shrimp.js');global.ShrimpPop=require('../../public/shrimp_pop.js');
const nx=24,nz=24,N=nx*nz,mask=new Uint8Array(N).fill(1),grid={nx,nz,x0:-24,z0:-24,cs:2,N,mask};
function run(popEngine,tan,no2,sal,days){const n=popEngine?60000:12000;const p=Shrimp.create({n,strain:'cpf',w0:2,seed:5,grid,popEngine});if(!popEngine){p.slices=Math.ceil(n/1200);p.lastT.fill(0);}
 const doL=new Float32Array(N).fill(6.5),feed=new Float32Array(N);let sim=0;let fedKg=0;
 const env={grid,doL,feed,refuge:new Float32Array(N).fill(0.2),T:30,sal,pH:7.8,nh3:0.02,no2,tan,tox:0,nat:0.3,dmm:1,protein:0.38,risk:0,depth:1.2,ca:150e3,mg:200e3,alk:150e3,hour:12,digCell:new Float32Array(N)};
 for(let h=0;h<24*days;h++){ if(h%6===1)for(let c=0;c<N;c+=7)feed[c]+=popEngine?400:80; const dts=3600;
  if(popEngine){Shrimp.stepSlice(p,env,dts,0,1);}else{for(let k=0;k<p.slices;k++)Shrimp.stepSlice(p,env,dts,k,p.slices);} for(let c=0;c<N;c++)feed[c]*=Math.exp(-dts/21600);}
 const sm=Shrimp.summary(p);return {alive:(sm.alive/n*100).toFixed(1)+'%',eaten:(p.stats.fed/1000).toFixed(2),hp:sm.hp.toFixed(2),soft:(sm.soft*100).toFixed(1)+'%',deadWater:Math.round(p.stats.deadWater||0),tier:p.lastAmm&&p.lastAmm.tier};}
for(const eng of [true,false]){console.log(eng?'== เครื่องยนต์ใหม่ (60,000 ตัว)':'== เครื่องยนต์เดิม (12,000 ตัว)');
 for(const [tan,no2,sal,lbl] of [[0.3,0.1,5,'ปกติ'],[1.6,0.1,5,'TAN 1.6'],[2.2,0.1,5,'TAN 2.2'],[3.2,0.1,5,'TAN 3.2'],[4.5,0.1,5,'TAN 4.5'],[0.3,2.6,5,'NO2 2.6 (ทน 2.5)'],[0.3,3.5,5,'NO2 3.5'],[0.3,2.1,0,'NO2 2.1 ความเค็ม 0']]){
  const r=run(eng,tan,no2,sal,3);console.log(lbl.padEnd(20),JSON.stringify(r));}}
