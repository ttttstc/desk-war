// The deployable vehicles use the actual game decoder, including in CI.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { EQUIPMENT, NATIONS, gunPort } from '../mirror/9/js/arsenal.js';
import { unpackVehicle } from '../mirror/9/js/vehicle-packet.js';
import { TYPES } from '../mirror/9/js/battle.js';
import { WINGS } from '../mirror/9/js/fleet.js';
import { SHOP } from '../mirror/9/js/army.js';

const get=p=>readFile(new URL('../mirror/9/'+p,import.meta.url));
// Width and height from the first chunk of a WebP file (lossy, lossless or extended).
function webpSize(b){
  const kind=b.toString('ascii',12,16);
  if(kind==='VP8X')return [b.readUIntLE(24,3)+1,b.readUIntLE(27,3)+1];
  if(kind==='VP8L'){const v=b.readUInt32LE(21);return [(v&16383)+1,(v>>>14&16383)+1];}
  return [b.readUInt16LE(26)&16383,b.readUInt16LE(28)&16383];
}
const totals=[],triangles=[];
let previews=0;
// Track the new catalog separately so it cannot consume the earlier catalog's headroom.
const expansion=new Set('ztq15 plz05 m109a7 m1126 type10 type16 type99 sprut archer bmp3 type89 puma wiesel patriot type03 mamba z10 ka52 ah1s tigerhad tigeruht j35a j36 j16 j11b f15e f16c f15j f2a e767 j15t j35 fa18e kunming maya mogami lincoln kaga shandong'.split(' '));
const ledger=()=>({land:[0,0],sea:[0,0],air:[0,0]});
const support=new Set(['boxer','fennek','type19']);
const original=ledger(),extra=ledger(),vehicles=ledger();
for(const country of Object.keys(NATIONS)){
  assert(Object.values(EQUIPMENT).filter(item=>item.country===country).length>=3,country);
}
for(const id of new Set([...Object.keys(EQUIPMENT),...WINGS])){
  const item=EQUIPMENT[id];
  if(item) assert.equal(SHOP[id].cost,item.cost);
  else assert(Object.values(EQUIPMENT).some(x=>x.stats?.carrier===id||x.stats?.wingOptions?.includes(id)),id+' missing carrier');
  const budget=(support.has(id)?vehicles:expansion.has(id)?extra:original)[item?.domain || (WINGS.has(id)?'air':'land')];
  const compressed=await get('models/'+id+'.bin');
  const raw=gunzipSync(compressed);
  const model=unpackVehicle(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
  assert(model.meta.armory && model.emissive,id+' paint');
  const T=TYPES[id] || {air:1},{hull,turret,gun}=model.parts;
  assert(hull&&model.size.every(v=>v>.1&&v<(T.carrier?2.12:1.7)),id+' size');
  // Aircraft are one piece. A vehicle without a weapon still turns its aerials.
  if(T.air||T.carrier)assert(!turret&&!gun&&!item?.mount,id+' aircraft parts');
  else if(T.gun.kind==='none')assert(turret&&!gun&&!item.mount,id+' unarmed parts');
  else {
    assert(turret&&gun&&item.mount,id+' parts');
    const [tx,gx,y,len]=item.mount,P=model.pivots;
    assert(Math.abs(P.turret[0]-tx)<1e-6 && Math.abs(tx+gx-P.gun[0])<1e-6 &&
      Math.abs(y-P.gun[1])<1e-6 && Math.abs(len-model.meta.muzzle[0])<1e-6,id+' rig');
    const ports=Array.from({length:T.gun.n||1},(_,k)=>gunPort(id,k));
    if(T.alt)ports.push(gunPort(id,0,true));
    // A shot may not start inside the vehicle or away from it: every port lies on the gun part.
    const box=[0,1,2].map(a=>{let l=9,h=-9;for(let i=a;i<gun.p.length;i+=3){const v=gun.p[i]/32767*gun.ext;l=Math.min(l,v);h=Math.max(h,v);}return [l-.02,h+.02];});
    for(const [k,xyz] of ports.entries())assert(xyz.length===3 && (T.alt&&k===ports.length-1 || xyz.every((v,a)=>v>=box[a][0]&&v<=box[a][1])),id+' port '+k);
    const different=new Set(ports.map(v=>v.join(','))).size;
    if(['pgz09','gepard'].includes(id))assert.equal(different,2,id);
    if(['phl191','himars','pantsir','stormer'].includes(id))assert.equal(different,ports.length,id);
  }
  let faces=0;
  for(const p of Object.values(model.parts)){
    assert(p.n>0 && p.tris>0 && p.ext>0 && p.i.every(i=>i<p.n),id+' triangle indices');
    assert.equal(p.p.length,p.n*3);assert.equal(p.nr.length,p.n*4);assert.equal(p.uv.length,p.n*2);
    for(let j=0;j<p.nr.length;j+=4)assert(Math.abs(Math.hypot(...p.nr.subarray(j,j+3))-127)<2,id+' normals');
    faces+=p.tris;
  }
  // The wheels stand on the table; an aircraft hangs around its own centre.
  let low=9;for(let i=1;i<hull.p.length;i+=3)low=Math.min(low,hull.p[i]/32767*hull.ext);
  assert(T.air?low<0:T.ship?low<=.01&&low>-.12:Math.abs(low)<.02,id+' ground contact '+low);
  assert(faces<=32000&&faces>=(T.air?1000:T.ship?5500:10000),id+' triangles '+faces);
  triangles.push(faces);
  let bytes=compressed.length;
  for(const suffix of ['a','m','n','preview']){
    const image=await get(suffix==='preview'?'ui/armory/'+id+'.webp':'models/'+id+'_'+suffix+'.webp');
    assert.equal(image.toString('ascii',8,12),'WEBP',id+' '+suffix);
    assert.deepEqual(webpSize(image),{a:[1024,1024],n:[1024,1024],m:[512,512],preview:[480,320]}[suffix],id+' '+suffix+' pixels');
    if(suffix==='preview'){previews+=image.length;budget[1]+=image.length;}
    else bytes+=image.length;
  }
  // Count transferred bytes on disk. No assumed CDN or HTTP compression.
  assert(bytes<=450*1024,id+' exceeds 450 KiB');
  budget[0]+=bytes; totals.push(bytes);
}
const sum=totals.reduce((a,b)=>a+b,0);
for(const [domain,[size,shop]] of Object.entries(original)){
  assert(shop<=720*1024,domain+' shop thumbnails exceed 720 KiB');
  assert(size+shop<=12*1024*1024,domain+' armory exceeds 12 MiB');
}
const added=Object.values(extra).flat().reduce((a,b)=>a+b,0);
for(const [domain,[size,shop]] of Object.entries(extra)){
  assert(shop<=410*1024,domain+' expansion thumbnails exceed 410 KiB');
  assert(size+shop<=6*1024*1024,domain+' expansion exceeds 6 MiB');
}
assert(added<=11*1024*1024,'expansion exceeds 11 MiB');
const supportSize=vehicles.land[0]+vehicles.land[1];
assert(supportSize<=1.2*1024*1024,'support vehicles and previews exceed 1.2 MiB');
assert(sum+previews-added-supportSize<21*1024*1024,'original national armory exceeds 21 MiB');
const mib=n=>(n/1048576).toFixed(2),kib=n=>Math.round(n/1024);
console.log(totals.length+' 款装备解码通过，单款 '+kib(Math.min(...totals))+'–'+kib(Math.max(...totals))+
  ' KiB，'+Math.min(...triangles)+'–'+Math.max(...triangles)+' 个三角形，模型与贴图共 '+mib(sum)+
  ' MiB，缩略图 '+kib(previews)+' KiB，合计 '+mib(sum+previews)+' MiB');
