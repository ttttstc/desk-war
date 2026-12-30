// Miniature shallow water. A fixed-step GPU height field carries impacts and
// wakes. Its normals drive the reflected view, refraction and a second mesh
// which concentrates sunlight on the bottom. No simulation state goes back
// to the battle or across the wire.
import * as T from 'three';

const screen = `
  varying vec2 v;
  void main() { v=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const bowl = `
  uniform vec2 span;
  uniform float radius;
  float edge(vec2 p){
    vec2 b=abs(p)-.5*span+radius;
    float e=radius-length(max(b,0.))-min(max(b.x,b.y),0.);
    #ifdef PUDDLE
      e-=1.16+.43*sin(dot(p,vec2(.68,.32)))+.36*sin(dot(p,vec2(-.38,1.56)))+.23*sin(dot(p,vec2(2.17,.72)));
    #endif
    return e;
  }`;

const advance = bowl + `
  varying vec2 v;
  uniform sampler2D lastWave;
  uniform vec2 dx;
  void main(){
    vec4 m=texture2D(lastWave,v);
    float e=edge((v-.5)*span);
    float lap=texture2D(lastWave,v+vec2(dx.x,0.)).x+texture2D(lastWave,v-vec2(dx.x,0.)).x
       +texture2D(lastWave,v+vec2(0.,dx.y)).x+texture2D(lastWave,v-vec2(0.,dx.y)).x-4.*m.x;
    float vel=(m.x-m.y)*.977+lap*.36;
    float h=(m.x+vel)*mix(.704,.998,smoothstep(-.02,.44,e));
    gl_FragColor=vec4(clamp(h,-.235,.235),m.x,min(1.25,m.z)*.978,1.);
  }`;
const impulseVertex = `
  uniform vec2 span;
  attribute vec4 drop;
  attribute vec2 stretch;
  varying vec2 local;
  varying float force;
  void main() {
    local=position.xy;
    vec2 p=local*drop.z;
    vec2 k=stretch;
    p=mat2(k.x,k.y,-k.y,k.x)*vec2(p.x,p.y/max(.85,dot(k,k)));
    gl_Position=vec4((drop.xy+p)*2./span,0.,1.);
    force=drop.w;
  }`;
const impulseFragment = `
  varying vec2 local; varying float force;
  void main() {
    float d=dot(local,local);
    float pulse=(1.-min(d*7.,2.))*exp(-d*5.);
    gl_FragColor=vec4(pulse*force,0.,abs(force)*4.2*exp(-d*4.),0.);
  }`;

// Directional gravity and capillary ripples occupy different frequency bands.
// The varying propagation rates break up repeated highlights in still water.
const slopes = bowl + `
  varying vec2 v;
  uniform sampler2D lastWave;
  uniform vec2 dx;
  uniform float time;
  vec3 ocean=vec3(0.);
  void wave(vec2 p, vec2 k, float vel, float a, float offset) {
    float phase=dot(k,p)+time*vel+offset;
    ocean+=vec3(k*cos(phase),sin(phase))*a;
  }
  void main(){
    vec2 p=(v-.5)*span;
    float e=edge(p);
    vec2 X=vec2(dx.x,0.),Z=vec2(0.,dx.y);
    vec4 m=texture2D(lastWave,v);
    vec2 deriv=.5*vec2(texture2D(lastWave,v+X).x-texture2D(lastWave,v-X).x,
      texture2D(lastWave,v+Z).x-texture2D(lastWave,v-Z).x)/(dx*span);
    wave(p,vec2(.52,.33),.863,.033,.31);
    wave(p,vec2(.661,1.066),1.33,.025,.84);
    wave(p,vec2(1.641,-.73),-1.58,.015,1.92);
    wave(p,vec2(-.98,2.18),1.765,.012,3.08);
    wave(p,vec2(.802,-3.11),1.801,.0082,4.229);
    wave(p,vec2(3.637,1.332),2.27,.0058,5.66);
    wave(p,vec2(3.01,-3.69),-2.84,.0041,1.798);
    wave(p,vec2(-2.132,5.82),2.99,.0036,3.055);
    wave(p,vec2(6.91,.83),-3.68,.0021,.103);
    wave(p,vec2(3.532,8.198),4.43,.00115,2.082);
    wave(p,vec2(-5.054,-4.67),3.78,.00192,.88);
    wave(p,vec2(.8142,4.67),-3.11,.0028,2.47);
    ocean=vec3(ocean.xy+deriv,ocean.z+m.x)*smoothstep(-.01,.29,e);
    gl_FragColor=vec4(ocean,m.z);
  }`;

const photons = `
  uniform sampler2D waves;
  uniform vec2 span;
  uniform vec3 sun;
  uniform float floorDepth;
  varying vec2 entry,exitPoint;
  void main() {
    vec3 w=texture2D(waves,uv).xyz;
    vec3 normal=normalize(vec3(-w.x,1.,-w.y));
    vec3 ray=refract(-sun,normal,.7502);
    vec3 base=refract(-sun,vec3(0.,1.,0.),.7502);
    entry=(uv-.5)*span;
    exitPoint=entry+(floorDepth+w.z)*ray.xz/(-ray.y)-floorDepth*base.xz/(-base.y);
    gl_Position=vec4(exitPoint*2./span,0.,1.);
  }`;
const concentrate = `
  varying vec2 entry,exitPoint;
  float area(vec2 a){vec2 x=dFdx(a), y=dFdy(a);return abs(x.x*y.y-x.y*y.x);}
  void main(){
    float c=clamp(area(entry)/max(.000001,area(exitPoint)),.07,6.);
    gl_FragColor=vec4(vec3(c),1.);
  }`;

const surfaceVertex = `
  varying vec3 point;
  varying vec2 v;
  uniform sampler2D waves;
  uniform vec2 span;
  void main() {
    v=uv;
    vec3 f=texture2D(waves,v).xyz;
    point=vec3((uv.x-.5)*span.x,f.z,(uv.y-.5)*span.y);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
  }`;
const surfaceFragment = bowl + `
  varying vec2 v;
  varying vec3 point;
  uniform float time,scale,floorDepth;
  uniform sampler2D waves, caustics, reflected, bed, chop;
  uniform mat4 reflectedVP;
  uniform vec3 sun;
  uniform vec2 outlet;
  uniform vec4 floats[6];
  uniform vec3 axes[6];
  float line(float d,float w){return 1.-smoothstep(0.,w,abs(d));}
  float rayLight(vec2 pos) {
    #ifdef PUDDLE
      return .82;
    #elif defined(POOL)
      vec2 light=pos+sun.xz*21./sun.y;
      return .94-.56*line(mod(light.x+6.,12.)-6.,.82)-.19*line(mod(light.y+3.,6.)-3.,.42);
    #endif
    // Project the mullions and window sill onto submerged enamel.

    float u=pos.x+sun.x*(pos.y+20.)/(-sun.z);
    float h=sun.y*(pos.y+20.)/(-sun.z);
    float exposure=smoothstep(2.,4.4,h)*(1.-smoothstep(19.,22.,h));
    #ifdef LAVATORY
      float aperture=smoothstep(-24.5,-22.5,u)*(1.-smoothstep(-9.4,-7.4,u));
      float bar=1.-smoothstep(.05,.65,abs(u+15.6));
    #else
      float aperture=smoothstep(-14.5,-12.,u)*(1.-smoothstep(19.,21.,u));
      float bar=1.-smoothstep(.055,.63,abs(mod(u+3.34,6.7)-3.35));
    #endif
    return exposure*aperture*(1.-bar*.92)*(1.-.79*line(h-15.56,.65));
  }
  vec3 drain(vec3 c,vec2 q) {
    vec2 p=q-outlet;
    float r=length(p);
    float shine=.5+.5*sin(atan(p.y,p.x)*4.+.62);
    vec3 steel=mix(vec3(.055,.091,.10),vec3(.82,.87,.81),shine);
    c=mix(c,vec3(.059,.08,.07),1.-smoothstep(1.06,1.17,r));
    c=mix(c,steel,1.-smoothstep(1.02,1.05,r));
    c=mix(c,vec3(.026,.043,.043),1.-smoothstep(.81,.86,r));
    return mix(c,steel*.63,1.-smoothstep(.644,.671,r));
  }
  void main() {
    vec2 q=point.xz;
    float e=edge(q);
    if(e<-.014)discard;
    vec3 eye=normalize(cameraPosition/scale-point);
    vec4 w=texture2D(waves,v);
    vec2 n=w.xy;
    // Short capillary ripples. Never tile the impulse map, which contains
    // the coordinates of individual ships and splashes.
    n+=.013*vec2(sin(dot(q,vec2(8.83,4.2))+time*5.32),sin(dot(q,vec2(-6.17,9.61))-time*5.8));
    n+=.011*vec2(1.,-.79)*cos(dot(q,vec2(3.8,-2.97))-time*3.62+.54*sin(q.y*.84+time));
    // Fine chop for an eye close to the water. It fades out with distance,
    // before it can shimmer.
    float close=1.-smoothstep(2.5,15.,length(cameraPosition/scale-point));
    if(close>.01) {
      n+=close*(.30*(texture2D(chop,q*.43+time*vec2(.021,.013)).xy-.5)
        +.19*(texture2D(chop,q.yx*1.13-time*vec2(.027,-.034)).yx-.5));
    }
    vec2 nearest=sign(q)*max(abs(q)-span*.5+radius,0.);
    vec2 nearDir=length(nearest)>.001 ? normalize(nearest) : vec2(0.);
    n+=nearDir*exp(-e*13.)*.23;
    vec3 N=normalize(vec3(-n.x,1.,-n.y));
    float cosEye=clamp(dot(N,eye),0.,1.);
    vec3 ray=refract(-eye,N,.7502);
    // Intersect a rounded, progressively shallower basin instead of sliding
    // a colour map under the view. Low angles see the curved side wall.
    float reach=(floorDepth+point.y)/max(.25,-ray.y);
    vec2 p=q+ray.xz*reach;
    float clearance=edge(p);
    if(clearance<1.3) {
      float a=0.,b=reach;
      for (int i=0;i<5;i++) {
        float t=(a+b)*.5;
        float s=edge(q+ray.xz*t);
        if (s < (.12+.93*pow(t/reach,2.))) b=t; else a=t;
      }
      reach=mix((a+b)*.5,reach,smoothstep(.96,1.3,clearance));
      p=q+ray.xz*reach;
    }
    float depth=reach*(-ray.y);
    vec3 beam=refract(-sun,vec3(0.,1.,0.),.7502);
    vec2 entry=p+beam.xz*depth/beam.y;
    vec2 uv=entry/span+.5;
    float shadow=1., contact=1.;
    for (int i=0;i<6;++i){
      vec4 f=floats[i];
      vec3 k=axes[i];
      mat2 R=mat2(k.x,k.y,-k.y,k.x);
      vec2 dist=abs(R*(entry-f.xy)/f.zw);
      vec2 rim=R*(q-f.xy)/f.zw;
      float footprint=mix(length(dist),length(max(dist-.69,0.))+.69,k.z);
      shadow*=.47+.53*smoothstep(.46,1.71,footprint);
      contact*=.52+.48*smoothstep(.79,1.27,length(rim));
    }
    float sunlit=rayLight(entry)*smoothstep(-.12,.76,edge(entry))*shadow;
    float sparkle=texture2D(caustics,uv).r;
    sparkle=mix(1.,min(3.65,sparkle),smoothstep(.23,1.83,depth));
    float rim=smoothstep(.03,1.2,edge(p));
    float mineral=texture2D(bed,p*.071).r;
    #ifdef POOL
      vec2 tile=abs(fract(p*1.6)-.5);
      vec3 base=mix(vec3(.22,.64,.79),vec3(.73,.88,.85),smoothstep(.43,.498,max(tile.x,tile.y)));
      float centre=abs(mod(p.y+3.2,6.4)-3.2);
      if((centre<.233 && abs(p.x)<28.6) || (centre<1.21 && abs(abs(p.x)-28.5)<.23)) base=vec3(.028,.124,.237);
    #elif defined(PUDDLE)
      vec3 base=vec3(.112,.104,.092)*(.43+1.5*texture2D(bed,p/17.).r);
    #else
      vec3 base=drain(vec3(.864,.892,.818)*(.935+.13*mineral),p);
    #endif
    float shade=.4+.6*smoothstep(-.1,3.2,edge(p));
    vec3 bedLight=base*(vec3(.28,.32,.36)*shade*mix(.78,1.,shadow)+
       vec3(1.035,.925,.72)*(.291+.748*sparkle)*sunlit);
    #ifdef PUDDLE
      vec3 absorb=vec3(.24,.31,.36);
      vec3 deep=vec3(.048,.062,.067);
    #elif defined(POOL)
      vec3 absorb=vec3(.18,.049,.035);
      vec3 deep=vec3(.035,.285,.37);
    #elif defined(LAVATORY)
      vec3 absorb=vec3(.176,.058,.048);
      vec3 deep=vec3(.071,.279,.274);
    #else
      vec3 absorb=vec3(.299,.092,.078);
      vec3 deep=vec3(.028,.193,.213);
    #endif
    vec3 trans=exp(-absorb*reach);
    vec3 c=mix(deep*(.383+.79*sunlit),bedLight,trans);
    c*=.91+.09*rim;
    vec4 mirror=reflectedVP*vec4(vec3(q.x,0.,q.y)*scale,1.);
    vec2 uvR=.5+.5*mirror.xy/mirror.w;
    // Offset the reflected ray in camera axes; its direction follows orbit.
    vec3 tangent=mat3(viewMatrix)*vec3(n.x,0.,n.y);
    vec2 wobble=vec2(-tangent.x,tangent.y+.38*tangent.z);
    uvR+=wobble*(.15+.24*(1.-cosEye));
    vec3 ref=texture2D(reflected,clamp(uvR,.002,.998)).rgb;
    float fres=.026+.974*pow(1.-cosEye,5.);
    #ifdef PUDDLE
      fres=.15+.85*fres;
      ref*=vec3(.63,.74,.85);
    #endif
    c=mix(c*contact,ref,min(1.,fres+.021));
    vec3 reflectedRay=reflect(-eye,N);
    float spec=max(0.,dot(reflectedRay,sun));
    float pane=rayLight(q);
    c+=vec3(1.,.84,.61)*pane*(.22*pow(spec,65.)+3.85*pow(spec,810.));
    #ifdef PUDDLE
      c=mix(vec3(.087,.081,.075),c,smoothstep(0.,.17,e));
    #else
    c+=vec3(.50,.78,.81)*(.44*line(e-.069-.017*n.y,.049)+.21*exp(-e*8.));
    #endif
    // Advected white water stays in the wave buffer after a turn. Break
    // only the crests into bubbles, leaving the rest of the surface clear.
    if(w.w>.003){
      vec2 drift=q*vec2(23.,19.)+n*5.+vec2(.7,-.56)*time;
      float bubble=sin(drift.x+.93*sin(drift.y*.47))*sin(drift.y);
      float foam=smoothstep(.025,.56,w.w*(.87+.34*bubble)+min(.12,w.w)*sparkle);
      c=mix(c,vec3(.8,.946,.979),foam*(.69+.17*bubble));
    }
    float grazing=pow(1.-cosEye,3.);
    c+=vec3(.89,.94,1.)*(.21+.27*grazing)*pow(spec,185.)*sunlit;
    c=mix(c,.58+.42*(1.-exp((.58-c)/.42)),step(.58,c));
    gl_FragColor=vec4(c,1.);
  }`;

/** slopes of wind chop, made once: a tile of crossing waves, 128 by 128 */
function chopTile() {
  const N=128,D=new Uint8Array(N*N*4),W=[];
  let seed=7177;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let i=0;i<34;i++) {
    const k=2+Math.floor(rand()*rand()*17),a=.6+(rand()-.5)*2.5;
    const x=Math.round(k*Math.cos(a)),y=Math.round(k*Math.sin(a));
    if(x||y)W.push([x,y,rand()*6.283,1/Math.pow(Math.hypot(x,y),.55)]);
  }
  const G=new Float32Array(N*N*2);let top=0;
  for(let j=0;j<N;j++)for(let i=0;i<N;i++) {
    let gx=0,gy=0;
    for(const [x,y,p,h] of W){
      // Crests are sharper than troughs.
      const t=6.283185*(x*i+y*j)/N+p,s=Math.cos(t)*Math.exp(.7*(Math.sin(t)-1))*h,l=Math.hypot(x,y);
      gx+=s*x/l;gy+=s*y/l;
    }
    G[2*(j*N+i)]=gx;G[2*(j*N+i)+1]=gy;top=Math.max(top,Math.abs(gx),Math.abs(gy));
  }
  for(let i=0;i<N*N;i++){D[4*i]=127.5+127*G[2*i]/top;D[4*i+1]=127.5+127*G[2*i+1]/top;D[4*i+2]=128;D[4*i+3]=255;}
  const t=new T.DataTexture(D,N,N);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;
  return t;
}
export function makeWater(scene,root,surface,A,sun) {
  const {width,depth,radius}=A, sink=surface.table==='sink';
  const rain=surface.table==='puddle',pool=surface.table==='pool';
  const defines=rain?{PUDDLE:1}:pool?{POOL:1}:sink?{LAVATORY:1}:{};
  const nx=width*7, ny=depth*7, count=192;
  const target=(w,h=ny,options={})=>new T.WebGLRenderTarget(w,h,{
    type:T.HalfFloatType,depthBuffer:false, ...options
  });
  const ping=[target(nx),target(nx)], waves=target(nx), light=target(nx*2,ny*2);
  const reflection=target(4,4,{depthBuffer:true});
  const mirror=new T.PerspectiveCamera(), vp=new T.Matrix4(), prev=new T.Matrix4();
  const eye=new T.Vector3(), focus=new T.Vector3(), up=new T.Vector3(), clip=new T.Plane();
  const plane=new T.Vector4(), corner=new T.Vector4();
  const uniforms={
    radius:{value:radius},span:{value:new T.Vector2(width,depth)},scale:{value:A.tank},sun:{value:sun},
    floorDepth:{value:rain?.28:pool?3.65:sink?3.36:5.85},dx:{value:new T.Vector2(1/nx,1/ny)},time:{value:0},
    bed:{value:scene.userData.detail},chop:{value:chopTile()},lastWave:{value:ping[0].texture},waves:{value:waves.texture},
    reflected:{value:reflection.texture},reflectedVP:{value:new T.Matrix4()},caustics:{value:light.texture},
    outlet:{value:new T.Vector2(sink?0:-13.52,sink?-2.21:-.61)},
    floats:{value:A.floats.map(([,x,z,w,d])=>new T.Vector4(x,z,w*.49,d*.49))},
    axes:{value:A.floats.map(([kind,,,,,,a])=>new T.Vector3(Math.cos(a),Math.sin(a),kind==='sponge'?1:kind==='soap'?.47:0))}
  };
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const quad=new T.PlaneGeometry(2,2), grid=new T.PlaneGeometry(2,2,width*5,depth*5);
  const make=(geo,vertexShader,fragmentShader,extra={})=>{
    const m=new T.Mesh(geo,new T.ShaderMaterial({
      uniforms,vertexShader,fragmentShader,defines,depthTest:false,depthWrite:false, ...extra
    }));
    m.frustumCulled=false;
    return m;
  };
  const flow=make(quad,screen,advance), normals=make(quad,screen,slopes);
  const additive={side:T.DoubleSide,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,transparent:true,forceSinglePass:true};
  const rays=make(grid,photons,concentrate,additive);
  const drops=new T.InstancedBufferGeometry();
  drops.setAttribute('position',quad.attributes.position);drops.setIndex(quad.index);
  const centres=new T.InstancedBufferAttribute(new Float32Array(count*4),4);
  const axis=new T.InstancedBufferAttribute(new Float32Array(count*2),2);
  drops.setAttribute('drop',centres);drops.setAttribute('stretch',axis);
  const stamp=make(drops,impulseVertex,impulseFragment,additive);
  const water=make(new T.PlaneGeometry(2,2,width*3,depth*3),surfaceVertex,surfaceFragment,{
    depthTest:true,depthWrite:true,side:T.DoubleSide
  });
  water.name='ripple';root.add(water);
  let queued=0, initialized=false, phase=0, acc=0, elapsed=0;
  function disturb(x,z,r,force,a=0,k=1){
    if(queued>=count)return;
    centres.setXYZW(queued,x,z,r,force);
    axis.setXY(queued,Math.cos(a)*k,Math.sin(a)*k); queued++;
  }
  // Floating props are already in room space. Gameplay impulses move with
  // the player's miniature size, including the smaller naval scale.
  const impulse=(x,z,r,force,a,k)=>{
    const q=surface.water.unit/A.tank;
    // Never narrower than the wave grid can carry.
    disturb(x*q,z*q,Math.max(.21,r*q),force*Math.max(.3,q),a,k);
  };

  surface.water={
    unit:surface.tank,
    impact(x,z,size){impulse(x,z,.75+size*.69,-.126*Math.min(size,1.6));},
    trail(x,z,a){impulse(x,z,.36,-.016,a,1.8);},
    wake(u){
      // game.unit emits a wake at most once every 72 ms.
      const a=u.a+(u.v<0?Math.PI:0),c=Math.cos(a),s=Math.sin(a), length=u.T.size;
      const q=Math.min(1,Math.abs(u.v)/u.T.speed);
      const x=u.x-c*length*.38, z=u.z-s*length*.38;
      impulse(u.x+c*length*.392,u.z+s*length*.392,.53,.014*q,a+Math.PI*.5,1.24);
      impulse(x,z,.48,-.031*q,a,1.64);
      const beam=length*.136;
      for(const k of [-1,1]){
        const f=length*.27;
        impulse(u.x+c*f-s*k*beam,u.z+s*f+c*k*beam,.32,.012*q,a-k*.42,1.69);
      }
      for(const k of [-1,1])impulse(x-s*k*.19,z+c*k*.19,.46,.009*q,a-k*.57,1.4);
    }
  };
  const clear=new T.Color();
  function propagation(r,dt) {
    const alpha=r.getClearAlpha();
    r.getClearColor(clear);r.setClearColor(0,0);
    if(!initialized){
      for(const f of ping){r.setRenderTarget(f);r.clear();}
      initialized=true;
    }
    acc+=Math.min(.075,dt);
    // 40 Hz and a Courant number of .6 give the same wave speed at 30/60/120 Hz.
    while(acc>=.025){
      acc-=.025;
      r.setRenderTarget(ping[phase^1]); r.render(flow,camera);
      if (queued){
        drops.instanceCount=queued;
        centres.needsUpdate=axis.needsUpdate=true;
        r.autoClear=false; r.render(stamp,camera);r.autoClear=true;
        queued=0;
      }
      phase^=1;
      uniforms.lastWave.value=ping[phase].texture;
    }
    r.setRenderTarget(waves); r.render(normals,camera);
    r.setRenderTarget(light); r.render(rays,camera);
    r.setRenderTarget(null);r.setClearColor(clear,alpha);
  }

  // Reflect the actual room and its floats. Clip the reflected frustum at
  // the waterline, keeping the submerged lip out of the reflected image.
  // The room and game render at different scales. Reuse the closest hull
  // meshes in the existing mirror pass; extra texture fetches and shadows
  // are unnecessary for their distorted reflections.
  const hulls=new T.Group(),nearby=[];
  hulls.visible=false;scene.add(hulls);
  let nextMirror=0;
  function mirrorFleet(cam){
    nearby.length=0;
    const unit=surface.water.unit;
    hulls.scale.setScalar(unit);
    for(const v of surface.water.fleet?.values()||[]){
      if(!v.unit.T.ship || !v.unit.alive || !v.root.visible)continue;
      const dx=v.unit.x-cam.position.x/unit,dz=v.unit.z-cam.position.z/unit;
      v.mirrorDistance=dx*dx+dz*dz;
      if(v.mirrorDistance<18*18)nearby.push(v);
    }
    nearby.sort((a,b)=>a.mirrorDistance-b.mirrorDistance);
    const count=Math.min(nearby.length,4);
    for(let i=0;i<count;i++){
      const v=nearby[i],group=v.parts.hull,hull=group.children[0];
      if(i===hulls.children.length){
        const mesh=new T.Mesh(hull.geometry,new T.MeshBasicMaterial({map:v.M.map}));
        mesh.matrixAutoUpdate=false;hulls.add(mesh);
      }
      const mesh=hulls.children[i];
      mesh.geometry=hull.geometry;mesh.material.map=v.M.map;
      mesh.material.color.setRGB(.67,.66,.62);
      mesh.matrix.copy(v.root.matrix).multiply(v.body.matrix).multiply(group.matrix).multiply(hull.matrix);
      mesh.matrixWorldNeedsUpdate=true;mesh.visible=true;
    }
    for(let i=count;i<hulls.children.length;i++)hulls.children[i].visible=false;
    hulls.visible=count>0;
  }
  function reflect(r,cam) {
    vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    const size=r.getDrawingBufferSize(pixelSize);
    const ratio=Math.min(.68,912/Math.max(size.x,size.y));
    const w=Math.ceil(size.x*ratio),h=Math.ceil(size.y*ratio);
    const close=cam.position.y<A.tank*7 && surface.water.fleet?.size;
    const same=reflection.width===w&&reflection.height===h;
    if(prev.equals(vp)&&same&&(!close||elapsed<nextMirror))return;
    // The picture is looked up with the camera it was made with, so a small
    // turn may use the last one: 17 mirror passes a second are enough at sea level.
    if(close&&same&&elapsed<nextMirror-.04&&cam.getWorldDirection(focus).dot(facing)>.9994)return;
    if(close)mirrorFleet(cam);
    nextMirror=elapsed+.1;
    cam.getWorldDirection(facing);prev.copy(vp); reflection.setSize(w,h);
    eye.copy(cam.position); eye.y*=-1;
    cam.getWorldDirection(focus);focus.y*=-1;focus.add(eye);
    up.set(0,1,0).applyQuaternion(cam.quaternion);up.y*=-1;
    mirror.position.copy(eye);mirror.up.copy(up);mirror.lookAt(focus);
    mirror.updateMatrixWorld();
    const P=mirror.projectionMatrix.copy(cam.projectionMatrix), p=P.elements;
    p[0]*=.84; p[5]*=.84;
    clip.normal.set(0,1,0);clip.constant=.001;
    clip.applyMatrix4(mirror.matrixWorldInverse);
    plane.set(clip.normal.x,clip.normal.y,clip.normal.z,clip.constant);
    corner.set((Math.sign(plane.x)+p[8])/p[0],(Math.sign(plane.y)+p[9])/p[5],-1,(1+p[10])/p[14]);
    plane.multiplyScalar(2/plane.dot(corner));
    p[2]=plane.x;p[6]=plane.y;p[10]=plane.z+1;p[14]=plane.w;
    uniforms.reflectedVP.value.multiplyMatrices(P,mirror.matrixWorldInverse);
    water.visible=false;
    r.setRenderTarget(reflection); r.render(scene,mirror); r.setRenderTarget(null);
    water.visible=true; hulls.visible=false;
  }
  const pixelSize=new T.Vector2(),facing=new T.Vector3();
  return {
    water,
    update(r,cam,dt) {
      const before=elapsed;
      elapsed+=Math.min(dt,.075);
      // Stagger the small crests produced by the rocking toys.
      for(let i=0;i<A.floats.length;i++){
        if(Math.floor(before*1.18+i*.618)===Math.floor(elapsed*1.18+i*.618))continue;
        const [,x,z,w,d,,a]=A.floats[i];
        disturb(x+Math.cos(a)*w*.4,z-Math.sin(a)*w*.4,.25*d,.009);
      }
      if(rain && Math.floor(before*17)!==Math.floor(elapsed*17)){
        const i=Math.floor(elapsed*17);
        disturb(width*.42*Math.sin(i*43.78),depth*.425*Math.sin(i*9.137),.25,-.052);
      }
      uniforms.time.value=elapsed;
      propagation(r,dt);
      reflect(r,cam);
    },
    dispose(){
      for(const m of hulls.children)m.material.dispose();
      scene.remove(hulls);
      delete surface.water;
      for(const t of [...ping,waves,reflection,light,uniforms.chop.value]) t.dispose();
      for(const o of [flow,normals,rays,stamp,water]) o.material.dispose();
      quad.dispose(); grid.dispose(); drops.dispose();
      root.remove(water);water.geometry.dispose();
    }
  };
}
