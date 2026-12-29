// The army screen: units and strikes for points, veterans of earlier fights, the army the computer picks, and who places the units. The rules (prices, ranks) are in army.js.
import { EQUIPMENT, NATIONS } from './arsenal.js';
import { PERKS, TYPES } from './battle.js';
import { MAN } from './squads.js';
import { BUDGETS, SHOP, KINDS, ALL, HERO, worth, many, units, fits, forces, autoTake, autoArmy, rank, homecoming, famed, sign, tally } from './army.js';

const $ = s => document.querySelector(s), KEY = 'tw-army', any = () => Math.random(), el = (n, c, t) => { const e = document.createElement(n); if (c) e.className = c; if (t != null) e.textContent = t; return e; };
/** army: new units and strikes; vets: all veterans at home; along: the ids of those who come along; builds: armies with a streak or a name; sent: the army of the last fight */
export const muster = {
  enemy: { army:{}, budget:null }, editingEnemy:false,
  opponent() {
    const { army, budget } = this.enemy;
    return forces(units(army) ? army : autoTake(any,budget ?? this.worth));
  },
  get matched() { return !this.enemy.budget && !worth(this.enemy.army); },
  turn(enemy) {
    this.editingEnemy = enemy;
    $('#armyUi').dataset.side = enemy ? 'foe' : 'own';
    for (const b of $('#armySide').children) b.setAttribute('aria-pressed', +b.dataset.side === +enemy);
    filterCards(''); paint();
  },
  changed: null, budget: 50, army: {}, vets: [], along: [], builds: [], sent: null, hand: false,
  get team() { return this.along.map(id => this.vets.find(v => v.id === id)).filter(Boolean); }, get worth() { return worth(this.army, this.team); }, get key() { const V = this.team; return KINDS.map(k => many(this.army, k, V)).join(); }, get build() { return { b: this.budget, a: { ...this.army }, v: this.team.map(v => [v.k, rank(v), v.id]) }; }, forces() { return forces(this.army, this.team); },
  /** other points: an army that used all of them, or is now too dear, is picked anew */
  limit(b) {
    if (this.editingEnemy) {
      if (worth(this.enemy.army) > b) { nudge($('#budgets')); return; }
      this.enemy.budget = b; paint(); return;
    }
    if (b === muster.budget) return; const full = muster.budget - muster.worth < 2; muster.budget = b; if (full || muster.worth > b) take(); paint(); },
  /** a fight begins; fresh: against an enemy it has not met yet, only that counts for a streak */
  march(fresh) { this.sent = { ...this.build, fresh }; },
  /** how it ended: 1 won, -1 lost or left, 0 a draw. Returns the build with its streak */
  tell(end) { const q = this.sent; if (!q?.fresh) return null; q.fresh = false; const [L, s] = tally(this.builds, q, end); this.builds = L; keep(); return s; },
  /** a saved army once more: its veterans who are still there, new units for all the others */
  load(q) {
    this.budget = q.b; this.army = { ...q.a }; this.along = [];
    for (const [k, , was] of q.v) if (this.vets.some(v => v.id === was && v.k === k) && !this.along.includes(was)) this.along.push(was); else this.army[k] = (this.army[k] || 0) + 1;
    // saved when something was cheaper: the smallest thing that brings it back into the points stays at home
    for (let over; (over = this.worth - q.b) > 0;) { const L = ALL.filter(k => this.army[k] > 0).sort((a, b) => SHOP[a].cost - SHOP[b].cost), k = L.find(k => SHOP[k].cost >= over) || L.at(-1); if (k) { if (!--this.army[k]) delete this.army[k]; } else if (this.along.length) this.along.pop(); else break; } paint();
  },
  /** the fight is over: ranks for the survivors, a new unit for each of the fallen, and the same army stands ready again. Returns what happened, for the result screen */
  home(report) {
    const A = this.army, V = this.team, had = new Set(this.along); let id = this.vets.reduce((m, v) => Math.max(m, v.id), 0); const N = Object.fromEntries(KINDS.map(k => [k, many(A, k, V)])), [all, out] = homecoming(this.vets, report, () => ++id); this.vets = all; this.along = [];
    for (const k of KINDS) if (N[k]) A[k] = N[k]; else delete A[k];
    for (const o of [...out].filter(o => !o.fell && all.some(v => v.id === o.id)).sort((a, b) => had.has(b.id) - had.has(a.id) || b.r - a.r)) { const v = all.find(v => v.id === o.id); if (A[v.k]) { if (!--A[v.k]) delete A[v.k]; this.along.push(v.id); } }
    paint(); return out;
  },
};
/** a name as it is kept: one line, no more than 18 signs */
export const clean = s => [...String(s).replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 18).join('').trim();
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ b: muster.budget, a: muster.army, h: muster.hand, v: muster.vets, w: muster.along, s: muster.builds })); } catch { } };
try {
  const q = JSON.parse(localStorage.getItem(KEY)); if (BUDGETS.includes(q?.b)) {
    muster.budget = q.b; muster.hand = !!q.h; muster.vets = (q.v || []).filter(v => KINDS.includes(v?.k) && v.n >= 1 && v.id > 0).map(v => ({ id: v.id | 0, k: v.k, n: v.n | 0, f: v.f | 0, ...(v.name ? { name: clean(v.name) } : {}) }));
    muster.builds = (q.s || []).filter(s => s?.key && s.a && Array.isArray(s.v) && BUDGETS.includes(s.b)).map(s => ({ key: String(s.key), b: s.b, a: Object.fromEntries(ALL.filter(k => s.a[k] > 0).map(k => [k, s.a[k] | 0])), v: s.v.filter(([k, r]) => KINDS.includes(k) && r > 0 && r <= HERO), now: s.now | 0, best: s.best | 0, won: s.won | 0, ...(s.name ? { name: clean(s.name) } : {}) })).map(s => ({ ...s, key: sign(s) })).filter((s, i, L) => L.findIndex(o => o.key === s.key) === i);
    for (const id of q.w || []) { const v = muster.vets.find(v => v.id === id); if (v && !muster.along.includes(id) && fits(muster.army, v.k, q.b, muster.team)) muster.along.push(id); } for (const k of ALL) for (let n = q.a?.[k] | 0; n > 0 && fits(muster.army, k, q.b, muster.team); n--) muster.army[k] = (muster.army[k] || 0) + 1;
  }
} catch { }
const take = () => { const [A, V] = autoArmy(any, muster.budget, muster.vets); muster.army = A; muster.along = V.map(v => v.id); }; if (!units(muster.army, muster.team)) take();

const cards = {}; let T = {}, BASE = './';
/** where a unit's picture is in the sheet (4 across, 6 down, in the order of the shop) */
export const place = (k, base) => {
  if (EQUIPMENT[k]) return `background:url("${base}ui/armory/${k}.webp") center/contain no-repeat`;
  const i = KINDS.indexOf(k); return `background-image:url(${base}ui/units.webp);background-position:${(i % 4) / 3 * 100}% ${(i / 4 | 0) / 5 * 100}%`; };
const face = k => { const e = el('i'); e.style.cssText = place(k, BASE); return e; };
export const called = k => EQUIPMENT[k]?.label || T.units[KINDS.indexOf(k)] || T[k];
/** the sign of a rank: one to five gold angles, a star for the hero */
const STAR = 'M8 .9l2.1 4.6 5 .6-3.7 3.4 1 5L8 12l-4.4 2.5 1-5L.9 6.1l5-.6z';
function stripes(r, up = 0) { const e = el('u', up ? 'up' : ''), d = r > 3 ? 3.9 : 5, h = r >= HERO ? 16 : 4 + (r - 1) * d + 5; e.innerHTML = `<svg viewBox="0 0 16 ${h}" width="${r >= HERO ? 20 : 16}" height="${r >= HERO ? 20 : h}">${r >= HERO ? `<path class="star${up ? ' new' : ''}" d="${STAR}"/>` : Array.from({ length: r }, (_, i) => `<path class="${i < up ? 'new' : ''}" d="M1.5 ${i * d + 6.6} 8 ${i * d + 1.6}l6.5 5"/>`).join('')}</svg>`; return e; }
const titled = r => r >= HERO ? T.hero : `${T.vet} ${r}`;
const score = n => { const e = el('small'); e.innerHTML = '<svg viewBox="0 0 12 12" width="11" height="11"><circle cx="6" cy="6" r="3.4"/><path d="M6 .6v3M6 8.4v3M.6 6h3M8.4 6h3"/></svg>'; e.append(n); return e; };

// Keep descriptions keyed by the simulation identifiers, including the four consumable powers.
const descriptions = {
  ...Object.fromEntries(Object.entries(EQUIPMENT).map(([k,u]) => [k,NATIONS[u.country]+' · '+u.help])),
  strike: '拖出一条航线，战机沿线扫射并投下两枚炸弹。敌方防空火力可以击落战机。',
  orbital: '点击目标，3 秒后激光从上方照射一小片区域。适合攻击移动缓慢的重甲单位。',
  barrage: '点击目标区域，呼叫 10 发炮弹分散轰击。适合打击聚集的部队，注意避开友军。',
  shield: '点击地面竖起弧形屏障，阻挡敌方直射火力和地面推进。最多维持 18 秒，受损会提前消失。',
  squad: '每班 5 人，分散推进，用步枪和手榴弹作战。密集站位容易遭到炮火重创。',
  operator: '操控一架自爆无人机撞击目标。无人机飞入敌方干扰范围就会坠毁。',
  mortar: '以高抛弹道越过障碍，轰击掩体后的敌军。需要前排保护。',
  sam: '携带防空导弹，专门拦截空中目标。适合跟随地面部队推进。',
  sniper: '伏地静止后能隐蔽身形，远距离狙击步兵。开枪会暴露位置，随后转移。',
  biker: '高速冲向高价值目标并自爆。耐久极低，接近目标前容易被拦截。',
  pickup: '机动灵活，连续发射两枚导弹，擅长防空。车身脆弱，不宜正面交火。',
  centauro: '用高机动性绕到敌军侧翼开炮。正面装甲比主战坦克薄。',
  flak: '双管速射炮能快速击落低空目标，对重装甲的伤害较低。',
  segol: '正面装甲厚，主炮搭配双发导弹。让车头迎敌，避免侧后方受击。',
  laser: '用持续照射的光束集中攻击单个目标。需要在照射期间保持视线畅通。',
  plasma: '发射慢速等离子球，爆炸范围大。被击毁时也会波及附近友军。',
  heavy: '正面装甲厚，主炮威力大，有一次主动拦截机会。转向和装填都较慢。',
  mech: '耐久高，配备双机枪和四连发导弹。适合在前线承受火力，移动缓慢。',
  rocket: '一次连射 6 枚火箭弹，在中远距离压制敌军。齐射后装填时间长。',
  mlrs: '从远处齐射 8 枚火箭弹，覆盖一片区域。装甲薄，无法对空。',
  sau: '在后方以高弹道越过障碍，远距离轰击目标。炮身转动范围小，怕敌人近身。',
  tos: '连射 20 枚燃烧火箭弹，让地面持续燃烧。被击毁时会殉爆，部署时远离友军。',
  rail: '蓄力 1.6 秒后发射穿透弹，能击中一条直线上的多个目标。再次开火前需要较长时间装填。',
  jammer: '没有武器。能让附近敌方小型无人机坠毁，干扰大型无人机锁敌和导弹制导。',
  hornet: '小巧灵活，用机枪连续点射。适合绕过地面障碍追击轻型目标。',
  manta: '比黄蜂更耐打，连续发射两枚制导导弹。飞行速度较慢，容易受电子干扰。',
  heli: '利用掩体低飞，升起后齐射火箭弹再下降。机头炮可独立瞄准，也能对空。',
  warthog: '反复飞越战场，用机炮扫射并发射导弹。机炮只能向前射击，需要转弯再进攻。',
};

function buildGuide() {
  const dialog = $('#guide'), list = $('#guideList');
  for (const [title, keys] of [['战场技能', PERKS], ['各国专属装备', Object.keys(EQUIPMENT)], ['地面与空中单位', KINDS.filter(k=>!EQUIPMENT[k])]]) {
    list.append(el('h3', '', title));
    for (const k of keys) {
      const row = el('article'), body = el('div'), name = el('strong', '', called(k));
      name.append(el('small', '', SHOP[k].cost + ' 点'));
      body.append(name, el('p', '', descriptions[k]));
      row.append(PERKS.includes(k) ? $(`#perks [data-p=${k}] svg`).cloneNode(true) : face(k), body);
      list.append(row);
    }
  }
  for (const button of document.querySelectorAll('[data-guide]')) {
    button.onclick = () => { dialog.showModal(); list.scrollTop = 0; };
  }
  $('#guideClose').onclick = () => dialog.close();
}

function current() {
  if (!muster.editingEnemy) return {army:muster.army, budget:muster.budget, vets:muster.team};
  return {army:muster.enemy.army, budget:muster.enemy.budget ?? muster.budget, vets:[]};
}
// The shop is one long shelf in sections; a tab shows one of them.
const groupOf = k => EQUIPMENT[k]?.country || 'common';
let tab = '';
function filterCards(to = tab) {
  tab = to;
  for (const b of $('#country').children) b.setAttribute('aria-pressed', b.dataset.c === tab);
  for (const s of document.querySelectorAll('#shop > section')) s.hidden = !!tab && s.dataset.group !== tab;
  $('#extra').hidden = !!tab;
  $('#shop').scrollTop = 0;
}

// The sheet beside the shelf: a large picture and how the unit compares with the best of all.
const footman = { squad:[MAN.hp * MAN.squad, MAN.range, MAN.speed, 16], operator:[MAN.hp, 13, MAN.speed, 40], mortar:[MAN.hp, MAN.mortar.max, MAN.speed, MAN.mortar.dmg], sam:[MAN.hp, MAN.sam.max, MAN.speed, 34], sniper:[MAN.hp, MAN.snipe.max, MAN.speed, MAN.snipe.dmg] };
function force(k) {
  const t = TYPES[k];
  if (!t) return footman[k];
  const g = t.gun, a = t.alt;
  const main = g.dps ? g.dps * g.time * (g.air || 1) : (g.dmg || 0) * (g.n || 1);
  const volley = a?.shared ? Math.max(main, a.dmg) : main + (a ? a.dmg * a.n * .4 : 0);
  return [t.hp, Math.min(20, t.jam || t.up || t.range[1]), t.speed, volley];
}
const flies = k => k === 'sam' || TYPES[k]?.up || TYPES[k]?.aa, BEST = [262, 20, 2.9, 170];
let told = '';
export function intel(k) {
  const box = $('#intel');
  if (!box || told === k) return;
  told = k;
  const strike = PERKS.includes(k), unit = EQUIPMENT[k], pic = el('div', 'pic');
  pic.append(strike ? $(`#perks [data-p=${k}] svg`).cloneNode(true) : face(k));
  const head = el('header'), cost = el('b', '', SHOP[k].cost);
  cost.append(el('small', '', '点'));
  head.append(el('small', '', unit ? NATIONS[unit.country] : strike ? '战场技能' : '通用兵种'), el('h3', '', called(k)), cost);
  const facts = el('dl');
  const jammer = TYPES[k]?.jam, stats = !strike && force(k);
  if (stats) ['耐久', jammer ? '干扰范围' : '射程', '机动', '火力'].forEach((name, i) => {
    const dd = el('dd'), v = Math.min(1, Math.sqrt(stats[i] / BEST[i]));
    dd.style.setProperty('--v', v.toFixed(2));
    facts.append(el('dt', '', name), dd);
  });
  box.replaceChildren(pic, head, facts, el('p', '', descriptions[k].replace(/^.{2,3} · /, '')));
  if (!strike) box.append(el('span', 'tag', jammer ? '电子干扰' : flies(k) ? '可对空' : TYPES[k]?.air ? '空中单位' : '对地'));
}

export function buildMuster(texts, base) {
  T = texts; BASE = base; buildGuide(); const make = (k, strike) => {
    const e = el('div', 'unit' + (strike ? ' perk' : '')), add = el('button', 'add'), less = el('button', 'less', '−'), n = el('b'), name = called(k); e.dataset.k = k; less.setAttribute('aria-label', `${T.less}: ${name}`);
    add.append(strike ? $(`#perks [data-p=${k}] svg`).cloneNode(true) : face(k), el('span', '', EQUIPMENT[k]?.short || name), el('em', '', SHOP[k].cost)); add.onclick = () => {
      intel(k);
      const {army,budget,vets} = current();
      if (!fits(army,k,budget,vets)) { nudge(e); return; }
      if (muster.editingEnemy) muster.enemy.budget = budget;
      army[k] = (army[k] || 0) + 1; paint();
    };
    add.onpointerenter = add.onfocus = () => intel(k);
    less.onclick = () => { const {army} = current(); if (--army[k] <= 0) delete army[k]; paint(); };
    if (EQUIPMENT[k]) {
      e.dataset.country = EQUIPMENT[k].country;
      add.setAttribute('aria-label',NATIONS[EQUIPMENT[k].country]+' · '+name+' '+SHOP[k].cost+' 点');
    }
    e.append(add, n, less); cards[k] = { e, add, less, n, name }; return e;
  };
  const top = el('div'), builds = el('div'), vets = el('div'); top.id = 'extra'; builds.id = 'builds'; builds.setAttribute('aria-label', T.builds); vets.id = 'vets';
  top.append(builds, vets);
  const shelf = (group, title, keys, strike) => {
    const s = el('section'), row = el('div', 'cards'); s.dataset.group = group;
    row.append(...keys.map(k => make(k, strike))); s.append(el('h3', '', title), row); return s;
  };
  const nations = Object.entries(NATIONS).map(([id, name]) => [id, name, Object.keys(EQUIPMENT).filter(k => groupOf(k) === id)]).filter(q => q[2].length);
  $('#shop').replaceChildren(top, shelf('perks', '战场技能', PERKS, true), shelf('common', '通用兵种', KINDS.filter(k => !EQUIPMENT[k])), ...nations.map(q => shelf(...q)));
  $('#country').replaceChildren(...[['', '全部'], ['common', '通用'], ...nations, ['perks', '技能']].map(([id, name]) => {
    const b = el('button', '', name); b.dataset.c = id; b.onclick = () => filterCards(id); return b;
  }));
  filterCards('');
  for (const b of $('#armySide').children) b.onclick = () => muster.turn(b.dataset.side === '1');
  $('#budgets').replaceChildren(...BUDGETS.map(b => { const e = el('button', '', b); e.dataset.b = b; e.onclick = () => muster.limit(b); return e; }));
  $('#take').onclick = () => {
    if (muster.editingEnemy) { muster.enemy = { army:{}, budget:null }; }
    else take();
    filterCards(''); paint();
  };
  $('#wipe').onclick = () => {
    if (muster.editingEnemy) muster.enemy.army = {};
    else { muster.army = {}; muster.along = []; }
    paint();
  };
  for (const b of document.querySelectorAll('#hands button')) b.onclick = () => { muster.hand = b.dataset.h === '1'; paint(); }; paint();
  intel(ALL.find(k => EQUIPMENT[k]) || 'segol');
}
function nudge(e) { const w = $('#purse'); for (const q of [w, e]) { q.classList.remove('no'); void q.offsetWidth; q.classList.add('no'); } }
const PEN = '<svg viewBox="0 0 16 16" width="15" height="15"><path d="M10.6 2.9l2.5 2.5M2.6 13.4l.7-3.2 8-8 2.5 2.5-8 8z"/></svg>', pen = (label, act) => { const e = el('button', 'pen'); e.innerHTML = PEN; e.setAttribute('aria-label', label); e.onclick = act; return e; };
/** the armies with a name: one tap and it stands ready; the one that stands can be renamed, an empty name lets it go */
let shown = ''; function named() {
  const box = $('#builds'), L = muster.builds.filter(s => s.name), now = sign(muster.build), key = JSON.stringify([L, now]); box.hidden = !L.length; if (key === shown) return; shown = key;
  box.replaceChildren(...L.map(s => { const on = s.key === now, e = el('div', 'build' + (on ? ' has' : '')), b = el('button', 'pick'); b.append(el('span', '', s.name)); if (s.now) b.append(el('em', '', s.now)); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', s.name + (s.now ? `, ${T.row}: ${s.now}` : '')); b.onclick = () => muster.load(s); e.append(b); if (on) e.append(pen(`${T.rename}: ${s.name}`, () => nameBuild(s))); return e; }));
}
/** the little sheet that asks for a name */
function ask(title, face, value, done) {
  const m = $('#namer'), i = $('#name'), shut = () => { m.classList.remove('on'); i.blur(); }; m.querySelector('h2').textContent = title; $('#who').replaceChildren(...face); $('#who').hidden = !face.length; i.value = value || ''; m.classList.add('on'); i.focus(); i.select();
  m.querySelector('.shade').onclick = shut; m.onkeydown = e => { if (e.key === 'Escape') shut(); }; m.querySelector('form').onsubmit = e => { e.preventDefault(); shut(); done(clean(i.value)); };
}
const put = (o, name) => { if (name) o.name = name; else delete o.name; };
export function nameBuild(s, then) { ask(T.what, [], s.name, name => { const o = muster.builds.find(o => o.key === s.key); if (o) put(o, name); put(s, name); paint(); then?.(); }); }
function nameUnit(v, then) { const f = el('div', 'unit vet'); f.append(face(v.k), stripes(rank(v)), score(v.n)); ask(T.whose, [f], v.name, name => { put(v, name); paint(); then?.(); }); }
let listed = ''; function veterans() {
  const box = $('#vets'), key = JSON.stringify(muster.vets); if (key !== listed) {
    listed = key; box.replaceChildren(...muster.vets.map(v => { const e = el('div', 'unit vet'), add = el('button', 'add'); e.dataset.id = v.id; add.title = descriptions[v.k]; add.append(face(v.k), stripes(rank(v)), score(v.n), el('span', '', v.name || called(v.k)), el('em', '', SHOP[v.k].cost)); add.setAttribute('aria-label', `${titled(rank(v))}, ${v.name ? v.name + ', ' : ''}${called(v.k)}, ${SHOP[v.k].cost}`);
      add.onclick = () => { const i = muster.along.indexOf(v.id); if (i >= 0) muster.along.splice(i, 1); else if (fits(muster.army, v.k, muster.budget, muster.team)) muster.along.push(v.id); else { nudge(e); return; } paint(); }; e.append(add); if (famed(v) || v.name) e.append(pen(`${v.name ? T.rename : T.give}: ${v.name || called(v.k)}`, () => nameUnit(v))); return e; }));
  }
  box.hidden = !muster.vets.length; for (const e of box.children) { const v = muster.vets.find(v => v.id === +e.dataset.id), on = muster.along.includes(v.id); e.classList.toggle('has', on); e.classList.toggle('full', !on && !fits(muster.army, v.k, muster.budget, muster.team)); e.firstChild.setAttribute('aria-pressed', on); }
}
function paint() {
  const {army:A, vets:V, budget} = current(), w = worth(A,V), enemy = muster.editingEnemy;
  if (!cards.squad) return;
  $('#purse b').textContent = w; $('#purse span').textContent = '/ ' + budget; $('#purse').style.setProperty('--spent', Math.min(1, w / budget).toFixed(3));
  const other = muster.enemy.army;
  const ok = units(muster.army,muster.team) && (!worth(other) || units(other));
  $('#go').disabled = !ok; $('#wipe').disabled = !w;
  $('#take').textContent = enemy ? '恢复匹配' : T.take;
  $('#foeStatus').textContent = !units(muster.army,muster.team) ? '请先配置我方部队' :
    worth(other) && !units(other) ? '敌方缺少作战单位' : '敌方 · ' + (muster.matched ? '同点匹配' : worth(other) ? worth(other)+' 点' : muster.enemy.budget+' 点随机');
  veterans(); named();
  $('#vets').hidden ||= enemy; $('#builds').hidden ||= enemy;
  for (const b of $('#country').children) { const id = b.dataset.c, n = !id ? 0 : id === 'perks' ? PERKS.reduce((s, k) => s + (A[k] || 0), 0) : KINDS.reduce((s, k) => s + (groupOf(k) === id ? A[k] || 0 : 0), 0); b.dataset.n = n || ''; }
  for (const k of ALL) { const c = cards[k], n = A[k] || 0; c.e.classList.toggle('has', n > 0); c.e.classList.toggle('full', !fits(A, k, budget, V)); c.n.textContent = n || ''; c.less.hidden = !n; c.add.setAttribute('aria-label', `${c.name}, ${SHOP[k].cost}, ${n}`); }
  for (const b of document.querySelectorAll('#budgets button')) b.setAttribute('aria-pressed', +b.dataset.b === budget); for (const b of document.querySelectorAll('#hands button')) b.setAttribute('aria-pressed', (b.dataset.h === '1') === muster.hand); keep(); muster.changed?.();
}
/** the result screen: who has a new rank, who came home, which veterans fell */
export function honours(out) { const box = $('#honours'); box.hidden = !out.length; box.replaceChildren(...out.map((o, i) => { const v = !o.fell && muster.vets.find(v => v.id === o.id), may = v && (famed(v) || v.name), e = el(may ? 'button' : 'div', 'unit vet' + (o.fell ? ' fell' : o.up ? ' won' : '')); e.style.setProperty('--i', Math.min(i, 9)); e.append(face(o.k), stripes(o.r, o.up), score(o.n)); const tag = el('span'), say = () => { const name = v ? v.name : o.name; tag.textContent = name || (may ? T.give : ''); tag.className = may && !name ? 'ask' : ''; e.setAttribute('aria-label', `${name ? name + ', ' : ''}${called(o.k)}, ${o.fell ? T.fell : titled(o.r)}, ${o.n}${may && !name ? ', ' + T.give : ''}`); }; say(); if (tag.textContent) e.append(tag); if (may) e.onclick = () => nameUnit(v, say); else e.setAttribute('role', 'img'); return e; })); }
