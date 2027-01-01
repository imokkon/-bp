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

test('规则序列：26 步单人禁选，各禁 4 选 9，数量与顺序正确', () => {
  const acts = Rules.DRAFT_ACTIONS;
  assert.strictEqual(acts.length, 26);
  const cnt = (side, action) => acts.filter(a => a.side === side && a.action === action).length;
  assert.strictEqual(cnt('A', 'ban'), 4);
  assert.strictEqual(cnt('B', 'ban'), 4);
  assert.strictEqual(cnt('A', 'pick'), 9);
  assert.strictEqual(cnt('B', 'pick'), 9);
  assert.strictEqual(Data.DRAFT_STEPS.length, 26);
  // 新版蛇形 26 步：第 5 步 A 先 pick；第 13/14 A/B pick；第 15 B ban；第 26 B pick
  assert.deepStrictEqual(Data.DRAFT_STEPS[4], { side: 'A', action: 'pick', count: 1, round: 1 });
  assert.deepStrictEqual(Data.DRAFT_STEPS[12], { side: 'A', action: 'pick', count: 1, round: 1 });
  assert.deepStrictEqual(Data.DRAFT_STEPS[13], { side: 'B', action: 'pick', count: 1, round: 1 });
  assert.deepStrictEqual(Data.DRAFT_STEPS[14], { side: 'B', action: 'ban', count: 1, round: 2 });
  assert.deepStrictEqual(Data.DRAFT_STEPS[25], { side: 'B', action: 'pick', count: 1, round: 2 });
  assert.strictEqual(Data.DRAFT_STEPS.map(function (s) { return s.side + s.action[0]; }).join(' '),
    'Ab Bb Ab Bb Ap Bp Bp Ap Ap Bp Bp Ap Ap Bp Bb Ab Ab Bb Bp Ap Ap Bp Bp Ap Ap Bp');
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

test('Model：队伍强度、抗性/特性与接力计分（S3第一阶段 奇点扩张）', () => {
  const model = ModelNS.create();
  const w = model.waves;
  assert.deepStrictEqual(w.map(x => x.name), ['无常凶鹭', '海维夏', '飞廉之猩', '天演溯心', '矩阵奇藏']);
  assert.deepStrictEqual(w.map(x => x.resist_element), ['湮灭', '衍射', '气动', '导电', null]);
  const jys = model.teamPower(['景燃', '尤诺', '守岸人']);
  // 飞廉之猩（气动）特性：无谐度破坏 0.8；带谐度破坏(达妮娅) 1.3
  assert.ok(Math.abs(model.traitMultiplier(jys, w[2]) - 0.80) < 1e-6);
  const dynT = model.teamPower(['爱弥斯', '达妮娅', '千咲']);
  assert.ok(Math.abs(model.traitMultiplier(dynT, w[2]) - 1.30) < 1e-6);
  // 无常凶鹭（湮灭）：带治疗 1.10
  assert.ok(Math.abs(model.traitMultiplier(jys, w[0]) - 1.10) < 1e-6);
  // 天演溯心（导电）：响应同奏叠悖谬，主C同奏 => 1.30
  const xls = model.teamPower(['心', '锁暝', '守岸人']);
  assert.ok(model.traitMultiplier(xls, w[3]) > 1.0);
  // 保守抗性：高抗按材料 40%（逆抗 0.75）；千咲/穗穗无视抗性只对自身，不惠及主C秧秧
  const ann = model.teamPower(['千咲', '秧秧·玄翎', '穗穗']);
  assert.ok(Math.abs(model.resMultiplier(ann, w[0]) - 0.75) < 1e-6, '单C主元素逆抗应为0.75，实际 ' + model.resMultiplier(ann, w[0]));
  // 菲比是全队衍射减抗：赞妮主C打海维夏可吃 0.85
  const zanni = model.teamPower(['漂泊者', '菲比', '赞妮']);
  assert.ok(Math.abs(model.resMultiplier(zanni, w[1]) - 0.85) < 1e-6, '菲比全队减抗应为0.85，实际 ' + model.resMultiplier(zanni, w[1]));
  // 双C按实测占比加权：今汐(衍射46.7%)+心(导电53.3%)打海维夏，期望约 0.883
  const jx = model.teamPower(['今汐', '守岸人', '心']);
  const jxRes = model.resMultiplier(jx, w[1]);
  assert.ok(jxRes > 0.86 && jxRes < 0.91, '双C加权抗性应约0.883，实际 ' + jxRes);
  // 44/45/46 与 43 的保守公式：43 至少 1.20，而不是旧 1.05/1.00
  assert.ok(model.buffMultiplier(jys, '43') >= 1.20 - 1e-9, '43 应至少 1.20，实际 ' + model.buffMultiplier(jys, '43'));
  assert.ok(model.buffMultiplier(jx, '43') > 1.30, '高技能占比队 43 应明显高于 1.30');
  // 双下一位拐冲突保守折扣
  assert.ok(Math.abs(model.synergyMultiplier(model.teamPower(['嘉贝莉娜', '仇远', '露帕'])) - 0.88) < 1e-9);
  // 本期角色增益（如珂莱塔/卜灵/桃祈队）计入 _roleBuff
  assert.ok(model.teamPower(['卜灵', '桃祈', '珂莱塔'])._roleBuff > 1.2, '珂莱塔角色强化应生效');
  // 默认 4000 占位队不叠加角色强化（防止占位队被 +25% 放大虚高）
  const jyDef = model.teamPower(['千咲', '夏空', '忌炎']);
  assert.strictEqual(jyDef.conf, 'default');
  assert.strictEqual(jyDef._roleBuff, 1, '默认占位队不吃角色强化倍率');
  // 接力模拟合理性与单调性
  const lp = model.teamPower(['景燃', '露帕', '守岸人']);
  const relay = model.simulateRelay([jys, lp, xls]);
  assert.strictEqual(relay.teamScores.length, 3);
  assert.ok(relay.totalScore > 0 && isFinite(relay.totalScore));
  assert.ok(relay.teamScores.every(s => s.score >= 0));
  // 全部清完 5 波时总分上限 = R1 满分之和（4×4680 + 6665 ≈ 25385）
  assert.ok(relay.totalScore <= 25386);
});

test('Model：evaluateAssignment 完整枚举给出合法分队', () => {
  const model = ModelNS.create();
  const picks = ['景燃', '尤诺', '守岸人', '爱弥斯', '琳奈', '莫宁', '清宵', '达妮娅', '千咲'];
  const a = model.evaluateAssignment(picks);
  assert.strictEqual(a.orderedTeams.length, 3);
  const flat = [].concat(a.orderedTeams[0], a.orderedTeams[1], a.orderedTeams[2]);
  assert.strictEqual(flat.length, 9);
  assert.ok(new Set(flat).size >= 8, '2 体力奶妈可能跨队重复'); // 去重后 8 或 9
  assert.ok(a.bench === null || typeof a.bench === 'string' || Array.isArray(a.bench));
  // 覆盖 9 人（可含重复），且与 picks 一致
  flat.forEach(n => assert.ok(picks.indexOf(n) !== -1));
  assert.ok(a.totalScore > 0);
  // 相同 picks 的确定性
  const a2 = model.evaluateAssignment(picks);
  assert.strictEqual(a.totalScore, a2.totalScore);
  // 对比：队伍更强 -> 总分不低于明显更弱的组合
  const strong = model.evaluateAssignment(['秧秧·玄翎', '千咲', '穗穗', '清宵', '达妮娅', '莫宁', '绯雪', '洛瑟菈', '琳奈']);
  const weak = model.evaluateAssignment(['凌阳', '白芷', '釉瑚', '炽霞', '莫特斐', '渊武', '桃祈', '丹瑾', '秧秧'].filter(n => Rules.ROSTER_BY_NAME[n]).concat(['鉴心', '散华', '秋水', '灯灯']).slice(0, 9));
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

test('Model：胜率公式（分差/总分相对优势 logistic，k=4，对称且夹在 0~1）', () => {
  const model = ModelNS.create();
  assert.strictEqual(model.winProbK, 4);
  assert.strictEqual(model.winProb(5000, 5000), 0.5);
  const p1 = model.winProb(500, 300);
  const expected = 1 / (1 + Math.exp(-4 * (500 - 300) / (500 + 300)));
  assert.ok(Math.abs(p1 - expected) < 1e-9);
  // 相对分差相同 -> 胜率相同（不是绝对分差）
  assert.ok(Math.abs(model.winProb(500, 300) - model.winProb(5000, 3000)) < 1e-9);
  // 对称性
  assert.ok(Math.abs(model.winProb(600, 400) + model.winProb(400, 600) - 1) < 1e-9);
  // 夹在 0~1（k=4 时 logistic 最高约 0.982，不会触到 0.99 上界）
  assert.ok(model.winProb(100000, 1) > 0.98);
  assert.ok(model.winProb(1, 100000) < 0.02);
  assert.strictEqual(model.winProb(0, 0), 0.5);
  // 玄方杯第一场实际分差：15764 vs 14889
  const pm = model.winProb(15764, 14889);
  assert.ok(pm > 0.5 && pm < 0.6, 'match1 win prob should be modest: ' + pm);
});

test('Model：合法配队白名单（定位规则：1主C+1副C+1奶/辅、千咲仅效应队、无椿非散华、3500分下限、默认4000分、椿默认3500分）', () => {
  const model = ModelNS.create();
  const sx = model.teamPower(['锁暝', '散华', '守岸人']);
  assert.strictEqual(sx.valid, true);
  assert.ok(sx.dps > 8, '锁暝/散华/守岸人应有拉表 DPS，实际 ' + sx.dps);
  // 用户校对：秧秧+琳奈、椿非散华 不合法 → 默认 2500 分弱队
  const invalidDps = 2500 / (10000 * model.k * 0.000834 * 120);
  assert.strictEqual(model.teamPower(['秧秧·玄翎', '琳奈', '莉莉']).valid, true);
  assert.strictEqual(model.teamPower(['秧秧·玄翎', '琳奈', '莉莉']).weak, true);
  assert.strictEqual(model.teamPower(['椿', '洛可可', '守岸人']).valid, true);
  assert.strictEqual(model.teamPower(['椿', '洛可可', '守岸人']).weak, true);
  // 双奶妈/同定位重复 不合法 → 默认 2500 分弱队
  assert.strictEqual(model.teamPower(['景燃', '守岸人', '维里奈']).valid, true);
  assert.strictEqual(model.teamPower(['景燃', '守岸人', '维里奈']).weak, true);
  assert.ok(Math.abs(model.teamPower(['景燃', '守岸人', '维里奈']).dps - invalidDps) < 0.01, '不合法默认2500分 DPS: ' + model.teamPower(['景燃', '守岸人', '维里奈']).dps);
  // 通用奶妈不能当主C：有非奶主C时 chooseMain 不选核心奶妈
  assert.strictEqual(model.chooseMain(['守岸人', '维里奈', '心']), '心');
  assert.strictEqual(model.chooseMain(['穗穗', '卜灵', '景燃']), '景燃');
  // 不合法/未收录兜底队不吃 Buff/抗性/特性，单队 120 秒中性分固定 2500
  const invalidSingle = model.simulateRelay([model.teamPower(['景燃', '守岸人', '维里奈'])]);
  assert.ok(Math.abs(invalidSingle.totalScore - 2500) < 0.5, '不合法单队应约 2500 分，实际 ' + invalidSingle.totalScore);
  const validDefaultSingle = model.simulateRelay([model.teamPower(['卜灵', '漂泊者', '菲比'])]);
  assert.ok(validDefaultSingle.totalScore > 3000, '合法默认4000队仍应吃环境乘数');
  // 千咲只能进效应队，其余默认 2500 分弱队
  assert.strictEqual(model.teamPower(['景燃', '尤诺', '千咲']).valid, true);
  assert.strictEqual(model.teamPower(['景燃', '尤诺', '千咲']).weak, true);
  assert.strictEqual(model.teamPower(['椿', '散华', '千咲']).valid, true);
  assert.strictEqual(model.teamPower(['椿', '散华', '千咲']).weak, true);
  assert.strictEqual(model.teamPower(['爱弥斯', '达妮娅', '千咲']).valid, true);
  // 合法但未知分数：默认 4000 分档（DST 约 7.012 万）
  const cs = model.teamPower(['卜灵', '漂泊者', '菲比']);
  assert.strictEqual(cs.valid, true);
  assert.ok(Math.abs(cs.dps - model.raw.default_team_dps_wan) < 0.05, '未知分数默认档 DPS: ' + cs.dps);
  const neutralScore = cs.dps * 10000 * model.k * 0.000834 * 120;
  assert.ok(Math.abs(neutralScore - 4000) < 2, 'default should map to 4000 score, got ' + neutralScore);
  // 椿队伍默认 3500 分档（约 6.135 万），标记 weak
  const chun = model.teamPower(['椿', '散华', '守岸人']);
  assert.strictEqual(chun.valid, true);
  assert.strictEqual(chun.weak, true);
  const chunScore = chun.dps * 10000 * model.k * 0.000834 * 120;
  assert.ok(Math.abs(chunScore - 3500) < 2, '椿 should default to 3500 score, got ' + chunScore);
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

test('Model：任意 3 人队伍上传覆盖后按实测分生效（未收录队伍也可上传）', () => {
  const model = ModelNS.create();
  const freeTeam = ['安可', '散华', '锁暝'];
  const freeKey = freeTeam.slice().sort().join('|');
  const invalidDps = 2500 / (10000 * model.k * 0.000834 * 120);
  assert.strictEqual(model.validTeams.has(freeKey), false);
  assert.strictEqual(model.teamPower(freeTeam).source, 'invalid');
  assert.ok(Math.abs(model.teamPower(freeTeam).dps - invalidDps) < 0.001);

  model.setTeamOverrides({ [freeKey]: { dps: 9.1, score: 5191, source: '人工录入' } });
  const info = model.teamPower(freeTeam);
  assert.strictEqual(info.valid, true);
  assert.strictEqual(info.weak, false);
  assert.strictEqual(info.source, '手动上传分数 · 人工录入');
  assert.ok(Math.abs(info.dps - 9.1) < 1e-9, 'uploaded dps should apply to unlisted team: ' + info.dps);
  assert.ok(model.validTeams.has(freeKey));
  const eff = model.teamWaveDps(info, model.waves[0]);
  assert.ok(isFinite(eff) && eff > 0, 'unlisted uploaded team should have finite wave dps');
  const relay = model.simulateRelay([info]);
  assert.ok(relay.totalScore > 1000, 'unlisted uploaded team should score by uploaded dps, got ' + relay.totalScore);

  // 非法/未知成员覆盖与异常 dps 安全忽略，不让模型崩溃
  model.setTeamOverrides({
    [freeKey]: { dps: 9.1, score: 5191, source: '人工录入' },
    '安可|不存在角色|锁暝': { dps: 9.1, score: 5191, source: '人工录入' },
    '安可|散华|锁暝|多余': { dps: 9.1, score: 5191, source: '人工录入' },
    '安可|锁暝|守岸人': { dps: -5, score: 0, source: '异常' }
  });
  assert.strictEqual(model.teamPower(freeTeam).source, '手动上传分数 · 人工录入');
  assert.strictEqual(model.teamPower(['安可', '锁暝', '守岸人']).source, 'invalid');

  // 已上传实测分的队伍无视黑名单；只有未上传分数的黑名单队伍才排除
  model.setTeamBlacklist({ [freeKey]: { reason: 'impossible' } });
  assert.strictEqual(model.teamPower(freeTeam).valid, true);
  assert.strictEqual(model.teamPower(freeTeam).source, '手动上传分数 · 人工录入');
  model.setTeamOverrides({});
  assert.strictEqual(model.teamPower(freeTeam).valid, false);
  assert.strictEqual(model.teamPower(freeTeam).source, 'blacklisted');
  model.setTeamBlacklist({});
  model.setTeamOverrides({ [freeKey]: { dps: 9.1, score: 5191, source: '人工录入' } });
  assert.strictEqual(model.teamPower(freeTeam).valid, true);
  assert.strictEqual(model.teamPower(freeTeam).source, '手动上传分数 · 人工录入');

  // 清除覆盖与黑名单后恢复未收录默认 2500
  model.setTeamOverrides({});
  model.setTeamBlacklist({});
  assert.strictEqual(model.teamPower(freeTeam).source, 'invalid');
  assert.ok(Math.abs(model.teamPower(freeTeam).dps - invalidDps) < 0.001);
});

console.log('\n核心逻辑测试通过：' + passed + ' 项');
if (process.exitCode) process.exit(process.exitCode);
