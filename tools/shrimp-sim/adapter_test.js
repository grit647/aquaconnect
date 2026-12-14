// ทดสอบตัวแปลง: Shrimp.* (shrimp.js) ส่งต่อไป shrimp_pop.js เมื่อ popEngine
const Shrimp=require('../../public/shrimp.js');global.ShrimpPop=require('../../public/shrimp_pop.js');
const nx=25,nz=25,N=nx*nz,mask=new Uint8Array(N).fill(1),grid={nx,nz,x0:-25,z0:-25,cs:2,N,mask};
const pop=Shrimp.create({n:60000,strain:'cpf',w0:0.5,seed:5,grid,spots:[{x:-20,z:0,n:30000},{x:20,z:0,n:30000}],popEngine:true});
console.log('isPop',pop.isPop,'alive',pop.alive,'render n',pop.n,'slices',pop.slices);
pop.slices=99;console.log('slices after set',pop.slices);
const doL=new Float32Array(N).fill(6.5),feed=new Float32Array(N),env={grid,doL,feed,refuge:null,T:30,sal:5,pH:7.8,nh3:0.02,no2:0.1,tox:0,nat:0.3,dmm:0.6,protein:0.38,risk:0,depth:1.2};
let t=Date.now();const out=Shrimp.stepSlice(pop,env,7200,0,1);console.log('step 7200s ms',Date.now()-t,'o2',out.o2.toFixed(0),'tan',out.tan.toFixed(0),'det',out.det.toFixed(2),'natG',out.natG.toFixed(2),'dead',out.dead.toFixed(1),'alive',out.alive.toFixed(0));
for(let i=0;i<10;i++)feed[(12*nx+12)+i]=500;Shrimp.stepSlice(pop,env,3600,0,1);
const sm=Shrimp.summary(pop);console.log('summary',JSON.stringify(sm,(k,v)=>typeof v==='number'?+v.toFixed(3):v));
const sw=Shrimp.sampleWeigh(pop,100,3);console.log('weigh n',sw.length,'mean',(sw.reduce((a,b)=>a+b,0)/sw.length).toFixed(3));
console.log('inspect n',Shrimp.inspect(pop,-20,0,0.75,1.2).n,'render ok',pop.ok.reduce((a,b)=>a+b,0),'x range',Math.min(...pop.x).toFixed(1),Math.max(...pop.x).toFixed(1));
const sv=Shrimp.save(pop);const js=JSON.stringify(sv);console.log('save bytes',js.length);
const p2=Shrimp.load(JSON.parse(js),grid,11);console.log('reload alive',p2.alive.toFixed(0),'mean',Shrimp.summary(p2).mean.toFixed(3),'vs',sm.mean.toFixed(3),'isPop',p2.isPop);
const g2={...grid,nx:20,nz:20,N:400,mask:new Uint8Array(400).fill(1)};const p3=Shrimp.load(JSON.parse(js),g2,11);console.log('reload other grid alive',p3.alive.toFixed(0));
// DO crash → deaths & organic
env.doL.fill(0.8);let dead=0,org=0;for(let i=0;i<30;i++){const o=Shrimp.stepSlice(pop,env,3600,0,1);dead+=o.dead;if(o.deadOrg)org+=o.deadOrg.length/2;}console.log('DO crash 30h dead',dead.toFixed(0),'organic cells',org,'stats',pop.stats.deadDO.toFixed(0));
