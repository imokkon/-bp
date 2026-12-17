# 云同步服务部署

1. 上传 `team_scores_server.py` 到服务器（如 `/opt/your_app/team_scores_server.py`）。
2. 后台运行：`nohup python3 /opt/your_app/team_scores_server.py > /opt/your_app/server.log 2>&1 &`
   （默认端口 18080，数据文件 `/opt/your_app/data/team_scores.csv`，可用环境变量 `BP_PORT` / `BP_DATA_DIR` 修改）
3. 阿里云轻量应用服务器防火墙放行 TCP 18080（或改 BP_PORT 为已放行端口）。
4. 验证：`curl http://your.server.example:18080/health` 应返回 `ok`；`curl http://your.server.example:18080/team_scores.csv` 返回 CSV。
5. 客户端 `bp_sim/js/cloud.js` 默认 baseUrl 为 `http://your.server.example:18080`；打开页面会自动 GET 拉取，上传/修改队伍分数后自动 POST 合并。
6. BP 记录同步接口：`GET /bp_records.json` 返回 `{records:[...], deleted:{...}}`；`POST /api/bp_records` 接收同样结构，按记录 id 与 updatedAt 合并（较新优先），删除通过 `deleted` 墓碑同步。数据保存在 `/opt/your_app/data/bp_records.json`。
