/* 线上匹配「先手/后手自选 + 掷骰子 + 完整对局」端到端测试（真实本地服务器 + jsdom 客户端）
 * 运行：node tests/online_side.test.js
 * 覆盖：①选不同 ②选相同（大的后手）③平局重掷 ④掉线/取消 ⑤完整匹配→选边→26步→结算
 * 不访问生产服务器；所有服务器均使用临时端口、临时 BP_DATA_DIR，并在结束时自动清理。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const assert = require('assert');
const { spawn } = require('child_process');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const SERVER_PY = path.join(ROOT, 'server', 'team_scores_server.py');
const nodeFetch = globalThis.fetch.bind(globalThis);
const Rules = require(path.join(ROOT, 'js', 'rules.js'));
const CLIENT_ACTIONS = Rules.DRAFT_ACTIONS;
const ROSTER_NAMES = Rules.ROSTER_NAMES;
const TOTAL_STEPS = CLIENT_ACTIONS.length; // 26

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

async function waitFor(fn, label, timeout) {
  const deadline = Date.now() + (timeout || 6000);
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

// 通过 importlib 加载真实服务端模块，仅覆盖 MATCH_TTL_SEC、清理线程间隔与掷骰子随机序列（不修改源文件）
const LAUNCHER = [
  'import os, sys, importlib.util, threading, time',
  'server_py, data_dir, ttl, interval, port = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), int(sys.argv[5])',
  "os.environ['BP_DATA_DIR'] = data_dir",
  "spec = importlib.util.spec_from_file_location('team_scores_server_under_test', server_py)",
  'mod = importlib.util.module_from_spec(spec)',
  'spec.loader.exec_module(mod)',
  'mod.MATCH_TTL_SEC = ttl',
  "seq = [int(x) for x in os.environ.get('BP_TEST_DICE', '').split(',') if x.strip() != '']",
  'if seq:',
  '    it = iter(seq)',
  '    def fake_randbelow(n):',
  '        try:',
  '            v = next(it)',
  '        except StopIteration:',
  '            v = 0',
  '        return v % n',
  '    mod.secrets.randbelow = fake_randbelow',
  'if interval > 0:',
  '    def loop():',
  '        while True:',
  '            time.sleep(interval)',
  '            try:',
  '                mod._cleanup_matches()',
  '            except Exception:',
  '                pass',
  '    threading.Thread(target=loop, daemon=True).start()',
  "srv = mod.ThreadingHTTPServer(('127.0.0.1', port), mod.H) ",
  'srv.serve_forever()',
].join('\n');

async function startServer(opts) {
  opts = opts || {};
  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-online-side-'));
  const env = Object.assign({}, process.env, {
    BP_PORT: String(port), BP_DATA_DIR: dataDir, PYTHONIOENCODING: 'utf-8',
    BP_TEST_DICE: (opts.dice || []).join(',')
  });
  const args = ['-c', LAUNCHER, SERVER_PY, dataDir,
    String(opts.ttl === undefined ? 30 : opts.ttl),
    String(opts.cleanup === undefined ? 0.05 : opts.cleanup), String(port)];
  const proc = spawn('python', args, { env: env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', err = '';
  proc.stdout.on('data', function (d) { if (out.length < 4000) out += d.toString(); });
  proc.stderr.on('data', function (d) { if (err.length < 4000) err += d.toString(); });
  const base = 'http://127.0.0.1:' + port;
  try {
    await waitFor(async function () {
      try {
        const res = await nodeFetch(base + '/health');
        return res.ok && (await res.text()) === 'ok';
      } catch (e) { return false; }
    }, 'local server health', 9000);
  } catch (e) {
    try { proc.kill(); } catch (e2) {}
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (e3) {}
    throw new Error('local server failed to start: ' + e.message + '\nstdout: ' + out + '\nstderr: ' + err);
  }
  const server = {
    base: base, port: port, dataDir: dataDir, proc: proc,
    stderr: function () { return err; },
    stop: async function () {
      try { proc.kill(); } catch (e) {}
      await new Promise(function (resolve) {
        if (proc.exitCode !== null) return resolve();
        const t = setTimeout(resolve, 1500);
        proc.once('exit', function () { clearTimeout(t); resolve(); });
      });
      for (let i = 0; i < 8; i++) {
        try { fs.rmSync(dataDir, { recursive: true, force: true }); return; } catch (e) { await sleep(100); }
      }
    }
  };
  return server;
}

async function usingServer(opts, fn) {
  const s = await startServer(opts);
  try { return await fn(s); } finally { await s.stop(); }
}

async function api(base, p, o) {
  o = o || {};
  const init = { method: o.method || 'GET', headers: Object.assign({}, o.headers || {}) };
  if (o.rawBody !== undefined) {
    init.body = o.rawBody;
    if (o.contentType) init.headers['Content-Type'] = o.contentType;
  } else if (o.body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = typeof o.body === 'string' ? o.body : JSON.stringify(o.body);
  }
  const res = await nodeFetch(base + p, init);
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch (e) {}
  return { status: res.status, ok: res.ok, text: text, data: data, headers: res.headers };
}

function joinApi(base, clientId, name) {
  return api(base, '/api/match/join', { method: 'POST', body: { clientId: clientId, name: name || '', avatar: '' } });
}
function prefApi(base, mid, seat, pref) {
  return api(base, '/api/match/' + mid + '/pref', { method: 'POST', body: { seat: seat, pref: pref } });
}
function moveApi(base, mid, side, name) {
  return api(base, '/api/match/' + mid + '/move', { method: 'POST', body: { side: side, name: name } });
}
function getMatch(base, mid, clientId, side) {
  let q = '';
  if (clientId) q += 'clientId=' + encodeURIComponent(clientId);
  if (side) q += (q ? '&' : '') + 'side=' + encodeURIComponent(side);
  return api(base, '/api/match/' + mid + (q ? ('?' + q) : ''));
}
function cancelApi(base, body) {
  return api(base, '/api/match/cancel', { method: 'POST', body: body });
}
function finishApi(base, mid, winner) {
  return api(base, '/api/match/' + mid + '/finish', { method: 'POST', body: { winner: winner } });
}
function readUsers(server) {
  const p = path.join(server.dataDir, 'users.json');
  if (!fs.existsSync(p)) return {};
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}
let pairSeq = 0;
async function makePlayingPair(base, prefix) {
  prefix = prefix || ('side-' + (++pairSeq));
  const a = await joinApi(base, prefix + '-a', '甲');
  assert.strictEqual(a.status, 200, a.text);
  const mid = a.data.id;
  const b = await joinApi(base, prefix + '-b', '乙');
  assert.strictEqual(b.status, 200, b.text);
  assert.strictEqual(b.data.id, mid);
  return mid;
}

// ===================== jsdom 客户端 =====================
const HTML_TPL = fs.readFileSync(path.join(ROOT, 'bp模拟.html'), 'utf8')
  .replace(/<script src="[^"]+"><\/script>/g, '');
const SCRIPTS = ['data.js', 'rules.js', 'model.js', 'ai.js', 'storage.js', 'cloud.js', 'app.js']
  .map(function (f) { return fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'); });

function createClient(base, opts) {
  opts = opts || {};
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', function (e) { errors.push('jsdomError: ' + e.message); });
  vc.on('error', function (msg) { errors.push('console.error: ' + msg); });
  const dom = new JSDOM(HTML_TPL, {
    url: 'http://localhost/bp模拟.html',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole: vc
  });
  const window = dom.window;
  const document = window.document;
  if (opts.clientId) window.localStorage.setItem('bp_client_id', opts.clientId);
  function fetchProxy(url, init) {
    const u = String(url);
    if (u.indexOf(base) !== 0) return Promise.reject(new Error('blocked non-local fetch: ' + u));
    const o = Object.assign({}, init || {});
    delete o.signal;
    return nodeFetch(u, o).then(function (res) {
      return res.text().then(function (txt) {
        return {
          ok: res.ok, status: res.status, headers: res.headers,
          text: function () { return Promise.resolve(txt); },
          json: function () { return Promise.resolve(txt ? JSON.parse(txt) : null); }
        };
      });
    });
  }
  window.fetch = fetchProxy;
  for (let i = 0; i < SCRIPTS.length; i++) window.eval(SCRIPTS[i]);
  document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));
  const App = window.BPApp;
  assert.ok(App, 'BPApp should be exposed');
  App.cloud = window.WuwaBP.Cloud.create({ baseUrl: base, fetchFn: fetchProxy });
  window.confirm = function () { return true; };
  if (opts.name) {
    App._saveProfile({ name: opts.name, avatar: '' });
    App._loadProfileUI();
  }
  function startOnline() {
    const radio = document.querySelector('input[name="play-mode"][value="online"]');
    radio.checked = true;
    radio.dispatchEvent(new window.Event('change', { bubbles: true }));
    document.getElementById('btn-start').click();
  }
  return {
    dom: dom, window: window, document: document, App: App, errors: errors,
    startOnline: startOnline,
    close: function () {
      try { App._stopOnlinePolling(); } catch (e) {}
      try { window.close(); } catch (e) {}
    }
  };
}

async function waitWaitingA(client, label) {
  await waitFor(function () {
    return client.App.onlineMatch && client.App.onlineSeat === 'A' &&
      client.App.mode !== 'online' &&
      client.document.getElementById('btn-cancel-match').hidden === false &&
      client.document.getElementById('online-status').textContent.indexOf('寻找对手') !== -1;
  }, label || 'waiting A', 6000);
}
async function waitSidePick(client, label) {
  await waitFor(function () {
    return client.App.onlineMatch && client.App.onlineMatch.phase === 'picking' &&
      client.document.getElementById('side-pick-modal').hidden === false &&
      client.document.getElementById('btn-pick-first').disabled === false;
  }, label || 'side pick modal', 6000);
}
async function waitDraft(client, side, label) {
  await waitFor(function () {
    return client.App.onlineMatch && client.App.onlineSide === side && client.App.mode === 'online' &&
      client.App.draft && client.document.getElementById('draft-panel').hidden === false;
  }, label || ('draft ' + side), 6000);
}

// ===================== 测试 =====================
const tests = [];
function test(name, fn) { tests.push({ name: name, fn: fn }); }

test('① API 选不同边：直接分边，不掷骰子', async function () {
  await usingServer({}, async function (s) {
    // A 选先手、B 选后手 → A=A（先手），B=B（后手）
    let mid = await makePlayingPair(s.base, 't1a');
    let g = await getMatch(s.base, mid, 't1a-a');
    assert.strictEqual(g.data.phase, 'picking');
    assert.strictEqual(g.data.seat, 'A');
    assert.strictEqual(g.data.side, 'A', '选边未完成时 side 回退座位');
    let r = await prefApi(s.base, mid, 'A', 'first');
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.phase, 'picking', '只有一方选边时仍在 picking');
    assert.strictEqual(r.data.sideOfA, null);
    assert.strictEqual(r.data.prefB, null);
    r = await prefApi(s.base, mid, 'B', 'second');
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.phase, 'playing');
    assert.strictEqual(r.data.sideOfA, 'A');
    assert.strictEqual(r.data.sideOfB, 'B');
    assert.strictEqual(r.data.diceA, null);
    assert.strictEqual(r.data.diceB, null);
    let gb = await getMatch(s.base, mid, 't1a-b');
    assert.strictEqual(gb.data.seat, 'B');
    assert.strictEqual(gb.data.side, 'B');

    // 反向：A 选后手、B 选先手 → A=B（后手），B=A（先手）
    await api(s.base, '/api/match/' + mid + '/close', { method: 'POST', body: {} });
    mid = await makePlayingPair(s.base, 't1b');
    r = await prefApi(s.base, mid, 'A', 'second');
    assert.strictEqual(r.status, 200, r.text);
    r = await prefApi(s.base, mid, 'B', 'first');
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.phase, 'playing');
    assert.strictEqual(r.data.sideOfA, 'B');
    assert.strictEqual(r.data.sideOfB, 'A');
    assert.strictEqual(r.data.diceA, null);
    assert.strictEqual(r.data.diceB, null);
  });
});

test('② API 选相同边：各掷 1~100 骰子，点数大的后手（B），小的先手（A）', async function () {
  // randbelow 返回 49 / 79 → 骰子 50 / 80：B 点数大 → B 后手
  await usingServer({ dice: [49, 79] }, async function (s) {
    const mid = await makePlayingPair(s.base, 't2a');
    let r = await prefApi(s.base, mid, 'A', 'first');
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.phase, 'picking');
    r = await prefApi(s.base, mid, 'B', 'first');
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.phase, 'playing');
    assert.strictEqual(r.data.diceA, 50);
    assert.strictEqual(r.data.diceB, 80);
    assert.strictEqual(r.data.sideOfA, 'A', 'A 点数小 → 先手 A');
    assert.strictEqual(r.data.sideOfB, 'B', 'B 点数大 → 后手 B');
    assert.strictEqual((await getMatch(s.base, mid, 't2a-a')).data.side, 'A');
    assert.strictEqual((await getMatch(s.base, mid, 't2a-b')).data.side, 'B');
  });

  // randbelow 返回 89 / 19 → 骰子 90 / 20：A 点数大 → A 后手
  await usingServer({ dice: [89, 19] }, async function (s) {
    const mid = await makePlayingPair(s.base, 't2b');
    await prefApi(s.base, mid, 'A', 'second');
    const r = await prefApi(s.base, mid, 'B', 'second');
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.diceA, 90);
    assert.strictEqual(r.data.diceB, 20);
    assert.strictEqual(r.data.sideOfA, 'B', 'A 点数大 → 后手 B');
    assert.strictEqual(r.data.sideOfB, 'A', 'B 点数小 → 先手 A');
    assert.strictEqual((await getMatch(s.base, mid, 't2b-a')).data.side, 'B');
    assert.strictEqual((await getMatch(s.base, mid, 't2b-b')).data.side, 'A');
  });
});

test('③ API 平局自动重掷直到点数不同', async function () {
  // 第一对 51/51 平局 → 重掷第二次 51/51 仍平局 → 第三次 21/81 分出胜负
  await usingServer({ dice: [50, 50, 50, 50, 20, 80] }, async function (s) {
    const mid = await makePlayingPair(s.base);
    await prefApi(s.base, mid, 'A', 'second');
    const r = await prefApi(s.base, mid, 'B', 'second');
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.phase, 'playing');
    assert.strictEqual(r.data.diceA, 21);
    assert.strictEqual(r.data.diceB, 81);
    assert.notStrictEqual(r.data.diceA, r.data.diceB, '最终骰子点数不能相同');
    assert.strictEqual(r.data.sideOfA, 'A');
    assert.strictEqual(r.data.sideOfB, 'B');
  });
});

test('④ API 选边参数/阶段校验与选边阶段取消、掉线清理', async function () {
  await usingServer({ ttl: 0.5, cleanup: 0.05 }, async function (s) {
    const mid = await makePlayingPair(s.base, 't4a');
    // 对手未加入不能选边
    let r = await prefApi(s.base, 'no-such-room', 'A', 'first');
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('对局不存在') !== -1, r.text);
    r = await prefApi(s.base, mid, 'C', 'first');
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('seat 必须是') !== -1, r.text);
    r = await prefApi(s.base, mid, 'A', 'middle');
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('pref 必须是') !== -1, r.text);
    r = await prefApi(s.base, mid, 'A', 'first');
    assert.strictEqual(r.status, 200, r.text);
    // 同一方重复提交相同 pref 幂等；不能改选
    r = await prefApi(s.base, mid, 'A', 'first');
    assert.strictEqual(r.status, 200, r.text);
    r = await prefApi(s.base, mid, 'A', 'second');
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('不能修改') !== -1, r.text);
    // picking 阶段不能落子/撤回/重开
    r = await moveApi(s.base, mid, 'A', ROSTER_NAMES[0]);
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('选边尚未完成') !== -1, r.text);
    r = await api(s.base, '/api/match/' + mid + '/undo', { method: 'POST', body: { side: 'A' } });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('选边阶段') !== -1, r.text);
    r = await api(s.base, '/api/match/' + mid + '/restart', { method: 'POST', body: { side: 'A' } });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('选边阶段') !== -1, r.text);

    // 非参与者取消无效；参与者可在 picking 阶段取消（房主或客人都可以）
    r = await cancelApi(s.base, { id: mid, clientId: 'stranger' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.cancelled, false);
    assert.strictEqual((await getMatch(s.base, mid)).status, 200);
    r = await cancelApi(s.base, { id: mid, clientId: 't4a-b' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.cancelled, true);
    assert.strictEqual((await getMatch(s.base, mid)).status, 404);
  });

  // 短 TTL：无人心跳的 picking 房间会被清理；持续轮询心跳则存活
  await usingServer({ ttl: 0.45, cleanup: 0.05 }, async function (s) {
    const alive = await makePlayingPair(s.base, 'alive');
    await prefApi(s.base, alive, 'A', 'first');
    const dropped = await makePlayingPair(s.base, 'dropped');
    await prefApi(s.base, dropped, 'A', 'first');
    // 两个房间都是 picking；只给 alive 发心跳
    const end = Date.now() + 1100;
    while (Date.now() < end) {
      await getMatch(s.base, alive, 'alive-a', 'A');
      await getMatch(s.base, alive, 'alive-b', 'B');
      await sleep(100);
    }
    assert.strictEqual((await getMatch(s.base, dropped)).status, 404, '掉线房间应被清理');
    const g = await getMatch(s.base, alive);
    assert.strictEqual(g.status, 200, '持续轮询的心跳房间应存活');
    assert.strictEqual(g.data.phase, 'picking');
  });
});

test('⑤ API 完整匹配→选边→26步→结算：按最终 side 校验，胜场映射到正确座位', async function () {
  // 骰子 90 / 20：A 座位拿后手（side B），B 座位拿先手（side A）
  await usingServer({ dice: [89, 19] }, async function (s) {
    const mid = await makePlayingPair(s.base, 't5');
    await prefApi(s.base, mid, 'A', 'second');
    let r = await prefApi(s.base, mid, 'B', 'second');
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.sideOfA, 'B');
    assert.strictEqual(r.data.sideOfB, 'A');

    // 第 1 步期望 side A（此时是座位 B 的一方）；座位 A 用 side B 落子应被拒
    r = await moveApi(s.base, mid, 'B', ROSTER_NAMES[0]);
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('还没轮到你') !== -1, r.text);

    const used = new Set();
    for (let i = 0; i < TOTAL_STEPS; i++) {
      const act = CLIENT_ACTIONS[i];
      const name = ROSTER_NAMES.find(function (n) { return !used.has(n); });
      assert.ok(name, 'roster exhausted');
      r = await moveApi(s.base, mid, act.side, name);
      assert.strictEqual(r.status, 200, 'step ' + i + ' failed: ' + r.text);
      assert.strictEqual(r.data.moves.length, i + 1);
      assert.strictEqual(r.data.moves[i].side, act.side);
      assert.strictEqual(r.data.moves[i].action, act.action);
      used.add(name);
    }
    const done = await getMatch(s.base, mid);
    assert.strictEqual(done.data.phase, 'finished');
    assert.strictEqual(done.data.finished, true);
    assert.strictEqual(done.data.moves.length, TOTAL_STEPS);

    // 结算前已下满；胜方 = 游戏 side A（即座位 B，clientB 先手）
    r = await finishApi(s.base, mid, 'A');
    assert.strictEqual(r.status, 200, r.text);
    let users = readUsers(s);
    assert.strictEqual(users['t5-b'].wins, 1, '座位 B（执掌先手 side A）应记胜场');
    assert.strictEqual(users['t5-b'].losses || 0, 0);
    assert.strictEqual(users['t5-a'].losses, 1, '座位 A（执掌后手 side B）应记负场');
    assert.strictEqual(users['t5-a'].wins || 0, 0);
    // 幂等重复上报同一胜方不重复记分；不同胜方拒绝
    r = await finishApi(s.base, mid, 'A');
    assert.strictEqual(r.status, 200, r.text);
    r = await finishApi(s.base, mid, 'B');
    assert.strictEqual(r.status, 400);
    users = readUsers(s);
    assert.strictEqual(users['t5-b'].wins, 1);
    assert.strictEqual(users['t5-a'].losses, 1);

    // 结算后不能撤回/重开/继续落子
    r = await api(s.base, '/api/match/' + mid + '/undo', { method: 'POST', body: { side: 'A' } });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('已结算') !== -1, r.text);
    r = await api(s.base, '/api/match/' + mid + '/restart', { method: 'POST', body: { side: 'A' } });
    assert.strictEqual(r.status, 400);
    r = await moveApi(s.base, mid, 'A', ROSTER_NAMES[0]);
    assert.strictEqual(r.status, 400);
  });
});

test('⑥ UI 选边：A 点先手、B 点后手 → 直接分边结果、弹窗关闭并进入对局', async function () {
  await usingServer({}, async function (s) {
    const a = createClient(s.base, { clientId: 'ui-sdiff-a', name: '甲' });
    const b = createClient(s.base, { clientId: 'ui-sdiff-b', name: '乙' });
    try {
      a.startOnline();
      await waitWaitingA(a);
      b.startOnline();
      await waitSidePick(a, 'A side pick modal');
      await waitSidePick(b, 'B side pick modal');
      assert.ok(a.document.getElementById('side-pick-status').textContent.indexOf('骰子') !== -1, '选边提示应说明同选掷骰子');
      assert.ok(a.document.getElementById('side-pick-modal').textContent.indexOf('选择先手') !== -1 ||
        a.document.getElementById('side-pick-status').textContent.length > 0);

      // A 选先手 → 等待对方
      a.document.getElementById('btn-pick-first').click();
      await waitFor(function () {
        return a.App.onlineMatch && a.App.onlineMatch.prefA === 'first' &&
          a.document.getElementById('btn-pick-first').disabled === true &&
          a.document.getElementById('side-pick-status').textContent.indexOf('等待对方') !== -1;
      }, 'A pref pending', 5000);

      // B 选后手 → 直接分边
      b.document.getElementById('btn-pick-second').click();
      await waitDraft(a, 'A', 'A draft after split');
      await waitDraft(b, 'B', 'B draft after split');
      await waitFor(function () {
        return a.document.getElementById('side-pick-modal').hidden === true &&
          b.document.getElementById('side-pick-modal').hidden === true;
      }, 'side pick modals closed', 4000);
      const ra = a.document.getElementById('side-result');
      const rb = b.document.getElementById('side-result');
      assert.strictEqual(ra.hidden, false);
      assert.strictEqual(rb.hidden, false);
      assert.ok(ra.textContent.indexOf('直接分边') !== -1 && ra.textContent.indexOf('掷骰子') === -1, ra.textContent);
      assert.ok(ra.textContent.indexOf('你先手（A）') !== -1, ra.textContent);
      assert.ok(rb.textContent.indexOf('直接分边') !== -1, rb.textContent);
      assert.ok(rb.textContent.indexOf('你后手（B）') !== -1, rb.textContent);
      assert.ok(a.document.getElementById('draft-panel').hidden === false);
      assert.ok(b.document.getElementById('draft-panel').hidden === false);
      assert.strictEqual(a.errors.length, 0, a.errors.join('\n'));
      assert.strictEqual(b.errors.length, 0, b.errors.join('\n'));
    } finally { a.close(); b.close(); }
  });
});

test('⑦ UI 选相同：双方点先手 → 显示骰子点数，大者后手；按最终 side 可正常落子同步', async function () {
  // 骰子 50 / 80：A 座位先手（side A），B 座位后手（side B）
  await usingServer({ dice: [49, 79] }, async function (s) {
    const a = createClient(s.base, { clientId: 'ui-sdice-a', name: '甲' });
    const b = createClient(s.base, { clientId: 'ui-sdice-b', name: '乙' });
    try {
      a.startOnline();
      await waitWaitingA(a);
      b.startOnline();
      await waitSidePick(a);
      await waitSidePick(b);
      a.document.getElementById('btn-pick-first').click();
      await waitFor(function () { return a.App.onlineMatch && a.App.onlineMatch.prefA === 'first'; }, 'A pref first', 5000);
      b.document.getElementById('btn-pick-first').click();
      await waitDraft(a, 'A', 'A draft after dice');
      await waitDraft(b, 'B', 'B draft after dice');
      await waitFor(function () {
        return a.document.getElementById('side-result').textContent.indexOf('掷骰子') !== -1 &&
          b.document.getElementById('side-result').textContent.indexOf('掷骰子') !== -1;
      }, 'dice result rendered', 4000);
      const ra = a.document.getElementById('side-result').textContent;
      const rb = b.document.getElementById('side-result').textContent;
      assert.ok(ra.indexOf('你 50 / 对方 80') !== -1, ra);
      assert.ok(ra.indexOf('你选先手，对方选先手') !== -1, ra);
      assert.ok(ra.indexOf('你先手（A）') !== -1, ra);
      assert.ok(rb.indexOf('你 80 / 对方 50') !== -1, rb);
      assert.ok(rb.indexOf('你后手（B）') !== -1, rb);

      // 第 1 步由 side A（座位 A）先禁：A 点击角色后 B 应同步收到
      const btn = a.document.querySelector('#pool .char-btn:not([disabled])');
      assert.ok(btn, 'A (side A) 应可落第一手');
      const picked = btn.dataset.name;
      btn.click();
      await waitFor(function () {
        return b.App.onlineMatch && b.App.onlineMatch.moves && b.App.onlineMatch.moves.length === 1;
      }, 'B receives first move', 5000);
      assert.strictEqual(b.App.onlineMatch.moves[0].name, picked);
      assert.strictEqual(b.App.onlineMatch.moves[0].side, 'A');
      // 此时轮到 side B（座位 B）操作
      await waitFor(function () {
        const btns = b.document.querySelectorAll('#pool .char-btn:not([disabled])');
        return btns.length > 0;
      }, 'B (side B) can act on step 2', 5000);
      assert.strictEqual(a.errors.length, 0, a.errors.join('\n'));
      assert.strictEqual(b.errors.length, 0, b.errors.join('\n'));
    } finally { a.close(); b.close(); }
  });
});

test('⑧ UI 选边阶段点取消：取消方回到设置页，对方轮询 404 也回到设置页', async function () {
  await usingServer({}, async function (s) {
    const a = createClient(s.base, { clientId: 'ui-scancel-a', name: '甲' });
    const b = createClient(s.base, { clientId: 'ui-scancel-b', name: '乙' });
    try {
      a.startOnline();
      await waitWaitingA(a);
      b.startOnline();
      await waitSidePick(a);
      await waitSidePick(b);
      const mid = b.App.onlineMatch.id;
      b.document.getElementById('btn-side-cancel').click();
      await waitFor(function () {
        return b.App.onlineMatch === null && b.document.getElementById('side-pick-modal').hidden === true &&
          b.document.getElementById('setup-panel').hidden === false;
      }, 'B cancelled back to setup', 5000);
      await waitFor(async function () {
        const r = await api(s.base, '/api/match/' + mid + '?clientId=ui-scancel-a');
        return r.status === 404;
      }, 'server room removed after side cancel', 3000);
      await waitFor(function () {
        return a.App.onlineMatch === null && a.document.getElementById('setup-panel').hidden === false &&
          a.document.getElementById('side-pick-modal').hidden === true;
      }, 'A got 404 back to setup', 6000);
      assert.strictEqual(a.errors.length, 0, a.errors.join('\n'));
      assert.strictEqual(b.errors.length, 0, b.errors.join('\n'));
    } finally { a.close(); b.close(); }
  });
});

async function main() {
  const only = process.argv[2];
  let passed = 0;
  for (const t of tests) {
    if (only && t.name.indexOf(only) === -1) continue;
    const started = Date.now();
    try {
      await t.fn();
      passed++;
      console.log('PASS  ' + t.name + ' (' + (Date.now() - started) + 'ms)');
    } catch (e) {
      console.error('FAIL  ' + t.name);
      console.error(e && e.stack || e);
      process.exitCode = 1;
      return;
    }
  }
  console.log('\n线上选边测试：通过 ' + passed + '/' + tests.length);
}

main().catch(function (e) {
  console.error(e && e.stack || e);
  process.exit(1);
});
