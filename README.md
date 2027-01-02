# 桌面战争 · 桌面对战与海陆空任务

- 军团对战来源：<https://greenlightdash.pro/table-wars/>（WordPress 页，iframe 指向 `https://dl.greenlightdash.pro/forge/live/table-wars/index.html?v=9`）
- 抓取时间：2026-12-28（UTC）｜线上版本：**v9**（`9/` 目录）
- 六国小队来自本地 table-war2 的 desk-battle 修改版。两种玩法共用大厅、照片和视频识别编辑器以及本机战场库，各自独立加载和运行。
- 大厅还可直达极地护航、AC-130 街机、AC-130 战役、雪境狙击和潜航突击。极地护航的模型、贴图和音效全部由代码生成，不用下载资源包；后四个入口共用 [中文无声资源包](tools/war/README.md)，选择模式后才按需下载。战役进度保存在当前浏览器，与桌面对战的本机档案分开。
- 验证方式：静态校验（sha256/引用审计）+ REA 静态分析 + REA 无头浏览器运行时捕获（见 §4）

[在线试玩](https://ttttstc.github.io/desk-war/) · 手机请横屏打开。

合并到 `main` 后，GitHub Actions 校验资源并将 `mirror/` 发布到 GitHub Pages。发布失败时可从 Actions 重跑，或回退对应合并提交后重新发布。

## 1. 直接运行

```powershell
# 在项目根目录执行
node tools/serve.mjs            # 默认 8787；也可 node tools/serve.mjs 9000
```

打开 <http://localhost:8787/> 选择玩法。手机端横屏游玩，竖屏时提示旋转。部分浏览器会拒绝全屏或锁定方向，此时请手动横屏。

### 本机档案和战功

大厅可直接开战。游客不累计指挥官经验、战功或新老兵。登录本机档案后，两种玩法共用浏览器内的指挥官进度，退出后可重新登录。游客与本机档案的战役、编队和老兵分开保存，桌面照片仍在本地战场库。清除网站数据会丢失档案。平台授权、云同步和广告尚未接入。

按北京时间每天登录 +30 战功，首胜额外 +30，战役首次通关额外 +50。胜利 +20 战功和 60 经验，未胜 +5 战功和 25 经验。小队按整场比赛结算。手动配置敌军和双人对战不发放奖励。每 300 经验升一级，上限 30 级。自由编队满级可用 53、108、216、324 点，敌方自动匹配最多按原档位计算。

自由编队时，30 战功可训练一支普通单位，本局升到一级。也可留到开战 45 秒后、战损达到四成时，用 100 战功补充一支阵亡的普通部队。两种支援每局二选一。增援按实际投入向下匹配预算档位，价值上限依次为 3、8、12、16 点，5 秒后到达才扣款。符合条件的三级及以上阵亡老兵可在结算时消耗 200 战功救援，每天一次，每名老兵限一次。

自由对战默认自主作战，选中部队后可推进、坚守、撤退或恢复自主，从部队身上拖动还能画出最多五个路点。陆战的侦察、烟幕和佯攻共用 45 秒冷却，不占编队预算。佯攻派出三辆假车吸引敌方火力。陆战占两点形成控制优势，净积达标获胜（50、100、200、300 点编队分别需 100、140、230、320），时限过 55% 后积分加快一半。海战和空战不设据点，全歼敌方获胜。详见 [战场规则](docs/domains.md)。

军团和小队都可选择简单或困难。两档只改变敌方 AI 的指挥水平，双方装备数值和我方部队的行为完全一致。6 对 6 采用三局两胜，每回合先击败 24 人或 105 秒后领先获胜，平分加时。步枪每匣 16 发，备弹不限。

军团模拟用 `node tools/measure-pacing.mjs --compare --budget=50 --seeds=5`，追加 `--hard` 测困难。小队模拟用 `node tools/check-squad-rounds.mjs`。

改动奖励或战术后运行 `node tools/check-rewards.mjs`。修改据点后运行 `node tools/check-domains.mjs` 和 `node tools/check-operations.mjs`。

### 战场

大厅有军团、小队两种玩法，「特战行动」五个入口和「管理战场」。陆战、空战、海战在军团对战页的标签中切换，各自记住上次使用的战场。可以在 `maps.html` 选择战场。

- **我的桌面**：导入照片或视频，检查掩体轮廓、高度和路径后保存，两种玩法都能用。手机上还可以用相机扫描真实桌面。
- **海战与空战**在军团模式开放。浴缸、洗手池、泳池和雨后水洼用于海战，舰船经过和炮弹落水都会推开水纹，窗光穿过波面投在池底。海战以雷达、静默、反舰导弹齐射和分层防空为主。空战可选客厅、阳台、泳馆和雨后街口。详见[房间制作流程](tools/places/README.md#海空战房间)。
- **预设桌面**：11 张立体桌面，其中 5 张是国内日常的办公桌、出租屋、家常厨房、维修台和快递角，6 张是原有场景。小队对战另有一张实拍木桌。

「我的桌面」用 IndexedDB 在当前浏览器保存一张画面和可编辑的地图数据，不保存整段视频。不同设备、端口或主机名（包括 localhost 和 127.0.0.1）之间不共享数据，清除站点数据会删除地图。军团模式把同一份掩体轮廓和高度转换为地形网格，用于绕行、视线和弹道检测。网格边缘有采样误差，高度来自估算，可在编辑器中校正。

### 国战与第一人称

编队时可选自由混编或一个国家。我方和敌方可以分别设置。自动编队按用途分配点数，国战只使用该国装备和对应的步兵。海战由水面舰艇交战，航母会放飞和回收舰载机。陆战、海战、空战分别保存常用搭配。结算后可换图。

在单人虚拟战场选中己方单位，点「第一人称」接管。手机左手操纵，右手滑动瞄准，点按或按住屏幕上的武器键。电脑用 V 接管或返回，Tab 切换，WASD 移动，鼠标调整瞄准方向，左键或空格开火，右键或 Q 使用副武器，F 投放诱饵或发射鱼雷。接管时其余单位继续自动作战。相机和双人对战保留指挥视角。

空战俯视时镜头跟随机群，手动转动后停止跟随，点「全图」恢复。驾驶战斗机时，左摇杆或体感控制转向和俯仰，右侧推力条上推加力、下拉减速，大键发射导弹，箭头切换型号，小键释放诱饵。电脑用 Shift 加力、W/S 调速、A/D 转向、上下方向键调整俯仰、空格发射、Q/E 换导弹、F 释放诱饵、T 换目标、R 改平、Z 放大。其他单位用 Shift 放大。

详见[海陆空玩法、计分和模型来源](docs/domains.md)。

### 局部指挥

- 在军团虚拟桌面上，单指拖动旋转，双指平移、捏合缩放或扭转视角。鼠标左键或右键拖动空地旋转，中键拖动平移，滚轮缩放。键盘 WASD 或方向键平移，Q、E 旋转，空格切换全图，X 两倍速（仅单人），P 暂停。
- 点「框选」或按 B 后拖动可圈选部队，按住 Shift 拖动也行。从己方部队身上拖动会画出它的路线。

军团对战中可以点选、框选或用底部兵种栏选择部分单位：

- 右键（或点按）地面移动，点敌人集火，也可以攻击移动、坚守和恢复自主作战。
- `Ctrl+数字` 编组，按数字键选中该组。
- 联机时命令按同一套确定性模拟同步。

### 军团对战

陆战中可自选部队或快速开局。首页有「人机对战」和「双人对战」。想在真实桌面上打，用手机打开「更换战场 → 我的桌面 → 相机实景」。

兵种图鉴可以从军团首页、编队页和暂停菜单打开。编队页可以按国家和用途筛选。中、美、俄、英、法、德、日有 48 款陆战增补装备、23 艘舰船和 27 种空战机型。双人对战中打开暂停菜单不会暂停对局。

### 极地护航

源码在 `mirror/war/polar/`，不经过构建，three.js 复用 `mirror/9/vendor/`。`ships.js`、`ice.js` 生成模型，`sky.js`、`sea.js`、`bake.js` 生成天空、海面、贴图和爆炸，`sound.js` 合成音效，`game.js` 是规则和关卡，`main.js` 负责界面与操作。玩家进度存在 `localStorage` 的 `dw-polar`。

交战按现代海战距离设计：拦截弹打导弹和母机，激光打无人机，主炮打自爆艇，反舰导弹打地平线外的敌舰。

### 特战行动（AC-130、狙击、潜艇）

大厅的另外四个入口指向 `mirror/war/`。构建产物约 172 MiB，随仓库发布，点进某个模式时才下载它的资源。原始素材不在仓库里，更新时用 `tools/war/build.py` 重新构建：

```powershell
python -B tools/war/build.py 'D:\AI\workspace\逆向\war\site' mirror/war
node tools/manifest.mjs --why "更新特战行动"
node tools/verify.mjs
```

它的服务工作线程在 `war/` 目录内注册，只缓存该目录的文件，不影响大厅和另外两种玩法。详见[构建说明](tools/war/README.md)。

### 小队对战（六国小队）

在「更换战场」里选择「导入照片或视频」，也可以将文件拖入编辑页。建议横向俯拍，桌面两端留出出生区域。选择「路径」检查连通性，按需调整灵敏度、轮廓和高度，再点「部署」或「开战」。选择双方国家和小队加成后进入战斗。

照片解码为单帧，视频按原算法抽取 5 至 10 帧，交给同一个 DeskVision 分析器识别掩体并检查路线。立体高度是估计值，可以手动修正。原始素材由浏览器本地处理，成功部署后会尝试将单帧和地图保存在当前标签页的会话存储中。军团对战保留原有相机扫描和虚拟地图。

界面使用得意黑、思源黑体和 Barlow Condensed 的本地子集（`mirror/fonts/`，SIL OFL 1.1）。新增界面文字后需重新运行 `tools/build-fonts.py`，未收录的字使用系统黑体。

### 验收

运行 `node tools/verify.mjs` 校验文件，并运行 `node tools/check-armory.mjs` 与 `node tools/check-tactics.mjs` 校验六国装备解码和战术和动态掩体回归。用 `node tools/check-domains.mjs` 验证国战、飞机、舰船和接管，用 `node tools/check-routes.mjs` 检查通路，用 `node tools/check-balance.mjs` 对调出生点进行等预算对战。已安装 Playwright 和 Chromium 时，在服务运行期间执行 `node tools/check-modes.cjs`（可加端口和 `image`、`video`、`tables`、`domains` 分段运行），可复验两个入口、图片和视频生成障碍物、跨玩法地图读取、军团地形采样与阻挡、部署、实战及扫描恢复。`domains` 用真实入口检查横屏触控和手机首页请求，其余军团测试使用 TW_TEST 跳过首页演示。真机摄像头需要另行验收。


- 必须经 HTTP 提供；直接双击 `mirror/index.html`（`file://`）不行（ES Module + `fetch` 受浏览器限制）。
- `serve.mjs` 只监听 `127.0.0.1`，并按扩展名给正确的 MIME（`.js` → `text/javascript`，`.webp`、`.mp4`、`.bin`、range 请求都处理了）。
- 手机同局域网玩相机模式：把 `serve.mjs` 监听地址改为 `0.0.0.0` 并配 HTTPS（相机 API 需要安全上下文）；**相机 AR 模式本次未在真机验证**，见 §5。

## 2. 目录结构

```
mirror/            离线站点根（也可整个拿去做静态托管）
  index.html       大厅
  shell.js         站点外壳：各页面在同一个框架内切换，全屏不因加载而退出
  maps.html        战场：我的桌面、预设桌面、海战与空战
  campaigns.html   旧地址，跳转到历史战役
  scenes/          各页背景图，由 tools/places/poster.py 渲染
  fonts/           界面字体子集
  desk.js/desk.css 共用存储、横屏提示和界面样式
  army.css         军团对战样式
  army.html        军团对战，含本地 importmap 和图鉴布局
  desk-battle/     六国小队，含内联游戏、图像识别、地图编辑和分享图
  9/js/            含海空战房间与水面渲染、局部指挥、实景动态掩体与装备解码模块
  9/models/        陆海空装备 .bin 及 PBR 贴图
  9/rooms/         8 张海空战场景的本地材质、窗景及烘焙光照
  9/tables/        6 张原有桌面（table/store/kitchen/shelves/kids/workshop），每张 9 个文件（table.json、shape.bin、near/near-s/gloss/metal/far/env/grain.webp）
                   5 张新桌面（office/dorm/cook/repair/parcels），每张 6 个文件，房间沿用原有桌面，桌上物件换新
  9/fx/            fx.json + 16 张序列帧/运动矢量贴图
  9/snd/           21 个音效 mp3
  9/lib/           深度模型 depth.json + depth-0.bin + depth-1.bin（30.7 MB）
  9/ui/            logo.webp、fight.mp4、fight.webp、tables.webp、units.webp 、fields/ 下 15 张战场预览及 armory/ 下 60 张装备缩略图
  9/vendor/        three.module.min.js + three.core.min.js（three@0.183.0 原样）
                   xr.js + xr-slam.js（@8thwall/engine-binary@1.0.0 原样；xr.js 运行时会 import 同目录的 xr-slam.js）
docs/              六国装备外观参考与挂接说明
docs/handoff/      移交方案：战机与军舰精模（给后续建模用）
original/          原始入口和修改前的脚本备份
original/table-war2/   六国小队源文件、启动脚本、原说明和存档压缩包
manifest.json      349 个文件：path / bytes / sha256；被改文件带 patched/originalSha256，派生文件带 derived/derivedFrom，新增本地文件带 local
tools/mirror.mjs   下载器（增量、幂等；资源清单从代码与清单自动推导）
tools/derive-fpv.mjs  补齐源站缺失的 4 个 FPV 资源：从 hornet 派生 fpv.json + fpv_{a,n,m}.webp，更新 manifest（幂等）
tools/places/      新桌面与海报：按实物尺寸建模、实拍包装贴图、光照烘焙；素材来源见 tools/places/art/CREDITS.md
tools/build-fonts.py  字体裁剪
tools/armory/      六国专属装备程序化建模、烘焙与缩略图生成脚本
tools/check-routes.mjs   5 张桌面和 16 张战役的三档尺寸、三路通行与出生点连通性
tools/rate.mjs           混编对战测定每型战力，供定价参考
tools/check-balance.mjs  5 组等点阵容在 21 张地图换边对战，共 210 场，可在命令后指定地图 ID
tools/check-armory.mjs   六国装备解码与体积预算校验
tools/check-tactics.mjs  16 张历史战役、动态掩体、局部指挥与 26 款装备射击回归
tools/patch.mjs    打最小离线补丁（幂等）
tools/manifest.mjs 改动 mirror/ 后更新 manifest.json
tools/verify.mjs   静态校验：sha256、多余文件、CDN 残留、importmap/ENGINE 指向
tools/serve.mjs    本地静态服务器（127.0.0.1:8787）
```

镜像体量（`manifest.json` 的 totals）：**431 个文件 / 122.35 MiB**

| 目录 | 文件数 | 大小 |
|---|---:|---:|
| `9/lib`（深度模型权重） | 3 | 30.74 MiB |
| `9/tables`（11 张虚拟桌面） | 84 | 36.77 MiB |
| `9/models`（22 个模型 + 26 款专属装备与贴图） | 190 | 29.05 MiB |
| `9/fx` | 17 | 11.21 MiB |
| `9/vendor`（CDN 依赖本地化） | 4 | 6.98 MiB |
| `9/ui`（含 `armory/` 26 张缩略图、`fields/` 11 张桌面预览） | 42 | 3.33 MiB |
| `9/js` | 51 | 0.90 MiB |
| `9/snd` | 21 | 0.55 MiB |
| `army.html` | 1 | 0.02 MiB |
| 首页、公共页面样式、`scenes/`、`fonts/` 及 `desk-battle/` | 18 | 2.81 MiB |

FPV 无人机的 4 个资源（`9/models/fpv.{json,_a,_m,_n}.webp`）在源站各版本都是 404：`TYPES` 里有 `fpv` 条目，但源站不给它单独建模——`game.js` 用 `{ ...lib.hornet, k: TYPES.fpv.size / TYPES.hornet.size }` 把 hornet 整体缩放来画 FPV 无人机。本镜像按源站同一条规则从 hornet 资源**派生补齐**（`tools/derive-fpv.mjs`）：`fpv_{a,n,m}.webp` 与 `hornet_{a,n,m}.webp` 逐字节相同；`fpv.json` 几何同 `hornet.json`，`size` / `pivots` / 各部件 `ext` 乘 k = 0.34 / 0.72 = 0.4722（`loadModels` 不读 `k`，所以比例预先乘进元数据，单独加载即 `TYPES.fpv.size` 的大小）。`manifest.json` 里这 4 条带 `derived: true`、`derivedFrom`，`manifest.absent` 现为 0 条。另 `9/js/replay.js` 在原站也是 404（只在 `TW_TEST.src` 回放模式被 `import()`，正常流程不加载，不纳入镜像）。

## 3. 离线化和汉化改动

| 文件 | 原版 | 补丁后 |
|---|---|---|
| `army.html` importmap | `"three": "https://cdn.jsdelivr.net/npm/three@0.183.0/build/three.module.min.js"` | `"three": "./vendor/three.module.min.js"`（相对 `<base href="9/">` → `9/vendor/…`） |
| `9/js/ar.js` 第 9 行 | `export const ENGINE = 'https://cdn.jsdelivr.net/npm/@8thwall/engine-binary@1.0.0/dist/xr.js';` | `export const ENGINE = new URL('../vendor/xr.js', import.meta.url).href;` |

- `xr.js` 以 `new URL('./', currentScript.src)` 为 base 再 `import(base + 'xr-slam.js')`，所以 `xr-slam.js` 放在同一目录即可；两个文件都是 npm 包原样（内嵌 wasm）。
- `three.module.min.js` 内部 `import "./three.core.min.js"`，因此 core 也一并放进 `vendor/`。
- 简体中文界面和图鉴涉及 `army.html`、`9/js/main.js` 和 `9/js/muster.js`。战斗规则、存档字段和联机协议保持原样。
- 208 个未修改的非本地资源保留镜像哈希（sha256 见 `manifest.json`）；补丁原文存 `original/`。
- 未改动但需要知道：`army.html` 里 `window.TW_ROOMS = 'wss://table-wars-rooms.greenlightdash.pro'` 只用于首页「双人对战」联机房间，离线点它会连接失败，不影响其它功能。
- 入口要点：WordPress 页 2715 的 iframe 于 2026-12-28 12:55 UTC 更新为 `index.html?v=9`；**不带 query 或 `?v=4` 会被 CDN 返回 12-25 的旧版 v4 页面**（base `4/`）。所以 `mirror.mjs` 固定抓 `index.html?v=9` 并断言 `<base href="9/">`。

## 4. 原始镜像验证记录（汉化前）

### 4.1 静态校验 — `node tools/verify.mjs`

```
文件校验: 225/225 通过，102.22 MB，异常 0，缺失登记 4 条
OK   importmap three → ./vendor/three.module.min.js
OK   ar.js ENGINE → 本地 vendor/xr.js
OK   9/vendor/xr.js 存在
OK   9/vendor/xr-slam.js 存在
OK   9/vendor/three.module.min.js 存在
OK   游戏自身文件无 CDN 残留引用
校验全部通过 ✔
```

（`verify.mjs` 对 `vendor/` 内 8th Wall 官方代码残留的可选外部地址——draco worker、WebXR 手柄手模、旧 GLTFLoader——只做提示：本游戏不调用它们。）

### 4.2 REA 静态分析 — `mcp__rea__analyze_javascript_application`（对象 `mirror/9/js`）

- Evidence：`ev_49f66c100c5c7c21fd0ff5bb68dd7d5fb131d90a2785230432d63db39ba1d2f9`（artifact sha256 `5bc8463d…af9fe2`）
- 38 个文件 / 820,273 字节 / 223,723 AST 节点 / 655 findings / 解析失败 0 / 38 个文件全部为未压缩 ESM
- Coverage：语法 38/38 完整；语义图为 **partial**（触到 semantic node 上限 100,000）：data-flow 75,945、object-flow 13,102、closure 6,703、call-flow 5,811、promise-ownership 218、timer 26、boundary 10、request 8 条已保留关系；`semantic_unknowns` 36,668。
- 说明：源码本身就是可读 ES 模块，REA 图只作旁证；partial 覆盖不能当作"全部调用关系已证明"。
- （另一次加大节点上限的重跑 `ev_63f7750c…` 因结果预算受限、语义覆盖反而更少，未采用。）

### 4.3 REA 运行时捕获 — `mcp__rea__capture_browser_scenario`（launch headless Chromium 161.0.8198.0，打开离线副本）

- Evidence：`ev_60c8b55263b344e7b23ab3428d85c28ff8e5589fe2f3c15db498136fda68ed40`
- authority `controlled-replay`，confidence `observed`，completeness `complete`（434 events，dropped 0），时长 18.6 s
- 7 步全部 `completed`：`home-ready`（等 `body[data-state=home]`）→ `click-play-here`（点 `#virtual`）→ `army-screen`（`body[data-state=army]`）→ `click-go`（点 `#go`）→ `fight-screen`（`body[data-state=fight]`）→ `let-fight-run`（6 s）
- **网络：143 个请求 / 143 个响应，全部 origin = `http://127.0.0.1:8787`，状态全部 200，方法全部 GET，无外部主机，无 WebSocket 事件。**
  - 实际按需加载了：31 个 JS 模块、15 个模型（pickup、segol、mlrs、hornet、mech、warthog、jet、soldier + biker、centauro、rocket、rail、laser、tos、manta）、`tables/table` 全套 9 个文件、`fx` 17 个、`snd` 21 个、`ui` 3 张图；
  - 以及 `9/vendor/xr.js` + `xr-slam.js`（本机被判定为 TOUCH 设备，`main.js:320` 的 1.5 s 预加载定时器触发了 `ar.js` 预加载，8th Wall 引擎从本地 vendor 载入并打日志）。
- 控制台仅 5 条：`favicon.ico` 404 ×2（原站也无 favicon，浏览器自动请求）、`apple-mobile-web-app-capable` 弃用警告、THREE 着色器精度 warning（Program Info Log）、`8th Wall XR Version: 0.0.0.0s`。
- 局限：只观察到"全部请求都打向 localhost 且 200"（没做物理断网实验）；无头 Chromium 用软件/ANGLE 渲染 WebGL。

### 4.4 应用内预览（Claude_Browser preview）

- `http://localhost:8787/`：首页 `data-state=home`；点「Play without the camera」→ `army`（`SquadBattle`，27 个单位，`tank=0.072`）；87 条 resource 记录全部 200、全部 localhost；`window.XR8` 为 `object`。

## 5. 未验证 / 已知限制

- **相机 AR 模式未验证**：需要手机/平板 + 摄像头 + 安全上下文（HTTPS 或 localhost）+ 陀螺仪权限，桌面无头环境给不了。引擎本体（`xr.js` / `xr-slam.js`）本地加载已验证；扫描/建表/位姿代码路径（`ar.js`、`scan.js`、`depth.js`、`lock.js` 等）只做静态确认：文件齐全、import 闭合、深度模型权重 `depth-0/1.bin` 已镜像。
- **多人「双人对战」**依赖 `wss://table-wars-rooms.greenlightdash.pro`，离线不可用（未改该常量，与原站一致）。
- 离线版固定使用简体中文。首页扫码和相机帮助中的原站链接仍指向外部站点，不包含本地汉化。
- 旧版本目录（v1–v4 为 12-25 旧单机版；v5–v9 为 12-27~12-28 迭代）仍在线上，本次只镜像当前入口 v9。
- 新桌面上出现真实品牌的商品包装，仅作场景道具，与品牌方没有合作或授权关系。照片授权见 `tools/places/art/CREDITS.md`，商标和包装设计的权利不在其中，公开运营或商用前需要另行处理。
- 版权：游戏代码与素材归 GreenLight Dash 所有；第三方许可见页内「制作与鸣谢」（8th Wall engine licence、three.js MIT、Depth Anything 3 Apache 2.0 等）。本镜像仅作本地研究/存档，勿公开再分发。

## 6. 重新生成 / 复现

下载和补丁脚本只维护军团对战的原站资源，不能重新生成中文改动或六国小队。请保留整个 `mirror/` 和 `manifest.json`。恢复军团原始入口时，`original/index.html` 对应 `mirror/army.html`。如只想运行某一种玩法，可以直接打开 /army.html 或 /desk-battle/。

```powershell
# 在项目根目录执行
$env:NODE_USE_ENV_PROXY=1      # 走系统代理时需要；直连可省略
node tools/mirror.mjs          # 增量下载 → manifest.json（已存在且 sha256 一致的文件跳过；已派生的 4 个 fpv 条目会被保留）
node tools/derive-fpv.mjs      # FPV 4 个资源从 hornet 派生补齐（幂等；源站 404，从零重抓后需再跑一次）
node tools/patch.mjs           # 两处离线补丁（幂等），原版存 original/
node tools/verify.mjs          # 静态校验，期望 exit 0
node tools/serve.mjs           # http://localhost:8787/
```
