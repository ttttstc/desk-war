// Miniature game profiles. Ratings, prices, speeds and durability are for
// the game only. A player can buy a pair of complementary aircraft for 25.
const aircraft = [
  // key, nation, short label, description, role, length, hp, cruise, turn, missile reach, cannon burst
  // The carrier library supplies the same mesh in both theatres.
  ['j35','cn','歼-35','舰载隐身截击机，双弹齐射后转向脱离。',1,1.36,124,4.15,1.31,11.58,16],
  ['j15t','cn','歼-15T','弹射型舰载战机，重载护航，远距拦截。',0,1.53,127,3.96,1.22,9.74,19],
  ['j15','cn','歼-15','滑跃起飞的舰载战机，适合掩护预警机。',0,1.52,123,3.9,1.2,9.04,19],
  ['fa18e','us','F/A-18E','单座舰载多用途战机，适合低速转向掩护。',0,1.36,117,3.87,1.42,9.48,20],
  ['f35c','us','F-35C','大翼面舰载隐身战机，双发齐射，适合外圈巡逻。',1,1.33,126,4.05,1.28,11.48,17],
  ['su33','ru','苏-33','双发重型舰载战机，耐久高，适合护航。',0,1.53,125,3.97,1.24,9.22,19],
  ['rafalem','fr','阵风 M','鸭翼三角翼舰载战机，转弯灵活，适合近距掩护。',0,1.32,112,4.08,1.44,9.6,18],
  ['j35a','cn','歼-35A','双发截击，双弹齐射后脱离重整。',1,1.34,122,4.21,1.32,11.68,16],
  ['j36','cn','歼-36（暂称）','无尾验证机，名称为暂称，性能为游戏设定。远程截击，转弯较慢。',1,1.61,143,4.17,1.02,12.21,14],
  ['j16','cn','歼-16','多用途护航，单发拦截，掩护预警机。',0,1.49,118,3.98,1.24,9.2,19],
  ['j11b','cn','歼-11B','多用途护航，单发拦截，掩护预警机。',0,1.48,106,4.05,1.39,8.78,18],
  ['f15e','us','F-15E','双发截击，双弹齐射后脱离重整。',1,1.46,141,4.19,1.22,11.04,17],
  ['f16c','us','F-16C','多用途护航，单发拦截，掩护预警机。',0,1.23,95,3.99,1.48,8.84,19],
  ['f15j','jp','F-15J','双发截击，双弹齐射后脱离重整。',1,1.45,134,4.14,1.28,11.29,16],
  ['f2a','jp','F-2A','多用途护航，单发拦截，掩护预警机。',0,1.29,104,3.98,1.37,9.05,18],
  ['j20','cn','歼-20','远程双弹齐射。利用预警机的数据链抢先锁定，发射后转向脱离。',1,1.49,132,4.18,1.16,11.8,15],
  ['j10','cn','歼-10C','轻型护航机。转向快，单发导弹装填快，适合掩护预警机。',0,1.25,97,3.82,1.46,8.8,18],
  ['f22','us','F-22 猛禽','制空战斗机。双弹齐射后快速转向，拉开距离等待下一轮。',1,1.45,127,4.13,1.38,10.6,16],
  ['f35','us','F-35A','第五代多用途战斗机。机身紧凑，有较多诱饵，适合中程截击。',0,1.31,107,3.78,1.29,9.6,16],
  ['su57','ru','苏-57','双发宽机身，耐久高，适合在编队前方吸引火力。',1,1.51,146,4.06,1.21,10.7,15],
  ['su35','ru','苏-35S','双发护航机。高速转向，导弹单发拦截，机炮用于自卫。',0,1.48,102,3.9,1.42,8.6,19],
  ['f35b','gb','F-35B','第五代舰载战斗机。诱饵多，擅长中远距离拦截。',1,1.31,137,3.94,1.24,11.2,15],
  ['typhoon','gb','台风 FGR4','双发鸭翼战斗机。转向灵活，配合长机从侧翼拦截。',0,1.37,102,3.93,1.39,9.2,17],
  ['rafale','fr','阵风 C','双发三角翼战斗机。转向快，适合侧向脱离后再次截击。',1,1.37,130,4.06,1.36,10.9,16],
  ['mirage','fr','幻影 2000','轻型单发截击机。速度较快，适合侧向进入战场。',0,1.24,101,4.02,1.37,9.4,16],
  ['ef2000','de','EF-2000','德国空军的欧洲战斗机。兼顾远程拦截和机动性。',1,1.37,133,4.12,1.29,11,16],
  ['tornado','de','狂风 IDS','双座变后掠翼攻击机。游戏中担任护航，耐久高，转向较慢。',0,1.36,119,3.76,1.19,8.9,19]
];
export const FLEET = {};
for (const [id,country,short,help,lead,size,hp,speed,turn,lock,n] of aircraft) {
  const role = lead ? 'intercept' : 'escort';
  FLEET[id] = {short, country, label:short + (lead ? ' · 截击' : ' · 护航'), help,
    domain:'air', role, base:'warthog', cost:({j15t:11,j10:9,j16:11,j36:17,f16c:9,f35:11})[id] ?? (lead ? 15 : 10),
    stats:{ fighter:1, size,hp,speed:speed*.66,turn,lock:lock*3.25,radar:lock*3.25+6,alt0:lead ? 5.8 : 4.6,
      flares:(lead ? 3 : 2) + Number(id.startsWith('f35')), racks:lead ? 8 : 6,
      range:[.7,lead ? 3.6 : 3.2],
      gun:{dmg:lead ? 2.3 : 1.92, air:1.38, n, gap:.034, reload:lead ? 2.22 : 1.95, v:29, spread:.016},
      alt:{kind:'missile',dmg:lead ? 40 : 38, n:lead ? 2 : 1, gap:.38, reload:lead ? 11 : 8, v:10.8, life:7.2, splash:.43}
    }};
}

// AEW aircraft trade one escort for earlier tracks and longer guided shots.
// The German slot represents allied support, not national ownership.
for (const [id,country,short,airframe] of [
  ['e767','jp','E-767','双发宽体平台，配备背负式圆盘雷达。'],
  ['kj500','cn','空警-500','四发涡桨平台，背负固定圆盘雷达。'],
  ['e3','us','E-3 哨兵','四发喷气平台，背负旋转雷达罩。'],
  ['a50','ru','A-50U','高置机翼和 T 形尾翼，背负圆盘雷达。'],
  ['e7','gb','楔尾 AEW1','双发喷气平台，机背装有长条形雷达。'],
  ['e3f','fr','E-3F','法国空军的四发预警机，采用大型涡扇发动机。'],
  ['e3a','de','北约 E-3A','驻德北约机队提供的协同支援。']
]) {
  FLEET[id]={short,country,label:short+' · 预警机',domain:'air',role:'awacs',base:'warthog',cost:10,
    help:airframe+'后方巡航，共享雷达航迹并延伸友机锁定距离。主动扫描可扩大覆盖。无武装，需战机掩护。',
    stats:{awacs:1,radar:84,size:1.68,hp:110,speed:1.78,turn:.68,alt0:7.4,flares:3,
      racks:0,alt:null,range:[0,84],gun:{kind:'none',dmg:0,n:0,reload:28}}};
}

// A single straight-running surface-attack torpedo is a game role. Do not
// infer a ship's real armament or ammunition from these loadouts.
const tubes=new Set(['maya','mogami','kunming','yueyang','burke','ster','duke','horizon','sachsen']);

// A flagship carries a heavier salvo. Escorts trade endurance for a second
// chance to intercept an incoming missile and a much better close-in gun.
for (const [id,country,short,label,heavy,hp,speed,reload] of [
  ['kunming','cn','052D 昆明','052D 型驱逐舰 · 昆明',1,251,.86,4.51],
  ['maya','jp','摩耶','摩耶级驱逐舰',1,259,.819,4.72],
  ['mogami','jp','最上','最上级护卫舰',0,171,1.05,3.41],
  ['nanchang','cn','055 南昌','055 型驱逐舰 · 南昌',1,265,.79,4.9],
  ['yueyang','cn','054A 舟山','054A 型护卫舰 · 舟山',0,172,.98,3.45],
  ['burke','us','伯克','阿利·伯克级驱逐舰',1,264,.83,4.62],
  ['freedom','us','贝洛伊特','自由级濒海战斗舰 · 贝洛伊特',0,161,1.17,3.12],
  ['gorshkov','ru','戈尔什科夫','戈尔什科夫海军元帅级护卫舰',1,245,.87,4.64],
  ['ster','ru','守护','守护级轻型护卫舰',0,166,1.03,3.35],
  ['daring','gb','勇敢','45 型驱逐舰 · 勇敢',1,263,.82,4.91],
  ['duke','gb','铁公爵','23 型护卫舰 · 铁公爵',0,177,.96,3.53],
  ['horizon','fr','福尔班','地平线级驱逐舰 · 福尔班',1,250,.87,4.74],
  ['lafayette','fr','拉法叶','拉法叶级护卫舰',0,164,1.05,3.31],
  ['sachsen','de','萨克森','萨克森级护卫舰',1,269,.79,4.94],
  ['braunschweig','de','不伦瑞克','不伦瑞克级轻型护卫舰',0,163,1.07,3.32]
]) {
  const m = heavy ? .1 : .085, torpedo=tubes.has(id) ? {range:13,v:2.55,dmg:44,reload:28} : null;
  FLEET[id] = {country,short,label,domain:'sea',role:heavy ? 'line' : 'screen',
    help:(heavy ? '远程反舰导弹双发齐射，近距离用舰炮压制。' : '远射反舰导弹，近防炮掩护友舰，拦截导弹和舰载机。')+
      (torpedo ? '中近距离可发射直航鱼雷，注意避开浮物。' : '适合在编队外侧掩护友舰。'),
    base:'centauro',cost:({kunming:14,nanchang:16})[id] ?? (heavy?15:10), mount:[5.25*m,.25*m,1.1*m,1.02*m],
    stats:{ship:1,screen:!heavy,lock:heavy?27:23,torpedo,size:16*m,wide:.34,hp,speed,turn:heavy ? .52 : .78,
      arm:[.91,1,1.14],mass:heavy?2:1.5,slew:1.75,aps:heavy?1:2,roof:heavy?'light':'heavy',
      range:[2.8,heavy?10.2:8.4],gun:{dmg:(heavy?18:10)*(torpedo?.85:1),reload,v:9.6,spread:.023,splash:.31},
      alt:{kind:'missile',dmg:heavy?17:15,n:heavy?2:1,gap:.61,reload:heavy?17:16,v:4.6,life:9.6,splash:.47}}};
}

export const WINGS = new Set(['j35','j15t','fa18e','j15','su33','f35c','rafalem']);
for (const [id,country,short,wing,aircraft,hp,speed,interval] of [
  ['fujian','cn','福建舰','j35','歼-35',407,.63,14],
  ['shandong','cn','山东舰','j15','歼-15',393,.67,13.65],
  ['lincoln','us','林肯号','f35c','F-35C',415,.608,14.2],
  ['kaga','jp','加贺号','f35b','F-35B',365,.754,13.4],
  ['ford','us','福特号','fa18e','F/A-18E',420,.61,14],
  ['kuznetsov','ru','库兹涅佐夫','su33','苏-33',432,.58,14.7],
  ['queen','gb','伊丽莎白女王','f35b','F-35B',397,.66,13.7],
  ['gaulle','fr','戴高乐号','rafalem','阵风 M',384,.69,13.4]
]) {
  FLEET[id] = {country,short,label:short+' · 航空母舰',domain:'sea',role:'carrier',
    help:(id==='fujian'?'接管后可切换歼-35 与歼-15T，下次起飞生效。':'')+'甲板放飞 '+aircraft+'，绕过水面障碍攻击指定舰艇，返航整备后再次出击。远离敌舰，用护航舰保护航母。',
    base:'centauro',cost:({fujian:26,shandong:24})[id] ?? 25,
    stats:{ship:1,carrier:wing,aircraft,wingOptions:id==='fujian'?['j35','j15t']:null,size:2.08,wide:.37,hp,speed,turn:.42,
      arm:[.98,1,1.09],mass:3,aps:1,range:[6,35],roof:'light',
      gun:{kind:'wing',dmg:60,n:2,reload:interval,v:5.2,splash:.63}}};
}
