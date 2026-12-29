import * as THREE from 'three';

// Rasterise the topmost triangle at each sample. Looking at vertices alone
// misses broad flat roofs and puts the mount on aerials and thin rails.
export function roofMount(part,cab) {
  const {g,ext}=part, {min,max}=g.boundingBox, p=g.attributes.position;
  const nx=35,nz=25,top=new Float32Array(nx*nz).fill(-Infinity);
  const sx=(max.x-min.x)/(nx-1),sz=(max.z-min.z)/(nz-1);
  if(sx<=0||sz<=0)return null;
  const at=(i,v)=>{
    const j=g.index?g.index.getX(i):i;
    v.set((p.getX(j)-min.x)/sx,p.getY(j)*ext,(p.getZ(j)-min.z)/sz);
  };
  const a=new THREE.Vector3(),b=a.clone(),c=a.clone();
  for(let i=0,n=g.index?.count??p.count;i<n;i+=3){
    at(i,a);at(i+1,b);at(i+2,c);
    const dx=b.x-a.x,dz=b.z-a.z,ex=c.x-a.x,ez=c.z-a.z,det=dx*ez-ex*dz;
    if(Math.abs(det)<1e-6)continue;
    const l=Math.ceil(Math.min(a.x,b.x,c.x)),r=Math.max(a.x,b.x,c.x);
    const t=Math.ceil(Math.min(a.z,b.z,c.z)),end=Math.max(a.z,b.z,c.z);
    for(let j=t;j<=end;j++)for(let k=l;k<=r;k++){
      const x=k-a.x,z=j-a.z,u=(x*ez-z*ex)/det,v=(z*dx-x*dz)/det;
      if(u<-.0001||v<-.0001||u+v>1.0001)continue;
      const q=j*nx+k;
      top[q]=Math.max(top[q],a.y+(b.y-a.y)*u+(c.y-a.y)*v);
    }
  }
  const rx=Math.min(5,Math.max(1,Math.round(.039/(sx*ext))));
  const rz=Math.min(5,Math.max(1,Math.round(.039/(sz*ext))));
  let best=null,score=-Infinity;
  for(let j=rz;j<nz-rz;j++)for(let i=rx;i<nx-rx;i++){
    const y=top[j*nx+i];if(!Number.isFinite(y))continue;
    let level=0,higher=0;
    for(const dx of [-rx,0,rx])for(const dz of [-rz,0,rz]){
      const diff=top[(j+dz)*nx+i+dx]-y;
      if(Math.abs(diff)<.024)level++;
      higher=Math.max(higher,diff);
    }
    const stable=level/9,near=Math.abs(i/(nx-1)-(cab?.78:.4));
    const s=y*.46+.19*stable-.17*near-.3*higher;
    if(s>score){best=[(min.x+i*sx)*ext,y,(min.z+j*sz)*ext];score=s;}
  }
  return best;
}

// Keep the extreme mesh vertices along the axes, edges and corners of a cube.
// A long detached gun then lands on its barrel or turret, not an empty corner
// of their combined bounding box. These offsets stay in rigid-body space.
const directions=[];
for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)
  if(x||y||z)directions.push(new THREE.Vector3(x,y,z));
export function contactPoints(root){
  root.updateWorldMatrix(true,true);
  const inv=root.matrixWorld.clone().invert(),mat=new THREE.Matrix4(),v=new THREE.Vector3();
  const out=directions.map(()=>new THREE.Vector3()),dist=new Float32Array(out.length).fill(-Infinity);
  root.traverseVisible(mesh=>{
    const g=mesh.geometry;
    if(!mesh.isMesh||!g.attributes.position)return;
    mat.multiplyMatrices(inv,mesh.matrixWorld);
    const p=g.attributes.position, n=g.index?.count??p.count;
    const step=Math.ceil(n/3000);
    for(let i=0;i<n;i+=step){
      v.fromBufferAttribute(p,g.index?g.index.getX(i):i).applyMatrix4(mat).multiply(root.scale);
      for(let k=0;k<out.length;k++){
        const d=v.dot(directions[k]);
        if(d>dist[k]){dist[k]=d;out[k].copy(v);}
      }
    }
  });
  if(!Number.isFinite(dist[0]))return null;
  return out.filter((v,i)=>!out.some((q,j)=>j<i&&v.distanceToSquared(q)<.000004));
}
