/* 人工队分数备份测试：
 * 1) 云端服务端每次 team_scores.csv 内容变化自动生成时间戳备份、相同内容不重复、按 KEEP 滚动保留
 * 2) 本地 scripts/backup_team_scores.js 拉取快照、相同内容复用、内容变化生成新快照并刷新 latest
 * 所有临时数据放在 output/tmp 下，不接触生产。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const assert = require('assert');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const TMP_ROOT = path.join(ROOT, 'output', 'tmp');
const backupScript = require(path.join(ROOT, 'scripts', 'backup_team_scores.js'));

function getFreePort() {
  return new Promise(function (resolve, reject) {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', function () {
      const port = srv.address().port;
      srv.close(function () { resolve(port); });
    });
  });
}

function request(method, port, urlPath, body) {
  return new Promise(function (resolve, reject) {
    const headers = {};
    if (body != null) { headers['Content-Type'] = 'text/csv; charset=utf-8'; headers['Content-Length'] = Buffer.byteLength(body); }
    const req = http.request({ host: '127.0.0.1', port: port, path: urlPath, method: method, headers: headers }, function (res) {
      const chunks = [];
      res.on('data', function (c) { chunks.push(c); });
      res.on('end', function () { resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }); });
    });
    req.on('error', reject);
    req.setTimeout(5000, function () { req.destroy(new Error('timeout')); });
    if (body != null) req.write(body);
    req.end();
  });
}

function waitHealth(port, timeoutMs) {
  const deadline = Date.now() + (timeoutMs || 5000);
  return new Promise(function (resolve, reject) {
    (function poll() {
      request('GET', port, '/health').then(function (r) {
        if (r.status === 200) return resolve();
        if (Date.now() > deadline) return reject(new Error('server health timeout'));
        setTimeout(poll, 40);
      }).catch(function () {
        if (Date.now() > deadline) return reject(new Error('server health timeout'));
        setTimeout(poll, 40);
      });
    })();
  });
}

function backupFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(function (f) { return /^team_scores_.*\.csv$/.test(f); }).sort();
}

(async function run() {
  const tmp = path.join(TMP_ROOT, 'backup_test_' + process.pid + '_' + Date.now());
  let serverProc = null, mockServer = null;
  try {
    // ---- 1. 服务端滚动备份
    const dataDir = path.join(tmp, 'server_data');
    fs.mkdirSync(dataDir, { recursive: true });
    const port = await getFreePort();
    serverProc = spawn('python', [path.join(ROOT, 'server', 'team_scores_server.py')], {
      env: Object.assign({}, process.env, {
        BP_PORT: String(port), BP_DATA_DIR: dataDir,
        BP_TEAM_SCORES_BACKUP_KEEP: '2', PYTHONIOENCODING: 'utf-8'
      }),
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stderr = '';
    serverProc.stderr.on('data', function (d) { stderr += String(d); });
    await waitHealth(port);
    const h = 'key,members,dps,score,source,updatedAt';
    const c1 = '\ufeff' + h + '\r\nA1|甲1|乙1,甲1/乙1,9.1,5190,test,2026-01-01T00:00:01Z\r\n';
    const c2 = '\ufeff' + h + '\r\nA2|甲2|乙2,甲2/乙2,9.2,5247,test,2026-01-01T00:00:02Z\r\n';
    const c3 = '\ufeff' + h + '\r\nA3|甲3|乙3,甲3/乙3,9.3,5304,test,2026-01-01T00:00:03Z\r\n';
    for (const c of [c1, c2, c3]) {
      const r = await request('POST', port, '/api/team_scores', c);
      assert.strictEqual(r.status, 200, 'POST team_scores should succeed: ' + r.status + ' stderr=' + stderr);
    }
    const bdir = path.join(dataDir, 'backups', 'team_scores');
    let files = backupFiles(bdir);
    assert.strictEqual(files.length, 2, 'KEEP=2 should retain exactly 2 backups, got ' + files.length + ' (' + files.join(', ') + ')');
    const contents = files.map(function (f) { return fs.readFileSync(path.join(bdir, f), 'utf8'); });
    assert.ok(contents.some(function (t) { return t.indexOf('A3|甲3|乙3') !== -1; }), 'latest backup should contain A3');
    assert.ok(contents.some(function (t) { return t.indexOf('A2|甲2|乙2') !== -1; }), 'previous backup should contain A2');
    // 相同内容重复 POST 不应增加备份数量
    const rSame = await request('POST', port, '/api/team_scores', c3);
    assert.strictEqual(rSame.status, 200);
    files = backupFiles(bdir);
    assert.strictEqual(files.length, 2, 'identical content must not create duplicate backup');
    // 当前文件与最新备份一致
    const current = fs.readFileSync(path.join(dataDir, 'team_scores.csv'));
    assert.ok(current.equals(fs.readFileSync(path.join(bdir, files[files.length - 1]))), 'latest backup should match current CSV');
    serverProc.kill();
    serverProc = null;

    // ---- 2. 本地备份脚本
    let payload = Buffer.from('\ufeff' + h + '\r\nL1|本地1|本地2,本地1/本地2,9.1,5190,test,2026-01-01T00:00:01Z\r\n', 'utf8');
    const mockPort = await getFreePort();
    mockServer = http.createServer(function (req, res) {
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8' });
      res.end(payload);
    });
    await new Promise(function (resolve) { mockServer.listen(mockPort, '127.0.0.1', resolve); });
    const localDir = path.join(tmp, 'local_backups');
    const latest = path.join(tmp, 'latest.csv');
    const baseUrl = 'http://127.0.0.1:' + mockPort;
    const res1 = await backupScript.backupNow({ baseUrl: baseUrl, backupDir: localDir, latestPath: latest });
    assert.strictEqual(res1.skipped, false);
    assert.strictEqual(res1.teams, 1);
    assert.ok(fs.existsSync(res1.path), 'first local snapshot should exist');
    assert.ok(fs.readFileSync(latest).equals(payload), 'latest copy should match payload');
    const res2 = await backupScript.backupNow({ baseUrl: baseUrl, backupDir: localDir, latestPath: latest });
    assert.strictEqual(res2.skipped, true, 'identical payload should reuse latest local snapshot');
    assert.strictEqual(backupScript.listBackups(localDir).length, 1);
    payload = Buffer.from('\ufeff' + h + '\r\nL1|本地1|本地2,本地1/本地2,9.1,5190,test,2026-01-01T00:00:01Z\r\nL2|本地3|本地4,本地3/本地4,9.2,5247,test,2026-01-01T00:00:02Z\r\n', 'utf8');
    const res3 = await backupScript.backupNow({ baseUrl: baseUrl, backupDir: localDir, latestPath: latest });
    assert.strictEqual(res3.skipped, false);
    assert.strictEqual(res3.teams, 2);
    assert.strictEqual(backupScript.listBackups(localDir).length, 2, 'changed payload should create new local snapshot');
    assert.ok(fs.readFileSync(latest).equals(payload), 'latest copy should refresh');

    console.log('PASS  云端 team_scores.csv 滚动备份（去重 + KEEP 裁剪 + 启动/保存自动备份）');
    console.log('PASS  本地 backup_team_scores.js 拉取快照（时间戳 + 去重复用 + latest 刷新）');
    console.log('\n人工队分数备份测试通过：2 项');
  } catch (e) {
    console.error('FAIL  备份测试：' + (e && e.stack ? e.stack : e));
    process.exitCode = 1;
  } finally {
    try { if (serverProc) serverProc.kill(); } catch (e) {}
    try { if (mockServer) await new Promise(function (resolve) { mockServer.close(resolve); }); } catch (e) {}
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  }
})();
