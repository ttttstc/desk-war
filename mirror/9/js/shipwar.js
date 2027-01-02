// Missile-age fleet action. A ship that radiates sees far and is heard even
// farther. Salvos are launched together so that they arrive together; the
// defence answers in layers: area missiles, jamming clouds, close-in guns.
// All figures are game values, whatever a real system may do.
import * as SM from './same.js';
import { choose } from './arms.js';

const dist=(a,b)=>SM.hypot(a.x-b.x,a.z-b.z);
const wrap=a=>SM.atan2(SM.sin(a),SM.cos(a));
const cap=(v,m)=>Math.min(m,Math.max(-m,v));

/* reach: share of the ship's fire control range. horizon: how far off a defender
   can first engage it. hard: how well area missiles do against it. fooled: how
   readily it follows a decoy. sprint: speed of the last stretch. */
const kinds={
  skim: {tag:'掠海',  reach:1,   v:5.6, cruise:.3, horizon:17,hard:1,  fooled:.5, dmg:45},
  fast: {tag:'超音速',reach:.95,v:10.5,cruise:.42,horizon:25,hard:.66,fooled:.38,dmg:58},
  hyper:{tag:'高超',  reach:1.25,v:17,  cruise:13, horizon:44,hard:.34,fooled:.12,dmg:96}
};
// Every type keeps the habit it is known for: the long subsonic cruise with a
// supersonic end, the stealthy one that is seen late, the one that only is fast.
const missiles={
  '鹰击-18A':['skim',{tag:'亚超结合',reach:1.05,v:5.8,sprint:11.5,hard:.86,dmg:50}],
  '鹰击-17':['hyper',{tag:'滑翔机动',reach:1.2,v:15,cruise:8,horizon:38,hard:.5,dmg:66,weave:1}],
  '鹰击-20':['hyper',{tag:'高抛俯冲',reach:1.3,v:18,cruise:19,horizon:50,hard:.4,dmg:84}],
  '鹰击-12A':['fast',{dmg:62}],
  '鹰击-83':['skim',{reach:.88}],
  '战斧 Va':['skim',{tag:'远程掠海',reach:1.2,v:5.1,dmg:54}],
  '标准-6':['fast',{tag:'弹道俯冲',reach:.92,v:12.5,cruise:6,horizon:30,dmg:50}],
  'NSM':['skim',{tag:'隐身掠海',reach:.92,v:5.4,horizon:13,hard:.88,fooled:.34,dmg:40}],
  '17 式':['skim',{reach:1,v:5.8,hard:.94,fooled:.4}],
  '飞鱼 MM40':['skim',{reach:.95,cruise:.2,horizon:15}],
  '鱼叉':['skim',{reach:.88,dmg:47}],
  'RBS-15':['skim',{reach:1.02,dmg:48}],
  '天王星':['skim',{reach:.88,dmg:42}],
  '缟玛瑙':['fast',{reach:1,dmg:64}],
  '锆石':['hyper',{reach:1.3,dmg:88}]
};
const load={
  nanchang:['鹰击-18A','鹰击-17','鹰击-20'], kunming:['鹰击-18A','鹰击-12A'], yueyang:['鹰击-83'],
  maya:['17 式','标准-6'], mogami:['17 式'], burke:['战斧 Va','标准-6'], freedom:['NSM'],
  gorshkov:['缟玛瑙','锆石'], ster:['天王星'], daring:['NSM'], duke:['NSM'],
  horizon:['飞鱼 MM40'], lafayette:['飞鱼 MM40'], sachsen:['鱼叉','NSM'], braunschweig:['RBS-15']
};
/* Interceptors. free: homes by itself and needs no fire control channel. */
const interceptors={
  '海红旗-9B':{reach:36,v:18,p:.56,reload:1.6},   '海红旗-16':{reach:24,v:16.5,p:.52,reload:1.9},
  '海红旗-10':{reach:13,v:15,p:.54,reload:1.2,free:1},
  '标准-2':{reach:34,v:17.5,p:.55,reload:1.6},    '改进型海麻雀':{reach:18,v:16.5,p:.56,reload:1.3},
  '海拉姆':{reach:12,v:15.5,p:.54,reload:1.3,free:1}, '拉姆':{reach:12,v:15.5,p:.54,reload:1.3,free:1},
  '紫菀-30':{reach:35,v:18.5,p:.59,reload:1.6},   '紫菀-15':{reach:17,v:17,p:.58,reload:1.3},
  '海受体':{reach:18,v:16,p:.55,reload:1.5},      '响尾蛇':{reach:12,v:15,p:.47,reload:2},
  '9M96E':{reach:32,v:17.5,p:.54,reload:1.7},     '9M100':{reach:13,v:15.5,p:.52,reload:1.3,free:1},
  '匕首':{reach:13,v:15,p:.48,reload:1.8}
};
// The layers of each class with the rounds in them, targets at a time, and the gun for the last moment.
const shield={
  nanchang:[[['海红旗-9B',22],['海红旗-10',18]],4,'1130 近防炮'], kunming:[[['海红旗-9B',18],['海红旗-10',14]],4,'1130 近防炮'],
  yueyang:[[['海红旗-16',17]],3,'1130 近防炮'], maya:[[['标准-2',20],['改进型海麻雀',16]],4,'密集阵'], mogami:[[['海拉姆',15]],2,'海拉姆'],
  burke:[[['标准-2',20],['改进型海麻雀',16]],4,'密集阵'], freedom:[[['拉姆',14]],2,'57 毫米炮'],
  gorshkov:[[['9M96E',16],['9M100',14]],3,'佩刀近防炮'], ster:[[['9M96E',13]],2,'AK-630M'],
  daring:[[['紫菀-30',16],['紫菀-15',14]],4,'密集阵'], duke:[[['海受体',17]],2,'30 毫米炮'],
  horizon:[[['紫菀-30',16],['紫菀-15',12]],4,'76 毫米炮'], lafayette:[[['响尾蛇',11]],2,'100 毫米炮'],
  sachsen:[[['标准-2',18],['改进型海麻雀',18]],4,'拉姆'], braunschweig:[[['拉姆',15]],2,'27 毫米炮'],
  fujian:[[['海红旗-10',16]],2,'1130 近防炮'], shandong:[[['海红旗-10',14]],2,'1130 近防炮'],
  ford:[[['改进型海麻雀',14]],2,'密集阵'], lincoln:[[['改进型海麻雀',12]],2,'密集阵'], queen:[[],0,'密集阵'],
  gaulle:[[['紫菀-15',12]],2,'20 毫米炮'], kuznetsov:[[['匕首',14]],2,'嘎什坦'], kaga:[[['海拉姆',10]],2,'密集阵']
};
export const defences=id=>({sams:shield[id][0].map(([name,count])=>({name,count,...interceptors[name]})),channels:shield[id][1],ciws:shield[id][2]});
const magazine={nanchang:28,kunming:24,burke:26,maya:24,daring:16,horizon:24,sachsen:20,
  yueyang:14,mogami:14,ster:14,duke:12,lafayette:12,braunschweig:12,freedom:12};
export function battery(id,heavy) {
  const L=load[id].map((name,i)=>{
    const [kind,own]=missiles[name],k={...kinds[kind],...own}, big=kind==='hyper';
    return {kind:'missile',name,family:kind,...k,n:big?2:kind==='fast'?2:heavy?4:2,
      count:big?(id==='nanchang'?3:6):i?8:kind==='fast'?16:magazine[id], gap:kind==='skim'?.34:.5, splash:.4,
      reload:big?46:kind==='fast'?36:heavy?32:28, life:big?16:30};
  });
  return {arms:L,...defences(id)};
}
/** air-launched from a carrier's fighter */
const winged={...kinds.skim,name:'空射反舰弹',n:2,splash:.4,life:16,dmg:44,hard:.8,horizon:15};
const slung={j35:'鹰击-83K',j15t:'鹰击-15',j15:'鹰击-83K',fa18e:'LRASM',f35c:'JSM',su33:'Kh-31A',rafalem:'飞鱼 AM39'};
export const wingArm=(u,type=u.wing||u.T.carrier)=>slung[type]||(u.type==='queen'?'长矛-3':'JSM');
/** how far a lookout sees without any radar: everything beyond is fought over the horizon */
export const SIGHT=20;
/** rounds left in all layers of the air defence */
export const shells=u=>(u.cells||[]).reduce((n,k)=>n+k,0);

/** Set a ship up for this kind of war */
export function commission(u) {
  u.tubes=u.T.torpedo?.count||0;u.wingAmmo=u.T.wingAmmo||0;
  u.emit=false; u.cells=(u.T.sams||[]).map(l=>l.count); u.samCool=(u.T.sams||[]).map(()=>0); u.guiding=0; u.faint=false; u.heard=-99;
  if(u.T.arms){u.pick=0;u.stores=u.T.arms.map(a=>({racks:a.count,cool:0}));u.racks=u.stores[0].racks;u.cool2=2+u.phase*.3;}
}
export const seaRange=(u,arm=u.T.arms?.[u.pick||0])=>u.T.lock*(arm?.reach||1);
/** an open contact can be fired at; a faint one is only a bearing on somebody's radar */
export const plotted=t=>!t.T.mast || t.tracked && !t.faint;

export function seaSweep(B) {
  if(B.t<(B.nextSweep||0))return;
  B.nextSweep=B.t+.24;
  const ships=B.veh.filter(u=>u.alive && u.T.ship);
  for(const t of ships) {
    let seen=false,faint=false;
    for(const u of ships) {
      if(u.team===t.team)continue;
      const d=dist(u,t);
      // Lookouts, the ship's radar, and early warning from a carrier's deck.
      if(d<SIGHT || u.emit && d<u.T.mast || u.T.carrier && B.t>6 && d<u.T.mast) {seen=true;break;}
      if(t.emit && d<u.T.mast*1.7)faint=true;
      if(t.loud>B.t && d<80)faint=true;
    }
    const fx=B.ops?.effects[1-t.team];
    if(fx?.id==='scan' && B.t<fx.until || t.spotted>B.t)seen=true;
    if(t.screened)seen=faint=false;
    t.tracked=seen||faint;t.faint=!seen&&faint;t.linked=false;
    if(seen && !t.found){t.found=true;B.emit('contact',{u:t});}
    if(seen)t.seen={x:t.x,z:t.z,vx:SM.cos(t.a)*t.v,vz:SM.sin(t.a)*t.v,t:B.t,n:0};
  }
}

// ---- launching ----
/** a carrier that has lost its last escort has nobody left to put out its fires */
const alone=(B,t)=>t.T?.carrier && !B.veh.some(m=>m.alive && m.team===t.team && m.T.ship && !m.T.carrier);
export function launchAsm(B,u,t,g,k=0,air=null) {
  const from=air||u, side=k%2?1:-1, l=(k%4<2?.27:-.2)*u.T.size, c=SM.cos(u.a),s=SM.sin(u.a);
  const x=air?air.x:u.x+c*l-s*side*.05,y=air?air.y-.06:u.y+.16,z=air?air.z:u.z+s*l+c*side*.05;
  B.naval&&B.naval.fired[u.team]++;
  B.shots.push({id:++B.uid,kind:'missile',asm:1,name:g.name,family:g.family||'skim',sprint:g.sprint||0,weave:g.weave||0,x,y,z,
    vx:air?air.dx*air.speed:c*.1,vy:air?-.4:3.4,vz:air?air.dz*air.speed:s*.1,vls:!air,g:0,v:g.v,air:1,
    tgt:t,tx:t.x,ty:.2,tz:t.z,dmg:g.dmg*(alone(B,t)?2:1),splash:g.splash,team:u.team,by:u,life:g.life,age:air?1.2:0,
    cruise:g.cruise,horizon:g.horizon,hard:g.hard,seduce:g.fooled,fan:(k-(g.n-1)/2)*(B.rand()<.5?-1:1),far:Math.max(8,dist(from,t)),eng:0});
  B.emit('launch',{u,x,y,z,missile:1,k,side:0,sortie:!!air,asm:1});
}
function fire(B,u,t,g,delay=0) {
  const n=Math.min(u.racks,g.n);
  u.racks-=n;u.cool2=u.racks?g.reload*(.94+B.rand()*.12):0;
  u.loud=B.t+delay+n*g.gap+5;
  B.emit('salvo',{u,t,g,n});
  for(let k=0;k<n;k++)B.queue.push({t:delay+k*g.gap,f:()=>{
    if(!u.alive || B.over)return;
    const e=t.alive?t:nearest(B,u,o=>plotted(o));
    if(e)launchAsm(B,u,e,g,k);
  }});
}
const nearest=(B,u,ok)=>{
  let best=null,q=1e9;
  for(const e of B.veh)if(e.alive && e.T.ship && e.team!==u.team && !e.screened && ok(e)){const d=dist(u,e);if(d<q){q=d;best=e;}}
  return best;
};
function reloads(u,dt) {
  if(!u.stores)return;
  u.stores.forEach((s,i)=>{if(i!==u.pick){s.cool-=dt;}});

}
/** one ship's offensive missiles, for the player and for the computer */
export function strike(B,u,t,dt) {
  const T=u.T,h=u.hand;
  reloads(u,dt);
  if(!T.arms || B.over)return;
  const fleet=B.strikes||=[null,null], S=fleet[u.team];
  if(h) {
    const n=T.arms.length;
    if(h.swap){choose(u,(u.pick+h.swap+n)%n);h.swap=0;}
    const g=T.arms[u.pick];
    const far=t?.T.ship?dist(u,t):Infinity;
    if(!t?.T.ship)h.reason='寻找目标';
    else if(!plotted(t))h.reason='只有电磁信号 · 开雷达或靠近';
    else if(far>seaRange(u))h.reason='超出 '+g.name+' 射程';
    else if(!u.racks)h.reason='该型弹药耗尽';
    else h.reason='火控就绪';
    if(!h.alt || u.cool2>0 || !u.racks || far>seaRange(u) || far<2.5 || !plotted(t))return;
    // The rest of the squadron joins a salvo that the flagship opens.
    fleet[u.team]={end:B.t+3.4,tgt:t,at:B.t+far/g.v,lead:u};
    fire(B,u,t,g);
    return;
  }
  if(u.order?.kind==='move' && !u.order.adv && !(S && B.t<S.end))return;
  const wit=B.wit(u.team), join=wit && S && B.t<S.end && S.tgt.alive && plotted(S.tgt)?S.tgt:null;
  const goal=join||t;
  if(!goal?.alive || !goal.T.ship || !plotted(goal))return;
  const d=dist(u,goal);
  if(B.t>=(u.sort||0)) {
    // Keep the rare fast ones for the ships that matter.
    u.sort=B.t+1;
    let best=u.pick,score=1e9;
    T.arms.forEach((a,i)=>{
      const have=i===u.pick?u.racks:u.stores[i].racks,cool=i===u.pick?u.cool2:u.stores[i].cool;
      const q=(!have?200:cool<=1?0:50)+(d>seaRange(u,a)*.96?30:0)+(a.family==='skim'?4:goal.T.carrier||goal.T.role==='line'||goal.T.cost>=14?0:8)+i*.1;
      if(q<score){score=q;best=i;}
    });
    choose(u,best);
  }
  const g=T.arms[u.pick];
  if(!u.racks || u.cool2>0 || d>seaRange(u)*.97 || d<2.5)return;
  if(join) {fire(B,u,goal,g,Math.max(0,Math.min(4,S.at-B.t-d/g.v)));return;}
  // A poor commander lets every ship fire for herself.
  if(!wit){
    u.wake||=B.t+4+B.rand()*5;
    if(B.t>=u.wake){u.wake=0;fire(B,u,goal,g);}
    return;
  }
  if(S && B.t<S.next)return;
  // Wait a little for the others: a lone missile is an easy catch.
  u.keen=u.keen>B.t-9?u.keen:B.t;
  const mates=B.veh.filter(m=>m.alive && m.team===u.team && m.T.arms && !m.hand && dist(m,goal)<=seaRange(m)*1.05);
  const ready=mates.filter(m=>m.racks && m.cool2<=.4).length;
  if(ready*2<mates.length+1 && B.t-u.keen<7)return;
  const time=Math.max(...mates.map(m=>dist(m,goal)/m.T.arms[m.pick].v));
  fleet[u.team]={end:B.t+(wit>1?4.5:3),next:B.t+(wit>1?4.5:6),tgt:goal,at:B.t+time,lead:u};
  fire(B,u,goal,g,Math.max(0,Math.min(4,time-d/g.v)));
}
export function wingStrike(B,j) {launchAsm(B,j.carrier,j.target,{...winged,name:wingArm(j.carrier,j.type)},j.fired,j);}

// ---- in flight ----
/** steering of an anti-ship missile; the common code moves it and finds the hit */
export function steerAsm(B,s,dt) {
  s.age+=dt;
  let t=s.tgt;
  if(t && !t.alive && !t.chaff) {
    const e=nearest(B,s.by,o=>plotted(o) && SM.hypot(o.x-s.tx,o.z-s.tz)<18);
    s.tgt=t=e;
  }
  if(t?.alive || t?.chaff && t.alive){s.tx=t.x;s.tz=t.z;s.ty=t.chaff?t.y:t.y+(t.T.carrier?.15:.1);}
  const dx=s.tx-s.x,dz=s.tz-s.z,d=SM.hypot(dx,dz)||1e-3;
  const top=s.sprint && s.age>3 && d<16?s.sprint:s.v;
  s.pace=s.sprint?Math.min(top,(s.pace||1.4)+dt*9):0;
  const v=Math.min(s.sprint?Math.max(s.v,s.pace):s.v,1.4+s.age*(s.family==='hyper'?5.5:4.4));
  let ux=dx/d,uz=dz/d,wy;
  if(s.age<.62 && s.vls) {
    // Cold out of the cell, then tipping over.
    s.vx+=(ux*.7-s.vx)*dt*2;s.vz+=(uz*.7-s.vz)*dt*2;s.vy+=(3.7-s.vy)*dt*3;
    return;
  }
  // The salvo spreads and closes from several sides.
  const bow=s.fan*.34*Math.min(1,Math.max(0,(d-6)/s.far));
  // A glider swings from side to side: what flies to meet it has to turn with it.
  const swing=s.weave && d>12?bow+.3*SM.sin(s.age*2.1+s.id):bow;
  const c=SM.cos(swing),n=SM.sin(swing);[ux,uz]=[ux*c-uz*n,ux*n+uz*c];
  // Bath toys stand higher than any mast: climb over in time, then fall steeply.
  let floor=0;
  if(s.family!=='hyper')for(const q of [0,.6,1.5,2.7,4.2,6,8,10])if(q<d-.8)floor=Math.max(floor,B.f.solid(s.x+ux*q,s.z+uz*q));
  const dive=s.family==='hyper'?d<15:floor<=.1 && d<Math.max(3.4,(s.y-s.ty)*1.2);
  if(dive)wy=(s.ty-s.y)/d*v*1.02;
  else {
    wy=cap((Math.max(0,floor)+(floor>.1?.45:0)+s.cruise-s.y)*(floor>.1?4.4:2.4),v*.8);
  }
  const flat=Math.sqrt(Math.max(.05,v*v-wy*wy)),k=Math.min(1,dt*(s.family==='hyper'?2.6:3.6)*(d<5?2.2:1));
  s.vx+=(ux*flat-s.vx)*k;s.vz+=(uz*flat-s.vz)*k;s.vy+=(wy-s.vy)*Math.min(1,dt*(dive?9:5));
}
/** an interceptor. true: it is spent */
export function steerSam(B,s,dt) {
  s.age+=dt;
  const t=s.tgt;
  if(!t || t.down || t.alive===false || t.asm && !B.shots.includes(t)) {
    // Its job is done by another: it burns out on its way.
    if(!s.idle){s.idle=1;s.life=Math.min(s.life,.5);release(s);}
    s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;
    return s.life<=0;
  }
  const v=Math.min(s.v,2+s.age*15), d=SM.hypot(t.x-s.x,t.y-s.y,t.z-s.z)||1e-3, w=d/Math.max(4,v);
  if(s.age<.24)s.vy+=(5-s.vy)*dt*8;
  else {
    const px=t.x+(t.vx||0)*w-s.x,py=t.y+(t.vy||0)*w-s.y,pz=t.z+(t.vz||0)*w-s.z,l=SM.hypot(px,py,pz)||1e-3,k=Math.min(1,dt*(5+s.age*9));
    s.vx+=(px/l*v-s.vx)*k;s.vy+=(py/l*v-s.vy)*k;s.vz+=(pz/l*v-s.vz)*k;
  }
  s.x+=s.vx*dt;s.y=Math.max(.06,s.y+s.vy*dt);s.z+=s.vz*dt;
  if(d<v*dt+.42) {
    release(s);
    if(B.rand()<s.p*(t.asm?t.hard:.8)) {
      if(t.asm){t.down=1;B.naval&&B.naval.stopped[s.team]++;B.emit('intercept',{x:t.x,y:t.y,z:t.z,by:s.by});}
      else {t.hp-=62;if(t.hp<=0){t.alive=false;t.fall=1;B.emit('jetdown',{jet:t});}else B.emit('intercept',{x:t.x,y:t.y,z:t.z,by:s.by});}
    } else B.emit('intercept',{x:s.x,y:s.y+.1,z:s.z,by:s.by,miss:1});
    return true;
  }
  if(s.life<=0){release(s);return true;}
  return false;
}
function release(s) {
  if(s.free===1)return;
  if(!s.free)s.by.guiding=Math.max(0,s.by.guiding-1);
  s.free=1;
  if(s.tgt)s.tgt.eng=Math.max(0,(s.tgt.eng||0)-1);
}

// ---- defence ----
export function defend(B,dt) {
  if(B.over)return;
  B.watch=(B.watch||0)-dt;
  for(const u of B.veh)if(u.cells)for(let i=0;i<u.cells.length;i++)if(u.samCool[i]>0)u.samCool[i]-=dt;
  if(B.watch>0)return;
  B.watch=.12;
  const raid=B.shots.filter(s=>s.asm && !s.down), ships=B.veh.filter(u=>u.alive && u.T.ship);
  for(const u of ships) {
    // The computer's ships light up when something is on its way to them.
    if(!u.hand)u.emit=posture(B,u,raid);
    const L=u.T.sams||[], S=L.length>0, out=S?L[0].reach:0, hurt=u.hp<u.max*.35;
    let inbound=null,close=1e9;
    const list=[];
    for(const s of raid) {
      if(s.team===u.team)continue;
      const d=SM.hypot(s.x-u.x,s.z-u.z);
      if(s.tgt===u && d<close){close=d;inbound=s;}
      if(S && d<out && d<s.horizon*(u.emit||u.T.carrier?1:.6) && (s.age>1.1) && s.eng<(d<9?2:1))list.push([d-(s.tgt===u?7:0),s]);
    }
    if(S)for(const j of B.jets)if(j.alive && j.carrier && j.team!==u.team && j.phase!=='launch' && (j.eng||0)<1){
      const d=SM.hypot(j.x-u.x,j.z-u.z);if(d<out*.9*(j.sig||1) && (u.emit||u.T.carrier||d<16))list.push([d+6,j]);
    }
    if(!u.hand && inbound && close<13 && u.flares>0 && B.t-u.flareT>4)chaff(B,u);
    if(!S || !list.length)continue;
    list.sort((a,b)=>a[0]-b[0]);
    const t=list[0][1],gap=SM.hypot(t.x-u.x,t.z-u.z),busy=u.guiding>=u.T.channels-(hurt?1:0);
    // The long arm takes what is far off, the short one what came through.
    const can=i=>u.cells[i]>0 && u.samCool[i]<=0 && gap<L[i].reach && (L[i].free || !busy);
    const inner=L.length-1, pick=inner && gap<L[inner].reach*.85 && can(inner)?inner:L.findIndex((l,i)=>can(i));
    if(pick<0)continue;
    const A=L[pick],k=u.cells[pick]--%4,side=k%2?1:-1,l=(k<2?.3:-.17)*u.T.size,c=SM.cos(u.a),q=SM.sin(u.a);
    u.samCool[pick]=A.reload;if(!A.free)u.guiding++;t.eng=(t.eng||0)+1;
    const x=u.x+c*l-q*side*.04,z=u.z+q*l+c*side*.04,y=u.y+.17;
    B.shots.push({id:++B.uid,kind:'missile',sam:1,name:A.name,x,y,z,vx:c*.1,vy:3.2,vz:q*.1,g:0,v:A.v,tgt:t,by:u,team:u.team,dmg:0,p:A.p,life:4.6,age:0,free:A.free?2:0});
    B.emit('launch',{u,x,y,z,missile:1,k,side:0,asm:2});

  }
}
function posture(B,u,raid) {
  if(u.T.carrier)return false;                 // its aircraft look out for it
  if(raid.some(s=>s.team!==u.team && SM.hypot(s.x-u.x,s.z-u.z)<40))u.lit=B.t+9;
  if(u.lit>B.t)return true;
  // One picket radiates, the others listen, until the search takes too long.
  const team=B.veh.filter(m=>m.alive && m.team===u.team && m.T.ship && !m.T.carrier);
  const picket=team.find(m=>m.T.screen)||team[0];
  const blind=!B.veh.some(e=>e.alive && e.team!==u.team && plotted(e));
  // Keep searching after acquisition. Dropping radar on the first return
  // alternated between a full track and a bearing on every sweep.
  if(blind && B.t>30)u.searchUntil=B.t+10;
  return B.t>5 && u===picket || u.searchUntil>B.t || u.emit && B.t>30 &&
    B.veh.some(e=>e.alive && e.team!==u.team && dist(u,e)<u.T.mast+2);
}
/** clouds of foil and heat beside the ship */
export function chaff(B,u,free=false) {
  if(!free && !(u.flares>0))return false;
  if(!free)u.flares--;
  u.flareT=B.t;
  const L=[];
  for(let i=0;i<6;i++) {
    const o=i%2?1:-1,a=u.a+o*(1.1+.5*(i>>1)),v=1.5+B.rand()*.7;
    L.push({id:++B.uid,flare:1,chaff:1,u,alive:true,T:{},team:u.team,x:u.x,y:.3,z:u.z,vx:SM.cos(a)*v,vy:1.7+B.rand()*.6,vz:SM.sin(a)*v,g:.75,t:3.4+B.rand(),wait:0});
  }
  B.flares.push(...L);
  for(const s of B.shots)if(s.asm && s.tgt===u && !s.down && SM.hypot(s.x-u.x,s.z-u.z)<15 && B.rand()<s.seduce) {
    s.tgt=L[B.rand()*L.length|0];s.fooled=1;s.life=Math.min(s.life,4);
  }
  if(!free)B.queue.push({t:32,f:()=>{if(u.alive)u.flares=Math.min(u.T.flares,u.flares+1);}});
  B.emit('flares',{u,L});
  return true;
}

// ---- how the computer sails ----
export function command(B,u) {
  const T=u.T,b=B.f.bounds,ordered=B.marked(u);
  const seen=nearest(B,u,o=>plotted(o)),trace=seen||nearest(B,u,o=>o.tracked);
  const reachable=T.carrier?T.range[1]:seaRange(u);
  u.tgt=ordered?.T.ship && plotted(ordered)?ordered:seen;
  // A strike goes for the ship that is worth it, if it can be reached.
  if(!ordered && seen && !T.carrier && B.wit(u.team)) {
    let q=dist(u,seen)-(seen===u.last?4:0);
    for(const e of B.veh)if(e!==seen && e.alive && e.T.ship && e.team!==u.team && plotted(e) && dist(u,e)<reachable*.95) {
      const w=dist(u,e)-(e.T.cost||10)*.8-(1-e.hp/e.max)*(B.wit(u.team)>1?30:14);
      if(w<q){q=w;u.tgt=e;}
    }
    if(dist(u,seen)<T.range[1])u.tgt=seen;
    u.last=u.tgt;
  }
  const o=u.order;
  if(o?.kind==='hold'){u.path=u.goal=null;return;}
  if(o?.kind==='move') {
    // Player advances keep sailing and firing. Only automatic orders give
    // way to standoff manoeuvres when the fleet has acquired a target.
    const busy=o.adv && (o.delegated || !B.hands[u.team]) && u.tgt && dist(u,u.tgt)<reachable*.8;
    if(busy)u.order=null;
    if(!busy && !u.path && !u.goal)B.go(u,o.x,o.z);
    if(!busy && (SM.hypot(o.x-u.x,o.z-u.z)<1.6 || !u.path && u.goal || B.late(u,60))){u.hold=B.t+7;u.order=u.path=u.goal=null;}
    if(!busy)return;
  }
  if(B.ops?.mission && B.hands[u.team] && !u.autonomous && !o && (!trace || dist(u,trace)>=reachable)){
    u.path=u.goal=null;return;
  }
  if(B.t<u.hold || u.path && B.t<(u.busy||0))return;
  u.lane??=u.z;
  const sign=u.team?-1:1, goal=ordered||trace;
  const go=(x,z)=>{
    const p=B.f.nearBerth(Math.max(b.minx+3,Math.min(b.maxx-3,x)),Math.max(b.minz+3,Math.min(b.maxz-3,z)),B.girth(u.r));
    if(p)B.go(u,p[0],p[1]);
    u.busy=B.t+5+B.rand()*3;
  };
  const dry=T.arms && !u.stores.some((s,i)=>i===u.pick?u.racks:s.racks);
  if(T.carrier) {
    const d=goal?dist(u,goal):99;
    if(d<58)go(u.x-sign*14+(u.x-(goal?.x||0))*.3,u.z+u.side*10);
    else if(d>T.range[1]*.92)go(u.x+sign*10,u.lane);
    else {u.path=null;u.busy=B.t+5;}
    return;
  }

  if(!goal) {
    // Nothing on the plot: comb the water ahead, lane by lane.
    const far=Math.abs(u.x-sign*b.maxx*.72)<6;
    if(far)u.sweep=(u.sweep||0)+1;
    go((u.sweep||0)%2?-sign*b.maxx*.3:sign*b.maxx*.75,(u.sweep||0)?((u.sweep%3)-1)*b.maxz*.6*u.side:u.lane);
    return;
  }
  const d=dist(u,goal), want=dry?T.range[1]*.85:reachable*(T.screen?.83:.89);
  const a=SM.atan2(u.z-goal.z,u.x-goal.x);
  if(dry && d>T.range[1]*.8){go(goal.x+SM.cos(a)*T.range[1]*.75,goal.z+SM.sin(a)*T.range[1]*.75);return;}
  if(d>want) {
    // Close in on a broad front.
    const w=cap(u.lane-goal.z,b.maxz*.7);
    const e=SM.atan2(goal.z+w*.55-u.z,goal.x-u.x);
    go(u.x+SM.cos(e)*13,u.z+SM.sin(e)*13);
  } else {
    // In range: keep the beam to them and never sail straight.
    u.side=B.rand()<.25?-u.side:u.side;
    const e=a+u.side*(9+B.rand()*5)/Math.max(9,d), r=Math.min(want*.98,Math.max(d,want*.6)+(d<want*.55?9:0));
    go(goal.x+SM.cos(e)*r,goal.z+SM.sin(e)*r);
  }
}
