// Smoke lines behind missiles and vapour from the wing tips. One unbroken
// ribbon each, turned to the camera, all in a single buffer and draw call.
import * as T from 'three';

// Between two recorded points the ribbon follows a spline of SPLIT pieces.
const LINES=64, POINTS=72, SPLIT=3, ROWS=(POINTS-1)*SPLIT+1;
export class Trails {
  constructor(scene) {
    const verts=LINES*ROWS*2;
    const g=this.g=new T.BufferGeometry(), I=[];
    this.p=new T.BufferAttribute(new Float32Array(verts*3),3);
    this.d=new T.BufferAttribute(new Float32Array(verts*3),3);
    this.m=new T.BufferAttribute(new Float32Array(verts*4),4);
    for(const [n,a] of [['position',this.p],['along',this.d],['look',this.m]]){a.setUsage(T.DynamicDrawUsage);g.setAttribute(n,a);}
    for(let l=0;l<LINES;l++)for(let i=0;i<ROWS-1;i++){
      const k=2*(l*ROWS+i);I.push(k,k+1,k+2,k+1,k+3,k+2);
    }
    g.setIndex(I);
    this.mesh=new T.Mesh(g,new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`attribute vec3 along; attribute vec4 look; varying vec3 q;
        void main(){
          vec4 e=modelViewMatrix*vec4(position,1.);
          vec3 t=(modelViewMatrix*vec4(along,0.)).xyz;
          vec3 s=cross(t,e.xyz);s/=max(length(s),1e-6);
          // Never thinner than a hair on the screen: far lines stay whole.
          float w=max(look.y,-e.z*.0011);
          e.xyz+=s*look.x*w;
          q=vec3(look.x,look.z*min(1.,.35+.65*look.y/w)*smoothstep(.25,.8,-e.z),look.w);
          gl_Position=projectionMatrix*e;
        }`,
      fragmentShader:`varying vec3 q;
        void main(){
          float r=abs(q.x);
          float billow=1.-.24*smoothstep(.2,1.,r)*(1.+sin(q.z*5.1+q.x*3.)*sin(q.z*1.7));
          float a=q.y*(1.-smoothstep(.25,1.,r))*billow;
          if(a<.004)discard;
          gl_FragColor=vec4(mix(vec3(.86,.89,.93),vec3(1.),q.x*.5+.5)*.94,a);
        }`
    }));
    this.mesh.frustumCulled=false;this.mesh.visible=false;this.mesh.renderOrder=11;
    scene.add(this.mesh);
    this.lines=new Map();this.time=0;
  }
  clear(){this.lines.clear();this.mesh.visible=false;}
  /** o: life in seconds, width at the source, growth per second, strength, distance between points */
  add(key,x,y,z,o,k=1) {
    let l=this.lines.get(key);
    if(!l) {
      if(k<=.01)return;
      if(this.lines.size>=LINES) {
        // Room is made by a line whose head is gone, never by a live missile.
        let old=null;
        for(const [id,q] of this.lines)if(!q.head||this.time-q.head.t>.2){old=id;break;}
        if(old===null)return;
        this.lines.delete(old);
      }
      this.lines.set(key,l={o,L:[],run:0,seed:this.born=((this.born||0)+2.4)%6.3});
    }
    const e=l.L[l.L.length-1], d=e?Math.hypot(x-e.x,y-e.y,z-e.z):0;
    // A line that had stopped starts anew instead of drawing a wire across.
    if(e && d>o.gap*6){e.k=0;k=0;}
    l.head={x,y,z,t:this.time,k,s:l.run+d};
    // A bend needs more points than a straight.
    let bend=false;
    const b=l.L[l.L.length-2];
    if(b && d>o.gap*.22 && d<o.gap){
      const ux=e.x-b.x,uy=e.y-b.y,uz=e.z-b.z,q=Math.hypot(ux,uy,uz)*d;
      bend=q>0 && (ux*(x-e.x)+uy*(y-e.y)+uz*(z-e.z))/q<.985;
    }
    if(!e || d>=o.gap || bend) {
      l.run+=d;l.L.push({...l.head,s:l.run});
      if(l.L.length>POINTS-1)l.L.shift();
    }
  }
  step(dt) {
    this.time+=dt;
    const {p,d,m}=this;let n=0;
    for(const [key,l] of this.lines) {
      const {L,o}=l;
      while(L.length && this.time-L[0].t>o.life)L.shift();
      if(!L.length){this.lines.delete(key);continue;}
      const fresh=l.head && this.time-l.head.t<.12, count=L.length+(fresh?1:0), at=i=>i<L.length?L[i]:l.head;
      const rows=(count-1)*SPLIT+1;
      for(let i=0;i<rows;i++) {
        const j=Math.min(count-1,Math.floor(i/SPLIT)),f=(i-j*SPLIT)/SPLIT;
        const b=at(j),c=at(Math.min(count-1,j+1)),a=j?at(j-1):b,e=j+2<count?at(j+2):c;
        // Catmull and Rom, with its slope for the direction of the ribbon.
        const f2=f*f,f3=f2*f,A=-.5*f3+f2-.5*f,C=1.5*f3-2.5*f2+1,D=-1.5*f3+2*f2+.5*f,E=.5*f3-.5*f2;
        const A1=-1.5*f2+2*f-.5,C1=4.5*f2-5*f,D1=-4.5*f2+4*f+.5,E1=1.5*f2-f;
        const mix=(u,v)=>u+(v-u)*f, t=this.time-mix(b.t,c.t), run=mix(b.s,c.s);
        // The air carries old smoke about.
        const drift=(o.drift||0)*t*(1-Math.exp(-t)), X=Math.sin(run*.9+l.seed)*drift, Y=(.35+Math.sin(run*1.3+l.seed)*.5)*drift, Z=Math.cos(run*.7+l.seed*2)*drift;
        const x=A*a.x+C*b.x+D*c.x+E*e.x+X,y=A*a.y+C*b.y+D*c.y+E*e.y+Y,z=A*a.z+C*b.z+D*c.z+E*e.z+Z;
        const dx=A1*a.x+C1*b.x+D1*c.x+E1*e.x,dy=A1*a.y+C1*b.y+D1*c.y+E1*e.y,dz=A1*a.z+C1*b.z+D1*c.z+E1*e.z;
        // Once the source is gone the front end thins out as well.
        const front=fresh?1:Math.min(1,(rows-1-i)/(SPLIT*2));
        const w=o.width+o.grow*t, alpha=i?front*o.alpha*mix(b.k,c.k)*Math.pow(Math.max(0,1-t/o.life),1.3):0;
        for(let q=0;q<2;q++) {
          const k=2*(n*ROWS+i)+q;
          p.setXYZ(k,x,y,z);d.setXYZ(k,dx,dy,dz);m.setXYZW(k,q?1:-1,w,alpha,run);
        }
      }
      // The rest of the row lies folded on its last point.
      const z=2*(n*ROWS+rows-1);
      for(let k=z+2;k<2*(n+1)*ROWS;k++){p.setXYZ(k,p.getX(z),p.getY(z),p.getZ(z));m.setXYZW(k,0,0,0,0);}
      l.head=fresh?l.head:null;
      n++;
    }
    this.mesh.visible=n>0;
    this.g.setDrawRange(0,n*(ROWS-1)*6);
    if(n)for(const a of [p,d,m]){a.clearUpdateRanges();a.addUpdateRange(0,n*ROWS*2*a.itemSize);a.needsUpdate=true;}
  }
}
export const SMOKE={life:3.4,width:.035,grow:.075,alpha:.8,gap:.52,drift:.03};
// Sea skimmers leave a thin haze, interceptors a white arc, the fast ones a rope.
export const HAZE={life:2.6,width:.018,grow:.05,alpha:.5,gap:.7,drift:.02};
export const ARC={life:3.6,width:.022,grow:.06,alpha:.85,gap:.45,drift:.03};
// What a launch leaves over the ship: a pillar that stands for a while.
export const PILLAR={life:8,width:.045,grow:.06,alpha:.95,gap:.3,drift:.05};
export const ROPE={life:4.6,width:.045,grow:.085,alpha:.92,gap:.8,drift:.04};
export const VAPOUR={life:1.3,width:.012,grow:.022,alpha:.62,gap:.12};
