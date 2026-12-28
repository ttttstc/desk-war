// The depth model (Depth Anything 3 Small, 8-bit, four pictures at once) written out for the GPU by hand. A general engine took 1.1 GB of GPU memory and
// 1 GB of page memory for it, and iPhones closed the page; here every buffer is planned: 32 MB of weights and about 55 MB of work space, no wasm.
// Weights: lib/depth-0.bin, depth-1.bin, depth.json (tests/tools/depth/convert.py). Numbers are stored as 16-bit floats, the arithmetic is 32-bit.
const VIEWS = 4, T = 769, C4 = 96, HEADS = 6, ROWS = 256;       // tokens a picture (1 + 768 patches), 384 channels in fours, queries at a time across the pictures
const COMMON = `fn ld(v: vec2u) -> vec4f { return vec4f(unpack2x16float(v.x), unpack2x16float(v.y)); }
fn st(v: vec4f) -> vec2u { return vec2u(pack2x16float(v.xy), pack2x16float(v.zw)); }
@group(0) @binding(0) var<uniform> p: array<vec4u, 2>;
`;
const bind = (...names) => names.map((n, i) => { const [name, rw, type = 'vec2u'] = n.split(' '); return `@group(0) @binding(${i + 1}) var<storage, ${rw === 'w' ? 'read_write' : 'read'}> ${name}: array<${type}>;\n`; }).join('');
const main = (wg, body) => `@compute @workgroup_size(${wg}) fn main(@builtin(global_invocation_id) g: vec3u) {\n${body}\n}`;

/** pictures -> tokens; the first token of a picture is stored ready */
const PATCH = bind('img r f32', 'w r', 'b r', 'pos r', 'o w') + main('8, 8, 1', `
  let t = g.x; let c = g.y; if (t >= ${T}u || c >= ${C4}u) { return; } var s: vec4f;
  if (t == 0u) { s = ld(pos[g.z * ${C4}u + c]); } else {
    let gw = p[0].x; let W = gw * 14u; let area = W * p[0].y * 14u; let x0 = ((t - 1u) % gw) * 14u; let y0 = ((t - 1u) / gw) * 14u; let at = g.z * 3u * area; s = ld(b[c]) + ld(pos[(${VIEWS - 1}u + t) * ${C4}u + c]);
    for (var y = 0u; y < 14u; y++) { for (var x = 0u; x < 14u; x++) { let i = at + (y0 + y) * W + x0 + x; let k = ((c * 14u + y) * 14u + x) * 4u; s += img[i] * ld(w[k]) + img[i + area] * ld(w[k + 1u]) + img[i + 2u * area] * ld(w[k + 2u]); } }
  }
  o[(g.z * ${T}u + t) * ${C4}u + c] = st(s);`);
/** layer norm of every token */
const NORM = (eps) => bind('a r', 'w r', 'o w') + main('64', `
  let at = g.x * ${C4}u; if (g.x >= p[0].x) { return; } var m = 0.; var v = 0.;
  for (var i = 0u; i < ${C4}u; i++) { m += dot(ld(a[at + i]), vec4f(1.)); } m /= ${C4 * 4}.;
  for (var i = 0u; i < ${C4}u; i++) { let d = ld(a[at + i]) - m; v += dot(d, d); } let k = inverseSqrt(v / ${C4 * 4}. + ${eps});
  for (var i = 0u; i < ${C4}u; i++) { o[at + i] = st((ld(a[at + i]) - m) * k * ld(w[i]) + ld(w[${C4}u + i])); }`);
/** 8-bit matrix, four tokens and four outputs at a time. add: o += gamma * result; gelu: on the result */
const MUL = (K, N, add, gelu) => bind('a r', 'q r vec4u', 's r', 'b r', ...(add ? ['gamma r'] : []), 'o w') + `
fn gelu(x: vec4f) -> vec4f { let z = abs(x) / 1.4140625; let t = 1. / (1. + .3275911 * z); let e = 1. - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - .284496736) * t + .254829592) * t * exp(-z * z); return .5 * x * (1. + sign(x) * e); }
` + main('8, 8', `
  let n = g.y; if (g.x >= p[0].x || n >= ${N / 4}u) { return; } let A = g.x * ${K}u; var r = mat4x4f();
  for (var b = 0u; b < ${K / 32}u; b++) {
    let sb = (n * ${K / 32}u + b) * 2u; let sc = ld(s[sb]); let ze = ld(s[sb + 1u]); var c = mat4x4f(); var z = vec4f(0.);
    for (var i = b * 8u; i < b * 8u + 8u; i++) {
      let w = q[n * ${K / 4}u + i]; let m = mat4x4f(unpack4x8unorm(w.x), unpack4x8unorm(w.y), unpack4x8unorm(w.z), unpack4x8unorm(w.w));
      let a0 = ld(a[A + i]); let a1 = ld(a[A + ${K / 4}u + i]); let a2 = ld(a[A + ${K / 2}u + i]); let a3 = ld(a[A + ${K / 4 * 3}u + i]);
      c[0] += a0 * m; c[1] += a1 * m; c[2] += a2 * m; c[3] += a3 * m; z += vec4f(dot(a0, vec4f(1.)), dot(a1, vec4f(1.)), dot(a2, vec4f(1.)), dot(a3, vec4f(1.)));
    }
    r[0] += sc * (c[0] * 255. - ze * z.x); r[1] += sc * (c[1] * 255. - ze * z.y); r[2] += sc * (c[2] * 255. - ze * z.z); r[3] += sc * (c[3] * 255. - ze * z.w);
  }
  let e = ld(b[n]); let O = g.x * ${N}u + n;
  ${[0, 1, 2, 3].map((i) => { const at = `O + ${i * N / 4}u`, v = `r[${i}] + e`; return `o[${at}] = st(${add ? `ld(o[${at}]) + (${v}) * ld(gamma[n])` : gelu ? `gelu(${v})` : v});`; }).join('\n  ')}`);
/** layer norm and place turning of the queries and keys, in place. qkv: [token][q k v][head][16 fours] */
const TURN = (eps) => bind('w r', 'rope r', 'o w') + main('8, 6, 2', `
  let t = g.x; let h = g.y; let at = (t * 18u + g.z * 6u + h) * 16u; if (t >= p[0].x || h >= 6u || g.z >= 2u) { return; } var x: array<vec4f, 16>; var m = 0.; var v = 0.;
  for (var i = 0u; i < 16u; i++) { x[i] = ld(o[at + i]); m += dot(x[i], vec4f(1.)); } m /= 64.;
  for (var i = 0u; i < 16u; i++) { let d = x[i] - m; v += dot(d, d); } let k = inverseSqrt(v / 64. + ${eps}); let wa = g.z * 32u;
  for (var i = 0u; i < 16u; i++) { x[i] = (x[i] - m) * k * ld(w[wa + i]) + ld(w[wa + 16u + i]); }
  let r = (t % ${T}u) * 16u;
  for (var j = 0u; j < 16u; j += 8u) { for (var i = j; i < j + 4u; i++) { let c = ld(rope[r + i]); let s = ld(rope[r + 4u + i]); let a = x[i]; let b = x[i + 4u]; o[at + i] = st(a * c - b * s); o[at + 4u + i] = st(b * c + a * s); } }`);
/** p: first query, number of queries, first key, number of keys. s: [head][query][keys in fours] */
const SCORE = bind('a r', 'o w') + main('8, 8, 1', `
  let n4 = (p[0].w + 3u) / 4u; let q = g.x * 4u; if (q >= p[0].y || g.y >= n4) { return; } var r = mat4x4f(); let h = g.z * 16u; let Q = (p[0].x + q) * 288u + h; let K = (p[0].z + g.y * 4u) * 288u + 96u + h;
  for (var i = 0u; i < 16u; i++) { let k = mat4x4f(ld(a[K + i]), ld(a[K + 288u + i]), ld(a[K + 576u + i]), ld(a[K + 864u + i])); r[0] += ld(a[Q + i]) * k; r[1] += ld(a[Q + 288u + i]) * k; r[2] += ld(a[Q + 576u + i]) * k; r[3] += ld(a[Q + 864u + i]) * k; }
  let j = vec4u(0u, 1u, 2u, 3u) + g.y * 4u;
  for (var i = 0u; i < 4u; i++) { if (q + i < p[0].y) { o[(g.z * p[0].y + q + i) * n4 + g.y] = st(select(vec4f(-60000.), r[i] * .12497330, j < vec4u(p[0].w))); } }`);
const SOFTMAX = bind('o w') + main('64', `
  let n4 = (p[0].w + 3u) / 4u; if (g.x >= p[0].y * 6u) { return; } let at = g.x * n4; var m = vec4f(-65000.); var s = vec4f(0.);
  for (var i = 0u; i < n4; i++) { m = max(m, ld(o[at + i])); } let M = max(max(m.x, m.y), max(m.z, m.w));
  for (var i = 0u; i < n4; i++) { s += exp(ld(o[at + i]) - M); } let k = 1. / dot(s, vec4f(1.));
  for (var i = 0u; i < n4; i++) { o[at + i] = st(exp(ld(o[at + i]) - M) * k); }`);
const GATHER = bind('s r', 'a r', 'o w') + main('8, 8, 1', `
  let n4 = (p[0].w + 3u) / 4u; let q = g.x * 4u; let c = g.y; if (q >= p[0].y || c >= 16u) { return; } var r = mat4x4f(); let S = (g.z * p[0].y + q) * n4; let V = p[0].z * 288u + 192u + g.z * 16u + c;
  let q3 = min(vec4u(q) + vec4u(0u, 1u, 2u, 3u), vec4u(p[0].y - 1u)) - q;
  for (var j = 0u; j < n4; j++) { let v = V + j * 1152u; let m = mat4x4f(ld(a[v]), ld(a[v + 288u]), ld(a[v + 576u]), ld(a[v + 864u])); r[0] += m * ld(s[S + j]); r[1] += m * ld(s[S + q3.y * n4 + j]); r[2] += m * ld(s[S + q3.z * n4 + j]); r[3] += m * ld(s[S + q3.w * n4 + j]); }
  for (var i = 0u; i < 4u; i++) { if (q + i < p[0].y) { o[(p[0].x + q + i) * ${C4}u + g.z * 16u + c] = st(r[i]); } }`);
/** tokens after a picture-only block and after a block across the pictures, side by side, normed, without the first token */
const JOIN = bind('a r', 'b r', 'w r', 'o w') + main('64', `
  if (g.x >= p[0].x) { return; } let at = (g.x + g.x / 768u + 1u) * ${C4}u; let to = g.x * ${C4 * 2}u; var m = 0.; var v = 0.;
  for (var i = 0u; i < ${C4}u; i++) { m += dot(ld(a[at + i]) + ld(b[at + i]), vec4f(1.)); } m /= ${C4 * 8}.;
  for (var i = 0u; i < ${C4}u; i++) { let d = ld(a[at + i]) - m; let e = ld(b[at + i]) - m; v += dot(d, d) + dot(e, e); } let k = inverseSqrt(v / ${C4 * 8}. + 1e-5);
  for (var i = 0u; i < ${C4}u; i++) { o[to + i] = st((ld(a[at + i]) - m) * k * ld(w[i]) + ld(w[${C4 * 2}u + i])); o[to + ${C4}u + i] = st((ld(b[at + i]) - m) * k * ld(w[${C4}u + i]) + ld(w[${C4 * 3}u + i])); }`);
/** picture layers, [view][y][x][channels in fours]. p: width and height in, width and height out. up: the kernel is as wide as its step, turned round (deconvolution) */
const CONV = ({ I, O, k, step = 1, up, relu, add, uv }) => { const i4 = Math.ceil(I / 4), o4 = Math.ceil(O / 4), pad = k === 3 ? 1 : 0, tap = `let ib = ((v * p[0].y + u32(sy)) * p[0].x + u32(sx)) * ${i4}u; let wb = ((c * ${k}u + ky) * ${k}u + kx) * ${i4 * 4}u;
    for (var i = 0u; i < ${i4}u; i++) { let q = wb + i * 4u; s += mat4x4f(ld(w[q]), ld(w[q + 1u]), ld(w[q + 2u]), ld(w[q + 3u])) * ${relu ? 'max(ld(a[ib + i]), vec4f(0.))' : 'ld(a[ib + i])'}; }`;
  return bind('a r', 'w r', 'b r', ...(add ? ['r r'] : []), ...(uv ? ['u0 r', 'u1 r'] : []), 'o w') + main('8, 8, 1', `
  let v = g.z / ${o4}u; let c = g.z % ${o4}u; if (g.x >= p[0].z || g.y >= p[0].w) { return; } var s = ld(b[c]); let at = ((v * p[0].w + g.y) * p[0].z + g.x) * ${o4}u + c;
  ${up ? `{ let sx = g.x / ${k}u; let sy = g.y / ${k}u; let kx = g.x % ${k}u; let ky = g.y % ${k}u; ${tap} }`
    : `for (var ky = 0u; ky < ${k}u; ky++) { let sy = i32(g.y * ${step}u + ky) - ${pad}; if (sy < 0 || sy >= i32(p[0].y)) { continue; } for (var kx = 0u; kx < ${k}u; kx++) { let sx = i32(g.x * ${step}u + kx) - ${pad}; if (sx < 0 || sx >= i32(p[0].x)) { continue; } ${tap} } }`}
  ${add ? 's += ld(r[at]);' : ''} ${uv ? UV(o4) : ''} o[at] = st(s);`); };
const UV = (o4) => `if (c < ${o4 / 2}u) { s += ld(u0[select(g.x, g.y, p[1].x == 1u) * ${o4 / 2}u + c]); } else { s += ld(u1[select(g.x, g.y, p[1].y == 1u) * ${o4 / 2}u + c - ${o4 / 2}u]); }`;
const RESIZE = (o4, uv) => bind('a r', ...(uv ? ['u0 r', 'u1 r'] : []), 'o w') + main('8, 8, 1', `
  let c = g.z; if (g.x >= p[0].z || g.y >= p[0].w) { return; } let f = vec2f(g.xy) * vec2f(p[0].xy - 1u) / vec2f(p[0].zw - 1u); let i = vec2u(f); let j = min(i + 1u, p[0].xy - 1u); let t = f - vec2f(i); let W = p[0].x;
  var s = mix(mix(ld(a[(i.y * W + i.x) * ${o4}u + c]), ld(a[(i.y * W + j.x) * ${o4}u + c]), t.x), mix(ld(a[(j.y * W + i.x) * ${o4}u + c]), ld(a[(j.y * W + j.x) * ${o4}u + c]), t.x), t.y);
  ${uv ? UV(o4) : ''} o[(g.y * p[0].z + g.x) * ${o4}u + c] = st(s);`);
/** the last two layers in one; writes plain floats: depth of the four pictures, then how sure they are */
const LAST = bind('a r', 'w r', 'b r', 'w2 r', 'b2 r', 'o w f32') + main('8, 8, 1', `
  let W = p[0].x; let H = p[0].y; if (g.x >= W || g.y >= H) { return; } var y = ld(b2[0]);
  for (var c = 0u; c < 8u; c++) { var s = ld(b[c]);
    for (var ky = 0u; ky < 3u; ky++) { let sy = i32(g.y + ky) - 1; if (sy < 0 || sy >= i32(H)) { continue; } for (var kx = 0u; kx < 3u; kx++) { let sx = i32(g.x + kx) - 1; if (sx < 0 || sx >= i32(W)) { continue; }
      let ib = (u32(sy) * W + u32(sx)) * 8u; let wb = ((c * 3u + ky) * 3u + kx) * 32u; for (var i = 0u; i < 8u; i++) { let q = wb + i * 4u; s += mat4x4f(ld(w[q]), ld(w[q + 1u]), ld(w[q + 2u]), ld(w[q + 3u])) * ld(a[ib + i]); } } }
    s = max(s, vec4f(0.)); let q = c * 4u; y += mat4x4f(ld(w2[q]), ld(w2[q + 1u]), ld(w2[q + 2u]), ld(w2[q + 3u])) * s; }
  let at = p[0].z * W * H + g.y * W + g.x; o[at] = exp(y.x); o[${VIEWS}u * W * H + at] = exp(y.y) + 1.;`);

/** files: the two weight files (Uint8Array), table: depth.json. -> { run(kind, pictures) -> { depth, conf }, close(), bytes } */
export async function openDepth({ files, table }) {
  const gpu = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }); if (!gpu) throw new Error('no WebGPU here');
  const dev = await gpu.requestDevice(); let lost = null, bytes = 0; dev.lost.then((i) => { lost = 'the GPU was taken away: ' + (i.message || i.reason); });
  const S = GPUBufferUsage.STORAGE, IN = GPUBufferUsage.COPY_DST, OUT = GPUBufferUsage.COPY_SRC, buf = (size, usage) => { bytes += size; return dev.createBuffer({ size, usage }); };
  const store = files.map((f) => { const b = buf(f.byteLength, S | IN | OUT); dev.queue.writeBuffer(b, 0, f); return b; }), w = (n) => { const [f, offset, size] = table.at[n]; return { buffer: store[f], offset, size }; };
  const pipes = new Map(), pipe = (code) => { let q = pipes.get(code); if (!q) pipes.set(code, q = dev.createComputePipeline({ layout: 'auto', compute: { module: dev.createShaderModule({ code: COMMON + code }), entryPoint: 'main' } })); return q; };
  const SLOTS = 240, uni = buf(SLOTS * 256, GPUBufferUsage.UNIFORM | IN), nums = new Uint32Array(SLOTS * 64); let B = null, enc = null, pass = null, slot = 0;
  const end = () => { pass?.end(); pass = null; }, begin = () => { enc ||= dev.createCommandEncoder(); return enc; };
  /** one step: code, buffers, numbers, how many groups */
  const go = (code, bufs, n, groups) => { const q = pipe(code); pass ||= begin().beginComputePass(); nums.fill(0, slot * 64, slot * 64 + 8); nums.set(n, slot * 64);
    pass.setPipeline(q); pass.setBindGroup(0, dev.createBindGroup({ layout: q.getBindGroupLayout(0), entries: [{ buffer: uni, offset: slot * 256, size: 32 }, ...bufs.map((b) => (b.buffer ? b : { buffer: b }))].map((resource, binding) => ({ binding, resource })) })); pass.dispatchWorkgroups(...groups.map(Math.ceil)); if (++slot === SLOTS) throw new Error('too many steps at once'); };
  const copy = (a, ao, b, bo, n) => { end(); begin().copyBufferToBuffer(a, ao, b, bo, n); };
  /** hand the work over and wait for it: short pieces, so the camera picture keeps its share of the GPU */
  const flush = async () => { end(); if (!enc) return; dev.queue.writeBuffer(uni, 0, nums, 0, slot * 64); dev.queue.submit([enc.finish()]); enc = null; slot = 0; await dev.queue.onSubmittedWorkDone(); if (lost) throw new Error(lost); };
  const ALL = VIEWS * T, one = ALL * C4 * 8, conv = (name, opt, from, to, size, views, extra = []) => { const [I, O, k] = table.shape[name], o4 = Math.ceil(O / 4); go(CONV({ I, O, k, ...opt }), [from, w(name + '.w'), w(name + '.b'), ...extra, to], [...size, ...(opt.uv || [])], [size[2] / 8, size[3] / 8, o4 * views]); };
  async function block(i) {
    const t = `b${i}.`, { x, n, y, qkv, f, sc } = B, cross = i >= 5 && i % 2 === 1, mul = (name, a, o, K, N, add, gelu) => go(MUL(K, N, !!add, gelu), [a, w(t + name + '.q'), w(t + name + '.s'), w(t + name + '.b'), ...(add ? [w(t + add)] : []), o], [T], [T / 8, N / 32]);
    go(NORM('1e-6'), [x, w(t + 'norm1'), n], [ALL], [ALL / 64]); mul('qkv', n, qkv, 384, 1152); if (i >= 4) go(TURN('1e-5'), [w(t + 'qk'), w(`${B.kind}.rope.${cross ? 'cross' : 'local'}`), qkv], [ALL], [ALL / 8, 1, 1]);
    const attend = (q0, nq, k0, nk) => { const n4 = Math.ceil(nk / 4), at = [q0, nq, k0, nk]; go(SCORE, [qkv, sc], at, [nq / 32, n4 / 8, HEADS]); go(SOFTMAX, [sc], at, [nq * HEADS / 64]); go(GATHER, [sc, qkv, y], at, [nq / 32, 2, HEADS]); };
    if (cross) for (let q = 0; q < ALL; q += ROWS) { attend(q, Math.min(ROWS, ALL - q), 0, ALL); if (q / ROWS % 4 === 3) await flush(); } else for (let v = 0; v < VIEWS; v++) attend(v * T, T, v * T, T);
    mul('proj', y, x, 384, 384, 'ls1'); go(NORM('1e-6'), [x, w(t + 'norm2'), n], [ALL], [ALL / 64]); mul('fc1', n, f, 384, 1536, null, true); mul('fc2', f, x, 1536, 384, 'ls2'); await flush();
  }
  /** one of the four levels for the picture part: the tokens of two blocks -> 64 channels */
  function level(i, W, H) {
    const { x, n, y, loc, qkv, f, rn } = B, uv = [0, 1].map((j) => `${B.kind}.uv${i}.${j}`), along = uv.map((u) => table.shape[u][1]), s = i < 2 ? 4 >> i : 1;
    go(NORM('1e-5'), [x, w('norm'), n], [ALL], [ALL / 64]); go(JOIN, [loc, n, w('hnorm'), f], [VIEWS * 768], [VIEWS * 768 / 64]); conv('proj' + i, { uv: along }, f, y, [W, H, W, H], VIEWS, uv.map(w));
    if (i < 2) conv('up' + i, { up: true }, y, qkv, [W, H, W * s, H * s], VIEWS); else if (i === 3) conv('down3', { step: 2 }, y, qkv, [W, H, W / 2, H / 2], VIEWS);
    const a = i === 3 ? W / 2 : W * s, b = i === 3 ? H / 2 : H * s; conv('rn' + i, {}, i === 2 ? y : qkv, rn[i], [a, b, a, b], VIEWS);
  }
  function picture(v, size, W, H) {
    const { x, n, y, loc, qkv, f, sc, rn, out } = B, lv = (i) => { const [a, b] = size[i], bytes = a * b * 16 * 8; return { buffer: rn[i], offset: v * bytes, size: bytes }; }, uv = [0, 1].map((j) => `${B.kind}.uv4.${j}`);
    const two = (name, a, o, [p, q]) => { conv(name + '.c1', { relu: true }, a, y, [p, q, p, q], 1); conv(name + '.c2', { relu: true, add: true }, y, o, [p, q, p, q], 1, [a]); }, grow = (a, o, from, to) => go(RESIZE(16), [a, o], [...from, ...to], [to[0] / 8, to[1] / 8, 16]);
    two('f4.u2', lv(3), n, size[3]);
    for (let i = 2; i >= 0; i--) { grow(n, f, size[i + 1], size[i]); two(`f${i + 1}.u1`, lv(i), loc, size[i]); conv(`f${i + 2}.out`, { add: true }, f, x, [...size[i], ...size[i]], 1, [loc]); two(`f${i + 1}.u2`, x, n, size[i]); }
    const big = size[0].map((a) => a * 2); grow(n, f, size[0], big); conv('f1.out', {}, f, qkv, [...big, ...big], 1); conv('out1', {}, qkv, f, [...big, ...big], 1);
    go(RESIZE(8, true), [f, ...uv.map(w), sc], [...big, W, H, ...uv.map((u) => table.shape[u][1])], [W / 8, H / 8, 8]); go(LAST, [sc, w('out2.w'), w('out2.b'), w('out3.w'), w('out3.b'), out], [W, H, v], [W / 8, H / 8, 1]);
  }
  return {
    get bytes() { return bytes; }, close() { dev.destroy(); pipes.clear(); },
    /** kind: 'p' (336 x 448) | 'l' (448 x 336); pictures: Float32Array [4][3][h][w] */
    async run(kind, pictures, look) {
      const [gw, gh] = kind === 'p' ? [24, 32] : [32, 24], W = gw * 14, H = gh * 14, size = [[gw * 4, gh * 4], [gw * 2, gh * 2], [gw, gh], [gw / 2, gh / 2]], end = W * H * VIEWS * 8; if (lost) throw new Error(lost);
      dev.pushErrorScope('out-of-memory'); dev.pushErrorScope('validation'); let r = null, bad = null;
      try {
        // once for all runs (both shapes need the same sizes): Safari gives destroyed buffers back only when the device goes
        const work = S | IN | OUT; B ||= { x: buf(one, work), n: buf(one, work), y: buf(one, work), loc: buf(one, work), qkv: buf(one * 3, work), f: buf(one * 4, work), sc: buf(Math.max(HEADS * ROWS * ALL * 2, W * H * 64), work), rn: size.map(([a, b]) => buf(a * b * 16 * 8 * VIEWS, work)), out: buf(end, work), back: buf(end, IN | GPUBufferUsage.MAP_READ) }; B.kind = kind;
        dev.queue.writeBuffer(B.f, 0, pictures); go(PATCH, [B.f, w('patch.w'), w('patch.b'), w(kind + '.pos'), B.x], [gw, gh], [T / 8, C4 / 8, VIEWS]); await flush(); await look?.('patch', B);
        for (let i = 0; i < 12; i++) {
          if (i === 4) for (let v = 0; v < VIEWS; v++) copy(w('cam').buffer, w('cam').offset + v * C4 * 8, B.x, v * T * C4 * 8, C4 * 8);
          await block(i); await look?.('block' + i, B); if (i >= 4 && i % 2 === 0) copy(B.x, 0, B.loc, 0, one);
          if (i >= 5 && i % 2 === 1) { level((i - 5) / 2, gw, gh); await flush(); await look?.('level' + (i - 5) / 2, B); }
        }
        for (let v = 0; v < VIEWS; v++) { picture(v, size, W, H); await flush(); }
        const { back } = B; copy(B.out, 0, back, 0, end); await flush(); await back.mapAsync(GPUMapMode.READ); const all = new Float32Array(back.getMappedRange()); r = { depth: all.slice(0, end / 8), conf: all.slice(end / 8) }; back.unmap();
      } catch (e) { bad = e; try { pass?.end(); } catch { /* it is gone already */ } }
      const errors = await Promise.all([dev.popErrorScope(), dev.popErrorScope()]).catch(() => []); pass = enc = null; slot = 0;
      const e = errors.find(Boolean); if (e || bad) throw new Error(e ? 'GPU: ' + e.message : bad.message); return r;
    },
  };
}
