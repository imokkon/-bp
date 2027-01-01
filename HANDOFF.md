# 交接说明（给下一个接手的人 / 新会话看）

> ⚠️ **铁律：每次改动 / 发版后，必须同步更新本文件**（版本号、当前状态、待办、已知问题），并 git push。两台设备都要按这条走，不要只改代码不更新交接——否则另一边会基于过时信息接着干。
>
> 交接文件：记录项目**当前状态、没做完的事、已知问题、下次从哪继续**。
> 技术细节看 `ARCHITECTURE.md`，用法看 `README.md`，服务器/git 地址在本文件末尾。

## 1. 当前状态（截至 2027-01-01）

- **版本**：`0.30`（0.01/0.02 递进制）。产品名「猫娘BP 模拟器」，仓库 `https://github.com/imokkon/-bp`（main 分支）。
  - 0.10（另一台设备）修复热更新时安装目录被改名/移动导致 `NotFoundError`：自动清除失效目录句柄并提示重新选目录。
  - 0.11 线上匹配后先手/后手自选 + 掷骰子；0.12 仓库排布清理 + 指引通俗化 + 应用内帮助页更新。
  - 0.13（另一台设备合并）version.json 加 `note` 公告字段 + 更新横幅手动下载 `bp.zip` 按钮 + `/bp.zip` 下载响应头。
  - 0.14 用内置 363 支队伍分数表完成首轮角色基础权重（base）重训：加权岭回归（λ=1、默认 4000 分队伍权重 0.2、高置信队 1.5、5 折交叉验证），验证集 R²=0.522 / RMSE=1.014 万 DPS；主C识别准确率 87.9% → 89.8%；52 名角色 base 已写回 js/data.js。新增 `scripts/train_ai_weights.js` 与 `tests/train_weights.test.js`。
  - 0.15 环境/算分口径重做（详见 `ENVIRONMENT.md`）：高抗按材料 40%（逆抗 0.75，不再 0.5）；保守加权抗性（单C只主C、双C按实测占比/65-35、核心奶妈不当主C、千咲/穗穗/达妮娅自身无视不外溢、菲比全队减抗）；四 Buff 按伤害占比折减公式（43 至少 1.20，44/45/46 按 C 口径）；接入 `RAW.team_env`（363 队成员/技能/声骸/聚爆占比 + 角色增益倍率，来自 240 份 wuwacalc 明细与原型映射）；接入 `nt20.roles` 13 条角色增益估算；双下一位拐冲突 0.88 折扣；AI 候选排序使用环境校正 `_pickDps`；非法/未收录队固定中性 2500 不乘环境且禁止上传正常分数；修正莉莉 unison、清宵/陆·赫斯 pojun、4 个误标 electro、丽贝卡 negative、长离/灯灯 is_main；新增 `ENVIRONMENT.md`。`矩阵信息.jpeg` 是旧 cycle9+新角色表混合图，不采用。
  - 0.16 公开文档与仓库脱敏：移除 README/使用说明/server README/ARCHITECTURE/HANDOFF/应用内提示里的真实服务器 IP、SSH 用户名、密钥路径、本机目录与代理路径；真实部署信息移到本地 `DEPLOY.local.md`（已 gitignore，不入库）；`app.js` 统一读取 `Cloud.DEFAULT_BASE` 且错误提示不再暴露 IP/代理工具；`tests/ui.test.js` 动态读取 `DEFAULT_BASE`；runtime 仅 `js/cloud.js` 保留客户端必需的默认地址（不可当秘密，安全靠服务端 SSH/防火墙/鉴权）。随后重写 git 历史：清理旧提交中的临时 Chrome 配置/profile 与历史部署敏感信息，提交作者统一为 imokkon 与 玉玉（`yuyu-bp@users.noreply.github.com`），移除所有 Claude 署名。
  - 0.17 模式入口重整为 PVE / 练习模式 / PVP / PVP（计时版），EVE（原 AI vs AI）从 UI/代码/存储/文档清理；新增完全独立的限时 PVP（`/api/timed/*` + 前端 `timedpvp` 状态机），与旧 `/api/match/*` 隔离：每步 60 秒、轮到即计时、操作/无效点击/轮询不重置、同一方连续步各自独立 60 秒、到 0 后有 1 秒网络宽限（只接受归零前发出的手动请求）后随机自动落子（auto/timeout 标记、日志显示超时自动）、掉线 TTL 180 秒且自动落子不刷新心跳；撤回/重开成功重置完整 60 秒，当前过 deadline 或撤回范围含自动落子/出现过自动落子后重开会被拒绝；倒计时用服务器 remainingMs + 本地 100ms 递减 + 320ms 轮询校正，旧同 seq 迟到响应不会复活计时；客户端 move 带 stepIndex 防同侧迟到误落；跨模式切换统一关闭另一套房间/轮询；连续第二局保存按钮/输入复位；timedpvp 记录保留 auto/timeout 标记。本地隔离测试版：`猫娘bp-限时PVP测试版.zip`（output/isolated_timed_pvp，本地 18190/18191/18192，15 项里程碑全过）。
  - 0.18 限时倒计时从顶部状态卡移到「角色池」标题右侧（选角色处）；修复默认 4000/3500 占位队被本期角色强化放大导致的 AI 优先级虚高：`conf='default'` 的队伍不叠加角色增益倍率，`_pickDps` 乘 0.85 置信折扣、候选计数按 0.2 计（忌炎 base 仍为 4.521，不再进 AI 前五/候选前 14）。老版本统一归档到工作目录 `老版本/`（v0.15 副本、0.18 解压副本、旧隔离测试版、v0.07 旧包；已 gitignore）；根目录只保留当前 `猫娘bp.zip` 与 `本地双开特供版/`。
  - 0.19 AI 胜率前五选去重：前几步连续 BAN 时贪心补完会让多个高优先角色胜率完全相同（都会在后续 BAN 被禁完）；rankMoves 在候选里存在 ≥N 个不同胜率时优先展示不同胜率代表，1ban/2ban 前五不再五个一样。
  - 0.20 不合法/未收录兜底队默认分从 3000 改为 2500（`valid:true, weak:true, source:'invalid'`，不吃环境乘数）；举报「队伍很猎奇」仍按 3000 分处理，两者区分不变。
  - 0.30（本次）正式版「队伍分数上传 → 人工队分数」列表改为按主C分组默认折叠，点击标题（支持键盘 Enter/Space）单个展开/收起；新增按主C/队员中文名、拼音、首字母搜索框，全部展开/全部收起按钮，分组计数/摘要，搜索时匹配组默认展开并保留手动展开状态；补“安娜”拼音映射、aria-label/摘要播报、异常覆盖数据判空与原型键保护，上传成功仅对未手动设置过的分组自动展开；同时同步正式版模型举报矫正/预测分 finalOnly 精确口径修复（`js/model.js`）与正式版预测分测试喵。
  - 0.29 AI 强度升级：换成 31 万条 2-ply 数据训练的 deep2ply_v2_big 权重；求解器改为 HybridLateExact（中前期 PUCT128 blend0.5 + 标准终局；剩余动作 ≤4 时切 αβ 迭代加深精确 minimax / 500k 叶子预算）；实测该组合对旧 BPBot 40 局 38 胜 2 负（95.0%），求解器阶段二对 r7 440 局 70.45% 显著提升；内测版/正式版前后端联调通过；0.28 的分数口径铁律保留。旧 0.28 内容保留如下：
  - 0.28分数口径铁律：实测上传分数永远按最终分原样使用，不被 Buff/抗性/特性/角色强化/0.75 等任何系数修改；用实测分训练的预测分（Ridge default 占位预测）同样固定最终分口径、不乘环境；只有由拉表 DPS 推导预测分的队伍才允许在 _ensureWaveDps/teamWaveDps 中乘环境因子；Ridge 预测器已用最新 27 支实测重训（252→251 支未实测 default 占位，均值约 4680，clamp 3500–6500，CV 与置换检验 p=0.005），并核查实测 6500 分/预测 default/3000 兜底 wave 倍率均=1，普通拉表 DPS 队仍正常吃环境。旧 0.27 内容保留如下：
  - 0.27BP 记录命名：结果页新增「记录名称」输入框（留空自动命名），自动命名为「序号 · 选手A vs 选手B」，序号从 1 开始递增（online/timedpvp 用昵称，human 用本地资料昵称 vs AI，pvp 用玩家A/玩家B）；BP 记录列表显示记录名并支持直接编辑改名，旧记录无 name 时按创建时间顺序显示兼容的「序号 · 选手A vs 选手B」；storage.sanitizeRecord 保留 name，导出/导入/云端 merge 不丢名称；同时修正 base 权重训练：改用最新 27 支实测 + measuredWeight=5 + 按实测覆盖度 cov/(cov+2) 向旧 0.25 基线收缩（相里要 3.288、露西 7.628、安娜 8.050、绯雪 8.313、未实测角色不再被岭回归拉偏）；移除未经验证的选手经验硬规则（后手 ban 爱弥斯先验、仇远封顶 4500、琳奈+莫宁 ×1.08）；v2 模型按修正环境重训 r7（本地 20 对 sanity 80%），记录命名/权重/模型一并发布。旧 0.26 内容保留如下：
  - 0.26四形态主角/奶妈/实测预测/从零版神经网络+求解器 AI：漂泊者拆为导电/气动/衍射/湮灭四形态（共享 1 体力，两边可选不同形态，同形态全局唯一）；已下架 7 角色从规则/选人/AI 彻底过滤；所有奶妈/治疗角色（含尤诺/布兰特/气动漂泊者）一律不能当主C，全奶妈队判 no-main 无效，输出核/主C识别同步修正；未收录/非法队伍兜底由 2500/3500 统一改为 3000 分；同步云端最新 27 支人工实测（实测直接作为最终分，如嘉贝莉娜/安娜/露帕=6500，不再被环境二次放大）；252 支未实测 default 占位队用 Ridge 预测器填入预测最终分（clamp 3500–6500，非实测 high/normal 拉表值不动）；经验软规则：仇远非西格莉卡/非嘉贝莉娜+仇远+弗洛洛最终分封顶约4500、琳奈+莫宁×1.08、后手 B ban 优先爱弥斯；从零版 v2 神经网络（MLP 256/192/128，55 人×359维）+ PUCT 求解器（128 迭代，未收录队 AI 侧 0.5 惩罚、NN/exact 叶子 blend）接入 `js/v2/` 与内嵌权重，AI 失败回退旧 BPBot；修复云端空 source/默认覆盖合并/override key 排序/权重变更重建队表等；正式版环境独立种子对新 AI 对旧 BPBot 200 局 90% 胜率；本地内测版对照 200 局 89.5% 喵。
  - 0.25人工队分数自动备份：云端 `server/team_scores_server.py` 每次 `/api/team_scores` 保存后及服务启动时，自动把当前 `team_scores.csv` 复制到 `data/backups/team_scores/team_scores_YYYYMMDD_HHMMSS_mmm.csv`，内容与最新快照相同则跳过，默认滚动保留最近 200 份（`BP_TEAM_SCORES_BACKUP_KEEP` 可调），备份异常只记日志不影响上传；本地新增 `scripts/backup_team_scores.js`（只 GET 云端 CSV，写入 `分数表留档/人工队分数/` 时间戳文件并刷新 `output/server_team_scores_latest.csv`，相同内容去重复用最新快照），`scripts/build_zip.js` 打包前自动调用（失败不阻塞，`BP_SKIP_BACKUP=1` 可跳过）；新增 `tests/backup.test.js` 2 项测试（服务端 KEEP 裁剪/去重/内容一致 + 本地脚本快照/去重/latest），全套 117 项通过；线上已立即补一份当前 8 支人工队快照。备份文件含玩家上传的全部人工队分数，不提交 git（`分数表留档/` 已 gitignore，`output/` 已 gitignore）。
  - 0.24 BP 记录展开界面改为 BP 主界面风格并突出选取顺序：上方渲染 A/B 两个 `side-board` 棋盘（各 BAN 4 槽 + PICK 9 槽，复用主 BP 界面的头像槽样式，按各自禁选顺序排列）；下方新增「禁选顺序」26 步网格，按历史 actionIndex 排序逐步显示步号、A/B 方、禁/选、角色头像和名字（超时自动步标注「自动」）；旧记录缺 `history` 时按当前 `Rules.DRAFT_ACTIONS` 顺序与 bans/picks 数组回退重建 26 步；原三队阵容与每队分数/实测标记移入可折叠的「三队阵容与分数」`<details>`，不再占据主展开视图。UI 测试同步改为断言 2 个 BP 棋盘、8 个 BAN 槽、18 个 PICK 槽、26 步顺序逐一匹配 history、旧记录 26 步重建与三队折叠内容，仍为 22/22，全套 115 项通过。
  - 0.23 BP 记录支持点开查看阵容详情（初版为 BAN 头像 + 三队卡片，0.24 已调整为 BP 界面）：每条记录新增「展开阵容/收起阵容」按钮，点击记录标题或正文也可展开/收起（支持键盘 Enter/Space）；展开后展示双方各 4 个 BAN 头像、A/B 各自 T1/T2/T3 三支队伍的角色头像与每队分数（含手动实测分标记）、总分、清完轮次/末波剩余、备注与上传/靠谱状态；旧记录缺少 `assignmentA/B` 时自动用当前模型按 picks 回退补全，无 picks 时安全降级；展开状态在重新渲染后保持，勾选靠谱/上传分数/备注输入不会误触展开；删除记录清理展开状态。新增 UI 测试 1 项（`tests/ui.test.js` 22/22），全套 115 项通过。
  - 0.22 PVE 人机对战新增「训练计时」：角色池右上角显示每步 60 秒倒计时（绿色训练计时胶囊），仅对玩家的回合计时；同一人类步重复渲染不重置，进入下一个玩家回合/撤回/重开/我方后手首个回合重新计时；剩余 ≤5 秒变红提醒，到 0 后显示「超时 +X 秒（仅计时）」并继续累计，不禁用角色池、不自动选人、不判负；切到练习模式/线上/限时 PVP/结算/返回设置都会清空隐藏（与限时 PVP 的服务器倒计时状态完全隔离，不影响任何线上逻辑）。新增 UI 测试 1 项（`tests/ui.test.js` 21/21），全套 114 项通过。
  - 0.21 修复自由上传队伍分数限制：任意 3 名不同角色组合（包括未收录的安可/锁暝等）都可以在「队伍分数上传」上传实测分，上传后模型动态创建 `conf:'manual'` 队伍并按上传分参与评分；手动单队上传、本局结算分数上传、BP 记录逐队分数上传全部放开；被举报「队伍不可能」拉黑的队伍仍排除（黑名单优先）；内置角色基础权重用 363 支内置队伍 + 云端实测上传覆盖（目前 `守岸人|尤诺|景燃` 9.992/5700 分）经 `scripts/train_ai_weights.js --team-scores=... --apply` 重训并写回 `js/data.js`（景燃 6.88→6.9、尤诺 5.602→5.612、守岸人 4.928→4.935 等小幅变化，CV R² 0.521）；修复列表对未收录上传行显示「上传分已忽略」的问题。
- **规则**：各禁 4 选 9（26 步蛇形）；漂泊者四形态（导电/气动/衍射/湮灭，共享 1 体力：同一方三队最多上场 1 个形态，两边可选不同形态但同形态不可重复）；2 体力通奶（白芷/维里奈/守岸人/卜灵/莫宁/穗穗）可进两队；奶妈不能当主C；未收录兜底 3000 分。蛇形顺序（A/B 为游戏最终 side）：
  `1A禁 2B禁 3A禁 4B禁 5A选 6B选 7B选 8A选 9A选 10B选 11B选 12A选 13A选 14B选 15B禁 16A禁 17A禁 18B禁 19B选 20A选 21A选 22B选 23B选 24A选 25A选 26B选`。
- **矩阵**：S3P1（第10期），BOSS 无常凶鹭/海维夏/飞廉之猩/天演溯心/矩阵奇藏，胜率斜率 k=4。
- **队伍库**：合法队伍 + 应用黑名单；未收录/不合法组合默认 3000 分弱队（`valid:true, weak:true, source:'invalid'`，全奶妈/双主角/黑名单 `valid:false`）；未实测 default 占位队由 Ridge 模型填预测分；27 支实测覆盖按最终分直接使用；任意 3 人组合上传实测分后动态加入有效队伍并按上传分计算（黑名单仍优先）。
- **线上双人 BP（0.11 新增先手/后手自选）**：
  - 房间 phase：`waiting`（等对手）→ `picking`（双方选边）→ `playing`（26 步禁选）→ `finished`。
  - 座位 A（先来）/ B（后来）与游戏 side 解耦：`prefA/prefB`（first/second）+ `diceA/diceB` + `sideOfA/sideOfB`。
  - `POST /api/match/{id}/pref {seat, pref}`：两人都提交后结算；选不同直接分边（先手=side A，后手=side B）；选相同则各掷 `secrets.randbelow(100)+1` 的 1~100 骰子，**点数大的当后手（side B）、小的当先手（side A）**，平局自动重掷直到不同。
  - `match_public` 返回 `phase/prefA/prefB/diceA/diceB/sideOfA/sideOfB` 与查看者 `seat`/`side`；`match_move` 按最终 side 校验轮次；`finish` 按最终 side 映射到座位记胜场。
  - 客户端在 picking 弹 `#side-pick-modal`（先手/后手两按钮），提交后显示等待对方；结算后关弹窗，在 `#side-result` 显示「你选X，对方选Y → 掷骰子：你 n / 对方 m → 你先手/后手」或「直接分边」。
  - 选边阶段可取消（`/cancel` 允许 picking 房间，参与者校验）；掉线沿用 60 秒心跳 + 后台清理；选边阶段拒绝 move/undo/restart。
- **线上其它**：自动匹配无房间码；落子乐观更新 + 1.2s 轮询同步；支持撤回（撤到自己最后一手之前）/重开/强制关闭；断线不自动重连。clientId + 昵称/头像存 localStorage，服务器 `users.json` 记胜负。
- **PVP（计时版，0.17）**：独立 `TIMED_MATCHES/TIMED_LOCK/TIMED_TURN_MS=60000/TIMED_GRACE_MS=1000/TIMED_TTL_SEC=180`、后台 50ms worker、`/api/timed/*`；旧 online 代码零改动；客户端独立 `timedMatch/timedSeat/timedSide/timedClock/...` 与 `startTimedPvp/_pollTimedMatch/_beginTimedGame/timedMove/timedUndo/timedRestart/timedFinish/_renderTimedTimer`；`#timed-timer` 只在 timedpvp playing 显示；旧 EVE(aivai) 从 storage 归一化也已清理（旧记录降级 human）。
- **热更新**：`/version.json` 检测，`/update/manifest.json` + `/update/*` 12 路并发下载覆盖（File System Access API + IndexedDB 目录句柄）；目录改名/移动导致句柄失效时自动清句柄并提示重新选择；服务端 zip 缓存按 (mtime_ns,size,ino) 失效，manifest 带 files/sizes/sha256/version。
- **性能优化**：model.js 预计算/缓存 teamWaveDps、`_relayTotalFast`、picks 3D 缓存、quickPoolScore 记忆化、pickPriorityBatch、charBestDps；ai.js 规划式选人 `_planFor`/`_planLegalTargets`、rankMoves 局面缓存；app.js `_orderedRoster` 缓存、renderPool 原地更新、按需渲染 tab、estimateCurrentProbA 缓存，保留异步 `_renderTop5` 与听牌高亮。
- **测试**（全部使用本地临时端口/临时数据目录，不碰生产）：
  - `node tests/engine.test.js` 10/10
  - `node tests/train_manual.test.js` 7/7
  - `node tests/train_weights.test.js` 6/6
  - `node tests/ui.test.js` 22/22
  - `node tests/online_flow.test.js` 30/30
  - `node tests/online_cancel.test.js` 6/6
  - `node tests/online_side.test.js` 8/8（①选不同 ②选相同大的后手 ③平局重掷 ④掉线/取消 ⑤完整匹配→选边→26步→结算 ⑥⑦客户端选边 UI/骰子结果显示 ⑧选边阶段取消）
  - `node tests/timed_server.test.js` 8/8（限时服务端计时/宽限/自动随机/撤回重开/TTL/迟到请求/隔离）
  - `node tests/timed_pvp.test.js` 13/13（限时客户端匹配/选边/倒计时/超时/撤回重开/跨模式/结算/重连）
  - `node tests/hot_update.test.js` 5/5
  - 0.21 全套共 113 项通过；0.22 全套共 114 项通过；0.23 全套共 115 项通过；0.24 全套共 115 项通过；0.25 全套共 117 项通过。0.26 新增 v2 test.js 6/6；旧测试中依赖旧 59 人名单/旧漂泊者/2500 规则的断言待同步更新（engine/train_weights/ui 部分 FAIL，online/timed/backup/hot_update 通过）。

- **0.26 已部署线上（2026-12-30）**：生产服务器已更新 bp.zip/version.json/team_scores_server.py，wuwa-bp active，/health ok，/version.json=0.26，/bp.zip 200喵。
- **0.30 已部署线上（2027-01-01）**：生产服务器已更新 bp.zip/version.json，wuwa-bp active，/health ok，/version.json=0.30，/update/manifest.json version=0.30（70 个文件，含 js/app.js/bp模拟.html/css/style.css），/bp.zip 200喵。
- **0.26 AI 验证**：正式版环境（59人/旧规则+最新27实测）从零重训 v2 模型，对正式版 BPBot 200 局 180 胜 19 负 1 平（90.0%）；本地内测版环境（55人/四形态+3000+Ridge）200 局 179 胜 21 负（89.5%）。3 个智能体报告在 ai_lab/v2 与 ai_lab/v2_prod 本地实验目录（不提交）喵。

- **分数口径铁律（0.28，必须遵守）**：① 实测分数=最终分，禁止再给实测队乘任何系数/环境/校准；② 从实测分直接预测的分数（Ridge 等）也是最终分，禁止再乘环境；③ 环境/Buff/抗性/角色强化只允许用于“由 DPS 推导分数”的预测路径，目的仅是让 DPS 预测更接近实测；④ 未收录兜底仍是固定 3000 最终分；新增预测模型优先用实测分数作为标签/锚点，而不是只用 DPS 推导。

## 2. 待办

1. **实测分上传/分数推测流程（0.21 已放开任意队伍上传，完整 schema 待做）**：上传时区分「实测结算分 / 0+1 DPS」与场景（单队120s/三队接力/整局），记录赛季/期数/BOSS/Buff/R1-R3/顺序/备注等环境元数据；原始观测与标准化强度分开存；按「实测 > 高可信拉表 > 推测 > 默认4000/3500 > 未收录2500」优先级；推测层用同主C换辅助/奶妈的先验收缩模型；环境层统一投影（不二次乘算）；积累 30～50 支实测后拿先验+实测做加权回归重训并留验证集；界面显示实测/推测/拉表/默认来源与置信度；保存记录目前仍可能在手动填分时自动调用 `uploadCurrentScores`，后续按新 schema 重做。
2. **环境模型后续数据缺口**：R2/R3（nt20 200–209）未建模；恒谐·偏移当前无角色可触发；无常/海维夏/飞廉部分机制文本待实机复核；天演溯心 nanoka base_stats 字段异常；安娜无角色资料；元素级精确伤害占比缺失（team_env 为映射近似）；13 条角色增益会放大默认 4000 占位队，等实测分替换；丽贝卡额外疲劳未进入 BP 次数。
3. **2 体力奶妈手动拖拽复用**：手动 `moveChar` 是移动不是复制，奶妈进队后缺「复制到另一队」按钮（池子给两个头像可复用，进队后没有第二个头像）。
4. **权重二次训练（持续）**：0.14 已用内置 363 支队伍分数表完成第一轮 base 权重重训；0.21 已支持 `scripts/train_ai_weights.js --team-scores=<云端CSV> --apply` 把云端实测上传覆盖纳入岭回归并写回 `js/data.js`（当前仅 1 支实测覆盖，变化较小）；等人工实测分够后重复跑并留验证集。`f2/f3` 未参与模型计算。
5. **文档/版本同步**：任何改动后更新本文件、ENVIRONMENT.md；发版改 `app.js` 的 `APP_VERSION` + `version.json` 两处。
6. **限时 PVP 已知边界**：掉线清理 TTL 180 秒（保证先按步自动落子）；旧 `/api/match/*` 与 timed 接口都不校验调用者身份（只按 side，属旧设计遗留）；第三方 GET 带 side 可刷新心跳；服务端公开状态锁内读 users.json 有优化空间；`server/README.md` / `ARCHITECTURE.md` 已同步 timed 接口。
7. **可选后续**：`猫娘bp.zip` 长期可考虑改走 GitHub Release；`HANDOFF.md`/`ARCHITECTURE.md` 偏内部文档；`assets/avatars` 有 7 个已下架角色头像仍被 data.js 引用（发布包已自动排除）。

## 3. 已知问题 / 风险

- **GitHub 访问**：直连可能超时/被重置；本机代理配置见私密 `DEPLOY.local.md`（不入库），使用时注意不要把代理配置写进公开文档。访问云端服务器时不要走系统代理（curl 用 `--noproxy '*'`）。
- **服务器访问（脱敏）**：真实服务器 IP/端口、SSH 用户与密钥、部署目录、systemd 服务名和部署命令统一记在本地 `DEPLOY.local.md`（已 gitignore，绝不提交）；公开文档只保留通用流程与占位符。客户端直连地址在 `js/cloud.js` 的 `DEFAULT_BASE`，是公开配置而非秘密，安全防护靠 SSH 仅密钥登录/限制来源/安全组/HTTPS/鉴权。
- **历史提交提示**：脱敏只改了最新文件，旧 git 提交里仍包含旧文档的地址与 SSH 用户名；如担心请轮换 SSH 密钥、限制 SSH 来源/端口；是否需要重写 git 历史需单独确认。
- **file:// 下 localStorage 跨目录共享**：Chrome 所有 file:// 页面共用一个 localStorage（同一个 `bp_client_id`），自测双人线上需两个不同浏览器/用户配置，否则提示「不能和自己对战」。
- **本地目录约定**：下载/人工队分数按 v0.01 递增存到本地分数档案目录，预测总表 CSV 放工作目录根；不要往 C 盘塞文件（具体本地路径见 `DEPLOY.local.md`）。

## 4. 关键决策记录

- **不合法队伍默认 2500 分 + 任意队伍可上传（0.21 变更）**：未收录/定位不合规的组合未上传时是 2500 分弱队（`valid:true, weak:true`）；任意 3 名不同角色上传实测分后动态创建 `source:'手动上传分数…', conf:'manual'` 的有效队伍并按上传分计算；被举报「队伍不可能」拉黑的队伍仍排除（黑名单优先）。
- **重连已移除**：`_tryReconnectOnline` 不再自动调用；服务器 clientId 回查保留（防同 clientId 占两房）。
- **掉线判据 60 秒 + 后台清理线程**，轮询带 clientId/side 即心跳。
- **乐观更新**：`onlineMove` 先本地 apply 再 POST；轮询遇到在途请求不覆盖本地，失败回滚重建。
- **选边规则**：先手/后手自选；冲突掷骰子，大的后手（side B）、小的先手（side A）；平局服务器重掷。
- **禁选槽位数从 data.js 推导**，避免硬编码漂移。
- **版本号**：`0.01/0.02` 递增；0.10 热更新目录句柄修复，0.11 线上选边，当前 0.12 仓库清理/文档通俗化。
- **仓库清理（0.12）**：删除重复 `猫娘1.png` 与旧参考截图 `矩阵怪R1/R2.png`、`矩阵环境.png`；`预测队伍分数总表.csv` 改为本地保留、`.gitignore` 忽略、不再入仓；保留 `猫娘bp.zip`、`bp流程图.png`。
- **环境重做（0.15）**：抗性口径采用 wuwacalc 材料高抗40%/普通20%（逆抗0.75，无视0.85）；保守输出核与占比（单C取主C、双C实测或65/35、2体力通奶不当输出核、混合治疗尤诺/布兰特例外）；`team_env` 来自 wuwacalc 240 明细聚合（64精确队+映射+原型，记录在 RAW.team_env）；四 Buff 用 C 折减公式（30s 按0.85、护盾2s按0.10）；角色强化按成员/类型占比估算；双下一位拐冲突0.88；非法队固定2500且禁传正常分。`矩阵信息.jpeg` 判定为旧 cycle9 + 新角色表混合图，不采用；当前以 `raw/nanoka/nt20_4.0.3.json` 为准。
- **权重训练（0.14）**：用 `RAW.valid_teams` 做加权岭回归（`team_dps ≈ intercept + Σ 角色贡献`），目标权重 0.2（默认 4000 队伍）/1（普通）/1.5（高置信），λ=1；学到的角色贡献按旧 base 的均值/标准差映射回 [1.5,16] 写回 `RAW.weights[name].base`。测试：新权重 AI 对旧权重 AI 的 2 局定点对局均获胜（仅抽样验证，不作严格强度结论）。等人工分够后需重新训练覆盖。

## 5. 发版 / 部署流程

1. 改 `js/app.js` 的 `APP_VERSION` + `version.json`（保持一致），跑全套测试（测试临时目录放工作目录 `output/tmp`，不占 C 盘）。
2. `node scripts/build_zip.js` 生成 `output/build_staging`（会自动先拉一份云端人工队分数到 `分数表留档/人工队分数/`；失败不阻塞），再用 PowerShell `Compress-Archive -Path output\build_staging\* -DestinationPath 猫娘bp.zip -Force` 打根目录 `猫娘bp.zip`。
3. 更新 `HANDOFF.md` / `ENVIRONMENT.md`（如有口径变化），git commit + push；拉取前先 fetch/rebase，避免覆盖另一台设备的提交。
4. 按本地 `DEPLOY.local.md` 的私密配置部署（脚本有改动时也要传 `team_scores_server.py`；上传 zip/version，必要时重启服务），并用 `/health`、`/version.json`、`/update/manifest.json` 验证。

## 6. 关键地址速查

- **GitHub**：`https://github.com/imokkon/-bp`（owner imokkon，仓库 `-bp`，分支 main）。
- **云服务器/SSH/部署目录/生产数据/热更新文件/本机代理**：见本地私密 `DEPLOY.local.md`（gitignored，不在公开仓库记录）。
