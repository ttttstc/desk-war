// Everything heavy of the scan, away from the page's thread, so the camera never waits: the table's height from the keyframes (level.js), then
// the depth model and the height grid (scan.js). ar.js asks { id, op, ... } -> { id, ok | error }, { progress }.
import { createDepthModel, TableScan } from './scan.js';
import { flatGrey, level } from './level.js';
import { mat4FromPose, mat4Mul, quatRotate, V } from './arcommon.js';
import { buildMap, refineMap } from './lock.js';
import { sign, unite } from './meet.js';
import { lightOf } from './light.js';
let model = null, say = () => {};
/** half of the size, grey, without slow light */
function grey(rgba, w, h) {
  const a = w >> 1, b = h >> 1, o = new Uint8ClampedArray(a * b * 4);
  for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) { const i = (y * 2 * w + x * 2) * 4, j = (y * a + x) * 4; for (let c = 0; c < 3; c++) o[j + c] = (rgba[i + c] + rgba[i + 4 + c] + rgba[i + w * 4 + c] + rgba[i + w * 4 + 4 + c]) / 4; }
  return { g: flatGrey(o, a, b), w: a, h: b };
}
/** the same size, grey as it is */
function plain(rgba, w, h) { const o = new Uint8Array(w * h); for (let i = 0, j = 0; i < o.length; i++, j += 4) o[i] = rgba[j] * .299 + rgba[j + 1] * .587 + rgba[j + 2] * .114 + .5; return o; }
export const ops = {
  /** -> { backend } ; backend null = no fast depth model on this phone */
  async load(m) {
    if (!m.model) return { backend: null, why: 'no WebGPU' };
    model?.release(); model = null;
    try { model = await createDepthModel({ modelUrl: m.base, onProgress: (p) => say({ ...p }) }); await model.warm(m.kind || 'p'); return { backend: model.backend }; } catch (e) { model = null; return { backend: null, why: String(e?.message || e) }; }
  },
  /** the map of a running battle put right with the views it has got since */
  refine: ({ map }) => refineMap(map),
  /** this phone's own pictures of a table that another one has scanned: its map, moved into the other one's world (meet.js) */
  meet({ frames, unit, sign: list, unit1 }) { const map = buildMap(frames.map((f) => ({ g: plain(f.rgba, f.width, f.height), w: f.width, h: f.height, K: f.K, p: f.p, q: f.q, tw: f.tw })), { unit }); if (!map) return { map: null, why: 'no map' }; return unite(map, unit, list, unit1) || { map: null, why: 'nothing in common' }; },
  /** frames { rgba, width, height, K, p, q, tw } on a table guessed at y = 0 -> { surface | null, why, q, p (old world -> new, the table at y = 0), center, log, levelMs, map | null: what lock.js holds the battle to } */
  async build({ frames, table, rest = 0, two = false }) {
    const upm = table.unitsPerMetre, c = table.center, t0 = performance.now(), wait = () => (rest ? new Promise((r) => setTimeout(r, rest)) : null); let map = null, views = null;
    // the pictures hold each other best: their own points give the cameras' true places, the lens and the table's plane. Too bare for that: only the height, from the pictures laid on the table
    try { map = buildMap(frames.map((f) => ({ g: plain(f.rgba, f.width, f.height), w: f.width, h: f.height, K: f.K, p: f.p, q: f.q, tw: f.tw })), { unit: upm }); } catch (e) { console.warn('scan: no map', e); }
    if (map) { views = map.views; frames.forEach((f) => { f.K = map.K; }); } else views = frames.map((f) => ({ ...grey(f.rgba, f.width, f.height), K: f.K.map((v) => v / 2), p: f.p, q: f.q }));
    const s = map ? { q: map.q, p: map.p, log: map.log } : views.length > 2 ? await level(views, { center: [c[0], c[2]], half: table.halfSize * .8, upm, rest: wait }) : { q: [0, 0, 0, 1], p: [0, 0, 0], log: [] }, m = V.add(quatRotate(s.q, c), s.p), center = [m[0], 0, m[2]], levelMs = Math.round(performance.now() - t0); let S = null, why = '';
    if (!model) why = 'no depth model'; else if (frames.length < 4) why = 'few pictures'; else try {
      const T = new TableScan({ ...table, center, model }); T.hold = true; for (let i = 0; i < frames.length; i++) await T.addFrame({ rgba: frames[i].rgba, width: frames[i].width, height: frames[i].height, K: frames[i].K, pose: mat4FromPose(views[i].p, views[i].q) });
      S = await T.finish((k) => say({ stage: 'scan', k })); S.unitsPerMetre = upm;
      try { const to = TableScan.inverse(S.toWorld); S.light = lightOf(S, frames.map((f, i) => ({ rgba: f.rgba, width: f.width, height: f.height, K: f.K, pose: mat4Mul(to, mat4FromPose(views[i].p, views[i].q)) }))); } catch (e) { console.warn('scan: no light', e); }
    } catch (e) { why = String(e?.message || e); S = null; }
    let list = null; if (two && map) try { list = sign(map, S || { unitsPerMetre: upm, toWorld: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], origin: [0, 0], cell: 1, nx: 0, nz: 0 }); } catch (e) { console.warn('scan: no list for the second phone', e); }
    model?.release(); model = null; return { sign: list, surface: S, why, q: s.q, p: s.p, center, log: s.log, levelMs, map };
  },
};
export const listenTo = (f) => { say = f; };
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  say = (progress) => postMessage({ progress });
  onmessage = async ({ data }) => { try { const r = await ops[data.op](data), S = r?.surface, M = r?.map; postMessage({ id: data.id, ok: r }, [...(S ? [S.height.buffer, S.mask.buffer, S.confidence.buffer] : []), ...(M ? M.pictures.map((q) => q.g.buffer) : [])]); } catch (e) { postMessage({ id: data.id, error: String(e?.message || e) + ' ' + String(e?.stack || '').slice(0, 200) }); } };
}
