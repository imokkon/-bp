/* Node 核心逻辑测试：规则 / 模型 / AI / 存储（不依赖浏览器） */
'use strict';
const path = require('path');
const assert = require('assert');
const Data = require(path.join(__dirname, '..', 'js', 'data.js'));
const Rules = require(path.join(__dirname, '..', 'js', 'rules.js'));
const ModelNS = require(path.join(__dirname, '..', 'js', 'model.js'));
const AINS = require(path.join(__dirname, '..', 'js', 'ai.js'));
const StorageNS = require(path.join(__dirname, '..', 'js', 'storage.js'));

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('PASS  ' + name);
  } catch (e) {
    console.error('FAIL  ' + name + '\n      ' + (e && e.stack ? e.stack : e));
    process.exitCode = 1;
  }
}

test('规则序列：旧雨杯 S2 4禁9选 · 26 步单人动作，数量与顺序正确', () => {
  const acts = Rules.DRAFT_ACTIONS;
  assert.strictEqual(acts.length, 26);
  const cnt = (side, action) => acts.filter(a => a.side === side && a.action === action).length;
  assert.strictEqual(cnt('A', 'ban'), 4);
  assert.strictEqual(cnt('B', 'ban'), 4);
  assert.strictEqual(cnt('A', 'pick'), 9);
  assert.strictEqual(cnt('B', 'pick'), 9);
  assert.strictEqual(Data.DRAFT_STEPS.length, 26);
  // 流程图关键步：1-4 禁(B/A/B/A? 实际 1A 2B 3A 4B)，5 B选，12 B选，13 B禁，17 A选，26 B选
  assert.deepStrictEqual(Data.DRAFT_STEPS[0], { side: 'A', action: 'ban', count: 1, round: 1 });
  assert.deepStrictEqual(Data.DRAFT_STEPS[3], { side: 'B', action: 'ban', count: 1, round: 1 });
  assert.deepStrictEqual(Data.DRAFT_STEPS[4], { side: 'B', action: 'pick', count: 1, round: 1 });
  assert.deepStrictEqual(Data.DRAFT_STEPS[11], { side: 'B', action: 'pick', count: 1, round: 1 });
  assert.deepStrictEqual(Data.DRAFT_STEPS[12], { side: 'B', action: 'ban', count: 1, round: 2 });
  assert.deepStrictEqual(Data.DRAFT_STEPS[16], { side: 'A', action: 'pick', count: 1, round: 2 });
  assert.deepStrictEqual(Data.DRAFT_STEPS[25], { side: 'B', action: 'pick', count: 1, round: 2 });
  // 每个 step 的子动作数量等于 count
  Data.DRAFT_STEPS.forEach((st, i) => {
    const sub = acts.filter(a => a.stepIndex === i);
    assert.strictEqual(sub.length, st.count);
    sub.forEach(a => { assert.strictEqual(a.side, st.side); assert.strictEqual(a.action, st.action); });
  });
});

test('DraftState：合法性校验、完整流程计数与唯一性', () => {
  const st = new Rules.DraftState();
  const names = Rules.ROSTER_NAMES;
  assert.ok(names.length >= 50);
  assert.strictEqual(st.legalMoves().length, names.length);
  assert.throws(() => st.apply('不存在的角色'), /Illegal/);
  // 一直选第一个合法角色直到结束
  let guard = 0;
  while (!st.finished && guard < 40) {
    guard++;
    const act = st.getNextAction();
    const pickName = st.legalMoves()[0];
    st.apply(pickName);
    assert.ok(st.used.has(pickName));
  }
  assert.strictEqual(st.finished, true);
  assert.strictEqual(guard, 26);
  assert.strictEqual(st.bans.A.length, 4);
  assert.strictEqual(st.bans.B.length, 4);
  assert.strictEqual(st.picks.A.length, 9);
  assert.strictEqual(st.picks.B.length, 9);
  const all = st.bans.A.concat(st.bans.B, st.picks.A, st.picks.B);
  assert.strictEqual(new Set(all).size, 26);
  assert.throws(() => st.apply(names[0]), /finished/);
  // clone / toJSON / fromJSON
  const st2 = Rules.DraftState.fromJSON(st.toJSON());
  assert.strictEqual(st2.finished, true);
  assert.deepStrictEqual(st2.picks, st.picks);
  assert.strictEqual(st2.legalMoves().length, names.length - 26);
});

test('Model：队伍强度、抗性/下一期特性与接力计分（S3第1阶段/S3P1 奇点扩张）', () => {
  const model = ModelNS.create();
  const w = model.waves;
  assert.deepStrictEqual(w.map(x => x.name), ['无常凶鹭', '海维夏', '飞廉之猩', '天演溯心', '矩阵奇藏']);
  assert.deepStrictEqual(w.map(x => x.resist_element), ['湮灭', '衍射', '气动', '导电', null]);
  const jys = model.teamPower(['景燃', '尤诺', '守岸人']);
  // 无常凶鹭：带治疗队伍 HP>50% 近似 1.10
  assert.ok(Math.abs(model.traitMultiplier(jys, w[0]) - 1.10) < 1e-6);
  // 海维夏：震谐队 1.30；普通队 1.0
  const dynT = model.teamPower(['爱弥斯', '达妮娅', '千咲']);
  assert.ok(Math.abs(model.traitMultiplier(dynT, w[1]) - 1.30) < 1e-6);
  assert.ok(Math.abs(model.traitMultiplier(jys, w[1]) - 1.0) < 1e-6);
  // 飞廉之猩：无谐度 0.8；带谐度破坏(达妮娅) 1.3
  assert.ok(Math.abs(model.traitMultiplier(jys, w[2]) - 0.80) < 1e-6);
  assert.ok(Math.abs(model.traitMultiplier(dynT, w[2]) - 1.30) < 1e-6);
  // 天演溯心：同奏队 心/锁暝 => 1.30，且 2 层悖谬时导电抗性归零(相对 20% 抗性近似 1.25)
  const xls = model.teamPower(['心', '锁暝', '守岸人']);
  assert.ok(Math.abs(model.traitMultiplier(xls, w[3]) - 1.30) < 1e-6);
  assert.ok(Math.abs(model.resMultiplier(xls, w[3]) - 1.25) < 1e-6);
  assert.ok(Math.abs(model.traitMultiplier(jys, w[3]) - 1.0) < 1e-6);
  // 矩阵奇藏不变
  assert.ok(Math.abs(model.traitMultiplier(jys, w[4]) - 1.0) < 1e-6);
  // 抗性：导电主 C 相里要打天演溯心逆抗 0.5；露帕减抗测试用假热熔波
  const xly = model.teamPower(['相里要', '琳奈', '守岸人']);
  assert.ok(Math.abs(model.resMultiplier(xly, w[3]) - 0.5) < 1e-6);
  const lp = model.teamPower(['景燃', '露帕', '守岸人']);
  assert.ok(Math.abs(model.resMultiplier(lp, { resist_element: '热熔', name: '测试' }) - 0.85) < 1e-6);
  // 四增幅回路（每队自动选最优，无需手动选择）
  assert.ok(Math.abs(model.buffMultiplier(xls, '43') - 1.05) < 1e-6);
  assert.ok(Math.abs(model.buffMultiplier(dynT, '44') - 1.20) < 1e-6);
  const echoTeam = model.teamPower(['西格莉卡', '仇远', '守岸人']);
  assert.ok(Math.abs(model.buffMultiplier(echoTeam, '45') - 1.15) < 1e-6);
  assert.ok(Math.abs(model.buffMultiplier(dynT, '46') - 1.25) < 1e-6);
  // 不同队伍自动采用各自最优回路
  assert.deepStrictEqual(model.bestBuffFor(echoTeam), { id: '45', mult: 1.15 });
  assert.deepStrictEqual(model.bestBuffFor(dynT), { id: '46', mult: 1.25 });
  const pojunTeam = model.teamPower(['丽贝卡', '千咲', '露西']);
  assert.deepStrictEqual(model.bestBuffFor(pojunTeam), { id: '44', mult: 1.20 });
  assert.ok(Math.abs(model.genericBuffMultiplier(echoTeam) - 1.15) < 1e-6);
  assert.ok(Math.abs(model.genericBuffMultiplier(dynT) - 1.25) < 1e-6);
  // 接力模拟合理性与单调性
  const relay = model.simulateRelay([jys, lp, xls]);
  assert.strictEqual(relay.teamScores.length, 3);
  assert.ok(relay.totalScore > 0 && isFinite(relay.totalScore));
  assert.ok(relay.teamScores.every(s => s.score >= 0));
  assert.ok(relay.totalScore <= 25386);
});

test('Model：evaluateAssignment 9 选分队与固定通奶复用', () => {
  const model = ModelNS.create();
  const picks = ['景燃', '尤诺', '守岸人', '爱弥斯', '琳奈', '莫宁', '清宵', '达妮娅', '千咲'];
  const a = model.evaluateAssignment(picks);
  assert.strictEqual(a.orderedTeams.length, 3);
  const flat = [].concat(a.orderedTeams[0], a.orderedTeams[1], a.orderedTeams[2]);
  assert.strictEqual(flat.length, 9);
  if (a.bench) {
    assert.strictEqual(new Set(flat).size, 8);
    assert.ok(flat.indexOf(a.bench) === -1);
    const counts = {};
    flat.forEach(n => { counts[n] = (counts[n] || 0) + 1; });
    const dup = Object.keys(counts).filter(n => counts[n] === 2);
    assert.strictEqual(dup.length, 1);
    assert.ok(model.isDoubleHealer(dup[0]));
  } else {
    assert.strictEqual(new Set(flat).size, 9);
  }
  flat.forEach(n => assert.ok(picks.indexOf(n) !== -1));
  assert.ok(a.totalScore > 0);
  const a2 = model.evaluateAssignment(picks);
  assert.strictEqual(a.totalScore, a2.totalScore);
  // 固定通奶复用：守岸人进两队 + 1 替补，evaluateManual 允许
  const manual = model.evaluateManual([['锁暝', '散华', '守岸人'], ['西格莉卡', '仇远', '守岸人'], ['爱弥斯', '达妮娅', '千咲']], '莉莉');
  assert.ok(manual && manual.teamScores.length === 3 && manual.bench === '莉莉');
  // 非固定奶妈（千咲）重复不允许
  assert.strictEqual(model.evaluateManual([['秧秧·玄翎', '千咲', '穗穗'], ['爱弥斯', '达妮娅', '千咲'], ['清宵', '莫宁', '琳奈']], '守岸人'), null);
  // 非治疗角色重复不允许
  assert.strictEqual(model.evaluateManual([['心', '莉莉', '锁暝'], ['心', '仇远', '西格莉卡'], ['爱弥斯', '达妮娅', '千咲']], '守岸人'), null);
  // 枚举组合中包含通奶复用（带 bench）
  const picks2 = ['锁暝', '散华', '守岸人', '西格莉卡', '仇远', '爱弥斯', '达妮娅', '千咲', '莉莉'];
  const combos = model._enumerateAssignmentCombos(picks2);
  assert.ok(combos.some(c => c.bench && c.teamInfos.filter(t => t.members.indexOf('守岸人') !== -1).length === 2));
  // 普通无重复组合 + 强弱对比
  const strong = model.evaluateAssignment(['秧秧·玄翎', '千咲', '穗穗', '清宵', '达妮娅', '莫宁', '绯雪', '洛瑟菈', '琳奈']);
  const weak = model.evaluateAssignment(['凌阳', '白芷', '釉瑚', '炽霞', '莫特斐', '渊武', '桃祈', '丹瑾', '秧秧'].filter(n => Rules.ROSTER_BY_NAME[n]).slice(0, 9));
  assert.ok(strong.totalScore >= weak.totalScore - 1e-6);
});

test('AI：确定性、候选动作合法，全 AI 对局 30 场无异常', () => {
  const model = ModelNS.create();
  const bot = AINS.create(model);
  // 胜率前五选：数量 5、按胜率降序、动作合法、chooseMove 选第一
  const s0 = new Rules.DraftState();
  const top5 = bot.rankMoves(s0, 'A', 5);
  assert.strictEqual(top5.length, 5);
  for (let i = 0; i < top5.length; i++) {
    assert.ok(s0.isValidMove(top5[i].name));
    assert.ok(top5[i].winProb >= 0 && top5[i].winProb <= 1);
    if (i > 0) assert.ok(top5[i - 1].winProb >= top5[i].winProb - 1e-12);
  }
  const mv0 = bot.chooseMove(s0, 'A');
  assert.strictEqual(mv0.name, top5[0].name);
  assert.strictEqual(mv0.top5.length, 5);
  const t0 = Date.now();
  let determinismChecked = false;
  for (let g = 0; g < 30; g++) {
    const st = new Rules.DraftState();
    let guard = 0;
    while (!st.finished && guard < 40) {
      guard++;
      const act = st.getNextAction();
      const mv = bot.chooseMove(st, act.side);
      assert.ok(mv && typeof mv.name === 'string');
      assert.ok(st.isValidMove(mv.name), 'AI move illegal: ' + mv.name);
      assert.ok(mv.winProb >= 0 && mv.winProb <= 1);
      st.apply(mv.name);
      if (!determinismChecked && st.history.length === 1) {
        const stB = new Rules.DraftState();
        const mv2 = bot.chooseMove(stB, 'A');
        assert.strictEqual(mv2.name, mv.name, 'AI should be deterministic');
        determinismChecked = true;
      }
    }
    assert.strictEqual(st.finished, true);
    assert.strictEqual(st.picks.A.length, 9);
    assert.strictEqual(st.picks.B.length, 9);
    assert.strictEqual(st.bans.A.length, 4);
    assert.strictEqual(st.bans.B.length, 4);
    const all = st.bans.A.concat(st.bans.B, st.picks.A, st.picks.B);
    assert.strictEqual(new Set(all).size, 26);
    const p = model.quickWinProb(st.picks.A, st.picks.B);
    assert.ok(p > 0 && p < 1);
  }
  const ms = Date.now() - t0;
  console.log('      30 局全 AI 禁选耗时 ' + ms + 'ms，平均 ' + (ms / 30).toFixed(1) + 'ms/局');
  assert.ok(ms / 30 < 3000, 'AI 单局过慢');
});

test('AI：前五选胜率不饱和（不会全是99%），补完全局双方都能组出3支合法队', () => {
  const model = ModelNS.create();
  const bot = AINS.create(model);
  // 不可组成3支合法队的9人组合：quickPoolScore 兜底不为 0
  const bad = ['凌阳', '炽霞', '渊武', '桃祈', '丹瑾', '秧秧', '秋水', '灯灯', '安可'];
  assert.ok(model.quickPoolScore(bad) > 0, 'fallback pool score should be > 0');
  let all99Steps = 0, totalSteps = 0;
  for (let g = 0; g < 4; g++) {
    const st = new Rules.DraftState();
    let guard = 0;
    while (!st.finished && guard < 40) {
      guard++;
      const act = st.getNextAction();
      const rank = bot.rankMoves(st, act.side, 5);
      totalSteps++;
      if (rank.every(x => x.winProb > 0.98)) all99Steps++;
      st.apply(rank[0].name);
    }
    assert.strictEqual(st.finished, true);
    assert.ok(model._enumerateAssignmentCombos(st.picks.A).length > 0, 'AI final picks A should form 3 legal teams');
    assert.ok(model._enumerateAssignmentCombos(st.picks.B).length > 0, 'AI final picks B should form 3 legal teams');
    assert.ok(model.quickPoolScore(st.picks.A) > 0 && model.quickPoolScore(st.picks.B) > 0);
  }
  assert.strictEqual(all99Steps, 0, 'top5 should never all saturate at 99%');
});

test('Storage：记录增删改、导入导出与权重覆盖', () => {
  const backend = new StorageNS.MemoryBackend();
  const st = StorageNS.create(backend);
  assert.strictEqual(st.loadRecords().length, 0);
  const pA = ['景燃', '尤诺', '守岸人', '爱弥斯', '琳奈', '莫宁', '清宵', '达妮娅', '千咲'];
  const pB = ['心', '锁暝', '卜灵', '卡提希娅', '夏空', '绯雪', '洛瑟菈', '穗穗', '秧秧·玄翎'];
  const r1 = st.addRecord({ humanSide: 'A', picks: { A: pA, B: pB }, bans: { A: [], B: [] }, scores: { A: 100, B: 90 }, winnerSide: 'A', winProbA: 0.6 });
  const r2 = st.addRecord({ humanSide: 'B', picks: { A: pB, B: pA }, bans: { A: [], B: [] }, scores: { A: 80, B: 110 }, winnerSide: 'B', winProbA: 0.3 });
  assert.ok(r1.id && r2.id && r1.id !== r2.id);
  assert.strictEqual(st.loadRecords().length, 2);
  st.updateRecord(r1.id, { trusted: true, note: '靠谱' });
  assert.strictEqual(st.loadRecords().find(x => x.id === r1.id).trusted, true);
  const exp = st.exportAll();
  const backend2 = new StorageNS.MemoryBackend();
  const st2 = StorageNS.create(backend2);
  const imp = st2.importAll(exp);
  assert.strictEqual(imp.imported, 2);
  assert.strictEqual(st2.loadRecords().length, 2);
  st.deleteRecord(r2.id);
  assert.strictEqual(st.loadRecords().length, 1);
  st.saveOverrides({ '景燃': { base: 8.0, f2: 1.0, f3: 1.0 } });
  assert.strictEqual(st.loadOverrides()['景燃'].base, 8.0);
  st.clearOverrides();
  assert.deepStrictEqual(st.loadOverrides(), {});
  assert.throws(() => st.importAll('not json'), /JSON|Unexpected/);
});

test('Model：胜率公式（分差/总分相对优势 logistic，k=4，对称且夹在 1%~99%）', () => {
  const model = ModelNS.create();
  assert.strictEqual(model.winProbK, 4);
  assert.strictEqual(model.winProb(5000, 5000), 0.5);
  const p1 = model.winProb(500, 300);
  const expected = 1 / (1 + Math.exp(-model.winProbK * (500 - 300) / (500 + 300)));
  assert.ok(Math.abs(p1 - expected) < 1e-9);
  // 相对分差相同 -> 胜率相同（不是绝对分差）
  assert.ok(Math.abs(model.winProb(500, 300) - model.winProb(5000, 3000)) < 1e-9);
  // 对称性
  assert.ok(Math.abs(model.winProb(600, 400) + model.winProb(400, 600) - 1) < 1e-9);
  // 夹在 1%~99%，极端分差下接近理论上限但不越界
  assert.ok(model.winProb(100000, 1) <= 0.99 && model.winProb(100000, 1) >= 0.98);
  assert.ok(model.winProb(1, 100000) >= 0.01 && model.winProb(1, 100000) <= 0.02);
  assert.strictEqual(model.winProb(0, 0), 0.5);
  // 玄方杯第一场实际分差：15764 vs 14889
  const pm = model.winProb(15764, 14889);
  assert.ok(pm > 0.5 && pm < 0.6, 'match1 win prob should be modest: ' + pm);
});

test('Model：合法配队白名单（定位规则：1主C+1副C+1奶/辅、千咲仅效应队、无椿非散华、3500分下限、默认4000分）', () => {
  const model = ModelNS.create();
  const sx = model.teamPower(['锁暝', '散华', '守岸人']);
  assert.strictEqual(sx.valid, true);
  assert.ok(sx.dps > 8, '锁暝/散华/守岸人应有拉表 DPS，实际 ' + sx.dps);
  // 用户校对：秧秧+琳奈、椿非散华 不合法
  assert.strictEqual(model.teamPower(['秧秧·玄翎', '琳奈', '莉莉']).valid, false);
  assert.strictEqual(model.teamPower(['椿', '洛可可', '守岸人']).valid, false);
  // 双奶妈/同定位重复 不合法
  assert.strictEqual(model.teamPower(['景燃', '守岸人', '维里奈']).valid, false);
  assert.strictEqual(model.teamPower(['景燃', '守岸人', '维里奈']).dps, 0);
  // 千咲只能进效应队
  assert.strictEqual(model.teamPower(['景燃', '尤诺', '千咲']).valid, false);
  assert.strictEqual(model.teamPower(['椿', '散华', '千咲']).valid, false);
  assert.strictEqual(model.teamPower(['爱弥斯', '达妮娅', '千咲']).valid, true);
  // 合法但未知分数：默认 4000 分档（DST 约 7.012 万）
  const cs = model.teamPower(['椿', '散华', '守岸人']);
  assert.strictEqual(cs.valid, true);
  assert.ok(Math.abs(cs.dps - model.raw.default_team_dps_wan) < 0.05, '未知分数默认档 DPS: ' + cs.dps);
  const neutralScore = cs.dps * 10000 * model.k * 0.000834 * 120;
  assert.ok(Math.abs(neutralScore - 4000) < 2, 'default should map to 4000 score, got ' + neutralScore);
  // 低于 3500 分档的合法队标记 weak，仍保留候选但优先级降权（极端情况可选用）
  const weak = model.teamPower(['相里要', '琳奈', '守岸人']);
  assert.strictEqual(weak.valid, true);
  assert.strictEqual(weak.weak, true);
  const weakPool = ['相里要', '琳奈', '守岸人', '爱弥斯', '达妮娅', '千咲', '卡提希娅', '夏空', '心'];
  assert.ok(model.quickPoolScore(weakPool) >= 0);
  const weakPrio = model.pickPriority(['相里要', '琳奈'], '守岸人');
  assert.ok(weakPrio > 10, 'weak team should still contribute to pickPriority (soft penalty), got ' + weakPrio);
  // 菲比+漂泊者 队伍不再错误套用赞菲光(赞妮主C) 8.81万，回到默认 4000 分档
  const fb = model.teamPower(['卜灵', '漂泊者', '菲比']);
  assert.ok(Math.abs(fb.dps - model.raw.default_team_dps_wan) < 0.01, '菲光队伍应为默认 4000 分档，got ' + fb.dps);
  const zan = model.teamPower(['赞妮', '菲比', '漂泊者']);
  assert.ok(Math.abs(zan.dps - 8.81) < 0.01, '赞菲光（赞妮主C）仍保留 8.81 万拉表值');
  // 西仇卜/西仇穗 不再套用西仇守 9.19 万，回到默认 4000 分档；西仇守/西仇莉/西仇维保留各自实测拉表值
  assert.ok(Math.abs(model.teamPower(['西格莉卡','仇远','卜灵']).dps - model.raw.default_team_dps_wan) < 0.01);
  assert.ok(Math.abs(model.teamPower(['西格莉卡','仇远','穗穗']).dps - model.raw.default_team_dps_wan) < 0.01);
  assert.ok(Math.abs(model.teamPower(['西格莉卡','仇远','守岸人']).dps - 9.19) < 0.01);
  assert.ok(Math.abs(model.teamPower(['西格莉卡','仇远','莉莉']).dps - 10.07) < 0.01);
});

test('Model：setOverrides 只改选人优先度与缓存失效，不改写拉表队伍 DPS', () => {
  const model = ModelNS.create();
  const baseDps = model.teamPower(['景燃', '尤诺', '守岸人']).dps;
  const prio0 = model.pickPriority([], '景燃');
  model.setOverrides({ '景燃': { base: 10.0 } });
  assert.strictEqual(model.teamPower(['景燃', '尤诺', '守岸人']).dps, baseDps);
  const prio1 = model.pickPriority([], '景燃');
  assert.ok(prio1 > prio0, 'override base should raise pick priority');
  model.resetWeights();
  assert.strictEqual(model.pickPriority([], '景燃'), prio0);
});

console.log('\n核心逻辑测试通过：' + passed + ' 项');
if (process.exitCode) process.exit(process.exitCode);
