// Local view and controls. No battle decisions are made from a render timer.
import { Vector3, Matrix4, PerspectiveCamera, Color } from 'three';
import { controllable, take, release } from './control.js';
import { visible, radarRange, seekTime, lockRange, lastSeen } from './airspace.js';
import { MAN } from './squads.js';
import { flightHud, lengthText } from './flight-hud.js';
import { armOf, left } from './arms.js';
import { seaHud } from './sea-hud.js';
import { seaRange } from './shipwar.js';
import { gyro, supported } from './gyro.js';
import {POSTS} from './operations.js';
import {sign,GLYPHS} from './glyphs.js';
import { called } from './muster.js';
import { EQUIPMENT } from './arsenal.js';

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
  if (t.fighter) return ['发射导弹',''];
  if (t.carrier) return [guns.wing,''];
  if (t.mast) return ['反舰导弹',t.torpedo?'舰炮鱼雷':'舰炮'];
  return [guns[t.gun.kind],t.alt ? t.ship?'反舰导弹':t.alt.shared?'炮射导弹':'制导弹' : ''];
}

export function cockpit({game,view,ready,enabled,onEnter,onExit,touch}) {
  const shell=$('#cockpit'), sight=$('#sight'), stick=$('#stick'), entry=$('#takeControl');
  const primary=$('#trigger'), secondary=$('#ordnance'), flare=$('#counter');
  const hp=$('#pilotHP'), life=$('.hpTrack i'), motion=$('#pilotMotion'), status=$('#pilotStatus');
  const marker=$('#contact'), targetName=marker.firstElementChild;
  const hud=$('#flightHud'), power=$('#flightPower'), lever=$('#throttle'), rails=$('#arsenal');
  const viewMode=$('#viewMode'), tracker=$('#cycleTrack'), lift=$('#liftPower'), scope=$('#scope'), visor=$('#visor');
  const ways=[...$('#waypoints').children];
  const emcon=$('#emcon');
  let drawSea, bell=0;
  let drawFlight,warningAt=0, padTrack=false, padSwap=false;
  // Inline pictograms use the same strokes as the flight display.
  const icons={
    ordnance:'M12 2Q9 5 9 11L4 17V19L10 17L12 22L14 17L20 19V17L15 11Q15 5 12 2ZM12 6V10',
    counter:'M12 3V8M5 5L8 10M19 5L16 10M3 11L6 14M21 11L18 14M9 14L12 11L15 14M12 12V21',
    trigger:'M12 2Q9 5 9 11L4 17V19L10 17L12 22L14 17L20 19V17L15 11Q15 5 12 2ZM12 6V10',
    gyro:'M7 6H17V18H7ZM3 9Q1 12 3 15M21 9Q23 12 21 15M11 15.5H13',
    cycleTrack:'M3 9V4H9M15 4H21V9M21 15V20H15M9 20H3V15M8 12L12 8L16 12L12 16Z',
    emcon:'M12 21V12M5 5Q1 12 5 19M19 5Q23 12 19 19M8.500 8.500Q6.500 12 8.500 15.500M15.500 8.500Q17.500 12 15.500 15.500',
    viewMode:'M3 7H15V17H3ZM15 11L21 8V16L15 13',giveBack:'M4 12H20M10 6L4 12L10 18',nextUnit:'M4 9H20L15 4M20 15H4L9 20'
  };
  for (const [id,d] of Object.entries(icons)) {
    const b=$('#'+id);
    b.style.setProperty('--glyph',sign(d));if(b.closest('#pilotTop'))b.classList.add('glyph');
  }
  $('#trigger').style.setProperty('--gun',sign(GLYPHS.focus));
  const ctx=$('#radar').getContext('2d'), keys=new Set(), presses=new Map();
  const world=new Matrix4(), eye=new Vector3(), aim=new Vector3(), v=new Vector3();
  const told=new Set();
  let active=null, B=null, unit=null, weapons, joy=null, look=null, zoom=false, radarAt=0;
  let watched=false, kills=0, hitAt=-9, hint='', hintUntil=0, lastPad=0, levelUntil=0;
  const aimers=new Map();
  // A pilot normally sees his aircraft from behind. The nose view is one tap away.
  // The third view stands off and keeps the enemy in the picture.
  // `wish` outlives a turn in a vehicle that has only two views.
  let seat=0, wish=0, nose=false, trail=null;
  const SEATS=['追尾视角','机头视角','缠斗视角 · 镜头盯住敌机'];
  const place=n=>{const most=unit?.T.fighter||!unit?3:2;seat=n%most||0;nose=seat===1;trail=null;};
  try{place(wish=+localStorage.getItem('tw-nose')||0);}catch{}
  const portrait=$('#targetCam'), lens=new PerspectiveCamera(26,1.4,.1,60), clearOld=new Color(), filmed=new WeakSet();
  let filmTarget=null;
  let sx=0,sy=0, moveX=0,moveY=0, dragX=0, dragY=0, lastHP=1;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const occupants=()=>game().battle.units.filter(u=>controllable(u,game().me));
  const pressed=k=>Number(keys.has(k));
  const taps=new Set();
  // Latch a short tap only to the track under the reticle, never to the next contact.
  let pending=null;
  const clearLaunch=()=>{pending=null;primary.classList.remove('arming');};
  // The thrust lever stays where it is put, so the thumb is free for the
  // weapons. Only the brake springs back.
  let thrust=0, leverId=null, swap=0, flick=null, burned=false, idle=0;
  const tilt=gyro(), tiltKey=$('#gyro');
  let tiltAt=0;
  function push(e) {
    const r=lever.getBoundingClientRect(), x=cap(1-2*(e.clientY-r.top-13)/(r.height-26),-1,1);
    thrust=Math.abs(x)<.16?0:x;
  }
  async function tilting(want,quiet=false) {
    if(want) {
      const ok=await tilt.start();
      tiltAt=ok?performance.now():0;
      if(!ok && !quiet && active){hint='未获得体感权限';hintUntil=B.t+2.4;}
    } else {tilt.stop();tiltAt=0;}
    tiltKey.classList.toggle('pressed',tilt.on);
    tiltKey.setAttribute('aria-pressed',tilt.on);
    if(!quiet)try{localStorage.setItem('tw-gyro',tilt.on?'1':'0');}catch{}
    if(tilt.on && !quiet && active){hint=unit.T.plane?'体感已开 · 左右倾斜转弯，向身前扳起爬升':'体感已开 · 转动手机瞄准';hintUntil=B.t+3;}
  }
  const keyboard=matchMedia('(pointer:fine)');
  const held=k=>[...presses.values()].includes(k);
  /** keep: the thumbs stay where they are while the seat changes */
  function clear(event,keep=false) {
    clearLaunch(); presses.clear(); taps.clear(); aimers.clear(); moveX=moveY=0;
    if(!keep){keys.clear(); joy=look=null; sx=sy=dragX=dragY=0;}
    padTrack=false;bell=0;leverId=flick=null;swap=0;thrust=0;
    if(!keep) stick.firstElementChild.style.transform='';
    if (unit?.hand) Object.assign(unit.hand,{gas:0,turn:0,climb:0,steer:0,yawTrim:0,level:false,cycle:false,fire:false,alt:false,flare:false,boost:false});
  }
  function leave(restore=true) {
    if (!active) return;
    clear();
    if(document.pointerLockElement===sight) document.exitPointerLock();
    tilt.stop();tiltKey.classList.remove('pressed');
    trail=filmTarget=null;portrait.hidden=true;game().chase=false;
    if(unit){const v=game().vis?.get(unit.id);if(v)v.inBridge=false;}
    active.firstPerson=null; release(B); active=unit=B=null;
    document.body.removeAttribute('data-driving');
    shell.hidden=true;
    shell.classList.remove('fighter','clean','navy','boosting');emcon.hidden=true;
    hud.hidden=power.hidden=tracker.hidden=viewMode.hidden=lift.hidden=scope.hidden=rails.hidden=tiltKey.hidden=true;
    if(restore) onExit();
  }
  // One seat for each vehicle and for each squad. Inside a squad the next man
  // takes over when somebody falls, so there is no need to step through it.
  const crew=u=>u.man && !u.q.solo ? u.q : u;
  function seats() {
    const seen=new Set();
    return occupants().filter(u=>{const k=crew(u);if(seen.has(k))return false;seen.add(k);return true;});
  }
  /** what to offer when nothing is picked: a fighting unit near the enemy, no radar, gun line or jammer */
  function pickSeat(list) {
    const foes=game().battle.units.filter(e=>e.alive && e.team!==game().me);
    const worth=u=>{
      const far=foes.reduce((d,e)=>Math.min(d,Math.hypot(e.x-u.x,e.z-u.z)),60);
      return (u.T.cost||4)*(u.T.awacs||u.T.carrier||u.T.jam||u.T.rod||u.T.ram?.2:u.man?.6:1)-far*.18;
    };
    return list.reduce((a,b)=>worth(b)>worth(a)?b:a,list[0]);
  }
  function nearest(u) {
    const list=occupants(), rank=q=>(crew(q)===crew(u)?0:q.type===u.type?14:q.man===u.man?24:34)+
      Math.min(40,Math.hypot(q.x-u.x,q.z-u.z)*(u.air?.12:1))+(q.T.awacs||q.T.jam||q.T.carrier||q.T.rod||q.T.gun?.kind==='rocket'?30:0);
    return list.reduce((a,b)=>!a||rank(b)<rank(a)?b:a,null);
  }
  function handover() {
    const was=unit, u=nearest(was);
    if(!u) {leave();onExit('座驾被毁，已无可接管的单位');return;}
    begin(false,u);
    if(!active)return;
    hint=(was.man?'已阵亡':name(was)+' 被击毁')+' · 接替 '+name(u);hintUntil=B.t+2.6;
    shell.classList.remove('handover');void shell.offsetWidth;shell.classList.add('handover');
  }
  function begin(next=false,to=null) {
    if (!enabled() || !ready())return;
    const G=game(), list=seats(), i=unit?list.findIndex(q=>crew(q)===crew(unit)):-1;
    const u=to || (next?list[(i+1)%list.length] : occupants().find(q=>G.sel.has(q.id)) || pickSeat(list));
    if (!u) return;
    clear(null,!!active);trail=null;tilt.centre();
    let wants=!!u.T.fighter;try{const pref=localStorage.getItem('tw-gyro');if(pref!=null)wants=pref==='1';}catch{}
    if(!active && wants && supported() && !tilt.on)tilting(true,true);
    if(!take(G.battle,u,G.me)) return;
    B=G.battle; unit=u; active=view(); zoom=false; radarAt=0; lastHP=u.hp; kills=u.kills; hitAt=-9; hint=''; scope.classList.remove('pressed');
    G.sel.clear(); G.sel.add(u.id); onEnter();
    active.firstPerson=perspective;
    world.identity();
    if (G.surface.toWorld) world.fromArray(G.surface.toWorld);
    weapons=loadout(u);
    const plane=u.T.plane, ship=!!u.T.mast;
    put($('#nextUnit'),u.T.fighter?'换机':'换单位');
    shell.classList.toggle('fighter',!!u.T.fighter);
    shell.classList.toggle('clean',!!u.T.fighter||ship);
    shell.classList.toggle('navy',ship);
    emcon.hidden=!ship;
    shell.classList.remove('boosting');
    power.hidden=!u.T.fighter;
    hud.hidden=tracker.hidden=viewMode.hidden=!u.T.fighter&&!ship;
    rails.hidden=!u.T.arms&&!u.T.wingOptions;
    rails.classList.toggle('single',(u.T.arms||u.T.wingOptions||[]).length<2);
    if(ship)drawSea ||= seaHud(hud);
    tiltKey.hidden=!supported();
    place(wish);G.chase=!!u.T.fighter&&!nose;
    lift.hidden=!u.air || !!u.T.plane;
    scope.hidden=!!u.T.plane || u.man && !u.snipe;
    for (const b of [primary,secondary,flare]) {
      b.removeAttribute('aria-label'); b.removeAttribute('title');
    }
    if (u.T.fighter) drawFlight ||= flightHud(hud);
    warningAt=0;
    document.body.dataset.driving=plane?'air':u.T.ship?'sea':u.man?'foot':'land';
    shell.hidden=false;
    put($('#pilotName'),name(u));
    const keysFor=u.T.fighter?'WASD 操纵 · Shift 加力 · 左键发射 · F 诱饵 · T 换目标':u.T.carrier?'WASD 航行 · 左键起飞舰载机':
      u.T.mast?'WASD 航行 · 鼠标瞄准 · 左键反舰导弹 · 右键舰炮':weapons[1]?'WASD 移动 · 鼠标瞄准 · 左键开火 · 右键'+weapons[1]:'WASD 移动 · 鼠标瞄准 · 左键开火';
    put($('#pilotHelp'),keyboard.matches?keysFor:'');
    // Aircraft and ships have no help line on the glass: the keys are told once.
    if(keyboard.matches && (u.T.fighter||ship) && !told.has(keysFor)){told.add(keysFor);hint=keysFor;hintUntil=B.t+6;}
    shell.classList.remove('hurt','locked'); marker.hidden=true;
    flare.classList.remove('urgent');
    secondary.hidden=!weapons[1]; flare.hidden=!u.T.flares;
    $('#nextUnit').hidden=list.length<2;
    sync();
  }
  function perspective(cam,aspect) {
    if(!active || !unit?.hand || !unit.alive || B.over) return false;
    const u=unit,h=u.hand,T=u.T,G=game();
    if(T.fighter){
      // The room camera is drawn before the simulation advances. Save its
      // airframe pose so the aircraft and camera use the same physics tick.
      const v=G.vis.get(u.id),root=v?.root;
      if(root){
        const pose=v.pilotPose??={position:new Vector3(),rotation:root.rotation.clone()};
        pose.position.set(u.x,u.y+.1,u.z);
        pose.rotation.set(u.roll||0,-u.a,u.pitch||0);
        root.position.copy(pose.position);root.rotation.copy(pose.rotation);
        root.scale.setScalar(1);root.updateMatrix();
      }
      if(!nose)return seat===2?duel(cam,aspect,G):follow(cam,aspect,G);
      if(root){
        const S=T.size;
        eye.set(.16*S,.10*S,0).applyMatrix4(root.matrix);
        aim.set(1,0,0).applyQuaternion(root.quaternion).add(eye);
        cam.position.copy(eye).multiplyScalar(G.tank).applyMatrix4(world);
        cam.lookAt(aim.multiplyScalar(G.tank).applyMatrix4(world));
        cam.rotateZ(-(u.roll||0));
        cam.near=G.tank*S*.012;cam.aspect=aspect;cam.fov=zoom?38:72;
        cam.updateProjectionMatrix();cam.updateMatrixWorld();return true;
      }
    }
    if(T.mast) {
      const v=G.vis.get(u.id);
      const rel=Math.abs(Math.atan2(Math.sin(h.yaw-u.a),Math.cos(h.yaw-u.a)));
      const inBridge=!!(nose && rel<=2.094);
      if(v)v.inBridge=inBridge;
      if(!inBridge)return abaft(cam,aspect,G);
      const be=G.heroSeat?.v===v ? G.heroSeat.model?.bridgeEye : null;
      if(be && v?.root) {
        const S=T.size;
        v.root.position.set(u.x,u.y,u.z);
        v.root.rotation.set(-u.roll,-u.a,u.pitch);
        v.root.scale.setScalar(1);v.root.updateMatrix();
        eye.set(be.x*S,be.y*S,be.z*S).applyMatrix4(v.root.matrix);
        aim.set(Math.cos(h.yaw)*Math.cos(h.pitch),Math.sin(h.pitch),Math.sin(h.yaw)*Math.cos(h.pitch)).add(eye);
        cam.position.copy(eye).multiplyScalar(G.tank).applyMatrix4(world);
        cam.lookAt(aim.multiplyScalar(G.tank).applyMatrix4(world));
        if(!reduced.matches){
          const underway=Math.min(1,Math.abs(u.v)/T.speed);
          cam.rotateZ(.007*Math.sin(B.t*1.81)+.013*underway*Math.sin(B.t*2.71));
          cam.rotateX(.004*Math.cos(B.t*1.59));
        }
        cam.near=Math.max(.00008,G.tank*.0022);cam.aspect=aspect;
        cam.fov=zoom?24:62;
        cam.updateProjectionMatrix();cam.updateMatrixWorld();
        return true;
      }
    }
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
  /** Behind the tail. The camera turns a little later than the aircraft, so a
   *  bank and a pull are seen as movement of the airframe in the picture. */
  function follow(cam,aspect,G) {
    const u=unit, S=u.T.size, now=B.t, roll=(u.roll||0);
    if(!trail)trail={a:u.a,g:u.g||0,r:roll,v:u.v,t:now};
    const dt=Math.max(0,Math.min(.1,now-trail.t));trail.t=now;
    const ease=k=>1-Math.exp(-dt*k), turn=Math.atan2(Math.sin(u.a-trail.a),Math.cos(u.a-trail.a));
    trail.a+=turn*ease(4.6);trail.g+=((u.g||0)-trail.g)*ease(4.2);
    trail.r+=(roll-trail.r)*ease(4);trail.v+=(u.v-trail.v)*ease(2.4);
    // Thrust leaves the camera behind for a moment; the brake brings it up close.
    const push=(u.v-trail.v)/u.T.speed;trail.push=(trail.push||0)+(push-(trail.push||0))*ease(5);
    const fast=trail.v/u.T.speed-1, back=S*(1.12+cap(fast*.16,-.1,.16)+cap(trail.push*.5,-.16,.15)), c=Math.cos(trail.g);
    const x=u.x-Math.cos(trail.a)*c*back, z=u.z-Math.sin(trail.a)*c*back;
    let y=u.y+.1-Math.sin(trail.g)*back+S*.3;
    y=Math.max(y,B.f.solid(x,z)+.22);
    eye.set(x,y,z);
    aim.set(u.x+Math.cos(trail.a)*c*7,u.y+.1-S*.02+Math.sin(trail.g)*7,u.z+Math.sin(trail.a)*c*7);
    cam.position.copy(eye).multiplyScalar(G.tank).applyMatrix4(world);
    cam.lookAt(aim.multiplyScalar(G.tank).applyMatrix4(world));
    cam.rotateZ(-trail.r*.46);
    if(!reduced.matches) {
      // Full thrust and near blasts reach the camera.
      trail.burn=(trail.burn||0)+((u.boosting?1:0)-(trail.burn||0))*ease(6);
      const s=now*6.283, sway=.00055*trail.burn, jolt=.002*Math.min(1,G.fx.shake||0);
      // Thrust sways slowly. Anything faster than the screen reads as flicker.
      cam.rotateX(sway*Math.sin(s*1.9)+jolt*Math.sin(s*3));cam.rotateY(sway*Math.sin(s*1.3+1)+jolt*.8*Math.sin(s*4+1));
    }
    cam.near=Math.max(.00036,G.tank*.05);cam.aspect=aspect;
    cam.fov=zoom?34:reduced.matches?58:58+cap(fast*13,-4,13);
    cam.updateProjectionMatrix();cam.updateMatrixWorld();
    return true;
  }
  /** outside the turn, aircraft and enemy in one picture, as from a second aircraft */
  function duel(cam,aspect,G) {
    const u=unit,S=u.T.size,now=B.t;
    let foe=u.hand.lock||u.hand.designated;
    if(!foe?.alive){foe=null;let most=46;for(const t of B.veh){if(!t.alive||!t.air||t.team===u.team||!visible(t,u.team))continue;const d=Math.hypot(t.x-u.x,t.z-u.z);if(d<most){most=d;foe=t;}}}
    const d=foe?Math.hypot(foe.x-u.x,foe.y-u.y,foe.z-u.z)||1:1;
    v.set(...(foe?[(foe.x-u.x)/d,(foe.y-u.y)/d,(foe.z-u.z)/d]:[Math.cos(u.a)*Math.cos(u.g||0),Math.sin(u.g||0),Math.sin(u.a)*Math.cos(u.g||0)]));
    if(!trail?.way)trail={way:v.clone(),t:now,far:S*2.3};
    const dt=Math.max(0,Math.min(.1,now-trail.t)),k=1-Math.exp(-dt*3);trail.t=now;
    // Round the side when the enemy crosses behind, never straight through the aircraft.
    if(trail.way.dot(v)<-.9)trail.way.x+=.2;
    trail.way.lerp(v,k).normalize();trail.far+=(S*(foe?2.05:2.5)-trail.far)*k;
    const w=trail.way,flat=Math.hypot(w.x,w.z)||1,back=trail.far;
    eye.set(u.x-w.x*back-w.z/flat*S*.5,u.y+.1-w.y*back+S*.62,u.z-w.z*back+w.x/flat*S*.5);
    eye.y=Math.max(eye.y,B.f.solid(eye.x,eye.z)+.22);
    const reach=foe?Math.min(d,9):6;
    aim.set(u.x+w.x*reach,u.y+.1+w.y*reach+S*.12,u.z+w.z*reach);
    cam.position.copy(eye).multiplyScalar(G.tank).applyMatrix4(world);
    cam.lookAt(aim.multiplyScalar(G.tank).applyMatrix4(world));
    cam.near=Math.max(.00036,G.tank*.05);cam.aspect=aspect;cam.fov=zoom?34:60;
    cam.updateProjectionMatrix();cam.updateMatrixWorld();
    return true;
  }
  /** over the ship, turning with the captain's eye: hull, wake and horizon in one picture */
  function abaft(cam,aspect,G) {
    const u=unit,h=u.hand,S=u.T.size,now=B.t;
    if(!trail)trail={a:h.yaw,p:h.pitch,x:u.x,z:u.z,t:now};
    const dt=Math.max(0,Math.min(.1,now-trail.t));trail.t=now;
    const ease=k=>1-Math.exp(-dt*k);
    trail.a+=Math.atan2(Math.sin(h.yaw-trail.a),Math.cos(h.yaw-trail.a))*ease(9);
    trail.p+=(h.pitch-trail.p)*ease(9);
    trail.x+=(u.x-trail.x)*ease(5);trail.z+=(u.z-trail.z)*ease(5);
    const down=cap(-trail.p,-.16,.75), back=S*(u.T.carrier?.98:1.06)*Math.cos(down*.8);
    const c=Math.cos(trail.a),s=Math.sin(trail.a);
    const x=trail.x-c*back,z=trail.z-s*back;
    const y=Math.max(u.y+S*(.265+down*.95),B.f.solid(x,z)+.25,.16);
    eye.set(x,y,z);
    aim.set(x+c*9,y-9*Math.tan(Math.max(-.12,down*.8+.045)),z+s*9);
    cam.position.copy(eye).multiplyScalar(G.tank).applyMatrix4(world);
    cam.lookAt(aim.multiplyScalar(G.tank).applyMatrix4(world));
    if(!reduced.matches) {
      cam.rotateZ(.0055*Math.sin(now*.9));cam.rotateX(.003*Math.cos(now*.73));
      const jolt=.012*Math.min(1,G.fx.shake||0);
      cam.rotateX(jolt*Math.sin(now*105));cam.rotateY(jolt*.8*Math.sin(now*140+1));
    }
    cam.near=Math.max(.0003,G.tank*.045);cam.aspect=aspect;cam.fov=zoom?20:52;
    cam.updateProjectionMatrix();cam.updateMatrixWorld();
    return true;
  }
  /** a second, tiny picture of the contact, drawn straight into its frame */
  function film(r,G,ratio) {
    const t=filmTarget;
    if(!active || portrait.hidden || !t?.alive)return;
    const v=G.vis.get(t.id);if(!v)return;
    const q=portrait.firstElementChild.getBoundingClientRect(), root=v.root, shown=root.visible;
    if(!filmed.has(v)){filmed.add(v);root.traverse(o=>o.layers.enable(5));}
    if(!filmed.has(G.scene)){filmed.add(G.scene);G.scene.traverse(o=>{if(o.isLight)o.layers.enable(5);});lens.layers.set(5);}
    const previousPosition=root.position.clone(),previousRotation=root.rotation.clone();
    root.visible=true;
    const base=t.air?.1:0;
    root.position.set(t.x,t.y+base,t.z);root.rotation.set(t.roll||0,-t.a,t.g||0);
    const a=t.a+2.45+.22*Math.sin(B.t*.35),d=t.T.size*2.55;
    lens.position.set(t.x+Math.cos(a)*d,t.y+.1+d*.34,t.z+Math.sin(a)*d);
    lens.lookAt(t.x,t.y+.1,t.z);lens.aspect=q.width/q.height;lens.updateProjectionMatrix();
    const x=q.left*ratio,y=(innerHeight-q.bottom)*ratio,w=q.width*ratio,h=q.height*ratio,alpha=r.getClearAlpha(),auto=r.shadowMap.autoUpdate;
    r.getClearColor(clearOld);
    r.setScissorTest(true);r.setScissor(x,y,w,h);r.setViewport(x,y,w,h);
    r.setClearColor(0x25404b,1);r.clear();r.shadowMap.autoUpdate=false;
    r.render(G.scene,lens);
    r.setScissorTest(false);r.setViewport(0,0,innerWidth*ratio,innerHeight*ratio);
    r.setClearColor(clearOld,alpha);r.shadowMap.autoUpdate=auto;root.visible=shown;root.position.copy(previousPosition);root.rotation.copy(previousRotation);root.updateMatrixWorld();
  }
  function input() {
    if(!active) return;
    if(!enabled() || active!==view() || game().battle!==B || !unit || B.over || unit.alive && !unit.hand) {
      leave(); return;
    }
    if(!unit.alive) {handover();return;}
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
    if(flick && performance.now()-flick.t>110){presses.set(flick.id,'fire');taps.add('fire');flick=null;}
    const [ty,tp]=tilt.turn(), [bank,climb]=plane?tilt.yoke():[0,0];
    if(!plane && tilt.on) {
      const gain=zoom?.42:.75;
      h.yaw+=ty*gain;h.pitch=cap(h.pitch+tp*gain,-1.03,.91);
    }
    if(tiltAt && performance.now()-tiltAt>1600) {
      tiltAt=0;
      if(!tilt.alive){tilting(false,true);hint='此设备没有提供陀螺仪数据';hintUntil=B.t+2.6;}
    }
    const shift=keys.has('ShiftLeft')||keys.has('ShiftRight');
    const braking=unit.T.fighter && !shift && (thrust<-.16||keys.has('KeyS'));
    h.gas=braking?Math.min(-.5,thrust<0&&!keys.has('KeyS')?thrust:-1):cap(sy+pressed('KeyW')-pressed('KeyS'),-1,1);
    h.boost=!!unit.T.fighter && !braking && (shift||thrust>.5);
    if(unit.T.mast) {
      // The engine telegraph stays where the thumb left it.
      if(joy!=null)bell=Math.abs(sy)<.3?bell*(Math.abs(sx)>.5?1:0):sy;
      h.gas=cap(bell+pressed('KeyW')-pressed('KeyS'),-1,1);
    }
    h.turn=cap(sx+bank+pressed('KeyD')-pressed('KeyA')+pressed('ArrowRight')-pressed('ArrowLeft'),-1,1);
    h.climb=(plane&&!unit.T.fighter?climb:0)+pressed('ArrowUp')-pressed('ArrowDown')+Number(held('up'))-Number(held('down'));
    h.fire=taps.has('fire')||held('fire')||keys.has('Space');
    h.alt=taps.has('alt')||held('alt')||keys.has('KeyQ');
    h.flare=taps.has('flare')||held('flare')||keys.has('KeyF');
    if (unit.T.mast) {
      const pull=h.fire;
      if(!unit.T.carrier){h.fire=h.alt;h.alt=pull;}
      if(taps.has('prev')||taps.has('next')||keys.has('KeyE')&&!swap)h.swap=taps.has('prev')?-1:1;
      swap=Number(keys.has('KeyE'));
      if(taps.has('track'))h.cycle=true;
      if(taps.has('radar'))h.radar=true;
    }
    if (unit.T.fighter) {
      if (taps.has('prev')||taps.has('next')||keys.has('KeyQ')&&!swap||keys.has('KeyE')&&!swap) {
        clearLaunch();h.swap=taps.has('prev')||keys.has('KeyQ')?-1:1;
      }
      swap=Number(keys.has('KeyQ')||keys.has('KeyE'));
      h.fire=h.alt=h.fire||held('alt')||taps.has('alt');
      if (taps.has('track')) clearLaunch();
      const lock=h.lock;
      if ((taps.has('fire')||taps.has('alt')) && lock?.alive && unit.cool2<=0 && unit.racks>0 && !unit.inward) {
        pending={target:lock,until:B.t+1.25,ammo:unit.racks};
      }
      if (pending && (B.t>pending.until || lock!==pending.target || !lock?.alive ||
          unit.inward || unit.racks!==pending.ammo || unit.cool2>0)) clearLaunch();
      if (pending) {h.alt=true; primary.classList.add('arming');}
      const pad=navigator.getGamepads?.()?.[0];
      const axis=i=>{const x=pad?.axes[i]||0;return Math.sign(x)*Math.pow(Math.max(0,Math.abs(x)-.11)/.89,1.4);};
      const down=i=>!!pad?.buttons[i]?.pressed;
      const fine=x=>Math.sign(x)*x*x;
      h.gas=braking?h.gas:cap(pressed('KeyW')+Math.max(0,thrust)-(pad?.buttons[6]?.value||0),-1,1);
      h.turn=cap(fine(sx)+bank+pressed('KeyD')-pressed('KeyA')+axis(0),-1,1);
      h.climb=cap(h.climb+fine(sy)+climb+axis(1),-1,1);
      // Hands off for a moment: a phone pilot is brought back to level flight.
      if(h.climb || !touch){idle=B.t;} else if(B.t-idle>.9)h.pitch-=cap(h.pitch,-.006,.006);
      h.yawTrim=pressed('ArrowRight')-pressed('ArrowLeft')+Number(down(5))-Number(down(4));
      h.level=keys.has('KeyR')||down(11)||performance.now()<levelUntil;
      h.boost=(h.boost||down(7)) && h.gas>=0;
      h.alt||=down(0);h.flare||=down(1)||down(10);
      if((down(14)||down(15))&&!padSwap)h.swap=down(14)?-1:1;
      padSwap=down(14)||down(15);
      if(taps.has('track')||down(3)&&!padTrack)h.cycle=true;
      padTrack=down(3);
    }
    taps.clear();
    zoom=(unit.T.fighter ? keys.has('KeyZ') : shift)||!scope.hidden && scope.classList.contains('pressed');
  }
  /** what this fight is about, as places in the picture */
  function goals() {
    const o=B.ops;
    if(!o)return [];
    if(o.mission) {
      const L=[], p=o.mission.phases[o.stage], m=o.mark;
      if(o.goal)L.push({x:o.goal.x,z:o.goal.z,label:'ABC'[o.zones.indexOf(o.goal)]+' 区',color:'#ffe376',r:o.goal.r});
      if(m?.alive && m!==unit) {
        if(m.team===unit.team)L.push({x:m.x,z:m.z,label:p.kind==='escort'?'护送':'保护',color:'#8fd8ff',y:m.y});
        else {
          // A contact that is off the plot is marked where it was last seen.
          const s=visible(m,unit.team)&&!m.hid?m:lastSeen(B,m);
          if(s)L.push({x:s.x,z:s.z,label:s===m?'目标':'最后发现',color:'#ff9a75',y:m.T.alt0||0});
        }
      }
      return L;
    }
    const open=o.zones.map((z,i)=>({x:z.x,z:z.z,label:POSTS[i]+' 点',color:z.owner<0?'#f6f0d3':z.owner===unit.team?'#75d6ff':'#ff8f72',r:z.r,own:z.owner===unit.team}));
    return open.filter(z=>!z.own).sort((a,b)=>Math.hypot(a.x-unit.x,a.z-unit.z)-Math.hypot(b.x-unit.x,b.z-unit.z)).slice(0,1);
  }
  function waypoints(u) {
    const L=goals(), W=innerWidth, H=innerHeight, cam=game().cam;
    ways.forEach((e,i)=>{
      const w=L[i];
      const d=w && Math.hypot(w.x-u.x,w.z-u.z);
      // In the air the sky over a zone is wide. Inside it, or with a lock, the mark only clutters.
      e.hidden=!w || u.T.fighter && !!w.r && (d<w.r || !!u.hand.lock);
      if(e.hidden)return;
      v.set(w.x,w.y??(u.T.plane?u.T.alt0:Math.max(0,B.f.ground(w.x,w.z))+.55),w.z).project(cam);
      const behind=v.z>1;
      let x=v.x*(behind?-1:1), y=v.y*(behind?-1:1);
      const out=behind || Math.abs(x)>.86 || Math.abs(y)>.62;
      if(out) {
        // Off the picture: an arrow on the rim that says which way to turn.
        if(behind) y=Math.min(y,-.2);
        const k=Math.max(Math.abs(x)/.80,Math.abs(y)/.52)||1;x/=k;y/=k;
      }
      e.style.transform='translate('+((.5+.5*x)*W).toFixed(1)+'px,'+((.5-.5*y)*H).toFixed(1)+'px)';
      e.style.color=w.color;
      e.classList.toggle('out',out);
      e.style.opacity=!out && Math.abs(x)*W<90 && Math.abs(y)*H<60 ? .45 : 1;
      e.firstElementChild.style.transform=out?'rotate('+Math.atan2(x*W,y*H).toFixed(2)+'rad)':'';
      put(e.lastElementChild,w.r && d<w.r?'':u.T.fighter||u.T.mast?lengthText(d,u.T.mast?'sea':'air'):d.toFixed(0));
    });
  }
  function radar(u,yaw) {
    if(B.t<radarAt) return;
    radarAt=B.t+.075;
    const jet=u.T.fighter;
    ctx.clearRect(0,0,180,180);ctx.save();ctx.translate(90,jet?104:90);
    ctx.lineWidth=1.3;ctx.strokeStyle='#fbf1cb52';
    if(jet) {
      // A square plate with the field of view, the aircraft low in the middle.
      ctx.strokeStyle='#d8f6ffa0';ctx.setLineDash([4,5]);ctx.lineWidth=1.6;
      ctx.beginPath();ctx.moveTo(-92,-92);ctx.lineTo(0,0);ctx.lineTo(92,-92);ctx.stroke();ctx.setLineDash([]);
    } else {
    for (const r of [41,83]) {ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();}
    ctx.fillStyle='#fed66322';ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,83,-2.39,-.75);ctx.fill();
    }
    const s=Math.sin(yaw),c=Math.cos(yaw),scale=u.T.radar ? 79/radarRange(u,B.t) : u.air?3.65:u.T.mast?79/u.T.mast:6;
    // Where the hull points, against the direction of the sight.
    if(!u.man && !u.air) {
      ctx.save();ctx.rotate(u.a-yaw);ctx.strokeStyle='#fff4c8a8';ctx.lineWidth=2;
      ctx.strokeRect(-7,-12,14,24);ctx.beginPath();ctx.moveTo(-7,-12);ctx.lineTo(0,-19);ctx.lineTo(7,-12);ctx.stroke();ctx.restore();
    }
    for(const w of goals()) {
      const x=w.x-u.x,z=w.z-u.z,k=Math.min(scale,76/(Math.hypot(x,z)||1));
      ctx.save();ctx.translate((c*z-s*x)*k,-(c*x+s*z)*k);ctx.rotate(Math.PI/4);
      ctx.strokeStyle=w.color;ctx.lineWidth=3;ctx.strokeRect(-6,-6,12,12);ctx.restore();
    }
    for (const shot of B.shots) {
      if (shot.team===u.team || shot.tgt!==u) continue;
      const x=shot.x-u.x,z=shot.z-u.z,k=Math.min(scale,79/(Math.hypot(x,z)||1));
      ctx.fillStyle='#ffb044';ctx.fillRect((c*z-s*x)*k-3,-(c*x+s*z)*k-3,6,6);
    }
    for(const t of B.units) {
      if(t===u || !t.alive || t.hid || !visible(t,u.team))continue;
      const x=t.x-u.x,z=t.z-u.z,k=Math.min(scale,79/(Math.hypot(x,z)||1));
      if(t.faint && t.team!==u.team) {
        ctx.strokeStyle='#ffd76a';ctx.lineWidth=2;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo((c*z-s*x)*k,-(c*x+s*z)*k);ctx.stroke();ctx.setLineDash([]);
        continue;
      }
      ctx.fillStyle=t.team===u.team?'#81d2ff':t===u.hand.lock?'#ffdd4b':'#ff8468';
      const r=t.man?2.5:t===u.hand.lock?6:4.4;
      ctx.beginPath();ctx.arc((c*z-s*x)*k,-(c*x+s*z)*k,r,0,Math.PI*2);ctx.fill();
    }
    ctx.fillStyle='#fff4c8';ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(6,8);ctx.lineTo(0,5);ctx.lineTo(-6,8);ctx.fill();ctx.restore();
  }
  /** how far the weapon in hand carries against this target */
  function reach(u,t) {
    const T=u.T;
    if(u.man)return (u.hand.alt?u.snipe?MAN.snipe.max:u.mort?MAN.mortar.max:u.sam?MAN.sam.max:u.tube?MAN.rocket.max:MAN.range:MAN.range).toFixed(1);
    return ((t.air && T.up) || (T.ship && u.hand.alt ? T.lock : T.range[1])).toFixed(1);
  }
  function label(button,caption,cd,ammo) {
    if(unit.T.fighter||unit.T.mast) {
      const cooling=cd>.05;
      const count=ammo==null?'':String(ammo).padStart(2,'0');
      const display=count;
      put(button,display);
      if(!cooling) button.span=0; else if(!(button.span>=cd)) button.span=cd;
      button.style.setProperty('--load',cooling?(1-cd/button.span).toFixed(3):'1');
      button.setAttribute('aria-label',caption+' '+display);
      button.title=caption+({trigger:'（空格）',counter:'（F）'}[button.id]||'');
      button.classList.toggle('waiting',cooling||ammo===0);
      return;
    }
    // The bar fills while it reloads; only what can run out is counted.
    put(button,ammo==null?'':String(Math.max(0,ammo)));
    if(button.title!==caption){button.title=caption;button.setAttribute('aria-label',caption);}
    const waiting=cd>.05;
    if(!waiting) button.span=0; else if(!(button.span>=cd)) button.span=cd;
    button.style.setProperty('--load',waiting?(1-cd/button.span).toFixed(3):'1');
    button.classList.toggle('waiting',waiting||ammo===0);
  }
  function sync() {
    if(!active) {entry.hidden=!enabled() || !ready() || !game()?.battle?.units.some(u=>controllable(u,game().me));return;}
    if(B.over || unit?.alive && !unit.hand) {leave();return;}
    if(!unit.alive) {handover();if(!active)return;}
    const u=unit,h=u.hand,t=h.lock,T=u.T;
    let contact=t;
    if(h.alt || h.fire || h.flare) {
      const cooldown=T.mast?(h.alt&&!T.carrier||T.carrier&&h.fire?(T.carrier?u.cool:u.cool2):0):h.alt?(T.alt?.shared?Math.max(u.cool,u.cool2):u.cool2):h.fire?u.cool:T.torpedo?u.tubeCD:0;
      const msg=h.flare && T.flares && !u.flares?'诱饵已用尽':
        h.alt && !weapons[1] && !T.fighter?'未配备副武器':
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
    put(hp,T.fighter||T.mast?Math.ceil(100*u.hp/u.max)+'%':Math.ceil(u.hp)+' / '+Math.ceil(u.max));
    life.style.transform='scaleX('+cap(u.hp/u.max,0,1)+')';
    if(u.hp<lastHP) {shell.classList.remove('hurt'); void shell.offsetWidth;shell.classList.add('hurt');}
    lastHP=u.hp;
    // Confirmation of one's own hits, and a stronger one for a kill.
    if(u.kills>kills || h.hitAt>hitAt) {
      const kind=u.kills>kills?'killed':'struck';
      visor.classList.remove('struck','killed');void visor.offsetWidth;visor.classList.add(kind);
      kills=u.kills;hitAt=h.hitAt??hitAt;
    }
    const heading=((Math.round(u.a*180/Math.PI)+90)%360+360)%360;
    put(motion,u.air?'↕ '+u.y.toFixed(1):u.man?'':heading+'°');
    const flight=wing && ({launch:'正在起飞',attack:'攻击中',return:'返航中',land:'正在降落'})[wing.phase];
    let message=flight || h.reason || (t?.alive?'锁定 · '+name(t):'');
    if (T.fighter) {
      contact=drawFlight(game(),u,threat,nose) || t;
      filmTarget=contact?.alive && contact.air && visible(contact,u.team)?contact:null;
      portrait.hidden=!filmTarget;
      if(filmTarget)put(portrait.lastElementChild,name(filmTarget)+'  '+Math.ceil(100*filmTarget.hp/filmTarget.max)+'%');
      shell.classList.toggle('boosting',u.boosting);
      if(u.boosting && !burned)game().audio?.play('jet',null,null,{v:.4,rate:1.25});
      burned=u.boosting;
      shell.classList.toggle('locked',!!t && u.tracking===t && u.acquired>=seekTime(u,t));
      // An empty tank puts the lever back to cruise.
      if(u.cooling && thrust>.5 && leverId==null)thrust=0;
      const at=h.boost?Math.max(.62,thrust):h.gas<-.42?Math.min(-.62,thrust):thrust;
      lever.style.setProperty('--at',at.toFixed(3));
      lever.style.setProperty('--fuel',u.reserve.toFixed(3));
      lever.classList.toggle('waiting',!!u.cooling);
      lever.classList.toggle('burning',!!u.boosting);
      lever.classList.toggle('braking',h.gas<-.42);
      lever.setAttribute('aria-valuenow',Math.round(at*100));
      const arm=armOf(u);
      put(rails.children[1].firstElementChild,arm.name);
      put(rails.children[1].lastElementChild,arm.tag+' '+T.arms.map((a,i)=>i===u.pick?'●':left(u,i)?'○':'·').join(''));
      // A radar that has a hold on this aircraft, before anything is in the air.
      const hunter=B.veh.find(e=>e.alive && e.team!==u.team && e.T.fighter && e.tracking===u && e.acquired>=seekTime(e,u)*.6);
      shell.classList.toggle('painted',!!hunter||inbound);
      if(watched && !hunter && !inbound && u.boosting){hint='已摆脱锁定';hintUntil=B.t+1.4;}
      watched=!!hunter;
      message=u.evadedUntil>B.t?'已摆脱导弹':h.alt && !u.tracking?h.reason:hunter?u.cooling?'转向规避':'加推力摆脱':'';
    }
    if (T.mast) {
      contact=drawSea(game(),u);
      filmTarget=contact?.alive && visible(contact,u.team) && !contact.faint?contact:null;
      portrait.hidden=!filmTarget;
      if(filmTarget)put(portrait.lastElementChild,name(filmTarget)+'  '+Math.ceil(100*filmTarget.hp/filmTarget.max)+'%');
      put(motion,heading+'°');
      emcon.classList.toggle('pressed',!!u.emit);emcon.setAttribute('aria-pressed',!!u.emit);
      if(T.arms) {
        const arm=armOf(u);
        put(rails.children[1].firstElementChild,arm.name);
        put(rails.children[1].lastElementChild,lengthText(seaRange(u),'sea'));
        const far=contact?Math.hypot(contact.x-u.x,contact.z-u.z):1e9;
        shell.classList.toggle('locked',!!contact && !contact.faint && far<=seaRange(u) && u.cool2<=0 && u.racks>0);
      } else {
        if(T.wingOptions){put(rails.children[1].firstElementChild,u.wing==='j15t'?'歼-15T':'歼-35');put(rails.children[1].lastElementChild,'舰载机');}
        shell.classList.toggle('locked',!!contact && !contact.faint && u.cool<=0);
      }
      if(!flight){message=h.noticeUntil>B.t?h.notice:'';emcon.classList.toggle('call',!u.emit && !contact && B.t>4);}
    }
    if (!T.mast && !message && h.noticeUntil>B.t) message=h.notice;
    if (hintUntil>B.t) message=hint;
    if (u.inward) message='接近边界 · 自动转向';
    if (inbound) {
      message=threat.kind==='torpedo'?'鱼雷来袭':'导弹来袭';
      if (T.fighter) {
        message=nearest<=22 && u.flares && B.t-u.flareT>=1.6?'放诱饵':(drawFlight.side<0?'向左':'向右')+'急转';
        if(ready() && B.t>=warningAt) {
          game().audio?.alarm(nearest<9);
          warningAt=B.t+(nearest<9?.23:.62);
        }
      }
    }
    if (inbound && T.mast) {
      const n=B.shots.filter(s=>s.asm && s.tgt===u && s.team!==u.team && !s.fooled && !s.down).length;
      if(n)message=nearest<15 && u.flares?'放干扰弹':'导弹 ×'+n;
      if(ready() && B.t>=warningAt){game().audio?.alarm(nearest<14);warningAt=B.t+(nearest<14?.34:1.1);}
    }
    put(status,message);
    status.classList.toggle('danger',inbound);
    marker.hidden=!contact?.alive || T.fighter || T.mast;
    if(!marker.hidden) {
      const t=contact;
      v.set(t.x,B.mid(t),t.z).project(game().cam);
      marker.hidden=v.z>1 || v.z< -1 || Math.abs(v.x)>1 || Math.abs(v.y)>1;
      marker.style.left=(50+50*v.x)+'%'; marker.style.top=(50-50*v.y)+'%';
      put(targetName,(t.spotted>B.t?'已标定 · ':'')+name(t)+' '+Math.ceil(100*t.hp/t.max)+'%\n'+Math.hypot(t.x-u.x,t.z-u.z).toFixed(1)+' / '+reach(u,t));
    }
    radar(u,T.plane?u.a:h.yaw);
    waypoints(u);
    if(T.fighter||T.mast&&!T.carrier)label(primary,armOf(u).name,u.cool2,u.racks);
    else label(primary,flight||weapons[0],u.cool,T.carrier?u.wingAmmo:null);
    if(weapons[1]){
      const ammo=u.pilot?u.drone:weapons[1]==='手榴弹'?u.gren:T.racks?u.racks:null;
      const cd=u.man?u.pilot ? Math.max(0,-(u.up_||0)) : u.mort?u.mload : u.tube||u.sam||u.snipe?u.load:u.gload :
        T.alt?.shared?Math.max(u.cool,u.cool2):u.cool2;
      if(T.mast)label(secondary,T.torpedo?'舰炮 · 雷'+u.tubes:weapons[1],u.cool);else label(secondary,weapons[1],cd,ammo);
    }
    if(T.flares) {
      label(flare,T.mast?'干扰弹':'诱饵',u.flareT+1.6-B.t,u.flares);
      flare.classList.toggle('urgent',(T.mast?nearest<15:!!T.fighter && nearest<=22) && u.flares>0 && B.t-u.flareT>=1.6);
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
    if(b===scope) {scope.classList.toggle('pressed');e.preventDefault();return;}
    if(e.target.closest('#throttle')) {leverId=id;push(e);e.preventDefault();e.target.setPointerCapture?.(id);return;}
    if(b===primary && (unit.T.fighter||unit.T.mast&&!rails.classList.contains('single')&&!rails.hidden)) {
      // A tap or a hold fires. A sideways flick brings the next missile up.
      flick={id,x:e.clientX,t:performance.now()};
      e.preventDefault();e.target.setPointerCapture?.(id);return;
    }
    if(b) {
      presses.set(id,b.dataset.trigger);
      // The thumb on the trigger also aims: slide it to turn the view.
      if(e.pointerType!=='mouse' && b.parentElement.id==='pilotWeapons' && !unit.T.plane && !unit.T.mast)aimers.set(id,[e.clientX,e.clientY,false]);
    }
    else if(e.target.closest('#stick')) {
      // A double tap on the stick levels an aircraft.
      if(e.timeStamp-lastPad<320){levelUntil=performance.now()+420;tilt.centre();}
      lastPad=e.timeStamp;joy=id;pad(e);
    }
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
    if(e.pointerId===leverId) {push(e);return;}
    if(e.pointerId===flick?.id) {
      const dx=e.clientX-flick.x;
      if(Math.abs(dx)>28){taps.add(dx>0?'next':'prev');flick=null;}
      return;
    }
    const hold=aimers.get(e.pointerId);
    if(hold) {
      const dx=e.clientX-hold[0],dy=e.clientY-hold[1];
      if(!hold[2] && Math.hypot(dx,dy)<9)return;
      if(hold[2]) {moveX+=dx;moveY+=dy;}
      hold[0]=e.clientX;hold[1]=e.clientY;hold[2]=true;return;
    }
    if(document.pointerLockElement===sight) {moveX+=e.movementX;moveY+=e.movementY;}
    else if(e.pointerId===look) {
      moveX+=e.clientX-dragX;moveY+=e.clientY-dragY;dragX=e.clientX;dragY=e.clientY;
    }
  });
  function up(e) {
    if(!active)return;
    const id=e.pointerId;
    if(flick?.id===id){if(e.type==='pointerup')taps.add('fire');flick=null;}
    presses.delete(id); aimers.delete(id);
    if(id===leverId) {leverId=null;if(thrust<0)thrust=0;}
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
    if (!['KeyV','Escape','Tab','Space','KeyQ','KeyF','KeyE','KeyW','KeyA','KeyS','KeyD',
      'ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','KeyR','KeyT','KeyZ'].includes(e.code)) return;
    e.stopImmediatePropagation();e.preventDefault();
    if(e.repeat)return;
    if(e.code==='KeyV' || e.code==='Escape') active?leave():begin();
    else if(e.code==='Tab')begin(true);
    else {
      keys.add(e.code);
      const action={Space:'fire',KeyQ:'alt',KeyF:'flare',KeyT:'track',KeyR:'radar'}[e.code];
      if(action)taps.add(action);
    }
  },true);
  window.addEventListener('keyup',e=>keys.delete(e.code),true);
  entry.onclick=()=>begin();
  viewMode.onclick=()=>{
    place(seat+1);wish=seat;
    try{localStorage.setItem('tw-nose',seat);}catch{}
    if(unit?.T.fighter){game().chase=!nose;hint=SEATS[seat];hintUntil=B.t+1.8;}
  };
  tiltKey.onclick=()=>tilting(!tilt.on);
  $('#giveBack').onclick=()=>leave();
  $('#nextUnit').onclick=()=>begin(true);
  return {sync,input,leave,film,get active(){return !!active;},get cockpitNear(){
    if(!nose || !unit)return undefined;
    if(unit.T.fighter)return .025*unit.T.size;
    if(unit.T.mast && game()?.vis?.get(unit.id)?.inBridge)return .004*unit.T.size;
    return undefined;
  }};
}
