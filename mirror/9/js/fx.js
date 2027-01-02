// Explosions, sparks, smoke, tracers, laser beams, scorch marks, shock waves and the light they throw.
// Fire, smoke, dust, trails and the laser's plasma are simulated in GreenLight Forge (forge/table-wars-fx, baked into game/fx).
// Sparks, clods, tracers and shock waves are drawn by the shaders here.
import * as THREE from 'three';
import { noise, letGo } from './models.js';

const V3 = THREE.Vector3, rand = Math.random, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const COLOR = `
  vec3 fireRamp(float e){ return vec3(e, e * e * .115 + e * .215, e * e * .030 + e * .022); }
  vec3 film(vec3 c){ c *= .92; return clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.); }
  vec3 enc(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(.41667)) - .055, step(.0031308, c)); }`;
export const GLSL_COLOR = COLOR;
const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

/** the big pictures that belong to one unit, and how many of each may be in the air at once */
export const LATE = { explosion_big: 3, thermo: 26, ground_fire: 96 };
/** what makes one fire of the common picture differ from the next */
export const unlike = () => ({ w: .85 + rand() * .35, h: .8 + rand() * .5, lean: (rand() - .5) * .22, sway: .03 + rand() * .07, rate: .82 + rand() * .4, fire: .88 + rand() * .25 });

export async function loadFx(base) {
  const defs = await (await fetch(base + 'fx.json')).json(), L = new THREE.TextureLoader(), T = {};
  const setup = t => { t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; t.onUpdate = letGo; return t; };
  // as plain numbers: Safari would otherwise multiply by alpha while decoding and thin fire would lose its colour
  const load = async f => { try { const r = await fetch(base + f); if (!r.ok) throw new Error(f + ' ' + r.status); return setup(new THREE.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))); } catch (e) { return new Promise((ok, no) => L.load(base + f, t => ok(setup(t)), undefined, no)); } };
  await Promise.all(Object.entries(defs).filter(([, d]) => d && d.file && !d.later).map(async ([k, d]) => { T[k] = await load(d.file); if (k === 'puffs') T[k].minFilter = THREE.LinearMipmapNearestFilter; if (d.mv) d.mvTex = await load(d.mv.file); }));
  /** the pictures marked `later` are big and belong to one unit only: they come with it, and leave with it */
  const extra = async (k, on) => { const d = defs[k]; if (!d || on === !!T[k]) return; if (!on) { T[k].dispose(); d.mvTex?.dispose(); delete T[k]; delete d.mvTex; return; } const [t, m] = await Promise.all([load(d.file), d.mv ? load(d.mv.file) : null]); d.mvTex = m || undefined; T[k] = t; };
  return { defs, T, extra };
}

// ---------- flipbooks: a few big billboards per sheet ----------
class Sheet {
  constructor(fx, name, max, axis) {
    const d = fx.defs[name]; this.d = d; this.max = max; this.live = []; this.axis = axis; const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.e = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    for (const [k, v] of [['iA', this.a], ['iB', this.b], ['iC', this.c], ['iD', this.e]]) { v.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, v); }
    // both sides: a mirrored picture (flip) turns its back to the camera and would not be drawn
    const m = new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, defines: { ...(d.mvTex ? { MV: 1 } : {}), ...(axis ? { AXIS: 1 } : {}), ...(name === 'thermo' || name === 'ground_fire' ? { LIES: 1 } : {}) }, uniforms: { ...fx.shared, t: { value: fx.T[name] }, mv: { value: d.mvTex || null }, uG: { value: new THREE.Vector4(d.cols, d.rows, d.emax || 1, d.gain || 3) }, uAn: { value: new THREE.Vector2(...(d.anchor || [.5, .9])) }, uSoot: { value: new V3(...(d.tint || [.16, .145, .13])) }, uMv: { value: new THREE.Vector2(d.mv?.scale || 0, d.mv?.bias ?? .5) } },
      vertexShader: `attribute vec4 iA, iB, iC, iD; varying vec2 vC; varying vec4 vF, vK; uniform vec2 uAn;
        void main(){ vC = vec2(position.x, 1. - position.y); vF = iB; vK = iD; float s = iA.w; vec2 q = vec2(position.x - uAn.x, position.y - (1. - uAn.y)) * s; if (iB.w < 0.) q.x = -q.x * 1.;
          vec4 c = viewMatrix * vec4(iA.xyz, 1.);
          #ifdef AXIS
            vec3 dir = normalize((viewMatrix * vec4(iC.xyz, 0.)).xyz), up = normalize(cross(normalize(c.xyz), dir)); vec3 p = c.xyz + dir * q.x + up * (iB.w < 0. ? -q.y : q.y); q.x = abs(q.x);
          #else
            q *= iC.xy; q.x += q.y * iC.z;      // one picture, many flames: width, height and lean are each flame's own
            vec3 wu = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); vec3 up = normalize(vec3(0., 1., 0.) * .55 + vec3(wu.xy, 0.) * .45); float cr = cos(iC.w), sr = sin(iC.w); vec2 r = vec2(q.x * cr - q.y * sr, q.x * sr + q.y * cr); vec3 p = c.xyz + vec3(up.y, -up.x, 0.) * r.x + up * r.y;
          #endif
          vec3 g = p; float z0 = p.z, push = min(s * .22, -p.z * .5); p *= (p.z + push) / p.z;            // nearer in depth, same place on the screen
          gl_Position = projectionMatrix * vec4(p, 1.);
          #ifdef LIES
            // what reaches below its foot lies on the table in front of it: the same place on the screen, the depth of the table there
            float H = -dot(c.xyz, wu), h = dot(g - c.xyz, wu); if (h < .02 && H > .1) { g *= (H - .03) / (H - h); if (g.z > p.z) { vec4 e = projectionMatrix * vec4(g, 1.); gl_Position.z = e.z / e.w * gl_Position.w; } }
          #endif
        }`,
      // the numbers of the pictures come a hair too small from the corners at times: rounded, or the first picture of a row is looked for outside the sheet and the smoke is gone for a frame
      fragmentShader: `varying vec2 vC; varying vec4 vF, vK; uniform sampler2D t, mv; uniform vec4 uG; uniform vec3 uSoot, uKey, uAmb; uniform vec2 uMv; ${COLOR}
        vec4 cell(float f, vec2 c){ vec2 g = vec2(mod(f, uG.x), floor(f / uG.x)); return texture2D(t, (g + clamp(c, .004, .996)) / uG.xy); }
        void main(){ float f0 = floor(vF.x + .001), k = max(0., vF.x - f0), f1 = floor(vK.w + .5); vec2 a = vC, b = vC;
          #ifdef MV
            vec2 g = vec2(mod(f0, uG.x), floor(f0 / uG.x)); vec2 fl = (texture2D(mv, (g + clamp(vC, .004, .996)) / uG.xy).rg - uMv.y) * uMv.x * 2.; a -= fl * k; b += fl * (1. - k);
          #endif
          vec4 s = mix(cell(f0, a), cell(f1, b), k); float A = s.a * vF.y, E = pow(s.b, 2.2) * uG.z * vF.z;
          vec3 lit = uSoot * vK.rgb * (s.r * uKey * 2.4 + s.g * uAmb * 1.5); vec3 c = film(lit) * A * 1.0; vec3 fi = film(fireRamp(E * uG.w));
          vec3 o = enc(clamp(lit * 1.0, 0., 1.)) * A; float cov = max(fi.r, fi.g); o = o * (1. - cov * vF.y) + enc(fi) * cov * vF.y; gl_FragColor = vec4(o, max(A, cov * vF.y * .85)); if (gl_FragColor.a < .003) discard; }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; g.instanceCount = 0; fx.group.add(this.mesh);
  }
  // o: pos, size (world width), life scale, rot, alpha, fire, soot [r,g,b], dir (axis sheets), loop, follow(), w h lean sway: its own shape and swing, v: which of the sheet's variants
  add(o) { if (this.live.length >= this.max) this.live.shift(); const q = { t: 0, rate: 1, alpha: 1, fire: 1, soot: [1, 1, 1], rot: 0, flip: rand() < .5 ? -1 : 1, rise: 0, w: 1, h: 1, lean: 0, sway: 0, v: 0, age: 0, ph: rand() * 6.28, ...o, t0: o.t || 0, pos: new V3().copy(o.pos) }; this.live.push(q); return q; }
  frameAt(t, loop) { const T = this.d.times, n = this.d.frames; if (loop && T && t >= T[n - 1]) return n - 1 + clamp((t - T[n - 1]) / (this.d.duration - T[n - 1]), 0, .999); if (!T) return clamp(t / this.d.duration * n, 0, n - 1); let i = Math.min(n - 2, this._i || 0); if (T[i] > t) i = 0; while (i < n - 2 && T[i + 1] <= t) i++; this._i = i; return i + clamp((t - T[i]) / Math.max(1e-4, T[i + 1] - T[i]), 0, .999); }
  step(dt, cam) {
    const L = this.live, D = this.d.duration; for (let i = L.length - 1; i >= 0; i--) { const q = L[i]; if (q.delay > 0) { q.delay -= dt; q.t = q.t0; continue; } q.t += dt * q.rate; q.age += dt; q.pos.y += q.rise * dt; if (q.follow && !q.follow(q, dt)) q.end = q.end ?? .8; if (q.end != null) { q.end -= dt; if (q.end <= 0) { L.splice(i, 1); continue; } } if (!q.loop && q.t >= D) L.splice(i, 1); }
    const S = L.filter(q => !(q.delay > 0)); for (const q of S) q._d = q.pos.distanceToSquared(cam); S.sort((a, b) => b._d - a._d); const n = this.g.instanceCount = Math.min(this.max, S.length);
    for (let i = 0; i < n; i++) { const q = S[i], f = this.frameAt(q.loop ? q.t % D : q.t, q.loop), F = this.d.frames, base = (this.d.variants ? q.v % this.d.variants : 0) * F, next = (f | 0) + 1, k = q.end != null ? clamp(q.end / .8, 0, 1) : 1, inn = q.loop ? clamp(q.age * 2.4, 0, 1) : 1, sw = q.sway ? q.sway * Math.sin(q.age * 2.3 + q.ph) * (1 + .5 * Math.sin(q.age * 5.1 + q.ph * 2)) : 0; this.a.setXYZW(i, q.pos.x, q.pos.y, q.pos.z, q.size * (q.grow ? 1 + q.grow * q.t : 1)); this.b.setXYZW(i, base + f, q.alpha * k * inn, q.fire * k * inn, q.flip); q.dir ? this.c.setXYZW(i, q.dir.x, q.dir.y, q.dir.z, 0) : this.c.setXYZW(i, q.w, q.h * (.45 + .55 * inn) * (1 + .5 * sw), q.lean + sw, q.rot); const pale = this.d.flash ? 1 + 1.5 * clamp((this.d.flash - q.t) / .1, 0, 1) : 1; this.e.setXYZW(i, q.soot[0] * pale, q.soot[1] * pale, q.soot[2] * pale, base + (next < F ? next : q.loop ? 0 : F - 1)); }
    for (const v of [this.a, this.b, this.c, this.e]) { v.clearUpdateRanges(); v.addUpdateRange(0, n * 4); v.needsUpdate = true; } this.mesh.visible = n > 0;
  }
}

// ---------- thousands of sparks, clods and flakes: written once, moved by the vertex shader ----------
class Bits {
  constructor(fx, max) {
    this.max = max; this.i = 0; this.lo = 1e9; this.hi = -1; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = ['p', 'v', 'c', 'm'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); g.instanceCount = max;
    for (let i = 0; i < max; i++) this.A[0].array[i * 4 + 3] = -1e3;
    const m = new THREE.ShaderMaterial({ ...PREMUL, uniforms: fx.shared, vertexShader: `attribute vec4 p, v, c, m; uniform float uT; varying vec3 vC; varying vec2 q; varying vec2 vS;
        void main(){ float t = uT - p.w, k = t / v.w; if (k < 0. || k > 1.) { gl_Position = vec4(0., 0., 9., 1.); return; }
          float dr = max(m.y, .01), e = (1. - exp(-dr * t)) / dr; vec3 w = p.xyz + v.xyz * e; w.y -= .5 * m.x * t * t; vec3 vel = v.xyz * exp(-dr * t); vel.y -= m.x * t; float hit = 0.;
          if (w.y < m.z) { float d = m.z - w.y; hit = 1.; w.y = m.z + .012 + abs(sin(d * 5.)) * .16 * exp(-d * 1.6); vel *= .25; vel.y *= .3; }
          vec4 a = viewMatrix * vec4(w, 1.); vec3 dv = (viewMatrix * vec4(vel, 0.)).xyz; vec2 s = dv.xy; float L = length(s); vec2 d = L > .001 ? s / L : vec2(1., 0.); float sz = abs(c.w) * (c.w > 0. ? .55 : 1.); float st = sz + L * m.w * (c.w > 0. ? 1.35 : 1.); vec2 o = d * position.x * st + vec2(-d.y, d.x) * position.y * sz; a.xy += o; q = position.xy; vS = vec2(k, c.w); vC = c.rgb; gl_Position = projectionMatrix * a; }`,
      fragmentShader: `varying vec3 vC; varying vec2 q; varying vec2 vS; ${COLOR}
        void main(){ float r = length(q); if (vS.y > 0.) { float a = exp(-q.y * q.y * 7.) * (1. - q.y * q.y) * smoothstep(-1., .75, q.x) * smoothstep(1., .8, q.x) * (1. - vS.x * vS.x); float cool = 1. - vS.x * .85; vec3 c = film(vC * vec3(1., cool, cool * cool) * a * 3.); gl_FragColor = vec4(enc(c), max(c.r, c.g) * .3); }
          else { float an = atan(q.y, q.x), ed = .70 + .13 * sin(an * 2. + vC.r * 400.) + .09 * sin(an * 3. + vC.g * 700.); float a = smoothstep(ed, ed - .14, r) * smoothstep(1., .8, vS.x); gl_FragColor = vec4(enc(vC) * a, a); } }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 12; fx.group.add(this.mesh); this.fx = fx;
  }
  // size < 0 = a solid clod, size > 0 = a glowing spark
  put(x, y, z, vx, vy, vz, life, r, g, b, size, grav, drag, floor, stretch) { const i = this.i; this.i = (i + 1) % this.max; const [p, v, c, m] = this.A; p.setXYZW(i, x, y, z, this.fx.shared.uT.value); v.setXYZW(i, vx, vy, vz, life); c.setXYZW(i, r, g, b, size); m.setXYZW(i, grav, drag, floor, stretch); this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i); }
  flush() { if (this.hi < 0) return; for (const a of this.A) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); a.needsUpdate = true; } this.lo = 1e9; this.hi = -1; }
}

// ---------- drifting smoke, trails and dust: simulated puffs (one sheet, four of them), carried along by the vertex shader ----------
class Puffs {
  constructor(fx, max) {
    this.max = max; this.i = 0; this.lo = 1e9; this.hi = -1; this.fx = fx; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = ['p', 'v', 'c', 'm'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); g.instanceCount = max; for (let i = 0; i < max; i++) this.A[0].array[i * 4 + 3] = -1e3;
    // m.w = which puff (0, 1 black smoke, 2 light smoke, 3 dust) + a random fraction. The sheet: R light, G B motion to the next frame, A opacity
    const m = new THREE.ShaderMaterial({ ...PREMUL, uniforms: { ...fx.shared, n: { value: fx.T.puffs }, uM: { value: fx.defs.puffs.mvScale } }, vertexShader: `attribute vec4 p, v, c, m; uniform float uT; varying vec4 vC; varying vec2 q; varying vec3 vR;
        void main(){ float t = uT - p.w, k = t / v.w; if (k < 0. || k > 1.) { gl_Position = vec4(0., 0., 9., 1.); return; }
          float kind = floor(m.w), h = fract(m.w), side = fract(h * 13.) < .5 ? -1. : 1., black = step(kind, 1.5), sand = step(2.5, kind); float e = (1. - exp(-3. * t)) / 3.; vec3 w = p.xyz + v.xyz * e + vec3(.05, m.z, .02) * t; float s = mix(m.x, m.y, 1. - pow(1. - k, 2.2)) * mix(.75 + .75 * fract(h * 29.), 1.08, black);
          float a = (h - .5) * mix(mix(6.28, .7, sand), 1.5, black) + t * .22 * side; float py = position.y * (1. - .28 * sand); vec2 r = vec2(position.x * cos(a) - py * sin(a), position.x * sin(a) + py * cos(a)); vec4 b = viewMatrix * vec4(w, 1.); b.xy += r * s * .93; b.z += s * .35;   // .93 with .465: the empty rim of a cell is cut off
         
          q = vec2(position.x * side, py) * .465 + .5; q.y = 1. - q.y; vR = vec3(mix(mix(6., 1.5, black), 14.99, pow(k, .8)), kind * 2., mix(mix(.75, .5, sand), 1., black)); vC = vec4(c.rgb, min(1., c.a * mix(1.15, 1.4, black)) * smoothstep(0., .07, k) * pow(1. - k, 1.15)); gl_Position = projectionMatrix * b; }`,
      fragmentShader: `varying vec4 vC; varying vec2 q; varying vec3 vR; uniform sampler2D n; uniform float uM; uniform vec3 uKey, uAmb; ${COLOR}
        vec4 cell(float f, vec2 c){ return texture2D(n, (vec2(mod(f, 8.), vR.y + floor(f / 8.)) + clamp(c, .006, .994)) / 8.); }
        void main(){ float f = floor(vR.x), k = vR.x - f; vec2 g = (cell(f, q).gb - .50196) * uM; vec4 s = mix(cell(f, q - g * k), cell(min(f + 1., 15.), q + g * (1. - k)), k); float A = s.a * vC.a; if (A < .004) discard;
          s.r = .5 + (s.r - .5) * vR.z; float l = s.r * 1.7 - .19; gl_FragColor = vec4(enc(clamp(vC.rgb * (uKey * l * 1.1 + uAmb * (.35 + s.r * .9)), 0., 1.)) * A, A); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; fx.group.add(this.mesh);
  }
  // the colour tells which puff it is: dark = burning, sandy = dust, the rest = light smoke
  put(x, y, z, vx, vy, vz, life, r, g, b, alpha, s0, s1, rise) { const i = this.i, kind = r - b > .07 ? 3 : r > .45 ? 2 : rand() * 2 | 0; this.i = (i + 1) % this.max; const [p, v, c, m] = this.A; p.setXYZW(i, x, y, z, this.fx.shared.uT.value); v.setXYZW(i, vx, vy, vz, life); c.setXYZW(i, r, g, b, alpha); m.setXYZW(i, s0, s1, rise, kind + rand() * .998); this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i); }
  flush() { Bits.prototype.flush.call(this); }
}

// ---------- the wave of a fuel-air blast: for a moment the damp air behind it turns white, a thin dome that races outwards and is gone ----------
class Domes {
  constructor(fx, max) {
    this.max = max; this.i = 0; this.fx = fx; const s = new THREE.SphereGeometry(1, 28, 9, 0, 6.2832, 0, 1.5708), g = new THREE.InstancedBufferGeometry(); g.index = s.index; g.setAttribute('position', s.attributes.position); this.A = ['p', 'm'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); for (let i = 0; i < max; i++) this.A[0].array[i * 4 + 3] = -1e3; g.instanceCount = max;
    const m = new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, uniforms: { ...fx.shared, n: { value: noise } }, vertexShader: `attribute vec4 p, m; uniform float uT; varying vec3 vN, vP; varying vec3 vM;
        void main(){ float t = uT - p.w, k = t / m.y; if (k < 0. || k > 1.) { gl_Position = vec4(0., 0., 9., 1.); return; } float r = m.x * (1. - exp(-k * 3.2)) / .959; vec3 w = p.xyz + position * vec3(r, r * .86, r); vec4 c = viewMatrix * vec4(w, 1.); vN = normalize((viewMatrix * vec4(position, 0.)).xyz); vP = c.xyz; vM = vec3(k, m.z, m.w); gl_Position = projectionMatrix * c; }`,
      fragmentShader: `varying vec3 vN, vP; varying vec3 vM; uniform sampler2D n; ${COLOR}
        void main(){ float f = 1. - abs(dot(normalize(vN), normalize(vP))), k = vM.x; float z = texture2D(n, vec2(atan(vN.z, vN.x) * .32 + vM.y, vN.y * .6 + vM.y * 1.7)).r; float rim = smoothstep(.15, .80, f) * smoothstep(1., .80, f) * (.45 + 1.1 * z), a = (rim * .52 + .07 * smoothstep(1., .9, f)) * pow(1. - k, 1.7) * smoothstep(0., .05, k) * vM.z; vec3 c = mix(vec3(1., .80, .56) * 1.25, vec3(.86, .88, .90), smoothstep(0., .45, k)); gl_FragColor = vec4(enc(clamp(c, 0., 1.)) * a, a); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 11; this.mesh.visible = false; this.last = -9; fx.group.add(this.mesh);
  }
  put(x, y, z, r, life, k) { const i = this.i; this.i = (i + 1) % this.max; this.A[0].setXYZW(i, x, y, z, this.fx.shared.uT.value); this.A[1].setXYZW(i, r, life, rand(), k); for (const a of this.A) a.needsUpdate = true; this.last = this.fx.shared.uT.value + life; }
  flush() { this.mesh.visible = this.fx.shared.uT.value < this.last; }
}

// ---------- tracers and rocket flames, rewritten each frame ----------
class Streaks {
  constructor(fx, max) {
    this.max = max; this.n = 0; const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = ['a', 'b', 'c'].map(k => { const q = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, q); return q; });
    const m = new THREE.ShaderMaterial({ ...PREMUL, uniforms: fx.shared, vertexShader: `attribute vec4 a, b, c; varying vec2 q; varying vec4 vC; varying float vG; void main(){ vG = step(a.w, 0.); vec3 p = (viewMatrix * vec4(a.xyz, 1.)).xyz, r = (viewMatrix * vec4(b.xyz, 1.)).xyz, d = r - p; vec3 s = normalize(cross(d, p)); float w = mix(a.w, b.w, position.x); vec3 o = mix(p, r, position.x) + s * position.y * w + normalize(d) * (position.x * 2. - 1.) * w; q = position.xy; if (vG > .5) { q.x = q.x * 2. - 1.; o = r + vec3(q * b.w, b.w); } vC = c; gl_Position = projectionMatrix * vec4(o, 1.); }`,
      fragmentShader: `varying vec2 q; varying vec4 vC; varying float vG; ${COLOR} void main(){ if (vG > .5) { float h = dot(q, q); if (h > 1.) discard; vec3 g = film((vC.rgb * exp(-h * 5.) * (1. - h) * .8 + (vC.rgb * .3 + .7) * exp(-h * 38.) * 3.7) * vC.a); gl_FragColor = vec4(enc(g), max(g.r, max(g.g, g.b)) * .35); return; } float e = abs(q.y), along = smoothstep(0., .8, q.x) * smoothstep(1., .9, q.x); float core = exp(-e * e * 26.), gl = exp(-e * e * 4.5) * (1. - e); vec3 c = film((vC.rgb * gl * .82 + (vC.rgb * .42 + vec3(.58,.55,.47)) * core * 3.) * vC.a * along); gl_FragColor = vec4(enc(c), max(c.r, max(c.g, c.b)) * .35); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 13; fx.group.add(this.mesh);
  }
  begin() { this.n = 0; }
  put(a, b, w0, w1, r, g, bl, k = 1) { if (this.n >= this.max) return; const i = this.n++; this.A[0].setXYZW(i, a.x, a.y, a.z, w0); this.A[1].setXYZW(i, b.x, b.y, b.z, w1); this.A[2].setXYZW(i, r, g, bl, k); }
  /** a round burning point */
  glow(p, size, r, g, bl, k = 1) { this.put(p, p, -1, size, r, g, bl, k); }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const a of this.A) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
}

// ---------- laser: a straight hot core, and around it the torn, burning air of the simulated strip ----------
class Beam {
  constructor(fx) {
    const g = new THREE.BufferGeometry(); const P = [], I = [], N = 1; for (let i = 0; i <= N; i++) P.push(i / N, -1, 0, i / N, 1, 0); for (let i = 0; i < N; i++) I.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    this.u = { ...fx.shared, a: { value: new V3() }, b: { value: new V3() }, col: { value: new V3() }, k: { value: 0 }, w: { value: .1 }, n: { value: noise } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, uniforms: this.u, vertexShader: `uniform vec3 a, b; uniform float w; varying vec3 q; void main(){ vec3 p = (viewMatrix * vec4(a, 1.)).xyz, r = (viewMatrix * vec4(b, 1.)).xyz, d = r - p; float L = length(d); vec3 s = normalize(cross(d, p)); vec3 o = mix(p, r, position.x) + s * position.y * w * 3.; q = vec3(position.xy, L); gl_Position = projectionMatrix * vec4(o, 1.); }`,
      fragmentShader: `uniform vec3 col; uniform float k, uT; uniform sampler2D n; varying vec3 q; ${COLOR}
        void main(){ float x = q.x * q.z, y = q.y * 3., e = abs(y); float n1 = texture2D(n, vec2(x * .11 - uT * 2.6, y * .05 + uT * .3)).r - .5, n2 = texture2D(n, vec2(x * .33 - uT * 5.1, .3 + y * .09)).g - .5; float wob = n1 * .34 + n2 * .16;
          float core = exp(-pow(abs(y + n2 * .10) / (.20 + .05 * sin(uT * 90.)), 2.)); float sheath = exp(-e * 1.5) * (.55 + n1 * 1.5); float f1 = exp(-pow((y - wob * 2.6) / .11, 2.)), f2 = exp(-pow((y + wob * 3.1 + sin(x * 3.2 - uT * 31.) * .28) / .08, 2.)); float edge = smoothstep(1., .55, abs(q.y)), tip = smoothstep(0., .02, q.x);
          vec3 c = (col * sheath * 1.25 + (col * .35 + .85) * core * 5. + mix(col, vec3(1.), .35) * (f1 + f2) * 1.15) * k * edge * tip; c = film(c); gl_FragColor = vec4(enc(c), max(c.r, max(c.g, c.b)) * .45); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 14; this.mesh.visible = false; fx.group.add(this.mesh);
  }
}

// ---------- glare: what flashes dazzles, as through a real lens ----------
class Glare {
  constructor(fx, max = 16) {
    const g = this.g = new THREE.InstancedBufferGeometry(); this.max = max; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); for (const [k, v] of [['a', this.a], ['c', this.c]]) { v.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, v); }
    const m = new THREE.ShaderMaterial({ ...PREMUL, vertexShader: `attribute vec4 a, c; varying vec2 p; varying vec4 k; void main(){ vec4 v = viewMatrix * vec4(a.xyz, 1.); float d = max(.05, -v.z), pull = 1. - min(.5, a.w * .5 / d); p = position.xy * vec2(2.3, 1.); k = c; k.rgb *= smoothstep(.5, 2.4, d); v.xy += p * a.w; v.xyz *= pull; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying vec2 p; varying vec4 k; ${COLOR} void main(){ float r = length(p), fade = smoothstep(1., .15, r); float halo = (exp(-r * r * 7.) * .5 + .05 / (.05 + r * r * 3.2)) * fade; float streak = exp(-abs(p.y) * 46.) * exp(-abs(p.x) * 2.1) * smoothstep(2.3, 1.2, abs(p.x)) * k.w; gl_FragColor = vec4(enc(film((k.rgb + vec3(.10) * k.w) * (halo * .6 + streak * .7))), 0.); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 15; this.mesh.visible = false; fx.group.add(this.mesh);
  }
  /** lights: the strongest first */
  show(lights) {
    let n = 0; for (const l of lights) { if (n >= this.max) break; if (!(l.now > .12)) continue; const s = Math.min(3.4, .35 + l.radius * .34 * Math.min(1.25, .45 + l.now * .2)), k = Math.min(1, l.now * .34); this.a.setXYZW(n, l.x, l.y, l.z, s); this.c.setXYZW(n++, l.r * k, l.g * k, l.b * k, Math.max(0, Math.min(1, (l.now - 1.2) * .35))); }
    this.g.instanceCount = n; this.mesh.visible = n > 0; if (n) for (const a of [this.a, this.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
}

export class FX {
  constructor({ scene, renderer, defs, T, field, quality = 1 }) {
    this.defs = defs; this.T = T; this.scene = scene; this.renderer = renderer; this.f = field; this.group = new THREE.Group(); scene.add(this.group);
    this.shared = { uT: { value: 0 }, uKey: { value: new V3(1, .96, .9) }, uAmb: { value: new V3(.6, .66, .75) } };
    this.sheets = {}; const S = (n, m, ax) => { if (T[n]) this.sheets[n] = new Sheet(this, n, m, ax); };
    S('explosion_a', 10); S('explosion_b', 10); S('impact', 24); S('airburst', 10); S('muzzle', 90, true); S('fire_loop', 44); for (const k in LATE) S(k, LATE[k]); this.domes = new Domes(this, 16); this.due = [];
    this.bits = new Bits(this, 3200 * quality | 0); this.puffs = new Puffs(this, 900 * quality | 0); this.streaks = new Streaks(this, 520); this.beams = Array.from({ length: 6 }, () => new Beam(this)); this.beamN = 0;
    this.lights = []; this.shocks = []; this.shades = []; this.glows = []; this.shake = 0; this.glare = new Glare(this);
    this.pl = [0, 1, 2].map(() => { const l = new THREE.PointLight('#fff', 0, 7, 1.6); scene.add(l); return l; });
  }
  /** nothing burns, smokes or flies any more */
  empty() {
    for (const s of Object.values(this.sheets)) { s.live.length = 0; s.g.instanceCount = 0; s.mesh.visible = false; } for (const l of this.pl) l.intensity = 0;
    for (const b of [this.bits, this.puffs]) { for (let i = 0; i < b.max; i++) b.A[0].array[i * 4 + 3] = -1e3; b.lo = 0; b.hi = b.max - 1; b.flush(); } this.due.length = 0; this.domes.last = -9; this.beginFrame(); this.streaks.end(); for (const b of this.beams) b.mesh.visible = false;
    for (const k of ['lights', 'shocks', 'shades', 'glows']) this[k].length = 0; this.shake = 0; this.glare?.show([]);
  }
  /** a new fight on this or another table: the same shapes and shaders, nothing left of the old one */
  reset(field) { this.f = field; this.empty(); }
  /** a picture that came or left after the start */
  late(name, max = LATE[name]) { const s = this.sheets[name]; if (this.T[name] && !s) this.sheets[name] = new Sheet(this, name, max); else if (s && !this.T[name]) { this.group.remove(s.mesh); s.g.dispose(); s.mesh.material.dispose(); delete this.sheets[name]; } }
  setLight(key, amb) { this.shared.uKey.value.copy(key); this.shared.uAmb.value.copy(amb); }
  floor(x, z) { const h = this.f.solid(x, z); return h === -Infinity ? -8 : h; }

  light(x, y, z, r, g, b, power, life, radius = 4, follow) { this.lights.push({ x, y, z, r, g, b, power, life, T: life, radius, follow }); if (this.lights.length > 24) this.lights.shift(); }
  shock(x, y, z, power, speed = 7) { this.shocks.push({ x, y, z, power, t: 0, speed }); if (this.shocks.length > 4) this.shocks.shift(); }
  sheet(name, o) { return this.sheets[name]?.add(o); }

  sparks(x, y, z, n, o = {}) {
    const { speed = 4, up = .6, dir = null, cone = .5, life = .7, size = .016, col = [1, .55, .16], grav = 5, drag = 1.1, stretch = .028 } = o, fl = this.floor(x, z);
    for (let i = 0; i < n; i++) { let a = rand() * 6.283, u = rand() * 2 - 1, s = Math.sqrt(1 - u * u), dx = Math.cos(a) * s, dy = Math.abs(u) * (up > 0 ? 1 : 0) + up * rand(), dz = Math.sin(a) * s; if (dir) { dx = dir.x + dx * cone; dy = dir.y + dy * cone; dz = dir.z + dz * cone; } const v = speed * (.25 + .75 * rand() * rand() + .2 * rand()), l = life * (.35 + rand() * .9), h = .6 + rand() * .7; this.bits.put(x, y, z, dx * v, dy * v, dz * v, l, col[0] * h, col[1] * h, col[2] * h, size * (.6 + rand()), grav, drag, fl, stretch); }
  }
  clods(x, y, z, n, o = {}) {
    const { speed = 2.6, col = [.07, .06, .05], size = .035, life = 1.5, up = 1 } = o, fl = this.floor(x, z);
    for (let i = 0; i < n; i++) { const a = rand() * 6.283, v = speed * (.3 + rand() * .9), e = .35 + rand() * 1.1 * up, k = .6 + rand() * .9; this.bits.put(x, y + .03, z, Math.cos(a) * v * .7, v * e, Math.sin(a) * v * .7, life * (.6 + rand() * .8), col[0] * k, col[1] * k, col[2] * k, -size * (.35 + rand() * rand() * 1.2), 6, .5, fl, .004); }
  }
  dust(x, y, z, n, o = {}) { const { col = [.62, .56, .48], alpha = .32, speed = 1.4, s0 = .08, s1 = .5, life = 1.5, rise = .1 } = o; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rand() * .7, v = speed * (.6 + rand() * .7); this.puffs.put(x, y + .05, z, Math.cos(a) * v, .15 * rand(), Math.sin(a) * v, life * (.6 + rand() * .7), ...col, alpha * (.6 + rand() * .6), s0, s1 * (.7 + rand() * .6), rise); } }

  // ---- composed effects ----
  muzzle(p, d, size, kind) {
    const s = kind === 'heavy' ? 2.1 : kind === 'round' ? .5 : 1.35; this.sheet('muzzle', { pos: p, dir: d, size: size * s, rate: kind === 'round' ? 2.6 : 1 }); this.light(p.x + d.x * .3, p.y + .1, p.z + d.z * .3, 1, .62, .26, kind === 'heavy' ? 3.4 : kind === 'round' ? .7 : 1.9, kind === 'round' ? .06 : .13, kind === 'heavy' ? 3.4 : 2.3);
    if (kind === 'round') { if (rand() < .5) this.sparks(p.x, p.y, p.z, 2, { dir: d, cone: .25, speed: 5, life: .12 }); return; }
    this.sparks(p.x, p.y, p.z, kind === 'heavy' ? 40 : 18, { dir: d, cone: .28, speed: 7, life: .32, size: .012 });
    const g = this.floor(p.x, p.z); if (p.y - g < 1) this.dust(p.x - d.x * .1, g, p.z - d.z * .1, kind === 'heavy' ? 14 : 8, { speed: kind === 'heavy' ? 2.4 : 1.5, alpha: .22, s1: kind === 'heavy' ? .75 : .45 });
    for (let i = 0; i < 4; i++) this.puffs.put(p.x + d.x * .2 * i, p.y, p.z + d.z * .2 * i, d.x * (2.4 - i * .4), .1, d.z * (2.4 - i * .4), .9 + rand() * .5, .72, .7, .68, .3, .06, .34, .16); if (kind === 'heavy') { this.shock(p.x, p.y, p.z, .5); this.shake = Math.max(this.shake, .25); }
  }
  impact(p, n, kind, on, big) {
    const k = kind === 'bomb' ? 2.1 : big ? 1.7 : kind === 'missile' ? 1.15 : kind === 'rocket' ? 1.15 : 1; const N = new V3(...n).normalize();
    if (kind === 'round') { this.sparks(p.x, p.y, p.z, 5, { dir: N, cone: .9, speed: 3, life: .25, size: .010 }); if (on === 'table') this.puffs.put(p.x, p.y, p.z, N.x * .5, .4, N.z * .5, .5, .6, .56, .5, .3, .03, .16, .1); if (rand() < .25) this.light(p.x, p.y + .1, p.z, 1, .7, .35, .35, .05, 1); return; }
    if (on === 'unit') { this.sheet(rand() < .5 ? 'explosion_a' : 'explosion_b', { pos: p, size: 1.05 * k, rate: 2.1, alpha: .85, fire: .9 }); this.sparks(p.x, p.y, p.z, 46 * k | 0, { dir: N, cone: 1.1, speed: 5.4, life: .55 }); }
    else if (kind === 'missile' || kind === 'bomb' || big) { this.sheet(rand() < .5 ? 'explosion_a' : 'explosion_b', { pos: p, size: 1.45 * k, rate: 1.55 / Math.sqrt(k) }); this.sheet('impact', { pos: p, size: 1.5 * k, soot: [1.75, 1.55, 1.35] }); this.sparks(p.x, p.y, p.z, 50 * k | 0, { speed: 5.5 }); this.clods(p.x, p.y, p.z, 22 * k | 0, { speed: 3 }); this.dust(p.x, p.y, p.z, 14, { speed: 2.4 * k, s1: .7 * k }); }
    else { this.sheet('impact', { pos: p, size: 1.35 * k, soot: [1.75, 1.55, 1.35] }); this.sparks(p.x, p.y, p.z, 24, { dir: N, cone: 1, speed: 4.6, life: .45 }); this.clods(p.x, p.y, p.z, 12); this.dust(p.x, p.y, p.z, 9, { speed: 1.6 }); }
    this.light(p.x + N.x * .15, p.y + .2, p.z + N.z * .15, 1, .58, .22, 2.0 * k, .22 * Math.sqrt(k), 2.6 * k); if (k > 1.5) { this.shock(p.x, p.y + .1, p.z, .8 * k); this.shake = Math.max(this.shake, .3 * k); }
  }
  boom(p, size, dir) {
    const nm = rand() < .5 ? 'explosion_a' : 'explosion_b', g = this.floor(p.x, p.z); this.sheet(nm, { pos: new V3(p.x, g > -4 ? g : p.y, p.z), size: 2.7 * size, rate: .95 / Math.sqrt(size) }); this.sheet('impact', { pos: p, size: 2.3 * size, soot: [2, 1.8, 1.6], fire: .5 });
    this.sparks(p.x, p.y + .15, p.z, 150, { speed: 7.5 * Math.sqrt(size), life: 1.15, size: .017 }); this.sparks(p.x, p.y + .15, p.z, 40, { speed: 3.4, life: 1.9, size: .026, grav: 3.2, col: [1, .42, .08] }); this.clods(p.x, p.y, p.z, 46, { speed: 4, size: .045, life: 2.2 }); this.dust(p.x, g, p.z, 26, { speed: 4.2 * size, alpha: .3, s1: .95 * size, life: 1.7 });
    this.light(p.x, p.y + .55, p.z, 1, .55, .2, 6.5 * size, .95, 5.6 * size); this.light(p.x, p.y + .3, p.z, 1, .92, .8, 9, .09, 8); this.shades.push({ x: p.x, z: p.z, r: 1.1 * size, k: .5, t: 0, T: 2.4 }); this.shock(p.x, p.y + .2, p.z, 1.5 * size, 8.5); this.shake = Math.max(this.shake, .7 * size);
  }
  /** the flamethrower's own rockets go up. The picture is a simulation from GreenLight Forge (explosion_big); the light, the wave, the sparks and the pieces are made here */
  nova(p) {
    const g = this.floor(p.x, p.z), y = g > -4 ? g : p.y; if (!this.sheet('explosion_big', { pos: new V3(p.x, y, p.z), size: this.defs.explosion_big?.worldSize || 5 })) this.boom(p, 2); this.sheet('impact', { pos: p, size: 4.2, soot: [2, 1.8, 1.6], fire: .3, rate: .8 });
    this.sparks(p.x, y + .3, p.z, 240, { speed: 11, life: 1.5, size: .021 }); this.sparks(p.x, y + .4, p.z, 70, { speed: 6, life: 2.6, size: .034, grav: 3, col: [1, .42, .08] }); for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283; this.clods(p.x + Math.cos(a) * 1.1, y, p.z + Math.sin(a) * 1.1, 1, { speed: 9, size: .055, life: 2.4 }); } this.dust(p.x, y, p.z, 44, { speed: 7.5, alpha: .34, s0: .2, s1: 1.5, life: 2.4 });
    this.light(p.x, y + 1.1, p.z, 1, .40, .15, 4.5, 1.6, 9); this.light(p.x, y + 1.2, p.z, 1, .6, .42, 3.5, .16, 9); this.shades.push({ x: p.x, z: p.z, r: 2.4, k: .6, t: 0, T: 3.4 }); this.shock(p.x, y + .3, p.z, 3.2, 10); this.shock(p.x, y + .2, p.z, 1.4, 6.5); this.shake = Math.max(this.shake, 1.6);
  }
  /** a fuel-air rocket: a pale cloud of mixture comes out, hangs, is drawn into its middle, and goes off (all that is in the picture, a simulation from GreenLight Forge: thermo). With the flash: light, a small dome of pressed air, the wave, dust and burning drops */
  thermo(p) {
    const k = .84 + rand() * .32, rate = .97 + rand() * .07, c = .85 + rand() * .4; if (!this.sheet('thermo', { pos: p, size: this.defs.thermo.worldSize * k, rate, w: .9 + rand() * .28, h: .82 + rand() * .34, lean: (rand() - .5) * .16, soot: [c, c * (.94 + rand() * .08), c * (.88 + rand() * .1)], fire: .85 + rand() * .3 })) return false;
    this.sparks(p.x, p.y + .12, p.z, 5, { speed: 1.8, life: .2, size: .009 }); this.due.push({ t: this.defs.thermo.flash / rate, f: () => { this.domes.put(p.x, p.y, p.z, (.78 + rand() * .22) * k, .24 + rand() * .08, .6 + rand() * .25); this.light(p.x, p.y + .3, p.z, 1, .80, .55, 3 * k, .09, 3); this.light(p.x, p.y + .25, p.z, 1, .48, .16, 1.5 * k, .42, 2.3); if (this.shocks.length < 3) this.shock(p.x, p.y + .12, p.z, .5 * k, 5.5); this.dust(p.x, p.y, p.z, 6, { speed: 2.6 * k, alpha: .18, s1: .32, life: .9 }); this.sparks(p.x, p.y + .12, p.z, 14, { speed: 3.2, life: .6, size: .013 }); this.shake = Math.max(this.shake, .22 * k); } }); return true;
  }
  /** fires on the ground: each patch is one flame and perhaps small ones beside it, and no two of them are alike. left(): how many seconds it still burns */
  blaze(x, y, z, left, wait = 0) {
    const d = this.defs.ground_fire, one = !this.sheets.ground_fire; for (let k = 0, n = one ? 1 : 1 + (rand() < .5) + (rand() < .3); k < n; k++) {
      const a = rand() * 6.283, q = k ? .18 + rand() * .3 : rand() * .1, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q, Y = k ? this.floor(X, Z) : y, s = (k ? .34 + rand() * .3 : .74 + rand() * .42), die = k ? rand() * 3 : rand() * .5, c = .7 + rand() * .6; if (k && Math.abs(Y - y) > .12) continue;
      const w = .78 + rand() * .55, h = .72 + rand() * .7, S = s * (one ? 1 : d.worldSize), f = this.sheet(one ? 'fire_loop' : 'ground_fire', { pos: new V3(X, Y + .015, Z), v: rand() * 4 | 0, size: S, w, h, lean: (rand() - .5) * .34, sway: .05 + rand() * .10, rate: .78 + rand() * .55, t: rand() * 2.6, loop: true, delay: wait + rand() * .3 + k * .3, fire: .8 + rand() * .4, soot: [c, c, c], follow: q => { const l = left(); q.size = S * (.5 + .5 * clamp((l - die) / 2.4, 0, 1)); return l > die; } }); if (!f) return;
    }
  }
  airburst(p, size) { this.sheet('airburst', { pos: p, size: 2.2 * size }); this.sparks(p.x, p.y, p.z, 90, { speed: 5.5, up: 0, life: .95 }); this.clods(p.x, p.y, p.z, 14, { speed: 2.4, col: [.05, .05, .055] }); this.light(p.x, p.y, p.z, 1, .6, .25, 3.6, .5, 4.5); this.shock(p.x, p.y, p.z, .8); this.shake = Math.max(this.shake, .3); }

  beginFrame() { this.streaks.begin(); this.beamN = 0; }
  beam(a, b, col, k, w) {
    const B = this.beams[this.beamN++]; if (!B) return; B.mesh.visible = true; B.u.a.value.copy(a); B.u.b.value.copy(b); B.u.col.value.set(...col); B.u.k.value = k; B.u.w.value = w;
  }
  step(dt, camPos) {
    this.shared.uT.value += dt; for (let i = this.due.length - 1; i >= 0; i--) if ((this.due[i].t -= dt) <= 0) this.due.splice(i, 1)[0].f(); this.domes.flush(); for (const s of Object.values(this.sheets)) s.step(dt, camPos); this.bits.flush(); this.puffs.flush(); this.streaks.end(); for (let i = this.beamN; i < this.beams.length; i++) this.beams[i].mesh.visible = false;
    for (let i = this.lights.length - 1; i >= 0; i--) { const l = this.lights[i]; l.life -= dt; if (l.life <= 0) { this.lights.splice(i, 1); continue; } const k = l.life / l.T; l.now = l.power * k * k * (.86 + .28 * rand()); }
    this.lights.sort((a, b) => b.now * b.radius - a.now * a.radius); this.glare.show(this.lights); this.pl.forEach((p, i) => { const l = this.lights[i]; if (!l) { p.intensity = 0; return; } p.position.set(l.x, l.y + .15, l.z); p.color.setRGB(l.r, l.g, l.b); p.intensity = l.now * 2.4; p.distance = l.radius * 1.6; });
    for (let i = this.shocks.length - 1; i >= 0; i--) { const s = this.shocks[i]; s.t += dt; if (s.t > .55) this.shocks.splice(i, 1); } for (let i = this.shades.length - 1; i >= 0; i--) { const s = this.shades[i]; s.t += dt; if (s.t > s.T) this.shades.splice(i, 1); } this.shake *= Math.exp(-5.5 * dt);
  }
}

// ---------- rigid pieces: turrets, hull halves, wheels, jets; eight-corner contact against the real table ----------
export class Rigid {
  constructor(field, fx) { this.f = field; this.fx = fx; this.L = []; this.q = new THREE.Quaternion(); this.v = new V3(); this.r = new V3(); }
  add(obj, half, vel, spin, o = {}) { const b = { obj, points:o.points, half: half.clone(), v: vel.clone(), w: spin.clone(), m: o.m || 1, I: Math.max(.004, (half.x * half.x + half.y * half.y + half.z * half.z) * .42), t: 0, rest: 0, hits: 0, smoke: o.smoke || 0, fire: o.fire || 0, onHit: o.onHit, life: o.life || 1e9, e: o.e ?? .28, soft: o.soft, center: o.center || null }; this.L.push(b); return b; }
  step(dt) {
    // Keep fast fragments on the correct side of thin cover at low FPS.
    const steps = Math.max(1, Math.min(8, Math.ceil(dt*72)));
    for (let i=0; i<steps; i++) this.integrate(dt/steps);
  }
  integrate(dt) {
    const { f, r, v } = this, g = 5.2, where = f.surface?.domain;
    for (let i = this.L.length - 1; i >= 0; i--) {
      const b = this.L[i], o = b.obj; b.t += dt; if (b.rest > 1.2) { if ((b.life -= dt) < 0) { o.parent?.remove(o); this.L.splice(i, 1); } this.trail(b, dt); continue; }
      b.v.y -= g * dt; o.position.addScaledVector(b.v, dt); const wl = b.w.length(); if (wl > 1e-3) { this.q.setFromAxisAngle(v.copy(b.w).divideScalar(wl), wl * dt); o.quaternion.premultiply(this.q).normalize(); } b.w.multiplyScalar(Math.exp(-.25 * dt)); let deep = 0, touch = 0;
      // There is nothing below an air battle to come to rest on, and wreckage that falls into water goes down.
      const wet = where === 'sea' && o.position.y < b.half.y + .03 && f.solid(o.position.x, o.position.z) < .05;
      if (wet) { b.fire = 0; b.smoke = 0; b.v.multiplyScalar(Math.exp(-5 * dt)); b.v.y = Math.min(b.v.y, -.45); b.w.multiplyScalar(Math.exp(-3 * dt)); if (o.position.y < -1.4) { o.parent?.remove(o); this.L.splice(i, 1); continue; } }
      for (let c = where === 'air' || wet ? 99 : 0; c < (b.points?.length || 8); c++) {
        if (b.points?.length) r.copy(b.points[c]);
        else r.set((c & 1 ? 1 : -1) * b.half.x, (c & 2 ? 1 : -1) * b.half.y, (c & 4 ? 1 : -1) * b.half.z);
        r.applyQuaternion(o.quaternion); const x = o.position.x + r.x, y = o.position.y + r.y, z = o.position.z + r.z, h = f.solid(x, z); if (h === -Infinity || y >= h) continue; const pen = h - y; let nx = 0, ny = 1, nz = 0, p = pen;
        if (pen > .22 && f.solid(o.position.x, o.position.z) < h - .2) { const dx = o.position.x - x, dz = o.position.z - z; if (Math.abs(dx) > Math.abs(dz)) { nx = Math.sign(dx); } else nz = Math.sign(dz); ny = 0; p = .03; } else if (pen > .5) p = .5;
        touch++; const vx = b.v.x + b.w.y * r.z - b.w.z * r.y, vy = b.v.y + b.w.z * r.x - b.w.x * r.z, vz = b.v.z + b.w.x * r.y - b.w.y * r.x, vn = vx * nx + vy * ny + vz * nz; if (ny) deep = Math.max(deep, p); else { o.position.x += nx * p; o.position.z += nz * p; } if (vn >= 0) continue;
        const cx = r.y * nz - r.z * ny, cy = r.z * nx - r.x * nz, cz = r.x * ny - r.y * nx, k = 1 + (cx * cx + cy * cy + cz * cz) / b.I, j = -(1 + (vn < -.5 ? b.e : 0)) * vn / k; b.v.x += nx * j; b.v.y += ny * j; b.v.z += nz * j; b.w.x += cx * j / b.I; b.w.y += cy * j / b.I; b.w.z += cz * j / b.I;
        const tx = vx - nx * vn, ty = vy - ny * vn, tz = vz - nz * vn, tl = Math.hypot(tx, ty, tz); if (tl > 1e-3) { const ux = -tx / tl, uy = -ty / tl, uz = -tz / tl, ax = r.y * uz - r.z * uy, ay = r.z * ux - r.x * uz, az = r.x * uy - r.y * ux, kt = 1 + (ax * ax + ay * ay + az * az) / b.I, jt = Math.min(.55 * j + .004, tl / kt); b.v.x += ux * jt; b.v.y += uy * jt; b.v.z += uz * jt; b.w.x += ax * jt / b.I; b.w.y += ay * jt / b.I; b.w.z += az * jt / b.I; }
        if (vn < -1.1 && this.fx && b.hits < 7) { b.hits++; if (!b.soft) { this.fx.sparks(x, h + .02, z, 7, { speed: 2.6, life: .35, size: .012 }); this.fx.dust(x, h, z, 4, { speed: .8, s1: .28, alpha: .25 }); } b.onHit?.(b, -vn, x, h, z); }
      }
      if (deep) o.position.y += deep * .85; if (touch) { b.v.multiplyScalar(Math.exp(-1.2 * dt)); b.w.multiplyScalar(Math.exp(-3.2 * dt)); }
      if (touch && b.v.lengthSq() < .012 && b.w.lengthSq() < .12) b.rest += dt * 4; else b.rest = 0; if (o.position.y < -9) { o.parent?.remove(o); this.L.splice(i, 1); continue; } this.trail(b, dt);
    }
  }
  trail(b, dt) { const p = b.obj.position; if (b.fire > 0) { b.fire -= dt; if (b.v.lengthSq() > .5 && rand() < dt * 60) { this.fx.sparks(p.x, p.y, p.z, 1, { speed: .5, life: .5, size: .03, grav: -.6, col: [1, .4, .07] }); this.fx.puffs.put(p.x, p.y, p.z, 0, .2, 0, 1.1, .09, .085, .08, .5, .05, .3, .35); } else if (rand() < dt * 9) this.fx.puffs.put(p.x, p.y + b.half.y, p.z, 0, .3, 0, 1.7, .12, .115, .11, .3, .05, .3, .5); } }
}
