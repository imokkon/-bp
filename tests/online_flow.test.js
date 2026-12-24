/* 线上双人 BP 匹配/取消匹配/对局/断线清理 端到端测试（真实本地服务器 + jsdom 客户端）
 * 运行：node tests/online_flow.test.js
 * 不访问生产服务器；所有服务器均使用临时端口与临时 BP_DATA_DIR，并在结束时自动清理。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const assert = require('assert');
const { spawn, spawnSync } = require('child_process');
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

// 通过 importlib 加载真实服务端模块，仅覆盖 MATCH_TTL_SEC 与清理线程间隔（不修改源文件）
const TTL_LAUNCHER = [
  'import os, sys, importlib.util, threading, time',
  'server_py, data_dir, ttl, interval, port = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), int(sys.argv[5])',
  "os.environ['BP_DATA_DIR'] = data_dir",
  "spec = importlib.util.spec_from_file_location('team_scores_server_under_test', server_py)",
  'mod = importlib.util.module_from_spec(spec)',
  'spec.loader.exec_module(mod)',
  'mod.MATCH_TTL_SEC = ttl',
  'if interval > 0:',
  '    def loop():',
  '        while True:',
  '            time.sleep(interval)',
  '            try:',
  '                mod._cleanup_matches()',
  '            except Exception:',
  '                pass',
  '    threading.Thread(target=loop, daemon=True).start()',
  "srv = mod.ThreadingHTTPServer(('127.0.0.1', port), mod.H)",
  'srv.serve_forever()',
].join('\n');

async function startServer(opts) {
  opts = opts || {};
  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-online-flow-'));
  const env = Object.assign({}, process.env, {
    BP_PORT: String(port), BP_DATA_DIR: dataDir, PYTHONIOENCODING: 'utf-8'
  });
  let args;
  if (opts.ttl !== undefined) {
    args = ['-c', TTL_LAUNCHER, SERVER_PY, dataDir, String(opts.ttl), String(opts.cleanup === undefined ? 0.1 : opts.cleanup), String(port)];
  } else {
    args = [SERVER_PY];
  }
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

function joinApi(base, clientId, name, avatar) {
  return api(base, '/api/match/join', { method: 'POST', body: { clientId: clientId, name: name || '', avatar: avatar || '' } });
}
async function prefApi(base, mid, seat, pref) {
  return api(base, '/api/match/' + mid + '/pref', { method: 'POST', body: { seat: seat, pref: pref } });
}
async function ensurePlayingApi(base, mid) {
  const g = await getMatch(base, mid);
  if (!g.data) return g;
  if (g.data.phase === 'picking') {
    if (!g.data.prefA) await prefApi(base, mid, 'A', 'first');
    if (!g.data.prefB) await prefApi(base, mid, 'B', 'second');
  }
  return g;
}
async function moveApi(base, mid, side, name) {
  await ensurePlayingApi(base, mid);
  return api(base, '/api/match/' + mid + '/move', { method: 'POST', body: { side: side, name: name } });
}
function getMatch(base, mid, clientId, side) {
  let q = '';
  if (clientId) q += 'clientId=' + encodeURIComponent(clientId);
  if (side) q += (q ? '&' : '') + 'side=' + encodeURIComponent(side);
  return api(base, '/api/match/' + mid + (q ? ('?' + q) : ''));
}
function readUsers(server) {
  const p = path.join(server.dataDir, 'users.json');
  if (!fs.existsSync(p)) return {};
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}
function rawHttpExchange(port, payload) {
  return new Promise(function (resolve, reject) {
    const sock = net.connect(port, '127.0.0.1', function () { sock.write(payload); });
    let data = '';
    sock.setEncoding('utf8');
    sock.on('data', function (d) { data += d; });
    sock.on('end', function () { resolve(data); });
    sock.on('close', function () { resolve(data); });
    sock.on('error', function (e) { if (data) resolve(data); else reject(e); });
    setTimeout(function () { try { sock.destroy(); } catch (e) {} resolve(data); }, 1500);
  });
}
function pickUnusedName(usedSet) {
  for (let i = 0; i < ROSTER_NAMES.length; i++) {
    if (!usedSet.has(ROSTER_NAMES[i])) return ROSTER_NAMES[i];
  }
  throw new Error('roster exhausted');
}
// 按给定步骤索引列表走 API 落子；自动避开已用角色，返回本次落子记录
async function playStepsApi(base, mid, indices, excludeUsed) {
  const m0 = await getMatch(base, mid);
  assert.strictEqual(m0.status, 200, 'room should exist before playStepsApi');
  const used = new Set(m0.data.used || []);
  if (excludeUsed) excludeUsed.forEach(function (n) { used.add(n); });
  const placed = [];
  for (let k = 0; k < indices.length; k++) {
    const idx = indices[k];
    const act = CLIENT_ACTIONS[idx];
    const name = pickUnusedName(used);
    const r = await moveApi(base, mid, act.side, name);
    assert.strictEqual(r.status, 200, 'API move step ' + idx + ' failed: ' + r.status + ' ' + r.text);
    assert.strictEqual(r.data.moves.length, idx + 1);
    assert.strictEqual(r.data.moves[idx].side, act.side);
    assert.strictEqual(r.data.moves[idx].action, act.action);
    used.add(name);
    placed.push({ idx: idx, side: act.side, name: name });
  }
  return placed;
}
async function playAllMovesApi(base, mid) {
  const all = [];
  for (let i = 0; i < TOTAL_STEPS; i++) all.push(i);
  return playStepsApi(base, mid, all);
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

  // 预置 localStorage（用于模拟刷新后保留的本地状态）
  if (opts.clientId) window.localStorage.setItem('bp_client_id', opts.clientId);
  if (opts.storage) {
    Object.keys(opts.storage).forEach(function (k) {
      if (opts.storage[k] === undefined || opts.storage[k] === null) window.localStorage.removeItem(k);
      else window.localStorage.setItem(k, opts.storage[k]);
    });
  }

  const log = [];
  const interceptors = [];
  let blocked = 0;
  let confirmResult = true;
  const confirmMsgs = [];

  function infoOf(url, init) {
    const u = String(url);
    const o = Object.assign({}, init || {});
    delete o.signal;
    return { url: u, init: o, method: (o.method || 'GET').toUpperCase(), path: u.indexOf(base) === 0 ? u.slice(base.length) : u };
  }
  function fakeRes(status, body) {
    const txt = typeof body === 'string' ? body : JSON.stringify(body);
    return {
      ok: status >= 200 && status < 300, status: status, __text: txt,
      text: function () { return Promise.resolve(txt); },
      json: function () { return Promise.resolve(txt ? JSON.parse(txt) : null); }
    };
  }
  function fetchProxy(url, init) {
    const info = infoOf(url, init);
    if (info.url.indexOf(base) !== 0) {
      // 任何非本地地址（包括生产服务器）都直接拒绝，防止测试触网
      blocked++;
      log.push({ method: info.method, path: info.url, status: 'BLOCKED', local: false, text: '' });
      return Promise.reject(new Error('blocked non-local fetch: ' + info.url));
    }
    const entry = { method: info.method, path: info.path, body: info.init.body || null, status: null, local: true, text: null };
    log.push(entry);
    const real = function () {
      return nodeFetch(info.url, info.init).then(function (res) {
        return res.text().then(function (txt) {
          entry.status = res.status; entry.text = txt;
          return {
            ok: res.ok, status: res.status, headers: res.headers, __text: txt,
            text: function () { return Promise.resolve(txt); },
            json: function () { return Promise.resolve(txt ? JSON.parse(txt) : null); }
          };
        });
      });
    };
    for (let i = 0; i < interceptors.length; i++) {
      const rule = interceptors[i];
      if (rule.match(info)) {
        interceptors.splice(i, 1);
        return Promise.resolve(rule.handler(info, real)).then(function (res) {
          entry.status = res.status;
          if (res.__text !== undefined) entry.text = res.__text;
          return res;
        });
      }
    }
    return real();
  }

  // 在脚本执行前注入 fetch，这样 init 期间的云端请求也会被拦截记录（绝不触网）
  window.fetch = fetchProxy;

  for (let i = 0; i < SCRIPTS.length; i++) window.eval(SCRIPTS[i]);
  document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));
  const App = window.BPApp;
  assert.ok(App, 'BPApp should be exposed');

  // 替换为本地 cloud（baseUrl 指向本地临时服务器）
  App.cloud = window.WuwaBP.Cloud.create({ baseUrl: base, fetchFn: fetchProxy });

  // 除专门测试选边 UI 外，测试客户端进入选边阶段时自动选不同边（座位 A 选先手、座位 B 选后手），保持旧测试假设的 A/B 边
  if (opts.autoPref !== false) {
    const origOpenSidePick = App._openSidePick.bind(App);
    App._openSidePick = function (m) {
      origOpenSidePick(m);
      const modal = document.getElementById('side-pick-modal');
      if (modal && !modal.hidden) {
        const cur = App.onlineMatch || m || {};
        const seat = App.onlineSeat || cur.seat || 'A';
        const myPref = seat === 'A' ? cur.prefA : cur.prefB;
        if (!myPref) {
          const pref = seat === 'A' ? 'first' : 'second';
          setTimeout(function () {
            if (!App.onlineMatch) return;
            const btn = document.getElementById(seat === 'A' ? 'btn-pick-first' : 'btn-pick-second');
            if (btn && !btn.disabled) btn.click();
          }, 0);
        }
      }
    };
  }

  window.confirm = function (msg) {
    confirmMsgs.push(String(msg || ''));
    return confirmResult !== false;
  };

  if (opts.name) {
    App._saveProfile({ name: opts.name, avatar: '' });
    App._loadProfileUI();
  }

  const client = {
    dom: dom, window: window, document: document, App: App, errors: errors,
    log: log, confirmMsgs: confirmMsgs, base: base,
    get blockedCount() { return blocked; },
    clientId: function () { return App._clientId(); },
    setConfirm: function (v) { confirmResult = v; },
    interceptOnce: function (match, handler) { interceptors.push({ match: match, handler: handler }); },
    fakeRes: fakeRes,
    requestCount: function (method, pathPrefix) {
      return log.filter(function (e) { return e.local && e.method === method && e.path.indexOf(pathPrefix) === 0; }).length;
    },
    localEntries: function (method, pathPrefix) {
      return log.filter(function (e) { return e.local && e.method === method && e.path.indexOf(pathPrefix) === 0; });
    },
    statusText: function () { return document.getElementById('online-status').textContent; },
    startOnline: function () {
      const radio = document.querySelector('input[name="play-mode"][value="online"]');
      radio.checked = true;
      radio.dispatchEvent(new window.Event('change', { bubbles: true }));
      document.getElementById('btn-start').click();
    },
    poolButtonsEnabled: function () {
      return Array.from(document.querySelectorAll('#pool .char-btn:not([disabled])'));
    },
    clickEnabledPool: function () {
      const btns = client.poolButtonsEnabled();
      assert.ok(btns.length > 0, 'expected at least one enabled pool button');
      const btn = btns[0];
      const name = btn.dataset.name;
      btn.click();
      return name;
    },
    close: function () {
      try { App._stopOnlinePolling(); } catch (e) {}
      try { dom.window.close(); } catch (e) {}
    }
  };
  return client;
}

async function waitWaitingA(client, label) {
  await waitFor(function () {
    return client.App.onlineMatch && client.App.onlineSeat === 'A' &&
      client.App.mode !== 'online' &&
      client.document.getElementById('btn-cancel-match').hidden === false &&
      client.document.getElementById('btn-start').disabled === true &&
      client.statusText().indexOf('寻找对手') !== -1;
  }, label || 'waiting as A', 5000);
}
async function waitMatched(client, side, label) {
  await waitFor(function () {
    return client.App.onlineMatch && client.App.onlineSide === side &&
      client.App.mode === 'online' && client.App.draft &&
      client.document.getElementById('draft-panel').hidden === false;
  }, label || ('matched as ' + side), 6000);
}
async function waitOpponentContains(client, text, label) {
  await waitFor(function () {
    return client.document.getElementById('opponent-panel').textContent.indexOf(text) !== -1;
  }, label || ('opponent panel contains ' + text), 5000);
}
async function startMatchedPair(server, idA, nameA, idB, nameB) {
  const A = createClient(server.base, { clientId: idA, name: nameA });
  const B = createClient(server.base, { clientId: idB, name: nameB });
  try {
    A.startOnline();
    await waitWaitingA(A, 'A waiting');
    B.startOnline();
    await waitMatched(B, 'B', 'B matched');
    await waitMatched(A, 'A', 'A matched');
    assert.strictEqual(A.App.onlineMatch.id, B.App.onlineMatch.id, 'A/B should share room id');
    return [A, B];
  } catch (e) {
    A.close(); B.close();
    throw e;
  }
}
function closeAll() {
  for (let i = 0; i < arguments.length; i++) {
    if (arguments[i] && typeof arguments[i].close === 'function') arguments[i].close();
  }
}
function snapshotStorage(win) {
  const out = {};
  for (let i = 0; i < win.localStorage.length; i++) {
    const k = win.localStorage.key(i);
    out[k] = win.localStorage.getItem(k);
  }
  return out;
}
function countFinishRequests(client) {
  return client.localEntries('POST', '/api/match/').filter(function (e) { return /\/finish(\?|$)/.test(e.path); });
}
function countMoveRequests(client) {
  return client.localEntries('POST', '/api/match/').filter(function (e) { return /\/move(\?|$)/.test(e.path); });
}

// ===================== 测试框架 =====================
let passed = 0;
const failedList = [];
const tests = [];
function test(name, fn, meta) { tests.push({ name: name, fn: fn, meta: meta || {} }); }

// ===================== 服务端 API 测试 =====================

test('规则一致性：服务端 DRAFT_STEPS / ROSTER_NAMES 与前端 DRAFT_ACTIONS / 角色池完全一致（26 步：4 禁 9 选，蛇形先后手）', async function () {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-online-flow-py-'));
  let out, serverRoster;
  try {
    const code = [
      'import importlib.util, json, sys',
      "spec = importlib.util.spec_from_file_location('tss', sys.argv[1])",
      'm = importlib.util.module_from_spec(spec)',
      'spec.loader.exec_module(m)',
      "print(json.dumps({'steps': m.DRAFT_STEPS, 'roster': sorted(getattr(m, 'ROSTER_NAMES', []))}))"
    ].join('\n');
    const r = spawnSync('python', ['-c', code, SERVER_PY], {
      encoding: 'utf8',
      env: Object.assign({}, process.env, { BP_DATA_DIR: tmp, PYTHONIOENCODING: 'utf-8' })
    });
    assert.strictEqual(r.status, 0, 'python dump failed: ' + r.stderr);
    const parsed = JSON.parse(r.stdout.trim());
    out = parsed.steps;
    serverRoster = parsed.roster;
  } finally {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  }
  assert.strictEqual(out.length, 26, 'server steps length');
  assert.strictEqual(TOTAL_STEPS, 26, 'client steps length');
  for (let i = 0; i < 26; i++) {
    assert.deepStrictEqual([out[i][0], out[i][1]], [CLIENT_ACTIONS[i].side, CLIENT_ACTIONS[i].action], 'step ' + i + ' mismatch');
  }
  // 服务端角色名白名单必须与前端角色池完全一致，否则合法角色会在线上落子时被拒
  assert.deepStrictEqual(serverRoster, ROSTER_NAMES.slice().sort(), 'server ROSTER_NAMES must equal client roster');
  const bansA = CLIENT_ACTIONS.filter(function (a) { return a.side === 'A' && a.action === 'ban'; }).length;
  const bansB = CLIENT_ACTIONS.filter(function (a) { return a.side === 'B' && a.action === 'ban'; }).length;
  const picksA = CLIENT_ACTIONS.filter(function (a) { return a.side === 'A' && a.action === 'pick'; }).length;
  const picksB = CLIENT_ACTIONS.filter(function (a) { return a.side === 'B' && a.action === 'pick'; }).length;
  assert.strictEqual(bansA, 4); assert.strictEqual(bansB, 4);
  assert.strictEqual(picksA, 9); assert.strictEqual(picksB, 9);
  // 先手（A）第 1 步先禁，后手（B）第 2 步禁
  assert.strictEqual(CLIENT_ACTIONS[0].side, 'A'); assert.strictEqual(CLIENT_ACTIONS[0].action, 'ban');
  assert.strictEqual(CLIENT_ACTIONS[1].side, 'B'); assert.strictEqual(CLIENT_ACTIONS[1].action, 'ban');
  assert.strictEqual(CLIENT_ACTIONS[4].side, 'A'); assert.strictEqual(CLIENT_ACTIONS[4].action, 'pick');
});

test('API：A先到 waiting、B 加入开局；先手/后手/当前回合规则校验；第三方 C 另开房间互不干扰', async function () {
  await usingServer({}, async function (s) {
    // A 先到
    const a = await joinApi(s.base, 'api-a', '甲', 'http://img/a.png');
    assert.strictEqual(a.status, 200, a.text);
    assert.strictEqual(a.data.side, 'A');
    assert.deepStrictEqual(a.data.players, { A: true, B: false });
    assert.strictEqual(a.data.profileName || a.data.profileA.name, '甲');
    assert.strictEqual(a.data.profileB.name, '玩家');
    assert.strictEqual(a.data.stepIndex, 0);
    assert.deepStrictEqual(a.data.moves, []);
    assert.strictEqual(a.data.finished, false);
    assert.strictEqual(a.data.winner, null);
    const r1 = a.data.id;
    assert.ok(/^[0-9a-f]{12}$/.test(r1), 'room id format');

    let g = await getMatch(s.base, r1, 'api-a');
    assert.strictEqual(g.status, 200);
    assert.strictEqual(g.data.side, 'A', 'viewer clientId should resolve side');
    assert.strictEqual(g.data.players.B, false);

    // B 加入 → 同一房间开局
    const b = await joinApi(s.base, 'api-b', '乙', '');
    assert.strictEqual(b.status, 200, b.text);
    assert.strictEqual(b.data.id, r1, 'B joins existing waiting room');
    assert.strictEqual(b.data.side, 'B');
    assert.deepStrictEqual(b.data.players, { A: true, B: true });
    assert.strictEqual(b.data.profileA.name, '甲');
    assert.strictEqual(b.data.profileB.name, '乙');
    assert.ok(b.data.profileA.avatar.indexOf('img/a.png') !== -1, 'avatar persisted');

    // side 解析：clientId 优先于 query side
    g = await getMatch(s.base, r1, 'api-b', 'A');
    assert.strictEqual(g.data.side, 'B', 'clientId should override stale side param');
    g = await getMatch(s.base, r1, 'api-a', 'B');
    assert.strictEqual(g.data.side, 'A');
    g = await getMatch(s.base, r1);
    assert.strictEqual(g.status, 200);
    assert.ok(!('side' in g.data), 'no viewer -> no side field');

    // 第 0 步：A 先禁；B 抢跑被拒
    let r = await moveApi(s.base, r1, 'B', ROSTER_NAMES[40]);
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('还没轮到你') !== -1, r.text);
    r = await moveApi(s.base, r1, 'A', ROSTER_NAMES[0]);
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.stepIndex, 1);
    assert.deepStrictEqual(r.data.moves[0], { step: 0, side: 'A', action: 'ban', name: ROSTER_NAMES[0] });
    assert.deepStrictEqual(r.data.used, [ROSTER_NAMES[0]]);

    // 第 1 步：B 禁；A 连续落子被拒；角色重复被拒
    r = await moveApi(s.base, r1, 'A', ROSTER_NAMES[2]);
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('还没轮到你') !== -1);
    r = await moveApi(s.base, r1, 'B', ROSTER_NAMES[0]);
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('该角色已被禁选') !== -1, r.text);
    r = await moveApi(s.base, r1, 'B', ROSTER_NAMES[1]);
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.moves[1].side, 'B');
    assert.strictEqual(r.data.moves[1].action, 'ban');

    // 第 2、3 步禁；第 4 步应进入 A 的 PICK
    assert.strictEqual((await moveApi(s.base, r1, 'A', ROSTER_NAMES[2])).status, 200);
    assert.strictEqual((await moveApi(s.base, r1, 'B', ROSTER_NAMES[3])).status, 200);
    r = await moveApi(s.base, r1, 'A', ROSTER_NAMES[4]);
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.moves[4].step, 4);
    assert.strictEqual(r.data.moves[4].side, 'A');
    assert.strictEqual(r.data.moves[4].action, 'pick', 'step 4 should be A pick');
    assert.strictEqual(r.data.stepIndex, 5);

    // 第三方 C：A/B 已匹配，C 应新建等待房间（A 方），不抢已满房间
    const c = await joinApi(s.base, 'api-c', '丙');
    assert.strictEqual(c.status, 200, c.text);
    assert.notStrictEqual(c.data.id, r1, 'C must not join a full room');
    assert.strictEqual(c.data.side, 'A');
    assert.deepStrictEqual(c.data.players, { A: true, B: false });
    assert.strictEqual(c.data.profileA.name, '丙');
    const r2 = c.data.id;

    // D 与 C 匹配；原房间不受影响
    const d = await joinApi(s.base, 'api-d', '丁');
    assert.strictEqual(d.status, 200, d.text);
    assert.strictEqual(d.data.id, r2);
    assert.strictEqual(d.data.side, 'B');
    assert.strictEqual(d.data.profileA.name, '丙');
    assert.strictEqual(d.data.profileB.name, '丁');

    g = await getMatch(s.base, r1);
    assert.strictEqual(g.data.stepIndex, 5, 'original room unaffected by C/D');
    assert.strictEqual(g.data.profileA.name, '甲');

    // C 在自己房间第 0 步先禁成功
    r = await moveApi(s.base, r2, 'A', ROSTER_NAMES[20]);
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.stepIndex, 1);
    assert.strictEqual(r.data.moves[0].side, 'A');

    // E 加入再开第三个等待房间
    const e = await joinApi(s.base, 'api-e', '戊');
    assert.strictEqual(e.status, 200);
    assert.strictEqual(e.data.side, 'A');
    assert.notStrictEqual(e.data.id, r1);
    assert.notStrictEqual(e.data.id, r2);
    assert.strictEqual(e.data.players.B, false);
  });
});

test('API：完整 26 步流程、/finish 结算、重复 /finish 幂等、不同胜方拒绝', async function () {
  await usingServer({}, async function (s) {
    const a = await joinApi(s.base, 'full-a', '甲');
    const b = await joinApi(s.base, 'full-b', '乙');
    const mid = a.data.id;
    assert.strictEqual(b.data.id, mid);

    // 逐步验证：错误的边会被拒、正确边接受、动作/回合与前端一致（第 5 的倍数步额外测错误边）
    const used = new Set();
    for (let i = 0; i < TOTAL_STEPS; i++) {
      const act = CLIENT_ACTIONS[i];
      if (i % 5 === 0 && i > 0) {
        const wrongSide = act.side === 'A' ? 'B' : 'A';
        const bad = await moveApi(s.base, mid, wrongSide, ROSTER_NAMES[50]);
        assert.strictEqual(bad.status, 400, 'wrong side at step ' + i);
        assert.ok(bad.text.indexOf('还没轮到你') !== -1, bad.text);
      }
      const name = pickUnusedName(used);
      used.add(name);
      const r = await moveApi(s.base, mid, act.side, name);
      assert.strictEqual(r.status, 200, 'step ' + i + ' ' + r.text);
      assert.strictEqual(r.data.stepIndex, i + 1);
      assert.strictEqual(r.data.moves[i].step, i);
      assert.strictEqual(r.data.moves[i].side, act.side);
      assert.strictEqual(r.data.moves[i].action, act.action);
      assert.strictEqual(r.data.finished, i === TOTAL_STEPS - 1, 'finished flag at step ' + i);
    }
    let g = await getMatch(s.base, mid);
    assert.strictEqual(g.data.finished, true);
    assert.strictEqual(g.data.winner, null);
    assert.strictEqual(g.data.stepIndex, 26);
    assert.strictEqual(g.data.moves.length, 26);
    assert.strictEqual(g.data.used.length, 26);

    // 结束后再落子被拒
    let r = await moveApi(s.base, mid, 'A', ROSTER_NAMES[55]);
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('对局已结束') !== -1, r.text);

    // 非法 winner
    r = await api(s.base, '/api/match/' + mid + '/finish', { method: 'POST', body: { winner: 'X' } });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('winner 必须是 A 或 B') !== -1, r.text);
    r = await api(s.base, '/api/match/' + mid + '/finish', { method: 'POST', body: {} });
    assert.strictEqual(r.status, 400);

    // 首次结算 A 胜
    r = await api(s.base, '/api/match/' + mid + '/finish', { method: 'POST', body: { winner: 'A' } });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.finished, true);
    assert.strictEqual(r.data.winner, 'A');
    assert.strictEqual(r.data.profileA.wins, 1);
    assert.strictEqual(r.data.profileA.losses, 0);
    assert.strictEqual(r.data.profileB.wins, 0);
    assert.strictEqual(r.data.profileB.losses, 1);
    let users = readUsers(s);
    assert.strictEqual(users['full-a'].wins, 1); assert.strictEqual(users['full-a'].losses, 0);
    assert.strictEqual(users['full-b'].wins, 0); assert.strictEqual(users['full-b'].losses, 1);

    // 重复同一胜方：幂等 200，不重复记分
    r = await api(s.base, '/api/match/' + mid + '/finish', { method: 'POST', body: { winner: 'A' } });
    assert.strictEqual(r.status, 200, 'same winner repeat should be idempotent');
    assert.strictEqual(r.data.winner, 'A');
    users = readUsers(s);
    assert.strictEqual(users['full-a'].wins, 1, 'wins must not double count');
    assert.strictEqual(users['full-b'].losses, 1, 'losses must not double count');

    // 不同胜方拒绝
    r = await api(s.base, '/api/match/' + mid + '/finish', { method: 'POST', body: { winner: 'B' } });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('已结算过') !== -1, r.text);
    users = readUsers(s);
    assert.strictEqual(users['full-a'].wins, 1);
    assert.strictEqual(users['full-b'].wins, 0);

    // 结算后不能再撤回/重开/落子
    r = await api(s.base, '/api/match/' + mid + '/undo', { method: 'POST', body: { side: 'B' } });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('已结算') !== -1, r.text);
    r = await api(s.base, '/api/match/' + mid + '/restart', { method: 'POST', body: {} });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('已结算') !== -1, r.text);
    r = await moveApi(s.base, mid, 'A', ROSTER_NAMES[56]);
    assert.strictEqual(r.status, 400);
  });
});

test('API/客户端：同 clientId 不能自己匹配（现状：重连分支抢先返回原房间 A 方；自战校验分支不可达）', async function () {
  await usingServer({}, async function (s) {
    const a1 = await joinApi(s.base, 'same-cid', '甲');
    assert.strictEqual(a1.status, 200);
    const room = a1.data.id;
    assert.strictEqual(a1.data.side, 'A');

    // 同一浏览器第二个标签页同 clientId 再点开始：未返回 400，而是当作重连返回同一等待房 A 方
    const a2 = await joinApi(s.base, 'same-cid', '甲二号');
    assert.strictEqual(a2.status, 200, 'current behavior: same clientId reconnects as A instead of error');
    assert.strictEqual(a2.data.id, room, 'same room id');
    assert.strictEqual(a2.data.side, 'A', 'both tabs are side A');
    assert.strictEqual(a2.data.players.B, false, 'must not be matched with itself as B');
    assert.strictEqual(a2.data.profileA.name, '甲二号', 'profile name updated by second join');

    // 服务器仍只有一个房间
    const b = await joinApi(s.base, 'other-b', '乙');
    assert.strictEqual(b.status, 200);
    assert.strictEqual(b.data.id, room);
    assert.strictEqual(b.data.side, 'B');

    // 两个同 clientId 的“A 标签页”都能以 A 方身份落子（服务器不校验 clientId，只信 side）
    const m1 = await moveApi(s.base, room, 'A', ROSTER_NAMES[0]);
    assert.strictEqual(m1.status, 200);
    // B 落子后，第二个 A 标签页再落子（本应轮到 A 的下一手）
    assert.strictEqual((await moveApi(s.base, room, 'B', ROSTER_NAMES[1])).status, 200);
    const m3 = await moveApi(s.base, room, 'A', ROSTER_NAMES[2]);
    assert.strictEqual(m3.status, 200, 'second A tab can keep acting as A');
    assert.strictEqual(m3.data.moves.length, 3);

    // 第三个同 clientId 加入：仍返回同一对局 A 方（重连），不会变成新等待房
    const a3 = await joinApi(s.base, 'same-cid', '甲三号');
    assert.strictEqual(a3.status, 200);
    assert.strictEqual(a3.data.id, room);
    assert.strictEqual(a3.data.side, 'A');
    assert.strictEqual(a3.data.players.B, true);
  });
});

test('API：/api/match/cancel 语义与边界（重复取消、错误归属、已匹配不受影响、无 clientId 可删任意等待房）', async function () {
  await usingServer({}, async function (s) {
    const a = await joinApi(s.base, 'can-a', '甲');
    const r1 = a.data.id;

    // 错误 clientId 取消 → 不删
    let r = await api(s.base, '/api/match/cancel', { method: 'POST', body: { id: r1, clientId: 'intruder' } });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.cancelled, false);
    assert.strictEqual((await getMatch(s.base, r1)).status, 200, 'wrong owner must not cancel');

    // 只带 id 不带 clientId：当前实现会删除任意等待房（归属校验可被绕过）
    r = await api(s.base, '/api/match/cancel', { method: 'POST', body: { id: r1 } });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.cancelled, true, 'current behavior: cancel without clientId removes waiting room');
    assert.strictEqual((await getMatch(s.base, r1)).status, 404);

    // 重复取消幂等
    r = await api(s.base, '/api/match/cancel', { method: 'POST', body: { id: r1, clientId: 'can-a' } });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.cancelled, false);

    // 重新加入得到新房间；仅 clientId 取消该 clientId 的所有等待房
    const a2 = await joinApi(s.base, 'can-a', '甲');
    assert.notStrictEqual(a2.data.id, r1);
    const r2 = a2.data.id;
    r = await api(s.base, '/api/match/cancel', { method: 'POST', body: { clientId: 'can-a' } });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.cancelled, true);
    assert.strictEqual((await getMatch(s.base, r2)).status, 404);

    // 已匹配进入选边/对局后：选边前可取消（由客户端/玩家取消匹配），开打后取消无效
    const a3 = await joinApi(s.base, 'can-a', '甲');
    const r3 = a3.data.id;
    const b3 = await joinApi(s.base, 'can-b', '乙');
    assert.strictEqual(b3.data.id, r3);
    // 选边阶段不取消（先完成选边进入 playing）
    await prefApi(s.base, r3, 'A', 'first');
    await prefApi(s.base, r3, 'B', 'second');
    r = await api(s.base, '/api/match/cancel', { method: 'POST', body: { id: r3, clientId: 'can-a' } });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.cancelled, false, 'playing room must not be cancelled');
    r = await api(s.base, '/api/match/cancel', { method: 'POST', body: { id: r3 } });
    assert.strictEqual(r.data.cancelled, false);
    let g = await getMatch(s.base, r3);
    assert.strictEqual(g.status, 200);
    assert.deepStrictEqual(g.data.players, { A: true, B: true });
    assert.strictEqual(g.data.phase, 'playing');

    // 未知/空 payload/非法 JSON
    r = await api(s.base, '/api/match/cancel', { method: 'POST', body: { id: 'nope', clientId: 'can-a' } });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.cancelled, false);
    r = await api(s.base, '/api/match/cancel', { method: 'POST', body: {} });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.cancelled, false);
    r = await api(s.base, '/api/match/cancel', { method: 'POST', rawBody: '[]', contentType: 'application/json' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.cancelled, false);
    r = await api(s.base, '/api/match/cancel', { method: 'POST', rawBody: '{bad', contentType: 'application/json' });
    assert.strictEqual(r.status, 400);

    // 错误 clientId 只带 clientId：不影响别人的等待房
    const w = await joinApi(s.base, 'can-w', '戊');
    r = await api(s.base, '/api/match/cancel', { method: 'POST', body: { clientId: 'someone-else' } });
    assert.strictEqual(r.data.cancelled, false);
    assert.strictEqual((await getMatch(s.base, w.data.id)).status, 200);
  });
});

test('API：A 取消后 B 成为新的等待者，C 加入与 B 匹配（无幽灵房间）', async function () {
  await usingServer({}, async function (s) {
    const a = await joinApi(s.base, 'gh-a', '甲');
    const r1 = a.data.id;
    let r = await api(s.base, '/api/match/cancel', { method: 'POST', body: { id: r1, clientId: 'gh-a' } });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.cancelled, true);
    assert.strictEqual((await getMatch(s.base, r1)).status, 404);

    const b = await joinApi(s.base, 'gh-b', '乙');
    assert.strictEqual(b.status, 200, b.text);
    assert.notStrictEqual(b.data.id, r1, 'B must not pair with cancelled A ghost room');
    assert.strictEqual(b.data.side, 'A');
    assert.deepStrictEqual(b.data.players, { A: true, B: false });
    const r2 = b.data.id;

    const c = await joinApi(s.base, 'gh-c', '丙');
    assert.strictEqual(c.status, 200, c.text);
    assert.strictEqual(c.data.id, r2);
    assert.strictEqual(c.data.side, 'B');
    assert.strictEqual(c.data.profileA.name, '乙');
    assert.strictEqual(c.data.profileB.name, '丙');

    // 原 A 重新加入：B/C 房间已满，应新建等待房而不是挤进已满房间
    const aAgain = await joinApi(s.base, 'gh-a', '甲');
    assert.strictEqual(aAgain.status, 200);
    assert.notStrictEqual(aAgain.data.id, r2);
    assert.strictEqual(aAgain.data.side, 'A');
    assert.strictEqual(aAgain.data.players.B, false);
  });
});

test('API：撤回/重开规则（撤到自己的最后一手之前；可连带抹掉对手多手；已结算后禁止）', async function () {
  await usingServer({}, async function (s) {
    const a = await joinApi(s.base, 'ur-a', '甲');
    const mid = a.data.id;
    await joinApi(s.base, 'ur-b', '乙');
    await prefApi(s.base, mid, 'A', 'first');
    await prefApi(s.base, mid, 'B', 'second');

    // 空局撤回
    let r = await api(s.base, '/api/match/' + mid + '/undo', { method: 'POST', body: { side: 'A' } });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('没有可撤回的') !== -1, r.text);
    r = await api(s.base, '/api/match/' + mid + '/undo', { method: 'POST', body: {} });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('没有可撤回的') !== -1, r.text);

    // A 禁1、B 禁2；A 撤回 → 回到 A 第一手之前（B 刚下的那手也一并被撤掉）
    assert.strictEqual((await moveApi(s.base, mid, 'A', ROSTER_NAMES[0])).status, 200);
    assert.strictEqual((await moveApi(s.base, mid, 'B', ROSTER_NAMES[1])).status, 200);
    r = await api(s.base, '/api/match/' + mid + '/undo', { method: 'POST', body: { side: 'A' } });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.moves.length, 0, 'A undo before its own last move also drops B move after it');
    assert.deepStrictEqual(r.data.used, []);
    assert.strictEqual(r.data.finished, false);
    assert.strictEqual(r.data.winner, null);
    // B 此时没有可撤回的
    r = await api(s.base, '/api/match/' + mid + '/undo', { method: 'POST', body: { side: 'B' } });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('没有可撤回的') !== -1);

    // A0, B1；B 撤回只撤自己的最后一手（A 的手保留）
    assert.strictEqual((await moveApi(s.base, mid, 'A', ROSTER_NAMES[0])).status, 200);
    assert.strictEqual((await moveApi(s.base, mid, 'B', ROSTER_NAMES[1])).status, 200);
    r = await api(s.base, '/api/match/' + mid + '/undo', { method: 'POST', body: { side: 'B' } });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.moves.length, 1);
    assert.strictEqual(r.data.moves[0].side, 'A');
    assert.deepStrictEqual(r.data.used, [ROSTER_NAMES[0]]);
    // A 再撤回 → 清空
    r = await api(s.base, '/api/match/' + mid + '/undo', { method: 'POST', body: { side: 'A' } });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.moves.length, 0);

    // 连续 2 手对手落子被一次撤回全部抹掉：0A 1B 2A 3B 4A 5B 6B，A 在 4 的撤回会去掉 4,5,6（含 B 的两手）
    for (let i = 0; i <= 6; i++) {
      const act = CLIENT_ACTIONS[i];
      assert.strictEqual((await moveApi(s.base, mid, act.side, ROSTER_NAMES[i])).status, 200);
    }
    r = await api(s.base, '/api/match/' + mid + '/undo', { method: 'POST', body: { side: 'A' } });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.moves.length, 4, 'undo removes own step 4 and B steps 5,6');
    assert.deepStrictEqual(r.data.moves.map(function (m) { return m.step; }), [0, 1, 2, 3]);

    // 非法 side / 未知房间
    r = await api(s.base, '/api/match/' + mid + '/undo', { method: 'POST', body: { side: 'X' } });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('你还没有落子') !== -1, r.text);
    r = await api(s.base, '/api/match/' + 'missing' + '/undo', { method: 'POST', body: { side: 'A' } });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('对局不存在') !== -1, r.text);

    // 重开：任意方（甚至省略 side）都能清空
    r = await api(s.base, '/api/match/' + mid + '/restart', { method: 'POST', body: { side: 'B' } });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.moves.length, 0);
    assert.deepStrictEqual(r.data.used, []);
    assert.strictEqual(r.data.finished, false);
    assert.strictEqual(r.data.winner, null);
    assert.strictEqual((await moveApi(s.base, mid, 'A', ROSTER_NAMES[0])).status, 200);
    r = await api(s.base, '/api/match/' + mid + '/restart', { method: 'POST', body: {} });
    assert.strictEqual(r.status, 200, 'restart without side also allowed');
    assert.strictEqual(r.data.moves.length, 0);

    // 自然下满 26 步（未 /finish，未 scored）：允许撤回最后一手并补回；也允许重开
    await playAllMovesApi(s.base, mid);
    let g = await getMatch(s.base, mid);
    assert.strictEqual(g.data.finished, true);
    r = await api(s.base, '/api/match/' + mid + '/undo', { method: 'POST', body: { side: 'B' } });
    assert.strictEqual(r.status, 200, 'undo after natural finish allowed before scoring: ' + r.text);
    assert.strictEqual(r.data.finished, false);
    assert.strictEqual(r.data.moves.length, 25);
    assert.strictEqual(r.data.winner, null);
    const m25 = await getMatch(s.base, mid);
    const act25 = CLIENT_ACTIONS[25];
    r = await moveApi(s.base, mid, act25.side, pickUnusedName(new Set(m25.data.used)));
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.finished, true);
    r = await api(s.base, '/api/match/' + mid + '/restart', { method: 'POST', body: { side: 'A' } });
    assert.strictEqual(r.status, 200, 'restart before scoring allowed');
    assert.strictEqual(r.data.finished, false);
    assert.strictEqual(r.data.winner, null);
  });
});

test('API：/close 强制关闭（任一方可关闭、另一方 404、重复关闭幂等）', async function () {
  await usingServer({}, async function (s) {
    const a = await joinApi(s.base, 'cl-a', '甲');
    const mid = a.data.id;
    await joinApi(s.base, 'cl-b', '乙');
    assert.strictEqual((await moveApi(s.base, mid, 'A', ROSTER_NAMES[0])).status, 200);
    let g = await getMatch(s.base, mid);
    assert.strictEqual(g.status, 200);

    // B 方发起关闭（无需 side/clientId）
    let r = await api(s.base, '/api/match/' + mid + '/close', { method: 'POST', body: {} });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.closed, true);
    assert.strictEqual((await getMatch(s.base, mid)).status, 404, 'A polling should get 404 after close');
    assert.strictEqual((await getMatch(s.base, mid, 'cl-a')).status, 404);
    r = await moveApi(s.base, mid, 'A', ROSTER_NAMES[1]);
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('对局不存在') !== -1);
    r = await api(s.base, '/api/match/' + mid + '/undo', { method: 'POST', body: { side: 'A' } });
    assert.strictEqual(r.status, 400);

    // 幂等：重复关闭 / 关闭不存在的房间也返回 closed:true
    r = await api(s.base, '/api/match/' + mid + '/close', { method: 'POST', body: {} });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.closed, true);
    r = await api(s.base, '/api/match/does-not-exist/close', { method: 'POST', body: {} });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.closed, true);

    // 关闭后 A 重新加入 = 新等待房
    const a2 = await joinApi(s.base, 'cl-a', '甲');
    assert.notStrictEqual(a2.data.id, mid);
    assert.strictEqual(a2.data.side, 'A');
    assert.strictEqual(a2.data.players.B, false);
    // 等待房也能被 close
    r = await api(s.base, '/api/match/' + a2.data.id + '/close', { method: 'POST', body: {} });
    assert.strictEqual(r.status, 200);
    assert.strictEqual((await getMatch(s.base, a2.data.id)).status, 404);
    assert.strictEqual((await api(s.base, '/health')).status, 200);
    assert.deepStrictEqual(readUsers(s)['cl-a'], { name: '甲', avatar: '', wins: 0, losses: 0 });
  });
});

test('API：掉线超时清理（短 TTL）：等待房/对局/已结束房间，轮询心跳续命与任一方掉线即清', async function () {
  await usingServer({ ttl: 0.8, cleanup: 0.1 }, async function (s) {
    // a) 等待房：A 持续轮询 → 存活超过 TTL
    const wa = await joinApi(s.base, 'ttl-w', '甲');
    const r1 = wa.data.id;
    const until = Date.now() + 1150;
    while (Date.now() < until) {
      const g = await getMatch(s.base, r1, 'ttl-w', 'A');
      assert.strictEqual(g.status, 200, 'waiting room kept alive by GET heartbeat');
      await sleep(170);
    }
    // 停止轮询 → 清理线程移除
    await waitFor(async function () { return (await getMatch(s.base, r1)).status === 404; }, 'waiting room cleaned after TTL', 3000);

    // b) 已开始对局：B 静默，A 持续轮询不能单独续命整个房间
    const a = await joinApi(s.base, 'ttl-a', '甲');
    const r2 = a.data.id;
    await joinApi(s.base, 'ttl-b', '乙');
    assert.strictEqual((await getMatch(s.base, r2, 'ttl-a', 'A')).status, 200);
    await sleep(250);
    assert.strictEqual((await getMatch(s.base, r2, 'ttl-a', 'A')).status, 200, 'room alive before TTL');
    const t0 = Date.now();
    await waitFor(async function () {
      const g = await getMatch(s.base, r2, 'ttl-a', 'A');
      return g.status === 404;
    }, 'matched room cleaned when B goes silent despite A polling', 3000);
    const elapsed = Date.now() - t0;
    assert.ok(elapsed >= 300, 'room should not be removed immediately (elapsed ' + elapsed + 'ms)');

    // c) 无轮询的等待房：下一名玩家 join 触发清理，不会匹配幽灵房
    const c = await joinApi(s.base, 'ttl-c', '丙');
    const r3 = c.data.id;
    await sleep(1150);
    const d = await joinApi(s.base, 'ttl-d', '丁');
    assert.strictEqual(d.status, 200, d.text);
    assert.notStrictEqual(d.data.id, r3, 'stale waiting room must not be matched');
    assert.strictEqual(d.data.side, 'A');
    assert.strictEqual(d.data.players.B, false);
    assert.strictEqual((await getMatch(s.base, r3)).status, 404);

    // d) 已结束（已结算）房间也会按 TTL 清理
    const e = await joinApi(s.base, 'ttl-e', '戊');
    const r4 = e.data.id;
    await joinApi(s.base, 'ttl-f', '己');
    await playAllMovesApi(s.base, r4);
    const fin = await api(s.base, '/api/match/' + r4 + '/finish', { method: 'POST', body: { winner: 'A' } });
    assert.strictEqual(fin.status, 200, fin.text);
    await waitFor(async function () { return (await getMatch(s.base, r4)).status === 404; }, 'finished room cleaned', 3000);
  });
});

test('API：GET 轮询不触发超时清理（仅后台循环/下一次 join 清理）；恢复需等清理时机', async function () {
  await usingServer({ ttl: 0.5, cleanup: 0 }, async function (s) {
    const a = await joinApi(s.base, 'lazy-a', '甲');
    const r = a.data.id;
    await joinApi(s.base, 'lazy-b', '乙');
    await sleep(750); // 双方均超过 TTL，但本轮无后台清理线程
    // 当前实现：GET 不调用 _cleanup_matches，因此仍返回 200（并且刷新 A 的心跳）
    let g = await getMatch(s.base, r, 'lazy-a', 'A');
    assert.strictEqual(g.status, 200, 'current behavior: GET does not cleanup expired room');
    assert.deepStrictEqual(g.data.players, { A: true, B: true });
    // 下一次 join 会先 _cleanup_matches，再匹配 → 旧房间被清，C 创建新等待房
    const c = await joinApi(s.base, 'lazy-c', '丙');
    assert.strictEqual(c.status, 200, c.text);
    assert.notStrictEqual(c.data.id, r, 'C must not join expired room');
    assert.strictEqual(c.data.side, 'A');
    assert.strictEqual((await getMatch(s.base, r)).status, 404, 'join triggers cleanup of dead room');
  });
});

test('API：/finish 拒绝未开局/对手未加入/0 手的结算（空房与 0 手不可记胜负）', async function () {
  await usingServer({}, async function (s) {
    // 1) 只有 A 的等待房（B 未加入）直接 finish A 胜
    const wa = await joinApi(s.base, 'fin-a', '甲');
    const r1 = wa.data.id;
    let r = await api(s.base, '/api/match/' + r1 + '/finish', { method: 'POST', body: { winner: 'A' } });
    assert.strictEqual(r.status, 400, 'expected reject finishing waiting room, got ' + r.status + ' ' + r.text);
    assert.strictEqual(readUsers(s)['fin-a'].wins, 0, 'no win should be recorded for empty waiting room');

    // 2) 双方已匹配但 0 手，直接 finish B 胜
    const a2 = await joinApi(s.base, 'fin-b1', '甲');
    await joinApi(s.base, 'fin-b2', '乙');
    r = await api(s.base, '/api/match/' + a2.data.id + '/finish', { method: 'POST', body: { winner: 'B' } });
    assert.strictEqual(r.status, 400, 'expected reject finishing unfinished draft, got ' + r.status + ' ' + r.text);
    assert.strictEqual(readUsers(s)['fin-b2'].wins, 0, 'no win should be recorded for 0-move draft');
  });
});

test('API：并发 /finish 与轮询读取 users.json 无 WinError 5 竞态，胜场只记一次且不丢失（回归）', async function () {
  await usingServer({}, async function (s) {
    let found = null;
    const rounds = 12;
    for (let round = 0; round < rounds && !found; round++) {
      const cidA = 'race-a-' + round, cidB = 'race-b-' + round;
      const a = await joinApi(s.base, cidA, '甲' + round);
      const mid = a.data.id;
      await joinApi(s.base, cidB, '乙' + round);
      await playAllMovesApi(s.base, mid);
      const readers = [0, 1, 2].map(function () {
        return (async function () {
          const out = [];
          for (let k = 0; k < 15; k++) { out.push(await getMatch(s.base, mid, cidA)); await sleep(1); }
          return out;
        })();
      });
      const finishers = [0, 1, 2, 3].map(function () {
        return api(s.base, '/api/match/' + mid + '/finish', { method: 'POST', body: { winner: 'A' } });
      });
      const res = await Promise.all([Promise.all(readers), Promise.all(finishers)]);
      const finRes = res[1];
      const bad = finRes.filter(function (r) { return r.status !== 200; });
      const usersNow = readUsers(s);
      if (bad.length) {
        // 幂等重试（同胜方）会返回 200，但 scored 已置位，胜场是否已永久丢失？
        const retry = await api(s.base, '/api/match/' + mid + '/finish', { method: 'POST', body: { winner: 'A' } });
        const usersAfterRetry = readUsers(s);
        found = {
          round: round,
          finishStatuses: finRes.map(function (r) { return r.status; }),
          badFinish: bad.map(function (r) { return r.status + ' ' + r.text.slice(0, 160); }),
          retryStatus: retry.status,
          retryText: retry.text.slice(0, 80),
          winsAfterFailure: usersNow[cidA] ? usersNow[cidA].wins : null,
          winsAfterRetry: usersAfterRetry[cidA] ? usersAfterRetry[cidA].wins : null,
          lossesAfterRetry: usersAfterRetry[cidB] ? usersAfterRetry[cidB].losses : null
        };
      } else {
        assert.strictEqual(usersNow[cidA].wins, 1, 'round ' + round + ' winner wins exactly once');
        assert.strictEqual(usersNow[cidB].losses, 1, 'round ' + round + ' loser losses exactly once');
      }
    }
    assert.strictEqual(found, null, 'expected all concurrent finishes 200 and score recorded once; observed ' + JSON.stringify(found));
  });
});

test('API：并发 /finish 不同胜方仅一方成功，另一方 400 已结算过，记分一致', async function () {
  await usingServer({}, async function (s) {
    const a = await joinApi(s.base, 'cw-a', '甲');
    const mid = a.data.id;
    await joinApi(s.base, 'cw-b', '乙');
    await playAllMovesApi(s.base, mid);
    const rs = await Promise.all([
      api(s.base, '/api/match/' + mid + '/finish', { method: 'POST', body: { winner: 'A' } }),
      api(s.base, '/api/match/' + mid + '/finish', { method: 'POST', body: { winner: 'B' } })
    ]);
    const ok = rs.filter(function (r) { return r.status === 200; });
    const bad = rs.filter(function (r) { return r.status === 400; });
    assert.strictEqual(ok.length, 1, 'exactly one finish should succeed');
    assert.strictEqual(bad.length, 1, 'the other should be rejected');
    assert.ok(bad[0].text.indexOf('已结算过') !== -1, bad[0].text);
    const winnerSide = ok[0].data.winner;
    assert.ok(winnerSide === 'A' || winnerSide === 'B');
    const users = readUsers(s);
    const winner = winnerSide === 'A' ? 'cw-a' : 'cw-b';
    const loser = winnerSide === 'A' ? 'cw-b' : 'cw-a';
    assert.strictEqual(users[winner].wins, 1);
    assert.strictEqual(users[winner].losses, 0);
    assert.strictEqual(users[loser].wins, 0);
    assert.strictEqual(users[loser].losses, 1);
  });
});

test('API：move 校验角色名必须属于角色池，未知/超长角色名被拒且不写入对局', async function () {
  await usingServer({}, async function (s) {
    const a = await joinApi(s.base, 'badname-a', '甲');
    const mid = a.data.id;
    await joinApi(s.base, 'badname-b', '乙');
    let r = await moveApi(s.base, mid, 'A', '不存在的角色XYZ');
    assert.strictEqual(r.status, 400, 'expected unknown roster name rejected, got ' + r.status + ' ' + r.text);
    assert.strictEqual((await getMatch(s.base, mid)).data.moves.length, 0, 'unknown name must not be stored');
    r = await moveApi(s.base, mid, 'A', 'a'.repeat(5000));
    assert.strictEqual(r.status, 400, 'expected oversized name rejected');
    assert.strictEqual((await getMatch(s.base, mid)).data.moves.length, 0, 'no invalid move stored');
  });
});

test('API：非法 payload / 非对象 JSON / 无效路径 / OPTIONS 等边界行为', async function () {
  await usingServer({}, async function (s) {
    // 非法 JSON → 400
    let r = await api(s.base, '/api/match/join', { method: 'POST', rawBody: '{bad', contentType: 'application/json' });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('error:') === 0, r.text);

    // 空 body / 非对象 JSON 被当作 {} 处理，可创建/匹配匿名房间
    r = await api(s.base, '/api/match/join', { method: 'POST', rawBody: '', contentType: 'application/json' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.side, 'A');
    assert.strictEqual(r.data.profileA.name, '玩家');
    const anonRoom = r.data.id;
    r = await api(s.base, '/api/match/join', { method: 'POST', rawBody: '[]', contentType: 'application/json' });
    assert.strictEqual(r.status, 200, 'non-object JSON treated as {}: ' + r.text);
    assert.strictEqual(r.data.side, 'B');
    assert.strictEqual(r.data.id, anonRoom, 'second anonymous join pairs with first');

    // 非字符串 clientId → 400（错误信息是 Python 异常文本）
    r = await joinApi(s.base, 123, '甲');
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('error:') === 0, r.text);

    // clientId 去空格；name 截断到 20 字符
    r = await joinApi(s.base, '  trim-me  ', '很长名字'.repeat(10));
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.side, 'A');
    assert.strictEqual(r.data.profileA.name.length, 20, 'name truncated to 20');
    const room = r.data.id;

    // 让 B 加入并完成选边，房间进入 playing，再测 move 的 payload 边界
    r = await joinApi(s.base, 'payload-b', '乙');
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.id, room);
    assert.strictEqual(r.data.side, 'B');
    r = await prefApi(s.base, room, 'A', 'first');
    assert.strictEqual(r.status, 200, r.text);
    r = await prefApi(s.base, room, 'B', 'first');
    assert.strictEqual(r.status, 200, r.text);

    r = await moveApi(s.base, room, 'A', '');
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('角色名为空') !== -1);
    r = await moveApi(s.base, room, 'A', '   ');
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('角色名为空') !== -1);
    r = await moveApi(s.base, room, 'A', 123);
    assert.strictEqual(r.status, 400);
    r = await api(s.base, '/api/match/' + room + '/move', { method: 'POST', body: { name: ROSTER_NAMES[0] } });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('side 必须是') !== -1, r.text);
    r = await api(s.base, '/api/match/' + room + '/move', { method: 'POST', rawBody: '[]', contentType: 'application/json' });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('payload must be object') !== -1, r.text);
    r = await api(s.base, '/api/match/' + room + '/move', { method: 'POST', rawBody: '{bad', contentType: 'application/json' });
    assert.strictEqual(r.status, 400);
    r = await api(s.base, '/api/match/' + 'nope' + '/move', { method: 'POST', body: { side: 'A', name: ROSTER_NAMES[0] } });
    assert.strictEqual(r.status, 400);
    assert.ok(r.text.indexOf('对局不存在') !== -1);

    // 无效路径 / 方法（带请求体的未匹配 POST 会触发 keep-alive 错位，见下一个用例）
    assert.strictEqual((await api(s.base, '/api/match/join')).status, 404, 'GET join -> 404');
    assert.strictEqual((await api(s.base, '/api/match/' + room + '/move')).status, 404, 'GET move -> 404');
    assert.strictEqual((await api(s.base, '/api/match/' + room + '/unknown')).status, 404, 'GET unknown sub-path -> 404');
    assert.strictEqual((await api(s.base, '/api/match//move', { method: 'POST', body: { side: 'A', name: ROSTER_NAMES[0] } })).status, 400);
    assert.strictEqual((await api(s.base, '/api/nope')).status, 404, 'GET unknown path -> 404');
    assert.strictEqual((await api(s.base, '/api/match/')).status, 404);

    // OPTIONS CORS 预检
    r = await api(s.base, '/api/match/join', { method: 'OPTIONS' });
    assert.strictEqual(r.status, 204);
    assert.strictEqual(r.headers.get('access-control-allow-origin'), '*');
    assert.ok((r.headers.get('access-control-allow-methods') || '').indexOf('POST') !== -1);

    // fetch 无 body 的 join 也按 {} 处理：会加入新建的等待房成为 B 方
    const waitA = await joinApi(s.base, 'wait-a', '等待甲');
    assert.strictEqual(waitA.status, 200, waitA.text);
    r = await api(s.base, '/api/match/join', { method: 'POST' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.id, waitA.data.id, 'anonymous join fills existing waiting room');
    assert.strictEqual(r.data.side, 'B');
  });
});

test('API：带请求体的未匹配 POST 404 会排空 body，同一 keep-alive 连接上的下一请求正常（回归：此前会导致 501 Unsupported method）', async function () {
  await usingServer({}, async function (s) {
    const body1 = '{}';
    const joinBody = JSON.stringify({ clientId: 'desync-c', name: '甲' });
    const req1 = 'POST /api/nope HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nContent-Length: ' + Buffer.byteLength(body1) + '\r\n\r\n' + body1;
    const req2 = 'POST /api/match/join HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nContent-Length: ' + Buffer.byteLength(joinBody) + '\r\nConnection: close\r\n\r\n' + joinBody;
    const raw = await rawHttpExchange(s.port, req1 + req2);
    const statuses = (raw.match(/HTTP\/1\.1 \d+/g) || []).map(function (x) { return Number(x.split(' ')[1]); });
    assert.deepStrictEqual(statuses, [404, 200], 'raw statuses; sample: ' + JSON.stringify(raw.slice(0, 260)));
    assert.ok(!/Unsupported method/.test(raw), 'must not get 501 Unsupported method');
    const idx200 = raw.indexOf('HTTP/1.1 200 OK');
    assert.ok(idx200 !== -1, 'second response should be 200');
    const bodyPart = raw.slice(idx200).split('\r\n\r\n')[1] || '';
    const joined = JSON.parse(bodyPart);
    assert.strictEqual(joined.side, 'A', 'normal join should create a waiting room as A');
    assert.strictEqual(joined.profileA.name, '甲');
    assert.ok(/^[0-9a-f]{12}$/.test(joined.id), 'room id returned intact');
    const g = await getMatch(s.base, joined.id, 'desync-c');
    assert.strictEqual(g.status, 200);
    assert.strictEqual(g.data.side, 'A');
  });
});

test('API：并发 join（≤8 连接）配对一致、同 clientId 共享房间、users.json 记录完整', async function () {
  await usingServer({}, async function (s) {
    // 1) 8 个不同 clientId 同时加入 → 4 对，逐房间 A/B 各一
    const rs8 = await Promise.all(Array.from({ length: 8 }, function (_, i) { return joinApi(s.base, 'conc-' + i, '玩家' + i); }));
    rs8.forEach(function (r) { assert.strictEqual(r.status, 200, r.text); });
    const byRoom = {};
    rs8.forEach(function (r) { (byRoom[r.data.id] = byRoom[r.data.id] || []).push(r.data); });
    const roomIds = Object.keys(byRoom);
    assert.strictEqual(roomIds.length, 4, '8 concurrent joins should form 4 rooms, got ' + roomIds.length);
    roomIds.forEach(function (id) {
      const list = byRoom[id];
      assert.strictEqual(list.length, 2, 'room ' + id + ' should have exactly 2 joins');
      assert.deepStrictEqual(list.map(function (d) { return d.side; }).sort(), ['A', 'B'], 'room ' + id + ' should have one A and one B');
      const bResp = list.find(function (d) { return d.side === 'B'; });
      assert.strictEqual(bResp.players.A, true); assert.strictEqual(bResp.players.B, true);
    });

    // 2) 5 个相同 clientId 并发加入 → 全部同一房间同一 side A
    const dup = await Promise.all([0, 1, 2, 3, 4].map(function () { return joinApi(s.base, 'conc-dup', '重复'); }));
    dup.forEach(function (r) { assert.strictEqual(r.status, 200, r.text); assert.strictEqual(r.data.side, 'A'); });
    const dupIds = Array.from(new Set(dup.map(function (r) { return r.data.id; })));
    assert.strictEqual(dupIds.length, 1, 'same clientId concurrent joins should share one room');
    const cr = await api(s.base, '/api/match/cancel', { method: 'POST', body: { id: dupIds[0], clientId: 'conc-dup' } });
    assert.strictEqual(cr.data.cancelled, true);

    // 3) 已有 anchor 等待时，5 个并发加入 → 1 个配 anchor，余下 4 个组成 2 对
    const anchor = await joinApi(s.base, 'conc-anchor', '锚点');
    const ar = anchor.data.id;
    const five = await Promise.all([0, 1, 2, 3, 4].map(function (i) { return joinApi(s.base, 'conc-q' + i, 'q' + i); }));
    five.forEach(function (r) { assert.strictEqual(r.status, 200, r.text); });
    const joinedAnchor = five.filter(function (r) { return r.data.id === ar; });
    assert.strictEqual(joinedAnchor.length, 1, 'exactly one joins anchor');
    assert.strictEqual(joinedAnchor[0].data.side, 'B');
    const otherRooms = {};
    five.filter(function (r) { return r.data.id !== ar; }).forEach(function (r) {
      (otherRooms[r.data.id] = otherRooms[r.data.id] || []).push(r.data.side);
    });
    const sizes = Object.keys(otherRooms).map(function (k) { return otherRooms[k].length; }).sort();
    assert.deepStrictEqual(sizes, [2, 2], 'remaining 4 -> two pairs, got ' + JSON.stringify(sizes));
    Object.keys(otherRooms).forEach(function (k) { assert.deepStrictEqual(otherRooms[k].slice().sort(), ['A', 'B']); });

    // users.json 记录完整：8 + 1(dup) + 1(anchor) + 5 = 15
    const users = readUsers(s);
    assert.strictEqual(Object.keys(users).length, 15, 'users.json should contain all 15 clientIds');
    assert.strictEqual(users['conc-dup'].name, '重复');
    assert.strictEqual(users['conc-anchor'].name, '锚点');
    for (let i = 0; i < 8; i++) assert.ok(users['conc-' + i], 'missing conc-' + i);
    for (let i = 0; i < 5; i++) assert.ok(users['conc-q' + i], 'missing conc-q' + i);
  });
});

test('API：突发 16 个并发 join 全部成功（listen backlog 回归）', async function () {
  await usingServer({}, async function (s) {
    const rs = await Promise.allSettled(Array.from({ length: 16 }, function (_, i) {
      return joinApi(s.base, 'burst-' + i, '玩家' + i);
    }));
    const ok = rs.filter(function (x) { return x.status === 'fulfilled' && x.value.status === 200; });
    const failures = [];
    rs.forEach(function (x, i) {
      if (x.status === 'rejected') {
        const cause = x.reason && x.reason.cause ? (x.reason.cause.code || x.reason.cause.message) : '';
        failures.push('burst-' + i + ': ' + x.reason.message + (cause ? (' (' + cause + ')') : ''));
      } else if (x.value.status !== 200) {
        failures.push('burst-' + i + ': HTTP ' + x.value.status + ' ' + x.value.text.slice(0, 80));
      }
    });
    assert.strictEqual(failures.length, 0, ok.length + '/16 concurrent joins succeeded; failed: ' + failures.join('; '));
  });
});

// ===================== jsdom 客户端端到端测试 =====================

test('UI：两客户端匹配（A等待→B加入）；先手/后手/当前回合；乐观落子；轮询同步；第三方 C 另开等待房', async function () {
  await usingServer({}, async function (s) {
    const A = createClient(s.base, { clientId: 'ui-a', name: '甲' });
    const B = createClient(s.base, { clientId: 'ui-b', name: '乙' });
    const C = createClient(s.base, { clientId: 'ui-c', name: '丙' });
    try {
      // A 点开始 → 等待房间
      A.startOnline();
      await waitWaitingA(A, 'A waiting');
      const mid = A.App.onlineMatch.id;
      assert.strictEqual(A.App.onlineSide, 'A');
      assert.strictEqual(A.document.getElementById('setup-panel').hidden, false);
      assert.strictEqual(A.document.getElementById('draft-panel').hidden, true);
      assert.strictEqual(A.document.getElementById('btn-cancel-match').hidden, false, 'cancel visible while waiting');
      assert.strictEqual(A.document.getElementById('btn-start').disabled, true, 'start disabled while matching');
      assert.strictEqual(A.document.getElementById('btn-start').textContent, '匹配中…');
      assert.ok(A.statusText().indexOf('寻找对手') !== -1, A.statusText());
      const sess = JSON.parse(A.window.localStorage.getItem('bp_online_match'));
      assert.deepStrictEqual({ id: sess.id, side: sess.side, clientId: sess.clientId }, { id: mid, side: 'A', clientId: 'ui-a' });
      // 初始等待不应发任何 move/finish 请求
      assert.strictEqual(A.requestCount('POST', '/api/match/' + mid + '/move'), 0);

      // B 点开始 → 立即进入对局 B 方
      B.startOnline();
      await waitMatched(B, 'B', 'B matched');
      assert.strictEqual(B.App.onlineMatch.id, mid);
      assert.strictEqual(B.document.getElementById('setup-panel').hidden, true);
      assert.strictEqual(B.document.getElementById('draft-panel').hidden, false);
      await waitOpponentContains(B, '甲', 'B sees opponent 甲');
      assert.ok(/匹配|选边|对局/.test(B.statusText()), B.statusText());
      assert.strictEqual(B.App.draft.getNextAction().side, 'A', 'first turn is A');
      assert.strictEqual(B.App._isHumanTurn(), false, 'B must wait for A first');
      assert.strictEqual(B.document.getElementById('pool-hint').textContent.indexOf('等待对方') !== -1, true);
      assert.strictEqual(B.poolButtonsEnabled().length, 0, 'B pool disabled while waiting');
      assert.strictEqual(B.document.getElementById('btn-close-match').hidden, false);

      // A 靠真实 1.2s 轮询感知 B 加入并进入对局
      await waitMatched(A, 'A', 'A entered game via real polling');
      await waitOpponentContains(A, '乙', 'A sees opponent 乙');
      assert.strictEqual(A.App._isHumanTurn(), true, 'A acts first');
      const act0 = A.App.draft.getNextAction();
      assert.deepStrictEqual({ side: act0.side, action: act0.action }, { side: 'A', action: 'ban' });
      assert.ok(A.document.getElementById('pool-hint').textContent.indexOf('轮到你（A 方）') !== -1);

      // A 落第 0 手：点击后无需等待网络，本地立即生效（乐观）
      const name0 = A.clickEnabledPool();
      assert.strictEqual(A.App.draft.history.length, 1, 'optimistic local apply must be synchronous');
      assert.strictEqual(A.App.onlineApplied, 1);
      await waitFor(function () { return A.App.draft.history.length === 1 && A.App.onlineMatch.moves.length === 1 && A.App.onlineMatch.moves[0].name === name0; }, 'A move 0 synced with server');
      // B 通过真实轮询看到 A 的落子
      await waitFor(function () { return B.App.onlineMatch.moves.length === 1 && B.App.draft.history.length === 1 && B.App.draft.history[0].name === name0; }, 'B sees A move 0 via polling', 6000);
      assert.strictEqual(B.App._isHumanTurn(), true, 'now B turn');
      assert.strictEqual(A.App._isHumanTurn(), false, 'A waits after moving');
      const g0 = await getMatch(s.base, mid);
      assert.deepStrictEqual(g0.data.moves[0], { step: 0, side: 'A', action: 'ban', name: name0 });

      // B 落第 1 手 → A 同步（手动触发一次轮询加速）
      const name1 = B.clickEnabledPool();
      await waitFor(function () { return B.App.onlineMatch.moves.length === 2; }, 'B move 1 on server');
      A.App._pollOnlineMatch();
      await waitFor(function () { return A.App.draft.history.length === 2 && A.App.draft.history[1].name === name1; }, 'A syncs B move 1');

      // 继续到第 4 手（PICK 阶段起始）：确认前端/服务端动作一致
      const expected4 = CLIENT_ACTIONS[4];
      assert.deepStrictEqual({ side: expected4.side, action: expected4.action }, { side: 'A', action: 'pick' });
      for (let step = 2; step <= 3; step++) {
        const active = CLIENT_ACTIONS[step].side === 'A' ? A : B;
        const other = active === A ? B : A;
        const name = active.clickEnabledPool();
        await waitFor(function () { return active.App.onlineMatch.moves.length === step + 1; }, 'step ' + step + ' posted');
        other.App._pollOnlineMatch();
        await waitFor(function () { return other.App.draft.history.length === step + 1 && other.App.draft.history[step].name === name; }, 'step ' + step + ' synced to other');
      }
      assert.strictEqual(A.App._isHumanTurn(), true);
      const a4 = A.App.draft.getNextAction();
      assert.deepStrictEqual({ side: a4.side, action: a4.action, index: a4.actionIndex }, { side: 'A', action: 'pick', index: 4 });
      assert.ok(A.document.getElementById('pool-hint').textContent.indexOf('选择（PICK）') !== -1, A.document.getElementById('pool-hint').textContent);
      const name4 = A.clickEnabledPool();
      await waitFor(function () { return A.App.onlineMatch.moves.length === 5; }, 'A pick step 4 posted');
      const g4 = await getMatch(s.base, mid);
      assert.deepStrictEqual({ step: g4.data.moves[4].step, side: g4.data.moves[4].side, action: g4.data.moves[4].action, name: g4.data.moves[4].name },
        { step: 4, side: 'A', action: 'pick', name: name4 });

      // 第三方 C 加入：另开等待房，不影响进行中的房间
      C.startOnline();
      await waitWaitingA(C, 'C waiting as new A');
      assert.notStrictEqual(C.App.onlineMatch.id, mid, 'C gets a new room');
      assert.strictEqual(C.App.onlineMatch.players.B, false);
      assert.strictEqual(A.App.onlineMatch.id, mid);
      assert.strictEqual(B.App.onlineMatch.id, mid);
      const gAfter = await getMatch(s.base, mid);
      assert.strictEqual(gAfter.data.moves.length, 5, 'original room untouched by C');
      assert.strictEqual(C.App.mode, 'human');

      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
      assert.strictEqual(C.errors.length, 0, C.errors.join('\n'));
      assert.strictEqual(A.blockedCount >= 0 && B.blockedCount >= 0, true);
      assert.ok(A.log.every(function (e) { return e.local || e.status === 'BLOCKED'; }), 'only local or explicitly blocked requests');
    } finally { closeAll(A, B, C); }
  });
});

test('UI：完整 26 步走真实点击+轮询同步（含第二轮 B 先禁、A 连禁），双方 /finish 幂等，结果页与胜场只记一次', async function () {
  await usingServer({}, async function (s) {
    let A = null, B = null;
    try {
      const pair = await startMatchedPair(s, 'ui26-a', '甲', 'ui26-b', '乙');
      A = pair[0]; B = pair[1];
      const mid = A.App.onlineMatch.id;

      // 先停掉自动定时器，统一由测试手动触发轮询，避免 26 步间定时器抖动；手动轮询走的是同一 _pollOnlineMatch 路径
      A.App._stopOnlinePolling();
      B.App._stopOnlinePolling();

      // 先把双方都同步到当前服务端状态（0 步）
      async function syncBoth() {
        A.App._pollOnlineMatch();
        B.App._pollOnlineMatch();
        await sleep(60);
      }

      for (let step = 0; step < TOTAL_STEPS; step++) {
        const act = CLIENT_ACTIONS[step];
        const active = act.side === 'A' ? A : B;
        const other = active === A ? B : A;
        await waitFor(function () {
          return active.App.draft && active.App.draft.history.length === step && other.App.draft && other.App.draft.history.length === step;
        }, 'both synced at step ' + step, 4000);
        const next = active.App.draft.getNextAction();
        assert.deepStrictEqual({ side: next.side, action: next.action, idx: next.actionIndex },
          { side: act.side, action: act.action, idx: step }, 'client rule at step ' + step);
        assert.strictEqual(active.App._isHumanTurn(), true, 'active side human turn at step ' + step);
        assert.strictEqual(other.App._isHumanTurn(), false, 'other side waits at step ' + step);
        assert.ok(active.poolButtonsEnabled().length > 0, 'active pool enabled');
        assert.strictEqual(other.poolButtonsEnabled().length, 0, 'other pool disabled');
        if (step === 14) {
          // 第二轮 B 先禁
          assert.deepStrictEqual({ side: act.side, action: act.action }, { side: 'B', action: 'ban' });
          assert.ok(active.document.getElementById('pool-hint').textContent.indexOf('轮到你（B 方）') !== -1);
        }
        if (step === 16) assert.deepStrictEqual({ side: act.side, action: act.action }, { side: 'A', action: 'ban' }, 'A consecutive second-round ban');

        const name = active.clickEnabledPool();
        assert.strictEqual(active.App.draft.history.length, step + 1, 'optimistic at step ' + step);
        if (step < TOTAL_STEPS - 1) {
          await waitFor(function () { return active.App.onlineMatch && active.App.onlineMatch.moves && active.App.onlineMatch.moves.length === step + 1; }, 'active local ack step ' + step);
        } else {
          // 最后一步落子成功后进入结算，线上房间状态会被清理（onlineMatch=null）
          await waitFor(function () { return active.App.pendingRecord && active.document.getElementById('result-panel').hidden === false; }, 'active result shown after final move', 8000);
        }
        const g = await getMatch(s.base, mid);
        assert.strictEqual(g.data.moves.length, step + 1, 'server moves count step ' + step);
        const sm = g.data.moves[step];
        assert.deepStrictEqual({ step: sm.step, side: sm.side, action: sm.action, name: sm.name },
          { step: step, side: act.side, action: act.action, name: name }, 'server move at step ' + step);
        if (step < TOTAL_STEPS - 1) {
          other.App._pollOnlineMatch();
          await waitFor(function () {
            return other.App.draft.history.length === step + 1 && other.App.draft.history[step].name === name;
          }, 'other sync at step ' + step, 4000);
        }
      }

      // 最后一步（B）落子响应后应自动 finishGame（A 轮询后也 finishGame）
      A.App._pollOnlineMatch();
      await waitFor(function () {
        return A.App.pendingRecord && A.document.getElementById('result-panel').hidden === false &&
          B.App.pendingRecord && B.document.getElementById('result-panel').hidden === false;
      }, 'both result panels shown', 12000);
      assert.strictEqual(A.document.getElementById('draft-panel').hidden, true);
      assert.strictEqual(B.document.getElementById('draft-panel').hidden, true);
      assert.strictEqual(A.App.onlineTimer, null, 'A polling stopped after finish');
      assert.strictEqual(B.App.onlineTimer, null, 'B polling stopped after finish');

      // 等双方 /finish 都返回
      await waitFor(function () {
        const fa = countFinishRequests(A), fb = countFinishRequests(B);
        return fa.length >= 1 && fb.length >= 1 && fa.every(function (e) { return e.status !== null; }) && fb.every(function (e) { return e.status !== null; });
      }, 'both clients posted /finish', 5000);
      await sleep(250);
      const allFinish = countFinishRequests(A).concat(countFinishRequests(B));
      assert.ok(allFinish.length >= 2, 'each client reports finish at least once, got ' + allFinish.length);
      allFinish.forEach(function (e) { assert.strictEqual(e.status, 200, 'finish idempotent (same winner) should be 200: ' + e.status + ' ' + e.text); });
      const winnerSide = A.App.result.winnerSide;
      assert.strictEqual(B.App.result.winnerSide, winnerSide, 'both compute same winner');
      const winnerId = winnerSide === 'A' ? 'ui26-a' : 'ui26-b';
      const loserId = winnerSide === 'A' ? 'ui26-b' : 'ui26-a';
      assert.ok(A.document.getElementById('result-sub').textContent.indexOf('你执掌 A 方') !== -1, A.document.getElementById('result-sub').textContent);
      assert.ok(B.document.getElementById('result-sub').textContent.indexOf('你执掌 B 方') !== -1, B.document.getElementById('result-sub').textContent);
      assert.strictEqual(A.App.pendingRecord.playerA, '甲');
      assert.strictEqual(A.App.pendingRecord.playerB, '乙');
      assert.strictEqual(A.App.pendingRecord.mode, 'online');
      const users = readUsers(s);
      assert.strictEqual(users[winnerId].wins, 1, 'winner wins exactly once (finish requests: ' + allFinish.length + ')');
      assert.strictEqual(users[winnerId].losses, 0);
      assert.strictEqual(users[loserId].wins, 0);
      assert.strictEqual(users[loserId].losses, 1, 'loser losses exactly once');

      // 结束后不再继续轮询
      const after = countFinishRequests(A).length + countFinishRequests(B).length;
      const pollsA = A.localEntries('GET', '/api/match/' + mid).length;
      const pollsB = B.localEntries('GET', '/api/match/' + mid).length;
      await sleep(1500);
      assert.strictEqual(A.localEntries('GET', '/api/match/' + mid).length, pollsA, 'A no longer polls after result');
      assert.strictEqual(B.localEntries('GET', '/api/match/' + mid).length, pollsB, 'B no longer polls after result');
      assert.strictEqual(countFinishRequests(A).length + countFinishRequests(B).length, after, 'no extra finish after stop');

      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally { closeAll(A, B); }
  });
});

// 通过 API 快速下满 26 步并驱动两个客户端轮询触发 finishGame
async function completeViaApiAndFinish(server, A, B) {
  const mid = A.App.onlineMatch.id;
  await playAllMovesApi(server.base, mid);
  A.App._pollOnlineMatch();
  B.App._pollOnlineMatch();
  await waitFor(function () {
    return A.App.pendingRecord && A.document.getElementById('result-panel').hidden === false &&
      B.App.pendingRecord && B.document.getElementById('result-panel').hidden === false;
  }, 'result panels shown after API completion', 12000);
  await waitFor(function () {
    const fa = countFinishRequests(A), fb = countFinishRequests(B);
    return fa.length >= 1 && fb.length >= 1 && fa.every(function (e) { return e.status !== null; }) && fb.every(function (e) { return e.status !== null; });
  }, 'finish requests settled', 5000);
  await sleep(150);
  return mid;
}

test('UI BUG：对局结束点「再来一局」后，按钮禁用/取消按钮残留/旧状态残留，且无法开始新的线上匹配', async function () {
  await usingServer({}, async function (s) {
    let A = null, B = null;
    try {
      const pair = await startMatchedPair(s, 'ui-new-a', '甲', 'ui-new-b', '乙');
      A = pair[0]; B = pair[1];
      await completeViaApiAndFinish(s, A, B);

      // 结算后点「再来一局」回到设置页
      A.document.getElementById('btn-new-game').click();
      B.document.getElementById('btn-new-game').click();
      await sleep(100);
      assert.strictEqual(A.document.getElementById('setup-panel').hidden, false);
      assert.strictEqual(B.document.getElementById('setup-panel').hidden, false);

      const snapA = {
        btnEnabled: !A.document.getElementById('btn-start').disabled,
        btnText: A.document.getElementById('btn-start').textContent,
        cancelHidden: A.document.getElementById('btn-cancel-match').hidden,
        onlineMatchCleared: A.App.onlineMatch === null,
        statusStale: A.statusText().indexOf('寻找对手') !== -1,
        modeReset: A.App.mode !== 'online'
      };
      const snapB = {
        btnEnabled: !B.document.getElementById('btn-start').disabled,
        btnText: B.document.getElementById('btn-start').textContent,
        cancelHidden: B.document.getElementById('btn-cancel-match').hidden,
        onlineMatchCleared: B.App.onlineMatch === null,
        statusStale: B.statusText().indexOf('已匹配') !== -1,
        modeReset: B.App.mode !== 'online'
      };
      // 尝试像用户一样点开始（若按钮被禁用，真实点击不会触发；若可用则走 joinOnlineMatch）
      const joinBefore = A.requestCount('POST', '/api/match/join') + B.requestCount('POST', '/api/match/join');
      A.document.getElementById('btn-start').click();
      B.document.getElementById('btn-start').click();
      await sleep(400);
      const joinAfter = A.requestCount('POST', '/api/match/join') + B.requestCount('POST', '/api/match/join');
      const actual = {
        A: snapA, B: snapB,
        newJoinRequests: joinAfter - joinBefore
      };
      const expected = {
        A: { btnEnabled: true, btnText: '开始线上对战', cancelHidden: true, onlineMatchCleared: true, statusStale: false, modeReset: true },
        B: { btnEnabled: true, btnText: '开始线上对战', cancelHidden: true, onlineMatchCleared: true, statusStale: false, modeReset: true },
        newJoinRequests: 2
      };
      assert.deepStrictEqual(actual, expected);
    } finally { closeAll(A, B); }
  });
}, { bug: 'finishGame/showSetup 未清理 onlineMatch/onlineSide/倒计时/按钮与状态、取消按钮；btn-start 停在禁用“匹配中…”；再来一局后点击无法重新匹配' });

test('UI：取消匹配按钮状态与连续取消/重新开始（含慢 join 期间取消按钮不可用）；服务端等待房被移除', async function () {
  await usingServer({}, async function (s) {
    let A = null, B = null;
    try {
      A = createClient(s.base, { clientId: 'ui-can-a', name: '甲' });
      B = createClient(s.base, { clientId: 'ui-can-b', name: '乙' });

      // 第 1 轮：join 响应被延迟 150ms，期间用户无法点取消（按钮隐藏、开始按钮禁用）
      let releaseJoin;
      const joinHeld = new Promise(function (resolve) { releaseJoin = resolve; });
      A.interceptOnce(function (info) { return info.method === 'POST' && info.path.indexOf('/api/match/join') === 0; },
        async function (info, real) { await joinHeld; return real(); });
      A.startOnline();
      await sleep(40);
      assert.strictEqual(A.document.getElementById('btn-cancel-match').hidden, true, 'cancel unavailable while join request in flight');
      assert.strictEqual(A.document.getElementById('btn-start').disabled, true);
      assert.strictEqual(A.App.onlineMatch, null);
      releaseJoin();
      await waitWaitingA(A, 'waiting after slow join');
      let currentId = A.App.onlineMatch.id;
      assert.strictEqual(A.document.getElementById('btn-cancel-match').hidden, false, 'cancel visible after waiting');

      // 取消 → 本地立即恢复 → 服务端等待房被移除
      let cancelBtn = A.document.getElementById('btn-cancel-match');
      cancelBtn.click();
      assert.strictEqual(A.App.onlineMatch, null, 'cancel clears local match immediately');
      assert.strictEqual(A.App.onlineSide, null);
      assert.strictEqual(A.App.onlineTimer, null, 'polling stopped after cancel');
      assert.strictEqual(A.statusText(), '已取消匹配。');
      assert.strictEqual(cancelBtn.hidden, true);
      assert.strictEqual(A.document.getElementById('btn-start').disabled, false);
      assert.strictEqual(A.document.getElementById('btn-start').textContent, '开始线上对战');
      assert.strictEqual(A.window.localStorage.getItem('bp_online_match'), null, 'saved session cleared');
      await waitFor(async function () { return (await getMatch(s.base, currentId)).status === 404; }, 'room removed after cancel');
      let cr = A.localEntries('POST', '/api/match/cancel');
      assert.strictEqual(cr.length, 1);
      assert.strictEqual(cr[0].status, 200);
      assert.deepStrictEqual(JSON.parse(cr[0].text), { cancelled: true });

      // 再连续 3 轮：开始 → 取消；每次都拿到新房间，旧房被移除
      const seen = new Set([currentId]);
      for (let round = 0; round < 3; round++) {
        A.document.getElementById('btn-start').click();
        await waitWaitingA(A, 'rejoin round ' + round);
        const rid = A.App.onlineMatch.id;
        assert.ok(!seen.has(rid), 'each rejoin after cancel should create a new room id');
        seen.add(rid);
        assert.strictEqual(A.document.getElementById('btn-cancel-match').hidden, false);
        assert.strictEqual(A.document.getElementById('btn-start').disabled, true);
        cancelBtn = A.document.getElementById('btn-cancel-match');
        cancelBtn.click();
        assert.strictEqual(A.App.onlineMatch, null);
        assert.strictEqual(cancelBtn.hidden, true);
        assert.strictEqual(A.document.getElementById('btn-start').disabled, false);
        await waitFor(async function () { return (await getMatch(s.base, rid)).status === 404; }, 'round ' + round + ' room removed');
      }

      // 再次开始并真正匹配 B，应正常进入对局
      A.document.getElementById('btn-start').click();
      await waitWaitingA(A, 'final waiting');
      const finalId = A.App.onlineMatch.id;
      assert.ok(!seen.has(finalId));
      B.startOnline();
      await waitMatched(B, 'B', 'B matched');
      await waitMatched(A, 'A', 'A matched');
      assert.strictEqual(A.App.onlineMatch.id, finalId);
      assert.strictEqual(B.App.onlineMatch.id, finalId);
      assert.strictEqual(A.App.onlineSide, 'A');
      assert.strictEqual(B.App.onlineSide, 'B');

      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally { closeAll(A, B); }
  });
});

test('UI：A 取消后 B 加入成为新等待者，C 加入与 B 匹配（B 为先手 A 方）', async function () {
  await usingServer({}, async function (s) {
    let A = null, B = null, C = null;
    try {
      A = createClient(s.base, { clientId: 'ui-gh-a', name: '甲' });
      B = createClient(s.base, { clientId: 'ui-gh-b', name: '乙' });
      C = createClient(s.base, { clientId: 'ui-gh-c', name: '丙' });

      A.startOnline();
      await waitWaitingA(A, 'A waiting');
      const r1 = A.App.onlineMatch.id;
      A.document.getElementById('btn-cancel-match').click();
      await waitFor(async function () { return (await getMatch(s.base, r1)).status === 404; }, 'A room removed');

      B.startOnline();
      await waitWaitingA(B, 'B waiting as new A');
      const r2 = B.App.onlineMatch.id;
      assert.notStrictEqual(r2, r1, 'B must not match cancelled ghost room');
      assert.strictEqual(B.App.onlineSide, 'A');
      assert.strictEqual(B.App.mode, 'human');

      C.startOnline();
      await waitMatched(C, 'B', 'C matched as B');
      await waitMatched(B, 'A', 'B entered as A');
      assert.strictEqual(C.App.onlineMatch.id, r2);
      assert.strictEqual(B.App.onlineMatch.id, r2);
      assert.strictEqual(B.App.onlineSide, 'A');
      assert.strictEqual(C.App.onlineSide, 'B');
      await waitOpponentContains(B, '丙', 'B sees C');
      await waitOpponentContains(C, '乙', 'C sees B');
      assert.strictEqual(B.App._isHumanTurn(), true, 'B is 先手 A');
      assert.strictEqual(C.App._isHumanTurn(), false, 'C waits as 后手 B');

      // B 落子，C 同步
      const name = B.clickEnabledPool();
      await waitFor(function () { return B.App.onlineMatch.moves.length === 1; }, 'B move posted');
      C.App._pollOnlineMatch();
      await waitFor(function () { return C.App.draft.history.length === 1 && C.App.draft.history[0].name === name; }, 'C syncs B move');
      assert.strictEqual(C.App._isHumanTurn(), true);
      assert.strictEqual(A.App.onlineMatch, null, 'A remains out of game');
      assert.strictEqual(A.document.getElementById('setup-panel').hidden, false);

      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
      assert.strictEqual(C.errors.length, 0, C.errors.join('\n'));
    } finally { closeAll(A, B, C); }
  });
});

test('UI：A 取消后重新进入，可与正在等待的 B 匹配（A 成为后手 B 方，B 为先手 A 方）', async function () {
  await usingServer({}, async function (s) {
    let A = null, B = null;
    try {
      A = createClient(s.base, { clientId: 'ui-re-a', name: '甲' });
      B = createClient(s.base, { clientId: 'ui-re-b', name: '乙' });

      A.startOnline();
      await waitWaitingA(A, 'A waiting');
      const oldId = A.App.onlineMatch.id;
      A.document.getElementById('btn-cancel-match').click();
      await waitFor(async function () { return (await getMatch(s.base, oldId)).status === 404; }, 'A old room removed');

      B.startOnline();
      await waitWaitingA(B, 'B waiting as A');
      const bRoom = B.App.onlineMatch.id;
      assert.notStrictEqual(bRoom, oldId);
      assert.strictEqual(B.App.onlineSide, 'A');

      // A 重新点开始 → 匹配到 B 的等待房，A 成为 B 方
      A.document.getElementById('btn-start').click();
      await waitMatched(A, 'B', 'A re-entered as B');
      await waitMatched(B, 'A', 'B entered as A');
      assert.strictEqual(A.App.onlineMatch.id, bRoom);
      assert.strictEqual(B.App.onlineMatch.id, bRoom);
      assert.strictEqual(A.App.onlineSide, 'B');
      assert.strictEqual(B.App.onlineSide, 'A');
      await waitOpponentContains(A, '乙', 'A sees B');
      await waitOpponentContains(B, '甲', 'B sees A');
      assert.strictEqual(B.App._isHumanTurn(), true, 'B (first arrival) is 先手 A');
      assert.strictEqual(A.App._isHumanTurn(), false, 'A is 后手 B');
      assert.strictEqual(B.poolButtonsEnabled().length > 0, true);
      assert.strictEqual(A.poolButtonsEnabled().length, 0);

      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally { closeAll(A, B); }
  });
});

test('UI：断线自动重连已移除——取消后刷新/对局中刷新均不自动重连、不发任何匹配请求；手动再点才重新加入', async function () {
  await usingServer({}, async function (s) {
    let A1 = null, A2 = null, A3 = null, B = null;
    try {
      A1 = createClient(s.base, { clientId: 'ui-ref-a', name: '甲' });
      A1.startOnline();
      await waitWaitingA(A1, 'A1 waiting');
      const r1 = A1.App.onlineMatch.id;
      const savedSession = A1.window.localStorage.getItem('bp_online_match');
      const savedProfile = A1.window.localStorage.getItem('bp_profile');
      assert.ok(savedSession && JSON.parse(savedSession).id === r1);
      // 等待期间页面被刷新：localStorage 仍有 bp_online_match，旧页面停止轮询
      A1.close(); A1 = null;
      await sleep(50);

      // 刷新后的新页面：保留 clientId/profile/会话，但不应自动重连
      A2 = createClient(s.base, {
        clientId: 'ui-ref-a',
        storage: { bp_profile: savedProfile, bp_online_match: savedSession }
      });
      await sleep(1400); // 超过轮询间隔，确认不会自动发请求
      assert.strictEqual(A2.App.onlineMatch, null, 'refresh must not restore match');
      assert.strictEqual(A2.App.onlineSide, null);
      assert.strictEqual(A2.App.onlineTimer, null, 'no polling timer on init');
      assert.strictEqual(A2.document.getElementById('setup-panel').hidden, false);
      assert.strictEqual(A2.document.getElementById('draft-panel').hidden, true);
      assert.strictEqual(A2.statusText().indexOf('重连') === -1, true, 'must not show 重连 status');
      assert.strictEqual(A2.requestCount('GET', '/api/match/'), 0, 'init must not poll any match');
      assert.strictEqual(A2.requestCount('POST', '/api/match/'), 0, 'init must not join/cancel');
      // 旧房间在 TTL 内仍存在（说明确实没有前端自动重连去触发）
      assert.strictEqual((await getMatch(s.base, r1, 'ui-ref-a')).status, 200);
      assert.strictEqual(typeof A2.App._tryReconnectOnline, 'function', 'legacy function remains but unused');

      // 手动点击开始：服务端 join 仍会按 clientId 回到未结束的原房间（后端重连能力仍在）
      A2.startOnline();
      await waitWaitingA(A2, 'manual rejoin waiting');
      assert.strictEqual(A2.App.onlineMatch.id, r1, 'manual rejoin reuses active waiting room on server');

      // 取消 → 刷新：会话被清且无自动重连，重新开始得到新房间
      A2.document.getElementById('btn-cancel-match').click();
      await waitFor(async function () { return (await getMatch(s.base, r1)).status === 404; }, 'room removed after cancel');
      assert.strictEqual(A2.window.localStorage.getItem('bp_online_match'), null);
      const prof2 = A2.window.localStorage.getItem('bp_profile');
      A2.close(); A2 = null;

      A3 = createClient(s.base, { clientId: 'ui-ref-a', storage: { bp_profile: prof2 } });
      await sleep(1400);
      assert.strictEqual(A3.App.onlineMatch, null);
      assert.strictEqual(A3.App.onlineTimer, null);
      assert.strictEqual(A3.requestCount('GET', '/api/match/'), 0);
      A3.startOnline();
      await waitWaitingA(A3, 'fresh waiting after cancel+refresh');
      assert.notStrictEqual(A3.App.onlineMatch.id, r1);
      assert.strictEqual(A3.App.onlineSide, 'A');

      // 对局进行中刷新（B 视角）：同样不自动重连
      B = createClient(s.base, { clientId: 'ui-ref-b', name: '乙' });
      B.startOnline();
      await waitMatched(B, 'B', 'B matched');
      await waitMatched(A3, 'A', 'A3 matched');
      const mid = A3.App.onlineMatch.id;
      const bSession = B.window.localStorage.getItem('bp_online_match');
      const bProfile = B.window.localStorage.getItem('bp_profile');
      assert.ok(bSession && JSON.parse(bSession).id === mid);
      B.close(); B = null;
      await sleep(50);
      // B 刷新重进
      B = createClient(s.base, { clientId: 'ui-ref-b', storage: { bp_profile: bProfile, bp_online_match: bSession } });
      await sleep(1400);
      assert.strictEqual(B.App.onlineMatch, null, 'mid-game refresh must not auto reconnect');
      assert.strictEqual(B.App.onlineTimer, null);
      assert.strictEqual(B.App.mode !== 'online', true);
      assert.strictEqual(B.document.getElementById('setup-panel').hidden, false);
      assert.strictEqual(B.document.getElementById('draft-panel').hidden, true);
      assert.strictEqual(B.requestCount('GET', '/api/match/'), 0, 'no auto polling after mid-game refresh');
      // 手动点开始 → 服务端按 clientId 回到原对局（B 方）
      B.startOnline();
      await waitMatched(B, 'B', 'B manual rejoin resumes as B');
      assert.strictEqual(B.App.onlineMatch.id, mid);

      assert.strictEqual(A3.errors.length, 0, A3.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
      assert.strictEqual(A2 ? A2.errors.length : 0, 0);
    } finally { closeAll(A1, A2, A3, B); }
  });
});

test('UI：对局中撤回、重开（确认/取消）与双方轮询同步（含 gap 容忍一轮）', async function () {
  await usingServer({}, async function (s) {
    let A = null, B = null;
    try {
      const pair = await startMatchedPair(s, 'ui-ur-a', '甲', 'ui-ur-b', '乙');
      A = pair[0]; B = pair[1];
      const mid = A.App.onlineMatch.id;

      // 停掉定时器，手动轮询便于精确验证（真实轮询在其它用例覆盖）
      A.App._stopOnlinePolling();
      B.App._stopOnlinePolling();

      async function pollBoth() {
        A.App._pollOnlineMatch();
        B.App._pollOnlineMatch();
        await sleep(80);
      }
      async function moveUI(active, other, expectLen) {
        const name = active.clickEnabledPool();
        assert.strictEqual(active.App.draft.history.length, expectLen, 'optimistic len');
        await waitFor(function () { return active.App.onlineMatch.moves.length === expectLen; }, 'post move len ' + expectLen);
        other.App._pollOnlineMatch();
        await waitFor(function () { return other.App.draft.history.length === expectLen && other.App.draft.history[expectLen - 1].name === name; }, 'other sync len ' + expectLen);
        return name;
      }

      // A0, B1
      const n0 = await moveUI(A, B, 1);
      const n1 = await moveUI(B, A, 2);
      assert.strictEqual(A.document.getElementById('btn-undo-draft').disabled, false, 'A has own move -> undo enabled');
      assert.strictEqual(B.document.getElementById('btn-undo-draft').disabled, false, 'B has own move -> undo enabled');

      // B 撤回：服务端变 1 手；A 轮询首次遇到少子（gap 容忍一轮暂不重建），第二轮重建为 1 手
      B.document.getElementById('btn-undo-draft').click();
      await waitFor(function () { return B.App.onlineMatch.moves.length === 1; }, 'B undo applied');
      assert.strictEqual(B.App.draft.history.length, 1);
      assert.strictEqual(B.App.draft.history[0].name, n0);
      assert.strictEqual(B.document.getElementById('btn-undo-draft').disabled, true, 'B has no own move left -> undo disabled');
      A.App._pollOnlineMatch();
      await sleep(80);
      // 第一轮容忍：A 本地仍乐观保留 2 手（gap 容忍设计）
      assert.strictEqual(A.App.draft.history.length, 2, 'first shorter poll tolerated (gapPending)');
      A.App._pollOnlineMatch();
      await waitFor(function () { return A.App.draft.history.length === 1 && A.App.draft.history[0].name === n0; }, 'A rebuilds to 1 after second poll');
      assert.strictEqual(A.App.draft.getNextAction().side, 'B', 'next is B (step 1)');
      assert.strictEqual(A.App._isHumanTurn(), false);
      assert.strictEqual(B.App._isHumanTurn(), true, 'B now acts');

      // A 在自己有子时也可撤回（即使当前轮到 B）；会撤回到 A 最后一手之前，B 的手也被抹掉
      assert.strictEqual(A.document.getElementById('btn-undo-draft').disabled, false);
      A.document.getElementById('btn-undo-draft').click();
      await waitFor(function () { return A.App.onlineMatch.moves.length === 0; }, 'A undo to 0');
      assert.strictEqual(A.App.draft.history.length, 0);
      assert.strictEqual(A.document.getElementById('btn-undo-draft').disabled, true);
      B.App._pollOnlineMatch();
      await sleep(80);
      B.App._pollOnlineMatch(); // 第一轮可能被 gap 容忍
      await waitFor(function () { return B.App.draft.history.length === 0; }, 'B rebuilds to 0');
      assert.strictEqual((await getMatch(s.base, mid)).data.moves.length, 0);
      assert.strictEqual(A.App.draft.getNextAction().side, 'A');

      // 再来两手，测试重开
      await moveUI(A, B, 1);
      await moveUI(B, A, 2);

      // 重开：confirm 取消 → 不发请求
      const restartBefore = A.requestCount('POST', '/api/match/' + mid + '/restart') + B.requestCount('POST', '/api/match/' + mid + '/restart');
      A.setConfirm(false);
      A.document.getElementById('btn-restart-draft').click();
      await sleep(150);
      const restartAfterCancel = A.requestCount('POST', '/api/match/' + mid + '/restart') + B.requestCount('POST', '/api/match/' + mid + '/restart');
      assert.strictEqual(restartAfterCancel, restartBefore, 'confirm=false must not restart');
      assert.strictEqual((await getMatch(s.base, mid)).data.moves.length, 2, 'server still has 2 moves');
      assert.ok(A.confirmMsgs.some(function (m) { return m.indexOf('确定要重开吗') !== -1; }), 'restart confirm shown');

      // 重开确认 → 服务端清空，B 两轮轮询后同步为 0
      A.setConfirm(true);
      A.document.getElementById('btn-restart-draft').click();
      await waitFor(function () { return A.App.onlineMatch.moves.length === 0 && A.App.draft.history.length === 0; }, 'A restart cleared');
      B.App._pollOnlineMatch();
      await sleep(80);
      B.App._pollOnlineMatch();
      await waitFor(function () { return B.App.draft.history.length === 0; }, 'B restart synced');
      const g = await getMatch(s.base, mid);
      assert.strictEqual(g.data.moves.length, 0);
      assert.strictEqual(A.App.draft.getNextAction().side, 'A');
      assert.strictEqual(A.document.getElementById('btn-undo-draft').disabled, true);
      assert.strictEqual(B.document.getElementById('btn-undo-draft').disabled, true);

      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally { closeAll(A, B); }
  });
});

test('UI BUG：A 强制关闭对局后，B 轮询收到 404 但界面仍卡在棋盘，提示不可见且关闭按钮失效', async function () {
  await usingServer({}, async function (s) {
    let A = null, B = null;
    try {
      const pair = await startMatchedPair(s, 'ui-cl-a', '甲', 'ui-cl-b', '乙');
      A = pair[0]; B = pair[1];
      const mid = A.App.onlineMatch.id;
      // 走一手
      A.clickEnabledPool();
      await waitFor(function () { return A.App.onlineMatch.moves.length === 1; }, 'A move posted');
      B.App._pollOnlineMatch();
      await waitFor(function () { return B.App.draft.history.length === 1; }, 'B synced');

      // confirm=false → 关闭不生效
      const closeBefore = A.requestCount('POST', '/api/match/' + mid + '/close');
      A.setConfirm(false);
      A.document.getElementById('btn-close-match').click();
      await sleep(150);
      assert.strictEqual(A.requestCount('POST', '/api/match/' + mid + '/close'), closeBefore, 'confirm=false must not close');
      assert.strictEqual((await getMatch(s.base, mid)).status, 200);
      assert.strictEqual(B.App.onlineMatch.id, mid);

      // confirm=true → A 强制关闭成功，A 界面回到设置页
      A.setConfirm(true);
      A.document.getElementById('btn-close-match').click();
      await waitFor(function () {
        return A.App.onlineMatch === null && A.document.getElementById('setup-panel').hidden === false;
      }, 'A closed back to setup');
      assert.strictEqual(A.document.getElementById('draft-panel').hidden, true);
      assert.strictEqual(A.document.getElementById('btn-close-match').hidden, true);
      assert.strictEqual(A.App.mode, 'human');
      assert.strictEqual(A.statusText(), '已关闭本局。');
      assert.strictEqual(A.document.getElementById('btn-start').disabled, false);
      assert.strictEqual(A.document.getElementById('btn-start').textContent, '开始线上对战');
      assert.strictEqual((await getMatch(s.base, mid)).status, 404);

      // B 下一次轮询收到 404
      await waitFor(function () {
        return B.App.onlineTimer === null && B.App.onlineMatch === null && B.statusText().indexOf('房间已解散') !== -1;
      }, 'B receives 404', 5000);
      assert.strictEqual(B.App.onlineSide, null);
      assert.strictEqual(B.window.localStorage.getItem('bp_online_match'), null, 'B session cleared');

      // 之后点 B 上仍然可见的“关闭对局”按钮：无任何反应、无请求
      const bCloseBefore = B.requestCount('POST', '/api/match/');
      B.document.getElementById('btn-close-match').click();
      await sleep(150);
      assert.strictEqual(B.requestCount('POST', '/api/match/'), bCloseBefore, 'dead close button sends nothing');

      const actual = {
        setupPanelVisible: B.document.getElementById('setup-panel').hidden === false,
        draftPanelHidden: B.document.getElementById('draft-panel').hidden === true,
        resultPanelHidden: B.document.getElementById('result-panel').hidden === true,
        statusMessageVisible: B.document.getElementById('setup-panel').hidden === false && B.statusText().indexOf('房间已解散') !== -1,
        closeButtonHidden: B.document.getElementById('btn-close-match').hidden === true,
        modeLeftOnline: B.App.mode !== 'online',
        startButtonEnabled: !B.document.getElementById('btn-start').disabled,
        startButtonText: B.document.getElementById('btn-start').textContent
      };
      const expected = {
        setupPanelVisible: true,
        draftPanelHidden: true,
        resultPanelHidden: true,
        statusMessageVisible: true,
        closeButtonHidden: true,
        modeLeftOnline: true,
        startButtonEnabled: true,
        startButtonText: '开始线上对战'
      };
      assert.deepStrictEqual(actual, expected);
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally { closeAll(A, B); }
  });
}, { bug: '404 分支只更新隐藏的 online-status 并清 onlineMatch，不切回 setup-panel、不隐藏 draft-panel/关闭按钮、不重置 mode/draft；用户卡死在死棋盘且关闭按钮无效' });

test('UI：乐观落子竞态——在途轮询旧快照不覆盖本地；服务器拒绝时回滚并提示，随后以服务端为准对齐', async function () {
  await usingServer({}, async function (s) {
    let A = null, B = null;
    try {
      const pair = await startMatchedPair(s, 'ui-opt-a', '甲', 'ui-opt-b', '乙');
      A = pair[0]; B = pair[1];
      const mid = A.App.onlineMatch.id;
      // 用可控轮询替代定时器
      A.App._stopOnlinePolling();
      B.App._stopOnlinePolling();

      // Part 1：A 点击后本地立即生效；POST /move 被挂起；此时轮询返回旧快照（0 手）不应抹掉乐观落子
      let releaseMove;
      const moveHeld = new Promise(function (resolve) { releaseMove = resolve; });
      A.interceptOnce(function (info) { return info.method === 'POST' && /\/move(\?|$)/.test(info.path); },
        async function (info, real) { await moveHeld; return real(); });
      const name0 = A.clickEnabledPool();
      assert.strictEqual(A.App.draft.history.length, 1, 'optimistic immediate');
      assert.strictEqual(A.App._optimisticPending, true, 'optimistic pending flag');
      A.App._pollOnlineMatch();
      await sleep(120);
      assert.strictEqual(A.App.draft.history.length, 1, 'stale poll snapshot must not roll back optimistic move');
      assert.strictEqual(A.App._optimisticPending, true);
      assert.strictEqual(A.App.onlineMatch.moves.length, 0, 'poll snapshot without move was fetched');
      releaseMove();
      await waitFor(function () {
        return A.App._optimisticPending === false && A.App.onlineMatch.moves.length === 1 &&
          A.App.draft.history.length === 1 && A.App.onlineMatch.moves[0].name === name0;
      }, 'POST response aligns optimistic state');
      // B 轮询同步
      B.App._pollOnlineMatch();
      await waitFor(function () { return B.App.draft.history.length === 1 && B.App.draft.history[0].name === name0; }, 'B sync move 0');

      // Part 2：B 走第 1 手；A 同步到 2 手后，直接通过 API 替 A 抢先走掉第 2 手（A 本地仍以为轮到自己）
      const name1 = B.clickEnabledPool();
      await waitFor(function () { return B.App.onlineMatch.moves.length === 2; }, 'B move 1');
      A.App._pollOnlineMatch();
      await waitFor(function () { return A.App.draft.history.length === 2; }, 'A syncs to 2');
      assert.strictEqual(A.App._isHumanTurn(), true, 'A thinks it is its turn (step 2)');
      const serverName2 = ROSTER_NAMES.filter(function (n) { return n !== name0 && n !== name1; })[0];
      const srvMove2 = await moveApi(s.base, mid, 'A', serverName2);
      assert.strictEqual(srvMove2.status, 200, srvMove2.text);
      assert.strictEqual(srvMove2.data.stepIndex, 3, 'server now expects B at step 3');

      // A 点击一个本地仍可用但名字不同的角色 → 乐观 +1，但服务器因 “还没轮到你” 拒绝
      let clickedName = null;
      const btn = A.poolButtonsEnabled().find(function (b) { return b.dataset.name !== serverName2; });
      assert.ok(btn, 'A should still have enabled pool buttons stale-locally');
      clickedName = btn.dataset.name;
      btn.click();
      assert.strictEqual(A.App.draft.history.length, 3, 'optimistic applied before rejection');
      await waitFor(function () {
        return A.App._optimisticPending === false &&
          A.document.getElementById('save-status').textContent.indexOf('落子失败') !== -1;
      }, 'move rejected and error shown', 4000);
      assert.ok(/还没轮到你/.test(A.document.getElementById('save-status').textContent), A.document.getElementById('save-status').textContent);
      // 回滚到提交前的服务器快照（2 手），随后 catch 中 _pollOnlineMatch 以服务端（3 手，含 serverName2）为准对齐
      await waitFor(function () {
        return A.App.draft.history.length === 3 && A.App.draft.history[2].name === serverName2 &&
          A.App.onlineMatch.moves.length === 3;
      }, 'A realigned to server 3 moves', 5000);
      assert.strictEqual(A.App.draft.used.has(clickedName), false, 'rejected name not in draft');
      assert.strictEqual(A.App._isHumanTurn(), false, 'now B turn');
      const g = await getMatch(s.base, mid);
      assert.strictEqual(g.data.moves.length, 3);
      assert.strictEqual(g.data.moves[2].name, serverName2);
      assert.strictEqual(g.data.used.indexOf(clickedName), -1);

      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally { closeAll(A, B); }
  });
});

test('UI 回归：等待匹配时切到人机模式——自动取消等待、恢复开始按钮，旧等待房不会劫持本地对局', async function () {
  await usingServer({}, async function (s) {
    let A = null, B = null;
    try {
      A = createClient(s.base, { clientId: 'ui-hijack-a', name: '甲' });
      B = createClient(s.base, { clientId: 'ui-hijack-b', name: '乙' });
      A.startOnline();
      await waitWaitingA(A, 'A waiting');
      const waitingRoom = A.App.onlineMatch.id;
      assert.ok(A.App.onlineTimer !== null, 'polling active while waiting');

      const humanRadio = A.document.querySelector('input[name="play-mode"][value="human"]');
      humanRadio.checked = true;
      humanRadio.dispatchEvent(new A.window.Event('change', { bubbles: true }));
      await sleep(150);
      const startBtn = A.document.getElementById('btn-start');
      assert.strictEqual(startBtn.disabled, false, 'start button should be enabled after switching mode');
      assert.strictEqual(startBtn.textContent, '开始 BP');
      assert.strictEqual(A.App.onlineMatch, null, 'waiting match should be cancelled when leaving online mode');
      assert.strictEqual(A.App.onlineTimer, null, 'polling should stop');
      const oldResp = await waitFor(async function () { const g = await getMatch(s.base, waitingRoom); return g.status === 404; }, 'old waiting room removed', 3000);

      // 开始人机本地对局，之后 B 加入线上队列：应创建新等待房（A方），不能劫持 A 的本地对局
      startBtn.click();
      await sleep(100);
      assert.strictEqual(A.App.mode, 'human');
      assert.strictEqual(A.document.getElementById('draft-panel').hidden, false);
      const humanMoveName = A.clickEnabledPool();
      await waitFor(function () { return A.App.draft.history.length >= 2; }, 'human game has human+AI moves');
      const humanHistoryLen = A.App.draft.history.length;
      B.startOnline();
      await waitWaitingA(B, 'B becomes new waiting A');
      assert.notStrictEqual(B.App.onlineMatch.id, waitingRoom, 'B should not pair with stale ghost room');
      await sleep(150);
      A.App._pollOnlineMatch();
      await sleep(50);
      assert.strictEqual(A.App.mode, 'human', 'local game must not be hijacked');
      assert.strictEqual(A.App.draft.history.length, humanHistoryLen);
      assert.ok(A.App.draft.used.has(humanMoveName));
    } finally { closeAll(A, B); }
  });
});

test('UI 回归：取消匹配请求在途时对手加入——取消清除选边房间并让 B 收到 404 回到设置页', async function () {
  await usingServer({}, async function (s) {
    let A = null, B = null;
    try {
      A = createClient(s.base, { clientId: 'ui-race-a', name: '甲', autoPref: false });
      B = createClient(s.base, { clientId: 'ui-race-b', name: '乙', autoPref: false });
      A.startOnline();
      await waitWaitingA(A, 'A waiting');
      const r1 = A.App.onlineMatch.id;

      let releaseCancel;
      const cancelHeld = new Promise(function (resolve) { releaseCancel = resolve; });
      A.interceptOnce(function (info) { return info.method === 'POST' && info.path.indexOf('/api/match/cancel') === 0; },
        async function (info, real) { await cancelHeld; return real(); });

      A.document.getElementById('btn-cancel-match').click();
      assert.strictEqual(A.App.onlineMatch, null, 'A locally cancelled');
      await sleep(60);

      // B 先加入，服务器把 B 配到 A 的旧等待房，进入选边阶段
      B.startOnline();
      await waitFor(function () { return B.App.onlineMatch && B.App.onlineMatch.phase === 'picking' && B.document.getElementById('side-pick-modal').hidden === false; }, 'B enters picking modal', 4000);
      assert.strictEqual(B.App.onlineMatch.id, r1);

      releaseCancel();
      await waitFor(function () {
        const e = A.localEntries('POST', '/api/match/cancel');
        return e.length === 1 && e[0].status === 200;
      }, 'cancel response returned');
      await waitFor(async function () { const g = await getMatch(s.base, r1); return g.status === 404; }, 'picking room removed by cancel', 3000);
      // B 下一轮轮询收到 404 后界面应回到 setup，而不是卡在棋盘/选边框
      B.App._pollOnlineMatch();
      await waitFor(function () { return B.App.onlineMatch === null && B.document.getElementById('setup-panel').hidden === false && B.document.getElementById('side-pick-modal').hidden === true; }, 'B returns to setup after room dissolved', 3000);
      assert.ok(A.statusText().indexOf('已取消匹配') !== -1, A.statusText());
    } finally { closeAll(A, B); }
  });
});

// ===================== 运行 =====================
(async function run() {
  const t0 = Date.now();
  for (let i = 0; i < tests.length; i++) {
    const t = tests[i];
    const start = Date.now();
    try {
      await t.fn();
      passed++;
      console.log('PASS  ' + t.name + ' (' + (Date.now() - start) + 'ms)');
    } catch (e) {
      const msg = (e && e.message) ? e.message : String(e);
      failedList.push({ name: t.name, known: !!t.meta.bug, msg: msg, bug: t.meta.bug || '' });
      console.error((t.meta.bug ? 'FAIL  [已知BUG] ' : 'FAIL  ') + t.name + ' (' + (Date.now() - start) + 'ms)');
      console.error('      ' + msg.split('\n').join('\n      '));
      if (t.meta.bug) console.error('      bug: ' + t.meta.bug);
    }
  }
  const known = failedList.filter(function (f) { return f.known; });
  const unexpected = failedList.filter(function (f) { return !f.known; });
  console.log('\n线上流程端到端测试：通过 ' + passed + '/' + tests.length + '，失败 ' + failedList.length +
    '（已知BUG测试 ' + known.length + '，其它失败 ' + unexpected.length + '），用时 ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
  if (failedList.length) {
    console.log('\n失败清单：');
    failedList.forEach(function (f, idx) {
      console.log('  ' + (idx + 1) + '. ' + (f.known ? '[已知BUG] ' : '[失败] ') + f.name);
    });
  }
  if (failedList.length) process.exit(1);
})();
