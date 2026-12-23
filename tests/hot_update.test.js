/* 热更新服务端测试（不依赖浏览器/第三方库）：
 * - 启动本地临时端口 team_scores_server.py（数据目录在 output/ 下，不碰生产数据）
 * - 校验 /version.json、/update/manifest.json 完整性（files/sizes/sha256/version）
 * - 校验每个 /update/<file> 字节与 zip 一致、目录条目跳过、反斜杠归一化、404
 * - 校验替换 bp.zip 后无需重启即可刷新缓存
 * - 校验 12 路并发下载
 * 用法：node tests/hot_update.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const assert = require('assert');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const TMP = path.join(ROOT, 'output', 'hot-update-test-tmp-' + process.pid);

// ---------- 最小 ZIP 写入器（stored，无压缩；支持 UTF-8 文件名） ----------
const CRC_TABLE = (function () {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function makeZip(entries) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const data = Buffer.isBuffer(e.data) ? e.data : Buffer.from(String(e.data), 'utf8');
    const crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(0, 8); lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    locals.push(lh, name, data);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(0, 10); ch.writeUInt16LE(0, 12); ch.writeUInt16LE(0, 14);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(name.length, 28); ch.writeUInt16LE(0, 30); ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34); ch.writeUInt16LE(0, 36); ch.writeUInt32LE(0, 38); ch.writeUInt32LE(offset, 42);
    centrals.push(ch, name);
    offset += 30 + name.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(0, 4); eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(offset, 16); eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...locals, cd, eocd]);
}

function freePort() {
  return new Promise(function (resolve, reject) {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', function () {
      const p = s.address().port;
      s.close(function () { resolve(p); });
    });
  });
}
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

const results = [];
async function test(name, fn) {
  try { await fn(); results.push(true); console.log('PASS  ' + name); }
  catch (e) { results.push(false); process.exitCode = 1; console.error('FAIL  ' + name + '\n      ' + (e && e.stack ? e.stack : e)); }
}

(async function main() {
  fs.mkdirSync(path.join(TMP, 'data'), { recursive: true });
  const zipPath = path.join(TMP, 'bp.zip');
  const verPath = path.join(TMP, 'version.json');
  const files1 = {
    'bp模拟.html': Buffer.from('<!doctype html><title>旧</title>'),
    'css/style.css': Buffer.from('body{color:red}'),
    'js/app.js': Buffer.from('const APP_VERSION = "0.01";'),
    'assets/avatars/1102.webp': crypto.randomBytes(4096),
    '双击启动.txt': Buffer.from('双击启动')
  };
  // 额外塞入一个目录条目和反斜杠路径，验证服务端处理
  const entries1 = [{ name: 'css/', data: Buffer.alloc(0) }];
  Object.keys(files1).forEach(function (n) { entries1.push({ name: n === 'css/style.css' ? 'css\\style.css' : n, data: files1[n] }); });
  fs.writeFileSync(zipPath, makeZip(entries1));
  fs.writeFileSync(verPath, JSON.stringify({ version: '0.01' }));

  const port = await freePort();
  const base = 'http://127.0.0.1:' + port;
  const py = process.env.PYTHON || 'python';
  const child = spawn(py, [path.join(ROOT, 'server', 'team_scores_server.py')], {
    cwd: ROOT,
    env: Object.assign({}, process.env, { BP_PORT: String(port), BP_DATA_DIR: path.join(TMP, 'data') }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let serverLog = '';
  child.stdout.on('data', function (d) { serverLog += d; });
  child.stderr.on('data', function (d) { serverLog += d; });
  let exited = false;
  child.on('exit', function () { exited = true; });

  try {
    // 等服务器就绪
    let up = false;
    for (let i = 0; i < 100; i++) {
      if (exited) throw new Error('server exited early:\n' + serverLog);
      try {
        const r = await fetch(base + '/health');
        if (r.ok) { up = true; break; }
      } catch (e) { /* 还没起来 */ }
      await sleep(100);
    }
    if (!up) throw new Error('server did not start:\n' + serverLog);

    let man1;
    await test('GET /version.json 返回当前版本', async function () {
      const v = await (await fetch(base + '/version.json')).json();
      assert.strictEqual(v.version, '0.01');
    });

    await test('manifest 包含 files/sizes/sha256/version，跳过目录条目并归一化反斜杠', async function () {
      const res = await fetch(base + '/update/manifest.json');
      assert.strictEqual(res.status, 200);
      man1 = await res.json();
      assert.ok(Array.isArray(man1.files));
      assert.ok(man1.files.every(function (n) { return typeof n === 'string'; }), 'files 必须是字符串数组（兼容 0.03~0.08 老客户端）');
      assert.deepStrictEqual(man1.files.slice().sort(), Object.keys(files1).sort());
      assert.ok(!man1.files.some(function (n) { return n.endsWith('/') || n.indexOf('\\') !== -1; }));
      assert.strictEqual(man1.version, '0.01');
      for (const n of Object.keys(files1)) {
        assert.strictEqual(man1.sizes[n], files1[n].length, 'size ' + n);
        assert.strictEqual(man1.sha256[n], sha256(files1[n]), 'sha256 ' + n);
      }
      assert.strictEqual(man1.sha256['css/style.css'], sha256(files1['css/style.css']));
    });

    await test('逐文件下载字节与 zip 一致，目录/缺失文件返回 404', async function () {
      for (const n of man1.files) {
        const res = await fetch(base + '/update/' + encodeURIComponent(n));
        assert.strictEqual(res.status, 200, n);
        const buf = Buffer.from(await res.arrayBuffer());
        assert.strictEqual(sha256(buf), man1.sha256[n], 'body sha ' + n);
      }
      for (const bad of ['css/', 'nope.txt', 'assets/avatars/9999.webp']) {
        const res = await fetch(base + '/update/' + encodeURIComponent(bad));
        assert.strictEqual(res.status, 404, bad);
      }
    });

    await test('12 路并发下载全部成功（request_queue_size 足够）', async function () {
      const names = [];
      for (let i = 0; i < 24; i++) names.push(man1.files[i % man1.files.length]);
      let idx = 0, ok = 0;
      async function worker() {
        while (true) {
          const i = idx++;
          if (i >= names.length) break;
          const res = await fetch(base + '/update/' + encodeURIComponent(names[i]) + '?t=' + Date.now());
          if (res.status === 200) { await res.arrayBuffer(); ok++; }
        }
      }
      await Promise.all(Array.from({ length: 12 }, worker));
      assert.strictEqual(ok, names.length);
    });

    await test('替换 bp.zip / version.json 后无需重启即刷新 manifest 与文件内容', async function () {
      const files2 = Object.assign({}, files1, {
        'js/app.js': Buffer.from('const APP_VERSION = "0.02"; // changed'),
        'js/new.js': Buffer.from('console.log("new file");')
      });
      delete files2['双击启动.txt'];
      fs.writeFileSync(zipPath + '.tmp', makeZip(Object.keys(files2).map(function (n) { return { name: n, data: files2[n] }; })));
      fs.renameSync(zipPath + '.tmp', zipPath);
      fs.writeFileSync(verPath, JSON.stringify({ version: '0.02' }));
      const man2 = await (await fetch(base + '/update/manifest.json')).json();
      assert.strictEqual(man2.version, '0.02');
      assert.ok(man2.files.indexOf('js/new.js') !== -1);
      assert.strictEqual(man2.sha256['js/app.js'], sha256(files2['js/app.js']));
      const app = Buffer.from(await (await fetch(base + '/update/' + encodeURIComponent('js/app.js'))).arrayBuffer());
      assert.strictEqual(app.toString('utf8'), files2['js/app.js'].toString('utf8'));
      const nf = Buffer.from(await (await fetch(base + '/update/' + encodeURIComponent('js/new.js'))).arrayBuffer());
      assert.strictEqual(nf.toString('utf8'), files2['js/new.js'].toString('utf8'));
      // 老文件被移除后应 404
      assert.strictEqual((await fetch(base + '/update/' + encodeURIComponent('双击启动.txt'))).status, 404);
    });
  } finally {
    try { child.kill(); } catch (e) { /* ignore */ }
    await sleep(200);
    try { fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch (e) { /* 清理失败不影响测试结果，留在 output/ 下 */ }
  }
  if (results.some(function (x) { return !x; })) process.exit(1);
})();
