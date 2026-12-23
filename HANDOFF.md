# 交接说明（给下一个接手的人 / 新会话看）

> 这是交接文件：记录项目**当前状态、还没做完的事、已知问题、下次从哪里继续**。
> 技术细节/模块结构看 `ARCHITECTURE.md`，怎么用看 `README.md`，服务器/git 地址也在本文件末尾。

## 1. 当前状态（截至 2026-12-23）

- **版本**：`0.03`（线上热更新已上线，版本号 0.01/0.02 递进制，见 ARCHITECTURE.md 发版流程）。
- **规则**：猫娘杯 S2，各禁 4 选 9（26 步），2 体力奶妈（维里奈/白芷/守岸人/莫宁/卜灵/穗穗）可出场两次。
- **矩阵**：已切到 S3P1（第10期），BOSS 无常凶鹭/海维夏/飞廉之猩/天演溯心/矩阵奇藏，胜率斜率 k=4。
- **队伍库**：372 支合法队伍。本轮按用户 meta 规则大清理：凌阳/秋水/丹瑾/炽霞/桃祈全删；今汐禁带桃祈/渊武/长离；安可只留露帕三火或安散维/安散守；菲比主C必须带千咲或漂泊者；西格莉卡禁带坎特蕾拉/夏空；清宵只留实测；相里要只留相琳/相离（相琳莫=琳奈+相里要+莫宁 7w 最强）。另应用黑名单 36 支。
- **云端同步**：队伍分数「录入/删除立即同步」已实现（删除用 `dps<0` 墓碑），服务器已部署含墓碑逻辑。
- **线上双人 BP**：新增「线上双人 BP」模式（自动匹配，先来的 A、后来的 B，无房间码），服务器在 `server/team_scores_server.py` 里新增 `/api/match/join`、`/api/match/{id}`(轮询)、`/move`、`/undo`、`/restart`、`/finish` 接口。
- **用户账号/战绩**：每用户一个 `clientId`（localStorage `bp_client_id`，跨版本更新不丢）+ 昵称/头像（localStorage `bp_profile`），服务器 `users.json` 存各 clientId 的胜场/负场；匹配到对手时展示对手面板（昵称/头像/胜率）。
- **掉线/重连**：每边独立心跳（客户端轮询带 `?side=`，服务器记 `lastSeenA`/`lastSeenB`，超 15 秒判掉线清房）；客户端 sessionStorage 记住房间号，刷新页面自动重连。
- **热更新**：`checkUpdate` 拉服务器 `/version.json`，点「更新」从 `/update/*` 并发下载覆盖本地目录（File System Access API + 记住目录句柄）。
- **测试**：引擎 9 项 + 训练模块 7 项全过。`tests/ui.test.js` 有旧的断言没更新（见「已知问题」）。

## 2. 还没做完 / 待办

1. **2 体力奶妈的手动拖拽复用不完善**（最该补的）：
   - AI 一键分配（`evaluateAssignment`）和 AI 评分（`quickPoolScore`）都支持 2 体力复用了。
   - 但**手动拖拽组队**的复用有边界问题：`moveChar` 是「移动」（先移除再放置），把已经进队的 2 体力奶妈拖到另一队时，会把它从原队**移除**而不是**复制**。当前靠「池子里给 2 体力奶妈两个头像」来实现复用（`initBuilders` 的 `buildPool` 里 push 两次），但一旦奶妈进了队、池子里没第二个头像了，就没法再复制到第二队。需要一个「复制到另一队」的交互（比如队里点奶妈头像出「+复制」按钮）。

2. **权重学习没真实数据测过**：`applyTrustedRecords` 功能在，但用户明确说「暂时不要改权重」（因为还没有真实人工实测分数）。等人工队分数录够后再启用测试。

3. **`tests/ui.test.js` 过时**：这轮把引擎从「10 选 + 弃 1」改成了「9 选 + 2 体力复用」，但 ui.test.js 里还有旧的流程断言（10 pick、旧按钮 id、`buildTeamCsv` 等已被删的方法）。引擎测试和训练测试都过了，但 ui.test.js 跑起来会挂，需要更新。

4. **手动组队界面细节**：替补数不固定（2 体力复用时会有 0~2 名替补），界面上「替补」是拿池子里剩下的头像来显示的（`renderBuilder` 里 `st.pool`），逻辑能跑但没仔细打磨。

## 3. 已知问题 / 风险

- **GitHub 限速**：本机 `git fetch`/`clone` github.com 报 `invalid index-pack output`，必须用 gh-proxy 前缀（见 ARCHITECTURE.md）。
- **clean/、tools/ 已从公开仓库移除**（gitignore，本地保留）。如果以后要重新生成 data.js 数据，clean/ 的源数据还在本地。
- **服务器密码**在记忆系统里（`wuwa-bp-server-access`），不在任何项目文件里。

## 4. 关键决策记录（为什么这么设计）

- **人工录入分数 = 绝对可信**：录入立即同步云端，并自动转录覆盖「预测分数表」（`setTeamOverrides` 覆盖 valid_teams）。
- **删除用墓碑而非直接删**：服务端按 key + updatedAt 合并（较新优先），删除用 `dps<0`（队伍分数）或 `deleted` 墓碑（BP 记录），避免多设备互相覆盖。
- **胜率斜率 k 从 10 改成 4**：跟远程 S3P1 版一致（远程 commit「胜率斜率 k 调为 4」）。
- **2 体力实现用 `is_2vigor` 标记**（本地的做法），远程旧版用的是 `double_healer_names` 列表——两套不要混用，本项目统一用 `is_2vigor`。
- **不能当主C（`is_main` 必须为 0）的角色清单**：秋水、灯灯、炽霞、散华、丹瑾、长离。这些是副C/辅助，用户逐个纠正过。改数据时别把它们 `is_main` 设回 1，也别在 `valid_teams` 的 `main` 字段里写它们（`main` 要指向真正的主C，或按「is_main=1 成员 → 否则最高 base 副C」规则来定）。
- **四增幅回路 buff**：`data.js` 的 `buffs`（43通用/44谐度破坏/45基础伤害/46异常效应）+ `model.js` 的 `buffMultiplier`/`bestBuffFor`/`genericBuffMultiplier`。计分 = `DPS × buff × 抗性 × BOSS特性`。改 BOSS 特性/抗性/buff 时要联动改 `traitMultiplier`/`resMultiplier`/`buffMultiplier`。
- **线上 BP 自动匹配无房间码**：先来的当 A、后来的当 B，服务器单局在内存 `MATCHES` 存 moves/used，客户端轮询（带 `?side=`）兼作心跳。
- **掉线判据 15 秒**：`lastSeenA`/`lastSeenB` 各自独立计时，超 15 秒清房；客户端 sessionStorage 记房间号实现刷新重连。
- **账号身份用 localStorage clientId**：`bp_client_id`/`bp_profile` 都存 localStorage，版本更新只覆盖前端文件、不动 localStorage，所以账号/战绩不丢。
- **热更新用 File System Access API**：目录句柄存 IndexedDB 复用，无需每次重选目录。

## 5. 下次从哪里继续

1. 补 2 体力奶妈的手动拖拽「复制到第二队」交互（见待办 1）。
2. 更新 `tests/ui.test.js` 适配新规则（见待办 3）。
3. 等有真实人工分数后，启用并测试权重学习。
4. 之后每次发版记得：改 `app.js` 的 `APP_VERSION` + `version.json` 两处 → `node scripts/build_zip.js` 打包 → git push → scp 上传 `猫娘bp.zip` + `version.json` 到服务器并重启服务。

## 6. 关键地址速查

- **GitHub 仓库**：`https://github.com/imokkon/-bp`（owner imokkon，仓库名 `-bp`，分支 main）。
- **云服务器**：`your.server.example:18080`（SSH root，密码在记忆系统「猫娘杯BP模拟器服务器访问」）。
- **服务器数据**：`/opt/your_app/data/team_scores.csv`（队伍分数）、`bp_records.json`（BP 记录）、`users.json`（用户昵称/头像/胜场/负场）。
- **热更新文件**：`/opt/your_app/bp.zip`（更新包）、`/opt/your_app/version.json`（最新版本号）。
- **本地项目**：`<local_path>`（根目录即本体，启动器 `bp模拟.html` 在根目录，`js/`、`css/`、`assets/` 同层）。
