#!/usr/bin/env node
/* 发版/手动备份：把云端「人工队分数」拉到本地时间戳档案
 * 用法：node scripts/backup_team_scores.js [--base-url=http://...]
 * 默认输出：分数表留档/人工队分数/team_scores_YYYYMMDD_HHMMSS.csv
 *           同时刷新 output/server_team_scores_latest.csv
 * 只做 GET 下载，不修改云端数据；内容与最新一份本地备份相同则不重复写新文件。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const ROOT = path.join(__dirname, '..');
const Cloud = require(path.join(ROOT, 'js', 'cloud.js'));

function fetchBuffer(url, timeoutMs) {
  return new Promise(function (resolve, reject) {
    let done = false;
    const lib = url.indexOf('https:') === 0 ? https : http;
    function finish(err, buf) {
      if (done) return;
      done = true;
      if (err) reject(err); else resolve(buf);
    }
    let req;
    try {
      req = lib.get(url, { headers: { 'Cache-Control': 'no-cache' } }, function (res) {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          finish(new Error('HTTP ' + res.statusCode));
          return;
        }
        const chunks = [];
        res.on('data', function (c) { chunks.push(c); });
        res.on('end', function () { finish(null, Buffer.concat(chunks)); });
        res.on('error', finish);
      });
    } catch (e) { finish(e); return; }
    req.setTimeout(timeoutMs || 10000, function () { req.destroy(new Error('请求超时')); });
    req.on('error', finish);
  });
}

function stampNow() {
  const d = new Date();
  const p = function (n, w) { return String(n).padStart(w || 2, '0'); };
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}

function listBackups(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(function (f) { return /^team_scores_\d{8}_\d{6}(_\d+)?\.csv$/.test(f); }).sort();
}

async function backupNow(options) {
  options = options || {};
  const base = String(options.baseUrl || process.env.BP_CLOUD_BASE || Cloud.DEFAULT_BASE || '').replace(/\/+$/, '');
  if (!base) throw new Error('未配置云端地址');
  const backupDir = options.backupDir || path.join(ROOT, '分数表留档', '人工队分数');
  const latestPath = options.latestPath || path.join(ROOT, 'output', 'server_team_scores_latest.csv');
  const buf = await fetchBuffer(base + '/team_scores.csv?t=' + Date.now(), options.timeoutMs || 10000);
  const txt = buf.toString('utf8').replace(/^\uFEFF/, '').trim();
  if (txt.indexOf('key,members,dps') === -1) throw new Error('返回内容不是 team_scores.csv');
  fs.mkdirSync(backupDir, { recursive: true });
  fs.mkdirSync(path.dirname(latestPath), { recursive: true });
  const files = listBackups(backupDir);
  let skipped = false, target = null;
  if (files.length) {
    const latest = path.join(backupDir, files[files.length - 1]);
    try {
      const prev = fs.readFileSync(latest);
      if (prev.equals(buf)) { skipped = true; target = latest; }
    } catch (e) { /* re-backup */ }
  }
  if (!skipped) {
    const stamp = stampNow();
    let name = 'team_scores_' + stamp + '.csv';
    let p = path.join(backupDir, name), n = 1;
    while (fs.existsSync(p)) { name = 'team_scores_' + stamp + '_' + (++n) + '.csv'; p = path.join(backupDir, name); }
    fs.writeFileSync(p, buf);
    target = p;
  }
  try { fs.writeFileSync(latestPath, buf); } catch (e) { /* latest 刷新失败不影响时间戳备份 */ }
  const lines = txt.split(/\r?\n/).filter(Boolean).length - 1;
  return { path: target, skipped: skipped, teams: Math.max(0, lines), backupDir: backupDir, latestPath: latestPath };
}

async function main() {
  const args = process.argv.slice(2);
  let baseUrl = null;
  args.forEach(function (a) {
    if (a.indexOf('--base-url=') === 0) baseUrl = a.slice(11);
  });
  const res = await backupNow({ baseUrl: baseUrl || undefined });
  console.log('[backup] 人工队分数云端备份' + (res.skipped ? '（内容未变化，复用最新快照）' : '已保存') + '：' + res.path + '（' + res.teams + ' 支队伍）');
  console.log('[backup] latest：' + res.latestPath);
  return res;
}

if (require.main === module) {
  main().catch(function (e) {
    console.error('[backup] 备份失败：' + (e && e.message ? e.message : e));
    process.exit(1);
  });
}

module.exports = { backupNow: backupNow, fetchBuffer: fetchBuffer, listBackups: listBackups };
