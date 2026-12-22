# 猫娘杯 BP 模拟器 · 模块与开发说明

> 给后续开发（含新会话）看的完整手册。改代码前先读这个，避免把项目搞炸。

## 0. 一句话架构

纯前端（HTML + 原生 JS，无框架无构建）+ Python 服务端（仅标准库）。数据流：

```
data.js(静态数据) → model.js(模型) → ai.js(AI决策) → app.js(UI) → storage.js(本地) / cloud.js(云端)
```

## 1. 每个模块是干啥的

### js/data.js —— 静态数据（单点真相，改数据只改这里）
- `RAW.roster`：58 名角色（name/avatar/element/role_tags 等）
- `RAW.weights`：角色权重 `base/f2/f3` + 定位标签 `is_main/is_healer/is_fast/is_amp` + 特性标签 `negative/electro/frost/pojun/unison/echo/shield` + **`is_2vigor`**（2 体力奶妈=1）
- `RAW.waves`：S3P1 五个 BOSS（无常凶鹭/海维夏/飞廉之猩/天演溯心/矩阵奇藏），含 `resist_element`/`trait`/`estimated_hp`/`damega_rate`
- `RAW.valid_teams`：505 支合法队伍（members/dps/main/source/conf/weak）
- `DRAFT_STEPS`：26 步禁选序列（各禁 4 选 9）
- 常量：`win_prob_k=4`、`k_template=0.57`、`min_team_score=3500`

### js/rules.js —— BP 规则引擎（纯逻辑）
- `DraftState`：26 步禁选状态机，`getNextAction/apply/isValidMove/legalMoves/clone`
- 无 DOM 依赖，可独立测试

### js/model.js —— 强度/计分/胜率模型
- `teamPower(team)`：查 valid_teams，返回 dps/main/valid/weak
- `evaluateAssignment(picks)`：**9 人选 3 队**，含 2 体力奶妈复用（枚举 0/1/2 个奶妈重复进两队）
- `quickPoolScore(picks)`：给 AI 的快速评分（也含 2 体力复用）
- `simulateRelay(teams)`：三队接力打 5 波 BOSS 计分
- `traitMultiplier` / `resMultiplier`：S3P1 BOSS 特性/抗性
- `winProb(scoreA, scoreB)`：logistic，k=4，夹 0~1

### js/ai.js —— AI 决策
- `chooseMove/rankMoves`：对当前局面模拟补完剩余禁选，取最高胜率动作

### js/storage.js —— 本地存储（localStorage，键名 wuwa_bp_* 系列）
- BP 记录（含删除墓碑）、权重覆盖、队伍分数覆盖、**队伍分数删除墓碑**、黑名单、举报

### js/cloud.js —— 云端同步
- `DEFAULT_BASE = 'http://your.server.example:18080'`
- `pull/push`：队伍分数 CSV（`key,members,dps,score,source,updatedAt`，**`dps<0` = 删除墓碑**）
- `pullRecords/pushRecords`：BP 记录 JSON（id + updatedAt 合并，deleted 墓碑）

### js/app.js —— UI 控制器
- 6 个页签渲染、事件绑定、组队面板（拖拽/点击）、队伍分数页、`checkUpdate` 版本检测

### scripts/ —— 命令行脚本
- `sim_ai_games.js`：纯 AI vs AI 批量模拟（`node scripts/sim_ai_games.js [局数]`）
- `train_ai_manual.js`：**只用人工队数据**的模拟训练（`node scripts/train_ai_manual.js <csv|json> [局数]`）

### tests/ —— 测试
- `engine.test.js`：核心逻辑（9 项）
- `train_manual.test.js`：训练模块（7 项）
- `ui.test.js`：jsdom UI 端到端（需 `npm install jsdom`）

### server/team_scores_server.py —— 云端服务端（Python）
- `GET /health`、`GET /team_scores.csv`、`POST /api/team_scores`（合并 + 删除墓碑）、`GET/POST /bp_records.json`
- 环境变量 `BP_PORT`（默认 18080）、`BP_DATA_DIR`（默认 /opt/your_app/data）

## 2. 核心概念

- **2 体力奶妈**：6 个（维里奈/白芷/守岸人/莫宁/卜灵/穗穗），`is_2vigor=1`，可进两支队伍。组队时 `evaluateAssignment` 会枚举「0/1/2 个奶妈重复」的情况。
- **人工录入分数 = 绝对可信**：录入后立即 `pushCloud` 同步，并自动转录到预测分数表（`setTeamOverrides` 覆盖 valid_teams）。
- **删除墓碑**：队伍分数删除用 `dps<0` 标记，BP 记录删除用 `deleted` 墓碑。服务端按 updatedAt 合并，较新优先。
- **版本检测**：`app.js` 里 `APP_VERSION` 对比 GitHub 上 `bp_sim/version.json`，不一致弹提示条。

## 3. 发版流程（重要）

1. 改完代码后，**同时改两处版本号**（保持一致）：
   - `bp_sim/js/app.js` 里 `const APP_VERSION = 'x.y.z';`
   - `bp_sim/version.json` 里 `{"version": "x.y.z"}`
2. 本地项目在**根目录**（`<local_path>`、`js/` 等），但 GitHub 上项目在 `bp_sim/` 子目录。推代码时要**先把本地根目录文件拷到 `bp_sim/` 再 commit**。
3. `git add -A && git commit && git push origin main`。

## 4. 常见坑（都踩过）

- **GitHub 限速**：本机 `git clone`/`git fetch` github.com 会报 `fatal: fetch-pack: invalid index-pack output`。用 gh-proxy 绕过：`git fetch "https://gh-proxy.com/https://github.com/imokkon/-bp.git" main`。`git push` 直连正常（只下载被限）。
- **`cp -rf 源 目标` 会嵌套**：当目标目录已存在时，`cp -rf src dest` 会把 src 塞进 `dest/src` 而不是覆盖。要先 `rm -rf dest` 再 cp，或用 `cp -rf src/. dest/`。
- **server 是英文名**（不是「服务器」），云端服务端在 `server/`。
- **data.js 里 `\uFEFF` 是字面转义序列**（BOM），改文件时别把它当成真实 BOM 字符去匹配，容易导致 Edit 失败。
- 本地项目在根目录，别在根目录和 bp_sim/ 两边各改一份造成不一致。

## 5. 服务器

- 阿里云 `your.server.example`，SSH `root`（密码记在记忆里，见记忆系统「猫娘杯BP模拟器服务器访问」）。
- 部署：`server/team_scores_server.py` 上传到 `/opt/your_app/`，`nohup python3 team_scores_server.py > server.log 2>&1 &`。
- 数据文件：`/opt/your_app/data/team_scores.csv`（队伍分数）、`bp_records.json`（BP 记录）。
