// A QR code for a short address (level M; version 4 up to 62 bytes, version 6 up to 106): svg(text) = the picture, modules(text) = rows of 0 and 1
let N, DATA, FIX, SETS; const SIZES = [[62, 33, 32, 18, 2], [106, 41, 27, 16, 4]], EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x << 1 ^ (x & 128 ? 0x11d : 0); }
const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
function fix(block) { let g = [1]; for (let i = 0; i < FIX; i++) { const n = [...g, 0]; g.forEach((v, k) => { n[k + 1] ^= mul(v, EXP[i]); }); g = n; } const r = [...block, ...Array(FIX).fill(0)]; for (let i = 0; i < block.length; i++) { const f = r[i]; if (f) g.forEach((v, k) => { r[i + k] ^= mul(v, f); }); } return r.slice(block.length); }
const MASK = [(r, c) => (r + c) % 2, r => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + (c / 3 | 0)) % 2, (r, c) => r * c % 2 + r * c % 3, (r, c) => (r * c % 2 + r * c % 3) % 2, (r, c) => ((r + c) % 2 + r * c % 3) % 2];
/** how hard a picture is to read: long runs, blocks, false corners, too much of one colour */
function cost(m) {
  let s = 0, dark = 0; for (const R of [m, m[0].map((_, c) => m.map(r => r[c]))]) for (const r of R) { const t = r.join(''); for (const q of t.match(/0{5,}|1{5,}/g) || []) s += q.length - 2; for (const p of ['00001011101', '10111010000']) for (let i = t.indexOf(p); i >= 0; i = t.indexOf(p, i + 1)) s += 40; }
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { dark += m[r][c]; if (r && c && m[r][c] + m[r - 1][c] + m[r][c - 1] + m[r - 1][c - 1] === (m[r][c] ? 4 : 0)) s += 3; } return s + Math.floor(Math.abs(dark / N / N * 100 - 50) / 5) * 10;
}
export function modules(text) {
  const B = new TextEncoder().encode(text); const Z = SIZES.find(z => B.length <= z[0]); if (!Z) throw new Error('too long for this code'); [, N, DATA, FIX, SETS] = Z; let bits = '0100' + B.length.toString(2).padStart(8, '0') + [...B].map(v => v.toString(2).padStart(8, '0')).join('') + '0000'; bits = bits.slice(0, DATA * SETS * 8); bits += '0'.repeat((8 - bits.length % 8) % 8);
  const D = bits.match(/.{8}/g).map(b => parseInt(b, 2)); for (let i = 0; D.length < DATA * SETS; i++) D.push(i % 2 ? 17 : 236); const sets = Array.from({ length: SETS }, (_, k) => D.slice(k * DATA, k * DATA + DATA)), more = sets.map(fix), all = []; for (let i = 0; i < DATA; i++) for (const q of sets) all.push(q[i]); for (let i = 0; i < FIX; i++) for (const q of more) all.push(q[i]); const stream = all.map(v => v.toString(2).padStart(8, '0')).join('') + '0000000';
  const m = Array.from({ length: N }, () => Array(N).fill(null)), put = (r, c, v) => { if (r >= 0 && c >= 0 && r < N && c < N) m[r][c] = v; };
  for (const [y, x] of [[0, 0], [0, N - 7], [N - 7, 0]]) for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) { const d = Math.max(Math.abs(r - 3), Math.abs(c - 3)); put(y + r, x + c, +(d < 2 || d === 3)); }
  for (let r = -2; r < 3; r++) for (let c = -2; c < 3; c++) m[N - 7 + r][N - 7 + c] = +(Math.max(Math.abs(r), Math.abs(c)) !== 1); for (let i = 8; i < N - 8; i++) m[6][i] = m[i][6] = +!(i % 2);
  const form = (m, k) => { let f = k << 10; for (let i = 4; i >= 0; i--) if (f >> i + 10 & 1) f ^= 0x537 << i; f = (k << 10 | f) ^ 0x5412; for (let i = 0; i < 15; i++) { const v = f >> i & 1; m[i < 6 ? i : i < 8 ? i + 1 : N - 15 + i][8] = v; m[8][i < 8 ? N - 1 - i : i < 9 ? 7 : 14 - i] = v; } m[N - 8][8] = 1; }; form(m, 0);
  const cells = []; for (let x = N - 1, up = true; x > 0; x -= 2, up = !up) { if (x === 6) x--; for (let i = 0; i < N; i++) for (const c of [x, x - 1]) { const r = up ? N - 1 - i : i; if (m[r][c] === null) cells.push([r, c]); } }
  return MASK.map((f, k) => { const q = m.map(r => [...r]); cells.forEach(([r, c], i) => { q[r][c] = +stream[i] ^ +!f(r, c); }); form(q, k); return [cost(q), q]; }).sort((a, b) => a[0] - b[0])[0][1];
}
export function svg(text) { let d = ''; modules(text).forEach((r, y) => { for (let x = 0; x < N; x++) if (r[x]) { let w = 1; while (r[x + w]) w++; d += `M${x} ${y}h${w}v1h-${w}z`; x += w; } }); return `<svg viewBox="-3 -3 ${N + 6} ${N + 6}" role="img" aria-label="QR"><path d="${d}"/></svg>`; }
