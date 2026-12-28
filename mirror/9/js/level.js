// How high the table is, from the sweep's pictures: laid on the right plane they agree with each other. Works on small grey pictures, no model, about 0.4 s.
import { V, quatMul, quatRotate, quatConj, quatFromTo } from './arcommon.js';

/** RGBA -> grey without the slow changes of light (a wide blur taken off) */
export function flatGrey(rgba, w, h, r = Math.round(Math.min(w, h) / 12)) {
  const n = w * h, g = new Float32Array(n), S = new Float64Array((w + 1) * (h + 1)), o = new Float32Array(n), W = w + 1;
  for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = (rgba[j] * .299 + rgba[j + 1] * .587 + rgba[j + 2] * .114) / 255;
  for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += g[y * w + x]; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + s; } }
  for (let y = 0; y < h; y++) { const a = Math.max(0, y - r) * W, y1 = Math.min(h, y + r + 1), b = y1 * W, dy = y1 - Math.max(0, y - r); for (let x = 0; x < w; x++) { const c = Math.max(0, x - r), d = Math.min(w, x + r + 1); o[y * w + x] = g[y * w + x] - (S[b + d] - S[a + d] - S[b + c] + S[a + c]) / (dy * (d - c)); } }
  return o;
}
/** binomial blur, `step` pixels apart */
export function smooth(g, w, h, step = 1) {
  const t = new Float32Array(g.length), o = new Float32Array(g.length);
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) t[i] = .25 * g[i - Math.min(x, step)] + .5 * g[i] + .25 * g[i + Math.min(w - 1 - x, step)];
  for (let y = 0; y < h; y++) { const a = Math.min(y, step) * w, b = Math.min(h - 1 - y, step) * w; for (let x = 0, i = y * w; x < w; x++, i++) o[i] = .25 * t[i - a] + .5 * t[i] + .25 * t[i + b]; }
  return o;
}
const pyramid = (v, n) => { v.pyr ||= [v.g]; while (v.pyr.length < n) v.pyr.push(smooth(v.pyr[v.pyr.length - 1], v.w, v.h, 1 << (v.pyr.length - 1))); return v.pyr; };
const unit = (q) => { const l = Math.hypot(...q); return q.map((v) => v / l); };
/** pixel of a world point, as a function of a view: at(X, Y, Z) fills o = [u, v, depth] */
function lensOf(v) {
  const qi = quatConj(v.q), a = quatRotate(qi, [1, 0, 0]), b = quatRotate(qi, [0, 1, 0]), c = quatRotate(qi, [0, 0, 1]), t = quatRotate(qi, [-v.p[0], -v.p[1], -v.p[2]]), [fx, fy, cx, cy] = v.K;
  return (X, Y, Z, o) => { const z = -(a[2] * X + b[2] * Y + c[2] * Z + t[2]); o[2] = z; if (z < 1e-4) return false; o[0] = cx + fx * (a[0] * X + b[0] * Y + c[0] * Z + t[0]) / z - .5; o[1] = cy - fy * (a[1] * X + b[1] * Y + c[1] * Z + t[1]) / z - .5; return o[0] > 3 && o[1] > 3 && o[0] < v.w - 5 && o[1] < v.h - 5; };
}
const pick = (g, w, u, y) => { const a = u | 0, b = y | 0, p = u - a, q = y - b, o = b * w + a; return (g[o] * (1 - p) + g[o + 1] * p) * (1 - q) + (g[o + w] * (1 - p) + g[o + w + 1] * p) * q; };

/** How little the views agree on the plane y = h + a (x - cx) + b (z - cz): spread over energy of what they show there */
function quarrel(views, level, c, half, pl, n = 44) {
  const Ls = views.map(lensOf), G = views.map((v) => pyramid(v, level + 1)[level]), o = [0, 0, 0], s = 2 * half / n; let bad = 0, all = 1e-9, seen = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const dx = -half + (i + .5) * s, dz = -half + (j + .5) * s, X = c[0] + dx, Z = c[1] + dz, Y = pl[2] + pl[0] * dx + pl[1] * dz; let m = 0, a = 0, b = 0;
    for (let k = 0; k < Ls.length; k++) if (Ls[k](X, Y, Z, o)) { const I = pick(G[k], views[k].w, o[0], o[1]); m++; a += I; b += I * I; }
    if (m < 3) continue; const va = b / m - (a / m) ** 2; bad += Math.min(va, .004) * m / (m - 1); all += Math.min(b / m, .008); seen++;
  }
  return seen > 60 ? bad / all : 9;
}
/** the plane the pictures agree on best: [a, b, h] in the views' world, found by small steps from y = 0 */
export function planeOf(views, { center, half, upm = 1, level = 2, step = [.05, .05, .03] }) {
  // tables are level and the phone knows gravity to a degree: a tilt has to be paid for
  let P = [0, 0, 0], st = [step[0], step[1], step[2] * upm], best = quarrel(views, level, center, half, P); const first = best;
  for (let r = 0; r < 14 && st[0] > .0015; r++) { let hit = false; for (let k = 0; k < 3; k++) for (const s of [1, -1]) { const Q = [...P]; Q[k] += s * st[k]; if (Math.abs(Q[2]) > .15 * upm) continue; const e = quarrel(views, level, center, half, Q) + .03 * (Q[0] * Q[0] + Q[1] * Q[1]) / (.02 * .02); if (e < best - 1e-5) { best = e; P = Q; hit = true; break; } } if (!hit) st = st.map((v) => v / 2); }
  return { plane: P, quarrel: best, before: first };
}
/** the table's height (and a hint of tilt) from pictures whose poses are good among themselves. Moves p and q of the views; -> { q, p } old world -> new, table at y = 0 */
export async function level(views, { center, half, upm = 1, rest = () => {} }) {
  let Q = [0, 0, 0, 1], T = [0, 0, 0]; const c = [...center], log = [];
  for (const [l, st] of [[3, [.008, .008, .03]], [2, [.005, .005, .01]]]) {
    const r = planeOf(views, { center: c, half, upm, level: l, step: st }), [a, b, h] = r.plane, q = quatFromTo(V.norm([-a, 1, -b]), [0, 1, 0]), pivot = [c[0], h, c[1]], move = (x) => { const d = quatRotate(q, V.sub(x, pivot)); return [c[0] + d[0], d[1], c[1] + d[2]]; };
    for (const v of views) { v.p = move(v.p); v.q = unit(quatMul(q, v.q)); } T = move(T); Q = unit(quatMul(q, Q)); log.push({ level: l, plane: r.plane.map((x) => +x.toFixed(4)), quarrel: [+r.before.toFixed(3), +r.quarrel.toFixed(3)] }); await rest();
  }
  return { q: Q, p: T, log };
}
