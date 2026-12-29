# 桌面与海报的制作

`mirror/9/tables` 里有 11 张桌面。6 张是原有的，不要改动；另外 5 张沿用原有房间，把桌上物件换成国内日常用品：

| 名称 | 目录 | 沿用的房间（命令里用这个名字） | 海报 |
|---|---|---|---|
| 办公桌 | `office` | `table` | `lobby`（大厅） |
| 出租屋 | `dorm` | `kids` | `campaigns`（历史战役） |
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
