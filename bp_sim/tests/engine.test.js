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

test('规则序列：18 步展开 26 个单人动作，数量与顺序正确', () => {
  const acts = Rules.DRAFT_ACTIONS;
  assert.strictEqual(acts.length, 26);
  const cnt = (side, action) => acts.filter(a => a.side === side && a.action === action).length;
  assert.strictEqual(cnt('A', 'ban'), 3);
  assert.strictEqual(cnt('B', 'ban'), 3);
  assert.strictEqual(cnt('A', 'pick'), 10);
  assert.strictEqual(cnt('B', 'pick'), 10);
  assert.strictEqual(Data.DRAFT_STEPS.length, 18);
  // 第 11/12 步第二轮 B 先 ban，A 后 ban；第 18 步 A PICK 1
  assert.deepStrictEqual(Data.DRAFT_STEPS[10], { side: 'B', action: 'ban', count: 1, round: 2 });
  assert.deepStrictEqual(Data.DRAFT_STEPS[11], { side: 'A', action: 'ban', count: 1, round: 2 });
  assert.deepStrictEqual(Data.DRAFT_STEPS[17], { side: 'A', action: 'pick', count: 1, round: 2 });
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
  assert.strictEqual(st.bans.A.length, 3);
  assert.strictEqual(st.bans.B.length, 3);
  assert.strictEqual(st.picks.A.length, 10);
  assert.strictEqual(st.picks.B.length, 10);
  const all = st.bans.A.concat(st.bans.B, st.picks.A, st.picks.B);
  assert.strictEqual(new Set(all).size, 26);
  assert.throws(() => st.apply(names[0]), /finished/);
  // clone / toJSON / fromJSON
  const st2 = Rules.DraftState.fromJSON(st.toJSON());
  assert.strictEqual(st2.finished, true);
  assert.deepStrictEqual(st2.picks, st.picks);
  assert.strictEqual(st2.legalMoves().length, names.length - 26);
});

test('Model：队伍强度、抗性/特性与接力计分（第9期/S2P4 奇点扩张）', () => {
  const model = ModelNS.create();
  const w = model.waves;
  assert.deepStrictEqual(w.map(x => x.name), ['飞廉之猩', '达妮娅', '无冠者', '辛吉勒姆', '矩阵奇藏']);
  assert.deepStrictEqual(w.map(x => x.resist_element), ['气动', '热熔', '湮灭', '衍射', null]);
  // 景月守（热熔主C）vs 达妮娅（热熔抗性）=> 0.5 倍；vs 飞廉之猩（气动抗性）=> 1.0
  const jys = model.teamPower(['景燃', '尤诺', '守岸人']);
  assert.ok(Math.abs(model.resMultiplier(jys, w[0]) - 1.0) < 1e-6);
  assert.ok(Math.abs(model.resMultiplier(jys, w[1]) - 0.5) < 1e-6);
  // 露帕：热熔无视抗性 => 0.85
  const lp = model.teamPower(['景燃', '露帕', '守岸人']);
  assert.ok(Math.abs(model.resMultiplier(lp, w[1]) - 0.85) < 1e-6);
  // 飞廉之猩特性：无谐度破坏 0.8；带谐度破坏(达妮娅) 1.3
  assert.ok(Math.abs(model.traitMultiplier(jys, w[0]) - 0.80) < 1e-6);
  const dynT = model.teamPower(['爱弥斯', '达妮娅', '千咲']);
  assert.ok(Math.abs(model.traitMultiplier(dynT, w[0]) - 1.30) < 1e-6);
  // 达妮娅特性：霜渐队（绯雪/洛瑟菈/穗穗）=> 1.30
  const fxs = model.teamPower(['绯雪', '洛瑟菈', '穗穗']);
  assert.ok(Math.abs(model.traitMultiplier(fxs, w[1]) - 1.30) < 1e-6);
  // 无冠者同奏特性：心/锁暝 => 1.30
  const xls = model.teamPower(['心', '锁暝', '守岸人']);
  assert.ok(Math.abs(model.traitMultiplier(xls, w[2]) - 1.30) < 1e-6);
  // 辛吉勒姆：声骸队 西格莉卡/仇远 => 1.55；普通队 1.05
  const echoTeam = model.teamPower(['西格莉卡', '仇远', '守岸人']);
  assert.ok(Math.abs(model.traitMultiplier(echoTeam, w[3]) - 1.55) < 1e-6);
  assert.ok(Math.abs(model.traitMultiplier(jys, w[3]) - 1.05) < 1e-6);
  // 接力模拟合理性与单调性
  const relay = model.simulateRelay([jys, lp, xls]);
  assert.strictEqual(relay.teamScores.length, 3);
  assert.ok(relay.totalScore > 0 && isFinite(relay.totalScore));
  assert.ok(relay.teamScores.every(s => s.score >= 0));
  // 全部清完 5 波时总分上限 = R1 满分之和（4×4680 + 6665 ≈ 25385）
  assert.ok(relay.totalScore <= 25386);
});

test('Model：evaluateAssignment 完整枚举给出合法分队', () => {
  const model = ModelNS.create();
  const picks = ['景燃', '尤诺', '守岸人', '爱弥斯', '琳奈', '莫宁', '清宵', '达妮娅', '千咲', '露帕'];
  const a = model.evaluateAssignment(picks);
  assert.strictEqual(a.orderedTeams.length, 3);
  const flat = [].concat(a.orderedTeams[0], a.orderedTeams[1], a.orderedTeams[2]);
  assert.strictEqual(flat.length, 9);
  assert.strictEqual(new Set(flat).size, 9);
  assert.ok(picks.indexOf(a.bench) !== -1);
  assert.ok(a.bench !== flat[0] && flat.indexOf(a.bench) === -1);
  // 覆盖 10 人中 9 人，且与 picks 一致
  flat.forEach(n => assert.ok(picks.indexOf(n) !== -1));
  assert.ok(a.totalScore > 0);
  // 相同 picks 的确定性
  const a2 = model.evaluateAssignment(picks);
  assert.strictEqual(a.totalScore, a2.totalScore);
  // 对比：队伍更强 -> 总分不低于明显更弱的组合
  const strong = model.evaluateAssignment(['秧秧·玄翎', '千咲', '穗穗', '清宵', '达妮娅', '莫宁', '绯雪', '洛瑟菈', '琳奈', '守岸人']);
  const weak = model.evaluateAssignment(['凌阳', '白芷', '釉瑚', '炽霞', '莫特斐', '渊武', '桃祈', '丹瑾', '秧秧', '秋棠'].filter(n => Rules.ROSTER_BY_NAME[n]).concat(['鉴心', '散华', '秋水', '灯灯']).slice(0, 10));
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
    assert.strictEqual(st.picks.A.length, 10);
    assert.strictEqual(st.picks.B.length, 10);
    assert.strictEqual(st.bans.A.length, 3);
    assert.strictEqual(st.bans.B.length, 3);
    const all = st.bans.A.concat(st.bans.B, st.picks.A, st.picks.B);
    assert.strictEqual(new Set(all).size, 26);
    const p = model.quickWinProb(st.picks.A, st.picks.B);
    assert.ok(p > 0 && p < 1);
  }
  const ms = Date.now() - t0;
  console.log('      30 局全 AI 禁选耗时 ' + ms + 'ms，平均 ' + (ms / 30).toFixed(1) + 'ms/局');
  assert.ok(ms / 30 < 3000, 'AI 单局过慢');
});

test('Storage：记录增删改、导入导出与权重覆盖', () => {
  const backend = new StorageNS.MemoryBackend();
  const st = StorageNS.create(backend);
  assert.strictEqual(st.loadRecords().length, 0);
  const pA = ['景燃', '尤诺', '守岸人', '爱弥斯', '琳奈', '莫宁', '清宵', '达妮娅', '千咲', '露帕'];
  const pB = ['心', '锁暝', '卜灵', '卡提希娅', '夏空', '绯雪', '洛瑟菈', '穗穗', '秧秧·玄翎', '莉莉'];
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

test('Model：胜率公式（分差/总分相对优势 logistic，k=10，对称且夹在 1%~99%）', () => {
  const model = ModelNS.create();
  assert.strictEqual(model.winProbK, 10);
  assert.strictEqual(model.winProb(5000, 5000), 0.5);
  const p1 = model.winProb(500, 300);
  const expected = 1 / (1 + Math.exp(-10 * (500 - 300) / (500 + 300)));
  assert.ok(Math.abs(p1 - expected) < 1e-9);
  // 相对分差相同 -> 胜率相同（不是绝对分差）
  assert.ok(Math.abs(model.winProb(500, 300) - model.winProb(5000, 3000)) < 1e-9);
  // 对称性
  assert.ok(Math.abs(model.winProb(600, 400) + model.winProb(400, 600) - 1) < 1e-9);
  // 夹在 1%~99%
  assert.strictEqual(model.winProb(100000, 1), 0.99);
  assert.strictEqual(model.winProb(1, 100000), 0.01);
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
  const weakPool = ['相里要', '琳奈', '守岸人', '爱弥斯', '达妮娅', '千咲', '卡提希娅', '夏空', '千咲', '心'].slice(0, 10);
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
