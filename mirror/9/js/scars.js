// What a hit leaves behind: one picture with four different burns (drawn once by the GPU: soot thrown outwards, a charred hole, its broken rim, specks), pressed into
// the table's soot map and, on the things that stand there, laid on their own skin (shape.js), so a mark bends with the orange or the box it is on.
import * as THREE from 'three';
import { GLSL_COLOR } from './fx.js';

export const REACH = 1.2;                                    // a burn of radius 1 fills a square of this half size
/** 2 x 2 burns: r soot, g the charred hole, b height (.5 = the surface), a chips of the bare material */
export function burnPicture(r, size = 1024) {
  const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); rt.texture.anisotropy = 4;
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 v;
    float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float vn(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }
    float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * vn(p); p = mat2(1.62, 1.18, -1.18, 1.62) * p + 11.3; a *= .5; } return s; }
    float dots(vec2 q, float k, float much, float s){ vec2 i = floor(q * k), f = q * k - i; float o = 0.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(float(x), float(y)), c = i + g + s; if (h1(c + 3.1) > much * (1. - smoothstep(.25, 1.15, length((i + g + .5) / k)))) continue; vec2 d = g + .2 + .6 * vec2(h1(c), h1(c + 7.7)) - f; float R = .07 + .2 * pow(h1(c + 5.3), 3.); d *= mat2(1., .25, -.25, 1.); o = max(o, 1. - smoothstep(R * .55, R, length(d) + (vn((q * k + s) * 5.) - .5) * R * .7)); } return o; }
    void main(){ vec2 t = floor(v * 2.), q = (fract(v * 2.) * 2. - 1.) * ${REACH.toFixed(2)}; float s = 17.3 * t.x + 41.7 * t.y + 5.; float r = length(q); vec2 d = q / max(r, 1e-4);
      vec2 w = q + .22 * (vec2(fbm(q * 2.3 + s), fbm(q * 2.3 + s + 19.)) - .5); float rw = length(w);
      float wide = fbm(d * 1.5 + s + r * .4), fine = fbm(d * 3.1 + s * 1.7 + r * .5), hair = vn(d * 11. + s + r * 1.1), cloud = fbm(w * 3.1 + s), dust = fbm(q * 23. + s), grit = vn(q * 74. + s);
      // a dense patch with a torn edge, smoke drawn thin around it, a few tongues where the blast went, dust and specks over all of it
      float edge = .30 + .42 * (wide - .45) + .62 * (cloud - .47) + .22 * (fbm(q * 7. + s + 31.) - .47), body = 1. - smoothstep(edge - .24, edge + .40, rw), haze = pow(max(0., 1. - r / 1.14), 1.5) * smoothstep(.05, .75, cloud) * .66;
      float ray = smoothstep(.42, .80, fine) * (.65 + .35 * hair) * (1. - smoothstep(.16, 1.0 - .3 * hair, r)) * smoothstep(.05, .2, r);
      float soot = 1. - (1. - body * (.40 + .56 * cloud)) * (1. - haze) * (1. - ray * .34) * (1. - .75 * exp(-r * r * 22.)); soot *= .86 + .28 * dust + .10 * (grit - .5); float sp = max(dots(q, 9., .16, s), dots(q, 19., .22, s + 9.)); soot = max(soot, sp * .7);
      float R = .10 + .16 * (fbm(d * 1.9 + s + 3.) - .36), rough = fbm(q * 15. + s + 4.), hr = r + (rough - .5) * .10, hole = 1. - smoothstep(R - .03, R + .03, hr);
      float rim = exp(-pow((hr - R - .035) / .036, 2.)) * smoothstep(.22, .6, fbm(d * 4. + s + 8.)), chips = exp(-pow((r - R - .05 - .07 * wide) / .05, 2.)) * smoothstep(.52, .60, fbm(q * 9. + s + 2.));
      soot *= 1. - smoothstep(.90, 1.14, r); float hi = .5 + rim * .24 - hole * (.24 + .24 * rough) - sp * .06 - chips * .12 + (dust - .5) * .16 * body; gl_FragColor = vec4(clamp(soot, 0., 1.), hole, clamp(hi, 0., 1.), chips * (1. - hole)); }` });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), sc = new THREE.Scene(), ac = r.autoClear; q.frustumCulled = false; sc.add(q); r.autoClear = false; r.setRenderTarget(rt); r.render(sc, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); r.setRenderTarget(null); r.autoClear = ac; m.dispose(); q.geometry.dispose(); return rt;
}

const CAP = 24000;                                           // points of all burns on things together; the oldest fade out before their place is needed
export class Scars {
  /** warp: the shader text that gives the camera picture (render.js), u: its uniforms, sun: the light */
  constructor(scene, { warp, u, burn, sun }) {
    const g = this.g = new THREE.BufferGeometry(), at = (n) => new THREE.BufferAttribute(new Float32Array(CAP * n), n).setUsage(THREE.DynamicDrawUsage); this.A = { position: at(3), normal: at(3), q: at(2), m: at(4) }; for (const k in this.A) g.setAttribute(k, this.A[k]); g.setIndex(this.I = new THREE.BufferAttribute(new Uint32Array(CAP * 6), 1).setUsage(THREE.DynamicDrawUsage)); g.setDrawRange(0, 0);
    this.u = { ...u, uBurn: { value: burn }, uHead: { value: 0 }, uNow: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) } }; this.sun = sun; this.live = []; this.head = 0; this.top = 0;
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, vertexShader: 'attribute vec2 q; attribute vec4 m; varying vec2 vQ; varying vec4 vM; varying vec3 vP, vN; void main(){ vQ = q; vM = m; vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vQ; varying vec4 vM; varying vec3 vP, vN; uniform sampler2D uBurn; uniform float uHead, uNow; uniform vec3 uSun; ${warp} ${GLSL_COLOR}
        void main(){ float left = smoothstep(0., .22, (${CAP.toFixed(1)} * .98 - (uHead - vM.y)) / ${CAP.toFixed(1)}), r = length(vQ); if (left <= 0. || r > ${(REACH - .02).toFixed(2)}) discard;
          float t = floor(vM.x + .5), hit = mod(t, 8.) < 3.5 ? 1. : 0.; t = mod(t, 4.); vec2 tile = vec2(mod(t, 2.), floor(t / 2.)), k = (vQ / ${REACH.toFixed(2)} * .5 + .5 + tile) * .5, kx = dFdx(k), ky = dFdy(k); vec4 b = texture2D(uBurn, k);
          vec3 base = camera(vP), N = normalize(vN), sx = dFdx(vP), sy = dFdy(vP), a1 = cross(sy, N), a2 = cross(N, sx); float det = dot(sx, a1);
          // the broken rim catches the light of the room, the far wall of the hole does not
          vec3 bump = (texture2D(uBurn, k + kx).b - b.b) * a1 + (texture2D(uBurn, k + ky).b - b.b) * a2; float slope = -dot(bump, uSun) * sign(det) / max(abs(det), 1e-9) * vM.w * hit; slope = clamp(slope * .55, -1., 1.);
          float soot = b.r * (hit > .5 ? 1. : .8), hole = b.g * hit, chips = b.a * hit, a = 1. - exp(-soot * 2.7); vec3 c = base * vec3(.085, .062, .048) + .0025;
          c = mix(c, base * .018 + .002, hole); a = max(a, hole * .97); c = mix(c, base * 1.25 + .012, chips * .75); a = max(a, chips * .8);
          c += (base * .8 + .01) * max(slope, 0.); c *= 1. + min(slope, 0.) * .8; a = max(a, abs(slope) * .75);
          float age = uNow - vM.z, hot = max(0., b.g * 1.1 + b.r * .35 - .15) * exp(-age * .8) * step(7.5, vM.x); c += vec3(2.4, .52, .07) * hot * hot * 1.3; a = max(a, min(1., hot));
          gl_FragColor = vec4(enc(clamp(c, 0., 1.)), a * left); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -4; this.mesh.visible = false; scene.add(this.mesh);
  }
  /** a new table, or the same one cleaned */
  reshape(shape, field) {
    this.shape = shape;
    this.live = this.live.filter(mark => {
      if (!mark.dynamic) return true;
      const [x,y,z] = mark.p;
      if (field.solid(x,z) >= y-.12) return true;
      this.I.array.fill(0,mark.o*6,(mark.o+mark.n)*6);
      this.I.addUpdateRange(mark.o*6,mark.n*6); this.I.needsUpdate = true;
      return false;
    });
    this.liveField = field;
  }
  reset(shape) { this.liveField = null; this.shape = shape; this.live = []; this.head = 0; this.top = 0; this.u.uHead.value = 0; this.g.setDrawRange(0, 0); this.mesh.visible = false; }
  update(dt) { this.u.uNow.value += dt; this.u.uHead.value += (this.head - this.u.uHead.value) * Math.min(1, dt * 1.5); this.u.uSun.value.copy(this.sun.position).sub(this.sun.target.position).normalize(); }
  /** the point of a thing a shot really meets: { p, n } ; null: it met the table */
  meet(x, y, z, dx, dy, dz, side) {
    const M = this.shape; if (!M?.things) return null; const l = Math.hypot(dx, dy, dz); let h = l > 1e-6 ? M.ray(x - dx / l * .7, y - dy / l * .7, z - dz / l * .7, dx / l, dy / l, dz / l, 1.5) : null;
    if (!h && side) { const v = this.nearest(x, y, z, .45, .02); if (v) h = { p: [M.P[v.i * 3], M.P[v.i * 3 + 1], M.P[v.i * 3 + 2]], v: v.i }; } if (!h) return null;
    const ids = h.v != null ? [h.v] : [M.I[h.tri], M.I[h.tri + 1], M.I[h.tri + 2]], n = [0, 0, 0]; let tall = 0; for (const i of ids) { for (let c = 0; c < 3; c++) n[c] += M.N[i * 3 + c]; tall = Math.max(tall, M.tall[i]); } if (tall < .5) return null; const q = Math.hypot(...n) || 1; return { p: h.p, n: n.map((v) => v / q) };
  }
  nearest(x, y, z, r, low) { const { P, I, tall, near } = this.shape; let best = r * r, i = -1; near(x, z, r, (t) => { for (let u = 0; u < 3; u++) { const v = I[t + u], a = P[v * 3] - x, b = P[v * 3 + 1] - y, c = P[v * 3 + 2] - z, d = a * a + b * b + c * c; if (d < best && tall[v] > .5 && P[v * 3 + 1] > low) { best = d; i = v; } } }); return i < 0 ? null : { i, d: Math.sqrt(best) }; }
  /** fire at the foot of a thing blackens it too */
  graze(x, y, z, r) { if (!this.shape?.things) return; const v = this.nearest(x, y, z, r * .7, .08); if (!v) return; const { P, N } = this.shape, i = v.i * 3; this.add([P[i], P[i + 1], P[i + 2]], [N[i], N[i + 1], N[i + 2]], Math.sqrt(r * r - v.d * v.d) * .9, { hole: false }); }
  /** a burn on the open table: one flat piece, as sharp as the ones on things; false: too near an edge or a step for that */
  lay(x, y, z, r, field, o) {
    const far = r * REACH; for (let k = 0; k < 12; k++) { const a = k * .5236, f = k % 2 ? 1.25 : .7, u = x + Math.cos(a) * far * f, w = z + Math.sin(a) * far * f, q = field.idx(u, w); if (q < 0 || !field.on[q]) return false; if (!field.wall[q] && Math.abs(field.ground(u, w) - y) > .03) return false; }
    const c = [[-1, -1], [-1, 1], [1, 1], [1, -1]], P = new Float32Array(12), N = new Float32Array(12); c.forEach(([a, b], i) => { P.set([x + a * far, y, z + b * far], i * 3); N[i * 3 + 1] = 1; }); this.write([0, 1, 2, 0, 2, 3], new Map([[0, 0], [1, 1], [2, 2], [3, 3]]), P, N, [x, y, z], [0, 1, 0], r, o); return true;
  }
  /** a burn of radius r at a point p of a thing, n: straight out of it */
  add(p, n, r, o) {
    const M = this.shape, { P, N, I } = M, far = r * REACH, id = new Map(), tri = [];
    const on = (v) => { const x = P[v * 3] - p[0], y = P[v * 3 + 1] - p[1], z = P[v * 3 + 2] - p[2]; return x * x + y * y + z * z < far * far; }, front = (v) => N[v * 3] * n[0] + N[v * 3 + 1] * n[1] + N[v * 3 + 2] * n[2] > -.15;
    M.near(p[0], p[2], far, (t) => { const A = I[t], B = I[t + 1], C = I[t + 2]; if ((on(A) || on(B) || on(C)) && front(A) && front(B) && front(C)) tri.push(A, B, C); });
    if (!tri.length) return; for (const v of tri) if (!id.has(v)) id.set(v, id.size); this.write(tri, id, P, N, p, n, r, o);
  }
  write(tri, id, P, N, p, n, r, { hole = true, hot = false } = {}) {
    const a = Math.random() * 6.283, s0 = Math.abs(n[1]) < .9 ? [0, 1, 0] : [1, 0, 0];
    let ux = s0[1] * n[2] - s0[2] * n[1], uy = s0[2] * n[0] - s0[0] * n[2], uz = s0[0] * n[1] - s0[1] * n[0]; const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul; const wx = n[1] * uz - n[2] * uy, wy = n[2] * ux - n[0] * uz, wz = n[0] * uy - n[1] * ux, ca = Math.cos(a), sa = Math.sin(a);
    const nv = id.size; if (nv * 2 > CAP || tri.length > nv * 6) return;
    let o = this.head % CAP; if (o + nv > CAP) { this.head += CAP - o; o = 0; } const seq = this.head; this.head += nv; this.top = Math.max(this.top, o + nv);
    this.live = this.live.filter((q) => { if (q.o >= o + nv || q.o + q.n <= o) return true; this.I.array.fill(0, q.o * 6, (q.o + q.n) * 6); this.I.addUpdateRange(q.o * 6, q.n * 6); return false; }); const field = this.liveField, cell = field?.idx(p[0],p[2]);
    const dynamic = cell >= 0 && field.h[cell] > field.baseHeight[cell];
    this.live.push({ o, n: nv, dynamic, p: dynamic ? [...p] : null });
    const { position: AP, normal: AN, q: AQ, m: AM } = this.A, kind = (Math.random() * 4 | 0) + (hole ? 0 : 4) + (hot ? 8 : 0), t0 = this.u.uNow.value;
    for (const [v, k] of id) {
      const j = o + k, x = P[v * 3] - p[0], y = P[v * 3 + 1] - p[1], z = P[v * 3 + 2] - p[2], u = x * ux + y * uy + z * uz, w = x * wx + y * wy + z * wz, flat = Math.hypot(u, w), f = flat > 1e-6 ? Math.hypot(x, y, z) / flat / r : 0;      // measured along the skin, so nothing is drawn out round a corner
      AP.setXYZ(j, P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); AN.setXYZ(j, N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); AQ.setXY(j, (u * ca - w * sa) * f, (u * sa + w * ca) * f); AM.setXYZW(j, kind, seq, t0, r);
    }
    const X = this.I.array; for (let i = 0; i < nv * 6; i++) X[o * 6 + i] = i < tri.length ? o + id.get(tri[i]) : o; this.I.addUpdateRange(o * 6, nv * 6); for (const k in this.A) { const q = this.A[k]; q.addUpdateRange(o * q.itemSize, nv * q.itemSize); q.needsUpdate = true; } this.I.needsUpdate = true; this.g.setDrawRange(0, this.top * 6); this.mesh.visible = true;
  }
}
