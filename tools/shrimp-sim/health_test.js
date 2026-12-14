// ขั้น 3: ทดสอบสุขภาพ/ตายจากค่าน้ำ (ไม่ให้อาหาร ไม่มีกินกันเอง เพื่อเห็นผลน้ำล้วนๆ) — env: SC=ชื่อสถานการณ์
const E=require('./pop_engine.js');const S=require('../../public/shrimp.js');
const nx=20,nz=20,N=nx*nz,mask=new Uint8Array(N).fill(1);const grid={nx,nz,x0:-10,z0:-10,cs:1,N,mask};
const SC={ปกติ:{},'DO 3.0':{doL:3.0},'DO 2.0':{doL:2.0},'DO 1.0':{doL:1.0},'DO 0.5':{doL:0.5},'ร้อน 35':{T:35},'ร้อน 37':{T:37},'หนาว 20':{T:20},'แอมโมเนีย 0.5':{nh3:0.5},'แอมโมเนีย 1.5':{nh3:1.5},'ไนไตรท์ 8':{no2:8},'pH 6.0':{pH:6.0},'สารพิษ 0.5':{tox:0.5},'โรค 0.4':{disease:0.4},'โรค 1.0':{disease:1.0}};
const hrs=[6,24,72];
for(const [name,o] of Object.entries(SC)){const P=E.create({grid,n:60000,w0:5,strain:'cpf',K:3,G:6,R:0});const doL=new Float32Array(N).fill(o.doL??6.5),feed=new Float32Array(N);const env={T:o.T??30,sal:0,pH:o.pH??7.6,nh3:o.nh3??0.02,no2:o.no2??0.1,tox:o.tox||0,disease:o.disease||0,nat:0.3,dmm:1,doL,feed};
 const out=[];let h=0;for(const H of hrs){while(h<H){E.step(P,env,1800);E.step(P,env,1800);h++;}const sm=E.summary(P);out.push(H+'ชม. ตาย '+(100-sm.alive/600).toFixed(1)+'%');}
 const kk=[0,1,2].map(k=>{let n=0;for(let c=0;c<N;c++)for(let s=0;s<3;s++)for(let j=0;j<6;j++)n+=P.cnt[(((c*3+k)*3+s)*6+j)];return(100-n/200).toFixed(0)});
 console.log(name.padEnd(14),out.join(' | '),'| ตาย% แยกกลุ่มทนน้อย→ทนมาก (72ชม.):',kk.join('/'));}
