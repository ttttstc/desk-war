// These are game roles and values, not specifications of the real vehicles.
import { FLEET } from './fleet.js';
// A game handicap for national rosters. Mixed forces use the base values.
export const nationalGain = (nation,domain = 'land') => nation === 'cn' || nation === 'us' ? (domain === 'land' ? 1.12 : 1.06) : 1;
export const NATIONS = { cn:'中国', us:'美国', ru:'俄罗斯', gb:'英国', fr:'法国', de:'德国' };
export const EQUIPMENT = {
  ztz99a: {
    mount:[0.00645,0.1419,0.24252,0.7353], short:'99A 坦克', country:'cn', label:'99A 主战坦克', base:'segol', cost:13,
    help:'机动型主战坦克。主炮装填快，配有一次主动拦截，适合抢占坡顶。',
    stats:{ speed:1.42, hp:150, aps:1, arm:[.55,.95,1.38], alt:null, gun:{ dmg:36, reload:2.72, v:19, spread:.014 } }
  },
  phl191: {
    mount:[-0.2352,-0.1568,0.224,0.51856], short:'191 火箭炮', country:'cn', label:'191 箱式火箭炮', base:'mlrs', cost:13,
    help:'远程齐射覆盖狭窄地段，最短射程较远。发射间隙应借反斜面隐蔽。',
    stats:{ speed:1.16, hp:62, range:[6.5,18], gun:{ standoff:4.55, dmg:43, n:8, reload:11.5, wide:.95 } }
  },
  zbl08: {
    mount:[-0.0549,0.1098,0.28426,0.3477], short:'08 步战车', country:'cn', label:'08 轮式步战车', base:'centauro', cost:8,
    help:'轻装轮式底盘，短点射压制步兵，适合沿侧路快速穿插。正面对抗重甲能力较弱。',
    stats:{ speed:2.06, hp:84, range:[1.5,7.4], gun:{ kind:'round', dmg:3.6, n:8, gap:.08, air:1.2, reload:2.2, splash:0 } }
  },
  pgz09: {
    mount:[-0.05005,0.0572,0.30316,0.53625], short:'09 双管高炮', country:'cn', label:'09 式双管自行高炮', base:'flak', cost:9,
    help:'双管交替打出密集曳光，优先压制低空飞行器。短射击间隔有利于护卫车队。',
    stats:{ hp:96, speed:1.52, aa:1, up:10.4, gun:{ mini:0, spin:.04, dmg:1.23, air:4, n:18, gap:.065, reload:2.1 } }
  },
  abrams: {
    mount:[-0.0063,0.1638,0.23688,0.6615], short:'M1A2', country:'us', label:'M1A2 艾布拉姆斯', base:'segol', cost:13,
    help:'正面装甲厚，持续推进时可以为轻型车辆挡住直射火力。注意侧后方。',
    stats:{ hp:181, speed:1.06, arm:[.50,1,1.42], alt:null, gun:{ dmg:39, reload:3.6 } }
  },
  bradley: {
    mount:[-0.0518,0.1332,0.33744,0.3848], short:'M2A3 步战车', country:'us', label:'M2A3 布雷德利', base:'centauro', cost:9,
    help:'短点射机炮配合间歇发射的导弹。持续支援步兵，遭遇重甲时需要掩护。',
    stats:{ hp:100, speed:1.59, range:[1.6,7.6], gun:{kind:'round',v:22,dmg:3.8,n:7,gap:.09,spread:.018,air:1.5,reload:2.35,splash:0},
      alt:{kind:'missile',dmg:27,reload:10,n:1,gap:.3,v:7,splash:.44} }
  },
  himars: {
    mount:[-0.266,-0.152,0.27056,0.53656], short:'M142 海马斯', country:'us', label:'M142 海马斯', base:'mlrs', cost:12,
    help:'轻型发射车六发齐射，散布较集中。装填时可迅速转移到下一道掩体。',
    stats:{hp:55,speed:1.76,range:[6,17.8],gun:{standoff:4.2,dmg:40,n:6,gap:.18,reload:9.6,wide:.68,splash:.84}}
  },
  t90m: {
    mount:[0.0068,0.1428,0.24208,0.73576], short:'T-90M', country:'ru', label:'T-90M 主战坦克', base:'segol', cost:12,
    help:'低轮廓坦克。主炮和导弹交替输出，转向较快，适合在掩体之间接敌。',
    stats:{ hp:136, turn:1.78, slew:1.84, gun:{ dmg:33, reload:2.85 },
      alt:{ kind:'missile', shared:1, dmg:38, reload:5.1, n:1, v:7, splash:.52 } }
  },
  pantsir: {
    mount:[-0.196,0.0336,0.25088,0.19712], short:'铠甲 S1', country:'ru', label:'铠甲 S1 防空车', base:'pickup', cost:11,
    help:'两组发射筒轮流打出防空导弹，尾迹可见。转向较慢，适合跟在装甲部队后方。',
    stats:{hp:78,speed:1.34,turn:1.65,up:12,range:[2.8,8.1],gun:{dmg:16,air:3.5,n:4,gap:.24,reload:6.2}}
  },
  msta: {
    mount:[-0.021,0.168,0.3024,0.8316], short:'姆斯塔', country:'ru', label:'2S19 姆斯塔自行火炮', base:'sau', cost:13,
    help:'重炮沿高弧线投射榴弹，爆炸范围较大。装填慢，需要队友守住近处。',
    stats:{hp:85,speed:1.06,fix:0,perch:null,range:[5.8,19.2],gun:{dmg:60,reload:5.25,splash:1.36}}
  },
  challenger: {
    mount:[-0.0065,0.1495,0.2418,0.702], short:'挑战者 2', country:'gb', label:'挑战者 2', base:'heavy', cost:15,
    help:'重装远射主炮，适合守住坡口和长街。移动和转向缓慢，需要轻装部队配合。',
    stats:{ size:1.16, wide:.52, hp:232, aps:0, speed:.87, range:[3.3,11], gun:{ dmg:48, reload:4.7 } }
  },
  as90: {
    mount:[-0.077,0.189,0.308,0.7966], short:'AS-90', country:'gb', label:'AS-90 自行榴弹炮', base:'sau', cost:12,
    help:'转塔式火炮能快速换向，对街区背后的目标曲射。后坐明显，近身防护较弱。',
    stats:{hp:91,speed:.98,fix:0,perch:null,range:[5.1,18.4],gun:{dmg:53,reload:4.2,splash:1.17}}
  },
  stormer: {
    mount:[-0.1596,0,0.39648,0.20664], short:'风暴防空车', country:'gb', label:'风暴防空导弹车', base:'pickup', cost:8,
    help:'轻型履带防空车快速打出三发追踪弹，拦截无人机和直升机。对重甲伤害低。',
    stats:{hp:66,speed:1.69,turn:2.08,up:11.3,range:[2.3,7.2],gun:{dmg:12,air:4.2,n:3,gap:.17,v:9.2,reload:5.4}}
  },
  caesar: {
    mount:[-0.2911,-0.0142,0.3692,0.96418], short:'凯撒火炮', country:'fr', label:'凯撒自行火炮', base:'sau', cost:12,
    help:'轮式高抛火炮。装甲薄，转移速度快，可以越过矮墙支援另一条路线。',
    stats:{ speed:1.53, hp:53, range:[5,17.5], gun:{ dmg:51, reload:3.6, splash:1.08 }, perch:null }
  },
  leclerc: {
    mount:[0,0.1449,0.25116,0.7797], short:'勒克莱尔', country:'fr', label:'勒克莱尔主战坦克', base:'segol', cost:13,
    help:'较快装填与炮塔转速适合频繁切换目标。正面换血能力逊于重装坦克。',
    stats:{hp:146,turn:1.74,speed:1.41,slew:2.03,alt:null,gun:{dmg:34,reload:2.32}}
  },
  amx10: {
    mount:[-0.015,0.135,0.297,0.621], short:'AMX-10 RC', country:'fr', label:'AMX-10 RC 轮式侦察车', base:'centauro', cost:8,
    help:'六轮高速底盘搭配单发直射炮，能从侧路快速转场。开火后注意躲回掩体。',
    stats:{hp:80,speed:2.27,turn:2.26,range:[2.6,9],gun:{dmg:28,reload:2.65}}
  },
  gepard: {
    mount:[-0.0429,0.0429,0.3003,0.62491], short:'猎豹高炮', country:'de', label:'猎豹自行高炮', base:'flak', cost:10,
    help:'双联高炮优先拦截低空目标，短促连射也能压制步兵。避免单独迎战重型坦克。',
    stats:{ aa:1, hp:100, up:10, gun:{ mini:0, n:24, dmg:.97, air:4.4, gap:.057, reload:2.2 } }
  },
  leopard: {
    mount:[0,0.1548,0.24768,0.76755], short:'豹 2A7', country:'de', label:'豹 2A7 主战坦克', base:'segol', cost:14,
    help:'高初速主炮在开阔地表现出色，正面防护强。侧后方需要友军照应。',
    stats:{hp:167,speed:1.22,alt:null,range:[3.1,9.8],arm:[.53,1,1.35],gun:{dmg:38,v:20,reload:3.44,spread:.014}}
  },
  pzh2000: {
    mount:[-0.11135,0.2358,0.27772,0.92355], short:'PzH 2000', country:'de', label:'PzH 2000 自行榴弹炮', base:'sau', cost:14,
    help:'长炮管抛射，远距离覆盖密集队形。准备射击和瞄准需要时间，适合纵深支援。',
    stats:{hp:90,speed:1.04,fix:0,perch:null,range:[6.3,20.2],gun:{dmg:60,reload:4.55,splash:1.28}}
  },
  ztz100: {
    mount:[-0.03475,0.17375,0.2502,0.68805], short:'100 式坦克', country:'cn', label:'100 式主战坦克', base:'segol', cost:14,
    help:'无人炮塔搭配四面雷达，可主动拦截两次来袭导弹，装填和转向都快。车体较轻，正面硬拼不如重装坦克。',
    stats:{ hp:141, speed:1.5, turn:1.8, slew:2.1, aps:2, alt:null, range:[3,9.35], gun:{ dmg:31, reload:2.18, spread:.014 } }
  },
  gj11: {
    short:'攻击-11', country:'cn', label:'攻击-11 无人机', base:'manta', cost:11,
    help:'飞翼无人攻击机，从弹舱投放两枚重型导弹后要较长时间再装填。机体脆弱，应绕开防空车再切入。',
    stats:{ size:1.12, hp:88, speed:2.45, turn:1.9, alt0:2.4, range:[2.8,7.2], gun:{ dmg:25, reload:7.4, n:2, gap:.36, v:6.8, splash:.72 } }
  },
  mshorad: {
    mount:[-0.2363,0,0.41422,0.06116], short:'激光防空车', country:'us', label:'斯特赖克 定向能防空车', base:'laser', cost:11,
    help:'车顶激光持续照射目标，打无人机和直升机时射程更远。装甲薄，应跟在坦克后方提供掩护。',
    stats:{ aa:1, hp:82, speed:1.86, turn:2, wide:.42, arm:[.9,1.05,1.3], slew:3, up:9.4, range:[2.2,6.8], gun:{ dps:46, air:1.8, time:1.15, reload:2.9 } }
  },
  krasukha: {
    short:'克拉苏哈-4', country:'ru', label:'克拉苏哈-4 电子战车', base:'jammer', cost:6,
    help:'旋转天线在大范围内干扰来袭导弹和敌方无人机。没有武器，机动慢，必须有部队护卫。',
    stats:{ hp:70, speed:1.08, turn:1.3, jam:6.1 }
  },
  ajax: {
    mount:[-0.07315,0.16625,0.29792,0.39501], short:'阿贾克斯', country:'gb', label:'阿贾克斯 侦察战车', base:'centauro', cost:11,
    help:'40 毫米机炮短点射，射程和精度较好，适合在坡顶观察并压制轻型车辆。履带底盘比轮式侦察车耐打。',
    stats:{ hp:107, speed:1.62, turn:1.85, mass:.9, wide:.46, arm:[.72,1,1.3], range:[2,8.8], gun:{ kind:'round', v:25, dmg:5.85, n:5, gap:.15, air:1.1, reload:2.3, spread:.013, splash:0 } }
  },
  jaguar: {
    mount:[-0.06435,0.1573,0.33462,0.41041], short:'美洲豹侦察车', country:'fr', label:'美洲豹 EBRC 侦察车', base:'centauro', cost:11,
    help:'六轮侦察车，机炮压制轻甲，侧面的反坦克导弹威胁重甲。适合快速占位、打完就走。',
    stats:{ hp:92, speed:2.08, turn:2.15, range:[1.8,8], gun:{ kind:'round', v:24, dmg:6.1, n:4, gap:.15, air:1.1, reload:2.35, spread:.015, splash:0 },
      alt:{ kind:'missile', dmg:32, reload:10, n:1, gap:.3, v:7.4, splash:.46 } }
  },
  skyranger: {
    mount:[-0.1488,0.1178,0.3348,0.43772], short:'空中游骑兵', country:'de', label:'空中游骑兵 30 防空车', base:'flak', cost:11,
    help:'八轮底盘搭载 30 毫米转膛炮，用短促点射拦截远处的无人机。弹幕不如双管高炮密，胜在射程和转移速度。',
    stats:{ aa:1, hp:92, speed:1.78, turn:1.95, up:11.4, range:[2.4,7.2], gun:{ mini:0, spin:.04, n:12, dmg:1.7, air:4.6, gap:.08, reload:1.95, v:29, spread:.017 } }
  },
  df26: {
    mount:[-.473,-.043,.2924,1.13348], short:'东风-26', country:'cn', label:'火箭军 · 东风-26', base:'mlrs', cost:15,
    help:'远程单发区域打击。威力高，装填慢，近处有射击盲区。游戏中使用常规弹头。',
    stats:{ speed:.83, hp:72, turn:1.02, fix:.14, size:1.34, range:[8.4,22],
      gun:{ standoff:5.2, dmg:113, splash:1.82, n:1, reload:9.5, wide:.64 } }
  },
  ...FLEET
};
export function addEquipment(types) {
  for (const [id, item] of Object.entries(EQUIPMENT)) {
    const base = types[item.base];
    const t = types[id] = { ...base, ...item.stats, name:item.label, cost:item.cost,
      gun:{ ...base.gun, ...item.stats.gun } };
    if (!item.mount) continue;                    // aircraft and unarmed vehicles have no gun to lay
    const [tx,gx,y,len] = t.mount = item.mount;
    if (t.gun.kind==='lob') t.rod=[tx+gx,y,len];
  }
}

// Pivot offsets stay available before textures load, for headless play and
// deterministic network ticks. The asset check compares them with the baked rigs.
// mount: turret pivot x, gun pivot x from there, gun pivot y, muzzle x from the gun.
// Both the mounts and this table are written by tools/armory/rigs.py.
const PORTS = {
  phl191:[[0.51856,0.10071,-0.10992], [0.51856,0.10071,0.04464], [0.51856,0.10071,-0.04464], [0.51856,0.10071,0.10992], [0.51856,0.04713,-0.10992], [0.51856,0.04713,0.04464], [0.51856,0.04713,-0.04464], [0.51856,0.04713,0.10992]],
  pgz09:[[0.53625,0,-0.18304], [0.53625,0,0.18304]],
  himars:[[0.53656,0.10245,-0.08478], [0.53656,0.10245,0], [0.53656,0.10245,0.08478], [0.53656,0.04651,-0.08478], [0.53656,0.04651,0], [0.53656,0.04651,0.08478]],
  pantsir:[[0.19712,0.08624,-0.14672], [0.19712,0.08624,0.14672], [0.19712,0.08624,-0.17864], [0.19712,0.08624,0.17864]],
  stormer:[[0.20664,0.03192,-0.17976], [0.20664,0.03192,0.17976], [0.20664,-0.01512,-0.13272], [0.20664,-0.01512,0.13272]],
  gepard:[[0.62491,0.00143,-0.17732], [0.62491,0.00143,0.17732]]
};
const MISSILE_PORTS = {
  bradley:[[-0.01184,0.01036,-0.1924]],
  jaguar:[[-0.03575,0.03146,0.18733]]
};
// Returns the firing port in local gun coordinates for each round of a burst.
export function gunPort(id,k=0,missile=false) {
  const special = missile && MISSILE_PORTS[id] || PORTS[id];
  if (special) return [...special[k%special.length]];
  return [EQUIPMENT[id].mount[3],0,0];
}
