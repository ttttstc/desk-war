// The scanned table as a surface to draw on: the flat table in large pieces, and the things on it as one smooth skin instead of the square columns the scan is
// kept in. Every column says how far a point is under its top (cut off at one cell), neighbours are mixed, and the skin goes where that is zero: tops keep their
// exact height, sides stand upright and their outline runs between the cells, not along them. All in game units.

const R = 3, KER = [1, 6, 15, 20, 15, 6, 1].map((v) => v / 64);

/** cells that need the skin: things and a rim around them wide enough for the flat table to begin again */
function regionOf(H, nx, nz, eps) {
  const a = new Uint8Array(nx * nz), b = new Uint8Array(nx * nz), D = R + 2;
  for (let j = 0; j < nz; j++) for (let i = 0, w = -1e9; i < nx; i++) { if (H[j * nx + i] > eps) { for (let u = Math.max(0, i - D, w + 1); u <= Math.min(nx - 1, i + D); u++) a[j * nx + u] = 1; w = Math.min(nx - 1, i + D); } }
  for (let i = 0; i < nx; i++) for (let j = 0, w = -1e9; j < nz; j++) { if (a[j * nx + i]) { for (let u = Math.max(0, j - D, w + 1); u <= Math.min(nz - 1, j + D); u++) b[u * nx + i] = 1; w = Math.min(nz - 1, j + D); } }
  return b;
}
/** lowest and highest column within the reach of the mixing */
function reach(H, nx, nz, G, lo, hi) {
  const l1 = new Float32Array(nx * nz), h1 = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) reachRow(H, H, l1, h1, j * nx, 1, nx, G);
  for (let i = 0; i < nx; i++) reachRow(l1, h1, lo, hi, i, nx, nz, G);
}
function reachRow(A, B, lo, hi, o, st, n, G) { for (let i = 0, c = o; i < n; i++, c += st) { if (!G[c] && st > 1) continue; let a = Infinity, b = -Infinity; for (let u = Math.max(0, i - R); u <= Math.min(n - 1, i + R); u++) { const q = o + u * st; if (A[q] < a) a = A[q]; if (B[q] > b) b = B[q]; } lo[c] = a; hi[c] = b; } }
/** the mixed "how far under the top" of one column, at levels l0.. */
function column(H, nx, nz, i, j, l0, n, dy, F, o) {
  for (let v = -R; v <= R; v++) { const q = Math.min(nz - 1, Math.max(0, j + v)) * nx; for (let u = -R; u <= R; u++) addColumn(F, o, n, H[q + Math.min(nx - 1, Math.max(0, i + u))] / dy + .5 - l0, KER[u + R] * KER[v + R]); }
}
function addColumn(F, o, n, h, w) { for (let l = 0; l < n; l++) { const d = h - l; F[o + l] += d > 1 ? w : d < -1 ? -w : d * w; } }

/**
 * surface: the scan's grid (its own units), tank: a tank's length in them, field: what is driven on.
 * -> { P, N, tall (0 table and what tanks climb, 1 the sides and tops of tall things), I, first: the first index of the skin, near(x, z, r) -> triangles of the skin, ray(...) }
 */
export function shapeOf(surface, tank, field) {
  const s = surface, k = 1 / tank, c = s.cell * k, E = R + 2, nx = s.nx + 2 * E, nz = s.nz + 2 * E, N = nx * nz, X = s.origin[0] * k - E * c, Z = s.origin[1] * k - E * c, H = new Float32Array(N), mask = new Uint8Array(N);      // a rim of nothing, so that a thing at the border of the scan is closed too
  for (let j = 0; j < s.nz; j++) for (let i = 0; i < s.nx; i++) { const p = j * s.nx + i, q = (j + E) * nx + i + E; mask[q] = s.mask[p]; H[q] = mask[q] ? Math.max(0, s.height[p]) * k : 0; }
  const G = regionOf(H, nx, nz, 1e-4), lo = new Float32Array(N), hi = new Float32Array(N); reach(H, nx, nz, G, lo, hi);
  // the columns of the region, one after another: value of level l (height (l - .5) c) of column q = F[at[q] + l - l0[q]]; under it is inside, over it free
  const at = new Int32Array(N).fill(-1), l0 = new Int16Array(N), ln = new Int16Array(N); let n = 0;
  for (let q = 0; q < N; q++) if (G[q]) { const a = Math.floor(lo[q] / c) - 1, b = Math.ceil(hi[q] / c) + 2; at[q] = n; l0[q] = a; ln[q] = b - a + 1; n += b - a + 1; }
  const F = new Float32Array(n); for (let j = 0; j < nz; j++) for (let i = 0, q = j * nx; i < nx; i++, q++) if (G[q]) { if (hi[q] - lo[q] < 1e-6) addColumn(F, at[q], ln[q], H[q] / c + .5 - l0[q], 1); else column(H, nx, nz, i, j, l0[q], ln[q], c, F, at[q]); }
  const val = (q, l) => { const d = l - l0[q]; return d < 0 ? 1 : d >= ln[q] ? -1 : F[at[q] + d]; };
  // one point for every little cube the skin goes through (between four columns and two levels)
  const cat = new Int32Array(N).fill(-1), cl = new Int16Array(N), cn = new Int16Array(N); let m = 0;
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const q = j * nx + i; if (!(G[q] && G[q + 1] && G[q + nx] && G[q + nx + 1])) continue; const a = Math.min(l0[q], l0[q + 1], l0[q + nx], l0[q + nx + 1]), b = Math.max(l0[q] + ln[q], l0[q + 1] + ln[q + 1], l0[q + nx] + ln[q + nx], l0[q + nx + 1] + ln[q + nx + 1]); cat[q] = m; cl[q] = a; cn[q] = b - a; m += b - a; }
  const V = new Int32Array(m).fill(-1), P = [], I = [], e = new Float64Array(8), S = [0, 0, 0, 0];
  const cross = (a, b, x, y, z, ax) => { const p = e[a], q = e[b]; if (p > 0 === q > 0) return; const t = p / (p - q); S[0] += x + (ax === 0 ? t : 0); S[1] += y + (ax === 1 ? t : 0); S[2] += z + (ax === 2 ? t : 0); S[3]++; };
  function cubes(i, j, q) {
    for (let d = 0; d < cn[q]; d++) {
      const l = cl[q] + d; e[0] = val(q, l); e[1] = val(q + 1, l); e[2] = val(q + nx, l); e[3] = val(q + nx + 1, l); e[4] = val(q, l + 1); e[5] = val(q + 1, l + 1); e[6] = val(q + nx, l + 1); e[7] = val(q + nx + 1, l + 1);
      let k = 0; for (let a = 0; a < 8; a++) if (e[a] > 0) k++; if (k === 0 || k === 8) continue; S.fill(0);
      cross(0, 1, 0, 0, 0, 0); cross(2, 3, 0, 0, 1, 0); cross(4, 5, 0, 1, 0, 0); cross(6, 7, 0, 1, 1, 0); cross(0, 4, 0, 0, 0, 1); cross(1, 5, 1, 0, 0, 1); cross(2, 6, 0, 0, 1, 1); cross(3, 7, 1, 0, 1, 1); cross(0, 2, 0, 0, 0, 2); cross(1, 3, 1, 0, 0, 2); cross(4, 6, 0, 1, 0, 2); cross(5, 7, 1, 1, 0, 2);
      V[cat[q] + d] = P.length / 3; P.push(X + (i + S[0] / S[3]) * c, (l - .5 + S[1] / S[3]) * c, Z + (j + S[2] / S[3]) * c);
    }
  }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const q = j * nx + i; if (cat[q] >= 0) cubes(i, j, q); }
  const cube = (q, l) => { if (q < 0 || cat[q] < 0) return -1; const d = l - cl[q]; return d < 0 || d >= cn[q] ? -1 : V[cat[q] + d]; };
  const quad = (a, b, d, f, turn) => { if (a < 0 || b < 0 || d < 0 || f < 0) return; if (turn) I.push(a, d, b, a, f, d); else I.push(a, b, d, a, d, f); };
  const core = new Uint8Array(N);                            // cells whose top the skin draws
  function faces(i, j, q) {
    if (!i || !j) return; const up = i < nx - 1 && j < nz - 1 && cat[q] >= 0 && cat[q - 1] >= 0 && cat[q - nx] >= 0 && cat[q - nx - 1] >= 0; if (up) core[q] = 1;
    const bare = !mask[q] && hi[q] <= 0;
    for (let l = l0[q] - 1; l <= l0[q] + ln[q]; l++) {
      const a = val(q, l) > 0;
      if (up && !bare && a !== val(q, l + 1) > 0) quad(cube(q - nx - 1, l), cube(q - 1, l), cube(q, l), cube(q - nx, l), !a);
      if (i < nx - 1 && G[q + 1] && a !== val(q + 1, l) > 0) quad(cube(q - nx, l - 1), cube(q - nx, l), cube(q, l), cube(q, l - 1), !a);
      if (j < nz - 1 && G[q + nx] && a !== val(q + nx, l) > 0) quad(cube(q - 1, l - 1), cube(q, l - 1), cube(q, l), cube(q - 1, l), !a);
    }
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i; if (G[q]) faces(i, j, q); }
  // the steps of the grid that are still left in the outlines are ironed out; no point goes further than one cell, the table itself stays where it is
  const np = P.length / 3; let A = Float32Array.from(P); const P0 = Float32Array.from(P), sum = new Float32Array(np * 3), cnt = new Uint16Array(np), still = new Uint8Array(np); for (let v = 0; v < np; v++) still[v] = Math.abs(P0[v * 3 + 1]) < 1e-4 ? 1 : 0;
  const link = (a, b) => { sum[a * 3] += A[b * 3]; sum[a * 3 + 1] += A[b * 3 + 1]; sum[a * 3 + 2] += A[b * 3 + 2]; cnt[a]++; };
  const iron = (w) => { sum.fill(0); cnt.fill(0); for (let t = 0; t < I.length; t += 6) { const a = I[t], b = I[t + 1], d = I[t + 2], f = I[t + 4] === d ? I[t + 5] : I[t + 4]; link(a, b); link(b, d); link(d, f); link(f, a); link(b, a); link(d, b); link(f, d); link(a, f); } for (let v = 0; v < np; v++) if (cnt[v] && !still[v]) for (let x = 0; x < 3; x++) { const u = v * 3 + x, g = A[u] + (sum[u] / cnt[v] - A[u]) * w; A[u] = Math.min(P0[u] + c, Math.max(P0[u] - c, g)); } };
  for (let it = 0; it < 4; it++) { iron(.55); iron(-.42); }
  // normals, then once more over the neighbours: marks and light must not show the grid
  const O = new Float32Array(np * 3), add = (a, x, y, z) => { O[a * 3] += x; O[a * 3 + 1] += y; O[a * 3 + 2] += z; }, unit = () => { for (let v = 0; v < np; v++) { const l = Math.hypot(O[v * 3], O[v * 3 + 1], O[v * 3 + 2]) || 1; O[v * 3] /= l; O[v * 3 + 1] /= l; O[v * 3 + 2] /= l; } };
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], d = I[t + 2], ux = A[b * 3] - A[a * 3], uy = A[b * 3 + 1] - A[a * 3 + 1], uz = A[b * 3 + 2] - A[a * 3 + 2], vx = A[d * 3] - A[a * 3], vy = A[d * 3 + 1] - A[a * 3 + 1], vz = A[d * 3 + 2] - A[a * 3 + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; add(a, x, y, z); add(b, x, y, z); add(d, x, y, z); }
  unit(); const O1 = Float32Array.from(O); for (let t = 0; t < I.length; t += 3) for (let u = 0; u < 3; u++) { const a = I[t + u], b = I[t + (u + 1) % 3]; add(a, O1[b * 3] * .4, O1[b * 3 + 1] * .4, O1[b * 3 + 2] * .4); } unit();
  // where tanks do not get up: marks stay on the thing that was hit, and what lies on the table does not climb it
  const shut = (x, z) => { const q = field.idx(x, z); return q >= 0 && field.on[q] && field.wall[q]; }, tall = []; for (let v = 0; v < np; v++) { const x = A[v * 3], y = A[v * 3 + 1], z = A[v * 3 + 2]; const g = (y - .04) / .12; tall.push(g > 0 && (shut(x, z) || shut(x + .2, z) || shut(x - .2, z) || shut(x, z + .2) || shut(x, z - .2)) ? Math.min(1, g) : 0); }
  // the rest of the table: long flat strips
  const PP = [], NN = [], II = [], TT = [], x0 = X - c / 2, z0 = Z - c / 2, o = c * .02;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx;) { const q = j * nx + i; if (!mask[q] || core[q]) { i++; continue; } let b = i + 1; while (b < nx && mask[j * nx + b] && !core[j * nx + b]) b++; const v = PP.length / 3 + np, xa = x0 + i * c - o, xb = x0 + b * c + o, za = z0 + j * c - o, zb = z0 + (j + 1) * c + o; PP.push(xa, 0, za, xa, 0, zb, xb, 0, zb, xb, 0, za); NN.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0); TT.push(0, 0, 0, 0); II.push(v, v + 1, v + 2, v, v + 2, v + 3); i = b; }
  const join = (T, a, b) => { const r = new T(a.length + b.length); r.set(a); r.set(b, a.length); return r; }, out = { P: join(Float32Array, A, PP), N: join(Float32Array, O, NN), tall: join(Float32Array, tall, TT), I: join(Uint32Array, I, II), skin: I.length, points: np, cell: c };
  return Object.assign(out, finder(out));
}

/** a table whose things are known exactly (surface.real, in its own units: P, N, I): the things themselves, large faces cut small so that a mark finds its place on them, and the flat table under them */
export function realShape(surface, tank, field) {
  const { P, N, I } = surface.real, k = 1 / tank, A = [], O = [], J = [], id = new Map(), at = (v) => { let i = id.get(v); if (i === undefined) { id.set(v, i = A.length / 3); A.push(P[v * 3] * k, P[v * 3 + 1] * k, P[v * 3 + 2] * k); O.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); } return i; };
  const far = (a, b) => (A[a * 3] - A[b * 3]) ** 2 + (A[a * 3 + 1] - A[b * 3 + 1]) ** 2 + (A[a * 3 + 2] - A[b * 3 + 2]) ** 2, mid = (a, b) => { const q = Math.min(a, b) * 2097152 + Math.max(a, b) + .5; let i = id.get(q); if (i === undefined) { id.set(q, i = A.length / 3); for (let c = 0; c < 3; c++) { A.push((A[a * 3 + c] + A[b * 3 + c]) / 2); O.push((O[a * 3 + c] + O[b * 3 + c]) / 2); } } return i; };
  const cut = (a, b, c) => { const x = far(a, b), y = far(b, c), z = far(c, a), m = Math.max(x, y, z); if (m < .16) { J.push(a, b, c); return; } if (m === x) { const q = mid(a, b); cut(a, q, c); cut(q, b, c); } else if (m === y) { const q = mid(b, c); cut(a, b, q); cut(a, q, c); } else { const q = mid(c, a); cut(a, b, q); cut(q, b, c); } };
  for (let t = 0; t < I.length; t += 3) cut(at(I[t]), at(I[t + 1]), at(I[t + 2])); const np = A.length / 3, skin = J.length, s = surface;
  const shut = (x, z) => { const q = field.idx(x, z); return q >= 0 && field.on[q] && field.wall[q]; }, tall = []; for (let v = 0; v < np; v++) { const x = A[v * 3], z = A[v * 3 + 2], g = (A[v * 3 + 1] - .04) / .12; tall.push(g > 0 && (shut(x, z) || shut(x + .2, z) || shut(x - .2, z) || shut(x, z + .2) || shut(x, z - .2)) ? Math.min(1, g) : 0); }
  const x0 = (s.origin[0] - s.cell / 2) * k, z0 = (s.origin[1] - s.cell / 2) * k, x1 = x0 + s.nx * s.cell * k, z1 = z0 + s.nz * s.cell * k; if (!s.relief) { A.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x1, 0, z0); O.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0); tall.push(0, 0, 0, 0); J.push(np, np + 1, np + 2, np, np + 2, np + 3); }      // land with hills has its ground among the things
  const out = { P: Float32Array.from(A), N: Float32Array.from(O), tall: Float32Array.from(tall), I: Uint32Array.from(J), skin, points: np, cell: s.cell * k }; return Object.assign(out, finder(out));
}

/** triangles of the things by place: near() for marks, ray() for the exact point a shell hits */
function finder({ P, tall, I, skin }) {
  const B = .5, T = []; let ax = Infinity, az = Infinity, bx = -Infinity, bz = -Infinity;
  for (let t = 0; t < skin; t += 3) { if (Math.max(tall[I[t]], tall[I[t + 1]], tall[I[t + 2]]) <= 0) continue; T.push(t); const x = P[I[t] * 3], z = P[I[t] * 3 + 2]; if (x < ax) ax = x; if (x > bx) bx = x; if (z < az) az = z; if (z > bz) bz = z; }
  const w = T.length ? Math.floor((bx - ax) / B) + 1 : 0, h = T.length ? Math.floor((bz - az) / B) + 1 : 0, box = Array.from({ length: w * h }, () => []);
  for (const t of T) box[Math.floor((P[I[t] * 3 + 2] - az) / B) * w + Math.floor((P[I[t] * 3] - ax) / B)].push(t);
  const near = (x, z, r, f) => { for (let j = Math.max(0, Math.floor((z - r - az) / B - .3)); j <= Math.min(h - 1, Math.floor((z + r - az) / B + .3)); j++) for (let i = Math.max(0, Math.floor((x - r - ax) / B - .3)); i <= Math.min(w - 1, Math.floor((x + r - ax) / B + .3)); i++) for (const t of box[j * w + i]) f(t); };
  /** the first thing a ray meets within len: { p, t, tri } or null */
  const ray = (x, y, z, dx, dy, dz, len) => {
    let best = len, tri = -1; near(x + dx * len / 2, z + dz * len / 2, Math.hypot(dx, dz) * len / 2 + .1, (t) => {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, D = ux * px + uy * py + uz * pz; if (D < 1e-9) return;      // from behind: no
      const sx = x - P[a], sy = y - P[a + 1], sz = z - P[a + 2], u = (sx * px + sy * py + sz * pz) / D; if (u < 0 || u > 1) return; const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) / D; if (v < 0 || u + v > 1) return;
      const g = (vx * qx + vy * qy + vz * qz) / D; if (g > 0 && g < best) { best = g; tri = t; }
    }); return tri < 0 ? null : { p: [x + dx * best, y + dy * best, z + dz * best], t: best, tri };
  };
  return { near, ray, things: T.length };
}
