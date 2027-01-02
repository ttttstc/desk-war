// The battlefield: the reconstructed table as a height grid in GAME UNITS (1 unit = the length of a main battle tank).
// Everything that needs the ground asks here: driving, shells, debris, line of sight, routes, cover.

import * as SM from './same.js';
const SQ2 = Math.SQRT2;

// how dear a step is on each kind of ground, and how fast a vehicle or a man gets along there
const WAY = [1.16, 1, 1.32, 1.9];
export const PACE = [1, 1.18, .8, .5];

// Playable scale in metres per tank length. The room, shadows and collision
// mesh stay registered while the table gains room for two flanks.
export const deskTank = new Map([
  ['office', .056], ['dorm', .060], ['cook', .056], ['repair', .055], ['parcels', .0576]
]);

// The six original meshes include ramps and elevated platforms. Their
// narrow passes set a physical upper bound on the vehicle length. Use whole
// millimetres to keep the collision grid stable as army sizes change.
export const originalDesk = new Map([
  ['table',.046],['store',.042],['kitchen',.052],
  ['shelves',.040],['kids',.060],['workshop',.057]
]);
export function tableScale(id,base,ratio,fit=1){
  if(!originalDesk.has(id))return (deskTank.get(id)??base)*ratio*fit;
  return Math.round(Math.max(.016,originalDesk.get(id)*ratio*fit)*1000)/1000;
}

export class Field {
  // surface: { cell, nx, nz, origin:[x,z], height: Float32Array, mask: Uint8Array } in metres-like units; tank: tank length in the same units
  constructor(surface, tank) {
    this.surface = surface;
    this.tank = tank;
    const k = 1 / tank;
    const cell = surface.domain === 'air' ? 1.15 : surface.domain ? .36 : .2;   // empty airspace needs no finer ground grid
    const x0 = (surface.origin[0] - surface.cell / 2) * k, z0 = (surface.origin[1] - surface.cell / 2) * k;
    const w = surface.nx * surface.cell * k, d = surface.nz * surface.cell * k;
    this.cell = cell; this.x0 = x0; this.z0 = z0;
    this.nx = Math.max(4, Math.ceil(w / cell)); this.nz = Math.max(4, Math.ceil(d / cell));
    const n = this.nx * this.nz;
    this.h = new Float32Array(n);                       // true height
    this.on = new Uint8Array(n);                        // 1 = table (or a thing on it)
    const s = surface;
    // what the ground is made of on a terrain map: 0 open, 1 road, 2 undergrowth, 3 ford
    if (s.terrain) this.terrain = new Uint8Array(n);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const sx = Math.min(s.nx - 1, Math.floor(((i + .5) * cell) * tank / s.cell));
      const sz = Math.min(s.nz - 1, Math.floor(((j + .5) * cell) * tank / s.cell));
      const q = sz * s.nx + sx, p = j * this.nx + i;
      this.h[p] = Math.max(0, s.height[q]) * k;
      this.on[p] = s.mask[q];
      if (s.terrain) this.terrain[p] = s.terrain[q];
    }
    this.dyn = new Uint8Array(n);                       // wrecks that block the way
    // trenches: only men go down into them. For everything else (tracks, shells, sight) the ground runs on over them at the height of their rim
    const T = surface.trench; this.dug = null; this.half = this.deep = 0;
    if (T) {
      this.half = T.half * k; this.deep = T.deep * k; this.cuts = []; this.dug = []; for (const L of T.lines) for (let q = 1; q < L.length; q++) this.cuts.push([L[q - 1][0] * k, L[q - 1][1] * k, L[q][0] * k, L[q][1] * k]);
      this.pit = new Float32Array(n); for (let p = 0; p < n; p++) this.pit[p] = this.toCut(this.cx(p), this.cz(p));
      let left = 0; for (const [ax, az, bx, bz] of this.cuts) { const l = SM.hypot(bx - ax, bz - az); for (; left < l; left += .29) { const x = ax + (bx - ax) * left / l, z = az + (bz - az) * left / l, p = this.idx(x, z); if (p >= 0 && this.on[p]) this.dug.push([x, z]); } left -= l; }
    }
    this.build();
  }

  toCut(x, z) { let b = 99; for (const [ax, az, bx, bz] of this.cuts) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = SM.hypot(x - ax - dx * t, z - az - dz * t); if (d < b) b = d; } return b; }
  /** how far inside a trench: 0 beside it, 1 on its floor */
  inPit(x, z) { if (!this.dug) return 0; const p = this.idx(x, z); if (p < 0 || this.pit[p] > this.half + .3) return 0; return Math.max(0, Math.min(1, (this.half + .02 - this.toCut(x, z)) / .06)); }
  /** where the feet of a man are */
  foot(x, z) { const g = this.ground(x, z); return this.dug ? g - this.deep * this.inPit(x, z) : g; }
  /** what a fallen man comes to lie on */
  floor(x, z) { const g = this.solid(x, z); return this.dug && g > -1e3 ? g - this.deep * this.inPit(x, z) : g; }

  /** the kind of ground at a place; tables without a terrain layer are open everywhere */
  kind(x, z) { if (!this.terrain) return 0; const p = this.idx(x, z); return p < 0 ? 0 : this.terrain[p]; }
  idx(x, z) {
    const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell);
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i;
  }
  cx(p) { return this.x0 + (p % this.nx + .5) * this.cell; }
  cz(p) { return this.z0 + (Math.floor(p / this.nx) + .5) * this.cell; }

  // A scan is immutable. Live footprints form a replaceable layer over its
  // original heights, leaving wrecks, water and the rematch data untouched.
  setCover(rows) {
    if (!this.surface.live || !Array.isArray(rows) || rows.length > 24) return false;
    let area = 0;
    for (const row of rows) {
      if (!Array.isArray(row) || row.length !== 5 || !row.every(Number.isInteger)) return false;
      const [a,b,c,d,h] = row;
      if (a < 0 || b < 0 || c > this.nx || d > this.nz || a >= c || b >= d || h < 35 || h > 180) return false;
      area += (c-a)*(d-b);
    }
    if (area > this.nx * this.nz * .28) return false;
    if (!this.baseHeight) this.baseHeight = this.h.slice();
    this.h.set(this.baseHeight);
    for (const [a,b,c,d,h] of rows) {
      for (let j=b;j<d;j++) for (let i=a;i<c;i++) {
        const p = j*this.nx+i;
        if (this.on[p]) this.h[p] = Math.max(this.h[p],h/100);
      }
    }
    this.liveRows = rows;
    this.build();
    return true;
  }

  coverSurface() {
    const s = this.surface;
    if (!this.liveRows?.length) return s;
    const height = s.height.slice(), k = this.cell*this.tank/s.cell;
    for (const [a,b,c,d,h] of this.liveRows) {
      for (let j=Math.round(b*k);j<Math.min(s.nz,Math.round(d*k));j++)
        for (let i=Math.round(a*k);i<Math.min(s.nx,Math.round(c*k));i++) {
          const p = j*s.nx+i;
          if (s.mask[p]) height[p] = Math.max(height[p],h*this.tank/100);
        }
    }
    return { ...s, height };
  }

  build() {
    this.roams?.clear();
    const { nx, nz, h, on, cell } = this, n = nx * nz;
    // A 13.5 mm lip clears the phone and stationery but keeps boxes off limits.
    const desk = deskTank.has(this.surface.table);
    // On the original multi-level tables measure a step from its neighbour,
    // not the floor: the upper deck of a ramp is still driveable.
    const STEP = desk || originalDesk.has(this.surface.table) ? .0135 / this.tank : .17;
    // drivable surface: ramps over low steps, so tanks climb a notebook or a phone smoothly
    const dh = this.dh = Float32Array.from(h);
    const wall = this.wall = new Uint8Array(n);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const p = j * nx + i;
      if (!on[p]) { wall[p] = 2; continue; }
      let lo = h[p];
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const u = i + a, v = j + b;
        if (u < 0 || v < 0 || u >= nx || v >= nz) continue;
        const q = v * nx + u; if (on[q]) lo = Math.min(lo, h[q]);
      }
      if ((desk ? h[p] : h[p] - lo) > STEP) wall[p] = 1;                // the face of a tall thing
    }
    // tops of tall things: nothing gets up there, so they are blocked as well (flood from the biggest open table)
    this.peak = 0; for (let p = 0; p < n; p++) if (on[p] && h[p] > this.peak) this.peak = h[p];      // over this height nothing stands in the way of a shell
    const comp = this.comp = new Int32Array(n).fill(-1); let best = -1, bestN = 0, c = 0; const st = [];
    for (let s = 0; s < n; s++) {
      if (wall[s] || comp[s] >= 0) continue;
      let cnt = 0; st.push(s); comp[s] = c;
      while (st.length) {
        const p = st.pop(); cnt++;
        const i = p % nx, j = (p / nx) | 0;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz) continue;
          const q = v * nx + u; if (wall[q] || comp[q] >= 0 || Math.abs(h[q] - h[p]) > STEP) continue;
          comp[q] = c; st.push(q);
        }
      }
      if (cnt > bestN) { bestN = cnt; best = c; } c++;
    }
    this.main = best;
    for (let p = 0; p < n; p++) if (!wall[p] && comp[p] !== best) wall[p] = 1;
    for (let k = 0; k < 2; k++) {                       // smooth only the drivable part
      const t = Float32Array.from(dh);
      for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
        const p = j * nx + i; if (wall[p]) continue;
        let s = 0, m = 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = p + b * nx + a; if (!wall[q]) { s += t[q]; m++; } }
        dh[p] = s / m;
      }
    }
    // distance to the nearest wall (chamfer), used for clearance and for hugging cover
    const D = this.dist = new Float32Array(n).fill(1e3);
    for (let p = 0; p < n; p++) if (wall[p]) D[p] = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const p = j * nx + i; let v = D[p];
      v = Math.min(v, (i + .5) * cell, (j + .5) * cell);
      if (i) v = Math.min(v, D[p - 1] + cell);
      if (j) { v = Math.min(v, D[p - nx] + cell); if (i) v = Math.min(v, D[p - nx - 1] + cell * SQ2); if (i < nx - 1) v = Math.min(v, D[p - nx + 1] + cell * SQ2); }
      D[p] = v;
    }
    for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
      const p = j * nx + i; let v = D[p];
      v = Math.min(v, (nx - i - .5) * cell, (nz - j - .5) * cell);
      if (i < nx - 1) v = Math.min(v, D[p + 1] + cell);
      if (j < nz - 1) { v = Math.min(v, D[p + nx] + cell); if (i) v = Math.min(v, D[p + nx - 1] + cell * SQ2); if (i < nx - 1) v = Math.min(v, D[p + nx + 1] + cell * SQ2); }
      D[p] = v;
    }
    // things worth hiding behind: tall walls that are not the table's edge
    this.coverDist = new Float32Array(n).fill(1e3); const Q = [];
    for (let p = 0; p < n; p++) if (wall[p] === 1 && h[p] > .3) { this.coverDist[p] = 0; Q.push(p); }
    for (let k = 0; k < Q.length; k++) {
      const p = Q[k], i = p % nx, j = (p / nx) | 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz) continue;
        const q = v * nx + u; if (this.coverDist[q] > this.coverDist[p] + cell + 1e-4) { this.coverDist[q] = this.coverDist[p] + cell; Q.push(q); }
      }
    }
    // a man is safe in a trench as well
    this.manCover = this.dug ? this.coverDist.map((d, p) => Math.min(d, Math.max(0, this.pit[p] - this.half))) : this.coverDist;
    this.g = new Float32Array(n); this.from = new Int32Array(n); this.stamp = new Int32Array(n); this.tick = 0;
    let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
    for (let p = 0; p < n; p++) if (!wall[p]) { minx = Math.min(minx, this.cx(p)); maxx = Math.max(maxx, this.cx(p)); minz = Math.min(minz, this.cz(p)); maxz = Math.max(maxz, this.cz(p)); }
    this.bounds = { minx, maxx, minz, maxz };
    this.area = bestN * cell * cell;
  }

  // smooth height for driving
  ground(x, z) {
    const { nx, nz, cell, dh, wall } = this;
    const fx = Math.min(nx - 1.001, Math.max(0, (x - this.x0) / cell - .5)), fz = Math.min(nz - 1.001, Math.max(0, (z - this.z0) / cell - .5));
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, p = j * nx + i;
    let s = 0, m = 0;
    const add = (q, w) => { if (wall[q]) return; s += dh[q] * w; m += w; };
    add(p, (1 - u) * (1 - v)); add(p + 1, u * (1 - v)); add(p + nx, (1 - u) * v); add(p + nx + 1, u * v);
    return m > 1e-4 ? s / m : dh[p];
  }
  // raw height for shells and debris; -Infinity past the table's edge
  solid(x, z) { const p = this.idx(x, z); return p < 0 || !this.on[p] ? -Infinity : this.h[p]; }
  /** the wrecks of the last fight are gone */
  sweep() { this.dyn.fill(0); }
  open(x, z, r = .5) { const p = this.idx(x, z); return p >= 0 && !this.wall[p] && !this.dyn[p] && this.dist[p] >= r; }

  // can a point at (ax,ay,az) see (bx,by,bz)
  see(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dz = bz - az, L = SM.hypot(dx, dz), n = Math.ceil(L / (this.cell * .8));
    for (let k = 1; k < n; k++) {
      const t = k / n, y = ay + (by - ay) * t;
      if (this.solid(ax + dx * t, az + dz * t) > y) return false;
    }
    return true;
  }

  // first solid hit of a segment: returns { t, x, y, z, n:[nx,ny,nz] } or null
  hit(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = SM.hypot(dx, dy, dz), n = Math.max(1, Math.ceil(L / (this.cell * .5)));
    let px = ax, pz = az;
    for (let k = 1; k <= n; k++) {
      const t = k / n, x = ax + dx * t, y = ay + dy * t, z = az + dz * t, s = this.solid(x, z);
      if (s >= y) {
        const before = this.solid(px, pz);
        if (s - before > .25 && y < s - .08) {           // a side was hit: the normal points back along the grid axis we crossed
          const cxi = Math.abs(this.idx(x, z) - this.idx(px, z)) > 0;
          const N = cxi ? [-Math.sign(dx) || 1, 0, 0] : [0, 0, -Math.sign(dz) || 1];
          return { t, x: px, y, z: pz, n: N, wall: true };
        }
        return { t, x, y: s, z, n: [0, 1, 0], wall: false };
      }
      px = x; pz = z;
    }
    return null;
  }

  /** the biggest connected piece of ground for something that needs so much room on every side: a wide machine set down in a pocket outside of it never gets out */
  roam(r) {
    const k = Math.round(r * 50), M = this.roams ||= new Map(); if (M.has(k)) return M.get(k); const { nx, nz, wall, dist } = this, n = nx * nz, id = new Int32Array(n), S = [], lim = r * .8; let top = 0, big = 0;
    for (let s = 0, c = 0; s < n; s++) { if (id[s] || wall[s] || dist[s] < lim) continue; let m = 0; c++; id[s] = c; S.push(s); while (S.length) { const p = S.pop(), i = p % nx, j = p / nx | 0; m++; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const u = i + a, v = j + b, q = v * nx + u; if (u < 0 || v < 0 || u >= nx || v >= nz || id[q] || wall[q] || dist[q] < lim) continue; id[q] = c; S.push(q); } } if (m > big) { big = m; top = c; } }
    const at = new Uint8Array(n); if (big) for (let p = 0; p < n; p++) at[p] = id[p] === top ? 1 : 0; M.set(k, at); return at;
  }
  /** can it stand there and drive away from there? */
  berth(x, z, r) { const p = this.idx(x, z); return p >= 0 && !this.dyn[p] && !!this.roam(r)[p]; }
  nearBerth(x, z, r, mine = null) { const M = this.roam(r); let b = null, bd = 1e9; for (let p = 0; p < M.length; p++) if (M[p] && !this.dyn[p] && (!mine || mine(this.cx(p), this.cz(p)))) { const d = (this.cx(p) - x) * (this.cx(p) - x) + (this.cz(p) - z) * (this.cz(p) - z); if (d < bd) { bd = d; b = p; } } return b == null ? null : [this.cx(b), this.cz(b)]; }

  block(x, z, r, on = 1) {
    const c = Math.ceil(r / this.cell);
    const i0 = Math.floor((x - this.x0) / this.cell), j0 = Math.floor((z - this.z0) / this.cell);
    for (let j = j0 - c; j <= j0 + c; j++) for (let i = i0 - c; i <= i0 + c; i++) {
      if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue;
      if (SM.hypot((i - i0) * this.cell, (j - j0) * this.cell) <= r) this.dyn[j * this.nx + i] = on;
    }
  }

  nearestOpen(x, z, r = .55, max = 6) {
    if (this.open(x, z, r)) return [x, z];
    let best = null, bd = 1e9; const c = Math.ceil(max / this.cell);
    const i0 = Math.floor((x - this.x0) / this.cell), j0 = Math.floor((z - this.z0) / this.cell);
    for (let j = j0 - c; j <= j0 + c; j++) for (let i = i0 - c; i <= i0 + c; i++) {
      if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue;
      const p = j * this.nx + i; if (this.wall[p] || this.dyn[p] || this.dist[p] < r) continue;
      const d = (i - i0) * (i - i0) + (j - j0) * (j - j0); if (d < bd) { bd = d; best = p; }
    }
    return best == null ? null : [this.cx(best), this.cz(best)];
  }

  // A* with clearance; crowd(p) adds the price of cells other tanks stand on. Returns a pulled-tight list of [x,z].
  route(ax, az, bx, bz, r = .5, crowd = null) {
    const { nx, nz, wall, dyn, dist, dh, g, from, stamp, cell } = this;
    const s0 = this.idx(ax, az), goal = this.nearestOpen(bx, bz, r); if (s0 < 0 || !goal) return null;
    const e = this.idx(goal[0], goal[1]), T = ++this.tick, ex = e % nx, ez = (e / nx) | 0;
    const heap = [], key = [];
    const push = (p, k) => { let i = heap.length; heap.push(p); key.push(k); while (i) { const q = (i - 1) >> 1; if (key[q] <= k) break; heap[i] = heap[q]; key[i] = key[q]; i = q; } heap[i] = p; key[i] = k; };
    const pop = () => { const top = heap[0], p = heap.pop(), k = key.pop(), n = heap.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && key[c + 1] < key[c]) c++; if (key[c] >= k) break; heap[i] = heap[c]; key[i] = key[c]; i = c; } heap[i] = p; key[i] = k; } return top; };
    const H = p => { const a = Math.abs(p % nx - ex), b = Math.abs(((p / nx) | 0) - ez); return (Math.max(a, b) + .414 * Math.min(a, b)) * cell; };
    g[s0] = 0; from[s0] = -1; stamp[s0] = T; push(s0, H(s0));
    let found = false, near = s0, nd = H(s0), guard = 0;
    const limit = this.surface.domain ? nx*nz*2 : 14000;
    while (heap.length && guard++ < limit) {
      const p = pop(); if (p === e) { found = true; break; }
      const hp = H(p); if (hp < nd) { nd = hp; near = p; }
      const i = p % nx, j = (p / nx) | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if (!a && !b) continue; const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz) continue;
        const q = v * nx + u; if (wall[q] || dyn[q]) continue;
        const cl = dist[q]; if (cl < r * .72 && dist[p] >= cl) continue;
        let c = (a && b ? SQ2 : 1) * cell;
        c *= 1 + (cl < r ? 6 : cl < r * 1.8 ? .8 : 0);
        if (this.terrain) c *= WAY[this.terrain[q]];
        c += Math.abs(dh[q] - dh[p]) * 3; if (crowd) c += crowd[q] * cell;
        const ng = g[p] + c;
        if (stamp[q] !== T || ng < g[q] - 1e-5) { stamp[q] = T; g[q] = ng; from[q] = p; push(q, ng + H(q)); }
      }
    }
    let p = found ? e : near; if (p === s0) return null;
    const cells = []; while (p >= 0 && p !== s0) { cells.push(p); p = from[p]; } cells.reverse();
    // string pulling
    const out = []; let k = 0, x = ax, z = az;
    while (k < cells.length) {
      let m = Math.min(cells.length - 1, k + 40);
      while (m > k && !this.clear(x, z, this.cx(cells[m]), this.cz(cells[m]), r * .9, crowd)) m -= Math.max(1, (m - k) >> 2);
      x = this.cx(cells[m]); z = this.cz(cells[m]); out.push([x, z]); k = m + 1;
    }
    return out;
  }
  clear(ax, az, bx, bz, r, shut = null) {                // shut: ground that is as good as closed for now (99 and more)
    const L = SM.hypot(bx - ax, bz - az), n = Math.ceil(L / (this.cell * .9));
    for (let k = 1; k <= n; k++) { const t = k / n; const x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (!this.open(x, z, r) || shut && shut[this.idx(x, z)] >= 99) return false; }
    return true;
  }

  // two starting zones at the far ends of the free table; returns [[spots],[spots]] with the same count
  spawns(count, viewer) {
    const { nx, nz, wall, dist } = this, P = [];
    // On preset desks, discard isolated gaps before ranking spawn
    // points. Redirecting several vehicles from one pocket can bunch them up.
    const lane = deskTank.has(this.surface.table) || originalDesk.has(this.surface.table)
      ? this.roam(.56) : null;
    for (let p = 0; p < nx * nz; p++) if (!wall[p] && dist[p] > .62 && (!lane || lane[p])) P.push(p);
    let mx = 0, mz = 0; for (const p of P) { mx += this.cx(p); mz += this.cz(p); } mx /= P.length; mz /= P.length;
    let a = 0, b = 0, c = 0; for (const p of P) { const x = this.cx(p) - mx, z = this.cz(p) - mz; a += x * x; b += x * z; c += z * z; }
    const authored = !!this.surface.domain;
    const th = authored ? 0 : .5 * SM.atan2(2 * b, a - c), ax = SM.cos(th), az = SM.sin(th);
    this.axis = [ax, az];
    let lo = 1e9, hi = -1e9; for (const p of P) { const s = (this.cx(p) - mx) * ax + (this.cz(p) - mz) * az; lo = Math.min(lo, s); hi = Math.max(hi, s); } const mid = (lo + hi) / 2, deep = (hi - lo) * .11;   // a large army stands closer together, it does not reach into the enemy's half
    const take = (sign, gap) => {
      // Authored sectors always read west to east. Form ranks a little back
      // from the rim, with enough space for a finger to pick adjacent vehicles.
      const S = P.map(p => {
        const s = sign * ((this.cx(p) - mx) * ax + (this.cz(p) - mz) * az);
        const score = authored ? -Math.abs(this.cx(p) - sign * this.bounds.maxx * (this.surface.domain === 'air' ? .43 : .66)) - .28 * Math.abs(this.cz(p)) : s;
        return {p,s,score};
      }).sort((u,v) => v.score - u.score), out = [];
      for (const { p, s } of S) {
        if (s < sign * mid + deep) { if (authored) continue; break; } const x = this.cx(p), z = this.cz(p);
        if (out.every(([u, v]) => { const al = (u - x) * ax + (v - z) * az, ac = -(u - x) * az + (v - z) * ax; return Math.abs(al) > gap * 1.12 || Math.abs(ac) > gap * .72; })) out.push([x, z]);
        if (out.length >= count) break;
      }
      return out;
    };
    let gap = this.surface.domain === 'sea' ? 7 : authored ? 2.41 : 1.5, A = take(1, gap), B = take(-1, gap);
    while ((A.length < count || B.length < count) && gap > .6) { gap -= .1; A = take(1, gap); B = take(-1, gap); }
    if (authored) return [B, A];
    // the player's side is the one nearer to the camera
    if (viewer) { const d = s => { let x = 0, z = 0; for (const q of s) { x += q[0]; z += q[1]; } return SM.hypot(x / s.length - viewer[0], z / s.length - viewer[1]); }; if ((d(A) > d(B)) !== !!viewer[2]) return [B, A]; }      // a third figure of 1 swaps the sides
    return [A, B];
  }
}
