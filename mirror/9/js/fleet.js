import { arms } from './arms.js';
import { battery, defences } from './shipwar.js';
// Miniature game profiles. Ratings, prices, speeds and durability are for
// the game only.
// Fighting value decides the price, never the other way round: a strong type
// keeps its strength and costs more. The figures come from thousands of mixed
// battles, see tools/rate.mjs. Measure again after changing a unit.
const PRICE = {
  j36:22,f22:21,f35c:20,j20:21,f35:21,f35b:21,j35a:21,j35:22,su57:20,ef2000:17,rafale:18,f15e:17,f15j:15,j16:15,fa18e:14,typhoon:13,su35:15,j15t:12,rafalem:13,j10:12,f2a:11,j15:11,j11b:10,mirage:9,su33:11,f16c:10,tornado:10,
  kj500:9,e3:9,e767:11,e7:10,a50:9,e3f:9,e3a:9,
  ford:22,fujian:20,lincoln:22,queen:15,shandong:14,gaulle:14,kuznetsov:9,kaga:9,nanchang:22,maya:21,burke:18,sachsen:19,gorshkov:17,kunming:19,horizon:14,daring:14,yueyang:8,duke:7,mogami:9,ster:7,braunschweig:5,lafayette:7,freedom:7
};
const aircraft = [
  // key, nation, short label, description, role, length, hp, cruise, turn, missile reach,
  // radar signature: 1 is an ordinary fighter, the smaller the later it is seen
  // The carrier library supplies the same mesh in both theatres.
  ['j35','cn','歼-35','舰载隐身截击机，双弹齐射后转向脱离。',1,1.36,152,4.15,1.33,12.1,0.51],
  ['j15t','cn','歼-15T','弹射型舰载战机，重载护航，远距拦截。',0,1.53,130,3.98,1.24,11,1.02],
  ['j15','cn','歼-15','滑跃起飞的舰载战机，适合掩护预警机。',0,1.52,120,3.9,1.2,9,1.1],
  ['fa18e','us','F/A-18E','舰载多用途战机，低速转向好，超远程弹射程极远。',0,1.36,124,3.9,1.42,11,0.9],
  ['f35c','us','F-35C','大翼面舰载隐身战机，双发齐射，适合外圈巡逻。',1,1.33,154,3.98,1.32,12.3,0.49],
  ['su33','ru','苏-33','双发重型舰载战机，耐久高，适合护航。',0,1.53,122,3.97,1.24,8.6,1.12],
  ['rafalem','fr','阵风 M','鸭翼三角翼舰载战机，转弯灵活，适合近距掩护。',0,1.32,124,4.06,1.45,10.6,0.86],
  ['j35a','cn','歼-35A','第五代隐身截击机，双弹齐射后脱离重整。',1,1.34,150,4.2,1.35,12.2,0.5],
  ['j36','cn','歼-36（暂称）','无尾验证机，名称为暂称，性能为游戏设定。远程截击，转弯较慢。',1,1.61,178,4.3,1.08,13.4,0.45],
  ['j16','cn','歼-16','双座重型多用途战机，挂载多、弹种全，超远程弹专打预警机。',0,1.49,138,4.1,1.28,11.8,1],
  ['j11b','cn','歼-11B','重型护航机，挂霹雳-12 中程弹，价格低。',0,1.48,112,4.05,1.34,9,1.1],
  ['f15e','us','F-15E','重型双座战机，耐久高，挂弹多，双弹齐射；体型大，容易被发现。',1,1.46,144,4.19,1.22,11.6,1.08],
  ['f16c','us','F-16C','轻型多用途护航机，价格低，转弯灵活。',0,1.23,98,4,1.48,9,1],
  ['f15j','jp','F-15J','双发截击机，双弹齐射后脱离重整；体型大，容易被发现。',1,1.45,134,4.14,1.26,9.8,1.1],
  ['f2a','jp','F-2A','多用途护航，单发拦截，掩护预警机。',0,1.29,104,3.98,1.38,9.5,0.95],
  ['j20','cn','歼-20','远程双弹齐射。利用预警机的数据链抢先锁定，发射后转向脱离。',1,1.49,159,4.34,1.34,13.5,0.47],
  ['j10','cn','歼-10C','轻型护航机。转向快，单发导弹装填快，适合掩护预警机。',0,1.25,110,4,1.48,10.8,0.9],
  ['f22','us','F-22 猛禽','第五代制空战机，隐身和机动都是顶级，双弹齐射。',1,1.45,159,4.38,1.54,12.6,0.45],
  ['f35','us','F-35A','第五代隐身多用途战机，双弹齐射，诱饵较多。',1,1.31,142,3.98,1.32,12.4,0.48],
  ['su57','ru','苏-57','双发隐身战机，耐久高，机动出色，隐身弱于其他五代机。',1,1.51,158,4.32,1.46,11.6,0.62],
  ['su35','ru','苏-35S','双发护航机。高速转向，超远程弹打预警机，格斗弹自卫。',0,1.48,130,4.18,1.54,10.4,1.04],
  ['f35b','gb','F-35B','第五代舰载战斗机。诱饵多，擅长中远距离拦截。',1,1.31,140,3.95,1.28,12.1,0.5],
  ['typhoon','gb','台风 FGR4','双发鸭翼战斗机。转向灵活，配合长机从侧翼拦截。',0,1.37,128,4.2,1.48,11,0.85],
  ['rafale','fr','阵风 C','双发三角翼战斗机。转向快，适合侧向脱离后再次截击。',1,1.37,130,4.1,1.48,11,0.84],
  ['mirage','fr','幻影 2000','轻型单发截击机。速度较快，适合侧向进入战场。',0,1.24,96,4.05,1.36,8.8,0.98],
  ['ef2000','de','EF-2000','德国空军的欧洲战斗机。兼顾远程拦截和机动性。',1,1.37,132,4.2,1.46,11.2,0.85],
  ['tornado','de','狂风 IDS','双座变后掠翼攻击机，只带短程导弹，转向较慢，价格低。',0,1.36,108,3.8,1.1,7.4,1.12]
];
export const FLEET = {};
for (const [id,country,short,help,lead,size,hp,speed,turn,lock,sig] of aircraft) {
  const role = lead ? 'intercept' : 'escort', rails=arms(id,lead);
  FLEET[id] = {short, country, label:short + (lead ? ' · 截击' : ' · 护航'),
    help:help+(sig<.9?`对方雷达约在 ${Math.round(sig*100)}% 的距离上才能发现它。`:''),
    domain:'air', role, base:'warthog', cost:PRICE[id],
    stats:{ fighter:1, size,hp,speed:speed*.66,turn,sig,lock:lock*4.9,radar:lock*4.9+9,alt0:lead ? 11 : 9,
      flares:(lead ? 4 : 3) + Number(id.startsWith('f35')), racks:rails[0].count, arms:rails, alt:rails[0],
      range:[.7,3.6],
      // Missiles and flares are the whole armament.
      gun:{kind:'none',dmg:0,n:0,reload:28,v:29}
    }};
}

// AEW aircraft trade one escort for earlier tracks and longer guided shots.
// The German slot represents allied support, not national ownership.
for (const [id,country,short,airframe,radar] of [
  ['e767','jp','E-767','双发宽体平台，配备背负式圆盘雷达。',130],
  ['kj500','cn','空警-500','四发涡桨平台，背负固定圆盘雷达。',154],
  ['e3','us','E-3 哨兵','四发喷气平台，背负旋转雷达罩。',150],
  ['a50','ru','A-50U','高置机翼和 T 形尾翼，背负圆盘雷达。',120],
  ['e7','gb','楔尾 AEW1','双发喷气平台，机背装有长条形雷达。',142],
  ['e3f','fr','E-3F','法国空军的四发预警机，采用大型涡扇发动机。',130],
  ['e3a','de','北约 E-3A','驻德北约机队提供的协同支援。',132]
]) {
  FLEET[id]={short,country,label:short+' · 预警机',domain:'air',role:'awacs',base:'warthog',cost:PRICE[id],
    help:airframe+'后方巡航，共享雷达航迹并延伸友机锁定距离。主动扫描可扩大覆盖。无武装，需战机掩护。',
    stats:{awacs:1,radar,size:1.68,hp:110,speed:1.78,turn:.68,alt0:14,flares:4,
      racks:0,alt:null,range:[0,radar],gun:{kind:'none',dmg:0,n:0,reload:28}}};
}

// A single straight-running surface-attack torpedo is a game role. Do not
// infer a ship's real armament or ammunition from these loadouts.
const tubes=new Set(['maya','mogami','kunming','yueyang','burke','ster','duke','horizon','sachsen']);

// A flagship carries a heavier salvo. Escorts trade endurance for a second
// chance to intercept an incoming missile and a much better close-in gun.
for (const [id,country,short,label,heavy,hp,speed,reload] of [
  ['kunming','cn','052D 昆明','052D 型驱逐舰 · 昆明',1,262,0.86,4.51],
  ['maya','jp','摩耶','摩耶级驱逐舰',1,368,0.82,4.72],
  ['mogami','jp','最上','最上级护卫舰',0,204,1.05,3.41],
  ['nanchang','cn','055 南昌','055 型驱逐舰 · 南昌',1,314,0.83,4.85],
  ['yueyang','cn','054A 舟山','054A 型护卫舰 · 舟山',0,180,0.98,3.45],
  ['burke','us','伯克','阿利·伯克级驱逐舰',1,288,0.83,4.62],
  ['freedom','us','贝洛伊特','自由级濒海战斗舰 · 贝洛伊特',0,156,1.25,3.12],
  ['gorshkov','ru','戈尔什科夫','戈尔什科夫海军元帅级护卫舰',1,236,0.87,4.64],
  ['ster','ru','守护','守护级轻型护卫舰',0,160,1.03,3.35],
  ['daring','gb','勇敢','45 型驱逐舰 · 勇敢',1,280,0.84,4.91],
  ['duke','gb','铁公爵','23 型护卫舰 · 铁公爵',0,174,0.96,3.53],
  ['horizon','fr','福尔班','地平线级驱逐舰 · 福尔班',1,243,0.87,4.74],
  ['lafayette','fr','拉法叶','拉法叶级护卫舰',0,158,1,3.31],
  ['sachsen','de','萨克森','萨克森级护卫舰',1,326,0.82,4.94],
  ['braunschweig','de','不伦瑞克','不伦瑞克级轻型护卫舰',0,152,1.07,3.32]
]) {
  const m = heavy ? .1 : .085, fit=battery(id,heavy), torpedo=tubes.has(id) ? {count:['duke','horizon','sachsen','mogami'].includes(id)?4:6,range:21,v:3.9,dmg:88,reload:46} : null;
  FLEET[id] = {country,short,label,domain:'sea',role:heavy ? 'line' : 'screen',
    help:(heavy ? '区域防空掩护编队，反舰导弹齐射，近距离用舰炮。' : '前出警戒，近程防空和近防炮掩护友舰。')+
      (torpedo ? '中近距离可发射直航鱼雷，注意避开浮物。' : '适合在编队外侧掩护友舰。'),
    base:'centauro',cost:PRICE[id], mount:[5.25*m,.25*m,1.1*m,1.02*m],
    stats:{ship:1,screen:!heavy,mast:heavy?80:68,lock:heavy?74:62,arms:fit.arms,sam:fit.sams[0],sams:fit.sams,channels:fit.channels,ciws:fit.ciws,racks:fit.arms[0].count,flares:heavy?4:3,torpedo,size:16*m,wide:.34,hp:Math.round(hp*1.9),speed:speed*1.5,turn:heavy ? .52 : .78,
      arm:[.91,1,1.14],mass:heavy?2:1.5,slew:1.75,aps:1,roof:heavy?'light':'heavy',
      range:[1.8,heavy?13:11],gun:{dmg:(heavy?18:10)*(torpedo?.85:1),reload,v:9.6,spread:.023,splash:.31},
      alt:fit.arms[0]}};
}

// The sea battle reads the carrier wings' radar signatures as it was tuned with
// them; the figures in the table above are those of the air battle.
const SEA_SIG = {j35:0.64,j15t:1.06,fa18e:0.94,f35c:0.62,rafalem:0.9,f35b:0.62};
export const WINGS = new Set(['j35','j15t','fa18e','j15','su33','f35c','rafalem']);
// deck: how many aircraft it keeps in the air at once
for (const [id,country,short,wing,plane,hp,speed,interval,slots] of [
  ['fujian','cn','福建舰','j35','歼-35',450,.63,6.8,4],
  ['shandong','cn','山东舰','j15','歼-15',402,.67,8.8,3],
  ['lincoln','us','林肯号','f35c','F-35C',445,.608,7,4],
  ['kaga','jp','加贺号','f35b','F-35B',385,.754,11.5,2],
  ['ford','us','福特号','fa18e','F/A-18E',465,.61,6.4,4],
  ['kuznetsov','ru','库兹涅佐夫','su33','苏-33',410,.58,13,2],
  ['queen','gb','伊丽莎白女王','f35b','F-35B',380,.66,9,3],
  ['gaulle','fr','戴高乐号','rafalem','阵风 M',384,.69,8.8,3]
]) {
  const deck=slots*2, guard=defences(id);
  FLEET[id] = {country,short,label:short+' · 航空母舰',domain:'sea',role:'carrier',
    help:(id==='fujian'?'接管后可切换歼-35 与歼-15T，下次起飞生效。':'')+'甲板放飞 '+plane+'，绕过水面障碍攻击指定舰艇，最多 '+deck+' 架同时在空，返航整备后再次出击。远离敌舰，用护航舰保护航母。',
    base:'centauro',cost:PRICE[id],
    stats:{ship:1,mast:100,...guard,sam:guard.sams[0],flares:4,carrier:wing,deck,wingAmmo:deck*9,sigs:Object.fromEntries(aircraft.map(a=>[a[0],SEA_SIG[a[0]]??a[9]])),aircraft:plane,wingOptions:id==='fujian'?['j35','j15t']:null,size:2.08,wide:.37,hp:Math.round(hp*1.4),speed:speed*1.5,turn:.42,
      arm:[.98,1,1.09],mass:3,aps:1,range:[6,96],roof:'light',
      gun:{kind:'wing',dmg:60,n:2,reload:interval*.48,v:5.2,splash:.63}}};
}
