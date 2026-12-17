# 鸣潮 猫娘bp BP 项目 — 数据与模拟器总目录

> 最近更新：2026-12-17
> 目标：用猫娘bp规则（沿用玄方杯 S1）与**本期终焉矩阵（矩阵叠兵 第9期 / S2 第四阶段·奇点扩张）**环境，收集拉表数据、拟合角色/队伍权重，并做 BP 对练模拟器。
> 本期环境图片：根目录 `矩阵环境.png`（副本 `clean/matrix/矩阵环境.png`）；原猫娘bp S1 的 S2 第三阶段环境保留在 `clean/matrix/matrix_s2_3.md` 作历史参考。

## 从 GitHub 下载与使用

### 方式一：直接下载压缩包（推荐给只想直接玩的人）

1. 在 GitHub 仓库首页点击 [`猫娘bp.zip`](猫娘bp.zip)（或直接打开仓库根目录里的这个文件），点击右上角 **Download raw file** 下载喵。
2. 解压后得到一层文件夹，打开即可看到 `bp模拟.html`喵。
3. 双击 `bp模拟.html`，用 Chrome / Edge 打开就能直接使用，不需要安装任何东西喵。
4. 压缩包每次更新都会同步替换为最新版，重新下载覆盖即可（记录保存在浏览器本地，不会被覆盖）喵。

### 方式二：git clone

```bash
git clone https://github.com/imokkon/-bp.git
```

打开 `bp_sim/bp模拟.html` 即可使用喵；想跑测试的话在 `bp_sim` 目录执行 `npm install && npm test` 喵。

## 一键入口

- **BP 模拟器（直接用浏览器打开）**：`bp_sim/bp模拟.html`
- **旧雨杯 S2 / 下一期比赛规则**：`clean/rules/jiuyu_s2_rules.md`（玄方杯 S1 旧规则：`clean/rules/xuanfang_s1_rules.md`）
- **下一期矩阵环境（第10期 / S3第一阶段 奇点扩张，比赛用）**：`clean/matrix/matrix_s3_1.md` / `matrix_s3_1.json`，boss 图 `矩阵怪R1.png` / `矩阵怪R2.png`
- **上一期矩阵环境（第9期 / S2第四阶段，历史参考）**：`clean/matrix/matrix_s2_4.md` / `matrix_s2_4.json`，图片 `矩阵环境.png`
- **猫娘bp S1 当时环境（S2第三阶段，历史参考）**：`clean/matrix/matrix_s2_3.md`
- **拉表数据与推算**：`clean/teams/`（队伍 DPS、角色权重、70 条配队偏好粗估）
- **比赛数据**：`clean/matches/`
- **BP 模拟器说明**：`bp_sim/README.md`

## 目录结构

```
wuwa-bp-sim/
├─ README.md                     本文件
├─ bp_sim/                       BP 模拟器（纯静态本地网页，模块化）
│  ├─ index.html / css/ / js/    页面、样式、逻辑模块
│  ├─ js/data.js                 58 名角色、默认权重、R1 BOSS 数据、18 步规则序列
│  ├─ js/rules.js  model.js  ai.js  storage.js  app.js
│  ├─ tests/engine.test.js        Node 核心测试（规则/模型/AI/存储，含 30 局 AI 对局）
│  ├─ tests/ui.test.js            jsdom 端到端测试（12 局真实点击人机流程 + 记录/权重/导入导出）
│  └─ README.md
├─ clean/                        清洗/分析后的数据（按主题分类，详见 clean/README.md）
│  ├─ rules/                     猫娘bp规则（沿用玄方杯 S1）（官方视频逐帧核对 + 26 步禁选展开）
│  ├─ matrix/                    本期环境（matrix_s2_4.md/json + 矩阵环境.png 副本）、S2P3 历史环境、计分表、权重逆推草稿
│  ├─ matches/                   玄方杯赛程、切片清单、第一场三队接力数据
│  └─ teams/                     拉表汇总、角色定位/元素/特性、权重、配队偏好粗估、模拟器数据源
├─ raw/                          原始抓取数据（按来源分类，详见 raw/README.md）
│  ├─ wuwacalc/                  wuwacalc.cn 公共方案 240 条 + 明细（约 680MB）+ 站点 JS
│  ├─ nanoka/                    nanoka.cc 角色 65 条详情、怪物/BOSS 详情、矩阵 S2P3 原始 JSON
│  ├─ bilibili/                  B 站搜索/视频/动态/链接原始记录
│  ├─ github/                    yzlayang/wc-upload 配队偏好+分数表、wuwa-afyg-tool 树
│  ├─ matrix/                    th.gl 矩阵 S2P3 页面存档与纯文本
│  └─ blocked/                   贴吧 / NGA / 百度被拦截页面样本（403/安全验证）
├─ videos/                       已下载的 B 站视频、抽帧、切片截图、Whisper 转写（详见 videos/README.md）
└─ tools/                        抓取/抽帧/转写脚本（bili.py / grab_video.py / frames_sheet.py / transcribe_video.py 等）
```

## 当前数据速记

- 规则（旧雨杯 S2 / 下一期比赛）：4 禁 9 选共 26 步（1A禁/2B禁/3A禁/4B禁 → 5B选/6A选/7A选/8B选/9B选/10A选/11A选/12B选 → 13B禁/14A禁/15B禁/16A禁 → 17A选/18B选/19B选/20A选/21A选/22B选/23B选/24A选/25A选/26B选）；选完 9 人分三队，固定 2 体力通奶白芷/维里奈/守岸人/卜灵/莫宁/穗穗可重复进入两支队伍（此时另 1 人替补/未上场）。
- 本期矩阵（第9期 / S2第四阶段·奇点扩张，见 矩阵环境.png）：三队从 R1 接力各 2 分钟；R1 顺序 飞廉之猩(气动抗，谐度破坏增伤) → 达妮娅(热熔抗，霜结/异常效应增伤) → 无冠者(湮灭抗，同奏增伤) → 辛吉勒姆(衍射抗，声骸迷航增伤) → 矩阵奇藏(无高抗+1.1倍+1000分)；通用强化 = 敌受伤+20% + 共鸣解放受伤+20%；抗性默认 20%、逆抗 60%（可配置）。冷凝/导电主 C 本期无高抗 BOSS。
- 历史：猫娘bp S1（3.7）用的是 S2 第三阶段（燎照之骑/封庭械囿/无冠者/天傀劫煞/奇藏，通用强化普攻+20%），见 `clean/matrix/matrix_s2_3.md`。
- 队伍 DPS：TEIO 11/02 全局轴 8 队 0 链约 9.2–12.4 万；猫眼石 v3.8 榜单 10.7–12.9 万；wuwacalc 240 条社区方案 88 支队伍；模板面板 + 通用 BUFF 综合系数约 0.57（第一场实测反推）。
- 权重与粗估：`clean/teams/rules_team_estimates_s2p3.csv`（70 条配队偏好 + 主C元素/逆抗倍率/护盾/同奏/异常/电磁标记）。

## 数据来源速记

- nanoka.cc（3.8 数据：newtower/15,16.json、monster、character） — 矩阵与角色原始数据
- th.gl matrix_8（S2P3 页面） — 病毒侵染词条、BOSS 词条文字
- wuwacalc.cn（公共方案 240 条） — 拉表数据 + 面板/伤害拆分
- B 站：玄方研究院（规则/抽签/切片）、南边道友TEIO、猫眼石攻略组、小加加_-_（切片）
- GitHub：yzlayang/wc-upload（rules.json 70 条配队偏好、matrix.json 分数表）
- 被拦截：贴吧/百度安全验证、NGA 访客 403（原始拦截页存 `raw/blocked/`，搜索摘要见 `clean/teams/` 文档）

## 在线/本地使用

- 直接用浏览器打开 `bp_sim/bp模拟.html` 即可使用 BP 模拟器（纯静态，无需安装依赖）；测试需要 Node.js：`cd bp_sim && npm install && node tests/engine.test.js && node tests/ui.test.js`。
- 云同步服务端在 `server/team_scores_server.py`（Python 标准库实现），提供队伍分数 `team_scores.csv` 与 BP 记录 `bp_records.json` 同步接口，部署说明见 `server/README.md`；客户端默认地址 `http://your.server.example:18080`（可在 `bp_sim/js/cloud.js` 修改）。
- 说明：`raw/` 原始抓取数据（wuwacalc 明细等约 700MB）与 `videos/` 视频转写（约 600MB）体积过大未纳入 Git 仓库，清洗后的数据在 `clean/`，模拟器运行所需数据已内嵌在 `bp_sim/js/data.js`。
- 规则：4 禁 9 选 26 步，固定 2 体力通奶可重复进两队（9 选 3 队，通奶复用时有 1 名替补/未上场）；每支队伍自动使用四个增幅回路中自身最优的一个。
- 功能：人机对练 / AI vs AI / 双人 BP、AI 胜率前五选侧栏、BAN 红框与 PICK 绿框阶段提示、拼音首字母模糊搜索、撤回/重开、T1/T2/T3 榜单式组队与逐队填分、每队举报矫正（不可能/猎奇默认3000/分数超标）、BP 记录每条上传实测分数与服务器自动同步、实测记录权重学习率 ×3、云端队伍分数 CSV 上传/拉取/下载。
