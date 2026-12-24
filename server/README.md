# 云服务部署说明

`team_scores_server.py` 只用 Python 3 标准库，负责云端同步（队伍分数、BP 记录、黑名单）、线上对战匹配和热更新，和网页本体一起部署在同一台服务器上。

## 当前部署信息

| 项目 | 值 |
|---|---|
| 服务器 | 阿里云 `your.server.example` |
| SSH 登录 | `deploy@your.server.example`，用密钥登录（如 `ssh -i ~/.ssh/your_deploy_key deploy@your.server.example`），可免密 `sudo` |
| 服务方式 | systemd 服务 `wuwa-bp`（`sudo systemctl restart wuwa-bp`） |
| 程序目录 | `/opt/your_app` |
| 监听端口 | `18080`（环境变量 `BP_PORT` 可改） |
| 数据目录 | `/opt/your_app/data/`（环境变量 `BP_DATA_DIR` 可改） |

`/opt/your_app` 下的文件：

```
team_scores_server.py   服务端程序
bp.zip                  热更新用打包（与仓库里的 猫娘bp.zip 一致）
version.json            最新版本号（格式 {"version":"0.15"}）
data/team_scores.csv    队伍实测分数
data/bp_records.json    BP 记录
data/team_blacklist.json 队伍黑名单
data/users.json         线上对战的昵称/头像/胜负
```

注意：线上对战房间只存在内存里，重启服务会清空进行中的房间；普通数据文件会保留。`/opt/your_app` 属于 root，`deploy` 不能直接写入，所以要先传到 `/tmp` 再用 `sudo` 安装。

## 更新文件

本地准备好文件后（服务器上已有密钥）：

```bash
# 1. 先传到 /tmp
scp -i ~/.ssh/your_deploy_key team_scores_server.py deploy@your.server.example:/tmp/team_scores_server.py
scp -i ~/.ssh/your_deploy_key 猫娘bp.zip deploy@your.server.example:/tmp/bp.zip
scp -i ~/.ssh/your_deploy_key version.json deploy@your.server.example:/tmp/version.json

# 2. 再用 sudo 装到 /opt/your_app
ssh -i ~/.ssh/your_deploy_key deploy@your.server.example \
  'sudo install -m 644 /tmp/team_scores_server.py /opt/your_app/team_scores_server.py && \
   sudo install -m 644 /tmp/bp.zip /opt/your_app/bp.zip && \
   sudo install -m 644 /tmp/version.json /opt/your_app/version.json'

# 3. 重启服务（改了程序文件必须重启；只换 bp.zip / version.json 可省略）
ssh -i ~/.ssh/your_deploy_key deploy@your.server.example 'sudo systemctl restart wuwa-bp'
```

首次部署 / 换机器时，还需要创建数据目录（`sudo mkdir -p /opt/your_app/data`）、安装 systemd 服务 `wuwa-bp`（参考写法：`ExecStart=/usr/bin/python3 /opt/your_app/team_scores_server.py`，`WorkingDirectory=/opt/your_app`）并执行 `sudo systemctl enable --now wuwa-bp`；阿里云防火墙需放行 TCP 18080。

## 验证

本机如果开着代理，curl 记得加 `--noproxy '*'`：

```bash
curl --noproxy '*' http://your.server.example:18080/health                  # 应返回 ok
curl --noproxy '*' http://your.server.example:18080/version.json            # 应返回 {"version":"0.15"}
curl --noproxy '*' http://your.server.example:18080/update/manifest.json    # 热更新文件清单
curl --noproxy '*' http://your.server.example:18080/team_scores.csv         # 队伍分数 CSV
```

查服务状态和日志：

```bash
ssh -i ~/.ssh/your_deploy_key deploy@your.server.example 'sudo systemctl status wuwa-bp'
ssh -i ~/.ssh/your_deploy_key deploy@your.server.example 'sudo journalctl -u wuwa-bp -n 100'
```

## 主要 HTTP 接口

所有接口都带 `Access-Control-Allow-Origin: *`，浏览器页面直接跨域访问。网页客户端默认地址是 `http://your.server.example:18080`（见 `js/cloud.js` 的 `DEFAULT_BASE`）。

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

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `BP_PORT` | `18080` | 监听端口 |
| `BP_DATA_DIR` | `/opt/your_app/data` | 数据目录；`bp.zip` 和 `version.json` 默认从它的上一级目录读取 |
