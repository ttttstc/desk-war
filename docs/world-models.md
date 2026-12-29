# 世界载具模型

九辆车均为针对俯视手机游戏原创制作的程序化微缩模型；参考下列公开照片的可见轮廓，并未复制照片、第三方游戏模型或贴图。细节和比例为游戏可读性做了简化，并非实物测绘。三辆主战坦克使用独立的俯视轮廓：艾布拉姆斯采用长尾舱及顶置武器站，T-90M 采用六组较小轮毂、分块裙板和较低的炮塔，挑战者 2 采用长侧裙、高前装甲和顶置镜组。可见识别特征包括艾布拉姆斯炮塔后部储物架、T-90M 的低矮炮塔及附加装甲、挑战者 2 的宽大炮塔、凯撒的三轴卡车和猎豹的双炮及雷达。

外观参考：

- M1A2：[美国陆军 ODIN 外观照片](https://odin.t2com.army.mil/WEG/Asset/M1A2_Abrams_American_Main_Battle_Tank_)
- T-90M：[Wikimedia Commons 照片](https://commons.wikimedia.org/wiki/File:T-90M.jpg)
- 挑战者 2：[英国陆军车型页面](https://www.army.mod.uk/learn-and-explore/equipment/combat-vehicles/challenger-2/)
- CAESAR 6×6：[KNDS 车型外观图册](https://knds.com/media/K2_V_001_CAESAR_6_X6_EN_BAT_BDEF_91a6b0aeb4.pdf)
- 猎豹：[布鲁塞尔军事博物馆实车照片](https://commons.wikimedia.org/wiki/File:Flakpanzer_Gepard_SPAAG.JPG)

新增四车（豹 2A7、PzH 2000、勒克莱尔、AMX-10 RC）基于公开车型外观常识进行原创美术化简化；本阶段未能在线核对其参考资料，不能视为逐细节实物复刻。

## 接口

`worldModel(id, team)` 返回未互相挂载的 `{body, turret, gun, muzzle}`。`id` 为 `abrams`、`t90m`、`challenger`、`caesar`、`gepard`、`leopard`、`pzh2000`、`leclerc`、`amx10`；`team` 为 0（蓝）或 1（红）。调用方需按 `body.add(turret); turret.add(gun)` 挂接。+X 车头，Y 向上；炮塔相对车体绕 Y 转，炮管相对炮塔绕本地 Z 轴俯仰。`muzzle` 是相对 `gun` 的 `THREE.Vector3`；猎豹的值位于双管炮口中点。

| 车型 | turret.position（相对 body） | gun.position（相对 turret） | muzzle（相对 gun） |
| --- | --- | --- | --- |
| abrams | (-0.045, 0.252, 0) | (0.245, 0.095, 0) | (0.662, 0, 0) |
| t90m | (-0.035, 0.252, 0) | (0.245, 0.095, 0) | (0.662, 0, 0) |
| challenger | (-0.045, 0.252, 0) | (0.245, 0.095, 0) | (0.662, 0, 0) |
| caesar | (-0.18, 0.25, 0) | (0.08, 0.19, 0) | (0.74, 0, 0) |
| gepard | (-0.04, 0.25, 0) | (0.15, 0.14, 0) | (0.604, 0, 0) |
| leopard | (-0.045, 0.252, 0) | (0.245, 0.095, 0) | (0.662, 0, 0) |
| pzh2000 | (-0.045, 0.252, 0) | (0.245, 0.18, 0) | (0.752, 0, 0) |
| leclerc | (-0.045, 0.252, 0) | (0.245, 0.095, 0) | (0.662, 0, 0) |
| amx10 | (-0.035, 0.26, 0) | (0.20, 0.09, 0) | (0.578, 0, 0) |

每个活动部分各一个顶点色网格；相同车型和阵营的源几何与材质共享，调用方不应销毁单个实例所使用的共享资源。基础装甲采用统一沙黄色，履带、轮胎、玻璃及国别标志保留区别；阵营识别只影响小面积标记。源模型几何按局部活动组件划分，后续量化、纹理及材质烘焙以集成流程为准。

当前源几何三角面数（body + turret + gun）：abrams 19,500；t90m 18,344；challenger 19,460；caesar 10,204；gepard 16,736。leopard 17,564；pzh2000 18,336；leclerc 17,616；amx10 9,348。游戏内实际性能与最终烘焙产物仍需集成后测量。
