import {opening,closing,coach,curtain,tremble,commentary,tally} from './cinema.js';
import {briefing,operationHud,finishChapter,victoryRule} from './briefing.js';
import {prepareSupport,supportTick,settle} from './rewards.js';
import {SCALES,might} from './operations.js';
// Screens, camera session, touch control. The fight itself lives in game.js.
import { overviewHud } from './overview.js';
import { tacticalControls } from './commands.js';
import { TABLES, TABLE_NAMES, ROOMS as ARENAS, DOMAINS, room as arena } from './table.js';
import * as THREE from 'three';
import { cockpit } from './cockpit.js';
import { Game } from './game.js';
import { Field, tableScale } from './field.js';
import { TANKS, PERKS, short, TYPES } from './battle.js'; import { REACH } from './powers.js'; import { loadSoldier } from './crowd.js';
import { loadModels, forget, TEAM } from './models.js'; import { forces, autoTake } from './army.js'; import { place, muster, buildMuster, honours, nameBuild } from './muster.js'; import { Duel, openWire, room, lobby, newCode, isCode } from './net.js'; import { svg } from './qr.js';
import { loadFx, LATE } from './fx.js';
import { Audio3 } from './audio.js';

const $ = s => document.querySelector(s), clamp = (v, a, b) => v < a ? a : v > b ? b : v, nap = ms => new Promise(r => setTimeout(r, ms));
const T = {
  versus: '人机对战', virtual: '改用虚拟战场', mp: '自选部队', mq: '快速开局',
  ma: '百人迎战三辆坦克', mb: '100 对 100', mc: '大规模会战', mr: '随机对战',
  go: '开战', take: '自动编队', wipe: '清空编队', less: '移除', hands: '部署方式', h0: '自动', h1: '手动',
  auto: '自动部署', edit: '调整编队', budget: '可用点数', vet: '老兵', hero: '英雄', fell: '阵亡',
  units: ['步兵班', '无人机手', '迫击炮手', '防空兵', '狙击手', '自爆摩托', '导弹皮卡', '轮式坦克', '自行高炮', '主战坦克', '激光坦克', '等离子坦克', '重型坦克', '步行机甲', '火箭炮车', '多管火箭炮', '自行榴弹炮', '燃烧火箭炮', '电磁轨道炮', '电子干扰车', '黄蜂无人机', '蝠鲼无人机', '武装直升机', '攻击机'],
  you: '我方', foes: '敌方', copy: '复制链接', copied: '已复制链接',
  load: '正在加载', credits: '制作与鸣谢', camera: '正在启动相机', find: '请将相机对准桌面', move: '请围绕桌面缓慢移动手机',
  more: '快好了，请从另一侧拍摄桌面', ready: '桌面已就绪', down: '请向下倾斜手机，对准桌面', slower: '请再慢一点',
  done: '开始战斗', build: '正在生成战场',
  aim: '在桌面上拖出空袭路线', spot: '点击桌面选择目标位置', all: '全选',
  smoke:'烟幕掩护', feint:'佯攻', strike: '空袭', orbital: '轨道激光', barrage: '炮火覆盖', shield: '能量护盾',
  win: '胜利', lose: '战败', draw: '平局', again: '再战一局', redo: '重新挑战', next: '沿用编队继续作战',
  row: '连胜', nameIt: '给编队命名', what: '编队名称', whose: '单位名称', give: '命名', save: '保存', rename: '重命名', builds: '我的编队',
  rescan: '重新扫描', resume: '继续战斗', sound: '声音', size: '单位大小（改后重开）', s: '小', m: '中', l: '大', exit: '退出',
  left: '个单位存活', lost: '未找到桌面，请重新对准', close: '关闭', on: '开', off: '关', full: '全屏', unfull: '退出全屏', nofull: '当前环境不支持全屏', restart: '重新开始',
  allowed: '已获得权限，请再点一次“人机对战”', denied: '无法访问相机', deniedT: '请允许本页面使用相机和动作传感器，然后重试。',
  nosup: '当前环境无法使用相机', nosupT: '请复制链接，粘贴到 Safari 地址栏中打开。当前应用内无法使用相机。',
  fail: '相机启动失败', broke: '加载失败', gone: '设备已停止图形渲染', retry: '重试', here: '在这里开战', back: '返回',
  small: '桌面空间不足', smallT: '请腾出一些空间，或让整个桌面进入画面。', bare: '未识别出桌面物体', bareT: '无法判断桌面物体的形状。',
  bareFew: '采集的画面太少，请缓慢移动手机，从不同角度扫描桌面。', bareOld: '当前浏览器不支持物体形状识别。iPhone 需要 iOS 26 或更高版本。', bareGo: '按空桌面开战',
  duo: '双人对战', real2: '与身边的朋友同桌对战', friend2: '邀请朋友在虚拟桌面对战', any2: '在虚拟桌面随机匹配',
  host2: '对手正在扫描桌面', meet2: '正在识别同一张桌子', lost2: '桌面匹配失败', lost2T: '请从对手刚才的位置开始，围绕同一张桌子缓慢移动手机。',
  near2: '请并排坐在同一张桌子旁，用另一部手机扫码，或分享链接。', one2: '请你先扫描', one2T: '完成后，请对手从相同位置扫描这张桌子。',
  hold2: '请对手先扫描', hold2T: '请站在对手旁边，等对手扫完，再从同一位置扫描这张桌子。',
  turn2: '轮到你了', turn2T: '请从对手刚才的位置扫描同一张桌子。', next2: '轮到对手扫描了', next2T: '请把刚才扫描的位置让给对手。',
  plain2: '桌面缺少明显特征', plain2T: '请在桌上放几件物品，方便另一部手机识别。', send2: '分享链接', scan2: '请用另一部手机扫码，或分享链接。',
  full2: '房间已满', seek2: '等待另一位玩家加入', cancel: '取消', set2: '准备就绪', picks2: '对手正在编队', isSet2: '对手已就绪',
  wait2: '等待对手', catch2: '正在同步战况', net2: '网络连接失败', away2: '对手掉线，电脑已接管', left2: '对手退出，电脑已接管',
  gone2: '对手已退出', back2: '对手已重新连接', again2: '对手想再战一局', re2: '再战一局', split2: '对战不同步', split2T: '两台设备的战况不一致，请重新开始。',
};
const LINK = location.origin + location.pathname, TOUCH = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
async function copyLink(link = LINK) { try { await navigator.clipboard.writeText(link); toast(T.copied, 'msg', 2500); } catch { const a = document.createElement('textarea'); a.value = link; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); ok ? toast(T.copied, 'msg', 2500) : link === LINK ? panel(T.nosup, LINK, [[T.virtual, () => virtual(true), 'main']]) : $('#panel p').textContent = link; } }
function speak() {
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = T[e.dataset.t]; $('#mine').dataset.name = T.you; $('#foe').dataset.name = T.foes; for (const b of document.querySelectorAll('.back')) b.setAttribute('aria-label', T.back); $('#wipe').setAttribute('aria-label', T.wipe); $('#wipe').title = T.wipe; $('#budgets').setAttribute('aria-label', T.budget); for (const b of document.querySelectorAll('#perks button')) { b.setAttribute('aria-label', T[b.dataset.p]); b.title = T[b.dataset.p];
    const label=document.createElement('span');
    label.textContent=({strike:'空袭',orbital:'激光',barrage:'炮击',shield:'护盾'})[b.dataset.p];
    b.append(label);
    const item=document.createElement('li');
    item.className='skillSign';item.append(b.querySelector('svg').cloneNode(true),b.title);
    $('#legend').append(item); }
}
speak();
const BASE = window.TW_BASE || './', TEST = window.TW_TEST || null;

/** the picture needs WebGL 2. Without it the page says so instead of loading for ever */
function screenOrWords() {
  try { return new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!TEST }); }
  catch (e) {
    $('#boot').hidden = true;
    panel('无法显示战场画面', '浏览器没有开启图形加速（WebGL 2）。请更新浏览器，或在浏览器设置里打开“使用图形加速”，然后重试。', [[T.retry, () => location.reload(), 'main'], ['返回大厅', () => location.assign(Desk.url('./'))]]);
    throw e;
  }
}
const canvas = $('#view'), renderer = screenOrWords();
renderer.setPixelRatio(1); renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
const audio = new Audio3(BASE + 'snd/'); let lib = {}, fxData, game, ar = null, state = 'boot', W = 1, H = 1, ratio = Math.min(2, devicePixelRatio || 1), last = 0, paused = false, sizeK = 1, frameN = 0, grid = 0, gridT = 0;

let upright = innerWidth < innerHeight;
function resize() { W = innerWidth; H = innerHeight; const w = Math.round(W * ratio), h = Math.round(H * ratio); if (canvas.width !== w || canvas.height !== h) { renderer.setSize(w, h, false); } game?.world.u.uRes.value.set(w, h); ar?.resize?.(w, h); const o = W < H; if (o !== upright) { upright = o; if (state === 'fight' || state === 'place') frameArmies(); } if (state === 'home') stage(); }
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250));

// ---------- one frame ----------
function tick(f) {
  const now = TEST?.clock ? TEST.clock() : f?.show || performance.now(), dt = Math.max(0, Math.min(.1, (now - last) / 1000 || .016)); last = now; if (!game || !f || state === 'army') return; if (P3.size) { P3.size = false; resize(); } renderer.info.reset();
  if (!ar.virtual) renderer.resetState(); const G = game, w = G.world; w.setFeed(f); w.setCamera(f, G.toLocal || null, 1 / (G.tank || .06),pilot.cockpitNear); w.setLight(f.light);
  if (!ar.virtual && (state === 'scan' || state === 'find') && f.tracking === 'normal' && frameN % 5 === 0) w.probe(f);
  if (grid > 0) { gridT += dt * 13; if (gridT > 34) grid = Math.max(0, grid - dt * 1.6); w.u.uGrid.value = grid; w.u.uGridT.value = gridT; } else w.u.uGrid.value = 0;
  if (Desk.mobile && H > W && state === 'fight' && !paused && !duo()) $('#pause').click();
  pilot.input(); if (!pilot.active) { steerView(dt); follow(now); riding(now); }
  G.speed = tempo > 1 && state === 'fight' && !duo() && !pilot.active && !G.battle?.over ? tempo : 1;
  if (!paused) G.update(dt); else { G.fx?.beginFrame(); } tremble(canvas, pilot.active || paused ? 0 : G.fx?.shake || 0, now / 1000); w.render(dt < .024 && !TEST?.stepped); if (pilot.active) pilot.film(renderer, G, ratio); frameN++;
  if (state === 'fight') { if (f.tracking !== 'normal' && f.tracking !== undefined) lostT += dt; else lostT = 0; toast(lostT > 1.2 ? T.lost : null, 'lost'); pilot.sync(); operationHud(G,toast,aim);
    if(!paused && !demoMode && !duo())supportTick(G.battle,v=>{paused=v;},s=>toast(s,'hint'));
    if(!pilot.active){pips(); perkBar(); orders.sync(); overview.draw(W,H);} feed.tick(); if (G.sel.size) lesson.did('pick'); } if (duel) line(dt);
  if (state === 'fight' && !paused && !TEST?.stepped) pace(now);
}
let lostT = 0;
// The phone draws the fight as finely as it can keep up with: every three seconds the pictures are counted; too few, and the next ones are a step coarser. A step that does not help is taken back. The new size is set right before a picture is drawn: a resized canvas is empty until then.
const P3 = { t: 0, n: 0, last: 0, wait: 0, done: false }; function pace(now) {
  if (P3.done) return; if (!P3.t || now - P3.t > 6000) { P3.t = now; P3.n = 0; return; } P3.n++; if (now - P3.t < 3000) return; const fps = P3.n * 1000 / (now - P3.t); P3.t = now; P3.n = 0; P3.fps = fps; if (P3.wait-- > 0) return;
  if (P3.last) { const more = fps > P3.last * 1.06; P3.last = 0; if (!more) { ratio += .25; P3.done = P3.size = true; return; } } if (fps < 47 && ratio > 1.5) { P3.last = fps; ratio -= .25; P3.wait = 1; P3.size = true; }
}

// ---------- screens ----------
const still = matchMedia('(prefers-reduced-motion: reduce)');
/** the first screen is the chosen table with a fight on it, in the free place beside the buttons */
function stage(now) {
  if (!ar?.frameAll || !demoMode || state !== 'home' || !game?.field) return;
  if (W < H) { ar.recenter(); return; }
  const M = new THREE.Matrix4(), F = game.field.bounds, big = !!surface.domain; if (surface.toWorld) M.fromArray(surface.toWorld); const L = $('#homeUi .acts').getBoundingClientRect().right;
  ar.frameAll([[F.minx, F.minz], [F.maxx, F.minz], [F.minx, F.maxz], [F.maxx, F.maxz]].map(([x, z]) => new THREE.Vector3(x * .84, 0, z * .84).multiplyScalar(game.tank).applyMatrix4(M)), [Math.min(.46, (L - 40) / W), big ? .1 : .06, .02, .05], big ? [Math.PI / 2] : [.55], now);
}
const show = s => { state = s; document.body.dataset.state = s;
  // The outgoing panel still fades for .3s. A second finger must reach
  // the same canvas even if it lands over the old map card or army shop.
  for (const panel of document.querySelectorAll('.ui:not(#hud)')) panel.inert = s === 'fight';
  if (s !== 'fight') { pilot.leave(false); curtain(); lesson.stop(); }
  if (s === 'over') toast(null, 'hint');
  if (s === 'fight') {
    $('#tempo').hidden = !!duo(); if (!TEST && !demoMode && !duo() && ar?.virtual) lesson.start(); feed.clear(); orders.reset(ar?.virtual); overview.reset(); operationHud(game,toast,aim);
    const controls = TOUCH ? '拖动转视角，点选部队后点地面移动、点敌人集火' : '左键拖动转视角，WASD 平移，点选部队后点地面移动', rule = game.battle?.ops && !mission ? '取胜：'+victoryRule(game.battle.ops) : '';
    toast(mission ? mission.title+' · '+mission.brief : rule || controls, 'hint', rule ? 5200 : 3300);
  } }; let toastK = null;
function toast(t, key = 'msg', ms = 0) { const e = $('#toast'); if (t == null) { if (toastK === key) { e.classList.remove('on'); toastK = null; } return; } if (toastK === key && e.textContent === t) return; toastK = key; e.dataset.kind = key; e.textContent = t; e.classList.add('on'); clearTimeout(e._t); if (ms) e._t = setTimeout(() => toast(null, key), ms); }
function panel(title, text, buttons, code = '') { const p = $('#panel'); p.querySelector('.code').innerHTML = code && svg(code); p.querySelector('h2').textContent = title; p.querySelector('p').textContent = text || ''; const b = p.querySelector('.acts'); b.replaceChildren(...buttons.map(([t, f, cls, stay]) => { const e = document.createElement('button'); e.className = 'btn ' + (cls || ''); e.textContent = t; e.onclick = () => { if (!stay) p.classList.remove('on'); f(); }; return e; })); p.classList.add('on'); }
let shown = ''; const scales = [$('#mine'), $('#foe')];
/** the balance at the top: even at the start, then by what each side has kept of its opening strength */
function pips() {
  const B = game.battle; if (!B?.ops) return;
  const own = might(B, game.me), foe = might(B, 1 - game.me), sum = own + foe, part = sum ? Math.round(100 * own / sum) : 50;
  const share = own && foe ? clamp(part, 1, 99) : part, n = [game.me, 1 - game.me].map(t => B.ops.roster.filter(s => s.team === t && s.type !== 'fpv' && s.crew.some(u => u.alive)).length);
  const key = share + '|' + n; if (key === shown) return; shown = key;
  scales.forEach((e, i) => { const v = i ? 100 - share : share; e.querySelector('b').textContent = v + '%'; e.querySelector('small').textContent = '余 ' + n[i]; e.setAttribute('aria-label', e.dataset.name + '战力占比 ' + v + '%，剩余 ' + n[i] + ' 个单位'); });
  $('#balance').style.setProperty('--share', share + '%');
}
let left = ''; function perkBar() { const Q = game.battle?.perks?.[game.me]; if (!Q) return; const key = PERKS.map(k => Q[k] || 0).join(); if (key === left) return; const fresh = left === ''; left = key;      // only the strikes that were bought
  for (const b of document.querySelectorAll('#perks button')) { const n = Q[b.dataset.p] || 0; if (fresh) b.hidden = n <= 0; b.disabled = n <= 0; b.querySelector('b').textContent = n; b.setAttribute('aria-label',b.title+'，剩余 '+n+' 次'); } }

// ---------- battle ----------
const open = F => { let n = 0; for (let i = 0; i < F.wall.length; i++) if (!F.wall[i]) n++; return n * F.cell * F.cell; };
function plan(surface, want = 0, own = sizeK) {
  if (surface.domain) return {size:surface.tank*own, count:Math.max(TANKS, Math.min(15,want)), area:surface.width*surface.depth/(surface.tank*surface.tank)};
  const u = surface.unitsPerMetre || 1; let size = .06 * u, F = new Field(surface, size), a = open(F); size = clamp(size * Math.sqrt(a / clamp(want, 135, 230)), .040 * u, .074 * u) * own; F = new Field(surface, size); a = open(F); return { size, count: clamp(Math.round(a / 16), 3, TANKS), area: a };
}
const VROOM = 150;      // how much army the drawn table takes before the units get smaller
// virtual table: your side at the bottom, both armies in view, clear of the counters and the buttons
function frameArmies(now, bearing=Math.PI/2) {
  const B = game?.battle; if (!ar?.frameAll || !B || demoMode || !surface) return; if (ar.orb) ar.orb.held = false; const M = new THREE.Matrix4(); if (surface.toWorld) M.fromArray(surface.toWorld); const U = B.units.filter(u => u.alive && (!u.air || surface.domain === 'air') && (!game.hold || u.team === game.me)); if (game.hold) { frameHalf(M, now); return; } const pts = U.map(u => new THREE.Vector3(u.x, u.y, u.z).multiplyScalar(game.tank).applyMatrix4(M)); if (pts.length < 2) return;
  for (const z of B.ops?.zones || []) pts.push(new THREE.Vector3(z.x, 0, z.z).multiplyScalar(game.tank).applyMatrix4(M));      // what is fought for belongs in the picture
  if (surface.domain === 'air') { skyView(bearing, now); return; }
  if (surface.domain) {
    const y = surface.domain === 'air' ? game.tank*8 : 0;
    const corners = [-1,1].flatMap(s => [-1,1].map(t => new THREE.Vector3(s*surface.width*.48,y,t*surface.depth*.48)));
    ar.frameAll(corners, [.03, Math.min(52/H,.14), .03, Math.min(42/H,.12)], [bearing], now);
    return;
  }
  const mid = t => { let x = 0, z = 0, n = 0; U.forEach((u, i) => { if (u.team === t) { x += pts[i].x; z += pts[i].z; n++; } }); return n ? [x / n, z / n] : null; }, a = mid(game.me), b = mid(1 - game.me); if (!a || !b) return; const az = Math.atan2(a[1] - b[1], a[0] - b[0]), low = H < 520;
  // From the side, own troops on the left as in the score above.
  ar.frameAll(pts, [40 / W, (low ? 112 : 122) / H, 40 / W, (low ? 88 : W < H ? 128 : 84) / H], W < H ? [az] : [az - 1.45, az - 1.75, az - 1.1], now);
}
/** the air battle moves through the whole room: the camera keeps the fighters in the picture until a hand takes it */
function skyView(bearing, now) {
  const B = game.battle, M = new THREE.Matrix4(); if (surface.toWorld) M.fromArray(surface.toWorld);
  const seen = B.veh.filter(u => u.alive && (u.team === game.me || !u.hid)), jets = seen.filter(u => !u.T.awacs), L = jets.length ? jets : seen; if (!L.length) return;
  // One straggler in five may leave the picture; otherwise a single jet on its way home makes all the others specks.
  const mid = k => L.map(u => u[k]).sort((a, b) => a - b)[L.length >> 1], mx = mid('x'), mz = mid('z');
  const core = [...L].sort((a, b) => Math.hypot(a.x - mx, a.z - mz) - Math.hypot(b.x - mx, b.z - mz)).slice(0, Math.max(2, Math.ceil(L.length * .8)));
  const pts = core.map(u => new THREE.Vector3(u.x, u.y, u.z).multiplyScalar(game.tank).applyMatrix4(M)); pts.near = .4;
  ar.frameAll(pts, [.07, Math.min(.18, 96 / H), .07, Math.min(.2, 104 / H)], [bearing], now);
}
/** On request the picture rides along with a missile until it strikes, and then goes back. Any touch of the camera ends it. */
let ride = null;
function rideAlong({ u, name }) {
  const o = ar?.orb; if (!o || state !== 'fight' || pilot.active) return;
  ride = { u, name, shot: null, end: 0, wait: performance.now() + 5000, back: ride?.back || [o.taz, o.tel, o.td, o.tx, o.tz] }; o.held = false;
}
function riding(now) {
  const o = ar?.orb, B = game.battle; if (!ride) return;
  if (!o || state !== 'fight' || pilot.active || o.held || !B) { ride = null; return; }
  if (ride.end) { if (now > ride.end) { [o.taz, o.tel, o.td, o.tx, o.tz] = ride.back; o.speed = 2.4; ride = null; } return; }
  const live = s => B.shots.includes(s) && !s.down; if (!ride.shot || !live(ride.shot)) { const next = B.shots.filter(s => s.asm && s.by === ride.u && s.name === ride.name && !s.down).sort((a, b) => a.life - b.life)[0]; if (!next) { if (ride.shot || now > ride.wait) ride.end = now + (ride.shot ? 1900 : 0); return; } ride.shot = next; }
  const s = ride.shot, k = game.tank, v = Math.hypot(s.vx, s.vz), ahead = Math.min(5, v * .5);
  o.tx = (s.x + s.vx / (v || 1) * ahead) * k; o.tz = (s.z + s.vz / (v || 1) * ahead) * k; o.td = k * (11 + s.y * 2.1); o.tel = .36; o.speed = 5;
  if (v > 1) { let a = Math.atan2(-s.vz, -s.vx) + .5; while (a - o.taz > Math.PI) a -= 2 * Math.PI; while (a - o.taz < -Math.PI) a += 2 * Math.PI; o.taz = a; }
}
let skyT = 0;
function follow(now) {
  if (surface?.domain !== 'air' || state !== 'fight' || paused || pilot.active || !ar?.orb || ar.orb.held || TEST || game.battle.over || now - skyT < 3500) return;
  skyT = now; const o = ar.orb, was = [o.tx, o.tz, o.td]; skyView(o.taz); o.speed = 1.6;
  if (Math.hypot(o.tx - was[0], o.tz - was[1]) < was[2] * .1 && Math.abs(o.td / was[2] - 1) < .18) [o.tx, o.tz, o.td] = was;      // not worth a move
}
/** placing: the own half fills the screen, the enemy's side at the top */
function frameHalf(M, now) {
  const B = game.battle, F = game.field, h = B.half, pts = [], b = F.bounds; for (let x = b.minx; x <= b.maxx; x += .5) for (let z = b.minz; z <= b.maxz; z += .5) { const k = B.inside(x, z, game.me); if (k > -.4 && k < 9 && F.solid(x, z) > -1e3) pts.push(new THREE.Vector3(x, 0, z).multiplyScalar(game.tank).applyMatrix4(M)); }
  const o = new THREE.Vector3(h.dx, 0, h.dz).multiplyScalar(game.me ? -1 : 1).transformDirection(M), az = Math.atan2(-o.z, -o.x); if (pts.length > 2) ar.frameAll(pts, [18 / W, Math.min(.2,70 / H), 18 / W, Math.min(.24,176 / H)], [az], now);
}
// the examples: soldiers a side, vehicles a side, how long a tank is on the table (metres)
const ONE = {strike:1,orbital:1,barrage:1,shield:1}, EACH = ['segol', 'mech', 'plasma', 'pickup', 'mlrs', 'warthog', 'biker', 'sau', 'tos', 'heli', 'rail', 'jammer'];
let customMap = null;
const mapId = Desk.params.get('map');
const theater = !Desk.params.has('r') && !Desk.params.has('a') && !mapId && arena(Desk.params.get('t') || TEST?.table);
const domain = theater?.domain || 'land';
// The real desk, seen through the camera, is chosen on maps.html like any other battlefield.
const live = TOUCH && !theater && !mapId && Desk.params.has('live');
// A still of this battlefield replaces the unattended exhibition match on touch devices, and when
// the front was just changed: looking through land, air and sea must not load three battlefields.
const stillHome = (TOUCH || Desk.params.has('still')) && !TEST && !Desk.params.has('r') && !Desk.params.has('a');
document.body.dataset.domain = domain;
sizeK=SCALES[domain][1];
document.querySelectorAll('#sizes button').forEach((button,i)=>button.dataset.k=SCALES[domain][i]);
buildMuster(T, BASE, domain);
/** the card on the first screen: which battlefield it will be. It is chosen on one page only, maps.html */
function fieldCard(kind, name, shot, at) {
  $('#fieldKind').textContent = kind; $('#tableT').textContent = name;
  const box = $('#fieldShot');
  if (stillHome) { document.body.style.setProperty('--preview', innerWidth * devicePixelRatio > 1100 && shot.includes('ui/fields/') ? shot.replace('.webp', '-xl.webp') + ', ' + shot : shot); document.body.classList.add('stillHome'); }
  if (shot instanceof HTMLCanvasElement) box.replaceChildren(shot); else box.style.background = shot;
  $('#fieldCard').href = Desk.url('maps.html', { target: 'army', ...at });
}
async function loadBattlefield() {
  if (theater) {
    fieldCard(DOMAINS[domain]+' · 预设战场',theater.name,photo(plateK),{t:plateK});
  } else {
    if (mapId && !Desk.params.has('r') && !Desk.params.has('a')) try { customMap = await Desk.load(mapId); } catch { /* the preset table stays */ }
    if (live && !customMap) { const shot = `url("${new URL('scenes/lobby.webp', location.href)}")`; fieldCard('我的桌面', '相机实景', shot+' center / cover', { tab: 'desk', map: 'live' }); $('#fieldShot').style.background = shot+' 88% 78% / 320%'; return; }
    if (!customMap) {
      if (mapId) toast('未找到这个战场，请重新选择', 'msg', 5000);
      fieldCard('预设桌面', TABLE_NAMES[plateK], photo(plateK), { t: plateK });
      return;
    }
    fieldCard('我的桌面', customMap.name, `url("${customMap.photo}") center / cover`, { map: customMap.id });
  }
  $('#homeUi').classList.add('picked');
  if (!theater) $('#duo').textContent = T.duo + '（' + TABLE_NAMES[plateK] + '）';
}
let plateK = new URLSearchParams(location.search).get('t') || TEST?.table || (() => { try { return localStorage.getItem('tw-table'); } catch { } })() || '', roomT = null; if (!theater) { if (!TABLES.includes(plateK)) plateK = TABLES[0]; try { localStorage.setItem('tw-table', plateK); } catch { } }
const MODES = { a: { men: [100, 0], army: [[], ['segol', 'segol', 'heavy']], hp: [1, 4.8], size: .072 }, b: { men: [100, 100], army: [[], []], size: .066 }, c: { men: [20, 20], pilots: [2, 2], mortars: [2, 2], sams: [2, 2], snipers: [1, 1], army: [EACH, EACH], size: .072 } }; let modeK = TEST?.mode || new URLSearchParams(location.search).get('m') || 'p'; if (theater || !MODES[modeK] && modeK !== 'r') modeK = 'p';
// Land, air and sea stand above the battlefield card. Each one opens the table last used there.
try { if (theater) localStorage.setItem('tw-table-' + domain, plateK); } catch { }
for (const a of document.querySelectorAll('#fronts a')) {
  const k = a.dataset.front, here = k === domain, held = (() => { try { return localStorage.getItem(k === 'land' ? 'tw-table' : 'tw-table-' + k); } catch { } })();
  const known = k === 'land' ? TABLES : Object.keys(ARENAS).filter(id => ARENAS[id].domain === k);
  a.href = Desk.url('army.html', { t: known.includes(held) ? held : known[0], still: '1' }); if (here) a.setAttribute('aria-current', 'page');
  // The lobby stays one step back, however often the front is changed.
  a.onclick = e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); if (!here) location.replace(a.href); };
}
const mission=briefing(plateK,!mapId && !Desk.params.has('r') && !Desk.params.has('a'));
if(mission)modeK='p';
const SHOWN = domain === 'sea' ? [{fujian:1,nanchang:1,yueyang:1},{ford:1,burke:1,freedom:1}]
  : domain === 'air' ? [{j20:2,j10:2},{f22:2,f16c:2}] : [{ squad: 1, ztz99a: 1, pgz09: 1, manta: 1, phl191: 1, operator: 1 }, { mech: 1, squad_us: 2, warthog: 1, operator_us: 1 }], pair = (a, b) => ({ crews:[a.crews,b.crews], nations:[a.nation || '', b.nation || ''], men: [a.men, b.men], pilots: [a.pilots, b.pilots], mortars: [a.mortars, b.mortars], sams: [a.sams, b.sams], snipers: [a.snipers, b.snipers], army: [a.army, b.army], perks: [a.perks, b.perks], vets: a.vets, size: .072, fit: true }), any = () => ({ ...forces(autoTake(Math.random, 100, {}, false)), perks: ONE });
/** who fights: a fixed battle, two random armies, or the player's army for points against a random one of the same worth */
// foe: the enemy of the last fight; a rematch brings the same one, everything else a new one
let foe = null, redo = false;
const sides = () => mission ? pair(forces(mission.army,[],mission.side),forces(mission.enemy,[],mission.rival)) : modeK === 'r' ? pair(any(), any()) : modeK !== 'p' ? MODES[modeK] : demoMode ? pair(...SHOWN.map(A => theater ? forces(A) : ({ ...forces(A), perks: ONE }))) : pair(muster.forces(), foe = redo && foe || muster.opponent());
function choose(k) { modeK = k; const own = k === 'p'; $('#own').setAttribute('aria-pressed', own); $('#quick').setAttribute('aria-pressed', !own); $('#quick b').textContent = own ? '' : T['m' + k]; for (const b of document.querySelectorAll('#quicks button')) b.setAttribute('aria-selected', b.dataset.m === k); }
/** the list of quick battles */
function drop(on) { $('#modes').classList.toggle('open', on); $('#quick').setAttribute('aria-expanded', on); }
/** the loading bar: how much is here, 0 to 1; `now`: a new start, without running back */
function filled(k, now) { const b = $('#boot'), put = v => b.style.setProperty('--k', v.toFixed(3)); if (now || !b.classList.contains('go')) { const c = now ? k : +getComputedStyle(b).getPropertyValue('--k') || 0; b.style.transition = 'none'; b.classList.add('go'); put(c); void getComputedStyle(b).getPropertyValue('--k'); b.style.transition = ''; } put(k); b.setAttribute('aria-valuenow', Math.round(k * 100)); }
/** the vehicles this fight needs, fetched once */
async function need(M, onProgress) { const names = [...new Set([...M.army.flat(), ...M.army.flat().flatMap(k => TYPES[k].wingOptions || TYPES[k].carrier).filter(Boolean), ...(theater ? [] : ['jet']), ...(M.pilots?.some(n => n) ? ['hornet'] : [])])], fresh = names.filter(n => !lib[n]); if (game && Object.keys(lib).length + fresh.length > (TOUCH ? 10 : 99)) for (const n of Object.keys(lib)) if (!names.includes(n) && n !== 'hornet' && n !== 'jet') { game.part(lib[n]); forget(lib, n); for (const k of [0, 1]) warmed.delete(n + k); } if (fresh.length) { await loadModels(BASE + 'models/', renderer, fresh, onProgress, lib); game?.tips(fresh); } if (fxData) { const big = names.includes('tos'); await Promise.all(Object.keys(LATE).map(k => fxData.extra(k, big).catch(e => console.warn('blast', e?.message)))); for (const k in LATE) game?.fx?.late(k); } return names; }
/** how much table the armies need */
const bulk = M => 2 * Math.max(...[0, 1].map(t => M.army[t].length * 7 + (M.men[t] / 5 + ((M.pilots?.[t] || 0) + (M.mortars?.[t] || 0) + (M.sams?.[t] || 0) + (M.snipers?.[t] || 0)) * .4) * 3));
const sidesOf = D => ({ ...pair(...D.setup.forces), foeVets: D.setup.forces[1].vets });
let deployN = 0;
async function deploy() {
  const my = ++deployN; toast(T.build, 'build'); while (ar && !ar.frame) await nap(16); const D = duel?.setup && ['load', 'fight', 'over'].includes(duel.phase) ? duel : null, M = D ? sidesOf(D) : sides(), big = bulk(M), p = plan(surface, big, D ? SCALES.land[1] : sizeK); if (ar.virtual && !surface.domain) p.size = tableScale(surface.table,M.size,D ? SCALES.land[1] : sizeK,M.fit ? clamp(Math.sqrt(VROOM / big),.72,1) : 1) * (surface.unitsPerMetre || 1); if (p.area < 26 && surface.table === 'photo') {
    toast(null, 'build'); $('#boot').classList.remove('on');
    panel('可通行区域太小', '请调整掩体或桌面边界。', [['编辑战场', () => location.assign(Desk.url('desk-battle/', { map: mapId, target: 'army' })), 'main'], ['返回大厅', () => location.assign(Desk.url('./'))]]);
    return;
  }
  if (p.area < 26) { toast(null, 'build'); panel(T.small, T.smallT, [[T.rescan, () => scan().catch(failed), 'main'], [T.virtual, () => virtual(true)]]); return; }
  if (ar.virtual) { game.world.scene.environment = ar.env; game.world.envReal = true; }
  surface.live = !ar.virtual;
  game.setSurface(surface, p.size);
  if (surface.live && (!D || D.side === 0)) {
    const field = game.field;
    ar.watchCover?.(surface,p.size,rows =>
      game.field === field && state === 'fight' && !paused && game.command(['cover',rows]));
  }
  game.world.setCamera(ar.frame, game.toLocal, 1 / p.size); const cover = !demoMode && ar.virtual && M.army.flat().some(n => !lib[n]); if (cover) filled(.04, true); const late = cover && setTimeout(() => { if (my === deployN) $('#boot').classList.add('on'); }, 200), names = await need(M, cover ? k => filled(.04 + .8 * k) : null).catch(e => { console.warn('load', e?.message); return null; }); clearTimeout(late); if (!names) { $('#boot').classList.remove('on'); toast(null, 'build'); if (my === deployN) panel(T.broke, '', [[T.retry, () => { $('#panel').classList.remove('on'); deploy(); }, 'main']]); return; } grid = ar.virtual ? 0 : 1; gridT = 0; const cold = names.filter(n => !warmed.has(n + (ar.virtual ? 0 : 1))), hold = !mission && !demoMode && !D && modeK === 'p' && muster.hand && !TEST?.auto, seed = TEST?.seed ?? (Math.random() * 1e9 | 0), c = game.cam.position; const ask = { surface, size: p.size, count: p.count, drones: p.count > 3 ? 2 : 1, seed, viewer: [c.x, c.z] }, [f] = await Promise.all([{ hp: M.hp || [1, 1] }, !cold.length || TEST && !TEST.warm ? 0 : (cold.forEach(n => warmed.add(n + (ar.virtual ? 0 : 1))), game.warm(cold))]); if (!TEST) { filled(1); if (!TOUCH) await nap(500); } if (my !== deployN) return;   // another battle was picked meanwhile
  $('#boot').classList.remove('on'); toast(null, 'build'); if (D) { $('#earnings').hidden=$('#support').hidden=true; return together(D, M); } if (!mission && !demoMode && modeK === 'p') muster.march(!redo && muster.matched); redo = false; game.start({ mission, difficulty:demoMode?null:mission?.difficulty||$('#difficulty').value, operations:!demoMode, seed, crews:M.crews, nations:M.nations, count: p.count, drones: p.count > 3 ? 2 : 1, army: M.army, men: M.men, pilots: M.pilots, mortars: M.mortars, sams: M.sams, snipers: M.snipers, perks: M.perks || ONE, vets: M.vets, hp: f.hp, human: TEST?.auto || demoMode ? -1 : 0, hold });
  prepareSupport(game.battle,!mission && !demoMode && modeK==='p');
  shown = left = ''; aim(null); paused = false; show(demoMode ? state === 'army' ? 'army' : 'home' : hold ? 'place' : 'fight'); paused = state === 'army'; if (hold) places(); if (ar.virtual) { ar.drift = demoMode; frameArmies(!!surface.domain); if (state === 'fight' && !TEST) opening(game, ar, game.me); if (state === 'home') stage(staged !== ar); staged = ar; }
}
let staged = null;
let surface = null, warmed = new Set(), demoMode = false;

// ---------- the army and its places ----------
let onArmy = null, spots = null;
/** the army screen; `next` starts the fight right inside the tap (Safari asks for the motion sensors only there) */
function army(next) { if (stillHome) prepare().catch(() => {}); redo = false; muster.turn(false); onArmy = next; paused = true; audio.quiet(); show('army'); }
/** placing by hand: the places of the last fight come back when it is the same army on the same table */
function places() { const B = game.battle, L = B.pieces(game.me), key = game.me + muster.key, k = game.tank; for (const u of L) u.home = u.man ? [u.q.x, u.q.z] : [u.x, u.z]; if (spots?.key === key && spots.on === surface) L.forEach((u, i) => { const s = spots.L[i]; if (s) B.put(u, s[0] / k, s[1] / k); }); else spots = { key, on: surface, L: [] }; }
function fight() { const L = game.battle.pieces(game.me).map(u => u.man ? [u.q.x, u.q.z] : [u.x, u.z]); spots.L = L.map(q => q.map(v => v * game.tank));      // in metres: a tank is not always the same size
  if (duo()) { show('wait'); duel.place(L.map(q => q.map(v => +v.toFixed(2)))); return; }
  shown = left = ''; game.release(); show('fight'); frameArmies(); if (!TEST) opening(game, ar, game.me); }

/** wins in a row with the same build; from two on it can have a name */
function streak(s) { const box = $('#streak'); box.hidden = !(s?.now > 1); if (box.hidden) return; box.querySelector('b').textContent = s.now; const b = box.querySelector('button'), say = () => { b.textContent = s.name || T.nameIt; b.setAttribute('aria-label', s.name ? `${T.rename}: ${s.name}` : T.nameIt); }; say(); b.onclick = () => nameBuild(s, say); }
/** left in the middle of a fight: that is a defeat */
const quit = () => { if (!mission && state === 'fight' && modeK === 'p' && !demoMode && !duo()) muster.tell(-1); };
const lesson = coach(TOUCH);
const NEWS = { kill: 1, flag: 1, hurt: 1, finale: 1, salvo: 1, contact: 1 };
function onEvent(k, e) {
  if (k === 'ordered') { lesson.did('order'); return; }
  if (NEWS[k]) { if (state === 'fight' && !demoMode) feed[k](game, e); return; }
  if (k === 'closing') { if (state === 'fight' && !demoMode && ar?.virtual) { pilot.leave(false); closing(game, ar, e); } return; }
  if (k === 'present') { shown = left = ''; toast(null, 'foe'); show('fight'); frameArmies(); } if (k === 'over') { pilot.leave(false); if (demoMode) { deploy(); return; } const two = duo(), me = game.me, W1 = e.winner === me ? 0 : e.winner === 1 - me ? 1 : e.winner, w = W1 === 0 ? T.win : W1 === 1 ? T.lose : T.draw, n = game.battle.alive(me).length, spare = n>0 && W1===1 && game.battle.ops?.reason==='一方全军覆没'; $('#result h2').textContent = w; $('#result').dataset.win = W1; const op=game.battle.ops; tally(game,$('#report'));
    if(mission){settle(game.battle,W1===0,true,mission.id);finishChapter(game.battle,W1===0);show('over');audio.quiet();return;}
    $('#result p').textContent = [spare?'仅剩 '+n+' 个支援单位':n+' '+T.left, Math.floor(e.t/60)+' 分 '+Math.floor(e.t%60)+' 秒',op?.reason==='一方全军覆没'?(W1===0?'全歼敌军':W1===1?(spare?'我方战斗单位全灭':'我方全灭'):'同归于尽'):op?.reason,op?.points && op.points[me]+' ∶ '+op.points[1-me]].filter(Boolean).join(' · '); const own = modeK === 'p' || two, won = own && !two && e.winner === 0, s = own && !two ? muster.tell(e.winner === 0 ? 1 : e.winner === 1 ? -1 : 0) : null; $('#edit').hidden = !own; $('#next').hidden = !won; $('#again').classList.toggle('main', !won); $('#again').textContent = two ? T.re2 : own ? T.redo : T.again; $('#result .acts').classList.toggle('own', own); streak(s);
    const report=own && !two?game.battle.report(me):[];
    settle(game.battle,W1===0,!two && (!own || muster.matched && op?.total[1]>0),'',report);
    honours(own && !two && Commander.active() && muster.matched ? muster.home(report) : []); show('over'); audio.quiet(); if (two) { seat(null); rival(); } } }

// ---------- sessions ----------
let run = 0; async function stopAr() { run++; queued = false; found = scanEnd = null; clearTimeout(hereT); $('#place').hidden = true; if (ar) { ar.onFrame = () => { }; try { await ar.stop(); } catch { } ar = null; } }
// the drawn table: the one that was picked; two players stand on the table of the one who leads
const tableNow = () => { const S = duo() && duel.setup; return S ? S.tb ? TABLES[S.tb - 1] : TABLES[(S.z >>> 0) % TABLES.length] : customMap ? 'photo-' + customMap.id : plateK; };
let preview = null;
function discardPreview() {
  const pending = preview;
  preview = null;
  pending?.then(a => { if (a) { a.stop(); a.envT.dispose(); } });
}
function prepareTable() {
  if (ar || preview) return;
  const pending = makeTable(tableNow()).catch(() => {
    if (preview === pending) preview = null;
  });
  preview = pending;
}
async function makeTable(name) {
  const { createDemo, createCustomDemo } = await import('./demo.js');
  const create = name.startsWith('photo-') || arena(name) ? createCustomDemo : createDemo;
  return create({ renderer, base: BASE, table: name, record: customMap });
}
async function virtual(play) {
  if (stillHome && !play) { demoMode = true; return show('home'); }
  if (stillHome && play) {
    audio.unlock(); show('wait'); filled(.08,true); $('#boot').classList.add('on');
    if (!await ensureGame()) return;
  }
  if (play && !stillHome) audio.unlock();
  $('#panel').classList.remove('on'); const name = tableNow(); let old = null;
  if (ar?.name !== name) { await stopAr(); const my = run; toast(T.load, 'load'); const pending = preview; preview = null;
    let a = await pending;
    if (a && a.name !== name) { a.stop(); a.envT.dispose(); a=null; }
    if (!a) { try { a=await makeTable(name); } catch(e) { return loadingError(e); } }
    if (my !== run) { a.stop(); a.envT.dispose(); return; } old = roomT; roomT = a.envT; ar = a; ar.onFrame = tick;
    // A full-screen loadout editor covers the entire render target.
    ar.skipFrame = () => state === 'army' || document.hidden || stillHome && (state === 'home' || state === 'fight' && paused && !duo());
    ar.frameLimit = () => !TOUCH ? 0 : paused || state === 'over' ? 12 : state === 'home' ? 30 : 60; resize(); await ar.start(TEST?.stepped ? { stepped: true } : {}); surface = await ar.finishScan(); toast(null, 'load'); }
  demoMode = !play; audio.hush = demoMode; audio.quiet(); ar.recenter(); if (play) show('wait'); await deploy(); if (old && game.world.scene.environment !== old.texture) old.dispose();
}
const photo = k => `url(${BASE}ui/fields/${k}.webp) center / cover`;
// On claude.ai the page has to ask for the camera and the gyroscope once; allowing them reloads the page, so the next tap starts the game.
let perm = null; const permReady = window.claude?.use ? window.claude.use('permissions').then(p => { perm = p; }, () => { }) : null, MARK = 'tw-allowed';
async function allowed() {
  if (!permReady) return true; await Promise.race([permReady, nap(2500)]); if (!perm) return true; const st = async k => { try { return await perm.state(k); } catch { return 'prompt'; } }, a = await st('camera'), b = await st('motion');
  if (a === 'unavailable' || b === 'unavailable') throw Object.assign(new Error('unavailable'), { code: 'unsupported' }); if (a === 'granted' && b === 'granted') return true;
  try { sessionStorage.setItem(MARK, '1'); } catch { } await perm.request(['camera', 'motion']); await nap(1200); return true;
}
/** Safari only asks right inside a tap */
const mayMove = () => { let m = null; try { m = window.DeviceMotionEvent?.requestPermission?.(); m?.catch?.(() => { }); } catch { } return m; };
async function camera() {
  discardPreview();
  const motion = moved || mayMove(); moved = null;
  audio.unlock(); demoMode = paused = false; audio.hush = false; const S = TEST?.src; show('wait'); if (!await ensureGame()) return; await stopAr(); game.clear?.(); game.toLocal = null; show('wait'); toast(T.camera, 'cam');
  try {
    if (!S) { await allowed(); if (motion && await motion.catch(() => 'denied') !== 'granted') throw Object.assign(new Error('motion'), { code: 'motion-denied' }); }
    const gl = renderer.getContext(); if (S) { const { createReplay } = await import('./replay.js'); ar = await createReplay({ canvas, gl, src: S }); } else { const { createAR } = await import('./ar.js'); ar = await createAR({ canvas, gl, base: BASE, motion, anyDevice: !!(TEST?.any || window.TW_ANY), model: !twin || duel?.side === 0 && !ours, onStatus: s => onStatus(s) }); }
    ar.onFrame = tick; resize(); await ar.start(TEST?.stepped ? { stepped: true } : {}); toast(null, 'cam'); await scan();
  } catch (e) { await failed(e); }
}
let modelK = 1;
function onStatus(s) { if (state === 'find' && s.state === 'table') found?.(); if (s.state === 'find' && state === 'find' && !queued) toast(s.hint === 'look-down' ? T.down : T.find, 'find'); if (s.state === 'model') { modelK = s.stage === 'download' ? s.loaded / s.total : 1; if (state === 'wait' && toastK === 'build') toast(building(), 'build'); } if (s.state === 'error') console.warn('ar', s); }
const building = () => modelK < .99 ? `${T.build} ${Math.round(modelK * 100)}%` : T.build; let found = null, scanEnd = null, hereT = 0;
const failed = async e => { console.warn('camera', e?.code, e?.message); for (const k of ['cam', 'find', 'scan', 'build']) toast(null, k); const c = e?.code || e?.name; await stopAr(); const V = [T.virtual, drawn]; c === 'camera-denied' || c === 'motion-denied' ? panel(T.denied, T.deniedT, [[T.retry, camera, 'main'], V]) : c === 'unsupported' ? panel(T.nosup, T.nosupT, [[T.copy, copyLink, 'main'], V]) : panel(T.fail, '请检查相机是否被占用，并确认已允许访问相机。', [[T.retry, camera, 'main'], V]); };
async function scan() {
  const id = ++run, mine = () => id === run, two = twin && duo(), first = two && duel.side === 0 && !ours; game.clear(); if (game.world.table) game.world.table.visible = false;
  if (first) duel.sweep(false); if (two && !first) { duel.sweep(false); if (!ours && !duel.foeSwept) { show('find'); queued = true; turns(); await new Promise(r => { const t = setInterval(() => { if (!mine() || ours || !duo() || duel.foeSwept) { clearInterval(t); r(); } }, 150); }); if (!mine()) return; queued = false; if (!duo()) return; if (ar.table?.found) ar.recenter(); } } turns();      // whatever the phone took for a table while it waited is forgotten
  if (!ar.table?.found) { show('find'); toast(T.find, 'find'); hereT = setTimeout(() => { if (mine() && state === 'find') $('#place').hidden = false; }, 6000); await new Promise(r => { found = r; const t = setInterval(() => { if (!mine() || ar?.table?.found) { clearInterval(t); r(); } }, 200); }); if (!mine()) return; found = null; clearTimeout(hereT); $('#place').hidden = true; }
  toast(null, 'find'); show('scan'); const ring = $('#ring'), btn = $('#scanDone'); let k = 0; btn.disabled = true;
  await new Promise(res => { scanEnd = res; if (TEST?.stepped) { (async () => { for (let i = 0; i < (ar.frames || 0); i += 28) { await ar.step(i); game.world.probe(ar.frame); } res(); })(); return; } ar.startScan(p => { if (!mine() || state !== 'scan') return; k = p.progress; ring.style.setProperty('--k', k); btn.disabled = k < .45; toast(p.hint === 'look-down' ? T.down : p.hint === 'slower' ? T.slower : k < .45 ? T.move : k < .98 ? T.more : T.ready, 'scan'); if (k >= 1) setTimeout(res, 500); }, { model: !two || first }); });
  if (!mine()) return; scanEnd = null; toast(null, 'scan'); show('wait'); if (two) duel.sweep(true); if (two && !first) return meet(mine); toast(building(), 'build'); await nap(30); const S = await ar.finishScan({ two: first }); if (!mine()) return;
  if (S.stats?.flat) {                                        // never pretend that the table is empty
    toast(null, 'build'); const w = S.stats.why || '', few = /few pictures/.test(w), old = /no WebGPU/.test(w);
    const again = await new Promise(r => panel(T.bare, few ? T.bareFew : old ? T.bareOld : `${T.bareT} (${w.slice(0, 160)})`, old ? [[T.bareGo, () => r(false), 'main'], [T.virtual, drawn]] : [[T.rescan, () => r(true), 'main'], [T.bareGo, () => r(false)]])); if (!mine()) return; if (again) return scan();
  }
  if (first) return give(S, mine); surface = S; await deploy();
}
const again2 = (title, text) => { for (const k of ['build', 'foe']) toast(null, k); panel(title, text, [[T.rescan, () => scan().catch(failed), 'main'], [T.virtual, drawn]]); };
/** two at a real table sweep it one after the other: whose turn it is, and that it has to be the same table from the same place */
let turnK = ''; function turns() {
  const D = twin && duo() && duel.phase === 'load' && !duel.vt ? duel : null, k = !D ? '' : D.side === 0 ? D.swept ? D.foeSwept ? '' : 'next2' : ours ? '' : 'one2' : D.swept ? '' : D.foeSwept || ours ? 'turn2' : 'hold2'; if (k === turnK) return; turnK = k;
  const e = $('#turns'); e.classList.toggle('on', !!k); if (k) { e.querySelector('b').textContent = T[k]; e.querySelector('span').textContent = T[k + 'T']; }
}
/** the first of two at a real table: his scan is the ground for both, as it comes out of the text that the other one gets */
async function give(S, mine) {
  if (!S.sign) return again2(T.plain2, T.plain2T); const { pack, unpack } = await import('./share.js'), m = S.toWorld, p = ar.frame.position, a = p[0] - m[12], b = p[1] - m[13], c = p[2] - m[14], text = await pack(S, S.sign, [m[0] * a + m[1] * b + m[2] * c, m[8] * a + m[9] * b + m[10] * c]), t = await unpack(text); if (!mine() || !duo()) return;
  if (plan(t.surface, bulk(sidesOf(duel)), 1).area < 26) return again2(T.small, T.smallT); mineNow(t, text); surface = t.surface; duel.offer(text); await deploy();
}
/** the other one has swept the same table: he waits for the first one's scan and finds himself on it */
async function meet(mine) {
  if (!ours) { toast(duel.foeSwept ? T.build : T.host2, 'build'); await new Promise(r => { came = r; }); if (!mine()) return; } toast(T.meet2, 'build'); const r = await ar.join(ours); if (!mine()) return; console.info('two: the same table', JSON.stringify({ ok: r.ok, why: r.why, on: r.on, luck: r.luck && Math.round(r.luck), votes: r.votes, views: r.views, s: r.s })); if (!r.ok) return again2(T.lost2, T.lost2T); surface = ours.surface; await deploy();
}
// ours: the table two players share; what is needed to come back to it after the page was loaded anew stays in this tab
let queued = false, twin = false, ours = null, came = null, moved = null; const OURS = 'tw-ours';
function mineNow(t, text) { ours = t; keep(OURS, text); came?.(); came = null; }
/** no camera, or a table that cannot be shared: on the drawn one it goes on, for both */
const drawn = () => { if (twin && duo() && duel.phase === 'load') duel.draw(); else if (twin && duo()) goHome(); else virtual(true); };

// ---------- touch ----------
const P = new Map(); let mode = null, held = null, lasso = $('#lasso'), aiming = null, pin = null;
const overview = overviewHud({
  current: () => ({ game, ar }), full: () => { ride = null; frameArmies(still.matches, surface?.domain==='air' ? ar.orb.taz : undefined); }, active: () => state === 'fight' && !paused && !pilot.active
});
const feed = commentary({ go: at => { ride = null; overview.look(at); }, ride: e => rideAlong(e) });
const orders = tacticalControls({
  getGame: () => game, active: () => state === 'fight' && !paused && !pilot.active,
  cancelPower: () => aim(null), message: text => toast(text, 'order', 1700),
  look: units => overview.look(units), base: BASE
});
const pilot=cockpit({
  game:()=>game,view:()=>ar,touch:TOUCH,
  enabled:()=>state==='fight' && !!ar?.virtual && !duo() && !demoMode,
  ready:()=>!paused && game?.deploy<=0 && !game?.hold,
  onEnter:()=>{ aim(null); toast(null,'hint'); },
  onExit:text=>{ if(text){toast(text,'order',2600);return;} if(state==='fight' && !game.battle?.over && surface?.domain!=='air') frameArmies(); }
});
// A one-finger or left-button drag turns the view. Shift or the box tool selects.
// Starting on an own unit draws its route. Right or Alt drag always turns.
// Keep the signed vector as well as the span so a twist can cross ±π.
const NEARER = 1.35;
function grip() {
  const [a,b] = P.values();
  if (!b) return null;
  const dx = b.x - a.x, dy = b.y - a.y;
  return {x:(a.x + b.x)/2, y:(a.y + b.y)/2, dx, dy, d:Math.hypot(dx,dy) || 1};
}
const near = (e, k) => ar.grab(e.clientX / W, e.clientY / H, e.clientX / W, e.clientY / H, k, 22);
const at = e => [e.clientX / W, e.clientY / H];
canvas.addEventListener('pointerdown', e => { if (state === 'fight' && paused) return;
  canvas.setPointerCapture?.(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, shift:e.shiftKey, button:e.button, turn:e.altKey, touch:e.pointerType !== 'mouse' }); if (P.size >= 2) { if(mode==='route')orders.cancelRoute(); if (mode === 'lasso') orders.restore(P.values().next().value); mode = 'pinch'; if (held) { held = game.lifted = null; game.sel.clear(); } lasso.classList.remove('on'); pin = grip(); return; } mode = null; if (ar?.virtual && (e.button === 1 || (e.button === 2 && state !== 'fight'))) { mode = 'move'; return; } if (state === 'place') { held = game.pickUnit(e.clientX, e.clientY, W, H, 46, game.me); if (held) { mode = 'carry'; const f = game.foot(held, W, H); held = { u: held, dx: f[0] - e.clientX, dy: f[1] - e.clientY, up: e.pointerType === 'mouse' ? 0 : 46 }; game.sel.clear(); mark(held.u); } return; } if (aiming) { const q = game.pickTable(...at(e)); if (aiming !== 'strike') { mode = 'point'; point(q); } else if (q) { mode = 'aim'; aim0 = q; setAim(q, q); } } });
let spot = null; function point(q) { spot = q && game.field.solid(q[0], q[1]) > -1e3 ? { x: q[0], z: q[1], r: REACH[aiming] } : null; game.setPoint(spot); }
let aim0 = null, aimed = null; function setAim(a, b) { let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz); if (l < .5) { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(game.cam.quaternion), m = Math.hypot(f.x, f.z) || 1; dx = f.x / m; dz = f.z / m; aimed = { x: a[0], z: a[1], dx, dz }; } else aimed = { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, dx: dx / l, dz: dz / l }; game.setAim(aimed); }
canvas.addEventListener('pointermove', e => {
  const p = P.get(e.pointerId); if (!p) { if (state === 'fight' && e.pointerType === 'mouse' && !aiming) orders.hover(e.clientX, e.clientY); if (aiming && aiming !== 'strike' && e.pointerType === 'mouse') point(game.pickTable(...at(e))); return; } const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; const far = Math.hypot(p.x - p.x0, p.y - p.y0) > 11;
  if (mode === 'pinch') {
    const q = grip();
    if (!ar?.virtual || !q || !pin) return;
    // Near-coincident fingers give noisy angles. Leave the previous zoom
    // gesture in place and re-anchor once fingers are separated.
    if (Math.min(q.d, pin.d) >= 18) {
      const twist = Math.atan2(pin.dy*q.dx - pin.dx*q.dy, pin.dx*q.dx + pin.dy*q.dy);
      ar.grab(pin.x/W, pin.y/H, q.x/W, q.y/H, (pin.d/q.d)**NEARER, 45, twist);
    }
    pin = q;
    return;
  }
  if (mode === 'move') { if (ar?.virtual) ar.grab((p.x - dx) / W, (p.y - dy) / H, p.x / W, p.y / H); return; }
  if (mode === 'carry') { const s = Math.min(1, Math.hypot(p.x - p.x0, p.y - p.y0) / 70); if (s > .06) game.carry(held.u, (p.x + held.dx) / W, (p.y + held.dy - held.up * s) / H); return; }
  if (mode === 'point') { point(game.pickTable(...at(e))); return; } if (mode === 'aim') { const q = game.pickTable(...at(e)); if (q) setAim(aim0, q); return; } if (!far && !mode) return;
  if(state==='fight' && !paused && !p.turn && !p.shift && !p.button && (mode==='route'||!mode&&orders.grabs(p,W,H))){
    mode='route';orders.trace(p,W,H);return;
  }
  // A drag over open ground always moves the view, on every kind of map. Once
  // it has begun it stays what it was, even if Shift is let go on the way.
  if (ar?.virtual && mode !== 'lasso' && (mode === 'orbit' || state !== 'fight' || p.turn || p.button === 2 || !orders.boxing && !p.shift)) {
    mode = 'orbit'; canvas.classList.add('turning'); lesson.did('turn'); ar.turn(dx / W, dy / H); return;
  }
  if (state !== 'fight' || paused) return;
  mode = 'lasso'; orders.drag(p, W, H);
});
// The commander's keys: WASD or the arrows move over the board, Q and E turn.
// They are read every frame, so the view glides instead of following key repeat.
const VIEW = { KeyW:[0,1], ArrowUp:[0,1], KeyS:[0,-1], ArrowDown:[0,-1], KeyA:[-1,0], ArrowLeft:[-1,0], KeyD:[1,0], ArrowRight:[1,0] }, TURN = { KeyQ:-1, KeyE:1 }, pressed = new Set();
addEventListener('keydown', e => {
  if (!VIEW[e.code] && !TURN[e.code] || e.ctrlKey || e.metaKey || e.altKey || state !== 'fight' && state !== 'place' || pilot.active || paused) return;
  if (e.target.matches?.('input,select,textarea') || document.querySelector('dialog[open], .modal.on')) return;
  e.preventDefault(); pressed.add(e.code);
});
// X: twice the speed, against the computer only. P: pause. Any order ends the opening shot.
let tempo = 1;
function setTempo(v) { tempo = v; const b = $('#tempo'); b.textContent = v + '×'; b.setAttribute('aria-pressed', v > 1); }
$('#tempo').onclick = () => setTempo(tempo > 1 ? 1 : 2);
addEventListener('pointerdown', () => { if (state === 'fight' && !game?.battle?.over) curtain(); }, true);
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || state !== 'fight' || pilot.active || e.target.matches?.('input,select,textarea') || document.querySelector('dialog[open]')) return;
  if (!game?.battle?.over) curtain();
  if (e.code === 'KeyX' && !duo() && !paused) setTempo(tempo > 1 ? 1 : 2);
  else if (e.code === 'KeyP') $('#sheet').classList.contains('on') ? $('#resume').click() : $('#pause').click();
});
addEventListener('keyup', e => pressed.delete(e.code)); addEventListener('blur', () => pressed.clear());
function steerView(dt) {
  if (paused) pressed.clear();
  if (!pressed.size || !ar?.virtual || state !== 'fight' && state !== 'place') { if (state !== 'fight' && state !== 'place') pressed.clear(); return; }
  let x = 0, y = 0, t = 0; for (const k of pressed) { if (VIEW[k]) { x += VIEW[k][0]; y += VIEW[k][1]; } t += TURN[k] || 0; }
  const l = Math.hypot(x, y); if (l) ar.pan(x / l * dt, y / l * dt); if (t) ar.turn(-t * dt * .5, 0);
}
const mark = u => { for (const m of u.man ? u.q.men : [u]) if (m.alive) game.sel.add(m.id); };                    // a soldier brings his whole squad
const lift = e => { const p = P.get(e.pointerId); if (!p) return; P.delete(e.pointerId); canvas.classList.remove('turning'); if (mode === 'pinch') { pin = grip(); if (!P.size) mode = null; return; } lasso.classList.remove('on');
  if(mode==='route'){orders.finishRoute(p,e.type==='pointerup');mode=null;return;}
  if (mode === 'lasso') { if (e.type !== 'pointerup') orders.restore(p); else toast(null,'hint'); mode = null; return; }
  if (mode === 'carry') { held = game.lifted = null; game.sel.clear(); mode = null; return; } if (mode === 'aim') { if (e.type === 'pointerup') { game.command(['p', 'strike', ...[aimed.x, aimed.z, aimed.dx, aimed.dz].map(short)]); } aim(null); mode = null; return; } if (mode === 'point') { if (e.type === 'pointerup' && spot) { const skill=aiming==='smoke'||aiming==='feint';
    const ok=game.command([skill?'tactic':'p', aiming, short(spot.x), short(spot.z)]);
    const name=T[aiming];aim(null);
    if(skill)toast(ok?name+'已部署':'无法部署，请选择可通行的位置','tactic',1800); } else if (e.pointerType !== 'mouse') game.setPoint(null); mode = null; return; } if (!mode && e.type === 'pointerup' && state === 'fight') tap(p.x, p.y, e); mode = null; };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); 
// a swipe that begins sideways moves the table and nothing else until it ends; a wheel gives few large steps, a pinch many small ones
let sideT = 0, side = false; canvas.addEventListener('wheel', e => { if (!ar?.virtual) return; e.preventDefault(); const u = [0, 33, 400][e.deltaMode] || 1, dx = e.deltaX * u, dy = e.deltaY * u, now = performance.now(); if (now - sideT > 180) side = !e.ctrlKey && Math.abs(dx) > Math.abs(dy); sideT = now; if (side) ar.grab(e.clientX / W, e.clientY / H, (e.clientX - dx) / W, (e.clientY - dy) / H, 1, 22); else if (dy) near(e, Math.exp(clamp(dy * (e.ctrlKey ? .014 : .003), -.35, .35))); }, { passive: false });
let scaled = 1; addEventListener('gesturechange', e => { if (!P.size && ar?.virtual && e.target === canvas) near(e, (scaled / e.scale) ** NEARER); scaled = e.scale; }); addEventListener('gesturestart', () => { scaled = 1; });      // Safari on a computer tells of a pinch like this
for (const n of ['gesturestart', 'gesturechange', 'contextmenu', 'dblclick']) addEventListener(n, e => e.preventDefault(), { passive: false });
function tap(x, y, e) { toast(null,'hint'); orders.tap(x,y,e); }
function aim(k) {
  $('#strategy').classList.toggle('aiming',k==='smoke'||k==='feint');
  if (k) orders.disarm(); aiming = k; for (const b of document.querySelectorAll('#perks button')) b.classList.toggle('live', b.dataset.p === k); game?.setAim(null); game?.setPoint(null); spot = null; toast(k ? T[k] + ' · ' + (k === 'strike' ? T.aim : T.spot) : null, 'aim'); }
for (const b of document.querySelectorAll('#perks button')) b.onclick = () => aim(aiming === b.dataset.p ? null : b.dataset.p);
const setMode = k => { drop(false); if (k === modeK) return; choose(k); if (state === 'home' && ar?.virtual) deploy(); }, quicks = [...document.querySelectorAll('#quicks button')]; $('#own').onclick = () => setMode('p'); for (const b of quicks) b.onclick = () => { setMode(b.dataset.m); $('#quick').focus({ preventScroll: true }); }; choose(modeK);
$('#quick').onclick = () => { const on = !$('#modes').classList.contains('open'); drop(on); if (on) (quicks.find(b => b.dataset.m === modeK) || quicks[0]).focus({ preventScroll: true }); }; addEventListener('pointerdown', e => { if (!e.target.closest?.('#quicks, #quick')) drop(false); }, true);
$('#modes').onkeydown = e => { const i = quicks.indexOf(document.activeElement), d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (e.key === 'Escape' && i >= 0) { drop(false); $('#quick').focus(); } else if (d && i >= 0) quicks[(i + d + quicks.length) % quicks.length].focus(); else if (d && document.activeElement === $('#quick')) $('#quick').click(); else if (e.key === 'Tab') { drop(false); return; } else return; e.preventDefault(); };
for (const i of document.querySelectorAll('#quicks i')) i.style.cssText = place(i.dataset.u, BASE);
 const start_ = f => () => {
   if (modeK !== 'p') return f();
   army(f);
   if (!stillHome) return;
   if (f === camera) {
     discardPreview();
     import('./ar.js').then(m => m.preload({base:BASE,model:false})).catch(() => {});
   } else prepareTable();
 }; $('#virtual').onclick = start_(live ? camera : () => virtual(true)); $('#edit').onclick = () => army(() => { show('wait'); deploy(); });
$('#go').onclick = () => { if (duo()) { if (twin && !duel.set) moved = mayMove() || moved; duel.ready(duel.set ? null : muster.build); return; } paused = false; onArmy?.(); }; $('#leaveArmy').onclick = () => { if (muster.editingEnemy) return muster.turn(false); if (demoMode) { discardPreview(); paused = false; show('home'); } else goHome(); }; $('#fight').onclick = fight; $('#autoPlace').onclick = () => { for (const u of game.battle.pieces(game.me)) game.battle.setDown(u, ...u.home); }; $('#leavePlace').onclick = () => army(() => { show('wait'); deploy(); }); $('#scanDone').onclick = () => scanEnd?.(); $('#again').onclick = () => { if (duo()) { duel.again(); if (duel.phase === 'army') choice(); return; } redo = modeK === 'p'; show('wait'); deploy(); }; $('#next').onclick = () => { show('wait'); ar?.virtual ? virtual(true) : deploy(); }; $('#home').onclick = goHome;
$('#changeMap').onclick = () => { if (!duo()) location.assign($('#fieldCard').href); };
$('#pause').onclick = () => { if (!duo()) { paused = true; audio.quiet(); } $('#sheet').classList.add('on'); $('#rescan').hidden = !!ar?.virtual; }; const closeSheet = () => { paused = false; $('#sheet').classList.remove('on'); }; $('#resume').onclick = closeSheet; $('#sheet .shade').onclick = closeSheet; $('#rescan').onclick = () => { closeSheet(); if (duo()) { location.reload(); return; } scan().catch(failed); }; $('#restart').onclick = () => { closeSheet(); quit(); show('wait'); deploy(); }; $('#leave').onclick = () => { closeSheet(); quit(); goHome(); };
function setSound(v) { audio.volume(v); for (const b of $('#volume').children) b.setAttribute('aria-pressed', +b.dataset.v === v); try { localStorage.setItem('tw-volume', v); } catch { } }
for (const b of $('#volume').children) b.onclick = () => setSound(+b.dataset.v);
setSound((() => { try { const v = localStorage.getItem('tw-volume'); return [0, .3, .6, .9].includes(+(v ?? .9)) ? +(v ?? .9) : .9; } catch { return .9; } })());
for (const b of document.querySelectorAll('#sizes button')) b.onclick = () => { sizeK = +b.dataset.k; for (const q of document.querySelectorAll('#sizes button')) q.setAttribute('aria-pressed', q === b); closeSheet(); show('wait'); deploy(); };
$('#credits').onclick = () => $('#about').classList.add('on'); $('#aboutClose').onclick = () => $('#about').classList.remove('on'); $('#about .shade').onclick = () => $('#about').classList.remove('on');
$('#back').onclick = () => { for (const k of ['find', 'scan', 'hint']) toast(null, k); goHome(); }; $('#place').onclick = () => { if (!ar?.placeTable?.()) toast(T.down, 'find'); };
// full screen: a button wherever the browser can do it (no browser on an iPhone can)
function fullMark() { const on = Full.on(); $('#full').classList.toggle('on', on); $('#full').setAttribute('aria-label', on ? T.unfull : T.full); resize(); setTimeout(resize, 300); }
if (Full.can) { $('#full').hidden = false; document.body.classList.add('canfull'); Full.watch(fullMark); }
$('#full').onclick = () => Full.toggle().catch(e => { console.warn('full screen', e?.message); toast(T.nofull, 'msg', 2500); });
async function goHome() {
  if(mission)return location.assign(Desk.url('army.html',{t:plateK,campaign:mission.id,difficulty:mission.difficulty}));
  part(); paused = false; audio.quiet(); aim(null); game?.sel.clear(); show('home'); if (stillHome) { demoMode=true; if (ar && !ar.virtual) await stopAr(); return; } await virtual(false); }
// the phone took the graphics away: pictures are not kept twice, so start again; while the game still loads it does so by itself, once
let up = false, late = false; const lost = () => panel(T.gone, '', [[T.retry, () => location.reload(), 'main']]);
canvas.addEventListener('webglcontextlost', () => { if (up) return lost(); try { if (!sessionStorage.getItem('tw-gl')) { sessionStorage.setItem('tw-gl', '1'); location.reload(); return; } } catch { } late = true; });
const ready = () => { up = true; if (late) lost(); else try { sessionStorage.removeItem('tw-gl'); } catch { } };
document.addEventListener('visibilitychange', () => { if (document.hidden) { audio.quiet(); ar?.pause?.(); } else { last = performance.now(); ar?.resume?.(); audio.ctx?.resume?.(); } });

// ---------- two players ----------
// Both have this page open; net.js finds the other one and keeps the two fights the same. On the drawn table, which is the same on every phone, or on a real one that both stand at (twin): the first one's scan is the ground for both.
const SEAT = 'tw-duel', seat = v => { try { v ? sessionStorage.setItem(SEAT, JSON.stringify(v)) : sessionStorage.removeItem(SEAT); } catch { } }; let duel = null, wire = null, mineBefore = null, offT = 0;
// On claude.ai everybody who has the page open is in one room. On its own page the game has a server (window.TW_ROOMS): a friend comes by a link with the code of the room, or the server finds somebody.
const ROOMS = window.TW_ROOMS || '', ROOM = 'tw-room', PAST = 'tw-past', keep = (k, v) => { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); } catch { } }, kept = k => { try { return sessionStorage.getItem(k); } catch { return null; } }; let host = false, queue = null, lonely = 0;
const door = code => (window.TW_DOOR || LINK) + (twin ? '?a=' : '?r=') + code, invited = () => { for (const u of [location.href, document.referrer]) for (const k of ['r', 'a']) try { const r = new URL(u).searchParams.get(k)?.toUpperCase(); if (isCode(r)) return r === kept(PAST) ? null : (k === 'a' ? 'G' : 'g') + r; } catch { } return null; };
/** nobody can join while the server does not answer: after nine seconds without it the player is told, and not left waiting */
let roomsT = 0;
function watchRooms() {
  clearInterval(roomsT); if (!ROOMS) return; let off = 0; const title = T.seek2;
  roomsT = setInterval(() => {
    const p = $('#panel'); if (!p.classList.contains('on') || p.querySelector('h2').textContent !== title) { clearInterval(roomsT); return; }
    if (queue?.online || wire?.online) { off = 0; return; } if (++off < 9) return; clearInterval(roomsT);
    const mine = host, real = twin, code = wire?.code, again = () => !code ? anyone() : (enter(code, mine, real), look());
    part(); hang();
    panel('连接不上联机服务', '请检查网络后重试。联机服务暂时不可用时，仍可与电脑对战。', [[T.retry, again, 'main'], [T.exit, () => { if (state !== 'home') goHome(); }]]);
  }, 1000);
}
/** lets go of the room and of everything that belongs to it */
function hang() { twin = false; ours = came = null; clearTimeout(lonely); queue?.close(); queue = null; if (ROOMS) { duel?.end(); duel = null; wire = null; } }
/** real: at a real table; the letter before the code in the tab's memory says so too */
function enter(code, mine = false, real = false, tries = 0) { hang(); twin = real; host = mine; const mark = mine ? 'h' : 'g'; keep(ROOM, (real ? mark.toUpperCase() : mark) + code); wire = room(ROOMS, code, () => { const g = duel?.phase === 'back' && { g: duel.g, s: duel.side }; hang(); if (g && tries < 4) lonely = setTimeout(() => { enter(code, mine, real, tries + 1); pairing().comeBack(g); }, 3000); else { keep(ROOM); keep(PAST, code); seat(null); panel(T.full2, '', [[T.exit, goHome, 'main']]); } }); }
function look() { audio.unlock(); seeking(); const d = pairing(); d.want = muster.budget; d.wantTable = TABLES.indexOf(plateK) + 1; d.seek(); }
function friend(real) { enter(newCode(), true, real); look(); }
function anyone() { hang(); host = false; seeking(); queue = lobby(ROOMS, code => { queue = null; enter(code); look(); const d = duel; lonely = setTimeout(() => { if (duel === d && d.phase === 'seek') { part(); anyone(); } }, 8000); }); }
async function sendLink() { const url = door(wire.code); if (TOUCH && navigator.share) try { await navigator.share({ title: '桌面战争', url }); return; } catch (e) { if (e?.name === 'AbortError') return; } copyLink(url); }
function duo() { return !!duel && duel.phase !== 'idle'; }
/** what the screens say about the other player */
function rival() {
  turns();
  const on = duo(), set = on && duel.set > 0; document.body.toggleAttribute('data-duo', on); $('#armyUi').classList.toggle('set', set); $('#go').textContent = !on ? T.go : set ? T.edit : T.set2; $('#fight').textContent = on ? T.set2 : T.go; for (const b of document.querySelectorAll('#budgets button')) b.disabled = on && (duel.side === 1 || set); $('#again').disabled = on && duel.bye; if (!on) return;
  if (state === 'army') $('#go').disabled = duel.locked || !muster.worth || muster.worth>muster.budget; $('#rival').textContent = duel.foeSet ? T.isSet2 : T.picks2; $('#rival').classList.toggle('on', duel.foeSet); if (state === 'over') { const t = duel.bye ? T.gone2 : duel.foeOn ? T.again2 : null; if (t) $('#result p').textContent = t; }
}
/** while the fight goes on: is the other one there */
function line(dt) {
  turns();
  if (!duo()) return; offT = wire.online ? 0 : offT + dt; if (state !== 'fight' && state !== 'wait') return; toast(duel.lost ? T.catch2 : offT > 2 ? T.net2 : (state === 'fight' ? duel.wait > 1 : duel.phase === 'load' && duel.places[duel.side]) ? T.wait2 : null, 'foe');
}
const choice = () => { deployN++; $('#panel').classList.remove('on'); $('#sheet').classList.remove('on'); $('#boot').classList.remove('on'); for (const k of ['foe', 'build']) toast(null, k); aim(null); mineBefore ||= muster.build;
  document.body.setAttribute('data-duo','');
  if(muster.worth>muster.budget)muster.load(mineBefore);
  army(null); rival(); };
/** the end of the pairing, whoever wanted it */
function part() { if (ROOMS) { clearTimeout(lonely); queue?.close(); queue = null; if (wire?.code) { keep(ROOM); keep(PAST, wire.code); } } keep(OURS); if (!duo()) return; duel.leave(); { const d = duel; if (ROOMS) setTimeout(() => { if (duel === d && d.phase === 'idle') hang(); }, 4500); } game.duel = null; seat(null); toast(null, 'foe'); document.body.removeAttribute('data-duo'); if(mineBefore)muster.load(mineBefore); mineBefore = null; rival(); }
const farewell = (title, text = '') => { part(); $('#sheet').classList.remove('on'); panel(title, text, [[T.exit, goHome, 'main']]); }, seeking = () => { watchRooms(); const stop = [T.cancel, () => { part(); if (state !== 'home') goHome(); }]; host && wire?.code ? panel(T.seek2, twin ? T.near2 : T.scan2, [[TOUCH && navigator.share ? T.send2 : T.copy, sendLink, 'main', true], stop], door(wire.code)) : panel(T.seek2, '', [stop]); };
/** the armies are known: to the table. A rematch goes on where the last fight was */
function set() { if (!twin) virtual(true); else if (ar && !ar.virtual && ours && surface === ours.surface) { show('wait'); deploy(); } else camera(); }
function pairing() {
  return duel ||= new Duel(wire, {
    pair: choice, seek() { goHome0(); seeking(); }, budget(b) { muster.limit(b); rival(); }, state: rival, start: set, rebuild: set, box(text) { import('./share.js').then(m => m.unpack(text)).then(t => { if (!ours && twin) mineNow(t, text); }).catch(e => console.warn('two: the table', e?.message)); }, drawn() { if (!twin) return; twin = false; ours = came = null; keep(OURS); if (wire?.code) keep(ROOM, (host ? 'h' : 'g') + wire.code); virtual(true); }, returned() { toast(T.back2, 'msg', 3000); }, away(left) { toast(left ? T.left2 : T.away2, 'msg', 4500); }, split() { farewell(T.split2, T.split2T); }, gone() { if (duel.phase === 'back') { part(); if (state !== 'home') goHome(); } else farewell(T.gone2); },
    placed([a, b]) { const B = game.battle; B.lay(0, a); B.lay(1, b); duel.begin(B); seat({ g: duel.g, s: duel.side, r: wire.code }); shown = left = ''; game.release(); show('fight'); frameArmies(); if (!TEST) opening(game, ar, game.me); },
  });
}
const goHome0 = () => { paused = false; show('home'); rival(); };
/** the table is set for two: each sees his own side first and says where his units stand; or a fight that has to be made up for is computed from its beginning */
function together(D, M) {
  shown = left = ''; aim(null); paused = false; ar.drift = false; const back = D.lost; game.start({ operations:true, crews:M.crews, nations:M.nations, duel: D, me: D.side, seed: D.setup.z, viewer: twin ? ours.viewer.map(v => v / game.tank) : [0, 9, surface.domain ? 0 : D.setup.z & 1], human: 2, hold: !back, quiet: back, army: M.army, men: M.men, pilots: M.pilots, mortars: M.mortars, sams: M.sams, snipers: M.snipers, perks: M.perks, vets: M.vets, foeVets: M.foeVets });
  if (back) { D.setup.places.forEach((L, t) => game.battle.lay(t, L)); D.begin(game.battle); seat({ g: D.g, s: D.side, r: wire.code }); show('wait'); return; } if (muster.hand && !TEST?.auto) { show('place'); places(); frameArmies(); return; } show('wait'); frameArmies(); D.place([]);
}
muster.changed = () => { if (duo() && duel.phase === 'army') { duel.points(muster.budget); rival(); } };
$('#duo').onclick = () => { if (ROOMS) { audio.unlock(); hang(); panel(T.duo, '', [...(TOUCH || window.TW_ANY ? [[T.real2, () => friend(true), 'main']] : []), [T.friend2, () => friend(false), TOUCH || window.TW_ANY ? '' : 'main'], [T.any2, anyone], [T.cancel, () => { }]]); } else { host = false; look(); } }; $('#leaveDuo').onclick = goHome;
/** the button is there only where two pages can reach each other; a page that was loaded anew in the middle of a fight goes back into it */
async function twoPlayers() { if (!ROOMS) wire = await openWire(window.TW_NET); if (!ROOMS && !wire) return; $('#duo').hidden = false; let q = null; try { q = JSON.parse(sessionStorage.getItem(SEAT)); } catch { } if (state !== 'home') return; const was = ROOMS && kept(ROOM) || '', w = !ROOMS ? null : isCode(was.slice(1)) ? was : invited(), r = q?.g && isCode(q.r) ? q.r : w?.slice(1), real = /[HG]/.test(w?.[0] || ''); if (ROOMS ? !r : !q?.g) return; addEventListener('pointerdown', () => audio.unlock(), { once: true });
  const back = () => { pairing().comeBack(q); show('wait'); rival(); }; if (!real || !q?.g) { if (r) enter(r, !q?.g && /h/i.test(w?.[0] || ''), real); if (q?.g) back(); else look(); return; }
  // back to a real table: the camera needs a tap, and the scan both had is still in this tab
  const text = kept(OURS), t = text && await import('./share.js').then(m => m.unpack(text)).catch(() => null), out = () => { keep(ROOM); keep(OURS); keep(PAST, r); seat(null); goHome(); }; if (!t) return out(); panel(T.duo, '', [[T.resume, () => { moved = mayMove(); audio.unlock(); enter(r, /h/i.test(w[0]), true); ours = t; back(); }, 'main'], [T.exit, out]]); }

// ---------- start ----------
let preparing;
function prepare() {
  // The shop and the start button share the same pending downloads. Actual
  // models (including deck aircraft) are resolved once both sides are known.
  if (game) return Promise.resolve();
  if (preparing) return preparing;
  preparing = Promise.all([
    stillHome ? [] : need(sides(), k => filled(.14 + .5*k)),
    loadFx(BASE+'fx/'),
    theater ? null : loadSoldier(BASE+'models/', renderer)
  ]).then(([names, f, man]) => {
    Object.defineProperty(lib,'soldier',{value:man, configurable:true});
    fxData=f;
    game=new Game({ renderer, lib, fxData, audio, onEvent });
    game.tips(names); resize();
  }).finally(() => { preparing=null; });
  return preparing;
}
function loadingError(e) {
  console.error(e);
  $('#boot').classList.remove('on');
  panel(T.broke,'请检查游戏资源是否可用，然后重试。',[[T.retry,() => location.reload(),'main']]);
  return false;
}
async function ensureGame() {
  try { await prepare(); return true; } catch(e) { return loadingError(e); }
}
(async () => {
  try {
    await loadBattlefield(); resize(); demoMode=true;
    if (!stillHome) { filled(.14); await prepare(); filled(.9); }
    window.tw = { frame: frameArmies, get game() { return game; }, get ar() { return ar; }, get state() { return state; }, camera, virtual, deploy, fight, muster, renderer, audio, THREE, tap, get surface() { return surface; }, get duel() { return duel; } };
    if (mission) {
      ready(); await virtual(true); window.twReady=true;
      addEventListener('pointerdown',()=>audio.unlock(),{once:true}); return;
    }
    if (TEST) { show('home'); ready(); window.twReady = true; return; } if (!stillHome) { await virtual(false); filled(1); await nap(520); }
    if (state !== 'army') show('home'); ready(); if (!theater) twoPlayers().catch(e => console.warn('two', e?.message));
    try { if (sessionStorage.getItem(MARK)) { sessionStorage.removeItem(MARK); toast(T.allowed, 'msg', 6000); } } catch { }
  } catch (e) { console.error(e); panel(T.broke, '请检查游戏资源是否可用，然后重试。', [[T.retry, () => location.reload(), 'main']]); }
})();
