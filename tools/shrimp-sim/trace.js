const E=require('./pop_engine.js');const S=require(require('path').join(__dirname, '../../public/shrimp.js'));
const nx=50,nz=50,N=nx*nz,mask=new Uint8Array(N).fill(1);const grid={nx,nz,x0:-25,z0:-25,cs:1,N,mask};
const n=60000,w0=1.5,K=3,G=6,FR=5;const P=E.create({grid,n,w0,strain:'cpf',K,G});const feed=new Float32Array(N),doL=new Float32Array(N).fill(6.5);
const spots=[[12,12],[38,12],[12,38],[38,38]];const disk=[];for(let dx=-FR;dx<=FR;dx++)for(let dz=-FR;dz<=FR;dz++)if(dx*dx+dz*dz<=FR*FR)disk.push([dx,dz]);
let lastFed=0;
for(let day=0;day<2;day++)for(let h=0;h<24;h++){let giv=0;
 if([6,10,14,18].includes(h)){const sm=E.summary(P);const kg=S.appetite('cpf',sm.mean)*sm.alive/1000/4;giv=kg;spots.forEach(([sx,sz])=>disk.forEach(([dx,dz])=>{feed[(sz+dz)*nx+sx+dx]+=kg*1000/4/disk.length;}));}
 for(let s2=0;s2<2;s2++){const env={T:30,sal:0,pH:7.6,nh3:0.02,no2:0.1,tox:0,nat:0.05,dmm:1.0,doL,feed};E.step(P,env,1800);for(let c=0;c<N;c++)feed[c]*=Math.exp(-1800/(6*3600));}
 if(h%2===0||giv){let hm=0,tm=0,im=0,gs=0;for(let c=0;c<N;c++)for(let k=0;k<K;k++)for(let j=0;j<G;j++){const i=(c*K+k)*G+j,m=P.cnt[i];tm+=m;gs+=m*P.cen[j];im+=P.mI[i];if(P.cen[j]<0.7)hm+=m;}let fs=0;for(let c=0;c<N;c++)fs+=feed[c];
 console.log('d'+(day+1)+' h'+h,'given',giv.toFixed(2),'eaten+',((P.stats.fed-lastFed)/1000).toFixed(2),'feed left',(fs/1000).toFixed(2),'hungryMass',(hm/tm*100).toFixed(0)+'%','meanGut',(gs/tm).toFixed(2),'meanIng',(im/tm).toFixed(3));lastFed=P.stats.fed;}}
