#!/usr/bin/env node
/* 只用人工队数据（人工录入分数）进行 AI vs AI 模拟 BP 训练
 *
 * 用途：后续有了真实人工实测分数后，用「只有人工队伍」作为 AI 的队伍库跑 BP 模拟，
 *       看 AI 只基于人工数据时怎么禁选、怎么组队、胜率如何；结果可供后续拟合权重。
 *
 * 用法：
 *   node scripts/train_ai_manual.js <人工分数文件.csv|.json> [局数，默认 20]
 *
 * 输入（二选一）：
 *   CSV：key,members,dps,score,source,updatedAt（就是「下载人工录入分数」导出的格式）
 *   JSON：[{"members":["爱弥斯","琳奈","莫宁"],"dps":10.08,"source":"实测"}, ...]
 *
 * 输出：胜场/胜率、平均分、最常见 BAN/PICK/三队组合、逐局 BAN。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const Data = require(path.join(__dirname, '..', 'js', 'data.js'));
const Rules = require(path.join(__dirname, '..', 'js', 'rules.js'));
const ModelNS = require(path.join(__dirname, '..', 'js', 'model.js'));
const AINS = require(path.join(__dirname, '..', 'js', 'ai.js'));

const K = 570.456; // score = dps万 * K（与模型一致）

// ---------- 1. 输入解析 ----------
function parseCsvLine(line) {
  const out = [], cur = [];
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) { if (ch === '"') { if (line[i + 1] === '"') { cur.push('"'); i++; } else inQ = false; } else cur.push(ch); }
    else if (ch === '"') inQ = true;
    else if (ch === ',') { out.push(cur.join('')); cur.length = 0; }
    else cur.push(ch);
  }
  out.push(cur.join(''));
  return out;
}

// 把人工队数据文本解析成 [{members:[3名], dps, source}]
function parseManualData(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) throw new Error('输入为空');
  const teams = [];
  const isJson = trimmed[0] === '[' || trimmed[0] === '{';
  if (isJson) {
    let obj = JSON.parse(trimmed);
    if (obj && !Array.isArray(obj) && Array.isArray(obj.teams)) obj = obj.teams;
    if (!Array.isArray(obj)) throw new Error('JSON 必须是数组或 {teams:[...]}');
    obj.forEach(function (x, idx) {
      let members = x.members || x.team;
      if (typeof members === 'string') members = members.split(/[\/、,，\s]+/).filter(Boolean);
      if (!Array.isArray(members) || members.length !== 3) return;
      const m = members.map(String);
      let dps = typeof x.dps === 'number' ? x.dps : NaN;
      if (!(dps > 0) && typeof x.score === 'number' && x.score > 0) dps = x.score / K;
      if (!(dps > 0)) return;
      teams.push({ members: m, dps: dps, source: String(x.source || '人工录入') });
    });
  } else {
    const lines = trimmed.split(/\r?\n/).filter(function (l) { return l.trim(); });
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      // key,members,dps,score,source,updatedAt
      const members = (cols[1] || '').split('/').map(function (s) { return s.trim(); }).filter(Boolean);
      if (members.length !== 3) continue;
      const dps = parseFloat(cols[2]);
      if (!(dps > 0)) continue;
      teams.push({ members: members, dps: dps, source: cols[4] || '人工录入' });
    }
  }
  return teams;
}

// ---------- 2. 构建只用人工队伍的模型 ----------
function determineMain(members) {
  const weights = Data.RAW.weights;
  let main = null, best = -Infinity;
  members.forEach(function (m) {
    const w = weights[m] || {};
    const s = (w.is_main ? 1000 : 0) + (w.base || 0);
    if (s > best) { best = s; main = m; }
  });
  return main || members[0];
}

function buildManualModel(teams) {
  const validTeams = teams.map(function (t) {
    return {
      members: t.members.slice(),
      dps: t.dps,
      main: determineMain(t.members),
      source: t.source || '人工录入',
      conf: 'manual',
      weak: false
    };
  });
  const customRaw = Object.assign({}, Data.RAW, { valid_teams: validTeams });
  return ModelNS.create(customRaw);
}

// ---------- 3. 运行 AI 模拟 ----------
function runTraining(model, N) {
  const bot = AINS.create(model);
  const banCount = {}, pickCount = {}, winCount = {}, teamUse = {};
  let sumA = 0, sumB = 0, pA_sum = 0;
  const gameLines = [];
  const t0 = Date.now();
  for (let g = 0; g < N; g++) {
    const st = new Rules.DraftState();
    let guard = 0;
    while (!st.finished && guard < 40) {
      guard++;
      const act = st.getNextAction();
      const mv = bot.chooseMove(st, act.side);
      st.apply(mv.name);
    }
    const res = model.evaluateMatch(st.picks.A, st.picks.B);
    sumA += res.A.totalScore; sumB += res.B.totalScore;
    pA_sum += res.winProbA;
    winCount[res.winnerSide] = (winCount[res.winnerSide] || 0) + 1;
    gameLines.push('  第' + (g + 1) + '局 胜者 ' + res.winnerSide + '（A ' + res.A.totalScore.toFixed(0) + ' : ' + res.B.totalScore.toFixed(0) + ' B） | A禁：' + st.bans.A.join('、') + ' | B禁：' + st.bans.B.join('、'));
    st.bans.A.concat(st.bans.B).forEach(function (n) { banCount[n] = (banCount[n] || 0) + 1; });
    st.picks.A.concat(st.picks.B).forEach(function (n) { pickCount[n] = (pickCount[n] || 0) + 1; });
    [res.A, res.B].forEach(function (sideRes) {
      sideRes.orderedTeams.forEach(function (t) {
        const k = t.slice().sort().join('/');
        teamUse[k] = (teamUse[k] || 0) + 1;
      });
    });
  }
  return {
    N: N,
    ms: Date.now() - t0,
    winA: winCount.A || 0,
    winB: winCount.B || 0,
    avgA: sumA / N,
    avgB: sumB / N,
    pA: pA_sum / N,
    banCount: banCount,
    pickCount: pickCount,
    teamUse: teamUse,
    gameLines: gameLines
  };
}

// ---------- 4. 输出 ----------
function formatReport(s) {
  const top = function (obj, n) { return Object.entries(obj).sort(function (a, b) { return b[1] - a[1]; }).slice(0, n); };
  const lines = [];
  lines.push('只用人工队数据的 AI vs AI 模拟：' + s.N + ' 局，耗时 ' + s.ms + 'ms（平均 ' + (s.ms / s.N).toFixed(1) + 'ms/局）');
  lines.push('胜场：A ' + s.winA + ' / B ' + s.winB + '；A 平均估算胜率 ' + (s.pA * 100).toFixed(1) + '%');
  lines.push('平均分：A ' + s.avgA.toFixed(0) + ' / B ' + s.avgB.toFixed(0));
  lines.push('最常见 BAN：' + top(s.banCount, 8).map(function (x) { return x[0] + '(' + x[1] + ')'; }).join('、'));
  lines.push('最常见 PICK：' + top(s.pickCount, 10).map(function (x) { return x[0] + '(' + x[1] + ')'; }).join('、'));
  lines.push('最常见三队组合：' + top(s.teamUse, 10).map(function (x) { return x[0] + '×' + x[1]; }).join('；'));
  lines.push('每局 BAN：');
  lines.push(s.gameLines.join('\n'));
  return lines.join('\n');
}

// ---------- CLI ----------
function main() {
  const filePath = process.argv[2];
  const N = Math.max(1, parseInt(process.argv[3] || '20', 10) || 20);
  if (!filePath) {
    console.error('用法：node scripts/train_ai_manual.js <人工分数.csv|.json> [局数]');
    process.exit(1);
  }
  const text = fs.readFileSync(filePath, 'utf8');
  const teams = parseManualData(text);
  if (!teams.length) { console.error('没有解析到有效的人工队伍（每队需要 3 名角色 + dps/score）。'); process.exit(1); }
  const model = buildManualModel(teams);
  console.log('人工队伍库：' + teams.length + ' 支（只用这些队伍，忽略内置 372 支预测队伍）');
  const stats = runTraining(model, N);
  console.log(formatReport(stats));
}

if (require.main === module) {
  main();
}

module.exports = { parseManualData: parseManualData, determineMain: determineMain, buildManualModel: buildManualModel, runTraining: runTraining, formatReport: formatReport };
