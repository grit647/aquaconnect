const E=require('./pop_engine.js');const S=require('../../public/shrimp.js');
const nx=50,nz=50,N=nx*nz,mask=new Uint8Array(N).fill(1);const grid={nx,nz,x0:-25,z0:-25,cs:1,N,mask};
const w0=1.5,A=S.appetite('cpf',w0);const n=Math.round(10000/A);const P=E.create({grid,n,w0,strain:'cpf',K:3,G:6});const feed=new Float32Array(N),doL=new Float32Array(N).fill(6.5);
const spots=[[12,12],[38,12],[12,38],[38,38]],FR=5,disk=[];for(let dx=-FR;dx<=FR;dx++)for(let dz=-FR;dz<=FR;dz++)if(dx*dx+dz*dz<=FR*FR)disk.push([dx,dz]);
for(let step=0;step<20;step++){const hh=step*0.5;if(hh===6)spots.forEach(([sx,sz])=>disk.forEach(([dx,dz])=>{feed[(sz+dz)*nx+sx+dx]+=5000/4/disk.length;}));
 const env={T:30,sal:0,pH:7.6,nh3:0.02,no2:0.1,tox:0,nat:0,dmm:1.0,doL,feed};E.step(P,env,1800);for(let c=0;c<N;c++)feed[c]*=Math.exp(-1800/(6*3600));
 if(hh>=6){let fl=0,cf=0,hf=0,hm=0,hall=0,bsum=0,tm=0;for(let c=0;c<N;c++){fl+=feed[c];if(feed[c]>0.02)cf++;for(let k=0;k<3;k++)for(let j=0;j<6;j++){const m=P.cnt[(c*3+k)*6+j];tm+=m;bsum+=m*P.cen[j];if(P.cen[j]<0.7){hall+=m;if(feed[c]>0.02)hf+=m;}}}
  console.log((hh+0.5)+'h feed left',(fl/1000).toFixed(2),'kg cells>FM',cf,'hungryMass',Math.round(hall),'hungry@food',Math.round(hf),'mean b',(bsum/tm).toFixed(3),'fed',(P.stats.fed/1000).toFixed(2));}}
