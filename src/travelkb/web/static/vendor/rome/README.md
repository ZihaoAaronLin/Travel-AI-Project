# 柱廊和片头用的照片

都来自维基共享资源（Wikimedia Commons），作者允许自由使用，条件是署名；标着 BY-SA 的，改过以后还得用同样的许可分享。
所以这个文件夹里的 `.webp` 按各自原图的许可发布，和仓库里的代码分开算。不要手改；要换照片，照下面的办法重做。

| 这里的文件 | 原图 | 作者 | 许可 |
|---|---|---|---|
| `centre` `wall` `lantern` `fountain` | [Fuente plaza de San Pedro, 2022-09-14, DD 16-18 HDR](https://commons.wikimedia.org/wiki/File:Fuente_plaza_de_San_Pedro,_Ciudad_del_Vaticano,_2022-09-14,_DD_16-18_HDR.jpg) | Diego Delso, delso.photo | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| `side`，`centre` 门楣上那行字 | [Plaza de San Pedro, 2022-09-14, DD 25-27 HDR](https://commons.wikimedia.org/wiki/File:Plaza_de_San_Pedro,_Ciudad_del_Vaticano,_2022-09-14,_DD_25-27_HDR.jpg) | Diego Delso, delso.photo | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| `dome` `saints` `obelisk` | [Rome from St Peter's Basilica](https://commons.wikimedia.org/wiki/File:Rome_from_St_Peter%27s_Basilica.jpg) | Lonni Besançon | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) |
| `river` | [Castillo de Sant'Angelo, 2022-09-14, DD 55-57 HDR](https://commons.wikimedia.org/wiki/File:Castillo_de_Sant%27Angelo,_Roma,_Italia,_2022-09-14,_DD_55-57_HDR.jpg) | Diego Delso, delso.photo | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| `bridge` | [Castillo de Sant'Angelo, 2022-09-14, DD 64-66 HDR](https://commons.wikimedia.org/wiki/File:Castillo_de_Sant%27Angelo,_Roma,_Italia,_2022-09-14,_DD_64-66_HDR.jpg) | Diego Delso, delso.photo | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| `angel` | [Puente Sant'Angelo, 2022-09-16, DD 08](https://commons.wikimedia.org/wiki/File:Puente_Sant%27Angelo,_Roma,_Italia,_2022-09-16,_DD_08.jpg) | Diego Delso, delso.photo | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| `front` | [Basílica de San Pedro, 2022-09-14, DD 19-21 HDR](https://commons.wikimedia.org/wiki/File:Bas%C3%ADlica_de_San_Pedro,_Ciudad_del_Vaticano,_2022-09-14,_DD_19-21_HDR.jpg) | Diego Delso, delso.photo | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| `nave` | [Basílica de San Pedro, 2022-09-17, DD 03-05 HDR](https://commons.wikimedia.org/wiki/File:Bas%C3%ADlica_de_San_Pedro,_Ciudad_del_Vaticano,_2022-09-17,_DD_03-05_HDR.jpg) | Diego Delso, delso.photo | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| `above` | [03 Bernini St Peter's Colonnade](https://commons.wikimedia.org/wiki/File:03_Bernini_St_Peter%27s_Colonnade.jpg) | NateBergin | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) |
| `disc` | [Centro Del Colonnato](https://commons.wikimedia.org/wiki/File:Centro_Del_Colonnato.jpg) | Joseolgon | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) |

对方不让程序直接下载原图，最大给到 3840 宽；`side` 用的是 Aaron 在浏览器里手动存的原图（8131×4630），别的都是 3840。
正中那张 3840 就比屏幕细了：每米 54 个像素，屏幕只要 30 个上下。`side` 用 3840 的话每米只有 22 个，用原图是 47 个，屏幕要 34 到 43 个。

## 改了什么

- `centre`、`side`：把照片展开到一道圆弧上，像一张立面图。柱子之间抠空，天抠掉；安检门、垃圾桶、护栏、标牌、音箱和人都拿掉了，用旁边干净的石头补。
- `wall`：柱子之间望出去的那道老城墙。被柱子挡住的地方拿两边露出来的补，再左右翻着接下去。
- `fountain`：喷泉单独取下来。底座左边那块浮雕换成了右边那块的镜像。
- `dome`：前景那排圣像、方尖碑、北边的喷泉单独取下来（`saints`、`obelisk`）；南边的工地帐篷和横幅，拿北边对称的地方补；广场上的人抹掉。
- `bridge`：左边走动的人，用右边栏杆的镜像盖住；桥那头站着的几个人抹掉了，门洞照上半截往下补。`angel`：抠掉蓝天，调成夜里。`above`、`disc`：调成夜里。`river`、`front`、`nave`：只缩小。

## 每样东西在哪儿，是怎么推出来的

同一排柱子立在一道圆弧上、间隔相等。照着这两条，用照片里量到的柱子边去凑相机的位置、朝向和焦距：

| 照片 | 相机在哪（石盘是原点，单位米） | 量了多少 | 平均差多少 | 推出来第一排离石盘 |
|---|---|---|---|---|
| 喷泉正面 | 西 0.8、北 11.6 | 11 根柱子的 22 条边 | 0.7 像素 | 70.25 |
| 柱廊斜看 | 西 33.6、北 4.9 | 18 根柱子的 30 条边 | 1.0 像素 | 70.27 |
| 穹顶俯瞰 | 西 333.8、南 35.6、高 118.3 | 29 根柱子的柱头和柱础 | 1.4 像素 | 70.34 |

三张各推各的，结果对得上，所以能放进同一套坐标：镜头从穹顶那张飞出来，落进地面那两张里，柱子还在原来的位置。
圣彼得广场的尺寸没有实地量过，这些数只是从照片里推的。
