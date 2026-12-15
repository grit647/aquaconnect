// ประสิทธิภาพแปลงอาหาร (convEff) — 3 วัน ให้อาหาร ~120% ของความอยาก ไม่มีอาหารธรรมชาติ : FCR ที่เกิดเอง = กิน ÷ โต
const Shrimp=require('../../public/shrimp.js');global.ShrimpPop=require('../../public/shrimp_pop.js');
const nx=24,nz=24,N=nx*nz,mask=new Uint8Array(N).fill(1),grid={nx,nz,x0:-24,z0:-24,cs:2,N,mask};
function run(popEngine,o,w0){const n=popEngine?60000:12000;const p=Shrimp.create({n,strain:'sai',w0,seed:5,grid,popEngine});if(!popEngine){p.slices=Math.ceil(n/1200);p.lastT.fill(0);}
 const doL=new Float32Array(N).fill(o.doL??6.5),feed=new Float32Array(N);
 const env={grid,doL,feed,refuge:new Float32Array(N).fill(0.2),T:o.T??30,sal:5,pH:7.8,nh3:0.02,no2:0.1,tan:o.tan??0.3,tox:0,nat:0,dmm:1,protein:o.protein??0.38,risk:0,depth:1.2,ca:150e3,mg:200e3,alk:150e3,hour:12,digCell:new Float32Array(N),fouling:o.fouling||0};
 for(let h=0;h<72;h++){ if(h%6===1){const sm=Shrimp.summary(p);const kg=sm.wantKg*1.2/4*(popEngine?1:1);for(let c=0;c<N;c+=5)feed[c]+=kg*1000/Math.ceil(N/5);}
  if(popEngine){Shrimp.stepSlice(p,env,3600,0,1);}else{for(let k=0;k<p.slices;k++)Shrimp.stepSlice(p,env,3600,k,p.slices);} for(let c=0;c<N;c++)feed[c]*=Math.exp(-3600/21600);}
 const sm=Shrimp.summary(p);const fed=p.stats.fed/1000,gain=p.stats.gain/1000;return `กิน ${fed.toFixed(2)} กก. โต ${gain.toFixed(2)} กก. FCR(กิน÷โต)=${(fed/Math.max(1e-6,gain)).toFixed(2)} ε=${(p.lastEps||0).toFixed(2)} ไซส์ ${sm.mean.toFixed(2)} hp ${sm.hp.toFixed(2)}`;}
const SC=[['อุดมคติ',{}],['โปรตีน 30%',{protein:0.30}],['แอมโมเนีย 1.6 (ระดับ1)',{tan:1.6}],['DO 3.0',{doL:3.0}],['ร้อน 35 °C',{T:35}],['เม็ดเก่า/ตะกอน',{fouling:1}]];
for(const eng of [true,false]){console.log(eng?'== เครื่องยนต์ใหม่ (60,000 ตัว) ไซส์เริ่ม 3 ก.':'== เครื่องยนต์เดิม (12,000 ตัว) ไซส์เริ่ม 3 ก.');SC.forEach(([l,o])=>console.log(l.padEnd(22),run(eng,o,3)));}
