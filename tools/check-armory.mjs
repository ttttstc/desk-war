// The deployable vehicles use the actual game decoder, including in CI.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { EQUIPMENT, NATIONS, gunPort } from '../mirror/9/js/arsenal.js';
import { unpackVehicle } from '../mirror/9/js/vehicle-packet.js';
import { TYPES } from '../mirror/9/js/battle.js';
import { SHOP } from '../mirror/9/js/army.js';

const get=p=>readFile(new URL('../mirror/9/'+p,import.meta.url));
const totals=[],triangles=[];
let previews=0;
for(const country of Object.keys(NATIONS)){
  assert(Object.values(EQUIPMENT).filter(item=>item.country===country).length>=3,country);
}
for(const [id,item] of Object.entries(EQUIPMENT)){
  assert.equal(SHOP[id].cost,item.cost);
  const compressed=await get('models/'+id+'.bin');
  const raw=gunzipSync(compressed);
  const model=unpackVehicle(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
  assert(model.meta.armory && model.emissive,id+' paint');
  const [tx,gx,y,len]=item.mount;
  const {turret,gun}=model.pivots;
  assert(Math.abs(turret[0]-tx)<1e-6 && Math.abs(tx+gx-gun[0])<1e-6 &&
    Math.abs(y-gun[1])<1e-6 && Math.abs(len-model.meta.muzzle[0])<1e-6,id+' rig');
  const ports=Array.from({length:TYPES[id].gun.n||1},(_,k)=>gunPort(id,k));
  for(const xyz of ports)assert(xyz.length===3&&xyz.every(Number.isFinite),id+' port');
  const different=new Set(ports.map(v=>v.join(','))).size;
  if(['pgz09','gepard'].includes(id))assert.equal(different,2,id);
  if(['phl191','himars','pantsir','stormer'].includes(id))assert.equal(different,ports.length,id);
  let faces=0;
  for(const p of Object.values(model.parts)){
    assert(p.n>0 && p.tris>0 && p.ext>0 && p.i.every(i=>i<p.n),id+' triangle indices');
    assert.equal(p.p.length,p.n*3);assert.equal(p.nr.length,p.n*4);assert.equal(p.uv.length,p.n*2);
    for(let j=0;j<p.nr.length;j+=4)assert(Math.abs(Math.hypot(...p.nr.subarray(j,j+3))-127)<2,id+' normals');
    faces+=p.tris;
  }
  triangles.push(faces);
  let bytes=compressed.length;
  for(const suffix of ['a','m','n','preview']){
    const image=await get(suffix==='preview'?'ui/armory/'+id+'.webp':'models/'+id+'_'+suffix+'.webp');
    assert.equal(image.toString('ascii',8,12),'WEBP',id+' '+suffix);
    if(suffix==='preview')previews+=image.length;
    else bytes+=image.length;
  }
  // Count transferred bytes on disk. No assumed CDN or HTTP compression.
  assert(bytes<=350*1024,id+' exceeds 350 KiB');
  totals.push(bytes);
}
const sum=totals.reduce((a,b)=>a+b,0);
assert(previews<=512*1024,'shop thumbnails exceed 512 KiB');
assert(sum+previews<=6.25*1024*1024,'national armory exceeds 6.25 MiB');
const mib=n=>(n/1048576).toFixed(2),kib=n=>Math.round(n/1024);
console.log(totals.length+' 款装备解码通过，单款 '+kib(Math.min(...totals))+'–'+kib(Math.max(...totals))+
  ' KiB，'+Math.min(...triangles)+'–'+Math.max(...triangles)+' 个三角形，模型与贴图共 '+mib(sum)+
  ' MiB，缩略图 '+kib(previews)+' KiB，合计 '+mib(sum+previews)+' MiB');
