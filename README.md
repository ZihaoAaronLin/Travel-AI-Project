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

## 去哪找东西

| 内容 | 位置 |
|---|---|
| 做到哪了、下一步 | `HANDOFF.md`，最新的在最上面 |
| 整体路线 | `docs/ROADMAP.md` |
| 贴进 Claude Desktop 的使用说明 | `docs/SOP.md` |
| 景点数据，核对过才会生效 | `data/pois/` |
| 个人旅行笔记，只留在本机，不进 git | `notes/` |
| 查询和判定的代码 | `src/travelkb/` |
| 评测规则、题目、结果 | `eval/` |
