// Screen gestures only choose recipients. Local and network battles share the same orders.
import { short, together } from './battle.js';

const $ = id => document.getElementById(id);
const members = u => u.man ? u.q.men : [u];
const alive = G => G.battle.units.filter(u => u.team === G.me && u.alive);
const setGroup = (G, u, on) => {
  for (const m of members(u)) if (m.alive) on ? G.sel.add(m.id) : G.sel.delete(m.id);
};

export function tacticalControls({ getGame, active, cancelPower, message }) {
  const bar = $('selection'), count = $('selectedCount'), box = $('lasso');
  const multi = $('multi'), orbit = $('orbit'), all = $('all');
  let action = '', additive = false, camera = false, last = null, size = -1;
  function arm(k) {
    action = k;
    for (const b of bar.querySelectorAll('[data-order]')) b.setAttribute('aria-pressed', k === b.dataset.order);
  }
  function toggleAdd(on) {
    additive = on;
    multi.setAttribute('aria-pressed', on);
  }
  function toggleCamera(on) {
    camera = on;
    orbit.setAttribute('aria-pressed', on);
  }
  function sync() {
    const n = getGame().sel.size;
    if (size === n) return;
    size = n;
    bar.hidden = !n;
    count.textContent = '已选 ' + n;
    if (!n) arm('');
  }
  function clear() {
    getGame().sel.clear();
    last = null;
    arm(''); toggleAdd(false); sync();
  }
  function reset(virtual) {
    clear(); toggleCamera(false); orbit.hidden = !virtual;
    box.classList.remove('on');
  }
  $('clearSelection').onclick = () => { cancelPower(); clear(); };
  all.onclick = () => {
    cancelPower();
    const G = getGame(), list = alive(G);
    if (G.sel.size === list.length) return clear();
    for (const u of list) G.sel.add(u.id);
    arm(''); toggleAdd(false); sync();
  };
  multi.onclick = () => { cancelPower(); arm(''); toggleAdd(!additive); toggleCamera(false); };
  orbit.onclick = () => { cancelPower(); arm(''); toggleCamera(!camera); toggleAdd(false); };
  for (const b of bar.querySelectorAll('[data-order]')) b.onclick = () => {
    cancelPower(); toggleAdd(false); toggleCamera(false);
    arm(b.dataset.order === action ? '' : b.dataset.order);
  };
  addEventListener('keydown', e => {
    if (!active() || e.target.matches('input,select,textarea') || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') { cancelPower(); clear(); toggleCamera(false); }
    if (e.key.toLowerCase() === 'a' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); all.click(); }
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
  function tap(x, y, { pointerType, shiftKey = false, button = 0 } = {}) {
    const G = getGame(), B = G.battle;
    if (!B || !active()) return;
    const W = innerWidth, H = innerHeight, exact = pointerType === 'mouse';
    const enemy = action === 'move' ? null : G.pickUnit(x,y,W,H,action === 'focus' ? 35 : exact ? 7 : 15,1-G.me);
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
    const selected = alive(G).filter(u => G.sel.has(u.id));
    if (!selected.length) { if (enemy) message('先点选或拖框选择我方部队'); return; }
    const ids = units => together(units.map(u => u.id));
    if (enemy) {
      const can = selected.filter(u => B.able(u,enemy));
      if (!can.length) { message('所选部队无法攻击这个目标'); return; }
      if (G.command(['a',enemy.id,ids(can)])) {
        G.ping(enemy.x,enemy.z,1);
        message(can.length + ' 个单位集火' + (can.length < selected.length ? '，其余单位无法攻击' : ''));
        arm(''); toggleAdd(false);
      }
      return;
    }
    if (action === 'focus') { message('请点选敌方单位'); return; }
    if (additive && button !== 2 && !action) { message('多选中，点「移动」指定目的地'); return; }
    const hit = G.pickTable(x/W,y/H);
    if (!hit || G.field.idx(...hit) < 0) { message('请点选战场内的位置'); return; }
    const ground = selected.filter(u => !u.air);
    const radius = ground.reduce((r,u) => Math.max(r,u.r || .15),.15);
    const dest = ground.length && !G.field.open(...hit,radius) ? G.field.nearestOpen(...hit,radius,1.6) : hit;
    if (!dest) { message('这里无法通行，请选择附近空地'); return; }
    if (G.command(['m',short(dest[0]),short(dest[1]),ids(selected)])) {
      G.ping(...dest,0); arm(''); toggleAdd(false);
      message(dest === hit ? '移动到标记位置' : '已调整到附近可通行位置');
    }
  }
  return { tap, drag, restore, sync, reset, disarm:() => arm(''), get camera(){return camera;} };
}
