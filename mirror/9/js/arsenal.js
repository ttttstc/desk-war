// These are game roles and values, not specifications of the real vehicles.
export const NATIONS = { cn:'中国', us:'美国', ru:'俄罗斯', gb:'英国', fr:'法国', de:'德国' };
export const EQUIPMENT = {
  ztz99a: {
    mount:[-0.03,0.19,0.32,0.52], short:'99A 坦克', country:'cn', label:'99A 主战坦克', base:'segol', cost:13,
    help:'机动型主战坦克。主炮装填快，配有一次主动拦截，适合抢占坡顶。',
    stats:{ speed:1.42, hp:140, aps:1, alt:null, gun:{ dmg:33, reload:2.9 } }
  },
  phl191: {
    mount:[-0.11,-0.39,0.29,0.535], short:'191 火箭炮', country:'cn', label:'191 箱式火箭炮', base:'mlrs', cost:13,
    help:'远程齐射覆盖狭窄地段，最短射程较远。发射间隙应借反斜面隐蔽。',
    stats:{ speed:1.16, hp:62, range:[6.5,18], gun:{ dmg:43, n:8, reload:11.5, wide:.95 } }
  },
  zbl08: {
    mount:[-0.07,0.16,0.34,0.413], short:'08 步战车', country:'cn', label:'08 轮式步战车', base:'centauro', cost:8,
    help:'轻装轮式底盘，短点射压制步兵，适合沿侧路快速穿插。正面对抗重甲能力较弱。',
    stats:{ speed:2.06, hp:84, range:[1.5,7.4], gun:{ kind:'round', dmg:3.6, n:8, gap:.08, air:1.2, reload:2.2, splash:0 } }
  },
  pgz09: {
    mount:[-0.035,0.16,0.315,0.423], short:'09 双管高炮', country:'cn', label:'09 式双管自行高炮', base:'flak', cost:10,
    help:'双管交替打出密集曳光，优先压制低空飞行器。短射击间隔有利于护卫车队。',
    stats:{ hp:96, speed:1.52, aa:1, up:10.4, gun:{ mini:0, spin:.04, dmg:1.23, air:4, n:18, gap:.065, reload:2.1 } }
  },
  abrams: {
    mount:[-0.045,0.245,0.347,0.662], short:'M1A2', country:'us', label:'M1A2 艾布拉姆斯', base:'segol', cost:14,
    help:'正面装甲厚，持续推进时可以为轻型车辆挡住直射火力。注意侧后方。',
    stats:{ hp:181, speed:1.06, arm:[.50,1,1.42], alt:null, gun:{ dmg:39, reload:3.6 } }
  },
  bradley: {
    mount:[-0.09,0.17,0.335,0.39], short:'M2A3 步战车', country:'us', label:'M2A3 布雷德利', base:'centauro', cost:10,
    help:'短点射机炮配合间歇发射的导弹。持续支援步兵，遭遇重甲时需要掩护。',
    stats:{ hp:97, speed:1.59, range:[1.6,7.6], gun:{kind:'round',v:22,dmg:3.6,n:7,gap:.09,air:1.5,reload:2.35,splash:0},
      alt:{kind:'missile',dmg:23,reload:10,n:1,gap:.3,v:7,splash:.44} }
  },
  himars: {
    mount:[-0.1,-0.33,0.29,0.55], short:'M142 海马斯', country:'us', label:'M142 海马斯', base:'mlrs', cost:12,
    help:'轻型发射车六发齐射，散布较集中。装填时可迅速转移到下一道掩体。',
    stats:{hp:55,speed:1.76,range:[6,17.8],gun:{dmg:40,n:6,gap:.18,reload:10,wide:.74,splash:.8}}
  },
  t90m: {
    mount:[-0.035,0.245,0.347,0.662], short:'T-90M', country:'ru', label:'T-90M 主战坦克', base:'segol', cost:12,
    help:'低轮廓坦克。主炮和导弹交替输出，转向较快，适合在掩体之间接敌。',
    stats:{ hp:125, turn:1.78, slew:1.84, gun:{ dmg:30, reload:3 } }
  },
  pantsir: {
    mount:[-0.13,0.05,0.38,0.45], short:'铠甲 S1', country:'ru', label:'铠甲 S1 防空车', base:'pickup', cost:11,
    help:'两组发射筒轮流打出防空导弹，尾迹可见。转向较慢，适合跟在装甲部队后方。',
    stats:{hp:78,speed:1.34,turn:1.65,up:12,range:[2.8,8.1],gun:{dmg:16,air:3.5,n:4,gap:.24,reload:6.2}}
  },
  msta: {
    mount:[-0.045,0.245,0.387,0.768], short:'姆斯塔', country:'ru', label:'2S19 姆斯塔自行火炮', base:'sau', cost:13,
    help:'重炮沿高弧线投射榴弹，爆炸范围较大。装填慢，需要队友守住近处。',
    stats:{hp:85,speed:1.06,fix:0,perch:null,range:[5.8,19.2],gun:{dmg:61,reload:5.2,splash:1.48}}
  },
  challenger: {
    mount:[-0.045,0.245,0.347,0.662], short:'挑战者 2', country:'gb', label:'挑战者 2', base:'heavy', cost:15,
    help:'重装远射主炮，适合守住坡口和长街。移动和转向缓慢，需要轻装部队配合。',
    stats:{ size:1.16, wide:.52, hp:232, aps:0, speed:.87, range:[3.3,11], gun:{ dmg:48, reload:4.7 } }
  },
  as90: {
    mount:[-0.045,0.245,0.412,0.768], short:'AS-90', country:'gb', label:'AS-90 自行榴弹炮', base:'sau', cost:12,
    help:'转塔式火炮能快速换向，对街区背后的目标曲射。后坐明显，近身防护较弱。',
    stats:{hp:91,speed:.98,fix:0,perch:null,range:[5.1,18.4],gun:{dmg:53,reload:4.2,splash:1.17}}
  },
  stormer: {
    mount:[-0.1,0.13,0.47,0.33], short:'风暴防空车', country:'gb', label:'风暴防空导弹车', base:'pickup', cost:8,
    help:'轻型履带防空车快速打出三发追踪弹，拦截无人机和直升机。对重甲伤害低。',
    stats:{hp:66,speed:1.69,turn:2.08,up:11.3,range:[2.3,7.2],gun:{dmg:12,air:4.2,n:3,gap:.17,v:9.2,reload:5.4}}
  },
  caesar: {
    mount:[-0.18,0.08,0.44,0.74], short:'凯撒火炮', country:'fr', label:'凯撒自行火炮', base:'sau', cost:12,
    help:'轮式高抛火炮。装甲薄，转移速度快，可以越过矮墙支援另一条路线。',
    stats:{ speed:1.53, hp:53, range:[5,17.5], gun:{ dmg:51, reload:3.6, splash:1.08 }, perch:null }
  },
  leclerc: {
    mount:[-0.045,0.245,0.347,0.662], short:'勒克莱尔', country:'fr', label:'勒克莱尔主战坦克', base:'segol', cost:13,
    help:'较快装填与炮塔转速适合频繁切换目标。正面换血能力逊于重装坦克。',
    stats:{hp:132,turn:1.74,speed:1.41,slew:2.03,alt:null,gun:{dmg:32,reload:2.56}}
  },
  amx10: {
    mount:[-0.035,0.2,0.35,0.578], short:'AMX-10 RC', country:'fr', label:'AMX-10 RC 轮式侦察车', base:'centauro', cost:8,
    help:'六轮高速底盘搭配单发直射炮，能从侧路快速转场。开火后注意躲回掩体。',
    stats:{hp:80,speed:2.27,turn:2.26,range:[2.6,9],gun:{dmg:28,reload:2.65}}
  },
  gepard: {
    mount:[-0.04,0.15,0.39,0.604], short:'猎豹高炮', country:'de', label:'猎豹自行高炮', base:'flak', cost:10,
    help:'双联高炮优先拦截低空目标，短促连射也能压制步兵。避免单独迎战重型坦克。',
    stats:{ aa:1, hp:100, up:10, gun:{ mini:0, n:24, dmg:.92, air:4.4, gap:.057, reload:2.2 } }
  },
  leopard: {
    mount:[-0.045,0.245,0.347,0.662], short:'豹 2A7', country:'de', label:'豹 2A7 主战坦克', base:'segol', cost:14,
    help:'高初速主炮在开阔地表现出色，正面防护强。侧后方需要友军照应。',
    stats:{hp:167,speed:1.22,alt:null,range:[3.1,9.8],arm:[.53,1,1.35],gun:{dmg:38,v:20,reload:3.44,spread:.014}}
  },
  pzh2000: {
    mount:[-0.045,0.245,0.432,0.752], short:'PzH 2000', country:'de', label:'PzH 2000 自行榴弹炮', base:'sau', cost:14,
    help:'长炮管抛射，远距离覆盖密集队形。准备射击和瞄准需要时间，适合纵深支援。',
    stats:{hp:90,speed:1.04,fix:0,perch:null,range:[6.3,20.2],gun:{dmg:60,reload:4.55,splash:1.28}}
  }
};
export function addEquipment(types) {
  for (const [id, item] of Object.entries(EQUIPMENT)) {
    const base = types[item.base];
    const [tx,gx,y,len] = item.mount;
    const t = types[id] = { ...base, ...item.stats, name:item.label, cost:item.cost, mount:item.mount,
      gun:{ ...base.gun, ...item.stats.gun } };
    if (t.gun.kind==='lob') t.rod=[tx+gx,y,len];
  }
}

// Pivot offsets stay available before textures load, for headless play and
// deterministic network ticks. The asset check compares them with the baked rigs.
// Returns the firing port in local gun coordinates for each round of a burst.
export function gunPort(id,k=0,missile=false) {
  const s=k%2 ? 1 : -1;
  switch(id) {
    case 'phl191':return [.535,k<4?.088:.022,s*(k%4<2?.124:.056)];
    case 'himars':return [.55,k<3?.09:.025,(k%3-1)*.1];
    case 'pgz09':return [.423,0,s*.07];
    case 'gepard':return [.604,0,s*.215];
    case 'stormer':return [.33,k<2?.025:-.025,s*(k%4<2?.2065:.1535)];
    case 'pantsir':return [.115,k<2?.105:.05,s*(.15+.055*(Math.floor(k/2)%3))];
    case 'bradley':if(missile)return [-.106,.02,.18];break;
  }
  return [EQUIPMENT[id].mount[3],0,0];
}
