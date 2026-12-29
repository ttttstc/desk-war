import fs from 'node:fs';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { deskTank } from '../mirror/9/js/field.js';
import { layout,CAMPAIGNS } from '../mirror/9/js/campaigns.js';
import { campaignSurface } from '../mirror/9/js/terrain.js';

const desks=[...deskTank.keys()];
function table(id){
  const dir=new URL('../mirror/9/tables/'+id+'/',import.meta.url);
  const j=JSON.parse(fs.readFileSync(new URL('table.json',dir)));
  const bytes=fs.readFileSync(new URL('shape.bin',dir));
  const b=j.compression==='gzip'?gunzipSync(bytes):bytes;
  const [nx,nz,cell]=j.field;
  const tris=j.add.tris+j.tab.cleari[1]/3;
  assert(tris<=60000,id+' has '+tris+' new triangles');
  const column=(k,T)=>new T(b.buffer,b.byteOffset+j.tab[k][0],j.tab[k][1]);
  if(j.tab.h[2]!=='<i2'||j.tab.on[2]!=='|u1')throw Error('unexpected field format');
  return {nx,nz,cell,origin:[(1-nx)*cell/2,(1-nz)*cell/2],table:id,
    mask:column('on',Uint8Array),height:Float32Array.from(column('h',Int16Array),x=>x/10000)};
}

export function* battlefields(selected){
  const ids=[...desks,...CAMPAIGNS.map(o=>o.id)];
  for(const name of selected)assert(ids.includes(name),'unknown map '+name);
  for(const id of ids){
    if(selected.length&&!selected.includes(id))continue;
    const s=deskTank.has(id)?table(id):campaignSurface(layout(id));
    yield {id,s,scale:s.tank??deskTank.get(id)};
  }
}
