// Local view and controls. No battle decisions are made from a render timer.
import { Vector3, Matrix4 } from 'three';
import { controllable, take, release } from './control.js';
import { called } from './muster.js';
import { EQUIPMENT, NATIONS } from './arsenal.js';

const $=s=>document.querySelector(s);
const cap=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const name=u=>u.man ? u.pilot?'无人机手':u.sam?'防空兵':u.mort?'迫击炮手':u.snipe?'狙击手':u.tube?'反坦克手':'步枪兵'
  : EQUIPMENT[u.type]?.short || called(u.type);
const guns={shell:'主炮',round:'机炮',rocket:'齐射',salvo:'燃烧弹',lob:'曲射',plasma:'等离子炮',
  missile:'导弹',rail:'电磁炮',pods:'火箭弹',beam:'激光',ram:'引爆',none:'强干扰',wing:'放飞舰载机'};
const put=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
function loadout(u) {
  if (u.man) return ['步枪',u.pilot?'放飞无人机':u.sam?'防空导弹':u.mort?'迫击炮':u.snipe?'狙击':u.tube?'反坦克弹':'手榴弹'];
  const t=u.T;
  return [guns[t.gun.kind],t.alt ? t.fighter?'空空导弹':t.ship?'反舰导弹':t.alt.shared?'炮射导弹':'制导弹' : ''];
}

export function cockpit({game,view,ready,enabled,onEnter,onExit,touch}) {
  const shell=$('#cockpit'), sight=$('#sight'), stick=$('#stick'), entry=$('#takeControl');
  const primary=$('#trigger'), secondary=$('#ordnance'), flare=$('#counter');
  const hp=$('#pilotHP'), life=$('.hpTrack i'), motion=$('#pilotMotion'), status=$('#pilotStatus');
  const marker=$('#contact'), targetName=marker.firstElementChild;
  const ctx=$('#radar').getContext('2d'), keys=new Set(), presses=new Map();
  const world=new Matrix4(), eye=new Vector3(), aim=new Vector3(), v=new Vector3();
  let active=null, B=null, unit=null, weapons, joy=null, look=null, zoom=false, radarAt=0;
  let sx=0,sy=0, moveX=0,moveY=0, dragX=0, dragY=0, lastHP=1;
  const occupants=()=>game().battle.units.filter(u=>controllable(u,game().me));
  const pressed=k=>Number(keys.has(k));
  const taps=new Set();
  const held=k=>[...presses.values()].includes(k);
  function clear() {
    keys.clear(); presses.clear(); taps.clear(); joy=look=null; sx=sy=moveX=moveY=dragX=dragY=0;
    stick.firstElementChild.style.transform='';
    if (unit?.hand) Object.assign(unit.hand,{gas:0,turn:0,climb:0,steer:0,fire:false,alt:false,flare:false});
  }
  function leave(restore=true) {
    if (!active) return;
    clear();
    if(document.pointerLockElement===sight) document.exitPointerLock();
    active.firstPerson=null; release(B); active=unit=B=null;
    document.body.removeAttribute('data-driving');
    shell.hidden=true;
    if(restore) onExit();
  }
  function begin(next=false) {
    if (!enabled() || !ready())return;
    const G=game(), list=occupants(), i=list.indexOf(unit);
    const u=next?list[(i+1)%list.length] : list.find(q=>G.sel.has(q.id)) || list[0];
    if (!u) return;
    clear();
    if(!take(G.battle,u,G.me)) return;
    B=G.battle; unit=u; active=view(); zoom=false; radarAt=0; lastHP=u.hp;
    G.sel.clear(); G.sel.add(u.id); onEnter();
    active.firstPerson=perspective;
    world.identity();
    if (G.surface.toWorld) world.fromArray(G.surface.toWorld);
    weapons=loadout(u);
    const plane=u.T.plane;
    document.body.dataset.driving=plane?'air':u.T.ship?'sea':u.man?'foot':'land';
    shell.hidden=false;
    put($('#pilotName'),(u.nation?NATIONS[u.nation]+' · ':'')+name(u));
    put($('#pilotHelp'),touch ? (plane?'左侧转向和调速　右侧滑动控制俯仰':'左侧移动　右侧滑动瞄准') :
      (plane?'W/S 调速　A/D 转向　鼠标俯仰':'WASD 移动　鼠标瞄准')+'　左键开火'+(weapons[1]?'　右键副武器':'')+(u.T.flares?'　F 诱饵':'')+'　Shift 放大');
    shell.classList.remove('hurt','locked'); marker.hidden=true;
    secondary.hidden=!weapons[1]; flare.hidden=!u.T.flares;
    $('#nextUnit').hidden=list.length<2;
    sync();
  }
  function perspective(cam,aspect) {
    if(!active || !unit?.hand || !unit.alive || B.over) return false;
    const u=unit,h=u.hand,T=u.T,G=game();
    const a=T.plane?u.a:h.yaw, p=T.plane?u.g||0:h.pitch;
    const front=T.plane ? .28*T.size : T.carrier ? -.20*T.size : T.ship ? .094*T.size : 0;
    eye.set(u.x+front*Math.cos(u.a),B.eye(u)+(T.carrier ? .193 : T.ship ? .087 : u.air ? .074 : u.man ? 0 : .037),u.z+front*Math.sin(u.a));
    aim.set(Math.cos(a)*Math.cos(p),Math.sin(p),Math.sin(a)*Math.cos(p)).add(eye);
    cam.position.copy(eye).multiplyScalar(G.tank).applyMatrix4(world);
    cam.lookAt(aim.multiplyScalar(G.tank).applyMatrix4(world));
    if (u.air) cam.rotateZ(-(u.roll||0)*(T.plane?.74:.33));
    cam.near=Math.max(.00036,G.tank*.024); cam.aspect=aspect;
    cam.fov=zoom?(u.snipe?23:36):T.plane?70:T.ship?56:62;
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    return true;
  }
  function input() {
    if(!active) return;
    if(!enabled() || active!==view() || game().battle!==B || !unit?.alive || B.over || !unit.hand) {
      leave(); return;
    }
    if(!ready()) {clear();return;}
    const h=unit.hand, plane=unit.T.plane;
    const scale=(zoom?.81:1.45)/Math.max(280,innerHeight);
    if(plane) {
      h.steer=cap(moveX*scale*7,-1,1);
      h.pitch=cap(h.pitch-moveY*scale,-.54,.54);
      if(unit.inward) h.pitch=0;
    } else {
      h.yaw+=moveX*scale;
      h.pitch=cap(h.pitch-moveY*scale,-1.03,.91);
    }
    moveX=moveY=0;
    h.gas=cap(sy+pressed('KeyW')-pressed('KeyS'),-1,1);
    h.turn=cap(sx+pressed('KeyD')-pressed('KeyA')+pressed('ArrowRight')-pressed('ArrowLeft'),-1,1);
    h.climb=pressed('ArrowUp')-pressed('ArrowDown');
    h.fire=taps.has('fire')||held('fire')||keys.has('Space');
    h.alt=taps.has('alt')||held('alt')||keys.has('KeyQ');
    h.flare=taps.has('flare')||held('flare')||keys.has('KeyF');
    taps.clear();
    zoom=keys.has('ShiftLeft')||keys.has('ShiftRight')||held('zoom');
  }
  function radar(u,yaw) {
    if(B.t<radarAt) return;
    radarAt=B.t+.075;
    ctx.clearRect(0,0,180,180);ctx.save();ctx.translate(90,90);
    ctx.lineWidth=1.3;ctx.strokeStyle='#fbf1cb52';
    for (const r of [41,83]) {ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();}
    ctx.fillStyle='#fed66322';ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,83,-2.39,-.75);ctx.fill();
    const s=Math.sin(yaw),c=Math.cos(yaw),scale=u.air?3.65:u.T.ship?3.8:6;
    for(const t of B.units) {
      if(t===u || !t.alive || t.hid)continue;
      const x=t.x-u.x,z=t.z-u.z,k=Math.min(scale,79/(Math.hypot(x,z)||1));
      ctx.fillStyle=t.team===u.team?'#81d2ff':t===u.hand.lock?'#ffdd4b':'#ff8468';
      const r=t.man?2.5:t===u.hand.lock?6:4.4;
      ctx.beginPath();ctx.arc((c*z-s*x)*k,-(c*x+s*z)*k,r,0,Math.PI*2);ctx.fill();
    }
    ctx.fillStyle='#fff4c8';ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(6,8);ctx.lineTo(0,5);ctx.lineTo(-6,8);ctx.fill();ctx.restore();
  }
  function label(button,caption,cd,ammo) {
    const extra=ammo==null?'':' ×'+Math.max(0,ammo);
    put(button,caption+extra+(cd>.05?' '+cd.toFixed(1)+'秒':''));
    button.classList.toggle('waiting',cd>.05||ammo===0);
  }
  function sync() {
    if(!active) {entry.hidden=!enabled() || !ready() || !game()?.battle?.units.some(u=>controllable(u,game().me));return;}
    if(!unit?.hand || !unit.alive || B.over) {leave();return;}
    const u=unit,h=u.hand,t=h.lock,T=u.T;
    const wing=T.carrier && B.jets.find(j=>j.carrier===u && j.alive);
    const inbound=B.shots.some(s=>s.tgt===u && s.team!==u.team && s.kind==='missile' && !s.fooled);
    put(hp,Math.ceil(u.hp)+' / '+Math.ceil(u.max));
    life.style.transform='scaleX('+cap(u.hp/u.max,0,1)+')';
    if(u.hp<lastHP) {shell.classList.remove('hurt'); void shell.offsetWidth;shell.classList.add('hurt');}
    lastHP=u.hp;
    const speed=Math.abs(u.v||0);
    const heading=((Math.round(u.a*180/Math.PI)+90)%360+360)%360;
    put(motion,(u.air?'高度 '+u.y.toFixed(1)+'　':u.man?'':'航向 '+heading+'°　')+
      (u.v<-.02?'倒车 ':speed>.04?'速度 ':'静止')+(speed>.04?speed.toFixed(1):''));
    const flight=wing && ({launch:'正在起飞',attack:'攻击中',return:'返航中',land:'正在降落'})[wing.phase];
    put(status,inbound?'导弹来袭':u.inward?'接近边界 · 自动转向':flight || h.reason || (t?.alive?'锁定 · '+name(t):''));
    status.classList.toggle('danger',inbound);
    marker.hidden=!t?.alive;
    if(!marker.hidden) {
      v.set(t.x,B.mid(t),t.z).project(game().cam);
      marker.hidden=v.z>1 || v.z< -1 || Math.abs(v.x)>1 || Math.abs(v.y)>1;
      marker.style.left=(50+50*v.x)+'%'; marker.style.top=(50-50*v.y)+'%';
      put(targetName,Math.ceil(100*t.hp/t.max)+'%');
    }
    radar(u,T.plane?u.a:h.yaw);
    label(primary,flight||weapons[0],flight?0:u.cool);
    if(weapons[1]){
      const ammo=u.pilot?u.drone:weapons[1]==='手榴弹'?u.gren:T.racks?u.racks:null;
      const cd=u.man?u.pilot ? Math.max(0,-(u.up_||0)) : u.mort?u.mload : u.tube||u.sam||u.snipe?u.load:u.gload :
        T.alt?.shared?Math.max(u.cool,u.cool2):u.cool2;
      label(secondary,weapons[1],cd,ammo);
    }
    if(T.flares) label(flare,'诱饵',u.flareT+1.6-B.t,u.flares);
  }
  function pad(e) {
    const r=stick.getBoundingClientRect(), x=(e.clientX-r.left-r.width/2)/(.38*r.width), y=(e.clientY-r.top-r.height/2)/(.38*r.height);
    const d=Math.max(1,Math.hypot(x,y)); sx=x/d; sy=-y/d;
    stick.firstElementChild.style.transform='translate('+(sx*r.width*.31)+'px,'+(-sy*r.height*.31)+'px)';
  }
  shell.addEventListener('contextmenu',e=>e.preventDefault());
  shell.addEventListener('pointerdown',e=>{
    const b=e.target.closest('[data-trigger]'), id=e.pointerId;
    if(!active || !ready())return;
    if(b) presses.set(id,b.dataset.trigger);
    else if(e.target.closest('#stick')) {joy=id;pad(e);}
    else if(e.target===sight) {
      look=id;dragX=e.clientX;dragY=e.clientY;
      if(e.pointerType==='mouse') {
        presses.set(id,e.button===2?'alt':'fire');
        if(!document.pointerLockElement) sight.requestPointerLock?.()?.catch?.(()=>{});
      }
    } else return;
    if(presses.has(id))taps.add(presses.get(id));
    e.preventDefault(); e.target.setPointerCapture?.(id);
  });
  shell.addEventListener('pointermove',e=>{
    if(!active)return;
    if(e.pointerId===joy) {pad(e);return;}
    if(document.pointerLockElement===sight) {moveX+=e.movementX;moveY+=e.movementY;}
    else if(e.pointerId===look) {
      moveX+=e.clientX-dragX;moveY+=e.clientY-dragY;dragX=e.clientX;dragY=e.clientY;
    }
  });
  function up(e) {
    if(!active)return;
    const id=e.pointerId; presses.delete(id);
    if(id===joy) {joy=null;sx=sy=0;stick.firstElementChild.style.transform='';}
    if(id===look) look=null;
  }
  for(const event of ['pointerup','pointercancel']) window.addEventListener(event,up,true);
  document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement) clear();});
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',clear);
  window.addEventListener('keydown',e=>{
    if(!enabled() || !ready() || e.altKey || e.ctrlKey || e.metaKey)return;
    if(!active && e.code!=='KeyV')return;
    e.stopImmediatePropagation();e.preventDefault();
    if(e.repeat)return;
    if(e.code==='KeyV' || e.code==='Escape') active?leave():begin();
    else if(e.code==='Tab')begin(true);
    else {
      keys.add(e.code);
      const action={Space:'fire',KeyQ:'alt',KeyF:'flare'}[e.code];
      if(action)taps.add(action);
    }
  },true);
  window.addEventListener('keyup',e=>keys.delete(e.code),true);
  entry.onclick=()=>begin();
  $('#giveBack').onclick=()=>leave();
  $('#nextUnit').onclick=()=>begin(true);
  return {sync,input,leave,get active(){return !!active;}};
}
