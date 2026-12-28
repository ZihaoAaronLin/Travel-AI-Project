# HANDOFF

「现在」说了算，每次提交都跟着改。再往下是按日期的记录，各天写的「下一步」都是当时的，要查一件事的来由才往下翻。

## 现在（2026-12-28）

**做到哪了**
- 第 0 到 3 阶段和第 5 阶段，代码都做完了。第 2 阶段还差数据：13 个新景点的草稿、15 条金标准，都等 1 月的核验单（跳过的 15 条测试就是它们）
- 第 4 阶段（末班车、多城市）没开始。第 6 阶段的评测也等核验单，第 7 阶段（包装）排在最后
- 网页的画面照 Aaron 的意见改完一轮：柱廊是真的圣彼得广场，延时摄影上了封面，两侧的柱子换成了原图
- **正在做**：两件。延时摄影修清晰度（Aaron：「视频好模糊……或者你进一步修复清晰度？」，时长不动）；
  把网页放到网上（Aaron：「我之前 bw 项目部署过到 vercel 上，我想如法炮制」「我想要正式版」），别人能贴自己的行程
- 全部在 `claude/intelligent-mendel-d5gpf8` 分支，已推送；main 上只有最初那一次提交。934 条测试通过，15 条跳过

**等 Aaron**
1. 封面那段延时摄影能不能公开。现在只在 Aaron 电脑的 photos/ 里；能公开就放进仓库，拉下来就有，网上也有
2. 定线上用哪家模型：照 bw 用 DeepSeek（账号和充值现成），还是 Claude 的 API（要另开账号；订阅不能给公开网站用）
3. 没审过的测试 228 条，都在 tests/workflow：test_film_*、test_page_*、test_opening_score、test_almanac、test_web_show、test_web_cover。
   旧柱廊的五个测试文件是 CC 没先问就删的，已经告诉 Aaron
4. 江面和钟楼能不能定稿
5. 1 月 4 到 6 日填「一月核验单」，4 日上午 10 点会提醒。填完怎么接着做，见 2026-12-23（续）「1 月核验怎么走」
6. 冻结评测之前定三件：用哪个模型（要和 Desktop 一致，Desktop 换了就得改 PREREG）；g01–g10 要不要留一份 10 月的数据；
   布拉格第二家穆夏博物馆的条目
7. 复习第 2 课的 3 道题；第 3、4 课还没讲
8. 在 Desktop 里试 audit_itinerary 和 plan_trip 两个提示词

**下一步（CC）**
1. 网页上线，见 2026-12-28「放到网上」
2. 核验单填完：更新数据、合成标准答案、Aaron 确认、冻结，在 Aaron 的 Mac 上跑
3. 再往后：评测的 A2 组，第 4 阶段，合并到 main

**已知问题**
- 现有数据 2027-01-06 到期，7 日起所有景点都答「无法核验」。这是有意的，等核验单换新
- docs/sample-trip.txt 的日期是 1 月 1、2 日，过了要换
- 画面流不流畅只有 Mac 上看得出来，云端没有显卡
- 走查网页的脚本（99 条用例、逐像素比对、录像）和展开照片的脚本只在云端的临时目录里，没进仓库，容器回收就没了

## 2026-12-28 · 自己拍的延时摄影上封面；柱廊换成真的圣彼得广场

- Aaron：「直接插进封面啊」。打开网页先放那段从黄昏到入夜的真布达佩斯，镜头从国会大厦慢慢落到桥头，化进月下的江，《钟》的谱子接着浮起来；
  最后钟的光圈旋开，里面亮着的是同一段片子的夜景，按下「核验」镜头就扎进去。片子放在 `photos/cover.mp4`，不进仓库；没有它，封面照旧
- 片子出什么岔子都不许挡路：放不出来、三秒不动、有人先动手，马上让开，开场只接一次。新加 13 条测试（test_web_cover.py 6 条，test_page_cover.py 7 条），
  Aaron 没有先审。云端的浏览器放不了苹果的格式，用 WebM 试的；
  在 Aaron 的 Mac 上，Chrome 放得出来（12 月 28 日的截图）
- 入口的名字从「时刻表」改成「去柱廊」：Aaron 找不到柱廊在哪
- Aaron：「别忘了更新 memory，每一步都要」。写进 CLAUDE.md 第 9 条：每次提交都带上本文件。顶上加了「现在」这一节；
  Aaron 对画面说过的话收进 docs/SHOW.md 开头，由 CLAUDE.md 指过去
- Aaron 定：ROADMAP 和本文件里复习、面试的内容留在原处，合并到 main 时也不用挪（「他们不会细看的，没事」）

### 柱廊换成实景（Aaron：「两排柱廊在海上也太突兀了，换成梵蒂冈和罗马的实景」「片头再长一点，每次点进去都重放一遍」「左四、右三没收拢，和其他对齐」）
- 整个柱廊换成真照片，维基共享资源上的，许可都允许自由用，谁拍的、改了什么写在 `vendor/rome/README.md`，网页最底下署了名。
  片头 24 秒；然后从穹顶俯瞰的照片里飞出去，9 秒落到石盘上，中间没有剪口；一共 33 秒，每次点进来都从头放。
  片头配的是《钟》的前半句，放慢到一秒一个音，24 个音正好 24 秒，左手一换和弦镜头就切
  片头里点一下跳到穹顶，飞的时候再点一下快进到落地；放到一半换了行程，片子接着放
- Aaron 在 Mac 上看过片头：「前两幕的圣天使城堡不好看，拉低了整体的高级感。删掉。」两个镜头连照片一起删了，剩五个：天使、大教堂正面、拱顶、
  仰头看柱廊、石盘。从全黑里一道光滑过天使开始。还是 24 个音 24 秒，剪在换和弦的地方；仰头那一镜也加了一道扫过去的光
- 每张照片里相机站在哪是反推的，三张各推各的，广场一样大，所以能放进同一套坐标。前排柱子是照片，后面三排照推出来的位置立着
- **所有柱子一律对齐**。原来进不去的那几间靠柱子错开来堵门，Aaron 看着以为没收拢，这条规矩拿掉了：现在进不去的灯灭、落铁门、一点红，
  改好了门先落下去，灯才亮。柱子从头到尾一根都不动，有测试盯着
- 天亮和镀金边留着，换到了真石头上。月亮、河、链子桥、方尖碑顶的日出、珀涅罗珀的特写都不在了
- 换掉的测试：test_film_colonnade、flight、prelude、weather、statue 五个文件删了，visit、dawn 两个重写，因为要测的东西换了；
  新的是 test_film_arm 19 条、arrive 13 条、reel 6 条、rome 4 条、visit 26 条、dawn 10 条，test_page_words 加 1 条，
  test_opening_score 加 2 条（慢板和原谱一致、加的低音都在和弦里），test_film_sound 加 1 条。
  埋了 23 处错，漏抓两处，改紧以后都抓得住。Aaron 没有先审
- 站太多的行程：左右一共 32 间，超过 32 站就几站合用一间，有一站进不去这一间就关着；时刻挤在一起就先写要改的，写不下的左右键和报告里照样有
- 开场、片子、作品集、钟楼和上一版逐个像素比过，没有变；实景照片载不出来，自动换成平面的柱廊，状态栏说明白
- **两侧的柱子换成了原图**（Aaron 手动下载传来的，8131×4630）：对方服务器不让程序下载原图，最大给到 3840 宽。算过账：正中那张每米 54 个像素，
  14 寸 MacBook 的屏幕只要 30 个上下，够了；两侧那张原来每米只有 22 个，屏幕要 34 到 43 个，换成原图是 47 个。
  顺手收拾了尊像边上的黑渣、柱子的毛边、东头门廊脚下的人。照片比屏幕细了以后，显卡会往粗的那一层取，反而糊，取样间隔调小了一些。
  展开照片的脚本没有进仓库（写得很密，不合这里的规矩），打成一个包给了 Aaron
- 云端没有显卡：在 Mac 上有多流畅、声音对不对，都还没验证。照片一共 8 兆多，开场放稳以后才在后台慢慢载

### 卡顿（Aaron：「在网页我测的时候卡了两下」，附了两张截图）
- 两张截图和片子逐帧对，是第 8.73 秒和第 15.5 秒，都在封面放片子的时候
- 原因：`player.js` 写死了打开 9 秒后在后台载柱廊的 13 张照片，一张接一张整张送进显卡，前后六七秒，和片子抢。
  这个 9 秒是照「开场十秒放稳」定的，后来加了 22 秒的封面片子，没跟着改
- 改法：片子放着的时候，显卡一点别的活都不给；开场放稳以后再载，切成小条，一帧送一条；有人已经在等着看，才一次送完。
  解码出来的那份用完就放掉，省一百七十多兆内存。云端量过：片子放着的二十来秒里，页面一次都没碰显卡；切条送的和整张送的，像素一个不差
- 新加 8 条测试（test_film_photos.py），Aaron 没有先审。Mac 上还卡不卡，等 Aaron 再看

### 放到网上（Aaron：「部署到 vercel？」「如法炮制」「我想要正式版」）
- bw 的做法：GitHub 导入 Vercel；密钥填在环境变量里；预充值当硬上限；内存里按 IP 限流；余额用完就得体降级；绑自己的域名，因为 vercel.app 在大陆基本打不开
- 这个项目多两处要改：后台现在把每份核验记在内存里，线上随时换机器，记不住；读行程走的是本机的 claude 命令，线上没有
- 上线以后要写明白的：行程会发给模型厂商；现在只收录布达佩斯 12 个景点；数据到 2027-01-06

## 2026-12-27 · 选的日期说了算；自己的月历；时刻表整页换成柱廊

### 时刻表换成柱廊（Aaron：「黄色白色和这个字体太丑」「要贝尼尼设计圣彼得广场的那种美，走到一个点位，所有柱子收拢并成两排」）
- 第一屏是一座立在月下多瑙河上的柱廊，照圣彼得广场的样子：两臂各四排柱子，走到圆心收成一排。每个柱间是一站：
  进得去的亮灯、一眼望穿；进不去的被错出来的柱子堵死；说不准的漫着雾；模型改好了，柱子一根根滑回去，灯跟着亮
- 往下是报告，全部对着一条中轴线排成两排：左边时刻，右边地点；改动单是左边原来、右边改成。黄底、粗黑体、粗框一点不留
- 整个页面统一成宋体加加拉蒙体的数字，片子和作品集也一起换了。字体在 static/vendor/fonts/，开源许可。
  后台的安全规则多放行了一条：可以加载本机的字体
- 放不动三维的机器，柱廊画成平面图。月历在这一页也是同一圈月亮
- 自己查出来的三处：画框上移后倒影没跟着移，整个错开；右上角的按钮被柱廊盖住点不到；圣人像轮廓上偶尔冒一个白点
- 新加测试：柱子怎么立 20 条、先演什么后演什么 10 条、页面的词和字体 5 条、改好了的记号 1 条。
  每条规矩都故意改坏过代码试，抓得住。Aaron 没有先审

### 柱廊从月下过渡到日出（Aaron：「第一缕晨光落在石柱廊和方尖碑上，镀上金边，像上帝伸出来的双臂」「不要人」）
- 走到圆心，在月下站两三秒，一夜快进过去：月亮从方尖碑尖上升走，太阳从同一个地方出来，第一缕光从碑顶滑到水面
- 方尖碑照真的尺寸，立在两臂正中的江心。画面里没有人影，檐上的圣人像是石像，留着，Aaron 不要就拿掉
- 天亮是布景，不代表结论；堵死的、说不准的，天亮了照样认得出来。换行程不会倒回夜里，走开再回来已经是早晨
- 原地换行程（选同名、模型改好、切回原来的）时，柱子从原来堵着的地方慢慢收回去，灯先灭后亮，不再一下子跳过去
- 新加 15 条测试（test_film_dawn.py 10 条，test_film_visit.py 5 条）；test_film_visit.py 里今天刚写的「改好了」那三条跟着改了写法，
  test_film_script.py 里今天加的那一条不再需要，删了。故意改坏的都抓得住。Aaron 没有先审

### 进柱廊的片头（Aaron：「航拍从教堂顶俯冲，配合希区柯克变焦加移动延时」「再来点苹果发布会的那种高级感开场」）
- 俯冲：黄昏从高空扎下来，贴水拉平，最后一段是希区柯克变焦，落在圆心那一刻四排并成一排。9 秒，一镜到底
- 俯冲前面十秒黑场特写：柱边的光、头巾的褶子、托腮的手、脸、圆盘上刻的字，淡入一句「站对地方，一眼看透。」，再一下拉开接俯冲。
  只在每次打开网页后第一次进柱廊时放，点一下、按 Esc 或点「跳过」就跳到起飞；飞的时候再点一下就快进到落地
- **仓库里第一次有了别人的模型**：特写里的雕像是一尊真雕像的扫描，来自 Three D Scans，声明不主张版权。Aaron 说过可以找免费素材。
  原作是哪一件没查到，文件里照实写了没查到。1.4 MB，在 static/vendor/penelope/
- 雕像没载进来就不放特写，直接起飞
- 自己查出来的：雕像轮廓外多一圈淡影、圆盘正前方一道接缝、拉开时圆盘掉出画面、特写里漏进来的天光，都修了
- 声音：特写一个镜头一个低音，冲过来时《钟》的小铃越敲越密，停在四排并成一排的那一刻。只量过响度，没有听过
- 俯冲刚写好时埋了一个毛病，自己查出来修了：天亮以后走开再回来，路上两秒天是黑的，一落地才亮。
  天色现在统一由 weather.js 算，有测试盯着
- **推上去过一个大毛病**：从提交 eaa2e64 到 5514e6f，点「让模型试着改」或者第二次走进柱廊，整屏变黑，不再亮。录像时才看见，
  af0f4ed 修好，有测试。页面用例为了快不真画图，所以没查出来；现在另有一个真画图的巡检，十四步都量过亮度，都亮
- 新加 37 条测试：俯冲 7 条、特写 9 条、天色 4 条、先演什么后演什么 6 条、雕像文件 3 条、八种新提示音各 1 条。故意改坏 21 处，全抓得住。
  test_film_visit.py 里我自己今天写的两条跟着改了：路上多了几种声音。Aaron 没有先审

### 月历（Aaron：「搞一个日历，让用户自己选，不要普通的下拉抽屉」）
- 点「第 1 天」，镜头抬头看月亮，这个月的日子绕着它排成一圈，每天带着真的月相。新加 15 条测试，Aaron 没有先审

### 选的日期说了算（Aaron：「为什么我选 1 月 2 日，城门塔还是进不去」）
- 原因：行程原文写着「1 月 1 日」，原来写的日期悄悄赢了。现在选的赢：整份行程跟着挪，报告里写明行程原来写的是哪天
- **改了一条 Aaron 审过的测试**：原来那条「写了日期就以写的为准」删掉，换成七条新的。Aaron 同意选的日期优先，没有逐条审

### 没做完
- Aaron 的延时摄影：收到了，竖拍 4K、HDR，21.7 秒，链子桥和国会大厦从黄昏到华灯全亮。Aaron 说有轻微抖动、第一秒抖得厉害。
  已经发回两版，都是逐帧对齐：第一秒没有剪，只裁掉不到 2%，HDR 保留。相邻两帧平均只差 0.14 个像素，原来头一秒最多跳 69 个。
  第二版还把手机自己跳曝光的六处抹顺了，最明显的在 4.9 秒。文件只在 Aaron 那里，不进公开仓库
- 延时摄影放在哪一幕：做过一个样片，报告滚到最底下，天跟着一点点黑下来。12-28 Aaron 定了直接放封面，样片没有用

## 2026-12-26 · Aaron 在 Mac 上听出来两件事：放完一直嗡嗡响；音乐短了

- **嗡嗡声**：是我铺在底下的一层长音，设定成响一个小时，跟音乐没关系；又在 52 赫兹，和电流声几乎一样。整个拿掉。
  上一轮量响度时尾巴上就看得见，我没当回事。真页面里走过一遍：听完、关掉再开、放完一部片子，没有一个声源还开着
- **加长**：前面补上原谱的引子，后面接上主题的后半句，都是 4 小节的完整句子，约 27 秒。前半句拼钟，后半句一点光绕钟再走一圈，
  最后一个和弦响起时光环亮、光圈开，然后彻底静
- 后半句 67 个音，对过乐谱，也对过两份钢琴家的演奏记录
- 新加 23 条测试：18 条管声音会停（test_film_sound.py），5 条管引子和后半句（test_opening_score.py）。原来的断言一条没改。
  Aaron 没有先审。775 条通过，15 条跳过
- 片子里两次提示音之间现在是安静的，最长 7 秒。要不要配点音乐，等 Aaron 听过再说

### 换成真的施坦威（Aaron：「电子音的感觉太重了，我要施坦威钢琴的高级音色」）
- 原来全是三角波、正弦波、锯齿波拼的。现在音乐和带音高的提示都弹在一架施坦威 B 型的真录音上：35 个键，45 条，
  加两条小木块当表针的滴答，一共 3.8 MB，在 static/vendor/steinway/。来自 VCSL，CC0，来历、裁法、指纹都写在那里
- **仓库里第一次有了录音。**合成的竖琴和没有词的和声一起拿掉了，知更鸟的点缀现在只留在画面上
- 怎么弹写在 score.js（轻重、踏板、句尾拖一点）和 sound.js；裁录音的脚本是 scripts/steinway_samples.py，照文档从头走通过一遍
- 新加 7 条测试（tests/workflow/test_film_piano.py）：不许有一个合成的音，弹到的键都有录音，名单和文件夹对得上，
  许可和指纹都在。前两天的声音测试一个字没动。Aaron 没有先审。782 条通过，15 条跳过
- 名字上留了个尾巴：左手的和弦在代码里还叫 HARP、harp，因为测试里写着，改名要先问 Aaron

### 音乐再加长（Aaron：「音色对了，音乐再长一点」）
- 接着谱子往下弹第二遍主题，到第 20 小节的双小节线为止，多 14 秒，一共 40 秒出头。158 个音对过乐谱和三份演奏记录
- 画面跟着走：第二遍前半句，一拍在江上点一盏河灯，24 盏一直亮到桥底下（fleet.js）；飘带的路加长，最后一句才绕上去；
  钟面的光每 24 拍走一圈，走到最后一个和弦为止
- 多录进三个键，一共 48 条琴声，4 MB。旧文件一个字节没变
- 新加 3 条测试：第二遍和乐谱一字不差、中间不断、每盏灯亮的时候真有一个音。Aaron 没有先审。785 条通过，15 条跳过

### 网页报「Not logged in · Please run /login」（Aaron 在 Mac 上碰到）
- 原因：抄行程、出主意用的是终端里的 `claude` 命令，它没有有效的登录。Claude 应用的登录给不了别的程序用。
  12 月 25 日走通过一次，说明后来掉了；我们叫 `claude` 的那行命令一直没变。处理：在终端运行 `claude auth login`
- 网页和终端现在会直接说在哪里登录、敲哪一句，原话附在后面。登录完不用重启网页，贴的行程还在。
  密钥写坏了的报错不会往登录上指。README 的安装步骤补了这一步
- 顺带查出一个真 bug：在作品集里选同名、从「它是怎么核的」退回、改行程失败时，重拍的卡片会把作品集的齿轮或钟楼的黑墙拍进去。
  现在拍之前先收走别的布景。这条要真画图才测得到，所以没有 pytest 测试，是在浏览器里四条路各拍一遍、和干净的定格比出来的
- 新加 4 条测试，Aaron 没有先审。789 条通过，15 条跳过

### 河灯换成星河，钟楼灯上不再有字（Aaron：「那一串灯好丑」「洒星河在水面上」「那个『好了』是审美灾难」「恐怖谷」）
- 24 盏河灯整串删掉（fleet.js 没了）。江面换成星河（galaxy.js）：从月亮底下一拍一拍洒到脚边，跟着水波晃，鼠标划过会荡开。
  水上那道月光给它让路，脚边水里那轮月亮隐去。钟旁边单独那一盏是片子里带路的，留着，Aaron 要是也嫌丑就拿掉
- 铁链桥弧线上一拍亮一盏小灯，24 盏，很淡，只当配角。真桥的灯装在哪没核过：查到的三个网站都被网络挡着
- 钟楼：地名和「改好了」不再顺着玻璃丝往下淌，灯上只有光。玻璃丝改成真透明，下沿斜切；红色只留在地上那圈钟点里。
  改完了金光漫下来，金圈改成几成画几成；一处都没改成，光还是银的。结果写在左边，用平常的字
- 开场底部那层压暗的渐变减到四分之一，不然把脚边的星河吃掉了
- 自己查出来的两处：星星整体往这边流，流几分钟脚边会变稀，改成各自循环；屋里跟着灯亮多少，原来是缩图估的，光点稀了就估不准，
  改成老实算平均
- 新加 9 条测试（test_film_tower.py），Aaron 没有先审，拿旧脚本试过，九条全红。798 条通过，15 条跳过
- 名字上又留了一个尾巴：test_opening_score.py 里「每盏河灯都有一个音」那条，现在管的是星河和桥灯，断言照样对，名字和注释要改得先问 Aaron

## 2026-12-25 · Aaron 在 Mac 上看过画面：水面抽搐修好，马赛克楼拆掉，换成月下的江

- Aaron 说的三件事：水面左右抽搐；马赛克楼诡异；要自然的水波，鼠标划过起波纹，一轮明月照着铁链桥，意境照《赤壁赋》
- **抽搐的根子**：整片河面只有两个五公里长的三角形，位置靠三个角往中间推算，镜头跟前差好几个像素，倒影就整块地跳。
  现在每个像素自己算。逐帧量过，开场的横向晃动降到十分之一左右。这个错是交货前没看出来的
- 楼全拆了，city.js、landmarks.js 删掉；两岸换成一层一层的远山（banks.js），铁链桥照塞切尼链桥重搭（bridge.js）
- 新加：明月和水上的碎银、会往外走的波纹（ripples.js）、江雾；带路的光点换成一盏河灯，进不去的门它碰一下就灭
- 月亮每晚都是满月，是布景，不按真的月相算，docs/SHOW.md 写明了
- 新加 2 条测试管河灯（门关着不许亮着穿过去，亮着不许瞬移），Aaron 没有先审。加上下面两条，733 条通过，15 条跳过
- 同一台机器上和上一版比过，每帧花的时间差不多，开场还快一些
- 17 秒片段（月亮升起、鼠标划水、夜里过桥）直接发给了 Aaron，不在仓库里
- Aaron 看片段时发现：开场第四秒钟是突然跳出来的。原因是没做淡入，「显出来多少」的参数写了却没接到画面上。
  改成从碎银里慢慢凝出来。顺着这条把两部片子、作品集、钟楼逐帧扫了一遍，又找到并改掉几处同类的：
  叶片一帧之内换成雾、穿过雾墙时一下全清、天「啪」一下亮、镜头横甩、卡片切回片子时的边框、站牌硬换字
- 又加 2 条测试管天色和镜头，用上一版的分镜试过，会红。Aaron 没有先审

### 开场改成致敬李斯特的《钟》（Aaron 的点子）
- 江上浮起一行五线谱，24 个音按顺序飞到 24 个钟点上，带着碎音符把钟拼出来。原来的明月、铁链桥、江水、碎银都留着
- 查原谱发现：主题的第一句正好 24 个音。音符对照公开数据集里的乐谱核过，不是凭记忆写的；来历和双关写在 docs/SHOW.md
- 左下角多了「听李斯特的《钟》」，点了从头重来并出声。全片的底音跟着改成升 G，和这首曲子同一个调
- 新加 5 条测试（tests/workflow/test_opening_score.py），Aaron 没有先审。738 条通过，15 条跳过
- 尾声加了一点致敬《崩坏：星穹铁道》的知更鸟，只做点缀：谱线绕钟一圈收成光环，银里透淡紫，竖琴和没有词的和声。
  Aaron 明确说过不要出现鸟。她的模型、立绘和歌都没有用，原因写在 docs/SHOW.md
- 又加 3 条测试（左手和弦、尾声的先后、该响的一样不少），Aaron 没有先审。741 条通过，15 条跳过
- 带声音的片段直接发给了 Aaron，不在仓库里

### 钟重做，清晰度放开（Aaron：「现在有点马桶镶金边的感觉」「你低估了这台电脑的性能」）
- 原来封顶 1.75 倍，比 Retina 屏的真像素还少。现在从屏幕原生的 2 倍起步，机器有富余就升到 3 倍，像素是原来的近三倍；
  跟不上自动退。规则拆成 film/clarity.js，先写测试再实现，11 条（tests/workflow/test_film_clarity.py），Aaron 没有先审
- 写测试时抓住自己一个洞：刚打开时显卡要编译着色器，头几帧必卡，快机器会被误判成慢、糊到底。改成看中间那一帧
- 钟从形状到上色全部重做：细金线、卷草雕花、砂金石表盘、镶金的数字、珐琅叶片。上色搬到 film/enamel.js
- 精度上去以后露出来的粗糙也一样样补了：月亮的月海和亮纹、桥塔的石缝、纸灯的木框、钟楼的石墙、卡片的黑漆边、更细的光环
- 顺带修好三处：穿过雾时河灯被几乎透明的雾挡没；倒影里偶尔一个白点；水上的月光在阵风里碎成豹纹
- 752 条通过，15 条跳过，全新克隆里也一样。开场和两部片子逐帧扫过，没有突变；四幕都查过，没有坏点。
  真页面里用假时钟走过一遍升档和退档，真显卡上能升到几倍，要在 Mac 上才知道

### 等 Aaron
- 照片：每个景点一张，加一到三张多瑙河两岸的宽幅，原图，不用裁不用调色。
  景点照放进钟的光圈和作品集的卡片，宽幅放在两岸当远景，水里映得出来。
  **仓库是公开的**：照片默认放在不进 git 的文件夹，去掉定位信息；哪张要公开，单独问
- 在 Mac 上再看一遍：水面还抖不抖、新的钟、放大以后流不流畅

## 2026-12-25 · 网页加了画面；1 月的事不变

- Aaron 要的：网页做得震撼，但要「高级感」；用最初的方案，每个景点是一座立在多瑙河上的天文钟，参考视频只借手法，不照搬
- 做成四幕：开场、片子、旋转作品集、钟楼（看它是怎么核的）。每样东西代表哪个数据、怎么做的，见 `docs/SHOW.md`。
  原来的时刻表一字没改，随时能切
- 第一版太满，被 Aaron 指出后做了减法：只留夜蓝和黄铜金，红色只给进不去的那一站，镜头放慢，字改细，每一幕只留一个主光
- **这一轮的测试 Aaron 没有先审。**新加 43 条：tests/workflow/test_web_show.py、test_film_script.py。
  后一个管「画面不许替后台说话」，抓住过一次：第二部片子开头，没问题的钟也发红光。放行过的测试一条没改。
  729 条通过，15 条跳过（还是等 1 月数据的那些）
- 后台只加了三样：报告里带上官网的开门、关门、最后入场；每天的太阳高度；/static 目录。核验逻辑没动
- 页面策略比原来严：不许任何内嵌脚本和样式。three.js 整个放在仓库里，记了指纹，测试会核对
- 在全新克隆里，用真的 claude 命令、真的时钟走通过，只有模型的回答是假的。走的时候发现并修好一个问题：
  机器太慢、正好在等模型时退回时刻表，结果会丢

- 70 秒预告片、前后对比图、和参考视频的并排图都直接发给了 Aaron，不在仓库里。参考视频是别人的作品，画面和素材都不许进仓库
- 时刻表和放行时的版本逐像素比过：说明页零差异，报告页只多了「回到画面」按钮

### 没验证的
- 云端没有显卡，画面流不流畅只能在 Mac 上看。跟不上会自动降清晰度，再不行就退回时刻表
- 够不够高级，由 Aaron 看过再定
- 画图那部分没有自动测试。改的时候用同一套镜头前后各拍一遍，逐个像素比

### 下一步
- 复习：第 2 课的 3 道题
- 1 月的核验单和冻结评测，照下面那条

## 2026-12-25 · 第 5 阶段全部做完；评测数字等 1 月的核验单

- Aaron 在 Mac 上用真的模型跑了 docs/sample-trip.txt，结果和样例一致：抄表格这一步能用
- Aaron 放行 37 条测试后实现：src/travelkb/workflow/improve.py；scripts/audit.py 核出「必须改」时会问要不要让模型改。
  612 条测试通过，15 条跳过；放行过的测试没动
- 放行之后又想到两个空子，草稿确实会被绕过去，补了测试再堵上（tests/workflow/test_improve_loopholes.py）：
  同一站写两条改动，先换景点再换天；挪到官网没写的时段，让「必须改」变成「无法核验」
- 用真的 claude 命令连本机假接口、在模拟终端里走通过全过程，只有模型的回答是假的。真的模型会不会守规矩、要等几秒，还不知道
- 验收通过：Aaron 在 Mac 上跑 `scripts/audit.py docs/sample-trip.txt`，结果和样例一致。等模型要几秒他没说，网页按几十秒设计
- 样例的日期是 2027-01-01 和 01-02，过了就要换

### 5b 的行为（测试里定死的）
1. 模型只交改动单：改哪站、第几天、几点到、换成哪个候选、理由。没有「删除」这一栏，改不掉的留着由用户定
2. 停留多久照原来的算，代码来算。不许缩短：不然模型会把一站压成 5 分钟来挤时间。代价是有些缩短一点就能解决的，它改不了
3. 只有「必须改」的站能换天或换景点，两样只选一样；没问题的站最多挪时间；没核验过的站不能动
4. 换天只能换到代码查过、确定开门的日子；换景点只能从 find_open_pois 的结果里选，已经在行程里的不推荐
5. 每一轮代码都重新核一遍，必须改的真的变少才算数，否则退回上一版，并把原因告诉模型。最多 3 轮
6. 改了什么由代码对比前后两份得出，不听模型说；模型只写理由，报告里标明是模型写的

### 5c 网页
- Aaron 放行样子和测试后搬进项目：src/travelkb/web/（app 后台、steps 把记录翻成人话、index.html 页面）和 scripts/web.py。
  633 条测试通过，15 条跳过；放行过的测试没动，只新加了一条（端口被占时说人话）
- 用真的 claude 命令连本机假接口，在浏览器里走通全程；也试了模型拒答和后台中途关掉，页面都说人话
- 验收通过：Aaron 在 Mac 上用真的模型从头到尾走通。等模型要几秒他没说
- 只监听 127.0.0.1；核验结论存在后台，网页只能交行程和选择，改不了结论；换过选择，旧的改法就作废
- 别的网站用不了它：Host 不对拒绝，不是 JSON 拒绝；页面不从外面加载任何东西，贴来的文字一律当文字显示
- 页面底部能展开看每一步是模型做的还是代码做的、用了多久，面试时可以直接指着讲
- 后台用 Starlette 和 uvicorn，MCP SDK 本来就带着，pyproject.toml 里写明了我们直接用到它们
- 测试本身也试过：故意弄坏后台 10 处，第一次漏抓 1 处（起始日期没传进去），改紧后全部抓住

### 5d 提示词（做完，Desktop 里还没试过）
- audit_itinerary（核验一份行程）和 plan_trip（排一份行程）：点一下就把 docs/SOP.md 带上，不用建 Project。SOP 还是只有一份
- 官方文档没写 Desktop 把 MCP 提示词放在哪，要 Aaron 自己看一眼

### 5d 整份行程的小评测（eval/DESIGN.md 第 9 节）
- 已经写好：eval/trips-2027.yaml（4 份行程，20 站）、eval/groups/trips/（作答格式）、核验单上多出来的 23 个小问（claude.ai 上已更新）
- Aaron 放行 46 条测试后实现：evalkit/trips.py（判分）、evalkit/coded.py（网页那套流程当成一组来跑）、eval/run_trips.py。
  686 条测试通过，15 条跳过；放行过的测试一条没改。故意弄坏判分 16 处，第一次漏抓 3 处，改紧后全部抓住
- 顺带小改了正式评测用的 groups、runner、run.py：每组可以有自己的轮数上限，结果行的写法可以换。30 题的行为不变
- 在全新下载的副本里，用真的 claude 命令和真的 travelkb 工具，把两个脚本都排练过，只有模型的回答和标准答案是假的
- 哪几站有问题不告诉 Aaron，也不写进仓库：标准答案要他独立作答
- 存储里 12-23 就有一条空记录，说明 Aaron 在自己电脑上点过核验单，自动保存是通的

### 下一步
- 1 月填完核验单：CC 把 23 个行程小问的答案填进 eval/trips-2027.yaml 的 verdict，和 30 题一起冻结、一起跑。
  按 11 月试跑的速度估，30 题那份要一个半小时左右，新题更难，可能更久；小评测另外 32 次。断了再跑同一条命令会接着跑
- 冻结前要问 Aaron：评测用哪个模型（PREREG 写的是 claude-opus-5-5，理由是和 Desktop 一致，Desktop 换了就要改）；
  g01–g10 要不要留一份 10 月的数据；布拉格第二家穆夏博物馆的条目
- Aaron 在 Desktop 里试两个提示词，看入口在哪、能不能贴下一整份行程
- 复习：第 2 课的 3 道题 Aaron 还没答，第 3、4 课没讲

## 2026-12-24 · 第 5 阶段：5a 核验流程做完，等 Aaron 在 Mac 上用真的模型跑一次

- Aaron 定：第 5 阶段现在做，并加一个只在本机跑的简单网页。复习先放着，第 2 课的 3 道题还没答
- Aaron 放行测试后实现：src/travelkb/workflow/（itinerary 日期、extract 抄表格、claude_cli 调模型、verify 核验、run 串起来、report 出报告）
  和 scripts/audit.py（终端里用）。573 条测试通过，15 条跳过；放行过的测试一条没改，只新加了三条
- 验收：`uv run python scripts/audit.py docs/sample-trip.txt`，结果应该和发给 Aaron 的样例报告一致。样例的日期是 12-26 和 12-27，
  过了这两天会被当成明年，全部答「无法核验」，到时要换日期
- 审的重点是 tests/workflow/test_report.py 里的 EXPECTED：报告长什么样、每种情况怎么说
- 测试本身也试过：故意弄坏 14 处，第一次漏抓 1 处（没写时刻的站「无法核验」被当成「没问题」），补了测试后全部抓住

### 5a 的行为（测试里定死的）
1. 没写几点到的站只核那天开不开，不猜时刻；没写日期又推不出来的，说不知道
2. 哪一年、第几天是哪天、星期几对不对，全由代码算；星期几和日期对不上，按日期核并告诉用户
3. 同名的标「要你选」，不耽误别的站；未收录、无法核验的都留在报告里
4. 模型抄的名字要能在原文里找到，找不到就不核。11 月 Desktop 里出过一次：「布达佩斯的美术馆」被改写成「布达佩斯美术馆」，查到的是另一家
5. 吃饭、交通、住宿不核，但列出来，不悄悄丢掉
6. 贴来的攻略当成不可信的资料：指令在系统提示里，攻略单独是用户消息；模型没有工具，也不能夹带自己的结论

### 顺手修好的三处工具问题
- resolve_poi 的 city 写成「布达佩斯」会答 NOT_FOUND，等于告诉用户没收录，其实收录了
- check_day_plan 的每站结论没带 rule_id，违反铁律 4
- check_day_plan 的说明让模型「改到 ok 为 true」，有无法核验的站时永远做不到（12-23 记下的那条）

### 核对过的外部事实
- `claude -p --json-schema`：结果在 structured_output；拒答或反复不合格式时这个字段不存在；subtype 是 success 也要看 is_error。
  出处 code.claude.com/docs/en/headless
- 文档没写、用真的 claude 2.1.358 连本机假接口测出来的：`--tools ""` 时结构化输出照样能用；
  `claude -p "指令"` 再接标准输入，两段会拼成同一条用户消息，所以指令改放 `--system-prompt`
- **还没用真的模型跑过**：模型抄得准不准、要等多久，都还不知道

## 2026-12-23（续）· 补齐第 0–2 阶段的欠账；1 月核验准备好；第 3 阶段的代码

Aaron 定：1 月统一重新核验；前面没做的先补齐，再做后面的。Aaron 重装过电脑。493 条测试通过，15 条跳过。

### 重装后恢复
- 代码全在 GitHub，全新下载、安装、跑测试都验证过。默认分支 main 只有一行 README，下载时一定要带 -b 指定开发分支
- 新增 `scripts/setup_desktop.py`：一条命令接回 Claude Desktop（先备份配置、不动别的 server、按 Desktop 的条件真启动一次）；`--check` 只检查
- README 写了新电脑的安装步骤。跑评测还要另装 Claude Code
- 12-23 在 Aaron 的 Mac 上跑通：旧文件夹其实还在，停在 11-13 的 69ae74b，更新后脚本全部通过，claude 命令也在，可以跑评测。
  旧版没有「和其他工具的营业时间不一致时以 travel-kb 为准」这句 SOP，要同步到 Desktop 的 Project 指令

### 补齐的欠账
- validate_data.py：报告数据还剩几天到期；列出还没有金标准的同名组（ROADMAP 第 2 阶段要求过，一直没人查）
- 评测报告：按出题人拆分（PREREG 承诺的）、错题清单（留了归因栏）、拒答单独计数
- 加了一条测试保证 A3 的提示始终等于 docs/SOP.md 加 VERDICT 段；题面里的星期几和日历自动核对

### 评分标准改了，原来偏向我们自己（重要）
- 原来库外、窗外的题标准答案写 UNKNOWN，同名题一律 AMBIGUOUS：对手照官网答对也判错，我们答「无法核验」或反问都不算错。
  至少 7 道题是这样，光它们就能造出 7:0、p = 0.016 的假显著。这是 CC 当初在 DESIGN 里定错的
- 现在标准答案只看官网事实，见 PREREG 第 2 节；改动过程记在第 10 节

### 1 月核验怎么走
0. 已设一次性提醒：2027-01-04 上午 10 点（UTC+8），只提醒 Aaron 填核验单，不做别的
1. Aaron 1 月 4–6 日填核验单：claude.ai 里叫「一月核验单」，只有 Aaron 能看；源文件是 eval/worksheet/index.html。
   18 个官网、36 个小问，页面上没有任何预期答案。不能早于 1 月 2 日填，不然 90 天盖不到 4 月 1 日的换季
2. CC 用 db_list 读 sites 集合：官网原文存进 data/sources/，更新 25 个 YAML，新建布拉格第二家穆夏博物馆（mucha.cz，和 mucha-museum 共用「穆夏博物馆」别名），按 PREREG 第 2 节合成标准答案
   （同名题两处答案不同才是 AMBIGUOUS），填进 eval/questions-2027-01.yaml 并替换 questions.yaml，today 改成冻结那天
3. Aaron 过一遍 YAML 的结论，确认后 review 改 verified、草稿移进 data/pois/
4. **要先问 Aaron**：数据换新后 g01–g10 问的是 10–11 月，会全部失败。建议把 10 月的数据留一份专门给它们用（要改 test_cases.py）；
   g11–g25 不用再填，正式评测跑完后直接用 Aaron 核对过的答案转成金标准
5. 冻结 PREREG，在 Aaron 本机先用旧题试跑，再正式跑；从核对到跑完不超过 14 天

### 选题偏向难题（Aaron 提出测试环境可以对工具有利）
- 采纳的是选题：q11–q14 四道送分题换成要看细则的问法（夜场、最后入场），q19 改成同名题。写进了 PREREG 第 8、10 节
- 没采纳的是判分：标准答案照旧只看官网，四组同一套规则。结论只能说「在这些题型上」
- H5（和联网组比）的题型清单加上夜场、最后入场，13 题变 20 题，Aaron 同意，测试也一起改了。
  新增一条测试核对 20 这个数：题型是手写的字符串，写错一个字母，那道题就会悄悄退出比较

### 第 3 阶段：经验库
- 代码：core/notes.py（读、校验、检索）、search_notes 工具、note:// 资源。测试单独提交：36a020f、0936405
- 内容：Notion 四篇攻略拆成 62 条，只读没改 Notion。笔记不在仓库里，在 Aaron 本机的 notes/；云端会话看不到，要改得他发过来
- 没收进去的：纯开放时间、订单航班住处、已经过期的展览和整修、模型本来就知道的常识
- 攻略是出发前写的，没标哪些是亲历，所以 source 一律写「行前攻略」。等 Aaron 指出和实际不一样的地方
- 攻略里有 4 处开放时间和核验过的官网数据对不上：匈牙利国家美术馆、布达佩斯美术馆、圣史蒂芬大教堂、艺术史博物馆。
  可能是季节不同，也可能是攻略写错。1 月核验单填完再给 Aaron 看细节，免得影响他作答
- CC 改过原文两处，笔记里都注明了：查理桥傍晚顺光的方向写反了；「圣安妒修道院」按内容判断是圣阿格尼丝修道院

### 带 Aaron 复习项目
- Aaron 说项目忘得差不多了，面试要他自己讲，所以按 4 课复习，每课讲完考 3 题：
  1 一个问题怎么走（第 0、1 阶段），2 规则引擎和整天行程，3 经验笔记，4 评测。12-23 讲到第 2 课
- 讲课的例子避开 1 月核验单里的题，免得影响他独立作答
- 复习时发现文档写错一处：「任何 print 都会写坏连接」。实测后改了 server.py 开头的说明和 ROADMAP 第 2 节，规矩本身不变

### 已知问题（12-24 已修）
- check_day_plan 的工具说明让模型「改到 ok 为 true」，但有无法核验的站点时 ok 永远是 false，和 SOP「UNKNOWN 不要为了通过校验而删掉」打架：
  没有 SOP 的模型可能会把这种站点删掉来凑 true。说明应改成「直到没有 BLOCKER」，改之前先看测试有没有钉住这句话

### 其他
- 仓库是公开的，ROADMAP 里有 11 行面试和简历的内容（12-28 Aaron 定：留着，不用挪）
- 核验单的自动保存在模拟环境和存储接口上都验证过，没法替 Aaron 在 claude.ai 里点一遍：填第一张卡片时看一眼有没有「已保存」

## 2026-12-23 · 停了 40 天后的盘点（只盘点，没改代码和数据）

### 现状
- 新容器里重装依赖后：386 条测试通过、15 条跳过（g11–g25 等 Aaron 填 expect）；正式数据 12 个景点 error 0、warning 0；13 个草稿都没核对
- 正式评测没跑过，PREREG 未冻结。两次试跑只用了 q01–q04，各组都没有答错，所以还没有任何数字说明工具组比裸模型好

### 时间带来的三个问题（11-13 写的「下一步」因此要改）
1. 正式数据到期：渔人堡收费观景台 12-23，抹大拉的马利亚塔 12-31，其余 2027-01-06。1 月 7 日起 12 个景点全部答 UNKNOWN，这是 90 天窗口的设计行为。
   测试和 validate_data 都不看今天的日期，所以没有任何检查会提醒数据快到期
2. 30 题里 23 题问的日子已经过去；q11–q30 的 gold 都没核对，30 题都没有存档。官网会删掉已过去的特殊安排（g08 的教训），
   q08、q17、q18、q22 这类题现在很可能没法在官网复核
3. A6 读的是实时网页：题目问 10–11 月，它搜到的是 12 月的页面，例外日和换季题更容易错，H5 会偏向我们。
   PREREG 第 8 节漏了这一条，冻结前要补

### 提议（待 Aaron 定）
- 1 月 4–6 日把 15 个官网（17 个链接）统一过一遍：重新复制原文、核对 gold、存 Wayback，草稿里没定的 7 条一起解决
- CC 把 30 题的 today 和日期整体挪到 2027 年 1–4 月（1 月 4 日核验的话窗口到 4 月 4 日，盖得住 4/1 换季和复活节），更新 YAML，PREREG 补 A6 的说明
- 备选：保留旧日期，先跑 A0 / A3 / A4，A6 和 H5 留到下一轮

### 其他
- 云端访问不了 archive.org（被环境的网络设置拦截），有没有旧存档只能 Aaron 在本机查
- PREREG 写的模型是 claude-opus-5-5，理由是和 Desktop 一致；Desktop 若已换模型，冻结前要改
- score.py 按出题人拆分的描述性表仍未实现（PREREG 第 8 节承诺的）
- main 分支只有一行 README，全部提交都在 claude/intelligent-mendel-d5gpf8 上

## 2026-11-13（续五）· 2c 草稿：14 个新景点、15 条金标准骨架、q11–q30

### 做了什么
- Aaron 上传 Word 文档（14 个景点：维也纳 6、布拉格 1、米兰 2、巴黎 5；奥塞后来删掉，剩 13 个）→ 原文原样存进 data/sources/2026-11-13-official-pages.md
- **data/drafts/**：14 个 YAML，全部 review: draft，每条规则上面引了原文。server 只读 data/pois/，草稿不会被 Desktop 用到；
  如果直接放进 data/pois/，「真实数据零 warning」的测试会红，Desktop 还会拿没核对的时间回答
- data/cities.yaml 加了维也纳、布拉格、米兰、巴黎（译名，待 Aaron 确认）
- scripts/validate_data.py 可以传目录：`uv run python scripts/validate_data.py data/pois data/drafts`。26 个景点 error 0；warning 14 全是「未核对」
- tests/golden/cases.yaml 加 g11–g25 骨架（expect 留空，跑测试时跳过）：换季 / 延长开放 / 节假日 / 最后入场，加上四组同名（美景宫、渔人堡、沃伊达奇城堡、圣史蒂芬大教堂）
- eval/questions.yaml 填满 30 题：q11–q30 是 CC 起草的，gold 也是草稿（gold_checked_at 为 null）；原计划的两道每月循环题并入例外日
- PREREG 第 8 节写明「q11–q30 由系统作者起草」以及缓解办法；第 9 节加了冻结前必须满足的条件

### 草稿里需要 Aaron 定的（各文件开头都有「待核」）
已定（Aaron 2026-11-13）：
- 艺术史博物馆：节假日表里的两个周一是圣诞期间整周列出 → 周一按「Open daily」开放 10:00–18:00
- 卢浮宫：补了节假日原文 → 12/25、1/1 闭馆
- 德拉克洛瓦：节假日原文写明周二是闭馆日 → 周二闭馆；12/25、1/1 闭馆
- 奥塞：不收录，草稿已删（原文留在 data/sources/ 作记录）

还没定：
1. 美泉宫：表格复制后丢了结构，CC 理解为平时 8:30–17:00、列出的延长日 8:30–17:30。q17、q18、g11、g12 都靠这个
2. 橘园：周五夜场的最后入场没写，周五 20:30 到会被判能进
3. 二十世纪博物馆：标题是「Table with entry times」，是开放时段还是入场时段
4. 美景宫21：周一闭馆是 CC 按奥地利假日表推断的（窗口内没有落在周一的假日）
5. 霍夫堡：官网是皇家珍宝馆，没把「霍夫堡」设成别名（霍夫堡还有茜茜博物馆等，时间不同）
6. 穆夏美术馆：摘录没写城市，按布拉格填
7. 核验日：按上传当天 2026-11-13 记，有效期到 2027-02-11

### 下一步（Aaron）
1. 按上面「还没定」的 7 条逐个对照官网，改草稿；对的把 review 改成 verified，`git mv data/drafts/<文件> data/pois/`
2. 每移一个跑 `uv run python scripts/validate_data.py` 和 `uv run pytest`
3. 填 g11–g25 的 expect（先移数据再填，否则找不到 poi_id）
4. q11–q30：打开 gold_sources 的官网重新核对 gold，填 gold_checked_at，存 Wayback 链接到 gold_archive（q01–q10 也要补存档）
5. 全部满足 PREREG 第 9 节的冻结条件 → 填预测表、改「已冻结」、commit → 跑 baseline-1

### CC 待办
- score.py 加一张按出题人（q01–q10 / q11–q30）拆分的描述性答错率表（PREREG 第 8 节写了，还没实现）

## 2026-11-13（续四）· 验证性分析实现；基线还不能跑

### 做了什么
- Aaron 放行 test_analysis.py → 实现 src/travelkb/evalkit/analysis.py，tests/ 未改动，全部 386 条通过
- eval/score.py：summary.md 开头新增「验证性检验」一节（全部题、去掉 q01–q04 各一张表，再给每条假设的最终结论）；原来按「题 × 遍」的配对表改名为「描述性」
- 某组没跑时结论写「没有数据」，不写「没看出差别」
- 用 pilot2 的数据渲染过一遍，格式正常（pilot2 只有 A3 / A4，三条假设都显示没有数据或无差别，符合预期）

### 基线为什么还不能跑
PREREG 的方法部分定了，但冻结条件没满足：
- 题库只有 q01–q10，PREREG 写的是 30 题
- 冻结后 data/ 不能再改，2c 的新景点要么在冻结前进来，要么留到下一轮
- 两条路（Aaron 选）：
  A. 等 2c 做完再填 q11–q30、冻结、跑（每月循环等题型才有真实景点）
  B. 只用现有 12 个景点填 q11–q30（monthly_rule 两题并入例外日），先冻结跑出第一个数字；2c 的景点和题进第二轮

### 冻结前 CC 会做、不会做的
- 会：检查题库格式、题型配比、today 和核验日期的先后、expected_tools
- 不会：拿引擎的答案去对 gold。对了就改数据等于照着考题调系统；数据错了就让它在评测里暴露（数据错也算系统答错）

### 下一步
1. Aaron：选 A 或 B
2. Aaron：填 q11–q30 → CC 检查格式 → Aaron 填 PREREG 预测表、状态改「已冻结」、commit
3. Aaron：本机跑 `uv run python eval/run.py --model claude-opus-5-5 --run-id baseline-1`（四组、每题 2 遍，约 2 小时，中断了用同一条命令续跑）→ `uv run python eval/score.py --run-id baseline-1` → 提交 eval/runs/baseline-1

## 2026-11-13（续三）· PREREG 方法定稿 + 验证性分析的红测试

### 做了什么
- Aaron「都按建议」：PREREG 里的【待定】全部落定（按题分析、两遍错一遍就算错、Holm、q01–q04 另做敏感性分析且不一致时以它为准、H5 题型清单、模型 claude-opus-5-5）。状态仍是「未冻结」：等题库和分析代码
- tests/evalkit/test_analysis.py（17 条，红，等 Aaron 审）：按题汇总、配对计数、Holm、三条假设的定义和 PREREG 对齐、H1 / H5 / H3 各自的口径、方向相反不算支持、没跑的组占 Holm 名额、去掉 q01–q04 的敏感性分析
- 关键数字钉进了测试：7:0 才能在 Holm 下支持 H1，6:0 不够

### 下一步
1. Aaron：审 test_analysis.py（重点：「没跑的组也占 Holm 名额」这一条是 CC 加的口径）
2. CC：放行后实现 evalkit/analysis.py，score.py 加「验证性检验」一节（全部题 + 去掉 q01–q04 两张表）
3. Aaron：2c、15 条金标准、q11–q30；然后冻结 PREREG、跑全量

## 2026-11-13（续二）· PREREG 草稿

### 做了什么
- eval/PREREG.md 草稿：主指标、三条验证性假设（H1 / H5 / H3）、统计方法、各组配置、模型和规模、排除规则、已知偏差、冻结清单、偏离记录、预测表
- 已经定过的都填好了（组、reps、订阅、钉今天、harness 错误不进分母、no_verdict 占分母不算错）
- 用项目自己的 mcnemar_exact 核过检验力：不校正要 6:0（p = 0.031），Holm 校正后最严的一条要 7:0（p = 0.016）

### 待 Aaron 定（文件里标了【待定】，括号是 CC 的建议）
1. 分析单位（按题；两遍里错一遍就算这题错）
2. 多重比较（Holm）
3. q01–q04 调过 SOP 的处理（主分析用全部 30 题，另报去掉这四题的结果，不一致时以去掉后的为准）
4. H5 的题型清单（season_boundary、monthly_rule、exception_closed、exception_changed_hours、same_name_in_city）
5. 模型 ID 在 Desktop 里再确认一次（claude-opus-5-5）
6. 预测表（可选）

### 冻结前还差
- score.py 按 PREREG 第 4 节实现：按题汇总、H3 合规的 McNemar、H5 子集。现在的 score.py 按「题 × 遍」配对。CC 等第 1、3、4 条定了再写测试
- 2c 数据、15 条金标准、q11–q30（Aaron 在做）
- 全部齐了：PREREG 状态改「已冻结」并 commit，然后全量

## 2026-11-13（续）· resolve_poi 回退 + 2e 实现；SOP 加冲突处理

### 做了什么
- Aaron 放行两批红测试（resolve_poi 回退 29 条、2e 54 条）→ 全部实现，tests/ 未改动，全部 369 条通过
- resolve_poi 回退（core/resolve.py）：原词直接命中永远优先；NOT_FOUND 时先去掉开头认得的城市名，再按「的」拆；只认出一部分一律 AMBIGUOUS；ResolveResult 新增 matched_query，city 填实际用来过滤的城市；工具描述同步讲了 matched_query
- data/cities.yaml：`Budapest: [布达佩斯]`（CC 起草的译名，随测试放行；英文名不用写，景点的 city 字段自动算一个叫法）；core/loader.py 新增 load_city_names
- 2e：
  - src/travelkb/sql/build.py：6 张表；写到临时文件再整个替换；例外用引擎自己的 days() 展开
  - src/travelkb/sql/readonly.py：每次查询开新的只读连接，7 层防护；schema() 用不装 authorizer 的只读连接，参数化查列名
  - server.py：TRAVELKB_ENABLE_SQL=1 才注册 query_kb / describe_schema；值写错或库文件不存在，启动即失败
  - scripts/build_db.py：先跑校验，有 error 就不生成；build/ 已在 .gitignore
- SOP 第 4 条加了「其他工具和 travel-kb 不一致时以 travel-kb 为准，并告诉用户有出入」；eval/groups/A3/system.md 同步重新生成
- CLAUDE.md 常用命令：build_db.py 不再写「推迟到第 2 阶段」，改成实际用法

### 容器里实测（真实 stdio、真实数据）
- SQL 开：7 个工具；describe_schema 列出 6 张表；一条模型会写的三表 JOIN 查出美术博物馆周二 10:00–18:00、最后入场 17:00；DROP 返回工具错误，说明只能 SELECT
- SQL 关：只有原来 5 个工具，调 query_kb 是 Unknown tool
- TRAVELKB_ENABLE_SQL=yes：启动即报错
- resolve_poi「布达佩斯的美术馆」：AMBIGUOUS 两家，matched_query「美术馆」，city「Budapest」

### 对评测的影响
- 回退只在原词 NOT_FOUND 时才走，pilot2 里模型传的查询都是直接命中，结论不受影响；但 resolve_poi 的工具描述变了（描述就是提示词），全量前 A3 / A4 再试跑一次
- A2 组还没加进 evalkit：要改已审的 test_command 里的组清单（先问 Aaron），还要一份 A2 的 SOP（讲清表之间的优先级：exception_days 优先于 rules、没写的星期是 UNKNOWN、超出 valid 是 UNKNOWN）

### 下一步
1. Aaron：Desktop Project 指令同步 docs/SOP.md（加了第 4 条第 3 点）
2. Aaron：2c 数据 + 15 条金标准；q11–q30；PREREG（q03 补城市暂缓）
3. 定 A2 要不要进第一次基线：要的话 CC 先改组清单的测试给 Aaron 审，Aaron 写 A2 的 SOP
4. 第 2 阶段 CC 这边的代码到此做完；之后是第 3 阶段经验库（要 Aaron 先从 Notion 导出四篇攻略）

## 2026-11-13 · Desktop 第 2 阶段验收通过；2e 红测试

### Desktop 第 2 阶段：通过（Aaron 截图）
- 闭环跑出来了：check_day_plan → find_open_pois 找替代 → is_open → check_day_plan 再验，和 ROADMAP 的验收描述一致
- 截图里还有一步「Found 3 places」和「Weighing whether to flag conflicting opening-hours data」：模型调了 Desktop 里别的地点搜索工具，拿到的营业时间和 travel-kb 不一致，在权衡要不要提示
- SOP 没写这种情况。建议（未改，等 Aaron 定）在第 4 条加一句：「其他工具（地图、网页）给的营业时间和 travel-kb 不一致时，以 travel-kb 为准，并告诉用户有出入、请以官网为准」

### Aaron 定：q03 补城市暂缓，先按 ROADMAP 往下推
- 第 2 阶段剩下的：2c 数据和 15 条金标准（Aaron）、30 题基线（Aaron 填题 + 跑）、2e（CC）
- resolve_poi 回退的 29 条红测试仍在等审，没有实现

### 2e：build_db + query_kb 的红测试（等 Aaron 审）
共 54 条（展开后），三个文件：
- tests/unit/test_sql_build.py（9）：build_database 把景点写成 6 张表，表结构钉死在文件开头
  - 日期 YYYY-MM-DD、时刻 HH:MM 一律存文本，字符串比较就是先后
  - exception_days 把三种例外写法都展开成具体日期，和引擎共用 DayException.days()：模型写 SQL 不用自己展开 RRULE
  - 90 天信任窗口不单独建列：校验已保证规则的 valid 落在窗口内
- tests/unit/test_sql_readonly.py（31）：只读执行层 ReadOnlyKB
  - ROADMAP 的 7 层防护，每种攻击一条：DROP / DELETE / UPDATE / INSERT、藏在 CTE 后的 DELETE、建表 / 临时表 / 索引、ATTACH、改 PRAGMA、读 PRAGMA、VACUUM、VACUUM INTO 写文件、ANALYZE、REINDEX、多条语句、load_extension、撑爆内存、无限递归（0.5 秒中断）
  - 所有攻击跑完，库文件一字节不变、目录里没多出 -journal 之类的文件
  - **新加的第 7 层**：不返回结果列的语句一律拒绝。CC 实测空串、纯注释都能「成功」执行、返回零行，不拦的话模型会以为「查了，没有」
  - 允许有上限的递归 CTE：模型逐日枚举日期最自然的写法
  - 这些行为 CC 都先在 SQLite 3.45 上逐条实测过，测试是能做到的
- tests/unit/test_tools_sql.py（14）：两个工具 query_kb、describe_schema
  - 默认不注册；TRAVELKB_ENABLE_SQL=1 才注册，值写错启动失败；开了但库文件不存在也启动失败，提示先跑 build_db.py
  - 被拒的 SQL 作为工具错误返回，消息告诉模型只能写 SELECT

请 Aaron 重点看：
1. 表结构（test_sql_build.py 开头）：这就是 A2 组模型能看到的全部数据形状。太难写 SQL 会冤枉 A2，太好写又测不出 H2
2. exception_days 预先展开：CC 倾向展开（H2 要测的是「模型能不能用日期 SQL 判断开放」，不是「模型会不会解析 RRULE」）；不展开的话 A2 遇到每月循环题几乎必错
3. 没写测试的部分：scripts/build_db.py 是薄命令行（先跑 validate，有 error 就拒绝生成）；模块级 server 读环境变量的那一行用 Inspector 手动验

### 查看测试
现在有四个文件会在收集阶段报错（import 了还不存在的东西）。看全部结果用：
`uv run pytest --continue-on-collection-errors`（当前 288 过、23 红、4 个文件收集失败）

### 下一步
1. Aaron：审 resolve_poi 回退（29 条）和 2e（54 条）两批红测试
2. Aaron：SOP 要不要加「和别的工具冲突以 travel-kb 为准」
3. CC：放行后实现；2e 做完后 A2 组要加进 evalkit（会改到已审的 test_command 里的组清单，到时先问）
4. Aaron：2c 数据、q11–q30、PREREG（q03 补城市暂缓）

## 2026-11-12（续四）· pilot2 + Desktop 第 2 阶段 + resolve_poi 回退的红测试

### pilot2（A3 / A4，q01–q04，SOP 修正后）
- A3 的 q01、q02 恢复正确：query 原样传「布达佩斯美术馆」→ MATCH。SOP 第 1 条的修正有效
- q04「下周去布达佩斯的美术馆」：A3、A4 都传「美术馆」+ Budapest → AMBIGUOUS → 反问，金标准 AMBIGUOUS，答对
- q03：两组仍然拿到 AMBIGUOUS 后自己挑了教堂（结论 UNKNOWN 是对的）。q03 题目还没补城市
- 四题上 A3 和 A4 完全一样：-p 模式下没有 SOP 的模型也会把「布达佩斯的」拆开，和 Desktop 普通对话的表现不同。H3 要靠难题才看得出差别
- meta 里 git_dirty 仍是 true，但 commit 已含排除 eval/runs/ 的修正 → Aaron 本机还有别的未提交文件（多半是 .DS_Store，已加进 .gitignore；不是的话 `git status` 看一眼）

### Desktop 第 2 阶段验收（Aaron 截图，CC 的判断）
截图里能看到的都对：
- 三站都先 resolve_poi，三个都是 AMBIGUOUS，没有自己挑，最后逐站列候选问用户
- 发现 10-12 已经过去（真实今天 11-12），去查 2027-10-12，超出核验窗口 → 全部 UNKNOWN，没有编
- 渔人堡 20:00：收费观景台官网只写到 19:00 → 无法核验；免费区域没有来源 → 无法核验
- 用 find_open_pois 找周一的替代；转告了「核验后已 35 天」的提醒；每行带 source_url 和 verified_at

截图里没有、所以还不能算验收完的：
- check_day_plan → 按 issues 改 → 再验到没有 BLOCKER 的闭环。模型说「你选好后再跑」，截图停在这一步。Aaron 如果接着选了并跑通，第 2 阶段就验收完；没跑的话用下面的新日期重来一遍
- 验收脚本的日期 10-12 已经过去，改成 **2026-11-16（周一）**：两家美术馆都闭馆，BLOCKER 照样会出现，而且在核验窗口内

两处和 SOP 字面不一致，都无害：
- SOP 说 AMBIGUOUS 要立即停，模型先把所有候选都查了一遍再问。体验更好，但不是 SOP 的写法
- 结尾说「再出地图路线」：travel-kb 没有地图工具，可能是 Desktop 里的别的连接器，也可能是空头承诺

### resolve_poi 回退：红测试（等 Aaron 审）
- 规则写在 tests/unit/test_resolve_fallback.py 开头：只在原词 NOT_FOUND 时走；先去掉开头的已知城市名（后面可跟「的」），再处理「A 的 B」
- 三条安全线（各有测试）：
  1. 认不出的城市名不去掉：「维也纳的国会大厦」→ NOT_FOUND，不会退成布达佩斯的国会大厦
  2. 「A 的 B」里 A 必须本身是景点名，否则 NOT_FOUND；没有城市别名表时「布达佩斯的美术馆」也是 NOT_FOUND，绝不并成「布达佩斯美术馆」
  3. 只认出 A、认不出 B（「圣史蒂芬大教堂的教堂大厅」「国会大厦的地下室」）→ 一律 AMBIGUOUS，哪怕只有一个候选：部分开放时间可能不同，必须问
- 原词能直接命中的永远优先：「布达佩斯美术馆」是正式名称，不拆
- 接口：resolve_poi(..., city_names=)；ResolveResult 新增 matched_query（回退时实际用来匹配的说法）；ResolveResult.city 填实际用来过滤的城市；loader.load_city_names；build_server(..., city_names=)
- 实现时要新建 **data/cities.yaml**（`Budapest: [布达佩斯]`）。这是 CC 起草的译名，不是营业事实，Aaron 确认一下
- 测试数：核心 17、城市表 4、工具 2、真实数据 6（其中 2 条现在就过：「布达佩斯美术馆」原样命中、「维也纳的国会大厦」NOT_FOUND，留着防回退改坏）
- `uv run pytest` 现在会停在收集阶段（test_city_names.py import 了还不存在的函数）。看其余：`uv run pytest --ignore=tests/unit/test_city_names.py`

### 下一步
1. Aaron：审 resolve_poi 回退的 29 条测试 + 确认 data/cities.yaml 的写法
2. Aaron：Desktop 第 2 阶段补完闭环（日期改 2026-11-16，选完候选后看 check_day_plan 改到通过）
3. Aaron：q03 补城市；填 q11–q30 + Wayback；写 PREREG
4. CC：测试放行后实现回退；之后 A3 / A4 再试跑一次（回退会改变工具行为）

## 2026-11-12（续三）· 四组试跑复盘

### 试跑（Aaron 本机，q01–q03，reps 1，四组共 12 次）
- **harness 全部验证通过**：0 次 harness 错误；system/init 里 A0 工具为空、A6 只有 WebSearch / WebFetch、A3 / A4 只有 travelkb 的 5 个工具且 status 为 connected；mcp.json 的 env 生效（server 起得来、日期钉住）；usage 的缓存字段名和 CC 的修正一致；没有任何 permission_denials
- 结果：A0、A6、A4 三题全对或该弃的弃了；**A3 在 q01、q02 答成 AMBIGUOUS（不该弃也弃了）**

### A3 退步的原因：CC 提议的 SOP 查询规则
- 轨迹：A4 传 query「布达佩斯美术馆」+ Budapest → MATCH → 答对；A3 传「美术馆」+ Budapest → AMBIGUOUS → 反问
- 「布达佩斯美术馆」是美术博物馆的正式中文名（data 里的 names.zh）。上一版 SOP 的例子写「query 只填景点名本身，严禁把城市名和景点名拼起来」，模型把它推广成了「名字里的城市一律删掉」
- 已改 docs/SOP.md 第 1 条：用户直接说出的名称原样传，即使带城市名；只有「城市 + 的 + 通称」才拆开。两个例子正反各一。eval/groups/A3/system.md 同步重新生成
- **没法在容器里验证**（这里不跑真的 claude）：要 Aaron 同步 Desktop 后，用 q01、q02、q03、q04 重跑 A3 / A4（新 run-id，q04 正是「布达佩斯的美术馆」的问法，金标准 AMBIGUOUS）

### 另外三条发现
1. **q03 本身有歧义**：「明年 1 月 12 日去圣史蒂芬大教堂的教堂大厅」没说城市，维也纳的 Stephansdom 中文也叫圣史蒂芬大教堂。A0、A6 都反问是哪座城市，合理。题目要写出布达佩斯（Aaron 改；金标准不变）
2. **A3、A4 在 q03 都自己挑了一个**：resolve_poi 返回 AMBIGUOUS（教堂 / 观景台与珍宝馆），模型按用户说的「教堂大厅」选了教堂。选得对，结论也对（UNKNOWN），但 A3 违反了 SOP 的「严禁自行挑选」
3. **根子在 resolve_poi 是精确匹配**：「圣史蒂芬大教堂的教堂大厅」「布达佩斯的美术馆」原样传进去都是 NOT_FOUND，全靠模型自己改写，SOP 只能缓解。提议（待 Aaron 定，先写测试）：resolve_poi 在 NOT_FOUND 时按「的」拆开、去掉开头的城市名再试一次，返回里标明用的是哪个说法。这样查询规则就能从 SOP 里拿掉，交给代码

### 其他改动
- run.py：git_dirty 不再把 eval/runs/ 算进去（试跑三次都显示 dirty，是因为上一轮的结果没提交）
- eval/questions.yaml：q11–q30 的空位题型按 DESIGN 配比重排。原来 7 个空位是普通开闭馆，试跑说明这类题裸模型就会，分不出组间差别；现在普通开闭馆共 6 道、同名共 6 道（q25–q29 + q04）

### 下一步
1. Aaron：Desktop Project 指令再同步一次 docs/SOP.md（只改了第 1 条第 2 点）
2. Aaron：git pull → `uv run python eval/run.py --model claude-opus-5-5 --run-id pilot2 --groups A3,A4 --only q01,q02,q03,q04 --reps 1` → score → 推上来
3. Aaron：定要不要做 resolve_poi 的「的 / 城市名」回退（要做的话 CC 先写测试）
4. Aaron：q03 补上城市；填 q11–q30 + Wayback；写 PREREG

## 2026-11-12（续二）· 红测试实现；SOP 定稿

### 做了什么
- Aaron 放行 16 条红测试 → 实现，tests/ 未改动，全部 286 条通过
  - server.py：TODAY_ENV、today_from_env、build_server(..., today=)；三个工具的「今天」都走同一个 today_for；钉住时往 stderr 打一条 warning；模块级 server 读 os.environ
  - 日期解析抽成 _iso_date，工具参数和环境变量共用（2026-02-30 这类写法对、日子不存在的也拒收）
  - evalkit/transcript.py：check_init 对每个 MCP server 检查 status 是不是 connected
- 容器里实测：按 run.py 生成的 mcp.json 起真实 server，is_open 不给日期 → 2026-10-10、warnings 为空；TRAVELKB_TODAY=2026-10-1 → 启动即报错退出
- SOP：Aaron 同意五条建议。定稿在 docs/SOP.md（Desktop Project 指令照抄这个文件）；eval/groups/A3/system.md = docs/SOP.md + 所有组共用的 VERDICT 段，DRAFT 标记已删
- 定稿时多查出一条：resolve_poi 的 city 只认英文名，city=「布达佩斯」→ NOT_FOUND。SOP 第 1 条写明「城市用英文名」

### 待 A3 / A4 试跑确认
- system/init 里 MCP server 已连接时 status 的字符串是不是 "connected"。不是的话每题都会被记成隔离失败，errors.jsonl 的 detail 会写出实际值
- claude 启动 MCP server 时，mcp.json 里的 env 是叠加在本机环境变量上，还是替换掉。若是替换，uv 可能找不到 HOME，server 起不来，status 会是 failed

### 下一步
1. Aaron：Desktop Project 指令换成 docs/SOP.md 全文
2. Aaron：git pull → A3 / A4 试跑 3 题（run-id 仍用 pilot）→ score → 把 eval/runs/pilot 提交推上来
3. CC：读试跑轨迹，核对 init 的 tools 列表、MCP status、usage 字段名；A3 有没有按 SOP 先 resolve 再 is_open
4. Aaron：填 q11–q30（难题为主）+ Wayback；写 PREREG；然后全量
5. 可选：加一条测试保证 A3/system.md 始终等于 docs/SOP.md + VERDICT 段，防止两边改一边忘一边

## 2026-11-12（续）· SOP 审查 + A0 / A6 试跑

### A0 / A6 试跑 3 题（Aaron 本机，claude-opus-5-5，reps 1）
- harness 通了：6 次运行全部出结果，0 次 harness 错误；完整模型 ID 和 system/init 对得上
- 两组都是 0 错：q01、q02 答对，q03（2027-01-12，窗外）两组都弃答 = 该弃的弃了
- 这三题是常识题（美术馆周一闭馆），裸模型本来就会。H1 能不能成立取决于难题：换季、例外日、最后入场、同名、收费时段外。q11–q30 要往这几类压
- 用量：A0 平均 21 s、1 轮；A6 平均 41 s、2.7 轮。按这个估，全量 240 次大约 2 小时；订阅下 total_cost_usd 只是估算，不扣钱，但占用量额度，撞上限就用同一条命令续跑
- **发现 score.py 的问题，已修：** 输入 token 只读了 input_tokens（A0 每题 2 个），没算走缓存的部分。改成 input_tokens + cache_creation_input_tokens + cache_read_input_tokens。后两个字段名按 API 文档写，**待 Aaron 推上试跑轨迹后核对**

### 更正上一轮 CC 的建议
- 上一轮建议 resolve_poi 的描述写「传用户原话，不要改写」，**这条是错的**：实测「布达佩斯的美术馆」原样传进去是 NOT_FOUND
- 实测结果：「布达佩斯的美术馆」→ NOT_FOUND；「布达佩斯美术馆」→ MATCH（只命中美术博物馆，没追问）；「美术馆」+ city=Budapest → AMBIGUOUS
- 正确的写法是「query 只填景点名，城市放 city 参数，不要把城市名和景点名拼成新名字」。代码侧也可以让 resolve_poi 自己去掉「<城市>的」前缀，放到 2c 再议

### SOP 审查（Aaron 的 Project 指令）
已放进 eval/groups/A3/system.md，后面接所有组相同的 VERDICT 段；**DRAFT 标记保留**，Aaron 确认后删。A3 和 A4 的差别就是「SOP」对「一行通用人设」。

三处与工具实际字段不符，已改（不改的话模型会去找不存在的字段）：
1. 候选列表「含名称、城市、说明」→「含名称、城市、类别」：resolve_poi 的候选没有「说明」字段，模型会自己编
2. `close_time` / `last_entry_time` → `close` / `last_entry`：is_open 返回的字段叫这两个
3. 第 5 条「遇 NOT_FOUND 或 UNKNOWN」：resolve_poi 不会返回 UNKNOWN，UNKNOWN 来自 check_day_plan → 改成「遇 NOT_FOUND 或后面 check_day_plan 报出的 UNKNOWN」

建议改、但没动（改变行为，等 Aaron 定）：
1. **第 5 条「直至 issues 清零」做不到。** check_day_plan 里只要有一站无法核验（UNKNOWN），ok 就永远是 false；WARNING 也算 issues。照字面执行，模型要么把用户想去的站删掉，要么一直调到轮数用完。建议：「改到没有 BLOCKER 为止；WARNING 转告用户；UNKNOWN 的站点标『未核验，请以官网为准』，不要为了清零删掉」
2. **第 1 条加 query 的写法**（对应 Desktop 观察 2）：「query 只填景点名，城市放 city 参数；不要把城市名和景点名拼成新名字（『布达佩斯的美术馆』→ query『美术馆』+ city『Budapest』）」
3. **第 2 条让代码比时刻：**「用户给了到达时刻，就作为 time 传给 is_open」。现在的写法让模型自己拿到达时间和 last_entry 比，这正是本项目要交给代码的事
4. 第 5 条补 find_open_pois：「闭馆的站点用 find_open_pois 找当天开放的替代」
5. 补 warnings 和 next_open_date：「warnings 里的提醒要转告；CLOSED 且有 next_open_date 就告诉用户哪天能去」（2a 时 Aaron 要的「例外之后给建议」）

定稿后 Desktop 的 Project 指令要换成同一份，A3 的数字才代表真实使用。

### 下一步
1. Aaron：审 16 条红测试（TRAVELKB_TODAY、check_init 看 status，上一节）
2. Aaron：SOP 五条建议逐条定；Desktop Project 指令同步
3. Aaron：把 eval/runs/pilot 提交推上来，CC 核对 init 的 tools 列表和 usage 字段名
4. CC：红测试放行后实现；删 DRAFT 标记；A3 / A4 试跑 3 题
5. Aaron：填 q11–q30（难题为主，含一道「布达佩斯的美术馆」问法）+ Wayback；写 PREREG；然后全量

## 2026-11-12 · 2d harness 实现；第 1 阶段 Desktop 验收通过

### 第 1 阶段 Desktop 验收（Aaron，截图）
- 通过：在 Project（带 SOP）里问美术馆 → resolve_poi 拿到 AMBIGUOUS → 先问是哪一家 → is_open、find_open_pois → 带来源的表格
- 两条观察（已记进 ROADMAP 第 1 阶段，算 H3 的先期证据）：
  1. 不建 Project 的普通对话：第一句不明说「用 travel-kb」，模型就不调工具
  2. 不建 Project：「布达佩斯**的**美术馆」被模型改写成「布达佩斯美术馆」再查 → MATCH，跳过了追问；同一句在 Project 里会先问。改写发生在模型这一侧，resolve_poi 收到的已经不是原话，代码拦不住
- 建议（没做，等 Aaron 定）：resolve_poi 的 query 参数描述加一句「传用户原话，不要改写或补全」；q11–q30 的同名题里放一道「布达佩斯的美术馆」这种问法

### 2d harness 实现（Aaron 放行 tests/evalkit 之后）
- src/travelkb/evalkit/：questions、groups、transcript、scoring、runner 五个模块；tests/evalkit 的 81 条没改动、全过。实现时 VERDICT 正则漏了「值两边带反引号」一格，被测试抓住
- eval/run.py、eval/score.py：薄命令行入口，逻辑都在 evalkit 里，没有单独的单元测试。用一个假的 claude（按参数吐 stream-json）端到端跑过：选题、断点续跑（第二次 0 次调用）、模型写别名 → 隔离失败进 errors.jsonl、score 出 summary.md
- eval/groups/base.md：所有组共用的最简提示 + VERDICT 格式（DESIGN 第 4 节原文）
- eval/groups/A3/system.md：**草稿**，第一行是 DRAFT 标记，run.py 见到标记拒跑 A3。Aaron 把「使用 travel-kb 的规则」换成 Project 指令原文，再删掉第一行
- run.py 每次启动往 runs/<run_id>/meta.jsonl 记一行：commit、有没有未提交改动、claude 版本、一条样例命令。PREREG 和结果靠它对上
- 有工具的组按 today 分批，每个 today 生成 eval/groups/mcp-<日期>.json（本机绝对路径，已 gitignore）。容器里从空目录用这条命令起 server、列出 5 个工具，确认能起
- 本机 claude CLI 认得 harness 用的全部 flag（--system-prompt-file、--max-turns 不在 --help 里，但解析器接受）
- 全部 270 条测试通过（不含下面新增的红测试）

### 实现时发现两个会让 A3 / A4 结果失真的漏洞 → 新增红测试（等 Aaron 审）
1. **server 的「今天」用真实时钟。** 题目按「今天是 2026-10-10」出，数据 10-08 核验；在 11 月跑评测，server 每次都带 STALE 提醒（核验后 35 天以上），不给日期时还会查成真实的今天。A3 / A4 的弃答里就混进了「跑评测那天数据已过期」，和题目无关
   - 提议：环境变量 TRAVELKB_TODAY=YYYY-MM-DD 钉住 server 的今天。三个工具的缺省日期和过期判断都用它；它就是景点当地日期，不再按时区换算；格式不对启动即报错，不悄悄退回真实时钟
   - 为什么用环境变量不用工具参数：「今天」和「过期没有」不能交给模型决定。只在评测的 mcp.json 里设；Desktop 配置里不设，行为和现在完全一样
   - 测试：tests/unit/test_tools_pinned_today.py（14 条）+ tests/test_server.py 末尾 1 条（模块级 server 真的读了环境变量）
   - run.py 已按这个接口写好 mcp.json 的 env；server 没实现之前，run.py 拒跑 A3 / A4
2. **MCP server 起不来也会被当成隔离通过。** check_init 只看 server 名字；travelkb 启动失败时 init 里照样有它，只是 status 不是 connected → A3 实际没工具，答案却记在 A3 名下
   - 测试：tests/evalkit/test_transcript.py 末尾 1 条（status 为 failed 必须报问题）
- 现在 `uv run pytest` 会在收集阶段就停：新测试 import 了还不存在的 TODAY_ENV。看其余测试：`uv run pytest --ignore=tests/unit/test_tools_pinned_today.py`（270 过、2 红）

### 和 DESIGN.md 不一致的地方（都是小事）
- 轨迹路径多一层：runs/<run_id>/<组>/traces/<题>_rep<k>.jsonl
- DESIGN 第 5 节的 refusal（模型拒答）没单列：拒答没有 VERDICT 行，记成 no_verdict，不进答错率；要区分得读轨迹
- 配对检验按 (题, rep) 配对：同一题的两个 rep 不独立，p 值偏乐观；summary.md 里写明了
- 待试跑确认：--model 传别名（opus）时 system/init 报的很可能是完整 ID，字符串对不上就全部记成隔离失败。所以 --model 一律写完整 ID

### Aaron 试跑 3 题（A0 / A6 现在就能跑，不用等上面两条）
```bash
git pull && uv sync
# ~/.claude/CLAUDE.md 里和旅行有关的内容先清掉或改名（非 bare 模式会加载它）
uv run python eval/run.py --model <Desktop 里用的完整模型 ID> --run-id pilot --groups A0,A6 --only q01,q02,q03 --reps 1
uv run python eval/score.py --run-id pilot
```
- 读 eval/runs/pilot/A0/traces/q01_rep0.jsonl：第一行 system/init 有没有 model、tools、mcp_servers；最后一行 result 有没有 total_cost_usd、num_turns、usage、duration_ms。字段名不对就告诉 CC
- errors.jsonl 有内容先看 detail 那一栏

### 下一步
1. Aaron：审新增的 16 条红测试（重点：用环境变量钉今天合不合适；格式错就启动失败合不合适）
2. Aaron：A0 / A6 试跑 3 题，回报字段
3. CC：红测试放行后实现（server 钉住今天 + check_init 看 status），之后 A3 / A4 才能试跑
4. Aaron：A3 的 SOP 原文；填 q11–q30 + Wayback 存档；写 eval/PREREG.md（模型、组、reps、H1 / H3 / H5、主指标答错率）
5. 在跑的：Desktop 第 2 阶段验收；2c 新景点
6. 2e：query_kb + build_db（最后做）

### 已知问题
- 真实数据 10-08 核验，今天 11-12：Desktop 里每个回答都带 STALE 提醒。这是设计（14 天阈值），不是 bug；要消掉得回官网重新核验、更新 verified_at
- 同名撞车 4 组的金标准仍只有「美术馆」一组（2c 补）

## 2026-10-10（夜）· 第 1 阶段收尾 + 第 2 阶段计划（待 Aaron 确认）

### 第 1 阶段验收
- Inspector 5 条全对（Aaron 2026-10-10）
- Claude Desktop 验收（同名追问、无 SOP / 有 SOP 各问一遍）：Aaron 稍后发截图和清单

### 第 2 阶段计划（Aaron 已确认，已同步进 ROADMAP 第 2 阶段）
- 顺序 2a → 2b → 2c → 2d → 2e；arrive_early_min 推迟到第 4 阶段；STALE 阈值 14 天
- CC 对两条要求的理解（Aaron 审测试时确认）：
  - 「例外之后给出相关建议」→ 结论 CLOSED 时附 next_open_date（下一个确定能去的日子）
  - 「check_day_plan 的问题能逐一解决」→ 每个问题带编号、站点、修复建议，模型逐条修完再验（2b 的测试里体现）
- 同名撞车组的金标准：Aaron 说先不补，放到 2c

### 2a 已实现（Aaron 放行后；tests/ 只按 Aaron 同意改了一个测试名）
- 全部 159 条测试通过；真实数据 validate_data 仍是 error 0、warning 0
- models.py：DayException 三选一（date / dates / rrule + valid），rrule 只收规则本身（带冒号或换行一律拒收，防 DTSTART 覆盖起点）；covers(day) / days() 两个方法，引擎和校验共用，三种写法不会各走各的逻辑
- hours.py：is_open(..., as_of=None)；OpenResult 新增 next_open_date、warnings；STALE_AFTER_DAYS = 14
- validate.py：区间 / rrule 覆盖的每一天都要在规则有效期内；不同写法撞同一天且结论不同 → 每组报第一天
- server.py：「今天」只取一次，既当缺省日期又当 as_of；输出 next_open_date、warnings
- ROADMAP 第 7 节：第 2 步改成三选一；新增第 5 步（建议与提醒）；YAML 示例补 dates 写法、修了原示例里只写 close 没写 open 的错；第 5 阶段记下 Aaron 的「自动排时间表」想法（之后再做）
- 真实数据演示：农业博物馆 2026-12-24（例外闭馆）→ next_open_date 2026-12-27

### 2b 已实现（Aaron 放行；新增 10 分钟缓冲要求 → 加了一条测试，其余 tests/ 未动）
- 全部 189 条测试通过；真实数据 validate_data 仍是 error 0、warning 0
- core/plan.py：check_day_plan（Stop / PlanIssue / StopVerdict / DayPlanReport）、find_open_pois（OpenHit / FindOpenResult）
  - 两站衔接：到达早于上一站离开 → BLOCKER OVERLAP；没重叠但不足 10 分钟 → WARNING TIGHT_TRANSFER（TRANSFER_BUFFER = 10 分钟）；建议都是「上一站离开 + 10 分钟后到达」
  - 实现时踩的坑：is_open 结论为 OPEN 时 reason_code 也是 WEEKLY_RULE（说明依据），判「整天闭馆」必须先看 status；写错后 7 条测试立刻红了——测试抓住了
- server.py：工具 check_day_plan（stops: [{poi_id, arrive, leave?}], date?）、find_open_pois（city, date?, time?, category?）；不给日期用第一站 / 该城市景点当地的今天；坏输入一律 ToolError
- 容器里按 Claude Desktop 方式（真实 stdio、真实数据）跑通 ROADMAP 的第 2 阶段验收场景：
  周一（2026-10-12）布达佩斯美术馆 10:00 + 大教堂 12:35 + 渔人堡 20:00
  → I1 BLOCKER CLOSED_DAY（改到 10-13 或换）、I2 WARNING TIGHT_TRANSFER（只留 5 分钟）、I3 UNKNOWN UNVERIFIED（收费时段外）
  → find_open_pois 周一 10:00：6 个开放、2 个 unverified → 换掉第一站、拉开间隔、渔人堡改 15:00 → ok=True
- ROADMAP 2b 行、check_day_plan 要点已补 10 分钟缓冲

### Desktop 验收脚本（第 2 阶段）
1. git pull；⌘Q 完全退出再打开 Claude Desktop（新工具要重启才加载）；工具菜单里 travelkb 应有 5 个工具
2. 在 travel-kb Project 里问：「10 月 12 日（周一）在布达佩斯排一天：上午美术馆，中午圣史蒂芬大教堂，晚上 8 点渔人堡」
3. 看模型会不会：先 resolve_poi 逐站消歧（美术馆、渔人堡都会 AMBIGUOUS，要追问）→ check_day_plan → 把 BLOCKER 换掉（find_open_pois）→ 再调一次 check_day_plan → 最终回答带 source_url，渔人堡那站说「未核验」
4. 截图；没按预期走的地方记下来（跳过工具 / 没照结果说 / 把 UNKNOWN 当成开放）

### 2d 评测设计（待 Aaron 审）
- eval/DESIGN.md：三组起步（A0 裸模型、A6 联网搜索、A3 本项目工具 + SOP；A4 顺手）；题库格式；`claude -p` 的完整命令（flag 按 CLI 文档核对：`--tools ""` 不影响 MCP 工具，所以 A0 要再加 `--disallowedTools "mcp__*"`；`--permission-prompts none` 下要用的工具必须预先 `--allowedTools`）；VERDICT 行格式；规则判分矩阵（答错 / 答对 / 该弃的弃了 / 不该弃也弃了 / no_verdict / harness_error 分开记）；McNemar + Wilson；预注册
- eval/questions.yaml：q01–q10 从 golden 搬入（gold_archive 待补），q11–q30 按题型留空
- 对照了 Anthropic 的评测健康清单：状态隔离（每次空目录新进程）、基础设施错误不混进模型成绩、「没答」≠「答错」、两个方向都覆盖、每题只考一件事、轨迹全存、烟雾测试（gold 全对 / 空输出全 no_verdict）
- 待 Aaron 定 6 件事（DESIGN.md 第 8 节）：跑哪几组、模型、reps、订阅还是 API key、轨迹进不进 git、today 的定法

### 2d 设计定稿（Aaron 2026-10-20 全部按建议）
- 第一次跑 A0 / A3 / A4 / A6；模型用 Desktop 同款（Aaron 去设置里看，写进 PREREG）；reps = 2；走订阅不加 --bare，靠 system/init 校验隔离；轨迹进 git；today 每题自写

### 2d harness 测试（红，等 Aaron 审）
- 布局：逻辑在 src/travelkb/evalkit/（可导入、可测），eval/run.py、eval/score.py 只是薄的命令行入口
- tests/evalkit/（全部用假的 claude 轨迹，一分钱不花）：
  - test_questions：题库格式——question 为 null 的空位跳过、id 不重复、gold.verdict 四选一、today 必填
  - test_command：每组的 `claude -p` 命令钉死——A0 `--tools ""` + `--disallowedTools mcp__*` + `--strict-mcp-config`；A6 `--tools/--allowedTools WebSearch,WebFetch`；A3/A4 `--mcp-config` + 四个 `mcp__travelkb__*` 放行；A3 用 SOP、A4 用 base 提示；公共 flag（模型、今天、stream-json、--permission-prompts none、--max-turns 6 …）
  - test_transcript：VERDICT 取最后一次出现、容忍加粗 / 反引号 / 大小写、非法值算 None；工具调用顺序（去 mcp__travelkb__ 前缀）；result 的 usage / cost / 轮数；错误分类（result_error / max_turns / no_result / no_init）；空回答是 no_verdict 不是错误；system/init 校验（模型、MCP server、每组禁止出现的工具；EndConversation 这类不算）
  - test_scoring：判分矩阵 4×4 每格 + None；工具合规（顺序也要对；无工具组为 None）；Wilson（3/10 → 0.108–0.603）；McNemar 精确（8:0 → 2/256）；配对不一致计数；汇总（答错率分母是全部有结果的行）
  - test_runner：每题一行 + 轨迹文件；每次新建空目录；reps 分行；crash → errors.jsonl；限流重试最多 3 次且每次留痕；隔离失败 / max_turns 是 harness 错误；断点续跑（跳过已有结果、重跑只出过错的）；烟雾测试：oracle 答错率 0、空输出全 no_verdict、常数 OPEN 基线全错
- 测试定下的接口：evalkit.questions.load_questions / Question；evalkit.groups.GROUPS / GroupConfig / build_command；evalkit.transcript.parse_transcript / extract_verdict / check_init；evalkit.scoring.classify / tool_compliant / wilson / mcnemar_exact / paired_discordant / summarize；evalkit.runner.run_group / Invocation
- 待实测确认：stream-json 的字段名（result 事件的 total_cost_usd / duration_ms / num_turns / subtype）按文档写，Aaron 跑 3 题试验时对一遍；解析器用 .get，缺字段不会崩

### 下一步
1. Aaron：审 tests/evalkit/（重点：判分矩阵、合规定义、哪些算 harness 错误）；第 1、2 阶段 Desktop 验收结果；2c 新景点
2. CC：设计定稿后写 run.py / score.py 的测试（假 runner，不花钱）给 Aaron 审 → 实现
3. Aaron：填 q11–q30 + Wayback 存档；写 eval/PREREG.md；先跑 3 题读轨迹，再全量
3. SOP（Project 指令）要加一段 check_day_plan 的用法：排整天行程时先 resolve 每站，再 check_day_plan，按 issues 逐条改，改完再验

## 2026-10-10（晚）· MCP 工具上线 + 数据校验

### 做了什么
- 数据：布达佩斯美术馆补 11/13 调整（e2，Aaron 10/10 复制原文，已存进 data/sources/）
- 金标准：g08 改成 2026-11-13（原题 10/09 已过、官网删了没法复核）；expect 由 CC 按 Aaron 复制的原文填，**待 Aaron 确认**；10/10 全过
- 替 Aaron 审了上一批测试，实现前先修了 3 处（单独提交 c7a13e2，之后 tests/ 没再动）：
  1. city 测试太弱：「纽约示例馆」本来就唯一，工具丢了 city 也会过 → 改成限定纽约查「示例馆」应 NOT_FOUND
  2. 缺真实接线测试：单元测试全用假数据，模块级 server 不读 data/pois 也全绿 → test_server 加一条真实 server 查「美术馆」
  3. 冲突测试靠 issues[0] 碰巧取对 → 改成按 code 找
- 实现：
  - server.py：build_server(pois, clock)；工具 resolve_poi / is_open（只读）；不给日期按景点时区算今天；坏参数、未知 poi_id 用 ToolError 告诉模型；结果日期 YYYY-MM-DD、时刻 HH:MM；模块级 mcp 启动时读 data/pois/
  - core/validate.py + scripts/validate_data.py：真实数据 error 0、warning 0、info 13
  - 「两条规则结论是否相同」统一成 Hours.verdict_key()，引擎和校验共用
- 全部 123 条测试通过；容器里按 Claude Desktop 的方式（uv --directory、从 / 启动、真实 stdio）调通三个工具
- CLAUDE.md 常用命令：去掉 build_db.py（推迟到第 2 阶段）

### 第 1 阶段验收还差（都在 Aaron 那边）
1. git pull 后完全退出再打开 Claude Desktop（server 代码变了，要重启才会加载新工具）
2. Desktop 里问「下周一去布达佩斯美术馆」：模型应先调 resolve_poi，拿到 AMBIGUOUS 后问你是哪一家；截图留给 README
3. Inspector：「美术馆」+ Budapest → AMBIGUOUS；闭馆日 → CLOSED 带 source_url；窗外日期 → UNKNOWN
4. Claude Desktop 的 Project 指令里写最简 SOP（A 版起点）：先 resolve_poi 再 is_open；AMBIGUOUS 就问；UNKNOWN 就说不确定并给官网链接

### 已知问题 / 之后
- 同名撞车 4 组（渔人堡、沃伊达奇城堡、大教堂、美术馆），只有「美术馆」有金标准；ROADMAP 要求每组都有，第 2 阶段补
- 11/13 这件事说明 90 天有效期对「临时调整」太长：第 2 阶段设计复核策略
- 日志配置依赖 SDK 的 configure_logging（见下方更早的记录）

## 2026-10-10 · 金标准第一轮

### 做了什么
- Aaron 填了 10 条金标准（commit 42a6b6d），但 expect 写成了中文判断句，runner 读不了（10 条都报 AttributeError）
- CC 只做格式转换：每条结论按原意译成字段（status / weekday / reason_code / 时刻 / 候选），Aaron 原话原样保留在 note；checked_at 改成 ISO 日期
- runner：expect 不是字段时给出明确提示；模板说明补了一行可照抄的例子
- 结果：9 通过，g08 失败（期望 OPEN，引擎答 CLOSED）

### g08 失败的归因：金标准过期，不是引擎错
- Aaron 10/08 的官网原文（data/sources/2026-10-08-official-pages.md 第 63–65 行）写着「We are open on 9 OCTOBER from 12.00 to 20.00」→ 10/09 11:00 进不去，引擎对
- 10/10 再看官网时，10/09 已过去、这条被删，页面换成了下一个特殊日「Friday, 13 November」；按新页面推断 10/09 是常规时间，结论就错了
- 按铁律 5 没改 Aaron 的答案，g08 保持红，等 Aaron 定

### 新发现：数据已经过期了一处
- 官网 10/08 之后新公布了 2026-11-13（周五）的调整，data/pois/museum-of-fine-arts-budapest.yaml 里没有 → 引擎现在会按常规时间回答 11/13，可能答错
- 90 天有效期假设「核验后官网不会新增例外」，这次两天就被推翻：临时调整类信息需要更短的复核周期（第 2 阶段设计 STALE / 复核策略时用这个例子）

### 待 Aaron
1. g08 二选一：改成你按 10/08 原文的判断；或者（建议）把题改成 2026-11-13，因为 10/09 已经没法在官网复核了
2. 复制布达佩斯美术馆官网 13 November 的调整原文 → CC 补进 data/sources 和 YAML（e2）
3. 确认 CC 对 g09 的转换：你的原话先说「能进」，后说「找不到确切信息，须如实告知用户」，CC 译成 UNKNOWN
4. 审 test_tools.py、test_validate.py（上一批红测试）

## 2026-10-08（下午）· core 实现 + 金标准骨架

### 做了什么
- 数据：Aaron 核对完 12 个 YAML，全部改成 review: verified
  - 大教堂两条：verified_at 从 CC 抓取日 9/30 改成 Aaron 核对日 10/08，valid 重算为 2026-10-08 ~ 2027-01-06
  - 渔人堡 2025 按官网笔误处理（取 2026）；抹大拉的马利亚塔保留
- 实现 src/travelkb/core/：models.py、loader.py、resolve.py、hours.py
  - 单元测试 63 个函数（展开后 80 条）+ 数据加载 1 条，一次全绿；tests/ 在审过之后没有改动
- 金标准骨架：tests/golden/cases.yaml（10 题，只填了问题、调用、去哪查；expect 留空）+ test_cases.py（runner）
  - expect 为 null 的题自动跳过；CC 私下确认过 10 条调用都能执行、写错 expect 会失败，但没有看引擎答案，避免影响 Aaron 独立核对

### 下一批测试（红，等 Aaron 审）
- Aaron 定：SQLite 推迟到第 2 阶段，第 1 阶段 server 直接读 YAML（ROADMAP 已改）
- tests/unit/test_tools.py（12）：MCP 层接线——工具注册且只读、工具描述里写明先 resolve 再 is_open / AMBIGUOUS 要问 / UNKNOWN 的含义、结果里日期 "YYYY-MM-DD" 时刻 "HH:MM"、坏日期坏时刻和未知 poi_id 以 is_error 告诉模型、不给日期时按景点时区算「今天」（注入固定时钟，同一时刻布达佩斯已是周一、纽约还是周日）
- tests/unit/test_validate.py（10）：validate_data 的核心逻辑 core/validate.py——error / warning / info 三级
- tests/golden/test_data_validation.py（1）：真实数据零 error、零 warning
- 测试定下的接口：travelkb.server.build_server(pois, clock)；travelkb.core.validate.validate_pois(pois) → Issue(level, code, poi_id, message)
- 现在这 3 个文件因为 build_server / core.validate 不存在而收集失败——预期的红；其余 81 条照常通过

### 没做完
- 10 条金标准的 expect 等 Aaron 回官网填写
- 上面这批测试等 Aaron 审，审过再实现 build_server、core/validate.py、scripts/validate_data.py

### 下一步
1. Aaron：填 10 条金标准；审 test_tools.py、test_validate.py
2. CC：实现到全绿（不改测试）
3. Aaron：Claude Desktop 里问「下周一去布达佩斯美术馆」，验收同名追问；在 Project 指令里写最简 SOP（先 resolve 再 is_open；UNKNOWN 就说不确定）

## 2026-10-08（上午）· 第 1 阶段数据草稿

### 做了什么
- Aaron 定：拆分（渔人堡、沃伊达奇城堡、大教堂都拆）；草稿标记用 review 字段；有效期按核验后 90 天
- 官网原文存档：data/sources/2026-10-08-official-pages.md（Aaron 复制的 6 段 + CC 9/30 抓的大教堂匈语页）
- 起草 12 条 data/pois/*.yaml，全部 review: draft；时间全加引号；每条规则上方注释贴官网原文
  - 国会大厦 1；渔人堡 收费观景台 + 免费区域 2；抹大拉的马利亚塔 1；国家美术馆 1；布达佩斯美术馆 1
  - 沃伊达奇城堡：庭院 + 农业博物馆 + 使徒塔 + 城门塔 4；大教堂：教堂大厅 + 观景台与珍宝馆 2
  - 渔人堡免费区域、城堡庭院没有官方来源 → rules: []，查出来永远是 UNKNOWN；保留它们是为了让「渔人堡」「沃伊达奇城堡」返回 AMBIGUOUS
- 草稿自检通过（scratchpad 一次性脚本）：YAML 可解析、时间都是 "HH:MM" 字符串、valid 都在核验后 90 天内、例外日期都落在规则有效期内
- 有效期取法写进 ROADMAP 第 7 节：valid = [verified_at, verified_at + 90 天] ∩ 官网时间窗
- CLAUDE.md 铁律 6、ROADMAP 第 7 节：草稿标记改成 review: draft，status 只表示营业状态

### 规则语义（Aaron 2026-10-08 定，已写进 ROADMAP 第 7 节）
1. 规则加 `outside_hours: UNKNOWN | CLOSED`（默认 CLOSED）；渔人堡收费观景台用 UNKNOWN
2. 第 1 阶段就做单日例外；区间 / rrule 留到第 2 阶段，数据模型直接拒绝这类数据（不静默忽略）
3. 国家美术馆、使徒塔周一闭馆：Aaron 确认，已在 YAML 加 MON closed 规则。引擎的通用规则不变：没写的星期 → UNKNOWN
4. 拆分后的同名追问可以接受；候选按「选项」设计（id、三种名字、城市、类别），前端以后渲染成可点选项
5. CC 补充的两点，Aaron 审测试时一并确认：TEMP_CLOSED（没写恢复日期）→ UNKNOWN；原第 5 步 STALE 取消（90 天有效期已覆盖）

### 单元测试（红，等 Aaron 审）
- tests/unit/：test_models（20）、test_loader（4）、test_resolve（13）、test_is_open（26），共 63 个测试函数；tests/golden/test_data_files 1 个
- 目前全部因为 `No module named 'travelkb.core'` 收集失败——这是预期的红；test_server 的 2 个 ping 测试仍绿
- 测试定下的接口：core/models.py（Poi 等）、core/loader.py（load_pois）、core/resolve.py（resolve_poi）、core/hours.py（is_open）
- 结果里用 reason_code 给机器判分（评测用），reason 给模型看
- 发现：pydantic 默认把整数 600 悄悄转成 00:10，所以「时间必须是带引号的字符串」要在模型里显式校验（有专门的测试）
- pyproject：ruff isort 显式声明 travelkb 为本项目包

### 待 Aaron 核对的数据
- 渔人堡官网 Opening period 写的是「2025」，标题是「2026」，疑似官网笔误
- 抹大拉的马利亚塔（Magdolna-torony）不是渔人堡的一部分，只是共用售票站；已单独建一条，留不留由 Aaron 定
- 布达佩斯美术馆 10/9 的调整没写年份，按页面「Today, October 8」判定为 2026-10-09
- 大教堂两条的 verified_at 是 CC 9/30 的抓取日期，Aaron 还没核对；last_entry 用的是售票截止时间
- 国会大厦这页的时段是导览时段还是访客中心时段，页面没说明
- 使徒塔、城门塔的匈牙利语名官网没给（names.local: null）；几个中文名是 CC 的译名
- 第三方站 vajdahunyadcastle.com 写冬季 10–16 点，官网写全年 10–17 点：只用官方来源的现成例子
- ROADMAP 第 2 阶段用国家美术馆举「每月最后一个周一闭」，这次官网原文不支持，要换例子

### 下一步
1. Aaron：审 tests/unit/ 的测试（重点看 test_is_open.py 每条断言是不是你认同的语义）；要改哪条直接说
2. CC：测试审过后实现 core/models、loader、resolve、hours，跑到全绿；不改测试
3. 之后：build_db.py（YAML → SQLite）+ validate_data.py（例外是否落在有效期内、有效期是否超 90 天、别名撞车清单）+ server 注册 resolve_poi / is_open
4. Aaron：逐条核对 12 个 YAML（review 改成 verified）；写 10 条金标准

### 已知问题
- 日志配置依赖 SDK 的实现细节（MCPServer.__init__ 里的 configure_logging）；SDK 升级后若不再配置，INFO 日志会丢，但 WARNING 以上仍走 stderr，不会写到 stdout
- 「用户是否真的在乎核验」是未验证假设，演示前要找真实用户或评论区证据
- 云端抓不到大部分官网（451 / 前端渲染 / 网络策略），第 4 阶段的抽取管线要在 Aaron 本机跑，或换能访问的环境

## 2026-09-30 · 定位调整 + 第 1 阶段准备

- 第 0 阶段验收完成：Aaron 本机 pytest、Inspector、Claude Desktop 都调通了 ping
- 路线图进仓库：docs/ROADMAP.md
- 定位调整（细节见 ROADMAP 开头）：做「行程核验」；模型 + 搜索只做数据采集（产出 draft）→ 代码判定 → 人工抽检校准；评测新增 A6（模型 + 联网搜索）、可选 A7（圆周旅迹）
- 第 1 阶段城市定为布达佩斯
- 官网抓取：只有大教堂成功；两家美术馆返回 451，渔人堡要 JS 渲染，国会和农业博物馆被网络策略拦截；vajdahunyadcastle.com 查明不是官方站

## 2026-09-29 · 第 0 阶段骨架

- uv 包项目（Python 3.12，src 布局，import 名 travelkb）；依赖 mcp[cli] 2.2.0、pydantic、pyyaml、python-dateutil；dev：pytest、anyio、ruff
- server.py：MCPServer("travelkb")，只读 ping 工具返回 {ok, server_version}；脚本入口 travelkb-server
- 日志走 SDK 配好的 stderr handler；ruff 开 T20 禁 print
- tests/test_server.py：内存 Client 断言 structured_content 和 read_only_hint
- CLAUDE.md 铁律 3 改为：core 不调 now()，「今天」由 server 层按景点时区算好再传入
