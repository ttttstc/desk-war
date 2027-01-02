// Everything in this mode is built by code: no model, picture or sound is downloaded.
// Kit collects bevelled parts, each with its own surface, into one geometry.
import * as THREE from 'three';

export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** a repeatable stream of numbers in 0..1 */
export function dice(seed) { let s = seed >>> 0 || 1; const f = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; f.in = (a, b) => a + (b - a) * f(); f.pick = L => L[f() * L.length | 0]; return f; }

const P = (() => { const r = dice(7), a = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i; i--) { const j = r() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return Uint8Array.from([...a, ...a]); })();
const G = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
/** gradient noise, about -1..1 */
export function noise(x, y) {
  const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = X & 255, b = Y & 255;
  const g = (i, j) => { const d = G[P[P[a + i] + b + j] & 15]; return d[0] * (u - i) + d[1] * (v - j); };
  const s = u * u * u * (u * (u * 6 - 15) + 10), t = v * v * v * (v * (v * 6 - 15) + 10);
  return 1.5 * mix(mix(g(0, 0), g(1, 0), s), mix(g(0, 1), g(1, 1), s), t);
}
export function fbm(x, y, n = 4) { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += a * noise(x, y); a *= .5; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; } return s; }

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
const V = a => new THREE.Vector3(...a), R = a => q.setFromEuler(e.set(...(a || [0, 0, 0])));
/** a surface: colour, roughness, metal, own light */
export const surf = (c, r = .6, m = 0, g = 0) => { const k = new THREE.Color(c); return { c: [k.r, k.g, k.b], r, m, g }; };
export class Kit {
  constructor() { this.p = []; this.c = []; this.s = []; this.stack = [new THREE.Matrix4()]; }
  get top() { return this.stack.at(-1); }
  /** parts made inside `f` stand in a moved and turned frame */
  at(pos, rot, f, scale) { m4.compose(V(pos), R(rot), scale ? V(scale) : one); this.stack.push(this.top.clone().multiply(m4)); f(this); this.stack.pop(); return this; }
  /** the same parts on both sides (z and -z) */
  both(f) { f(this, 1); this.stack.push(this.top.clone().multiply(new THREE.Matrix4().makeScale(1, 1, -1))); f(this, -1); this.stack.pop(); return this; }
  /** `edge`: how much the paint is worn there */
  tris(P, m, M, edge) {
    const v = new THREE.Vector3(), flip = this.top.determinant() * (M ? M.determinant() : 1) < 0;
    for (let i = 0; i < P.length; i += 9) for (const k of flip ? [0, 2, 1] : [0, 1, 2]) {
      v.set(P[i + k * 3], P[i + k * 3 + 1], P[i + k * 3 + 2]); if (M) v.applyMatrix4(M); v.applyMatrix4(this.top);
      this.p.push(v.x, v.y, v.z); this.c.push(...m.c); this.s.push(m.r, m.m, m.g, edge ? edge[i / 9] : 0);
    }
    return this;
  }
  geo(g, pos, rot, m) { const n = g.index ? g.toNonIndexed() : g; m4.compose(V(pos), R(rot), one); return this.tris(n.attributes.position.array, m, m4.clone()); }
  /** a box with cut edges: `b` is the cut. The edges are what catches the light. */
  box(w, H, d, pos, m, b, rot) {
    b = Math.min(b ?? .03, w * .45, H * .45, d * .45); const X = w / 2, Y = H / 2, Z = d / 2, T = [], E = [];
    const c3 = (sx, sy, sz, a) => [sx * (a === 0 ? X : X - b), sy * (a === 1 ? Y : Y - b), sz * (a === 2 ? Z : Z - b)];
    const face = (worn, ...L) => { const k = [0, 1, 2], mid = k.map(i => L.reduce((s, p) => s + p[i], 0)), u = k.map(i => L[1][i] - L[0][i]), v = k.map(i => L[2][i] - L[0][i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0) L.reverse(); for (let i = 2; i < L.length; i++) { T.push(...L[0], ...L[i - 1], ...L[i]); E.push(worn); } };
    for (const s of [-1, 1]) { face(0, c3(s, -1, -1, 0), c3(s, 1, -1, 0), c3(s, 1, 1, 0), c3(s, -1, 1, 0)); face(0, c3(-1, s, -1, 1), c3(1, s, -1, 1), c3(1, s, 1, 1), c3(-1, s, 1, 1)); face(0, c3(-1, -1, s, 2), c3(1, -1, s, 2), c3(1, 1, s, 2), c3(-1, 1, s, 2)); }
    for (const s of [-1, 1]) for (const t of [-1, 1]) { face(1, c3(-1, s, t, 1), c3(1, s, t, 1), c3(1, s, t, 2), c3(-1, s, t, 2)); face(1, c3(s, -1, t, 0), c3(s, 1, t, 0), c3(s, 1, t, 2), c3(s, -1, t, 2)); face(1, c3(s, t, -1, 0), c3(s, t, 1, 0), c3(s, t, 1, 1), c3(s, t, -1, 1)); for (const r of [-1, 1]) face(1, c3(s, t, r, 0), c3(s, t, r, 1), c3(s, t, r, 2)); }
    m4.compose(V(pos), R(rot), one); return this.tris(T, m, m4.clone(), E);
  }
  /** a tube or cone along `axis` */
  tube(r, len, pos, m, o = {}) { const g = new THREE.CylinderGeometry(o.r2 ?? r, r, len, o.seg || 16, 1, !!o.open); if (o.axis === 'x') g.rotateZ(-Math.PI / 2); else if (o.axis === 'z') g.rotateX(Math.PI / 2); return this.geo(g, pos, o.rot, m); }
  /** a side outline [x, y] pushed out to both sides */
  slab(L, width, pos, m, b = .02, rot) { const s = new THREE.Shape(L.map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, { depth: width - 2 * b, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 8 }); g.translate(0, 0, -width / 2 + b); return this.geo(g, pos, rot, m); }
  ball(r, pos, m, s = [1, 1, 1], seg = 16) { const g = new THREE.SphereGeometry(r, seg, Math.ceil(seg * .7)); g.scale(...s); return this.geo(g, pos, null, m); }
  /** a round body: [x, radius] along x */
  turned(L, pos, m, seg = 20, s = [1, 1, 1]) { const g = new THREE.LatheGeometry(L.map(p => new THREE.Vector2(Math.max(p[1], 1e-4), p[0])), seg); g.rotateZ(-Math.PI / 2); g.scale(...s); return this.geo(g, pos, null, m); }
  ring(R, r, pos, m, rot, seg = 24) { return this.geo(new THREE.TorusGeometry(R, r, 8, seg), pos, rot, m); }
  /** a thin rod from a to b */
  rod(a, b, r, m, seg = 5) { const A = V(a), B = V(b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); const c = A.add(B).multiplyScalar(.5); return this.geo(g, [c.x, c.y, c.z], null, m); }
  /** a deckhouse: x from a to b, half width w, leaning inwards by `lean` on every side */
  house(a, b, w, y, h, lean, m, cut = .12) {
    const T = [], E = [], ring = (t, i) => { const x0 = a + lean * t + i, x1 = b - lean * t - i, z = w - lean * t - i, Y = y + h * t; return [[x0, Y, -z], [x1, Y, -z], [x1, Y, z], [x0, Y, z]]; };
    const A = ring(0, 0), B = ring(1 - cut / h, 0), C = ring(1, cut); C.forEach(p => p[1] = y + h);
    const quad = (p, q2, r, s, w2) => { T.push(...p, ...q2, ...r, ...p, ...r, ...s); E.push(w2, w2); };
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(A[j], A[i], B[i], B[j], 0); quad(B[j], B[i], C[i], C[j], 1); } quad(C[0], C[1], C[2], C[3], 0); return this.tris(T.slice(), m, null, E);
  }
  /** a hull from cross sections: L = [[x, [[y, z], ...keel to deck edge]], ...] from stern to bow; skin(y, i) gives the surface */
  loft(L, skin) {
    for (let i = 0; i < L.length - 1; i++) { const [xa, A] = L[i], [xb, B] = L[i + 1]; for (let j = 0; j < A.length - 1; j++) { const a = [xa, ...A[j]], b = [xb, ...B[j]], c = [xb, ...B[j + 1]], d = [xa, ...A[j + 1]], m = skin((a[1] + d[1]) / 2, j, i); this.both(k => k.tris([...a, ...b, ...c, ...a, ...c, ...d], m)); } }
    return this;
  }
  /** guard rails through points at deck height */
  rail(L, m, h = 1.05, gap = 1.6) { for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1], up = (p, y) => [p[0], p[1] + y, p[2]], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(d / gap)); for (const y of [h, h * .66, h * .33]) this.rod(up(a, y), up(b, y), y === h ? .022 : .013, m, 4); for (let j = 0; j <= n; j++) { const p = [0, 1, 2].map(k => mix(a[k], b[k], j / n)); this.rod(p, up(p, h), .022, m, 4); } } return this; }
  get count() { return this.p.length / 9; }
  /** `angle`: faces meeting at less than this (degrees) are shaded as one round surface */
  build(angle = 38) {
    const n = this.p.length / 3, F = new Float32Array(n * 3), N = new Float32Array(n * 3), P = this.p, lim = Math.cos(angle * Math.PI / 180), at = new Map();
    for (let i = 0; i < n; i += 3) { const k = i * 3, ux = P[k + 3] - P[k], uy = P[k + 4] - P[k + 1], uz = P[k + 5] - P[k + 2], vx = P[k + 6] - P[k], vy = P[k + 7] - P[k + 1], vz = P[k + 8] - P[k + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (let j = 0; j < 3; j++) { const o = (i + j) * 3; F[o] = x; F[o + 1] = y; F[o + 2] = z; const key = Math.round(P[o] * 400) + ',' + Math.round(P[o + 1] * 400) + ',' + Math.round(P[o + 2] * 400), l = at.get(key); if (l) l.push(i + j); else at.set(key, [i + j]); } }
    for (const L of at.values()) for (const i of L) { const o = i * 3, ax = F[o], ay = F[o + 1], az = F[o + 2], la = Math.hypot(ax, ay, az) || 1; let x = 0, y = 0, z = 0; for (const j of L) { const r = j * 3, bx = F[r], by = F[r + 1], bz = F[r + 2], lb = Math.hypot(bx, by, bz) || 1; if ((ax * bx + ay * by + az * bz) / (la * lb) > lim) { x += bx; y += by; z += bz; } } const l = Math.hypot(x, y, z) || 1; N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('surf', new THREE.Float32BufferAttribute(this.s, 4)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
