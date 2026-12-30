// White water behind the ships: a churned lane from the screws and the two
// arms that open from the bow. One flat ribbon each, one draw call for all.
import * as T from 'three';

const SHIPS=26, POINTS=52, LIFE=11, GAP=.42;
export class Wakes {
  constructor(scene) {
    const g=this.g=new T.BufferGeometry(),n=SHIPS*POINTS*2,I=[];
    this.p=new T.BufferAttribute(new Float32Array(n*3),3);
    this.m=new T.BufferAttribute(new Float32Array(n*4),4);
    for(const [k,a] of [['position',this.p],['look',this.m]]){a.setUsage(T.DynamicDrawUsage);g.setAttribute(k,a);}
    for(let l=0;l<SHIPS;l++)for(let i=0;i<POINTS-1;i++){const k=2*(l*POINTS+i);I.push(k,k+1,k+2,k+1,k+3,k+2);}
    g.setIndex(I);
    this.u={time:{value:0}};
    this.mesh=new T.Mesh(g,new T.ShaderMaterial({
      uniforms:this.u,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6,
      // look: metres across, half width, age 0-1, strength
      vertexShader:`attribute vec4 look; varying vec4 a; varying vec2 w; varying float far;
        void main(){a=look;w=position.xz;vec4 e=modelViewMatrix*vec4(position,1.);far=-e.z;gl_Position=projectionMatrix*e;}`,
      fragmentShader:`varying vec4 a; varying vec2 w; varying float far; uniform float time;
        float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
        void main(){
          float x=abs(a.x),old=a.z;
          float grain=noise(w*8.5+time*.13)*.58+noise(w*21.-time*.2)*.42;
          grain=mix(grain,.5,smoothstep(14.,55.,far));
          // The lane: dense at the stern, torn into cells as it ages.
          float lane=.12+old*.34;
          float core=(1.-smoothstep(lane*.35,lane,x))*pow(1.-old,1.25);
          core*=smoothstep(old*.62,old*.62+.42,grain+.26*(1.-old));
          // The arms: a crest that breaks near the ship and fades to a swell.
          float edge=a.y*.86,arm=exp(-pow((x-edge)/(.045+.05*old),2.));
          arm*=pow(1.-old,2.6)*(.4+.6*smoothstep(.34,.62,grain));
          float swell=.5+.5*sin((x*5.2-old*44.));
          float ripple=smoothstep(.1,.7,x/max(a.y,.01))*(1.-smoothstep(.8,1.,x/max(a.y,.01)))*pow(1.-old,3.)*.13*swell;
          float k=a.w*clamp(core*.92+arm*.62+ripple,0.,.95);
          if(k<.008)discard;
          gl_FragColor=vec4(mix(vec3(.62,.82,.86),vec3(.95,.985,1.),min(1.,core+arm)),k);
        }`
    }));
    this.mesh.frustumCulled=false;this.mesh.visible=false;this.mesh.renderOrder=2;
    scene.add(this.mesh);this.lines=new Map();this.time=0;
  }
  clear(){this.lines.clear();this.mesh.visible=false;}
  step(dt,fleet) {
    this.time+=dt;this.u.time.value=this.time;
    if(fleet)for(const v of fleet.values()) {
      const u=v.unit;
      if(!u?.T.ship||!u.alive||!v.root.visible)continue;
      const S=u.T.size,c=Math.cos(u.a),s=Math.sin(u.a),back=u.v<0?-1:1,x=u.x+c*S*.43*back,z=u.z+s*S*.43*back;
      let L=this.lines.get(u.id);
      if(!L){if(Math.abs(u.v)<.12||this.lines.size>=SHIPS)continue;this.lines.set(u.id,L={S,L:[]});}
      const e=L.L.at(-1),d=e?Math.hypot(x-e.x,z-e.z):9;
      L.head={x,z,c,s,t:this.time,k:Math.min(1,Math.abs(u.v)/u.T.speed*1.15)};
      if(d>4)L.L.length=0;
      if(d>GAP){L.L.push(L.head);if(L.L.length>POINTS-1)L.L.shift();}
    }
    let n=0;
    for(const [id,l] of this.lines) {
      const L=l.L;
      while(L.length&&this.time-L[0].t>LIFE)L.shift();
      if(!L.length){this.lines.delete(id);continue;}
      const live=this.time-l.head.t<.2,count=L.length+(live?1:0);
      let run=0,last=null;
      for(let i=POINTS-1;i>=0;i--) {
        const j=Math.min(i,count-1),q=j<L.length?L[j]:l.head;
        if(last&&last!==q)run+=Math.hypot(q.x-last.x,q.z-last.z);
        last=q;
        const old=Math.min(1,(this.time-q.t)/LIFE),half=l.S*.055+Math.min(3.1,run*.29);
        const k=i>=count||j===0?0:q.k*(live&&j===count-1?0:1);
        for(const side of [-1,1]) {
          const o=2*(n*POINTS+i)+(side>0?1:0);
          this.p.setXYZ(o,q.x-q.s*side*half,.014,q.z+q.c*side*half);
          this.m.setXYZW(o,side*half,half,old,k);
        }
      }
      n++;
    }
    this.mesh.visible=n>0;this.g.setDrawRange(0,n*(POINTS-1)*6);
    if(n)for(const a of [this.p,this.m]){a.clearUpdateRanges();a.addUpdateRange(0,n*POINTS*2*a.itemSize);a.needsUpdate=true;}
  }
}
