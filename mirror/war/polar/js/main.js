// Page, controls and read-outs of the arctic escort.
import * as THREE from 'three';
import { Stage, LEVELS } from './stage.js';
import { Fx } from './fx.js';
import { Game, ARMS, PHASES, KINDS } from './game.js';
import { TIMES } from './sky.js';
import * as Snd from './sound.js';

const $ = s => document.querySelector(s), B = document.body, T = window.POLAR_TEST || {}, KEY = 'dw-polar', touch = T.touch ?? matchMedia('(pointer:coarse)').matches;
const store = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })(), save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };
B.classList.toggle('touch', touch); let pick = Math.min(store.done || 0, 2), hard = store.hard || 0, ready = false, stage, fx, game, last = 0, run = false;

// ---- menu
const chips = PHASES.map((p, i) => { const b = document.createElement('button'); b.innerHTML = `<b>${p.title}</b><span>第 ${i + 1} 关</span>`; b.onclick = () => { pick = i; menu(); Snd.play('click'); }; $('#mPhase').append(b); return b; });
function menu() { chips.forEach((b, i) => { b.disabled = i > (store.done || 0); b.setAttribute('aria-pressed', i === pick); }); $('#mStep').textContent = `第 ${pick + 1} / 3 关`; $('#mGoal').textContent = PHASES[pick].goal; document.querySelectorAll('#mLevel button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === hard)); if (game && game.mode === 'menu' && stage.time !== TIMES[PHASES[pick].time]) { stage.set(TIMES[PHASES[pick].time]); stage.relight(); } }
document.querySelectorAll('#mLevel button').forEach(b => b.onclick = () => { hard = store.hard = +b.dataset.v; save(); menu(); }); menu();
const bar = v => { $('#start i').style.transform = `scaleX(${v})`; };
const breath = () => new Promise(r => setTimeout(r, 0));
function fail(t, p) { $('#start b').textContent = '无法开始'; B.classList.add('lit'); card('', t, p, {}, [['返回主菜单', () => location.href = '../../']]); }

async function boot() {
  const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return fail('需要图形加速', '请在浏览器设置里开启硬件加速，或换一个新版浏览器。'); gl.getExtension('WEBGL_lose_context')?.loseContext();
  const mem = navigator.deviceMemory || 8, level = T.level || (touch ? (mem < 4 ? 'low' : 'mid') : mem < 4 ? 'mid' : 'high'); if (T.tune) Object.assign(LEVELS[level], T.tune);
  await breath(); bar(.08); await breath(); stage = new Stage($('#view'), level); bar(.25); await breath(); fx = new Fx(stage); bar(.35); await breath(); game = new Game(stage, fx); game.touch = touch; bar(.55); hooks(); menu(); await breath();
  while (true) { const k = fx.bake(T.bake || (level === 'high' ? 6 : 3)); bar(.55 + k * .35); if (k >= 1) break; await new Promise(r => T.stepped ? setTimeout(r, 0) : requestAnimationFrame(r)); }
  // one of each, out of sight, so that nothing has to be prepared in the middle of a fight
  for (const k of Object.keys(KINDS)) { const o = game.take(k); o.position.set(300, -400, 0); o.hot = k; } for (const k of ['sam', 'yj']) { const o = game.take(k); o.position.set(300, -400, 0); o.hot = k; } game.tick(.016); stage.r.compile(stage.scene, stage.cam); stage.render(.016); stage.scene.children.filter(o => o.hot).forEach(o => { game.give(o.hot, o); o.hot = null; });
  bar(1); ready = true; $('#start').disabled = false; $('#start b').textContent = store.done ? '继续游戏' : '开始游戏'; B.classList.add('lit'); run = true; if (!T.stepped) requestAnimationFrame(loop);
}
let slowT = 0, slowN = 0;
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; if (!run || document.hidden || raw <= 0) return; const dt = Math.min(raw, .1); step(dt);
  // the picture gets a little coarser on slow machines, and finer again when there is room
  slowT += raw; slowN++; if (slowT > 1.6) { const f = slowN / slowT; slowT = slowN = 0; if (f < 42 && stage.scale > .5) { stage.scale = Math.max(.5, stage.scale - .1); stage.resize(); stage.up_ = now; } else if (f > 57 && stage.scale < 1 && now - (stage.up_ || 0) > 9000) { stage.scale = Math.min(1, stage.scale + .05); stage.resize(); } }
}
function step(dt, draw = true) { pad(dt); game.tick(dt); if (game.mode !== 'menu') hud(dt); if (draw) stage.render(dt); }
addEventListener('resize', () => stage?.resize());

// ---- read-outs
const el = {}, text = (q, v) => { const e = el[q] ||= $(q); if (e.v !== v) { e.v = v; e.textContent = v; } }, flag = (c, v) => { if (el['.' + c] !== v) { el['.' + c] = v; B.classList.toggle(c, v); } }, show = (q, v) => { const e = el[q] ||= $(q); if (e.s !== v) { e.s = v; e.classList.toggle('on', v); } };
const arms = ARMS.map((a, i) => { const b = document.createElement('button'); b.innerHTML = `<b>${a.name}</b><em></em><span>${a.for}</span><i></i>`; b.onclick = () => game.pick(i); $('#arms').append(b); return { b, n: b.querySelector('em'), i: b.querySelector('i') }; });
const hullEl = ['本舰', '集装箱船', '气罐船'].map(n => { const d = document.createElement('div'); d.innerHTML = `<span>${n}</span><b></b><i></i>`; $('#hulls').append(d); return d; });
const rows = Array.from({ length: 6 }, () => { const li = document.createElement('li'); li.innerHTML = '<span><b></b><small></small></span><b></b>'; li.hidden = true; li.addEventListener('click', () => li.e && game.choose(li.e)); $('#threats').append(li); return li; });
const marks = Array.from({ length: 16 }, () => { const d = document.createElement('div'); d.innerHTML = '<i></i><span></span>'; d.hidden = true; $('#marks').append(d); return d; }), v = new THREE.Vector3(), km = d => d > 9950 ? Math.round(d / 1e3) + ' 公里' : (d / 1e3).toFixed(1) + ' 公里';
let radioT = 0, tellT = 0, tipT = 0, listT = 0, tipN = -1;
const TIPS = touch ? [['拦截弹', '点右侧清单选中导弹，光电镜会自动对准', '轻点开火，每点一次打一枚'], ['激光', '选中无人机，拖动画面让准星压住它', '按住开火烧穿，注意别过热'], ['主炮', '选中自爆艇，把准星拖到圆圈上', '圆圈变绿就按住开火'], ['反舰导弹', '选中敌舰后点开火，打出一组导弹', '末段拖动画面操控，绕开冰山和弹雨']]
  : [['拦截弹', '按 Tab 或右键选中最危险的目标，光电镜会自动对准', '左键开火，每点一次打一枚'], ['激光', '选中无人机，移动鼠标让准星压住它', '按住左键烧穿，注意别过热'], ['主炮', '选中自爆艇，把准星移到圆圈上', '圆圈变绿就按住左键'], ['反舰导弹', '选中敌舰后点左键，打出一组导弹', '末段用鼠标操控，绕开冰山和弹雨']];
function hooks() {
  game.onRadio = (w, t) => { text('#radio b', w); text('#radio span', t); show('#radio', true); radioT = 2.2 + t.length * .16; }; game.onTell = t => { text('#tell', t); show('#tell', true); tellT = 2; }; game.onTip = n => { tipN = n; text('#tip b', TIPS[n][0]); text('#tip span', TIPS[n][1]); text('#tip em', TIPS[n][2]); show('#tip', true); tipT = 11; };
  game.onRide = (on, e, Q) => { flag('ride', on); flag('cine', !on && !!Q); if (on) { text('#flT', touch ? '拖动画面转向，避开冰山，摆动躲弹雨' : '移动鼠标转向，避开冰山，摆动躲弹雨'); } };
  game.onWin = n => { store.done = Math.max(store.done || 0, Math.min(2, n + 1)); if (n === 2) store.won = true; save(); Snd.play('win'); setTimeout(() => result(n), T.stepped ? 0 : 900); }; game.onLose = why => lost(why);
}
function hud(dt) {
  const g = game, c = stage.cam, W = innerWidth, H = innerHeight, sel = g.sel && !g.sel.gone ? g.sel : null; if ((radioT -= dt) < 0) show('#radio', false); if ((tellT -= dt) < 0) show('#tell', false); if ((tipT -= dt) < 0 || (tipN === 3 && g.ride)) show('#tip', false); show('#warn', g.warn > 0);
  if (g.ride) { const m = g.ride.me; text('#flD', km(m.D || 0)); $('#flH').style.transform = `scaleX(${Math.max(0, m.hp / 100)})`; flag('sight', false); show('#lock', false); el.lead.style.display = el.bar.style.display = 'none'; return; }
  flag('sight', !!sel && g.fov < 32); flag('good', g.near); flag('hot', g.arm === 1 && g.hot); const won = PHASES[g.n]; text('#goal b', won.title); text('#goal span', won.goal);
  [g.own, ...g.fr].forEach((f, i) => { const d = hullEl[i], h = Math.max(0, Math.ceil(f.hp)), s = f.dead ? '沉没' : h + '%'; if (d.v !== s) { d.v = s; d.children[1].textContent = s; d.style.setProperty('--v', h / 100); d.classList.toggle('low', h < 45); } });
  const fills = [g.ammo < 16 ? (g.fill || 0) / 5.5 : 0, g.heat, g.reload ? 1 - g.reload / .6 : 0, 0], nums = [g.ammo, g.hot ? '过热' : Math.round(g.heat * 100) + '%', '', g.strikes]; arms.forEach((a, i) => { const on = g.arm === i; if (a.on !== on) { a.on = on; a.b.classList.toggle('on', on); } if (a.v !== nums[i]) { a.v = nums[i]; a.n.textContent = nums[i]; } a.i.style.transform = `scaleX(${fills[i]})`; if (i === 1) a.b.classList.toggle('bad', g.hot || g.heat > .75); });
  if (sel) { const A = ARMS[sel.K.need], far = g.reach(sel.K.need); text('#eoName', sel.dead ? '目标摧毁' : sel.K.name + (sel.K.need === 3 ? '（直升机图像）' : '')); text('#eoInfo', `${km(sel.D || 0)}　${sel.D > far ? A.name + '射程外' : sel.K.need === 0 && sel.D < A.near ? '距离过近' : A.name + '可射击'}`); }
  const hp = sel && sel.K.need === 1 && !sel.dead ? sel.hp / sel.max : sel && g.held < .45 && g.arm !== 2 ? g.held / .45 : 0; el.bar.style.display = hp && sel.K.need !== 2 ? 'block' : 'none'; el.bar.firstChild.style.transform = `scaleX(${hp})`;
  const put = (e, q) => { v.copy(q).project(c); return v.z < 1; }; if (g.lead && sel && !sel.dead && put(el.lead, g.lead)) { el.lead.style.display = 'block'; el.lead.style.transform = `translate(${(v.x * .5 + .5) * W}px,${(.5 - v.y * .5) * H}px)`; } else el.lead.style.display = 'none';
  // markers: in the picture, or an arrow at its edge
  const L = g.threats(); let n = 0; for (const e of L) { if (n >= marks.length) break; const d = marks[n++]; g.core(e, v); const f = put(d, v); let x = v.x, y = v.y, off = !f || Math.abs(x) > .97 || Math.abs(y) > .93; if (off) { if (!f) { x = -x; y = -y; } const k = Math.hypot(x, y) || 1; x /= k; y /= k; d.style.setProperty('--a', Math.atan2(-y * H, x * W) + 'rad'); x *= .62; y *= .74; } d.hidden = off && !!sel && e !== sel; d.style.transform = `translate(${(x * .5 + .5) * W}px,${(.5 - y * .5) * H}px)`; const cl = `n${e.K.need}${off ? ' off' : ''}${e === sel ? ' sel' : ''}${e.chased ? ' done' : ''}`; if (d.c !== cl) { d.c = cl; d.className = cl; } const s = km(e.D || 0); if (d.t !== s) { d.t = s; d.lastChild.textContent = s; } } for (; n < marks.length; n++) marks[n].hidden = true;
  if ((listT -= dt) < 0) { listT = .2; rows.forEach((li, i) => { const e = L[i]; li.e = e; li.hidden = !e; if (!e) return; const own = g.mark(e.who), cl = `n${e.K.need}${e === sel ? ' sel' : ''}${e.chased ? ' done' : ''}`; if (li.c !== cl) { li.c = cl; li.className = cl; } const eta = g.eta(e); li.firstChild.firstChild.textContent = e.K.name; li.firstChild.lastChild.textContent = e.chased ? (e.K.need === 3 ? '反舰导弹在途' : '拦截弹在途') : e.K.need === 3 ? '地平线外' : e.K.need === 0 && e.kind === 'wasp' ? '正在放出蜂群' : `${Math.round(Math.min(eta, 999))} 秒后到${own.name}`; li.lastChild.textContent = km(e.D || 0); }); scope(); }
}
/** the radar picture; distance is drawn on a root scale so that near and far both stay legible */
function scope() {
  const k = el.scope, x = k.getContext('2d'), g = game, C = 180, R = 166, far = 42000, P = (p, o) => { const dx = p.x - o.x, dz = p.z - o.z, d = Math.pow(Math.min(1, Math.hypot(dx, dz) / far), .5) * R, a = Math.atan2(dz, dx) - Math.PI / 2; return [C + Math.cos(a) * d, C + Math.sin(a) * d]; }; x.clearRect(0, 0, 360, 360); x.fillStyle = 'rgba(6,18,22,.62)'; x.beginPath(); x.arc(C, C, R + 8, 0, 7); x.fill(); x.strokeStyle = 'rgba(150,215,220,.28)'; x.lineWidth = 2; for (const d of [5000, 15000, 30000]) { x.beginPath(); x.arc(C, C, Math.sqrt(d / far) * R, 0, 7); x.stroke(); } x.fillStyle = 'rgba(190,230,232,.75)'; x.font = '600 21px "Desk Number",sans-serif'; for (const d of [5, 15, 30]) x.fillText(d, C + 5, C - Math.sqrt(d * 1e3 / far) * R + 20);
  const a = g.yaw - Math.PI / 2, w = Math.max(.03, g.fov * Math.PI / 360 * stage.cam.aspect); x.fillStyle = 'rgba(127,224,238,.2)'; x.beginPath(); x.moveTo(C, C); x.arc(C, C, R, a - w, a + w); x.fill(); x.fillStyle = '#dfeeee'; x.beginPath(); x.moveTo(C, C - 12); x.lineTo(C + 6, C + 9); x.lineTo(C - 6, C + 9); x.fill(); for (const f of g.fr) if (!f.dead) { const p = P(f.p, g.own.p); x.fillRect(p[0] - 4, p[1] - 4, 8, 8); }
  x.fillStyle = '#9fe8b4'; for (const s of g.sams) { const p = P(s.p, g.own.p); x.fillRect(p[0] - 3, p[1] - 3, 6, 6); } for (const s of g.salvos) { const e = s.e, t = Math.min(1, s.t / 20), p = P({ x: g.own.p.x + (e.p.x - g.own.p.x) * t, z: g.own.p.z + (e.p.z - g.own.p.z) * t }, g.own.p); x.fillRect(p[0] - 4, p[1] - 4, 8, 8); }
  const K = ['#ff6a3d', '#7fe0ee', '#ffc04a', '#ff9fb0']; for (const e of g.ents) if (!e.dead) { const p = P(e.p, g.own.p); x.fillStyle = K[e.K.need]; x.beginPath(); x.arc(p[0], p[1], e === g.sel ? 9 : 6, 0, 7); x.fill(); if (e === g.sel) { x.strokeStyle = '#fff'; x.stroke(); } }
}
el.lead = $('#leadMark'); el.bar = $('#lock'); el.scope = $('#scope');

// ---- screens
let paused = false;
function card(small, h, p, d, L) { const c = $('#card'); c.querySelector('small').textContent = small; c.querySelector('h2').textContent = h; c.querySelector('p').textContent = p; c.querySelector('dl').innerHTML = Object.entries(d).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join(''); const n = c.querySelector('nav'); n.textContent = ''; for (const [t, f] of L) { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { Snd.play('click'); c.hidden = true; B.classList.remove('carded'); f(); }; n.append(b); } c.hidden = false; B.classList.add('carded'); if (!touch) n.firstChild.focus({ preventScroll: true }); if (document.pointerLockElement) document.exitPointerLock(); game && (game.on.fire = false); }
const grab = () => { if (!touch && !T.stepped) try { const p = $('#view').requestPointerLock?.(); p?.catch?.(() => {}); } catch {} };
function play(n, keep, retry) { Snd.start(); B.classList.remove('lit', 'menu'); flag('ride', false); flag('cine', false); paused = false; grab(); const go = () => { retry ? game.retry() : game.begin(n, hard, keep); ['#tip', '#radio', '#tell'].forEach(q => show(q, false)); B.classList.add('play', 'lit'); run = true; if (touch) window.Full?.landscape?.(); }; T.stepped ? go() : setTimeout(go, 620); }
function home() { run = true; paused = false; game.mode = 'menu'; game.reset(); B.classList.remove('play'); B.classList.add('menu', 'lit'); flag('ride', false); flag('cine', false); Snd.pause(false); stage.time = null; menu(); $('#start b').textContent = '继续游戏'; }
function pause() { if (paused || !['play'].includes(game?.mode) || !$('#card').hidden || game.over) return; paused = true; run = false; Snd.pause(true); card(`第 ${game.n + 1} / 3 关`, '暂停', PHASES[game.n].goal, {}, [['继续', () => { paused = false; run = true; last = performance.now(); Snd.pause(false); grab(); }], ['重打本关', () => { Snd.pause(false); play(game.n, false, true); }], [store.mute ? '打开声音' : '关闭声音', () => { store.mute = !store.mute; save(); Snd.mute(store.mute); paused = false; pause(); }], ['返回主菜单', home]]); }
const tally = () => { const k = game.stats.kills, s = Math.round(game.stats.t); return { '拦截导弹': (k.missile || 0) + ' 枚', '烧毁无人机': (k.dart || 0) + ' 架', '击毁舰艇': (k.skimmer || 0) + (k.raider || 0) + (k.corvette || 0) + ' 艘', '补给船': game.fr.map(f => f.dead ? '沉没' : Math.ceil(f.hp) + '%').join('、'), '用时': `${s / 60 | 0} 分 ${String(s % 60).padStart(2, '0')} 秒` }; };
function result(n) { const all = game.fr.every(f => !f.dead); if (n === 2) { card(hard ? '困难难度' : '简单难度', '船队抵达', all ? '两艘补给船全部安全靠港。' : '船队付出了代价，但航线守住了。', tally(), [['再打一遍', () => { pick = 0; play(0); }], ['返回主菜单', home]]); } else card(`第 ${n + 1} / 3 关完成`, PHASES[n].title, `下一关：${PHASES[n + 1].title}，${PHASES[n + 1].goal}。`, tally(), [['下一关', () => { pick = n + 1; play(n + 1, true); }], ['返回主菜单', home]]); }
const WHY = { '本舰被击沉': '先打快要抵达的导弹；导弹逼近到六公里内时放干扰弹。', '补给船全部沉没': '留意清单里写着“到集装箱船”“到气罐船”的目标，它们不会来找你。' };
function lost(why) { card(`第 ${game.n + 1} / 3 关`, why, WHY[why] || '', tally(), [['重打本关', () => play(game.n, false, true)], ['返回主菜单', home]]); }
$('#start').onclick = () => { if (!ready) return; Snd.start(); Snd.mute(!!store.mute); play(pick); }; $('#pause').onclick = pause;
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ---- mouse, keys
/** a click shorter than one frame still counts */
const press = v => { game.on.fire = v; if (v) game.on.tap = true; };
const view = $('#view'), S0 = .0021; let drag = false;
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && game?.mode === 'play' && !touch && !T.stepped) pause(); });
if (!touch) {
  addEventListener('mousemove', e => { if (run && (document.pointerLockElement || drag)) game.look(e.movementX * S0, e.movementY * S0); });
  addEventListener('mousedown', e => { if (game?.mode !== 'play' || paused || e.target.closest('button,li,nav')) return; if (!document.pointerLockElement) grab(); if (e.button === 0) { press(true); drag = true; } else if (e.button === 2) game.next(); });
  addEventListener('mouseup', e => { if (e.button === 0 && game) { game.on.fire = false; drag = false; } }); addEventListener('contextmenu', e => e.preventDefault()); addEventListener('wheel', e => { if (run && game?.mode === 'play') game.scroll(-e.deltaY); }, { passive: true });
}
const held = {}; const keys = () => { game.on.sx = (held.KeyD || held.ArrowRight ? 1 : 0) - (held.KeyA || held.ArrowLeft ? 1 : 0); game.on.sy = (held.KeyW || held.ArrowUp ? 1 : 0) - (held.KeyS || held.ArrowDown ? 1 : 0); };
addEventListener('keydown', e => { if (!game || game.mode !== 'play') return; if (e.code === 'Escape' || e.code === 'KeyP') { pause(); return; } if (!run) return; if (['Tab', 'Space'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault(); held[e.code] = true; keys(); if (e.repeat) return; if (e.code === 'Tab' || e.code === 'KeyE') game.next(); else if (e.code === 'KeyQ') game.decoy(); else if (e.code === 'KeyR' || e.code === 'KeyZ') game.free(); else if (e.code === 'Space') press(true); else if (/^Digit[1-4]$/.test(e.code)) game.pick(+e.code[5] - 1); });
addEventListener('keyup', e => { held[e.code] = false; if (game) { keys(); if (e.code === 'Space') game.on.fire = false; } }); addEventListener('blur', () => { for (const k in held) held[k] = false; if (game) { keys(); game.on.fire = false; } });

// ---- touch: drag anywhere to aim
const tap = (q, down, up) => { const b = $(q); b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); down(); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => up?.()); };
tap('#bFire', () => press(true), () => game.on.fire = false); tap('#bNext', () => game.next()); tap('#bFree', () => game.free()); tap('#bDecoy', () => game.decoy());
if (touch) { let id = null, px = 0, py = 0; view.addEventListener('pointerdown', e => { if (id === null) { id = e.pointerId; px = e.clientX; py = e.clientY; } }); addEventListener('pointermove', e => { if (e.pointerId !== id || !run || game?.mode !== 'play') return; const k = .0042 * 720 / Math.max(360, Math.min(innerHeight, innerWidth)) * .6; game.look((e.clientX - px) * k, (e.clientY - py) * k); px = e.clientX; py = e.clientY; }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerId === id) id = null; }); addEventListener('touchmove', e => e.preventDefault(), { passive: false }); }

// ---- gamepad
const was = {}; function pad(dt) { const p = navigator.getGamepads?.()[0]; if (!p || game.mode !== 'play') return; const z = v => Math.abs(v) < .14 ? 0 : v * Math.abs(v), b = i => !!p.buttons[i]?.pressed, hit = i => { const r = b(i) && !was[i]; was[i] = b(i); return r; }; const x = z(p.axes[2]) || z(p.axes[0]), y = z(p.axes[3]) || z(p.axes[1]); if (x || y) game.look(x * dt * 2.1, y * dt * 1.6); if (b(7) !== was.f) { was.f = b(7); press(b(7)); } if (hit(5) || hit(0)) game.next(); if (hit(1)) game.free(); if (hit(4)) game.decoy(); if (hit(2)) game.pick((game.arm + 1) % 4); if (hit(9)) pause(); }

if (T.stepped || T.open) window.POLAR = { get game() { return game; }, get stage() { return stage; }, get fx() { return fx; }, step, play, THREE, get ready() { return ready; } };
boot().catch(e => { console.error(e); fail('加载失败', '刷新页面再试一次。如果仍然失败，请更新浏览器。'); });
