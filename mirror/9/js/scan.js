// The table and the things on it as a height grid, from a few camera pictures with known camera poses.
//   depth: Depth Anything 3 Small (Apache 2.0), 4 views at a time, so the views agree with each other; each view is then laid on the known table plane;
//   shape: every column of the grid asks all views "is this height inside something or can I see through it?" and takes the height that fits best.
// Independent of the AR engine. All lengths are world units; thresholds follow unitsPerMetre.

import { openDepth } from './depth.js';
const now = () => performance.now();
const tick = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
const v3 = {
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
};
const median = (a) => { if (!a.length) return NaN; const b = Float64Array.from(a).sort(); return b[b.length >> 1]; };

// ---------------------------------------------------------------------------------------------------------------- the depth model

async function bytes(url, onBytes) {
  const r = await fetch(url, { cache: 'force-cache' }); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  if (!r.body || !onBytes) return new Uint8Array(await r.arrayBuffer());
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes(value.length); }
  const o = new Uint8Array(n); n = 0; for (const p of parts) { o.set(p, n); n += p.length; } return o;
}
/**
 * modelUrl: folder of the weights (depth-0.bin, depth-1.bin, depth.json). onProgress({ stage: 'download' | 'compile' | 'ready', loaded, total }).
 * Needs WebGPU; there is no way round it on the processor (the model would take over 1 GB there, which a phone does not give a page).
 */
export async function createDepthModel({ modelUrl = new URL('../lib/', import.meta.url).href, onProgress = () => {} } = {}) {
  let loaded = 0; const got = (n) => { loaded += n; onProgress({ stage: 'download', loaded, total: Math.max(32.2e6, loaded) }); };
  const [table, ...files] = await Promise.all([bytes(modelUrl + 'depth.json').then((b) => JSON.parse(new TextDecoder().decode(b))), ...[0, 1].map((i) => bytes(`${modelUrl}depth-${i}.bin`, got))]);
  onProgress({ stage: 'compile', loaded, total: loaded }); const gpu = await openDepth({ files, table }), VIEWS = 4, SHAPE = { p: [336, 448], l: [448, 336] }; files.length = 0;
  const model = {
    views: VIEWS, shape: SHAPE, backend: 'webgpu', ms: [],
    /** compile everything (once with an empty picture), so the first keyframes do not wait */
    async warm(kind = 'p') { const [w, h] = SHAPE[kind]; await model.run(kind, new Float32Array(VIEWS * 3 * w * h)); model.ms.length = 0; onProgress({ stage: 'ready', loaded, total: loaded }); },
    /** 4 normalised pictures (4 x 3 x h x w) -> { depth, conf } (4 x h x w each); depth is along the view axis, up to one scale for the four */
    async run(kind, data) { const a = now(), o = await gpu.run(kind, data); model.ms.push(Math.round(now() - a)); return o; },
    /** gives the GPU its memory back; the model is gone then */
    release() { gpu.close(); },
  };
  return model;
}

// ------------------------------------------------------------------------------------------------------------------- the scan

const MEAN = [.485, .456, .406], STD = [.229, .224, .225];

/** the lens of a view: point of the surface frame -> picture, and back. pose is camera->world, column-major */
function viewOf(pose, K, toSurface) {
  const m = new Float64Array(12), R = toSurface;             // camera -> surface: columns x, y, z, t
  for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) m[c * 3 + r] = R[r] * pose[c * 4] + R[4 + r] * pose[c * 4 + 1] + R[8 + r] * pose[c * 4 + 2] + (c === 3 ? R[12 + r] : 0);
  return { m, K };
}

// Small functions called many times, not one long loop: Safari's engine makes only those fast (8 s -> 1 s on the same machine).
/** network depth -> metres along the view axis: scale and shift, then the slow bend (V: A, B, limit, camera height, 3 of the pose, 1 / scale, lens 4, bend 6) */
function depthRow(depth, z0, V, y, w, h) {
  const b = y / h * 2 - 1, A = V[0], B = V[1], far = V[2], c0 = V[12] + V[14] * b + V[17] * b * b, c1 = V[13] + V[16] * b, c2 = V[15];
  for (let x = 0, i = y * w; x < w; x++, i++) { const a = x / w * 2 - 1, r = A / depth[i] + B + c0 + a * (c1 + c2 * a); z0[i] = r > far ? 1 / r : 0; }
}
/** how surely a pixel shows a thing and not the table, 0..255: 14 to 26 mm over it */
function thingRow(thing, z0, V, y, w) {
  const cy = V[3], q = V[7], mx = V[4] / V[8], ry = V[5] * -(y + .5 - V[11]) / V[9] - V[6], px = V[10];
  for (let x = 0, i = y * w; x < w; x++, i++) { const v = ((cy + (mx * (x + .5 - px) + ry) * z0[i]) * q - .014) / .012; thing[i] = 255 * (v < 0 ? 0 : v > 1 ? 1 : v); }
}
/** slow corrections found from the other views: one for the table, one for what stands on it */
function moveRow(field, thing, z0, y, w, h) { for (let x = 0, i = y * w; x < w; x++, i++) if (z0[i]) { const t = thing[i] / 255, g = sampleField(field, x / w, y / h); z0[i] *= Math.exp(g[0] * (1 - t) + g[1] * t); } }
/** drop what lies on a cut: more than ~83 degrees off the view ray is an edge between near and far, not a surface */
function edgeRow(z, z0, conf, cs, fx, fy, y, w, h) {
  const inner = y > 0 && y < h - 1;
  for (let x = 0, i = y * w; x < w; x++, i++) {
    const d = z0[i]; let ok = d > 0 && conf[i] >= cs;
    if (ok && inner && x > 0 && x < w - 1) { const gx = (z0[i + 1] - z0[i - 1]) * .5 * fx / d, gy = (z0[i + w] - z0[i - w]) * .5 * fy / d; ok = gx * gx + gy * gy < 64; }
    z[i] = ok ? d : 0;
  }
}
/** one view's word on one row of columns (E, Wt hold this row only): is the height l of cell i inside something (-) or in free air (+)? V: the view's pose (12), lens (4), limits */
function carveRow(E, Wt, seen, z, Y, V, ny, nx, j, wz, w, h) {
  const pz = wz - V[11], a0 = V[2] * pz, b0 = V[5] * pz, c0 = V[8] * pz, cell = V[20], ox = V[21] - V[9];
  for (let i = 0; i < nx; i++) { const px = ox + i * cell; if (carveColumn(E, Wt, z, Y, V, ny, i * ny, V[0] * px + a0, V[3] * px + b0, V[6] * px + c0, w, h) && seen[j * nx + i] < 255) seen[j * nx + i]++; }
}
function carveColumn(E, Wt, z, Y, V, ny, c, x0, y0, z0, w, h) {   // camera coordinates of the column are linear in the height
  const m1 = V[1], m4 = V[4], m7 = V[7], cy = V[10], fx = V[12], fy = V[13], px = V[14], py = V[15], near = V[16], bk = V[17], k = V[18], W0 = V[19]; let any = 0;
  for (let l = 0; l < ny; l++) {
    const y = Y[l] - cy, cz = -(z0 + m7 * y); if (!(cz >= near)) continue;
    const u = fx * (x0 + m1 * y) / cz + px, v = py - fy * (y0 + m4 * y) / cz; if (!(u > -1 && v > -1 && u < w && v < h)) continue;
    const d = z[(v | 0) * w + (u | 0)]; if (!(d > 0)) continue;
    const r = cz / k, T = r > 1 ? bk * r : bk, s = d - cz; if (s < -T) continue;     // hidden behind something: says nothing
    const e = r > .35 ? r : .35, ww = W0 / (e * e); any = 1; Wt[c + l] += ww; E[c + l] += s > T ? ww : ww * s / T;
  }
  return any;
}

/** one column -> its height (NaN: not known) and how sure that is: where "inside" below and "free" above fit best, then the exact crossing around it */
const GOT = [NaN, 0];
function settleColumn(E, Wt, Y, o, ny) {
  GOT[0] = NaN; GOT[1] = 0; let above = 0, W = 0; for (let l = 0; l < ny; l++) { above += E[o + l]; W += Wt[o + l]; }
  if (W < 1e-3) return;
  // s(l) = sum over levels >= l of E  -  sum below: the surface sits under level l
  let best = -Infinity, L = 0, s = above; for (let l = 0; l <= ny; l++) { if (s >= best - 1e-6) { best = Math.max(best, s); L = l; } if (l < ny) s -= 2 * E[o + l]; }
  let y;                                                     // nothing known right under the free part = a shadow, not a surface
  if (L === 0) y = Y[0]; else if (Wt[o + L - 1] === 0) y = NaN; else if (L === ny) y = Y[ny - 1];
  else {
    const a = Wt[o + L - 1] ? E[o + L - 1] / Wt[o + L - 1] : -.5, b = Wt[o + L] ? E[o + L] / Wt[o + L] : .5;
    y = a < 0 && b > 0 ? Y[L - 1] + (Y[L] - Y[L - 1]) * (-a / (b - a)) : (Y[L - 1] + Y[L]) / 2;
  }
  GOT[0] = y; GOT[1] = Math.min(1, W / (ny * .25) * .5) * Math.max(0, Math.min(1, best / W * 1.5));
}
function settleRow(E, Wt, Y, height, conf, j, nx, ny) { for (let i = 0, c = j * nx; i < nx; i++, c++) { settleColumn(E, Wt, Y, i * ny, ny); height[c] = GOT[0]; conf[c] = GOT[1]; } }

export class TableScan {
  /**
   * plane { point, normal } in world units; center: the middle of the play area (a world point, dropped on the plane); halfSize [x, z] or a number; cell: grid step.
   * unitsPerMetre: world units in a metre (1 = the world is in metres). facing: a world direction that will be -z when the table shows no edges (camera forward).
   */
  constructor({ plane, center = null, halfSize = .5, cell = .006, unitsPerMetre = 1, facing = null, model = null }) {
    this.upm = unitsPerMetre; this.cell = cell; this.half = Array.isArray(halfSize) ? halfSize : [halfSize, halfSize]; this.model = model; this.facing = facing;
    this.plane = { point: [...plane.point], normal: v3.norm(plane.normal) }; this.center = center ? [...center] : [...plane.point];
    this.frames = []; this.pending = []; this.busy = Promise.resolve(); this.ms = { prep: [], fit: 0, build: 0 };
  }
  get count() { return this.frames.length; }

  frameOf(x) {                                               // surface frame -> world, from a direction along x
    const n = this.plane.normal, c = v3.mad(this.center, n, -v3.dot(v3.sub(this.center, this.plane.point), n));
    x = v3.norm(v3.mad(x, n, -v3.dot(x, n))); const z = v3.cross(x, n);
    return [...x, 0, ...n, 0, ...z, 0, ...c, 1];
  }
  static inverse(m) {
    const t = [m[12], m[13], m[14]], r = [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0];
    return [...r, -v3.dot([m[0], m[1], m[2]], t), -v3.dot([m[4], m[5], m[6]], t), -v3.dot([m[8], m[9], m[10]], t), 1];
  }

  /**
   * One keyframe. rgba: Uint8 pixels, first row = top; or source: ImageBitmap / canvas / video. K = [fx, fy, cx, cy] in its pixels (y down), pose camera->world.
   * The depth model runs whenever four frames wait; the promise resolves when this frame's work is done.
   */
  addFrame({ rgba = null, source = null, bitmap = null, width, height, pose, K, time = 0 }) {
    const a = now(); source = source || bitmap || (rgba && !ArrayBuffer.isView(rgba) ? rgba : null);
    if (!this.facing) this.facing = [-pose[8], -pose[9], -pose[10]];
    const kind = height >= width ? 'p' : 'l', [w, h] = this.model ? this.model.shape[kind] : (kind === 'p' ? [336, 448] : [448, 336]);
    // the crop of the model's shape that keeps the table's middle in the picture: as large as the picture allows
    const s = Math.min(width / w, height / h), cw = w * s, ch = h * s, inv = TableScan.inverse(pose), c = this.center;
    const q = [0, 1, 2].map((r) => inv[r] * c[0] + inv[4 + r] * c[1] + inv[8 + r] * c[2] + inv[12 + r]);
    let x0 = (width - cw) / 2, y0 = (height - ch) / 2;
    if (q[2] < 0) { const u = K[2] - K[0] * q[0] / q[2], v = K[3] + K[1] * q[1] / q[2]; x0 = Math.max(0, Math.min(width - cw, u - cw / 2)); y0 = Math.max(0, Math.min(height - ch, v - ch / 2)); }
    const cv = this.canvas ||= typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    if (!source) { source = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height) : Object.assign(document.createElement('canvas'), { width, height }); source.getContext('2d').putImageData(new ImageData(rgba instanceof Uint8ClampedArray ? rgba : new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength), width, height), 0, 0); }
    g.drawImage(source, x0, y0, cw, ch, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data, k = this.upm;
    const f = { kind, w, h, px, pose: [...pose], K: [K[0] / s, K[1] / s, (K[2] - x0) / s, (K[3] - y0) / s], time, depth: null, conf: null, k };
    this.frames.push(f); this.pending.push(f); this.ms.prep.push(now() - a);
    if (this.model && this.pending.length >= this.model.views && !this.hold) { const four = this.pending.splice(0, this.model.views); this.busy = this.busy.then(() => this.depths(four)); return this.busy; }
    return Promise.resolve();
  }
  /** run the model on four frames (fewer: the last ones are repeated) */
  async depths(list) {
    const four = [...list]; while (four.length < 4) four.push(list[list.length - 1]);
    const { w, h, kind } = four[0], n = w * h, x = new Float32Array(4 * 3 * n);
    for (let i = 0; i < 4; i++) for (let c = 0; c < 3; c++) { const o = (i * 3 + c) * n, p = four[i].px; for (let j = 0; j < n; j++) x[o + j] = (p[j * 4 + c] / 255 - MEAN[c]) / STD[c]; }
    const r = await this.model.run(kind, x);
    for (let i = 0; i < 4; i++) if (!four[i].depth) { four[i].depth = r.depth.slice(i * n, i * n + n); four[i].conf = r.conf.slice(i * n, i * n + n); four[i].group = this.groups = (this.groups || 0) + (i ? 0 : 1); }
  }
  /** wait for the model; frames still waiting are run too */
  async finish(onProgress = () => {}) {
    await this.busy;
    const W = this.model.views;
    if (this.hold) {                                         // all frames are here: mix early and late ones, so every four see the table from far apart
      const f = this.pending, k = Math.ceil(f.length / W); this.pending = [];
      for (let a = 0; a < k; a++) { await this.depths(f.filter((_, i) => i % k === a)); onProgress((a + 1) / k); }
    } else while (this.pending.length) await this.depths(this.pending.splice(0, W));
    return this.build(onProgress);
  }

  // ------------------------------------------------------------------------------------------- views on the plane

  /**
   * Scale and shift of a view's inverse depth so that the table lies on its plane. The views that went through the network with it share its scale roughly: they
   * help weakly, which matters when this view sees the table in a narrow band only. Robust: the table is the lowest thing with much support.
   */
  fit(f0, mates, extra = null) {
    const k = this.upm, H = this.half, q = [], rho = [], cs = [], wt = [], list = [f0, ...mates.filter((f) => f !== f0)];
    list.forEach((f, fi) => {
      const { w, h, depth, K } = f, m = f.v.m, cy = m[10]; if (!fi) { f.n = 0; f.on = 0; } if (cy <= 0) return;
      for (let y = 3; y < h - 3; y += 7) for (let x = 3; x < w - 3; x += 7) {
        const dx = (x + .5 - K[2]) / K[0], dy = -(y + .5 - K[3]) / K[1], ry = m[1] * dx + m[4] * dy - m[7]; if (ry > -.12) continue;      // seen too flat
        const t = -cy / ry, X = m[9] + (m[0] * dx + m[3] * dy - m[6]) * t, Z = m[11] + (m[2] * dx + m[5] * dy - m[8]) * t;
        if (Math.abs(X) > H[0] || Math.abs(Z) > H[1] || (extra && !extra(X, Z))) continue;
        q.push(1 / depth[y * w + x]); rho.push(1 / t); cs.push(cy / k); wt.push(fi ? .06 : 1); if (!fi) f.n++;
      }
    });
    const n = q.length, sc = this.scaleOf(f0); if (f0.n < 60) return false;
    // error of a pixel as a height over the table: (1/z - rho) / (1/z) * cy. Just under the table costs most (nothing can be there); far under it is the floor past the edge
    const err = (a, b, i) => (1 - rho[i] / Math.max(1e-6, a * q[i] + b)) * cs[i];
    let best = Infinity, A = 1, B = 0;
    const cost = (a, b) => { let s = 0; for (let i = 0; i < n; i++) { const e = err(a, b, i); s += wt[i] * (e > 0 ? Math.min(e, .010 * sc) : e > -.05 * sc ? Math.min(-e * 1.3, .014 * sc) : .010 * sc); if (s > best) return Infinity; } return s; };
    if (f0.fit) { const [a, b] = f0.fit; best = cost(a, b); A = a; B = b; }
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const qs = Float64Array.from(q).sort(), span = qs[(n * .9) | 0] - qs[(n * .1) | 0], mid = median(rho.map((r, i) => r / q[i]));
    for (let it = 0; it < (f0.fit ? 60 : 400); it++) {
      const i = (rnd() * n) | 0, j = (rnd() * n) | 0; if (Math.abs(q[i] - q[j]) < span * .3) continue;
      const a = (rho[i] - rho[j]) / (q[i] - q[j]), b = rho[i] - a * q[i]; if (a < mid * .55 || a > mid * 1.7) continue;           // the network's own zero is nearly right
      const c = cost(a, b); if (c < best) { best = c; A = a; B = b; }
    }
    for (let it = 0; it < 6; it++) {                          // polish on the pixels that lie on the table
      let sw = 0, sq = 0, sr = 0, sqq = 0, sqr = 0;
      for (let i = 0; i < n; i++) { const e = err(A, B, i), W = wt[i] / (1 + (e / (.005 * sc)) ** 2) ** 2 / (rho[i] * rho[i]); sw += W; sq += W * q[i]; sr += W * rho[i]; sqq += W * q[i] * q[i]; sqr += W * q[i] * rho[i]; }
      const d = sw * sqq - sq * sq; if (Math.abs(d) < 1e-12) break; const a = (sw * sqr - sq * sr) / d; if (!(a > 0)) break; A = a; B = (sr - a * sq) / sw;
    }
    for (let i = 0; i < n; i++) if (wt[i] === 1 && Math.abs(err(A, B, i)) < .008 * sc) f0.on++;
    f0.fit = [A, B]; f0.on /= Math.max(1, f0.n); return true;
  }
  /** how far the camera is, against a table in front of a seated player: the network's error grows with it */
  scaleOf(f) { return Math.max(1, Math.min(2.5, f.v.m[10] / (.55 * this.upm))); }
  /** first correction of a view alone: the slow bending of its inverse depth, a quadratic over the picture read off the table; it holds for what stands there too */
  bend(f, isTable) {
    const { w, h, depth } = f, k = this.upm, m = f.v.m, K = f.K, cy = m[10], [A, B] = f.fit, sc = this.scaleOf(f), N = 6, P = [];
    for (let y = 3; y < h; y += 5) for (let x = 3; x < w; x += 5) {
      const dx = (x + .5 - K[2]) / K[0], dy = -(y + .5 - K[3]) / K[1], ry = m[1] * dx + m[4] * dy - m[7]; if (ry > -.12) continue;
      const t = -cy / ry; if (!isTable(m[9] + (m[0] * dx + m[3] * dy - m[6]) * t, m[11] + (m[2] * dx + m[5] * dy - m[8]) * t)) continue;
      const r = A / depth[y * w + x] + B; if (Math.abs(1 - 1 / (t * r)) * cy / k > .03 * sc) continue; P.push(x / w * 2 - 1, y / h * 2 - 1, 1 / t - r, t * cy / k);
    }
    const n = P.length / 4; if (n < 150) { f.poly = null; return; } let c = [0, 0, 0, 0, 0, 0];
    for (let it = 0; it < 5; it++) {
      const M = new Float64Array(N * N), V = new Float64Array(N); let sum = 0;
      for (let i = 0; i < P.length; i += 4) {
        const a = P[i], b = P[i + 1], g = [1, a, b, a * a, a * b, b * b], res = P[i + 2] - (c[0] + c[1] * a + c[2] * b + c[3] * a * a + c[4] * a * b + c[5] * b * b), W = P[i + 3] ** 2 / (1 + (res * P[i + 3] / (.005 * sc)) ** 2); sum += W;
        for (let p = 0; p < N; p++) { V[p] += W * g[p] * P[i + 2]; for (let q = 0; q < N; q++) M[p * N + q] += W * g[p] * g[q]; }
      }
      for (let p = 0; p < N; p++) M[p * N + p] += sum * (p < 3 ? .002 : .01); c = solve(M, V, N) || c;
    }
    f.poly = c;
  }
  /** metric depth map of a view; 0 where the pixel sits on an edge between near and far (it belongs to neither) */
  metric(f) {
    const { w, h, depth, conf } = f, [A, B] = f.fit, k = this.upm, m = f.v.m, K = f.K, cy = m[10], z = f.z ||= new Float32Array(w * h), z0 = f.z0 ||= new Float32Array(w * h), c = f.field, p = f.poly, sc = this.scaleOf(f); f.thing ||= new Uint8Array(w * h);
    const V = Float64Array.of(A, B, .02 / k, cy, m[1], m[4], m[7], 1 / (k * sc), ...K, ...(p || [0, 0, 0, 0, 0, 0]));
    for (let y = 0; y < h; y++) { depthRow(depth, z0, V, y, w, h); if (c) moveRow(c, f.thing, z0, y, w, h); else thingRow(f.thing, z0, V, y, w); }
    const cs = f.confCut ??= .5 * median(conf.filter((_, i) => i % 37 === 0));
    for (let y = 0; y < h; y++) edgeRow(z, z0, conf, cs, K[0], K[1], y, w, h);
  }
  /** what the others say about this view: the grid as seen from here, against its own depth -> its two slow correction fields */
  align(f, g) {
    const { w, h, z } = f, k = this.upm, m = f.v.m, K = f.K, cy = m[10], F = f.field ||= newField(), N = F.nx * F.nz, sw = [new Float64Array(N), new Float64Array(N)], sr = [new Float64Array(N), new Float64Array(N)];
    const top = .42 * k, step = g.cell * .8, G = g.height, nx = g.nx, sc = this.scaleOf(f), flat = .006 * k * sc; f.moved = 0; let cnt = 0;
    const at = (X, Z) => {                                   // height between the cells; under 6 mm it is the table itself
      const u = (X - g.ox) / g.cell, v = (Z - g.oz) / g.cell, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= nx - 1 || j >= g.nz - 1) return NaN;
      const a = u - i, b = v - j, c = j * nx + i, q = (G[c] * (1 - a) + G[c + 1] * a) * (1 - b) + (G[c + nx] * (1 - a) + G[c + nx + 1] * a) * b; return Math.abs(q) < flat ? 0 : q;
    };
    for (let y = 2; y < h; y += 5) for (let x = 2; x < w; x += 5) {
      const d = z[y * w + x]; if (!d) continue;
      const dx = (x + .5 - K[2]) / K[0], dy = -(y + .5 - K[3]) / K[1], X = m[0] * dx + m[3] * dy - m[6], Y = m[1] * dx + m[4] * dy - m[7], Z = m[2] * dx + m[5] * dy - m[8]; if (Y > -.02) continue;
      const dt = step / (Math.hypot(X, Z) + 1e-9), t1 = cy / -Y; let t = Math.max(.05 * k, (cy - top) / -Y), hit = 0, kind = 0, was = NaN;
      for (; t < t1 + 3 * dt; t += dt) {                     // walk the ray down; the crossing lies between two steps
        const q = at(m[9] + X * t, m[11] + Z * t), over = cy + Y * t - q;
        if (over <= 0) { if (was > 0) { hit = t - dt * (-over / (was - over)); kind = q > .016 * k * sc ? 1 : q === 0 ? 0 : -1; } break; }
        was = over;                                          // NaN when the grid does not know: a surface right behind the unknown is not used
      }
      if (!hit || kind < 0) continue;                        // 6-16 mm: a thin thing or a bent table? it says nothing
      if (f.thing[y * w + x] > 127 !== !!kind) continue;
      const e = Math.log(hit / d); if (Math.abs(e) > .14) continue;
      const W = 1 / (1 + (e / (kind ? .05 : .02)) ** 2); splatField(F, x / w, y / h, W, W * e, sw[kind], sr[kind]); if (kind) { f.moved += Math.abs(e) * d / k; cnt++; }
    }
    for (const c of [0, 1]) solveField(F, F.v[c], sw[c], sr[c], c ? 6 : 10, c ? 12 : 1);
    f.moved = cnt ? f.moved / cnt : 0;
  }

  // -------------------------------------------------------------------------------------------------- the grid

  levels() { const k = this.upm, y = []; for (let v = -.03; v < .0399; v += .0035) y.push(v * k); for (let v = .045; v < .41; v += .009) y.push(v * k); return Float32Array.from(y); }
  /** evidence volume -> height per column. cell/half may be coarser than the final ones */
  carve(frames, cell, half, band = .012) {
    const k = this.upm, nx = Math.max(8, Math.round(2 * half[0] / cell)), nz = Math.max(8, Math.round(2 * half[1] / cell)), Y = this.levels(), ny = Y.length;
    const E = new Float32Array(nx * ny), Wt = new Float32Array(nx * ny), ox = -half[0] + cell / 2, oz = -half[1] + cell / 2, seen = new Uint8Array(nx * nz), height = new Float32Array(nx * nz), conf = new Float32Array(nx * nz);
    const views = frames.map((f) => { const m = f.v.m, V = new Float64Array(24); V.set(m); V.set(f.K, 12); V[16] = .05 * k; V[17] = band * k; V[18] = k; V[19] = Math.min(3, .8 * k / Math.max(.3 * k, m[10])) * (f.trust ?? 1); V[20] = cell; V[21] = ox; return V; });
    for (let j = 0; j < nz; j++) { E.fill(0); Wt.fill(0); frames.forEach((f, a) => carveRow(E, Wt, seen, f.z, Y, views[a], ny, nx, j, oz + j * cell, f.w, f.h)); settleRow(E, Wt, Y, height, conf, j, nx, ny); }      // a row at a time: the memory of the whole volume is not needed
    return { height, conf, seen, nx, nz, cell, ox, oz };
  }

  /** Surface from the frames that have a depth */
  build(onProgress = () => {}) {
    const a = now(), k = this.upm, F = this.frames.filter((f) => f.depth); if (!F.length) throw new Error('scan: no frames');
    const forward = this.facing, n = this.plane.normal; let x = v3.cross(forward, n); if (Math.hypot(...x) < .05) x = v3.cross(F[0].pose.slice(4, 7), n);
    let S = this.frameOf(x), good; const place = () => { const inv = TableScan.inverse(S); for (const f of F) f.v = viewOf(f.pose, f.K, inv); };
    place();
    const mates = (f) => F.filter((o) => o.group === f.group);
    good = F.filter((f) => this.fit(f, mates(f)) && f.on > .08); if (!good.length) throw new Error('scan: the table is not in the pictures');
    const coarse = Math.max(this.cell, .008 * k), big = this.half.map((v) => v * 1.15); let g;
    const BAND = [.045, .035, .025, .018];
    for (let it = 0; it < BAND.length; it++) {               // from wide to narrow: the views agree on a shape, then each is moved onto it
      onProgress(1); for (const f of good) this.metric(f);
      g = this.carve(good, coarse, big, BAND[it]); const flat = g.height;
      const at = (X, Z) => { const i = Math.round((X - g.ox) / g.cell), j = Math.round((Z - g.oz) / g.cell); return i < 0 || j < 0 || i >= g.nx || j >= g.nz ? NaN : flat[j * g.nx + i]; };
      const far = this.scaleOf(good[0]), isTable = (X, Z) => Math.abs(at(X, Z)) < .010 * k * far;
      for (const f of good) if (it === 0) { this.fit(f, mates(f), isTable); this.bend(f, isTable); } else if (!this.alone) this.align(f, g);
    }
    const e = this.edges(g); if (e) { x = [0, 1, 2].map((r) => S[r] * e[0] + S[8 + r] * e[1]); S = this.frameOf(x); place(); }
    for (const f of good) this.metric(f);
    g = this.carve(good, this.cell, this.half); const s = this.clean(g);
    s.toWorld = S; s.unitsPerMetre = k; s.stats = { frames: F.length, used: good.length, onTable: good.map((f) => +f.on.toFixed(2)), movedMm: good.map((f) => +(f.moved * 1000).toFixed(1)), edges: !!e, buildMs: Math.round(now() - a), modelMs: this.model ? [...this.model.ms] : [], backend: this.model?.backend, ...s.stats };
    return s;
  }

  /** direction of the table's straight edges in the grid ([cos, sin] of x), when they can be told */
  edges(g) {
    const { nx, nz, height, seen } = g, k = this.upm, bins = new Float32Array(180); let tot = 0;
    const st = (i, j) => { const c = j * nx + i; return !seen[c] || Number.isNaN(height[c]) ? 0 : height[c] < -.014 * k ? 1 : Math.abs(height[c]) < .01 * k ? 2 : 0; };
    const B = [];
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) if (st(i, j) === 2 && (st(i + 1, j) === 1 || st(i - 1, j) === 1 || st(i, j + 1) === 1 || st(i, j - 1) === 1)) B.push([i, j]);
    if (B.length < 25) return null;
    // Hough over the border cells: the direction (mod 90 degrees) with the longest straight runs
    for (let d = 0; d < 180; d++) {
      const t = d * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), acc = new Map(); for (const [i, j] of B) { const r = Math.round((-i * s + j * c) / 1.5); acc.set(r, (acc.get(r) || 0) + 1); }
      let top = 0; for (const v of acc.values()) top = Math.max(top, v); bins[d] = top; tot += top;
    }
    let best = 0, bv = 0; for (let d = 0; d < 180; d++) { const v = bins[(d + 179) % 180] * .5 + bins[d] + bins[(d + 1) % 180] * .5; if (v > bv) { bv = v; best = d; } }
    if (bins[best] * g.cell < .12 * k || bins[best] < tot / 180 * 1.6) return null;
    let d = best; while (d > 45) d -= 90;                    // the edge nearest to the player's own left-right
    return [Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)];
  }

  /** heights -> what the game needs: 0 on the table, steep sides, no specks, mask */
  clean(g) {
    const { nx, nz, cell } = g, k = this.upm, N = nx * nz, H = g.height, mask = new Uint8Array(N), conf = g.conf; let h = new Float32Array(N);
    // the table's own level around each cell (what is left of the bending): mean of near-zero cells in a wide window
    const lvl = blurMasked(H, (v) => Math.abs(v) < .007 * k, nx, nz, Math.round(.06 * k / cell));
    for (let c = 0; c < N; c++) { const v = H[c]; if (Number.isNaN(v)) continue; if (v < -.013 * k) continue; mask[c] = 1; h[c] = Math.max(0, v - lvl[c]); }
    h = median3(h, mask, nx, nz);
    // ramps between a tall thing and the table belong to one of them
    const r = Math.max(1, Math.round(.008 * k / cell));
    for (let it = 0; it < 2; it++) {
      const o = Float32Array.from(h);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const c = j * nx + i; if (!mask[c]) continue; let lo = Infinity, hi = 0;
        for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz || !mask[v * nx + u]) continue; const q = h[v * nx + u]; if (q < lo) lo = q; if (q > hi) hi = q; }
        if (lo < .006 * k && hi > .025 * k) o[c] = hi - h[c] < h[c] - lo ? hi : lo;   // the rim of a tall thing; a leaning screen keeps its slope
      }
      h = o;
    }
    // things: joined cells over 5 mm; thin ones, specks and faint ones are table
    let things = 0; const lab = new Int32Array(N), st = [];
    for (let s = 0; s < N; s++) {
      if (!(h[s] > .005 * k) || lab[s]) continue; const cells = []; st.push(s); lab[s] = 1; let top = 0;
      while (st.length) { const c = st.pop(); cells.push(c); if (h[c] > top) top = h[c]; const i = c % nx, j = (c / nx) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz) continue; const q = v * nx + u; if (!lab[q] && h[q] > .005 * k) { lab[q] = 1; st.push(q); } } }
      const hs = Float32Array.from(cells, (c) => h[c]).sort(), mid = hs[hs.length >> 1], peak = hs[(hs.length * .9) | 0], area = cells.length * cell * cell / (k * k);
      if (area < 2.0e-4 || (peak < .008 * k && area > 0) || (mid < .006 * k && peak < .010 * k)) for (const c of cells) h[c] = 0; else things++;
    }
    for (let c = 0; c < N; c++) if (h[c] <= .005 * k) h[c] = 0;
    // small holes inside the table are table; what is not joined to the middle is something else
    close(mask, h, nx, nz, Math.max(2, Math.round(.02 * k / cell))); keepBiggest(mask, nx, nz); for (let c = 0; c < N; c++) if (!mask[c]) { h[c] = 0; conf[c] = 0; }
    return { cell, nx, nz, origin: [g.ox, g.oz], height: h, mask, confidence: conf, stats: { things } };
  }
}

// slow fields over a picture: 7 x 9 points, two layers (table, things), as log depth ratios
const newField = () => ({ nx: 7, nz: 9, v: [new Float64Array(63), new Float64Array(63)] });
const FG = [0, 0];
function sampleField(F, u, v) {
  const x = Math.min(F.nx - 1.001, u * (F.nx - 1)), y = Math.min(F.nz - 1.001, v * (F.nz - 1)), i = x | 0, j = y | 0, a = x - i, b = y - j, q = j * F.nx + i;
  const w0 = (1 - a) * (1 - b), w1 = a * (1 - b), w2 = (1 - a) * b, w3 = a * b; for (let c = 0; c < 2; c++) { const V = F.v[c]; FG[c] = V[q] * w0 + V[q + 1] * w1 + V[q + F.nx] * w2 + V[q + F.nx + 1] * w3; } return FG;
}
function splatField(F, u, v, w, wr, sw, sr) {
  const x = Math.min(F.nx - 1.001, u * (F.nx - 1)), y = Math.min(F.nz - 1.001, v * (F.nz - 1)), i = x | 0, j = y | 0, a = x - i, b = y - j, q = j * F.nx + i;
  const p = [[q, (1 - a) * (1 - b)], [q + 1, a * (1 - b)], [q + F.nx, (1 - a) * b], [q + F.nx + 1, a * b]]; for (const [n, t] of p) { sw[n] += w * t; sr[n] += wr * t; }
}
/** V + the wanted change, held together with its neighbours (smooth) and to zero (keep) */
function solveField(F, V, sw, sr, smooth, keep) {
  const { nx, nz } = F, o = Float64Array.from(V);
  for (let it = 0; it < 60; it++) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const c = j * nx + i; let n = sr[c] + sw[c] * V[c], d = sw[c] + keep; for (const q of [i ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, j ? c - nx : -1, j < nz - 1 ? c + nx : -1]) if (q >= 0) { n += smooth * o[q]; d += smooth; } o[c] = n / d; }
  V.set(o);
}
function solve(M, V, n) {
  const a = Array.from({ length: n }, (_, i) => [...M.slice(i * n, i * n + n), V[i]]);
  for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(a[j][i]) > Math.abs(a[p][i])) p = j; [a[i], a[p]] = [a[p], a[i]]; if (Math.abs(a[i][i]) < 1e-14) return null; for (let j = 0; j < n; j++) if (j !== i) { const f = a[j][i] / a[i][i]; for (let c = i; c <= n; c++) a[j][c] -= f * a[i][c]; } }
  return a.map((r, i) => r[n] / r[i]);
}
function blurMasked(H, ok, nx, nz, r) {
  const W = nx + 1, A = new Float64Array(W * (nz + 1)), C = new Float64Array(W * (nz + 1)), o = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) { let s = 0, c = 0; for (let i = 0; i < nx; i++) { const v = H[j * nx + i]; if (ok(v)) { s += v; c++; } A[(j + 1) * W + i + 1] = A[j * W + i + 1] + s; C[(j + 1) * W + i + 1] = C[j * W + i + 1] + c; } }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x0 = Math.max(0, i - r), x1 = Math.min(nx, i + r + 1), y0 = Math.max(0, j - r), y1 = Math.min(nz, j + r + 1), f = (T) => T[y1 * W + x1] - T[y0 * W + x1] - T[y1 * W + x0] + T[y0 * W + x0], c = f(C); o[j * nx + i] = c > 12 ? f(A) / c : 0; }
  return o;
}
function median3(h, mask, nx, nz) {
  const o = Float32Array.from(h), b = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const c = j * nx + i; if (!mask[c]) continue; b.length = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const u = i + p, v = j + q; if (u >= 0 && v >= 0 && u < nx && v < nz && mask[v * nx + u]) b.push(h[v * nx + u]); } b.sort((x, y) => x - y); o[c] = b[b.length >> 1]; }
  return o;
}
function close(mask, h, nx, nz, r) {
  const run = (src, val) => { const o = Uint8Array.from(src); for (let p = 0; p < r; p++) { const s = Uint8Array.from(o); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const c = j * nx + i; if (s[c] === val) continue; if ((i && s[c - 1] === val) || (i < nx - 1 && s[c + 1] === val) || (j && s[c - nx] === val) || (j < nz - 1 && s[c + nx] === val)) o[c] = val; } } return o; };
  const o = run(run(mask, 1), 0); for (let c = 0; c < mask.length; c++) if (o[c] && !mask[c]) { mask[c] = 1; h[c] = 0; }
}
function keepBiggest(mask, nx, nz) {
  const lab = new Int32Array(mask.length), st = []; let best = 0, bn = 0, n = 0;
  for (let s = 0; s < mask.length; s++) { if (!mask[s] || lab[s]) continue; n++; let c = 0; st.push(s); lab[s] = n; while (st.length) { const p = st.pop(); c++; const i = p % nx, j = (p / nx) | 0; if (i && mask[p - 1] && !lab[p - 1]) { lab[p - 1] = n; st.push(p - 1); } if (i < nx - 1 && mask[p + 1] && !lab[p + 1]) { lab[p + 1] = n; st.push(p + 1); } if (j && mask[p - nx] && !lab[p - nx]) { lab[p - nx] = n; st.push(p - nx); } if (j < nz - 1 && mask[p + nx] && !lab[p + nx]) { lab[p + nx] = n; st.push(p + nx); } } if (c > bn) { bn = c; best = n; } }
  for (let s = 0; s < mask.length; s++) if (lab[s] !== best) mask[s] = 0;
}
