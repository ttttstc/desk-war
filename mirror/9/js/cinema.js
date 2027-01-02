// The camera work and the running commentary of a battle. Picture only: nothing
// here is read by the simulation, so replays and network matches stay the same.
import {called} from './muster.js';
import {POSTS} from './operations.js';

const $=q=>document.querySelector(q);
const calm=matchMedia('(prefers-reduced-motion: reduce)');

/** The battle opens close behind the own troops and rises to the whole field.
 * The first touch of the camera ends it: a hand sets its own speed. */
export function opening(G,ar,team) {
  const o=ar?.orb, B=G.battle;
  if(!o || calm.matches)return;
  const own=B.veh.filter(u=>u.alive && u.team===team), all=own.length?own:B.units.filter(u=>u.alive && u.team===team);
  if(!all.length)return;
  const mid=a=>G.tank*all.reduce((s,u)=>s+u[a],0)/all.length, air=G.field.surface.domain==='air';
  Object.assign(o,{x:mid('x'),z:mid('z'),d:o.td*(air?.5:.34),el:Math.max(air?.3:.44,o.tel*.6),az:o.taz+.5,speed:1.15});
  letterbox(2300);
}
/** The last blow, or the flag that decided it, fills the picture. */
export function closing(G,ar,spot) {
  const o=ar?.orb;
  letterbox(0);
  if(!o || !spot || calm.matches)return;
  Object.assign(o,{tx:spot.x*G.tank,tz:spot.z*G.tank,td:Math.max(.34,o.td*.4),tel:Math.max(.42,o.tel*.66),taz:o.taz+.55,speed:2.1});
}
let bars=0;
/** black bars above and below while nobody has to give orders. 0: until told otherwise */
function letterbox(ms) {
  clearTimeout(bars);
  document.body.classList.add('cine');
  if(ms)bars=setTimeout(curtain,ms);
}
export function curtain(){clearTimeout(bars);document.body.classList.remove('cine');}

/** Heavy blows shake the picture a few pixels. Done by the compositor: the
 * room behind the battle is a kept picture and must not be drawn again. */
let shaken=false;
export function tremble(canvas,power,time) {
  const k=calm.matches?0:Math.min(7,(power-.3)*6);
  if(k<.35){if(shaken){canvas.style.transform='';shaken=false;}return;}
  shaken=true;
  const x=k*Math.sin(time*71)*.8,y=k*Math.sin(time*89+1.3);
  canvas.style.transform=`translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${(1+k*.0022).toFixed(4)})`;
}

/** What just happened, for a commander who looks elsewhere. A tap goes there. */
export function commentary({go,ride}) {
  const box=$('#feed');
  let list=[],hit=-99,first=0,heard=new Map();
  const clear=()=>{list=[];hit=-99;first=0;heard.clear();box.replaceChildren();};
  function say(kind,text,at,key=text,follow=null) {
    const old=list.find(e=>e.key===key && performance.now()-e.t<4000);
    if(old){old.n++;old.e.lastChild.textContent='×'+old.n;old.t=performance.now();old.at=at||old.at;return;}
    const e=document.createElement('button');
    e.dataset.kind=kind;e.append(Object.assign(document.createElement('span'),{textContent:text}),document.createElement('i'));
    const row={key,t:performance.now(),n:1,e,at};
    if(follow)e.dataset.ride='';
    e.onclick=()=>{if(follow)ride(follow);else if(row.at)go([row.at]);};
    list.push(row);box.append(e);
    while(list.length>4)list.shift().e.remove();
    if(at)last=row.at;
  }
  let last=null;
  return {
    clear,say,
    /** the place of the latest news */
    get last(){return last;},
    tick(){
      const t=performance.now();
      while(list.length && t-list[0].t>5200){const r=list.shift();r.e.classList.add('gone');setTimeout(()=>r.e.remove(),300);}
    },
    kill(G,{u,by}) {
      if(u.decoy || u.type==='fpv')return;
      const own=u.team===G.me,at={x:u.x,z:u.z};
      if(u.man){
        if(u.q && u.q.men.some(m=>m.alive))return;
        say(own?'loss':'kill',(own?'步兵班失去联络':'歼灭敌步兵班'),at);return;
      }
      const arm=u.struck && G.battle.t-u.struck.t<2?' · '+u.struck.name:'';
      if(!first && !own){first=1;say('kill','首开纪录 · 击毁 '+called(u.type)+arm,at);return;}
      say(own?'loss':'kill',(own?'损失 ':'击毁 ')+called(u.type)+arm,at);
    },
    contact(G,{u}) {
      if(u.team!==G.me)say('post','雷达发现敌舰',u,'contact');
    },
    /** who fires what: each kind of missile once in a while, not every salvo */
    salvo(G,{u,t,g,n}) {
      const own=u.team===G.me,key=u.team+g.name,now=G.battle.t;
      if(now-(heard.get(key)??-99)<14)return;
      heard.set(key,now);
      say(own?'post':'warn',own?called(u.type)+' 齐射 '+g.name+' ×'+n:'敌 '+g.name+' ×'+n+' 来袭',own?u:t,undefined,own?{u,name:g.name}:null);
    },
    flag(G,{z,team,lost}) {
      const own=team===G.me,i=G.battle.ops.zones.indexOf(z);
      if(lost){if(!own)say('loss',POSTS[i]+' 点失守',z);return;}
      say(own?'post':'loss',own?'占领 '+POSTS[i]+' 点':'敌军占领 '+POSTS[i]+' 点',z);
    },
    hurt(G,u) {
      // One warning for a fresh attack on somebody the player may not see.
      if(!u || u.team!==G.me || u.man || G.battle.t-hit<9)return;
      const p=G.screen(u,innerWidth,innerHeight);
      hit=G.battle.t;
      if(p && p[0]>40 && p[1]>60 && p[0]<innerWidth-40 && p[1]<innerHeight-90)return;
      say('warn',called(u.type)+' 遭到攻击',u);
    },
    finale(G){say('final',G.battle.ops.win?'决战阶段 · 控制积分加快':'决战阶段 · 位置暴露，导弹补给',null);}
  };
}

/** The sheet under the verdict: both sides in numbers. */
export function tally(G,box) {
  const B=G.battle,o=B.ops,me=G.me,foe=1-me;
  box.replaceChildren();
  box.hidden=!o;
  if(!o)return;
  const points=t=>Math.round(o.lost[t]),rows=[
    ['击毁',o.downs[foe],o.downs[me]],
    ['摧毁战力',points(foe),points(me)],
    ...(B.naval?[['反舰导弹发射',B.naval.fired[me],B.naval.fired[foe]],['命中',B.naval.hit[me],B.naval.hit[foe]],['拦截来袭导弹',B.naval.stopped[me],B.naval.stopped[foe]]]:[]),
    ...(o.win?[['据点',o.zones.filter(z=>z.owner===me).length,o.zones.filter(z=>z.owner===foe).length],
      ['控制优势',o.win.team===me?Math.floor(o.win.t):0,o.win.team===foe?Math.floor(o.win.t):0]]:[])
  ];
  for(const [name,a,b] of rows) {
    const row=document.createElement('div'),sum=Math.max(1,a+b);
    row.style.setProperty('--a',(100*a/sum).toFixed(1)+'%');row.style.setProperty('--b',(100*b/sum).toFixed(1)+'%');
    for(const [tag,text] of [['b',a],['span',name],['b',b]])row.append(Object.assign(document.createElement(tag),{textContent:text}));
    box.append(row);
  }
  const best=B.veh.filter(u=>u.team===me && u.kills>0).sort((a,b)=>b.kills-a.kills)[0];
  if(best) {
    const p=document.createElement('p');
    p.append('本场最佳 ',Object.assign(document.createElement('strong'),{textContent:called(best.type)}),' · 击毁 '+best.kills+(best.alive?'':' · 阵亡'));
    box.append(p);
  }
}

/** Three things to try in the very first battle, each ticked off by doing it.
 * Nothing waits for them, and they are shown once in this browser. */
export function coach(touch) {
  const box=$('#coach'),KEY='tw-coached';
  const steps=[
    ['turn',touch?'单指拖动空地，转动视角':'按住左键拖动空地，转动视角'],
    ['pick',touch?'点一下己方部队，或点左下角的兵种卡片':'点选己方部队，或点左下角的兵种卡片'],
    ['order',touch?'点地面移动，点敌人集火':'点地面移动，点敌人集火。按 G 推进，按 R 交还自主']
  ];
  let at=-1,timer=0;
  const seen=()=>{try{return !!localStorage.getItem(KEY);}catch{return false;}};
  function done(){at=-1;box.hidden=true;try{localStorage.setItem(KEY,'1');}catch{ /* shown again next time */ }}
  function write(){
    box.classList.remove('ok');
    box.children[0].textContent=(at+1)+'/'+steps.length;box.children[1].textContent=steps[at][1];
  }
  box.children[2].onclick=()=>{clearTimeout(timer);done();};
  return {
    start(){clearTimeout(timer);at=-1;box.hidden=true;if(seen())return;timer=setTimeout(()=>{at=0;write();box.hidden=false;},3400);},
    stop(){clearTimeout(timer);at=-1;box.hidden=true;},
    did(what){
      if(at<0 || steps[at][0]!==what || box.classList.contains('ok'))return;
      box.classList.add('ok');
      timer=setTimeout(()=>{if(++at<steps.length)write();else done();},700);
    }
  };
}
