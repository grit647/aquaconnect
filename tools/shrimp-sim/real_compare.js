// จำลองบ่อจริงตามคำสั่งเจ้าของ 2026-12-17: กุ้ง CPF PL12, ปล่อยไม่เกิน 100,000 ตัว/ไร่, บ่อ 1.5–3 ไร่ — เทียบค่าแอมโมเนีย/ไนไตรท์ตามอายุกับใบตรวจ CPF (docs/cpf-water-data.json)
// ใช้: RAI=1.5 DENS=100000 DAYS=36 SAL=3 Z=1.5 AER=4 node tools/shrimp-sim/real_compare.js  (AER = กิโลวัตต์ตีน้ำต่อไร่)
const Shrimp=require('../../public/shrimp.js');global.ShrimpPop=require('../../public/shrimp_pop.js');const Bio=require('../../public/bio.js');
const E=process.env,RAI=+(E.RAI||1.5),DENS=+(E.DENS||100000),DAYS=+(E.DAYS||36),SAL=+(E.SAL||3),Z=+(E.Z||1.5),AERR=+(E.AER||4),NAT=+(E.NAT||0.3),W0=+(E.W0||0.01),T=+(E.T||29.5),WIND=+(E.WIND||1.5),FEEDMUL=+(E.FEEDMUL||1);
const AREA=RAI*1600,VL=AREA*Z*1000,PROT=0.38,NST=Math.round(RAI*DENS),nx=25,nz=25,N=nx*nz,cs=Math.sqrt(AREA)/nx,mask=new Uint8Array(N).fill(1),grid={nx,nz,x0:-nx*cs/2,z0:-nz*cs/2,cs,N,mask};
const sun=h=>Math.max(0,1500*Math.sin(Math.PI*(h-6)/12));
const p=Shrimp.create({n:NST,strain:'cpf',w0:W0,seed:5,grid,popEngine:true});
// น้ำเริ่มต้นแบบเกมใหม่ (natCanal): แพลงก์ตอนรวม 2.7, DO 3, TAN 0.01, NO2 0.003
const w=Bio.newWater(7,{sal:SAL,T});{let t=0;Object.keys(w.phy).forEach(k=>t+=w.phy[k]);Object.keys(w.phy).forEach(k=>w.phy[k]*=2.7/t);w.do=3;w.tan=0.01;w.no2=+(E.NO20||0.003);}
const feed=new Float32Array(N),feedOld=new Float32Array(N),doL=new Float32Array(N).fill(6);
let given=0,dayFeed=0;const DG={};const rows=[];
for(let h=0;h<24*DAYS;h++){
 if([6,10,14,18].includes(h%24)){const sm=Shrimp.summary(p);const kg=FEEDMUL*Shrimp.appetite('cpf',sm.mean)*sm.alive/1000/4;given+=kg;dayFeed+=kg;for(let c=0;c<N;c+=5)feed[c]+=kg*1000/Math.ceil(N/5);}
 let tanMg=0,detG=0,o2=0,dcmp=0;
 for(let q=0;q<2;q++){const env={grid,doL,feed,feedOld,refuge:new Float32Array(N).fill(0.2),T,sal:SAL,pH:8.2,nh3:0.02,no2:w.no2,tan:w.tan,tox:0,nat:NAT,natAvail:1e9,dmm:1,protein:PROT,risk:0,depth:Z,ca:100e3,mg:130e3,alk:130e3,hour:h%24,digCell:new Float32Array(N)};
  const r=Shrimp.stepSlice(p,env,1800,0,1);tanMg+=r.tan;detG+=r.det;o2+=r.o2;
  for(let c=0;c<N;c++){const df=feed[c]*(1-Math.exp(-1800/21600));feed[c]-=df;feedOld[c]+=df;const dO=feedOld[c]*(1-Math.exp(-1800/21600));feedOld[c]-=dO;dcmp+=dO;}}
 const rr=Bio.step(w,{T,par:sun(h%24),sal:SAL,pH:8.2,depth:Z,area:AREA,wind:WIND,aerKw:AERR*RAI,decompG:dcmp,floorOrgGm2:0,mud:15,hour:h%24,shrimpO2:o2/VL/2,shrimpTan:tanMg/VL,shrimpDet:detG*1000*0.4/VL,shrimpPo4:detG*1000*0.065/VL},3600);
 if(E.DIAG&&h/24>=+E.DIAG.split(',')[0]&&h/24<+E.DIAG.split(',')[1]){for(const k in rr.fx)if(/^t_|^vol$|^nit1$|^nit2$|^upTan$/.test(k))DG[k]=(DG[k]||0)+rr.fx[k];}
 if(h%24===23){const d=h/24+1|0,sm=Shrimp.summary(p);rows.push({d,w:sm.mean,alive:sm.alive,feedDay:dayFeed,feedRai:dayFeed/RAI,tan:w.tan,no2:w.no2,no3:w.no3,do:w.do,biom:sm.biomassKg});dayFeed=0;}}
console.log(`บ่อ ${RAI} ไร่ ลึก ${Z} ม. ปล่อย ${NST.toLocaleString()} ตัว (${(NST/RAI).toLocaleString()}/ไร่) PL12 w0=${W0} g • เค็ม ${SAL} • ${T}°C • ตีน้ำ ${AERR} kW/ไร่ • ${DAYS} วัน`);
console.log('วัน | น้ำหนัก g | รอด% | อาหาร กก./วัน (กก./ไร่/วัน) | TAN | NO2 | NO3 | DO | ชีวมวล กก.');
rows.filter(r=>[1,3,5,8,10,12,16,20,22,26,30,36,40,45,50,55,60].includes(r.d)||r.d===DAYS).forEach(r=>console.log(String(r.d).padStart(2),'|',r.w.toFixed(2).padStart(6),'|',(r.alive/NST*100).toFixed(0).padStart(3),'|',r.feedDay.toFixed(1).padStart(6),`(${r.feedRai.toFixed(1)})`.padStart(8),'|',r.tan.toFixed(2),'|',r.no2.toFixed(2),'|',r.no3.toFixed(1),'|',r.do.toFixed(1),'|',r.biom.toFixed(0)));

if(E.DIAG){const [a,b]=E.DIAG.split(',').map(Number),nd=b-a;console.log(`
บัญชี TAN เฉลี่ยวัน ${a}–${b} (มก./ล./วัน):`);Object.keys(DG).sort().forEach(k=>console.log(' ',k.padEnd(7),(DG[k]/nd).toFixed(3)));}
if(E.DIAG){let P=0;Object.keys(w.phy).forEach(k=>P+=w.phy[k]);const v=Bio.view(w,{T,pH:8.2,sal:SAL,depth:Z});console.log(`สถานะน้ำตอนจบ: แพลงก์ตอนพืชรวม ${P.toFixed(2)} bw ${w.bw.toFixed(2)} AOB ${w.aob.toFixed(3)} NOB ${w.nob.toFixed(3)} det ${w.det.toFixed(2)} turb ${w.turb.toFixed(1)} secchi ${Math.round(v.secchi)} ซม. pH(view) ${v.ph}`);}
