// Test physical clearance using the packed height map and the actual game grid.
// Nearest-open and A* both return useful partial answers on a blocked field.
// Here a lane must connect opposite deployment belts without either fallback.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { Field, deskTank } from '../mirror/9/js/field.js';
import { layout,CAMPAIGNS } from '../mirror/9/js/campaigns.js';
import { campaignSurface } from '../mirror/9/js/terrain.js';

const desks=['office','dorm','cook','repair','parcels'];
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
function audit(f,radius){
  const {nx,nz,dist,wall,cell}=f,n=nx*nz;
  const spawns=f.spawns(12,[0,9]), [ax,az]=f.axis;
  const along=Float32Array.from(dist,(_,p)=>f.cx(p)*ax+f.cz(p)*az);
  const connected=f.roam(radius);
  const open=Uint8Array.from(dist,(v,p)=>Number(connected[p] && !wall[p] && v>=radius));

  let min=Infinity,max=-Infinity;
  for(let p=0;p<n;p++)if(open[p]){min=Math.min(min,along[p]);max=Math.max(max,along[p]);}
  const cut=t=>min+t*(max-min);
  const q=new Int32Array(n),prev=new Int32Array(n);
  function cross(){
    let a=0,end=0;
    prev.fill(-1);
    for(let i=0;i<n;i++)if(open[i]&&along[i]<cut(.16)){
      q[end++]=i;prev[i]=i;
    }
    while(a<end){
      let p=q[a++];
      if(along[p]>cut(.84)){
        const line=[p];
        while(prev[p]!==p)line.push(p=prev[p]);
        return line;
      }
      for(const i of [p-1,p+1,p+nx,p-nx]){
        if(open[i] && prev[i]===-1 && Math.abs(i%nx-p%nx)<=1){prev[i]=p;q[end++]=i;}
      }
    }
  }
  const paths=[];
  while(paths.length<3){
    const path=cross();
    if(!path)break;
    paths.push(path);
    const gap=Math.ceil(1.32/cell);
    // The next track cannot use the first one's centreline or its shoulders.
    for(const p of path)if(along[p]>cut(.25)&&along[p]<cut(.75)){
      for(let j=-gap;j<=gap;j++)for(let i=-gap;i<=gap;i++){
        if(i*i+j*j<=gap*gap&&p%nx+i>=0&&p%nx+i<nx)open[p+i+j*nx]=0;
      }
    }
  }

  const good=spawns.map(side=>side.filter(([x,z])=>connected[f.idx(x,z)]).length);
  return {lanes:paths.length,good};
}
const selected=process.argv.slice(2);
for(const id of [...desks,...CAMPAIGNS.map(o=>o.id)]){
  if(selected.length && !selected.includes(id))continue;
  const s=desks.includes(id)?table(id):campaignSurface(layout(id));
  const scale=s.tank??deskTank.get(id);
  const lanes=[];
  for(const k of [.8,1,1.25]){
    const f=new Field(s,scale*k), r=audit(f,.56);
    assert.equal(r.lanes,3,id+' at '+k+'x needs three separate approaches');
    assert.deepEqual(r.good,[12,12],id+' has isolated spawns');
    if(id==='office'){
      // Sample the actual folder, phone and notebook, then the cup, stapler and mouse.
      for(const [x,z] of [[.34,-.185],[.1,.27],[-.30,.25]]){
        const p=f.idx(x/f.tank,z/f.tank);
        assert(f.h[p]>0 && f.roam(.56)[p], 'low surface unreachable at '+[x,z]);
      }
      for(const [x,z] of [[.099,-.149],[.192,.058],[-.1,-.129]]){
        assert(f.wall[f.idx(x/f.tank,z/f.tank)],'missing obstruction at '+[x,z]);
      }
    }
    lanes.push(r.lanes);
  }
  console.log(id,(scale*1000).toFixed(1)+'mm',lanes.join('/'));
}
