// Two phones at one real table. Each one scans it for itself and has its own map (lock.js) in its own world. The first one also knows the shape of the table; what it gives away of its
// pictures is a list of marked points and never a picture. Here the second one lays its map on them, and from then on both live in the first one's world.
//   first:   sign(map, surface) -> { cell, sets: [{ n, D: 8 words a point, P: its place, 3 numbers }] }
//   second:  unite(map, unit, sign, unitOfTheFirst) -> { s, map, on, px, views } | null     map: moved into the first one's world; s: how much longer his unit has to become
// People sit opposite each other, and the same table looks different from there. So both turn their pictures into the view from straight above first: every phone knows which way is down.
import { corners, describe, same, apart, picture, poseOf, quatOf, compose, invert, expR, gauss } from './lock.js';

const SIZE = 512, FAR = 330, EMPTY = 128, SURE = 46, UV = [0, 0, 0];
const app = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]], mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
/** where a camera shows a point -> UV = [u, v, how far]; false when it is not in the picture */
function shows(x, y, z, C, K, w, h) { const R = C.R, a = x - C.p[0], b = y - C.p[1], c = z - C.p[2], d = -(R[2] * a + R[5] * b + R[8] * c); if (d < 1e-3) return false; UV[0] = K[0] * (R[0] * a + R[3] * b + R[6] * c) / d + K[2]; UV[1] = K[3] - K[1] * (R[1] * a + R[4] * b + R[7] * c) / d; UV[2] = d; return UV[0] > 1 && UV[1] > 1 && UV[0] < w - 2 && UV[1] < h - 2; }
/** one row of the view from above: straight lines stay straight, so all is linear up to one division */
function overRow(o, y, q, g, w, h, m, cell, x0, z0) {
  const z = z0 + y * cell; let a = m[0] * x0 + m[1] * z + m[2], b = m[3] * x0 + m[4] * z + m[5], c = m[6] * x0 + m[7] * z + m[8]; const da = m[0] * cell, db = m[3] * cell, dc = m[6] * cell;
  for (let x = 0, i = y * SIZE; x < SIZE; x++, i++, a += da, b += db, c += dc) { if (c < 1e-3) continue; const u = a / c - .5, v = b / c - .5, p = Math.floor(u), r = Math.floor(v); if (p < 0 || r < 0 || p >= w - 1 || r >= h - 1) continue; const f = u - p, e = v - r, k = r * w + p; o[i] = (g[k] * (1 - f) + g[k + 1] * f) * (1 - e) + (g[k + w] * (1 - f) + g[k + w + 1] * f) * e + .5; q[i] = 1; }
}
/** the table from above as this camera sees it, a pixel = cell. -> its corners in their words (at, D, i), X: where they lie on the level table, uv: where the camera shows them */
function above(pic, C, cell, most) {
  const R = C.R, K = pic.K, d = [-R[2], -R[5], -R[8]]; if (d[1] > -.25) return null; const t = Math.min(-C.p[1] / d[1], C.p[1] * 2.2), x0 = C.p[0] + d[0] * t - SIZE / 2 * cell, z0 = C.p[2] + d[2] * t - SIZE / 2 * cell;
  const cam = (x, y, z) => { const c = [R[0] * x + R[3] * y + R[6] * z, R[1] * x + R[4] * y + R[7] * z, -(R[2] * x + R[5] * y + R[8] * z)]; return [K[0] * c[0] + K[2] * c[2], K[3] * c[2] - K[1] * c[1], c[2]]; }, A = cam(1, 0, 0), B = cam(0, 0, 1), O = cam(-C.p[0], -C.p[1], -C.p[2]), l = cell * K[0] / C.p[1] > 2.6 ? 1 : 0, k = 1 / (1 << l), m = [A[0] * k, B[0] * k, O[0] * k, A[1] * k, B[1] * k, O[1] * k, A[2], B[2], O[2]], Q = pic.L[l];
  const g = new Uint8Array(SIZE * SIZE).fill(EMPTY), q = new Uint8Array(SIZE * SIZE); for (let y = 0; y < SIZE; y++) overRow(g, y, q, Q.g, Q.w, Q.h, m, cell, x0, z0);
  const top = picture(g, SIZE, SIZE, [1, 1, 0, 0]), full = (u, v) => { for (let i = 0; i < 8; i++) { const x = Math.round(u + 26 * Math.cos(i * .785)), y = Math.round(v + 26 * Math.sin(i * .785)); if (x < 0 || y < 0 || x >= SIZE || y >= SIZE || !q[y * SIZE + x]) return false; } return true; };
  const o = describe(top, corners(top, most * 2, 200, 6).filter((c) => full(c[0], c[1])).slice(0, most)); o.X = o.at.map((c) => [x0 + (c[0] - .5) * cell, z0 + (c[1] - .5) * cell]); o.uv = o.X.map((x) => (shows(x[0], 0, x[1], C, K, pic.w, pic.h) ? [UV[0], UV[1]] : null)); return o;
}
const viewsOf = (map) => map.pictures.map((f, i) => ({ i, C: poseOf(map.views[i].p, map.views[i].q), pic: picture(f.g, f.w, f.h, map.K) }));
/** the second one has no shape of the table, but the points of his map say how high it is near them: a corner of the view from above -> its true place */
function lifted(G, v, map) {
  const near = []; for (const q of map.points) if (q.X[1] > 0) for (const o of q.obs) if (o[0] === v.i) near.push([o[1], o[2], q.flat ? 0 : q.X[1]]); const low = []; for (const q of map.points) if (q.flat || q.X[1] <= 0) for (const o of q.obs) if (o[0] === v.i) low.push([o[1], o[2], 0]); const all = [...near, ...low], C = v.C;
  return G.X.map((q, j) => { const uv = G.uv[j]; let b = 30 * 30, y = 0; if (uv) for (const e of all) { const d = (e[0] - uv[0]) ** 2 + (e[1] - uv[1]) ** 2; if (d < b) { b = d; y = e[2]; } } const t = Math.min(.9, y / C.p[1]); return [q[0] + (C.p[0] - q[0]) * t, y, q[1] + (C.p[2] - q[1]) * t]; });
}
/** n of them, spread over the whole walk */
const some = (L, n) => (L.length <= n ? L : Array.from({ length: n }, (_, i) => L[Math.round(i * (L.length - 1) / (n - 1))]));

export function sign(map, S, { most = 12, points = 260 } = {}) {
  const V = some(viewsOf(map), most), unit = S.unitsPerMetre || 1, m = S.toWorld, cell = mid(V.map((v) => v.C.p[1])) / FAR, sets = [];
  const high = (x, z) => { const a = x - m[12], b = z - m[14], i = Math.round((m[0] * a + m[2] * b - S.origin[0]) / S.cell), j = Math.round((m[8] * a + m[10] * b - S.origin[1]) / S.cell); return i < 0 || j < 0 || i >= S.nx || j >= S.nz || !S.mask[j * S.nx + i] ? 0 : S.height[j * S.nx + i]; };
  // what a camera shows at a point of the level table may be a thing that stands on it
  const lift = (q, C) => { const d = [C.p[0] - q[0], C.p[1], C.p[2] - q[1]], t1 = Math.min(1, .45 * unit / C.p[1]); for (let i = 60; i > 0; i--) { const t = t1 * i / 60, x = q[0] + d[0] * t, z = q[1] + d[2] * t; if (high(x, z) >= d[1] * t) return [x, d[1] * t, z]; } return [q[0], 0, q[1]]; };
  for (const v of V) { const o = above(v.pic, v.C, cell, points); if (!o) continue; const P = new Float32Array(o.X.length * 3); o.X.forEach((q, i) => P.set(lift(q, v.C), i * 3)); sets.push({ n: o.X.length, D: o.D.slice(), P }); }
  return { cell, sets };
}

/** the turn, the step and the size that most of the matches agree on: x = a x' - b z' + ..; L: [x, z of the second, X, Y, Z of the first, picture, corner, 0, y of the second] */
function vote(L, near, tall, seed) {
  let s = seed, top = 0, fit = null; const rnd = (n) => { s = (s * 16807) % 2147483647; return s % n; }, mark = new Map(); L.forEach((q) => { const k = q[5] * 4096 + q[6]; if (!mark.has(k)) mark.set(k, mark.size); q[7] = mark.get(k); }); const last = new Int32Array(mark.size), nn = near * near;
  for (let it = 1; it <= 3000; it++) {
    const p = L[rnd(L.length)], q = L[rnd(L.length)], x = q[0] - p[0], z = q[1] - p[1], l = x * x + z * z; if (l < nn * 60 || Math.abs(p[8] - p[3]) > tall || Math.abs(q[8] - q[3]) > tall) continue; const X = q[2] - p[2], Z = q[4] - p[4], a = (X * x + Z * z) / l, b = (Z * x - X * z) / l, k = Math.hypot(a, b); if (k < .8 || k > 1.25) continue;
    let n = 0; for (const e of L) { const g = e[0] - p[0], h = e[1] - p[1], u = p[2] + a * g - b * h - e[2], v = p[4] + b * g + a * h - e[4]; if (u * u + v * v < nn && last[e[7]] !== it && Math.abs(e[8] - e[3]) < tall) { last[e[7]] = it; n++; } } if (n > top) { top = n; fit = { a, b, k, x: p[2] - a * p[0] + b * p[1], z: p[4] - b * p[0] - a * p[1] }; }
  }
  return fit && { ...fit, n: top };
}
/** all pictures of the second one, already nearly in place: every corner of the first one's list has its partner within `far` pixels or none. -> [view, u, v, X, Y, Z, weight] */
function closer(V, sets, cell, far, dx0 = 0, dz0 = 0) {
  const O = [], R = far * cell, key = (x, z) => Math.floor(x / R) * 8192 + Math.floor(z / R);
  V.forEach((v, vi) => {
    const C = v.C, G = above(v.pic, C, cell, 360); if (!G) return; const grid = new Map(), n = G.X.length, best = new Float64Array(n).fill(999), P = new Array(n); G.X.forEach((q, j) => { const k = key(q[0], q[1]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(j); });
    for (const S of sets) for (let i = 0; i < S.n; i++) {
      const p = [S.P[i * 3] + dx0, S.P[i * 3 + 1], S.P[i * 3 + 2] + dz0], t = C.p[1] / (C.p[1] - p[1]); if (!(t > 0)) continue; const x = C.p[0] + (p[0] - C.p[0]) * t, z = C.p[2] + (p[2] - C.p[2]) * t; let b = 999, b2 = 999, at = -1;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const L = grid.get(key(x + dx * R, z + dz * R)); if (L) for (const j of L) { if ((G.X[j][0] - x) ** 2 + (G.X[j][1] - z) ** 2 > R * R) continue; const d = apart(S.D, i * 8, G.D, j * 8); if (d < b) { b2 = b; b = d; at = j; } else if (d < b2) b2 = d; } }
      if (at >= 0 && b < 80 && b < b2 * .95 && b < best[at] && G.uv[at]) { best[at] = b; P[at] = p; }
    }
    for (let j = 0; j < n; j++) if (P[j]) O.push([vi, G.uv[j][0], G.uv[j][1], ...P[j], best[j] < 60 ? 1 : .6, best[j]]);
  });
  return O;
}
/** one common turn, step and size for all cameras, so that they show the points where they were seen; the level of the table is nearly right already. -> { on, px, E } ; moves V */
function fitAll(V, O, unit, s0, its = 8) {
  const n = O.length, E = new Float64Array(n); let sig = s0, on = 0, px = 0; const c = [0, 0, 0]; for (const o of O) for (let k = 0; k < 3; k++) c[k] += o[3 + k] / n;
  for (let it = 0; it <= its; it++) {
    O.forEach((o, i) => { const v = V[o[0]]; E[i] = shows(o[3], o[4], o[5], v.C, v.pic.K, 1e9, 1e9) ? Math.hypot(UV[0] - o[1], UV[1] - o[2]) : 1e3; }); sig = Math.max(s0, Math.min(8, 1.48 * mid(E))); const cut = 3.2 * sig; on = 0; let e = 0; for (const q of E) if (q < cut) { on++; e += q * q; } px = Math.sqrt(e / Math.max(1, on)); if (it === its || on < 12) break;
    const M = new Float64Array(7 * 8), J = [new Float64Array(7), new Float64Array(7)];
    O.forEach((o, i) => {                                     // the points move the other way instead of the cameras: about c by -w, -t and 1 / (1 + s)
      if (E[i] >= cut) return; const v = V[o[0]], R = v.C.R, K = v.pic.K, a = o[3] - v.C.p[0], b = o[4] - v.C.p[1], d = o[5] - v.C.p[2], x = R[0] * a + R[3] * b + R[6] * d, y = R[1] * a + R[4] * b + R[7] * d, z = -(R[2] * a + R[5] * b + R[8] * d), w = o[6] * (1 - (E[i] / cut) ** 2) ** 2, X = o[3] - c[0], Y = o[4] - c[1], Z = o[5] - c[2];
      const D = [[0, Z, -Y], [-Z, 0, X], [Y, -X, 0], [-1, 0, 0], [0, -1, 0], [0, 0, -1], [-X, -Y, -Z]];
      D.forEach((q, k) => { const dx = R[0] * q[0] + R[3] * q[1] + R[6] * q[2], dy = R[1] * q[0] + R[4] * q[1] + R[7] * q[2], dz = -(R[2] * q[0] + R[5] * q[1] + R[8] * q[2]); J[0][k] = K[0] * (dx - x / z * dz) / z; J[1][k] = -K[1] * (dy - y / z * dz) / z; });
      const r = [o[1] - (K[0] * x / z + K[2]), o[2] - (K[3] - K[1] * y / z)]; for (let m = 0; m < 2; m++) for (let p = 0; p < 7; p++) { const f = w * J[m][p]; for (let q = 0; q < 7; q++) M[p * 8 + q] += f * J[m][q]; M[p * 8 + 7] += f * r[m]; }
    });
    const hold = [(s0 / .01) ** 2, 0, (s0 / .01) ** 2, 0, (s0 / (.008 * unit)) ** 2, 0, 0]; for (let k = 0; k < 7; k++) M[k * 8 + k] += hold[k] + 1e-6; const d = gauss(M, 7); if (!d || !d.every(Number.isFinite)) return null;
    const R = expR(d[0], d[1], d[2]), k = 1 + d[6]; for (const v of V) { const q = app(R, v.C.p.map((e2, i) => (e2 - c[i]) * k)); v.C = { R: compose({ R, p: [0, 0, 0] }, v.C).R, p: [q[0] + c[0] + d[3], q[1] + c[1] + d[4], q[2] + c[2] + d[5]] }; }
  }
  return { on, px, E, cut: 3.2 * sig };
}

export function unite(map, unit, { cell, sets }, unit1, { views = 8, note = null } = {}) {
  const all = viewsOf(map), V = some(all, views), g0 = cell / unit1 * unit; let best = null;           // both have measured a metre, but only roughly
  for (const k of [1, .84, 1.19, .7, 1.42, .59, 1.7]) {
    const c = g0 * k, L = []; V.forEach((v, vi) => { const G = above(v.pic, v.C, c, 220); if (!G) return; const Q = lifted(G, v, map), id = new Map(G.at.map((q, j) => [q[0] * 4096 + q[1], j])); for (const S of sets) { const at = Array.from({ length: S.n }, (_, i) => [i, 0]); for (const e of same({ at, D: S.D, i: at }, G)) { const i = e[0], j = id.get(e[2] * 4096 + e[3]), f = cell / c; if (j !== undefined) L.push([Q[j][0] * f, Q[j][2] * f, S.P[i * 3], S.P[i * 3 + 1], S.P[i * 3 + 2], vi, j, 0, Q[j][1] * f]); } } });
    if (L.length < 14) continue; const f = vote(L, cell * 9, .05 * unit1, 7 + Math.round(k * 100)); if (f && (!best || f.n > best.n)) best = { ...f, s: f.k * cell / c }; if (best && best.n > 40 + 4 * V.length) break;
  }
  note?.(best); if (!best || best.n < 14) return null;
  const s0 = best.s, R = expR(0, Math.atan2(-best.b, best.a), 0), to = (C) => { const q = app(R, C.p.map((v) => v * s0)); return { R: compose({ R, p: [0, 0, 0] }, { R: C.R, p: [0, 0, 0] }).R, p: [q[0] + best.x, q[1], q[2] + best.z] }; }, W = V.map((v) => ({ C: to(v.C), pic: v.pic })); let r = null, O = null;
  for (const [far, sg] of [[16, 3], [9, 2], [5, 1.5], [4, 1.5]]) { O = closer(W, sets, cell, far); if (O.length < 20) return null; r = fitAll(W, O, unit1, sg); if (!r) return null; }
  // some corners fit anywhere. How many: the same count with the list laid a hand's breadth beside its place
  const count = (L) => { const n = W.map(() => 0); L.forEach((o) => { if (o[7] < SURE) n[o[0]]++; }); return n; }, per = count(O), far = 41 * cell, no = [[far, far], [-far, far], [far, -far], [-far, -far]].map(([x, z]) => count(closer(W, sets, cell, 4, x, z))), luck = per.map((_, i) => no.reduce((s, n) => s + n[i], 0) / no.length), all0 = luck.reduce((s, n) => s + n, 0), good = per.filter((n, i) => n > luck[i] * 1.7 + 8).length, sum = per.reduce((s, n) => s + n, 0);
  // how the first camera went is how the whole world went
  const A = V[0].C, B = W[0].C, C = V[V.length - 1].C, D = W[W.length - 1].C, len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), s = len(A.p, C.p) > .02 * unit ? len(B.p, D.p) / len(A.p, C.p) : B.p[1] / A.p[1], T = compose({ R: B.R, p: [0, 0, 0] }, invert({ R: A.R, p: [0, 0, 0] })).R, m = app(T, A.p.map((v) => v * s)), t = B.p.map((v, i) => v - m[i]), move = (p) => { const q = app(T, p.map((v) => v * s)); return [q[0] + t[0], q[1] + t[1], q[2] + t[2]]; };
  const out = { s, R: T, t, on: sum, of: O.length, px: r.px, views: good, per, luck: all0, votes: best.n }; if (sum < all0 * 2.2 + 60 || good < Math.max(2, V.length * .5)) return { ...out, map: null };
  return { ...out, map: { ...map, views: map.views.map((v) => { const c = poseOf(v.p, v.q); return { p: move(c.p), q: quatOf({ R: compose({ R: T, p: [0, 0, 0] }, { R: c.R, p: [0, 0, 0] }).R, p: [0, 0, 0] }), tw: v.tw && [v.tw[0], v.tw[1], v.tw[2], v.tw[3] * s, v.tw[4] * s, v.tw[5] * s] }; }), points: map.points.map((q) => ({ ...q, X: move(q.X) })) } };
}
