/* 角色基础权重训练模块测试（内置队伍分数表岭回归）
 * 运行：node tests/train_weights.test.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const tw = require(path.join(ROOT, 'scripts', 'train_ai_weights.js'));
const Data = require(path.join(ROOT, 'js', 'data.js'));

let passed = 0;
const tests = [];
function test(name, fn) { tests.push({ name: name, fn: fn }); }

test('parseArgs：默认预览模式，--apply/--lambda/--team-scores 可解析', () => {
  const a = tw.parseArgs([]);
  assert.strictEqual(a.apply, false);
  assert.strictEqual(a.lambda, 1);
  assert.strictEqual(a.folds, 5);
  assert.strictEqual(a.teamScores, null);
  const b = tw.parseArgs(['--apply', '--lambda=2.5', '--w-default=0.1', '--w-high=2', '--folds=3', '--team-scores=foo.csv']);
  assert.strictEqual(b.apply, true);
  assert.strictEqual(b.lambda, 2.5);
  assert.strictEqual(b.wDefault, 0.1);
  assert.strictEqual(b.wHigh, 2);
  assert.strictEqual(b.folds, 3);
  assert.strictEqual(b.teamScores, 'foo.csv');
});

test('mergeTeamScoreOverrides：已有队伍更新 dps、未收录队伍新增、非法跳过', () => {
  const raw = Data.RAW || Data;
  const beforeLen = raw.valid_teams.length;
  const merged = tw.mergeTeamScoreOverrides(raw, {
    '守岸人|尤诺|景燃': { dps: 9.992, score: 5700, source: '人工录入' },
    '安可|散华|锁暝': { dps: 9.1, score: 5191, source: '人工录入' },
    '安可|不存在|锁暝': { dps: 9.1, score: 5191, source: '异常' },
    '安可|锁暝|守岸人': { dps: -1, score: 0, source: '删除' }
  });
  assert.strictEqual(merged.total, 4);
  assert.strictEqual(merged.updated, 1);
  assert.strictEqual(merged.added, 1);
  assert.strictEqual(merged.skipped, 2);
  assert.strictEqual(merged.raw.valid_teams.length, beforeLen + 1);
  assert.strictEqual(raw.valid_teams.length, beforeLen, 'should not mutate input raw');
  const t = merged.raw.valid_teams.filter(function (x) { return x.members.slice().sort().join('|') === '守岸人|尤诺|景燃'; })[0];
  assert.strictEqual(t.dps, 9.992);
  assert.strictEqual(t.conf, 'high');
  const n = merged.raw.valid_teams.filter(function (x) { return x.members.slice().sort().join('|') === '安可|散华|锁暝'; })[0];
  assert.ok(n && n.dps === 9.1 && n.members.length === 3, 'unlisted uploaded team should be added');
  const ds = tw.buildDataset(merged.raw);
  assert.strictEqual(ds.teams.length, beforeLen + 1);
});

test('solveLinear：能正确求解小型线性方程组', () => {
  // x + y = 5, 2x - y = 1 -> x=2, y=3
  const sol = tw.solveLinear([[1, 1], [2, -1]], [5, 1]);
  assert.ok(Math.abs(sol[0] - 2) < 1e-9);
  assert.ok(Math.abs(sol[1] - 3) < 1e-9);
});

test('buildDataset：内置队伍表可解析，52 名可用角色、363 支合法队伍', () => {
  const raw = Data.RAW || Data;
  const ds = tw.buildDataset(raw);
  assert.strictEqual(ds.active.length, 52);
  assert.strictEqual(ds.teams.length, 363);
  assert.ok(ds.teams.every(t => t.members.length === 3 && ds.index.has(t.members[0]) && t.dps > 0));
});

test('train：岭回归交叉验证有效，映射后的 base 在合法范围且主C识别不退化', () => {
  const raw = Data.RAW || Data;
  const r = tw.train(raw, tw.parseArgs([]));
  assert.ok(r.cv.r2 > 0.4, 'CV R² should be meaningful, got ' + r.cv.r2);
  assert.ok(isFinite(r.cv.rmse) && r.cv.rmse < 1.5, 'CV RMSE should be reasonable, got ' + r.cv.rmse);
  const names = Object.keys(r.mapped.bases);
  assert.strictEqual(names.length, 52);
  names.forEach(n => {
    const b = r.mapped.bases[n];
    assert.ok(b >= 1.5 && b <= 16 && isFinite(b), n + ' base out of range: ' + b);
  });
  assert.ok(r.accNew >= r.accOld, 'new weights should not lower main identification accuracy');
  const report = tw.formatReport(r, tw.parseArgs([]));
  assert.ok(/交叉验证/.test(report) && /主C识别准确率/.test(report));
});

test('applyBasesToDataFile：可安全写回 data.js 并保持其余数据不变（用临时副本验证）', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-train-'));
  try {
    const tmpFile = path.join(tmpDir, 'data.js');
    fs.copyFileSync(path.join(ROOT, 'js', 'data.js'), tmpFile);
    const before = require(tmpFile).RAW;
    const bases = {};
    Object.keys(before.weights).forEach((n, i) => { bases[n] = 2 + (i % 7); });
    const changed = tw.applyBasesToDataFile(tmpFile, bases);
    assert.strictEqual(changed, Object.keys(before.weights).length);
    delete require.cache[require.resolve(tmpFile)];
    const after = require(tmpFile).RAW;
    Object.keys(bases).forEach(n => {
      assert.strictEqual(after.weights[n].base, bases[n], n);
      assert.strictEqual(after.weights[n].f2, before.weights[n].f2, n + ' f2 unchanged');
    });
    assert.strictEqual(after.valid_teams.length, before.valid_teams.length);
    assert.strictEqual(after.waves.length, before.waves.length);
    assert.strictEqual(after.season, before.season);
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) {}
  }
});

for (const t of tests) {
  try {
    t.fn();
    passed++;
    console.log('PASS  ' + t.name);
  } catch (e) {
    console.error('FAIL  ' + t.name);
    console.error(e && e.stack || e);
    process.exit(1);
  }
}
console.log('\n权重训练模块测试通过：' + passed + ' 项');
