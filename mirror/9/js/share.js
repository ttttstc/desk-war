// The scanned table on its way from one phone to the other: its shape and the list of marked points (meet.js) as one text of letters. No picture goes along.
// Both phones play on what comes out of the text, the one who has scanned it too: so both fights stand on exactly the same ground.
const GRAIN = 2000;                                            // heights in steps of half a millimetre
const flow = async (u, S) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(S)).arrayBuffer());
const b64 = (u) => { let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); }, raw = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const num = (v) => (v && typeof v === 'object' ? (Array.isArray(v) || ArrayBuffer.isView(v) ? [...v].map(num) : Object.fromEntries(Object.entries(v).map(([k, q]) => [k, num(q)]))) : v);

/** viewer: where the first player stands, in the table's own plane */
export async function pack(S, sign, viewer) {
  const n = S.nx * S.nz, upm = S.unitsPerMetre || 1, h = new Int16Array(n), mask = new Uint8Array(Math.ceil(n / 8)); for (let i = 0; i < n; i++) { if (S.mask[i]) mask[i >> 3] |= 1 << (i & 7); h[i] = S.mask[i] ? Math.max(-32000, Math.min(32000, Math.round(S.height[i] / upm * GRAIN))) : 0; }
  const span = sign.sets.reduce((m, q) => q.P.reduce((a, v) => Math.max(a, Math.abs(v)), m), 1e-6) / 32000, sets = sign.sets.map((q) => q.n), D = new Uint32Array(sets.reduce((a, v) => a + v, 0) * 8), P = new Int16Array(D.length / 8 * 3); let at = 0; for (const q of sign.sets) { D.set(q.D.subarray(0, q.n * 8), at * 8); for (let i = 0; i < q.n * 3; i++) P[at * 3 + i] = Math.round(q.P[i] / span); at += q.n; }
  const head = new TextEncoder().encode(JSON.stringify({ cell: S.cell, nx: S.nx, nz: S.nz, origin: num(S.origin), toWorld: num(S.toWorld), upm, light: num(S.light) || null, viewer, sign: { cell: sign.cell, span, sets } })), parts = [head, h, mask, P, D].map((a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength)), all = new Uint8Array(20 + parts.reduce((a, q) => a + q.length, 0));
  new Uint32Array(all.buffer, 0, 5).set(parts.map((q) => q.length)); let o = 20; for (const q of parts) { all.set(q, o); o += q.length; } return b64(await flow(all, new CompressionStream('deflate')));
}
export async function unpack(text) {
  const all = await flow(raw(text), new DecompressionStream('deflate')), L = [...new Uint32Array(all.buffer, 0, 5)]; let o = 20; const [head, h8, mask, p8, d8] = L.map((n) => all.slice(o, o += n)), J = JSON.parse(new TextDecoder().decode(head)), n = J.nx * J.nz, h = new Int16Array(h8.buffer), P = new Int16Array(p8.buffer), D = new Uint32Array(d8.buffer);
  if (!(n > 0 && n < 1e6) || h.length !== n || D.length !== P.length / 3 * 8) throw new Error('not a table'); const k = J.upm / GRAIN, S = { cell: J.cell, nx: J.nx, nz: J.nz, origin: J.origin, toWorld: J.toWorld, unitsPerMetre: J.upm, height: Float32Array.from(h, (v) => v * k), mask: Uint8Array.from({ length: n }, (_, i) => mask[i >> 3] >> (i & 7) & 1), confidence: new Float32Array(n).fill(1), stats: {} }; if (J.light) S.light = J.light;
  let at = 0; const sets = J.sign.sets.map((c) => { const q = { n: c, D: D.slice(at * 8, (at + c) * 8), P: Float32Array.from(P.subarray(at * 3, (at + c) * 3), (v) => v * J.sign.span) }; at += c; return q; }); return { surface: S, viewer: J.viewer, sign: { cell: J.sign.cell, sets } };
}
