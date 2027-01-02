# 海陆空对战

在军团入口选择地图，地图决定可用编队。下面的数字和强度分档都是游戏设定。

| 环境 | 入口参数 | 编队原则 |
|---|---|---|
| 桌面或照片 | `army.html?t=office` 或从图库进入 | 步兵、装甲、防空、火力支援，剩余预算再补充机动力量 |
| 浴缸、洗手池、泳池、水洼 | `t=tub`、`t=sink`、`t=pool`、`t=puddle` | 主力舰 14–22 点，护航舰 5–9 点（自动编队中护航舰最多比主力舰多两艘），航母 9–22 点。德国以第二组水面舰替代航母 |
| 客厅、阳台、泳馆、街口 | `t=living`、`t=balcony`、`t=poolair`、`t=avenue` | 截击机 15–24 点，护航机 9–15 点，预警机 9–11 点。自动编队每 100 点含一架预警机，另有至少一架截击机和一架护航机，其余按点数搭配 |

国战从国家下拉框进入。各国没有任何国家加成，强弱只取决于装备和点数。每张兵种卡的数值为一轮射击全部命中时的估算值，实际伤害还受护甲、射角、拦截等影响。自动编队不能保证必胜。

### 七国装备

选兵架按七国分组，自由混编可以同时购买不同国家的同类人员。步兵班、迫击炮手、防空兵和狙击手分国别保存。游戏里的无人机手专门操控一次性攻击无人机，本版只在中、美、俄编队中提供这一岗位。岗位取舍仅反映游戏名册。

军服在共用骨骼和基础网格上更换迷彩图案、头盔附件、护领、胸挂、背负装具和步枪轮廓。各国用一套代表性外观，不区分服役年代和具体部队。照片未随游戏分发。运行本地服务器后执行 `node tools/armory/infantry.cjs`，从战斗模型重新生成各岗位的卡图。

美国与英国共用阿帕奇，美国与日本共用 F-35A。通用主战坦克、轮式坦克、自爆摩托、武装皮卡、履带防空车、两款通用火箭车、自行火炮和干扰车退出选购。旧模型保留作基础类型。载入旧编队时，已下架的单位会被过滤。旧国战人员沿用原国家，未标明来源的混编人员沿用原编号，显示为中国人员。

中国试验装备为刑天、玄武、惊雷、飞廉。美国有泰坦、激光坦克、等离子坦克和黄蜂。两国步行机甲复用原模型。歼-36 为暂称，外形和能力为游戏推演。

### 数值与定价

武器性能按真实装备的公开水平排序：火力、装甲、射速、射程、机动分别反映原型的长处，强装备在战场上就该更强。价格和自动编队只防止一边倒，不追求各国胜率相同：同样点数下中美的高端装备略占上风，目标是 100 点时中美约 55%–65%，其余各国约 40%–52%，都不低于 35%。优势全部写在装备自身的数值里，不设国家系数。先用 `node tools/rate.mjs` 的混编对战测出每种装备的战力，再据此定价。

### 节奏与取胜

`operations.js` 的 `PACE` 统一放大各战场的耐久和装填时间，给玩家留出发现、判断和应对的时间。时长随双方投入的装备自然变化，点数越高打得越久：50、100、200、300 点的单位耐久依次为 0.85、1、1.24、1.42 倍（`stamina`），时限依次为 500、580、740、900 秒（`limitFor`），陆战所需的控制优势也随之提高（`controlFor`）。任务不受点数影响。自由对战允许符合条件的指挥官用战功补充一支阵亡部队。任务只保留关卡写明的敌方反击部队。任务占点被敌方控制时，每秒倒退 0.3 秒。护送和保护目标耐久按陆战 2.3 倍、海空战 1.75 倍计算。

指挥视角默认显示双方可见装备的血条，步兵按班合并。左上角「血条」可以切换显示。点按敌方装备查看型号，已选我方部队时仍按原规则集火。仅有雷达方位的目标不显示型号和血条。

左上角「计谋」不消耗预算，按战斗时间共用 45 秒冷却。侦察持续 12 秒。陆战还可选烟幕或佯攻。烟幕遮挡双方直射视线 12 秒。佯攻派出三辆假车，最多吸引两个敌方火力单位，持续至多 18 秒。靠近或侦察可识破。假车不能开火、占点或计入战损。

自由对战默认自主作战，双方都会索敌，陆战还会争点。自由陆战开局有 12 秒部署时间，玩家命令立即执行。任务中部队优先防守附近区域，需要玩家指挥完成目标。

难度只改变敌方 AI 的指挥水平（`B.wit(team)`：0 迟钝、1 与我方部队相同、2 老练），不改伤害、血量和命中数值，我方部队在两档下行为一致。两档任务星级和阶段进度分别记录。

| 敌方 AI | 简单 | 困难 |
| --- | --- | --- |
| 陆战 | 思考间隔约 2.4 倍，换目标要重新瞄准，不找掩体、不后撤抢修、不用计谋，每 24 秒派少量部队争点 | 每 4 秒评估争点，能动用的部队全部参与 |
| 海战 | 各舰单独发射，发现后再等 4–9 秒 | 齐射间隔更短、跟进更多，优先补刀受损军舰 |
| 空战 | 锁定后多犹豫 1.4 秒，容易扎堆打同一架 | 分散目标，优先补刀受损战机 |
| 6 对 6 | 发现敌人后慢 0.45 秒开火，不包抄，投弹更少 | 优先补刀受伤士兵，点射间隔短 14%，投弹更勤 |

脚本代打的胜率（不使用空袭等技能，也不亲自操控，真人应更高）：自由对战简单档约 65–95%，困难档约 40–65%；6 对 6 全队自主时简单约 83%、困难约 35%。用 `node tools/measure-pacing.mjs --free --compare --policy=idle,plain` 复测，加 `--hard` 测困难。

点地移动，点敌集火，从己方部队身上拖动可画最多五个路点。拖动空地转动视角。推进途中遇敌停下交战，坚守原地防御，撤退后留守，自主解除指令。陆战装甲单位坚守隐蔽 4 秒可伏击，首发直射伤害增加 10%。两车在 4 秒内从夹角至少 90° 的方向命中同一装甲目标，令其装填时间增加 15%、炮塔转速下降 20%，持续 5 秒。

双方装备连续 12 秒没有开火或受伤，每秒恢复最大生命的 0.5%，最多恢复到 40%，可反复脱战。步兵、自爆机和任务保护目标不参与恢复。

| 战场 | 取胜条件 |
|---|---|
| 陆战 | 控制优势达标，或全歼敌军。50、100、200、300 点编队分别需 100、140、230、320 点 |
| 海战 | 全歼敌舰（没有据点） |
| 空战 | 全歼敌机（没有据点） |

时限过 55% 后进入决战阶段（`FINALE`）：陆战控制积分按 1.5 倍计算，海战双方舰艇位置全部暴露，导弹打空的军舰每 40 秒得到一轮齐射的补给，避免残局互相找不到或只能追着空航母开炮。时间到，陆战依次比较控制优势、占点数和剩余战力，海空战比较剩余战力。空战长时间没有交火也会结算，海战一直打到一方全灭或时限。

顶部的百分比是双方剩余战力之比（`might`），各自以开局战力为基准，所以开局总是 50:50，之后随战损变化。每型装备的权重由对战实测得出（`might.js`），越强的装备损失后掉得越多。受损装备按剩余耐久折算，「余」后是还能作战的单位数。

陆战顶栏 A、B、C 对应战场旗帜。蓝色为己方，红色为敌方，黄色表示争夺中。右侧显示部署或控制优势。右下方战场技能标出简称和剩余次数，暂停后可在图鉴查看说明。

陆战占点规则（`CAPTURE`、`dominate`）：

- 单独在圈内停留约 6 秒升起己方旗帜，单位多时最多加快 75%。
- 对方已占的点要先降旗、再升旗，各需同样时间。
- 双方都在圈内时进度冻结。中途离开，未完成的进度慢慢退回。
- 插旗后部队可以离开，旗帜保留到对方来夺。
- 控制两点每秒积 1 点，三点每秒积 2 点。争夺中或正在被降旗的点不计。先抵消对方优势，再积累己方优势。

A、C 两点按装甲部队的实际行车距离选位，双方到自家据点、到对方据点的路程尽量相等（`even`），桌上杂物不会让某一方吃亏。中央掩体仍会偏向从某一侧来的部队，因此个别战场的 B 点按同编队对局的实测结果稍微偏离中线（`LEAN`）。
两个侧翼据点到 B 点的路程也取相等，否则一方可以在自家据点上掩护中央。
双人对战的左右两侧由当局随机种子决定，房主不固定占同一侧；单人对战中玩家始终在镜头一侧。

三个据点等价，仅用于取胜和时间结束时判定优势。占点不回血、不标定敌人、不改变装填时间。侦察车仍可标定目标。

旗帜由 `flags.js` 用代码绘制，旗面高度就是占领进度。

### 远程交战

空域每边按授权尺寸的 10 倍折算（`arena.js` 的 `AIR`），巡航横穿约三到四分钟，双方开局留出后方回旋空间。平显上的高度、距离和速度按 1 单位 = 120 米换算（`arena.js` 的 `SPAN`），巡航约 1,200 公里/时；海战按 1 单位 = 1 公里。敌机进入友机雷达后才会出现在指挥图和瞄准界面。预警机共享 132 范围内的目标，主动扫描持续 8 秒，引导范围内友机的锁定距离增加 20%，锁定时间减半。失去预警覆盖即退回普通锁定。

装备战力按现实中的代差和定位拉开，平衡只靠点数：强的装备更贵，不因价格而削弱。点数来自 `tools/rate.mjs`：双方随机混编交战数千场，拟合出每型装备的战力，再换算成点数。改动数值后应重新测定。

隐身战机会推迟被雷达发现和锁定，F-22、歼-20、F-35 等约在普通战机六成的距离上才被发现。格斗弹靠红外制导，锁定距离不受影响。航母从后缘出发，仅靠舰载机进攻，由护航舰掩护，自带近程防空导弹和近防炮。

战机只带导弹和诱饵弹。每型飞机有自己的挂载（`arms.js`）：远程、中程、超远程和格斗四类，射程、导引头视角、锁定时间、机动性和抗干扰能力各不相同，分别计数、分别装填，打空后自动补满并补一枚诱饵。自动战机按距离选用能打到的最短一型。型号搭配参考公开资料，数值均为游戏设定。

接管战机后默认在机尾后方观察，左上角可切换到基于当前机体的座舱视角。支持体感的触屏设备默认尝试开启，拒绝授权或无数据时可用摇杆。左摇杆转向和俯仰，也可点「体感」倾斜手机：左右倾斜转弯，上沿向身前扳起爬升，双击摇杆重新校正。右侧推力条上推加力，下拉减速，松手后加力保持、减速复位。红色大键发射，左右箭头或在发射键上横滑切换导弹。加力约 4 秒，空量到满量需要 12 秒。加推力会让对方雷达逐渐丢失锁定，也会消磨来袭导弹的跟踪，同时急转快得多；中远程弹及早保持急转也能甩掉，格斗弹需要加力或诱饵。诱饵在来袭导弹进入约 28 个模拟单位后就有效。屏幕上的三角门和文字标出推荐的转向。对玩家驾驶的飞机，敌方同一时间只发起一次攻击，摆脱后约 4 秒内不再攻击。高速时转弯更宽，减速可收紧转弯。电脑按键：W/S 推力，A/D 转向，上下键俯仰，Shift 加力，空格发射，Q/E 换导弹，T 换目标，F 诱饵，R 改平，Z 放大。

空战俯视镜头始终留在房间内，碰到墙和天花板时改用更宽的视角，四周不露出布景边缘。

预警机由 `tools/armory/fleet_aew.py` 原创建模，沿用军械库烘焙流程。资料仅供外形和编队身份核对，未打包照片。参考[空警-500](https://www.mod.gov.cn/gfbw/tp_214132/tbtj_214138/4806109_15.html)、[美国 E-3](https://www.af.mil/News/Features/Article/599982/tech-report-e-3-sentry-awacs/)、[俄罗斯 A-50U](https://rostec.ru/media/pressrelease/rostekh-peredal-vks-shestoy-samolet-lokator-a-50u/)、[英国楔尾](https://www.raf.mod.uk/aircraft/wedgetail-aew-mk1/)、[法国 E-3F](https://www.defense.gouv.fr/sites/default/files/air/Plaket%20E3F%202021_calameo.pdf)和[北约驻德 E-3A 机队](https://www.nato.int/en/news-and-events/articles/news/2025/07/30/natos-eyes-in-the-sky-obtain-air-to-air-refuelling-certification)。德国编队使用北约协同位。

装备尺寸由 `operations.js` 的 `SCALES` 控制。小、中、大三档相对地图基础单位长度的系数为陆战 0.37 / 0.44 / 0.55，海战 0.31 / 0.36 / 0.44，空战 0.68 / 0.81 / 0.97。双方使用同一比例。

海战规则在 `shipwar.js`，画面标注在 `sea-hud.js`，航迹在 `wakes.js`：

- **超视距**：目视只有 20 格（`SIGHT`），舰炮射程 11–13 格。开机的主力舰雷达可达 80 格，护卫舰 68 格，航母的舰载预警机 100 格，反舰导弹 55–96 格，首轮齐射通常在约 70 格外打出。选中军舰会画出导弹射程、防空圈和目视距离三道圈。
- **探测**：舰载雷达开机才看得远，同时在 1.7 倍距离外就会被对方听到方位。只听到信号的目标画成黄色虚线，不能开火。自动编队由一艘护卫舰开机警戒，其余静默，来袭时全部开机。
- **进攻**：非航母战舰按舰型配备反舰弹，齐射后需等待下一轮。舰射反舰弹、防空弹、空射反舰弹和鱼雷均有总量限制。每艘航母最多同时放飞 4 至 8 架飞机，每架次最多带两枚。数量为游戏编配，实际装载会因任务和舰型版本而异。旗舰开火后，僚舰会调整发射时间，让导弹同时到达。
- **防御**：依次是远程防空导弹、近程防空导弹、干扰弹和近防炮。每层各有备弹和射程，来弹穿过外层才由内层接手。防空导弹有同时引导的上限，海红旗-10、拉姆、海拉姆和 9M100 自行寻的，不占引导通道。两枚导弹大多会被拦下，密集齐射才能突破。失去全部护航的航母受到的导弹伤害加倍。
- **近战**：装有鱼雷的舰型携带 4 或 6 枚，间隔 46 秒。鱼雷沿水线直行，可转向闪避或用浮物阻挡，近防炮拦不住。

接管军舰默认在舰尾上方观察，左上角可切到舰桥。左摇杆推到哪一档，松手后航速保持。右侧依次是发射反舰导弹、干扰弹、舰炮鱼雷、切换目标和望远镜，雷达键在顶部；左右箭头或在发射键上横滑切换弹种。键盘为空格、F、Q、T、Shift、R 和 E。没有潜艇。上述型号搭配与数值均为游戏设定。

| 军舰 | 反舰导弹 | 防空导弹 | 末端 |
|---|---|---|---|
| 055 | 鹰击-18A、鹰击-17、鹰击-20 | 海红旗-9B、海红旗-10 | 1130 |
| 052D | 鹰击-18A、鹰击-12A | 海红旗-9B、海红旗-10 | 1130 |
| 054A | 鹰击-83 | 海红旗-16 | 1130 |
| 伯克级 | 战斧 Va、标准-6 | 标准-2、改进型海麻雀 | 密集阵 |
| 自由级 | NSM | 拉姆 | 57 毫米炮 |
| 摩耶级 | 17 式、标准-6 | 标准-2、改进型海麻雀 | 密集阵 |
| 最上级 | 17 式 | 海拉姆 | 海拉姆 |
| 戈尔什科夫级 | 缟玛瑙、锆石 | 9M96E、9M100 | 佩刀 |
| 守护级 | 天王星 | 9M96E | AK-630M |
| 45 型 | NSM | 紫菀-30、紫菀-15 | 密集阵 |
| 23 型 | NSM | 海受体 | 30 毫米炮 |
| 地平线级 | 飞鱼 MM40 | 紫菀-30、紫菀-15 | 76 毫米炮 |
| 拉法叶级 | 飞鱼 MM40 | 响尾蛇 | 100 毫米炮 |
| 萨克森级 | 鱼叉、NSM | 标准-2、改进型海麻雀 | 拉姆 |
| 不伦瑞克级 | RBS-15 | 拉姆 | 27 毫米炮 |

型号参照公开资料，性格各不相同：鹰击-18A 亚音速巡航、末段加速到超音速；NSM 隐身，发现得晚也不易受骗；鹰击-12A、缟玛瑙和标准-6 全程超音速；鹰击-17 滑翔机动，鹰击-20 和锆石高抛俯冲，最难拦截，只有少数几枚。射程、速度和命中率都是游戏数值。航母自带近程防空，舰载机按机型挂鹰击-83K、鹰击-15、LRASM、JSM、长矛-3、飞鱼 AM39 或 Kh-31A。

福建舰可用左右箭头切换歼-35 和歼-15T，山东舰搭载歼-15，加贺号搭载 F-35B，福特号搭载 F/A-18E，林肯号搭载 F-35C，库兹涅佐夫号搭载苏-33，伊丽莎白女王号搭载 F-35B，戴高乐号搭载阵风 M。舰载机从母舰起飞、投射武器、返航整备。第一人称接管母舰可以指挥放飞，舰载机不单独占用购买点数。

## 模型来源

下表列出通过 [Objaverse](https://huggingface.co/datasets/allenai/objaverse) 获取的 Sketchfab 原作，均按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。游戏内「制作与鸣谢」也列有署名。离线制作时修补或简化网格，调整姿态、挂载和局部结构，重做材质与标识，烘焙并压缩。舰载衍生型以同系列机身为基础，外形近似。歼-10C 和水面舰艇由本项目编程建模。

| 游戏机型 | 原作 | 作者 |
|---|---|---|
| 台风 FGR4 | [Eurofighter Typhoon Game Prop](https://sketchfab.com/3d-models/01d9a26a89dc4a17a9fa4c4c1f7ac39f) | robnewman76 |
| 歼-20 | [J20 V1](https://sketchfab.com/3d-models/860942b0faaa4ec693f7bda7fb4fb2da) | 56665793 |
| F-22 | [F-22](https://sketchfab.com/3d-models/1dec1597960e4f3cbbfa561dff2c04f8) | The_Arrow |
| F-35A、F-35B、F-35C | [F-35](https://sketchfab.com/3d-models/ce27aef8f565405ab97345111f56cbcf) | PetriParkkinen |
| 苏-57 | [SUKHOI Su-57 PAK FA Low poly](https://sketchfab.com/3d-models/f2364eca8001435b92a9e2e463e17aba) | Med_Mercenary |
| 苏-35S、歼-15、苏-33 | [Su35](https://sketchfab.com/3d-models/e278943cc81449ffbffed19e5fb289a3) | manilov.ap |
| 阵风 C、阵风 M | [Rafale](https://sketchfab.com/3d-models/225c7fba25d54b4b98b1de1e38921f9d) | manilov.ap |
| EF-2000 | [Ef2000](https://sketchfab.com/3d-models/780348ee7ef1499ebff0cad026196d27) | manilov.ap |
| 幻影 2000 | [Mirage2000](https://sketchfab.com/3d-models/3efefc5b6230418eb5d39a4afcb95657) | manilov.ap |
| 狂风 IDS | [Tornado](https://sketchfab.com/3d-models/9fd925dabddc4c1998b7c3df5ac47bf8) | manilov.ap |

`tools/armory/sources.json` 记录原作 ID、数据集路径和 SHA-256。安装原军械库烘焙环境及 trimesh、fast-simplification 后，用 `python tools/armory/fleet_import.py` 下载到本地缓存，可用 `ARMORY_SOURCES` 指定缓存目录。再运行 `python tools/armory/bake.py j20` 和 `node tools/armory/previews.cjs j20` 生成战斗模型和商店图。原始 GLB 不进入站点。游戏不需要联网访问这些来源。

### 驾驶近景

歼-20 近景采用 xFORTUNAx 的 [J-20A Stealth Fighter - Game-Ready](https://sketchfab.com/3d-models/j-20a-stealth-fighter-game-ready-53f14ea8ae074bb79316fc5d3c0c16fe)，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。游戏版收起起落架、移除副油箱和外挂架，简化并重新分组网格，离线重绘现役双色低可视灰涂装、低可视机徽与警示标识，保留 2048² 法线与 1024² 分块粗糙度/金属度/环境光遮蔽图，重建活动转轴、细化飞行员与双层锯齿喷口。

055 型驱逐舰（南昌舰）近景采用 SB-129 的 [Type-055 Destroyer](https://sketchfab.com/3d-models/type-055-destroyer-f0a96b2475da407eb6ea2b430ba9ea85)，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。游戏版清理冗余杂点并拆分 130 毫米舰炮、1130 近防炮、海红旗-10、导航雷达与舰桥窗，前 64 后 48 共 112 单元垂发改为可逐格开盖的实例化结构，舰体防腐漆、防滑甲板、水线锈迹、101 舷号、飞行甲板标线、舰面栏杆/救生筏/锚链及带实时战术屏的舰桥内景均由代码程序化生成。

制作时从 Sketchfab 下载作者原始 ZIP，按 [来源表](../tools/armory/sources.json) 的 `manual` 文件名存入 `ARMORY_SOURCES`，默认 `~/.cache/desk-war`。用 Blender 5.2 的后台模式分别运行 `blender -b --factory-startup --python-exit-code 1 -P tools/armory/hero_export.py -- j20` 和 `-- nanchang`，`CWEBP` 可指定本地 cwebp 路径。预制包随站点提交，运行时无需 Blender 或下载原件。

## 建模参考

以下为各项外形参考照片，仅用于观察，不随游戏分发。窗外远景和室内纹理另用 [CC0 素材](../tools/places/art/CREDITS.md#海战与空战)。

- `j20` · [J-20 at Airshow China 2016.jpg](https://commons.wikimedia.org/wiki/File:J-20_at_Airshow_China_2016.jpg)
- `j10` · [J-10C 20250921.jpg](https://commons.wikimedia.org/wiki/File:J-10C_20250921.jpg)
- `f22` · [USAF F-22 Banking to Left.jpg](https://commons.wikimedia.org/wiki/File:USAF_F-22_Banking_to_Left.jpg)
- `f35` · [F-35A Lightning II.jpg](https://commons.wikimedia.org/wiki/File:F-35A_Lightning_II.jpg)
- `su57` · [Sukhoi Su-57 bn058 Kubinka 2020.jpg](https://commons.wikimedia.org/wiki/File:Sukhoi_Su-57_bn058_Kubinka_2020.jpg)
- `su35` · [Sukhoi Su-35.jpg](https://commons.wikimedia.org/wiki/File:Sukhoi_Su-35.jpg)
- `f35b` · [RAF F-35B.jpg](https://commons.wikimedia.org/wiki/File:RAF_F-35B.jpg)
- `typhoon` · [ZK349-GN-A Eurofighter Typhoon RAF (21162105739).jpg](https://commons.wikimedia.org/wiki/File:ZK349-GN-A_Eurofighter_Typhoon_RAF_%2821162105739%29.jpg)
- `rafale` · [Rafale2 ag1.jpg](https://commons.wikimedia.org/wiki/File:Rafale2_ag1.jpg)
- `mirage` · [Dassault Mirage 2000C.jpg](https://commons.wikimedia.org/wiki/File:Dassault_Mirage_2000C.jpg)
- `ef2000` · [Eurofighter Typhoon German Luftwaffe.jpg](https://commons.wikimedia.org/wiki/File:Eurofighter_Typhoon_German_Luftwaffe.jpg)
- `tornado` · [Panavia Tornado IDS and ECR, German Air Force.jpg](https://commons.wikimedia.org/wiki/File:Panavia_Tornado_IDS_and_ECR%2C_German_Air_Force.jpg)
- `nanchang` · [PLANS Nanchang (DDG-101) 20211021.jpg](https://commons.wikimedia.org/wiki/File:PLANS_Nanchang_%28DDG-101%29_20211021.jpg)
- `yueyang` · [PLANS Zhoushan (FFG-529) 20080519.jpg](https://commons.wikimedia.org/wiki/File:PLANS_Zhoushan_%28FFG-529%29_20080519.jpg)
- `burke` · [USS Arleigh Burke (DDG-51) underway during sea trials in 1991.jpg](https://commons.wikimedia.org/wiki/File:USS_Arleigh_Burke_%28DDG-51%29_underway_during_sea_trials_in_1991.jpg)
- `freedom` · [USS Freedom (LCS 1).jpg](https://commons.wikimedia.org/wiki/File:USS_Freedom_%28LCS_1%29.jpg)
- `gorshkov` · [Admiral Gorshkov frigate 02.jpg](https://commons.wikimedia.org/wiki/File:Admiral_Gorshkov_frigate_02.jpg)
- `ster` · [Corvette Steregushchiy.jpg](https://commons.wikimedia.org/wiki/File:Corvette_Steregushchiy.jpg)
- `daring` · [HMS Daring at Sea MOD 45151268.jpg](https://commons.wikimedia.org/wiki/File:HMS_Daring_at_Sea_MOD_45151268.jpg)
- `duke` · [HMS Iron Duke F234.jpg](https://commons.wikimedia.org/wiki/File:HMS_Iron_Duke_F234.jpg)
- `horizon` · [French destroyer Forbin (D620) underway in the Indian Ocean on 21 May 2019 (190521-N-VA840-0040).jpg](https://commons.wikimedia.org/wiki/File:French_destroyer_Forbin_%28D620%29_underway_in_the_Indian_Ocean_on_21_May_2019_%28190521-N-VA840-0040%29.jpg)
- `lafayette` · [Lafayette mg 6013.jpg](https://commons.wikimedia.org/wiki/File:Lafayette_mg_6013.jpg)
- `sachsen` · [Fregatte Sachsen (F 219).jpg](https://commons.wikimedia.org/wiki/File:Fregatte_Sachsen_%28F_219%29.jpg)
- `braunschweig` · [Korvette Braunschweig F260 2938.jpg](https://commons.wikimedia.org/wiki/File:Korvette_Braunschweig_F260_2938.jpg)
- `df26` · [Dong-Feng 26.JPG](https://commons.wikimedia.org/wiki/File:Dong-Feng_26.JPG)
- `tub` · [Bathroom Renovation.jpg](https://commons.wikimedia.org/wiki/File:Bathroom_Renovation.jpg)
- `sink` · [Washbasin with soap dish.JPG](https://commons.wikimedia.org/wiki/File:Washbasin_with_soap_dish.JPG)
- `living` · [Coffee table corner in a London apartment (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Coffee_table_corner_in_a_London_apartment_%28Unsplash%29.jpg)
- `balcony` · [Plants on balcony D220715.jpg](https://commons.wikimedia.org/wiki/File:Plants_on_balcony_D220715.jpg)
- 人员造型补充参考 [中国](https://commons.wikimedia.org/wiki/File:PLASHOOTER2021%CC%A0closeup01.jpg)、[美国](https://commons.wikimedia.org/wiki/File:461st_Human_Resources_Company_rifle_qualification_181101-A-VX503-452.jpg)、[英国](https://commons.wikimedia.org/wiki/File:40_Commando_irrigation_ditch.jpg)、[法国](https://commons.wikimedia.org/wiki/File:Legionnaires.jpg)、[德国](https://commons.wikimedia.org/wiki/File:German_soldiers_target_practice_at_TSC-Wiesbaden_Wackernheim_Range_121203-A-CR252-111.jpg)、[日本](https://commons.wikimedia.org/wiki/File:Amphibious_operations_during_the_SDF_Joint_Exercise_2023%EF%BC%88FTX%EF%BC%89-_03.jpg) 和[多国演习](https://commons.wikimedia.org/wiki/File:PeaceMission2018-02.jpg)。枪型按游戏设定简化，未从人物缩略图确认具体型号。
- `pla` · [PLA Soldiers Shenyang.jpg](https://commons.wikimedia.org/wiki/File:PLA_Soldiers_Shenyang.jpg)
- `usmc` · [ArmyacuOCP.jpg](https://commons.wikimedia.org/wiki/File:ArmyacuOCP.jpg)
- `vks` · [Russian 6B47 Helmet with EMR Cover Front Left.jpg](https://commons.wikimedia.org/wiki/File:Russian_6B47_Helmet_with_EMR_Cover_Front_Left.jpg)
- `british` · [British Army Soldier in Full Kit in Afghanistan MOD 45152581.jpg](https://commons.wikimedia.org/wiki/File:British_Army_Soldier_in_Full_Kit_in_Afghanistan_MOD_45152581.jpg)
- `french` · [French soldiers.jpg](https://commons.wikimedia.org/wiki/File:French_soldiers.jpg)
- `german` · [Bundeswehr G36.jpg](https://commons.wikimedia.org/wiki/File:Bundeswehr_G36.jpg)
- `fujian` · [Chinese aircraft carrier Fujian flight deck.jpg](https://commons.wikimedia.org/wiki/File:Chinese_aircraft_carrier_Fujian_flight_deck.jpg)
- `ford` · [Overhead view of USS Gerald R. Ford (CVN 78) transiting the Atlantic Ocean, March 19, 2023.jpg](https://commons.wikimedia.org/wiki/File:Overhead_view_of_USS_Gerald_R._Ford_%28CVN_78%29_transiting_the_Atlantic_Ocean%2C_March_19%2C_2023.jpg)
- `kuznetsov` · [Admiral Kuznetsov aircraft carrier.jpg](https://commons.wikimedia.org/wiki/File:Admiral_Kuznetsov_aircraft_carrier.jpg)
- `queen` · [HMS Queen Elizabeth (R08).jpg](https://commons.wikimedia.org/wiki/File:HMS_Queen_Elizabeth_%28R08%29.jpg)
- `gaulle` · [French aircraft carrier Charles de Gaulle (R91) underway on 24 April 2019 (190424-M-BP588-1005).jpg](https://commons.wikimedia.org/wiki/File:French_aircraft_carrier_Charles_de_Gaulle_%28R91%29_underway_on_24_April_2019_%28190424-M-BP588-1005%29.jpg)
- `j15` · [A PLAN Shenyang J-15 carrier-based fighter aircraft takes off from Chinese aircraft carrier PLANS Liaoning (CV-16) 20221218.jpg](https://commons.wikimedia.org/wiki/File:A_PLAN_Shenyang_J-15_carrier-based_fighter_aircraft_takes_off_from_Chinese_aircraft_carrier_PLANS_Liaoning_%28CV-16%29_20221218.jpg)
- `f35c` · [F-35C Lightning II 141104-N-DC018-275.jpg](https://commons.wikimedia.org/wiki/File:F-35C_Lightning_II_141104-N-DC018-275.jpg)
- `su33` · [Sukhoi Su-33 at MAKS-2007 airshow.jpg](https://commons.wikimedia.org/wiki/File:Sukhoi_Su-33_at_MAKS-2007_airshow.jpg)
- `rafalem` · [French Navy Rafale M performs touch and go landings on the USS Dwight D. Eisenhower (5).jpg](https://commons.wikimedia.org/wiki/File:French_Navy_Rafale_M_performs_touch_and_go_landings_on_the_USS_Dwight_D._Eisenhower_%285%29.jpg)

### 新增模型的外观依据

以下链接只作外形参考。模型由军械库脚本生成，照片未打包。

- 中国 [15 式](https://eng.mod.gov.cn/xb/News_213114/TopStories/4851975.html)、[舰载机](https://eng.mod.gov.cn/2025xb/D/P_251753/16483088.html)、[新机公开资料](https://www.wpafb.af.mil/Portals/60/Gryphon%20Growl%2024%20MAR%2025.pdf#page=2)、[军舰](https://eng.mod.gov.cn/xb/Home/Focus/16395418.html)。
- 日本 [陆上自卫队装备](https://www.mod.go.jp/gsdf/equipment/ve/)、[航空自卫队](https://www.mod.go.jp/asdf/en/gallery/)、[摩耶](https://www.mod.go.jp/msdf/equipment/ships/ddg/maya/)、[最上](https://www.mod.go.jp/msdf/equipment/ships/ffm/mogami/)、[出云级](https://www.mod.go.jp/msdf/equipment/ships/ddh/izumo/index.html)。
- 美国 [F-15E](https://www.af.mil/News/Photos.aspx?igtag=F-15E+Strike+Eagle)、[海军](https://www.cpf.navy.mil/photo-gallery/igphoto/2003522237/)，英国[弓箭手](https://www.baesystems.com/dam/jcr%3A2f6ba326-1c5a-4263-9eeb-1731a8f8dae4)。
- [2S25](https://commons.wikimedia.org/wiki/File%3A2S25_-_Army-2023-08.jpg)、[卡-52](https://commons.wikimedia.org/wiki/File%3AKamov_Ka-52_Alligator.jpg)、[德军装备](https://www.bundeswehr.de/de/das-ist-unsere-ausruestung-98408)、[虎式 HAD](https://www.airbus.com/sites/g/files/jlcbta136/files/2022-12/famet_tiger_had.final_.pptx_0.pdf)。
- 场景参考[独立浴缸](https://resources.kohler.com/plumbing/kohlerapac/pdf/KOHLER%20Bathtubs%20catalogue%202024_final_preview%201%20%282%29.pdf#page=46)、[泳池](https://www.pexels.com/photo/steps-in-swimming-pool-17402483/)和[路面水洼](https://www.pexels.com/photo/close-up-of-a-small-puddle-on-the-street-13825537/)。

## 性能与恢复

四张海战地图在 GPU 上以 40 Hz 推进波动。弹着点和舰船运动写入高度场，波面法线同时影响窗景倒影、折射和水底光斑。倒影包含房间与浮物，战斗单位在独立图层绘制。水面不反馈到碰撞、伤害或联网模拟。客厅与阳台保留三维家具、门窗及护栏，窗外为全景照片的局部。见[制作与验证流程](../tools/places/README.md#海空战房间)。

触屏首页使用当前战场的实机截图，编队时加载特效和目标房间，开战时只取双方需要的装备和关联舰载机。相机识别模块在选择相机入口后加载。固定镜头复用全分辨率背景，动态水面和接管视角实时更新。横屏模拟只能验证请求量和绘制次数，温升需要真机测量。

编队保存在当前站点的本地存储中。陆战沿用 `tw-army`，海空战分别使用 `tw-army-sea` 和 `tw-army-air`。回退时应整体恢复同一版本的静态站点和清单，保留本地存储。旧版本不能识别新装备，不宜交替覆盖同一套编队。

### 阵亡表现

步兵中弹只扬起灰尘，被炸时倒下，约 5 秒后离开战场。没有肢体分离和血迹。

### 陆战增援与外形参考

三款车辆由 `tools/armory/fleet_support.py` 建模，按选用情况加载。网格、三组材质贴图和卡图合计 972,481 字节。下列照片只用于观察外形，未作为贴图或文件分发。武器配置和点数为游戏设定。

| 国家 | 单位 | 点数 | 建模依据 |
|---|---|---:|---|
| 英国 | 拳师犬 MIV（boxer） | 8 | [英军车辆实拍](<https://commons.wikimedia.org/wiki/File:Boxer_Mechanised_Infantry_Vehicle_of_the_British_Army_(cropped).jpg>)，与德国防空型共用底盘建模代码，另做载员舱与遥控武器站 |
| 德国 | 非洲狐（fennek） | 5 | [侦察车实拍](<https://commons.wikimedia.org/wiki/File:Fennek_reconnaissance_vehicle_-_Berlin_2011.jpg>)，低矮四轮车体、折面车窗与升降观察头 |
| 日本 | 19 式轮式自行榴弹炮（type19） | 11 | [左侧实拍](<https://commons.wikimedia.org/wiki/File:JGSDF_Type_19_155mm_self-propelled_howitzer_(27-0145)_left_side_view_at_Camp_Tsuchiura_September_28,_2025.jpg>)，四轴底盘、前置驾驶室、外露炮尾与后驻锄 |
