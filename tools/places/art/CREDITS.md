# 桌面物件的图片来源

桌上物件的外形由 `tools/places` 的代码按实物尺寸建模，包装画面取自公开授权的实拍照片，经过透视校正、展开、匀光和调色。

| 物件 | 来源 | 作者 | 授权 |
|---|---|---|---|
| 瑞幸纸杯 | Wikimedia Commons, *Luckin Coffee's Classic Little Blue Cup.jpg* | X-SHLIED | CC BY 4.0 |
| 瑞幸冰饮杯 | Wikimedia Commons, *Luckin coffee products.jpg* | Fumikas Sagisavas | CC0 |
| 红牛 | Wikimedia Commons, *Chinese Red Bull Functional Drink.jpg* | Yun Huang Yong | CC BY 2.0 |
| 食品和饮料包装 | [Open Food Facts](https://world.openfoodfacts.org/) 商品照片，条码见下 | Open Food Facts 贡献者 | CC BY-SA 3.0 |
| 部分品牌图标 | [Simple Icons](https://simpleicons.org/) | Simple Icons 贡献者 | CC0 |

Open Food Facts 条码（可在 `https://world.openfoodfacts.org/product/<条码>` 查看）：

- 乐事原味 6924743915060，乐事黄瓜味 6924743919259
- 卫龙大面筋 6935284412918，亲嘴烧 6935284400793
- 康师傅红烧牛肉面桶装 6920152400777，袋装 6920152460061，拌面 6920152484012
- 可口可乐无糖 6928804026993，农夫山泉 6921168509256，元气森林 6970399920590，王老吉 6956367311355，旺仔牛奶 6920584471017
- 娃哈哈 AD 钙奶 6902083880804，伊利优酸乳 6907992100043，特仑苏 6923644232665，蒙牛纯牛奶 6923644223458
- 老干妈 6921804701525，海天老抽 6902265210504，海天香醋 6902265455912
- 奥利奥 6901668005830，太平梳打 6901668200655，士力架 6914973613478，德芙 6914973600164

由 CC BY-SA 3.0 照片得到的贴图（`art/*.jpg`，以及 `mirror/9/tables`、`mirror/scenes` 里含有它们的画面）按同一授权提供。

品牌名称、商标和包装设计归各自的权利人所有，这里只作为场景道具出现，与这些品牌没有合作或授权关系。上述照片授权不包含商标和包装设计本身的权利，公开运营或商用前需要另行取得许可，或换成无品牌版本。

## 本轮实拍素材

以下五张照片的原文件名对应 `household.py` 的输入名。脚本只在本地烘焙时运行。

| 文件 | 原照片和作者 | 授权 | 处理 |
|---|---|---|---|
| wd40cn.jpg | [WD-40 in Can](https://commons.wikimedia.org/wiki/File:WD-40_in_Can.jpg)，SElephant | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | 展开中文罐身，校正罐底曲率和亮度，生成 wd40.jpg |
| nanfu1.jpg | [Alkaline battery (leaked) 1](https://commons.wikimedia.org/wiki/File:Alkaline_battery_(leaked)_1.jpg)，Leiem | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | 只用完整的电池外膜，去除两端，展开、匀光和旋转，生成 nanfu.jpg |
| ship.jpg | [Sticking a label onto a parcel for shipping](https://commons.wikimedia.org/wiki/File:Sticking_a_label_onto_a_parcel_for_shipping.jpg)，Meanwell Packaging | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | 裁取箱体无文字部分，校正透视和光照，生成 kraft.jpg |
| notepad.jpg | [Blank Notebook](https://commons.wikimedia.org/wiki/File:Blank_Notebook.jpg)，Sfoerster | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | 重编码方格内页，生成 gridpaper.jpg |
| calculator.jpg | [CALCULATOR](https://commons.wikimedia.org/wiki/File:CALCULATOR.jpg)，Kaviyadharshini Selvakumar | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | 校正角度，分割卡西欧 MJ-120Da 的铭牌与键面，用相邻的 00 键和对称笔画补全被裁的 0、AC，生成 casio.jpg |

上述贴图按各自原照片的许可提供。含南孚电池的维修桌和含卡西欧计算器的办公桌的贴图、预览和海报按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 提供。其他包含 CC BY-SA 3.0 素材的场景沿用 3.0。未采用无再分发授权的图书封面、配送单、外卖袋或洗涤剂标签。

### 外形对照

以下照片仅用于观察外形、比例和材质，未复制到项目或烘焙为贴图。新增办公用品分别参照 [蓝色 A4 文件夹](https://commons.wikimedia.org/wiki/File:Blue_folder_A4_with_10_pockets_-_C.jpg)（Fructibus，CC0）、[四色便签](https://commons.wikimedia.org/wiki/File:Stack_of_four_sticky_notes.jpg)（J.P. C.，CC BY-SA 2.0）、[M185 鼠标侧面](https://commons.wikimedia.org/wiki/File:Logitech_M185_mouse_HS05.jpg)和[后面](https://commons.wikimedia.org/wiki/File:Logitech_M185_mouse_HS02.jpg)（Hayden Schiff，CC BY 4.0）。封箱方式参照 [Meanwell Packaging 的封箱实拍](https://commons.wikimedia.org/wiki/File:Sealing_a_package_with_plastic_tape_for_shipping.jpg)（CC BY 2.0）。

- 办公与维修用具参考 [得力 0305](https://wydsmp.sunac.com.cn/goods/16915068)、[透明封箱胶带](https://www.askul.co.jp/p/659341/)。
- 宿舍参考 [桌扇](https://www.pro-discount-werbeartikel.de/USB-Ventilator-AIRY-34101?number=OCBMO8763-06)、[耳机盒](https://www.t3.com/reviews/apple-airpods-pro-2-review)、[三阶魔方](https://www.livrariascuritiba.com.br/cubo-magico-cuber-pro-3---cuber-brasil-in026809/p)。
- 厨房参考 [苏泊尔 3 L 电饭煲](https://melkitchensupply.com/products/%E8%8B%8F%E6%B3%8A%E5%B0%94%E7%94%B5%E9%A5%AD%E7%85%B23l-%E7%B1%B3%E7%99%BD%E8%89%B230fc671)、[砧板和刀](https://www.sohu.com/a/253934921_409259)、[竹蒸笼](https://touch.travel.qunar.com/comment/10155656125)、[碗筷摆放](https://www.jocgoods.com/products/chrysanthemum-leaves-dessert-bowl)、[蒜和红椒](https://evoolover.com/products/pressato-extra-virgin-olive-oil-lemon-copy)。电饭煲的按钮和显示是设备面板的简化模型。
- 备菜区按 [番茄](https://commons.wikimedia.org/wiki/File:Tomato_(1).jpg)（Renee Comet，公有领域）、[刚收获的黄瓜](https://commons.wikimedia.org/wiki/File:Cucumber_fresh_from_harvest.jpg)（Iyinolamercy，CC0）和[胡萝卜](https://commons.wikimedia.org/wiki/File:Carrot_vegetable_on_white_background.jpg)（Titus Tscharntke，公有领域）建模。保留萼片、瓜脐和根须，胡萝卜按切除叶片后的状态摆放。

## 海战与空战

浴缸、洗手池、客厅和阳台的室内结构、道具及水面由 Three.js 生成。用于观察外形的参考照片未打包，参见[装备及场景参考](../../../docs/domains.md)。以下十份 [Poly Haven 素材](https://polyhaven.com/license) 采用 CC0 许可，随站点分发经过处理的局部图像。材质保留漫反射纹理，调整底色和对比度。室外景观使用全景照片的色调映射版本，裁切为窗外远景，浴室窗外另做毛玻璃模糊。全部转为 WebP。

| 文件 | 原作 | 作者 |
| --- | --- | --- |
| parquet.webp | [Herringbone Parquet](https://polyhaven.com/a/herringbone_parquet) | Jenelle van Heerden、Sergej Majboroda |
| walnut.webp | [American Walnut Veneer](https://polyhaven.com/a/american_walnut_veneer) | Jenelle van Heerden |
| travertine.webp | [Marble 01](https://polyhaven.com/a/marble_01) | Rob Tuytel |
| slate.webp | [Granite Tile 04](https://polyhaven.com/a/granite_tile_04) | Amal Kumar |
| plaster.webp | [White Plaster 02](https://polyhaven.com/a/white_plaster_02) | Rob Tuytel |
| weave.webp | [Poly Wool Herringbone](https://polyhaven.com/a/poly_wool_herringbone) | colormass、Rico Cilliers |
| hide.webp | [Fabric Leather 01](https://polyhaven.com/a/fabric_leather_01) | Rob Tuytel |
| evening.webp | [Joburg Central Sunset](https://polyhaven.com/a/sunset_jhbcentral) | Greg Zaal、Dimitrios Savva |
| coast.webp | [Illovo Beach Balcony](https://polyhaven.com/a/illovo_beach_balcony) | Greg Zaal |
| garden.webp | [Balcony](https://polyhaven.com/a/balcony) | Greg Zaal |
