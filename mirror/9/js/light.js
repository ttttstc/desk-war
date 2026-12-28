// Where the light of the room comes from, read off the shadows the real things throw: every direction of the sky is tried, the shadows it would throw are worked out
// from the scanned shape, and the one that explains the dark places of the table best wins. Not sure: the answer moves overhead instead of to a wrong side.
//   lightOf(surface, frames) -> { dir: [x, y, z] towards the light, on the table's own axes, key: the part of the light it brings, sure: 0..1 } | null
const LIN = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2), SKY = [];
for (const e of [22, 36, 50, 64, 78]) for (let a = 0; a < 360; a += 15) { const E = e * Math.PI / 180, A = a * Math.PI / 180; SKY.push({ d: [Math.cos(E) * Math.cos(A), Math.sin(E), Math.cos(E) * Math.sin(A)], w: Math.cos(E) }); }

/** the shape in coarse cells: { nx, nz, c, ox, oz, H, on, top } */
function coarse(S, size) {
  const f = Math.max(1, Math.round(size / S.cell)), nx = Math.floor(S.nx / f), nz = Math.floor(S.nz / f), H = new Float32Array(nx * nz), on = new Uint8Array(nx * nz); let top = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let s = 0, n = 0; for (let v = 0; v < f; v++) for (let u = 0; u < f; u++) { const p = (j * f + v) * S.nx + i * f + u; if (S.mask[p]) { s += S.height[p]; n++; } } const q = j * nx + i; on[q] = n > f * f * .8 ? 1 : 0; H[q] = on[q] ? s / n : 0; top = Math.max(top, H[q]); }
  return { nx, nz, c: S.cell * f, ox: S.origin[0] - S.cell / 2, oz: S.origin.at(-1) - S.cell / 2, H, on, top };
}
/** how much of a far light at d is hidden from the point: 0..1, soft over `soft` */
function hidden(G, x, y, z, dx, dy, dz, soft) {
  const q = Math.hypot(dx, dz), st = G.c * .9 / Math.max(q, 1e-3), n = Math.min(60, Math.ceil((G.top - y) / dy / st)), { H, nx, nz, c, ox, oz } = G; let b = 0;
  for (let i = 1; i <= n && b < 1; i++) { const s = i * st, u = Math.floor((x + dx * s - ox) / c), v = Math.floor((z + dz * s - oz) / c); if (u < 0 || v < 0 || u >= nx || v >= nz) break; const o = (H[v * nx + u] - y - dy * s) / soft; if (o > b) b = o; }
  return b > 1 ? 1 : b;
}
/** the darkness each direction would leave in the cells, edges softened */
function shade(G, d, soft) {
  const { nx, nz, c, ox, oz, H } = G, a = new Float32Array(nx * nz), o = new Float32Array(nx * nz); for (let j = 0, p = 0; j < nz; j++) for (let i = 0; i < nx; i++, p++) a[p] = hidden(G, ox + (i + .5) * c, H[p], oz + (j + .5) * c, d[0], d[1], d[2], soft);
  for (let j = 0, p = 0; j < nz; j++) for (let i = 0; i < nx; i++, p++) { let s = 0, n = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const x = i + u, y = j + v; if (x < 0 || y < 0 || x >= nx || y >= nz) continue; const w = (2 - Math.abs(u)) * (2 - Math.abs(v)); s += a[y * nx + x] * w; n += w; } o[p] = s / n; } return o;
}
const median = (a) => { a.sort(); return a.length ? a[a.length >> 1] : 0; };
/** the picture's brightness (log) in the cells it sees */
function look(G, f, cells, k) {
  const p = f.pose, K = f.K, { rgba: P, width: w, height: h } = f, out = new Float32Array(cells.length).fill(NaN), ex = p[12], ey = p[13], ez = p[14];
  for (let n = 0; n < cells.length; n++) {
    const q = cells[n], x = G.ox + (q % G.nx + .5) * G.c, z = G.oz + ((q / G.nx | 0) + .5) * G.c, y = G.H[q], a = x - ex, b = y - ey, c = z - ez, d = -(p[8] * a + p[9] * b + p[10] * c); if (d < .05 * k) continue;
    const u = Math.round(K[0] * (p[0] * a + p[1] * b + p[2] * c) / d + K[2]), v = Math.round(K[1] * -(p[4] * a + p[5] * b + p[6] * c) / d + K[3]); if (u < 4 || v < 4 || u > w - 5 || v > h - 5) continue;
    const l = Math.hypot(a, b, c); if (hidden(G, x, y + .004 * k, z, -a / l, Math.max(.02, -b / l), -c / l, .004 * k) > .2) continue;
    let s = 0; for (let j = -2; j < 3; j += 2) for (let i = -2; i < 3; i += 2) { const o = ((v + j) * w + u + i) * 4; s += LIN[P[o]] * .3 + LIN[P[o + 1]] * .6 + LIN[P[o + 2]] * .1; } out[n] = Math.log(s / 9 + 1e-3);
  } return out;
}
/** y ~ columns, unmoved by the few cells that do not fit: { b (last column), e (what is left over) } */
function fit(C, y, wt, rounds) {
  const m = C.length, n = y.length, W = Float64Array.from(wt), A = new Float64Array(m * m), B = new Float64Array(m), S = .2; let e = 0, x = B;
  for (let t = 0; t < rounds; t++) {
    for (let a = 0; a < m; a++) { const ca = C[a]; for (let b = 0; b <= a; b++) { A[a * m + b] = A[b * m + a] = dot3(ca, C[b], W, n) + (a === b ? 1e-6 : 0); } B[a] = dot3(ca, y, W, n); }
    x = solve(A.slice(), B.slice(), m); e = left(C, y, wt, W, x, n, m, S);
  } return { b: x[m - 1], e };
}
function dot3(a, b, w, n) { let s = 0; for (let i = 0; i < n; i++) s += a[i] * b[i] * w[i]; return s; }
function left(C, y, wt, W, x, n, m, S) { let e = 0; for (let i = 0; i < n; i++) { let r = y[i]; for (let a = 0; a < m; a++) r -= C[a][i] * x[a]; const q = 1 + (r / S) ** 2; W[i] = wt[i] / q; e += wt[i] * Math.log(q); } return e; }
function solve(A, b, n) { for (let i = 0; i < n; i++) { const d = A[i * n + i] || 1e-9; for (let j = i + 1; j < n; j++) { const f = A[j * n + i] / d; if (!f) continue; for (let k = i; k < n; k++) A[j * n + k] -= f * A[i * n + k]; b[j] -= f * b[i]; } } for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) b[i] -= A[i * n + k] * b[k]; b[i] /= A[i * n + i] || 1e-9; } return b; }

/** how bright the room is over there, against the rest of the pictures: 1 = not seen */
function glow(f, d, gain) {
  const p = f.pose, K = f.K, { rgba: P, width: w, height: h } = f, z = -(p[8] * d[0] + p[9] * d[1] + p[10] * d[2]); if (z < .2) return -1; const u = Math.round(K[0] * (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / z + K[2]), v = Math.round(K[1] * -(p[4] * d[0] + p[5] * d[1] + p[6] * d[2]) / z + K[3]), t = w >> 5; if (u < 2 * t || v < 2 * t || u >= w - 2 * t || v >= h - 2 * t) return -1;
  let s = 0; for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) { const o = ((v + j * t - (j > 0 ? 1 : 0)) * w + u + i * t) * 4; s += LIN[P[o]] * .3 + LIN[P[o + 1]] * .6 + LIN[P[o + 2]] * .1; } return s / 25 * Math.exp(-gain);
}
export function lightOf(S, frames) {
  const t0 = performance.now(), k = S.unitsPerMetre || 1, G = coarse(S, .016 * k), { nx, nz, H, on } = G, low = .012 * k, cells = [];
  if (G.top < .02 * k) return null;                          // nothing that could throw a shadow
  // the open table only; not right beside a thing, where its side may have been painted onto the table
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i; if (!on[q] || H[q] > low) continue; let ok = 1; for (let v = -2; v < 3 && ok; v++) for (let u = -2; u < 3; u++) { const x = i + u, y = j + v; if (x >= 0 && y >= 0 && x < nx && y < nz && H[y * nx + x] > low) { ok = 0; break; } } if (ok) cells.push(q); }
  if (cells.length < 300) return null; const N = cells.length, V = frames.map((f) => look(G, f, cells, k)); let T = new Float32Array(N).fill(NaN), g = V.map(() => 0);
  for (let t = 0; t < 4; t++) {                              // every picture has its own exposure
    if (t) g = V.map((v) => { const d = []; for (let i = 0; i < N; i++) { const q = v[i] - T[i]; if (q === q) d.push(q); } return d.length > 50 ? median(Float32Array.from(d)) : 0; });
    for (let i = 0; i < N; i++) { const d = []; for (let a = 0; a < V.length; a++) if (V[a][i] === V[a][i]) d.push(V[a][i] - g[a]); T[i] = d.length ? median(Float32Array.from(d)) : NaN; }
  }
  const B = SKY.map((s) => shade(G, s.d, low)), ids = [], mid = median(Float32Array.from(T.filter((v) => v === v))); for (let i = 0; i < N; i++) if (T[i] === T[i] && Math.abs(T[i] - mid) < 1.6) ids.push(i); const n = ids.length; if (n < 300) return null;
  const y = Float32Array.from(ids, (i) => T[i]), col = (f) => Float32Array.from(ids, (i) => f(cells[i])), X = col((q) => (q % nx) / nx * 2 - 1), Z = col((q) => (q / nx | 0) / nz * 2 - 1), sum = SKY.reduce((a, s) => a + s.w * s.d[1], 0);
  const sh = B.map((b) => col((q) => b[q])), ao = new Float32Array(n), near = new Float32Array(n); sh.forEach((b, a) => { const w = SKY[a].w * SKY[a].d[1] / sum; for (let i = 0; i < n; i++) { ao[i] += b[i] * w; if (b[i] > near[i]) near[i] = b[i]; } }); let dark = 0; const wt = near.map((v) => (v > .05 ? (dark++, 1) : .3)); if (dark < 150) return null;
  const base = [new Float32Array(n).fill(1), X, Z, X.map((v) => v * v), Z.map((v) => v * v), X.map((v, i) => v * Z[i]), ao], none = fit(base, y, wt, 5).e, R = sh.map((b) => { const r = fit([...base, b], y, wt, 3); return r.b < 0 ? { e: r.e, k: 1 - Math.exp(r.b) } : { e: none, k: 0 }; }), best = Math.min(...R.map((r) => r.e));
  // the mean over all directions, each as likely as its shadows say. Doubt pulls it overhead
  const all = Math.exp(mid) * 1.6, seen = SKY.map((q) => { let b = 0, c = 0; frames.forEach((f, a) => { const l = glow(f, q.d, g[a]); if (l >= 0) { b += l; c++; } }); return c ? Math.min(5, Math.max(.35, b / c / all)) : 1; });
  let p = 0, key = 0; const m = [0, 0, 0]; R.forEach((r, a) => { const w = SKY[a].w * seen[a] * Math.exp((best - r.e) / 24); p += w; key += w * r.k; for (let c = 0; c < 3; c++) m[c] += w * SKY[a].d[c]; }); const l = Math.hypot(...m);
  return { dir: m.map((v) => v / l), key: key / p, sure: l / p, gain: 1 - best / none, bright: Math.max(...seen), cells: n, ms: Math.round(performance.now() - t0) };
}
