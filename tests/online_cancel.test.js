/* 线上匹配「取消匹配后无法再次匹配」回归测试（真实本地服务器 + jsdom 客户端） */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const assert = require('assert');
const { spawn } = require('child_process');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const nodeFetch = globalThis.fetch.bind(globalThis);

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

async function waitFor(fn, label, timeout) {
  const deadline = Date.now() + (timeout || 5000);
  let lastErr = null;
  while (Date.now() < deadline) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) { lastErr = e; }
    await sleep(20);
  }
  throw new Error('waitFor timeout: ' + label + (lastErr ? (' (' + lastErr.message + ')') : ''));
}

function freePort() {
  return new Promise(function (resolve, reject) {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', function () {
      const p = srv.address().port;
      srv.close(function () { resolve(p); });
    });
  });
}

async function startServer() {
  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-online-test-'));
  const proc = spawn('python', [path.join(ROOT, 'server', 'team_scores_server.py')], {
    env: Object.assign({}, process.env, { BP_PORT: String(port), BP_DATA_DIR: dataDir, PYTHONIOENCODING: 'utf-8' }),
    stdio: 'ignore'
  });
  const base = 'http://127.0.0.1:' + port;
  await waitFor(async function () {
    try {
      const res = await nodeFetch(base + '/health');
      return res.ok;
    } catch (e) { return false; }
  }, 'local server health', 8000);
  return {
    base: base,
    proc: proc,
    dataDir: dataDir,
    stop: async function () {
      try { proc.kill(); } catch (e) {}
      await sleep(100);
      try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (e) {}
    }
  };
}

async function httpJson(url, opts) {
  const o = Object.assign({}, opts || {});
  if (o.body && typeof o.body !== 'string') { o.headers = Object.assign({ 'Content-Type': 'application/json' }, o.headers || {}); o.body = JSON.stringify(o.body); }
  const res = await nodeFetch(url, o);
  const txt = await res.text();
  let data = null;
  try { data = JSON.parse(txt); } catch (e) {}
  return { status: res.status, ok: res.ok, data: data, text: txt };
}

// 创建一个 jsdom 客户端；只允许访问本地测试服务器，任何其它 URL（包括生产服务器）都会被拒绝
function createClient(base, opts) {
  opts = opts || {};
  const html = fs.readFileSync(path.join(ROOT, 'bp模拟.html'), 'utf8')
    .replace(/<script src="[^"]+"><\/script>/g, '');
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', function (e) { errors.push('jsdomError: ' + e.message); });
  vc.on('error', function (msg) { errors.push('console.error: ' + msg); });
  const dom = new JSDOM(html, {
    url: 'http://localhost/bp模拟.html',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole: vc
  });
  const window = dom.window;
  const scripts = ['data.js', 'rules.js', 'model.js', 'ai.js', 'storage.js', 'cloud.js', 'app.js'];
  scripts.forEach(function (f) {
    window.eval(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'));
  });
  window.document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));
  const App = window.BPApp;
  assert.ok(App, 'BPApp should be exposed');
  if (App.cloud) App.cloud.baseUrl = base;
  if (opts.clientId) {
    try { window.localStorage.setItem('bp_client_id', opts.clientId); } catch (e) {}
  }
  // 与 online_flow 一致：进入选边阶段自动点按钮（座位 A 选先手、座位 B 选后手）
  if (opts.autoPref !== false) {
    const origOpenSidePick = App._openSidePick.bind(App);
    App._openSidePick = function (m) {
      origOpenSidePick(m);
      const modal = window.document.getElementById('side-pick-modal');
      if (modal && !modal.hidden) {
        const cur = App.onlineMatch || m || {};
        const seat = App.onlineSeat || cur.seat || 'A';
        const myPref = seat === 'A' ? cur.prefA : cur.prefB;
        if (!myPref) {
          setTimeout(function () {
            if (!App.onlineMatch) return;
            const btn = window.document.getElementById(seat === 'A' ? 'btn-pick-first' : 'btn-pick-second');
            if (btn && !btn.disabled) btn.click();
          }, 0);
        }
      }
    };
  }
  const client = {
    dom: dom,
    window: window,
    document: window.document,
    App: App,
    errors: errors,
    clientId: App._clientId(),
    _hold: null
  };
  // 本地 fetch 代理（去掉跨 realm 的 signal，返回结构简化的响应对象）
  window.fetch = function (url, init) {
    const u = String(url);
    if (u.indexOf(base) !== 0) return Promise.reject(new Error('blocked non-local fetch: ' + u));
    const o = Object.assign({}, init || {});
    delete o.signal;
    const method = (o.method || 'GET').toUpperCase();
    const real = function () {
      return nodeFetch(u, o).then(function (res) {
        return {
          ok: res.ok, status: res.status,
          text: function () { return res.text(); },
          json: function () { return res.json(); }
        };
      });
    };
    if (client._hold && method === 'GET' && u.indexOf(base + '/api/match/') === 0) {
      const h = client._hold;
      client._hold = null;
      h.readyResolve();
      return h.released.then(real);
    }
    return real();
  };
  // 让下一次匹配状态轮询（GET /api/match/...）请求挂起，返回控制句柄
  client.holdNextPoll = function () {
    let readyResolve, releaseResolve;
    const ready = new Promise(function (r) { readyResolve = r; });
    const released = new Promise(function (r) { releaseResolve = r; });
    client._hold = { readyResolve: readyResolve, released: released };
    return { ready: ready, release: function () { releaseResolve(); } };
  };
  client.close = function () {
    try { client.App._stopOnlinePolling(); } catch (e) {}
    try { dom.window.close(); } catch (e) {}
  };
  return client;
}

function startOnline(client) {
  const doc = client.document;
  const radio = doc.querySelector('input[name="play-mode"][value="online"]');
  radio.checked = true;
  radio.dispatchEvent(new client.window.Event('change', { bubbles: true }));
  doc.getElementById('btn-start').click();
}

function statusText(client) {
  return client.document.getElementById('online-status').textContent;
}

async function waitWaitingA(client, label) {
  await waitFor(function () {
    return client.App.onlineMatch && client.App.onlineSide === 'A' &&
      client.document.getElementById('btn-cancel-match').hidden === false &&
      statusText(client).indexOf('寻找对手') !== -1;
  }, label || 'waiting A', 5000);
}

async function waitMatchedB(client, label) {
  await waitFor(function () {
    return client.App.onlineMatch && client.App.onlineSide === 'B' && client.App.mode === 'online' && client.App.draft;
  }, label || 'matched B', 5000);
}

async function waitMatchedA(client, label) {
  await waitFor(function () {
    return client.App.onlineMatch && client.App.mode === 'online' && client.App.draft;
  }, label || 'matched A', 5000);
}

let passed = 0;
const tests = [];
function test(name, fn) { tests.push({ name: name, fn: fn }); }

test('取消匹配后在途轮询响应不会写回状态，可再次匹配、与 B 开局并同步落子', async function (server) {
  const a = createClient(server.base, { clientId: 'client-A' });
  try {
    const hold = a.holdNextPoll();
    startOnline(a);
    await hold.ready; // 首次轮询已发出并挂起
    const oldId = a.App.onlineMatch.id;
    const cancelBtn = a.document.getElementById('btn-cancel-match');
    assert.strictEqual(cancelBtn.hidden, false);

    cancelBtn.click();
    // 本地应立即回到未匹配状态
    assert.strictEqual(a.App.onlineMatch, null);
    assert.strictEqual(a.document.getElementById('btn-start').disabled, false);
    assert.strictEqual(a.document.getElementById('btn-start').textContent, '开始线上对战');
    assert.strictEqual(cancelBtn.hidden, true);
    assert.strictEqual(statusText(a), '已取消匹配。');

    // 释放取消前已经发出的轮询响应：修复前它会把 onlineMatch 写回并覆盖状态
    hold.release();
    await sleep(150);
    assert.strictEqual(a.App.onlineMatch, null, '过期轮询响应不应把 onlineMatch 写回');
    assert.strictEqual(cancelBtn.hidden, true);
    assert.strictEqual(statusText(a), '已取消匹配。');
    // 取消请求已到达服务器，等待房间被移除
    await waitFor(async function () {
      const r = await httpJson(server.base + '/api/match/' + oldId + '?clientId=client-A');
      return r.status === 404;
    }, 'server room removed after cancel', 3000);

    // 再次点开始匹配：应能进入新的等待房间
    a.document.getElementById('btn-start').click();
    await waitWaitingA(a, 'rejoin waiting A');
    const newId = a.App.onlineMatch.id;
    assert.notStrictEqual(newId, oldId, '重新匹配应使用新的等待房间');
    const room = await httpJson(server.base + '/api/match/' + newId + '?clientId=client-A&side=A');
    assert.strictEqual(room.status, 200);
    assert.strictEqual(room.data.players.A, true);
    assert.strictEqual(room.data.players.B, false);
    assert.strictEqual(room.data.side, 'A');

    // B 加入 → 双方进入对局
    const b = createClient(server.base, { clientId: 'client-B' });
    try {
      startOnline(b);
      await waitMatchedB(b, 'B matched');
      await waitMatchedA(a, 'A matched');
      assert.strictEqual(a.App.onlineMatch.id, newId);
      assert.strictEqual(b.App.onlineMatch.id, newId);
      assert.strictEqual(a.App.onlineSide, 'A');
      assert.strictEqual(b.App.onlineSide, 'B');
      assert.strictEqual(a.document.getElementById('draft-panel').hidden, false);
      assert.strictEqual(b.document.getElementById('draft-panel').hidden, false);

      // A 先手禁一个角色，B 轮询后应看到该落子
      const btn = a.document.querySelector('#pool .char-btn:not([disabled])');
      assert.ok(btn, 'A 应可选择角色');
      const picked = btn.dataset.name;
      btn.click();
      await waitFor(function () {
        return b.App.onlineMatch && b.App.onlineMatch.moves && b.App.onlineMatch.moves.length === 1 &&
          b.App.draft && b.App.draft.history && b.App.draft.history.length === 1;
      }, 'B receives first move', 5000);
      assert.strictEqual(b.App.onlineMatch.moves[0].name, picked);
      assert.strictEqual(b.App.draft.history[0].name, picked);
    } finally { b.close(); }
    assert.strictEqual(a.errors.length, 0, a.errors.join('\n'));
  } finally { a.close(); }
});

test('A 取消后 B 加入成为新的等待者（不匹配幽灵房间）；A 再次加入可与 B 配对；重复点取消安全', async function (server) {
  const a = createClient(server.base, { clientId: 'client-A2' });
  const b = createClient(server.base, { clientId: 'client-B2' });
  try {
    startOnline(a);
    await waitWaitingA(a, 'A2 waiting');
    const oldId = a.App.onlineMatch.id;

    // 重复点击取消（含隐藏后的按钮点击）
    const cancelBtn = a.document.getElementById('btn-cancel-match');
    cancelBtn.click();
    cancelBtn.click();
    a.App.cancelMatchmaking();
    assert.strictEqual(a.App.onlineMatch, null);
    assert.strictEqual(a.document.getElementById('btn-start').disabled, false);
    assert.strictEqual(statusText(a), '已取消匹配。');
    await waitFor(async function () {
      const r = await httpJson(server.base + '/api/match/' + oldId);
      return r.status === 404;
    }, 'old waiting room removed', 3000);

    // B 加入：不应匹配到 A 已取消的幽灵房间，而是自己成为新的 A 方等待者
    startOnline(b);
    await waitWaitingA(b, 'B waiting as new A');
    const newId = b.App.onlineMatch.id;
    assert.notStrictEqual(newId, oldId);
    assert.strictEqual(b.App.onlineSide, 'A');
    assert.strictEqual(b.App.mode, 'human');
    assert.strictEqual(b.document.getElementById('btn-cancel-match').hidden, false);

    // A 再次匹配：加入 B 的等待房间，A 成为 B 方、B 成为 A 方
    startOnline(a);
    await waitMatchedB(a, 'A joins as B');
    await waitFor(function () { return b.App.mode === 'online' && b.App.draft; }, 'B enters game', 5000);
    assert.strictEqual(a.App.onlineMatch.id, newId);
    assert.strictEqual(b.App.onlineMatch.id, newId);
    assert.strictEqual(a.App.onlineSide, 'B');
    assert.strictEqual(b.App.onlineSide, 'A');
    assert.strictEqual(a.document.getElementById('draft-panel').hidden, false);
    assert.strictEqual(b.document.getElementById('draft-panel').hidden, false);
    assert.strictEqual(a.errors.length, 0, a.errors.join('\n'));
    assert.strictEqual(b.errors.length, 0, b.errors.join('\n'));
  } finally { a.close(); b.close(); }
});

test('取消后刷新（同一 clientId）不会自动进入对局，且可以重新匹配成功', async function (server) {
  const a1 = createClient(server.base, { clientId: 'client-A3' });
  const a2 = createClient(server.base, { clientId: 'client-A3' });
  const b = createClient(server.base, { clientId: 'client-B3' });
  try {
    startOnline(a1);
    await waitWaitingA(a1, 'A3 waiting');
    const oldId = a1.App.onlineMatch.id;
    a1.document.getElementById('btn-cancel-match').click();
    await waitFor(async function () {
      const r = await httpJson(server.base + '/api/match/' + oldId);
      return r.status === 404;
    }, 'old room removed', 3000);
    a1.close();

    // 刷新后的新页面：不自动重连、不处于匹配中
    assert.strictEqual(a2.App.onlineMatch, null);
    assert.strictEqual(a2.App.onlineTimer, null);
    assert.strictEqual(a2.document.getElementById('setup-panel').hidden, false);
    assert.strictEqual(a2.document.getElementById('btn-start').disabled, false);
    assert.strictEqual(a2.document.getElementById('btn-cancel-match').hidden, true);

    startOnline(a2);
    await waitWaitingA(a2, 'A3 refreshed waiting');
    const newId = a2.App.onlineMatch.id;
    assert.notStrictEqual(newId, oldId);

    startOnline(b);
    await waitMatchedB(b, 'B matched after refresh');
    await waitMatchedA(a2, 'A matched after refresh');
    assert.strictEqual(a2.App.onlineMatch.id, newId);
    assert.strictEqual(b.App.onlineMatch.id, newId);
    assert.strictEqual(a2.errors.length, 0, a2.errors.join('\n'));
  } finally { a1.close(); a2.close(); b.close(); }
});

test('刷新但未取消：自动重连仍移除，但点开始可经服务器复用原等待房间', async function (server) {
  const a1 = createClient(server.base, { clientId: 'client-A4' });
  const a2 = createClient(server.base, { clientId: 'client-A4' });
  const b = createClient(server.base, { clientId: 'client-B4' });
  try {
    startOnline(a1);
    await waitWaitingA(a1, 'A4 waiting');
    const oldId = a1.App.onlineMatch.id;
    a1.close();

    assert.strictEqual(a2.App.onlineMatch, null);
    assert.strictEqual(a2.App.onlineTimer, null);
    startOnline(a2);
    await waitWaitingA(a2, 'A4 reconnected waiting');
    assert.strictEqual(a2.App.onlineMatch.id, oldId, '未取消的等待房间应被复用');
    assert.strictEqual(a2.App.onlineSide, 'A');

    startOnline(b);
    await waitMatchedB(b, 'B matched with reconnected A');
    await waitMatchedA(a2, 'reconnected A matched');
    assert.strictEqual(b.App.onlineMatch.id, oldId);
  } finally { a1.close(); a2.close(); b.close(); }
});

test('取消后不等服务器响应立即再次点开始：先等取消落地，不会复用旧房间', async function (server) {
  const a = createClient(server.base, { clientId: 'client-A5' });
  try {
    startOnline(a);
    await waitWaitingA(a, 'A5 waiting');
    const oldId = a.App.onlineMatch.id;
    a.document.getElementById('btn-cancel-match').click();
    // 不等待取消请求返回，立刻再次点开始
    assert.strictEqual(a.App.onlineMatch, null);
    a.document.getElementById('btn-start').click();
    await waitWaitingA(a, 'A5 immediate rejoin');
    const newId = a.App.onlineMatch.id;
    assert.notStrictEqual(newId, oldId, '立即重匹应创建新房间而非复活旧房间');
    await waitFor(async function () {
      const r1 = await httpJson(server.base + '/api/match/' + oldId);
      const r2 = await httpJson(server.base + '/api/match/' + newId + '?clientId=client-A5');
      return r1.status === 404 && r2.status === 200 && r2.data.players.B === false;
    }, 'old room removed, new room waiting', 3000);
    a.document.getElementById('btn-cancel-match').click();
    a.close();
  } finally { a.close(); }
});

test('服务端 /api/match/cancel：幂等、校验归属、不动已匹配房间、支持仅按 clientId 取消', async function (server) {
  // 1) 归属校验 + 幂等
  let r = await httpJson(server.base + '/api/match/join', { method: 'POST', body: { clientId: 'srv-A', name: '甲', avatar: '' } });
  assert.strictEqual(r.status, 200);
  const id1 = r.data.id;
  assert.strictEqual(r.data.side, 'A');

  r = await httpJson(server.base + '/api/match/cancel', { method: 'POST', body: { id: id1, clientId: 'someone-else' } });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.cancelled, false);
  assert.strictEqual((await httpJson(server.base + '/api/match/' + id1)).status, 200);

  r = await httpJson(server.base + '/api/match/cancel', { method: 'POST', body: { id: id1, clientId: 'srv-A' } });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.cancelled, true);
  assert.strictEqual((await httpJson(server.base + '/api/match/' + id1)).status, 404);

  r = await httpJson(server.base + '/api/match/cancel', { method: 'POST', body: { id: id1, clientId: 'srv-A' } });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.cancelled, false);

  // 2) 选边阶段（已有 B 方但尚未完成选边）参与者可取消并移除房间；进入 playing 后不再受理取消
  r = await httpJson(server.base + '/api/match/join', { method: 'POST', body: { clientId: 'srv-B', name: '乙', avatar: '' } });
  const id2 = r.data.id;
  assert.notStrictEqual(id2, id1);
  assert.strictEqual(r.data.side, 'A');
  r = await httpJson(server.base + '/api/match/join', { method: 'POST', body: { clientId: 'srv-C', name: '丙', avatar: '' } });
  assert.strictEqual(r.data.id, id2);
  assert.strictEqual(r.data.side, 'B');
  r = await httpJson(server.base + '/api/match/cancel', { method: 'POST', body: { id: id2, clientId: 'srv-B' } });
  assert.strictEqual(r.data.cancelled, true, 'picking 阶段允许取消');
  assert.strictEqual((await httpJson(server.base + '/api/match/' + id2)).status, 404);

  // playing 阶段不受理 cancel
  r = await httpJson(server.base + '/api/match/join', { method: 'POST', body: { clientId: 'srv-B2', name: '乙', avatar: '' } });
  const id2b = r.data.id;
  r = await httpJson(server.base + '/api/match/join', { method: 'POST', body: { clientId: 'srv-C2', name: '丙', avatar: '' } });
  assert.strictEqual(r.data.id, id2b);
  await httpJson(server.base + '/api/match/' + id2b + '/pref', { method: 'POST', body: { seat: 'A', pref: 'first' } });
  await httpJson(server.base + '/api/match/' + id2b + '/pref', { method: 'POST', body: { seat: 'B', pref: 'second' } });
  r = await httpJson(server.base + '/api/match/cancel', { method: 'POST', body: { id: id2b, clientId: 'srv-B2' } });
  assert.strictEqual(r.data.cancelled, false, 'playing 阶段不能取消');
  assert.strictEqual((await httpJson(server.base + '/api/match/' + id2b)).status, 200);
  await httpJson(server.base + '/api/match/' + id2b + '/close', { method: 'POST', body: {} });

  // 3) 只有 clientId 时移除该 clientId 的等待房间
  r = await httpJson(server.base + '/api/match/join', { method: 'POST', body: { clientId: 'srv-D', name: '丁', avatar: '' } });
  const id3 = r.data.id;
  r = await httpJson(server.base + '/api/match/cancel', { method: 'POST', body: { clientId: 'srv-D' } });
  assert.strictEqual(r.data.cancelled, true);
  assert.strictEqual((await httpJson(server.base + '/api/match/' + id3)).status, 404);
});

async function main() {
  const server = await startServer();
  const only = process.argv[2];
  try {
    for (const t of tests) {
      if (only && t.name.indexOf(only) === -1) continue;
      const started = Date.now();
      try {
        await t.fn(server);
        passed++;
        console.log('  ok  ' + t.name + ' (' + (Date.now() - started) + 'ms)');
      } catch (e) {
        console.error('FAIL  ' + t.name);
        console.error(e && e.stack || e);
        process.exitCode = 1;
        return;
      }
    }
    console.log('\n' + passed + ' online-cancel tests passed');
  } finally {
    await server.stop();
  }
}

main().catch(function (e) {
  console.error(e && e.stack || e);
  process.exit(1);
});
