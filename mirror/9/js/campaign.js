// Each chapter uses only assets already shipped with that battlefield.
// A chapter owns its forces; it cannot alter a player's saved formation or veterans.
// wave: so many fallen crews of the enemy return when the phase begins.
const secure=(zone,seconds,text,wave=0)=>({kind:'secure',zone,seconds,text,wave});
const repel=(count,text,wave=0)=>({kind:'repel',count,text,wave});
const protect=(unit,seconds,text)=>({kind:'protect',unit,seconds,text});
const escort=(unit,zone,text,wave=0)=>({kind:'escort',unit,zone,text,wave});
const hunt=(unit,text,wave=0)=>({kind:'hunt',unit,text,wave});
const cross=(zone,count,text,wave=0)=>({kind:'cross',zone,count,text,wave});
// zones: [across, towards the enemy] in parts of the table's short side, A B C.
// par: seconds for the second star. limit: seconds for the whole chapter, ten minutes unless given.
const chapter=(id,map,title,brief,side,army,rival,enemy,phases,extra={})=>({id,map,title,brief,side,army,rival,enemy,phases,...extra});

export const CHAPTERS=[
  chapter('alarm','office','办公桌警报','文件夹附近发现敌情。把前锋派入金色圆圈，再派一队守住侧翼。','cn',
    {ztz99a:2,zbl08:2,pgz09:1,plz05:1,squad:2,mortar:1},'us',
    {bradley:2,abrams:1,m109a7:1,squad_us:2,sniper_us:1},
    [secure(1,15,'占领中央文件区'),repel(2,'击退反击部队',1),secure(0,20,'控制侧翼通道')],{zones:[[-.29,.2],[0,0],[.29,0]]}),
  chapter('lunch','dorm','午休防线','敌军趁午休穿过出租屋。先保护唯一的防空车，再夺回联络点。','us',
    {abrams:2,bradley:2,mshorad:1,m109a7:1,squad_us:3},'ru',
    {t90m:2,bmp3:1,msta:1,squad_ru:2,operator_ru:1},
    [protect('mshorad',55,'掩护防空车'),repel(2,'打散正面攻势'),secure(2,28,'恢复联络'),repel(3,'清理防线附近的敌军',2)],{zones:[[-.29,0],[0,0],[.29,.18]],limit:720,par:360}),
  chapter('parcel','parcels','最后一公里','箱间车道被封锁。先派坦克开路，装甲车到站装货时需要步兵掩护。','us',
    {m1126:1,bradley:2,abrams:2,patriot:1,squad_us:2},'de',
    {leopard:1,puma:1,wiesel:1,squad_de:2},
    [secure(0,23,'清理箱间通道'),escort('m1126',1,'护送斯特赖克到中转站'),protect('m1126',40,'掩护中转站装货'),repel(2,'清开收件区道路'),escort('m1126',2,'送物资到收件区')],{zones:[[-.22,-.1],[0,-.18],[.22,.04,.15]]}),
  chapter('blackout','repair','断电行动','维修台照明中断，干扰车正切断通信。借助夜视找回信号。','gb',
    {challenger:2,ajax:2,stormer:1,as90:1,squad_gb:2},'ru',
    {krasukha:1,t90m:2,bmp3:1,msta:1,squad_ru:2},
    [hunt('krasukha','定位并摧毁干扰车'),secure(1,25,'守住中央继电区'),repel(2,'挡住反击部队',2),secure(2,22,'接通备用线路')],{zones:[[-.29,0],[0,0],[.29,.12]]}),
  chapter('escape','cook','厨房突围','案板两端已被封锁。分兵打开缺口，让至少两辆车撤出。','fr',
    {leclerc:2,jaguar:2,amx10:2,caesar:1,squad_fr:2},'jp',
    {type10:2,type16:1,type89:2,squad_jp:2},
    [secure(2,22,'打开缺口'),repel(3,'阻挡追兵',3),secure(1,19,'守住撤离路线'),cross(0,2,'让两辆车进入撤离区')],{zones:[[-.22,.4],[0,0],[.29,0]]}),
  chapter('strait','tub','浴缸海峡','浮皂分割了水面。突破中路警戒，沿外侧航道离开。','jp',
    {maya:2,mogami:3,kaga:1},'gb',{duke:2,daring:2,queen:1},
    [secure(1,16,'控制海峡中央'),hunt('daring','击退勇敢级驱逐舰'),secure(2,16,'掩护右翼水道'),cross(0,2,'两舰通过左翼航道')],{zones:[[-.29,.3],[0,0],[.29,0]]}),
  chapter('rain','puddle','暴雨封锁','雨幕遮住来舰。截住先头舰，保住两侧的通行权。','de',
    {sachsen:3,braunschweig:4},'fr',{lafayette:4,horizon:2},
    [hunt('horizon','拦截福尔班号'),secure(2,16,'封锁右翼水道'),secure(0,16,'转向左翼完成封锁',2)]),
  chapter('deck','pool','航母危机','福建舰正在泳道尽头整备。以护航舰拦截来袭导弹，随后反击。','cn',
    {fujian:1,nanchang:2,kunming:1,yueyang:3},'us',{ford:1,burke:3,freedom:2},
    [protect('fujian',65,'保卫福建舰'),repel(3,'摧毁外围警戒舰'),hunt('ford','击沉对方旗舰',1)],{limit:720,par:360}),
  chapter('intercept','living','客厅警戒','敌方机群越过了窗台。保护预警机，在远距离争夺制空权。','us',
    {e3:1,f22:2,f15e:1,f35:2,f16c:2},'ru',{a50:1,su57:3,su35:3},
    [protect('e3',45,'维持预警覆盖'),repel(3,'截击来袭战机',2),hunt('a50','切断对方预警支援',1)]),
  chapter('falcon','balcony','阳台猎鹰','空警正在向开放空域转移。护航编队需要在两次转场间保持完整。','cn',
    {kj500:1,j20:3,j16:2,j10:2,j35a:2},'us',{e3:1,f22:3,f35:3},
    [escort('kj500',0,'护送空警飞往左翼'),protect('kj500',43,'保护预警航线'),repel(3,'击退拦截机群',2),escort('kj500',1,'护送空警返回中线',1)],{zones:[[-.29,-.35],[0,-.3],[.29,0]]}),
  chapter('altitude','poolair','天空堡垒','泳馆上空的通信链正在失效。夺回制空权，掩护编队重整。','fr',
    {e3f:1,rafale:5,mirage:4},'gb',{e7:1,typhoon:3,f35b:2},
    [repel(2,'清除前哨战机'),hunt('e7','驱离敌方预警机',1),repel(3,'拦截返航编队',1)]),
  chapter('horizon','avenue','最后的航线','地面部队即将穿过雨中的街口。守住空中走廊，接应撤退。','jp',
    {e767:1,f15j:3,f2a:2,f35:3},'cn',{kj500:1,j20:2,j16:2,j11b:2,j10:1},
    [protect('e767',55,'维持街口预警'),hunt('kj500','压制对方预警机',2),cross(1,2,'两架战机进入接应空域',2)],{limit:720,par:465})
];
export const missionFor=(id,map)=>CHAPTERS.find(c=>c.id===id && c.map===map);
