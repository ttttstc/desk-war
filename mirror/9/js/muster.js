import {PACE} from './operations.js';
import { infantry, roleOf, savedKey } from './infantry.js';
// The army screen: units and strikes for points, veterans of earlier fights, the army the computer picks, and who places the units. The rules (prices, ranks) are in army.js.
import { EQUIPMENT, NATIONS } from './arsenal.js';
import { MGS, PERKS, TYPES } from './battle.js';
import { wingArm } from './shipwar.js';
import { MAN } from './squads.js';
import { MOST, BUDGETS, SHOP, KINDS, ALL, HERO, worth, many, units, fits, forces, autoTake, autoArmy, rank, homecoming, famed, sign, tally, branch, eligible, origin, rivals } from './army.js';

const $ = s => document.querySelector(s), any = () => Math.random(), el = (n, c, t) => { const e = document.createElement(n); if (c) e.className = c; if (t != null) e.textContent = t; return e; };
/** army: new units and strikes; vets: all veterans at home; along: the ids of those who come along; builds: armies with a streak or a name; sent: the army of the last fight */
const cap = b => document.body.hasAttribute('data-duo') ? b : Commander.budget(b);
export const muster = {
  get cap(){ return cap(this.budget); },
  rescue(v){
    if(this.vets.length>=MOST || !Commander.canRescue() || Commander.points()<200)return false;
    const id=Math.max(0,...this.vets.map(u=>u.id))+1;
    this.vets.push({...v,id,rescued:true});
    if(!keep() || !Commander.spend(200,true)){
      this.vets.pop();keep();return false;
    }
    paint();return true;
  },
  domain:'land', nation:'', enemy: { army:{}, budget:null, nation:'' }, editingEnemy:false,
  get faction() { return this.editingEnemy ? this.enemy.nation : this.nation; },
  opponent() {
    const { army, budget, nation } = this.enemy;
    if (units(army)) return forces(army,[],nation);
    const flag = nation || rivals(this.nation,any);
    return forces(autoTake(any,budget ?? Math.min(this.worth,this.budget),{},true,this.domain,flag),[],flag);
  },
  get matched() { return !this.enemy.budget && !worth(this.enemy.army); },
  turn(enemy) {
    this.editingEnemy = enemy;
    if (enemy && this.nation && !this.enemy.nation)
      this.enemy = {nation:rivals(this.nation,any),budget:this.enemy.budget,army:{}};
    told = '';
    $('#armyUi').dataset.side = enemy ? 'foe' : 'own';
    for (const b of $('#armySide').children) b.setAttribute('aria-pressed', +b.dataset.side === +enemy);
    $('#roleFilter').value = ''; filterCards(''); paint();
  },
  changed: null, budget: 50, army: {}, vets: [], along: [], builds: [], sent: null, hand: false,
  get team() { return this.along.map(id => this.vets.find(v => v.id === id)).filter(v => v && (v.nation || '') === this.nation && eligible(v.k,this.domain,this.nation)); }, get worth() { return worth(this.army, this.team); }, get key() { const V = this.team; return this.nation + '/' + KINDS.map(k => many(this.army, k, V)).join(); }, get build() { return { nation:this.nation, b: this.budget, a: { ...this.army }, v: this.team.map(v => [v.k, rank(v), v.id]) }; }, forces() { return forces(this.army, this.team, this.nation); },
  /** other points: an army that used all of them, or is now too dear, is picked anew */
  limit(b) {
    if (this.editingEnemy) {
      if (worth(this.enemy.army) > b) { nudge($('#budgets')); return; }
      this.enemy.budget = b; paint(); return;
    }
    if (b === muster.budget) return; const full = muster.cap - muster.worth < 2; muster.budget = b; if (full || muster.worth > muster.cap) take(); paint(); },
  /** a fight begins; fresh: against an enemy it has not met yet, only that counts for a streak */
  march(fresh) { this.sent = { ...this.build, fresh }; },
  /** how it ended: 1 won, -1 lost or left, 0 a draw. Returns the build with its streak */
  tell(end) { const q = this.sent; if (!q?.fresh) return null; q.fresh = false; const [L, s] = tally(this.builds, q, end); this.builds = L; keep(); return s; },
  /** a saved army once more: its veterans who are still there, new units for all the others */
  load(q) {
    this.nation = validNation(q.nation);
    if (this.nation && !this.enemy.nation) this.enemy = {nation:'',budget:null,army:{}};
    this.budget = q.b; this.army = validBag(q.a,this.nation,this.cap); this.along = [];
    filterCards('');
    for (const [k, , was] of q.v) if (!eligible(k,this.domain,this.nation)) continue; else if (this.vets.some(v => v.id === was && v.k === k && (v.nation || '') === this.nation) && !this.along.includes(was)) this.along.push(was); else this.army[k] = (this.army[k] || 0) + 1;
    // saved when something was cheaper: the smallest thing that brings it back into the points stays at home
    for (let over; (over = this.worth - this.cap) > 0;) { const L = ALL.filter(k => this.army[k] > 0).sort((a, b) => SHOP[a].cost - SHOP[b].cost), k = L.find(k => SHOP[k].cost >= over) || L.at(-1); if (k) { if (!--this.army[k]) delete this.army[k]; } else if (this.along.length) this.along.pop(); else break; } paint();
  },
  /** the fight is over: ranks for the survivors, a new unit for each of the fallen, and the same army stands ready again. Returns what happened, for the result screen */
  home(report) {
    const A = this.army, V = this.team, had = new Set(this.along); let id = this.vets.reduce((m, v) => Math.max(m, v.id), 0); const N = Object.fromEntries(KINDS.map(k => [k, many(A, k, V)])), [all, out] = homecoming(this.vets, report, () => ++id); for (const v of all) if (v.id && !this.vets.some(o => o.id === v.id)) v.nation = this.nation;
    this.vets = all; this.along = [];
    for (const k of KINDS) if (N[k]) A[k] = N[k]; else delete A[k];
    for (const o of [...out].filter(o => !o.fell && all.some(v => v.id === o.id)).sort((a, b) => had.has(b.id) - had.has(a.id) || b.r - a.r)) { const v = all.find(v => v.id === o.id); if (A[v.k]) { if (!--A[v.k]) delete A[v.k]; this.along.push(v.id); } }
    paint(); return out;
  },
};
/** a name as it is kept: one line, no more than 18 signs */
export const clean = s => [...String(s).replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 18).join('').trim();
const keyFor = () => Commander.scope+'tw-army' + (muster.domain === 'land' ? '' : '-' + muster.domain);
const keep = () => { if(document.body.hasAttribute('data-duo'))return false; try { localStorage.setItem(keyFor(), JSON.stringify({ nation:muster.nation, b:muster.budget, a:muster.army, h:muster.hand, v:muster.vets, w:muster.along, s:muster.builds })); return true; } catch { return false; } };
const take = () => {
  const [A,V] = autoArmy(any,muster.cap,muster.vets,muster.domain,muster.nation);
  muster.army = A; muster.along = V.map(v => v.id);
};
const validNation = n => Object.hasOwn(NATIONS,n) ? n : '';
function validBag(a, nation, budget) {
  const bag = {};
  for (const k of ALL) if (eligible(k,muster.domain,nation)) {
    const n = a?.[k] ?? (infantry[k] && nation ? a?.[roleOf(k)] : undefined);
    if (Number.isInteger(n) && n > 0 && n * SHOP[k].cost + worth(bag) <= budget) bag[k] = n;
  }
  return bag;
}
function restore(domain) {
  muster.domain = domain;
  if (domain === 'sea') muster.budget = 100;   // open water has room for a whole task group
  try {
    const q = JSON.parse(localStorage.getItem(keyFor()));
    if (BUDGETS.includes(q?.b)) {
      muster.nation = validNation(q.nation);
      muster.budget = q.b; muster.hand = !!q.h;
      muster.vets = (q.v || []).map(v=>v && ({...v,k:savedKey(v.k,validNation(v.nation))})).filter(v => v?.n >= 1 && v.id > 0 && KINDS.includes(v.k) &&
        eligible(v.k,domain,validNation(v.nation))).map(v => ({ id:v.id|0, k:v.k, n:v.n|0, f:v.f|0,
        nation:validNation(v.nation), rescued:!!v.rescued, ...(v.name ? {name:clean(v.name)} : {}) }));
      for (const s of q.s || []) {
        if (!s?.key || !s.a || !Array.isArray(s.v) || !BUDGETS.includes(s.b)) continue;
        const nation = validNation(s.nation), a = validBag(s.a,nation,cap(s.b));
        const v = s.v.map(e=>Array.isArray(e)?[savedKey(e[0],nation),...e.slice(1)]:e).filter(e => Array.isArray(e) && KINDS.includes(e[0]) &&
          eligible(e[0],domain,nation) && e[1] > 0 && e[1] <= HERO).slice(0,100);
        if (!v.length && !units(a)) continue;
        const key = sign({nation,a,v});
        if (!muster.builds.some(o => o.key === key)) muster.builds.push({key,nation,b:s.b,a,v,
          now:s.now|0,best:s.best|0,won:s.won|0,...(s.name ? {name:clean(s.name)} : {})});
      }
      muster.army = validBag(q.a,muster.nation,muster.cap);
      for (const id of q.w || []) {
        const v = muster.vets.find(v => v.id === id && v.nation === muster.nation);
        if (v && !muster.along.includes(id) && fits(muster.army,v.k,muster.cap,muster.team)) muster.along.push(id);
      }
    }
  } catch { /* browser storage unavailable */ }
  if (!units(muster.army,muster.team)) take();
}

const cards = {}; let T = {}, BASE = './';
/** where a unit's picture is in the sheet (4 across, 6 down, in the order of the shop) */
export const place = (k, base) => {
  if (infantry[k]) {
    const {country,role}=infantry[k];
    return 'background:url('+base+'ui/armory/infantry-'+country+(role==='squad'?'':'-'+role)+'.webp) center/contain no-repeat';
  }
  if (EQUIPMENT[k]) return `background:url("${base}ui/armory/${k}.webp") center/contain no-repeat`;
  const i = KINDS.indexOf(k); return `background-image:url(${base}ui/units.webp);background-position:${(i % 4) / 3 * 100}% ${(i / 4 | 0) / 5 * 100}%`; };
const face = k => { const e = el('i'); e.style.cssText = place(k, BASE); return e; };
const legacyNames = {heli:'AH-64E 阿帕奇',warthog:'A-10 雷电Ⅱ',tos:'TOS-1A',heavy:'玄武 · 重型坦克',rail:'惊雷 · 电磁轨道炮',manta:'飞廉 · 导弹无人机',mech:'泰坦 · 步行机甲'};
export const called = k => infantry[k] ? infantry[k].label + T.units[KINDS.indexOf(roleOf(k))] : k==='mech' && muster.faction==='cn' ? '刑天 · 步行机甲' : legacyNames[k] || EQUIPMENT[k]?.label || T.units[KINDS.indexOf(k)] || T[k];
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

const roleNotes=Object.fromEntries(['squad','operator','sam','mortar','sniper'].map(role=>[role,descriptions[role]]));
for(const [k,kit] of Object.entries(infantry)){
  const intro=kit.pattern+(kit.role==='squad'?' · '+kit.rifle:'');
  descriptions[k]=intro+'。'+roleNotes[kit.role];
}

// One full burst against an unarmoured target. Secondary guns count only
// when the main weapon cannot engage that class of target.
const rifle = MAN.burst.dmg * MAN.burst.n;
function capability(k) {
  k=roleOf(k);
  const t = TYPES[k], g = t?.gun;
  if (t?.awacs) return {ground:0,air:0,radar:t.radar};
  if (t?.jam) return {ground:0, air:0, jam:true};
  if (!t) {
    const ground = {squad:rifle * MAN.squad, operator:TYPES.fpv.gun.dmg,
      mortar:MAN.mortar.dmg, sniper:MAN.snipe.dmg, sam:rifle}[k];
    return {ground, air:k === 'sam' ? MAN.sam.dmg * MAN.sam.air : rifle * .3 * (k === 'squad' ? MAN.squad : 1),
      aa:k === 'sam', guns:k === 'mortar'};
  }
  const ground = g.dps ? g.dps * g.time : g.dmg * (g.n || 1);
  if (t.fighter) return {ground:0, air:t.alt.dmg*t.alt.n, arms:t.arms};
  // A ship is its first salvo and the interceptors it carries.
  if (t.ship) return {ground:t.arms?t.arms[0].dmg*t.arms[0].n:ground, air:(t.sams||[]).reduce((n,l)=>n+l.count,0)};
  const mainAA = ['round','beam','missile'].includes(g.kind);
  const mg = !t.noAA && (!t.air || t.copter) && MGS[t.roof || 'light'];
  const air = mainAA ? ground * (g.air || 1) : !mg ? 0 : mg.sky
    ? mg.sky.n * mg.sky.dmg * mg.sky.air : mg.n * mg.dmg * (t.guns ? 1.4 : 1);
  return {ground, air, aa:!!(mainAA && t.up), mainAA, flight:!!t.air,
    guns:['lob','salvo','rocket'].includes(g.kind)};
}
const profiles = Object.fromEntries(KINDS.map(k => [k, capability(k)]));
const rating = v => v ? String(Math.round(v + 1e-9)) : '—';
function defence(k,full=false) {
  const t=TYPES[k], pace=PACE[muster.domain];
  const count=roleOf(k)==='squad'?MAN.squad:1;
  const health=Math.ceil((t?.hp || MAN.hp)*pace.hp);
  const values=['耐久 '+health+(count>1?'×'+count:'')];
  if(t?.torpedo)values.push('鱼雷 ×'+t.torpedo.count);
  if(t?.carrier)values.push('舰载机上限 '+t.deck+' · 空射弹 ×'+t.wingAmmo);
  if(t?.ship)values.push(full||!t.sams?.length?'末端 '+t.ciws:(t.arms?t.arms[0].name+' · ':'')+t.sams[0].name);
  else if(t?.air)values.push(t.flares?'诱饵 ×'+t.flares:'无诱饵');
  else if(t?.arm && t.arm[0]<1)values.push('正防 '+Math.round((1-t.arm[0])*100)+'%');
  else values.push(t?'轻装甲':'可卧倒');
  if(full && t) {
    if(t.arm)values.push('正面／侧面／背面承伤 '+t.arm.map(v=>Math.round(v*100)+'%').join(' / '));
    if(t.aps){if(!t.ship)values.push('主动防护 ×'+t.aps);}
    if(t.ship){
      values.push('探测 '+t.mast);
      for(const l of t.sams||[])values.push('防空 '+l.name+' ×'+l.count+' · '+l.reach+' 内');
    }
    if(t.carrier)values.push('空射 '+[...new Set((t.wingOptions||[t.carrier]).map(w=>wingArm({type:k,T:t},w)))].join(' / '));
    if(t.gun.reload && !t.arms)values.push('装填 '+Number((t.gun.reload*pace.reload).toFixed(2))+' 秒');
    if(t.arms)for(const a of t.arms)values.push((t.ship?'反舰 ':'')+a.name+' '+a.tag+' ×'+a.count+(t.ship?' · 射程 '+Math.round(t.lock*a.reach):''));
    else if(t.racks)values.push('导弹 ×'+t.racks);
  }
  const row=el('div','protection');
  for(const value of values)row.append(el('small','',value));
  return row;
}
function ratings(k) {
  const p = profiles[k], row = el('div','ratings');
  if (p.radar) {
    row.append(el('div','interference','预警范围'),el('strong','',p.radar));
    return row;
  }
  if (p.jam) {
    row.append(el('div','interference','电子干扰'), el('strong','',TYPES[k].jam));
    return row;
  }
  const values = TYPES[k]?.fighter ? p.arms.map(a=>[a.name,a.dmg*a.n]) :
    [[TYPES[k]?.ship ? '对舰' : '对地',p.ground],[TYPES[k]?.ship ? '拦截弹' : '对空',p.air]];
  for (const [label,v] of values) {
    const item = el('div','',label+' ');
    item.append(el('strong','',rating(v)));
    row.append(item);
  }
  return row;
}
const duties = {line:'主力舰',screen:'护航舰',carrier:'航母',intercept:'截击机',escort:'护航机',awacs:'预警机'};
function roleName(k) {
  if (EQUIPMENT[k]?.role) return duties[EQUIPMENT[k].role];
  const p = profiles[k];
  return p.jam ? '电子干扰' : p.aa ? '主力防空' : p.air ? (p.mainAA ? '对地对空' : '辅助防空') : '仅对地';
}
function matches(k, role) {
  const p = profiles[k];
  if (!role) return true;
  if (!p) return false;
  if (Object.hasOwn(duties,role)) return EQUIPMENT[k]?.role === role;
  if (role === 'ground') return p.ground > 0 && roleOf(k) !== 'sam';
  if (role === 'cover') return p.air > 0 && !p.aa;
  return !!p[role];
}
const ratingHelp = '正防为正面直击减伤。溅射、燃烧等伤害另算。战力按一轮主武器全命中的基础伤害估算，未计装甲、散布、溅射和装填。主武器不能对空时计入机枪或步枪自卫火力。防空兵对地使用步枪，干扰车显示干扰半径，不直接造成伤害。';

function buildGuide() {
  const dialog = $('#guide'), list = $('#guideList');
  const note = muster.domain === 'air' ? '每型导弹标出一轮基础伤害。战机只带导弹和诱饵弹，各型导弹分别装填，打空后自动补满。预警机共享航迹，锁定距离增加 20%。'
    : muster.domain === 'sea' ? '开雷达看得远，也会暴露方位。反舰导弹要齐射才能突破区域防空、近防炮和干扰弹。掠海弹发现得晚，超音速弹难拦截，高超音速弹数量少。「对舰」是一轮齐射的总伤害，「拦截弹」是各层防空导弹的总数。导弹和鱼雷打完为止，只有决战阶段会给打空的军舰补一轮。航母靠舰载机进攻，自卫火力弱，需要护航舰掩护。鱼雷可转向躲避。'
    : ratingHelp;
  list.append(el('p','ratingHelp',note+' 各国没有额外加成，强弱只看装备本身。'));
  for (const [title, keys] of [['战场技能', PERKS], ...Object.entries(NATIONS).map(([id,name])=>[name,KINDS.filter(k=>origin(k)===id)])]) {
    const members = keys.filter(k => eligible(k,muster.domain));
    if (!members.length) continue;
    list.append(el('h3', '', title));
    for (const k of members) {
      const row = el('article'), body = el('div'), name = el('strong', '', called(k));
      name.append(el('small', '', SHOP[k].cost + ' 点'));
      body.append(name);
      if (profiles[k]) body.append(el('div','roleName',roleName(k)), ratings(k), defence(k,true));
      body.append(el('p', '', descriptions[k]));
      for (const type of TYPES[k]?.wingOptions || (TYPES[k]?.carrier?[TYPES[k].carrier]:[])) {
        const wing = el('img'); wing.loading='lazy'; wing.src = BASE+'ui/armory/'+type+'.webp';
        wing.alt = type==='j15t'?'歼-15T':TYPES[k].aircraft; wing.width = 110; wing.height = 73;
        body.append(wing);
      }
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
  if (!muster.editingEnemy) return {army:muster.army, budget:muster.cap, vets:muster.team};
  return {army:muster.enemy.army, budget:muster.enemy.budget ?? muster.budget, vets:[]};
}
// The shop is one long shelf in sections; a tab shows one of them.
const groupOf = k=>cards[k]?.e.dataset.country || origin(k);
let tab = '';
function filterCards(to = tab) {
  const lock = muster.faction;
  $('#national').value = lock;
  const lockedEnemy = muster.editingEnemy && muster.nation;
  $('#national').options[0].text = lockedEnemy ? '随机国家' : '自由混编';
  tab = lock ? '' : to;
  $('#country').hidden = !!lock;
  if(cards.mech) cards.mech.add.querySelector('span').textContent = cards.mech.name = (lock || tab)==='cn'?'刑天 · 步行机甲':called('mech');
  for (const k of ['mech','heli','f35']) {
    const card=cards[k];
    if(!card) continue;
    const selected=lock || tab;
    const country=selected && eligible(k,muster.domain,selected) ? selected : origin(k);
    const row=document.querySelector('#shop [data-group="'+country+'"] .cards');
    if(row && card.e.parentNode!==row) row.append(card.e);
    card.e.dataset.country=country;
    card.add.setAttribute('aria-label',NATIONS[country]+' · '+called(k)+' '+SHOP[k].cost+' 点');
  }
  for (const b of $('#country').children) b.setAttribute('aria-pressed', b.dataset.c === tab);
  const select = $('#roleFilter');
  if (tab === 'perks') select.value = '';
  const role = select.value;
  let first;
  for (const section of document.querySelectorAll('#shop > section')) {
    const active = !tab || section.dataset.group === tab;
    let visible = false;
    for (const card of section.querySelectorAll('[data-k]')) {
      const k = card.dataset.k;
      card.hidden = !active || !eligible(k,muster.domain,lock) || !matches(k, role);
      if (!card.hidden) { visible = true; first ??= k; }
    }
    section.hidden = !visible;
  }
  $('#noMatches').hidden = !!first;
  $('#extra').hidden = !!tab || !!role;
  $('#intel').hidden = !first;
  if (first && (role || tab || !told || cards[told]?.e.hidden)) intel(first);
  $('#shop').scrollTop = 0;
}

// The sheet beside the shelf: a large picture and how the unit compares with the best of all.
const footman = { squad:[MAN.hp * MAN.squad, MAN.range, MAN.speed], operator:[MAN.hp, 13, MAN.speed], mortar:[MAN.hp, MAN.mortar.max, MAN.speed], sam:[MAN.hp, MAN.sam.max, MAN.speed], sniper:[MAN.hp, MAN.snipe.max, MAN.speed] };
function force(k) {
  const t = TYPES[k];
  if (!t) return [...footman[roleOf(k)], Math.max(profiles[k].ground, profiles[k].air)];
  const volley = Math.max(profiles[k].ground, profiles[k].air,profiles[k].missile || 0);
  return [t.hp, t.jam || t.lock || t.up || t.range[1], t.speed, volley];
}
const BEST = {land:[295,22,4,170],sea:[650,35,1.2,120],air:[150,46,3,80]};
let told = '';
export function intel(k) {
  const box = $('#intel');
  if (!box || told === k) return;
  told = k;
  const strike = PERKS.includes(k), unit = EQUIPMENT[k], pic = el('div', 'pic');
  pic.append(strike ? $(`#perks [data-p=${k}] svg`).cloneNode(true) : face(k));
  const head = el('header'), cost = el('b', '', SHOP[k].cost);
  cost.append(el('small', '', '点'));
  head.append(el('small', '', origin(k) ? NATIONS[cards[k]?.e.dataset.country || origin(k)] : strike ? '战场技能' : NATIONS[muster.faction] || ''), el('h3', '', cards[k]?.name || called(k)), cost);
  const facts = el('dl');
  const jammer = TYPES[k]?.jam, stats = !strike && force(k);
  if (stats) ['耐久', jammer ? '干扰范围' : TYPES[k]?.awacs ? '预警范围' : TYPES[k]?.lock ? '锁定距离' : '射程', '机动', '火力'].forEach((name, i) => {
    const dd = el('dd'), v = Math.min(1, Math.sqrt(stats[i] / BEST[muster.domain][i]));
    dd.style.setProperty('--v', v.toFixed(2));
    facts.append(el('dt', '', name), dd);
  });
  box.replaceChildren(pic, head, facts, el('p', '', unit ? unit.help : descriptions[k]));
  if (!strike) {
    const badge = el('span','tag',roleName(k));
    box.insertBefore(ratings(k),facts);
    box.insertBefore(defence(k,true),facts); box.append(badge);
  }
}

export function buildMuster(texts, base, domain = 'land') {
  restore(domain);
  if (domain !== 'land') {
    const roles = domain === 'sea' ? ['line','screen','carrier'] : ['intercept','escort','awacs'];
    $('#roleFilter').replaceChildren(new Option('全部用途',''),...roles.map(r => new Option(duties[r],r)));
  }
  const selector = $('#national');
  selector.replaceChildren(new Option('自由混编',''),...Object.entries(NATIONS).map(([id,n]) => new Option(n,id)));
  selector.onchange = () => {
    const flag = selector.value;
    if (muster.editingEnemy) {
      muster.enemy = {nation:flag || rivals(muster.nation,any),budget:null,army:{}};
    } else {
      muster.nation = flag;
      if (flag && !muster.enemy.nation) muster.enemy = {nation:'',budget:null,army:{}};
      if (flag || !muster.worth) take();
    }
    told = ''; $('#roleFilter').value = ''; filterCards(''); paint();
  };
  T = texts; BASE = base; buildGuide(); const make = (k, strike) => {
    const e = el('div', 'unit' + (strike ? ' perk' : '')), add = el('button', 'add'), less = el('button', 'less', '−'), n = el('b'), name = called(k); e.dataset.k = k; less.setAttribute('aria-label', `${T.less}: ${name}`);
    add.append(strike ? $(`#perks [data-p=${k}] svg`).cloneNode(true) : face(k), el('span', '', infantry[k] ? T.units[KINDS.indexOf(roleOf(k))] : EQUIPMENT[k]?.short || name), el('em', '', SHOP[k].cost)); add.onclick = () => {
      intel(k);
      const {army,budget,vets} = current();
      if (!eligible(k,domain,muster.faction) || !fits(army,k,budget,vets)) { nudge(e); return; }
      if (muster.editingEnemy) muster.enemy.budget = budget;
      army[k] = (army[k] || 0) + 1; paint();
    };
    if (!strike) {
      add.append(ratings(k),defence(k));
      add.title = roleName(k) + ' · 一轮理论战力，详见图鉴';
    }
    add.onpointerenter = add.onfocus = () => intel(k);
    less.onclick = () => { const {army} = current(); if (--army[k] <= 0) delete army[k]; paint(); };
    if (origin(k)) {
      e.dataset.country = origin(k);
      add.setAttribute('aria-label',NATIONS[origin(k)]+' · '+name+' '+SHOP[k].cost+' 点');
    }
    e.append(add, n, less); cards[k] = { e, add, less, n, name }; return e;
  };
  const top = el('div'), builds = el('div'), vets = el('div'); top.id = 'extra'; builds.id = 'builds'; builds.setAttribute('aria-label', T.builds); vets.id = 'vets';
  top.append(builds, vets);
  const shelf = (group, title, keys, strike) => {
    const s = el('section'), row = el('div', 'cards'); s.dataset.group = group;
    row.append(...keys.map(k => make(k, strike))); s.append(el('h3', '', title), row); return s;
  };
  const nations = Object.entries(NATIONS).map(([id, name]) => [id, name, KINDS.filter(k => eligible(k,domain) && origin(k) === id)]).filter(q => q[2].length);
  const land = domain === 'land' ? [shelf('perks', '战场技能', PERKS, true)] : [];
  $('#shop').replaceChildren(top, ...land, ...nations.map(q => shelf(...q)));
  const empty = el('p','','该分类没有匹配的装备');
  empty.id = 'noMatches';
  const reset = el('button','pill','清除筛选');
  reset.onclick = () => { $('#roleFilter').value = ''; filterCards(''); };
  empty.append(reset); $('#shop').append(empty);
  $('#roleFilter').onchange = () => filterCards(tab === 'perks' ? '' : tab);
  $('#country').replaceChildren(...[['', '全部'], ...nations, ...(land.length ? [['perks','技能']] : [])].map(([id, name]) => {
    const b = el('button', '', name); b.dataset.c = id; b.onclick = () => filterCards(id); return b;
  }));
  filterCards('');
  for (const b of $('#armySide').children) b.onclick = () => muster.turn(b.dataset.side === '1');
  $('#budgets').replaceChildren(...BUDGETS.map(b => { const e = el('button', '', b); e.dataset.b = b; e.onclick = () => muster.limit(b); return e; }));
  $('#take').onclick = () => {
    if (muster.editingEnemy) { muster.enemy = { army:{}, budget:null, nation:muster.enemy.nation }; }
    else take();
    filterCards(''); paint();
  };
  $('#saveBuild').onclick = saveBuild;
  $('#wipe').onclick = () => {
    if (muster.editingEnemy) muster.enemy.army = {};
    else { muster.army = {}; muster.along = []; }
    paint();
  };
  for (const b of document.querySelectorAll('#hands button')) b.onclick = () => { muster.hand = b.dataset.h === '1'; paint(); }; paint();
  intel(ALL.find(k => EQUIPMENT[k] && eligible(k,domain,muster.nation)) || 'squad');
}
function nudge(e) { const w = $('#purse'); for (const q of [w, e]) { q.classList.remove('no'); void q.offsetWidth; q.classList.add('no'); } }
const PEN = '<svg viewBox="0 0 16 16" width="15" height="15"><path d="M10.6 2.9l2.5 2.5M2.6 13.4l.7-3.2 8-8 2.5 2.5-8 8z"/></svg>', pen = (label, act) => { const e = el('button', 'pen'); e.innerHTML = PEN; e.setAttribute('aria-label', label); e.onclick = act; return e; };
function saveBuild() {
  const q = muster.build, key = sign(q);
  const old = muster.builds.find(s => s.key === key);
  ask('保存常用搭配', [el('p','',muster.worth+' / '+muster.cap+' 点 · 仅保存在当前浏览器')], old?.name || '', name => {
    if (!name) return;
    const previous = muster.builds;
    const saved = {now:0, best:0, won:0, ...old, ...q, key, name};
    muster.builds = [saved, ...previous.filter(s => s !== old)];
    if (!keep()) {
      muster.builds = previous;
      alert('保存失败，请检查浏览器存储权限和剩余空间。');
      return;
    }
    $('#roleFilter').value = '';
    filterCards(''); paint();
  });
}
/** the armies with a name: one tap and it stands ready; the one that stands can be renamed, an empty name lets it go */
let shown = ''; function named() {
  const box = $('#builds'), L = muster.builds.filter(s => s.name), now = sign(muster.build), key = JSON.stringify([L, now]); box.hidden = !L.length; if (key === shown) return; shown = key;
  box.replaceChildren(...L.map(s => { const on = s.key === now, e = el('div', 'build' + (on ? ' has' : '')), b = el('button', 'pick'); b.append(el('span', '', s.name)); if (s.now) b.append(el('em', '', s.now)); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', s.name + (s.now ? `, ${T.row}: ${s.now}` : '')); b.dataset.b = s.b; b.title = s.b+' 点 · '+ALL.filter(k => s.a[k] || s.v.some(v => v[0] === k)).map(called).join('、'); b.onclick = () => { if (!document.body.hasAttribute('data-duo') || s.b === muster.budget) muster.load(s); }; e.append(b); if (on) e.append(pen(`${T.rename}: ${s.name}`, () => nameBuild(s))); return e; }));
}
/** the little sheet that asks for a name */
function ask(title, face, value, done) {
  const m = $('#namer'), i = $('#name'), shut = () => { m.classList.remove('on'); i.blur(); }; m.querySelector('h2').textContent = title; $('#who').replaceChildren(...face); $('#who').hidden = !face.length; i.value = value || ''; m.classList.add('on'); i.focus(); i.select();
  m.querySelector('.shade').onclick = shut; m.onkeydown = e => { if (e.key === 'Escape') shut(); }; m.querySelector('form').onsubmit = e => { e.preventDefault(); shut(); done(clean(i.value)); };
}
const put = (o, name) => { if (name) o.name = name; else delete o.name; };
export function nameBuild(s, then) { ask(T.what, s.name ? [el('p','','清空名称并保存可移除常用搭配')] : [], s.name, name => { const o = muster.builds.find(o => o.key === s.key); if (o) put(o, name); put(s, name); paint(); then?.(); }); }
function nameUnit(v, then) { const f = el('div', 'unit vet'); f.append(face(v.k), stripes(rank(v)), score(v.n)); ask(T.whose, [f], v.name, name => { put(v, name); paint(); then?.(); }); }
let listed = ''; function veterans() {
  const available = muster.vets.filter(v => (v.nation || '') === muster.nation && eligible(v.k,muster.domain,muster.nation));
  const box = $('#vets'), key = JSON.stringify(available); if (key !== listed) {
    listed = key; box.replaceChildren(...available.map(v => { const e = el('div', 'unit vet'), add = el('button', 'add'); e.dataset.id = v.id; add.title = descriptions[v.k]; add.append(face(v.k), stripes(rank(v)), score(v.n), el('span', '', v.name || called(v.k)), el('em', '', SHOP[v.k].cost)); add.setAttribute('aria-label', `${titled(rank(v))}, ${v.name ? v.name + ', ' : ''}${called(v.k)}, ${SHOP[v.k].cost}`);
      add.onclick = () => { const i = muster.along.indexOf(v.id); if (i >= 0) muster.along.splice(i, 1); else if (fits(muster.army, v.k, muster.cap, muster.team)) muster.along.push(v.id); else { nudge(e); return; } paint(); }; e.append(add); if (famed(v) || v.name) e.append(pen(`${v.name ? T.rename : T.give}: ${v.name || called(v.k)}`, () => nameUnit(v))); return e; }));
  }
  box.hidden = !available.length; for (const e of box.children) { const v = muster.vets.find(v => v.id === +e.dataset.id), on = muster.along.includes(v.id); e.classList.toggle('has', on); e.classList.toggle('full', !on && !fits(muster.army, v.k, muster.cap, muster.team)); e.firstChild.setAttribute('aria-pressed', on); }
}
function paint() {
  const {army:A, vets:V, budget} = current(), w = worth(A,V), enemy = muster.editingEnemy;
  if (!Object.keys(cards).length) return;
  $('#purse b').textContent = budget-w; $('#purse span').textContent = '剩余 / '+budget; $('#purse').style.setProperty('--spent', Math.min(1, w / budget).toFixed(3));
  const other = muster.enemy.army;
  const armed=(a,v=[])=>KINDS.some(k=>!TYPES[k]?.awacs && !TYPES[k]?.jam && many(a,k,v));
  const own=armed(muster.army,muster.team), foe=!worth(other) || armed(other);
  const ok = own && foe && muster.worth<=muster.cap;
  $('#go').disabled = !ok; $('#wipe').disabled = !w;
  $('#saveBuild').hidden = enemy || document.body.hasAttribute('data-duo');
  $('#saveBuild').disabled = !units(muster.army,muster.team);
  $('#take').textContent = enemy ? '恢复匹配' : T.take;
  $('#foeStatus').textContent = !units(muster.army,muster.team) ? '请先配置我方部队' :
    !own ? (muster.domain==='air'?'请至少搭配一架战斗机':'请搭配作战单位') : !foe ? '敌方缺少作战单位' : '敌方' + (muster.enemy.nation ? ' · '+NATIONS[muster.enemy.nation] : muster.nation ? ' · 随机国家' : '') + ' · ' + (muster.matched ? (muster.worth>muster.budget?'按 '+muster.budget+' 点匹配':'同点匹配') : worth(other) ? worth(other)+' 点' : muster.enemy.budget+' 点随机');
  veterans(); named();
  document.dispatchEvent(new Event('rosterchange'));
  for (const b of document.querySelectorAll('#builds .pick')) {
    b.disabled = document.body.hasAttribute('data-duo') && +b.dataset.b !== muster.budget;
  }
  $('#vets').hidden ||= enemy; $('#builds').hidden ||= enemy;
  for (const b of $('#country').children) { const id = b.dataset.c, n = !id ? 0 : id === 'perks' ? PERKS.reduce((s, k) => s + (A[k] || 0), 0) : KINDS.reduce((s, k) => s + (groupOf(k) === id ? A[k] || 0 : 0), 0); b.dataset.n = n || ''; }
  for (const k of ALL) { const c = cards[k], n = A[k] || 0; if (!c) continue; c.e.classList.toggle('has', n > 0); c.e.classList.toggle('full', !fits(A, k, budget, V)); c.n.textContent = n || ''; c.less.hidden = !n; c.add.setAttribute('aria-label', [c.name, SHOP[k].cost+' 点', '已选 '+n, profiles[k] && roleName(k), c.add.querySelector('.ratings')?.textContent,c.add.querySelector('.protection')?.textContent].filter(Boolean).join('，')); }
  for (const b of document.querySelectorAll('#budgets button')) b.setAttribute('aria-pressed', +b.dataset.b === (enemy?budget:muster.budget)); for (const b of document.querySelectorAll('#hands button')) b.setAttribute('aria-pressed', (b.dataset.h === '1') === muster.hand); keep(); muster.changed?.();
}
/** the result screen: who has a new rank, who came home, which veterans fell */
export function honours(out) { const box = $('#honours'); box.hidden = !out.length; box.replaceChildren(...out.map((o, i) => { const v = !o.fell && muster.vets.find(v => v.id === o.id), may = v && (famed(v) || v.name), e = el(may ? 'button' : 'div', 'unit vet' + (o.fell ? ' fell' : o.up ? ' won' : '')); e.style.setProperty('--i', Math.min(i, 9)); e.append(face(o.k), stripes(o.r, o.up), score(o.n)); const tag = el('span'), say = () => { const name = v ? v.name : o.name; tag.textContent = name || (may ? T.give : ''); tag.className = may && !name ? 'ask' : ''; e.setAttribute('aria-label', `${name ? name + ', ' : ''}${called(o.k)}, ${o.fell ? T.fell : titled(o.r)}, ${o.n}${may && !name ? ', ' + T.give : ''}`); }; say(); if (tag.textContent) e.append(tag); if (may) e.onclick = () => nameUnit(v, say); else e.setAttribute('role', 'img'); return e; })); }
