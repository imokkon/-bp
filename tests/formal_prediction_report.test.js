/* 正式版：预测分上传/举报猎奇/云端同步流程回归（jsdom + mock 云） */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM, VirtualConsole } = require('jsdom');
const ROOT = path.join(__dirname, '..');

function loadApp() {
  const html = fs.readFileSync(path.join(ROOT, 'bp模拟.html'), 'utf8').replace(/<script src="[^"]+"><\/script>/g, '');
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', function (e) { errors.push('jsdomError: ' + e.message); });
  vc.on('error', function (m) { errors.push('console.error: ' + m); });
  const dom = new JSDOM(html, { url: 'http://localhost/bp模拟.html', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window;
  w.fetch = function () { return Promise.reject(new Error('offline')); };
  w.addEventListener('error', function (ev) { errors.push('window.error: ' + (ev.message || ev.error)); });
  ['data.js', 'rules.js', 'model.js', 'ai.js', 'storage.js', 'cloud.js', 'app.js'].forEach(function (f) {
    w.eval(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'));
  });
  w.document.dispatchEvent(new w.Event('DOMContentLoaded', { bubbles: true }));
  return { dom: dom, window: w, document: w.document, App: w.BPApp, errors: errors };
}
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function ksort(t) { return t.slice().sort().join('|'); }
function dpsFor(m, score) { return score / (10000 * m.k * 0.000834 * 120); }
function scoreOf(App, team) { return App.model.simulateRelay([App.model.teamPower(team)]).totalScore; }

(async function main() {
  const ctx = loadApp();
  const { App, document: doc, window: win, errors } = ctx;
  assert.deepStrictEqual(errors, []);
  const teamPred = ['安娜', '爱弥斯', '绯雪'];
  const teamOther = ['安娜', '绯雪', '维里奈'];
  const k1 = ksort(teamPred), k2 = ksort(teamOther);
  // 1) 预测分覆盖（source=模型预测分）必须按最终分精确生效，不乘环境
  const ov = {};
  ov[k1] = { dps: dpsFor(App.model, 6000), score: 6000, source: '模型预测分', updatedAt: '2026-12-31T00:00:00.000Z' };
  ov[k2] = { dps: dpsFor(App.model, 5800), score: 5800, source: '模型预测分', updatedAt: '2026-12-31T00:00:00.000Z' };
  App.storage.saveTeamScoreOverrides(ov);
  App.model.setTeamOverrides(ov);
  assert.ok(Math.abs(scoreOf(App, teamPred) - 6000) < 1.0, 'predicted override should be exact 6000, got ' + scoreOf(App, teamPred));
  assert.strictEqual(App.model.teamPower(teamPred).measured, false);

  // 2) 准备 mock 云端并上传预测分 CSV
  let serverCsv = 'key,members,dps,score,source,updatedAt\n' +
    k1 + ',' + teamPred.join('/') + ',' + ov[k1].dps + ',6000,模型预测分,2026-12-31T00:00:00.000Z\n' +
    k2 + ',' + teamOther.join('/') + ',' + ov[k2].dps + ',5800,模型预测分,2026-12-31T00:00:00.000Z\n';
  const teamPosts = [];
  App.cloud = win.WuwaBP.Cloud.create({
    baseUrl: 'http://mock',
    fetchFn: function (url, opts) {
      const method = (opts && opts.method) || 'GET';
      if (String(url).indexOf('/api/team_scores') !== -1 && method === 'POST') {
        const body = String(opts.body || '');
        teamPosts.push(body);
        serverCsv = body;
        return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve(serverCsv); } });
      }
      if (String(url).indexOf('/team_scores.csv') !== -1) {
        return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve(serverCsv); } });
      }
      return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve('{}'); } });
    }
  });
  await App.pushCloud();
  assert.ok(teamPosts.length >= 1 && teamPosts[teamPosts.length - 1].indexOf('模型预测分') !== -1, 'predicted CSV should upload to cloud');

  // 3) 打开举报弹窗 -> 标记猎奇
  App.reportTarget = { team: teamOther.slice(), side: 'A', idx: 0, mode: 'human' };
  App.openReportModal ? App.openReportModal() : (doc.getElementById('report-modal').hidden = false);
  const radio = doc.querySelector('input[name="report-reason"][value="weird"]');
  assert.ok(radio, 'weird report radio should exist');
  radio.checked = true;
  win.confirm = function () { return true; };
  doc.getElementById('report-note').value = '预测分疑似猎奇';
  doc.getElementById('btn-submit-report').click();
  await sleep(30);
  assert.ok(App.storage.loadTeamScoreOverrides()[k2].source.indexOf('举报矫正·猎奇默认3000') !== -1, 'weird report should write correction source');
  assert.ok(Math.abs(scoreOf(App, teamOther) - 3000) < 1.0, 'reported weird team should score exact 3000, got ' + scoreOf(App, teamOther));
  assert.ok(teamPosts.length >= 2 || serverCsv.indexOf('举报矫正·猎奇默认3000') !== -1, 'weird correction should sync to cloud CSV');
  assert.deepStrictEqual(errors, []);
  console.log('PASS  正式版：预测分精确生效、上传云端、标记猎奇后精确 3000 且同步云端 (teamPosts=' + teamPosts.length + ')');
  ctx.dom.window.close();
})().catch(function (e) { console.error(e && e.stack || e); process.exit(1); });
