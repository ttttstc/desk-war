// Screen gestures only choose recipients. Local and network battles share the same orders.
import { short, together } from './battle.js';
import { called, place } from './muster.js';
import { glyph } from './glyphs.js';

const $ = id => document.getElementById(id);
const members = u => u.man ? u.q.men : [u];
const alive = G => G.battle.units.filter(u => u.team === G.me && u.alive);
const setGroup = (G, u, on) => {
  for (const m of members(u)) if (m.alive) on ? G.sel.add(m.id) : G.sel.delete(m.id);
};
const typing = e => e.target.matches?.('input,select,textarea') || document.querySelector('dialog[open]');

/** what the place itself does for whoever stands there; for maps with varying terrain */
export function ground(F, x, z) {
  if (!F?.terrain) return null;
  const kind = F.kind(x, z), high = F.solid(x, z) > .85;
  if (kind === 3) return ['浅滩', '通行缓慢'];
  if (kind === 2) return high ? ['高地草丛', '射程更远，不易被发现'] : ['草丛', '不开火时隐蔽'];
  if (high) return ['高地', '射程和伤害提高'];
  return kind === 1 ? ['道路', '行进更快'] : null;
}

export function tacticalControls({ getGame, active, cancelPower, message, look, base }) {
  const panel = $('command'), bar = $('selection'), count = $('selectedCount'), box = $('lasso'), land = $('land');
  const multi = $('multi'), orbit = $('orbit'), all = $('all'), chips = $('squads'), slots = [...document.querySelectorAll('#groups button')];
  let action = '', additive = false, boxing = false, last = null, size = -1, shown = '', turn = 0;
  const groups = new Map(), cards = new Map();

  function arm(k) {
    action = k;
    for (const b of bar.querySelectorAll('[data-order]')) b.setAttribute('aria-pressed', k === b.dataset.order);
    document.body.dataset.order = k;
  }
  function toggleAdd(on) { additive = on; multi.setAttribute('aria-pressed', on); }
  // A swipe moves the view on every map. The box tool lends the drag to the
  // selection until the next order; Shift does the same for one drag.
  let onBoard=false;
  function toggleBox(on) {
    boxing=on;
    orbit.setAttribute('aria-pressed',on);
    document.body.toggleAttribute('data-boxing',on);
  }
  const chosen = () => { const G = getGame(); return alive(G).filter(u => G.sel.has(u.id)); };
  const pick = (units, add) => {
    const G = getGame();
    if (!add) G.sel.clear();
    for (const u of units) if (u.alive) G.sel.add(u.id);
    last = null; arm(''); sync();
  };

  // ---- the army as a row of cards: one for each kind, with its number and its health ----
  function army() {
    const G = getGame(), kinds = new Map();
    for (const { k, L } of G.battle.roster(G.me)) {
      const q = kinds.get(k) || { units:[], n:0, hp:0, max:0 };
      q.units.push(...L); q.n += L.some(u => u.alive);
      for (const u of L) { q.hp += Math.max(0, u.alive ? u.hp : 0); q.max += u.max; }
      kinds.set(k, q);
    }
    return kinds;
  }
  function squads() {
    const G = getGame();
    if (!G.battle?.roster) return;
    const kinds = army(), key = [...kinds.keys()].join();
    if (key !== shown) {
      shown = key; cards.clear();
      chips.replaceChildren(...[...kinds].map(([k]) => {
        const b = document.createElement('button'), i = document.createElement('i'), n = document.createElement('b'), hp = document.createElement('u');
        i.style.cssText = place(k, base);
        b.title = called(k) + '：点击选中，双击查看';
        b.append(i, n, hp);
        b.dataset.kind = k;
        let before = 0;
        b.onclick = e => {
          cancelPower();
          const units = army().get(k)?.units.filter(u => u.alive) || [], now = performance.now();
          if (!units.length) return;
          if (now - before < 340) look(units);
          before = now;
          const G = getGame(), add = additive || e.shiftKey;
          if (add && units.every(u => G.sel.has(u.id))) { for (const u of units) G.sel.delete(u.id); sync(); }
          else pick(units, add);
        };
        cards.set(k, { b, n, hp });
        return b;
      }));
    }
    for (const [k, q] of kinds) {
      const c = cards.get(k), on = q.n > 0 && q.units.some(u => u.alive && G.sel.has(u.id));
      if (c.n.textContent !== String(q.n)) c.n.textContent = q.n;
      c.hp.style.setProperty('--hp', (q.hp / (q.max || 1)).toFixed(2));
      c.b.disabled = !q.n; c.b.setAttribute('aria-pressed', on);
      c.b.setAttribute('aria-label', called(k) + '，剩余 ' + q.n);
    }
    slots.forEach((b, i) => {
      const n = [...groups.get(i + 1) || []].filter(id => G.battle.units.some(u => u.id === id && u.alive)).length;
      b.classList.toggle('set', n > 0);
    });
  }
  function sync() {
    const n = getGame().sel.size;
    if (!(turn++ % 10) || n !== size) squads();
    if (size === n) return;
    size = n;
    bar.hidden = !n;
    panel.classList.toggle('open', n > 0);
    count.textContent = n;
    if (!n) { arm(''); land.hidden = true; }
  }
  function clear() {
    getGame().sel.clear();
    getGame().inspected=null;
    last = null;
    arm(''); toggleAdd(false); sync();
  }
  function reset(virtual) {
    cancelRoute();groups.clear(); shown = ''; size = -1; turn = 0;
    onBoard=virtual;
    orbit.textContent='框选';glyph(orbit,'marquee');
    glyph(all,'all');glyph(multi,'add');glyph($('takeControl'),'drive');
    orbit.title='拖动拉框选择部队（B）。按住 Shift 拖动也可框选';
    clear(); toggleBox(false); orbit.hidden = !virtual;
    box.classList.remove('on');
  }

  // ---- control groups ----
  function store(n) {
    const G = getGame();
    if (!G.sel.size) return;
    groups.set(n, new Set(G.sel)); squads();
  }
  let latest = [0, 0];
  function recall(n) {
    const units = alive(getGame()).filter(u => groups.get(n)?.has(u.id)), now = performance.now();
    if (!units.length) { getGame().sel.size ? store(n) : message('先选中部队，再点编号编队'); return; }
    if (latest[0] === n && now - latest[1] < 380) look(units);
    latest = [n, now];
    cancelPower(); pick(units, false);
  }
  slots.forEach((b, i) => {
    let held = 0;
    b.onpointerdown = () => { held = setTimeout(() => { held = -1; store(i + 1); }, 480); };
    b.onpointerup = b.onpointerleave = () => { if (held > 0) { clearTimeout(held); held = 0; } };
    b.onclick = e => {
      if (held === -1) { held = 0; return; }
      e.ctrlKey || e.metaKey ? store(i + 1) : recall(i + 1);
    };
  });

  $('clearSelection').onclick = () => { cancelPower(); clear(); };
  all.onclick = () => {
    cancelPower();
    const G = getGame(), list = alive(G);
    if (G.sel.size === list.length) return clear();
    toggleAdd(false); pick(list, false);
  };
  multi.onclick = () => { cancelPower(); arm(''); toggleAdd(!additive); toggleBox(false); };
  orbit.onclick = () => { cancelPower(); arm(''); toggleBox(!boxing); toggleAdd(false); };
  // After a fast canvas swipe mobile Chromium can deliver touchend
  // without a click. Consume a tap released over the same camera button.
  $('viewTools').addEventListener('touchend', e => {
    if (!onBoard || !e.cancelable || e.touches.length || e.changedTouches.length!==1) return;
    const b=e.target.closest('button'), p=e.changedTouches[0];
    if (!b || !b.contains(document.elementFromPoint(p.clientX,p.clientY))) return;
    e.preventDefault();
    b.click();
  }, {passive:false});
  const ids = units => together(units.map(u => u.id));
  /** orders that need no place on the table are given at once, the others wait for a tap */
  function order(k) {
    cancelPower(); toggleAdd(false); toggleBox(false);
    if (!getGame().sel.size) return;
    if (k !== 'hold' && k !== 'free' && k!=='retreat') return arm(k === action ? '' : k);
    if (!getGame().command([k==='retreat'?'retreat':k === 'hold' ? 'h' : 'f', ids(chosen())])) return;
    arm('');
  }
  for (const b of bar.querySelectorAll('[data-order]')) b.onclick = () => order(b.dataset.order);
  const KEYS = { m:'move', g:'advance', f:'focus', h:'hold', t:'retreat', r:'free' };
  addEventListener('keydown', e => {
    if (!active() || typing(e)) return;
    const k = e.key.toLowerCase(), digit = /^Digit([1-9])$/.exec(e.code)?.[1];
    if (e.key === 'Escape') { cancelPower(); action ? arm('') : clear(); toggleBox(false); }
    else if (k === 'b' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) { if (!orbit.hidden) orbit.click(); }
    else if (digit) { e.preventDefault(); e.ctrlKey || e.metaKey ? store(+digit) : recall(+digit); }
    else if (k === 'a' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); all.click(); }
    else if (KEYS[k] && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) order(KEYS[k]);
  });

  function restore(p) {
    if (!p?.before) return;
    const G = getGame();
    G.sel.clear();
    for (const u of alive(G)) if (p.before.has(u.id)) G.sel.add(u.id);
    sync();
  }
  function drag(p, W, H) {
    const G = getGame(), left = Math.min(p.x, p.x0), top = Math.min(p.y, p.y0);
    const w = Math.abs(p.x - p.x0), h = Math.abs(p.y - p.y0);
    if (!p.before) { p.before = new Set(G.sel); last = null; arm(''); }
    Object.assign(box.style, { left:left+'px', top:top+'px', width:w+'px', height:h+'px' });
    box.classList.add('on');
    G.sel.clear();
    for (const u of alive(G)) {
      if ((p.shift || additive) && p.before.has(u.id)) G.sel.add(u.id);
      const s = G.screen(u, W, H);
      if (s && s[0] >= left-3 && s[0] <= left+w+3 && s[1] >= top-3 && s[1] <= top+h+3) setGroup(G,u,true);
    }
    sync();
  }
  /** the mouse over the board with troops in hand: what the ground there is good for */
  function hover(x, y) {
    const G = getGame(), hit = G.sel.size && G.pickTable(x / innerWidth, y / innerHeight), what = hit && ground(G.field, ...hit);
    land.hidden = !what;
    if (!what) return;
    land.firstChild.textContent = what[0]; land.lastChild.textContent = what[1];
    land.style.transform = `translate(${Math.min(x + 18, innerWidth - 190)}px,${Math.min(y + 20, innerHeight - 60)}px)`;
  }
  function tap(x, y, { pointerType, shiftKey = false, button = 0 } = {}) {
    const G = getGame(), B = G.battle;
    if (!B || !active()) return;
    const W = innerWidth, H = innerHeight, exact = pointerType === 'mouse', going = action === 'move' || action === 'advance';
    const enemy = going ? null : G.pickUnit(x,y,W,H,action === 'focus' ? 35 : exact ? 7 : 15,1-G.me);
    G.inspected=null;
    const distance = G.beside;
    const own = button === 2 || action ? null : G.pickUnit(x,y,W,H,exact ? 7 : 15,G.me);
    if (own && (!enemy || G.beside <= distance || additive || shiftKey)) {
      const now = performance.now(), add = additive || shiftKey;
      if (!add && last?.unit === own && now - last.time < 340) {
        G.sel.clear();
        for (const u of alive(G)) if (u.type === own.type) setGroup(G,u,true);
        last = null;
      } else {
        const remove = G.sel.has(own.id) && (add || G.sel.size === members(own).filter(m => m.alive).length);
        if (!add) G.sel.clear();
        setGroup(G,own,!remove);
        last = { unit:own, time:now };
      }
      sync(); return;
    }
    last = null;
    const selected = chosen();
    if (enemy && !enemy.faint && !enemy.hid) {
      const label=enemy.man ? '步兵' : enemy.type==='fpv' ? '穿越机' : called(enemy.type);
      G.inspected={unit:enemy,label:label||'敌方装备'};
    }
    if (!selected.length) return;
    if (enemy) {
      const can = selected.filter(u => B.able(u,enemy));
      if (!can.length) { message('所选部队无法攻击这个目标'); return; }
      if (G.command(['a',enemy.id,ids(can)])) {
        G.ping(enemy.x,enemy.z,1);
        arm(''); toggleAdd(false);
      }
      return;
    }
    if (action === 'focus') { message('请点选敌方单位'); return; }
    if (additive && button !== 2 && !action) { message('多选中，点「移动」指定目的地'); return; }
    const hit = G.pickTable(x/W,y/H);
    if (!hit || G.field.idx(...hit) < 0) { message('请点选战场内的位置'); return; }
    const walkers = selected.filter(u => !u.air);
    const radius = walkers.reduce((r,u) => Math.max(r,u.r || .15),.15);
    const dest = walkers.length && !G.field.open(...hit,radius) ? G.field.nearestOpen(...hit,radius,1.6) : hit;
    if (!dest) { message('这里无法通行，请选择附近空地'); return; }
    const advance = action === 'advance';
    if (G.command([advance ? 'g' : 'm',short(dest[0]),short(dest[1]),ids(selected)])) {
      G.ping(...dest,advance ? 1 : 0); arm(''); toggleAdd(false);
    }
  }
  /** does this drag begin on own troops: then it draws their route. Others than the chosen ones are chosen first */
  function grabs(p,W,H){
    const G=getGame();
    if(action || boxing || additive)return false;
    const u=G.pickUnit(p.x0,p.y0,W,H,p.touch?16:9,G.me);
    if(!u)return false;
    if(!G.sel.has(u.id)){G.sel.clear();setGroup(G,u,true);last=null;sync();}
    return true;
  }
  // Keep the corners of a stroke, with at most five destinations on the wire.
  function trace(p,W,H){
    const G=getGame(),stroke=G.stroke??=[];
    if(!stroke.length)stroke.push([p.x0,p.y0]);
    const last=stroke.at(-1);
    if(Math.hypot(p.x-last[0],p.y-last[1])>6)stroke.push([p.x,p.y]);
  }
  function cancelRoute(){getGame().stroke=null;}
  function finishRoute(p,send){
    const G=getGame(),stroke=G.stroke||[];cancelRoute();
    if(!send || !active() || !chosen().length)return;
    while(stroke.length>2){
      let min=Infinity,k=1;
      for(let i=1;i<stroke.length-1;i++){
        const [a,b]=stroke[i-1],[x,y]=stroke[i],[c,d]=stroke[i+1];
        const t=Math.max(0,Math.min(1,((x-a)*(c-a)+(y-b)*(d-b))/((c-a)**2+(d-b)**2||1)));
        const error=Math.hypot(x-a-t*(c-a),y-b-t*(d-b));
        if(error<min){min=error;k=i;}
      }
      if(min>13 && stroke.length<=6)break;
      stroke.splice(k,1);
    }
    const target=G.pickUnit(p.x,p.y,innerWidth,innerHeight,10,1-G.me);
    const path=[];
    for(const [x,y] of stroke.slice(1)){
      const hit=G.pickTable(x/innerWidth,y/innerHeight);
      if(hit && G.field.idx(...hit)>=0)path.push([short(hit[0]),short(hit[1])]);
    }
    if(!path.length || !G.command(['route',path,target&&!target.faint&&!target.hid?target.id:0,ids(chosen())])){
      message('请在战场内绘制路线');return;
    }
    G.ping(...path.at(-1),0);
  }
  return {trace,finishRoute,cancelRoute,grabs, tap, drag, hover, restore, sync, reset, disarm:() => arm(''), /** a drag selects instead of moving the view: always with a real camera, whose view is in the hand */
    get boxing(){return !onBoard || boxing || additive;}, get armed(){return !!action;} };
}
