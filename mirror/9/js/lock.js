// Holds the battle to the real table. The tracking engine alone wanders by 1 to 10 cm; the table's own picture does not.
//   buildMap(frames, { unit })  the pictures of the scan -> better camera places, the true lens and some hundred points of the table and its things in space (scan worker)
//   new Lock(map).track(pic, prior, twist)  one camera picture and the engine's guess -> where the camera really is (page, 1 to 3 ms)
// Poses are camera -> world, y up, camera looks down -z, as everywhere in the game; { R: 9 numbers, row-major, p }. Pictures are grey, first row = top; the middle of the first pixel is .5, .5.
import { quatFromMat4, quatFromTo, quatMul } from './arcommon.js';

const N = 8, NN = 64;                                        // a patch: 8 x 8
export const poseOf = (p, q) => { const [x, y, z, w] = q; return { p: [p[0], p[1], p[2]], R: [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)] }; };
export const quatOf = ({ R }) => quatFromMat4([R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, 0, 0, 0, 1]);
const mul = (a, b) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]; return o; };
const app = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
const tr = (R) => [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]];
export const compose = (a, b) => { const t = app(a.R, b.p); return { R: mul(a.R, b.R), p: [t[0] + a.p[0], t[1] + a.p[1], t[2] + a.p[2]] }; };
export const invert = (a) => { const R = tr(a.R), t = app(R, a.p); return { R, p: [-t[0], -t[1], -t[2]] }; };
export function expR(x, y, z) { const a = Math.hypot(x, y, z), s = a < 1e-9 ? 1 : Math.sin(a) / a, c = a < 1e-9 ? .5 : (1 - Math.cos(a)) / (a * a); return [1 - c * (y * y + z * z), c * x * y - s * z, c * x * z + s * y, c * x * y + s * z, 1 - c * (x * x + z * z), c * y * z - s * x, c * x * z - s * y, c * y * z + s * x, 1 - c * (x * x + y * y)]; }
export function logR(R) { const c = Math.max(-1, Math.min(1, (R[0] + R[4] + R[8] - 1) / 2)), a = Math.acos(c), k = a < 1e-6 ? .5 : a / (2 * Math.sin(a)); return [(R[7] - R[5]) * k, (R[2] - R[6]) * k, (R[3] - R[1]) * k]; }

// ------------------------------------------------------------------------------------------------ pictures
function halfRow(a, w, o, ow, y) { for (let x = 0, i = y * ow, j = y * 2 * w; x < ow; x++, i++, j += 2) o[i] = (a[j] + a[j + 1] + a[j + w] + a[j + w + 1] + 2) >> 2; }
/** { L: [{ g, w, h } x 3], K } ; K = [fx, fy, cx, cy] of the first level */
export function picture(g, w, h, K, old = null) {          // old: a picture of this size nobody needs any more, its memory is used again
  const L = [{ g, w, h }]; for (let l = 1; l < 3; l++) { const a = L[l - 1], ow = a.w >> 1, oh = a.h >> 1, o = old?.L[l].g.length === ow * oh ? old.L[l].g : new Uint8Array(ow * oh); for (let y = 0; y < oh; y++) halfRow(a.g, a.w, o, ow, y); L.push({ g: o, w: ow, h: oh }); }
  return { L, K: [...K], w, h };
}
function gradRow(g, w, y, A, B, C) { for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) { const a = g[i + 1] - g[i - 1], b = g[i + w] - g[i - w]; A[i] = a * a; B[i] = b * b; C[i] = a * b; } }
function sumRow(A, w, y, r, o) { for (let x = 4; x < w - 4; x++) { let s = 0; const i = y * w + x; for (let k = -r; k <= r; k++) s += A[i + k]; o[i] = s; } }
function cornerRow(SA, SB, SC, w, y, r, best, cell, cw) {
  for (let x = 7; x < w - 7; x++) { let a = 0, b = 0, c = 0; for (let k = -r, i = (y - r) * w + x; k <= r; k++, i += w) { a += SA[i]; b += SB[i]; c += SC[i]; } const s = (a + b - Math.sqrt((a - b) * (a - b) + 4 * c * c)) / 2, q = ((y / cell) | 0) * cw + ((x / cell) | 0); if (s > best[q * 3]) { best[q * 3] = s; best[q * 3 + 1] = x; best[q * 3 + 2] = y; } }
}
/** the best corner of every 12 x 12 cell of the half-size picture -> [u, v] in first-level pixels, best first */
export function corners(pic, most = 260, least = 700, cell = 12) {
  const { g, w, h } = pic.L[1], n = w * h, A = new Float32Array(n), B = new Float32Array(n), C = new Float32Array(n), SA = new Float32Array(n), SB = new Float32Array(n), SC = new Float32Array(n), cw = Math.ceil(w / cell), best = new Float32Array(cw * Math.ceil(h / cell) * 3);
  for (let y = 1; y < h - 1; y++) gradRow(g, w, y, A, B, C); for (let y = 1; y < h - 1; y++) { sumRow(A, w, y, 3, SA); sumRow(B, w, y, 3, SB); sumRow(C, w, y, 3, SC); } for (let y = 7; y < h - 7; y++) cornerRow(SA, SB, SC, w, y, 3, best, cell, cw);
  const o = []; for (let i = 0; i < best.length; i += 3) if (best[i] > least) o.push([(best[i + 1] + .5) * 2, (best[i + 2] + .5) * 2, best[i]]); o.sort((a, b) => b[2] - a[2]);
  const keep = []; for (const c of o) { if (keep.length >= most) break; if (!keep.some((k) => Math.abs(k[0] - c[0]) < cell - 1 && Math.abs(k[1] - c[1]) < cell - 1)) keep.push(c); } return keep;
}

// ------------------------------------------------------------------------------------------------ one patch
const T = new Float64Array(100), TN = new Float64Array(NN), GX = new Float64Array(NN), GY = new Float64Array(NN), WM = new Float64Array(6), HIT = { u: 0, v: 0, s: 0, s2: 0 };
/** where the host picture shows the pixels round a point of the current one, when both look at a small flat piece (point X, normal n): WM = host u, v, and their change per pixel */
function warp(X, n, H, HK, C, CK, step) {
  const R = C.R, d0 = X[0] - C.p[0], d1 = X[1] - C.p[1], d2 = X[2] - C.p[2], z = -(R[2] * d0 + R[5] * d1 + R[8] * d2); if (z < 1e-3) return false; const cx = (R[0] * d0 + R[3] * d1 + R[6] * d2) / z, cy = -(R[1] * d0 + R[4] * d1 + R[7] * d2) / z, nd = n[0] * d0 + n[1] * d1 + n[2] * d2, Q = H.R;
  for (let k = 0; k < 3; k++) {
    const a = cx + (k === 1 ? step / CK[0] : 0), b = -(cy + (k === 2 ? step / CK[1] : 0)), r0 = R[0] * a + R[1] * b - R[2], r1 = R[3] * a + R[4] * b - R[5], r2 = R[6] * a + R[7] * b - R[8], q = n[0] * r0 + n[1] * r1 + n[2] * r2; if (Math.abs(q) < .08 * Math.hypot(r0, r1, r2)) return false;
    const t = nd / q, e0 = C.p[0] + r0 * t - H.p[0], e1 = C.p[1] + r1 * t - H.p[1], e2 = C.p[2] + r2 * t - H.p[2], hz = -(Q[2] * e0 + Q[5] * e1 + Q[8] * e2); if (t <= 0 || hz < 1e-3) return false;
    const u = HK[0] * (Q[0] * e0 + Q[3] * e1 + Q[6] * e2) / hz + HK[2], v = -HK[1] * (Q[1] * e0 + Q[4] * e1 + Q[7] * e2) / hz + HK[3]; if (!k) { WM[0] = u; WM[1] = v; } else { WM[k * 2] = u - WM[0]; WM[k * 2 + 1] = v - WM[1]; }
  }
  return true;
}
/** the 10 x 10 pixels round the point as the current picture should show them, from the host's picture; false when they leave it or are bare */
function template(host, u, v) {
  const s = Math.sqrt(Math.abs(WM[2] * WM[5] - WM[3] * WM[4])); if (!(s > .3 && s < 9)) return false; const l = s > 2.9 ? 2 : s > 1.45 ? 1 : 0, k = 1 / (1 << l), { g, w, h } = host.L[l], ax = WM[2] * k, ay = WM[3] * k, bx = WM[4] * k, by = WM[5] * k, x0 = u * k - .5, y0 = v * k - .5;
  for (let j = 0, i = 0; j < 10; j++) for (let c = 0; c < 10; c++, i++) { const p = c - 4.5, q = j - 4.5, x = x0 + ax * p + bx * q, y = y0 + ay * p + by * q, a = Math.floor(x), b = Math.floor(y); if (a < 0 || b < 0 || a >= w - 1 || b >= h - 1) return false; const f = x - a, e = y - b, o = b * w + a; T[i] = (g[o] * (1 - f) + g[o + 1] * f) * (1 - e) + (g[o + w] * (1 - f) + g[o + w + 1] * f) * e; }
  let m = 0; for (let j = 0, i = 0; j < N; j++) for (let c = 0; c < N; c++, i++) { const o = (j + 1) * 10 + c + 1; TN[i] = T[o]; GX[i] = (T[o + 1] - T[o - 1]) / 2; GY[i] = (T[o + 10] - T[o - 10]) / 2; m += T[o]; }
  m /= NN; let e = 0; for (let i = 0; i < NN; i++) { TN[i] -= m; e += TN[i] * TN[i]; } if (e < 64 * 6) return false; e = 1 / Math.sqrt(e); for (let i = 0; i < NN; i++) TN[i] *= e; template.gain = 1 / e; return true;
}
function ncc(g, w, o) { let s = 0, q = 0, c = 0; for (let j = 0, i = 0; j < N; j++, o += w) for (let k = 0; k < N; k++, i++) { const v = g[o + k]; s += v; q += v * v; c += v * TN[i]; } const d = q - s * s / NN; return d < 200 ? -1 : c / Math.sqrt(d); }
/** whole-pixel search of the template round (u, v) of this level, r pixels each way -> HIT: middle of the best place, its score, the best score elsewhere */
function search(P, u, v, rx, ry) {
  const { g, w, h } = P, x0 = Math.round(u) - 4, y0 = Math.round(v) - 4; let b = -1, bx = 0, by = 0, b2 = -1; const xa = Math.max(0, x0 - rx), xb = Math.min(w - N, x0 + rx), ya = Math.max(0, y0 - ry), yb = Math.min(h - N, y0 + ry); if (xa > xb || ya > yb) return false;
  for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const s = ncc(g, w, y * w + x); if (s > b) { if (Math.abs(x - bx) > 2 || Math.abs(y - by) > 2) b2 = b; b = s; bx = x; by = y; } else if (s > b2 && (Math.abs(x - bx) > 2 || Math.abs(y - by) > 2)) b2 = s; }
  HIT.u = bx + 4; HIT.v = by + 4; HIT.s = b; HIT.s2 = b2; return b > .5;
}
/** the exact place: the template slid by parts of a pixel, brightness and contrast free */
function refine(P, most = 6) {
  const { g, w, h } = P, G = template.gain; let u = HIT.u, v = HIT.v, a = 0, b = 0, c = 0; for (let i = 0; i < NN; i++) { a += GX[i] * GX[i]; b += GY[i] * GY[i]; c += GX[i] * GY[i]; } let mx = 0, my = 0; for (let i = 0; i < NN; i++) { mx += GX[i]; my += GY[i]; } a -= mx * mx / NN; b -= my * my / NN; c -= mx * my / NN; const D = a * b - c * c; if (D < 1e-3 * (a + b) * (a + b) + 1) return false; let sc = 0;
  for (let it = 0; it < most; it++) {
    const x = u - 4 , y = v - 4, x0 = Math.floor(x), y0 = Math.floor(y), f = x - x0, e = y - y0; if (x0 < 0 || y0 < 0 || x0 + N >= w || y0 + N >= h) return false; const w0 = (1 - f) * (1 - e), w1 = f * (1 - e), w2 = (1 - f) * e, w3 = f * e; let s = 0, q = 0, k = 0, ex = 0, ey = 0;
    for (let j = 0, i = 0, o = y0 * w + x0; j < N; j++, o += w) for (let n = 0; n < N; n++, i++) { const I = g[o + n] * w0 + g[o + n + 1] * w1 + g[o + w + n] * w2 + g[o + w + n + 1] * w3; s += I; q += I * I; k += I * TN[i]; ex += I * GX[i]; ey += I * GY[i]; }
    const m = s / NN, sd = Math.sqrt(Math.max(1, q - s * m)); sc = k / sd; const gn = G / sd; let tx = 0, ty = 0; for (let i = 0; i < NN; i++) { tx += TN[i] * GX[i]; ty += TN[i] * GY[i]; }
    const rx = (ex - m * mx) * gn - tx * G, ry = (ey - m * my) * gn - ty * G, du = -(b * rx - c * ry) / D, dv = -(a * ry - c * rx) / D; u += du; v += dv; if (Math.abs(u - HIT.u) > 1.8 || Math.abs(v - HIT.v) > 1.8) return false; if (du * du + dv * dv < 4e-4) break;
  }
  HIT.u = u; HIT.v = v; HIT.s = sc; return true;
}
// A phone's picture is not taken at once but line by line (in portrait the lines run across), and its lens bends a little. G = { k1, rx, ry }: the bend, and the seconds the
// picture takes from its left to its right side and from top to bottom; tw: how the world moves in the camera (turn x y z, move x y z, a second; x right, y down, z forward).
const OFF = [0, 0], JT = new Float64Array(12);
function faults(v, x, y, z) {                                // how far from its ideal place a point (in the camera) appears, first-level pixels
  const K = v.K, a = x / z, b = y / z, r2 = a * a + b * b, G = v.G; OFF[0] = K[0] * a * r2 * G.k1; OFF[1] = K[1] * b * r2 * G.k1; const t = v.tw; if (!t || (!G.rx && !G.ry)) return;
  jac(JT, K[0], K[1], x, y, z); const tau = (K[0] * a + K[2] - v.w / 2) / v.w * G.rx + (K[1] * b + K[3] - v.h / 2) / v.h * G.ry; for (let k = 0; k < 6; k++) { OFF[0] += JT[k] * t[k] * tau; OFF[1] += JT[6 + k] * t[k] * tau; }
}
/** how the world moves in a camera that goes from pose a to pose b in dt seconds */
export function twist(a, b, dt) { const M = compose(invert(b), a), l = logR(M.R), k = 1 / Math.max(1e-3, dt); return [l[0] * k, -l[1] * k, -l[2] * k, M.p[0] * k, -M.p[1] * k, -M.p[2] * k]; }
const UV = [0, 0, 0];
/** where a view shows a point, faults of the camera included */
function shown(X, v) { if (!project(X, v.C, v.K)) return false; const z = UV[2], u = UV[0], w = UV[1]; faults(v, (u - v.K[2]) / v.K[0] * z, (w - v.K[3]) / v.K[1] * z, z); UV[0] = u + OFF[0]; UV[1] = w + OFF[1]; return true; }
export function project(X, C, K) { const R = C.R, a = X[0] - C.p[0], b = X[1] - C.p[1], c = X[2] - C.p[2], z = -(R[2] * a + R[5] * b + R[8] * c); UV[2] = z; if (z < 1e-3) return false; UV[0] = K[0] * (R[0] * a + R[3] * b + R[6] * c) / z + K[2]; UV[1] = -K[1] * (R[1] * a + R[4] * b + R[7] * c) / z + K[3]; return true; }
const ray = (C, K, u, v) => { const d = app(C.R, [(u - K[2]) / K[0], -(v - K[3]) / K[1], -1]), l = Math.hypot(...d); return [d[0] / l, d[1] / l, d[2] / l]; };
const UP = [0, 1, 0];

// ------------------------------------------------------------------------------------------------ known again
// 256 comparisons of brightness round a corner, turned with it: the same corner answers nearly the same from 25 degrees aside and at any roll
const RAD = 13, BITS = (() => { let s = 11; const r = () => (s = (s * 48271) % 2147483647) / 2147483647, g = () => { for (;;) { const x = (r() + r() + r() - 1.5) * 17, y = (r() + r() + r() - 1.5) * 17; if (x * x + y * y < (RAD - .5) ** 2) return [x, y]; } }; return new Float32Array(Array.from({ length: 256 }, () => [...g(), ...g()]).flat()); })();
function soft(L) { if (L.soft) return L.soft; const { g, w, h } = L, o = new Uint8Array(w * h); for (let y = 1; y < h - 1; y++) softRow(g, o, w, y); return (L.soft = o); }
function softRow(g, o, w, y) { for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) o[i] = (g[i - w - 1] + g[i - w + 1] + g[i + w - 1] + g[i + w + 1] + 2 * (g[i - w] + g[i + w] + g[i - 1] + g[i + 1]) + 4 * g[i] + 8) >> 4; }
/** at: [u, v] of the first level -> { at, D: 8 words each, i: which of the given ones } */
export function describe(pic, at) {
  const L = pic.L[1], { w, h } = L, g = soft(L), D = new Uint32Array(at.length * 8), keep = [], idx = []; let n = 0;
  at.forEach((c, id) => { const x = Math.round(c[0] / 2 - .5), y = Math.round(c[1] / 2 - .5); if (x < RAD + 1 || y < RAD + 1 || x > w - RAD - 2 || y > h - RAD - 2) return; let mx = 0, my = 0; for (let j = -RAD; j <= RAD; j++) { const r = Math.sqrt(RAD * RAD - j * j) | 0; for (let i = -r, o = (y + j) * w + x - r; i <= r; i++, o++) { mx += i * g[o]; my += j * g[o]; } } const l = Math.hypot(mx, my) || 1; word(g, w, y * w + x, mx / l, my / l, D, n * 8); n++; keep.push(c); idx.push(id); });
  return { at: keep, D: D.subarray(0, n * 8), i: idx };
}
function word(g, w, o, c, s, D, n) { for (let b = 0, k = 0; b < 8; b++) { let v = 0; for (let i = 0; i < 32; i++, k += 4) { const x = BITS[k], y = BITS[k + 1], p = BITS[k + 2], q = BITS[k + 3]; v = (v << 1) | (g[o + Math.round(c * x - s * y) + Math.round(s * x + c * y) * w] < g[o + Math.round(c * p - s * q) + Math.round(s * p + c * q) * w] ? 1 : 0); } D[n + b] = v >>> 0; } }
export function apart(A, a, B, b) { let n = 0; for (let k = 0; k < 8; k++) { let v = A[a + k] ^ B[b + k]; v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); n += (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; } return n; }
/** the corners of A that have one clear partner in B, and the other way round -> [ua, va, ub, vb, index given to describe for A] */
export function same(A, B) {
  const n = A.at.length, m = B.at.length, bb = new Int32Array(m).fill(999), bi = new Int32Array(m), o = []; for (let i = 0; i < n; i++) { let b = 999, b2 = 999, k = 0; for (let j = 0; j < m; j++) { const d = apart(A.D, i * 8, B.D, j * 8); if (d < b) { b2 = b; b = d; k = j; } else if (d < b2) b2 = d; if (d < bb[j]) { bb[j] = d; bi[j] = i; } } if (b < 85 && b < b2 * .92) o.push([i, k, b]); }
  return o.filter(([i, j]) => bi[j] === i).sort((a, b) => a[2] - b[2]).slice(0, 80).map(([i, j]) => [A.at[i][0], A.at[i][1], B.at[j][0], B.at[j][1], A.i[i]]);
}

// ------------------------------------------------------------------------------------------------ solving
export function gauss(M, n) { for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j * (n + 1) + i]) > Math.abs(M[p * (n + 1) + i])) p = j; const W = n + 1; if (p !== i) for (let c = i; c < W; c++) { const t = M[i * W + c]; M[i * W + c] = M[p * W + c]; M[p * W + c] = t; } const d = M[i * W + i]; if (Math.abs(d) < 1e-14) return null; for (let j = i + 1; j < n; j++) gaussRow(M, W, i, j, M[j * W + i] / d); } const x = new Float64Array(n), W = n + 1; for (let i = n - 1; i >= 0; i--) { let s = M[i * W + n]; for (let c = i + 1; c < n; c++) s -= M[i * W + c] * x[c]; x[i] = s / M[i * W + i]; } return x; }
function gaussRow(M, W, i, j, f) { if (f) for (let c = i, a = i * W + i, b = j * W + i; c < W; c++, a++, b++) M[b] -= f * M[a]; }
/** d(u, v) of a point (x right, y down, z forward, in the camera) by a small turn and move of the camera; J: 2 x 6 */
function jac(J, fx, fy, x, y, z) { const i = 1 / z, a = x * i, b = y * i; J[0] = -fx * a * b; J[1] = fx * (1 + a * a); J[2] = -fx * b; J[3] = fx * i; J[4] = 0; J[5] = -fx * a * i; J[6] = -fy * (1 + b * b); J[7] = fy * a * b; J[8] = fy * a; J[9] = 0; J[10] = fy * i; J[11] = -fy * b * i; }
/** the point moves by w x X + t in the camera (x right, y down, z forward) = the camera moves the other way */
function nudge(C, d) { const E = expR(d[0], -d[1], -d[2]), t = [d[3], -d[4], -d[5]], I = invert(C), R = mul(E, I.R), e = app(E, I.p); return invert({ R, p: [e[0] + t[0], e[1] + t[1], e[2] + t[2]] }); }
/** O: flat list X, Y, Z, u, v, weight. Robust pose from where the points are seen; the prior is held weakly (a turn of `ht`, a move of `hm`) */
export function solvePose(O, n, K, C0, s0, ht, hm, its = 8) {
  let C = C0; const J = new Float64Array(12), E = new Float64Array(n), S = new Float64Array(n); let sig = s0, on = 0;
  for (let it = 0; it < its; it++) {
    const M = new Float64Array(42), R = C.R; let m = 0;
    for (let i = 0; i < n; i++) { const o = i * 6, a = O[o] - C.p[0], b = O[o + 1] - C.p[1], c = O[o + 2] - C.p[2], x = R[0] * a + R[3] * b + R[6] * c, y = -(R[1] * a + R[4] * b + R[7] * c), z = -(R[2] * a + R[5] * b + R[8] * c); E[i] = z > 1e-3 ? Math.hypot(K[0] * x / z + K[2] - O[o + 3], K[1] * y / z + K[3] - O[o + 4]) : 1e3; }
    S.set(E); S.sort(); sig = Math.max(s0, Math.min(it < 3 ? 12 : 4, 1.48 * S[n >> 1])); const cut = 3.2 * sig; on = 0;
    for (let i = 0; i < n; i++) { if (E[i] >= cut) continue; on++; const o = i * 6, a = O[o] - C.p[0], b = O[o + 1] - C.p[1], c = O[o + 2] - C.p[2], x = R[0] * a + R[3] * b + R[6] * c, y = -(R[1] * a + R[4] * b + R[7] * c), z = -(R[2] * a + R[5] * b + R[8] * c), t = 1 - (E[i] / cut) ** 2, w = O[o + 5] * t * t; jac(J, K[0], K[1], x, y, z); const ru = O[o + 3] - K[0] * x / z - K[2], rv = O[o + 4] - K[1] * y / z - K[3]; for (let p = 0; p < 6; p++) { const jp = J[p] * w, jq = J[6 + p] * w; for (let q = p; q < 6; q++) M[p * 7 + q] += jp * J[q] + jq * J[6 + q]; M[p * 7 + 6] += jp * ru + jq * rv; } m++; }
    if (m < 4) return null; const D = compose(invert(C0), C), l = logR(D.R), wt = (s0 / ht) ** 2, wm = (s0 / hm) ** 2;          // how far from the prior already, in the prior's camera
    const pr = [l[0], -l[1], -l[2], D.p[0], -D.p[1], -D.p[2]]; for (let p = 0; p < 6; p++) { const w = p < 3 ? wt : wm; M[p * 7 + p] += w; M[p * 7 + 6] += w * pr[p]; }
    for (let p = 0; p < 6; p++) for (let q = 0; q < p; q++) M[p * 7 + q] = M[q * 7 + p]; const d = gauss(M, 6); if (!d) return null; C = nudge(C, d); if (it > 3 && Math.hypot(d[0], d[1], d[2]) < 2e-5 && Math.hypot(d[3], d[4], d[5]) < 2e-5) break;
  }
  return { C, on, sig, E };
}

/**
 * Bundle adjustment. V: views { C, K, C0 }, P: points { X, obs: [[view, u, v, w]...], on } ; the lens is one number for all views. Changes V[].C, V[].K, P[].X. s: how many pixels are still believed.
 */
const NG = 4, NV = 6 + NG;
function bundle(V, P, { s = 1, its = 8, lens = true, unit = 1 }) {
  const nv = V.length, n = nv * 6 + NG, g0 = nv * 6, G = V[0].G, f00 = V[0].f0, J = new Float64Array(12), M = new Float64Array(n * (n + 1)), W = n + 1, D = new Float64Array(6), L = new Float64Array(2 * NV), Y = new Float64Array(3 * NV), A = new Float64Array(9); let f = V[0].K[0];
  for (const q of P) { q.at = q.obs.map((o) => { const k = o[0] * 6; return [k, k + 1, k + 2, k + 3, k + 4, k + 5, g0, g0 + 1, g0 + 2, g0 + 3]; }); q.Bs = q.obs.map(() => new Float64Array(3 * NV)); }
  for (let it = 0; it < its; it++) {
    M.fill(0); let worst = 0;
    for (const q of P) {
      const o = q.obs, m = o.length, b = [0, 0, 0], idx = [], Bs = []; A.fill(0);
      for (let i = 0; i < m; i++) {
        const v = V[o[i][0]], R = v.C.R, a0 = q.X[0] - v.C.p[0], a1 = q.X[1] - v.C.p[1], a2 = q.X[2] - v.C.p[2], x = R[0] * a0 + R[3] * a1 + R[6] * a2, y = -(R[1] * a0 + R[4] * a1 + R[7] * a2), z = -(R[2] * a0 + R[5] * a1 + R[8] * a2); if (z < 1e-3) continue; const F = v.K[0]; faults(v, x, y, z); const ru = o[i][1] - OFF[0] - F * x / z - v.K[2], rv = o[i][2] - OFF[1] - F * y / z - v.K[3], e2 = (ru * ru + rv * rv) / (s * s), w = o[i][3] / ((1 + e2) * (1 + e2)); if (w < 1e-4) continue; jac(J, F, F, x, y, z);
        for (let c = 0; c < 3; c++) { const px = R[c * 3], py = -R[c * 3 + 1], pz = -R[c * 3 + 2]; D[c] = J[3] * px + J[5] * pz; D[3 + c] = J[10] * py + J[11] * pz; }
        L.fill(0); for (let c = 0; c < 6; c++) { L[c] = J[c]; L[NV + c] = J[6 + c]; } const at = q.at[i], B = q.Bs[i];
        if (lens) { const a = x / z, b = y / z, r2 = a * a + b * b, t = v.tw; let tu = 0, tv = 0; if (t) for (let c = 0; c < 6; c++) { tu += J[c] * t[c]; tv += J[6 + c] * t[c]; } const p = (F * a + v.K[2]) / v.w - .5, q2 = (F * b + v.K[3]) / v.h - .5; L[6] = a; L[NV + 6] = b; L[7] = F * a * r2; L[NV + 7] = F * b * r2; L[8] = tu * p; L[NV + 8] = tv * p; L[9] = tu * q2; L[NV + 9] = tv * q2; }
        for (let r = 0; r < NV; r++) { const g = w * L[r], h = w * L[NV + r], R0 = at[r] * W; for (let c = 0; c < NV; c++) M[R0 + at[c]] += g * L[c] + h * L[NV + c]; M[R0 + n] += g * ru + h * rv; for (let c = 0; c < 3; c++) B[r * 3 + c] = g * D[c] + h * D[3 + c]; }
        for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) A[r * 3 + c] += w * (D[r] * D[c] + D[3 + r] * D[3 + c]); b[r] += w * (D[r] * ru + D[3 + r] * rv); } idx.push(at); Bs.push(B);
      }
      if (!q.flat) { const S = inv3([A[0] + 1, A[1], A[2], A[3], A[4] + 1, A[5], A[6], A[7], A[8] + 1]); q.sy = S ? .4 * Math.sqrt(Math.max(0, S[4])) : 1; } else { const h = (.35 / (.0005 * unit)) ** 2; A[4] += h; b[1] -= h * q.X[1]; }
      const e = 1e-4 * (A[0] + A[4] + A[8]) + 1e-9; A[0] += e; A[4] += e; A[8] += e; const I = inv3(A); q.I = I; q.b = b; q.idx = idx; q.B = Bs; if (!I) continue;
      for (let i = 0; i < idx.length; i++) { const B = Bs[i]; for (let r = 0; r < NV; r++) for (let c = 0; c < 3; c++) Y[r * 3 + c] = B[r * 3] * I[c] + B[r * 3 + 1] * I[3 + c] + B[r * 3 + 2] * I[6 + c]; for (let r = 0; r < NV; r++) M[idx[i][r] * W + n] -= Y[r * 3] * b[0] + Y[r * 3 + 1] * b[1] + Y[r * 3 + 2] * b[2]; for (let j = 0; j < idx.length; j++) schur(M, W, Y, Bs[j], idx[i], idx[j]); }
    }
    // held weakly to where the engine saw the cameras (a degree and a half, two centimetres), so the world keeps its place and size
    for (let k = 0; k < nv; k++) { const D = compose(invert(V[k].C0), V[k].C), l = logR(D.R), pr = [l[0], -l[1], -l[2], D.p[0], -D.p[1], -D.p[2]]; for (let r = 0; r < 6; r++) { const w = r < 3 ? 1 / .013 ** 2 : 1 / (.02 * unit) ** 2, i = k * 6 + r; M[i * W + i] += w * 1.0001 + 1e-6; M[i * W + n] += w * pr[r]; } }
    [[f, f00, .03 * f00], [G.k1, 0, .006], [G.rx, 0, .006], [G.ry, 0, .006]].forEach(([a, m, d], i) => { const w = lens ? 1 / d ** 2 : 1e12, c = g0 + i; M[c * W + c] += w; if (lens) M[c * W + n] += w * (m - a); });
    const d = gauss(M, n); if (!d) return false;
    for (const q of P) { if (!q.I) continue; const b = [...q.b]; for (let i = 0; i < q.idx.length; i++) for (let r = 0; r < NV; r++) { const g = d[q.idx[i][r]], B = q.B[i]; b[0] -= B[r * 3] * g; b[1] -= B[r * 3 + 1] * g; b[2] -= B[r * 3 + 2] * g; } const t = app(q.I, b), l = Math.hypot(...t), c = l > .05 * unit ? .05 * unit / l : 1; for (let k = 0; k < 3; k++) q.X[k] += t[k] * c; }
    for (let k = 0; k < nv; k++) { const e = d.subarray(k * 6, k * 6 + 6); V[k].C = nudge(V[k].C, e); worst = Math.max(worst, Math.hypot(e[0], e[1], e[2]), Math.hypot(e[3], e[4], e[5]) / unit); } if (lens) { f = Math.max(f00 * .8, Math.min(f00 * 1.25, f + d[g0])); for (const v of V) v.K[0] = v.K[1] = f; G.k1 += d[g0 + 1]; G.rx += d[g0 + 2]; G.ry += d[g0 + 3]; } if (worst < 3e-5) break;
  }
  for (const q of P) { delete q.I; delete q.b; delete q.idx; delete q.B; delete q.at; delete q.Bs; } return true;
}
function schur(M, W, Y, B, a, b) { for (let r = 0; r < NV; r++) for (let c = 0, o = a[r] * W; c < NV; c++) M[o + b[c]] -= Y[r * 3] * B[c * 3] + Y[r * 3 + 1] * B[c * 3 + 1] + Y[r * 3 + 2] * B[c * 3 + 2]; }
function inv3(m) { const a = m[4] * m[8] - m[5] * m[7], b = m[5] * m[6] - m[3] * m[8], c = m[3] * m[7] - m[4] * m[6], d = m[0] * a + m[1] * b + m[2] * c; if (!(Math.abs(d) > 1e-30)) return null; const i = 1 / d; return [a * i, (m[2] * m[7] - m[1] * m[8]) * i, (m[1] * m[5] - m[2] * m[4]) * i, b * i, (m[0] * m[8] - m[2] * m[6]) * i, (m[2] * m[3] - m[0] * m[5]) * i, c * i, (m[1] * m[6] - m[0] * m[7]) * i, (m[0] * m[4] - m[1] * m[3]) * i]; }

// ------------------------------------------------------------------------------------------------ the map
/** The table among the points: the level piece of plane that covers the most ground, with little under it. -> { n, d, on } (n . x = d) */
function tableOf(V, P, unit) {
  const H = V.map((v) => v.C.p[1]).sort((a, b) => a - b)[V.length >> 1], cell = .045 * H, tol = (q) => Math.max(.002 * unit, Math.min(.012 * unit, 3 * (q.sy || 0))); let s = 7, best = null; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, X = P.map((q) => q.X), t = P.map(tol);
  for (let k = 0; k < 1500; k++) {
    const [a, b, c] = [0, 1, 2].map(() => X[rnd() * X.length | 0]), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n); if (l < .01 * H * H) continue; n = n.map((v) => v / l * (n[1] < 0 ? -1 : 1)); if (n[1] < .985) continue; const d = n[0] * a[0] + n[1] * a[1] + n[2] * a[2]; if (Math.abs(d) > .3 * H) continue;
    const g = new Map(); let on = 0; for (let i = 0; i < X.length; i++) { const x = X[i], r = n[0] * x[0] + n[1] * x[1] + n[2] * x[2] - d, key = Math.floor(x[0] / cell) * 4096 + Math.floor(x[2] / cell); if (r < -3 * t[i]) g.set(key, (g.get(key) || 0) - 1); else if (r < t[i] && r > -t[i]) { g.set(key, (g.get(key) || 0) + 1); on++; } }
    let sc = 0; for (const v of g.values()) sc += v > 0 ? Math.min(3, v) : -.5; sc *= 1.2 - Math.min(.4, Math.abs(d) / H * 2); if (!best || sc > best.sc) best = { sc, n, d, on };
  }
  if (!best || best.on < 10) return null; let { n, d } = best;
  for (let it = 0; it < 6; it++) { const M = new Float64Array(12); let on = 0; for (let i = 0; i < X.length; i++) { const x = X[i], r = n[0] * x[0] + n[1] * x[1] + n[2] * x[2] - d, c = t[i] * 1.3; if (Math.abs(r) > c) continue; on++; const w = (1 - (r / c) ** 2) ** 2 / (t[i] * t[i]), v = [x[0], x[2], 1, x[1]]; for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) M[a * 4 + b] += w * v[a] * v[b]; } if (on < 8) break; const e = gauss(M, 3); if (!e) break; const l = Math.hypot(e[0], 1, e[1]); n = [-e[0] / l, 1 / l, -e[1] / l]; d = e[2] / l; best.on = on; }
  return { n, d, on: best.on, tol };
}
/** the whole world turned and moved so that this plane is y = 0; what is near it stays where it is */
function level(V, P, T) { const { n, d } = T, q = quatFromTo(n, UP), R = poseOf([0, 0, 0], q).R, at = [n[0] * d, n[1] * d, n[2] * d], a = app(R, at), M = { R, p: [at[0] - a[0], -a[1], at[2] - a[2]] }; for (const v of V) { v.C = compose(M, v.C); v.C0 = compose(M, v.C0); } for (const q2 of P) { const x = app(R, q2.X); q2.X = [x[0] + M.p[0], x[1] + M.p[1], x[2] + M.p[2]]; } return { q, p: M.p, M }; }
const errOf = (V, o, X) => (shown(X, V[o[0]]) ? Math.hypot(UV[0] - o[1], UV[1] - o[2]) : 1e3);
/** frames: { g, w, h, K, p, q, tw } on a table guessed at y = 0, unit = world units in a metre. -> { K, G, q, p (old world -> new: the table at y = 0), views: [{ p, q }] in the new world, points, pictures, log } | null when the pictures do not hold together */
export function buildMap(frames, { unit = 1 } = {}) {
  const G = { k1: 0, rx: 0, ry: 0 }, V = frames.map((f) => { const C = poseOf(f.p, f.q); return { C, C0: C, K: [...f.K], G, tw: f.tw || null, w: f.w, h: f.h, f0: f.K[0], pic: picture(f.g, f.w, f.h, f.K) }; }), P = [], n = V.length, log = {}; if (n < 4) return null;
  // every view's corners looked for in its neighbours: along the ray from the table up to a third of a metre, for the engine's places are only right to a centimetre or two
  const used = V.map(() => []), taken = (j, u, v, d) => used[j].some((c) => Math.abs(c[0] - u) < d && Math.abs(c[1] - v) < d);
  for (let i = 0; i < n; i++) for (const c of corners(V[i].pic, 240)) {
    if (taken(i, c[0], c[1], 7)) continue; const H = V[i], d = ray(H.C, H.K, c[0], c[1]); if (d[1] > -.1) continue; const q = { X: null, host: i, u: c[0], v: c[1], obs: [[i, c[0], c[1], 1]] }, t0 = -H.C.p[1] / d[1], up = Math.min(.34 * unit, H.C.p[1] * .7), X0 = [0, 1, 2].map((k) => H.C.p[k] + d[k] * t0), t1 = (up - H.C.p[1]) / d[1], X1 = [0, 1, 2].map((k) => H.C.p[k] + d[k] * t1);
    const near = V.map((v, j) => [j, Math.hypot(...[0, 1, 2].map((k) => v.C.p[k] - H.C.p[k]))]).filter((e) => e[0] !== i).sort((a, b) => a[1] - b[1]).slice(0, 5);
    for (const [j] of near) {
      const Q = V[j]; if (!project(X0, Q.C, Q.K)) continue; const a = [UV[0] / 4, UV[1] / 4]; if (!project(X1, Q.C, Q.K)) continue; const b = [UV[0] / 4, UV[1] / 4]; if (!warp(X0, UP, H.C, H.K, Q.C, Q.K, 4)) continue; if (!template(H.pic, c[0], c[1])) continue;
      if (!search(Q.pic.L[2], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.min(16, Math.ceil(Math.abs(a[0] - b[0]) / 2 + 4)), Math.min(16, Math.ceil(Math.abs(a[1] - b[1]) / 2 + 4))) || HIT.s < .8 || HIT.s2 > HIT.s - .04 * (1 + 2 * (1 - HIT.s))) continue;
      let u = HIT.u * 2, v = HIT.v * 2; warp(X0, UP, H.C, H.K, Q.C, Q.K, 2); if (!template(H.pic, c[0], c[1]) || !search(Q.pic.L[1], u, v, 2, 2) || HIT.s < .75) continue; u = HIT.u * 2; v = HIT.v * 2; warp(X0, UP, H.C, H.K, Q.C, Q.K, 1); if (!template(H.pic, c[0], c[1]) || !search(Q.pic.L[0], u, v, 2, 2) || HIT.s < .75 || !refine(Q.pic.L[0]) || HIT.s < .8) continue; q.obs.push([j, HIT.u, HIT.v, 1]);
    }
    if (q.obs.length < 3) continue; for (const o of q.obs) used[o[0]].push([o[1], o[2]]); q.X = X0; P.push(q);
  }
  log.first = P.length; if (P.length < 25) return null;
  let bad = place(V, P); bundle(V, P, { s: 14, its: 5, lens: false, unit }); bad = place(V, P); bundle(V, P, { s: 6, its: 6, lens: false, unit }); bundle(V, P, { s: 3, its: 6, unit });
  const cull = (px) => { for (const q of P) q.obs = q.obs.filter((o) => errOf(V, o, q.X) < px); for (let i = P.length; i--;) if (P[i].obs.length < 3) P.splice(i, 1); };
  cull(6); log.second = P.length; if (P.length < 25) return null;
  // now the places are good to a pixel: every point is looked for again in all views, and the exact places decide
  const again = () => { for (const q of P) { const o0 = q.obs.find((o) => o[0] === q.host) || (q.obs = [], null); if (!o0) continue; const H = V[q.host], nm = q.flat || Math.abs(q.X[1]) < .004 * unit ? UP : ray(H.C, H.K, q.u, q.v).map((v) => -v), O = [o0]; for (let j = 0; j < n; j++) { if (j === q.host) continue; const h = seek(V[j], H, q.X, nm, q.u, q.v, 3); if (h) O.push([j, h.u, h.v, h.s > .9 ? 1 : .5]); } q.obs = O; } for (let i = P.length; i--;) if (P[i].obs.length < 3) P.splice(i, 1); };
  let all = { q: [0, 0, 0, 1], p: [0, 0, 0] }; const flatten = () => { for (const q of P) q.flat = false; const T = tableOf(V, P, unit); if (!T) return false; const m = level(V, P, T); all = { q: quatMul(m.q, all.q), p: compose(m.M, poseOf(all.p, all.q)).p }; for (const q of P) q.flat = Math.abs(q.X[1]) < T.tol(q); log.table = P.filter((q) => q.flat).length; return true; };
  again(); if (P.length < 25) return null; bundle(V, P, { s: 2, its: 6, unit }); cull(2.5); bundle(V, P, { s: 1, its: 8, unit }); cull(1.6); if (P.length < 25 || !flatten()) return null;
  bundle(V, P, { s: 1, its: 6, unit }); again(); if (P.length < 25 || !flatten()) return null; bundle(V, P, { s: .8, its: 10, unit }); cull(1.3); if (P.length < 25) return null;
  let e = 0, m = 0; for (const q of P) for (const o of q.obs) { e += errOf(V, o, q.X) ** 2; m++; }
  log.points = P.length; log.seen = +(m / P.length).toFixed(1); log.px = +Math.sqrt(e / m).toFixed(3); log.lens = +(V[0].K[0] / V[0].f0).toFixed(4); log.k1 = +G.k1.toFixed(4); log.rx = +(G.rx * 1e3).toFixed(1); log.ry = +(G.ry * 1e3).toFixed(1);
  return { K: V[0].K, G, ...all, lens: V[0].K[0] / V[0].f0, views: V.map((v) => ({ p: v.C.p, q: quatOf(v.C), tw: v.tw })), points: P.map((q) => ({ X: q.X, flat: q.flat, obs: q.obs.map((o) => [o[0], o[1], o[2]]) })), pictures: V.map((v) => ({ g: v.pic.L[0].g, w: v.pic.w, h: v.pic.h })), log };
}
/** first places of the points: where their rays meet, robustly enough for what follows */
function place(V, P) { let bad = 0; for (const q of P) { let W = q.obs.map(() => 1), X = null; for (let it = 0; it < 6; it++) { const A = new Float64Array(9), b = [0, 0, 0]; q.obs.forEach((o, i) => { const v = V[o[0]], d = ray(v.C, v.K, o[1], o[2]), c = v.C.p, dc = d[0] * c[0] + d[1] * c[1] + d[2] * c[2]; for (let r = 0; r < 3; r++) { for (let k = 0; k < 3; k++) A[r * 3 + k] += W[i] * ((r === k ? 1 : 0) - d[r] * d[k]); b[r] += W[i] * (c[r] - d[r] * dc); } }); A[0] += 1e-6; A[4] += 1e-6; A[8] += 1e-6; const I = inv3(A); if (!I) break; X = app(I, b); W = q.obs.map((o) => { const e = errOf(V, o, X); return 1 / (1 + (e / 6) ** 2); }); } if (X && X.every(Number.isFinite) && q.obs.every((o) => project(X, V[o[0]].C, V[o[0]].K))) q.X = X; else bad++; } return bad; }
/** a point of the map in one picture: half size first when r is wide, then full size and parts of a pixel */
const FOUND = { u: 0, v: 0, s: 0 };
function seek(view, host, X, nm, hu, hv, r, coarse = 0) {
  const { pic, C, K } = view; if (!shown(X, view)) return null; let u = UV[0], v = UV[1]; if (u < 6 || v < 6 || u > pic.w - 6 || v > pic.h - 6) return null; let from = coarse;
  for (let l = from; l >= 0; l--) { const k = 1 << l; if (!warp(X, nm, host.C, host.K, C, K, k) || !template(host.pic, hu, hv)) return null; const R = l === from ? r : 2; if (!search(pic.L[l], u / k, v / k, R, R) || HIT.s < .7) return null; u = HIT.u * k; v = HIT.v * k; if (l === 0) { if (!refine(pic.L[0]) || HIT.s < .75) return null; u = HIT.u; v = HIT.v; } }
  FOUND.u = u; FOUND.v = v; FOUND.s = HIT.s; return FOUND;
}

/**
 * The map put right again with the views it has got since (worker; some tenths of a second). m: { K, G, unit, f0, views: [{ C, tw, w, h }], points: [{ X, flat, obs }] } -> the same with better numbers, or null.
 * The table stays y = 0 and, all in all, where it was.
 */
export function refineMap(m) {
  const G = { ...m.G }, V = m.views.map((v) => ({ C: v.C, C0: v.C, K: [m.K[0], m.K[1], v.w / 2, v.h / 2], G, tw: v.tw, w: v.w, h: v.h, f0: m.f0 })), all = m.points.map((q) => ({ X: [...q.X], flat: q.flat, obs: q.obs.map((o) => [...o, 1]) })), P = all.filter((q) => q.obs.length > 1).map((q) => ({ X: q.X, flat: q.flat, obs: q.obs })); if (P.length < 25) return null;
  const rms = () => { let e = 0, n = 0; for (const q of P) for (const o of q.obs) { e += Math.min(9, errOf(V, o, q.X) ** 2); n++; } return Math.sqrt(e / n); }, before = rms();
  if (!bundle(V, P, { s: 3, its: 5, unit: m.unit }) || !bundle(V, P, { s: 1.2, its: 7, unit: m.unit })) return null; const after = rms(); if (!(after < before) || !V.every((v) => v.C.p.every(Number.isFinite))) return null;
  for (const q of all) if (q.obs.length < 2 && q.flat) { const o = q.obs[0], v = V[o[0]]; for (let it = 0, u = o[1], w = o[2]; it < 2; it++) { const d = ray(v.C, v.K, u, w), t = -v.C.p[1] / d[1]; if (!(t > 0)) break; q.X = [v.C.p[0] + d[0] * t, 0, v.C.p[2] + d[2] * t]; if (!project(q.X, v.C, v.K)) break; const a = UV[0], b = UV[1]; shown(q.X, v); u = o[1] - UV[0] + a; w = o[2] - UV[1] + b; } }
  return { K: V[0].K, G, views: V.map((v) => v.C), points: all.map((q) => q.X), before, after };
}

// ------------------------------------------------------------------------------------------------ every frame
export class Lock {
  /** map: from buildMap; unit: world units in a metre; ground(x, z): true where the bare table is, so later views can add its points */
  constructor(map, { unit = 1, ground = null } = {}) {
    this.unit = unit; this.ground = ground; this.f0 = map.K[0] / map.lens; this.sent = null; this.views = map.pictures.map((f, i) => ({ C: poseOf(map.views[i].p, map.views[i].q), K: [...map.K], G: this.G = map.G, tw: map.views[i].tw, w: f.w, h: f.h, pic: picture(f.g, f.w, f.h, map.K) })); this.K = [...map.K]; this.G = map.G; this.w = map.pictures[0].w; this.miss = 0; this.O = new Float64Array(6 * 400); this.seen = new Float64Array(800); this.ok = new Uint8Array(400); this.stat = {};
    this.points = map.points.map((q) => ({ X: [...q.X], obs: q.obs, flat: q.flat, bad: 0, good: 0, A: null, sure: 1 })); for (const q of this.points) if (!q.flat) this.know(q); this.last = 0; this.n = 0;
  }
  /** what the scan's pictures already know about where a point is: more views can move it only by their share */
  know(q) { q.A = new Float64Array(9); for (const o of q.obs) this.weigh(q, this.views[o[0]].C, this.K, 0, 0, 1, null); }
  weigh(q, C, K, ru, rv, w, b) {
    const R = C.R, a = q.X[0] - C.p[0], c = q.X[1] - C.p[1], d = q.X[2] - C.p[2], x = R[0] * a + R[3] * c + R[6] * d, y = -(R[1] * a + R[4] * c + R[7] * d), z = -(R[2] * a + R[5] * c + R[8] * d); if (z < 1e-3) return; const fz = K[0] / z, D = [0, 0, 0, 0, 0, 0];
    for (let k = 0; k < 3; k++) { D[k] = fz * (R[k * 3] + x / z * R[k * 3 + 2]); D[3 + k] = fz * (-R[k * 3 + 1] + y / z * R[k * 3 + 2]); } for (let r = 0; r < 3; r++) { for (let k = 0; k < 3; k++) q.A[r * 3 + k] += w * (D[r] * D[k] + D[3 + r] * D[3 + k]); if (b) b[r] += w * (D[r] * ru + D[3 + r] * rv); }
  }
  /** a found point is moved a little towards where this picture saw it */
  learn(q, C, K, u, v) { if (!project(q.X, C, K)) return; const ru = u - UV[0], rv = v - UV[1], b = [0, 0, 0], w = .3 / (1 + (ru * ru + rv * rv) / 2.5); this.weigh(q, C, K, ru, rv, w, b); const I = inv3(q.A); if (I) { const t = app(I, b); for (let k = 0; k < 3; k++) q.X[k] += t[k]; } const T = q.A[0] + q.A[4] + q.A[8], top = 40 * (K[0] / this.unit) ** 2; if (T > top) for (let k = 0; k < 9; k++) q.A[k] *= top / T; }
  /** a new side of the table: this picture joins the map. Its corners on the bare table become points at once, the points it shows get one more face */
  grow(view, tw) {
    if (this.views.length >= 40) return false; const { C, pic } = view, at = this.views.length, near = []; pic.kept = true; this.views.push({ C, K: pic.K, G: this.G, tw, w: pic.w, h: pic.h, pic });
    for (let i = 0; i < this.hit.length; i++) if (this.ok[i]) { const u = this.seen[i * 2], v = this.seen[i * 2 + 1]; if (this.hit[i].obs.length < 14) this.hit[i].obs.push([at, u, v]); }
    for (const q of this.points) if (shown(q.X, this.views[at])) near.push([UV[0], UV[1]]); let n = 0;
    if (this.ground) for (const c of corners(pic, 200)) { if (n > 90 || near.some((e) => Math.abs(e[0] - c[0]) < 9 && Math.abs(e[1] - c[1]) < 9)) continue; const d = ray(C, pic.K, c[0], c[1]); if (d[1] > -.2) continue; const t = -C.p[1] / d[1], X = [C.p[0] + d[0] * t, 0, C.p[2] + d[2] * t]; if (!this.ground(X[0], X[2])) continue; project(X, C, pic.K); const pu = UV[0], pv = UV[1]; shown(X, this.views[at]); const e = ray(C, pic.K, c[0] - UV[0] + pu, c[1] - UV[1] + pv), k = -C.p[1] / e[1]; this.points.push({ X: [C.p[0] + e[0] * k, 0, C.p[2] + e[2] * k], obs: [[at, c[0], c[1]]], flat: true, bad: 0, good: 0, A: null, sure: .5 }); n++; }
    if (this.points.length > 1600) this.points = this.points.filter((q) => q.good >= q.bad || Math.random() < .5); return true;
  }
  /** the map as refineMap wants it, and back: whatever joined it meanwhile stays */
  forRefine() { this.sent = [...this.points]; return { K: [...this.K], G: { ...this.G }, unit: this.unit, f0: this.f0, views: this.views.map((v) => ({ C: v.C, tw: v.tw, w: v.w, h: v.h })), points: this.sent.map((q) => ({ X: q.X, flat: q.flat, obs: q.obs })) }; }
  take(r) { if (!r || !this.sent) return false; r.views.forEach((C, i) => { this.views[i].C = C; }); r.points.forEach((X, i) => { this.sent[i].X = X; }); this.K = [...r.K]; Object.assign(this.G, r.G); for (const v of this.views) v.K = [r.K[0], r.K[1], v.K[2], v.K[3]]; this.sent = null; return true; }
  /** is this a view the map does not have: turned 14 degrees round what it looks at, or a third nearer or farther */
  fresh(C, K) { const d = app(C.R, [0, 0, -1]); if (d[1] > -.25) return false; const t = -C.p[1] / d[1], X = [C.p[0] + d[0] * t, 0, C.p[2] + d[2] * t], q = { X, obs: this.views.map((_, i) => [i]) }; this.hostOf(q, C); return this.cost > .36; }
  /** the picture of the map that shows this point most like the camera C does; its cost: 0 = the same direction, 1 = 40 degrees apart */
  hostOf(q, C) {
    const X = q.X, a = C.p[0] - X[0], b = C.p[1] - X[1], c = C.p[2] - X[2], l = Math.hypot(a, b, c); let best = null, bc = 9; for (const o of q.obs) { const h = this.views[o[0]].C.p, x = h[0] - X[0], y = h[1] - X[1], z = h[2] - X[2], m = Math.hypot(x, y, z), t = Math.acos(Math.min(1, (a * x + b * y + c * z) / (l * m))) / .7 + Math.abs(Math.log(l / m)) * .6; if (t < bc) { bc = t; best = o; } }
    this.cost = bc; return best;
  }
  /** points in view, spread over the picture: the ones that lately were found come first */
  choose(C, K, w, h, most) {
    const cells = new Map(), o = []; for (const q of this.points) { if (!project(q.X, C, K) || UV[0] < 8 || UV[1] < 8 || UV[0] > w - 8 || UV[1] > h - 8) continue; const s = (q.good + 1) / (q.good + q.bad + 2), k = ((UV[1] / h * 8) | 0) * 6 + ((UV[0] / w * 6) | 0); let c = cells.get(k); if (!c) cells.set(k, (c = [])); c.push([s, q]); }
    for (const c of cells.values()) c.sort((a, b) => b[0] - a[0]); for (let i = 0, more = true; more && o.length < most; i++) { more = false; for (const c of cells.values()) if (i < c.length && o.length < most) { o.push(c[i][1]); more = true; } } return o;
  }
  gather(pic, C, tw, list, r, coarse, limit) {
    const O = this.O, view = { pic, C, K: pic.K, G: this.G, tw, w: pic.w, h: pic.h }; let n = 0; this.hit = []; for (const q of list) { const o = this.hostOf(q, C); if (!o || this.cost > limit) continue; const H = this.views[o[0]], d = q.flat ? UP : ray(H.C, H.K, o[1], o[2]).map((v) => -v), f = seek(view, H, q.X, d, o[1], o[2], r, coarse); if (!f) { q.bad = Math.min(30, q.bad + 1); this.tried++; continue; } this.tried++; const k = n * 6; O[k] = q.X[0]; O[k + 1] = q.X[1]; O[k + 2] = q.X[2]; project(q.X, C, pic.K); const pu = UV[0], pv = UV[1]; shown(q.X, view); O[k + 3] = f.u - UV[0] + pu; O[k + 4] = f.v - UV[1] + pv; O[k + 5] = (f.s - .6) * 2.5 * (this.cost > .6 ? .5 : 1) * q.sure; this.seen[n * 2] = f.u; this.seen[n * 2 + 1] = f.v; this.hit.push(q); n++; }
    return n;
  }
  /** The table looked for anywhere: the picture's corners are known again by what is round them, whatever the engine says. Pictures of the map near the guess come first. */
  find(pic, prior) {
    const K = pic.K, cs = corners(pic, 600, 300, 6), now = describe(pic, cs); if (now.at.length < 12) return null; let best = null;
    const near = this.views.map((v, j) => { const D = compose(invert(prior), v.C); return [j, Math.hypot(...logR(D.R)) + Math.hypot(...D.p) / Math.max(.05, prior.p[1])]; }).sort((a, b) => a[1] - b[1]);
    const go = near.length > 8 ? (this.miss / 3 | 0) * 8 % near.length : 0;                 // eight pictures of the map at a time, the next eight with the next try
    for (const [j] of [...near.slice(go), ...near.slice(0, go)].slice(0, 8)) {
      const V = this.views[j]; if (!V.kin || V.kinOf !== this.points.length) { const Q = [], at = []; for (const q of this.points) for (const o of q.obs) if (o[0] === j) { Q.push(q); at.push([o[1], o[2]]); } V.kin = describe(V.pic, at); V.kin.q = Q; V.kinOf = this.points.length; }
      const A = same(V.kin, now); let top = 0, fit = null; if (A.length < 8) continue;
      for (let a = 0; a < A.length; a++) for (let b = 0; b < a; b++) {
        const p = A[a], q = A[b], x = q[0] - p[0], y = q[1] - p[1], l = x * x + y * y; if (l < 1600) continue; const X = q[2] - p[2], Y = q[3] - p[3], c = (X * x + Y * y) / l, s = (Y * x - X * y) / l, k = Math.hypot(c, s); if (k < .5 || k > 2) continue;
        let n = 0; for (const e of A) { const g = e[0] - p[0], h = e[1] - p[1], f = p[2] + c * g - s * h - e[2], i = p[3] + s * g + c * h - e[3]; if (f * f + i * i < 400 * k * k) n++; } if (n > top) { top = n; fit = [p, c, s, k]; }
      }
      if (top < 7 || (best && top <= best.top)) continue; const [p, c, s, k] = fit, O = new Float64Array(6 * A.length); let n = 0; for (const e of A) { const g = e[0] - p[0], h = e[1] - p[1], f = p[2] + c * g - s * h - e[2], i = p[3] + s * g + c * h - e[3]; if (f * f + i * i < 800 * k * k) { O.set([...V.kin.q[e[4]].X, e[2], e[3], 1], n * 6); n++; } }
      const r = solvePose(O, n, K, V.C, 3, 1, this.unit, 20); if (r && r.on >= 7 && (!best || r.on > best.top)) { best = { top: r.on, C: r.C }; if (r.on > 22) break; }
    }
    return best && best.C;
  }
  /** pic: picture(...) with the map's lens for its size; prior: a pose; tw: the camera's motion now (twist). -> { C, on, of, px } or null when the picture does not show the table well enough */
  track(pic, prior, tw = null) {
    const u = this.unit, lost = Math.min(3, this.miss / 4), w = pic.w, h = pic.h; this.tried = 0; let C = prior; const sure = this.miss < 3 && this.n > 0;       // a table that was not held a moment ago has to be found beyond doubt
    if (!sure && this.miss % 3 === 0) { const F = this.find(pic, prior); if (F) C = F; }
    let n = this.gather(pic, C, tw, this.choose(C, pic.K, w, h, 60), 4 + Math.round(lost * 2), 2, 1.4), s = n >= 8 ? solvePose(this.O, n, pic.K, C, 2, .05, .05 * u, 8) : null; const wide = s ? s.on : 0; if (s && s.on >= 7 && s.on > n * .35) C = s.C; else if (this.miss > 2) { this.miss++; this.stat = { n, on: wide }; return null; }
    this.tried = 0; const list = this.choose(C, pic.K, w, h, 150); n = this.gather(pic, C, tw, list, 3, 0, 1.6); if (n < 10) { this.miss++; this.stat = { n, on: 0 }; return null; } s = solvePose(this.O, n, pic.K, C, .5, .03, .03 * u, 10); if (!s || s.on < 9 || s.on < this.tried * (sure ? .22 : .42) || (!sure && s.on < 20)) { this.miss++; this.stat = { n, on: s ? s.on : 0 }; return null; }
    let e = 0, m = 0; for (let i = 0; i < n; i++) { const q = this.hit[i], on = s.E[i] < 3.2 * s.sig; this.ok[i] = on ? 1 : 0; if (on) { q.good = Math.min(60, q.good + 1); if (q.good > 4) q.sure = 1; e += s.E[i] ** 2; m++; } else q.bad = Math.min(30, q.bad + 2); } if (m < 9) { this.miss++; return null; }
    const px = Math.sqrt(e / m); this.weak = m < this.tried * .32 ? (this.weak || 0) + 1 : 0; if (this.weak > 12) { this.weak = 0; this.miss = 3; return null; } this.miss = 0; this.n++; this.stat = { n, on: m, of: this.tried, px, wide };
    if (px < 2.4 && m > 25) { for (let i = 0; i < n; i++) if (this.ok[i] && !this.hit[i].flat) this.learn(this.hit[i], s.C, pic.K, this.O[i * 6 + 3], this.O[i * 6 + 4]); if (this.n - this.last > 8 && (!tw || Math.hypot(tw[0], tw[1], tw[2]) < .5) && this.fresh(s.C, pic.K)) { this.last = this.n; this.grew = this.grow({ C: s.C, pic }, tw) || this.grew; } }
    return { C: s.C, on: m, of: this.tried, px };
  }
}
