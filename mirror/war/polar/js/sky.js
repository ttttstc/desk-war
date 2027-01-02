// Sky, clouds, stars and northern lights. One shader draws the visible sky, the sky that the sea mirrors and the light on the ships.
import * as THREE from 'three';
import { NOISE, paint, shader } from './bake.js';

/** uniforms every material in the scene shares */
export const U = {
  uSky: { value: null }, uFog: { value: 1e-4 }, uClip: { value: 0 }, uTime: { value: 0 }, uFrost: { value: .5 }, uWear: { value: null },
  uSun: { value: new THREE.Vector3(1, .1, 0) }, uSunC: { value: new THREE.Color() },
  uHor: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uCloud: { value: new THREE.Vector4() }, uCloudC: { value: new THREE.Color() }, uAur: { value: 0 }, uStar: { value: 0 }, uNoise: { value: null },
  uLp: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 1)) }, uLc: { value: Array.from({ length: 4 }, () => new THREE.Color(0, 0, 0)) },
};
const SKY = /* glsl */`
uniform vec3 uSun,uSunC,uHor,uZen,uGlow,uCloudC; uniform vec4 uCloud; uniform float uAur,uStar,uTime; uniform sampler2D uNoise;
float s2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 air(vec3 d){ float h=max(d.y,0.), mu=max(dot(d,uSun),0.); float az=max(dot(normalize(d.xz+1e-5),normalize(uSun.xz)),0.);
 vec3 c=mix(uHor,uZen,1.-exp(-h*4.2)); c=mix(c,uGlow,exp(-h*(7.-3.*az))*(.18+.82*pow(az,3.))*.9); c+=uSunC*(pow(mu,10.)*.05+pow(mu,90.)*.16+pow(mu,900.)*.6); return c; }
// r: cover, g: light that gets through towards the sun
vec2 bank(vec3 d){ float y=d.y+.035; if(y<.002)return vec2(0.); vec2 drift=uTime*vec2(.0011,.0004); vec2 p=d.xz/(y+.055)*.085; vec2 st=vec2(.55,1.);
 vec2 q=p*st+drift; vec2 wq=q+.05*(texture(uNoise,q*1.9).rg-.5); float a=texture(uNoise,wq).r, b=texture(uNoise,wq*2.7+drift).g, c=texture(uNoise,wq*7.1-drift).r; float e=texture(uNoise,wq*19.).g; float n=a*.56+b*.28+c*.13+e*.05; float lim=1.-uCloud.x; float cov=smoothstep(lim,lim+uCloud.y,n);
 vec2 l=normalize(uSun.xz)*.016/(.4+abs(uSun.y)*3.); float s=0.; for(int i=1;i<5;i++){ vec2 r=wq+l*float(i); s+=max(0.,texture(uNoise,r).r*.56+texture(uNoise,r*2.7+drift).g*.28+.09-lim); } return vec2(cov,exp(-s*uCloud.z)); }
float wisps(vec3 d){ if(d.y<.03)return 0.; vec2 p=d.xz/(d.y+.12)*.03; p=mat2(.86,.5,-.5,.86)*p; p.x*=.22; vec2 w=p+.03*(texture(uNoise,p*3.).rg-.5)+uTime*.0002; return smoothstep(.47,.8,texture(uNoise,w*vec2(1.,2.4)).r*.62+texture(uNoise,w*vec2(3.,9.)).g*.38)*smoothstep(.03,.25,d.y); }
vec3 lights(vec3 d,float j){ vec3 c=vec3(0.); if(d.y<.02)return c; for(int i=0;i<AUR;i++){ float f=(float(i)+j)/float(AUR); float h=1.+f*f*1.5; vec2 p=d.xz/(d.y*.9+.16)*h; vec2 w=p*.045+vec2(uTime*.0016,uTime*.0005); w+=.16*(texture(uNoise,w*.55+uTime*.0009).rg-.5); float v=texture(uNoise,w).r; float band=pow(clamp(1.-abs(v-.5)*(15.+6.*f),0.,1.),2.2); float ray=.45+.55*texture(uNoise,vec2(w.x*5.+w.y*2.,w.y*.6)*1.7).g; vec3 k=mix(vec3(.1,1.,.45),mix(vec3(.15,.55,.9),vec3(.75,.18,.72),smoothstep(.45,1.,f)),smoothstep(.12,.8,f)); c+=k*band*ray*exp(-f*2.7)*smoothstep(0.,.1,f+.03); } return c*(5.4/float(AUR))*smoothstep(.02,.2,d.y); }
vec3 heaven(vec3 d,float j){ vec3 c=air(d); 
 if(uStar>.01&&d.y>0.){ vec3 a=abs(d); vec2 g=a.y>a.x&&a.y>a.z?d.xz/a.y:a.x>a.z?d.yz/a.x+7.:d.xy/a.z+13.; for(int k=0;k<2;k++){ vec2 u=g*(k==0?70.:160.),i=floor(u),f=fract(u)-.5; float r=s2(i+float(k)*31.); vec2 o=(vec2(s2(i+3.),s2(i+9.))-.5)*.7; float b=step(k==0?.86:.8,r)*pow(s2(i+17.),5.); c+=uStar*b*smoothstep(.13,.0,length(f-o))*mix(vec3(.7,.82,1.),vec3(1.,.86,.7),s2(i+5.))*(.75+.25*sin(uTime*3.+r*90.))*smoothstep(0.,.18,d.y); } }
 if(uAur>.01)c+=uAur*lights(d,j);
 float w=wisps(d)*uCloud.w; c=mix(c,c*.55+uSunC*.055+uGlow*.32,w*.75);
 vec2 b=bank(d); if(b.x>.001){ float mu=max(dot(d,uSun),0.); float rim=b.y*(.35+2.3*pow(mu,5.)+5.*pow(mu,40.)); vec3 k=uCloudC*(.55+.45*b.y)+uSunC*rim*.085+uGlow*b.y*.34; k+=uAur*vec3(.03,.13,.09)*.16; float far=smoothstep(.0,.13,d.y+.01); c=mix(c,mix(air(d)*.92,k,.35+.65*far),b.x*(.35+.65*far)); }
 return c; }
`;
export class Sky {
  constructor(r, size, steps) {
    this.r = r; this.face = 0;
    this.cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    const n = new THREE.WebGLRenderTarget(1024, 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false });
    const m = shader(NOISE + 'void main(){ vec2 w=vUv+.03*vec2(tf(vUv+.2,8.)-.5,tf(vUv+.7,8.)-.5); gl_FragColor=vec4(smoothstep(.12,.84,tf(w,4.)),smoothstep(.12,.84,tf(w.yx+.31,8.)),tf(w+.5,16.),1.); }'); paint(r, n, m); m.dispose(); U.uNoise.value = n.texture;
    this.faceMat = shader(SKY.replaceAll('AUR', '14') + `uniform int uFace; void main(){ vec2 p=vUv*2.-1.; vec3 d=uFace==0?vec3(1.,-p.y,-p.x):uFace==1?vec3(-1.,-p.y,p.x):uFace==2?vec3(p.x,1.,p.y):uFace==3?vec3(p.x,-1.,-p.y):uFace==4?vec3(p.x,-p.y,1.):vec3(-p.x,-p.y,-1.); d=normalize(d); if(d.y<0.){ vec3 a=air(vec3(d.x,0.,d.z)); gl_FragColor=vec4(mix(a,a*vec3(.16,.2,.23),smoothstep(0.,-.25,d.y)),1.); return; } vec3 c=heaven(d,.5); gl_FragColor=vec4(min(c,vec3(30.)),1.); }`, { ...U, uFace: { value: 0 } });
    U.uSky.value = this.cube.texture;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { ...U, uInv: { value: new THREE.Matrix4() } }, depthWrite: false, depthTest: true,
      vertexShader: 'uniform mat4 uInv; varying vec3 vD; void main(){ gl_Position=vec4(position.xy,1.,1.); vec4 a=uInv*vec4(position.xy,1.,1.); vD=a.xyz/a.w; }',
      fragmentShader: 'varying vec3 vD;' + SKY.replaceAll('AUR', String(steps)) + 'void main(){ vec3 d=normalize(vD); vec3 c=heaven(d.y<0.?normalize(vec3(d.x,0.,d.z)):d,s2(gl_FragCoord.xy)); float mu=dot(d,uSun); c+=uSunC*smoothstep(.99993-.00002,.99997,mu)*9.*step(.0,d.y+.01)*(1.-.97*bank(d).x); gl_FragColor=vec4(min(c,vec3(60.)),1.); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10; const inv = this.mesh.material.uniforms.uInv.value, v = new THREE.Matrix4();
    this.mesh.onBeforeRender = (_r, _s, cam) => { v.extractRotation(cam.matrixWorld); inv.copy(v).multiply(cam.projectionMatrixInverse); this.mesh.material.uniformsNeedUpdate = true; };
    this.pm = new THREE.PMREMGenerator(r); this.pm.compileCubemapShader();
  }
  /** redraws one side of the mirrored sky, or all of it */
  update(all) { for (let i = 0; i < (all ? 6 : 1); i++) { this.faceMat.uniforms.uFace.value = this.face; paint(this.r, this.cube, this.faceMat, this.face); this.face = (this.face + 1) % 6; } }
  /** light from the whole sky for the ships and the ice */
  light(scene) { const old = this.env; this.env = this.pm.fromCubemap(this.cube.texture); scene.environment = this.env.texture; old?.dispose(); }
}

// Times of day. Colours are linear light, not screen colours.
const C = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
export const TIMES = {
  dusk: { az: 24, el: 4.6, sun: C(6.4, 2.75, .95), hor: C(.62, .42, .34), zen: C(.045, .085, .19), glow: C(1.55, .62, .2), cloud: [.56, .27, 5.2, .9], cloudC: C(.12, .115, .15), aur: 0, star: 0, fog: .00016, swell: 1, snow: .12, wind: .7, key: 3.2, exp: 1, env: 1 },
  storm: { az: 52, el: 7, sun: C(.42, .46, .52), hor: C(.15, .185, .225), zen: C(.05, .068, .094), glow: C(.2, .22, .25), cloud: [.9, .5, 3.2, 0], cloudC: C(.085, .1, .125), aur: 0, star: 0, fog: .0013, swell: 1.45, snow: 1, wind: 1, key: .5, exp: 2.0, env: 1.15 },
  aurora: { az: -38, el: 21, sun: C(.3, .36, .46), hor: C(.018, .036, .056), zen: C(.0035, .0075, .018), glow: C(.03, .06, .075), cloud: [.36, .3, 4, .25], cloudC: C(.012, .017, .024), aur: .3, star: 1.1, fog: .00022, swell: .85, snow: .1, wind: .55, key: .55, exp: 2.9, env: 1.1 },
  day: { az: 64, el: 15, sun: C(5.6, 4.5, 3.3), hor: C(.5, .62, .76), zen: C(.04, .13, .36), glow: C(.95, .8, .64), cloud: [.5, .25, 4.6, 1], cloudC: C(.26, .3, .37), aur: 0, star: 0, fog: .00013, swell: .8, snow: .05, wind: .5, key: 3.4, exp: .9, env: 1 },
};
/** the state between two times of day */
export function blend(a, b, t) { const o = {}; for (const k in a) o[k] = a[k].isColor ? a[k].clone().lerp(b[k], t) : Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * t) : a[k] + (b[k] - a[k]) * t; return o; }
export function apply(s, lamp) {
  const e = s.el * Math.PI / 180, a = s.az * Math.PI / 180; U.uSun.value.set(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)); U.uSunC.value.copy(s.sun); U.uHor.value.copy(s.hor); U.uZen.value.copy(s.zen); U.uGlow.value.copy(s.glow); U.uCloud.value.fromArray(s.cloud); U.uCloudC.value.copy(s.cloudC); U.uAur.value = s.aur; U.uStar.value = s.star; U.uFog.value = s.fog;
  const m = Math.max(s.sun.r, s.sun.g, s.sun.b); lamp.color.copy(s.sun).multiplyScalar(1 / m); lamp.intensity = s.key * (m > 1 ? 1.5 : 1);
}
