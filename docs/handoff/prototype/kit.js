// Small parts for interiors: bevelled slabs, lofted skins, turned knobs and
// printed legends, merged into one mesh for each material.
import * as T from 'three';

const wrap=(i,n)=>((i%n)+n)%n;
/** a tiling height picture turned into normals and roughness; kind: leather, cloth or paint */
function grain(kind) {
  const N=256,h=new Float32Array(N*N);let s=kind.length*7919+13;
  const r=()=>(s=(s*16807)%2147483647)/2147483647;
  const octave=(n,k)=>{
    const v=Float32Array.from({length:n*n},r),f=t=>t*t*(3-2*t);
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){
      const a=x*n/N,b=y*n/N,i=a|0,j=b|0,u=f(a-i),w=f(b-j),q=(p,o)=>v[wrap(o,n)*n+wrap(p,n)];
      h[y*N+x]+=k*((q(i,j)*(1-u)+q(i+1,j)*u)*(1-w)+(q(i,j+1)*(1-u)+q(i+1,j+1)*u)*w);
    }
  };
  if(kind==='leather') {
    // Pebbles between creases: the distance to the nearest of scattered points.
    const n=26,P=Array.from({length:n*n},()=>[r(),r()]);
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){
      const a=x*n/N,b=y*n/N,i=a|0,j=b|0;let d0=9,d1=9;
      for(let v=-1;v<2;v++)for(let u=-1;u<2;u++){
        const p=P[wrap(j+v,n)*n+wrap(i+u,n)],d=Math.hypot(i+u+p[0]-a,j+v+p[1]-b);
        if(d<d0){d1=d0;d0=d;}else if(d<d1)d1=d;
      }
      h[y*N+x]=Math.min(.34,d1-d0)*2.2;
    }
    octave(64,.12);
  } else if(kind==='cloth') {
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){const a=Math.sin(x*Math.PI/4),b=Math.sin(y*Math.PI/4);h[y*N+x]=.5+.34*((x>>3)+(y>>3)&1?a*a:b*b);}
    octave(16,.3);octave(128,.2);
  } else {octave(64,.22);octave(128,.3);octave(8,.1);}
  const nd=new Uint8Array(N*N*4),rd=new Uint8Array(N*N*4),k=kind==='leather'?2.6:kind==='cloth'?2.2:.8;
  const rough=new Float32Array(N*N);rough.set(h);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++) {
    const o=(y*N+x)*4,q=(a,b)=>h[wrap(b,N)*N+wrap(a,N)];
    const dx=(q(x-1,y)-q(x+1,y))*k,dy=(q(x,y-1)-q(x,y+1))*k,l=Math.hypot(dx,dy,1);
    nd[o]=128+127*dx/l;nd[o+1]=128+127*dy/l;nd[o+2]=128+127/l;nd[o+3]=255;
    const g=Math.max(0,Math.min(1,.82+.3*(rough[y*N+x]-.4)));
    rd[o]=rd[o+1]=255*g;rd[o+2]=255;rd[o+3]=255;
  }
  return [nd,rd].map(d=>{const t=new T.DataTexture(d,N,N);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t;});
}
const grains={};
/** repeat: how often the grain tiles in a metre */
export function surface(kind,o,strength=1) {
  const [n,r]=grains[kind]??=grain(kind);
  const m=new T.MeshStandardMaterial({vertexColors:true,normalMap:n,roughnessMap:r,...o});
  m.normalScale.setScalar(strength);return m;
}

// ---------- shapes, all centred on the origin ----------
const rounded=(w,h,r,S=new T.Shape())=>{
  const a=w/2,b=h/2;r=Math.min(r,a,b);
  S.moveTo(-a+r,-b);S.lineTo(a-r,-b);S.quadraticCurveTo(a,-b,a,-b+r);S.lineTo(a,b-r);S.quadraticCurveTo(a,b,a-r,b);
  S.lineTo(-a+r,b);S.quadraticCurveTo(-a,b,-a,b-r);S.lineTo(-a,-b+r);S.quadraticCurveTo(-a,-b,-a+r,-b);return S;
};
/** a block with broken edges; r: bevel, c: radius of the corners seen from the front */
export function slab(w,h,d,r=.003,c=r,fine=2) {
  r=Math.min(r,w*.45,h*.45,d*.45);
  const g=new T.ExtrudeGeometry(rounded(w-2*r,h-2*r,Math.max(c-r,.0004)),{depth:d-2*r,bevelEnabled:true,bevelSize:r,bevelThickness:r,bevelSegments:fine,curveSegments:fine+1});
  g.translate(0,0,r-d/2);return g;
}
/** a frame with an open middle of w by h, t wide and d deep */
export function rim(w,h,t,d,r=.003,c=.008) {
  const S=rounded(w+2*t-2*r,h+2*t-2*r,c);S.holes.push(rounded(w+2*r,h+2*r,Math.max(.001,c-t),new T.Path()));
  const g=new T.ExtrudeGeometry(S,{depth:d-2*r,bevelEnabled:true,bevelSize:r,bevelThickness:r,bevelSegments:2,curveSegments:4});
  g.translate(0,0,r-d/2);return g;
}
/** a turned part: pairs of radius and height along +z */
export const turned=(L,n=24)=>new T.LatheGeometry(L.map(([r,z])=>new T.Vector2(r,z)),n).rotateX(Math.PI/2);
export const knob=(r,h,n=20)=>turned([[0,h],[r*.72,h],[r*.84,h*.93],[r*.88,h*.3],[r*1.05,h*.24],[r*1.1,0]],n);
export const pipe=(pts,r,n=8,seg=pts.length*5)=>new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),seg,r,n);
/** a limb between two points, thicker at one end */
export function limb(a,b,r0,r1=r0,n=12) {
  const A=new T.Vector3(...a),d=new T.Vector3(...b).sub(A),l=d.length(),p=[];
  for(let i=0;i<=5;i++){const t=Math.PI/2*(i/5-1);p.push(new T.Vector2(Math.max(0,Math.cos(t)*r0),Math.sin(t)*r0));}
  for(let i=0;i<=5;i++){const t=Math.PI/2*i/5;p.push(new T.Vector2(Math.max(0,Math.cos(t)*r1),l+Math.sin(t)*r1));}
  const g=new T.LatheGeometry(p,n);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));g.translate(...a);return g;
}
/** a skin over rows of points */
export function loft(rows,flip=false) {
  const P=[],I=[],n=rows[0].length;
  for(const r of rows)for(const p of r)P.push(...p);
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<n-1;i++){
    const a=j*n+i,b=a+1,c=a+n,d=c+1;
    flip?I.push(a,c,b,b,c,d):I.push(a,b,c,b,d,c);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();return g;
}

// ---------- printed legends ----------
export class Print {
  constructor(size=1024) {
    const c=this.canvas=document.createElement('canvas');c.width=c.height=size;this.c=c.getContext('2d');
    this.x=this.y=this.row=0;this.seen=new Map();
  }
  /** a plane of w by h metres with a text on it */
  text(s,w,h,color='#dfe9e2',px=40) {
    const key=s+color+px+(w/h).toFixed(2);let q=this.seen.get(key);
    if(!q) {
      const H=px+8,W=Math.ceil(H*w/h),N=this.canvas.width,c=this.c;
      if(this.x+W>N){this.x=0;this.y+=this.row+2;this.row=0;}
      c.font='700 '+px+'px "Desk Title","Desk Sans",sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;
      c.fillText(s,this.x+W/2,this.y+H/2+1,W-4);
      q=[this.x/N,1-(this.y+H)/N,W/N,H/N];this.seen.set(key,q);this.x+=W+2;this.row=Math.max(this.row,H);
    }
    return cut(new T.PlaneGeometry(w,h),q);
  }
  /** stripes of warning, yellow and black */
  stripes(w,h) {
    const N=this.canvas.width,c=this.c,W=128,H=32;
    if(!this.warn){if(this.x+W>N){this.x=0;this.y+=this.row+2;this.row=0;}
      c.save();c.beginPath();c.rect(this.x,this.y,W,H);c.clip();c.fillStyle='#e8b800';c.fillRect(this.x,this.y,W,H);c.fillStyle='#111';
      for(let i=-2;i<10;i++){c.beginPath();c.moveTo(this.x+i*20,this.y+H);c.lineTo(this.x+i*20+10,this.y+H);c.lineTo(this.x+i*20+30,this.y);c.lineTo(this.x+i*20+20,this.y);c.fill();}
      c.restore();this.warn=[this.x/N,1-(this.y+H)/N,W/N,H/N];this.x+=W+2;this.row=Math.max(this.row,H);}
    return cut(new T.PlaneGeometry(w,h),this.warn);
  }
  texture() {const t=new T.CanvasTexture(this.canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;}
}
/** the part [x,y,w,h] of a picture on a plane */
export function cut(g,[x,y,w,h]) {
  const a=g.attributes.uv;for(let i=0;i<a.count;i++)a.setXY(i,x+a.getX(i)*w,y+a.getY(i)*h);g.userData.mapped=true;return g;
}

// ---------- one mesh for each material ----------
export class Kit {
  constructor() {this.sets={};this.frames=[new T.Matrix4()];}
  get frame() {return this.frames[this.frames.length-1];}
  /** everything added inside f sits in this frame */
  within(at,turn,f) {
    this.frames.push(this.frame.clone().multiply(pose(at,turn)));f();this.frames.pop();
  }
  add(mat,g,at=[0,0,0],turn=[0,0,0],tint=1,scale=1) {
    const m=this.frame.clone().multiply(pose(at,turn,scale));
    (this.sets[mat]??=[]).push({g,m,tint});return this;
  }
  /** shade(p,n): how much of the light reaches a place; tile: grain per metre */
  build(mats,{shade=()=>1,tile={}}={}) {
    const out=new T.Group();
    for(const [name,L] of Object.entries(this.sets)) {
      const mat=mats[name];if(!mat)throw new Error('no material '+name);
      let nv=0,ni=0;for(const {g} of L){nv+=g.attributes.position.count;ni+=g.index?g.index.count:g.attributes.position.count;}
      const P=new Float32Array(nv*3),N=new Float32Array(nv*3),U=new Float32Array(nv*2),C=new Float32Array(nv*3),I=new Uint32Array(ni);
      let v=0,k=0;const p=new T.Vector3(),n=new T.Vector3(),q=new T.Matrix3(),s=tile[name]||6;
      for(const {g,m,tint} of L) {
        const a=g.attributes,at=v,c=Array.isArray(tint)?tint:[tint,tint,tint];q.getNormalMatrix(m);
        for(let i=0;i<a.position.count;i++,v++) {
          p.fromBufferAttribute(a.position,i).applyMatrix4(m);n.fromBufferAttribute(a.normal,i).applyMatrix3(q).normalize();
          P.set([p.x,p.y,p.z],v*3);N.set([n.x,n.y,n.z],v*3);
          if(g.userData.mapped)U.set([a.uv.getX(i),a.uv.getY(i)],v*2);
          else {const x=Math.abs(n.x),y=Math.abs(n.y),z=Math.abs(n.z);U.set(x>y&&x>z?[p.z*s,p.y*s]:y>z?[p.x*s,p.z*s]:[p.x*s,p.y*s],v*2);}
          const l=shade(p,n);C.set([c[0]*l,c[1]*l,c[2]*l],v*3);
        }
        const n0=g.index?g.index.count:a.position.count;
        for(let i=0;i<n0;i++)I[k++]=at+(g.index?g.index.getX(i):i);
        g.dispose();
      }
      const g=new T.BufferGeometry();
      for(const [key,A,w] of [['position',P,3],['normal',N,3],['uv',U,2],['color',C,3]])g.setAttribute(key,new T.BufferAttribute(A,w));
      g.setIndex(new T.BufferAttribute(I,1));
      const e=new T.Mesh(g,mat);e.name=name;e.castShadow=!mat.transparent&&!mat.userData.still;e.receiveShadow=!mat.transparent;out.add(e);
    }
    this.sets={};return out;
  }
}
function pose(at,turn=[0,0,0],scale=1) {
  const s=Array.isArray(scale)?new T.Vector3(...scale):new T.Vector3(scale,scale,scale);
  return new T.Matrix4().compose(new T.Vector3(...at),new T.Quaternion().setFromEuler(new T.Euler(...turn)),s);
}
