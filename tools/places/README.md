# 桌面与海报的制作

`mirror/9/tables` 里有 11 张桌面。6 张是原有的，不要改动；另外 5 张沿用原有房间，把桌上物件换成国内日常用品：

| 名称 | 目录 | 沿用的房间（命令里用这个名字） | 海报 |
|---|---|---|---|
| 办公桌 | `office` | `table` | `lobby`（大厅） |
| 出租屋 | `dorm` | `kids` | 无单独海报 |
| 家常厨房 | `cook` | `kitchen` | `army`（军团对战） |
| 维修台 | `repair` | `workshop` | `maps`（战场） |
| 快递角 | `parcels` | `shelves` | `squad`（小队对战） |

## 环境

Python 3.13：`pip install bpy==5.3.1 numpy opencv-python-headless pillow scipy OpenEXR oidn fonttools brotli`。只用 CPU。

```bash
export WORK_DIR=/tmp/places/work    # 中间结果，烘焙和海报都要
export PAINT_DIR=/tmp/places/paint  # 画出来的贴图
export TYPE_DIR=/tmp/places/type    # 解包后的字体 npm 包
export N=4                          # 线程数
export LD_LIBRARY_PATH="$(python -c 'import site; print(site.getsitepackages()[0])')/bpy/lib"
```

`TYPE_DIR` 下的目录名要与 `paint.py` 的 `FACES` 对应：`hei`（@fontsource/noto-sans-sc）、`fun`（@chinese-fonts/dyh）、`num`（@fontsource/barlow-condensed），以及以 `serif-sc`、`ma-shan-zheng`、`xiaowei` 结尾和以 `lxgw` 开头的目录（@fontsource/noto-serif-sc、@fontsource/ma-shan-zheng、@fontsource/zcool-xiaowei、lxgw-wenkai-webfont）。

## 文件

- `sets.py`：每张桌子去掉什么（`keep`）、加上什么（`add`：物件、x、z、角度，单位米，x 向右，z 朝玩家）。改摆放只动这里。
- `real.py`：按实物建模的包装和日用品，贴图来自 `art/`。**新物件加在这里。**
- `brands.py`：基础物件和旧款日用品；`props.py`：无品牌的物件；`kit.py`：基础形体与材质（`lathe` 旋转体、`clear` 透明材质、`thin` 减面、`place` 摆放）。
- `photos.py` → `cut.py` / `lift.py` → `packs.py`：下载实拍照片、抠出轮廓、展开校正成 `art/*.jpg`。`art/` 已提交，不加新包装就不用跑。
- `household.py` 用于校正已授权的纸张、纸箱、喷罐、电池和计算器照片，原图及许可见 `art/CREDITS.md`。
- `studio.py` 用于单件出图，先与实拍并排对比再摆入场景。
- `build.py`：光照、烘焙、打包；`poster.py` + `units.py` + `men.mjs` + `frames.py` + `grade.py`：海报。

## 加一个物件

1. `python photos.py list <条码前几位>` 和 `python photos.py sheet out.jpg <条码>...` 找正面清晰的照片，`python photos.py get DIR <条码>_1` 下载。
2. 在 `packs.py` 用 `unroll`（圆柱）或透视校正加一条，得到 `art/<名>.jpg`，并把来源写进 `art/CREDITS.md`。
3. 在 `real.py` 按实际尺寸建模，用 `python studio.py out.png 'coke();genki()' 2 1200 700 32` 检查，要像实物照片。
4. 加进 `sets.py`，再按下节重烘那一张桌子。

## 重烘一张桌子（以 `shelves` 为例，约十几分钟）

```bash
python build.py shelves old            # 只在换了房间或首次搭环境时需要：old、light、top 三步
python build.py shelves light 1240 24
python build.py shelves top
python build.py shelves newlight 1240 24
python build.py shelves bake 16
python build.py shelves pack           # 写入 mirror/9/tables/parcels
```

只改了物件时从 `newlight` 开始。烘焙完用 `army.html?t=parcels` 看：物件不能悬空，影子要对得上，透明瓶能看到后面，单位不能穿过物件。

在仓库根目录运行 `node tools/check-routes.mjs`。脚本读取打包后的高度图，按游戏中的三档尺寸检查两侧各 12 个出生点与三条通路。五张新桌以 13.5 毫米为越障上限，验证文件夹、手机和笔记本可驶入，杯子、订书机和鼠标挡车。修改摆放后还要更新 `mirror/9/ui/fields` 内对应的 960×540 游戏截图。

## 重出一张海报

```bash
node men.mjs "$WORK_DIR/men.json"    # 首次需要：士兵姿势
python frames.py explosion_a:9 explosion_a:13 explosion_big:12 explosion_big:16   # 首次需要：爆炸画面
python poster.py squad out.png 2240 1260 20
python grade.py out.png graded.png 1920
```

存成 `mirror/scenes/squad.webp`（质量 84）。机位和部队在 `poster.py` 的 `SHOTS` 里。改了 `mirror/` 后运行 `node tools/manifest.mjs` 和 `node tools/verify.mjs`。

## 约束

- 场景单位是米，物件按真实尺寸建。游戏里一张桌子的新增物件约 6 万个三角形，`LITE` 和 `thin` 负责减面。
- 只用现代日常用品和真实包装。不要复古物件、口号标语、国学或自创品牌。
- 贴图只取授权明确的照片，来源记入 `art/CREDITS.md`。

## 海空战房间

浴缸、洗手池、客厅和阳台通过 `mirror/9/js/rooms.js` 生成，碰撞边界和浮物坐标仍由 `arena.js` 定义。浴室和起居空间分别在 `washroom.js`、`apartment.js` 中搭建。物件几何见 `furnishings.js`。更改照明时，窗框、太阳方向、光束和水底受光区应对照同一窗洞检查。上方视角会自动去掉遮挡相机的墙和天花板。

运行只需静态文件。制作时从仓库根目录启动 `node tools/serve.mjs`，另开 PowerShell。需要安装 Playwright 及 Chromium，Python 环境需要 numpy、scipy、Pillow 和 embreex。以下命令仅在重新制作时运行。

```powershell
$env:ROOM_WORK = Join-Path $env:TEMP 'desk-war-interiors'
$env:PYTHON = (Get-Command python).Source
# 仅首次准备材质或改变图像处理时需联网，原图缓存在站点外
& $env:PYTHON tools/places/interiors/maps.py (Join-Path $env:ROOM_WORK 'ph')
# 几何、顶点顺序、位置或遮挡改变后，指定受影响的场景重烘
node tools/places/interiors/occlusion.cjs tub sink living balcony
# Windows 实机显卡，未设置 DESK_GPU 时用软件渲染检查
$env:DESK_GPU = '1'
node tools/places/interiors/check.cjs
```

`occlusion.cjs` 在浏览器里直接采样游戏网格，交给 Python 和 Embree 计算天空可见度和接触阴影。`mirror/9/rooms/*.bin` 是按网格顺序存放的 gzip 顶点明暗值，`*-light.webp` 用于地板、地毯和台面。顶点数检查不能识别顶点数量相同的位置变化。更换布局后仍需重烘，将场景脚本与对应缓存一同更新。材质来源见[署名](art/CREDITS.md)。

验收时浏览 `army.html?t=tub`、`sink`、`living`、`balcony`，逐一转动镜头、拉近和切换第一人称，检查倒影、水线、浮物、光影及墙体让位。自动检查会回读水面高度，验证固定镜头缓存、转动、改变窗口尺寸和卸载后资源计数。将隐藏界面的 960×540 实战画面保存到 `mirror/9/ui/fields/<场景名>.webp`，最后运行 `node tools/manifest.mjs` 和项目验证。
