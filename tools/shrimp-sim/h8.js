const S=require(process.env.SH||require('path').join(__dirname, '../../public/shrimp.js'));
const nx=50,nz=50,N=nx*nz,mask=new Uint8Array(N).fill(1);const grid={nx,nz,x0:-25,z0:-25,cs:1,N,mask};
const n=+process.argv[2]||60000,w0=+process.argv[3]||1.5,days=+process.argv[4]||3, ration=process.env.RATION?+process.env.RATION:null, ratioApp=+(process.env.APP||1);
const FR=+(process.env.FR||5), NAT=+(process.env.NAT||0.05), KC=+(process.env.KCAN||0.003);
const p=S.create({n,strain:'cpf',w0,seed:5,grid}); const nS=Math.max(1,Math.ceil(n/1200)); p.slices=nS; p.lastT.fill(0);
const doL=new Float32Array(N).fill(6.5), feed=new Float32Array(N), refuge=new Float32Array(N);
for(let c=0;c<N;c++){const x=c%nx-25,z=((c/nx)|0)-25;refuge[c]=process.env.REF?Math.max(0,1-Math.hypot(x,z)/25):0;}
const env0={depth:1.2,floatFeed:false,tox:0,grid,doL,feed,T:30,sal:0,pH:7.6,nh3:0.02,no2:0.1,ca:80,mg:30,alk:97,protein:0.38,nat:NAT,risk:0,dmm:1.0,fouling:0.2,kcan:KC};
if(process.env.REF)env0.refuge=refuge;
const spots=[[12,12],[38,12],[12,38],[38,38]]; const disk=[];for(let dx=-FR;dx<=FR;dx++)for(let dz=-FR;dz<=FR;dz++)if(dx*dx+dz*dz<=FR*FR)disk.push([dx,dz]);
let t=0,given=0,lastEaten=0; const rowsOut=[];
for(let day=0;day<days;day++){for(let h=0;h<24;h++){
  if(ration!==0&&[6,10,14,18].includes(h)){const sm=S.summary(p);const kg=(ration!=null?ration/4:S.appetite('cpf',sm.mean)*sm.alive/1000/4*ratioApp);given+=kg;spots.forEach(([sx,sz])=>disk.forEach(([dx,dz])=>{feed[(sz+dz)*nx+sx+dx]+=kg*1000/4/disk.length;}));}
  for(let s2=0;s2<2;s2++){t+=1800;const env=Object.assign({},env0,{hour:h,cellN:p.envCellN,cellD:p.envCellD,cellP:p.envCellP,scarL:p.envScarL});
    for(let k=0;k<nS;k++){const dts=Math.min(7200,t-p.lastT[k]);if(dts<120)continue;S.stepSlice(p,env,dts,k,nS);p.lastT[k]+=dts;p.envCellN=env.cellN;p.envCellD=env.cellD;p.envCellP=env.cellP;p.envScarL=env.scarL;}
    for(let c=0;c<N;c++)feed[c]*=Math.exp(-1800/(6*3600));}
 }
 if(day===0&&process.env.TRACE){} const sm=S.summary(p),st=p.stats;rowsOut.push(`d${day+1} alive ${(sm.alive/n*100).toFixed(1)}% w ${sm.mean.toFixed(2)} hungry ${sm.hungry.toFixed(2)} eaten ${(st.fed/1000).toFixed(1)}kg/${given.toFixed(1)}given dead ${st.dead} (eaten ${st.deadEaten} starve ${st.deadStarve} nat ${st.deadNat||0})`);}
rowsOut.forEach(r=>console.log(r));const sm=S.summary(p);console.log('ADG',((sm.mean-w0)/days).toFixed(3),'eaten% of given',given?(p.stats.fed/1000/given*100).toFixed(0):'-','diag',JSON.stringify(p.diag));
