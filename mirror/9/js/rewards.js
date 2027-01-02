import {KINDS,rank} from './army.js';
import {bonus} from './battle.js';
import {called,muster} from './muster.js';
import {reserves,requestReserve} from './operations.js';

const byId=id=>document.getElementById(id);
const train=byId('train'), support=byId('support'), dialog=byId('supply'), earnings=byId('earnings');
let training=null, nextCheck=0;
function choose(title,detail,choices,select){
  dialog.querySelector('h3').textContent=title+' · '+Commander.points()+' 战功';
  const p=dialog.querySelector('p');
  p.textContent=detail;
  dialog.querySelector('section').replaceChildren(...choices.map(([label,item])=>{
    const b=document.createElement('button');
    b.className='pill';b.textContent=label;
    b.onclick=()=>{
      if(select(item))dialog.close();
      else p.textContent='无法使用，请检查战功余额和本机存储。';
    };
    return b;
  }));
  dialog.showModal();
}
document.addEventListener('rosterchange',()=>{
  if(!muster.army[training])training=null;
  train.hidden=!Commander.active() || muster.editingEnemy || document.body.hasAttribute('data-duo');
  train.disabled=!KINDS.some(k=>muster.army[k]);
  train.textContent=training?'已选训练':'训练';
  train.title=training?called(training)+' · 开战消耗 30 战功':'训练一个普通单位';
});
train.onclick=()=>choose('精锐训练','开战扣 30 战功。本局一个普通单位升至一级，生命与伤害 +1%，不能再增援。',
  [...(training?[['取消训练',null]]:[]),...KINDS.filter(k=>muster.army[k]).map(k=>[called(k),k])],
  k=>{
    if(k && Commander.points()<30)return false;
    training=k;
    document.dispatchEvent(new Event('rosterchange'));
    return true;
  });

export function prepareSupport(B,free){
  earnings.hidden=support.hidden=true;
  earnings.replaceChildren();
  nextCheck=0;
  if(!free || !Commander.active())return;
  // A player fielding 50 points in a 200-point lobby receives the 50-point limit.
  B.supportBase=Math.min(muster.budget,Math.max(50,Math.floor(muster.worth/50)*50));
  B.training=training;
  training=null;
}
export function supportTick(B,pause,notify){
  if(!B?.supportBase || B.t<nextCheck || B.over)return;
  nextCheck=B.t+.25;
  if(B.training){
    const target=B.roster(0).find(p=>p.k===B.training && !p.L[0].vet);
    B.training=null;
    if(target && Commander.spend(30)){
      for(const u of target.L){
        u.rank=1;u.pow=1+bonus(1);u.hp*=u.pow;u.max*=u.pow;
      }
      B.support='trained';
      notify(called(target.k)+' · 本局一级');
    }else notify('训练未生效，未扣战功');
  }
  const slots=reserves(B,B.supportBase);
  support.hidden=!slots.length || !Commander.active();
  if(support.hidden)return;
  support.onclick=()=>{
    if(B.over || dialog.open)return;
    const choices=new Map();
    for(const s of reserves(B,B.supportBase))choices.set(called(s.key||s.type),s);
    if(!choices.size)return;
    pause(true);
    dialog.onclose=()=>{dialog.onclose=null;pause(false);};
    choose('请求增援','选择一支已阵亡部队。5 秒后补充普通单位，到达时扣 100 战功。',
      [...choices],s=>{
        if(Commander.points()<100)return false;
        const ok=requestReserve(B,B.supportBase,s,()=>Commander.spend(100),
          success=>notify(success?'增援已抵达':'增援未到达，未扣战功'));
        if(ok){support.hidden=true;notify('增援将在 5 秒后抵达');}
        return ok;
      });
  };
}
export function settle(B,win,eligible,chapter='',report=[]){
  earnings.replaceChildren();
  earnings.hidden=true;
  if(!eligible || !Commander.active())return;
  const note=Commander.finish(B,win,chapter);
  if(!note)return;
  earnings.hidden=false;
  earnings.textContent=note;
  const fallen=muster.team.filter(v=>rank(v)>=3 && !v.rescued && report.some(r=>r.id===v.id && !r.alive));
  if(!fallen.length || !Commander.canRescue())return;
  const rescue=document.createElement('button');
  rescue.className='pill';rescue.textContent='救援老兵';
  earnings.append(rescue);
  rescue.onclick=()=>choose('战后救援','200 战功，保留战前记录。每天一次，每名老兵限一次。',
    fallen.map(v=>[(v.name||called(v.k))+' · '+v.n+' 击毁',v]),v=>{
      if(!muster.rescue(v))return false;
      earnings.textContent=note+' · 已救援 '+(v.name||called(v.k));
      return true;
    });
}
