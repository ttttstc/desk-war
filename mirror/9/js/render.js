// Draws the real world: the camera picture, and the reconstructed table re-lit from that same picture
// (shadows, flashes, soot, molten spots, shock waves), so the battle belongs to the room. Also hides vehicles behind real things.
import './curve.js';
import * as THREE from 'three';
import { noise, ROOM } from './models.js';
import { GLSL_COLOR } from './fx.js';
import { shapeOf, realShape } from './shape.js';
import { Scars, burnPicture, REACH } from './scars.js';

const NL = 10, NS = 4, ND = 6, V3 = THREE.Vector3, V4 = THREE.Vector4;
const WARP = `
  uniform vec4 uShock[${NS}]; uniform vec2 uRes; uniform mat3 uUv; uniform mat4 uPic; uniform sampler2D uCam; uniform float uSrgb;
  vec2 warp(vec2 s){ vec2 o = vec2(0.); float asp = uRes.x / uRes.y; for (int i = 0; i < ${NS}; i++) { vec4 k = uShock[i]; if (k.w <= 0.) continue; vec2 d = (s - k.xy) * vec2(asp, 1.); float r = length(d), e = (r - k.z) / (k.z * .28 + .012); o += normalize(d + 1e-5) / vec2(asp, 1.) * exp(-e * e) * k.w; } return o; }
  vec3 lin(vec3 c){ return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
  // the place w of the world as the camera's last picture shows it: that picture was taken a moment ago, from a little beside where the eye is now
  vec3 camera(vec3 w){ vec4 q = uPic * vec4(w, 1.); vec3 c = texture2D(uCam, clamp((uUv * vec3(q.xy / q.w * .5 + .5 + warp(gl_FragCoord.xy / uRes), 1.)).xy, .0005, .9995)).rgb; return uSrgb > .5 ? lin(c) : c; }`;

export class World {
  constructor(renderer, { external = true } = {}) {
    this.r = renderer; this.scene = new THREE.Scene(); this.bg = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = false; this.cam.matrixWorldAutoUpdate = false; this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.tex = external ? new THREE.ExternalTexture(null) : null;
    const a = n => Array.from({ length: n }, () => new V4());
    this.u = { uShock: { value: a(NS) }, uRes: { value: new THREE.Vector2(1, 1) }, uUv: { value: new THREE.Matrix3() }, uPic: { value: new THREE.Matrix4() }, uEye: { value: new V3(0, 1, 0) }, uRay: { value: new THREE.Matrix4() }, uFar: { value: 100 }, uCam: { value: this.tex }, uLp: { value: a(NL) }, uLc: { value: a(NL) }, uShade: { value: a(ND) }, uSoot: { value: null }, uBox: { value: new V4(0, 0, 1, 1) }, uNoise: { value: noise }, uShadow: { value: .34 }, ...ROOM, uSoft: { value: .007 }, uT: { value: 0 }, uFade: { value: 1 }, uGrid: { value: 0 }, uGridT: { value: 0 }, uSrgb: { value: 1 } };
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec3 d; uniform mat4 uRay; void main(){ d = (uRay * vec4(position.xy, 0., 0.) + uRay[3]).xyz; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: `varying vec3 d; uniform vec3 uEye; uniform float uFar; ${WARP} ${GLSL_COLOR} void main(){ gl_FragColor = vec4(enc(camera(uEye + d / max(-d.y / uEye.y, 1. / uFar))), 1.); }` })); this.back.frustumCulled = false; this.bg.add(this.back);
    this.sun = new THREE.DirectionalLight('#fff', 1.6); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.radius = 2; this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .012; this.scene.add(this.sun, this.sun.target);
    this.burn = burnPicture(renderer); this.scars = new Scars(this.scene, { warp: WARP, u: this.u, burn: this.burn.texture, sun: this.sun });
    this.key = new V3(1, .97, .92); this.amb = new V3(.6, .62, .66); this.level = 1; this.setLight({ intensity: .3 }, true);
  }

  // ---- the reconstructed table ----
  setField(field, surface, tank) {
    this.f = field; if (this.table) { this.scene.remove(this.table); this.table.geometry.dispose(); }
    this.sky = surface.domain === 'air';
    const M = this.shape = this.shape?.of === surface && this.shape.tank === tank ? this.shape : Object.assign((surface.real ? realShape : shapeOf)(surface, tank, field), { of: surface, tank });      // a rematch: the same table
    this.installShape(M);
    // soot map over the table
    const b = field.bounds, m = 1.5, w = b.maxx - b.minx + 2 * m, d = b.maxz - b.minz + 2 * m, px = 2048 / Math.max(w, d); this.box = [b.minx - m, b.minz - m, w, d]; this.u.uBox.value.set(...this.box);
    this.soot?.dispose(); this.soot = new THREE.WebGLRenderTarget(Math.round(w * px), Math.round(d * px), { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter }); this.u.uSoot.value = this.soot.texture; this.stamps = []; this.cleared = false; this.scars.reset(M);
    const R = this.sky ? 7 : Math.hypot(w, d) / 2, cx = b.minx + (b.maxx - b.minx) / 2, cz = b.minz + (b.maxz - b.minz) / 2; this.center = new V3(cx, 0, cz); const sc = this.sun.shadow.camera; sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 1; sc.far = this.sky ? 80 : R * 4 + 10; sc.updateProjectionMatrix(); this.u.uSoft.value = .19 / (2 * R); this.room(surface.light, field); this.sun.position.copy(this.toSun).multiplyScalar(R * 1.8 + 4).add(this.center); this.sun.target.position.copy(this.center); this.sun.target.updateMatrixWorld();
  }
  installShape(M) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(M.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(M.N, 3)); g.setAttribute('tall', new THREE.BufferAttribute(M.tall, 1)); g.setIndex(new THREE.BufferAttribute(M.I, 1)); g.computeBoundingSphere();
    this.table = new THREE.Mesh(g, this.tableMat ||= this.tableMaterial()); this.table.receiveShadow = true; this.table.visible = !this.sky; this.table.renderOrder = -5; this.scene.add(this.table); this.tris = M.I.length / 3;
  }

  updateCover() {
    const field = this.f, s = field.coverSurface();
    const shape = s === field.surface ? this.shape : shapeOf(s,field.tank,field);
    this.scene.remove(this.table); this.table.geometry.dispose();
    this.installShape(shape);
    // Remove decals from lifted objects, preserve the ground's soot texture.
    this.scars.reshape(shape, field);
  }

  tableMaterial() {
    const m = new THREE.ShadowMaterial({ transparent: false, opacity: 1 }); m.blending = THREE.NoBlending; m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u); s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float tall; varying vec3 vW; varying vec3 vNw; varying float vTall; void main() { vW = (modelMatrix * vec4(position, 1.)).xyz; vNw = normal; vTall = tall;');
      s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vW; varying vec3 vNw; varying float vTall; uniform vec4 uLp[${NL}], uLc[${NL}], uShade[${ND}], uBox; uniform sampler2D uSoot, uNoise, uLit; uniform vec4 uLitBox; uniform float uShadow, uSoft, uT, uGrid, uGridT; ${WARP} ${GLSL_COLOR}
        // the light of a room, not of a lamp: the edge of a shadow is as wide as the vehicle is high
        float softSun() { vec3 q = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w; q.z += directionalLightShadows[0].shadowBias; float ph = interleavedGradientNoise(gl_FragCoord.xy) * 6.2831853, s = 0.; for (int i = 0; i < 14; i++) s += texture(directionalShadowMap[0], vec3(q.xy + vogelDiskSample(i, 14, ph) * uSoft, q.z)); return s / 14.; }
        void main() {`).replace(/gl_FragColor = vec4\( color, opacity \* \( 1\.0 - getShadowMask\(\) \) \);/, `
          vec3 base = camera(vW); vec3 n = normalize(vNw); float top = smoothstep(.30, .72, n.y);
          float sh = 1. - (1. - softSun()) * uShadow * mix(.35, 1., top) * texture2D(uLit, (vW.xz - uLitBox.xy) / uLitBox.zw).r;
          for (int i = 0; i < ${ND}; i++) { vec4 q = uShade[i]; if (q.w > 0.) { float d = length(vW.xz - q.xy) / q.z; sh *= 1. - q.w * exp(-d * d * 1.6) * top; } }
          vec4 so = texture2D(uSoot, (vW.xz - uBox.xy) / uBox.zw) * (1. - vTall);      // the map lies on the table: nothing of it on top of a box that stands there
          vec3 c = base * sh; c = c * exp(-so.r * vec3(2.5, 2.85, 3.1)) + .003 * so.r; c = mix(c, (base * 1.12 + .01) * sh, clamp(so.g, 0., 1.) * .6); float bl = smoothstep(.10, .62, so.a); c = mix(c, vec3(dot(c, vec3(.3, .6, .1))) * vec3(.34, .022, .018) + vec3(.004, .0002, .0002), bl * .88);      // thin soot is brown, thick soot black; chips show the bare table
          for (int i = 0; i < ${NL}; i++) { vec4 l = uLp[i]; if (l.w <= 0.) continue; vec3 d = l.xyz - vW; float D = length(d), f = max(0., 1. - D / l.w); f *= f; float nl = max(0., dot(n, d / max(D, 1e-3))) * .85 + .15; c += (base * (1. - so.r * .7) * 1.5 + .012) * uLc[i].rgb * f * nl * .95; }
          float hot = so.b; if (hot > .003) { float nn = texture2D(uNoise, vW.xz * 1.7).g, n3 = texture2D(uNoise, vW.xz * .55 + .37).r; float e = hot * smoothstep(.40, .78, nn * .65 + n3 * .35 + hot * .22) * 1.25; c = mix(c, c * .35, min(1., hot * 1.6)); c += vec3(2.6 * e * e, .55 * e * e * e, .07 * e * e * e * e); }
          if (uGrid > 0.) { vec2 g = abs(fract(vW.xz * 1.) - .5); float ln = smoothstep(.47, .495, max(g.x, g.y)); float sw = exp(-pow((length(vW.xz) - uGridT) / 1.1, 2.)); if (top < .5) { ln = .55 * step(.5, fract(vW.y * 5.)); } c += vec3(.35, .8, 1.) * (ln * .5 + .12) * (sw * 1.6 + .25) * uGrid * smoothstep(uGridT + .5, uGridT - .5, length(vW.xz)); }
          gl_FragColor = vec4(enc(clamp(c, 0., 1.)), 1.);`).replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', ''); if (!s.fragmentShader.includes('vec3 base = camera')) console.error('table shader: patch failed');
    }; return m;
  }

  // ---- soot, molten spots and track marks ----
  /** a burn of radius r; on: what meet() said about the point (a thing), or null for the table */
  scorch(x, y, z, r, heat = 0, on = null, small = false) {
    if (on) { this.scars.add(on.p, on.n, small ? r : r * .62, { hot: heat > .9 }); if (small || on.p[1] > r * .6) return; r *= .7; }
    else if (!small && r > .3) this.scars.graze(x, y, z, r); if (y > 1.5 + this.f.solid(x, z)) return;
    if (!small && r > .2 && this.scars.lay(x, this.f.ground(x, z), z, r, this.f, { hot: false })) { if (heat) this.stamps.push([x, z, r, Math.random() * 6.28, 2, heat]); return; } this.stamps.push([x, z, r, Math.random() * 6.28, 0, heat]);
  }
  meet(x, y, z, dx, dy, dz, side) { return this.scars.meet(x, y, z, dx, dy, dz, side); }
  track(x, z, a, w) { this.stamps.push([x, z, w, a, 1, 0]); }
  /** the shaders of the burn marks, before the first one is needed */
  warm() { this.stamps.push([1e4, 1e4, .1, 0, 0, 0]); this.paint(0); const c = this.ct, r = this.r, ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.soot); r.render(this.sc2, this.flat); r.setRenderTarget(null); r.autoClear = ac; this.ct = c; }
  paint(dt) {
    const r = this.r; if (!this.st) {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.sa = new THREE.InstancedBufferAttribute(new Float32Array(64 * 4), 4); this.sb = new THREE.InstancedBufferAttribute(new Float32Array(64 * 4), 4); g.setAttribute('a', this.sa); g.setAttribute('b', this.sb);
      const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, uniforms: { uBox: this.u.uBox, n: { value: noise }, burn: { value: this.burn.texture } }, vertexShader: 'attribute vec4 a, b; uniform vec4 uBox; varying vec2 q; varying vec4 v; void main(){ q = position.xy * 1.3; float s = sin(a.w), c = cos(a.w); vec2 p = q * a.z; p = vec2(p.x * c - p.y * s, p.x * s + p.y * c); v = vec4(b.xy, a.w, a.z); gl_Position = vec4((a.xy + p - uBox.xy) / uBox.zw * 2. - 1., 0., 1.); }',
        fragmentShader: `varying vec2 q; varying vec4 v; uniform sampler2D n, burn; void main(){ float r = length(q); if (v.x > .5 && v.x < 1.5) { float e = smoothstep(.62, .5, abs(q.x) / 1.3) * smoothstep(.98, .8, abs(q.y)) * smoothstep(.42, .55, abs(q.y)); gl_FragColor = vec4(e * .10 * (.6 + texture2D(n, q + v.z).r), 0., 0., 0.); return; }
          if (v.x > 2.5) { float a = texture2D(n, q * .32 + v.z).r, b = texture2D(n, q * .85 + v.z * 1.7).g; float pool = smoothstep(.80, .34, r + (a - .5) * 1.1 + (b - .5) * .35), drop = smoothstep(.60, .74, b) * smoothstep(1.2, .55, r) * .8; gl_FragColor = vec4(0., 0., 0., max(pool, drop * .8) * v.y); return; }
          vec2 t = floor(fract(vec2(v.z * 7.13, v.z * 3.71)) * 2.); vec4 b = texture2D(burn, (q / ${REACH.toFixed(2)} * .5 + .5 + t) * .5) * step(r, ${(REACH - .02).toFixed(2)}); float n2 = texture2D(n, q * .9 + v.z * 2.).r;
          float hot = v.y * smoothstep(.55, .08, r + (n2 - .5) * 1.2); gl_FragColor = v.x > 1.5 ? vec4(0., 0., hot, 0.) : vec4(max(b.r * .92, b.g * .97), b.a * (1. - b.g), hot, 0.); }` });
      this.st = new THREE.Mesh(g, m); this.st.frustumCulled = false; this.ss = new THREE.Scene(); this.ss.add(this.st);
      this.cool = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: {}, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(1., 1., .955, 1.); }' })); this.cool.frustumCulled = false; this.sc2 = new THREE.Scene(); this.sc2.add(this.cool); this.ct = 0;
    }
    this.scars.update(dt); const ac = r.autoClear; r.autoClear = false; if (!this.cleared) { r.setRenderTarget(this.soot); r.setClearColor(0, 0); r.clear(); this.cleared = true; r.setRenderTarget(null); }
    this.ct += dt; if (this.ct > .05 && this.hotT > 0) { this.ct = 0; r.setRenderTarget(this.soot); r.render(this.sc2, this.flat); r.setRenderTarget(null); } this.hotT = Math.max(0, (this.hotT || 0) - dt);
    if (this.stamps.length) { const n = Math.min(64, this.stamps.length); for (let i = 0; i < n; i++) { const s = this.stamps[i]; this.sa.setXYZW(i, s[0], s[1], s[2], s[3]); this.sb.setXYZW(i, s[4], s[5], 0, 0); if (s[5] && s[4] !== 3) this.hotT = 8; } this.stamps.splice(0, n); this.sa.needsUpdate = this.sb.needsUpdate = true; this.st.geometry.instanceCount = n; r.setRenderTarget(this.soot); r.render(this.ss, this.flat); r.setRenderTarget(null); }
    r.autoClear = ac;
  }

  // ---- light taken from the room ----
  /** light.js found where it comes from and how much of it: { dir, key }, or nothing: from above, the usual way */
  room(light, field) {
    const d = this.toSun ||= new V3(); if (light) { d.set(...light.dir); const h = Math.hypot(d.x, d.z), y = Math.min(.97, Math.max(.42, d.y)), k = Math.sqrt(1 - y * y) / Math.max(h, 1e-4); d.set(d.x * k, y, d.z * k).normalize(); } else d.set(-.29, .925, .24).normalize();
    this.card = light?.sun ? light : null; this.share = light ? Math.min(.65, Math.max(.3, .2 + .8 * light.key)) : .62; this.u.uShadow.value = light ? Math.min(.5, Math.max(.25, light.key)) : .34;
    // the shade of the real things: the camera's picture has it already, the vehicles driving through it have not
    const b = this.box, n = 160, w = Math.max(8, Math.round(b[2] >= b[3] ? n : n * b[2] / b[3])), h = Math.max(8, Math.round(b[2] >= b[3] ? n * b[3] / b[2] : n)), a = new Float32Array(w * h).fill(1), o = new Uint8Array(w * h).fill(255);
    if (light) {
      let top = 0; for (const v of field.h) if (v > top) top = v; const q = Math.hypot(d.x, d.z), st = .16 / Math.max(q, .05), m = Math.min(70, Math.ceil(top / d.y / st));
      for (let j = 0, p = 0; j < h; j++) for (let i = 0; i < w; i++, p++) { const x = b[0] + (i + .5) / w * b[2], z = b[1] + (j + .5) / h * b[3], y = Math.max(0, field.solid(x, z)) + .15; let s = 0; for (let k = 1; k <= m && s < 1; k++) { const t = k * st; s = Math.max(s, (field.solid(x + d.x * t, z + d.z * t) - y - d.y * t) / (.12 + t * .16)); } a[p] = 1 - Math.min(1, s); }
      for (let j = 0, p = 0; j < h; j++) for (let i = 0; i < w; i++, p++) { let s = 0, c = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const x = i + u, y = j + v; if (x >= 0 && y >= 0 && x < w && y < h) { s += a[y * w + x]; c++; } } o[p] = 255 * s / c + .5; }
    }
    ROOM.uLit.value?.dispose(); const t = ROOM.uLit.value = new THREE.DataTexture(o, w, h, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; ROOM.uLitBox.value.set(...b); this.setLight({ intensity: this.lum ?? .3 }, true);
  }
  setLight(l, now) {
    const k = now ? 1 : .06; this.lum = (this.lum ?? l.intensity) + (l.intensity - (this.lum ?? l.intensity)) * k; this.rgb = this.rgb || [1, 1, 1]; if (l.w) l.w.forEach((v, i) => this.rgb[i] += (1 + (v - 1) * .6 - this.rgb[i]) * k); const L = Math.min(1.25, Math.max(.16, this.lum * 2.4)), c = this.rgb.map(v => Math.min(1.35, Math.max(.7, v))); this.level = L;
    this.key.set(c[0] * 1.04, c[1], c[2] * .94).multiplyScalar(L * 1.05); this.amb.set(c[0] * .9, c[1] * .97, c[2] * 1.06).multiplyScalar(L * .62); this.sun.color.setRGB(this.key.x, this.key.y, this.key.z); const share = this.share ?? .62; this.sun.intensity = 3.77 * share / Math.max(.55, this.toSun?.y ?? .8); this.scene.environmentIntensity = (this.envReal ? .72 : L * .62) * (1 - share) / .38;
    // a place whose light is known in numbers: the sun as strong as it is on a white card there, the room as bright as its picture
    this.r.toneMapping = this.card ? THREE.CustomToneMapping : THREE.NeutralToneMapping;
    if (this.card) { const s = this.card.sun, y = Math.max(.42, this.toSun.y); this.sun.color.setRGB(...s); this.sun.intensity = Math.PI / y; this.scene.environmentIntensity = 1; }
  }
  // a small panorama painted from the camera while the player looks around; the vehicles reflect the real room
  probe(f) {
    const r = this.r; if (!this.pano) {
      this.pano = new THREE.WebGLRenderTarget(256, 128, { type: THREE.HalfFloatType, depthBuffer: false }); this.pano.texture.mapping = THREE.EquirectangularReflectionMapping; this.pu = { uCam: this.u.uCam, uUv: this.u.uUv, R: { value: new THREE.Matrix3() }, P: { value: new THREE.Vector2() }, uAv: { value: new V3(.3, .3, .3) }, uWh: { value: new V3(.3, .3, .3) }, uInit: { value: 1 } };
      const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, uniforms: this.pu, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 v; uniform sampler2D uCam; uniform mat3 uUv, R; uniform vec2 P; uniform vec3 uAv, uWh; uniform float uInit; void main(){ float ph = (v.x - .5) * 6.2831853, th = (v.y - .5) * 3.1415927; vec3 d = vec3(cos(th) * cos(ph), sin(th), cos(th) * sin(ph)); float up = smoothstep(.45, .95, d.y); vec3 fill = mix(uAv, uWh, smoothstep(-.3, .5, d.y)) * (.55 + .6 * smoothstep(-.6, .7, d.y)) + uWh * up * 4.5;
          vec3 c = R * d; vec4 o = vec4(fill, uInit); if (c.z < -.05) { vec2 s = vec2(c.x * P.x, c.y * P.y) / -c.z; float w = smoothstep(1., .75, abs(s.x)) * smoothstep(1., .75, abs(s.y)); if (w > 0.) { vec3 k = vec3(0.); for (int i = 0; i < 4; i++) { vec2 j = (vec2(float(i / 2), mod(float(i), 2.)) - .5) * .05; k += texture2D(uCam, (uUv * vec3((s + j) * .5 + .5, 1.)).xy).rgb; } k = pow(k * .25, vec3(2.2)); k += k * k * k * 1.8; o = uInit > .5 ? vec4(mix(fill, k, w), 1.) : vec4(k, w * .5); } } gl_FragColor = o; }` });
      this.pq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); this.pq.frustumCulled = false; this.ps = new THREE.Scene(); this.ps.add(this.pq);
    }
    this.pu.R.value.setFromMatrix4(this.cam.matrixWorldInverse); this.pu.P.value.set(this.cam.projectionMatrix.elements[0], this.cam.projectionMatrix.elements[5]); const L = f.light.intensity; this.pu.uAv.value.set(f.light.r * L, f.light.g * L, f.light.b * L); const w = f.light.w || [1, 1, 1]; this.pu.uWh.value.set(...w.map(v => L * (1 + (v - 1) * .6)));
    const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.pano); r.render(this.ps, this.flat); r.setRenderTarget(null); r.autoClear = ac; this.pu.uInit.value = 0; this.probes = (this.probes || 0) + 1;
  }
  bakeEnv() { if (!this.pano) return; const g = new THREE.PMREMGenerator(this.r), t = g.fromEquirectangular(this.pano.texture); this.env?.dispose(); this.env = t; this.scene.environment = t.texture; this.envReal = true; g.dispose(); }

  // ---- per frame ----
  setCamera(f, toWorldInv, scale, cockpitNear) {
    const c = this.cam, e = this._e ||= new THREE.Matrix4(), q = this._q ||= new THREE.Quaternion(), p = this._p ||= new V3(), s = this._s ||= new V3(), put = (o, m) => { e.compose(p.fromArray(o.position), q.fromArray(o.quaternion), s.set(1, 1, 1)); if (toWorldInv) e.premultiply(toWorldInv); e.decompose(p, q, s); p.multiplyScalar(scale); return m.compose(p, q, s.set(1, 1, 1)); };
    const pic = this.u.uPic.value; put(f.shot || f, pic).invert(); put(f, c.matrixWorld); c.matrix.copy(c.matrixWorld); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.position.copy(p); c.quaternion.copy(q);
    const P = c.projectionMatrix.fromArray(f.projection), n = f.driving && this.sky ? (cockpitNear ?? .3) : f.driving || !f.span ? .08 : Math.max(.08, Math.min(4, p.y * .03)), F = f.span ? 900 : 600; P.elements[10] = -(F + n) / (F - n); P.elements[14] = -2 * F * n / (F - n); c.projectionMatrixInverse.copy(P).invert(); c.near = n; c.far = F;
    // uPic: a place in the world -> where the camera's picture has it; uRay: a spot of the screen -> the way the eye looks there (behind the table's edge the picture is laid on the table's plane, no farther than uFar)
    pic.premultiply(P); const R = this.u.uRay.value.copy(c.matrixWorld).setPosition(0, 0, 0), k = P.elements, r = this._r ||= new THREE.Matrix4(); r.set(1 / k[0], 0, 0, k[8] / k[0], 0, 1 / k[5], 0, k[9] / k[5], 0, 0, 0, -1, 0, 0, 0, 0); R.multiply(r); this.u.uEye.value.copy(c.position); this.u.uEye.value.y = Math.max(.05, c.position.y); this.u.uFar.value = 12 * this.u.uEye.value.y;
  }
  setFeed(f) { if (f.texture3) { this.u.uCam.value = f.texture3; this.u.uSrgb.value = 0; if (f.uv) this.u.uUv.value.fromArray(f.uv); return; } this.u.uCam.value = this.tex; this.u.uSrgb.value = 1; if (f.cameraTexture && this.tex) { if (this.tex.sourceTexture !== f.cameraTexture) { this.tex.sourceTexture = f.cameraTexture; const p = this.r.properties.get(this.tex); p.__webglTexture = f.cameraTexture; p.__webglInit = true; } } if (f.uv) this.u.uUv.value.fromArray(f.uv); }
  syncFx(fx, dt) {
    const u = this.u, v = this._v ||= new V3(), c = this.cam; u.uT.value += dt; u.uLp.value.forEach((q, i) => { const l = fx.lights[i]; if (!l) { q.w = 0; return; } q.set(l.x, l.y, l.z, l.radius); u.uLc.value[i].set(l.r * l.now, l.g * l.now, l.b * l.now, 0); });
    u.uShade.value.forEach((q, i) => { const s = fx.shades[i]; s ? q.set(s.x, s.z, s.r * (1 + s.t * .4), s.k * Math.sin(Math.min(1, s.t / s.T) * Math.PI)) : q.set(0, 0, 1, 0); });
    u.uShock.value.forEach((q, i) => { const s = fx.shocks[i]; if (!s) { q.w = 0; return; } v.set(s.x, s.y, s.z); const d = v.distanceTo(c.position); v.project(c); const k = 1 - s.t / .55; q.set(v.x * .5 + .5, v.y * .5 + .5, s.t * s.speed / d * c.projectionMatrix.elements[5] * .5, v.z < 1 ? s.power * .014 * k * k : 0); });
  }
  /** quick: the shadows are drawn with every second picture, a vehicle has moved a hair's breadth in between */
  render(quick = false) { const r = this.r, sh = r.shadowMap; sh.autoUpdate = false;
    if (this.sky) {
      // Aircraft are fast and the airspace is wide: one sharp shadow map
      // travels with the aircraft in hand and is never a picture behind.
      quick = false; const p = this.escort || this.center;
      this.sun.target.position.set(p.x, p.y || 0, p.z); this.sun.target.updateMatrixWorld();
      this.sun.position.copy(this.sun.target.position).addScaledVector(this.toSun, 40);
    }
    this.shaded = quick ? !this.shaded : true; if (this.shaded) sh.needsUpdate = true; r.autoClear = false; r.setRenderTarget(null); r.clear(); r.render(this.bg, this.flat); r.render(this.scene, this.cam); }
}

// Contact shadows (a negative size: the faint soft patch under something that flies), team marks, selection and order rings: flat quads on the ground
/** the gold angles over a veteran, one to five, a star over a hero; always turned to the camera and never smaller than a few points on the screen */
export class Stripes {
  constructor(scene, max = 48) {
    this.max = max; const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('a', this.a); this.u = { uH: { value: 800 } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: 'attribute vec4 a; uniform float uH; varying vec2 p; varying float r; void main(){ r = a.w; p = position.xy; vec4 v = viewMatrix * vec4(a.xyz, 1.); float s = max(.13, -v.z * 15. / (uH * projectionMatrix[1][1])); v.xy += position.xy * s + vec2(0., s * 1.5); gl_Position = projectionMatrix * v; }',
      fragmentShader: 'varying vec2 p; varying float r; void main(){ float d = 9., t = r > 3.5 ? .095 : .13; if (r > 5.5) { vec2 q = p + vec2(0., .22), k = vec2(.809017, -.587785), l = vec2(-k.x, k.y); q.x = abs(q.x); q -= 2. * max(dot(k, q), 0.) * k; q -= 2. * max(dot(l, q), 0.) * l; q.x = abs(q.x); q.y -= .72; vec2 e = .46 * vec2(-k.y, k.x) - vec2(0., 1.); d = length(q - e * clamp(dot(q, e) / dot(e, e), 0., .72)) * sign(q.y * e.x - q.x * e.y); t = .02; } else for (int i = 0; i < 5; i++) { if (float(i) > r - .5) break; float y = p.y + .78 - float(i) * (r > 3.5 ? .34 : .5); vec2 q = vec2(abs(p.x), y); vec2 e = vec2(.62, -.42); q.y -= .34; float h = clamp(dot(q, e) / dot(e, e), 0., 1.); d = min(d, length(q - e * h)); } float w = fwidth(d), f = 1. - smoothstep(t, t + w, d), o = 1. - smoothstep(t + .12, t + .12 + w * 1.5, d); gl_FragColor = vec4(mix(vec3(.07, .05, .02), vec3(1., .76, .27), f), max(f, o * .82)); }' });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh); this.n = 0;
  }
  begin() { this.n = 0; }
  put(x, y, z, r) { if (this.n < this.max) this.a.setXYZW(this.n++, x, y, z, r); }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (!this.n) return; this.a.clearUpdateRanges(); this.a.addUpdateRange(0, this.n * 4); this.a.needsUpdate = true; }
}
/** soft shadows and rings on the table. What is large (vehicles) follows the ground: a grid that takes its heights from the field, so nothing sinks into the table or into a book beside it; the small marks of the men are single squares */
export class Marks {
  constructor(scene, max = 80) {
    const heights = { uH: { value: null }, uBox: { value: new THREE.Vector4(0, 0, .2, 0) } }; this.u = heights;
    const frag = `varying vec2 p; varying float off; varying vec4 vB, vC; void main(){ if (off > .5) discard; vec2 d = abs(p) - vB.xy; float s = length(max(d, 0.)) + min(max(d.x, d.y), 0.); float ao = vB.z * .5 * exp(-max(s + .03, 0.) * 17.); if (vB.x < 0.) { vec2 e = p / vB.xy; ao = vB.z * exp(-dot(e, e) * 2.2); } float r = length(p), R = vB.w, w = min(.035, R * .13); float ring = R > 0. ? smoothstep(w, w * .35, abs(r - R)) : 0.; float a = vC.a * ring; float A = 1. - (1. - ao) * (1. - a); gl_FragColor = vec4(vC.rgb * a, A); }`;
    const rot = 'attribute vec4 a, b, c, q; varying vec2 p; varying float off; varying vec4 vB, vC;', small = `${rot} void main(){ vB = b; vC = c; off = 0.; float R = a.w; p = position.xz * R; vec3 v = vec3(p.x, 0., p.y); vec3 t = 2. * cross(q.xyz, v); v += q.w * t + cross(q.xyz, t); gl_Position = projectionMatrix * viewMatrix * vec4(a.xyz + v, 1.); }`;
    const large = `${rot} uniform sampler2D uH; uniform vec4 uBox; float at(ivec2 c, float y){ ivec2 S = textureSize(uH, 0); if (c.x < 0 || c.y < 0 || c.x >= S.x || c.y >= S.y) return y; float h = texelFetch(uH, c, 0).r, d = h - y; if (h < -50. || d > .34) return y; return y + d * smoothstep(.035, .075, abs(d)); }
      void main(){ vB = b; vC = c; float R = a.w; p = position.xz * R; vec3 f = vec3(1., 0., 0.); vec3 t = 2. * cross(q.xyz, f); f += q.w * t + cross(q.xyz, t); vec2 e = normalize(f.xz + vec2(1e-5, 0.)); vec2 w = a.xz + e * p.x + vec2(-e.y, e.x) * p.y; vec2 g = (w - uBox.xy) / uBox.z - .5; ivec2 i = ivec2(floor(g)); vec2 k = fract(g); float y = a.y - .012, h = mix(mix(at(i, y), at(i + ivec2(1, 0), y), k.x), mix(at(i + ivec2(0, 1), y), at(i + ivec2(1, 1), y), k.x), k.y); ivec2 S = textureSize(uH, 0), n = ivec2(floor(g + .5)); off = n.x < 0 || n.y < 0 || n.x >= S.x || n.y >= S.y ? 1. : texelFetch(uH, n, 0).r < -50. ? 1. : 0.; gl_Position = projectionMatrix * viewMatrix * vec4(w.x, h + .012, w.y, 1.); }`;
    this.L = [[max, 1, small], [90, 14, large]].map(([max, n, vertexShader]) => {
      const g = new THREE.InstancedBufferGeometry(), P = [], I = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) P.push(i / n * 2 - 1, 0, j / n * 2 - 1); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * (n + 1) + i; I.push(o, o + n + 1, o + n + 2, o, o + n + 2, o + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
      const A = ['a', 'b', 'c', 'q'].map(k => { const v = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); v.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, v); return v; }), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: heights, vertexShader, fragmentShader: frag }), mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1; scene.add(mesh); return { g, A, mesh, max, n: 0 };
    });
  }
  /** the heights of a new table; the middle one of the cells around, so that the steep side of a cup gives no spikes */
  setField(f) { this.u.uH.value?.dispose(); const N = new Float32Array(9), h = Float32Array.from(f.dh, (v, i) => { if (!f.on[i]) return -99; const x = i % f.nx, z = (i - x) / f.nx; let n = 0; for (const b of [-2, 0, 2]) for (const a of [-2, 0, 2]) { const p = x + a, q = z + b, j = p < 0 || q < 0 || p >= f.nx || q >= f.nz ? i : q * f.nx + p; N[n++] = f.on[j] ? f.dh[j] : v; } return N.sort()[4]; }), t = this.u.uH.value = new THREE.DataTexture(h, f.nx, f.nz, THREE.RedFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.unpackAlignment = 4; t.needsUpdate = true; this.u.uBox.value.set(f.x0, f.z0, f.cell, 0); }
  begin() { for (const l of this.L) l.n = 0; }
  put(x, y, z, q, hx, hz, ao, ring, col, alpha) { const R = hx < 0 ? Math.max(-1.5 * hx, -1.5 * hz, ring + .05) : Math.max(hx, hz, ring) + .28, l = this.L[R > .5 && this.u.uH.value ? 1 : 0], A = l.A; if (l.n >= l.max) return; const i = l.n++; A[0].setXYZW(i, x, y + .012, z, R); A[1].setXYZW(i, hx, hz, ao, ring || 0); A[2].setXYZW(i, ...(col || [0, 0, 0]), alpha || 0); A[3].setXYZW(i, q.x, q.y, q.z, q.w); }
  end() { for (const { g, A, mesh, n } of this.L) { g.instanceCount = n; mesh.visible = n > 0; for (const a of A) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } } }
}
