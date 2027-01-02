// Icebergs, drift ice and the far snow mountains.
import * as THREE from 'three';
import { fbm, noise, dice, mix, smooth, clamp } from './kit.js';

/** one iceberg: a block cut by random planes, worn by noise. About 1 wide; y 0 is the water line */
export function berg(seed, detail, kind) {
  const r = dice(seed), g = new THREE.IcosahedronGeometry(1, detail), P = g.attributes.position, v = new THREE.Vector3(), cuts = [], n = kind === 'table' ? 11 : 17;
  for (let i = 0; i < n; i++) { const a = r() * 6.283, u = kind === 'table' ? r.in(-.1, .16) : r.in(-.2, .95); cuts.push([new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - u * u), u, Math.sin(a) * Math.sqrt(1 - u * u)), kind === 'table' ? r.in(.72, .98) : r.in(.4, .9)]); } cuts.push([new THREE.Vector3(r.in(-.12, .12), 1, r.in(-.12, .12)).normalize(), kind === 'table' ? .34 : r.in(.55, .95)]);
  const ox = r() * 90;
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).normalize(); let d = 1.25; for (const [q, l] of cuts) { const c = q.dot(v); if (c > .01) d = Math.min(d, l / c); } const th = Math.atan2(v.z, v.x), w = fbm(v.x * 2.2 + ox, v.z * 2.2 + v.y * 1.7, 5), ridge = 1 - Math.abs(noise(v.x * 5 + ox, v.z * 5 - v.y * 4)), gully = Math.pow(Math.abs(noise(th * 4 + ox, v.y * .7)), .6); d *= 1 + .13 * w + .05 * ridge + .05 * gully * (1 - Math.abs(v.y)); v.multiplyScalar(d); if (kind !== 'table' && v.y > 0) v.y *= 1.1 + .55 * Math.max(0, noise(v.x * 1.7 + ox, v.z * 1.7)); const wl = Math.exp(-Math.pow((v.y - .015) / .035, 2)); v.x *= 1 - wl * .07; v.z *= 1 - wl * .07; P.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); g.deleteAttribute('uv'); // corners between cut planes stay sharp, slopes stay soft
  const N = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), key = new Map(); const sum = []; for (let i = 0; i < P.count; i++) { const k = P.getX(i).toFixed(4) + P.getY(i).toFixed(4) + P.getZ(i).toFixed(4); let s = key.get(k); if (!s) { s = new THREE.Vector3(); key.set(k, s); } s.add(a.fromBufferAttribute(N, i)); sum.push(s); } for (let i = 0; i < P.count; i++) { a.copy(sum[i]).normalize(); b.fromBufferAttribute(N, i); const t = smooth(.97, .8, a.dot(b)); c.copy(a).lerp(b, t).normalize(); N.setXYZ(i, c.x, c.y, c.z); }
  return g;
}
/** flat pieces of drift ice */
export function floe(seed) { const r = dice(seed), n = 9 + (r() * 5 | 0), s = new THREE.Shape(), q = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r.in(-.2, .2), d = r.in(.62, 1); q.push(new THREE.Vector2(Math.cos(a) * d, Math.sin(a) * d)); } s.setFromPoints(q); const g = new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelSize: .05, bevelThickness: .04, bevelSegments: 2, curveSegments: 1, steps: 1 }); g.rotateX(-Math.PI / 2); g.translate(0, -.07, 0); g.deleteAttribute('uv'); return g; }
/** the coast: ridges of a snow range, seen from the sea. Centre is the viewer */
export function coast(from, to, near, seed, W = 420, D = 46) {
  const P = [], I = [], C = [], at = (i, j) => { const a = mix(from, to, i / W), d = near * (1 + j / D * .62), x = Math.cos(a) * d, z = Math.sin(a) * d, t = j / D, u = x / 6200 + seed, v = z / 6200 - seed; let s = 0, am = .55, f = 1, w = 1; for (let o = 0; o < 6; o++) { let q = 1 - Math.abs(noise(u * f + o * 7.3, v * f)); q *= q; s += q * am * w; w = clamp(q * 1.6); am *= .5; f *= 2.1; } const ends = smooth(0, .1, i / W) * smooth(1, .88, i / W); return [x, (-60 + 2100 * Math.pow(Math.max(0, s - .22), 1.25) * smooth(0, .42, t) * (1 - .35 * smooth(.75, 1, t))) * ends - 40 * (1 - ends), z]; };
  for (let j = 0; j <= D; j++) for (let i = 0; i <= W; i++) P.push(...at(i, j)); for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i, b = a + 1, c = a + W + 1, d = c + 1; I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const n = g.attributes.normal; if (n.getY((D >> 1) * (W + 1) + (W >> 1)) < 0) { I.reverse(); g.setIndex(I); g.computeVertexNormals(); } return g;
}
