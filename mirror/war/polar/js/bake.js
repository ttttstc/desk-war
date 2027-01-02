// Pictures that are drawn once by the graphics card at the start: noise, water ripples, paint, explosions.
import * as THREE from 'three';
import { dice } from './kit.js';

export const NOISE = /* glsl */`
float h1(vec3 p){ p = fract(p*.3183099+vec3(.71,.113,.419)); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
 return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
// noise that repeats after n cells
float tn(vec2 x,float n){ vec2 i=floor(x),f=fract(x); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h2(mod(i,n)),h2(mod(i+vec2(1,0),n)),f.x),mix(h2(mod(i+vec2(0,1),n)),h2(mod(i+vec2(1,1),n)),f.x),f.y); }
float tf(vec2 u,float n){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*tn(u*n,n); n*=2.; a*=.5; } return s; }
`;
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false;
/** draws `frag` (vUv in 0..1) over the whole target */
export function paint(r, target, mat, layer) { quad.material = mat; const a = r.autoClear; r.autoClear = false; r.setRenderTarget(target, layer); r.render(quad, flat); r.setRenderTarget(null); r.autoClear = a; }
export const shader = (frag, uniforms = {}, o = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'precision highp sampler3D; varying vec2 vUv;\n' + frag, depthTest: false, depthWrite: false, ...o });
function tile(r, size, frag, o = {}) { const t = new THREE.WebGLRenderTarget(size, o.h || size, { type: o.type || THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, anisotropy: o.aniso || 8 }); const m = shader(NOISE + frag, o.uniforms); paint(r, t, m); m.dispose(); return t.texture; }

/** small waves as slopes (rg), their height (b) and foam lace (a); repeats */
export const ripples = (r, size) => tile(r, size, `
float w(vec2 u){ float s=0.; for(int i=0;i<26;i++){ float f=float(i); vec2 k=floor((h22(vec2(f,3.7))*2.-1.)*(5.+f*1.5)+vec2(3.+f*.55,1.)); float l=max(length(k),1.); s+=sin(6.28318*dot(k,u)+f*2.4+1.1*sin(6.28318*dot(floor(k.yx*.4+1.),u)))*1.25/pow(l,1.12); } return s*.42; }
vec2 cell(vec2 u,float n){ vec2 p=u*n,i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 g=vec2(x,y),o=h22(mod(i+g,n)); float d=length(g+o-f); if(d<a){b=a;a=d;} else if(d<b)b=d; } return vec2(a,b-a); }
void main(){ float e=1./float(${size}); float c=w(vUv); vec2 g=vec2(w(vUv+vec2(e,0.))-c,w(vUv+vec2(0.,e))-c)/e*.05;
 vec2 q=vUv+.035*vec2(tf(vUv,7.)-.5,tf(vUv+.37,7.)-.5); float a=1.-smoothstep(.0,.2,cell(q,13.).y),b=1.-smoothstep(.0,.24,cell(q+.21,31.).y),d=1.-smoothstep(0.,.3,cell(q+.4,67.).y); float foam=clamp(a*.75+b*.55+d*.35,0.,1.)*smoothstep(.28,.62,tf(vUv+.13,5.)*1.15);
 gl_FragColor=vec4(g*.5+.5,c*.5+.5,foam); }`, { aniso: 16 });
/** grime (r), fine scratches and grain (g), slopes of small dents (ba) */
export const wear = (r, size) => tile(r, size, `
float b(vec2 u){ return tf(u,9.)*.7+tf(u+.3,37.)*.3; }
float scratch(vec2 u){ float s=0.; for(int i=0;i<34;i++){ float f=float(i); vec2 o=h22(vec2(f,1.3)),d=normalize(h22(vec2(f,8.1))*2.-1.+vec2(.7,0.)); vec2 p=fract(u-o+.5)-.5; float l=.03+.16*h2(vec2(f,5.)),x=dot(p,d),y=dot(p,vec2(-d.y,d.x))+.004*sin(x*60.+f); s+=smoothstep(.0011,.0002,abs(y))*smoothstep(l,l*.4,abs(x))*(.4+.6*h2(vec2(f,2.))); } return clamp(s,0.,1.); }
void main(){ float e=1./float(${size}),c=b(vUv); vec2 g=vec2(b(vUv+vec2(e,0.))-c,b(vUv+vec2(0.,e))-c)/e*.022; gl_FragColor=vec4(smoothstep(.25,.8,tf(vUv,4.)),clamp(scratch(vUv)*.8+tf(vUv+.5,60.)*.4-.1,0.,1.),g*.5+.5); }`);

/** a solid block of repeating noise for smoke; r: soft billows, g: fine detail */
export function cloud(n = 48) {
  const r = dice(11), D = new Uint8Array(n * n * n * 4), lat = k => Float32Array.from({ length: k * k * k }, () => r()), O = [6, 12, 24].map(k => [k, lat(k)]), W = [[5, Array.from({ length: 125 }, () => [r(), r(), r()])], [10, Array.from({ length: 1000 }, () => [r(), r(), r()])]];
  const s = t => t * t * (3 - 2 * t);
  for (let z = 0, o = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) {
    let v = 0, a = .55; for (const [k, L] of O) { const X = x / n * k, Y = y / n * k, Z = z / n * k, i = X | 0, j = Y | 0, l = Z | 0, u = s(X - i), w = s(Y - j), q = s(Z - l), g = (p, h, m) => L[((l + m) % k * k + (j + h) % k) * k + (i + p) % k]; v += a * ((g(0, 0, 0) * (1 - u) + g(1, 0, 0) * u) * (1 - w) * (1 - q) + (g(0, 1, 0) * (1 - u) + g(1, 1, 0) * u) * w * (1 - q) + (g(0, 0, 1) * (1 - u) + g(1, 0, 1) * u) * (1 - w) * q + (g(0, 1, 1) * (1 - u) + g(1, 1, 1) * u) * w * q); a *= .5; }
    const B = W.map(([k, L]) => { const X = x / n * k, Y = y / n * k, Z = z / n * k, i = X | 0, j = Y | 0, l = Z | 0; let d = 9; for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let h = -1; h < 2; h++) { const p = L[((l + c + k) % k * k + (j + b + k) % k) * k + (i + h + k) % k], e = (i + h + p[0] - X) ** 2 + (j + b + p[1] - Y) ** 2 + (l + c + p[2] - Z) ** 2; if (e < d) d = e; } return 1 - Math.min(1, Math.sqrt(d)); });
    D[o] = 255 * Math.min(1, v * .55 + B[0] * .6); D[o + 1] = 255 * Math.min(1, B[1] * .75 + v * .25); D[o + 3] = 255;
  }
  const t = new THREE.Data3DTexture(D, n, n, n); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

/** moving pictures of one blast: 8 x 8 steps in time. rgb: smoke lit from the left above (r), from behind (g), own glow (b); a: cover.
 * kind 0: fire ball turning into smoke, 1: a column of water, 2: a puff of smoke */
export function blast(r, vol, size, kind) {
  const t = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const m = shader(`uniform sampler3D V; uniform float F; uniform int K;
  float dens(vec3 p,float t){ 
    if(K==1){ float h=sin(min(t*1.25,1.)*3.1416)*1.5+.12, r=.13+.42*t+.2*max(0.,-.55-p.y)*(1.+t); float rad=length(p.xz); if(rad>r*1.9+t*.6)return -1.; vec3 q=vec3(p.x*.55,p.y*.34-t*.1+t*t*.5,p.z*.55)+.2; float n=texture(V,q).r*.9+texture(V,q*3.1).g*.45; float top=-.9+h*(.75+.5*texture(V,vec3(p.xz*.9,.3)).r); float d=(1.-rad/(r*(1.-.42*clamp((p.y+.9)/h,0.,1.))+.05*n))*1.5+n*1.25-1.05; d*=smoothstep(top+.1,top-.32,p.y)*smoothstep(-.96,-.84,p.y); float base=smoothstep(.17+t*.5,.0,abs(rad-t*.55))*smoothstep(-.55+.2*t,-.9,p.y)*(n-.28)*1.8; return max(d,base)*(1.-smoothstep(.55,1.,t)); }
    float R=K==0?.28+.56*pow(t,.33):.34+.5*pow(t,.6); vec3 c=vec3(0.,K==0?-.16+.3*t:-.1+.16*t,0.); vec3 q=p-c; float l=length(q*vec3(1.,K==0?.92:1.,1.)); if(l>R*1.75)return -1.; vec3 s=q/(R*2.3); float roll=t*.5; s.y-=roll*.4; s+=F>=0.?vec3(.13,.4,.71):vec3(0.);
    float n=texture(V,s*.85).r, f=texture(V,s*2.3+.31).g, g=texture(V,s*5.1+.7).g; float d=1.-l/R+(n-.62)*1.25+(f-.5)*.42+(g-.5)*.16; return d*(1.-smoothstep(.62,1.,t)*(.75+.5*(1.-n))); }
  void main(){ vec2 g=vUv*8.; vec2 id=floor(g); float n=id.x+(7.-id.y)*8.; if(abs(n-F)>.5)discard; float t=n/63.; vec2 u=(fract(g)*2.-1.)*1.02; vec3 o=vec3(u,1.3),d=vec3(0,0,-1); const int S=34; float st=2.6/float(S),T=1.,A=0.,B=0.,E=0.; vec3 L=normalize(vec3(-.55,.75,.45)); o.z-=st*h2(vUv*937.+F);
   for(int i=0;i<S;i++){ vec3 p=o+d*st*float(i); float a=dens(p,t); if(a>.0){ a=min(a*(K==1?7.:11.),9.)*st; float s=0.; for(int j=1;j<5;j++) s+=max(0.,dens(p+L*.1*float(j),t))*1.2; float b=0.; for(int j=1;j<3;j++) b+=max(0.,dens(p-vec3(0,0,1)*.16*float(j),t))*1.45; float k=1.-exp(-a*1.9); A+=T*k*exp(-s*1.25); B+=T*k*exp(-b*1.5);
      if(K==0){ float hot=clamp(.5-t*1.75+max(0.,dens(p,t))*1.35+(texture(V,p*.8+t*.3).g-.52)*2.1+.5*smoothstep(.16,.0,t),0.,1.); E+=T*k*hot*hot*1.25; } T*=1.-k; if(T<.01)break; } }
   float al=1.-T, edge=smoothstep(1.,.86,max(abs(u.x),abs(u.y))); al*=edge; gl_FragColor=vec4(vec3(A,B,E)/max(1.-T,.02),al); }
  `.replace('float h2', 'float h2_') , { V: { value: vol }, F: { value: 0 }, K: { value: kind } });
  m.fragmentShader = m.fragmentShader.replace('uniform sampler3D V;', NOISE + 'uniform sampler3D V;');
  const step = f => { m.uniforms.F.value = f; r.setRenderTarget(t); const x = f % 8, y = 7 - (f / 8 | 0), s = size / 8; t.scissorTest = true; t.scissor.set(x * s, y * s, s, s); paint(r, t, m); };
  return { texture: t.texture, steps: 64, step, done: () => m.dispose() };
}
