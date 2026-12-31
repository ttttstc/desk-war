// These are game roles and values, not specifications of the real vehicles.
import { FLEET } from './fleet.js';
// A game handicap for national rosters. Mixed forces use the base values.
export const nationalGain = (nation,domain = 'land') => nation === 'cn' || nation === 'us' ? (domain === 'land' ? 1.12 : 1.06) : 1;
export const NATIONS = { cn:'中国', us:'美国', ru:'俄罗斯', gb:'英国', fr:'法国', de:'德国', jp:'日本' };
// Prices follow measured fighting value (tools/rate.mjs). A stronger unit costs
// more; it is not made weaker to fit a price.
export const EQUIPMENT = {
  ztz99a: {
    mount:[0.00645,0.1419,0.24252,0.7353], short:'99A 坦克', country:'cn', label:'99A 主战坦克', base:'segol', cost:14,
    help:'机动型主战坦克。主炮装填快，配有一次主动拦截，适合抢占坡顶。',
    stats:{ speed:1.46, hp:166, aps:1, arm:[.53,.95,1.36], alt:null, gun:{ dmg:38, reload:2.6, v:19, spread:.014 } }
  },
  phl191: {
    mount:[-0.2352,-0.1568,0.224,0.51856], short:'191 火箭炮', country:'cn', label:'191 箱式火箭炮', base:'mlrs', cost:13,
    help:'远程齐射覆盖狭窄地段，最短射程较远。发射间隙应借反斜面隐蔽。',
    stats:{ speed:1.16, hp:62, range:[6.5,18], gun:{ standoff:4.55, dmg:46, n:8, reload:9.8, wide:.95 } }
  },
  zbl08: {
    mount:[-0.0549,0.1098,0.28426,0.3477], short:'08 步战车', country:'cn', label:'08 轮式步战车', base:'centauro', cost:8,
    help:'轻装轮式底盘，短点射压制步兵，适合沿侧路快速穿插。正面对抗重甲能力较弱。',
    stats:{ speed:2.06, hp:84, range:[1.5,7.4], gun:{ kind:'round', dmg:3.6, n:8, gap:.08, air:1.2, reload:2.2, splash:0 } }
  },
  pgz09: {
    mount:[-0.05005,0.0572,0.30316,0.53625], short:'09 双管高炮', country:'cn', label:'09 式双管自行高炮', base:'flak', cost:10,
    help:'双管交替打出密集曳光，优先压制低空飞行器。短射击间隔有利于护卫车队。',
    stats:{ hp:96, speed:1.52, aa:1, up:10.4, gun:{ mini:0, spin:.04, dmg:1.23, air:4, n:18, gap:.065, reload:2.1 } }
  },
  abrams: {
    mount:[-0.0063,0.1638,0.23688,0.6615], short:'M1A2', country:'us', label:'M1A2 艾布拉姆斯', base:'segol', cost:15,
    help:'正面装甲厚，持续推进时可以为轻型车辆挡住直射火力。注意侧后方。',
    stats:{ hp:192, speed:1.22, arm:[.49,.98,1.38], aps:1, alt:null, gun:{ dmg:40, reload:3 } }
  },
  bradley: {
    mount:[-0.0518,0.1332,0.33744,0.3848], short:'M2A3 步战车', country:'us', label:'M2A3 布雷德利', base:'centauro', cost:8,
    help:'短点射机炮配合间歇发射的导弹。持续支援步兵，遭遇重甲时需要掩护。',
    stats:{ hp:100, speed:1.59, range:[1.6,7.6], gun:{kind:'round',v:22,dmg:3.8,n:7,gap:.09,spread:.018,air:1.5,reload:2.35,splash:0},
      alt:{kind:'missile',dmg:27,reload:10,n:1,gap:.3,v:7,splash:.44} }
  },
  himars: {
    mount:[-0.266,-0.152,0.27056,0.53656], short:'M142 海马斯', country:'us', label:'M142 海马斯', base:'mlrs', cost:12,
    help:'轻型发射车六发齐射，散布较集中。装填时可迅速转移到下一道掩体。',
    stats:{hp:55,speed:1.76,range:[6,17.8],gun:{standoff:4.2,dmg:46,n:6,gap:.18,reload:8.4,wide:.68,splash:.84}}
  },
  t90m: {
    mount:[0.0068,0.1428,0.24208,0.73576], short:'T-90M', country:'ru', label:'T-90M 主战坦克', base:'segol', cost:12,
    help:'低轮廓坦克。主炮和导弹交替输出，转向较快，适合在掩体之间接敌。',
    stats:{ hp:136, turn:1.78, slew:1.84, gun:{ dmg:33, reload:2.85 },
      alt:{ kind:'missile', shared:1, dmg:38, reload:5.1, n:1, v:7, splash:.52 } }
  },
  pantsir: {
    mount:[-0.196,0.0336,0.25088,0.19712], short:'铠甲 S1', country:'ru', label:'铠甲 S1 防空车', base:'pickup', cost:12,
    help:'两组发射筒轮流打出防空导弹，尾迹可见。转向较慢，适合跟在装甲部队后方。',
    stats:{hp:78,speed:1.34,turn:1.65,up:12,range:[2.8,8.1],gun:{dmg:16,air:3.5,n:4,gap:.24,reload:6.2}}
  },
  msta: {
    mount:[-0.021,0.168,0.3024,0.8316], short:'姆斯塔', country:'ru', label:'2S19 姆斯塔自行火炮', base:'sau', cost:11,
    help:'重炮沿高弧线投射榴弹，爆炸范围较大。装填慢，需要队友守住近处。',
    stats:{hp:85,speed:1.06,fix:0,perch:null,range:[5.8,19.2],gun:{dmg:60,reload:5.25,splash:1.36}}
  },
  challenger: {
    mount:[-0.0065,0.1495,0.2418,0.702], short:'挑战者 2', country:'gb', label:'挑战者 2', base:'heavy', cost:15,
    help:'重装远射主炮，适合守住坡口和长街。移动和转向缓慢，需要轻装部队配合。',
    stats:{ size:1.16, wide:.52, hp:232, aps:0, speed:.87, range:[3.3,11], gun:{ dmg:48, reload:4.7 } }
  },
  as90: {
    mount:[-0.077,0.189,0.308,0.7966], short:'AS-90', country:'gb', label:'AS-90 自行榴弹炮', base:'sau', cost:11,
    help:'转塔式火炮能快速换向，对街区背后的目标曲射。后坐明显，近身防护较弱。',
    stats:{hp:91,speed:.98,fix:0,perch:null,range:[5.1,18.4],gun:{dmg:53,reload:4.2,splash:1.17}}
  },
  stormer: {
    mount:[-0.1596,0,0.39648,0.20664], short:'风暴防空车', country:'gb', label:'风暴防空导弹车', base:'pickup', cost:8,
    help:'轻型履带防空车快速打出三发追踪弹，拦截无人机和直升机。对重甲伤害低。',
    stats:{hp:66,speed:1.69,turn:2.08,up:11.3,range:[2.3,7.2],gun:{dmg:12,air:4.2,n:3,gap:.17,v:9.2,reload:5.4}}
  },
  caesar: {
    mount:[-0.2911,-0.0142,0.3692,0.96418], short:'凯撒火炮', country:'fr', label:'凯撒自行火炮', base:'sau', cost:11,
    help:'轮式高抛火炮。装甲薄，转移速度快，可以越过矮墙支援另一条路线。',
    stats:{ speed:1.53, hp:53, range:[5,17.5], gun:{ dmg:51, reload:3.6, splash:1.08 }, perch:null }
  },
  leclerc: {
    mount:[0,0.1449,0.25116,0.7797], short:'勒克莱尔', country:'fr', label:'勒克莱尔主战坦克', base:'segol', cost:14,
    help:'较快装填与炮塔转速适合频繁切换目标。正面换血能力逊于重装坦克。',
    stats:{hp:146,turn:1.74,speed:1.41,slew:2.03,alt:null,gun:{dmg:34,reload:2.32}}
  },
  amx10: {
    mount:[-0.015,0.135,0.297,0.621], short:'AMX-10 RC', country:'fr', label:'AMX-10 RC 轮式侦察车', base:'centauro', cost:9,
    help:'六轮高速底盘搭配单发直射炮，能从侧路快速转场。开火后注意躲回掩体。',
    stats:{hp:80,speed:2.27,turn:2.26,range:[2.6,9],gun:{dmg:28,reload:2.65}}
  },
  gepard: {
    mount:[-0.0429,0.0429,0.3003,0.62491], short:'猎豹高炮', country:'de', label:'猎豹自行高炮', base:'flak', cost:11,
    help:'双联高炮优先拦截低空目标，短促连射也能压制步兵。避免单独迎战重型坦克。',
    stats:{ aa:1, hp:100, up:10, gun:{ mini:0, n:24, dmg:.97, air:4.4, gap:.057, reload:2.2 } }
  },
  leopard: {
    mount:[0,0.1548,0.24768,0.76755], short:'豹 2A7', country:'de', label:'豹 2A7 主战坦克', base:'segol', cost:15,
    help:'高初速主炮在开阔地表现出色，正面防护强。侧后方需要友军照应。',
    stats:{hp:180,speed:1.3,aps:1,alt:null,range:[3.1,9.8],arm:[.51,.98,1.33],gun:{dmg:40,v:20,reload:3,spread:.014}}
  },
  pzh2000: {
    mount:[-0.11135,0.2358,0.27772,0.92355], short:'PzH 2000', country:'de', label:'PzH 2000 自行榴弹炮', base:'sau', cost:13,
    help:'长炮管抛射，远距离覆盖密集队形。准备射击和瞄准需要时间，适合纵深支援。',
    stats:{hp:90,speed:1.04,fix:0,perch:null,range:[6.3,20.2],gun:{dmg:60,reload:4.55,splash:1.28}}
  },
  ztz100: {
    mount:[-0.03475,0.17375,0.2502,0.68805], short:'100 式坦克', country:'cn', label:'100 式主战坦克', base:'segol', cost:16,
    help:'无人炮塔搭配四面雷达，可主动拦截两次来袭导弹，装填和转向都快。车体较轻，正面硬拼不如重装坦克。',
    stats:{ hp:160, speed:1.52, turn:1.8, slew:2.1, aps:2, alt:null, range:[3,9.35], gun:{ dmg:35, reload:2.18, spread:.014 } }
  },
  gj11: {
    short:'攻击-11', country:'cn', label:'攻击-11 无人机', base:'manta', cost:11,
    help:'飞翼无人攻击机，从弹舱投放两枚重型导弹后要较长时间再装填。机体脆弱，应绕开防空车再切入。',
    stats:{ size:1.12, hp:88, speed:2.45, turn:1.9, alt0:2.4, range:[2.8,7.2], gun:{ dmg:25, reload:7.4, n:2, gap:.36, v:6.8, splash:.72 } }
  },
  mshorad: {
    mount:[-0.2363,0,0.41422,0.06116], short:'激光防空车', country:'us', label:'斯特赖克 定向能防空车', base:'laser', cost:12,
    help:'车顶激光持续照射目标，打无人机和直升机时射程更远。装甲薄，应跟在坦克后方提供掩护。',
    stats:{ aa:1, hp:82, speed:1.86, turn:2, wide:.42, arm:[.9,1.05,1.3], slew:3, up:9.4, range:[2.2,6.8], gun:{ dps:46, air:1.8, time:1.15, reload:2.9 } }
  },
  krasukha: {
    short:'克拉苏哈-4', country:'ru', label:'克拉苏哈-4 电子战车', base:'jammer', cost:4,
    help:'旋转天线在大范围内干扰来袭导弹和敌方无人机。没有武器，机动慢，必须有部队护卫。',
    stats:{ hp:70, speed:1.08, turn:1.3, jam:6.1 }
  },
  ajax: {
    mount:[-0.07315,0.16625,0.29792,0.39501], short:'阿贾克斯', country:'gb', label:'阿贾克斯 侦察战车', base:'centauro', cost:12,
    help:'40 毫米机炮短点射，射程和精度较好，适合在坡顶观察并压制轻型车辆。履带底盘比轮式侦察车耐打。',
    stats:{ hp:107, speed:1.62, turn:1.85, mass:.9, wide:.46, arm:[.72,1,1.3], range:[2,8.8], gun:{ kind:'round', v:25, dmg:5.85, n:5, gap:.15, air:1.1, reload:2.3, spread:.013, splash:0 } }
  },
  jaguar: {
    mount:[-0.06435,0.1573,0.33462,0.41041], short:'美洲豹侦察车', country:'fr', label:'美洲豹 EBRC 侦察车', base:'centauro', cost:10,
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
    mount:[-0.473,-0.043,0.2924,1.13348], short:'东风-26', country:'cn', label:'火箭军 · 东风-26', base:'mlrs', cost:12,
    help:'远程单发区域打击。威力高，装填慢，近处有射击盲区。游戏中使用常规弹头。',
    stats:{ speed:.83, hp:72, turn:1.02, fix:.14, size:1.34, range:[8.4,22],
      gun:{ standoff:5.2, dmg:160, splash:1.95, n:1, reload:8.6, wide:.64 } }
  },
  ztq15: {
    mount:[-0.02675,0.19082,0.26753,0.72895], short:'15 式轻坦', country:'cn', label:'15 式轻坦', base:'segol', cost:10,
    help:'轻型履带车。利用高机动绕侧，避免正面换血。',
    stats:{hp:98,speed:1.91,size:.98,aps:0,arm:[.78,1.04,1.28],alt:null,gun:{dmg:30,reload:2.85}}
  },
  plz05: {
    mount:[-0.13258,0.20036,0.28476,0.86316], short:'PLZ-05 自行加榴炮', country:'cn', label:'PLZ-05 自行加榴炮', base:'sau', cost:13,
    help:'长炮管履带火炮，弹着范围较大，适合打击集结点。',
    stats:{hp:78,speed:1.07,range:[5.8,20],gun:{dmg:62,reload:4.16,splash:1.38}}
  },
  m109a7: {
    mount:[-0.10676,0.23416,0.33347,0.75089], short:'M109A7 帕拉丁', country:'us', label:'M109A7 帕拉丁', base:'sau', cost:11,
    help:'履带自行榴弹炮。射击间隔较短，需要近防掩护。',
    stats:{hp:82,speed:1.06,gun:{dmg:55,reload:3.62,splash:1.25}}
  },
  m1126: {
    mount:[0.03833,0.03079,0.31063,0.18863], short:'M1126 斯特赖克', country:'us', label:'M1126 斯特赖克', base:'centauro', cost:6,
    help:'轮式输送车，遥控机枪扫射步兵和轻型目标。',
    stats:{hp:74,speed:2.27,range:[.65,6.2],gun:{kind:'round',dmg:1.94,n:12,gap:.064,v:23,reload:2.6,splash:0}}
  },
  type10: {
    mount:[0.02202,0.23388,0.25601,0.67953], short:'10 式主战坦克', country:'jp', label:'10 式主战坦克', base:'segol', cost:14,
    help:'楔形装甲与快速装填，适合在短窗口内抢射。',
    stats:{hp:146,speed:1.53,arm:[.57,.97,1.31],alt:null,gun:{dmg:34,reload:2.59}}
  },
  type16: {
    mount:[-0.09405,0.17583,0.29028,0.56513], short:'16 式机动战斗车', country:'jp', label:'16 式机动战斗车', base:'centauro', cost:11,
    help:'八轮直射火力车。转移快，侧面防护较薄。',
    stats:{hp:94,speed:2.19,gun:{dmg:32,reload:3.1}}
  },
  boxer: {
    mount:[-0.01764,0.0076,0.35587,0.14414], short:'拳师犬 MIV', country:'gb', label:'拳师犬 MIV 装甲输送车', base:'centauro', cost:8,
    help:'八轮装甲车，机枪连射压制步兵。侧面防护较好，缺少反坦克火力。',
    stats:{size:1.01,hp:109,speed:1.77,turn:1.93,arm:[.76,.88,1.23],range:[1.1,6.4],gun:{kind:'round',n:10,gap:.076,v:23,dmg:2.54,reload:2.25,splash:0}}
  },
  fennek: {
    mount:[0.04906,0.00677,0.31857,0.12848], short:'非洲狐', country:'de', label:'非洲狐 Fennek 侦察车', base:'centauro', cost:5,
    help:'低矮四轮侦察车，机动快。看得见时标定 9 格内最近的敌车，全队对它伤害 +18%，还能识破静默。薄装甲怕直射炮。',
    stats:{scout:1,size:.83,hp:57,speed:2.54,turn:2.44,wide:.42,arm:[.94,1.12,1.32],range:[.9,5.9],gun:{kind:'round',n:8,gap:.081,v:22,dmg:2.13,reload:2.12,splash:0}}
  },
  type19: {
    mount:[-0.3338,0.0198,0.3234,0.8527], short:'19 式轮式炮', country:'jp', label:'19 式轮式自行榴弹炮', base:'sau', cost:11,
    help:'四轴卡车上的长管榴弹炮。转场快，适合越过掩体打击集群，近身防护弱。',
    stats:{size:1.08,hp:61,speed:1.58,turn:1.31,range:[5.9,18.8],arm:[.96,1.16,1.36],gun:{dmg:59,reload:4.52,splash:1.24}}
  },
  type99: {
    mount:[-0.13692,0.21369,0.3044,0.85855], short:'99 式自行榴弹炮', country:'jp', label:'99 式自行榴弹炮', base:'sau', cost:14,
    help:'远程曲射，擅长压制掩体后的重甲。',
    stats:{hp:77,speed:1.01,range:[6.3,20.6],gun:{dmg:67,reload:4.4,splash:1.32}}
  },
  sprut: {
    mount:[-0.02366,0.14076,0.24361,0.80279], short:'2S25 章鱼-SD', country:'ru', label:'2S25 章鱼-SD', base:'centauro', cost:11,
    help:'轻型履带反坦克车。单发威力高，耐久较低。',
    stats:{hp:84,speed:1.89,gun:{dmg:39,reload:3.65}}
  },
  archer: {
    mount:[-0.43434,0.06465,0.24012,0.66954], short:'弓箭手自行榴弹炮', country:'gb', label:'弓箭手自行榴弹炮', base:'sau', cost:12,
    help:'轮式自行榴弹炮。两发短促齐射后转移。',
    stats:{hp:69,speed:1.58,range:[6,20],gun:{dmg:36,n:2,gap:.52,reload:4.96}}
  },
  bmp3: {
    mount:[0.01158,0.10964,0.24962,0.50915], short:'BMP-3', country:'ru', label:'BMP-3', base:'centauro', cost:10,
    help:'双炮武器站，机炮点射与大口径直射配合。',
    stats:{hp:93,speed:1.84,size:0.96,range:[1.15,7.9],gun:{kind:'round',v:24,dmg:4.16,n:6,gap:.104,reload:2.43,splash:0},alt:{kind:'missile',dmg:31,n:1,gap:.2,v:8.9,reload:9.35,splash:.411}}
  },
  type89: {
    mount:[-0.03252,0.12827,0.30892,0.38168], short:'89式步战车', country:'jp', label:'89式步战车', base:'centauro', cost:9,
    help:'机炮压制步兵，导弹用于反装甲。',
    stats:{hp:99,speed:1.69,size:0.96,range:[1.15,7.9],gun:{kind:'round',v:24,dmg:4.16,n:6,gap:.104,reload:2.43,splash:0},alt:{kind:'missile',dmg:31,n:1,gap:.2,v:8.9,reload:9.35,splash:.411}}
  },
  puma: {
    mount:[-0.03562,0.10149,0.28988,0.39023], short:'美洲狮步战车', country:'de', label:'美洲狮步战车', base:'centauro', cost:11,
    help:'机炮压制步兵，导弹用于反装甲。',
    stats:{hp:112,speed:1.7,size:0.96,range:[1.15,7.9],gun:{kind:'round',v:24,dmg:4.16,n:6,gap:.104,reload:2.43,splash:0},alt:{kind:'missile',dmg:31,n:1,gap:.2,v:8.9,reload:9.35,splash:.411}}
  },
  wiesel: {
    mount:[-0.12051,0.07536,0.28766,0.36871], short:'鼬鼠1型', country:'de', label:'鼬鼠1型', base:'centauro', cost:6,
    help:'轻型履带火力车，机炮快射，适合袭扰。',
    stats:{hp:55,speed:2.27,size:0.72,range:[1.15,7.9],gun:{kind:'round',v:24,dmg:2.76,n:6,gap:.104,reload:2.43,splash:0}}
  },
  patriot: {
    mount:[-0.44551,0,0.18916,0.45796], short:'爱国者', country:'us', label:'爱国者', base:'pickup', cost:14,
    help:'远程防空导弹车。双弹拦截空中目标，近距离需要友军保护。',
    stats:{hp:72,speed:1.2,aa:1,size:1.12,up:15,range:[3.5,6.8],gun:{dmg:20,air:3.7,reload:5.7,n:2,gap:.33,v:10.4}}
  },
  type03: {
    mount:[-0.41555,0,0.23865,0.45219], short:'03式中程防空', country:'jp', label:'03式中程防空', base:'pickup', cost:11,
    help:'远程防空导弹车。双弹拦截空中目标，近距离需要友军保护。',
    stats:{hp:72,speed:1.2,aa:1,size:1.12,up:13.8,range:[3.5,6.8],gun:{dmg:17,air:3.7,reload:5.7,n:2,gap:.33,v:10.4}}
  },
  mamba: {
    mount:[-0.40994,0,0.24792,0.46975], short:'曼巴SAMP/T', country:'fr', label:'曼巴SAMP/T', base:'pickup', cost:10,
    help:'远程防空导弹车。双弹拦截空中目标，近距离需要友军保护。',
    stats:{hp:72,speed:1.2,aa:1,size:1.12,up:14.5,range:[3.5,6.8],gun:{dmg:18,air:3.7,reload:5.7,n:2,gap:.33,v:10.4}}
  },
  z10: {
    short:'直-10', country:'cn', label:'直-10', base:'heli', cost:16,
    help:'武装直升机。利用遮蔽升起发射火箭弹，齐射后退回低空。',
    stats:{hp:104,speed:3.01,size:1.36,perch:[.415,-.087,0],gun:{dmg:13,reload:6.7}}
  },
  ka52: {
    short:'卡-52', country:'ru', label:'卡-52', base:'heli', cost:17,
    help:'武装直升机。利用遮蔽升起发射火箭弹，齐射后退回低空。',
    stats:{hp:122,speed:2.81,size:1.36,perch:[.415,-.087,0],gun:{dmg:15,reload:6.7}}
  },
  ah1s: {
    short:'AH-1S眼镜蛇', country:'jp', label:'AH-1S眼镜蛇', base:'heli', cost:15,
    help:'武装直升机。利用遮蔽升起发射火箭弹，齐射后退回低空。',
    stats:{hp:89,speed:3.06,size:1.36,perch:[.415,-.087,0],gun:{dmg:11,reload:6.7}}
  },
  tigerhad: {
    short:'虎式HAD', country:'fr', label:'虎式HAD', base:'heli', cost:18,
    help:'武装直升机。利用遮蔽升起发射火箭弹，齐射后退回低空。',
    stats:{hp:101,speed:3.13,size:1.36,perch:[.415,-.087,0],gun:{dmg:13,reload:6.7}}
  },
  tigeruht: {
    short:'虎式UHT', country:'de', label:'虎式UHT', base:'heli', cost:17,
    help:'武装直升机。利用遮蔽升起发射火箭弹，齐射后退回低空。',
    stats:{hp:99,speed:3.16,size:1.36,perch:[.415,-.087,0],gun:{dmg:13,reload:6.7}}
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
  gepard:[[0.62491,0.00143,-0.17732], [0.62491,0.00143,0.17732]],
  patriot:[[0.45796,0.02655,-0.04708], [0.45796,0.02655,0.04708], [0.45796,-0.02655,-0.04708], [0.45796,-0.02655,0.04708]],
  type03:[[0.45219,0.0335,-0.0792], [0.45219,0.0335,0], [0.45219,0.0335,0.0792], [0.45219,-0.0335,-0.0792], [0.45219,-0.0335,0], [0.45219,-0.0335,0.0792]],
  mamba:[[0.46975,0.0348,-0.09256], [0.46975,0.0348,-0.03085], [0.46975,0.0348,0.03085], [0.46975,0.0348,0.09256], [0.46975,-0.0348,-0.09256], [0.46975,-0.0348,-0.03085], [0.46975,-0.0348,0.03085], [0.46975,-0.0348,0.09256]]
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
