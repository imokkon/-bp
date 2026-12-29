#!/usr/bin/env node
/* 用当前内置队伍分数表训练角色基础权重（base）
 *
 * 背景：换新赛季/新规则后，js/data.js 里的角色 base 仍是旧的设定值，和新矩阵拉表队伍分数不一致。
 * 本脚本用内置 valid_teams（363 支合法队伍及其实测/拉表/默认分数）做加权岭回归：
 *   team_dps ≈ intercept + Σ 角色贡献
 * 学出每个角色的强度贡献后，映射回原有 base 的取值范围，再写回 js/data.js 的 RAW.weights[name].base。
 * 等人工实测分（分数表/BP 记录）积累够了，再用人工数据二次训练/校正。
 *
 * 用法：
 *   node scripts/train_ai_weights.js            # 只训练并打印报告，不修改文件
 *   node scripts/train_ai_weights.js --apply    # 训练并写回 js/data.js 的 base
 * 可选参数：--lambda=1 --w-default=0.2 --w-high=1.5 --folds=5
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const DATA_PATH = path.join(ROOT, 'js', 'data.js');

function parseArgs(argv) {
  const out = { apply: false, lambda: 1, wDefault: 0.2, wHigh: 1.5, folds: 5, teamScores: null };
  argv.forEach(function (a) {
    if (a === '--apply') out.apply = true;
    else if (a.indexOf('--lambda=') === 0) out.lambda = parseFloat(a.slice(9));
    else if (a.indexOf('--w-default=') === 0) out.wDefault = parseFloat(a.slice(12));
    else if (a.indexOf('--w-high=') === 0) out.wHigh = parseFloat(a.slice(9));
    else if (a.indexOf('--folds=') === 0) out.folds = Math.max(2, parseInt(a.slice(8), 10) || 5);
    else if (a.indexOf('--team-scores=') === 0) out.teamScores = a.slice(14);
  });
  if (!isFinite(out.lambda) || out.lambda < 0) out.lambda = 1;
  if (!isFinite(out.wDefault) || out.wDefault < 0) out.wDefault = 0.2;
  if (!isFinite(out.wHigh) || out.wHigh < 0) out.wHigh = 1.5;
  return out;
}

function guessMain(raw, members) {
  const hyb = { '尤诺': true, '布兰特': true };
  const canMain = function (n) {
    const w = raw.weights[n] || {};
    if (w.is_2vigor) return false;
    if (w.is_healer && !hyb[n]) return false;
    return true;
  };
  let pool = members.filter(canMain);
  if (!pool.length) pool = members.filter(function (n) { return !(raw.weights[n] || {}).is_2vigor; });
  if (!pool.length) pool = members.slice();
  const rosterMain = new Set((raw.roster || []).filter(function (c) { return c && c.is_main; }).map(function (c) { return c.name; }));
  const tags = {};
  (raw.roster || []).forEach(function (c) { if (c && c.name) tags[c.name] = c.role_tags || ''; });
  let best = pool[0], bestS = -Infinity;
  pool.forEach(function (n) {
    const w = raw.weights[n] || {};
    let s = (w.base || 4) * (w.is_main ? 1.35 : 0.65) + (w.is_main ? 1.5 : 0);
    if (w.is_main) s += 50;
    if (rosterMain.has(n)) s += 20;
    if ((tags[n] || '').indexOf('主力输出') !== -1) s += 30;
    if (s > bestS) { bestS = s; best = n; }
  });
  return best;
}

// 合并云端/本地上传的队伍分数覆盖（Cloud.parseCloudCsv 的返回对象）：已有队伍更新 dps，未收录队伍新增样本
function mergeTeamScoreOverrides(raw, overrides) {
  const out = JSON.parse(JSON.stringify(raw));
  const list = Array.isArray(out.valid_teams) ? out.valid_teams : (out.valid_teams = []);
  const byKey = new Map();
  list.forEach(function (t) { if (t && Array.isArray(t.members) && t.members.length === 3) byKey.set(t.members.slice().sort().join('|'), t); });
  const names = Object.keys(overrides || {});
  let updated = 0, added = 0, skipped = 0;
  names.forEach(function (key) {
    const o = overrides[key];
    if (!o || typeof o.dps !== 'number' || !isFinite(o.dps) || o.dps <= 0) { skipped++; return; }
    const members = key.split('|').map(function (s) { return s.trim(); }).filter(Boolean);
    if (members.length !== 3 || new Set(members).size !== 3) { skipped++; return; }
    const weightsMap = out.weights || {};
    if (members.some(function (n) { return !Object.prototype.hasOwnProperty.call(weightsMap, n); })) { skipped++; return; }
    const normKey = members.slice().sort().join('|');
    const dps = Math.round(Math.max(0.5, Math.min(40, o.dps)) * 1000) / 1000;
    const existing = byKey.get(normKey);
    if (existing) {
      existing.dps = dps;
      existing.conf = 'high';
      existing.weak = false;
      existing.source = '实测上传' + (o.source ? (' · ' + o.source) : '');
      updated++;
    } else {
      const t = {
        members: members.slice(),
        dps: dps,
        main: guessMain(out, members),
        source: '实测上传' + (o.source ? (' · ' + o.source) : ''),
        conf: 'high',
        weak: false
      };
      list.push(t);
      byKey.set(normKey, t);
      added++;
    }
  });
  return { raw: out, updated: updated, added: added, skipped: skipped, total: names.length };
}

function solveLinear(A, b) {
  const n = b.length;
  const M = A.map(function (r, i) { return r.concat([b[i]]); });
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (p !== c) { const tmp = M[c]; M[c] = M[p]; M[p] = tmp; }
    const div = M[c][c] || 1e-12;
    for (let j = c; j <= n; j++) M[c][j] /= div;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c];
      if (!f) continue;
      for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j];
    }
  }
  return M.map(function (r) { return r[n]; });
}

function buildDataset(raw) {
  const active = raw.roster.filter(function (c) { return !c.removed; }).map(function (c) { return c.name; });
  const index = new Map();
  active.forEach(function (n, i) { index.set(n, i); });
  const defaultDps = raw.default_team_dps_wan || 4.0;
  const teams = (raw.valid_teams || []).filter(function (t) {
    return t && Array.isArray(t.members) && t.members.length === 3 &&
      t.members.every(function (m) { return index.has(m); }) &&
      typeof t.dps === 'number' && isFinite(t.dps) && t.dps > 0;
  }).map(function (t) {
    return {
      members: t.members.slice(),
      dps: t.dps,
      main: t.main,
      conf: t.conf || 'normal',
      source: t.source || '',
      isDefault: Math.abs(t.dps - defaultDps) < 1e-9
    };
  });
  return { active: active, index: index, teams: teams, defaultDps: defaultDps };
}

function sampleWeight(t, opts) {
  if (t.isDefault) return opts.wDefault;
  if (t.conf === 'high') return opts.wHigh;
  if (t.conf === 'normal') return 1;
  return 0.8;
}

function fitBaseContribution(ds, trainTeams, lambda, opts) {
  const d = ds.active.length + 1;
  const A = Array.from({ length: d }, function () { return new Float64Array(d); });
  const b = new Float64Array(d);
  trainTeams.forEach(function (t) {
    const sw = sampleWeight(t, opts);
    if (sw <= 0) return;
    const x = new Float64Array(d);
    x[0] = 1;
    t.members.forEach(function (m) { x[ds.index.get(m) + 1] += 1; });
    for (let i = 0; i < d; i++) {
      b[i] += sw * x[i] * t.dps;
      const xi = sw * x[i];
      for (let j = 0; j < d; j++) A[i][j] += xi * x[j];
    }
  });
  for (let i = 1; i < d; i++) A[i][i] += lambda;
  A[0][0] += 1e-6;
  return solveLinear(A.map(function (r) { return Array.from(r); }), Array.from(b));
}

function predictDps(w, ds, team) {
  let p = w[0];
  team.members.forEach(function (m) { p += w[ds.index.get(m) + 1]; });
  return p;
}

function evalRegression(w, ds, teams) {
  const measured = teams.filter(function (t) { return !t.isDefault; });
  const use = measured.length ? measured : teams;
  if (!use.length) return { n: 0, r2: 0, rmse: 0 };
  let se = 0, mean = 0;
  use.forEach(function (t) { mean += t.dps; });
  mean /= use.length;
  let sst = 0;
  use.forEach(function (t) {
    const p = predictDps(w, ds, t);
    se += (p - t.dps) * (p - t.dps);
    sst += (t.dps - mean) * (t.dps - mean);
  });
  return {
    n: use.length,
    r2: sst > 1e-12 ? 1 - se / sst : 0,
    rmse: Math.sqrt(se / use.length)
  };
}

// 确定性分折（按 dps/成员排序后轮转，避免随机性）
function crossValidate(ds, opts) {
  const sorted = ds.teams.slice().sort(function (a, b) {
    const ka = a.members.slice().sort().join('|');
    const kb = b.members.slice().sort().join('|');
    return ka < kb ? -1 : (ka > kb ? 1 : 0);
  });
  const folds = Math.min(opts.folds, sorted.length);
  let r2Sum = 0, rmseSum = 0, nSum = 0, mSum = 0;
  for (let f = 0; f < folds; f++) {
    const val = [], train = [];
    sorted.forEach(function (t, i) { if (i % folds === f) val.push(t); else train.push(t); });
    if (!train.length) continue;
    const w = fitBaseContribution(ds, train, opts.lambda, opts);
    const m = evalRegression(w, ds, val);
    r2Sum += m.r2 * m.n;
    rmseSum += m.rmse * m.n;
    nSum += m.n;
    mSum += m.r2;
  }
  return { folds: folds, r2: nSum ? r2Sum / nSum : 0, rmse: nSum ? rmseSum / nSum : 0, meanFoldR2: mSum / folds };
}

function mapToBase(raw, ds, w) {
  const oldMean = ds.active.reduce(function (s, n) { return s + (raw.weights[n].base || 5); }, 0) / ds.active.length;
  const oldStd = Math.sqrt(ds.active.reduce(function (s, n) { return s + Math.pow((raw.weights[n].base || 5) - oldMean, 2); }, 0) / ds.active.length) || 1;
  const ws = ds.active.map(function (n) { return w[ds.index.get(n) + 1]; });
  const wMean = ws.reduce(function (a, b) { return a + b; }, 0) / ws.length;
  const wStd = Math.sqrt(ws.reduce(function (s, x) { return s + (x - wMean) * (x - wMean); }, 0) / ws.length) || 1;
  const out = {};
  ds.active.forEach(function (n, i) {
    const v = oldMean + (ws[i] - wMean) / wStd * oldStd;
    out[n] = Math.round(Math.max(1.5, Math.min(16, v)) * 1000) / 1000;
  });
  return { bases: out, oldMean: oldMean, oldStd: oldStd, wStd: wStd, intercept: w[0] };
}

function mainIdentificationAccuracy(raw, ds, bases) {
  if (!ds.teams.length) return 0;
  let ok = 0;
  ds.teams.forEach(function (t) {
    let best = null, bestS = -Infinity;
    t.members.forEach(function (m) {
      const w = raw.weights[m];
      const b = bases[m] !== undefined ? bases[m] : w.base;
      const s = w.is_main ? b * 1.35 + 1.5 : b * 0.65;
      if (s > bestS) { bestS = s; best = m; }
    });
    if (best === t.main) ok++;
  });
  return ok / ds.teams.length;
}

function applyBasesToDataFile(filePath, bases) {
  const text = fs.readFileSync(filePath, 'utf8');
  const lines = text.split(/\r?\n/);
  let inWeights = false, curName = null, changed = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!inWeights) {
      if (/^  "weights": \{$/.test(line)) inWeights = true;
      continue;
    }
    if (/^  \},?$/.test(line)) { inWeights = false; curName = null; continue; }
    const mName = line.match(/^    "([^"]+)": \{$/);
    if (mName) { curName = mName[1]; continue; }
    if (curName && Object.prototype.hasOwnProperty.call(bases, curName)) {
      const mBase = line.match(/^(      "base": )([0-9.]+)(,?)$/);
      if (mBase) {
        lines[i] = mBase[1] + String(bases[curName]) + mBase[3];
        changed++;
        curName = null;
      }
    }
  }
  fs.writeFileSync(filePath, lines.join('\n'), 'utf8');
  return changed;
}

function train(raw, opts) {
  const ds = buildDataset(raw);
  const cv = crossValidate(ds, opts);
  const w = fitBaseContribution(ds, ds.teams, opts.lambda, opts);
  const mapped = mapToBase(raw, ds, w);
  const oldBases = {};
  ds.active.forEach(function (n) { oldBases[n] = raw.weights[n].base; });
  const accOld = mainIdentificationAccuracy(raw, ds, oldBases);
  const accNew = mainIdentificationAccuracy(raw, ds, mapped.bases);
  const changes = ds.active.map(function (n) {
    return { name: n, old: oldBases[n], base: mapped.bases[n], delta: mapped.bases[n] - oldBases[n] };
  }).sort(function (a, b) { return Math.abs(b.delta) - Math.abs(a.delta); });
  return {
    ds: ds, cv: cv, w: w, mapped: mapped, changes: changes,
    accOld: accOld, accNew: accNew,
    measured: ds.teams.filter(function (t) { return !t.isDefault; }).length
  };
}

function formatReport(r, opts) {
  const lines = [];
  lines.push('=== 角色基础权重训练（内置队伍分数表）===');
  lines.push('队伍样本：' + r.ds.teams.length + ' 支（实测/拉表 ' + r.measured + ' 支，默认 4000 分 ' + (r.ds.teams.length - r.measured) + ' 支）');
  lines.push('训练参数：ridge λ=' + opts.lambda + '，默认队权重=' + opts.wDefault + '，高置信队权重=' + opts.wHigh);
  lines.push('交叉验证（' + r.cv.folds + ' 折，验证集只看非默认分队伍）：R²=' + r.cv.r2.toFixed(3) + '，RMSE=' + r.cv.rmse.toFixed(3) + ' 万 DPS');
  lines.push('主C识别准确率：旧权重 ' + (r.accOld * 100).toFixed(1) + '% → 新权重 ' + (r.accNew * 100).toFixed(1) + '%');
  lines.push('变化最大的角色（旧 base → 新 base）：');
  r.changes.slice(0, 12).forEach(function (c) {
    lines.push('  ' + c.name + '：' + c.old + ' → ' + c.base + '（' + (c.delta >= 0 ? '+' : '') + c.delta.toFixed(3) + '）');
  });
  return lines.join('\n');
}

module.exports = {
  parseArgs: parseArgs,
  solveLinear: solveLinear,
  buildDataset: buildDataset,
  fitBaseContribution: fitBaseContribution,
  predictDps: predictDps,
  evalRegression: evalRegression,
  crossValidate: crossValidate,
  mapToBase: mapToBase,
  mainIdentificationAccuracy: mainIdentificationAccuracy,
  applyBasesToDataFile: applyBasesToDataFile,
  guessMain: guessMain,
  mergeTeamScoreOverrides: mergeTeamScoreOverrides,
  train: train,
  formatReport: formatReport
};

if (require.main === module) {
  const opts = parseArgs(process.argv.slice(2));
  const Data = require(DATA_PATH);
  let raw = Data.RAW || Data;
  let mergeInfo = null;
  if (opts.teamScores) {
    const Cloud = require(path.join(ROOT, 'js', 'cloud.js'));
    const text = fs.readFileSync(opts.teamScores, 'utf8');
    const overrides = Cloud.parseCloudCsv(text);
    const merged = mergeTeamScoreOverrides(raw, overrides);
    raw = merged.raw;
    mergeInfo = merged;
    console.log('已合并实测上传队伍：已有更新 ' + merged.updated + ' 支，新增 ' + merged.added + ' 支，跳过 ' + merged.skipped + ' 支（' + opts.teamScores + '）');
  }
  const result = train(raw, opts);
  console.log(formatReport(result, opts));
  if (opts.apply) {
    const changed = applyBasesToDataFile(DATA_PATH, result.mapped.bases);
    console.log('已写回 ' + changed + ' 个角色的 base 到 js/data.js');
  } else {
    console.log('（预览模式，未修改文件；加 --apply 写回 js/data.js）');
  }
}
