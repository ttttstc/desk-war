// The army a player buys for points: what is on offer, how many of each, the strikes, the veterans, and the army the computer picks by itself ("Auto take").
// An army is { type: how many }. `squad` is five soldiers, `operator` is a soldier with one drone, `mortar` a soldier with a mortar, `sam` one with an anti-aircraft missile; strikes are bought like units.
// A veteran is a unit that came home from a fight: { id, k: type, xp: what the enemies it has destroyed were worth, n: how many, f: how many fights, name }; in an army he may stand with a lower rank r than he has by now.
// A build is what was bought for a fight: { b: points, a: army, v: [[type, rank, id]] }. The one that keeps winning has a streak, and from two wins on it may have a name.
import { EQUIPMENT } from './arsenal.js';
import { TYPES, PERKS } from './battle.js';

export const BUDGETS = [50, 100, 150];
// price; `max`: as many of one kind for every 50 points as the COMPUTER takes, so that its armies stay mixed (the player is limited by the points alone); what it is for: a = holds the ground, s = strikes, f = fast or cheap, u = in the air, g = shoots at aircraft
export const SHOP = {
  squad: { cost: 5, max: 6, as: 'a' }, operator: { cost: 2, max: 2, as: 'f' }, mortar: { cost: 3, max: 3, as: 'f' }, sam: { cost: 3, max: 2, as: 'g' }, sniper: { cost: 2, max: 2, as: 'f' }, biker: { cost: 3, max: 3, as: 'f' }, pickup: { cost: 6, max: 3, as: 'g' },
  centauro: { cost: 10, max: 3, as: 'a' }, flak: { cost: 9, max: 2, as: 'g' }, segol: { cost: 12, max: 3, as: 'a' }, laser: { cost: 13, max: 2, as: 'a' },
  plasma: { cost: 7, max: 2, as: 's' }, heavy: { cost: 14, max: 2, as: 'a' }, mech: { cost: 24, max: 2, as: 'a' }, rocket: { cost: 7, max: 2, as: 's' },
  mlrs: { cost: 11, max: 1, as: 's' }, sau: { cost: 13, max: 2, as: 's' }, tos: { cost: 11, max: 1, as: 's' }, rail: { cost: 15, max: 1, as: 's' }, jammer: { cost: 4, max: 1, as: 'j' }, hornet: { cost: 8, max: 2, as: 'u' }, manta: { cost: 8, max: 2, as: 'u' }, heli: { cost: 14, max: 2, as: 'u' }, warthog: { cost: 18, max: 1, as: 'u' },
  strike: { cost: 4, max: 2, as: 'p' }, orbital: { cost: 4, max: 2, as: 'p' }, barrage: { cost: 4, max: 2, as: 'p' }, shield: { cost: 4, max: 2, as: 'p' },
};
for (const [id, { base, cost }] of Object.entries(EQUIPMENT)) SHOP[id] = { ...SHOP[base], cost, as: TYPES[id].aa ? 'g' : SHOP[base].as };
export const ALL = Object.keys(SHOP), KINDS = ALL.filter(k => !PERKS.includes(k));
for (const k of KINDS) if (TYPES[k]) TYPES[k].cost = SHOP[k].cost;   // the tactics weigh a target by the same number

// ---- veterans ----
/** enemies destroyed for ranks one to five; the sixth is the hero. A veteran costs what a new unit costs; what a rank gives is `bonus` in battle.js */
export const STEPS = [1, 2, 4, 6, 8, 10], HERO = STEPS.length;
export const rank = v => { let r = 0; while (r < HERO && v.n >= STEPS[r]) r++; return r; };
/** more than three destroyed: he may have a name of his own */
export const FAME = 3, famed = v => v.n > FAME;

// V: the veterans taken along
export const worth = (A, V = []) => ALL.reduce((s, k) => s + (A[k] || 0) * SHOP[k].cost, 0) + V.reduce((s, v) => s + SHOP[v.k].cost, 0), limit = (k, budget) => Math.max(1, Math.round(SHOP[k].max * budget / 50));
export const many = (A, k, V = []) => (A[k] || 0) + V.reduce((n, v) => n + (v.k === k), 0), units = (A, V = []) => KINDS.reduce((s, k) => s + (A[k] || 0), 0) + V.length;
export const fits = (A, k, budget, V = []) => worth(A, V) + SHOP[k].cost <= budget, mixes = (A, k, budget, V) => fits(A, k, budget, V) && many(A, k, V) < limit(k, budget);
/** the same army as the battle wants it */
export const forces = (A, V = []) => ({ army: KINDS.filter(k => TYPES[k] && k !== 'squad').flatMap(k => Array(many(A, k, V)).fill(k)), men: many(A, 'squad', V) * 5, pilots: many(A, 'operator', V), mortars: many(A, 'mortar', V), sams: many(A, 'sam', V), snipers: many(A, 'sniper', V), perks: Object.fromEntries(PERKS.map(k => [k, A[k] || 0])), vets: V.map(v => ({ id: v.id, k: v.k, r: rank(v) })) });

/** an army that came from another phone, { a: army, v: [[type, rank, id]] }: known kinds, whole numbers, no dearer than the points allow. Not so: null */
export function checked(q, budget) {
  const A = {}, V = [], n = v => Number.isInteger(v) && v >= 0 && v < 1e6; if (!q?.a || !Array.isArray(q.v) || q.v.length > 60) return null; for (const k of ALL) { const m = q.a[k]; if (m == null) continue; if (!n(m)) return null; if (m) A[k] = m; }
  for (const e of q.v) { if (!Array.isArray(e) || !KINDS.includes(e[0]) || !n(e[1]) || !e[1] || e[1] > HERO || !n(e[2])) return null; V.push({ k: e[0], r: e[1], id: e[2] }); } return units(A, V) && worth(A, V) <= budget ? forces(A, V) : null;
}

/** a mixed army for all the points: something that holds the ground, a squad or two, something against aircraft, a strike, the rest at random */
export function autoTake(rand, budget, base = {}, strikes = true) {
  let best = null, left = 1e9; const any = L => L[rand() * L.length | 0], of = (A, w) => ALL.filter(k => w.includes(SHOP[k].as) && mixes(A, k, budget));
  for (let n = 0; n < 40 && left; n++) {
    const A = { ...base }, add = L => { if (L.length) { const k = any(L); A[k] = (A[k] || 0) + 1; } }; const parts = budget / 50;
    for (let i = 0; i < parts; i++) { if (!base.squad || i) add(['squad'].filter(k => mixes(A, k, budget))); add(of(A, 'a').filter(k => k !== 'squad')); if (strikes && rand() < .75) add(of(A, 'p')); if (rand() < .7) add(of(A, 'g')); if (rand() < .6) add(of(A, 'u')); }
    for (let i = 0; i < 60; i++) { const L = KINDS.filter(k => mixes(A, k, budget)); if (!L.length) break; const kinds = KINDS.filter(k => A[k]).length, fresh = L.filter(k => !A[k]); add(kinds < 4 + parts && fresh.length && rand() < .7 ? fresh : L); }
    const r = budget - worth(A); if (r < left) { left = r; best = A; }
  }
  return best;
}
/** the same with veterans: the best of them for about half of the points, the rest new. Returns [army, veterans] */
export function autoArmy(rand, budget, all = []) {
  const V = []; for (const v of [...all].sort((a, b) => rank(b) - rank(a) || rand() - .5)) if (worth({}, V) + SHOP[v.k].cost <= budget * .55 && mixes({}, v.k, budget, V)) V.push(v);
  const base = {}; for (const v of V) base[v.k] = (base[v.k] || 0) + 1; const A = autoTake(rand, budget, base); for (const v of V) if (!--A[v.k]) delete A[v.k]; return [A, V];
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
export const sign = q => ALL.map(k => [k, (q.a[k] || 0) + q.v.filter(v => v[0] === k).length]).filter(e => e[1]).map(e => e.join('')).join(' ');
/** a fight against a new enemy is over: a win makes the build's streak longer, a defeat ends it, a draw leaves it. Returns [all builds, this one]: those with a streak or a name are kept */
export function tally(all, q, end) {
  const key = sign(q), L = all.map(s => ({ ...s })), s = L.find(s => s.key === key) || { key, b: q.b, a: { ...q.a }, v: q.v.map(v => [...v]), now: 0, best: 0, won: 0 }; if (end > 0) { s.now++; s.won++; s.best = Math.max(s.best, s.now); s.a = { ...q.a }; s.v = q.v.map(v => [...v]); } else if (end < 0) s.now = 0;
  let left = 12; return [[s, ...L.filter(o => o !== s)].filter(o => o.name || o.now && left-- > 0), s];
}
