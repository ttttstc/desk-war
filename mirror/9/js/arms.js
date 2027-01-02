// Air-to-air missiles. Names follow what each type is commonly seen with;
// every figure is a game value. Four families, each with its own habit:
// far - the standard long shot; ultra - outranges the own radar, turns badly;
// mid - lighter and quicker to load; dog - short, wide seeker, hard to shake.
// A named missile may differ a little from its family.
const kinds={
  far:  {tag:'远程', reach:1,   cone:.41,seek:1,   agile:1,   hard:1,   grip:1,   rearm:19},
  mid:  {tag:'中程', reach:.86, cone:.46,seek:.85, agile:1.08,hard:1,   grip:.92, rearm:17},
  ultra:{tag:'超远程',reach:1.28,cone:.3, seek:1.45,agile:.72, hard:1.15,grip:1.35,rearm:28},
  dog:  {tag:'格斗', reach:.5,  cone:.82,seek:.5,  agile:1.35,hard:.72, grip:.66, rearm:15}
};
const J15=['霹雳-15','far',{reach:1.1}],J12=['霹雳-12','mid'],J10=['霹雳-10','dog'],J8=['霹雳-8','dog'],J17=['霹雳-17','ultra'];
const D=['AIM-120D','far'],C=['AIM-120C','mid'],X=['AIM-9X','dog'],S=['ASRAAM','dog'],M=['流星','far',{grip:1.2,hard:1.12}];
const loads={
  j20:[J15,J10],j35:[J15,J10],j35a:[J15,J10],j36:[J15,J17,J10],j16:[J15,J17,J10],j15t:[J15,J10],j15:[J12,J8],j11b:[J12,J8],j10:[J15,J10],
  f22:[D,X],f35:[D,X],f35c:[D,X],fa18e:[D,['AIM-174B','ultra'],X],f15e:[D,X],f16c:[C,X],
  f15j:[['AAM-4B','far'],['AAM-5','dog']],f2a:[['AAM-4B','far'],['AAM-3','dog']],
  su57:[['R-77M','far'],['R-74M2','dog']],su35:[['R-77-1','mid',{reach:.82,seek:.8}],['R-37M','ultra'],['R-73','dog']],su33:[['R-27ER','mid'],['R-73','dog']],
  f35b:[D,S],typhoon:[M,S],
  rafale:[M,['米卡','dog']],rafalem:[M,['米卡','dog']],mirage:[['米卡 EM','mid'],['魔术 2','dog']],
  ef2000:[M,['IRIS-T','dog']],tornado:[['AIM-9L','mid',{reach:.75,agile:.95,hard:.9,grip:.85}]]
};
/** lead: a heavy interceptor fires pairs, an escort single rounds more often */
export function arms(id,lead) {
  return loads[id].map(([name,kind,own])=>{
    const k=kinds[kind], main=kind==='far'||kind==='mid', pair=main && lead;
    return {kind:'missile',name,family:kind,...k,...own,count:main?(lead?8:6)+(loads[id].length===1?2:0):kind==='ultra'?2:4,
      dmg:main?(lead?40:38):kind==='ultra'?56:34, n:pair?2:1, gap:.38, splash:.43,
      reload:main?(lead?11:8):kind==='ultra'?13:5.2, v:kind==='ultra'?13.4:kind==='dog'?11.6:12, life:kind==='dog'?6:kind==='ultra'?13:10};
  });
}
export const armOf=u=>u.T.arms?.[u.pick||0]||u.T.alt;
/** bring another missile up; every kind keeps its own count and reload */
export function choose(u,i) {
  const L=u.T.arms;
  if(!L || i===u.pick)return;
  Object.assign(u.stores[u.pick],{racks:u.racks,cool:u.cool2});
  u.pick=i;u.racks=u.stores[i].racks;u.cool2=u.stores[i].cool;
  if(!u.T.mast){u.acquired=0;u.tracking=null;}
}
export function stock(u) {
  u.pick=0;u.stores=u.T.arms.map(a=>({racks:a.count,cool:0}));u.racks=u.stores[0].racks;
}
/** the other rails load on their own. An emptied rail comes back full, with a fresh pack of flares. */
export function rearm(u,dt) {
  const fill=(o,i,cool)=>{
    if(o.racks || o[cool]>0)return;
    o.racks=u.T.arms[i].count;u.flares=Math.min(u.T.flares,u.flares+1);
  };
  u.stores.forEach((s,i)=>{if(i!==u.pick){s.cool-=dt;fill(s,i,'cool');}});
  fill(u,u.pick,'cool2');
}
export const left=(u,i)=>i===u.pick?u.racks:u.stores[i].racks;
export const spent=u=>u.stores.every((s,i)=>!left(u,i));
