import {CHAPTERS,missionFor} from './campaign.js';
import {POSTS} from './operations.js';
import {glyph,sign,GLYPHS} from './glyphs.js';

const $=s=>document.querySelector(s);
// The battle screen carries no captions, so the guide explains its signs.
$('#legend').replaceChildren(...Object.entries({
  drive:'第一人称',focus:'拉近所选部队',map:'看全图',turn:'拖动时旋转视角',marquee:'拖动时框选',idea:'计谋',
  scan:'侦察',silent:'静默',decoy:'诱饵',all:'全选',add:'多选',repair:'维修点',radar:'雷达站',ammo:'弹药库'
}).map(([k,text])=>{
  const e=document.createElement('li'),i=document.createElement('u');
  i.style.setProperty('--glyph',sign(GLYPHS[k],1.9));e.append(i,text);return e;
}),...[...document.querySelectorAll('#selection [data-order]')].map(b=>{
  const e=document.createElement('li');e.append(b.querySelector('svg').cloneNode(true),b.textContent.trim());return e;
}));
const key=m=>'tw-chapter-1-'+m.id;
function progress(m) {
  try { return JSON.parse(localStorage.getItem(key(m))) || {}; } catch { return {}; }
}
function save(m,stage,stars=0){
  const p=progress(m);
  try { localStorage.setItem(key(m),JSON.stringify({
    stage:stars?0:Math.max(p.stage||0,stage),stars:Math.max(p.stars||0,stars)
  })); } catch { /* A private tab can still play the full campaign. */ }
}
const stars=n=>'★'.repeat(n)+'☆'.repeat(3-n);
function enter(m,resume=false) {
  location.assign(Desk.url('army.html',{t:m.map,mission:m.id,resume:resume?'1':''}));
}
const clock=s=>Math.floor(s/60)+'∶'+String(s%60).padStart(2,'0');
const sector=p=>p.zone==null?'':' · '+'ABC'[p.zone]+' 区';
export function briefing(map,allowed) {
  const {params}=Desk;
  const active=allowed && missionFor(params.get('mission'),map);
  if(active){
    const resume=params.has('resume')?progress(active).stage:0;
    document.body.dataset.mission=active.id;
    return {...active,resume:Number.isInteger(resume)&&active.phases[resume]?resume:0};
  }
  const dialog=$('#campaign'),list=$('#chapters');
  let chosen;
  function select(m){
    chosen=m;
    for(const b of list.children)b.setAttribute('aria-pressed',b.dataset.id===m.id);
    $('#briefShot').style.backgroundImage='url("'+window.TW_BASE+'ui/fields/'+m.map+'.webp")';
    $('#campaign h3').textContent=m.title;
    $('#campaign p').textContent=m.brief;
    $('#campaign ol').replaceChildren(...m.phases.map(p=>{
      const el=document.createElement('li');
      el.textContent=p.text+sector(p)+(p.seconds?' · '+p.seconds+' 秒':p.kind==='repel'?' · '+p.count+' 支敌军':'');
      return el;
    }));
    const s=progress(m).stage;
    $('#checkpoint').hidden=!s;
    if(s)$('#checkpoint').textContent='重整 · 阶段 '+(s+1)+'（一星）';
  }
  function open(){
    const index=CHAPTERS.findIndex(m=>m.id===params.get('campaign'));
    const next=CHAPTERS.find(m=>!progress(m).stars);
    $('#chapterCount').textContent=CHAPTERS.filter(m=>progress(m).stars).length+' / '+CHAPTERS.length+' 已完成';
    list.replaceChildren(...CHAPTERS.map((m,i)=>{
      const b=document.createElement('button'),s=progress(m).stars;
      b.dataset.id=m.id;
      b.append(...[String(i+1).padStart(2,'0'),m.title,s?stars(s):i<5?'陆战':i<8?'海战':'空战'].map(t=>{
        const e=document.createElement('span');e.textContent=t;return e;
      }));
      b.onclick=()=>select(m);
      return b;
    }));
    select(CHAPTERS[index]||next||CHAPTERS[0]);dialog.showModal();
    list.querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest'});
  }
  $('#campaignOpen').onclick=open;
  $('#chapterClose').onclick=()=>dialog.close();
  $('#launch').onclick=()=>enter(chosen);
  $('#checkpoint').onclick=()=>enter(chosen,true);
  if(params.has('campaign') && allowed)open();
  return null;
}

/** how a free battle is won, in one line */
export function victoryRule(o){
  return o.win?'占满三点守 '+o.win.need+' 秒，或全歼敌军':'全歼敌机';
}
/** The third part of the line is a bare number: seconds to deploy, or to the
 * end once a side holds every place. Colour and pulse say whose it is. */
let counted;
function situation(G,o){
  const B=G.battle,w=o.win;
  if(w?.team>=0){
    const left=Math.max(0,Math.ceil(w.need-w.t));
    if(counted!==left){
      if(left===w.need || left<=10 && left>0)G.audio?.signal(w.team===G.me?'count':'danger');
      counted=left;
    }
    return String(left);
  }
  counted=undefined;
  return B.t<o.deploy?String(Math.ceil(o.deploy-B.t)):'';
}
function posts(box,G,o){
  if(box.children.length!==o.zones.length)box.replaceChildren(...o.zones.map((z,i)=>{const e=document.createElement('i');glyph(e,POSTS[i].sign);e.title=POSTS[i].name+'：'+POSTS[i].gain;return e;}));
  o.zones.forEach((z,i)=>{
    const e=box.children[i],state=z.contested?'争':z.owner<0?'空':z.owner===G.me?'我':'敌';
    const text=POSTS[i].name+' '+state;
    if(e.textContent!==text){e.textContent=text;e.dataset.side=z.contested?'both':z.owner<0?'':z.owner===G.me?'own':'foe';}
    const fill=Math.round(100*Math.abs(z.progress)),by=(z.progress>0?0:1)===G.me?'own':'foe';
    if(e.dataset.by!==by)e.dataset.by=by;
    e.style.setProperty('--fill',fill+'%');
  });
}
let previous,stage,last;
export function operationHud(G) {
  const B=G.battle,o=B.ops,bar=$('#operation');
  if(previous!==B){
    const tray=$('#stratagem div'),key=$('#strategy');
    $('#stratagem').hidden=!o;tray.hidden=true;key.setAttribute('aria-expanded','false');
    glyph(key,'idea');
    key.onclick=()=>{tray.hidden=!tray.hidden;key.setAttribute('aria-expanded',!tray.hidden);};
    for(const b of tray.children){glyph(b,b.dataset.skill);b.title=b.textContent;}
    for(const b of tray.children)b.onclick=()=>{
      if(G.command(['tactic',b.dataset.skill]))key.onclick();
      else if(b.dataset.skill==='decoy'){b.classList.remove('no');void b.offsetWidth;b.classList.add('no');}
      else tray.hidden=true;
    };
    bar.children[1].replaceChildren();previous=B;stage=-1;last=-1;bar.hidden=!o;
    document.body.toggleAttribute('data-operation',!!o);
  }
  if(!o || B.over || last===Math.floor(B.t*5) && stage===o.stage)return;
  last=Math.floor(B.t*5);
  const key=$('#strategy'),fx=o.effects[G.me],wait=Math.ceil(o.ready[G.me]-B.t);
  const live=fx.until>B.t,count=live?Math.ceil(fx.until-B.t):wait>0?wait:'';
  if(key.dataset.count!==String(count)){
    key.dataset.count=count;key.disabled=wait>0;key.classList.toggle('live',live);
    glyph(key,live?fx.id:'idea');
  }
  const m=o.mission,p=m?.phases[o.stage];
  if(m && stage!==o.stage && o.stage>0)save(m,o.stage);
  stage=o.stage;
  const values=[clock(Math.max(0,Math.ceil(o.limit-B.t))),
    // The task is spelled out when it begins; after that its number will do.
    p?(stage+1)+'/'+m.phases.length+(B.t-o.phaseStart<7?'  '+p.text:''):null,
    p?(p.seconds||p.count?Math.floor(o.objectiveTime)+' / '+(p.seconds||p.count):''):situation(G,o)];
  if(!p)posts(bar.children[1],G,o);
  bar.classList.toggle('news',!!m && B.t-o.arrived<3 || !m && !!o.taken && B.t-o.taken.t<4);
  bar.classList.toggle('ahead',o.win?.team===G.me);bar.classList.toggle('danger',o.win?.team===1-G.me);bar.classList.toggle('paused',!!o.win?.paused);
  values.forEach((v,i)=>{const e=bar.children[i];if(v!==null && e.textContent!==v)e.textContent=v;});
}
export function finishChapter(B,win) {
  const o=B.ops,m=o.mission,i=CHAPTERS.findIndex(c=>c.id===m.id),next=CHAPTERS[i+1];
  const medal=m.resume?1:o.stars;
  if(win)save(m,0,medal);
  else if(o.stage)save(m,o.stage);
  $('#result h2').textContent=win?'任务完成':'任务失利';
  $('#result p').textContent=m.title+' · '+clock(Math.floor(B.over.t))+' · '+(win?stars(medal):o.reason);
  $('#edit').hidden=true;
  $('#next').hidden=!win || !next;
  $('#next').textContent='下一关';
  $('#next').onclick=()=>enter(next);
  $('#again').textContent='重打本关';$('#again').onclick=()=>enter(m);
  $('#again').classList.toggle('main',!win || !next);
  let regroup=$('#regroup');
  if(!regroup){
    regroup=document.createElement('button');regroup.id='regroup';regroup.className='btn';
    $('#again').after(regroup);
  }
  regroup.textContent='重整本阶段（一星）';
  regroup.hidden=win || !o.stage;
  regroup.onclick=()=>enter(m,true);
  $('#home').textContent='任务列表';
}
