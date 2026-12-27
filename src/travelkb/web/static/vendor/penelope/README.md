# 珀涅罗珀

黑场特写里的那尊像。珀涅罗珀是奥德修斯的妻子：丈夫出门二十年，在家等他回来的人。

- 模型的名字就叫 Penelope。原作是哪一件、藏在哪儿，没有查到可靠的出处，所以不写
- 扫描出自 Oliver Laric 的 [Three D Scans](https://threedscans.com) 项目，声明不主张版权，可以自由使用
- 精简过的网格和贴图取自 [keijiro/ThreeDScans](https://github.com/keijiro/ThreeDScans)（`Assets/ThreeDScans/Penelope`，提交 `d7c6be2`），
  那里的说明原文：These models are not copyrighted, and thus you can use them without restriction.

放进来之前又加工了一遍：

1. 只留上半身（1.5 米以上），镜头拍不到的不要
2. 每个三角形按顶点的朝向鼓成一小片曲面，鼓得明显的棱才切细，轮廓不会一折一折的
3. 重新铺一张 2048 见方的贴图，把原来那张上的朝向和明暗搬过来

| 文件 | 里面是什么 |
|---|---|
| `penelope.bin` | 点数、面数（两个 uint32）；盒子的一角和大小（六个 float32）；每个点在盒子里的位置（三个 uint16）；每个点在贴图上的位置（两个 uint16）；每个面的三个点（uint16） |
| `penelope.jpg` | 红、绿：这一点朝哪边，从球面投影摊平了存；蓝：有多暗。第一行就是贴图坐标的 0，不用再上下翻 |

读法见 `film/statue.js`。

指纹（sha256），测试会核对：

    f59a8b528fcab883789910d0519f110a1cc54cd920199c608da69380821e715b  penelope.bin
    fb6f4ce408ec776f6591037a897709deede2db2807ff54b7506992ea2281a4eb  penelope.jpg
