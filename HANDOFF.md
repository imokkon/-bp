# 交接说明（给下一个接手的人 / 新会话看）

> ⚠️ **铁律：每次改动 / 发版后，必须同步更新本文件**（版本号、当前状态、待办、已知问题），并 git push。两台设备都要按这条走，不要只改代码不更新交接——否则另一边会基于过时信息接着干。
>
> 交接文件：记录项目**当前状态、没做完的事、已知问题、下次从哪继续**。
> 技术细节看 `ARCHITECTURE.md`，用法看 `README.md`，服务器/git 地址在本文件末尾。

## 1. 当前状态（截至 2026-12-24）

- **版本**：`0.15`（0.01/0.02 递进制）。产品名「猫娘BP 模拟器」，仓库 `https://github.com/imokkon/-bp`（main 分支）。
  - 0.10（另一台设备）修复热更新时安装目录被改名/移动导致 `NotFoundError`：自动清除失效目录句柄并提示重新选目录。
  - 0.11 线上匹配后先手/后手自选 + 掷骰子；0.12 仓库排布清理 + 指引通俗化 + 应用内帮助页更新。
  - 0.13（另一台设备合并）version.json 加 `note` 公告字段 + 更新横幅手动下载 `bp.zip` 按钮 + `/bp.zip` 下载响应头。
  - 0.14 用内置 363 支队伍分数表完成首轮角色基础权重（base）重训：加权岭回归（λ=1、默认 4000 分队伍权重 0.2、高置信队 1.5、5 折交叉验证），验证集 R²=0.522 / RMSE=1.014 万 DPS；主C识别准确率 87.9% → 89.8%；52 名角色 base 已写回 js/data.js。新增 `scripts/train_ai_weights.js` 与 `tests/train_weights.test.js`。
  - 0.15（本次）环境/算分口径重做（详见 `ENVIRONMENT.md`）：高抗按材料 40%（逆抗 0.75，不再 0.5）；保守加权抗性（单C只主C、双C按实测占比/65-35、核心奶妈不当主C、千咲/穗穗/达妮娅自身无视不外溢、菲比全队减抗）；四 Buff 按伤害占比折减公式（43 至少 1.20，44/45/46 按 C 口径）；接入 `RAW.team_env`（363 队成员/技能/声骸/聚爆占比 + 角色增益倍率，来自 240 份 wuwacalc 明细与原型映射）；接入 `nt20.roles` 13 条角色增益估算；双下一位拐冲突 0.88 折扣；AI 候选排序使用环境校正 `_pickDps`；非法/未收录队固定中性 3000 不乘环境且禁止上传正常分数；修正莉莉 unison、清宵/陆·赫斯 pojun、4 个误标 electro、丽贝卡 negative、长离/灯灯 is_main；新增 `ENVIRONMENT.md`。`矩阵信息.jpeg` 是旧 cycle9+新角色表混合图，不采用。
- **规则**：各禁 4 选 9（26 步蛇形），2 体力通奶（白芷/维里奈/守岸人/卜灵/莫宁/穗穗）可进两队。蛇形顺序（A/B 为游戏最终 side）：
  `1A禁 2B禁 3A禁 4B禁 5A选 6B选 7B选 8A选 9A选 10B选 11B选 12A选 13A选 14B选 15B禁 16A禁 17A禁 18B禁 19B选 20A选 21A选 22B选 23B选 24A选 25A选 26B选`。
- **矩阵**：S3P1（第10期），BOSS 无常凶鹭/海维夏/飞廉之猩/天演溯心/矩阵奇藏，胜率斜率 k=4。
- **队伍库**：合法队伍 + 应用黑名单；不合法/未收录组合默认 3000 分弱队（`valid:true, weak:true, source:'invalid'`），只有被举报「不可能」拉黑才 `valid:false`。
- **线上双人 BP（0.11 新增先手/后手自选）**：
  - 房间 phase：`waiting`（等对手）→ `picking`（双方选边）→ `playing`（26 步禁选）→ `finished`。
  - 座位 A（先来）/ B（后来）与游戏 side 解耦：`prefA/prefB`（first/second）+ `diceA/diceB` + `sideOfA/sideOfB`。
  - `POST /api/match/{id}/pref {seat, pref}`：两人都提交后结算；选不同直接分边（先手=side A，后手=side B）；选相同则各掷 `secrets.randbelow(100)+1` 的 1~100 骰子，**点数大的当后手（side B）、小的当先手（side A）**，平局自动重掷直到不同。
  - `match_public` 返回 `phase/prefA/prefB/diceA/diceB/sideOfA/sideOfB` 与查看者 `seat`/`side`；`match_move` 按最终 side 校验轮次；`finish` 按最终 side 映射到座位记胜场。
  - 客户端在 picking 弹 `#side-pick-modal`（先手/后手两按钮），提交后显示等待对方；结算后关弹窗，在 `#side-result` 显示「你选X，对方选Y → 掷骰子：你 n / 对方 m → 你先手/后手」或「直接分边」。
  - 选边阶段可取消（`/cancel` 允许 picking 房间，参与者校验）；掉线沿用 60 秒心跳 + 后台清理；选边阶段拒绝 move/undo/restart。
- **线上其它**：自动匹配无房间码；落子乐观更新 + 1.2s 轮询同步；支持撤回（撤到自己最后一手之前）/重开/强制关闭；断线不自动重连。clientId + 昵称/头像存 localStorage，服务器 `users.json` 记胜负。
- **热更新**：`/version.json` 检测，`/update/manifest.json` + `/update/*` 12 路并发下载覆盖（File System Access API + IndexedDB 目录句柄）；目录改名/移动导致句柄失效时自动清句柄并提示重新选择；服务端 zip 缓存按 (mtime_ns,size,ino) 失效，manifest 带 files/sizes/sha256/version。
- **性能优化**：model.js 预计算/缓存 teamWaveDps、`_relayTotalFast`、picks 3D 缓存、quickPoolScore 记忆化、pickPriorityBatch、charBestDps；ai.js 规划式选人 `_planFor`/`_planLegalTargets`、rankMoves 局面缓存；app.js `_orderedRoster` 缓存、renderPool 原地更新、按需渲染 tab、estimateCurrentProbA 缓存，保留异步 `_renderTop5` 与听牌高亮。
- **测试**（全部使用本地临时端口/临时数据目录，不碰生产）：
  - `node tests/engine.test.js` 9/9
  - `node tests/train_manual.test.js` 7/7
  - `node tests/train_weights.test.js` 5/5
  - `node tests/ui.test.js` 20/20
  - `node tests/online_flow.test.js` 30/30
  - `node tests/online_cancel.test.js` 6/6
  - `node tests/online_side.test.js` 8/8（①选不同 ②选相同大的后手 ③平局重掷 ④掉线/取消 ⑤完整匹配→选边→26步→结算 ⑥⑦客户端选边 UI/骰子结果显示 ⑧选边阶段取消）
  - `node tests/hot_update.test.js` 5/5

## 2. 待办

1. **实测分上传/分数推测流程（设计已想好，待实现）**：上传时区分「实测结算分 / 0+1 DPS」与场景（单队120s/三队接力/整局），记录赛季/期数/BOSS/Buff/R1-R3/顺序/备注等环境元数据；原始观测与标准化强度分开存；按「实测 > 高可信拉表 > 推测 > 默认4000/3500 > 未收录3000」优先级；推测层用同主C换辅助/奶妈的带先验收缩模型；环境层统一投影（不二次乘算）；积累 30～50 支实测后拿先验+实测做加权回归重训并留验证集；界面显示实测/推测/拉表/默认来源与置信度；保存记录只上传手动填写分数，禁止自动上传模拟分（当前 `uploadCurrentScores` 仍有该问题，待按新 schema 重做）。
2. **环境模型后续数据缺口**：R2/R3（nt20 200–209）未建模；恒谐·偏移当前无角色可触发；无常/海维夏/飞廉部分机制文本待实机复核；天演溯心 nanoka base_stats 字段异常；安娜无角色资料；元素级精确伤害占比缺失（team_env 为映射近似）；13 条角色增益会放大默认 4000 占位队，等实测分替换；丽贝卡额外疲劳未进入 BP 次数。
3. **2 体力奶妈手动拖拽复用**：手动 `moveChar` 是移动不是复制，奶妈进队后缺「复制到另一队」按钮（池子给两个头像可复用，进队后没有第二个头像）。
4. **权重二次训练（等人工分）**：0.14 已用内置 363 支队伍分数表完成第一轮 base 权重重训；`applyTrustedRecords` 仍在，等人工实测分够后按新流程再拟合校正。`f2/f3` 未参与模型计算。
5. **文档/版本同步**：任何改动后更新本文件、ENVIRONMENT.md；发版改 `app.js` 的 `APP_VERSION` + `version.json` 两处。
6. **可选后续**：`猫娘bp.zip` 长期可考虑改走 GitHub Release；`HANDOFF.md`/`ARCHITECTURE.md` 偏内部文档；`assets/avatars` 有 7 个已下架角色头像仍被 data.js 引用（发布包已自动排除）。

## 3. 已知问题 / 风险

- **GitHub 访问**：直连常超时/被重置；可开 proxy-tool（`<proxy-tool>`，混合端口 `127.0.0.1:<proxy_port>`）后 `HTTPS_PROXY=http://127.0.0.1:<proxy_port> git fetch/push`。系统代理开启会拖慢本机访问 `your.server.example`。
- **服务器访问**：SSH `deploy@your.server.example` 用 `~/.ssh/your_deploy_key`（passwordless sudo），服务 systemd `wuwa-bp`，文件 `/opt/your_app/team_scores_server.py`、`/opt/your_app/bp.zip`、`/opt/your_app/version.json`，数据 `/opt/your_app/data/`。`/opt/your_app` 属 root，上传需先 scp 到 `/tmp` 再 `sudo install`/`sudo mv`；重启：`sudo systemctl restart wuwa-bp`。
- **file:// 下 localStorage 跨目录共享**：Chrome 所有 file:// 页面共用一个 localStorage（同一个 `bp_client_id`），自测双人线上需两个不同浏览器/用户配置，否则提示「不能和自己对战」。
- **测试残留目录**：`<local_path>`、`<local_path>`、`<local_path>` 等智能体残留（自动删除被安全检查拦了，可手动删）。
- **本地项目路径**：`<project_dir>`；下载/人工队分数放 `<project_dir>\猫娘bp\分数档案\`（v0.01 递增）；预测总表 `预测队伍分数总表.csv` 放工作目录根。不要再往 C 盘塞文件。

## 4. 关键决策记录

- **不合法队伍默认 3000 分**：未收录/定位不合规的组合是 3000 分弱队（`valid:true, weak:true`）；只有举报「队伍不可能」拉黑才 `valid:false`。手动上传分数跳过 `source:'invalid'` 和 `'blacklisted'` 的队伍。
- **重连已移除**：`_tryReconnectOnline` 不再自动调用；服务器 clientId 回查保留（防同 clientId 占两房）。
- **掉线判据 60 秒 + 后台清理线程**，轮询带 clientId/side 即心跳。
- **乐观更新**：`onlineMove` 先本地 apply 再 POST；轮询遇到在途请求不覆盖本地，失败回滚重建。
- **选边规则**：先手/后手自选；冲突掷骰子，大的后手（side B）、小的先手（side A）；平局服务器重掷。
- **禁选槽位数从 data.js 推导**，避免硬编码漂移。
- **版本号**：`0.01/0.02` 递增；0.10 热更新目录句柄修复，0.11 线上选边，当前 0.12 仓库清理/文档通俗化。
- **仓库清理（0.12）**：删除重复 `猫娘1.png` 与旧参考截图 `矩阵怪R1/R2.png`、`矩阵环境.png`；`预测队伍分数总表.csv` 改为本地保留、`.gitignore` 忽略、不再入仓；保留 `猫娘bp.zip`、`bp流程图.png`。
- **环境重做（0.15）**：抗性口径采用 wuwacalc 材料高抗40%/普通20%（逆抗0.75，无视0.85）；保守输出核与占比（单C取主C、双C实测或65/35、2体力通奶不当输出核、混合治疗尤诺/布兰特例外）；`team_env` 来自 wuwacalc 240 明细聚合（64精确队+映射+原型，记录在 RAW.team_env）；四 Buff 用 C 折减公式（30s 按0.85、护盾2s按0.10）；角色强化按成员/类型占比估算；双下一位拐冲突0.88；非法队固定3000且禁传正常分。`矩阵信息.jpeg` 判定为旧 cycle9 + 新角色表混合图，不采用；当前以 `raw/nanoka/nt20_4.0.3.json` 为准。
- **权重训练（0.14）**：用 `RAW.valid_teams` 做加权岭回归（`team_dps ≈ intercept + Σ 角色贡献`），目标权重 0.2（默认 4000 队伍）/1（普通）/1.5（高置信），λ=1；学到的角色贡献按旧 base 的均值/标准差映射回 [1.5,16] 写回 `RAW.weights[name].base`。测试：新权重 AI 对旧权重 AI 的 2 局定点对局均获胜（仅抽样验证，不作严格强度结论）。等人工分够后需重新训练覆盖。

## 5. 发版 / 部署流程

1. 改 `js/app.js` 的 `APP_VERSION` + `version.json`（保持一致），跑全套测试。
2. `node scripts/build_zip.js` 生成 `output/build_staging`，再用 PowerShell `Compress-Archive -Path output\build_staging\* -DestinationPath 猫娘bp.zip -Force` 打根目录 `猫娘bp.zip`。
3. 更新 `HANDOFF.md`，git commit + push（必要时通过 proxy-tool 代理；拉取前先 fetch/rebase，避免覆盖另一台设备的提交）。
4. 部署服务器（脚本有改动时也要传）：
   - `scp -i ~/.ssh/your_deploy_key <file> deploy@your.server.example:/tmp/...`
   - `ssh -i ~/.ssh/your_deploy_key deploy@your.server.example 'sudo install -m 644 /tmp/... /opt/your_app/...'`（脚本、bp.zip、version.json）
   - `ssh ... 'sudo systemctl restart wuwa-bp'`
   - curl 验证 `/health`、`/version.json`、`/update/manifest.json`（直连加 `--noproxy '*'`）。

## 6. 关键地址速查

- **GitHub**：`https://github.com/imokkon/-bp`（owner imokkon，仓库 `-bp`，分支 main）。
- **云服务器**：`your.server.example:18080`；生产数据 `/opt/your_app/data/team_scores.csv`、`bp_records.json`、`users.json`、`team_blacklist.json`。
- **热更新文件**：`/opt/your_app/bp.zip`、`/opt/your_app/version.json`。
- **本地项目**：`<project_dir>`（启动器 `bp模拟.html` 在根目录）。
