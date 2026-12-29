import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {register} from 'node:module';
const M=new URL('../../mirror/9/',import.meta.url).pathname;
register('data:text/javascript,'+encodeURIComponent(`export async function resolve(s,c,n){return s==='three'?{url:'${pathToFileURL(M+'vendor/three.module.min.js')}',shortCircuit:true}:n(s,c)} export async function load(u,c,n){const r=await n(u,{...c,format:u.endsWith('.js')?'module':c.format});return r}`));
const {buildBody}=await import(M+'js/body.js'), {Rig,POSES,BONES,run,fresh}=await import(M+'js/pose.js');
const D=JSON.parse(fs.readFileSync(M+'models/soldier.json')), bytes=s=>{const b=Buffer.from(s,'base64');return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
const d=D.fine,P=new Int16Array(bytes(d.p)),N=new Int8Array(bytes(d.n)),U=new Uint16Array(bytes(d.uv)),S=new Uint8Array(bytes(d.b)),I=new Uint16Array(bytes(d.i)),w=buildBody(1);
const pos=[],nor=[],uv=[],col=[],bone=[],idx=[...I];
for(let i=0;i<d.v;i++){pos.push([P[i*3]/32767,P[i*3+1]/32767,P[i*3+2]/32767]);nor.push([N[i*3]/127,N[i*3+1]/127,N[i*3+2]/127]);uv.push([U[i*2]/65535,U[i*2+1]/65535]);col.push([1,1,1,S[i*4+3]/255]);bone.push([S[i*4],S[i*4+1],S[i*4+2]/255,0])}
const at=new Map();for(let i=0;i<w.position.length/3;i++)if(w.bone[i*4+3]>0){at.set(i,pos.length);const q=(a,n)=>Array.from(a.slice(i*n,i*n+n));pos.push(q(w.position,3));nor.push(q(w.normal,3));uv.push([-1,-1]);col.push(q(w.color,4));bone.push(q(w.bone,4))}
for(let i=0;i<w.index.length;i+=3)if(at.has(w.index[i]))idx.push(at.get(w.index[i]),at.get(w.index[i+1]),at.get(w.index[i+2]));
const rig=new Rig(D.joints,w.grips),out={};
const poses={aim:[POSES.aim,0],kneel:[POSES.kneel,0],ready:[POSES.ready,0],tube:[POSES.tube,1],prone:[POSES.prone,2],run0:[run(fresh(),.1,1,0),0],run1:[run(fresh(),.55,1,.3),0]};
for(const [k,[v0,kind]] of Object.entries(poses)){const v=v0||POSES.aim, m=new Float32Array(BONES*12);rig.solve(v,m,0,0,0,0,0,1,kind);
 const o=[],nn=[],keep=[];pos.forEach((p,i)=>{const b=bone[i],show=b[3]<.5||Math.abs(b[3]-1-(kind===2?3-1:kind))<.5;keep.push(show);const r=[],q=[];for(let j=0;j<3;j++){let s=0,t=0;for(const [B,g] of [[b[0],1-b[2]],[b[1],b[2]]]){const a=B*12+j*4;s+=g*(m[a]*p[0]+m[a+1]*p[1]+m[a+2]*p[2]+m[a+3]);t+=g*(m[a]*nor[i][0]+m[a+1]*nor[i][1]+m[a+2]*nor[i][2])}r.push(s);q.push(t)}o.push(r);nn.push(q)});
 out[k]={p:o,i:idx.filter((_,j)=>{const t=j-j%3;return keep[idx[t]]&&keep[idx[t+1]]&&keep[idx[t+2]]})}}
fs.writeFileSync(process.argv[2],JSON.stringify({uv,col,poses:out}));console.log(pos.length,Object.keys(out));
