import {CHAPTERS,missionFor} from './campaign.js';
import {nextReserve,POSTS} from './operations.js';

const $=s=>document.querySelector(s);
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

let previous,stage,last;
export function operationHud(G) {
  const B=G.battle,o=B.ops,bar=$('#operation');
  if(previous!==B){
    const tray=$('#stratagem div'),key=$('#strategy');
    $('#stratagem').hidden=!o;tray.hidden=true;key.setAttribute('aria-expanded','false');
    key.onclick=()=>{tray.lastElementChild.textContent='诱饵 · 干扰来弹';tray.hidden=!tray.hidden;key.setAttribute('aria-expanded',!tray.hidden);};
    for(const b of tray.children)b.onclick=()=>{
      if(G.command(['tactic',b.dataset.skill]))key.onclick();
      else if(b.dataset.skill==='decoy')b.textContent='附近没有锁定的来弹';
      else tray.hidden=true;
    };
    previous=B;stage=-1;last=-1;bar.hidden=!o;
    document.body.toggleAttribute('data-operation',!!o);
  }
  if(!o || B.over || last===Math.floor(B.t*5) && stage===o.stage)return;
  last=Math.floor(B.t*5);
  const key=$('#strategy'),fx=o.effects[G.me],wait=Math.ceil(o.ready[G.me]-B.t);
  const status=fx.until>B.t?({scan:'侦察',silent:'静默',decoy:'诱饵'})[fx.id]+' '+Math.ceil(fx.until-B.t):wait>0?'计谋 '+wait:'计谋';
  if(key.textContent!==status){key.textContent=status;key.disabled=wait>0;}
  const m=o.mission,p=m?.phases[o.stage];
  const reinforcement=o.pool[0]+o.pool[1]>0?'备用机 我'+o.pool[G.me]+' 敌'+o.pool[1-G.me]:o.waves?'双方增援 '+Math.max(0,Math.ceil(nextReserve(o)-B.t))+'秒':'';
  if(m && stage!==o.stage && o.stage>0)save(m,o.stage);
  stage=o.stage;
  const took=!m && o.taken && B.t-o.taken.t<4 && o.taken;
  const values=[clock(Math.max(0,Math.ceil(o.limit-B.t))),
    p?(stage+1)+'/'+m.phases.length+'  '+p.text+sector(p):o.zones.map((z,i)=>POSTS[i].name+(z.owner<0?' –':z.owner===G.me?' 我':' 敌')).join('  '),
    p?(B.t-o.arrived<3?o.arrivedFor===G.me?'我方增援抵达':o.arrivedFor<0?'双方增援抵达':'敌方增援出现':p.seconds||p.count?Math.floor(o.objectiveTime)+' / '+(p.seconds||p.count)+(p.seconds?' 秒':''):p.kind==='escort'?(o.waiting?'等待掩护':'护送'):'追击'):
      took?(took.team===G.me?'占领'+POSTS[took.zone].name+'：'+POSTS[took.zone].gain:'敌方占领'+POSTS[took.zone].name):B.t-o.arrived<3?o.arrivedFor===G.me?'我方增援抵达':o.arrivedFor<0?'双方增援抵达':'敌方增援出现':B.t<o.deploy?'部署时间 '+Math.ceil(o.deploy-B.t)+'秒':reinforcement];
  bar.classList.toggle('news',!!took || B.t-o.arrived<3);
  values.forEach((v,i)=>{const e=bar.children[i];if(e.textContent!==v)e.textContent=v;});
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
