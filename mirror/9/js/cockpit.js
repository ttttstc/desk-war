// Local view and controls. No battle decisions are made from a render timer.
import { Vector3, Matrix4 } from 'three';
import { controllable, take, release } from './control.js';
import { visible, radarRange, acquireTime } from './airspace.js';
import { flightHud, rangeText } from './flight-hud.js';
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
  if (t.awacs) return ['主动扫描',''];
  return [guns[t.gun.kind],t.alt ? t.fighter?'空空导弹':t.ship?'反舰导弹':t.alt.shared?'炮射导弹':'制导弹' : ''];
}

export function cockpit({game,view,ready,enabled,onEnter,onExit,touch}) {
  const shell=$('#cockpit'), sight=$('#sight'), stick=$('#stick'), entry=$('#takeControl');
  const primary=$('#trigger'), secondary=$('#ordnance'), flare=$('#counter');
  const hp=$('#pilotHP'), life=$('.hpTrack i'), motion=$('#pilotMotion'), status=$('#pilotStatus');
  const marker=$('#contact'), targetName=marker.firstElementChild;
  const hud=$('#flightHud'), power=$('#flightPower'), boost=$('#afterburner'), brake=$('#airBrake');
  const tracker=$('#cycleTrack');
  let drawFlight,warningAt=0, padTrack=false;
  // Inline pictograms use the same strokes as the flight display.
  const icons={
    ordnance:'M12 2Q9 5 9 11L4 17V19L10 17L12 22L14 17L20 19V17L15 11Q15 5 12 2ZM12 6V10',
    counter:'M12 3V8M5 5L8 10M19 5L16 10M3 11L6 14M21 11L18 14M9 14L12 11L15 14M12 12V21',
    trigger:'M6 7L9 3L12 7V18H6ZM6 15H12M14 10L17 6L20 10V21H14ZM14 18H20',
    airBrake:'M4 6L12 12L20 6M4 13L12 19L20 13',
    afterburner:'M4 11L12 5L20 11M4 18L12 12L20 18',
    cycleTrack:'M3 9V4H9M15 4H21V9M21 15V20H15M9 20H3V15M8 12L12 8L16 12L12 16Z',
    giveBack:'M4 12H20M10 6L4 12L10 18',nextUnit:'M4 9H20L15 4M20 15H4L9 20'
  };
  for (const [id,d] of Object.entries(icons)) {
    const b=$('#'+id);
    b.style.setProperty('--glyph','url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="white" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="'+d+'"/></svg>')+'")');
  }
  const ctx=$('#radar').getContext('2d'), keys=new Set(), presses=new Map();
  const world=new Matrix4(), eye=new Vector3(), aim=new Vector3(), v=new Vector3();
  let active=null, B=null, unit=null, weapons, joy=null, look=null, zoom=false, radarAt=0;
  let sx=0,sy=0, moveX=0,moveY=0, dragX=0, dragY=0, lastHP=1;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const occupants=()=>game().battle.units.filter(u=>controllable(u,game().me));
  const pressed=k=>Number(keys.has(k));
  const taps=new Set();
  // Latch a short tap only to the track under the reticle, never to the next contact.
  let pending=null;
  const clearLaunch=()=>{pending=null;secondary.classList.remove('arming');};
  const keyboard=matchMedia('(pointer:fine)');
  const held=k=>[...presses.values()].includes(k);
  function clear() {
    clearLaunch(); keys.clear(); presses.clear(); taps.clear(); joy=look=null; sx=sy=moveX=moveY=dragX=dragY=0;
    padTrack=false;
    stick.firstElementChild.style.transform='';
    if (unit?.hand) Object.assign(unit.hand,{gas:0,turn:0,climb:0,steer:0,yawTrim:0,level:false,cycle:false,fire:false,alt:false,flare:false,boost:false});
  }
  function leave(restore=true) {
    if (!active) return;
    clear();
    if(document.pointerLockElement===sight) document.exitPointerLock();
    active.firstPerson=null; release(B); active=unit=B=null;
    document.body.removeAttribute('data-driving');
    shell.hidden=true;
    shell.classList.remove('fighter','boosting');
    hud.hidden=power.hidden=tracker.hidden=true;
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
    put($('#nextUnit'),u.T.fighter?'换机':'换单位');
    shell.classList.toggle('fighter',!!u.T.fighter);
    shell.classList.remove('boosting');
    hud.hidden=power.hidden=tracker.hidden=!u.T.fighter;
    for (const b of [primary,secondary,flare]) {
      b.removeAttribute('aria-label'); b.removeAttribute('title');
    }
    if (u.T.fighter) drawFlight ||= flightHud(hud);
    warningAt=0;
    document.body.dataset.driving=plane?'air':u.T.ship?'sea':u.man?'foot':'land';
    shell.hidden=false;
    put($('#pilotName'),(u.nation?NATIONS[u.nation]+' · ':'')+name(u));
    put($('#pilotHelp'),keyboard.matches?'WASD 移动 · 鼠标瞄准':'');
    shell.classList.remove('hurt','locked'); marker.hidden=true;
    flare.classList.remove('urgent');
    secondary.hidden=!weapons[1]; flare.hidden=!(u.T.flares || u.T.torpedo || u.T.wingOptions);
    $('#nextUnit').hidden=list.length<2;
    sync();
  }
  function perspective(cam,aspect) {
    if(!active || !unit?.hand || !unit.alive || B.over) return false;
    const u=unit,h=u.hand,T=u.T,G=game();
    const a=T.plane?u.a:h.yaw, p=T.plane?u.g||0:h.pitch;
    const front=T.plane ? .28*T.size : T.carrier ? -.11*T.size : T.ship ? .14*T.size : 0;
    eye.set(u.x+front*Math.cos(u.a),B.eye(u)+(T.carrier ? .31 : T.ship ? .266 : u.air ? .074 : u.man ? 0 : .037),u.z+front*Math.sin(u.a));
    aim.set(Math.cos(a)*Math.cos(p),Math.sin(p),Math.sin(a)*Math.cos(p)).add(eye);
    cam.position.copy(eye).multiplyScalar(G.tank).applyMatrix4(world);
    cam.lookAt(aim.multiplyScalar(G.tank).applyMatrix4(world));
    if (u.air) cam.rotateZ(-(u.roll||0)*(T.plane?.74:.33));
    if(T.ship && !reduced.matches){
      const underway=Math.min(1,Math.abs(u.v)/T.speed);
      cam.rotateZ(.009*Math.sin(B.t*1.81)+.017*underway*Math.sin(B.t*2.71));
      cam.rotateX(.005*Math.cos(B.t*1.59));
    }
    cam.near=Math.max(.00036,G.tank*.024); cam.aspect=aspect;
    const speedFov=T.fighter && !reduced.matches ? 70+cap((u.v/T.speed-1)*14,-6,16) : 70;
    cam.fov=zoom?(u.snipe?23:36):T.plane?speedFov:T.ship?56:62;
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
      h.pitch=cap(h.pitch-moveY*scale*(unit.T.fighter?.68:1),-.79,.79);
      if(unit.inward) h.pitch=0;
    } else {
      h.yaw+=moveX*scale;
      h.pitch=cap(h.pitch-moveY*scale,-1.03,.91);
    }
    moveX=moveY=0;
    const shift=keys.has('ShiftLeft')||keys.has('ShiftRight');
    const braking=unit.T.fighter && (held('brake')||keys.has('KeyS'));
    h.gas=braking?-1:cap(sy+pressed('KeyW')-pressed('KeyS'),-1,1);
    h.boost=!!unit.T.fighter && !braking && (shift||held('boost'));
    h.turn=cap(sx+pressed('KeyD')-pressed('KeyA')+pressed('ArrowRight')-pressed('ArrowLeft'),-1,1);
    h.climb=pressed('ArrowUp')-pressed('ArrowDown');
    h.fire=taps.has('fire')||held('fire')||keys.has('Space');
    h.alt=taps.has('alt')||held('alt')||keys.has('KeyQ');
    h.flare=taps.has('flare')||held('flare')||keys.has('KeyF');
    if (unit.T.fighter) {
      if (taps.has('track')) clearLaunch();
      const lock=h.lock;
      if (taps.has('alt') && lock?.alive && unit.cool2<=0 && unit.racks>0 && !unit.inward) {
        pending={target:lock,until:B.t+1.25,ammo:unit.racks};
      }
      if (pending && (B.t>pending.until || lock!==pending.target || !lock?.alive ||
          unit.inward || unit.racks!==pending.ammo || unit.cool2>0)) clearLaunch();
      if (pending) {h.alt=true; secondary.classList.add('arming');}
      const pad=navigator.getGamepads?.()?.[0];
      const axis=i=>{const x=pad?.axes[i]||0;return Math.sign(x)*Math.pow(Math.max(0,Math.abs(x)-.11)/.89,1.4);};
      const down=i=>!!pad?.buttons[i]?.pressed;
      const fine=x=>Math.sign(x)*x*x;
      h.gas=braking?-1:cap(pressed('KeyW')-(pad?.buttons[6]?.value||0),-1,1);
      h.turn=cap(fine(sx)+pressed('KeyD')-pressed('KeyA')+axis(0),-1,1);
      h.climb=cap(h.climb+fine(sy)+axis(1),-1,1);
      h.yawTrim=pressed('ArrowRight')-pressed('ArrowLeft')+Number(down(5))-Number(down(4));
      h.level=keys.has('KeyR')||down(11);
      h.boost=(h.boost||down(7)) && h.gas>=0;
      h.fire||=down(1);h.alt||=down(0);h.flare||=down(10);
      if(taps.has('track')||down(3)&&!padTrack)h.cycle=true;
      padTrack=down(3);
    }
    taps.clear();
    zoom=(unit.T.fighter ? keys.has('KeyZ') : shift)||held('zoom');
  }
  function radar(u,yaw) {
    if(B.t<radarAt) return;
    radarAt=B.t+.075;
    ctx.clearRect(0,0,180,180);ctx.save();ctx.translate(90,90);
    ctx.lineWidth=1.3;ctx.strokeStyle='#fbf1cb52';
    for (const r of [41,83]) {ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();}
    ctx.fillStyle='#fed66322';ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,83,-2.39,-.75);ctx.fill();
    const s=Math.sin(yaw),c=Math.cos(yaw),scale=u.T.radar ? 79/radarRange(u,B.t) : u.air?3.65:u.T.ship?2.32:6;
    for (const shot of B.shots) {
      if (shot.team===u.team || shot.tgt!==u) continue;
      const x=shot.x-u.x,z=shot.z-u.z,k=Math.min(scale,79/(Math.hypot(x,z)||1));
      ctx.fillStyle='#ffb044';ctx.fillRect((c*z-s*x)*k-3,-(c*x+s*z)*k-3,6,6);
    }
    for(const t of B.units) {
      if(t===u || !t.alive || t.hid || !visible(t,u.team))continue;
      const x=t.x-u.x,z=t.z-u.z,k=Math.min(scale,79/(Math.hypot(x,z)||1));
      ctx.fillStyle=t.team===u.team?'#81d2ff':t===u.hand.lock?'#ffdd4b':'#ff8468';
      const r=t.man?2.5:t===u.hand.lock?6:4.4;
      ctx.beginPath();ctx.arc((c*z-s*x)*k,-(c*x+s*z)*k,r,0,Math.PI*2);ctx.fill();
    }
    ctx.fillStyle='#fff4c8';ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(6,8);ctx.lineTo(0,5);ctx.lineTo(-6,8);ctx.fill();ctx.restore();
  }
  function label(button,caption,cd,ammo) {
    if(unit.T.fighter) {
      const cooling=cd>.05;
      const count=ammo==null?'':String(ammo).padStart(2,'0');
      const display=button===primary?'':cooling ? Math.ceil(cd*10)/10+'s' : count;
      put(button,display);
      button.setAttribute('aria-label',caption+' '+display);
      button.title=caption+({trigger:'（空格）',ordnance:'（Q）',counter:'（F）'}[button.id]||'');
      button.classList.toggle('waiting',cooling||ammo===0);
      return;
    }
    const extra=ammo==null?'':' ×'+Math.max(0,ammo);
    put(button,caption+extra+(cd>.05?' '+cd.toFixed(1)+'秒':''));
    button.classList.toggle('waiting',cd>.05||ammo===0);
  }
  function sync() {
    if(!active) {entry.hidden=!enabled() || !ready() || !game()?.battle?.units.some(u=>controllable(u,game().me));return;}
    if(!unit?.hand || !unit.alive || B.over) {leave();return;}
    const u=unit,h=u.hand,t=h.lock,T=u.T;
    let contact=t;
    if(h.alt || h.fire || h.flare) {
      const cooldown=h.alt?(T.alt?.shared?Math.max(u.cool,u.cool2):u.cool2):h.fire?u.cool:T.torpedo?u.tubeCD:0;
      const msg=h.flare && T.flares && !u.flares?'诱饵已用尽':
        h.alt && !weapons[1]?'未配备副武器':
        h.flare && flare.hidden?'该单位无主动技能':
        cooldown>.25 ? '装填中 · '+cooldown.toFixed(1)+' 秒':h.reason;
      if(msg){h.notice=msg;h.noticeUntil=B.t+.72;}
    }
    const wing=T.carrier && B.jets.find(j=>j.carrier===u && j.alive);
    let threat, nearest=Infinity;
    for(const s of B.shots){
      if(s.tgt!==u || s.team===u.team || s.fooled)continue;
      const d=Math.hypot(s.x-u.x,s.y-u.y,s.z-u.z);
      if (d<nearest && (s.kind==='missile'||s.kind==='torpedo' && d<8)) {threat=s;nearest=d;}
    }
    const inbound=!!threat;
    put(hp,T.fighter?Math.ceil(100*u.hp/u.max)+'%':Math.ceil(u.hp)+' / '+Math.ceil(u.max));
    life.style.transform='scaleX('+cap(u.hp/u.max,0,1)+')';
    if(u.hp<lastHP) {shell.classList.remove('hurt'); void shell.offsetWidth;shell.classList.add('hurt');}
    lastHP=u.hp;
    const speed=Math.abs(u.v||0);
    const heading=((Math.round(u.a*180/Math.PI)+90)%360+360)%360;
    put(motion,(u.air?'高度 '+u.y.toFixed(1)+'　':u.man?'':'航向 '+heading+'°　')+
      (u.v<-.02?'倒车 ':speed>.04?'速度 ':'静止')+(speed>.04?speed.toFixed(1):''));
    const flight=wing && ({launch:'正在起飞',attack:'攻击中',return:'返航中',land:'正在降落'})[wing.phase];
    let message=flight || h.reason || (t?.alive?'锁定 · '+name(t):'');
    if (T.fighter) {
      contact=drawFlight(game(),u,threat,heading) || t;
      shell.classList.toggle('boosting',u.boosting);
      shell.classList.toggle('locked',!!t && u.tracking===t && u.acquired>=acquireTime(t));
      brake.classList.toggle('pressed',h.gas<-.42);
      boost.classList.toggle('pressed',u.boosting);
      boost.classList.toggle('waiting',!!u.cooling);
      boost.lastElementChild.style.transform='scaleX('+u.reserve+')';
      put(boost.firstElementChild,u.cooling?(u.reserve>=.25?'松开':'冷却'):u.boosting?'加力中':'加力');
      message=u.evadedUntil>B.t?'已摆脱':h.alt && !u.tracking?h.reason:pending && u.cool2<=0?'锁定中 · 自动发射':'';
    }
    if (T.awacs) message=(u.scanUntil>B.t?'增强扫描':'共享航迹')+' · '+B.veh.filter(v=>v.team!==u.team && v.alive && v.linked).length;
    if (!message && h.noticeUntil>B.t) message=h.notice;
    if (u.inward) message='接近边界 · 自动转向';
    if (inbound) {
      message=threat.kind==='torpedo'?'鱼雷来袭':'导弹来袭';
      if (T.fighter) {
        const a=Math.atan2(threat.z-u.z,threat.x-u.x)-u.a;
        const clock=(Math.round(a*6/Math.PI)+12)%12||12;
        message+=' · '+clock+' 点钟'+(nearest<=5 && u.flares?' · 释放诱饵':'');
        if(ready() && B.t>=warningAt) {
          game().audio?.alarm(nearest<9);
          warningAt=B.t+(nearest<9?.23:.62);
        }
      }
    }
    put(status,message);
    status.classList.toggle('danger',inbound);
    marker.hidden=!contact?.alive || T.fighter && !contact.tracked;
    if(!marker.hidden) {
      const t=contact;
      v.set(t.x,B.mid(t),t.z).project(game().cam);
      marker.hidden=v.z>1 || v.z< -1 || Math.abs(v.x)>1 || Math.abs(v.y)>1;
      marker.style.left=(50+50*v.x)+'%'; marker.style.top=(50-50*v.y)+'%';
      marker.classList.toggle('flip',!!T.fighter && (v.x>.58 || v.x<0 && v.x>-.48));
      put(targetName,T.fighter?rangeText(Math.hypot(t.x-u.x,t.y-u.y,t.z-u.z))+'\n'+name(t):Math.ceil(100*t.hp/t.max)+'%');
    }
    radar(u,T.plane?u.a:h.yaw);
    label(primary,flight||weapons[0],flight?0:u.cool);
    if(weapons[1]){
      const ammo=u.pilot?u.drone:weapons[1]==='手榴弹'?u.gren:T.racks?u.racks:null;
      const cd=u.man?u.pilot ? Math.max(0,-(u.up_||0)) : u.mort?u.mload : u.tube||u.sam||u.snipe?u.load:u.gload :
        T.alt?.shared?Math.max(u.cool,u.cool2):u.cool2;
      label(secondary,weapons[1],cd,ammo);
    }
    if(T.wingOptions) label(flare,u.wing==='j15t'?'换为歼-35':'换为歼-15T',0);
    if(T.torpedo) label(flare,'鱼雷',u.tubeCD);
    if(T.flares) {
      label(flare,'诱饵',u.flareT+1.6-B.t,u.flares);
      flare.classList.toggle('urgent',!!T.fighter && nearest<=5 && u.flares>0 && B.t-u.flareT>=1.6);
    }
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
    if(e.pointerType==='mouse' && e.button===1)return;
    if(b) presses.set(id,b.dataset.trigger);
    else if(e.target.closest('#stick')) {joy=id;pad(e);}
    else if(e.target===sight || e.target.id==='flightHud') {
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
    if(e.pointerType==='mouse' && e.target===sight && !document.pointerLockElement && look==null) {
      moveX+=e.movementX;moveY+=e.movementY;
      return;
    }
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
    if (!['KeyV','Escape','Tab','Space','KeyQ','KeyF','KeyW','KeyA','KeyS','KeyD',
      'ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','KeyR','KeyT','KeyZ'].includes(e.code)) return;
    e.stopImmediatePropagation();e.preventDefault();
    if(e.repeat)return;
    if(e.code==='KeyV' || e.code==='Escape') active?leave():begin();
    else if(e.code==='Tab')begin(true);
    else {
      keys.add(e.code);
      const action={Space:'fire',KeyQ:'alt',KeyF:'flare',KeyT:'track'}[e.code];
      if(action)taps.add(action);
    }
  },true);
  window.addEventListener('keyup',e=>keys.delete(e.code),true);
  entry.onclick=()=>begin();
  $('#giveBack').onclick=()=>leave();
  $('#nextUnit').onclick=()=>begin(true);
  return {sync,input,leave,get active(){return !!active;}};
}
