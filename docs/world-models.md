# 六国专属装备：模型与制作流程

26 款专属装备全部是本项目原创的程序化模型，没有使用第三方模型、贴图或照片像素，因此不附带第三方素材许可。中国装备见 [china-models.md](china-models.md)，本文说明其余五国的装备和共用流程。

造型依据公开的车型常识和文字资料。制作时没有能取得可对照的照片，所以这些模型是便于辨认的艺术化缩微，不是测绘复原；涂装、编号和各处小件的位置都是演绎。游戏数值与真实性能无关。

## 车辆

| 国别 | id | 装备 | 辨识点 |
| --- | --- | --- | --- |
| 美 | `abrams` | M1A2 | 平直楔形炮塔、尾舱储物架、七对负重轮、整块侧裙 |
| 美 | `bradley` | M2A3 | 侧面反应装甲方块、炮塔左侧双联导弹箱 |
| 美 | `himars` | M142 | 三轴卡车、单个六联发射箱 |
| 美 | `mshorad` | 斯特赖克定向能防空车 | 八轮车体、车尾光束定向器、四角雷达面板；三色伪装 |
| 俄 | `t90m` | T-90M | 圆形炮塔外的楔形模块、尾部格栅、六对负重轮 |
| 俄 | `pantsir` | 铠甲 S1 | 八轮卡车、双侧六联发射筒与双管炮、搜索和跟踪雷达 |
| 俄 | `msta` | 2S19 | 高大炮塔、长炮管与抽烟装置 |
| 俄 | `krasukha` | 克拉苏哈-4 | 八轮卡车、方舱、持续转动的三面抛物面天线 |
| 英 | `challenger` | 挑战者 2 | 低矮长炮塔、模块化侧裙、车尾油桶 |
| 英 | `as90` | AS-90 | 大型方炮塔、炮管行军托架 |
| 英 | `stormer` | 风暴 | 六对小负重轮、两组四联发射箱 |
| 英 | `ajax` | 阿贾克斯 | 折面侧装甲、七对负重轮、突出的方形周视镜、40 毫米机炮 |
| 法 | `leclerc` | 勒克莱尔 | 块状炮塔模块、无抽烟装置的炮管 |
| 法 | `amx10` | AMX-10 RC | 六个大车轮、船形车体、双室制退器 |
| 法 | `caesar` | 凯撒 6×6 | 驾驶室后的开放式火炮、车尾驻锄 |
| 法 | `jaguar` | 美洲豹 EBRC | 前一后二轮距、斜面大风挡、右侧双联导弹箱 |
| 德 | `leopard` | 豹 2A7 | 箭簇形炮塔前装甲、厚前侧裙、周视镜 |
| 德 | `pzh2000` | PzH 2000 | 超长炮管与多孔制退器、炮塔顶装甲块 |
| 德 | `gepard` | 猎豹 | 炮塔两侧机炮、圆形跟踪雷达、车尾搜索雷达 |
| 德 | `skyranger` | 空中游骑兵 30 | 拳击手八轮底盘、无人炮塔、四角雷达面板、左侧双联导弹箱 |

新增车型查阅过的文字资料：

- 定向能斯特赖克：[美国陆军报道](https://www.army.mil/article/260538/directed_energy_weapon_system_points_toward_the_future_of_warfare)（50 千瓦级激光、车顶光束定向器）和 [Army Recognition](https://armyrecognition.com/military-products/army/air-defense-systems/air-defense-vehicles/de-m-shorad-guardian-stryker-50-kw-class-laser-weapon-data-fact-sheet)（车体尺寸）。
- 克拉苏哈-4：[Army Recognition](https://armyrecognition.com/military-products/army/electronic-warfare/1rl257-or-krasukha-4-jamming-station) 和 [Militarnyi](https://militarnyi.com/en/news/hackers-leak-detailed-photos-of-russian-ew-system-1rl257-krasukha-4/)。各资料对天线数量和位置的描述不一致，模型采用三面抛物面天线。
- 空中游骑兵 30：[维基百科](https://en.wikipedia.org/wiki/Skyranger_30)（30 毫米转膛炮、环绕炮塔的平面雷达）。
- 阿贾克斯与美洲豹没有查到可用的外形资料，按公开常识制作，准确度低于其他新增车型。

以上资料通过搜索结果的摘要查阅，没有逐页通读原文。

## 流程

```
python tools/armory/bake.py <id>…      # 需要 Python 3.13、bpy、numpy、opencv-python-headless、xatlas、Pillow
python tools/armory/rigs.py            # 把转轴、炮口位置写入 arsenal.js
node tools/serve.mjs                   # 另开终端
node tools/armory/previews.cjs [id…]   # 缩略图，需要 playwright
node tools/check-armory.mjs
```

- `kit.py`：建模工具，单位为米，+X 车头、+Y 向上、+Z 右侧。含履带、负重轮、轮胎、舱盖、潜望镜、格栅、武器站、瞄具、炮管等部件。
- `fleet_<国别>.py`：每款车一个函数。`Vehicle(name, nation, scale)` 的 `scale` 是一米对应的桌面单位；`V.part('turret'|'gun', 转轴)` 开始活动部件；`V.muzzle`、`V.port`、`V.missile` 是相对俯仰轴的炮口、各发射口和导弹口。
- `bake.py`：棱边倒角、剔除看不见的面、展开 UV，在 Cycles 中烘焙三种半径的环境遮蔽和倒角法线，再打包为 DWV1。
- `livery.py`：在物体空间绘制各国涂装，并加接缝、编号、棱边磨损、流痕和下部积尘。

环境变量：`ARMORY_OUT` 改输出目录，`ARMORY_FAST=1` 快速预览，`ARMORY_THREADS` 线程数（默认 2）。

涂装：中国数码迷彩，美国沙色，俄罗斯三色绿，英国绿黑，法国与德国各自的三色迷彩。攻击-11 为灰色，斯特赖克为三色林地，克拉苏哈为单色绿。阵营色只出现在车侧的小灯条上。

## 文件与预算

每款车有 `<id>.bin`（gzip 压缩的 DWV1）、`_a.webp`（1024，颜色）、`_n.webp`（1024，切线空间法线）、`_m.webp`（512，R 发光、G 粗糙度、B 金属度）和 480×320 透明缩略图。部件可以只有 `hull`（攻击-11）或 `hull` 加 `turret`（克拉苏哈），这两款在 `arsenal.js` 中没有 `mount`。

`check-armory.mjs` 限制：单款不超过 550 KiB、32,000 个三角形，全部含缩略图不超过 12 MiB；同时核对转轴、发射口是否落在炮组上、车轮是否着地、贴图尺寸和法线长度。

### 本轮外形校对

按[克拉苏哈展开状态](https://armyinform.com.ua/2022/04/06/reb-1rl257-krasuha-4-shho-vidomo-pro-suchasnu-stancziyu-radioelektronnoyi-borotby-agresora/)调整两侧反射面、支架和中央天线，按[Ajax 实车](https://www.elespanol.com/omicrono/defensa-y-espacio/20250128/ajax-nuevos-blindados-ingleses-disenan-fabrican-espana-bestia-toneladas-misiles-antitanques/879162203_0.amp.html)调整顶部观瞄头、炮塔护架，按[Jaguar 正面](https://euro-sd.com/2023/01/articles/29118/the-role-of-4x4-6x6-armoured-vehicles-in-multiple-operational-environments/)将挡风窗换成中央驾驶舱和观察窗。参照照片只用于外形比对。颜色和小型附件仍有简化。Windows 下可设置环境变量 `ARMORY_FONT` 指向本地 DejaVuSans-Bold.ttf。
