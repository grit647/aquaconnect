// ทดสอบกฎ R ของเจ้าของ: รอบการกินตามขนาดกุ้ง × ความหนาแน่น (กก./ไร่) — ตัวอย่างมื้อแรก 50% ของความอยากกินรายวัน
const E=require('./pop_engine.js');const S=require('../../public/shrimp.js');
const nx=50,nz=50,N=nx*nz,mask=new Uint8Array(N).fill(1);const grid={nx,nz,x0:-25,z0:-25,cs:1,N,mask};
const w0=+(process.env.W0||1.5),SC=+(process.env.SCALE||1),A=S.appetite('cpf',w0),n=Math.round(10000*SC/A);
const P=E.create({grid,n,w0,strain:'cpf',K:3,G:6,R:+(process.env.R||0)});const feed=new Float32Array(N),doL=new Float32Array(N).fill(6.5);
const spots=[[12,12],[38,12],[12,38],[38,38]],FR=5,disk=[];for(let dx=-FR;dx<=FR;dx++)for(let dz=-FR;dz<=FR;dz++)if(dx*dx+dz*dz<=FR*FR)disk.push([dx,dz]);
const meal=5*SC,give=(kg)=>spots.forEach(([sx,sz])=>disk.forEach(([dx,dz])=>{feed[(sz+dz)*nx+sx+dx]+=kg*1000/4/disk.length;}));
const kgRai=(n*w0/1000)/(2500/1600);let t50=null,t90=null,last=0,tot1=0;
for(let step=0;step<48;step++){const hh=step*0.5;if(hh===6)give(meal);if(hh===12)give(meal);const env={T:30,sal:0,pH:7.6,nh3:0.02,no2:0.1,tox:0,nat:0,dmm:1.0,doL,feed};E.step(P,env,1800);for(let c=0;c<N;c++)feed[c]*=Math.exp(-1800/(6*3600));
 const cum=P.stats.fed/1000;if(hh>=6&&hh<12){const e=cum;if(t50==null&&e>=0.5*meal)t50=hh+0.5-6;if(t90==null&&e>=0.9*meal)t90=hh+0.5-6;tot1=cum;}}
const cum=P.stats.fed/1000;
console.log(`กุ้ง ${w0} ก. ${n} ตัว | ${kgRai.toFixed(0)} กก./ไร่ (ตัวคูณหนาแน่น ${(Math.max(0.6,Math.min(1.8,0.5+0.5*kgRai/300))).toFixed(2)}) | รอบการกิน ${(w0<1?4:w0<3?3:w0<5?2.5:w0<10?2:1.5)} ชม. | ความอยากกิน ${(10*SC).toFixed(0)} กก./วัน`);
console.log(`  มื้อแรก ${meal} กก.: กินถึง 50% ใน ${t50??'>6'} ชม. , ถึง 90% ใน ${t90??'ไม่ถึงใน 6 ชม.'} ชม. ; กินได้ ${(tot1/meal*100).toFixed(0)}% ภายใน 6 ชม. ; ทั้งวัน ${(cum/(10*SC)*100).toFixed(0)}% ของงบวัน`);
