#!/usr/bin/env node
/* 纯 AI vs AI 批量模拟脚本
 * 用法：node scripts/sim_ai_games.js [局数，默认 20]
 * 输出：A/B 胜率、平均分、最高/最低分、最常见 ban/pick、耗时
 */
'use strict';
const path = require('path');
const Rules = require(path.join(__dirname, '..', 'js', 'rules.js'));
const ModelNS = require(path.join(__dirname, '..', 'js', 'model.js'));
const AINS = require(path.join(__dirname, '..', 'js', 'ai.js'));

const N = Math.max(1, parseInt(process.argv[2] || '20', 10) || 20);
const model = ModelNS.create();
const bot = AINS.create(model);

const banCount = {}, pickCount = {}, winCount = {}, teamUse = {};
let sumA = 0, sumB = 0, maxScore = 0, minScore = Infinity, totalMs = 0;
let pA_sum = 0;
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
  maxScore = Math.max(maxScore, res.A.totalScore, res.B.totalScore);
  minScore = Math.min(minScore, res.A.totalScore, res.B.totalScore);
  pA_sum += res.winProbA;
  winCount[res.winnerSide] = (winCount[res.winnerSide] || 0) + 1;
  gameLines.push('  第' + (g + 1) + '局 胜者 ' + res.winnerSide + '（A ' + res.A.totalScore.toFixed(0) + ' : ' + res.B.totalScore.toFixed(0) + ' B） | A禁：' + st.bans.A.join('、') + ' | B禁：' + st.bans.B.join('、'));
  st.bans.A.concat(st.bans.B).forEach(n => { banCount[n] = (banCount[n] || 0) + 1; });
  st.picks.A.concat(st.picks.B).forEach(n => { pickCount[n] = (pickCount[n] || 0) + 1; });
  [res.A, res.B].forEach(sideRes => {
    sideRes.orderedTeams.forEach(t => {
      const k = t.slice().sort().join('/');
      teamUse[k] = (teamUse[k] || 0) + 1;
    });
  });
}
totalMs = Date.now() - t0;
const top = (obj, n) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);
console.log('纯 AI vs AI 模拟：' + N + ' 局，耗时 ' + totalMs + 'ms（平均 ' + (totalMs / N).toFixed(1) + 'ms/局）');
console.log('胜场：A ' + (winCount.A || 0) + ' / B ' + (winCount.B || 0) + '；A 平均估算胜率 ' + (pA_sum / N * 100).toFixed(1) + '%');
console.log('平均分：A ' + (sumA / N).toFixed(0) + ' / B ' + (sumB / N).toFixed(0) + '；单队分数范围 ' + minScore.toFixed(0) + ' ~ ' + maxScore.toFixed(0));
console.log('最常见 BAN：' + top(banCount, 8).map(x => x[0] + '(' + x[1] + ')').join('、'));
console.log('最常见 PICK：' + top(pickCount, 10).map(x => x[0] + '(' + x[1] + ')').join('、'));
console.log('最常见三队组合：' + top(teamUse, 8).map(x => x[0].replace(/\//g, '/') + '×' + x[1]).join('；'));
console.log('每局 BAN：');
console.log(gameLines.join('\n'));
