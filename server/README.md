# 云服务部署说明

`team_scores_server.py` 只用 Python 3 标准库，负责云端同步（队伍分数、BP 记录、黑名单）、线上对战匹配和热更新，和网页本体一起部署在同一台服务器上。

## 部署前提与占位配置

不要把真实服务器 IP、SSH 用户名、密钥路径或本机目录写进公开仓库；下面全部用占位符表示：

| 变量 | 示例占位 | 说明 |
|---|---|---|
| `SERVER_HOST` | `your.server.example` | 你的服务器公网 IP 或域名 |
| `SSH_USER` | `deploy` | 有 sudo 权限的部署用户（仅密钥登录） |
| `SSH_KEY` | `~/.ssh/your_deploy_key` | 本机 SSH 私钥路径 |
| `INSTALL_DIR` | `/opt/your_app` | 服务端程序与热更新文件目录 |
| `PORT` | `18080` | 监听端口（环境变量 `BP_PORT`） |
| `DATA_DIR` | `/opt/your_app/data` | 数据目录（环境变量 `BP_DATA_DIR`） |

服务端用 systemd 管理，示例 unit（`<your-service>.service`）：

```ini
[Unit]
Description=Wuwa BP Sync Server
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/your_app
Environment=BP_PORT=18080
Environment=BP_DATA_DIR=/opt/your_app/data
ExecStart=/usr/bin/python3 /opt/your_app/team_scores_server.py
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

`INSTALL_DIR` 下的文件：

```
team_scores_server.py    服务端程序
bp.zip                   热更新包（与仓库里的 猫娘bp.zip 一致）
version.json             最新版本号（格式 {"version":"0.20"}）
data/team_scores.csv     队伍实测分数
data/backups/team_scores/ 人工队分数滚动备份（每次内容变化生成 team_scores_YYYYMMDD_HHMMSS_mmm.csv，默认保留最近 200 份，可用 BP_TEAM_SCORES_BACKUP_KEEP 调整）
data/bp_records.json     BP 记录
data/team_blacklist.json 队伍黑名单
data/users.json          线上对战昵称/头像/胜负
```

注意：线上对战房间只在内存里，重启服务会清空进行中的房间，普通数据文件会保留。若部署目录属 root，先传到 `/tmp` 再用 `sudo install` 安装。

## 更新文件（命令示例）

```bash
SERVER_HOST=your.server.example
SSH_USER=deploy
SSH_KEY=~/.ssh/your_deploy_key

# 1. 先传到 /tmp
scp -i "$SSH_KEY" server/team_scores_server.py "$SSH_USER@$SERVER_HOST:/tmp/team_scores_server.py"
scp -i "$SSH_KEY" 猫娘bp.zip "$SSH_USER@$SERVER_HOST:/tmp/bp.zip"
scp -i "$SSH_KEY" version.json "$SSH_USER@$SERVER_HOST:/tmp/version.json"

# 2. 安装到部署目录（按你的 INSTALL_DIR 调整）
ssh -i "$SSH_KEY" "$SSH_USER@$SERVER_HOST" \
  'sudo install -m 644 /tmp/team_scores_server.py /opt/your_app/team_scores_server.py && \
   sudo install -m 644 /tmp/bp.zip /opt/your_app/bp.zip && \
   sudo install -m 644 /tmp/version.json /opt/your_app/version.json'

# 3. 改了程序文件后重启服务（只换 bp.zip / version.json 会自动刷新缓存，可省略）
ssh -i "$SSH_KEY" "$SSH_USER@$SERVER_HOST" 'sudo systemctl restart your-service'
```

首次部署：创建数据目录与 systemd 服务并 `sudo systemctl enable --now your-service`；云服务器安全组/防火墙放行 `PORT`。建议只开必要端口、SSH 只用密钥登录、限制来源 IP。

## 验证

```bash
curl --noproxy '*' "http://$SERVER_HOST:$PORT/health"                # 应返回 ok
curl --noproxy '*' "http://$SERVER_HOST:$PORT/version.json"          # 应返回 {"version":"0.16"}
curl --noproxy '*' "http://$SERVER_HOST:$PORT/update/manifest.json"  # 热更新文件清单
curl --noproxy '*' "http://$SERVER_HOST:$PORT/team_scores.csv"       # 队伍分数 CSV
```

查服务状态和日志：

```bash
ssh -i "$SSH_KEY" "$SSH_USER@$SERVER_HOST" 'sudo systemctl status your-service'
ssh -i "$SSH_KEY" "$SSH_USER@$SERVER_HOST" 'sudo journalctl -u your-service -n 100'
```

## 主要 HTTP 接口

所有接口都带 `Access-Control-Allow-Origin: *`，浏览器页面直接跨域访问。网页客户端的默认云端地址在 `js/cloud.js` 的 `DEFAULT_BASE` 中配置（客户端直连必需，属于公开配置，不在文档里写死具体地址）。

### 状态与热更新

| 接口 | 说明 |
|---|---|
| `GET /health` | 健康检查，返回 `ok` |
| `GET /version.json` | 最新版本号，客户端用来判断要不要提示更新 |
| `GET /update/manifest.json` | 更新清单：版本号、文件列表、大小、sha256 |
| `GET /update/<文件路径>` | 从 `bp.zip` 缓存里取出单个文件下发（目录条目跳过，不存在返回 404） |
| `GET /bp.zip` | 完整更新包 |

### 数据同步

| 接口 | 说明 |
|---|---|
| `GET /team_scores.csv` | 下载全部队伍分数 CSV（列：`key,members,dps,score,source,updatedAt`） |
| `POST /api/team_scores` | 上传 CSV 并合并：按 `key` 合并，`updatedAt` 较新者优先；`dps < 0` 表示删除该队伍 |
| `GET /bp_records.json` | 拉取 BP 记录 `{records:[...], deleted:{...}}` |
| `POST /api/bp_records` | 上传并合并 BP 记录：按 id + `updatedAt` 合并，删除用 `deleted` 墓碑 |
| `GET /team_blacklist.json` | 拉取黑名单 `{blacklist:{...}, deleted:{...}}` |
| `POST /api/team_blacklist` | 上传并合并黑名单（举报「不可能」/「猎奇」同步到这里） |

### 线上对战（`/api/match/*`）

| 接口 | 说明 |
|---|---|
| `POST /api/match/join` | 自动匹配：有等待中的房间就加入当 B，否则新建当 A；同一 `clientId` 若已在未结束的对局中则直接返回原房间（手动重连用） |
| `POST /api/match/cancel` | 取消匹配 / 解散等待中的房间 |
| `GET /api/match/{id}?side=&clientId=` | 轮询对局状态，同时作为心跳（带 `clientId` 时可自动识别自己的座位） |
| `POST /api/match/{id}/pref` | 选边：`{seat, pref}`，`pref` 为 `first`/`second`；双方选不同直接分边，选相同则服务器各掷 1~100 骰子（大的当后手 B，平局重掷） |
| `POST /api/match/{id}/move` | 落子：`{side, name}`，按 26 步顺序校验轮次和是否已用过 |
| `POST /api/match/{id}/undo` | 撤回：`{side}`，撤回到自己最后一手之前 |
| `POST /api/match/{id}/restart` | 重开：清空本局禁选 |
| `POST /api/match/{id}/finish` | 结算：上报获胜方，按最终先/后手映射到座位累计胜场/负场 |
| `POST /api/match/{id}/close` | 强制关闭本局，双方都退出 |

掉线判定：选边/对局中任一方超过 60 秒没有心跳（轮询）就自动清理房间。

### 限时 PVP（`/api/timed/*`，与旧 PVP 完全隔离）

独立的 `TIMED_MATCHES` / `TIMED_LOCK` / 后台 50ms worker；旧 `/api/match/*` 逻辑与状态不受影响。

| 接口 | 说明 |
|---|---|
| `POST /api/timed/join` | 同旧 join 自动匹配，返回 `seat`/`side` 与 public state |
| `POST /api/timed/cancel` | 取消等待/选边房间（playing/finished 不受理）；`{id?,clientId}` |
| `GET /api/timed/{id}?clientId=&side=` | 轮询 + 心跳；返回含 `timer` 的 public state |
| `POST /api/timed/{id}/pref` | 选边；双方到齐后进入 `playing` 并立即创建第 0 步 60 秒计时 |
| `POST /api/timed/{id}/move` | 落子：`{side,name,stepIndex?}`；宽限期内手动有效，超时拒绝并自动落子；同侧连续步上一步为超时自动时强制要求 `stepIndex` |
| `POST /api/timed/{id}/undo` | 撤回：`{side}`；成功后当前步重新获得完整 60 秒；范围包含超时自动落子或当前已过 deadline 时拒绝 |
| `POST /api/timed/{id}/restart` | 重开：清空 moves 回到第 0 步重新 60 秒；已出现超时自动落子或当前已过 deadline 时拒绝 |
| `POST /api/timed/{id}/finish` | 26 步后结算，幂等并映射座位记 users 胜负 |
| `POST /api/timed/{id}/close` | 强制关闭并移除房间 |

- 时间参数：每步 `TIMED_TURN_MS=60000`；手动网络宽限 `TIMED_GRACE_MS=1000`（`deadline` 前发出、宽限内到达仍有效；`deadline+grace` 后 worker 自动随机落子，moves 标 `auto:true,timeout:true`）；掉线 TTL `TIMED_TTL_SEC=180`（超时自动落子不会刷新心跳）。
- `timer` 字段（仅 `playing` 且未结束时非 null）：`{seq, stepIndex, durationMs, remainingMs, graceMs}`；`remainingMs` 为响应时到 deadline 的剩余毫秒（不含宽限）。每次自动落子/新一步/撤回/重开都会递增 `seq` 作废旧计时。
- 自动随机角色从当前未使用的活跃 52 人（排除移除的 7 人）中选取。

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `BP_PORT` | `18080` | 监听端口 |
| `BP_DATA_DIR` | `/opt/your_app/data` | 数据目录（占位示例）；`bp.zip` 和 `version.json` 默认从它的上一级目录读取 |
