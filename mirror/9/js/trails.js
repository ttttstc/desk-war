// Smoke lines behind missiles and vapour from the wing tips. One unbroken
// ribbon each, turned to the camera, all in a single buffer and draw call.
import * as T from 'three';

const LINES=64, POINTS=72;
export class Trails {
  constructor(scene) {
    const verts=LINES*POINTS*2;
    const g=this.g=new T.BufferGeometry(), I=[];
    this.p=new T.BufferAttribute(new Float32Array(verts*3),3);
    this.d=new T.BufferAttribute(new Float32Array(verts*3),3);
    this.m=new T.BufferAttribute(new Float32Array(verts*4),4);
    for(const [n,a] of [['position',this.p],['along',this.d],['look',this.m]]){a.setUsage(T.DynamicDrawUsage);g.setAttribute(n,a);}
    for(let l=0;l<LINES;l++)for(let i=0;i<POINTS-1;i++){
      const k=2*(l*POINTS+i);I.push(k,k+1,k+2,k+1,k+3,k+2);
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
      this.lines.set(key,l={o,L:[],run:0});
    }
    const e=l.L[l.L.length-1], d=e?Math.hypot(x-e.x,y-e.y,z-e.z):0;
    l.head={x,y,z,t:this.time,k,s:l.run+d};
    if(!e || d>=o.gap) {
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
      for(let i=0;i<POINTS;i++) {
        const c=at(Math.min(i,count-1)),a=at(Math.max(0,Math.min(i,count-1)-1)),b=at(Math.min(count-1,i+1));
        const age=(this.time-c.t)/o.life, w=o.width+o.grow*(this.time-c.t);
        const alpha=i>=count?0:o.alpha*c.k*Math.pow(Math.max(0,1-age),1.3)*(i?1:0);
        for(const s of [-1,1]) {
          const k=2*(n*POINTS+i)+(s>0?1:0);
          p.setXYZ(k,c.x,c.y,c.z);d.setXYZ(k,b.x-a.x,b.y-a.y,b.z-a.z);m.setXYZW(k,s,w,alpha,c.s);
        }
      }
      l.head=fresh?l.head:null;
      n++;
    }
    this.mesh.visible=n>0;
    this.g.setDrawRange(0,n*(POINTS-1)*6);
    if(n)for(const a of [p,d,m]){a.clearUpdateRanges();a.addUpdateRange(0,n*POINTS*2*a.itemSize);a.needsUpdate=true;}
  }
}
export const SMOKE={life:3.4,width:.035,grow:.075,alpha:.8,gap:.52};
// Sea skimmers leave a thin haze, interceptors a white arc, the fast ones a rope.
export const HAZE={life:2.6,width:.018,grow:.05,alpha:.5,gap:.7};
export const ARC={life:3.6,width:.022,grow:.06,alpha:.85,gap:.45};
// What a launch leaves over the ship: a pillar that stands for a while.
export const PILLAR={life:8,width:.045,grow:.06,alpha:.95,gap:.3};
export const ROPE={life:4.6,width:.045,grow:.085,alpha:.92,gap:.8};
export const VAPOUR={life:1.3,width:.012,grow:.022,alpha:.62,gap:.12};
