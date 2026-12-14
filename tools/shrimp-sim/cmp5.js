const E=require('./pop_engine.js');const S=require('../../public/shrimp.js');
const DTS=+(process.env.DTS||1800),CS=+(process.env.CS||1),nx=Math.round(50/CS),nz=nx,N=nx*nz,mask=new Uint8Array(N).fill(1);const grid={nx,nz,x0:-25,z0:-25,cs:CS,N,mask};
const n=+process.argv[2]||60000,w0=1.5,days=+process.argv[3]||3,APP=+(process.env.APP||1),FR=Math.max(1,Math.round(5/CS)),NAT=+(process.env.NAT||0.05),K=3,G=6,ration=process.env.RATION!==undefined?+process.env.RATION:null;
const P=E.create({grid,n,w0,strain:'cpf',K,G,R:+(process.env.R||2)});const feed=new Float32Array(N),doL=new Float32Array(N).fill(6.5);
const spots=[[12,12],[38,12],[12,38],[38,38]].map(([a,b])=>[Math.round(a/CS),Math.round(b/CS)]);const disk=[];for(let dx=-FR;dx<=FR;dx++)for(let dz=-FR;dz<=FR;dz++)if(dx*dx+dz*dz<=FR*FR)disk.push([dx,dz]);
let given=0;const t0=Date.now();
for(let day=0;day<days;day++){for(let h=0;h<24;h++){
 if(ration!==0&&[6,10,14,18].includes(h)){const sm=E.summary(P);const kg=ration!=null?ration/4:S.appetite('cpf',sm.mean)*sm.alive/1000/4*APP;given+=kg;spots.forEach(([sx,sz])=>disk.forEach(([dx,dz])=>{feed[(sz+dz)*nx+sx+dx]+=kg*1000/4/disk.length;}));}
 for(let s2=0;s2<Math.round(3600/DTS);s2++){const env={T:30,sal:0,pH:7.6,nh3:0.02,no2:0.1,tox:0,nat:NAT,dmm:1.0,doL,feed};E.step(P,env,DTS);for(let c=0;c<N;c++)feed[c]*=Math.exp(-DTS/(6*3600));}}
 const sm=E.summary(P);console.log('POP d'+(day+1),'alive',(sm.alive/n*100).toFixed(1)+'%','w',sm.mean.toFixed(3),'hungry',sm.hungry.toFixed(2),'soft',(sm.soft*100).toFixed(1)+'%','pre',(sm.pre*100).toFixed(1)+'%','eaten',(P.stats.fed/1000).toFixed(1)+'kg/'+given.toFixed(1),'ADG',((sm.mean-w0)/(day+1)).toFixed(3),'cannibal',Math.round(P.stats.deadEaten),'time',((Date.now()-t0)/1000).toFixed(1)+'s');}
