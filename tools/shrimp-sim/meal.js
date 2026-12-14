const E=require('./pop_engine.js');const S=require(require('path').join(__dirname, '../../public/shrimp.js'));
const nx=50,nz=50,N=nx*nz,mask=new Uint8Array(N).fill(1);const grid={nx,nz,x0:-25,z0:-25,cs:1,N,mask};
const n=24000;
// individual
{const p=S.create({n,strain:'cpf',w0:1.5,seed:5,grid});const nS=20;p.slices=nS;p.lastT.fill(0);const doL=new Float32Array(N).fill(6.5),feed=new Float32Array(N);
 [[12,12],[38,12]].forEach(([sx,sz])=>{for(let dx=-5;dx<=5;dx++)for(let dz=-5;dz<=5;dz++)if(dx*dx+dz*dz<=25)feed[(sz+dz)*nx+sx+dx]+=40;});
 const env0={depth:1.2,floatFeed:false,tox:0,grid,doL,feed,T:30,sal:0,pH:7.6,nh3:0.02,no2:0.1,ca:80,mg:30,alk:97,protein:0.38,nat:0.05,risk:0,dmm:1.0,fouling:0.2,kcan:1e-9};let t=0,out=[];
 for(let s=0;s<8;s++){t+=1800;const env=Object.assign({},env0,{hour:8,cellN:p.envCellN,cellD:p.envCellD,cellP:p.envCellP,scarL:p.envScarL});for(let k=0;k<nS;k++){const dts=Math.min(7200,t-p.lastT[k]);if(dts<120)continue;S.stepSlice(p,env,dts,k,nS);p.lastT[k]+=dts;p.envCellN=env.cellN;p.envCellD=env.cellD;p.envCellP=env.cellP;p.envScarL=env.scarL;}
  let near=0;for(let i=0;i<n;i++){if(!p.ok[i])continue;const cx=Math.round(p.x[i]+25),cz=Math.round(p.z[i]+25);if(Math.hypot(cx-12,cz-12)<=6||Math.hypot(cx-38,cz-12)<=6)near++;}out.push('t'+(s+1)*0.5+'h fed '+Math.round(p.stats.fed)+'g near '+near);}
 console.log('INDIVIDUAL:',out.join(' | '));}
// pop
{const P=E.create({grid,n,w0:1.5,strain:'cpf',K:3,G:6});const doL=new Float32Array(N).fill(6.5),feed=new Float32Array(N);
 [[12,12],[38,12]].forEach(([sx,sz])=>{for(let dx=-5;dx<=5;dx++)for(let dz=-5;dz<=5;dz++)if(dx*dx+dz*dz<=25)feed[(sz+dz)*nx+sx+dx]+=40;});let out=[];
 for(let s=0;s<8;s++){const env={T:30,sal:0,pH:7.6,nh3:0.02,no2:0.1,tox:0,nat:0.05,dmm:1.0,doL,feed};E.step(P,env,1800);
  let near=0;for(let c=0;c<N;c++){const cx=c%nx,cz=(c/nx)|0;if(Math.hypot(cx-12-25+25-0,0)>999)continue;}
  for(let c=0;c<N;c++){const cx=c%nx,cz=(c/nx)|0;if(Math.hypot(cx-37,cz-37)<=6)continue; if(Math.hypot(cx-37,cz-37)>=0){}}
  for(let c=0;c<N;c++){const cx=c%nx,cz=(c/nx)|0;if(Math.hypot(cx-12,cz-12)<=6||Math.hypot(cx-38,cz-12)<=6){for(let k=0;k<3;k++)for(let j=0;j<6;j++)near+=P.cnt[(c*3+k)*6+j];}}
  out.push('t'+(s+1)*0.5+'h fed '+Math.round(P.stats.fed)+'g near '+Math.round(near));}
 console.log('POPULATION:',out.join(' | '));}
