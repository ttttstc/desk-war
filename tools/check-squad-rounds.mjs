import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const html=readFileSync(new URL('../mirror/desk-battle/index.html',import.meta.url),'utf8');
function section(a,b){
  const start=html.indexOf(a),end=html.indexOf(b,start);
  assert(start>=0 && end>start);
  return html.slice(start,end);
}
// Reuse the same board, soldiers and match code as the single-file game.
const {makeBoard,makeFight,createMatch,workshopLayout}=Function([
  section('function footprintHull(', 'makeBoard.hull='),
  section('function workshopLayout()', 'function workshop()'),
  section('function createMatch()', 'if(typeof module'),
  section('const kitName={Assault:', 'window.initializeGame='),
  section('function makeFight(seed=', 'if(typeof module'),
  'return {makeBoard,makeFight,createMatch,workshopLayout}'
].join('\n'))();
const board=makeBoard([]);
// No reserve count. A human-controlled rifle can
// finish repeated reloads without spending a reserve.
{
  const w=makeFight(9,board);
  w.take(0);
  for(const u of w.units)u.safe=200;
  for(let n=0;n<8;n++){
    const u=w.units[0];
    u.ammo=0;u.reload=.05;
    for(let i=0;i<5;i++)w.tick();
    assert.equal(u.ammo,16);
  }
}
const durations=[],previous=[];
for(let seed=1;seed<=12;seed++){
  const world=makeFight(seed,board),m=createMatch();
  // Neutral comparison isolates the change to the score and time limits.
  world.pad.hard=undefined;
  for(let i=0;i<60*150&&!m.result;i++){
    world.tick();
    if(previous.length<seed && (Math.max(...world.score)>=8 || world.time()>=45))previous.push(world.time());
    m.update(world.score,world.time());
    world.events.length=0;
  }
  assert(m.result);durations.push(m.result.time);
}
const median=a=>Math.round(a.sort((x,y)=>x-y)[a.length>>1]);
assert(median(durations)>median(previous)*1.6);
const match=createMatch();
assert(!match.update([5,5],match.limit));
assert.equal(match.update([6,5],match.limit+1).winner,0);
assert(match.next());
assert(match.update([match.target,2],60).over);
assert.equal(createMatch().update([5,1],45),null);
console.log('6v6 空桌 12 个种子，同一伤害规则下旧目标 / 新目标中位秒数',median(previous),median(durations));

const workshop=makeBoard(workshopLayout()),wins=[];
for(const hard of [false,true]){
  const times=[];
  let won=0;
  for(let seed=1;seed<=24;seed++){
    const w=makeFight(seed,workshop),m=createMatch();
    w.pad.hard=hard;
    for(let i=0;i<60*150&&!m.result;i++){
      w.tick();m.update(w.score,w.time());w.events.length=0;
    }
    assert(m.result);
    times.push(m.result.time);
    won+=Number(m.result.winner===0);
  }
  wins.push(won);
  console.log(hard?'困难':'简单','6v6 工坊全队自主 24 回合，胜局',won,'中位秒数',median(times));
}
// Even without the player's own rifle the hard squad can be beaten.
assert(wins[0]>wins[1] && wins[1]>=5,'6v6 难度失衡 '+wins);
