# 猫娘BP 模拟器 · 模块与开发说明

> 给后续开发（含新会话）看的完整手册。改代码前先读这个，避免把项目搞炸。

## 0. 一句话架构

纯前端（HTML + 原生 JS，无框架无构建）+ Python 服务端（仅标准库）。数据流：

```
data.js(静态数据) → model.js(模型) → ai.js(AI决策) → app.js(UI) → storage.js(本地) / cloud.js(云端)
```

线上双人 BP（旧 PVP）、限时 PVP、用户战绩、热更新都走 `server/team_scores_server.py`（旧 `/api/match/*`、独立 `/api/timed/*`、`users.json`、`/version.json`、`/update/*`）。

## 1. 每个模块是干啥的

### js/data.js —— 静态数据（单点真相，改数据只改这里）
- `RAW.roster`：59 名角色（其中 7 名已标记 removed，当前实际可用 52 名；含 name/avatar/element/role_tags 等）
- `RAW.weights`：角色权重 `base/f2/f3` + 定位标签 `is_main/is_healer/is_fast/is_amp` + 特性标签 `negative/electro/frost/pojun/unison/echo/shield` + **`is_2vigor`**（2 体力奶妈=1）
- `RAW.waves`：S3P1 五个 BOSS（无常凶鹭/海维夏/飞廉之猩/天演溯心/矩阵奇藏），含 `resist_element`/`trait`/`estimated_hp`/`damega_rate`
- `RAW.valid_teams`：363 支合法队伍（members/dps/main/source/conf/weak）
- `DRAFT_STEPS`：26 步禁选序列（各禁 4 选 9）
- 常量：`win_prob_k=4`、`k_template=0.57`、`min_team_score=3500`

### js/rules.js —— BP 规则引擎（纯逻辑）
- `DraftState`：26 步禁选状态机，`getNextAction/apply/isValidMove/legalMoves/clone`
- 无 DOM 依赖，可独立测试

### js/model.js —— 强度/计分/胜率模型
- `teamPower(team)`：查 valid_teams，返回 dps/main/valid/weak；非法/未收录兜底队固定中性 2500 分且不吃环境乘数
- `teamCoreShares/chooseMain`：保守输出核（单C只主C；双C按实测/65-35占比；核心奶妈不当主C）
- `resMultiplier/traitMultiplier/teamProfileStats/buffMultiplier/synergyMultiplier`：保守加权抗性、BOSS 特性、四 Buff 占比公式、角色强化、双下一位拐 0.88 折扣（详见 ENVIRONMENT.md）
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
- `DEFAULT_BASE`：客户端默认云端地址（见 `js/cloud.js`；公开文档不写具体地址，部署时改这里即可）
- `pull/push`：队伍分数 CSV（`key,members,dps,score,source,updatedAt`，**`dps<0` = 删除墓碑**）
- `pullRecords/pushRecords`：BP 记录 JSON（id + updatedAt 合并，deleted 墓碑）

### js/app.js —— UI 控制器
- 6 个页签渲染、事件绑定、组队面板（拖拽/点击）、队伍分数页
- **线上双人 BP**：`joinOnlineMatch`（自动匹配）、`_pollOnlineMatch` 轮询（1.2 秒一次，`GET /api/match/{id}?side=` 即心跳）、`_openSidePick/chooseSidePref/_renderSideResult`（匹配后先手/后手自选与掷骰子结果）、`onlineMove/undoLastMove/restartDraft/finishGame`（线上分支走 `/api/match/*`）
- **PVP（计时版，与旧 PVP 隔离）**：模式值 `timedpvp`，独立状态 `timedMatch/timedSeat/timedSide/timedClock/timedTimer/timedEpoch/...` 与独立方法 `startTimedPvp/_pollTimedMatch/_beginTimedGame/timedMove/timedUndo/timedRestart/timedFinish/cancelTimedMatchmaking/_renderTimedTimer`；走 `/api/timed/*`，不触碰旧 online 状态。每步 60 秒（轮到时立即计时、点击/轮询/无效操作不重置、同侧连续两步各自独立 60 秒），到 0 禁用池/等待，约 1 秒网络宽限后服务端随机自动落子（moves 带 `auto:true,timeout:true`）；撤回/重开成功会重置完整 60 秒，但不能抹掉超时自动落子（撤回范围含 auto 拒绝；出现过 auto 后重开拒绝）。秒级显示用服务器 `timer.remainingMs` 建立基准 + 100ms 本地递减 + 320ms 轮询校正；轮询/落子带 `stepIndex` 防同侧迟到。
- **用户账号**：`_clientId`（localStorage `bp_client_id`，每设备唯一，跨版本更新不丢）、`_profile/_saveProfile`（localStorage `bp_profile` 存昵称+头像）、`_renderOpponentPanel`（匹配到对手时展示昵称/头像/胜场/负场/胜率）
- **掉线重连**：`_saveOnlineSession` 只记录会话；`_tryReconnectOnline` 保留但不自动调用（刷新后需手动重新匹配，60 秒内同 clientId 会复用服务器原房间）
- **热更新**：`checkUpdate`（拉 `/version.json` 对比 `APP_VERSION`）+ `doUpdate`（File System Access API `showDirectoryPicker`，目录句柄存 IndexedDB `bp-update-dir` 复用，并发下载 `/update/*` 覆盖本地目录）

### 环境口径
- 所有 BOSS/抗性/Buff/角色增益/数据来源与近似说明见 `ENVIRONMENT.md`；当前采用 nt20_4.0.3（cycle10 S3P1），`矩阵信息.jpeg` 为旧 cycle9 混合图，不用于计算。

### scripts/ —— 命令行脚本
- `sim_ai_games.js`：纯 AI vs AI 批量模拟（`node scripts/sim_ai_games.js [局数]`）
- `train_ai_manual.js`：**只用人工队数据**的模拟训练（`node scripts/train_ai_manual.js <csv|json> [局数]`）
- `train_ai_weights.js`：用内置队伍分数表（valid_teams）做加权岭回归训练角色 `base` 权重（`node scripts/train_ai_weights.js` 预览报告，`--apply` 写回 js/data.js；默认 λ=1、5 折交叉验证）
- `backup_team_scores.js`：从云端拉取人工队分数 CSV 到本地时间戳档案 `分数表留档/人工队分数/`，并刷新 `output/server_team_scores_latest.csv`（`build_zip.js` 打包前会自动调用，失败不阻塞打包；`BP_SKIP_BACKUP=1` 可跳过）
- `build_zip.js`：构建发布包 staging（`node scripts/build_zip.js`），打包前自动拉取人工队分数备份，产出 `猫娘bp.zip` 的最小文件集（压缩交给 PowerShell `Compress-Archive`）

### tests/ —— 测试
- `engine.test.js`：核心逻辑（9 项）
- `train_manual.test.js`：人工数据训练模块（7 项）
- `train_weights.test.js`：角色基础权重训练模块（5 项）
- `ui.test.js`：jsdom UI 端到端 20 项（需 `npm install jsdom`）
- `online_flow.test.js`：线上匹配/对局/取消/断线/结算端到端（30 项）
- `online_cancel.test.js`：取消匹配回归（6 项）
- `online_side.test.js`：匹配后先手/后手自选、掷骰子、平局重掷、完整对局（8 项）
- `timed_server.test.js`：限时 PVP 服务端（60s 独立计时/宽限/超时随机/撤回重开/TTL/隔离，8 项）
- `timed_pvp.test.js`：限时 PVP 客户端端到端（计时/超时/撤回重开/跨模式/结算，13 项）
- `hot_update.test.js`：热更新 manifest/zip 缓存/并发下载（5 项）
- `backup.test.js`：云端 team_scores 滚动备份（去重/保留数/自动保存）+ 本地备份脚本（2 项）

### server/team_scores_server.py —— 云端服务端（Python，仅标准库）
- 队伍分数/BP 记录：`GET /health`、`GET /team_scores.csv`、`POST /api/team_scores`（合并 + 删除墓碑）、`GET/POST /bp_records.json`、`POST /api/team_blacklist`
- **线上双人 BP（旧 PVP，未改）**：`POST /api/match/join`（自动匹配：有等待房就加入成 B，否则新建成 A）、`GET /api/match/{id}?side=`（轮询 + 心跳）、`POST /api/match/{id}/pref`（选边：`seat` + `pref`；同选则服务器掷骰子，大的后手 B）、`POST /api/match/{id}/move`、`/undo`（只能撤自己上一手）、`/restart`、`/finish`（按最终 side 映射座位记胜负）
- **限时 PVP（独立 `/api/timed/*`）**：独立 `TIMED_MATCHES/TIMED_LOCK/TIMED_TURN_MS=60000/TIMED_GRACE_MS=1000/TIMED_TTL_SEC=180` 与后台 50ms worker；接口 `POST /api/timed/join`、`/cancel`、`GET /api/timed/{id}`、`POST /api/timed/{id}/pref|move|undo|restart|finish|close`；`timer` 公开 `{seq,stepIndex,durationMs,remainingMs,graceMs}`；move 支持可选 `stepIndex`（同侧连步上一步 auto 后缺失会被拒）；自动落子不刷新 lastSeen，保证掉线 TTL 生效；旧 `/api/match/*` 代码零改动。
- **用户账号/战绩**：`users.json`（clientId → name/avatar/wins/losses）
- **热更新**：`GET /version.json`、`GET /update/manifest.json`、`GET /update/{file}`、`GET /bp.zip`（从 `bp.zip` 读缓存后逐文件下发）
- 环境变量 `BP_PORT`（默认 18080）、`BP_DATA_DIR`（部署目录下的 data 目录）

## 2. 核心概念

- **2 体力奶妈**：6 个（维里奈/白芷/守岸人/莫宁/卜灵/穗穗），`is_2vigor=1`，可进两支队伍。组队时 `evaluateAssignment` 会枚举「0/1/2 个奶妈重复」的情况。
- **人工录入分数 = 绝对可信**：录入后立即 `pushCloud` 同步，并自动转录到预测分数表（`setTeamOverrides` 覆盖 valid_teams）。
- **删除墓碑**：队伍分数删除用 `dps<0` 标记，BP 记录删除用 `deleted` 墓碑。服务端按 updatedAt 合并，较新优先。
- **版本检测/热更新**：`app.js` 里 `APP_VERSION` 对比服务器 `/version.json`，不一致弹提示条；点「更新」从 `/update/*` 并发下载覆盖本地目录（File System Access API + 记住目录句柄）。版本号用 0.01/0.02 递进制。
- **线上双人 BP（自动匹配 + 选边）**：无房间码，先来的当座位 A、后来的当座位 B；房间 phase 为 `waiting → picking → playing → finished`，双方在 picking 阶段用 `/pref` 选先手/后手（选不同直接分，选相同各掷 1~100 骰子、大的当后手 B、平局重掷），最终游戏 side 记在 `sideOfA/sideOfB`；服务器在内存 `MATCHES` 存单局 moves/used，客户端轮询同步（带 `?side=` 即心跳）。
- **掉线判定**：每边独立心跳（`lastSeenA`/`lastSeenB`），默认超 60 秒判掉线清房（测试可覆盖 TTL）；自动重连已按用户要求移除，客户端不自动回房，但 60 秒内重新点「开始线上对战」可凭同 clientId 回到原房间。
- **用户账号/战绩**：`clientId`（localStorage `bp_client_id`，跨版本不丢）作身份，昵称+头像存 `bp_profile`；服务器 `users.json` 累计胜场/负场，匹配到对手时展示对手面板（昵称/头像/胜率）。

## 3. 发版流程（重要）

1. 改完代码后，**同时改两处版本号**（保持一致，0.01/0.02 递进制）：
   - `js/app.js` 里 `const APP_VERSION = '0.0x';`
   - `version.json` 里 `{"version": "0.0x"}`
2. 打包：`node scripts/build_zip.js`（产出 staging，再用 PowerShell `Compress-Archive` 压成 `猫娘bp.zip`）。
3. `git add -A && git commit && git push origin main`。
4. 用私密部署方式上传 `猫娘bp.zip` 和 `version.json` 到服务器部署目录并重启服务（真实服务器地址、SSH 用户/密钥与命令见本地 `DEPLOY.local.md`，该文件已 gitignore）。客户端打开时拉 `/version.json` 发现版本不一致就提示一键更新，从 `/update/*` 覆盖本地。

## 4. 常见坑（都踩过）

- **GitHub 限速**：本机 `git clone`/`git fetch` github.com 会报 `fatal: fetch-pack: invalid index-pack output`。用 gh-proxy 绕过：`git fetch "https://gh-proxy.com/https://github.com/imokkon/-bp.git" main`。`git push` 直连正常（只下载被限）。
- **`cp -rf 源 目标` 会嵌套**：当目标目录已存在时，`cp -rf src dest` 会把 src 塞进 `dest/src` 而不是覆盖。要先 `rm -rf dest` 再 cp，或用 `cp -rf src/. dest/`。
- **server 是英文名**（不是「服务器」），云端服务端在 `server/`。
- **data.js 里 `\uFEFF` 是字面转义序列**（BOM），改文件时别把它当成真实 BOM 字符去匹配，容易导致 Edit 失败。

## 5. 服务器

- 公开仓库不记录真实服务器 IP、SSH 用户名、密钥路径或本机目录；部署前请把实际值写在本地 `DEPLOY.local.md`（已 gitignore，绝不提交/发给别人）。
- 通用部署方式：代码上传到部署目录，用 systemd 服务运行（示例见 `server/README.md`）；更新 `server/team_scores_server.py` 后需重启服务，只换 `bp.zip`/`version.json` 会自动刷新热更新缓存。
- 数据文件：`data/team_scores.csv`（队伍分数）、`bp_records.json`（BP 记录）、`users.json`（用户昵称/头像/胜场/负场）、`team_blacklist.json`（队伍黑名单）。
- 热更新文件：部署目录下的 `bp.zip`（更新包，服务端缓存后逐文件下发）、`version.json`（最新版本号）。
- 线上对局状态在内存 `MATCHES`（单进程，重启即清，靠心跳 60 秒清理掉线房；测试可用 `MATCH_TTL_SEC` 覆盖）。
- 安全提示：客户端要直连云端，所以云端地址必然出现在前端 JS/发布包中，不能当作秘密；防护应放在服务端（SSH 仅密钥登录、关闭密码登录、限制 SSH 来源 IP/端口、安全组只开放必要端口、考虑 HTTPS/反向代理/写入鉴权与限流）。公开 git 历史里仍保留旧文档中的地址/SSH 用户名，如担心请换 SSH 密钥并收紧访问。
