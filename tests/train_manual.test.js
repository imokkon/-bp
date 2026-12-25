/* 只用人工队数据的 AI 训练模块测试：验证输入解析 / 模型构建 / 模拟 / 输出每一步 */
'use strict';
const assert = require('assert');
const path = require('path');
const tm = require(path.join(__dirname, '..', 'scripts', 'train_ai_manual.js'));
const Rules = require(path.join(__dirname, '..', 'js', 'rules.js'));

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('PASS  ' + name); }
  catch (e) { console.log('FAIL  ' + name); console.log('      ' + e.message); process.exitCode = 1; }
}

test('parseManualData：解析 CSV（key,members,dps,... 格式）', () => {
  const csv = [
    'key,members,dps,score,source,updatedAt',
    '千咲|秧秧·玄翎|穗穗,千咲/秧秧·玄翎/穗穗,12.38,7062,实测,2026-12-21T00:00:00Z',
    '心|莉莉|锁暝,心/莉莉/锁暝,12.12,6914,实测,2026-12-21T00:00:00Z'
  ].join('\n');
  const teams = tm.parseManualData(csv);
  assert.strictEqual(teams.length, 2);
  assert.deepStrictEqual(teams[0].members, ['千咲', '秧秧·玄翎', '穗穗']);
  assert.ok(Math.abs(teams[0].dps - 12.38) < 1e-6);
  assert.strictEqual(teams[0].source, '实测');
});

test('parseManualData：解析 JSON（含 score 自动换算 dps）', () => {
  const json = JSON.stringify([{ members: ['爱弥斯', '琳奈', '莫宁'], score: 5704, source: '实测' }]);
  const teams = tm.parseManualData(json);
  assert.strictEqual(teams.length, 1);
  assert.ok(Math.abs(teams[0].dps - 10.0) < 0.02, 'score 5704 应约等于 10 万 dps，实际 ' + teams[0].dps);
});

test('parseManualData：跳过不合法行', () => {
  const csv = 'key,members,dps,score,source,updatedAt\n非法,只有/两个,5,2852,实测,2026-12-21T00:00:00Z\n有效|队伍|三,有效/队伍/三,9.0,5134,实测,2026-12-21T00:00:00Z';
  const teams = tm.parseManualData(csv);
  assert.strictEqual(teams.length, 1);
});

test('determineMain：优先 is_main=1 的角色', () => {
  const main = tm.determineMain(['秧秧·玄翎', '千咲', '穗穗']); // 秧秧·玄翎 is_main=1
  assert.strictEqual(main, '秧秧·玄翎');
});

test('buildManualModel：只用人工队伍建模型', () => {
  const teams = [
    { members: ['千咲', '秧秧·玄翎', '穗穗'], dps: 12.38, source: '实测' },
    { members: ['心', '莉莉', '锁暝'], dps: 12.12, source: '实测' }
  ];
  const model = tm.buildManualModel(teams);
  assert.strictEqual(model.validTeams.size, 2);
  const key = ['千咲', '秧秧·玄翎', '穗穗'].sort().join('|');
  assert.ok(model.validTeams.has(key));
  // 未收录队伍默认 2500 分弱队（valid=true, weak=true）
  assert.strictEqual(model.teamPower(['凌阳', '白芷', '釉瑚']).valid, true);
  assert.strictEqual(model.teamPower(['凌阳', '白芷', '釉瑚']).weak, true);
});

test('runTraining：跑 AI 模拟返回完整统计', () => {
  const teams = [
    { members: ['千咲', '秧秧·玄翎', '穗穗'], dps: 12.38, source: '实测' },
    { members: ['心', '莉莉', '锁暝'], dps: 12.12, source: '实测' },
    { members: ['爱弥斯', '琳奈', '莫宁'], dps: 10.08, source: '实测' },
    { members: ['清宵', '达妮娅', '莫宁'], dps: 11.08, source: '实测' },
    { members: ['千咲', '心', '锁暝'], dps: 11.06, source: '实测' },
    { members: ['心', '莫宁', '锁暝'], dps: 11.0, source: '实测' }
  ];
  const model = tm.buildManualModel(teams);
  const s = tm.runTraining(model, 3);
  assert.strictEqual(s.N, 3);
  assert.strictEqual(s.gameLines.length, 3);
  assert.ok(s.winA + s.winB === 3, '胜负场次应等于局数');
  assert.ok(typeof s.avgA === 'number' && isFinite(s.avgA));
  assert.ok(Object.keys(s.banCount).length > 0, '应有 BAN 统计');
});

test('formatReport：输出包含关键字段', () => {
  const s = { N: 1, ms: 100, winA: 1, winB: 0, avgA: 5000, avgB: 4000, pA: 0.6, banCount: { '心': 1 }, pickCount: { '千咲': 1 }, teamUse: { '千咲/心/锁暝': 1 }, gameLines: ['第1局'] };
  const r = tm.formatReport(s);
  assert.ok(r.indexOf('胜场：A 1') !== -1);
  assert.ok(r.indexOf('最常见 BAN') !== -1);
  assert.ok(r.indexOf('第1局') !== -1);
});

console.log('\n训练模块测试通过：' + passed + ' 项');
