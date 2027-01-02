// The camera, the light and the picture: everything between the scene and the screen.
import * as THREE from 'three';
import { Sky, U, TIMES, apply, blend } from './sky.js';
import { Sea } from './sea.js';
import { ripples, wear, shader, paint } from './bake.js';
import { coast } from './ice.js';
import { air } from './mat.js';

export const LEVELS = {
  high: { dpr: 2, px: 2560 * 1440, msaa: 4, around: 260, rings: 330, foam: 1024, mirror: .5, shadow: 3072, cube: 512, aurora: 30, tex: 1024, ice: 7, blast: 2048, vol: 48 },
  mid: { dpr: 1.75, px: 1500 * 760, msaa: 4, around: 180, rings: 240, foam: 512, mirror: .34, shadow: 2048, cube: 256, aurora: 16, tex: 512, ice: 6, blast: 2048, vol: 40 },
  low: { dpr: 1, px: 1100 * 620, msaa: 0, around: 140, rings: 180, foam: 512, mirror: 0, shadow: 1024, cube: 256, aurora: 10, tex: 512, ice: 5, blast: 1024, vol: 32 },
};
export class Stage {
  constructor(canvas, level) {
    this.level = level; const q = this.q = LEVELS[level];
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false }); r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setClearColor(0, 1); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(50, 1, .5, 42000); this.scene.add(this.cam);
    U.uWear.value = wear(r, q.tex); this.rip = ripples(r, q.tex);
    this.sky = new Sky(r, q.cube, q.aurora); this.sea = new Sea(r, { ...q, ripples: this.rip }); this.scene.add(this.sky.mesh, this.sea.mesh);
    const l = this.lamp = new THREE.DirectionalLight(0xffffff, 3); l.castShadow = true; l.shadow.mapSize.set(q.shadow, q.shadow); const c = l.shadow.camera; c.left = -74; c.right = 74; c.top = 52; c.bottom = -52; c.near = 10; c.far = 420; l.shadow.bias = -.0006; l.shadow.normalBias = .06; l.shadow.radius = 2; this.scene.add(l, l.target);
    // blasts and muzzle flashes light ships, ice and water
    this.flash = Array.from({ length: 4 }, () => { const p = new THREE.PointLight(0xffffff, 0, 0, 1.6); this.scene.add(p); return { p, t: 0, life: 1, power: 0, r: 10 }; });
    this.coast = new THREE.Mesh(coast(-1.9, 1.15, 21000, 3.1), air(new THREE.MeshStandardMaterial({ color: '#dfe6ee', roughness: .9 }), { key: 'coast', swap: { '#include <color_fragment>': '#include <color_fragment>\n vec3 un=inverseTransformDirection(normalize(vNormal),viewMatrix); float n1=texture(uWear,vOp.xz*.0002).r,n2=texture(uWear,vOp.xy*.0005).r; float rock=smoothstep(.8,.62,un.y+(n1-.5)*.34+(n2-.5)*.22); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.08,.095),rock*.9);', '#include <normal_fragment_maps>': 'vec2 nb=(texture(uWear,vOp.xz*.0009).ba-.5)+(texture(uWear,vOp.xy*.0022).ba-.5); normal=normalize(normal+vec3(nb*1.1,0.));' } })); this.coast.frustumCulled = false; this.scene.add(this.coast);
    this.time = TIMES.dusk; this.exposure = 1; this.t = 0; this.scale = 1; this.hide = [];
    const fs = (f, u) => shader(f, u), H = 'uniform sampler2D T; uniform vec2 e;';
    this.down = fs(H + 'uniform float first; void main(){ vec3 a=texture(T,vUv).rgb*.25; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,i%2==0?-1.:1.); a+=texture(T,vUv+o*e).rgb*.125+texture(T,vUv+o*vec2(e.x*2.,0.)*step(1.,float(i))).rgb*.03125+texture(T,vUv+o*vec2(0.,e.y*2.)).rgb*.03125; } if(first>.5){ float l=max(a.r,max(a.g,a.b)); a*=l/(l+1.1); a=min(a,vec3(18.)); } gl_FragColor=vec4(a,1.); }', { T: { value: null }, e: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = shader(H + 'uniform float k; void main(){ vec3 a=texture(T,vUv).rgb*4.; a+=(texture(T,vUv+e*vec2(1,0)).rgb+texture(T,vUv-e*vec2(1,0)).rgb+texture(T,vUv+e*vec2(0,1)).rgb+texture(T,vUv-e*vec2(0,1)).rgb)*2.; a+=texture(T,vUv+e).rgb+texture(T,vUv-e).rgb+texture(T,vUv+e*vec2(1,-1)).rgb+texture(T,vUv+e*vec2(-1,1)).rgb; gl_FragColor=vec4(a/16.*k,1.); }', { T: { value: null }, e: { value: new THREE.Vector2() }, k: { value: .8 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.final = fs(`uniform sampler2D T,B,R; uniform float ex,t,wet,hurt,zoom,asp,wash; uniform vec3 tint;
      vec3 aces(vec3 c){ c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      // water drops on the lens after a wave breaks over the bow
      vec3 drop(vec2 u,float s,float am){ vec2 g=u*s; vec2 i=floor(g),f=fract(g)-.5; float r=h(i+s),q=h(i*1.7+3.); vec2 o=(vec2(h(i+1.),h(i+2.))-.5)*.55; float run=max(0.,1.-am)*step(.72,q)*.5; o.y-=run; float d=length((f-o)*vec2(1.,.82+run)); float z=.06+.24*r*r; float m=step(1.-am*.55,q)*smoothstep(z,z*.72,d); return vec3((f-o)/z*m,m); }
      void main(){ vec2 u=vUv, c=u-.5; if(wet>.01){ vec2 a=vec2(u.x*asp,u.y); vec3 d=drop(a,7.,wet),d2=drop(a+.37,15.,wet); u-=d.xy*.075*d.z+d2.xy*.03*d2.z; }
       float ca=.0011*(1.+2.*zoom)*dot(c,c)*4.; vec3 a=vec3(texture(T,u+c*ca).r,texture(T,u).g,texture(T,u-c*ca).b); vec3 b=texture(B,u).rgb; a=mix(a,b,.085)+b*.05; if(zoom>.01){ vec3 me=texture(R,vec2(.5)).rgb*.4+texture(R,vec2(.25,.6)).rgb*.3+texture(R,vec2(.75,.6)).rgb*.3; float ml=max(dot(me,vec3(.3,.59,.11)),1e-4),al=dot(a,vec3(.3,.59,.11)),hi=smoothstep(1.5,4.,al/ml); vec3 g=mix(vec3(al),a,.42+.58*hi)*mix(vec3(.84,1.02,1.12),vec3(1.),hi); g=max(ml+(g-ml)*mix(2.3,1.,hi),0.)*clamp(.105/(ml*ex),.3,2.6); a=mix(a,g,zoom); } a*=ex*tint; a*=1.-dot(c,c)*(.62+zoom*.5); a=aces(a*1.18); float l=dot(a,vec3(.2126,.7152,.0722)); a=mix(vec3(l),a,1.08-.75*hurt); a=mix(a,a*a*(3.-2.*a),.24); a+=(h(vUv*vec2(5417.,3371.)+fract(t)*91.)-.5)*.009*(1.-l*.6); a=mix(a,vec3(.86,.91,.94),wash); a=mix(a*12.92,1.055*pow(max(a,0.),vec3(1./2.4))-.055,step(.0031308,a)); gl_FragColor=vec4(a,1.); }`, { T: { value: null }, B: { value: null }, R: { value: null }, ex: { value: 1 }, t: { value: 0 }, wet: { value: 0 }, hurt: { value: 0 }, zoom: { value: 0 }, asp: { value: 1 }, wash: { value: 0 }, tint: { value: new THREE.Vector3(1, 1, 1) } });
    this.set(this.time); this.sky.update(true); this.sky.light(this.scene); this.resize();
  }
  set(s) { this.time = s; apply(s, this.lamp); this.scene.environmentIntensity = s.env; const a = this.sea.uni.uAmb.value; a.copy(s.hor).multiplyScalar(.5).add(new THREE.Color().copy(s.zen).multiplyScalar(.55)).add(new THREE.Color().copy(s.glow).multiplyScalar(.1)); a.g += s.aur * .05; }
  relight() { this.sky.update(true); this.sky.light(this.scene); }
  resize() {
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, this.q.dpr, Math.sqrt(this.q.px / (w * h)) * 1.0001) * this.scale, W = Math.max(2, w * d | 0), H = Math.max(2, h * d | 0); if (this.W === W && this.H === H) return; this.W = W; this.H = H; this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    this.hdr?.dispose(); this.mips?.forEach(m => m.dispose()); this.hdr = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.q.msaa }); this.mips = Array.from({ length: 6 }, (_, i) => new THREE.WebGLRenderTarget(Math.max(2, W >> i + 1), Math.max(2, H >> i + 1), { type: THREE.HalfFloatType, depthBuffer: false })); this.sea.resize(W, H);
  }
  /** a light that flares and dies: place, colour, power, seconds */
  flare(pos, color, power, life, r = 14) { let b = this.flash[0]; for (const f of this.flash) if (f.power * f.t / f.life < b.power * b.t / b.life) b = f; b.p.position.copy(pos); b.p.color.set(color); b.power = power; b.t = b.life = life; b.r = r; }
  frame(dt, center, clear = 0) {
    this.t += dt; U.uTime.value = this.t % 4096; this.r.info.reset(); const s = this.lamp; s.target.position.copy(center); s.position.copy(center).addScaledVector(U.uSun.value, 200);
    this.flash.forEach((f, i) => { f.t = Math.max(0, f.t - dt); const k = f.power * Math.pow(f.t / f.life, 1.6); f.p.intensity = k * 3.2; U.uLp.value[i].set(f.p.position.x, f.p.position.y, f.p.position.z, f.r); U.uLc.value[i].copy(f.p.color).multiplyScalar(k * .0062); });
    U.uFog.value = this.time.fog * (1 - .88 * clear); this.coast.visible = this.cam.fov > 14; this.coast.position.set(this.cam.getWorldPosition(new THREE.Vector3()).x, 0, this.cam.getWorldPosition(new THREE.Vector3()).z);
  }
  render(dt) {
    const r = this.r, f = this.final.uniforms; this.sky.update(); this.sea.reflect(this.scene, this.cam, this.hide); r.setRenderTarget(this.hdr); r.clear(); r.render(this.scene, this.cam); r.shadowMap.autoUpdate = true;
    let src = this.hdr.texture; for (let i = 0; i < this.mips.length; i++) { const m = this.mips[i], u = this.down.uniforms; u.T.value = src; u.e.value.set(.5 / m.width, .5 / m.height); u.first.value = i ? 0 : 1; paint(r, m, this.down); src = m.texture; }
    for (let i = this.mips.length - 1; i > 0; i--) { const a = this.mips[i], u = this.up.uniforms; u.T.value = a.texture; u.e.value.set(1 / a.width, 1 / a.height); paint(r, this.mips[i - 1], this.up); }
    f.T.value = this.hdr.texture; f.B.value = this.mips[0].texture; f.R.value = this.mips.at(-1).texture; f.ex.value = this.time.exp * this.exposure; f.t.value = this.t; f.asp.value = this.W / this.H; paint(r, null, this.final);
  }
}
