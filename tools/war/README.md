# 四种作战模式的中文无声资源包

正式大厅从 `mirror/index.html` 直达 `mirror/war/` 下的四个入口。选择页、战役简报、游戏菜单、目标和字幕采用简体中文。热成像上角仪表、按键和计量单位沿用原标识。构建时由 localize.py 应用 zh-CN.json 和动态模板，screen.css 统一中文排版。构建只读本地 war 素材。

发布目录已包含构建产物，直接托管 `mirror/` 即可运行。下面的独立构建和流量检查用于更新资源。更新时用新产物完整替换 `mirror/war/` 下的游戏和公共资源，保留正式版 `mirror/war/index.html` 用于返回大厅。独立构建的同名文件是预览选择页。不要改变游戏的 `data-home="../"`，任务缩略图也依赖此路径。最后在仓库根目录运行 `node tools/manifest.mjs` 更新清单。

## 运行

在仓库根目录运行。构建使用 Python 3.10 以上版本的标准库。浏览器检查还需要 Python Playwright 和本机 Chrome。

```powershell
$source = 'D:\AI\workspace\逆向\war\site'
$output = Join-Path $env:TEMP ("war-preview-" + [guid]::NewGuid())
python -B tools/war/build.py $source $output
python -B tools/war/check.py $output --assets $source --report "$output.json"
python -B -m http.server 18843 --bind 127.0.0.1 --directory $output
```

打开 <http://127.0.0.1:18843/>。此服务仅供本机访问。真机需要能从手机访问的 HTTPS 站点。直接双击 HTML 无法运行。服务端按普通二进制文件提供 .bin 和 .z，浏览器使用 DecompressionStream 解码，不要把内部压缩格式标为 HTTP Content-Encoding。预览需要 WebGL 2、Worker 和 AVIF 支持。

构建脚本匹配给定镜像的文件名和代码片段。更换镜像后须重跑资源对照和浏览器检查。每次构建使用新目录。回滚时把本地服务切回上一份完整输出，沿用原端口。不要把预览的服务工作线程放到正式站根目录。

## 用户下载的内容

- 选择页只返回 HTML。AC-130 街机和战役共用资源，进度分开。战役保留 Hot Run、四个 AC-130 任务和 Last Man。没有其他游戏、跨游戏预取器、音频包、语音或音量控件。对白和任务文字保留。
- AC-130 的三段战役过场使用可跳过的中文动态简报。升级商店改用 Canvas 飞机结构图，保留三个炮位、拖动、放大和购买。两处采用了新的视觉表现。战斗场景继续使用各自的 Three.js 加载器与原始精度。
- 狙击和潜艇共 32 对 GLB 按字节比对。相同的几何数据和贴图只存一份，载入时按偏移还原完整 GLB。狙击天空光照按浮点位模式差分压缩。AC-130 的 13 组载具共用中远景网格，桌面端额外加载近景。加载线程还原原有属性和索引，无逐帧解码。
- 车队关延迟加载建筑破坏数据和后续车辆。普通狙击警报后加载增援，桌面高清残骸贴图在开镜或警报后加载。潜艇在警报后准备快艇、直升机和巡洋舰，转场检查就绪状态。恢复模式保留原先保守的加载时机。
- 服务工作线程按路径和内容版本缓存已请求的文件。安装时不下载任何游戏包。清除站点数据、更换域或端口、禁用服务工作线程或浏览器回收空间，都会影响复用。资源命中缓存后仍需初始化场景。

## 体积与验收

下表记录中文排版调整前的资源优化结果。中文预览为 172.45 MiB，分项基线、下一轮样板和回退条件见[贴图精简技术方案](../../docs/war-texture-reduction.md)。

| 目录 | 上一版无声预览 | 排版调整前 |
| --- | ---: | ---: |
| AC-130 | 94.13 MiB | 64.08 MiB |
| 狙击 | 100.27 MiB | 87.65 MiB |
| 潜艇 | 20.69 MiB | 18.48 MiB |
| 合计，含选择页、公共脚本和六关卡图 | 217.30 MiB | 172.43 MiB |

按游戏清单统计，独立存放的桌面变体从 106.37 MiB 降到 88.73 MiB。其余 83.70 MiB 含两端共享资源、手机变体和跨关卡素材。目录大小和单次下载需分开看。共享网格能节省存储，但首次访问仍要获取网格及相应材质，而且会多出分片请求。

`--assets` 在 Chrome 里实际执行解码，比较还原结果与源数据，并核对各档贴图、音频排除和原有战斗资源。`--compare` 还会启动原站测流量。服务端统计响应体，关闭 HTTP 重新验证命中。手机触控模拟为 844×390、像素比 2，进入可操作状态 3.5 秒后记录，再触屏开火并重新进入。桌面端为 1280×720，额外记录开局 24 秒和狙击高清贴图加载完毕的流量。测试检查跨游戏请求、无声、资源上限和单次复玩低于 1 MiB。结果只代表本地 Chrome，无法推算实体手机帧率或弱网延迟。

## 画质取舍

试验借鉴 [PhotoSkin](https://github.com/EddizEge/photoskin)、[GroundsJS](https://github.com/maxliebscher/GroundsJS)、[Mapsynth](https://github.com/xirtus/Mapsynth) 和 [GLSL Studies](https://github.com/gokayfem/glsl-studies) 的材质生成思路，参考 [3D Model Anything](https://github.com/wesbos/3d-model-anything) 的视点对照方式。程序生成的沙地与积雪在浏览器渲染截图里出现纹理差异，因此交付版保留原纹理和网格，未引入这些项目的运行时依赖。
