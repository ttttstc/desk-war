// The live camera: 8th Wall's engine finds the phone in space, this file turns it into a table world for the game.
//   import { createAR, preload } from './ar.js';   preload({ base }) at page load: engine and depth model come down, nothing is asked
//   in the tap:  const motion = globalThis.DeviceMotionEvent?.requestPermission?.();      // first line of the tap, before any await (iOS)
//                const ar = await createAR({ canvas, gl, base, motion, onStatus });  ar.onFrame = (f) => {...};  await ar.start();
// World: right-handed, y up, the table is y = 0 from the moment ar.table.found is true. The unit is close to a metre, not a metre: ar.unitsPerMetre is the estimate.
import { ArError, V, LightMeter, coverCrop, projectionFor, uvFor, rayToTable, quatMul, quatRotate, quatConj, quatFromTo, mat4FromPose } from './arcommon.js';
import { LiveCover } from './live-cover.js';
import { Lock, picture, poseOf, quatOf, compose, invert, expR, logR, twist } from './lock.js';

export const ENGINE = new URL('../vendor/xr.js', import.meta.url).href;
const now = () => performance.now(), nap = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (a) => Float64Array.from(a).sort()[a.length >> 1];

let engine = null, modelP = null, beat = 0;                    // beat: when the scan's helper last said anything
function loadEngine(url = ENGINE) {
  return (engine ||= new Promise((ok, no) => {
    if (globalThis.XR8) return ok(globalThis.XR8);
    const s = document.createElement('script'), late = setTimeout(() => no(new ArError('engine-failed', 'the tracking engine did not load in time')), 45000);
    window.addEventListener('xrloaded', () => { clearTimeout(late); ok(globalThis.XR8); }, { once: true });
    s.src = url; s.async = true; s.crossOrigin = 'anonymous'; s.dataset.preloadChunks = 'slam'; s.onerror = () => { clearTimeout(late); no(new ArError('engine-failed', 'the tracking engine did not load')); }; document.head.append(s);
  }).catch((e) => { engine = null; throw e; }));
}
/** scan.worker.js at work: { ask(message) -> answer, close() } once it has answered its first message */
const helper = (src, first, note) => new Promise((ok, no) => {
  let n = 0; const w = new Worker(src, { type: 'module' }), wait = new Map(), me = { note, thread: 'worker', close: () => w.terminate() }, fail = (e) => { for (const q of wait.values()) q.no(e); wait.clear(); no(e); };
  w.onerror = (e) => fail(new Error('worker: ' + (e.message || 'did not start')));
  w.onmessage = ({ data: d }) => { beat = now(); if (d.progress) { me.note?.(d.progress); return; } const q = wait.get(d.id); wait.delete(d.id); if (d.error) q?.no(new Error(d.error)); else q?.ok(d.ok); };
  me.ask = (m, move = []) => new Promise((ok2, no2) => { wait.set(++n, { ok: ok2, no: no2 }); w.postMessage({ ...m, id: n }, move); });
  me.ask(first).then((r) => { me.info = r; ok(me); }, no);
});
const workerUrl = () => new URL('./scan.worker.js', import.meta.url).href, viaBlob = () => URL.createObjectURL(new Blob([`import ${JSON.stringify(workerUrl())};`], { type: 'text/javascript' }));
/** the scan's worker with the depth model in it, loaded once; where the worker or the model in it does not start, the same code runs on the page */
function loadModel(base, onProgress) {
  return (modelP ||= (async () => {
    let gpu = null; try { gpu = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }); } catch { /* none */ }
    const fast = !!gpu, url = workerUrl(), load = { op: 'load', base: new URL(base + 'lib/', location.href).href, model: fast }; let bad = null; beat = now();
    const open = (src) => helper(src, load, onProgress);
    const good = (h) => { if (h.info.backend || !fast) return h; h.close(); bad = h; throw new Error('no model in the worker: ' + h.info.why); };
    try { return good(await open(url)); } catch (e) { console.warn('ar: worker by address failed:', e.message); }
    if (!bad) try { return good(await open(viaBlob())); } catch (e) { console.warn('ar: no worker, the scan runs on the page:', e.message); }
    const { ops, listenTo } = await import('./scan.worker.js'), me = { note: onProgress, thread: 'page', close() {}, ask: (m) => ops[m.op]({ ...m, rest: 8 }) }; listenTo((p) => { beat = now(); me.note?.(p); }); me.info = await ops.load(load); if (bad && !me.info.backend && bad.info.why !== me.info.why) me.info.why = bad.info.why + ' / ' + me.info.why; return me;
  })().catch((e) => { console.warn('ar: the scan has no helper, the table will be flat', e); modelP = null; return null; }));
}
/** the model is needed for a second or two: its helper goes at once, with all its memory, and comes back with the next scan */
function dropModel(help) { help?.close(); modelP = null; }
export function preload({ base = './', engineUrl, model = true, onProgress } = {}) { return Promise.all([loadEngine(engineUrl), model ? loadModel(base, onProgress) : null]); }

/** iOS asks for motion only inside a tap: call it (or pass its promise as `motion`) before the first await. Resolves true / false. */
export async function askMotion() {
  const M = globalThis.DeviceMotionEvent, O = globalThis.DeviceOrientationEvent; if (!M && !O) return false;
  try { for (const E of [M, O]) if (E?.requestPermission && await E.requestPermission() !== 'granted') return false; return true; } catch (e) { console.warn('ar: motion', e); return false; }
}

// The engine knows a phone's lens by its screen size. These have the same 24 mm lens as the iPhone 15 Pro but are newer than its list, where it would take a lens 13 % too long.
const LENS24 = new Set(['402x874', '440x956', '420x912']), AS = [393, 852];

export async function createAR({ canvas, gl = null, base = './', motion = null, onStatus = () => {}, engineUrl = ENGINE, near = .01, far = 100, anyDevice = false, lens = null, alone = false, skip = true, model = true }) {
  if (!globalThis.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new ArError('unsupported', 'this browser gives no camera to the page');
  const XR8 = await loadEngine(engineUrl); if (model) loadModel(base, (p) => onStatus({ state: 'model', ...p }));
  if (!anyDevice && !XR8.XrDevice.isDeviceBrowserCompatible({ allowedDevices: XR8.XrConfig.device().MOBILE })) throw new ArError('unsupported', 'tracking needs a phone or a tablet');
  gl = gl || canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  const H0 = .5, meter = new LightMeter(), off = [];
  let cw = canvas.width, ch = canvas.height, running = false, started = null, lensLong = 0, last = null, video = null, lockQ = [0, 0, 0, 1], lockP = [0, 0, 0], raw = null, look = 0, begun = 0, texFirst = true;
  let up = null, planeT = 0, seen = new Map(), scan = null, upm = 1, mag = 1, grab = null, frameNo = 0, lit = 0, lost = 0;
  const f = { position: [0, 0, 0], quaternion: [0, 0, 0, 1], projection: new Float32Array(16), cameraTexture: null, textureSize: [0, 0], uv: new Float32Array(9), tracking: 'init', light: meter.value, time: 0, index: 0, repeat: false };
  const say = (state, o = {}) => { try { onStatus({ state, ...o }); } catch (e) { console.error(e); } };
  const toWorld = (p) => V.add(quatRotate(lockQ, p), lockP);

  // ---------------------------------------------------------------- small pictures of the camera, read back without a stall
  const P = {}, VS = '#version 300 es\nout vec2 v; uniform float flip; void main(){ vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); v = p * .5 + .5; if (flip > .5) v.y = 1. - v.y; gl_Position = vec4(p, 0., 1.); }',
    BOX = 'vec3 b(vec2 v){ return (texture(t, v + s * vec2(-1., -1.)).rgb + texture(t, v + s * vec2(1., -1.)).rgb + texture(t, v + s * vec2(-1., 1.)).rgb + texture(t, v + s).rgb) * .25; } ', FS = {
      small: BOX + 'void main(){ o = vec4(b(v), 1.); }',
      grey: 'uniform vec2 z; ' + BOX + 'float l(float k){ return dot(b(vec2((floor(gl_FragCoord.x) * 4. + k + .5) * z.x, v.y)), vec3(.299, .587, .114)); } void main(){ o = vec4(l(0.), l(1.), l(2.), l(3.)); }' };       // four pixels in one, z: the size of a pixel
  function prog(k) {
    if (P[k]) return P[k]; const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; in vec2 v; out vec4 o; uniform sampler2D t; uniform vec2 s; ' + FS[k])); gl.linkProgram(p); P.vao ||= gl.createVertexArray();
    return (P[k] = { p, t: gl.getUniformLocation(p, 't'), s: gl.getUniformLocation(p, 's'), z: gl.getUniformLocation(p, 'z'), flip: gl.getUniformLocation(p, 'flip') });
  }
  /** runs fn and leaves the graphics state as it was: the page's renderer and the engine share it */
  function aside(fn) {
    const g = (k) => gl.getParameter(k), S = { p: g(gl.CURRENT_PROGRAM), v: g(gl.VERTEX_ARRAY_BINDING), df: g(gl.DRAW_FRAMEBUFFER_BINDING), rf: g(gl.READ_FRAMEBUFFER_BINDING), vp: g(gl.VIEWPORT), at: g(gl.ACTIVE_TEXTURE), pb: g(gl.PIXEL_PACK_BUFFER_BINDING), pa: g(gl.PACK_ALIGNMENT), cm: g(gl.COLOR_WRITEMASK), on: [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST].filter((k) => gl.isEnabled(k)) };
    gl.activeTexture(gl.TEXTURE0); const tx = g(gl.TEXTURE_BINDING_2D), sm = g(gl.SAMPLER_BINDING); gl.bindSampler(0, null); for (const k of S.on) gl.disable(k); gl.colorMask(true, true, true, true); const r = fn();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, S.pb); gl.pixelStorei(gl.PACK_ALIGNMENT, S.pa); gl.bindTexture(gl.TEXTURE_2D, tx); gl.bindSampler(0, sm); gl.activeTexture(S.at); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, S.df); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, S.rf);
    gl.viewport(...S.vp); gl.useProgram(S.p && gl.isProgram(S.p) ? S.p : null); gl.bindVertexArray(S.v); gl.colorMask(...S.cm); for (const k of S.on) gl.enable(k); return r;
  }
  function target(w, h) { const o = { tex: gl.createTexture(), fb: gl.createFramebuffer(), free: [], w, h }; gl.bindTexture(gl.TEXTURE_2D, o.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, o.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.tex, 0); return o; }
  const drop = (o) => { gl.deleteTexture(o.tex); gl.deleteFramebuffer(o.fb); for (const b of o.free) gl.deleteBuffer(b); };
  function paint(kind, tex, B, w, h, W = w) { const q = prog(kind); gl.bindFramebuffer(gl.FRAMEBUFFER, B.fb); gl.viewport(0, 0, w, h); gl.useProgram(q.p); gl.bindVertexArray(P.vao); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(q.t, 0); gl.uniform1f(q.flip, texFirst ? 0 : 1); gl.uniform2f(q.s, .25 / W, .25 / h); gl.uniform2f(q.z, 1 / W, 1 / h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  /** -> a job; done(job) gives its pixels, first row = top: RGBA, or with grey one number a pixel and rows of job.w * 4 pixels, the last ones past the edge */
  const shot = (w, h, info, grey, tex) => {
    const n = grey ? Math.ceil(w / 4) : w, key = (grey ? 'g' : '') + w + 'x' + h, B = (P.sizes ||= {})[key] ||= target(n, h); paint(grey ? 'grey' : 'small', tex, B, n, h, w);
    const pb = B.free.pop() || (() => { const b = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, n * h * 4, gl.STREAM_READ); return b; })();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pb); gl.pixelStorei(gl.PACK_ALIGNMENT, 4); gl.readPixels(0, 0, n, h, gl.RGBA, gl.UNSIGNED_BYTE, 0); const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); return { w: n, h, pb, sync, B, info, t: now() };
  }, shoot = (w, h, info) => aside(() => shot(w, h, info, false, f.cameraTexture));
  const ready = (j) => gl.clientWaitSync(j.sync, 0, 0) !== gl.TIMEOUT_EXPIRED || now() - j.t >= 500;
  function done(j, read = true, into) {                       // into: an old Uint8Array to fill, or null for a new one
    if (read && !ready(j)) return null; gl.deleteSync(j.sync); const n = j.w * j.h * 4, d = read ? (into?.length === n ? into : into === undefined ? new Uint8ClampedArray(n) : new Uint8Array(n)) : null; if (read) { const o = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, j.pb); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, o); } if (read) j.B.free.push(j.pb); else gl.deleteBuffer(j.pb); return d;
  }

  // ---------------------------------------------------------------- held to the table's own picture (lock.js)
  // The engine's place for the phone wanders by centimetres. So after the scan every camera picture is laid on the map of the table, and the place measured in it is the one that
  // counts. X: what has to be done to the engine's world so that the table stands still; where the picture shows too little, X stays. The engine hands out a picture one camera
  // picture before its place (raw.live, then raw.tex). The table does not wait for that: the picture is asked for in small at once and, guessed on from the ones before it, has its own
  // place with the next turn of the screen. Only a picture where the table is not found like this waits for the engine's word.
  let hold = null; const part = (T, k) => { const l = logR(T.R); return { R: expR(l[0] * k, l[1] * k, l[2] * k), p: [T.p[0] * k, T.p[1] * k, T.p[2] * k] }; }, guess = (r) => poseOf(toWorld(r.p), quatMul(lockQ, r.q));
  function holdTo(map, S, key) {
    const m = S.toWorld, c = S.cell, bare = S.stats?.flat ? null : (x, z) => { const a = x - m[12], b = z - m[14], i = Math.round((m[0] * a + m[2] * b - S.origin[0]) / c), j = Math.round((m[8] * a + m[10] * b - S.origin[1]) / c); for (const [e, g] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const u = i + e, v = j + g; if (u < 0 || v < 0 || u >= S.nx || v >= S.nz || !S.mask[v * S.nx + u] || S.height[v * S.nx + u] > 0) return false; } return true; };
    const v = map.views[map.views.length - 1]; hold = { reference: map, lock: new Lock(map, { unit: upm, ground: bare }), X: compose(poseOf(v.p, v.q), invert(guess(key))), off: [0, 0, 0], tall: map.pictures[0].h >= map.pictures[0].w, queue: [], placed: new Map(), now: null, past: [], miss: 0, ease: null, ms: [], n: 0, lost: 0 };
  }
  function letGo(keep = true) {
    const h = hold; if (!h) return; hold = null; h.help?.then?.((q) => q?.close()); f.shot = null; for (const q of h.queue) if (q.job) done(q.job, false);
    if (keep) { const L = compose(h.X, poseOf(lockP, lockQ)); lockQ = quatOf(L); lockP = V.sub(L.p, h.off); }       // the engine goes on alone from where the table was last seen
  }
  /** the next picture of the camera, asked for in small */
  function ask(h, tex, t, n, own = false) {
    const k = 672 / Math.max(raw.w, raw.h), w = Math.round(raw.w * k), l = Math.round(raw.h * k); h.queue.push({ tex, t, own, n, k, w, l, big: [raw.w, raw.h], E: null, C: null, pic: null, job: aside(() => shot(w, l, null, true, tex)) }); while (h.queue.length > 4) { const q = h.queue.shift(); if (q.job) done(q.job, false); }
  }
  // A table that is held well does not wait for the engine: its pictures go straight from the video to the table's map and the screen, one camera picture sooner than the engine hands them out, and the engine
  // follows with every second one, on a turn of the screen that brings no picture. The first one that is not found on the map, and for a second everything comes from the engine again.
  const ring = []; const steady = (h) => skip && h.miss === 0 && h.past.length > 2 && now() - h.past[h.past.length - 1].t < 110 + h.lag && h.on > 45 && h.lock.miss === 0 && now() - (h.rough || 0) > 1000 && video?.videoWidth === raw.w && video.videoHeight === raw.h;
  function pass(h) {
    let o = ring.find((e) => e !== h.now?.tex && !h.queue.some((q) => q.tex === e)); aside(() => {
      const keep = [gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, gl.UNPACK_COLORSPACE_CONVERSION_WEBGL].map((k) => [k, gl.getParameter(k)]); if (!o) { ring.push(o = gl.createTexture()); gl.bindTexture(gl.TEXTURE_2D, o); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
      gl.bindTexture(gl.TEXTURE_2D, o); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video); for (const [k, v] of keep) gl.pixelStorei(k, v);
    }); h.passed = (h.passed || 0) + 1; h.asked = shotNo; ask(h, o, taken || now(), shotNo, true);
  }
  /** where the phone went on to since the last measured picture */
  const ahead = (h, t) => { const n = h.past.length, a = h.past[n - 2], b = h.past[n - 1]; return a && t - b.t < 130 && b.t - a.t < 130 && b.t > a.t ? compose(b.C, part(compose(invert(a.C), b.C), (t - b.t) / (b.t - a.t))) : null; };
  /** a small picture that is back -> its own place, or null. Without the engine's word (q.E) only a guess that fits counts */
  function settleBy(h, q) {
    const L = h.lock, early = !q.E, miss = L.miss, go = early ? ahead(h, q.t) : compose(h.X, q.E), failed = () => { q.tried = true; if (q.own) { h.rough = now(); h.asked = Math.min(h.asked, q.n - 1); } return null; }; if (!go) { if (q.own) { done(q.job, false); q.job = null; return failed(); } return null; }
    if (!q.pic) { const old = h.spare; h.spare = null; q.pic = picture(done(q.job, true, old?.L[0].g || null), q.job.w * 4, q.l, [L.K[0], L.K[0], q.w / 2, q.l / 2], old); q.job = null; }
    const same = (q.l >= q.w) === h.tall, a = h.past[0], b = h.past[h.past.length - 1], tw = same && a && b.t - a.t > 20 && b.t - a.t < 250 ? twist(a.C, b.C, (b.t - a.t) / 1000) : null; let r = L.track(q.pic, go, tw);
    if (!r && early) { L.miss = miss; h.early = (h.early || 0) + 1; if (q.own) { h.spare = q.pic; q.pic = null; } return failed(); } if (!r && b && q.t - b.t < 300) r = L.track(q.pic, b.C, tw);      // the engine itself may have jumped
    if (r && h.cover) {
      try { h.cover.observe(q.pic,r,q.t,h.sendCover); }
      catch (error) { h.cover = null; console.warn('实物变化识别已暂停',error.message); }
    }
    h.spare = q.pic.kept ? null : q.pic; q.pic = null; h.on = r?.on || 0; h.px = r?.px || 0; h.n++; if (r) { if (h.now && h.miss > 1) h.back = q.E ? compose(h.X, q.E) : h.now.C; q.C = r.C; if (q.E) h.X = compose(r.C, invert(q.E)); h.miss = 0; if (!(q.t <= b?.t)) h.past.push({ C: r.C, t: q.t }); if (h.past.length > 3) h.past.shift(); } else { h.miss++; h.lost++; if (h.miss > 3) h.past.length = 0; q.gone = true; }
    if (L.grew) { L.grew = false; mend(h); } return r && r.C;
  }
  /** every turn of the screen: the pictures that are back get their place, the newest one is shown; f = what the eye sees at this moment */
  function measure(h, fresh, t) {
    const t0 = now(); let show = null; if (fresh) { const E = guess(raw), C = h.placed.get(raw.n), q = h.queue.find((e) => e.n === raw.n); if (C) h.X = compose(C, invert(E)); else if (q) { q.E = E; if (!q.pic && !ready(q.job)) { h.late = (h.late || 0) + 1; show = q; } } else h.none = (h.none || 0) + 1; if (!direct && raw.live && raw.no > (h.asked || 0)) { h.asked = raw.no; ask(h, raw.live, raw.at, raw.no); } }
    for (const q of [...h.queue]) if (!q.C && !q.gone && (q.E || !q.tried) && (q.pic || ready(q.job))) { const C = settleBy(h, q); if (C) { h.placed.set(q.n, C); if (h.placed.size > 12) h.placed.delete(h.placed.keys().next().value); } if ((C || q.gone) && !(q.n <= h.now?.n) && !(q.n <= show?.n)) show = q; }
    if (show && !(show.n <= h.now?.n)) see(h, show, show.C || compose(h.X, show.E), t); h.queue = h.queue.filter((q) => !(q.C || q.gone || q.own && q.tried)); if (!h.now) see(h, { tex: raw.tex, t: raw.t, n: 0, big: [raw.w, raw.h] }, compose(h.X, guess(raw)), t);
    const D = at(h, t), P = h.now.C; f.position = V.sub(D.p, h.off); f.quaternion = quatOf(D); (f.shot ||= {}).position = V.sub(P.p, h.off); f.shot.quaternion = quatOf(P); f.cameraTexture = h.now.tex; f.textureSize = h.now.big; f.time = h.now.t / 1000; f.index = h.now.n; f.tracking = h.miss > 4 && lost > 4 ? 'limited' : 'normal'; if (!f.repeat) lay(); if (fresh || show) { h.ms.push(now() - t0); if (h.ms.length > 90) h.ms.shift(); }
  }
  /** this picture is the one on the screen from now on */
  function see(h, q, C, t) {
    const S = h.now, was = S && at(h, t); if (S && h.back) h.ease = { T: compose(h.back, invert(C)), t: q.t }; h.back = null;                 // found again after a while: things glide back, they do not jump
    if (h.ease) { const k = Math.exp(-(q.t - h.ease.t) / 120); if (k < .02) h.ease = null; else C = compose(part(h.ease.T, k), C); }
    const far = C.p[1] / Math.max(.3, C.R[5]), size = (D) => (Math.hypot(...logR(D.R)) + Math.hypot(...D.p) / far) * h.lock.K[0]; if (S && !h.ease) { const D = compose(invert(S.C), C), k = Math.min(1, .4 + size(D) / 2); if (k < 1) C = compose(S.C, part(D, k)); }      // a phone held still must not shiver; a moving one is followed at once
    const dt = S ? q.t - S.t : 0; let v = null; if (dt > 5 && dt < 160 && !h.ease) { const D = compose(invert(S.C), C), l = logR(D.R); v = [...l, ...D.p].map((x, i) => x / dt * .75 + (S.v ? S.v[i] : x / dt) * .25); }
    const late = t - q.t; h.lag = h.lag == null || Math.abs(late - h.lag) > 150 ? late : h.lag + (late - h.lag) * .08; h.now = { C, v, t: q.t, n: q.n, tex: q.tex, big: q.big }; h.fix = null; h.view = { w: q.big[0], h: q.big[1] };
    if (was) { const T = compose(was, invert(at(h, t))); if (size(T) < 24) h.fix = { T, t }; }
  }
  /** Where the eye is at the time t. The camera gives 24 to 30 pictures a second, the screen shows 60: in between the phone goes on the way it went, and render.js moves the last picture along (f.shot is where that one
   *  was taken), so the table and what drives on it stay one. What a guess got wrong runs out in the next few turns of the screen. */
  function at(h, t) {
    const S = h.now; let d = Math.max(-30, t - S.t - h.lag); if (d > 40) d = 40 + 30 * (1 - Math.exp((40 - d) / 30)); let C = S.C; if (S.v) { const v = S.v, w = Math.hypot(v[0], v[1], v[2]) * Math.abs(d); if (w > .045) d *= .045 / w; C = compose(C, { R: expR(v[0] * d, v[1] * d, v[2] * d), p: [v[3] * d, v[4] * d, v[5] * d] }); }
    if (h.fix) { const k = Math.exp((h.fix.t - t) / 50); if (k < .01) h.fix = null; else C = compose(part(h.fix.T, k), C); } return C;
  }
  const lay = () => { const v = hold.view; if (!v) return; const c = coverCrop(v.w, v.h, cw, ch), l = hold.lock.K[0] * Math.max(v.w, v.h) / 672; projectionFor([l, l, v.w / 2, v.h / 2], c, near, far, f.projection); uvFor(c, v.w, v.h, texFirst, f.uv); };
  /** the map has a new side: its helper puts all of it right again, some tenths of a second away from the page */
  async function mend(h) {
    if (h.busy) { h.more = true; return; } h.busy = true; h.help ||= helper(workerUrl(), { op: 'load' }).catch(() => helper(viaBlob(), { op: 'load' })).catch((e) => { console.warn('ar: no helper for the map', e.message); return null; });
    try { do { h.more = false; const w = await h.help; if (!w || hold !== h) return; const r = await w.ask({ op: 'refine', map: h.lock.forRefine() }); if (hold !== h) return; if (r) { h.lock.take(r); h.mended = (h.mended || 0) + 1; } } while (h.more); } catch (e) { console.warn('ar: the map stays as it is', e.message); } finally { h.busy = false; }
  }

  // ---------------------------------------------------------------- where the table is, from the engine's own points
  function points(list) {
    const t = now(); for (const p of list) { let e = seen.get(p.id); if (!e) seen.set(p.id, (e = { x: 0, y: 0, z: 0, n: 0, t })); const k = Math.max(1 / ++e.n, .1); e.x += (p.position.x * mag - e.x) * k; e.y += (p.position.y * mag - e.y) * k; e.z += (p.position.z * mag - e.z) * k; e.t = t; e.c = p.confidence; }
    if (seen.size > 1500) for (const [k, e] of seen) if (t - e.t > 4000) seen.delete(k);
  }
  /** the level with the most points near the middle of the view, then a slightly tilted plane through them (the points are too rough for the tilt: gravity gives it) */
  function plane(least = 30, near = 20) {
    const E = [...seen.values()].filter((e) => e.n >= 4); if (E.length < least || !raw) return null; const H = raw.p[1], d = quatRotate(raw.q, [0, 0, -1]); if (d[1] > -.17) return null;
    const c = V.add(raw.p, V.scale(d, H / -d[1])), w = (e) => (1 / (1 + ((e.x - c[0]) ** 2 + (e.z - c[2]) ** 2) / (.8 * H) ** 2)) * Math.min(1, e.n / 10), b = .02 * H;
    let y = 0, best = -1; for (let q = -.35 * H; q < .7 * H; q += b / 2) { let s = 0; for (const e of E) { const r = (e.y - q) / (1.5 * b); s += w(e) * Math.exp(-r * r); } s *= q > -.15 * H && q < .15 * H ? 1.25 : 1; if (s > best) { best = s; y = q; } }
    let A = 0, B = 0, C = y, n = 0;
    for (let it = 0; it < 8; it++) {
      const M = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]; n = 0; let W = 0;
      for (const e of E) { const X = (e.x - c[0]) / H, Z = (e.z - c[2]) / H, r = e.y - (A * X + B * Z + C), k = w(e) / (1 + (r / b) ** 2) ** 2; if (Math.abs(r) < 2 * b) n++; W += k; const v = [X, Z, 1, e.y]; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) M[i][j] += k * v[i] * v[j]; }
      M[0][0] += .15 * W; M[1][1] += .15 * W;                // gravity is right to a degree or so: the tilt has to be earned
      for (let i = 0; i < 3; i++) { const p = M[i][i] || 1e-9; for (let j = 0; j < 3; j++) if (j !== i) { const q = M[j][i] / p; for (let k = i; k < 4; k++) M[j][k] -= q * M[i][k]; } } A = M[0][3] / M[0][0]; B = M[1][3] / M[1][1]; C = M[2][3] / M[2][2];
    }
    if (n < near) return null; return { point: [c[0], C, c[2]], normal: V.norm([-A / H, 1, -B / H]), n };
  }
  function settle(p) { setPlane({ ...p, normal: [0, 1, 0] }); api.table.found = true; api.table.points = p.n; up = p; f.position = toWorld(raw.p); f.quaternion = quatMul(lockQ, raw.q); say('table', { ...api.table }); }
  const setPlane = (p) => {                                  // the table becomes y = 0; x and z stay where they were
    const q = quatFromTo(p.normal, [0, 1, 0]), at = toWorld(p.point), n = quatRotate(q, p.point); lockQ = q; lockP = [api.table.found ? at[0] - n[0] : 0, -n[1], api.table.found ? at[2] - n[2] : 0]; if (!api.table.found) lockP = [-n[0], -n[1], -n[2]];
  };

  // ---------------------------------------------------------------- metres, from the phone's own accelerometer
  const imu = []; const onMotion = (e) => { const a = e.acceleration; if (a && a.x != null) { imu.push([now(), a.x, a.y, a.z]); if (imu.length > 1500) imu.splice(0, 500); } };
  /** The path's second difference over a time T is the acceleration weighted with a triangle: one factor makes them equal (read off the sensor's side, the path is the noisier one). Its sign is the browser's habit, not ours. */
  function metres(path) {
    if (path.length < 60 || imu.length < 120) return null; const T = 350, dt = 20, t0 = path[0].t, t1 = path[path.length - 1].t, n = Math.floor((t1 - t0) / dt); let best = null;
    const P0 = [], Q0 = []; for (let i = 0, k = 0; i < n; i++) { const t = t0 + i * dt; while (k < path.length - 2 && path[k + 1].t < t) k++; const a = path[k], b = path[k + 1], u = Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t || 1))); P0.push(V.add(V.scale(a.p, 1 - u), V.scale(b.p, u))); Q0.push(u < .5 ? a.q : b.q); }
    for (let lag = -60; lag <= 160; lag += 20) {               // the picture is later than the sensors
      const A = []; for (let i = 0, k = 0; i < n; i++) { const t = t0 + i * dt - lag; while (k < imu.length - 2 && imu[k + 1][0] < t) k++; const m = imu[k]; A.push(quatRotate(Q0[i], [m[1], m[2], m[3]])); }
      const K = T / dt | 0, X = [], Y = []; for (let i = K; i < n - K; i += 2) { const d = [0, 0, 0], a = [0, 0, 0]; for (let c = 0; c < 3; c++) d[c] = P0[i + K][c] - 2 * P0[i][c] + P0[i - K][c]; for (let j = -K; j <= K; j++) { const w = (K - Math.abs(j)) * (dt / 1000) ** 2; for (let c = 0; c < 3; c++) a[c] += w * A[i + j][c]; } X.push(d); Y.push(a); }
      if (X.length < 40) return null; let sxy = 0, sxx = 0, syy = 0; for (let c = 0; c < 3; c++) { let mx = 0, my = 0; for (let i = 0; i < X.length; i++) { mx += X[i][c]; my += Y[i][c]; } mx /= X.length; my /= X.length; for (let i = 0; i < X.length; i++) { const x = X[i][c] - mx, y = Y[i][c] - my; sxy += x * y; sxx += x * x; syy += y * y; } }
      const r = Math.abs(sxy) / Math.sqrt(sxx * syy + 1e-12), k = syy / (Math.abs(sxy) + 1e-12); if (!best || r > best.r) best = { r, k, lag };
    }
    return best;                                             // k: metres in one unit
  }

  // ---------------------------------------------------------------- one frame of the engine
  function update({ frameStartResult: F, processCpuResult }) {
    const r = processCpuResult.reality, tex = r?.realityTexture || F.cameraTexture; if (!r || !tex || !running) return;      // the picture this place belongs to; F.cameraTexture is already the next one
    const w = F.textureWidth, h = F.textureHeight, crop = coverCrop(w, h, cw, ch);
    if (!lensLong || f.textureSize[0] !== w || f.textureSize[1] !== h) { const c0 = coverCrop(w, h, look.w, look.h); if (!lensLong) { lensLong = r.intrinsics[5] * c0.h / 2 / Math.max(w, h); } }
    const fl = (lens || lensLong) * Math.max(w, h); raw = { p: [r.position.x * mag, r.position.y * mag, r.position.z * mag], q: [r.rotation.x, r.rotation.y, r.rotation.z, r.rotation.w], t: runs[0]?.t ?? now(), n: runs[0]?.n ?? 0, at: runs[1]?.t ?? now(), no: runs[1]?.n ?? 0, K: [fl, fl, w / 2, h / 2], w, h, tex, live: F.cameraTexture };
    if (raw.q[3] < 0) raw.q = raw.q.map((v) => -v);
    f.repeat = false; frameNo++;
    if (!hold) { f.position = toWorld(raw.p); f.quaternion = quatMul(lockQ, raw.q); f.cameraTexture = tex; f.textureSize = [w, h]; projectionFor(raw.K, crop, near, far, f.projection); uvFor(crop, w, h, texFirst, f.uv); f.time = now() / 1000; f.index = frameNo; }
    const d = quatRotate(raw.q, [0, 0, -1]), down = -d[1], ok = r.trackingStatus === 'NORMAL'; lost = ok ? 0 : lost + 1; if (!hold) f.tracking = api.table.found ? (lost > 4 ? 'limited' : 'normal') : ok ? 'normal' : 'init';
    {
      if (r.worldPoints?.length && !scan?.closed && !hold) points(r.worldPoints);
      // The engine's first guess of the space is "a floor under the camera". Seen from the side a table gives it a wrong space, so it starts again once the phone looks down.
      if (!api.table.found) {
        if (!begun) begun = f.time; if (down > .5) { look.down = (look.down || 0) + 1; if (look.down === 8 && look.bad) { XR8.XrController.recenter(); seen.clear(); look.bad = false; begun = f.time; } } else { if (down < .42) look.bad = true; look.down = 0; }
        api.hint = down < .42 ? 'look-down' : 'move'; if (frameNo % 6 === 0 && !look.bad && f.time - begun > .7) { const p = plane(); if (p) planeT++; else planeT = 0; if (p && (planeT > 2)) settle(p); }
        if (frameNo % 15 === 0) say('find', { hint: api.hint });
      }
      if (scan) sweep(down);
    }
    last = f;
  }
  function render() {
    if (!running || !last || !f.cameraTexture) return; if (grab) { const d = done(grab); if (d) { grab.info(d); grab = null; } }
    if (!f.repeat && !grab && now() - lit > 400) { lit = now(); grab = shoot(16, 16, (d) => meter.pixels(d)); }
    f.show = turn + Math.ceil((now() - turn + 3) / 16.67) * 16.67; if (hold) measure(hold, !f.repeat, f.show); try { api.onFrame(f); } catch (e) { if (!render.told) { render.told = true; console.error('ar: onFrame', e); } }
  }

  // ---------------------------------------------------------------- the loop
  // Safari's video never says "nothing new", so the engine left to itself works through every picture of the camera twice, and everything else waits for it. Here it runs once a picture;
  // the turns of the screen in between belong to the game. A browser that does not tell when a picture came gets the engine with every turn, as before.
  let turn = 0, next = 0, came = 0, used = 0, heard = 0, taken = 0, watched = null, resting = false, direct = false, ran = 0, shotNo = 0; const runs = [];
  function watch(v) {
    if (!v?.requestVideoFrameCallback || v === watched) return; watched = v; came = used = ran = 0;
    const cb = (_, m) => { if (watched !== v) return; came++; shotNo++; heard = now(); taken = m.captureTime || m.presentationTime || heard; if (Math.abs(heard - taken) > 400) taken = heard; v.requestVideoFrameCallback(cb); }; v.requestVideoFrameCallback(cb);
  }
  /** one step of the engine. It takes the video's picture of this moment, hands it out (cameraTexture) with the next step and its place (realityTexture) with the one after that: runs = the last three it took */
  function step() { if (runs.push({ n: shotNo, t: taken || now() }) > 3) runs.shift(); ran = came; XR8.runPreRender(Date.now()); XR8.runRender(); XR8.runPostRender(); }
  function loop(t) {
    if (!running) return; next = requestAnimationFrame(loop); if (resting) return; watch(video); turn = Math.min(t, now()); const blind = came < 5 || now() - heard > 250, fresh = blind || came !== used; if (blind) { taken = 0; shotNo++; }
    direct = !blind && !!hold && steady(hold); used = came; if (direct && fresh) pass(hold);
    if (direct ? came - ran > (fresh ? 2 : 1) : fresh) step(); else if (hold || (api.table.found && !scan)) { f.repeat = true; render(); }
  }

  // ---------------------------------------------------------------- the sweep
  const NEED = 12;
  function sweep(down) {
    const s = scan, H = Math.max(.05, f.position[1]), t = now(); s.path.push({ p: raw.p, q: raw.q, t: raw.t }); for (const j of s.jobs) if (j.job) { const d = done(j.job); if (d) { j.rgba = d; j.job = null; } } if (s.closed) return;
    const l = s.jobs[s.jobs.length - 1], e = s.jobs.length ? V.len(V.sub(raw.p, l.raw.p)) / H + .45 * 2 * Math.acos(Math.min(1, Math.abs(l.raw.q.reduce((a, v, i) => a + v * raw.q[i], 0)))) : 9, pr = s.prev, slow = pr ? V.len(V.sub(raw.p, pr.p)) / H / Math.max(.01, (raw.t - pr.t) / 1000) < 1.1 : true; s.prev = raw;
    if (f.tracking === 'normal' && down > .3 && e > .085 && t - (s.at || 0) > 260 && slow && s.jobs.length < 16) { const k = 672 / Math.max(raw.w, raw.h), w = Math.round(raw.w * k), h = Math.round(raw.h * k); s.at = t; s.jobs.push({ raw, w, h, k, at: s.path.length - 1, rgba: null, job: shoot(w, h, null) }); const c = rayToTable(f, .5, .5); if (c) s.mid.push(c); }
    const n = s.jobs.length, p = Math.min(1, n / NEED); s.cb({ progress: p, keyframes: n, hint: down < .3 ? 'look-down' : !slow ? 'slower' : n < NEED ? 'move' : 'done' });
  }
  function flat(center, half, cell, why) {                   // the plane alone: everything the camera saw is table
    const nx = Math.round(half * 2 / cell), nz = nx, height = new Float32Array(nx * nz), mask = new Uint8Array(nx * nz), confidence = new Float32Array(nx * nz), J = scan?.jobs || [], o = -half + cell / 2, views = J.map((j) => ({ p: toWorld(j.raw.p), q: quatConj(quatMul(lockQ, j.raw.q)), K: j.raw.K, w: j.raw.w, h: j.raw.h }));
    if (last && !views.length) views.push({ p: f.position, q: quatConj(f.quaternion), K: raw.K, w: raw.w, h: raw.h });
    for (let j = 0, i = 0; j < nz; j++) for (let a = 0; a < nx; a++, i++) { const X = [center[0] + o + a * cell, 0, center[2] + o + j * cell]; let n = 0; for (const v of views) { const c = quatRotate(v.q, V.sub(X, v.p)); if (c[2] > -.02) continue; const u = v.K[2] - v.K[0] * c[0] / c[2], w = v.K[3] + v.K[1] * c[1] / c[2]; if (u > 0 && w > 0 && u < v.w && w < v.h) n++; } mask[i] = n ? 1 : 0; confidence[i] = Math.min(1, n / 4) * .3; }
    return { toWorld: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, center[0], 0, center[2], 1], cell, nx, nz, origin: [o, o], height, mask, confidence, unitsPerMetre: upm, stats: { flat: true, why, frames: J.length } };
  }

  /** the sweep is over: its pictures and places, the level of the table, and about how long a metre is */
  async function swept(patience) {
    const s = scan || { jobs: [], path: [], mid: [] }; s.closed = true; const t0 = now(); while (s.jobs.some((j) => j.job) && now() - t0 < 1500 && running) await nap(16);
    const p = plane(); if (p) setPlane({ ...p, normal: [0, 1, 0] }); const H = median(s.path.length ? s.path.map((e) => toWorld(e.p)[1]) : [Math.max(.05, f.position[1])]);
    const m = metres(s.path); api.scale = m; let k = m && m.r > .7 ? m.k : .5 / H; k = Math.max(.18 / H, Math.min(1.5 / H, k)); const J = s.jobs.filter((j) => j.rgba);
    // a phone that lost its GPU never answers: give up when the helper has been silent for so long, not when it is slow
    const soon = (p, w) => { let id; beat = now(); return Promise.race([p, new Promise((_, no) => { id = setInterval(() => now() - beat > patience * 1000 && no(new Error(w)), 500); })]).finally(() => clearInterval(id)); };
    const moving = (j) => { const a = s.path[Math.max(0, j.at - 2)], b = s.path[Math.min(s.path.length - 1, j.at + 2)], dt = (b.t - a.t) / 1000; return dt > .02 ? twist(guess(a), guess(b), dt) : null; };       // how the phone went when it took this picture
    return { s, J, H, m, k, soon, frames: J.map((j) => ({ rgba: j.rgba, width: j.w, height: j.h, K: j.raw.K.map((v) => v * j.k), p: toWorld(j.raw.p), q: quatMul(lockQ, j.raw.q), tw: moving(j) })) };
  }

  const pipe = {
    name: 'tablewars', onStart: () => started?.ok(), onUpdate: update, onRender: render,
    onCameraStatusChange: ({ status, video: v }) => { if (v) video = v; if (status === 'failed') started?.no(new ArError('camera-denied', 'the camera did not open')); say('camera', { camera: status }); },
    onException: (e) => { const m = String(e?.message || e?.type || e), c = /permission|denied|notallowed/i.test(m) ? (/motion|orientation|sensor/i.test(m) ? 'motion-denied' : 'camera-denied') : 'engine-failed', x = new ArError(c, m, e); if (started) started.no(x); say('error', { code: c, message: m }); },
  };
  const listen = (t, k, fn) => { t.addEventListener(k, fn); off.push(() => t.removeEventListener(k, fn)); };

  const api = {
    watchCover(surface,tank,send) {
      if (!hold || surface.stats?.flat) return false;
      hold.cover = new LiveCover(surface,tank,hold.reference);
      hold.sendCover = send;
      return true;
    },
    kind: '8thwall', gl, canvas, onFrame: () => {}, hint: 'look-down', table: { found: false, point: [0, 0, 0], normal: [0, 1, 0] },
    get frame() { return last; }, get unitsPerMetre() { return upm; }, get video() { return video; }, get raw() { return raw; }, get held() { return hold && { stat: hold.lock.stat, on: hold.on, px: hold.px, miss: hold.miss, lost: hold.lost, late: hold.late || 0, early: hold.early || 0, passed: hold.passed || 0, none: hold.none || 0, n: hold.n, ms: median(hold.ms.length ? hold.ms : [0]), views: hold.lock.views.length, points: hold.lock.points.length, mended: hold.mended || 0, lens: hold.lock.K[0] / hold.lock.f0 }; },
    async start() {
      if (running) return; const m = motion ? Promise.resolve(motion).then((s) => s === true || s === 'granted' || s === undefined, () => false) : askMotion();
      if (!await m) { motion = null; throw new ArError('motion-denied', 'the page may not read the motion sensors'); } motion = null; listen(window, 'devicemotion', onMotion);
      cw = canvas.width; ch = canvas.height; look = { w: cw, h: ch, bad: false }; lensLong = 0; running = true;
      XR8.XrController.configure({ enableWorldPoints: true, enableLighting: false, disableWorldTracking: false, scale: 'responsive' });
      XR8.XrController.updateCameraProjectionMatrix({ origin: { x: 0, y: H0, z: 0 }, facing: { w: 1, x: 0, y: 0, z: 0 }, cam: { pixelRectWidth: cw, pixelRectHeight: ch, nearClipPlane: near, farClipPlane: far } });
      XR8.clearCameraPipelineModules(); XR8.addCameraPipelineModules([XR8.XrController.pipelineModule(), pipe]);
      const s = [Math.min(screen.width, screen.height), Math.max(screen.width, screen.height)], as = LENS24.has(s.join('x')) && /iPhone/.test(navigator.userAgent), wide = screen.width > screen.height; let own = null;
      if (as) { own = ['width', 'height'].map((k, i) => { try { Object.defineProperty(screen, k, { configurable: true, get: () => AS[wide ? 1 - i : i] }); return k; } catch { return null; } }); }
      try {
        await new Promise((ok, no) => { started = { ok, no }; const late = setTimeout(() => no(new ArError('engine-failed', 'the camera did not start')), 30000); started.ok = () => { clearTimeout(late); ok(); }; started.no = (e) => { clearTimeout(late); no(e); }; XR8.run({ canvas, webgl2: true, ownRunLoop: false, allowedDevices: anyDevice ? XR8.XrConfig.device().ANY : XR8.XrConfig.device().MOBILE, glContextConfig: gl.getContextAttributes() }); next = requestAnimationFrame(loop); });
        const t = now(); while (!last && now() - t < 15000) await nap(16); if (!last) throw new ArError('engine-failed', 'the engine gives no frames');
      } catch (e) { api.stop(); throw e instanceof ArError ? e : new ArError('engine-failed', String(e?.message || e), e); }
      finally { started = null; if (own) for (const k of own) if (k) delete screen[k]; }
    },
    hitTable: (x, y) => (last && api.table.found ? rayToTable(last, x, y) : null),
    /** the player says "here": a bare table gives the engine too few points, so take what there is, or the level the engine itself assumes. false: the phone does not look down */
    placeTable() {
      if (api.table.found) return true; if (!raw) return false; const d = quatRotate(raw.q, [0, 0, -1]); if (d[1] > -.3) return false;
      settle(plane(10, 7) || { point: [raw.p[0] - d[0] * raw.p[1] / d[1], 0, raw.p[2] - d[2] * raw.p[1] / d[1]], normal: [0, 1, 0], n: 0 }); return true;
    },
    /** cb({ progress 0..1, keyframes, hint: 'move' | 'slower' | 'look-down' | 'done' }) on every camera frame */
    startScan(cb = () => {}, { model = true } = {}) { letGo(); if (model) loadModel(base); scan = { cb, jobs: [], path: [], mid: [], t: now() }; seen.clear(); },
    /** Never fails for want of the model: then the table is flat (stats.flat, stats.why; the caller tells the player). May move y = 0 a little: use the surface's toWorld. */
    async finishScan({ half = .6, cell = .004, patience = 45, onProgress = () => {}, two = false } = {}) {
      const { s, J, H, m, k, soon, frames } = await swept(patience); upm = 1 / k;
      const M = s.mid.length ? [median(s.mid.map((c) => c[0])), 0, median(s.mid.map((c) => c[2]))] : rayToTable(f, .5, .5) || [f.position[0], 0, f.position[2]], h = half * upm, c = cell * upm;
      let help = null, S = null, why = '', r = null, tries = 0;
      const fwd = J.length ? quatRotate(quatMul(lockQ, J[J.length >> 1].raw.q), [0, 0, -1]) : null;
      while (!S && tries++ < 2) {                            // the second time with a new helper: the first one may have lost its GPU while the page was away
        let one = null; why = ''; help = null;
        try {
          help = await soon(loadModel(base), 'the depth model did not come in time'); if (!help) throw new Error('no helper'); help.note = (q) => q.stage === 'scan' && onProgress(q.k); if (!help.info.backend) why = help.info.why;
          one = await soon(help.ask({ op: 'build', two, table: { plane: { point: [0, 0, 0], normal: [0, 1, 0] }, center: [...M], halfSize: h, cell: c, unitsPerMetre: upm, facing: fwd }, frames }), 'the scan did not end in time');
        } catch (e) { console.warn('ar: the scan failed', e); why = String(e?.message || e); }
        if (one) { r = one; S = one.surface; why ||= one.why; }
        if (!S) { console.warn('ar: no shape of the table:', why); dropModel(help); if (frames.length < 4 || /no WebGPU/.test(why)) break; } else dropModel(help);
      }
      if (r) { M.splice(0, 3, ...r.center); lockP = V.add(quatRotate(r.q, lockP), r.p); lockQ = quatMul(r.q, lockQ); }
      if (!S) S = flat(M, h, c, why); S.stats = { ...S.stats, tries: Math.min(2, tries), metres: m, camera: +(H * k).toFixed(3), thread: help?.thread, backend: help?.info?.backend, level: r && { ms: r.levelMs, log: r.log } }; scan = null;
      if (two) S.sign = r?.sign || null; if (r?.map && running && !alone) try { holdTo(r.map, S, J[J.length - 1].raw); } catch (e) { console.warn('ar: the engine goes on alone', e); hold = null; } S.stats.held = !!hold; return S;
    },
    /** After a sweep of a table that another phone has scanned: from then on this phone's world is that one's. table: from share.js. -> { ok, why, .. } ; not ok: nothing has changed, sweep once more */
    async join({ surface: S, sign }, { patience = 25 } = {}) {
      const { J, k, soon, frames } = await swept(patience), help = await helper(workerUrl(), { op: 'load' }).catch(() => helper(viaBlob(), { op: 'load' })); let r = null, why = '';
      try { r = await soon(help.ask({ op: 'meet', frames, unit: 1 / k, sign, unit1: S.unitsPerMetre }), 'the second phone did not find itself in time'); why = r.why || ''; } catch (e) { why = String(e?.message || e); } finally { help.close(); } scan = null; const { map, ...rest } = r || {};
      if (!map || !running) return { ...rest, ok: false, why: why || 'not sure', pictures: J.length }; const s = r.s, l = J[J.length - 1].raw; mag *= s; lockP = V.scale(lockP, s); raw = { ...raw, p: V.scale(raw.p, s) }; seen.clear(); upm = S.unitsPerMetre; holdTo(map, S, { p: V.scale(l.p, s), q: l.q }); return { ...rest, ok: true };
    },
    /** the world's origin moves to this point of the table (surfaces given before keep their old place) */
    lockTable(p = [0, 0, 0]) { if (hold) { hold.off = [hold.off[0] + p[0], 0, hold.off[2] + p[2]]; f.position = V.sub(f.position, [p[0], 0, p[2]]); return; } lockP = [lockP[0] - p[0], lockP[1], lockP[2] - p[2]]; if (raw) { f.position = toWorld(raw.p); } },
    recenter() { letGo(); XR8.XrController.recenter(); seen.clear(); api.table.found = false; planeT = 0; begun = 0; look.down = 0; },
    pause() { if (running && !XR8.isPaused()) { resting = true; XR8.pause(); } }, resume() { if (running && XR8.isPaused()) { XR8.resume(); resting = false; } },
    resize(w, h) { cw = w; ch = h; if (hold?.view) lay(); else if (raw) { const c = coverCrop(raw.w, raw.h, w, h); projectionFor(raw.K, c, near, far, f.projection); uvFor(c, raw.w, raw.h, texFirst, f.uv); } },
    stop() { modelP?.then((h) => h?.close()); modelP = null; if (!running) return; running = false; cancelAnimationFrame(next); letGo(false); if (grab) { done(grab, false); grab = null; } for (const o of Object.values(P.sizes || {})) drop(o); P.sizes = {}; for (const o of ring.splice(0)) gl.deleteTexture(o); for (const o of off.splice(0)) o(); try { XR8.stop(); XR8.clearCameraPipelineModules(); } catch (e) { console.warn('ar: stop', e); } video?.srcObject?.getTracks?.().forEach((t) => t.stop()); last = null; watched = null; },
  };
  return api;
}
