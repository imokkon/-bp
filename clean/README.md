# clean/ 清洗后数据索引

## rules/
- `xuanfang_s1_rules.md` — 玄方杯 S1 规则（官方视频 BV1uNp561EKt 逐帧核对，含 18 步/26 动作禁选序列）。

## matrix/
- `matrix_s2_4.md` / `matrix_s2_4.json` — **本期** 第9期 / S2 第四阶段·奇点扩张完整环境（飞廉之猩/达妮娅/无冠者/辛吉勒姆/矩阵奇藏、抗性、特性、增幅回路 39–42、角色增益、三队接力计分）；对应图片 `矩阵环境.png`（副本在 clean/matrix/）。
- `matrix_s2_3.md` / `matrix_s2_3.json` — 玄方杯 S1 当时使用的 S2 第三阶段环境（历史参考）。
- `panel_template_hypothesis.md` — 模板/试用面板 vs 拉表标准面板逆推思路、第一场逐队拟合（k≈0.57）、三队接力修正。

## matches/
- `xuanfang_matches.md` — 竞技组对阵、切片视频号、第一场 BP 与三队分数/接力证据。
- `xuanfang_match1.json` — 第一场结构化数据（选人、三队阵容与分数、解题/校准锚点）。

## teams/
拉表与权重（主要数据）：
- `team_dps_curated.md` / `curated_team_dps.json` — TEIO 11/02 全局轴 8 队、心月狐、景燃、猫眼石 v3.8 手工整理（带视频时间戳）。
- `teams_summary.csv` / `teams_summary.json` / `wuwacalc_variants.csv` — wuwacalc 240 条公共方案汇总（88 支队伍，各配置变体 DPS）。
- `wuwacalc_details_extract.json` / `wuwacalc_members.csv` — 240 条明细提取：每名角色面板（暴击/暴伤/攻击%/固定攻击/增伤/充能/武器/链）、单人 DPS 与占比。
- `character_roles.csv` — 52 个角色在 215 条方案中的伤害占比/主C倾向统计。
- `character_traits.csv` / `character_traits_map.json` — 65 条角色：元素、官方定位标签、主力输出/生存治疗/快速协奏、护盾/同奏/电磁/异常效应、减抗无视及文本。
- `character_weights.json` / `character_weights_summary.csv` / `support_factors.csv` — 对数槽位模型原始权重、2/3 号位适配系数。
- `rules_team_estimates.csv` — 70 条配队偏好的粗估标准 0+1 DPS 与玄方杯分数（带 k=0.53–0.62 区间）。
- `rules_team_estimates_s2p3.csv` — 同上附加：主C元素、各 BOSS 逆抗倍率（20/60 与 20/50 两套）、护盾/同奏/异常/电磁成员、最适配/最差 BOSS。
- `valid_teams.json` — 合法配队数据库（615 条，含 DPS 与来源、wuwawiki tier、默认 4000 分档标记）。
- `character_allowed_partners.csv` — 每个主 C 当前允许的队友组合与样本队伍。
- `character_partner_whitelist_template.csv` — 给你手动穷举/校对每个角色可带队友的模板。
- `bp_sim_data.json` — BP 模拟器数据源（58 名角色、权重、R1 BOSS 数据、k=0.57、valid_teams、win_prob_k=10）。

## 2026-12-17 追加：两位指定 UP 主 + 贴吧收集
- `teams/bilibili_up_videos.csv` — 猫眼石攻略组 136 条 + 南边道友TEIO 172 条视频元数据（BVID/日期/时长/标题/简介/链接）。
- `raw/bilibili/up_videos_full_*.json` — 完整抓取结果；含 2 个金山文档拉表链接（TEIO 数据#3 与 露丽莫拉表，需登录）。
- `teams/valid_teams.json` — 已把 26 条猫眼石视频标题中的队伍 DPS 并入（8 条从默认 4000 分档更新为标题实测值，例如 绯雪/琳奈/莫宁 9.4 万、清宵/琳奈/莫宁 10.0 万、心/千咲/穗穗 8.7 万、心/漂泊者/穗穗 9.2 万、心/今汐/守岸人 8.3 万 等）。
- `videos/` 新增下载并抽帧：TEIO `BV12i7X6gEXs`(数据#2 爱达千)、`BV1PMVn6vEnZ`(数据#1 日月)、`BV1atApzVEiU`(3.2数据汇总)、`BV1ekhQzeE6F`(2.6 11支队伍)、猫眼石 `BV1a47X6jEsc`(DPS变迁史)、`BV1qqCrBnExK`(配队DPS可视化)。
- `raw/blocked/tieba_findings.md` — 贴吧直连被百度 JS/签名拦截的记录，以及通过搜索引擎收录到的「鸣潮强度吧」拉表/配队帖链接与摘要。
