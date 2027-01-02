// Two players, one fight. Nobody sends the fight itself: both phones compute it from the same beginning, step by step, and only what the players tell their units travels between them.
// Time is cut into turns. Whatever a player says gets a turn a little ahead of now and is carried out there on both phones; a turn starts only when both sides have closed it, that is, have promised to add nothing more.
// What goes out is always the whole present state, never a change of it, so a message that was lost, late or doubled does no harm.
import { checked } from './army.js';

export const PROTOCOL = 'desk-war-14', TURN = 4, STEP = 1 / 60;
const LOW = 3, HIGH = 14, SUMS = 16, AWAY = 30, GONE = 45, FULL = 3900, LOAD = 12000;      // turns of delay; every how many turns the two fights are compared; seconds until the computer takes over, until a partner who is not in a fight counts as gone; bytes in one message; letters of a scanned table in one message
const int = v => Number.isInteger(v), size = o => JSON.stringify(o).length, dice = () => Math.random() * 0x3fffffff | 0;
const buf = new Float64Array(1), two = new Uint32Array(buf.buffer);
/** one number for the state of the whole fight */
export const sum = B => { let h = 2166136261; for (const u of B.units) for (const v of [u.x, u.z, u.hp]) { buf[0] = v; h = Math.imul(h ^ two[0], 16777619); h = Math.imul(h ^ two[1], 16777619); } return h >>> 0; };

/** the way between the phones: { id, online, put(state), peers(), listen(f), close() }; null when this page has none */
export async function openWire(test) { if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return tabs(test); const room = await window.claude?.use?.('room')?.catch?.(() => null); return room ? people(room) : null; }
/** everybody who has this page open right now, wherever he is */
function people(room) {
  let dead = false; return { get id() { return room.peers().find(p => p.sameTab)?.peer || null; }, get online() { return !dead && room.connected(); }, put: d => { room.presence({ d: JSON.parse(JSON.stringify(d ?? null)) }).catch(e => console.warn('room', e?.code)); },
    peers: () => room.peers().filter(p => !p.sameTab && p.kind === 'viewer').map(p => ({ id: p.peer, d: p.presence?.d })), listen: f => room.onPeers(() => f(), () => { dead = true; f(); }), close() { } };
}
/** two windows of this browser, for trying it out on one computer; { lag: ms there, loss: share of messages that never arrive } */
function tabs({ lag = 0, loss = 0 } = {}) {
  const id = Math.random().toString(36).slice(2, 10), ch = new BroadcastChannel('table-wars'), all = new Map(), L = new Set(); let mine = null, n = 0; const say = () => { const m = { id, n, d: mine }; if (Math.random() >= loss) lag ? setTimeout(() => ch.postMessage(m), lag * (.6 + Math.random() * .8)) : ch.postMessage(m); }, tell = () => L.forEach(f => f());
  ch.onmessage = ({ data: m }) => { if (m.hi) return say(); const o = all.get(m.id); if (o && m.n < o.n) return; if (o && m.n === o.n) { o.t = Date.now(); return; } all.set(m.id, { n: m.n, d: m.d, t: Date.now() }); tell(); };
  const t = setInterval(() => { if (mine) say(); for (const [k, o] of all) if (Date.now() - o.t > 5000) { all.delete(k); tell(); } }, 700); ch.postMessage({ hi: 1 });
  return { id, online: true, put(d) { mine = d; n++; say(); }, peers: () => [...all].map(([id, o]) => ({ id, d: o.d })), listen(f) { L.add(f); return () => L.delete(f); }, close() { clearInterval(t); ch.close(); } };
}

// ---- through the game's own server (server/worker.mjs), where the page is not on claude.ai ----
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', name = () => [...crypto.getRandomValues(new Uint8Array(12))].map(v => (v % 36).toString(36)).join('');
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map(v => LETTERS[v & 31]).join(''), isCode = c => /^[A-HJ-NP-Z2-9]{8}$/.test(c || '');
/** a connection that opens itself again after every loss; it says ping every four seconds, and ten seconds without a word count as a loss */
function line(url, { open, word, end }) {
  let ws = null, dead = false, tries = 0, heard = 0, t = 0; const wake = () => { if (!document.hidden && !dead && ws?.readyState !== 0 && (ws?.readyState !== 1 || Date.now() - heard > 5000)) { tries = 0; dial(); } };
  function drop() { const w = ws; ws = null; if (w) { w.onopen = w.onmessage = w.onclose = null; try { w.close(); } catch { } } }
  function dial() {
    drop(); clearTimeout(t); if (dead) return; const w = ws = new WebSocket(url); heard = Date.now(); w.onopen = () => { tries = 0; heard = Date.now(); open?.(); }; w.onmessage = ({ data }) => { heard = Date.now(); if (data !== 'pong') word(data); };
    w.onclose = e => { ws = null; if (end?.(e.code) === false) { dead = true; return; } t = setTimeout(dial, Math.min(8000, 400 * 2 ** tries++)); };
  }
  const beat = setInterval(() => { if (document.hidden || !ws) return; if (Date.now() - heard > 10000) { const w = ws; w.onclose?.({ code: 1006 }); if (ws === w || !ws) { w.onopen = w.onmessage = w.onclose = null; try { w.close(); } catch { } } } else if (ws.readyState === 1) ws.send('ping'); }, 4000);
  document.addEventListener('visibilitychange', wake); addEventListener('online', wake); dial();
  return { get up() { return ws?.readyState === 1; }, get busy() { return ws?.bufferedAmount > 24000; }, send: m => ws.send(m), close() { dead = true; clearInterval(beat); clearTimeout(t); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); drop(); } };
}
/** the way between two phones that know the same code. full(): two others are there already */
export function room(base, code, full) {
  const id = name(), all = new Map(), L = new Set(); let mine = null, later = 0, shut = false; const tell = () => L.forEach(f => f());
  const say = () => { clearTimeout(later); if (shut || !W.up) return; if (W.busy) later = setTimeout(say, 60); else W.send(JSON.stringify(mine)); };      // a slow net gets the newest state only, not all that have piled up
  const W = line(`${base}/room/${code}?id=${id}`, {
    open() { if (mine) say(); tell(); }, end(c) { tell(); if (c === 4001) return false; },
    word(m) { if (m === 'full') return full?.(); const i = m.indexOf('|'), who = m.slice(0, i); if (i < 1) return; if (m.length === i + 1) all.delete(who); else try { all.set(who, JSON.parse(m.slice(i + 1))); } catch { return; } tell(); },
  });
  return { id, code, get online() { return W.up; }, put(d) { mine = d ?? null; say(); }, peers: () => [...all].map(([id, d]) => ({ id, d })), listen(f) { L.add(f); return () => L.delete(f); }, close() { shut = true; clearTimeout(later); L.clear(); W.close(); } };
}
/** waits for anybody who also wants to play: then(code) gives the room for the two of them */
export function lobby(base, then) { const W = line(`${base}/lobby/${PROTOCOL}?id=${name()}`, { word(m) { if (isCode(m)) { W.close(); then(m); } } }); return { get online() { return W.up; }, close: () => W.close() }; }

/** One pairing of two phones. phase: idle, seek (looks for the other), army (both choose), load (both armies are known, the table is being set), fight, over, back (was thrown out of a fight and wants in again)
    on: pair(), budget(points), state() something to show has changed, start(setup), placed([places, places]), rebuild() the fight has to be computed anew without a picture, back() this player leads his army again, away(gone) the computer leads the other's army, returned() the other is back and leads again, split() the fights differ, box(text) the scanned table of the other one is here, drawn() he wants the drawn table instead of the real one, seek() looks for a partner again, gone() */
export class Duel {
  constructor(wire, on, { alone = false } = {}) { this.wire = wire; this.on = on; this.phase = 'idle'; this.y = this.clock = 0; this.skip = new Map(); this.off = wire.listen(() => this.hear()); if (!alone) this.timer = setInterval(() => { if (!document.hidden) this.beat(.25); }, 250); }
  tell(k, ...a) { this.on[k]?.(...a); }
  end() { clearInterval(this.timer); this.off?.(); this.wire.close?.(); }

  // ---- finding each other ----
  seek() { this.reset(); this.phase = 'seek'; this.born = Date.now() + Math.random(); this.push(); this.hear(); }
  reset() { Object.assign(this, { phase: 'idle', foe: null, mate: null, g: null, side: 0, n: 0, budget: this.want || 100, table: this.wantTable || 0, set: 0, locked: false, build: null, setup: null, places: [null, null], z: dice(), heard: null, silence: 0, dirty: false, B: null, bye: false, foeSet: false, box: null, sent: 0, crate: null, vt: 0, swept: 0, foeSwept: 0 }); this.fresh(); this.e = 0; this.keep = false; }
  leave() { if (this.phase === 'idle') return; const out = this.g ? { v: PROTOCOL, g: this.g, f: this.foe, n: this.n, x: 1, y: ++this.y } : null; this.reset(); this.wire.put(out); if (out) setTimeout(() => { if (this.phase === 'idle') this.wire.put(null); }, 4000); }
  /** everybody asks the one who has waited longest, and only that one chooses, so nobody ends up between two. Whoever does not answer for four seconds is passed over for a while */
  match() {
    const me = this.wire.id, P = this.wire.peers().filter(p => p.d?.v === PROTOCOL); if (!me) return; const to = P.find(p => p.d.f === me && !p.d.x && !p.d.j && p.d.n === 1 && p.d.fi === this.born && Number.isFinite(p.d.i)); if (to) return this.pair(to.id, to.d.i, true);
    const L = P.filter(p => Array.isArray(p.d.q) && Number.isFinite(p.d.q[0]) && !(this.skip.get(p.id) > this.clock)).sort((a, b) => a.d.q[0] - b.d.q[0]), old = this.mate; this.mate = L[0]?.d.q[0] < this.born ? L[0].id : null; if (this.mate !== old) { this.asked = this.clock; this.push(); }
    if (this.mate) { if (this.clock - this.asked > 4) { this.skip.set(this.mate, this.clock + 6); this.match(); } return; } const p = L.find(p => p.d.q[1] === me); if (p) this.pair(p.id, p.d.q[0]);
  }
  /** sure: the other one has also chosen this phone */
  pair(id, born, sure = false) { this.foe = id; this.sure = sure; this.met0 = this.clock; this.foeBorn = born; this.side = this.born < born || this.born === born && this.wire.id < id ? 0 : 1; if (!this.side) this.g = dice().toString(36) + dice().toString(36); this.silence = 0; this.round(1); if (sure) this.tell('pair'); }
  round(n) { this.n = n; this.phase = 'army'; this.set = 0; this.locked = this.foeSet = this.foeOn = false; this.build = this.setup = this.B = null; this.places = [null, null]; this.swept = this.foeSwept = 0; this.z = dice(); this.fresh(); this.e = 0; this.keep = false; this.push(); this.hear(true); }

  // ---- before the fight ----
  /** the first one chooses the points for both */
  points(b) { if (this.side || this.phase !== 'army' || this.locked || b === this.budget) return; this.budget = b; this.set = 0; this.push(); this.tell('state'); }
  /** ready with this army, or not yet (null); nobody can go back once both armies are on the way */
  ready(build) { if (this.phase !== 'army' || this.locked) return; if (build && !checked(build, this.budget)) return; this.z = dice(); this.build = build ? JSON.parse(JSON.stringify(build)) : null; this.set = build ? this.budget : 0; this.push(); this.hear(true); this.tell('state'); }
  /** his units stand where he wants them; an empty list: where the computer has put them */
  place(list) { if (this.phase !== 'load') return; this.places[this.side] = JSON.parse(JSON.stringify(list)); this.push(); this.met(); }
  /** the scanned table for the other phone; it goes in pieces, the next one as soon as he says that he has the last */
  offer(text) { let id = 7; for (let i = 0; i < text.length; i += 13) id = Math.imul(id ^ text.charCodeAt(i), 16777619) >>> 0; if (this.box?.id === id) return; this.box = { id, L: text.match(new RegExp(`.{1,${LOAD}}`, 'g')) }; this.sent = 0; this.push(); }
  /** this phone has walked round the real table; the other one may begin (they sweep it one after the other) */
  sweep(on) { const v = on ? 1 : 0; if (this.swept === v || this.phase !== 'load') return; this.swept = v; this.push(); this.tell('state'); }
  /** no real table after all: both go to the drawn one */
  draw() { if (this.vt || this.phase !== 'load') return; this.vt = 1; this.places = [null, null]; this.push(); this.tell('drawn'); }
  goods(d) {
    const k = this.box && Array.isArray(d.bk) && d.bk[0] === this.box.id && int(d.bk[1]) ? d.bk[1] : 0; if (this.box && k !== this.sent) { this.sent = k; this.push(); }
    if (!Array.isArray(d.bx)) return; const [id, i, n, t] = d.bx; if (!int(id) || !int(i) || !(n > 0 && n < 200) || typeof t !== 'string') return; if (this.crate?.id !== id) this.crate = { id, n, L: [] }; const c = this.crate; if (i !== c.L.length || i >= c.n) return; c.L.push(t); this.push(); if (c.L.length === c.n) this.tell('box', c.L.join(''));
  }
  met() { if (this.phase !== 'load' || !this.places[0] || !this.places[1]) return; this.phase = 'fight'; this.setup.places = this.places; this.push(); this.tell('placed', this.places); }

  // ---- the fight ----
  fresh() { Object.assign(this, { T: 0, i: 0, live: false, list: [[], []], ptr: [0, 0], shut: [-1, -1], auto: [false, false], got: 0, D: 4, rate: 1, acc: 0, wait: 0, stalls: 0, blamed: 0, calm: 0, foeT: 0, lead: 0, sums: new Map(), theirs: new Map(), last: null, ask: null, lost: false }); }
  begin(B) { this.B = B; this.T = this.i = 0; this.ptr = [0, 0]; }
  /** may the player lead his army right now */
  get mine() { return this.phase === 'fight' && !this.lost && !this.auto[this.side] && !!this.B; }
  send(c) { if (!this.mine || !this.live || this.list[this.side].length > 4000) return false; this.list[this.side].push([this.shut[this.side] + 1, ...c]); this.dirty = true; return true; }
  close(t) { const s = this.side; if (t > this.shut[s]) { this.shut[s] = t; this.dirty = true; } }
  /** how many steps both sides have closed */
  get free() { const [a, b] = [0, 1].map(s => this.auto[s] ? 1e9 : this.shut[s]); return (Math.min(a, b) - this.T + 1) * TURN - this.i; }
  /** steps to compute for this picture; 0 while the other side has not closed the turn */
  due(dt) {
    if (!this.live) { this.live = true; this.close(this.T + this.D); } const free = this.free; if (free <= 0) { if (!this.wait) { this.stalls++; this.dirty = true; } this.wait += dt; this.acc = 0; this.flush(); return 0; }
    this.wait = 0; this.acc += dt * 60 * this.rate; let n = Math.max(0, Math.round(this.acc)); if (n > free) { n = free; this.acc = 0; } else this.acc = (this.acc - n) * .99; return Math.min(n, 6);
  }
  step() { if (this.B && !this.i) this.turn(); if (!this.B) return; this.B.step(STEP); if (++this.i === TURN) { this.i = 0; this.T++; } if (this.B.over && this.phase === 'fight' && !this.lost) { this.phase = 'over'; this.close(this.T + 60); this.dirty = true; } }
  turn() {
    const T = this.T, B = this.B; if (!(T % SUMS)) { const h = sum(B); this.sums.set(T, h); this.last = [T, h]; if (this.sums.size > 60) this.sums.delete(this.sums.keys().next().value); this.compare(T); }
    for (const s of [0, 1]) for (const L = this.list[s]; this.ptr[s] < L.length && L[this.ptr[s]][0] <= T;) { const c = L[this.ptr[s]++]; if (c[1] === 'X') B.hands[1 - s] = false; else if (c[1] === 'Y') B.hands[1 - s] = true; else B.command(s, c.slice(1)); } this.close(T + this.D);
  }
  compare(T) { const a = this.sums.get(T), b = this.theirs.get(T); if (a == null || b == null) return; this.theirs.delete(T); if (a !== b && !this.broken) { this.broken = T; console.warn('the two fights differ at turn', T); this.tell('split'); } }
  /** a fight that has to be made up for: as many steps as fit into so many milliseconds. True: he is there */
  rush(ms) { const t0 = performance.now(); if (!this.live) this.live = true; while (!this.B.over && this.free > 0 && performance.now() - t0 < ms) this.step(); this.flush(); const there = !!this.B.over || this.shown && this.T >= this.foeT - 2; if (there) this.lost = false; if (there && this.B.over && this.phase === 'fight') { this.phase = 'over'; this.close(this.T + 60); } return there; }
  /** all he needs to know has arrived */
  get shown() { return this.phase !== 'back'; }
  /** nothing from the other side for half a minute, or he has left: from the next open turn on the computer leads his army */
  takeOver(gone) { const s = this.side, f = 1 - s; if (this.phase !== 'fight' || this.auto[f] || this.lost || !this.live) return; this.list[f] = this.list[f].filter(c => c[0] <= this.shut[f]); this.ptr[f] = Math.min(this.ptr[f], this.list[f].length); this.shut[f] = this.shut[s]; this.auto[f] = true; this.e++; this.keep = true; this.list[s].push([this.shut[s] + 1, 'X']); this.theirs.clear(); this.push(); this.tell('away', !!gone); }
  /** the other one has caught up: he leads again from the next open turn on */
  giveBack() { const s = this.side, f = 1 - s; this.list[s].push([this.shut[s] + 1, 'Y']); this.auto[f] = false; this.shut[f] = this.shut[s]; this.keep = false; this.push(); this.tell('returned'); }
  /** the other side went on without this phone: what he does not know is void, the fight is computed again from its beginning */
  yield(d) { const s = this.side; this.e = d.e[0]; this.keep = false; this.list[s].length = Math.min(this.list[s].length, d.k | 0); this.auto[s] = this.lost = true; this.auto[1 - s] = false; this.sums.clear(); this.theirs.clear(); this.last = null; this.shut[s] = -1; this.tell('rebuild'); }

  // ---- after it ----
  again() { if (this.phase === 'over') this.round(this.n + 1); }
  /** the page was loaded anew in the middle of a fight: { g, s } is what it still knows */
  comeBack({ g, s }) { this.reset(); this.g = g; this.side = s; this.sure = true; this.phase = 'back'; this.lost = true; this.push(); this.hear(true); }

  // ---- messages ----
  packet() {
    const s = this.side, d = { v: PROTOCOL, y: this.y }; if (this.phase === 'seek') { d.q = [this.born, this.mate]; return d; } Object.assign(d, { g: this.g, f: this.foe, n: this.n }); if (this.born) { d.i = this.born; d.fi = this.foeBorn; }
    if (this.phase === 'back') { d.j = [this.list[s].length, !this.setup ? 0 : this.setup.places ? 2 : 1]; d.s = s; d.k = this.list[1 - s].length; d.e = [this.e, 0]; return d; }
    const early = this.phase === 'army' || this.phase === 'load', met = !early && this.got; if (!s) { d.b = this.budget; d.tb = this.table; } d.r = this.set; if (!met) { d.z = this.z; if (this.build && this.foeSet) { d.a = this.build; this.locked = true; } if (this.places[s]) d.p = this.places[s]; if (this.setup) d.sz = this.setup.z; } if (early) { if (this.vt) d.vt = 1; if (this.swept) d.sw = 1; if (this.crate) d.bk = [this.crate.id, this.crate.L.length]; if (this.phase === 'load' && this.box && !this.vt && this.sent < this.box.L.length) d.bx = [this.box.id, this.sent, this.box.L.length, this.box.L[this.sent]]; return d; }
    const M = this.list[s]; Object.assign(d, { t: this.T, k: this.list[1 - s].length, w: this.stalls, l: this.T - this.foeT, e: [this.e, this.keep ? 1 : 0], c: this.shut[s] }); if (this.last) d.h = this.last;
    // the other one lost everything: first the armies, then the places, then what he himself has said and all of the rest
    if (this.ask && !(this.ask[1] > 1)) { const { b, z, a, tb, places } = this.setup; d.u = this.ask[1] ? { p: places } : { b, z, a, tb }; d.c = -1; return d; } const pack = (L, from, key) => { const o = [from]; let left = FULL - size(d) - 40; for (let k = from; k < L.length; k++) { left -= size(L[k]) + 1; if (left < 0) break; o.push(L[k]); } if (o.length > 1) d[key] = o; return from + o.length - 1; };
    if (this.ask) { d.o = 0; pack(this.list[1 - s], Math.min(this.ask[0], this.list[1 - s].length), 'o'); d.q0 = this.shut[1 - s]; } const end = pack(M, Math.min(this.ack || 0, M.length), 'm'); if (end < M.length) d.c = Math.min(d.c, M[end][0] - 1); return d;
  }
  push() { this.dirty = false; if (this.phase === 'idle') return; this.y++; this.wire.put(this.packet()); this.since = 0; }
  flush() { if (this.dirty) this.push(); }
  /** four times a second, only while the page is seen */
  beat(dt) {
    if (this.phase === 'idle') return; this.clock += dt; if (this.wire.online) this.silence += dt; this.since = (this.since || 0) + dt; if (this.phase === 'seek') this.match(); else if (!this.sure && this.phase === 'army') { if (this.clock - this.met0 > 4) this.seek(); } else if (this.phase === 'fight') { if (this.silence > AWAY && !this.lost) this.takeOver(false); } else if (this.silence > (this.phase === 'back' ? 15 : GONE) && !this.bye && this.phase !== 'over') { this.bye = true; this.tell('gone'); } if (this.dirty || this.since >= 1) this.push();
  }
  /** the other phone's state has changed (`again`: look at the known one once more) */
  hear(again) {
    if (this.phase === 'idle') return; if (this.phase === 'seek') return this.match(); const P = this.wire.peers(), f = 1 - this.side; let p = P.find(p => p.id === this.foe);
    const other = P.find(p => p.d?.v === PROTOCOL && this.g && p.d.g === this.g && p.id !== this.foe && !p.d.x && (this.phase === 'back' ? !p.d.j : p.d.j && p.d.s === f)); if (other) { p = other; this.foe = p.id; this.heard = null; }
    const d = p?.d; if (!d || typeof d !== 'object' || d.v !== PROTOCOL || !again && (d === this.heard || this.heard && d.y < this.heard.y)) return; this.heard = d; this.silence = 0;
    if (!this.sure && this.phase !== 'back') { if (d.f === this.wire.id && d.fi === this.born) { this.sure = true; this.tell('pair'); } else if (d.q && d.q[0] === this.foeBorn) return; else return this.seek(); }      // he went with a third one: look again
    if (d.x || d.q || d.f && d.f !== this.wire.id && d.g !== this.g) { if (!d.x || !this.g || d.g === this.g) this.parted(); return; } if (this.side && !this.g && typeof d.g === 'string') { this.g = d.g; this.dirty = true; this.tell('state'); } if (d.g !== this.g && d.g) return;
    if (this.phase === 'back') return this.recall(d); if (d.j) { if (this.phase === 'load') { this.round(this.n + 1); return this.tell('pair'); } if (this.phase === 'army') { this.dirty = true; return; } this.ask = d.j; this.ack = d.k | 0; this.dirty = true; this.foeT = 0; this.stay(d); return; } this.ask = null;
    if (d.n > this.n && int(d.n)) { if (this.phase === 'over') { if (!this.foeOn) { this.foeOn = true; this.tell('state'); } return; } this.round(d.n); this.tell('pair'); return; } if (d.n !== this.n) { if (this.foeSet) { this.foeSet = false; this.tell('state'); } return; }
    if (this.phase === 'army') this.settle(d); if (this.phase === 'load') { if (d.r !== undefined && d.r !== this.budget || int(d.sz) && d.sz !== this.setup.z) { this.round(this.n + 1); return this.tell('pair'); } if (d.vt && !this.vt) { this.vt = 1; this.places = [null, null]; this.push(); this.tell('drawn'); } if (!this.vt) this.goods(d); if ((d.sw ? 1 : 0) !== this.foeSwept) { this.foeSwept = d.sw ? 1 : 0; this.tell('state'); } if (Array.isArray(d.p) && !this.places[f] && (d.vt | 0) === this.vt) { this.places[f] = d.p.slice(0, 200); this.met(); } return; } if ((this.phase === 'fight' || this.phase === 'over') && int(d.c)) this.fight(d);
  }
  settle(d) {
    if (d.vt) this.vt = 1;
    if (this.side && int(d.tb)) this.table = d.tb;          // the table of the one who leads: 0 = drawn by lot from the common number
    if (this.side && int(d.b) && d.b !== this.budget) { this.budget = d.b; this.set = 0; this.locked = false; this.build = null; this.dirty = true; this.tell('budget', d.b); } const on = d.r === this.budget; if (on !== this.foeSet) { this.foeSet = on; if (!on) this.locked = false; this.dirty = true; this.tell('state'); }
    if (!on || !this.set || !d.a || !int(d.z)) { if (this.dirty) this.push(); return; } const f = 1 - this.side, a = []; a[this.side] = this.build; a[f] = d.a; const A = a.map(q => checked(q, this.budget)); if (!A[0] || !A[1]) return this.tell('split'); this.setup = { b: this.budget, z: this.z ^ d.z, a, tb: this.table, forces: A, places: null }; this.phase = 'load'; this.push(); this.tell('start', this.setup);
  }
  /** a message in the middle of the fight */
  fight(d) {
    const s = this.side, f = 1 - s, [e, keep] = Array.isArray(d.e) ? d.e : [0, 0]; this.got = 1; if (e > this.e || e === this.e && keep && this.keep && s === 1) this.yield(d); if (e < this.e || e === this.e && keep && this.keep) return;      // both went on alone: the first one's fight counts
    this.ack = Math.max(0, Math.min(this.list[s].length, d.k | 0)); if (int(d.t)) { this.foeT = d.t; this.pace(d); } if (this.auto[f]) { this.stay(d); return; } this.take(d.m, f); if (d.c > this.shut[f] && !this.auto[f]) this.shut[f] = d.c; this.check(d.h);
  }
  /** the one who stayed: is the other near enough to lead again? */
  stay(d) { const f = 1 - this.side; if (this.auto[f] && !d.j && this.phase === 'fight' && d.t >= this.T - 12) this.giveBack(); }
  take(m, f) { if (!Array.isArray(m) || !int(m[0])) return; const L = this.list[f], me = 1 - f; for (let k = 1; k < m.length; k++) { const c = m[k]; if (m[0] + k - 1 !== L.length) continue; if (!Array.isArray(c) || !int(c[0]) || L.length && c[0] < L[L.length - 1][0]) return; L.push(c); this.dirty = true; if (c[1] === 'X') { this.auto[me] = true; } if (c[1] === 'Y') { this.auto[me] = false; this.shut[me] = Math.max(this.shut[me], c[0] - 1); this.tell('back'); } } }
  check(h) { if (Array.isArray(h) && int(h[0]) && !this.lost) { this.theirs.set(h[0], h[1]); if (this.theirs.size > 40) this.theirs.delete(this.theirs.keys().next().value); if (this.sums.has(h[0])) this.compare(h[0]); } }
  /** who is ahead gives way a little, who is behind hurries; and how far ahead commands have to be said, so that the other never waits */
  pace(d) {
    this.lead = this.T - d.t; const off = int(d.l) ? (this.lead - d.l) / 2 : 0; this.rate = Math.abs(off) > .8 ? Math.max(.93, Math.min(1.07, 1 - off * .02)) : 1; if (int(d.w) && d.w > this.blamed) { if (this.blamed || d.w > 1) { this.D = Math.min(HIGH, this.D + 1); this.calm = this.T + 450; } this.blamed = d.w; } else if (this.T - this.calm > 150 && this.D > LOW) { this.D--; this.calm = this.T; }
  }
  /** back after the page was loaded anew: how it began, then the two lists */
  recall(d) {
    const s = this.side, f = 1 - s; if (!int(d.n)) return; this.n = d.n; this.foe ||= null; if (!int(d.c)) { this.budget = int(d.b) ? d.b : this.budget; this.round(d.n); this.tell('pair'); return; } this.e = Array.isArray(d.e) ? d.e[0] : 0; this.got = 1;
    if (this.setup && !this.setup.places && Array.isArray(d.u?.p)) { this.setup.places = [0, 1].map(k => Array.isArray(d.u.p[k]) ? d.u.p[k] : []); this.push(); return; }
    if (!this.setup) { const u = d.u; if (!u || !int(u.b) || !int(u.z) || !Array.isArray(u.a)) { this.push(); return; } const A = [0, 1].map(k => checked(u.a[k], u.b)); if (!A[0] || !A[1]) return this.tell('split'); this.budget = u.b; this.setup = { b: u.b, z: u.z, a: u.a, tb: this.table = int(u.tb) ? u.tb : 0, forces: A, places: null }; this.push(); return; }
    if (d.u || !this.setup.places) return; if (Array.isArray(d.o) && int(d.o[0])) for (let k = 1; k < d.o.length; k++) if (d.o[0] + k - 1 === this.list[s].length) this.list[s].push(d.o[k]); this.take(d.m, f); if (this.list[s].length < (d.k | 0)) { this.push(); return; }
    this.shut[s] = Math.max(this.shut[s], int(d.q0) ? d.q0 : -1); if (d.c > this.shut[f]) this.shut[f] = d.c; if (int(d.t)) this.foeT = d.t; this.ack = d.k | 0; this.phase = 'fight'; this.push(); this.tell('start', this.setup, true);
  }
  /** he has left, or has another partner. Right after they had met: look for somebody else */
  parted() { if (this.bye) return; if (this.phase === 'army' && this.n === 1 && !this.set && this.clock - this.met0 < 8) { this.seek(); if (this.phase === 'seek') this.tell('seek'); return; } if (this.phase === 'fight' && !this.lost) { this.bye = true; this.takeOver(true); } else if (this.phase !== 'over' && this.phase !== 'back') { this.bye = true; this.tell('gone'); } else { this.bye = true; this.tell(this.phase === 'back' ? 'gone' : 'state'); } }
}
