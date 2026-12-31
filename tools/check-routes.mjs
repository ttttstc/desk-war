// Test physical clearance using the packed height map and the actual game grid.
// Nearest-open and A* both return useful partial answers on a blocked field.
// Here a lane must connect opposite deployment belts without either fallback.
import assert from 'node:assert/strict';
import { SCALES } from '../mirror/9/js/operations.js';
import { Field, originalDesk, tableScale } from '../mirror/9/js/field.js';
import { battlefields, table } from './battlefields.mjs';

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
const original=[...originalDesk.keys()].filter(id=>!selected.length||selected.includes(id));
const other=selected.filter(id=>!originalDesk.has(id));
for(const {id,s,scale} of (!selected.length||other.length?battlefields(other):[])){
  const lanes=[];
  for(const k of new Set([.8,1,1.25,...SCALES[s.domain||'land']])){
    const f=new Field(s,scale*k), r=audit(f,.56);
    assert.equal(r.lanes,3,id+' at '+k+'x needs three separate approaches');
    assert.deepEqual(r.good,[12,12],id+' has isolated spawns');
    if(id==='office'){
      // Sample the actual folder, phone and notebook, then the cup, stapler and mouse.
      for(const [x,z] of [[.34,-.185],[.1,.27],[-.30,.25]]){
        const p=f.idx(x/f.tank,z/f.tank);
        assert(f.h[p]>0 && f.roam(.56)[p], 'low surface unreachable at '+[x,z]);
      }
      for(const [x,z] of [[.099,-.149],[.192,.058],[-.1,-.129],[.416,.245]]){
        assert(f.wall[f.idx(x/f.tank,z/f.tank)],'missing obstruction at '+[x,z]);
      }
    }
    if(id==='cook'){
      for(const [x,z] of [[-.564,-.131],[-.556,-.062],[.055,.265],[.084,.343]]){
        assert(f.wall[f.idx(x/f.tank,z/f.tank)],'missing produce obstacle at '+[x,z]);
      }
    }
    lanes.push(r.lanes);
  }
  console.log(id,(scale*1000).toFixed(1)+'mm',lanes.join('/'));
}

for(const id of original){
  const s=table(id);
  const size=(k,fit)=>Math.round(tableScale(id,.072,k,fit)*1000);
  const min=size(SCALES.land[0],.72),max=size(SCALES.land[2],1);
  for(let mm=min;mm<=max;mm++){
    const size=mm/1000;
    const f=new Field(s,size),r=audit(f,.56);
    assert.equal(r.lanes,3,id+' at '+size+' needs three separate approaches');
    assert.deepEqual(r.good,[12,12],id+' at '+size+' has isolated spawns');
    assert(audit(f,.691).lanes>=2,id+' at '+size+' lacks an alternate heavy route');
  }
  console.log(id,min+'–'+max+'mm','three approaches, two heavy routes');
}
