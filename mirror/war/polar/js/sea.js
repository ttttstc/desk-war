// The sea: the same twelve waves move the water on screen and lift the ships.
import * as THREE from 'three';
import { U } from './sky.js';
import { dice } from './kit.js';

const N = 12, W = (() => { const r = dice(5), L = [170, 122, 88, 63, 46, 33, 24, 17, 12, 8.6, 6.1, 4.3]; return L.map((l, i) => { const a = 2.62 + (r() - .5) * (i < 2 ? .5 : 1.7), k = Math.PI * 2 / l; return { x: Math.cos(a), z: Math.sin(a), k, a: l * (i < 3 ? .0098 : .0086) * (i > 8 ? 1.15 : 1), w: Math.sqrt(9.81 * k), p: r() * 6.28, q: i < 3 ? .72 : .62 }; }); })();
const wave = Array.from({ length: N }, () => new THREE.Vector4()), ph = new Float32Array(N), am = new Float32Array(N);
let swell = 1, time = 0;
const WAVES = /* glsl */`uniform vec4 uW[${N}]; uniform float uP[${N}];`;

/** height of the water at a point; `cut` skips waves shorter than a hull can feel */
export function height(x, z, cut = 0) {
  let px = x, pz = z, y = 0;
  for (let n = 0; n < 3; n++) { let dx = 0, dz = 0; y = 0; for (let i = 0; i < N; i++) { const w = W[i]; if (6.283 / w.k < cut) break; const f = w.k * (w.x * px + w.z * pz) - ph[i], a = am[i]; y += a * Math.sin(f); const c = Math.cos(f) * a * w.q; dx += c * w.x; dz += c * w.z; } px = x - dx; pz = z - dz; }
  return y;
}
export class Sea {
  constructor(r, o) {
    this.r = r; this.o = o;
    // rings that grow with distance: fine near the eye, wide at the horizon
    const A = o.around, R = o.rings, pos = new Float32Array((R + 1) * A * 3), idx = []; for (let j = 0, n = 0; j <= R; j++) { const q = 2.2 * (Math.pow(30000 / 2.2, j / R) - 1) + j * .35; for (let i = 0; i < A; i++) { const a = (i + (j & 1) * .5) / A * Math.PI * 2; pos[n++] = Math.cos(a) * q; pos[n++] = 0; pos[n++] = Math.sin(a) * q; } }
    for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * A + i, b = j * A + (i + 1) % A, c = a + A, d = b + A; if (j & 1) idx.push(a, b, d, a, d, c); else idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    this.size = 640; const ft = () => new THREE.WebGLRenderTarget(o.foam, o.foam, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.foam = [ft(), ft()]; this.at = new THREE.Vector2(0, 0);
    this.mirror = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 0 }); this.eye = new THREE.PerspectiveCamera(); this.tm = new THREE.Matrix4();
    this.uni = { ...U, uW: { value: wave }, uP: { value: ph }, uRip: { value: o.ripples }, uFoam: { value: null }, uFo: { value: new THREE.Vector3(0, 0, 1 / this.size) }, uMir: { value: this.mirror.texture }, uTm: { value: this.tm }, uMirOn: { value: o.mirror ? 1 : 0 }, uWind: { value: .6 }, uCen: { value: new THREE.Vector3() }, uDeep: { value: new THREE.Color().setRGB(.004, .017, .023, THREE.LinearSRGBColorSpace) }, uBody: { value: new THREE.Color().setRGB(.02, .13, .135, THREE.LinearSRGBColorSpace) }, uAmb: { value: new THREE.Color() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uni, vertexShader: WAVES + `uniform mat4 uTm; uniform vec3 uCen; varying vec3 vW; varying vec2 vP; varying vec4 vM; varying float vD;
      void main(){ vec3 p=(modelMatrix*vec4(position,1.)).xyz; vP=p.xz; float d=distance(p.xz,uCen.xz); vec3 q=p; float cell=d*.03+.5; for(int i=0;i<${N};i++){ vec4 w=uW[i]; float f=w.z*dot(w.xy,p.xz)-uP[i]; float fade=smoothstep(.95,.35,cell*w.z*.42); float a=w.w*fade; float c=cos(f)*a*${'(i<3?.72:.62)'}; q+=vec3(w.x*c,a*sin(f),w.y*c); } float cd=distance(q.xz,cameraPosition.xz); q.y-=cd*cd*.0000000785; vW=q; vD=d; vM=uTm*vec4(q.x,0.,q.z,1.); gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,
      fragmentShader: WAVES + `uniform sampler2D uRip,uFoam,uMir; uniform samplerCube uSky; uniform vec3 uFo,uSun,uSunC,uDeep,uBody,uAmb; uniform float uTime,uFog,uMirOn,uWind; uniform vec4 uLp[4]; uniform vec3 uLc[4]; varying vec3 vW; varying vec2 vP; varying vec4 vM; varying float vD;
      float ggx(float nh,float a){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(3.14159*d*d); }
      void main(){ vec3 V=cameraPosition-vW; float D=length(V); V/=D; float px=max(length(dFdx(vP)),length(dFdy(vP)));
       vec2 s=vec2(0.); float J=1.,var=0.,hh=0.; for(int i=0;i<${N};i++){ vec4 w=uW[i]; float f=w.z*dot(w.xy,vP)-uP[i]; float k=smoothstep(2.2,.5,px*w.z); float ak=w.w*w.z; s+=w.xy*ak*cos(f)*k; J-=(i<3?.72:.62)*ak*sin(f)*k; hh+=w.w*sin(f); var+=ak*ak*.5*(1.-k*k); }
       vec2 wd=vec2(-.866,.5)*uTime; vec2 mv=dFdx(vP),mw=dFdy(vP);
       vec4 a=texture(uRip,vP/3.7+wd*.21),b=texture(uRip,vP.yx/13.+wd.yx*.085+.3),c=texture(uRip,vP/61.+wd*.026+.6);
       float g=.75+.5*smoothstep(.25,.75,texture(uRip,vP/410.).b); float fa=smoothstep(.75,.1,px/3.7*9.),fb=smoothstep(.9,.1,px/13.*7.),fc=smoothstep(1.,.1,px/61.*5.);
       s+=((a.rg-.5)*.42*fa+(b.rg-.5).yx*.5*fb+(c.rg-.5)*.5*fc)*(.35+uWind)*1.25*g; var+=(.0036*(1.-fa)+.005*(1.-fb)+.005*(1.-fc))*(.35+uWind)*1.6*g; 
       vec3 Nn=normalize(vec3(-s.x,max(J,.35),-s.y)); float nv=dot(Nn,V); if(nv<.02){ Nn=normalize(Nn+V*(.02-nv)); nv=.02; }
       float ro=clamp(sqrt(.0016+var*1.1),.03,.6); float F=.02+.98*pow(1.-nv,5.)*(1.-.62*smoothstep(.02,.34,ro));
       vec3 R=reflect(-V,Nn); R.y=abs(R.y)+ro*.22; R=normalize(R); vec3 sky=textureLod(uSky,R,ro*6.5).rgb;
       if(uMirOn>.5){ vec2 uv=vM.xy/vM.w; uv+=Nn.xz*vec2(.055,.055)*(1.-.5*smoothstep(0.,1600.,D)); vec4 m=texture(uMir,clamp(uv,.002,.998)); vec4 m2=texture(uMir,clamp(uv+vec2(0.,.012)*(.4+ro*3.),.002,.998)); m=(m+m2)*.5; sky=mix(sky,m.rgb/max(m.a,.001),clamp(m.a,0.,1.)*.92); }
       // light through the thin crests, and the dark body of deep water
       float crest=smoothstep(-.4,2.6,hh)*smoothstep(1.02,.72,J); float back=pow(max(dot(-V,normalize(uSun*vec3(1.,.3,1.))),0.),3.); vec3 body=uDeep*(.35+6.*dot(uAmb,vec3(.33)))+uBody*(uAmb*(.22+.9*crest)+uSunC*(.028*max(uSun.y,0.)*3.+crest*(.05+.34*back)*.55));
       vec3 H=normalize(uSun+V); float nh=max(dot(Nn,H),0.),nl=max(dot(Nn,uSun),0.); float al=ro*ro+.0012; float spec=ggx(nh,max(al,.012))*(.02+.98*pow(1.-max(dot(V,H),0.),5.))*.25/max(max(nl,nv)*.7+.3*nl,.06)*smoothstep(0.,.05,nl); vec3 col=mix(body,sky,F)+uSunC*min(spec,40.)*1.25;
       // foam: fresh on breaking crests, old and torn behind ships
       vec2 fu=(vP-uFo.xy)*uFo.z+.5; float w=all(greaterThan(fu,vec2(.005)))&&all(lessThan(fu,vec2(.995)))?texture(uFoam,fu).r:0.; w*=smoothstep(.5,.42,max(abs(fu.x-.5),abs(fu.y-.5)));
       float lace=a.a*.5+b.a*.75, big=c.a; float lc=mix(lace,.42,smoothstep(.12,.9,px)); float gust=smoothstep(.35,.8,texture(uRip,vP/230.+wd*.006).b); float cov=smoothstep(.66,.34,J)*(.55+.6*gust)*uWind*1.25; float old=.19*gust*smoothstep(.2,.85,uWind)*(.5+big); float f=clamp(smoothstep(1.02-cov*1.25,1.3-cov*.7,lc+cov*.55)*min(cov*2.2,1.)+smoothstep(.95-old*2.,1.5-old,lc+old)*.5+smoothstep(.72-w*.92,1.2-w*.66,lc+.12+w*.3)*smoothstep(0.02,.25,w),0.,1.);
       vec3 foam=(uAmb*1.05+uSunC*(.1+.5*max(dot(normalize(vec3(-s.x*1.6,1.,-s.y*1.6)),uSun),0.))*.34)*vec3(.86,.93,.96); 
       for(int i=0;i<4;i++){ vec3 l=uLp[i].xyz-vW; float d2=dot(l,l),q=sqrt(d2); l/=q; float at=1./(1.+d2/(uLp[i].w*uLp[i].w)); foam+=uLc[i]*at*(.25+.75*max(l.y,0.))*.5; vec3 h=normalize(l+V); col+=uLc[i]*at*min(ggx(max(dot(Nn,h),0.),max(al,.03))*.03,3.); col+=uLc[i]*at*uBody*.12; }
       col=mix(col,foam*(.75+.35*lc),f*.94);
       vec3 fd=-V; fd.y=max(fd.y,0.)+.012; float fo=1.-exp(-D*uFog*1.15); col=mix(col,textureLod(uSky,fd,3.5).rgb,fo); gl_FragColor=vec4(col,1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -5;
    // stamps of fresh foam
    const sg = new THREE.InstancedBufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); sg.setIndex([0, 1, 2, 0, 2, 3]); this.st = new THREE.InstancedBufferAttribute(new Float32Array(4 * 256), 4); this.st.setUsage(THREE.DynamicDrawUsage); sg.setAttribute('s', this.st); sg.instanceCount = 0; this.n = 0;
    this.stamps = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: { uFo: this.uni.uFo }, vertexShader: 'attribute vec4 s; uniform vec3 uFo; varying vec2 v; varying float a; void main(){ v=position.xy; a=s.w; vec2 p=(s.xy+position.xy*s.z-uFo.xy)*uFo.z*2.; gl_Position=vec4(p,0.,1.); }', fragmentShader: 'varying vec2 v; varying float a; void main(){ gl_FragColor=vec4(a*smoothstep(1.,.15,length(v)),0.,0.,1.); }', blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true })); this.stamps.frustumCulled = false;
    this.old = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { T: { value: null }, o: { value: new THREE.Vector2() }, k: { value: 1 }, e: { value: 1 / o.foam } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D T; uniform vec2 o; uniform float k,e; varying vec2 v; void main(){ vec2 u=v+o; float c=texture(T,u).r; float b=(texture(T,u+vec2(e,0.)).r+texture(T,u-vec2(e,0.)).r+texture(T,u+vec2(0.,e)).r+texture(T,u-vec2(0.,e)).r)*.25; float i=step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.); gl_FragColor=vec4(max(0.,mix(c,b,.06)*k-.00012)*i,0.,0.,1.); }', depthTest: false, depthWrite: false })); this.old.frustumCulled = false; this.old.renderOrder = -1;
    this.fs = new THREE.Scene(); this.fs.add(this.old, this.stamps); this.fc = new THREE.Camera();
  }
  /** fresh foam at a place: radius in metres, strength 0..1 */
  stamp(x, z, r, a) { if (this.n < 256) { this.st.setXYZW(this.n++, x, z, r, a); } }
  tick(dt, t, s, center) {
    time = t; swell = s.swell; for (let i = 0; i < N; i++) { const w = W[i]; am[i] = w.a * (i < 4 ? swell : .55 + .45 * swell); wave[i].set(w.x, w.z, w.k, am[i]); ph[i] = (w.w * t + w.p) % (Math.PI * 2); }
    this.uni.uWind.value = s.wind; const q = this.size / this.o.foam, x = Math.round(center.x / q) * q, z = Math.round(center.z / q) * q; this.old.material.uniforms.o.value.set((x - this.at.x) / this.size, (z - this.at.y) / this.size); this.at.set(x, z); this.uni.uFo.value.set(x, z, 1 / this.size);
    this.old.material.uniforms.T.value = this.foam[0].texture; this.old.material.uniforms.k.value = Math.exp(-dt / 11); this.st.needsUpdate = true; this.stamps.geometry.instanceCount = this.n; this.r.setRenderTarget(this.foam[1]); this.r.render(this.fs, this.fc); this.r.setRenderTarget(null); this.foam.reverse(); this.uni.uFoam.value = this.foam[0].texture; this.n = 0;
    this.mesh.position.set(center.x, 0, center.z); this.uni.uCen.value.copy(this.mesh.position);
  }
  resize(w, h) { this.mirror.setSize(Math.max(8, w * this.o.mirror | 0), Math.max(8, h * this.o.mirror | 0)); }
  /** draws what stands above the water, upside down, for the reflections */
  reflect(scene, cam, hide) {
    if (!this.o.mirror) return; const e = this.eye, p = cam.getWorldPosition(new THREE.Vector3()), look = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())).add(p), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion()));
    e.position.set(p.x, -p.y, p.z); e.up.set(up.x, -up.y, up.z); e.lookAt(look.x, -look.y, look.z); e.near = cam.near; e.far = cam.far; e.updateMatrixWorld(); e.projectionMatrix.copy(cam.projectionMatrix); e.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    this.tm.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(e.projectionMatrix).multiply(e.matrixWorldInverse);
    const v = hide.map(o => o.visible); hide.forEach(o => o.visible = false); this.mesh.visible = false; U.uClip.value = 1; const a = this.r.getClearAlpha(); this.r.setClearAlpha(0); this.r.setRenderTarget(this.mirror); this.r.clear(); this.r.render(scene, e); this.r.setRenderTarget(null); this.r.setClearAlpha(a); this.r.shadowMap.autoUpdate = false; U.uClip.value = 0; this.mesh.visible = true; hide.forEach((o, i) => o.visible = v[i]);
  }
}
