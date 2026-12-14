const E=require('./pop_engine.js');
const nx=50,nz=50,N=nx*nz,mask=new Uint8Array(N).fill(1);const grid={nx,nz,x0:-25,z0:-25,cs:1,N,mask};
const n=+process.argv[2]||60000,w0=1.5,days=+process.argv[3]||1,APP=+(process.env.APP||1),FR=5,NAT=0.05,K=+(process.env.K||3),G=+(process.env.G||6);
const S=require(require('path').join(__dirname, '../../public/shrimp.js'));
const P=E.create({grid,n,w0,strain:'cpf',K,G});
const feed=new Float32Array(N),doL=new Float32Array(N).fill(6.5);
const spots=[[12,12],[38,12],[12,38],[38,38]];const disk=[];for(let dx=-FR;dx<=FR;dx++)for(let dz=-FR;dz<=FR;dz++)if(dx*dx+dz*dz<=FR*FR)disk.push([dx,dz]);
let given=0;const t0=Date.now();
for(let day=0;day<days;day++){for(let h=0;h<24;h++){
 if([6,10,14,18].includes(h)){const sm=E.summary(P);const kg=S.appetite('cpf',sm.mean)*sm.alive/1000/4*APP;given+=kg;spots.forEach(([sx,sz])=>disk.forEach(([dx,dz])=>{feed[(sz+dz)*nx+sx+dx]+=kg*1000/4/disk.length;}));}
 for(let s2=0;s2<2;s2++){const env={T:30,sal:0,pH:7.6,nh3:0.02,no2:0.1,tox:0,nat:NAT,dmm:1.0,doL,feed};E.step(P,env,1800);for(let c=0;c<N;c++)feed[c]*=Math.exp(-1800/(6*3600));}}
 const sm=E.summary(P);console.log('POP d'+(day+1),'alive',Math.round(sm.alive),'w',sm.mean.toFixed(3),'hungry',sm.hungry.toFixed(2),'eaten',(P.stats.fed/1000).toFixed(1)+'kg/'+given.toFixed(1)+'given','ADG',((sm.mean-w0)/(day+1)).toFixed(3),'time',((Date.now()-t0)/1000).toFixed(1)+'s');}
