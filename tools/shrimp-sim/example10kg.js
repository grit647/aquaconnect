// ตัวอย่างของเจ้าของ: ความอยากกินต่อวัน 10 กก. หิว 100% — มื้อแรก 5 กก. มื้อสอง 5 กก. (ช่วงบ่าย) ดูเส้นการกินสะสมตามเวลา
const E=require('./pop_engine.js');const S=require('../../public/shrimp.js');
const nx=50,nz=50,N=nx*nz,mask=new Uint8Array(N).fill(1);const grid={nx,nz,x0:-25,z0:-25,cs:1,N,mask};
const w0=1.5,A=S.appetite('cpf',w0);const n=Math.round(10000/A);   // กุ้งที่ความอยากกินรวม = 10 กก./วัน
const P=E.create({grid,n,w0,strain:'cpf',K:3,G:6,R:+(process.env.R||2)});const feed=new Float32Array(N),doL=new Float32Array(N).fill(6.5);
const spots=[[12,12],[38,12],[12,38],[38,38]],FR=5,disk=[];for(let dx=-FR;dx<=FR;dx++)for(let dz=-FR;dz<=FR;dz++)if(dx*dx+dz*dz<=FR*FR)disk.push([dx,dz]);
console.log('กุ้ง',n,'ตัว หนัก',w0,'ก. ความอยากกิน',(A*n/1000).toFixed(1),'กก./วัน = ',(A/w0*100).toFixed(1)+'% ของตัว');
const give=(kg)=>spots.forEach(([sx,sz])=>disk.forEach(([dx,dz])=>{feed[(sz+dz)*nx+sx+dx]+=kg*1000/4/disk.length;}));
let last=0;const rows=[];
for(let step=0;step<48;step++){const hh=step*0.5;if(hh===6)give(5);if(hh===12)give(5);const env={T:30,sal:0,pH:7.6,nh3:0.02,no2:0.1,tox:0,nat:0,dmm:1.0,doL,feed};E.step(P,env,1800);for(let c=0;c<N;c++)feed[c]*=Math.exp(-1800/(6*3600));
 const e=(P.stats.fed-last)/1000;last=P.stats.fed;if(hh>=6&&hh<=19)rows.push(((hh+0.5)+'h').padStart(5)+' กินช่วงนี้ '+e.toFixed(2)+' กก.  สะสม '+(P.stats.fed/1000).toFixed(2)+' กก.');}
console.log(rows.join('\n'));const sm=E.summary(P);console.log('สรุปวัน: กินรวม',(P.stats.fed/1000).toFixed(2),'จาก 10 กก. ; ความหิวปลายวัน',sm.hungry.toFixed(2));
