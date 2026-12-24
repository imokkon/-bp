# 交接说明（给下一个接手的人 / 新会话看）

> ⚠️ **铁律：每次改动 / 发版后，必须同步更新本文件**（版本号、当前状态、待办、已知问题），并 git push。两台设备都要按这条走，不要只改代码不更新交接——否则另一边会基于过时信息接着干。
>
> 交接文件：记录项目**当前状态、没做完的事、已知问题、下次从哪继续**。
> 技术细节看 `ARCHITECTURE.md`，用法看 `README.md`，服务器/git 地址在本文件末尾。

## 1. 当前状态（截至 2026-12-23）

- **版本**：`0.09`（0.01/0.02 递进制）。产品名已改为「猫娘BP 模拟器」。另一台设备 `shiory` 已推到 0.08/0.09 并部署服务器。
- **规则**：各禁 4 选 9（26 步蛇形），2 体力奶妈可出场两次。**注意蛇形顺序已改**：第一轮 A 先选（`Ab Bb Ab Bb Ap Bp Bp Ap Ap Bp Bp Ap Ap Bp Bb Ab Ab Bb Bp Ap Ap Bp Bp Ap Ap Bp`）。
- **矩阵**：S3P1（第10期），BOSS 无常凶鹭/海维夏/飞廉之猩/天演溯心/矩阵奇藏，胜率斜率 k=4。
- **队伍库**：372 支合法队伍 + 应用黑名单。**不合法/未收录组合默认 3000 分弱队**（`teamPower` 里 `source:'invalid'` → `valid:true, weak:true, dps=3000分`）；被举报拉黑（`source:'blacklisted'`）才 `valid:false`。
- **线上双人 BP**：自动匹配（先来的 A、后来的 B，无房间码）。服务器 `server/team_scores_server.py` 提供 `/api/match/join`、`/api/match/{id}`(轮询兼心跳)、`/move`、`/undo`、`/restart`、`/finish`。
- **用户账号/战绩**：clientId（localStorage `bp_client_id`）+ 昵称/头像（localStorage `bp_profile`），服务器 `users.json` 存胜场/负场；匹配后展示对手面板。
- **掉线/重连（自动重连已按用户要求移除）**：不再在页面加载时自动重连回原对局（避免「正在重连中」卡住）。服务器仍保留 clientId 回查（防止同一 clientId 同时占两房）+ 掉线判定 60 秒 + 后台守护线程每 10 秒清理。
- **撤回（已重做）**：客户端只要自己落过子就可撤（即使轮到对方）；服务器 `match_undo` 撤回到自己最后一手之前（对手已抢下一手则连对手那手一起撤）。
- **乐观更新（隐性优化）**：线上落子**本地立即生效**再后台 POST 同步（`onlineMove` 里先 `draft.apply` + `_optimisticPending` 标记，失败回滚）。修复了「过期轮询快照把乐观落子弹回来」的竞态（`_resyncOnlineDraft` 对本地多一手的缺口先容忍一轮再重建）。
- **渲染提速**：AI 前五排名（`_renderTop5` 的 `rankMoves`）和听牌高亮（`_renderPool` 的 `pickPriority`）改成 `setTimeout(0)` **异步渲染**，不再阻塞棋盘/角色池的即时更新（原来同步卡 ~0.8-1s，是「选角色卡卡的」主因）。
- **强制关闭对局**：对局中任一方点「✕ 关闭对局」即 `/close` 移除房间，另一方轮询收到 404 提示「房间已解散」。
- **匹配等待提示**：A 方等待对手时显示「正在寻找对手中…」，并有「取消匹配」按钮（客户端取消，房间靠 TTL 清）。
- **热更新**：`checkUpdate` 拉 `/version.json`，点「更新」从 `/update/*` 并发下载覆盖（File System Access API + IndexedDB 记住目录句柄）。0.10 加了 **SHA-256 校验** + **目录句柄失效处理**：目录被改名/移动后句柄失效（报 "A requested file or directory could not be found"），`doUpdate` 会清掉句柄并提示重新选目录。
- **测试**：引擎 9 项 + 训练 7 项全过；线上 PvP 已用 3 个智能体实测通过（重连 16/16、撤回 5/5、乐观更新+完整 26 步）。

## 2. 还没做完 / 待办

1. **【最重要】匹配后先手/后手自选 + 掷骰子**（还没动工，下面是完整需求，可直接当提示词交接）：

   **目标流程**：两人都进房后进入「选边」阶段 → 双方各点「先手」或「后手」→ 选得不同直接分（先手=A、后手=B）→ 选得一样则各掷 1~100 骰子、**点数大的当后手**、平局自动重掷 → 分出先后后进入 26 步禁选。

   **服务器（server/team_scores_server.py）**：
   - 房间加 `phase`：`waiting`（等对手）→ `picking`（选边中）→ `playing`（禁选）→ `finished`。
   - **关键改造**：现在 `clientA`/`clientB` 是「座位」（先来/后来），side 固定（先来=A）。要改成 side **可动态分配**：加 `prefA`/`prefB`（'first'/'second'）+ `diceA`/`diceB` + `sideOfA`/`sideOfB`（座位 A/B 最终在游戏里的 side）。
   - 新接口 `POST /api/match/{id}/pref`，body `{ seat:'A'|'B', pref:'first'|'second' }`。两个 pref 到齐就结算：不同直接分；相同就用 `secrets.randbelow(100)+1` 各掷一次，大的后手（B）、小的先手（A），平局重掷直到不同。
   - `match_public` 返回各玩家最终 side；`match_move` 用最终 side 校验「是否轮到你」。
   - 掉线/取消沿用现有 60 秒心跳 + `/cancel`/`/close`。

   **客户端（js/app.js）**：
   - 匹配成功且 `phase==='picking'` 时弹选边框（「先手」「后手」两按钮），点选后 POST `/pref`，按钮禁用、显示「等待对方选边…」。
   - 轮询到 `phase==='playing'` 后关弹窗，用服务器返回的 side 进入对局（`_beginOnlineGame`）。
   - 显示选边结果（如「你选先手，对方也选先手 → 掷骰子你 87 / 对方 42 → 你后手」）。

   **边界**：选边阶段对方掉线（60s 无心跳）→ 清房 + 提示；选边阶段取消 → 复用 cancel；骰子平局 → 服务器重掷。

   **测试**（新增 `tests/online_side.test.js`）：① 选不同 → A/B 正确；② 选相同 → 骰子大的后手；③ 平局 → 重掷；④ 一方掉线/取消；⑤ 完整流程：匹配→选边→26 步→结算。
2. **`/finish` 幂等**：双方同时点结算时，后到的一方收到 400「已结算过」（客户端已静默吞掉、无用户影响）。可把服务器 `/finish` 对「已结算」改成返回 200 幂等，或客户端先去重。
3. **2 体力奶妈手动拖拽复用**：手动 `moveChar` 是「移动」不是「复制」，奶妈进队后想再复制到第二队缺交互。靠池子给两个头像实现复用，但进队后就没第二个头像了。需要「复制到另一队」按钮。
4. **`tests/ui.test.js` 过时**：已把 10选/3禁 的旧断言改成 9选/4禁，但仍有个别旧断言（导入导出、头像、角色池）没跟上，跑起来会挂。引擎/训练测试是主要关卡。
5. **权重学习**：`applyTrustedRecords` 在，但用户说暂时不改权重，等真实人工分数录够再测。

## 3. 已知问题 / 风险

- **GitHub 限速**：本机 `git fetch`/`clone` github.com 报 `invalid index-pack output`，用 gh-proxy 前缀；`git push` 直连正常。
- **`clean/`、`tools/` 已 gitignore**（本地保留）。
- **服务器密码**在记忆系统（`wuwa-bp-server-access`），不在项目文件里。
- **file:// 下 localStorage 跨目录共享**：Chrome 里所有 file:// 页面共用同一 localStorage（同一个 `bp_client_id`），所以自测 PvP 必须用两个不同浏览器/两个 Chrome 用户配置，否则「不能和自己对战」。
- **测试残留目录**：`<local_path>`（41MB）、`<local_path>`（25MB）是智能体测试残留，纯垃圾可手删（自动删除被安全检查拦了）。

## 4. 关键决策记录

- **不合法队伍默认 3000 分**：未收录/定位不合规的组合不再是「不可用」，而是 3000 分弱队（`valid:true, weak:true`）；只有「举报-队伍不可能」拉黑的才 `valid:false`。手动上传分数仍跳过 `source:'invalid'` 和 `source:'blacklisted'` 的队伍。
- **重连已移除**：用户觉得没必要。`_tryReconnectOnline` 的自动调用已从 `init` 去掉，方法保留但不再触发；服务器 clientId 回查保留（防同 clientId 占两房）。
- **掉线判据 60 秒 + 后台清理线程**：比原来 15 秒宽很多，给刷新/断线留时间；清理从「只在 join 时触发」改成守护线程每 10 秒一次。
- **乐观更新**：`onlineMove` 先本地 `draft.apply` 并 `onlineApplied++`，`_optimisticPending=true`；POST 成功 `_optimisticPending=false` 并对齐服务器，失败 `_rebuildDraftFrom` 回滚。轮询 `_resyncOnlineDraft` 遇到 `_optimisticPending` 直接跳过（不覆盖本地）。
- **撤回语义**：`match_undo` 找自己最后一手的位置，`moves[:idx]` 截断（对手后续手一并去掉），`used` 从 moves 重建。
- **账号身份 localStorage clientId**：版本更新只覆盖前端文件、不动 localStorage，账号/战绩不丢。
- **禁选槽位数从 data.js 推导**：`BAN_SLOTS`/`PICK_SLOTS`/`TOTAL_STEPS` 在 app.js 顶部从 `Data.DRAFT_STEPS` 算，避免再出现「棋盘 3/10 与规则 4/9 不符」这类硬编码漂移。

## 5. 下次从哪里继续

1. 做「先手/后手自选 + 掷骰子」（见待办 1，最大的一块）。
2. `/finish` 幂等化（小改动）。
3. 补 2 体力奶妈手动「复制到第二队」交互。
4. 更新 `tests/ui.test.js` 剩余旧断言。
5. 每次发版：改 `app.js` 的 `APP_VERSION` + `version.json` 两处 → `node scripts/build_zip.js` 打包（PowerShell Compress-Archive 成 `猫娘bp.zip`）→ git push → scp 上传 `bp.zip` + `version.json`（+ 若改了服务端也要传 `server/team_scores_server.py`）到 `root@your.server.example:/opt/your_app/` → 重启服务（`pkill -f team_scores_server.py; setsid nohup python3 team_scores_server.py > server.log 2>&1 &`，在 /opt/your_app 下）。**重启必须做**，否则 `/update/*` 的 zip 内存缓存还是旧的（`get_zip_entries` 缓存）。

## 6. 关键地址速查

- **GitHub**：`https://github.com/imokkon/-bp`（owner imokkon，仓库 `-bp`，分支 main）。
- **云服务器**：`your.server.example:18080`（SSH root，密码在记忆系统）。
- **服务器数据**：`/opt/your_app/data/team_scores.csv`、`bp_records.json`、`users.json`。
- **热更新文件**：`/opt/your_app/bp.zip`、`/opt/your_app/version.json`。
- **本地项目**：`<local_path>`（**即将改名为 `<local_path>`**，等测试完改名；启动器 `bp模拟.html` 在根目录）。E 盘还有测试副本 `猫娘bp测试`、`猫娘bp-PVP测试`、`猫娘bp-热更新测试`、`猫娘bp.zip`。
