# travel-kb

给 Claude 用的旅行核验工具，是一个 MCP server。模型负责排行程，这里的代码负责查硬事实：
景点某天开不开、几点最后入场、同名的到底是哪一个。查不准就说「无法核验」，不猜。

## 在新电脑上装好（macOS）

1. 装 uv，装完关掉终端重新打开：

   ```bash
   curl -LsSf https://astral.sh/uv/install.sh | sh
   ```

2. 下载代码。`-b` 那一段不能省：代码还在开发分支上，默认分支只有一行 README。

   ```bash
   git clone -b claude/intelligent-mendel-d5gpf8 https://github.com/ZihaoAaronLin/Travel-AI-Project.git ~/travel-kb
   cd ~/travel-kb
   ```

3. 装好 Claude Desktop 并打开过一次，然后运行：

   ```bash
   uv run python scripts/setup_desktop.py
   ```

   它会把 travelkb 写进 Desktop 的配置，先备份原文件，不动别的工具，再真的启动一次确认能用。

4. 完全退出 Claude Desktop 再打开。工具菜单里应该有 travelkb。

5. 要用核验网页或跑评测，还得有终端里的 `claude` 命令：照[官方说明](https://code.claude.com/docs/en/setup)装好，再登录一次。
   它的登录和 Claude Desktop 是两回事，Desktop 里登录过也不算。

   ```bash
   claude auth login
   ```

以后想知道还能不能用，随时运行 `uv run python scripts/setup_desktop.py --check`，它只检查，什么都不改。

## 日常命令

| 想做什么 | 命令 |
|---|---|
| 打开核验网页：贴行程，看报告，让模型试着改 | `uv run python scripts/web.py` |
| 不开网页，在终端里核验：先复制行程，再运行 | `pbpaste \| uv run python scripts/audit.py` |
| 跑测试 | `uv run pytest` |
| 检查景点数据 | `uv run python scripts/validate_data.py` |
| 跑评测 | `uv run python eval/run.py --help` |
| 给评测打分 | `uv run python eval/score.py --run-id <名字>` |
| 跑整份行程的小评测，跑完直接出结果 | `uv run python eval/run_trips.py --help` |

## 核验网页怎么用

运行 `uv run python scripts/web.py`，浏览器会自己打开。它有两种样子，右上角（开场时在左下角）的「去柱廊」和「回到画面」来回切：

- **画面**：每个景点是一座立在多瑙河上的天文钟，圆环是 24 小时，外沿的金线是官网写的开放时段。进得去就旋开，进不去就咬死
- **柱廊**：真的圣彼得广场，每个柱间是一站。亮着吊灯的进得去；落着铁门、只有一点红的进不去。
  每次进来先放半分钟片头，点一下就跳过；在夜里站一会儿，天就亮了。往下滚是逐站的报告

行程没写日期，或者想换一天，点「第 1 天」：镜头抬头看月亮，日子绕着它排成一圈，选哪天，整份行程就跟着挪过去。

| 在哪 | 按什么 |
|---|---|
| 片子里 | 空格暂停，左右方向键换站，底下那条线可以拖 |
| 作品集里 | 滚动、拖动或方向键换一张，点一下钻进去接着放 |
| 柱廊里 | 左右方向键或拖动换站，点站名就转过去，Esc 回到正前方，往下滚看报告；开头的片头点一下就跳过 |
| 月历里 | 方向键换一天，PageUp、PageDown 换月，回车选定，Esc 不选了 |

声音默认关着。画面里每样东西代表什么、怎么做的，见 `docs/SHOW.md`。

## 放到网上

放在 Vercel 上，别人打开网址就能用。规则、数据、画面和本机是同一套，抄表格和出主意换成 DeepSeek。

先在自己电脑上试一次 DeepSeek 通不通，它会问你要密钥，输的时候不显示，也不保存：

```bash
uv run python scripts/try_deepseek.py
```

以后换模型、改指令之前，加上 `--exam` 考一套抄表格的小考，看它抄得对不对。

1. 在 [vercel.com](https://vercel.com) 选 Add New、Project，导入这个仓库。Environment Variables 里填 `DEEPSEEK_API_KEY`，然后 Deploy
2. 第一次部署的是 `main`，上面还没有代码，打开是空的。到 Settings、Environments、Production，把 Branch Tracking 换成开发分支
   `claude/intelligent-mendel-d5gpf8`，保存。下一次往这个分支推送，它就会自己部署，以后每次推送都会自己更新
3. 到 Settings、Domains 绑一个自己的域名，照它说的加一条解析。不绑的话，`vercel.app` 的网址在大陆基本打不开

要知道的几件事：

- 花钱的上限是 DeepSeek 账户里存了多少，用完了网站会说「模型这会儿没法用」，样例照样能看
- 一个人一分钟最多请模型 8 次、一天 40 次，行程最多 4000 个字
- 访客贴的行程会发给 DeepSeek，网站自己不保存，也不写进日志
- 模型改了名，在环境变量里加一条 `DEEPSEEK_MODEL`，不用改代码

代码在 `api/index.py`（入口）、`vercel.json`（打包和地址）、`src/travelkb/web/online.py`（线上才有的规矩）。

## 去哪找东西

| 内容 | 位置 |
|---|---|
| 做到哪了、下一步 | `HANDOFF.md`，最新的在最上面 |
| 整体路线 | `docs/ROADMAP.md` |
| 贴进 Claude Desktop 的使用说明 | `docs/SOP.md` |
| 网页的画面代表什么、怎么做的 | `docs/SHOW.md` |
| 景点数据，核对过才会生效 | `data/pois/` |
| 个人旅行笔记，只留在本机，不进 git | `notes/` |
| 查询和判定的代码 | `src/travelkb/` |
| 评测规则、题目、结果 | `eval/` |
