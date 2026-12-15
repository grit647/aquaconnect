// ให้ 3 กก. ครั้งเดียวแล้วดูกินสะสมตามเวลา (เครื่องยนต์ใหม่, กุ้ง 100k ตัว 4.9 ก.) — ที่ 1 จุด/4 จุด, รัศมี 2/4 ช่อง
const Shrimp=require('../../public/shrimp.js');global.ShrimpPop=require('../../public/shrimp_pop.js');
const nx=24,nz=24,N=nx*nz,mask=new Uint8Array(N).fill(1),grid={nx,nz,x0:-24,z0:-24,cs:2,N,mask};
function run(kg,spotsN,rad,dt,hungry){const n=100000;const p=Shrimp.create({n,strain:'cpf',w0:4.9,seed:5,grid,popEngine:true});
 const doL=new Float32Array(N).fill(+(process.env.DO||6.5)),feed=new Float32Array(N);const env={grid,doL,feed,refuge:new Float32Array(N).fill(0.2),T:30,sal:5,pH:7.8,nh3:0.02,no2:0.1,tan:0.3,tox:0,nat:0,dmm:1,protein:0.38,risk:0,depth:1.2,ca:150e3,mg:200e3,alk:150e3,hour:12,digCell:new Float32Array(N)};
 // วอร์มอัป 8 ชม. ไม่มีอาหารให้กุ้งหิว (ความหิวสูงเหมือนเช้า)
 for(let q=0;q<(hungry?16:0);q++){Shrimp.stepSlice(p,env,1800,0,1);}
 const spots=[[12,12],[5,5],[18,18],[5,18]].slice(0,spotsN);let cells=0;const idx=[];spots.forEach(([sx,sz])=>{for(let dx=-rad;dx<=rad;dx++)for(let dz=-rad;dz<=rad;dz++)if(dx*dx+dz*dz<=rad*rad)idx.push((sz+dz)*nx+sx+dx);});
 idx.forEach(c=>feed[c]+=kg*1000/idx.length);const f0=p.stats.fed;const out=[];
 for(let q=1;q<=16;q++){Shrimp.stepSlice(p,env,dt,0,1);for(let c=0;c<N;c++)feed[c]*=Math.exp(-dt/21600);if([1,2,4,8,16].includes(q))out.push(`${(q*dt/3600).toFixed(1)}ชม=${((p.stats.fed-f0)/1000).toFixed(2)}`);}
 return out.join('  ');}
for(const [kg,sp,rad] of [[3,1,2],[3,4,2],[3,1,4],[10,1,2],[10,4,2]])console.log(`ให้ ${kg} กก. ${sp} จุด รัศมี ${rad} ช่อง :`,run(kg,sp,rad,+(process.env.DT||1800),true));
