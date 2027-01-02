import { infantry, roleOf } from './infantry.js';
// The army a player buys for points: what is on offer, how many of each, the strikes, the veterans, and the army the computer picks by itself ("Auto take").
// An army is { type: how many }. `squad` is five soldiers, `operator` is a soldier with one drone, `mortar` a soldier with a mortar, `sam` one with an anti-aircraft missile; strikes are bought like units.
// A veteran is a unit that came home from a fight: { id, k: type, xp: what the enemies it has destroyed were worth, n: how many, f: how many fights, name }; in an army he may stand with a lower rank r than he has by now.
// A build is what was bought for a fight: { b: points, a: army, v: [[type, rank, id]] }. The one that keeps winning has a streak, and from two wins on it may have a name.
import { EQUIPMENT, NATIONS } from './arsenal.js';
import { TYPES, PERKS } from './battle.js';

export const BUDGETS = [50, 100, 200, 300], STANDARD = 100;
/** points of a saved army; the former 150 goes on as 200, so that nothing saved is lost */
export const points = b => b === 150 ? 200 : BUDGETS.includes(b) ? b : 0;
// price; `max`: as many of one kind for every 50 points as the COMPUTER takes, so that its armies stay mixed (the player is limited by the points alone); what it is for: a = holds the ground, s = strikes, f = fast or cheap, u = in the air, g = shoots at aircraft
export const SHOP = {
  squad: { cost: 5, max: 6, as: 'a' }, operator: { cost: 2, max: 2, as: 'f' }, mortar: { cost: 3, max: 3, as: 'f' }, sam: { cost: 3, max: 2, as: 'g' }, sniper: { cost: 2, max: 2, as: 'f' }, biker: { cost: 3, max: 3, as: 'f' }, pickup: { cost: 6, max: 3, as: 'g' },
  centauro: { cost: 10, max: 3, as: 'a' }, flak: { cost: 9, max: 2, as: 'g' }, segol: { cost: 12, max: 3, as: 'a' }, laser: { cost: 17, max: 2, as: 'a' },
  plasma: { cost: 7, max: 2, as: 's' }, heavy: { cost: 14, max: 2, as: 'a' }, mech: { cost: 20, max: 2, as: 'a' }, rocket: { cost: 7, max: 2, as: 's' },
  mlrs: { cost: 11, max: 1, as: 's' }, sau: { cost: 13, max: 2, as: 's' }, tos: { cost: 12, max: 1, as: 's' }, rail: { cost: 15, max: 1, as: 's' }, jammer: { cost: 4, max: 1, as: 'j' }, hornet: { cost: 8, max: 2, as: 'u' }, manta: { cost: 8, max: 2, as: 'u' }, heli: { cost: 13, max: 2, as: 'u' }, warthog: { cost: 18, max: 1, as: 'u' },
  strike: { cost: 4, max: 2, as: 'p' }, orbital: { cost: 4, max: 2, as: 'p' }, barrage: { cost: 4, max: 2, as: 'p' }, shield: { cost: 4, max: 2, as: 'p' },
};
for (const [id, { base, cost }] of Object.entries(EQUIPMENT)) SHOP[id] = { ...SHOP[base], cost, as: TYPES[id].aa ? 'g' : SHOP[base].as };
for(const [id,{role}] of Object.entries(infantry)) SHOP[id]=SHOP[role];
export const ALL = Object.keys(SHOP), KINDS = ALL.filter(k => !PERKS.includes(k));
for (const k of KINDS) if (TYPES[k]) TYPES[k].cost = SHOP[k].cost;   // the tactics weigh a target by the same number

// Keep sprite indices and base vehicle definitions stable for saved matches.
const retired = new Set(['biker','centauro','segol','pickup','flak','rocket','mlrs','sau','jammer']);
const legacy = { warthog:'us', tos:'ru', mech:'us', heli:'us', heavy:'cn', rail:'cn', manta:'cn', hornet:'us', laser:'us', plasma:'us' };
const shared = { mech:'cn', heli:'gb', f35:'jp' };
export const branch = k => EQUIPMENT[k]?.domain || 'land';
export const origin = k => EQUIPMENT[k]?.country || infantry[k]?.country || legacy[k];
export const eligible = (k, domain = 'land', nation = '') => ALL.includes(k) && !retired.has(k) && branch(k) === domain &&
  (!nation || (Object.hasOwn(NATIONS, nation) && (PERKS.includes(k) || origin(k) === nation || shared[k] === nation)));
export const rivals = (nation, rand) => {
  if (!nation) return '';
  const options = Object.keys(NATIONS).filter(id => id !== nation);
  return options[Math.floor(rand() * options.length)];
};

// ---- veterans ----
/** enemies destroyed for ranks one to five; the sixth is the hero. A veteran costs what a new unit costs; what a rank gives is `bonus` in battle.js */
export const STEPS = [1, 2, 4, 6, 8, 10], HERO = STEPS.length;
export const rank = v => { let r = 0; while (r < HERO && v.n >= STEPS[r]) r++; return r; };
/** more than three destroyed: he may have a name of his own */
export const FAME = 3, famed = v => v.n > FAME;

// V: the veterans taken along
export const worth = (A, V = []) => ALL.reduce((s, k) => s + (A[k] || 0) * SHOP[k].cost, 0) + V.reduce((s, v) => s + SHOP[v.k].cost, 0), limit = (k, budget) => Math.max(1, Math.round(SHOP[k].max * budget / 50));
export const many = (A, k, V = []) => (A[k] || 0) + V.reduce((n, v) => n + (v.k === k), 0), units = (A, V = []) => KINDS.reduce((s, k) => s + (A[k] || 0), 0) + V.length;
export const fits = (A, k, budget, V = []) => ALL.includes(k) && worth(A, V) + SHOP[k].cost <= budget, mixes = (A, k, budget, V) => fits(A, k, budget, V) && many(A, k, V) < limit(k, budget);
/** the same army as the battle wants it */
export const forces = (A, V = [], nation = '') => {
  const crews={squad:[],operator:[],mortar:[],sam:[],sniper:[]};
  for(const [key,{role}] of Object.entries(infantry)){
    const count=many(A,key,V);
    if(count) crews[role].push(...Array(count).fill(key));
  }
  return { nation, crews, army: KINDS.filter(k => TYPES[k] && k !== 'squad').flatMap(k => Array(many(A, k, V)).fill(k)), men: crews.squad.length * 5, pilots: crews.operator.length, mortars: crews.mortar.length, sams: crews.sam.length, snipers: crews.sniper.length, perks: Object.fromEntries(PERKS.map(k => [k, A[k] || 0])), vets: V.map(v => ({ id: v.id, k: v.k, r: rank(v) })) };
};

/** an army that came from another phone, { a: army, v: [[type, rank, id]] }: known kinds, whole numbers, no dearer than the points allow. Not so: null */
export function checked(q, budget) {
  const nation = q?.nation || '';
  if (nation && !Object.hasOwn(NATIONS, nation)) return null;
  const A = {}, V = [], n = v => Number.isInteger(v) && v >= 0 && v < 1e6; if (!q?.a || q.a.smoke || q.a.feint || !Array.isArray(q.v) || q.v.length > Math.floor(budget / 2)) return null; for (const k of ALL) { const m = q.a[k]; if (m == null) continue; if (!n(m) || (m && !eligible(k,'land',nation))) return null; if (m) A[k] = m; }
  for (const e of q.v) { if (!Array.isArray(e) || !KINDS.includes(e[0]) || !eligible(e[0],'land',nation) || !n(e[1]) || !e[1] || e[1] > HERO || !n(e[2])) return null; V.push({ k: e[0], r: e[1], id: e[2] }); } return units(A, V) && worth(A, V) <= budget ? forces(A, V, nation) : null;
}

/** Fill complementary roles before buying optional weapons. Guards against a
 * budget of 10, 15, 20 etc. when matching a manually assembled opponent. */
export function autoTake(rand, budget, base = {}, strikes = true, domain = 'land', nation = '') {
  const keys = KINDS.filter(k => eligible(k,domain,nation));
  const start = Object.fromEntries(keys.filter(k => base[k] > 0).map(k => [k,base[k]]));
  // A large air force is the standard one several times over: its mix, and so
  // its strength, stays that of 100 points. Each brings its own early warning
  // aircraft, so that no nation turns the price of a second one into an extra fighter.
  // The budget is often what the player really spent, such as 99 or 197: it goes to the nearest size.
  if (domain === 'air' && budget >= STANDARD*1.5 && !Object.keys(start).length) {
    const sum = {}, count = Math.round(budget/STANDARD);
    for (let n = 0; n < count; n++)
      for (const [k,v] of Object.entries(autoTake(rand,Math.floor(budget/count),{},false,domain,nation))) sum[k] = (sum[k] || 0) + v;
    return sum;
  }
  // Half a force is one early warning aircraft, one interceptor and one escort,
  // and a second escort if the points allow. Only rosters that nearly use up the
  // points are drawn from.
  if (domain === 'air' && budget < STANDARD*.55 && !Object.keys(start).length) {
    const by = role => keys.filter(k => EQUIPMENT[k].role === role), sets = [];
    for (const w of by('awacs')) for (const a of by('intercept')) for (const b of by('escort')) for (const c of ['', ...by('escort')]) {
      const A = {[w]:1, [a]:1, [b]:1};
      if (c) A[c] = (A[c] || 0) + 1;
      // Russia and Britain cannot get past 44 points, so nobody else uses every one.
      if (worth(A) <= budget - 3) sets.push(A);
    }
    const top = Math.max(...sets.map(A => worth(A))), near = sets.filter(A => worth(A) >= top - 2);
    if (near.length) return near[Math.floor(rand()*near.length)];
  }
  if (domain !== 'land') {
    // Prices follow fighting value, so sums are uneven. One of each needed role
    // comes first, then whatever fills the points: at every spend keep the most
    // varied roster, and take the dearest in the end.
    const air=domain==='air', available=budget-worth(start);
    const by=role=>keys.filter(k=>EQUIPMENT[k].role===role), has=role=>by(role).some(k=>start[k]);
    const line=by(air?'intercept':'line'), support=by(air?'escort':'screen'), special=by(air?'awacs':'carrier');
    // The rare one goes in first: a small budget may not hold all three.
    const jobs=[has(air?'awacs':'carrier')?[]:special,line,support].filter(L=>L.length);
    let states=new Map([[0,{bag:start,score:0}]]), full=states;
    const add=(from,to,choices)=>{
      for(const [used,{bag,score}] of from)for(const k of choices) {
        const cost=used+SHOP[k].cost;
        if(cost>available)continue;
        // A small task group cannot afford a big deck: it would sail without escorts.
        if(EQUIPMENT[k].role==='carrier' && SHOP[k].cost>budget*.3)continue;
        if(EQUIPMENT[k].role==='carrier' && by('carrier').reduce((t,c)=>t+(bag[c]||0),0)>=Math.max(1,Math.floor(budget/100)))continue;
        // Small ships escort the big ones: a fleet is not a swarm of corvettes.
        const count=role=>by(role).reduce((t,c)=>t+(bag[c]||0),0);
        if(!air && line.length && EQUIPMENT[k].role==='screen' && count('screen')>=2+count('line'))continue;
        const n=bag[k]||0, value=score-n*1.1+rand()*3;
        if(!to.has(cost) || to.get(cost).score<value) to.set(cost,{bag:{...bag,[k]:n+1},score:value});
      }
    };
    let whole=true;
    for(const choices of jobs) {
      const next=new Map();add(states,next,choices);
      if(!next.size){whole=false;continue;}
      states=next;
    }
    if(whole || Object.keys([...states.values()][0].bag).length) {
      full=new Map(states);
      // One carrier for every hundred points, and never a second controller.
      const more=[...line,...support,...(air||budget<100?[]:special)];
      for(let wave=states;wave.size;) {
        const next=new Map();add(wave,next,more);
        wave=new Map();
        for(const [cost,q] of next)if(!full.has(cost) || full.get(cost).score<q.score-.9){full.set(cost,q);wave.set(cost,q);}
      }
    }
    // A point left over is no loss, and it lets more kinds of roster appear.
    const top=Math.max(...full.keys()), near=[...full.keys()].filter(v=>v>=top-1);
    const result={...full.get(near[Math.floor(rand()*near.length)]).bag};
    if (!Object.keys(result).length) {
      const legal=keys.filter(k=>EQUIPMENT[k].role!== 'awacs' && SHOP[k].cost<=available);
      if(legal.length)result[legal[Math.floor(rand()*legal.length)]]=1;
    }
    return result;
  }

  const pick = list => list[Math.floor(rand()*list.length)];
  let best = start, left = Infinity;
  const job=role=>keys.filter(k=>roleOf(k)===role);
  const armour = keys.filter(k => ['segol','heavy'].includes(EQUIPMENT[k]?.base || k));
  const arty = keys.filter(k => ['lob','rocket','salvo'].includes(TYPES[k]?.gun.kind));
  const airDefence = keys.filter(k => TYPES[k]?.up);
  const support = keys.filter(k => TYPES[k]?.air || (EQUIPMENT[k]?.base || k) === 'centauro');
  for (let trial = 0; trial < 25 && left; trial++) {
    const A = { ...start };
    let points = budget - worth(A);
    const usable = k => points >= SHOP[k].cost && (A[k] || 0) < limit(k,budget);
    const add = list => {
      const L = list.filter(usable);
      if (!L.length) return false;
      const fresh = L.filter(k => !A[k]);
      const k = pick(fresh.length ? fresh : L);
      A[k] = (A[k] || 0) + 1; points -= SHOP[k].cost;
      return true;
    };
    const groups = Math.max(1, Math.round(budget/50));
    for (let i = 0; i < groups; i++) {
      if (!job('squad').some(k=>base[k]) || i) add(job('squad'));
      add(armour);
      // One long-range battery covers a hundred points; the next group brings a shoulder launcher.
      const near=airDefence.filter(k=>TYPES[k].up<=12 || !(A[k]>=Math.max(1,Math.round(budget/100))));
      if (!(points >= 25 && add(near))) add(job('sam'));
      if (!add(arty)) add(job('mortar'));
      if (points - 50*(groups-i-1) >= 8) add(support);
    }
    if (strikes && units(A) && points >= 2 && rand() < .72) add(PERKS);
    while (points >= 2 && add(keys)) { /* spend the remainder */ }
    if (points < left) { left = points; best = A; }
  }
  return best;
}

/** Substituting veterans after picking roles avoids replacing a screen with a second carrier. */
export function autoArmy(rand, budget, all = [], domain = 'land', nation = '') {
  const A = autoTake(rand,budget,{},true,domain,nation), V = [];
  for (const v of [...all].sort((a,b) => rank(b)-rank(a) || a.id-b.id)) {
    if (!A[v.k] || (v.nation || '') !== nation || worth({},V)+SHOP[v.k].cost > budget*.55) continue;
    V.push(v);
    if (!--A[v.k]) delete A[v.k];
  }
  return [A,V];
}

/** after a fight: `all` are the veterans at home, L is the report of the battle. Survivors who have destroyed something get a rank and stay; the fallen are gone, new units without a rank come for them.
    Returns [the veterans now, what happened: { k, r, up, n, fell }] */
export const MOST = 24; export function homecoming(all, L, next) {
  const H = [], out = []; let V = all.map(v => ({ ...v })); for (const p of L) {
    const old = p.id != null ? V.find(v => v.id === p.id) : null; if (!p.alive) { if (old) { out.push({ k: p.k, r: rank(old), up: 0, n: old.n + p.n, fell: true, name: old.name }); V = V.filter(v => v !== old); } continue; }
    const v = old || { id: 0, k: p.k, n: 0 }, r0 = old ? rank(v) : 0; v.n += p.n; v.f = (v.f || 0) + 1; const r = rank(v); if (!r) continue; if (!old) { v.id = next(); V.push(v); } H.push(v); out.push({ id: v.id, k: v.k, r, up: r - r0, n: v.n, fell: false });
  }
  V.sort((a, b) => b.n - a.n); let left = MOST - V.filter(v => v.name).length; return [V.filter(v => v.name || left-- > 0), out.sort((a, b) => a.fell - b.fell || b.up - a.up || b.r - a.r)];
}

// ---- builds ----
/** two armies are the same build when they have the same units and strikes; who of them is a veteran does not matter */
export const sign = q => (q.nation ? q.nation+'/' : '') + ALL.map(k => [k, (q.a[k] || 0) + q.v.filter(v => v[0] === k).length]).filter(e => e[1]).map(e => e.join('')).join(' ');
/** a fight against a new enemy is over: a win makes the build's streak longer, a defeat ends it, a draw leaves it. Returns [all builds, this one]: those with a streak or a name are kept */
export function tally(all, q, end) {
  const key = sign(q), L = all.map(s => ({ ...s })), s = L.find(s => s.key === key) || { key, nation:q.nation || '', b: q.b, a: { ...q.a }, v: q.v.map(v => [...v]), now: 0, best: 0, won: 0 }; if (end > 0) { s.now++; s.won++; s.best = Math.max(s.best, s.now); s.a = { ...q.a }; s.v = q.v.map(v => [...v]); } else if (end < 0) s.now = 0;
  let left = 12; return [[s, ...L.filter(o => o !== s)].filter(o => o.name || o.now && left-- > 0), s];
}
