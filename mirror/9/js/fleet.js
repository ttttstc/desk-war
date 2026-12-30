// Miniature game profiles. Ratings, prices, speeds and durability are for
// the game only. A player can buy a pair of complementary aircraft for 25.
const aircraft = [
  // key, nation, short label, description, role, length, hp, cruise, turn, missile reach, cannon burst
  ['j20','cn','歼-20','第五代战斗机。远距离先发射导弹，转入近战时让歼-10C 牵制对手。',1,1.49,132,4.18,1.16,11.8,15],
  ['j10','cn','歼-10C','单发鸭翼战斗机。转弯快，适合低空缠斗，耐久较低。',0,1.25,97,3.82,1.46,8.8,18],
  ['f22','us','F-22 猛禽','第五代制空战斗机。爬升快，近距离转向灵活，适合追击。',1,1.45,127,4.13,1.38,10.6,16],
  ['f35','us','F-35A','第五代多用途战斗机。机身紧凑，有较多诱饵，适合中程截击。',0,1.31,107,3.78,1.29,9.6,16],
  ['su57','ru','苏-57','第五代战斗机。双发宽机身，耐久高，适合正面突入。',1,1.51,146,4.06,1.21,10.7,15],
  ['su35','ru','苏-35S','双发战斗机。机炮连射时间长，适合在近距离持续追击。',0,1.48,102,3.9,1.42,8.6,19],
  ['f35b','gb','F-35B','第五代舰载战斗机。诱饵多，擅长中远距离拦截。',1,1.31,137,3.94,1.24,11.2,15],
  ['typhoon','gb','台风 FGR4','双发鸭翼战斗机。善于转弯截击，配合长机追击落单目标。',0,1.37,102,3.93,1.39,9.2,17],
  ['rafale','fr','阵风 C','双发三角翼战斗机。转向快，能在发射导弹后继续用机炮追击。',1,1.37,130,4.06,1.36,10.9,16],
  ['mirage','fr','幻影 2000','轻型单发截击机。速度较快，适合侧向进入战场。',0,1.24,101,4.02,1.37,9.4,16],
  ['ef2000','de','EF-2000','德国空军的欧洲战斗机。中程拦截和近战机炮火力均衡。',1,1.37,133,4.12,1.29,11,16],
  ['tornado','de','狂风 IDS','双座变后掠翼攻击机。游戏中担任护航，耐久高，转向较慢。',0,1.36,119,3.76,1.19,8.9,19]
];
export const FLEET = {};
for (const [id,country,short,help,lead,size,hp,speed,turn,lock,n] of aircraft) {
  const role = lead ? 'intercept' : 'escort';
  FLEET[id] = {short, country, label:short + (lead ? ' · 截击' : ' · 护航'), help,
    domain:'air', role, base:'warthog', cost:lead ? 15 : 10,
    stats:{ fighter:1, size,hp,speed,turn,lock,alt0:lead ? 2.82 : 2.14,
      flares:(lead ? 3 : 2) + Number(id.startsWith('f35')), racks:lead ? 8 : 6,
      range:[1.2,lead ? 7.6 : 6.6],
      gun:{dmg:lead ? 2.3 : 1.92, air:1.38, n, gap:.034, reload:lead ? 2.22 : 1.95, v:29, spread:.016},
      alt:{kind:'missile',dmg:lead ? 27 : 22, n:lead ? 2 : 1, gap:.32, reload:lead ? 6.5 : 5.2, v:8.5, splash:.43}
    }};
}

// A flagship carries a heavier salvo. Escorts trade endurance for a second
// chance to intercept an incoming missile and a much better close-in gun.
for (const [id,country,short,label,heavy,hp,speed,reload] of [
  ['nanchang','cn','055 南昌','055 型驱逐舰 · 南昌',1,265,.79,4.9],
  ['yueyang','cn','054A 舟山','054A 型护卫舰 · 舟山',0,172,.98,3.45],
  ['burke','us','伯克','阿利·伯克级驱逐舰',1,264,.83,4.62],
  ['freedom','us','自由','自由级濒海战斗舰',0,161,1.17,3.12],
  ['gorshkov','ru','戈尔什科夫','戈尔什科夫海军元帅级护卫舰',1,245,.87,4.64],
  ['ster','ru','守护','守护级轻型护卫舰',0,166,1.03,3.35],
  ['daring','gb','勇敢','45 型驱逐舰 · 勇敢',1,263,.82,4.91],
  ['duke','gb','铁公爵','23 型护卫舰 · 铁公爵',0,177,.96,3.53],
  ['horizon','fr','福尔班','地平线级驱逐舰 · 福尔班',1,250,.87,4.74],
  ['lafayette','fr','拉法叶','拉法叶级护卫舰',0,164,1.05,3.31],
  ['sachsen','de','萨克森','萨克森级护卫舰',1,269,.79,4.94],
  ['braunschweig','de','不伦瑞克','不伦瑞克级轻型护卫舰',0,163,1.07,3.32]
]) {
  const m = heavy ? .1 : .085;
  FLEET[id] = {country,short,label,domain:'sea',role:heavy ? 'line' : 'screen',
    help:heavy ? '以舰炮持续压制，间歇发射双弹齐射。保持侧向射界，让护航舰保护侧翼。'
      : '航速快，近防炮拦截舰载机。能为附近友舰拦截来袭导弹，适合掩护主力舰。',
    base:'centauro',cost:heavy ? 15 : 10, mount:[5.25*m,.25*m,1.1*m,1.02*m],
    stats:{ship:1,screen:!heavy,size:16*m,wide:.34,hp,speed,turn:heavy ? .52 : .78,
      arm:[.91,1,1.14],mass:heavy?2:1.5,slew:1.75,aps:heavy?1:2,roof:heavy?'light':'heavy',
      range:[2.8,heavy?10.2:8.4],gun:{dmg:heavy?20:11,reload,v:9.6,spread:.023,splash:.31},
      alt:{kind:'missile',dmg:heavy?15:11,n:heavy?2:1,gap:.61,reload:heavy?15:16,v:4.1,splash:.47}}};
}

export const WINGS = new Set(['j15','su33','f35c','rafalem']);
for (const [id,country,short,wing,aircraft,hp,speed,interval] of [
  ['fujian','cn','福建舰','j15','歼-15',407,.63,14],
  ['ford','us','福特号','f35c','F-35C',420,.61,14],
  ['kuznetsov','ru','库兹涅佐夫','su33','苏-33',432,.58,14.7],
  ['queen','gb','伊丽莎白女王','f35b','F-35B',397,.66,13.7],
  ['gaulle','fr','戴高乐号','rafalem','阵风 M',384,.69,13.4]
]) {
  FLEET[id] = {country,short,label:short+' · 航空母舰',domain:'sea',role:'carrier',
    help:'甲板放飞 '+aircraft+'，绕过水面障碍攻击指定舰艇，返航整备后再次出击。远离敌舰，用护航舰保护航母。',
    base:'centauro',cost:25,
    stats:{ship:1,carrier:wing,aircraft,size:2.08,wide:.37,hp,speed,turn:.42,
      arm:[.98,1,1.09],mass:3,aps:1,range:[6,23],roof:'light',
      gun:{kind:'wing',dmg:60,n:2,reload:interval,v:5.2,splash:.63}}};
}
