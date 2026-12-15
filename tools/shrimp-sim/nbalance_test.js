// สมดุลไนโตรเจน: กุ้ง 250,000 ตัว 5 วัน ต่อกับโมเดลน้ำ — แยกว่า N ในน้ำมาจากแหล่งไหน (ไม่แตะฐานข้อมูล)
const Shrimp=require('../../public/shrimp.js');global.ShrimpPop=require('../../public/shrimp_pop.js');const Bio=require('../../public/bio.js');
const nx=25,nz=25,N=nx*nz,cs=2,mask=new Uint8Array(N).fill(1),grid={nx,nz,x0:-25,z0:-25,cs,N,mask};
const AREA=2400,Z=2,VL=AREA*Z*1000,PROT=0.38,SAL=5;
const FEEDKG=process.env.FEED!==undefined?+process.env.FEED:null,NAT=+(process.env.NAT||0.3),W0=+(process.env.W0||0.01),DAYS=+(process.env.DAYS||5);
const sun=h=>Math.max(0,1500*Math.sin(Math.PI*(h-6)/12));
const p=Shrimp.create({n:250000,strain:'cpf',w0:W0,seed:5,grid,popEngine:true});
const w=Bio.newWater(7,{sal:SAL});Bio.setSecchi(w,80);
const feed=new Float32Array(N),feedOld=new Float32Array(N),doL=new Float32Array(N).fill(6);
const kgN=m=>m*VL/1e6; // mg/L -> kg
const nW=()=>kgN(w.tan)+kgN(w.no2)+kgN(w.no3);
const n0=nW();let given=0,tanFeed=0,tanNat=0,tanTot=0,wasteN=0,fedG=0,natG=0;
console.log('เริ่ม TAN',w.tan.toFixed(2),'NO2',w.no2.toFixed(3),'NO3',w.no3.toFixed(2),'N รวมในน้ำ',n0.toFixed(2),'กก.');
for(let h=0;h<24*DAYS;h++){
 if([6,10,14,18].includes(h%24)){const sm=Shrimp.summary(p);const kg=FEEDKG!=null?FEEDKG/4:Shrimp.appetite('cpf',sm.mean)*sm.alive/1000/4;given+=kg;for(let c=0;c<N;c+=5)feed[c]+=kg*1000/Math.ceil(N/5);}
 let tanMg=0,detG=0,o2=0;
 for(let q=0;q<2;q++){const env={grid,doL,feed,feedOld,refuge:new Float32Array(N).fill(0.2),T:30,sal:SAL,pH:7.8,nh3:0.02,no2:w.no2,tan:w.tan,tox:0,nat:NAT,natAvail:1e9,dmm:1,protein:PROT,risk:0,depth:Z,ca:150e3,mg:200e3,alk:150e3,hour:h%24,digCell:new Float32Array(N)};
  const r=Shrimp.stepSlice(p,env,1800,0,1);tanMg+=r.tan;detG+=r.det;o2+=r.o2;fedG+=r.fed;natG+=r.natG;
  tanFeed+=r.fed*1000*PROT*0.16*0.45/1e6;tanNat+=r.natG*1000*PROT*0.16*0.45/1e6;
  for(let c=0;c<N;c++){const df=feed[c]*(1-Math.exp(-1800/21600));feed[c]-=df;feedOld[c]+=df;const dO=feedOld[c]*(1-Math.exp(-1800/21600));feedOld[c]-=dO;wasteN+=dO*PROT*0.16/1000;}}
 tanTot+=tanMg/1e6;
 Bio.step(w,{T:30,par:sun(h%24),sal:SAL,pH:7.8,depth:Z,area:AREA,wind:2,aerKw:3,hour:h%24,shrimpO2:o2/3600*3600/VL/2,shrimpTan:tanMg/VL,shrimpDet:detG*1000*0.4/VL,shrimpPo4:detG*1000*0.065/VL},3600);
 if(h%24===23){const sm=Shrimp.summary(p);console.log(`วัน${h/24+1|0}: TAN ${w.tan.toFixed(2)} NO2 ${w.no2.toFixed(3)} NO3 ${w.no3.toFixed(2)} | ให้ ${given.toFixed(1)} กก. กินสด ${(fedG/1000).toFixed(1)} ธรรมชาติ ${(natG/1000).toFixed(1)} | กุ้งปล่อย TAN สะสม ${tanTot.toFixed(2)} กก.N (จากอาหาร ${tanFeed.toFixed(2)} + ธรรมชาติ ${tanNat.toFixed(2)}) | N น้ำเพิ่ม ${(nW()-n0).toFixed(2)} กก. | w ${sm.mean.toFixed(3)}`);}}
console.log('อาหารเหลือเน่าเป็นของเสีย N ≈',wasteN.toFixed(2),'กก.N (ยังไม่นับว่าส่งเข้าน้ำจริงเท่าไร)');
