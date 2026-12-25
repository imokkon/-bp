/* PVP（计时版）客户端端到端测试（jsdom 真实 DOM + 本地真实 Python 服务 /api/timed/*）
 * 运行：node tests/timed_pvp.test.js
 * 不访问生产服务器；本地服务使用临时端口与 E 盘 output/tmp 下的临时 BP_DATA_DIR，结束时自动清理。
 * 覆盖：匹配/取消/切换模式、选边（不同边/相同骰子）、初始计时与最后 5 秒警示、同 side 连续步、
 *       无效点击不重置、超时自动落子与日志标注、宽限/超宽限/失败 resync/旧轮询竞态、
 *       撤回/重开（含与超时自动竞态、旧 timer 不残留）、第 26 步超时完成/结算/记录/强制关闭/404、
 *       刷新重连剩余计时与掉线 TTL 清理。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const net = require('net');
const assert = require('assert');
const { spawn } = require('child_process');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const SERVER_PY = path.join(ROOT, 'server', 'team_scores_server.py');
const TMP_ROOT = path.join(ROOT, 'output', 'tmp');
const nodeFetch = globalThis.fetch.bind(globalThis);
const Rules = require(path.join(ROOT, 'js', 'rules.js'));
const DRAFT_ACTIONS = Rules.DRAFT_ACTIONS;
const ROSTER_NAMES = Rules.ROSTER_NAMES;
const REMOVED = new Set(['凌阳', '釉瑚', '炽霞', '渊武', '秋水', '鉴心', '丹瑾']);
const ACTIVE_ROSTER = ROSTER_NAMES.filter(function (n) { return !REMOVED.has(n); });
const TOTAL_STEPS = DRAFT_ACTIONS.length; // 26

function sleep(ms) { return new Promise(function (r) { setTimeout(r, Math.max(0, ms)); }); }

async function waitFor(fn, label, timeout) {
  const deadline = Date.now() + (timeout || 7000);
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

// 通过 importlib 加载真实服务端模块，仅覆盖限时常量 / 随机选择 / worker 间隔（不修改源文件）
const LAUNCHER = [
  'import os, sys, importlib.util, threading, time',
  'server_py, data_dir, turn_ms, grace_ms, ttl_sec, interval, port = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5]), float(sys.argv[6]), int(sys.argv[7])',
  "os.environ['BP_DATA_DIR'] = data_dir",
  "spec = importlib.util.spec_from_file_location('team_scores_server_timed_ui_under_test', server_py)",
  'mod = importlib.util.module_from_spec(spec)',
  'spec.loader.exec_module(mod)',
  'mod.TIMED_TURN_MS = turn_ms',
  'mod.TIMED_GRACE_MS = grace_ms',
  'mod.TIMED_TTL_SEC = ttl_sec',
  "picks = [x for x in os.environ.get('BP_TEST_PICKS', '').split(',') if x]",
  'if picks:',
  '    def fake_pick(legal):',
  '        for n in picks:',
  '            if n in legal:',
  '                return n',
  '        return legal[0]',
  '    mod._timed_pick_random = fake_pick',
  'if interval > 0:',
  '    def loop():',
  '        while True:',
  '            time.sleep(interval)',
  '            try:',
  '                mod.timed_match_resolve()',
  '            except Exception:',
  '                pass',
  '    threading.Thread(target=loop, daemon=True).start()',
  "srv = mod.ThreadingHTTPServer(('127.0.0.1', port), mod.H)",
  'srv.serve_forever()',
].join('\n');

async function startServer(opts) {
  opts = opts || {};
  fs.mkdirSync(TMP_ROOT, { recursive: true });
  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(TMP_ROOT, 'bp-timed-ui-'));
  const turn = opts.turn === undefined ? 60000 : opts.turn;
  const grace = opts.grace === undefined ? 1000 : opts.grace;
  const ttl = opts.ttl === undefined ? 60 : opts.ttl;
  const worker = opts.worker === undefined ? 0.03 : opts.worker;
  const env = Object.assign({}, process.env, {
    BP_PORT: String(port), BP_DATA_DIR: dataDir, PYTHONIOENCODING: 'utf-8',
    BP_TEST_PICKS: (opts.picks || []).join(',')
  });
  const args = ['-c', LAUNCHER, SERVER_PY, dataDir, String(turn), String(grace), String(ttl), String(worker), String(port)];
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
    }, 'local timed server health', 9000);
  } catch (e) {
    try { proc.kill(); } catch (e2) {}
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (e3) {}
    throw new Error('local server failed to start: ' + e.message + '\nstdout: ' + out + '\nstderr: ' + err);
  }
  return {
    base: base, port: port, dataDir: dataDir, proc: proc, turn: turn, grace: grace,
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
}

async function usingServer(opts, fn) {
  const s = await startServer(opts);
  try { return await fn(s); } finally { await s.stop(); }
}

// ---------------- 直连 API 辅助（校验/构造服务端状态） ----------------
async function api(base, p, o) {
  o = o || {};
  const init = { method: o.method || 'GET', headers: Object.assign({}, o.headers || {}) };
  if (o.body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = typeof o.body === 'string' ? o.body : JSON.stringify(o.body);
  }
  const res = await nodeFetch(base + p, init);
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch (e) {}
  return { status: res.status, ok: res.ok, text: text, data: data };
}
function timedGet(s, mid, clientId, side) {
  let q = '';
  if (clientId) q += 'clientId=' + encodeURIComponent(clientId);
  if (side) q += (q ? '&' : '') + 'side=' + encodeURIComponent(side);
  return api(s.base, '/api/timed/' + mid + (q ? ('?' + q) : ''));
}
function timedPost(s, mid, action, body) {
  return api(s.base, '/api/timed/' + mid + '/' + action, { method: 'POST', body: body || {} });
}
function timedMoveApi(s, mid, idx, name) {
  const act = DRAFT_ACTIONS[idx];
  return timedPost(s, mid, 'move', { side: act.side, name: name, stepIndex: idx });
}
function readUsers(server) {
  const p = path.join(server.dataDir, 'users.json');
  if (!fs.existsSync(p)) return {};
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return {}; }
}

// ---------------- jsdom 客户端（真实 DOM + 本地 fetch 代理） ----------------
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
  window.fetch = fetchProxy;
  for (let i = 0; i < SCRIPTS.length; i++) window.eval(SCRIPTS[i]);
  document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));
  const App = window.BPApp;
  assert.ok(App, 'BPApp should be exposed');
  App.cloud = window.WuwaBP.Cloud.create({ baseUrl: base, fetchFn: fetchProxy });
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
    localEntries: function (method, pathPrefix) {
      return log.filter(function (e) { return e.local && e.method === method && e.path.indexOf(pathPrefix) === 0; });
    },
    moveRequests: function () {
      return log.filter(function (e) { return e.local && e.method === 'POST' && /^\/api\/timed\/[^/]+\/move(\?|$)/.test(e.path); });
    },
    oldApiRequests: function () {
      return log.filter(function (e) { return e.local && e.path.indexOf('/api/match') === 0; });
    },
    setMode: function (mode) {
      const radio = document.querySelector('input[name="play-mode"][value="' + mode + '"]');
      assert.ok(radio, 'play mode radio should exist: ' + mode);
      radio.checked = true;
      radio.dispatchEvent(new window.Event('change', { bubbles: true }));
    },
    startTimed: function () {
      client.setMode('timedpvp');
      document.getElementById('btn-start').click();
    },
    timerText: function () {
      const el = document.getElementById('timed-timer');
      const txt = document.getElementById('timed-timer-text');
      return txt ? txt.textContent : el.textContent;
    },
    timerHidden: function () { return document.getElementById('timed-timer').hidden === true; },
    poolEnabledNames: function () {
      return Array.from(document.querySelectorAll('#pool .char-btn:not([disabled])')).map(function (b) { return b.dataset.name; });
    },
    clickEnabledPool: function (exclude) {
      const ex = exclude || [];
      const btns = Array.from(document.querySelectorAll('#pool .char-btn:not([disabled])')).filter(function (b) {
        return ex.indexOf(b.dataset.name) < 0;
      });
      assert.ok(btns.length > 0, 'expected at least one enabled pool button' + (ex.length ? ' excluding ' + ex.join(',') : ''));
      const btn = btns[0];
      const name = btn.dataset.name;
      btn.click();
      return name;
    },
    disconnect: function () {
      // 模拟关闭页面/断线：停止本地轮询与倒计时，不再向服务器发心跳/取消
      try {
        App.timedEpoch = (App.timedEpoch || 0) + 1;
        App._stopTimedPolling();
        App._stopTimedTick();
      } catch (e) {}
      try { dom.window.close(); } catch (e) {}
    },
    close: function () {
      try { App._stopTimedPolling(); } catch (e) {}
      try { App._stopTimedTick(); } catch (e) {}
      try { App._stopOnlinePolling(); } catch (e) {}
      try { dom.window.close(); } catch (e) {}
    }
  };
  return client;
}

function closeAll() {
  for (let i = 0; i < arguments.length; i++) {
    if (arguments[i] && typeof arguments[i].close === 'function') arguments[i].close();
  }
}

async function waitTimedWaiting(client, label) {
  await waitFor(function () {
    const A = client.App, doc = client.document;
    return A.timedMatch && A.timedSeat === 'A' && A.mode !== 'timedpvp' &&
      doc.getElementById('btn-cancel-timed-match').hidden === false &&
      doc.getElementById('btn-start').disabled === true &&
      client.timerHidden() && A.timedClock === null;
  }, label || 'timed waiting as A', 6000);
}

async function waitPicking(client, label) {
  await waitFor(function () {
    const A = client.App, doc = client.document;
    return A.timedMatch && A.timedMatch.phase === 'picking' &&
      doc.getElementById('side-pick-modal').hidden === false &&
      client.timerHidden() && A.timedClock === null;
  }, label || 'timed picking modal', 7000);
}

async function waitPlaying(client, label, timeout) {
  await waitFor(function () {
    const A = client.App, doc = client.document;
    return A.mode === 'timedpvp' && A.timedMatch && A.draft &&
      doc.getElementById('draft-panel').hidden === false &&
      A.timedClock && !client.timerHidden();
  }, label || 'timed playing', timeout || 8000);
}

async function startTimedPair(server, idA, nameA, idB, nameB) {
  const A = createClient(server.base, { clientId: idA, name: nameA });
  const B = createClient(server.base, { clientId: idB, name: nameB });
  try {
    A.startTimed();
    await waitTimedWaiting(A, 'A timed waiting');
    B.startTimed();
    await waitPicking(B, 'B picking');
    await waitPicking(A, 'A picking');
    assert.strictEqual(A.App.timedMatch.id, B.App.timedMatch.id, 'A/B should share timed room id');
    assert.strictEqual(A.App.timedSeat, 'A');
    assert.strictEqual(B.App.timedSeat, 'B');
    assert.strictEqual(A.App.onlineMatch, null, 'old onlineMatch must stay null');
    assert.strictEqual(B.App.onlineMatch, null, 'old onlineMatch must stay null');
    return [A, B];
  } catch (e) {
    closeAll(A, B);
    throw e;
  }
}

async function choosePrefs(A, B, prefA, prefB, fastSync) {
  const btnId = function (p) { return p === 'first' ? 'btn-pick-first' : 'btn-pick-second'; };
  await waitFor(function () {
    const btn = A.document.getElementById(btnId(prefA));
    return A.document.getElementById('side-pick-modal').hidden === false && btn && !btn.disabled;
  }, 'A side pick button ready');
  A.document.getElementById(btnId(prefA)).click();
  await waitFor(function () {
    const m = A.App.timedMatch;
    if (!m) return false;
    const mine = A.App.timedSeat === 'A' ? m.prefA : m.prefB;
    return mine === prefA;
  }, 'A pref submitted');
  await waitFor(function () {
    const btn = B.document.getElementById(btnId(prefB));
    return B.document.getElementById('side-pick-modal').hidden === false && btn && !btn.disabled;
  }, 'B side pick button ready');
  B.document.getElementById(btnId(prefB)).click();
  await waitPlaying(B, 'B playing after pref');
  if (fastSync) {
    // 让 A 立即拉一次（真实 GET）进入 playing，避免在短时长测试里等满选边轮询间隔
    await waitFor(function () {
      return A.App._timedPolling === false && B.App._timedPolling === false;
    }, 'polls settled before fast sync', 2000).catch(function () {});
    A.App._pollTimedMatch();
  }
  await waitPlaying(A, 'A playing after pref');
}

function assertNoOldOnline(client, label) {
  const A = client.App;
  assert.strictEqual(A.onlineMatch, null, (label || '') + ' old onlineMatch should be null');
  assert.strictEqual(A.onlineSide, null, (label || '') + ' old onlineSide should be null');
  assert.strictEqual(A.onlineTimer, null, (label || '') + ' old onlineTimer should be null');
  assert.strictEqual(client.oldApiRequests().length, 0, (label || '') + ' must not touch /api/match/*');
}

// 断言 server timer 与客户端本地基准一致（不依赖系统时钟差）
function assertClockForStep(client, stepIndex, seqMin, label) {
  const A = client.App;
  assert.ok(A.timedClock, (label || '') + ' should have timedClock');
  assert.strictEqual(A.timedClock.stepIndex, stepIndex, (label || '') + ' clock stepIndex');
  assert.ok(!seqMin || A.timedClock.seq >= seqMin, (label || '') + ' clock seq ' + A.timedClock.seq + ' >= ' + seqMin);
  assert.strictEqual(client.timerHidden(), false, (label || '') + ' timer UI visible');
}

// 通用：用 API 连续打若干步（每步等返回，不等待客户端轮询）
async function playStepsApi(server, mid, from, to, names) {
  const used = new Set();
  for (let i = from; i <= to; i++) {
    const name = names[i - from];
    assert.ok(name, 'need a move name for step ' + i);
    assert.ok(!used.has(name), 'duplicate api name ' + name);
    used.add(name);
    const r = await timedMoveApi(server, mid, i, name);
    assert.strictEqual(r.status, 200, 'API move step ' + i + ' failed: ' + r.status + ' ' + r.text);
    assert.strictEqual(r.data.moves.length, i + 1);
  }
}

const tests = [];
function test(name, fn, meta) { tests.push({ name: name, fn: fn, meta: meta || {} }); }

// =====================================================================================
// 1. 匹配→取消/切换模式清理等待房→重匹→选边不同→双方立即显示 timer（最后 5 秒警示/递减）
// =====================================================================================
test('UI①：匹配→取消/切模式清房→重匹→选边不同→双方立即显示 timer（选边无 timer；最后 5 秒警示/递减）', async function () {
  await usingServer({ turn: 6000, grace: 400, ttl: 20, worker: 0.03 }, async function (s) {
    let A = null, B = null;
    try {
      A = createClient(s.base, { clientId: 'ui1-a', name: '甲' });
      B = createClient(s.base, { clientId: 'ui1-b', name: '乙' });
      assert.ok(A.document.getElementById('timed-timer').hidden, 'timed timer hidden initially');

      // A 进入等待
      A.startTimed();
      await waitTimedWaiting(A, 'A waiting #1');
      const room1 = A.App.timedMatch.id;
      assert.strictEqual(A.document.getElementById('btn-start').textContent, '匹配中…');
      assert.ok(/寻找对手/.test(A.document.getElementById('timed-status').textContent));
      assert.strictEqual(A.App.timedClock, null);
      assertNoOldOnline(A, 'A waiting');

      // 取消匹配：本地恢复 + 服务端等待房被移除
      A.document.getElementById('btn-cancel-timed-match').click();
      await waitFor(function () {
        return !A.App.timedMatch && A.document.getElementById('btn-start').disabled === false &&
          A.document.getElementById('btn-start').textContent === '开始限时 PVP' &&
          A.document.getElementById('btn-cancel-timed-match').hidden === true &&
          A.document.getElementById('timed-status').textContent === '已取消匹配。';
      }, 'A cancelled', 5000);
      await waitFor(async function () { return (await timedGet(s, room1)).status === 404; }, 'room1 removed', 3000);
      assert.ok(A.App._clientId() === 'ui1-a');

      // 重新开始 → 匹配中切换模式 human → 自动取消等待房、按钮恢复
      A.startTimed();
      await waitTimedWaiting(A, 'A waiting #2');
      const room2 = A.App.timedMatch.id;
      A.setMode('human');
      await waitFor(function () {
        return !A.App.timedMatch && A.document.getElementById('btn-start').disabled === false &&
          A.document.getElementById('btn-start').textContent === '开始 BP' &&
          A.document.getElementById('timed-choice').hidden === true &&
          A.document.getElementById('btn-cancel-timed-match').hidden === true;
      }, 'A switched to human & cancelled', 5000);
      await waitFor(async function () { return (await timedGet(s, room2)).status === 404; }, 'room2 removed', 3000);

      // 切回 timedpvp 重新匹配，B 加入
      A.startTimed();
      await waitTimedWaiting(A, 'A waiting #3');
      const room3 = A.App.timedMatch.id;
      B.startTimed();
      await waitPicking(B, 'B picking');
      await waitPicking(A, 'A picking');
      assert.strictEqual(B.App.timedMatch.id, room3);
      assert.strictEqual(A.document.getElementById('side-pick-modal').hidden, false);
      assert.strictEqual(B.document.getElementById('side-pick-modal').hidden, false);
      assert.strictEqual(A.App.timedClock, null, 'picking has no timer A');
      assert.strictEqual(B.App.timedClock, null, 'picking has no timer B');
      assert.ok(A.timerHidden() && B.timerHidden(), 'timer hidden during picking');
      assert.ok(/双方已匹配/.test(A.document.getElementById('timed-status').textContent));
      assertNoOldOnline(A, 'A picking');
      assertNoOldOnline(B, 'B picking');

      // A 先选先手 → 等待；仍无 timer
      A.document.getElementById('btn-pick-first').click();
      await waitFor(function () {
        const st = A.document.getElementById('side-pick-status').textContent;
        return A.App.timedMatch && A.App.timedMatch.prefA === 'first' &&
          /等待对方选边/.test(st) && A.document.getElementById('btn-pick-first').disabled === true;
      }, 'A pref submitted & waiting', 5000);
      assert.strictEqual(A.App.timedClock, null, 'still no timer after one pref');
      assert.ok(A.timerHidden(), 'timer still hidden after one pref');

      // B 选后手 → 直接分边，双方进入 playing 并立刻有 timer
      B.document.getElementById('btn-pick-second').click();
      await waitPlaying(B, 'B playing');
      await waitPlaying(A, 'A playing');
      assert.strictEqual(A.App.timedMatch.id, room3);
      assert.strictEqual(A.App.timedSide, 'A', 'A picked first => side A');
      assert.strictEqual(B.App.timedSide, 'B', 'B picked second => side B');
      assert.strictEqual(A.document.getElementById('side-pick-modal').hidden, true);
      assert.strictEqual(B.document.getElementById('side-pick-modal').hidden, true);
      // 选边结果与对手面板
      assert.ok(/选边结果/.test(A.document.getElementById('side-result').textContent));
      assert.ok(/直接分边/.test(A.document.getElementById('side-result').textContent));
      assert.ok(/你先手（A）/.test(A.document.getElementById('side-result').textContent));
      assert.ok(/你后手（B）/.test(B.document.getElementById('side-result').textContent));
      assert.ok(A.document.getElementById('opponent-panel').textContent.indexOf('乙') !== -1);
      assert.ok(B.document.getElementById('opponent-panel').textContent.indexOf('甲') !== -1);
      // 双方无论轮到谁都能看到当前步 timer，初始约 TIMED_TURN_MS
      assertClockForStep(A, 0, 1, 'A initial');
      assertClockForStep(B, 0, 1, 'B initial');
      assert.ok(A.App.timedClock.baseRemainingMs <= 6000 && A.App.timedClock.baseRemainingMs >= 5000,
        'A initial remaining ~6000: ' + A.App.timedClock.baseRemainingMs);
      assert.ok(B.App.timedClock.baseRemainingMs <= 6000 && B.App.timedClock.baseRemainingMs >= 5000,
        'B initial remaining ~6000: ' + B.App.timedClock.baseRemainingMs);
      assert.strictEqual(A.App.timedClock.seq, B.App.timedClock.seq, 'both see same timer seq');
      assert.ok(/剩余 [56] 秒/.test(A.timerText()), A.timerText());
      assert.ok(/剩余 [56] 秒/.test(B.timerText()), B.timerText());
      // step0 A ban -> A 可点，B 禁用；A 的 status-turn 是自己的回合
      assert.strictEqual(DRAFT_ACTIONS[0].side, 'A');
      assert.ok(A.poolEnabledNames().length > 0, 'A should be able to act on step 0');
      assert.strictEqual(B.poolEnabledNames().length, 0, 'B not turn => pool disabled');
      assert.ok(/你的回合（A 方）/.test(A.document.getElementById('status-turn').textContent));
      assert.ok(/等待对方（A 方）/.test(B.document.getElementById('status-turn').textContent));

      // 本地递减：100ms 定时刷新，seq 不变、不重置
      const rem1 = A.App._timedRemainingMs();
      const seq1 = A.App.timedClock.seq;
      await sleep(320);
      const rem2 = A.App._timedRemainingMs();
      assert.ok(rem2 < rem1 - 180, 'timer should tick down locally: ' + rem1 + ' -> ' + rem2);
      assert.strictEqual(A.App.timedClock.seq, seq1, 'local tick must not change seq');

      // 最后 5 秒红色警示
      const el = A.document.getElementById('timed-timer');
      assert.strictEqual(el.classList.contains('warn'), false, 'warn only within last 5s');
      await waitFor(function () { return A.App._timedRemainingMs() <= 4900; }, 'wait into last 5s', 3000);
      const remWarn = A.App._timedRemainingMs();
      assert.ok(remWarn <= 5000 && remWarn > 0);
      assert.strictEqual(el.classList.contains('warn'), true, 'warn class within last 5s');
      assert.strictEqual(el.classList.contains('expired'), false);
      const expectTxt = '剩余 ' + Math.ceil(remWarn / 1000) + ' 秒';
      assert.ok(A.timerText() === expectTxt || A.timerText() === '剩余 ' + Math.ceil(A.App._timedRemainingMs() / 1000) + ' 秒',
        'timer text ' + A.timerText() + ' vs ' + expectTxt);
      assert.ok(Number(el.getAttribute('data-remaining-ms')) <= 5000, 'data-remaining-ms exposed');
      assert.strictEqual(A.App.timedClock.seq, seq1, 'poll/tick never reset timer');
      assertNoOldOnline(A, 'A playing');
      assertNoOldOnline(B, 'B playing');
      assert.strictEqual(A.window.localStorage.getItem('bp_online_match'), null);
      const saved = JSON.parse(A.window.localStorage.getItem('bp_timed_match'));
      assert.strictEqual(saved.id, room3);
      assert.strictEqual(saved.seat, 'A');
      assert.strictEqual(saved.side, 'A');
      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally {
      closeAll(A, B);
    }
  });
});

// =====================================================================================
// 2. 选边相同 → 掷骰子（复用旧选边逻辑）→ 双方 timer 正常
// =====================================================================================
test('UI②：选边相同→掷骰子分边（复用旧选边逻辑）→双方进入对局并显示 timer', async function () {
  await usingServer({ turn: 5000, grace: 400, ttl: 20, worker: 0.03 }, async function (s) {
    let A = null, B = null;
    try {
      [A, B] = await startTimedPair(s, 'ui2-a', '甲', 'ui2-b', '乙');
      const roomId = A.App.timedMatch.id;
      // 双方都点先手 → 掷骰子
      await choosePrefs(A, B, 'first', 'first', false);
      await waitPlaying(B, 'B playing');
      await waitPlaying(A, 'A playing');
      const g = await timedGet(s, roomId, 'ui2-a');
      assert.strictEqual(g.status, 200);
      const m = g.data;
      assert.strictEqual(m.prefA, 'first');
      assert.strictEqual(m.prefB, 'first');
      assert.ok(m.diceA != null && m.diceB != null, 'dice thrown');
      assert.notStrictEqual(m.diceA, m.diceB, 'tie auto re-rolled');
      const expA = m.diceA > m.diceB ? 'B' : 'A'; // 点数大的当后手(B)
      const expB = expA === 'A' ? 'B' : 'A';
      assert.strictEqual(m.sideOfA, expA);
      assert.strictEqual(m.sideOfB, expB);
      assert.strictEqual(A.App.timedSide, m.sideOfA, 'A seat follows sideOfA');
      assert.strictEqual(B.App.timedSide, m.sideOfB, 'B seat follows sideOfB');
      assert.strictEqual(A.App.timedSeat, 'A');
      assert.strictEqual(B.App.timedSeat, 'B');
      // 双方选边结果都显示骰子点数，并映射到自己的先后手
      const txtA = A.document.getElementById('side-result').textContent;
      const txtB = B.document.getElementById('side-result').textContent;
      assert.ok(/掷骰子/.test(txtA) && txtA.indexOf(String(m.diceA)) !== -1 && txtA.indexOf(String(m.diceB)) !== -1, txtA);
      assert.ok(/掷骰子/.test(txtB) && txtB.indexOf(String(m.diceA)) !== -1 && txtB.indexOf(String(m.diceB)) !== -1, txtB);
      assert.ok(txtA.indexOf(m.sideOfA === 'A' ? '你选先手' : '你选后手') !== -1 || txtA.indexOf('选边结果') !== -1);
      const expTxtA = '你' + (m.sideOfA === 'A' ? '先手（A）' : '后手（B）');
      const expTxtB = '你' + (m.sideOfB === 'A' ? '先手（A）' : '后手（B）');
      assert.ok(txtA.indexOf(expTxtA) !== -1, 'A side result: ' + txtA);
      assert.ok(txtB.indexOf(expTxtB) !== -1, 'B side result: ' + txtB);
      // timer 对双方均可见，step0 计时（step0 总是 A 方行动，但双方都看得到）
      assertClockForStep(A, 0, 1, 'A');
      assertClockForStep(B, 0, 1, 'B');
      assert.ok(A.App.timedClock.baseRemainingMs > 4000 && A.App.timedClock.baseRemainingMs <= 5000, 'A fresh ~5000: ' + A.App.timedClock.baseRemainingMs);
      assert.ok(B.App.timedClock.baseRemainingMs > 4000 && B.App.timedClock.baseRemainingMs <= 5000, 'B fresh ~5000: ' + B.App.timedClock.baseRemainingMs);
      assert.strictEqual(A.App.timedClock.seq, B.App.timedClock.seq);
      assert.strictEqual(A.App.draft.history.length, 0);
      assert.strictEqual(B.App.draft.history.length, 0);
      assert.ok(A.timerText().indexOf('剩余') === 0 && B.timerText().indexOf('剩余') === 0);
      assertNoOldOnline(A, 'A');
      assertNoOldOnline(B, 'B');
      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally {
      closeAll(A, B);
    }
  });
});

// =====================================================================================
// 2b. 选边阶段取消匹配 → /api/timed/cancel 移除选边房间；对方轮询 404 回设置页
// =====================================================================================
test('UI②b：选边阶段点取消匹配→移除选边房间（/api/timed/cancel）；对方 404 回设置页；全程无 timer', async function () {
  await usingServer({ turn: 5000, grace: 400, ttl: 20, worker: 0.03 }, async function (s) {
    let A = null, B = null;
    try {
      [A, B] = await startTimedPair(s, 'ui2b-a', '甲', 'ui2b-b', '乙');
      const roomId = A.App.timedMatch.id;
      assert.strictEqual(A.App.timedClock, null);
      assert.ok(A.timerHidden());
      // A 点击选边弹窗的「取消匹配」
      A.document.getElementById('btn-side-cancel').click();
      await waitFor(function () {
        return !A.App.timedMatch && A.document.getElementById('side-pick-modal').hidden === true &&
          A.document.getElementById('setup-panel').hidden === false &&
          A.document.getElementById('btn-start').disabled === false &&
          A.document.getElementById('btn-start').textContent === '开始限时 PVP' &&
          A.document.getElementById('timed-status').textContent === '已取消匹配。' &&
          A.App.timedClock === null && A.timerHidden();
      }, 'A cancelled during picking', 5000);
      await waitFor(async function () { return (await timedGet(s, roomId)).status === 404; }, 'picking room removed', 3000);
      // B 轮询 404 → 回设置页 + 房间解散提示 + 清理弹窗/timer
      await waitFor(function () {
        return B.document.getElementById('setup-panel').hidden === false &&
          /房间已解散/.test(B.document.getElementById('timed-status').textContent) &&
          B.App.timedMatch === null && B.App.timedClock === null &&
          B.document.getElementById('side-pick-modal').hidden === true &&
          B.document.getElementById('btn-start').disabled === false &&
          B.document.getElementById('btn-start').textContent === '开始限时 PVP' &&
          B.timerHidden();
      }, 'B sees picking room dissolved', 6000);
      assert.strictEqual(A.oldApiRequests().length, 0);
      assert.strictEqual(B.oldApiRequests().length, 0);
      assert.ok(A.localEntries('POST', '/api/timed/cancel').length >= 1);
      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally {
      closeAll(A, B);
    }
  });
});

// =====================================================================================
// 3. 同 side 连续两步各自独立 timer；无效点击/错误回合不重置
// =====================================================================================
test('UI③：同 side 连续两步（B 第 5、6 步）各自独立满时长 timer；无效点击/错误回合不重置剩余时间', async function () {
  await usingServer({ turn: 4000, grace: 400, ttl: 20, worker: 0.03 }, async function (s) {
    let A = null, B = null;
    try {
      [A, B] = await startTimedPair(s, 'ui3-a', '甲', 'ui3-b', '乙');
      const roomId = A.App.timedMatch.id;
      await choosePrefs(A, B, 'first', 'second', true);
      assert.strictEqual(A.App.timedSide, 'A');
      assert.strictEqual(B.App.timedSide, 'B');
      // 用 API 快速走到第 5 步（B 选）：0 A禁 1 B禁 2 A禁 3 B禁 4 A选
      const names = ACTIVE_ROSTER.slice(0, 5);
      await playStepsApi(s, roomId, 0, 4, names);
      await waitFor(function () { return A.App.draft.history.length === 5 && B.App.draft.history.length === 5; }, 'clients sync to step5', 6000);
      await waitFor(function () { return A.App.timedClock.stepIndex === 5 && B.App.timedClock.stepIndex === 5; }, 'timer at step5', 3000);
      assert.strictEqual(DRAFT_ACTIONS[5].side, 'B');
      assert.strictEqual(DRAFT_ACTIONS[6].side, 'B');
      await waitFor(function () { return B.App._timedCanAct(); }, 'B can act on step5', 3000);
      await waitFor(function () { return A.App._timedCanAct() === false && A.poolEnabledNames().length === 0; }, 'A disabled step5', 2000);
      const seq5 = B.App.timedClock.seq;
      const rem5 = B.App._timedRemainingMs();
      assert.ok(rem5 > 0 && rem5 <= 4000, 'step5 remaining in range: ' + rem5);
      // B 手动落子第 5 步
      const bName5 = B.clickEnabledPool(names);
      await waitFor(function () { return B.App.draft.history.length === 6 && B.App.timedClock.stepIndex === 6; }, 'B step6 local', 3000);
      const seq6 = B.App.timedClock.seq;
      assert.ok(seq6 > seq5, 'new step must get new timer seq: ' + seq5 + ' -> ' + seq6);
      assert.ok(B.App.timedClock.baseRemainingMs >= 3600 && B.App.timedClock.baseRemainingMs <= 4000,
        'step6 must be fresh full duration: ' + B.App.timedClock.baseRemainingMs);
      assert.strictEqual(B.App.timedPending, false);
      // 对手 A 也会看到 step6 的新 timer
      await waitFor(function () { return A.App.draft.history.length === 6 && A.App.timedClock.stepIndex === 6; }, 'A sync step6', 4000);
      assert.strictEqual(A.App.timedClock.seq, seq6, 'both clients share same timer seq');
      assert.ok(A.App.timedClock.baseRemainingMs >= 3000, 'A sees fresh step6 timer: ' + A.App.timedClock.baseRemainingMs);
      assert.ok(A.timerText().indexOf('剩余') === 0 && B.timerText().indexOf('剩余') === 0);
      // 等一会让 step6 计时流逝，再让同一个 B 连续落第 6 步
      const rem6a = B.App._timedRemainingMs();
      await sleep(420);
      const rem6Before = B.App._timedRemainingMs();
      assert.ok(rem6Before < rem6a - 200, 'step6 timer ticking down: ' + rem6a + ' -> ' + rem6Before);
      const bName6 = B.clickEnabledPool([bName5]);
      await waitFor(function () { return B.App.draft.history.length === 7 && B.App.timedClock.stepIndex === 7; }, 'B step7 local', 3000);
      const seq7 = B.App.timedClock.seq;
      assert.ok(seq7 > seq6, 'consecutive same-side step gets independent new seq: ' + seq6 + ' -> ' + seq7);
      assert.ok(B.App.timedClock.baseRemainingMs >= 3600, 'step7 fresh duration (not 2x or leftover): ' + B.App.timedClock.baseRemainingMs);
      assert.ok(B.App.timedClock.baseRemainingMs <= 4000);
      await waitFor(function () { return A.App.draft.history.length === 7 && A.App.timedClock.stepIndex === 7; }, 'A sync step7', 4000);
      assert.strictEqual(A.App.timedClock.seq, seq7);
      assert.strictEqual(A.App.timedClock.stepIndex, 7);
      assert.ok(A.timerText().indexOf('剩余') === 0);
      // 第 7 步是 A 的回合：错误回合点击/非法点击不重置计时
      assert.strictEqual(DRAFT_ACTIONS[7].side, 'A');
      await waitFor(function () { return A.App._timedCanAct(); }, 'A can act on step7', 3000);
      const seqBefore = A.App.timedClock.seq;
      const baseBefore = A.App.timedClock.baseRemainingMs;
      const remBefore = A.App._timedRemainingMs();
      const aMovesBefore = A.moveRequests().length;
      const bMovesBefore = B.moveRequests().length;
      const unusedForB = ACTIVE_ROSTER.find(function (n) { return !A.App.draft.used.has(n); });
      assert.strictEqual(B.App.timedMove(unusedForB), false, 'wrong side cannot move');
      assert.strictEqual(B.App.humanMove(unusedForB), false, 'wrong side pool click ignored');
      assert.strictEqual(A.App.timedMove(A.App.draft.history[0].name), false, 'used char rejected');
      assert.strictEqual(A.App.timedMove('不存在的角色'), false, 'unknown char rejected');
      await sleep(320);
      assert.strictEqual(A.moveRequests().length, aMovesBefore, 'invalid clicks must not POST /move');
      assert.strictEqual(B.moveRequests().length, bMovesBefore, 'wrong-turn clicks must not POST /move');
      assert.strictEqual(A.App.timedClock.seq, seqBefore, 'invalid ops must not reset timer seq');
      assert.ok(A.App.timedClock.baseRemainingMs <= baseBefore + 60,
        'timer must not reset to full: ' + baseBefore + ' -> ' + A.App.timedClock.baseRemainingMs);
      const remAfter = A.App._timedRemainingMs();
      assert.ok(remAfter < remBefore - 150, 'timer keeps running after invalid ops: ' + remBefore + ' -> ' + remAfter);
      assert.strictEqual(A.App.draft.history.length, 7, 'draft unchanged');
      assert.strictEqual(B.App.draft.history.length, 7, 'B draft unchanged');
      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally {
      closeAll(A, B);
    }
  });
});

// =====================================================================================
// 4. 倒计时到 0 → 等待自动落子/禁用角色池；超时自动落子双方同步、日志标注、连续多步不重复不跳步
// =====================================================================================
test('UI④：倒计时到 0 显示等待自动落子并禁用池；超时自动落子双方同步/带标记/日志标注；连续多步不重复不跳步', async function () {
  await usingServer({ turn: 1000, grace: 350, ttl: 20, worker: 0.03, picks: ['白芷', '维里奈'] }, async function (s) {
    let A = null, B = null;
    try {
      [A, B] = await startTimedPair(s, 'ui4-a', '甲', 'ui4-b', '乙');
      const roomId = A.App.timedMatch.id;
      await choosePrefs(A, B, 'first', 'second', true);
      await waitPlaying(A, 'A playing');
      await waitPlaying(B, 'B playing');
      // 初始 timer 约 1000ms（短时长），双方可见；倒计时未到 0 前不本地落子
      assertClockForStep(A, 0, 1, 'A initial');
      assertClockForStep(B, 0, 1, 'B initial');
      const seq0 = A.App.timedClock.seq;
      assert.strictEqual(B.App.timedClock.seq, seq0);
      assert.ok(A.App.timedClock.baseRemainingMs <= 1000 && A.App.timedClock.baseRemainingMs > 0);
      assert.strictEqual(A.document.getElementById('timed-timer').classList.contains('warn'), true, 'short turn always within last 5s');
      assert.strictEqual(A.moveRequests().length, 0);
      assert.strictEqual(B.moveRequests().length, 0);

      // 到 0：显示「时间到，等待自动落子…」并禁用角色池，不本地落子/判负
      await waitFor(function () {
        return A.document.getElementById('timed-timer-text').textContent.indexOf('时间到，等待自动落子') !== -1 &&
          B.document.getElementById('timed-timer-text').textContent.indexOf('时间到，等待自动落子') !== -1 &&
          A.App.timedClock.expired === true && B.App.timedClock.expired === true;
      }, 'both show expired wait text', 4000);
      assert.strictEqual(A.poolEnabledNames().length, 0, 'A pool disabled at 0');
      assert.strictEqual(B.poolEnabledNames().length, 0, 'B pool disabled at 0');
      assert.ok(/时间到，等待自动落子/.test(A.document.getElementById('timed-timer').textContent));
      assert.ok(A.document.getElementById('timed-timer').classList.contains('expired'));
      assert.strictEqual(A.moveRequests().length, 0, 'client must not locally move on timeout');
      assert.strictEqual(B.moveRequests().length, 0, 'client must not locally move on timeout');
      // 服务器超时自动落子经轮询同步到双方
      await waitFor(function () {
        return A.App.draft.history.length >= 1 && B.App.draft.history.length >= 1 &&
          A.App.timedMatch.moves.length >= 1 && B.App.timedMatch.moves.length >= 1;
      }, 'auto move synced to both', 8000);
      const auto0A = A.App.timedMatch.moves[0];
      const auto0B = B.App.timedMatch.moves[0];
      assert.strictEqual(auto0A.auto, true);
      assert.strictEqual(auto0A.timeout, true);
      assert.strictEqual(auto0A.step, 0);
      assert.strictEqual(auto0A.side, 'A');
      assert.strictEqual(auto0A.name, '白芷');
      assert.strictEqual(auto0B.name, '白芷');
      assert.strictEqual(A.App.draft.history[0].name, '白芷');
      assert.strictEqual(B.App.draft.history[0].name, '白芷');
      // 日志标注（超时自动）
      assert.ok(/超时自动/.test(A.document.getElementById('draft-log').textContent), 'A log annotated: ' + A.document.getElementById('draft-log').textContent);
      assert.ok(/超时自动/.test(B.document.getElementById('draft-log').textContent), 'B log annotated');
      // 进入下一步：新 timer（stepIndex=1, 新 seq, 满时长），双方可见
      await waitFor(function () {
        return A.App.timedClock && A.App.timedClock.stepIndex >= 1 && B.App.timedClock && B.App.timedClock.stepIndex >= 1;
      }, 'new timer after auto step0', 4000);
      const seq1 = A.App.timedClock.seq;
      assert.ok(seq1 > seq0, 'auto move creates new timer seq');
      assert.strictEqual(B.App.timedClock.seq, seq1);
      assert.ok(A.App.timedClock.baseRemainingMs <= 1000 && A.App.timedClock.baseRemainingMs > 0, 'step1 fresh duration: ' + A.App.timedClock.baseRemainingMs);
      // step1 是 B 的回合：B 新 timer 解禁，A 禁用
      assert.strictEqual(DRAFT_ACTIONS[1].side, 'B');
      await waitFor(function () { return B.App._timedCanAct(); }, 'B unlocked on step1', 3000);
      assert.ok(B.poolEnabledNames().length > 0, 'B pool enabled on step1');
      assert.strictEqual(A.poolEnabledNames().length, 0, 'A pool disabled on step1');
      assert.strictEqual(A.document.getElementById('timed-timer-text').textContent.indexOf('时间到'), -1, 'timer text back to countdown');

      // 连续超时推进第二步：不重复、不跳步
      await waitFor(function () {
        return A.App.draft.history.length >= 2 && B.App.draft.history.length >= 2 &&
          A.App.timedMatch.moves.length >= 2 && B.App.timedMatch.moves.length >= 2;
      }, 'second auto move synced', 8000);
      const m = A.App.timedMatch.moves;
      assert.strictEqual(m.length, 2, 'exactly two auto moves');
      assert.strictEqual(m[1].auto, true);
      assert.strictEqual(m[1].timeout, true);
      assert.strictEqual(m[1].step, 1);
      assert.strictEqual(m[1].side, 'B');
      assert.strictEqual(m[1].name, '维里奈', 'fixed pick used for step1');
      assert.notStrictEqual(m[1].name, m[0].name, 'no repeat');
      assert.strictEqual(A.App.draft.history.map(function (h) { return h.name; }).join(','), '白芷,维里奈');
      assert.strictEqual(B.App.draft.history.map(function (h) { return h.name; }).join(','), '白芷,维里奈');
      assert.strictEqual(A.App.draft.history[1].side, 'B');
      assert.strictEqual(A.App.draft.history[1].action, 'ban');
      // step2 是 A 的回合：A 再次按新 timer 解禁
      assert.strictEqual(DRAFT_ACTIONS[2].side, 'A');
      await waitFor(function () {
        return A.App.timedClock && A.App.timedClock.stepIndex === 2 && A.App._timedCanAct();
      }, 'A unlocked on step2', 4000);
      assert.ok(A.App.timedClock.seq > seq1, 'each auto step gets new seq');
      assert.ok(A.poolEnabledNames().length > 0, 'A pool re-enabled after auto steps');
      assert.strictEqual(B.poolEnabledNames().length, 0, 'B pool disabled on step2');
      assert.strictEqual(A.moveRequests().length, 0, 'no manual move posted');
      assert.strictEqual(B.moveRequests().length, 0, 'no manual move posted');
      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally {
      closeAll(A, B);
    }
  });
});

// =====================================================================================
// 5. 宽限内点击成功；超宽限点击被拒并 resync；旧轮询响应不覆盖新 state
// =====================================================================================
test('UI⑤：宽限内到达的手动落子成功；超宽限被拒→回滚+resync 自动落子并提示；旧轮询快照不覆盖新 state', async function () {
  await usingServer({ turn: 1800, grace: 400, ttl: 20, worker: 0.03, picks: ['白芷'] }, async function (s) {
    let A = null, B = null;
    try {
      [A, B] = await startTimedPair(s, 'ui5-a', '甲', 'ui5-b', '乙');
      const roomId = A.App.timedMatch.id;
      await choosePrefs(A, B, 'first', 'second', true);
      await waitPlaying(A, 'A playing');
      await waitPlaying(B, 'B playing');
      assert.strictEqual(DRAFT_ACTIONS[0].side, 'A');
      await waitFor(function () { return A.App._timedCanAct(); }, 'A can act step0', 3000);
      const seq0 = A.App.timedClock.seq;

      // ---- 宽限内：点击发生在 deadline 前，但请求延迟到 deadline 之后、deadline+grace 之前到达 ----
      let delayWithin = 0;
      A.interceptOnce(function (info) {
        return info.method === 'POST' && /^\/api\/timed\/[^/]+\/move(\?|$)/.test(info.path);
      }, function (info, real) {
        return new Promise(function (resolve) {
          setTimeout(function () { resolve(real()); }, delayWithin);
        });
      });
      const remBeforeClick = A.App._timedRemainingMs();
      delayWithin = Math.max(100, Math.round(remBeforeClick + 150)); // 到达时在 deadline 之后 ~150ms（< grace 400）
      const name0 = A.clickEnabledPool(['白芷']);
      // 点击后计时仍在走、不重置；在途期间不能再次落子
      assert.strictEqual(A.App.timedPending, true, 'pending while move in flight');
      assert.strictEqual(A.App.timedClock.seq, seq0, 'click must not reset local timer');
      const remAfterClick = A.App._timedRemainingMs();
      await sleep(120);
      assert.strictEqual(A.App.timedClock.seq, seq0, 'pending polls/ticks must not reset timer');
      assert.ok(A.App._timedRemainingMs() < remAfterClick, 'timer keeps counting while pending');
      assert.strictEqual(A.App._timedCanAct(), false, 'cannot act while pending');
      await waitFor(function () {
        return A.App.draft.history.length === 1 && A.App.timedPending === false &&
          A.App.timedClock.stepIndex === 1 && A.App.timedClock.seq > seq0;
      }, 'within-grace manual move accepted', 6000);
      assert.strictEqual(A.App.draft.history[0].name, name0, 'manual move accepted, not auto');
      assert.strictEqual(A.App.timedMatch.moves[0].name, name0);
      assert.ok(!A.App.timedMatch.moves[0].auto && !A.App.timedMatch.moves[0].timeout, 'manual move has no auto flag');
      assert.ok(A.App.timedClock.baseRemainingMs >= 1500, 'next step gets fresh timer: ' + A.App.timedClock.baseRemainingMs);
      const g1 = await timedGet(s, roomId, 'ui5-a');
      assert.strictEqual(g1.data.moves.length, 1);
      assert.strictEqual(g1.data.moves[0].name, name0);
      assert.ok(!g1.data.moves[0].auto);
      assert.strictEqual(A.document.getElementById('save-status').textContent, '', 'no error on accepted move');
      await waitFor(function () { return B.App.draft.history.length === 1 && B.App.timedClock.stepIndex === 1; }, 'B sync manual step0', 5000);
      assert.strictEqual(B.App.draft.history[0].name, name0);
      // 抓取 step1 旧快照（moves=1, seq 较低），稍后用于注入轮询竞态
      const staleSnap = (await timedGet(s, roomId, 'ui5-a')).data;
      assert.strictEqual(staleSnap.moves.length, 1);
      const seqStale = staleSnap.timer.seq;

      // ---- 超宽限：点击后在途，服务器先超时自动落子，迟到请求被拒 → 回滚 + resync 最新 state ----
      await waitFor(function () { return B.App._timedCanAct(); }, 'B can act step1', 4000);
      const seq1 = B.App.timedClock.seq;
      assert.ok(seq1 > seq0);
      let delayBeyond = 0;
      B.interceptOnce(function (info) {
        return info.method === 'POST' && /^\/api\/timed\/[^/]+\/move(\?|$)/.test(info.path);
      }, function (info, real) {
        return new Promise(function (resolve) {
          setTimeout(function () { resolve(real()); }, delayBeyond);
        });
      });
      const remB1 = B.App._timedRemainingMs();
      delayBeyond = Math.max(200, Math.round(remB1 + 400 + 500)); // 到达时在 deadline+grace 之后 ~500ms
      const name1 = B.clickEnabledPool(['白芷', name0]);
      assert.strictEqual(B.App.timedPending, true);
      assert.strictEqual(B.App.timedClock.seq, seq1, 'click must not reset timer');
      const remB1Start = B.App._timedRemainingMs();
      await sleep(350);
      assert.strictEqual(B.App.timedClock.seq, seq1, 'pending: polls must not reset timer');
      assert.ok(B.App._timedRemainingMs() < remB1Start, 'timer keeps running while pending');
      assert.strictEqual(B.App._timedCanAct(), false);

      await waitFor(function () {
        return B.App.timedPending === false && B.App.draft.history.length === 2 &&
          B.App.timedMatch.moves.length === 2 && !!(B.App.timedMatch.moves[1] && B.App.timedMatch.moves[1].auto);
      }, 'beyond-grace rejected & resynced to auto state', 8000);
      const bm = B.App.timedMatch.moves;
      assert.strictEqual(bm[0].name, name0);
      assert.strictEqual(bm[1].auto, true);
      assert.strictEqual(bm[1].timeout, true);
      assert.strictEqual(bm[1].step, 1);
      assert.strictEqual(bm[1].side, 'B');
      assert.strictEqual(bm[1].name, '白芷', 'auto pick from patched _timed_pick_random');
      assert.notStrictEqual(name1, '白芷');
      assert.strictEqual(B.App.draft.history.length, 2, 'optimistic click rolled back, server move kept');
      assert.strictEqual(B.App.draft.history[1].name, '白芷', 'draft follows server auto move, not optimistic click');
      assert.ok(B.App.draft.history.every(function (h) { return h.name !== name1; }), 'optimistic clicked name removed');
      assert.ok(/超时|自动落子/.test(B.document.getElementById('save-status').textContent),
        'error hint mentions timeout/auto: ' + B.document.getElementById('save-status').textContent);
      assert.ok(/超时自动/.test(B.document.getElementById('draft-log').textContent), 'B log annotated auto');
      const seq2 = B.App.timedClock.seq;
      assert.ok(seq2 > seq1, 'auto step creates new timer seq');
      assert.strictEqual(B.App.timedClock.stepIndex, 2, 'clock moved to step2');
      assert.ok(B.App.timedClock.baseRemainingMs > 0 && B.App.timedClock.baseRemainingMs <= 1800);
      const g2 = await timedGet(s, roomId, 'ui5-a');
      assert.strictEqual(g2.data.moves.length, 2, 'server has exactly 2 moves (no duplicate)');
      assert.strictEqual(g2.data.moves[1].name, '白芷');
      assert.ok(!g2.data.moves.some(function (mv) { return mv.name === name1; }), 'rejected click never stored');

      // A 轮询同步到 step2，并处于 A 的回合（step2 A ban）
      await waitFor(function () {
        return A.App.draft.history.length === 2 && A.App.timedMatch.moves.length === 2 &&
          A.App.timedClock && A.App.timedClock.stepIndex === 2;
      }, 'A sync auto step1', 6000);
      assert.strictEqual(A.App.timedClock.seq, seq2);
      await waitFor(function () { return A.App._timedCanAct(); }, 'A can act step2', 3000);
      assert.ok(/超时自动/.test(A.document.getElementById('draft-log').textContent), 'A log annotated auto');

      // ---- 旧轮询响应竞态：注入 step1 的旧快照（moves=1, seq 更小），不得覆盖新 state ----
      let staleServed = false;
      A.interceptOnce(function (info) {
        return info.method === 'GET' && /^\/api\/timed\/[^/]+\?/.test(info.path);
      }, function () {
        staleServed = true;
        return A.fakeRes(200, staleSnap);
      });
      await waitFor(function () { return staleServed; }, 'stale poll response served', 3000);
      await sleep(80);
      assert.strictEqual(A.App.draft.history.length, 2, 'stale poll must not revert draft');
      assert.strictEqual(A.App.timedMatch.moves.length, 2, 'stale poll must not revert timedMatch');
      assert.strictEqual(A.App.timedClock.stepIndex, 2, 'stale poll must not revert clock step');
      assert.strictEqual(A.App.timedClock.seq, seq2, 'stale poll must not revert timer seq');
      assert.ok(seqStale < seq2, 'sanity: injected snapshot is older');
      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally {
      closeAll(A, B);
    }
  });
});

// =====================================================================================
// 5b. 延迟的落子成功响应被后续轮询（自动落子）超越：旧响应不得覆盖新 state
// =====================================================================================
test('UI⑤b：落子成功响应延迟到达（期间后续步已超时自动）→旧响应不覆盖新 state，回滚/推进以服务器为准', async function () {
  await usingServer({ turn: 1200, grace: 250, ttl: 20, worker: 0.03, picks: ['白芷'] }, async function (s) {
    let A = null, B = null;
    try {
      [A, B] = await startTimedPair(s, 'ui5b-a', '甲', 'ui5b-b', '乙');
      const roomId = A.App.timedMatch.id;
      await choosePrefs(A, B, 'first', 'second', true);
      await waitPlaying(A, 'A playing');
      await waitPlaying(B, 'B playing');
      await waitFor(function () { return A.App._timedCanAct(); }, 'A can act step0', 3000);
      const seq0 = A.App.timedClock.seq;
      let serverProcessed = false;
      A.interceptOnce(function (info) {
        return info.method === 'POST' && /^\/api\/timed\/[^/]+\/move(\?|$)/.test(info.path);
      }, function (info, real) {
        // 立即让服务器处理并生效，但把响应扣住 1700ms 再交给客户端；
        // 期间第 1 步会超时自动落子，轮询会把客户端推进到第 2 步的新 timer。
        return real().then(function (res) {
          serverProcessed = true;
          return new Promise(function (resolve) { setTimeout(function () { resolve(res); }, 1700); });
        });
      });
      const name0 = A.clickEnabledPool(['白芷']);
      await waitFor(function () { return serverProcessed; }, 'server processed manual move', 3000);
      assert.strictEqual(A.App.timedPending, true, 'client still waiting for held response');
      // 轮询先把客户端推进到服务器最新状态（step0 手动 + step1 超时自动 → step2 新 timer）
      await waitFor(function () {
        return A.App.timedMatch && A.App.timedMatch.moves.length === 2 &&
          A.App.draft.history.length === 2 && A.App.timedClock && A.App.timedClock.stepIndex === 2;
      }, 'poll advances client ahead of held response', 6000);
      const seq2 = A.App.timedClock.seq;
      assert.ok(seq2 > seq0);
      assert.ok(A.App.timedMatch.moves[0].name === name0 && !A.App.timedMatch.moves[0].auto);
      assert.strictEqual(A.App.timedMatch.moves[1].name, '白芷');
      assert.strictEqual(A.App.timedMatch.moves[1].auto, true);
      // 等被扣住的旧响应到达：不能把 draft/timer 退回第 1 步
      await waitFor(function () { return A.App.timedPending === false; }, 'held response finally arrives', 5000);
      await sleep(100);
      assert.strictEqual(A.App.draft.history.length, 2, 'old move response must not roll back draft');
      assert.strictEqual(A.App.draft.history[0].name, name0);
      assert.strictEqual(A.App.draft.history[1].name, '白芷');
      assert.strictEqual(A.App.timedMatch.moves.length, 2, 'timedMatch stays at newest server state');
      assert.strictEqual(A.App.timedClock.stepIndex, 2, 'clock stays at step2');
      assert.strictEqual(A.App.timedClock.seq, seq2, 'newer timer seq preserved');
      assert.ok(A.App.timedClock.seq > seq0);
      assert.ok(A.App._timedCanAct(), 'A can act on step2 with remaining time');
      assert.ok(A.poolEnabledNames().length > 0);
      const g = await timedGet(s, roomId, 'ui5b-a');
      assert.strictEqual(g.data.moves.length, 2);
      assert.strictEqual(g.data.timer.stepIndex, 2);
      await waitFor(function () {
        return B.App.draft.history.length === 2 && B.App.timedClock && B.App.timedClock.stepIndex === 2;
      }, 'B also at step2', 5000);
      assert.strictEqual(B.App.timedClock.seq, seq2);
      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally {
      closeAll(A, B);
    }
  });
});

// =====================================================================================
// 6a. 撤回后双方看到新满时长计时且旧 timer 不残留；重开回到第 0 步新计时（含确认取消）
// =====================================================================================
test('UI⑥a：撤回→双方看到新满时长计时且旧 timer 不再触发；重开→回到第 0 步新计时（确认取消不重置）', async function () {
  await usingServer({ turn: 3200, grace: 400, ttl: 20, worker: 0.03 }, async function (s) {
    let A = null, B = null;
    try {
      [A, B] = await startTimedPair(s, 'ui6a-a', '甲', 'ui6a-b', '乙');
      const roomId = A.App.timedMatch.id;
      await choosePrefs(A, B, 'first', 'second', true);
      // API 打 0(A禁) 1(B禁) 2(A禁)，第 3 步轮到 B
      const names = ACTIVE_ROSTER.slice(0, 5);
      await playStepsApi(s, roomId, 0, 2, names);
      await waitFor(function () { return A.App.draft.history.length === 3 && B.App.draft.history.length === 3; }, 'sync step3', 6000);
      await waitFor(function () { return B.App._timedCanAct(); }, 'B can act step3', 3000);
      const bName = B.clickEnabledPool(names);
      await waitFor(function () { return B.App.draft.history.length === 4 && A.App.draft.history.length === 4; }, 'step4 synced', 6000);
      await waitFor(function () { return A.App.timedClock.stepIndex === 4 && B.App.timedClock.stepIndex === 4; }, 'clocks step4', 3000);
      const seqStep4 = A.App.timedClock.seq;
      // 让第 4 步旧 timer 流逝一部分后 A 撤回（A 的最后一手在第 2 步，撤回会回到第 2 步）
      await sleep(800);
      const oldRemaining = A.App._timedRemainingMs();
      assert.ok(oldRemaining > 1800 && oldRemaining < 3000, 'old step4 remaining before undo: ' + oldRemaining);
      assert.ok(A.App.draft.history.some(function (h) { return h.side === 'A'; }));
      A.document.getElementById('btn-undo-draft').click();
      await waitFor(function () {
        return A.App.draft.history.length === 2 && A.App.timedClock.stepIndex === 2 &&
          A.App.timedClock.seq > seqStep4 && A.App.timedPending === false;
      }, 'A undo applied', 4000);
      const seqUndo = A.App.timedClock.seq;
      assert.ok(seqUndo > seqStep4, 'undo gives new timer seq');
      assert.ok(A.App.timedClock.baseRemainingMs >= 3000, 'undo resets to fresh full timer: ' + A.App.timedClock.baseRemainingMs);
      assert.strictEqual(A.App.draft.history.length, 2);
      assert.strictEqual(DRAFT_ACTIONS[2].side, 'A');
      await waitFor(function () { return A.App._timedCanAct(); }, 'A can act step2 after undo', 2000);
      assert.ok(A.poolEnabledNames().length > 0, 'A pool re-enabled after undo');
      // 对手 B 也看到新 timer（同一 seq / 新满时长，非旧剩余）
      await waitFor(function () {
        return B.App.draft.history.length === 2 && B.App.timedClock.stepIndex === 2 &&
          B.App.timedClock.seq === seqUndo;
      }, 'B sync undo', 4000);
      assert.ok(B.App.timedClock.baseRemainingMs >= 2500, 'B sees fresh timer after undo: ' + B.App.timedClock.baseRemainingMs);
      assert.ok(/剩余 [234] 秒/.test(A.timerText()), A.timerText());
      assert.ok(/剩余 [234] 秒/.test(B.timerText()), B.timerText());
      // 等过旧 timer 原本会到期的时间（旧剩余 oldRemaining ≈ 2200~2800），确认旧 timer 不会残留触发
      // 新 timer 有 3200ms；等待 oldRemaining 稍多一点点后仍应有效
      const waitOld = Math.min(2600, Math.round(oldRemaining) + 120);
      await sleep(waitOld);
      assert.strictEqual(A.App.draft.history.length, 2, 'old timer must not trigger any move');
      assert.strictEqual(A.App.timedMatch.moves.length, 2);
      assert.strictEqual(A.App.timedMatch.moves.length, 2);
      assert.ok(A.App.timedMatch.moves.every(function (mv) { return !mv.auto && !mv.timeout; }), 'no auto move from stale timer');
      assert.strictEqual(A.App.timedClock.seq, seqUndo, 'clock seq remains undo timer');
      assert.ok(A.App._timedCanAct(), 'new timer still valid (not expired by old timer)');
      assert.ok(A.poolEnabledNames().length > 0, 'pool still enabled under new timer');
      const srv1 = await timedGet(s, roomId, 'ui6a-a');
      assert.strictEqual(srv1.data.moves.length, 2);
      assert.ok(srv1.data.moves.every(function (mv) { return !mv.auto; }));
      assert.strictEqual(srv1.data.timer.stepIndex, 2);

      // 重开：先取消确认 → 无请求、不改状态/计时
      A.setConfirm(false);
      const restartPostsBefore = A.localEntries('POST', '/api/timed/' + roomId + '/restart').length;
      const seqBeforeCancel = A.App.timedClock.seq;
      A.document.getElementById('btn-restart-draft').click();
      await sleep(120);
      assert.strictEqual(A.localEntries('POST', '/api/timed/' + roomId + '/restart').length, restartPostsBefore, 'cancel confirm must not POST restart');
      assert.strictEqual(A.App.draft.history.length, 2, 'cancel confirm keeps draft');
      assert.strictEqual(A.App.timedClock.seq, seqBeforeCancel, 'cancel confirm does not reset timer');
      assert.ok(A.confirmMsgs.some(function (m) { return /重开/.test(m); }), 'restart uses confirm');
      // 确认重开 → 回到第 0 步、新满时长 timer
      A.setConfirm(true);
      A.document.getElementById('btn-restart-draft').click();
      await waitFor(function () {
        return A.App.draft.history.length === 0 && A.App.timedClock.stepIndex === 0 &&
          A.App.timedClock.seq > seqUndo && A.App.timedPending === false;
      }, 'A restart applied', 4000);
      const seqRestart = A.App.timedClock.seq;
      assert.ok(seqRestart > seqUndo, 'restart new seq');
      assert.ok(A.App.timedClock.baseRemainingMs >= 3000, 'restart fresh full timer: ' + A.App.timedClock.baseRemainingMs);
      assert.strictEqual(DRAFT_ACTIONS[0].side, 'A');
      await waitFor(function () { return A.App._timedCanAct(); }, 'A can act step0 after restart', 2000);
      await waitFor(function () {
        return B.App.draft.history.length === 0 && B.App.timedClock.stepIndex === 0 && B.App.timedClock.seq === seqRestart;
      }, 'B sync restart', 4000);
      assert.ok(B.App.timedClock.baseRemainingMs >= 2500, 'B sees fresh timer after restart: ' + B.App.timedClock.baseRemainingMs);
      assert.strictEqual(B.App.draft.history.length, 0);
      const srv2 = await timedGet(s, roomId, 'ui6a-a');
      assert.strictEqual(srv2.data.moves.length, 0);
      assert.strictEqual(srv2.data.timer.stepIndex, 0);
      assert.strictEqual(srv2.data.timer.seq, seqRestart);
      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally {
      closeAll(A, B);
    }
  });
});

// =====================================================================================
// 6b. 撤回/重开 与 超时自动落子 竞态
// =====================================================================================
test('UI⑥b：超时自动落子后撤回/重开被拒绝并提示，自动落子保留不被抹掉', async function () {
  await usingServer({ turn: 2400, grace: 300, ttl: 20, worker: 0.03, picks: ['白芷', '维里奈'] }, async function (s) {
    let A = null, B = null;
    try {
      [A, B] = await startTimedPair(s, 'ui6b-a', '甲', 'ui6b-b', '乙');
      const roomId = A.App.timedMatch.id;
      await choosePrefs(A, B, 'first', 'second', true);
      const manualName = ACTIVE_ROSTER.find(function (n) { return n !== '白芷' && n !== '维里奈'; });
      const r0 = await timedMoveApi(s, roomId, 0, manualName);
      assert.strictEqual(r0.status, 200, r0.text);
      await waitFor(function () {
        return A.App.draft.history.length === 1 && A.App.timedClock && A.App.timedClock.stepIndex === 1;
      }, 'A sync step1', 4000);
      // 等第 1 步越过 deadline+grace，让服务端自动落子
      const g = await timedGet(s, roomId, 'ui6b-a');
      await sleep(g.data.timer.remainingMs + 300 + 180);
      await waitFor(function () {
        return A.App.timedMatch && A.App.timedMatch.moves.length === 2 &&
          A.App.timedMatch.moves[1] && A.App.timedMatch.moves[1].auto === true &&
          A.App.timedPending === false && A.App.timedClock && A.App.timedClock.stepIndex === 2;
      }, 'auto step1 synced to A', 5000);
      const seqAfterAuto = A.App.timedClock.seq;
      assert.strictEqual(A.App.timedMatch.moves[1].name, '白芷');
      // 超时自动落子后撤回：应被服务端拒绝，客户端提示并保留自动落子
      A.setConfirm(true);
      const undoOk = A.App.timedUndo();
      assert.strictEqual(undoOk, true, 'timedUndo still sends request');
      await waitFor(function () {
        const st = A.document.getElementById('save-status').textContent;
        return A.App.timedPending === false && /撤回失败.*超时自动落子不可撤回/.test(st);
      }, 'undo rejected after timeout auto', 4000);
      assert.strictEqual(A.App.timedMatch.moves.length, 2, 'auto move must not be undone');
      assert.strictEqual(A.App.timedMatch.moves[1].auto, true);
      assert.strictEqual(A.App.draft.history.length, 2);
      assert.strictEqual(A.App.timedClock.stepIndex, 2);
      // 超时自动落子后重开：按钮直接禁用（服务端同样拒绝），状态不变
      const seqBeforeRestart = A.App.timedClock.seq;
      const restartBtn = A.document.getElementById('btn-restart-draft');
      assert.strictEqual(restartBtn.disabled, true, 'restart button disabled after timeout auto');
      const restartPostsBefore = A.localEntries('POST', '/api/timed/' + roomId + '/restart').length;
      restartBtn.click();
      await sleep(120);
      assert.strictEqual(A.localEntries('POST', '/api/timed/' + roomId + '/restart').length, restartPostsBefore, 'disabled restart must not POST');
      assert.strictEqual(A.App.timedMatch.moves.length, 2, 'restart must not erase auto move');
      assert.strictEqual(A.App.timedMatch.moves[1].auto, true);
      assert.strictEqual(A.App.draft.history.length, 2);
      assert.strictEqual(A.App.timedClock.seq, seqBeforeRestart);
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
    } finally {
      closeAll(A, B);
    }
  });
});

// =====================================================================================
// 7a. 第 26 步超时自动完成 → 双方结果页 / finish 映射胜场 / 保存记录
// =====================================================================================
test('UI⑦a：第 26 步超时自动完成→双方结果页、/finish 胜场映射（users.json 只记一次）、保存/展示记录', async function () {
  const picksList = ACTIVE_ROSTER.slice(0, 26);
  const manualNames = ACTIVE_ROSTER.filter(function (n) { return picksList.indexOf(n) < 0; }).slice(0, 25);
  assert.strictEqual(manualNames.length, 25, 'need 25 manual names outside fixed picks');
  await usingServer({ turn: 1600, grace: 300, ttl: 30, worker: 0.03, picks: picksList }, async function (s) {
    let A = null, B = null;
    try {
      [A, B] = await startTimedPair(s, 'ui7a-a', '甲', 'ui7a-b', '乙');
      const roomId = A.App.timedMatch.id;
      await choosePrefs(A, B, 'first', 'second', true);
      assert.strictEqual(A.App.timedSide, 'A');
      assert.strictEqual(B.App.timedSide, 'B');
      // 快速用 API 打完前 25 步（0..24），留下第 26 步（index 25，B 选）给超时自动
      for (let i = 0; i < 25; i++) {
        const r = await timedMoveApi(s, roomId, i, manualNames[i]);
        assert.strictEqual(r.status, 200, 'pre-step ' + i + ' failed: ' + r.text);
      }
      assert.strictEqual(DRAFT_ACTIONS[25].side, 'B');
      await waitFor(function () {
        return A.App.draft.history.length === 25 && B.App.draft.history.length === 25 &&
          A.App.timedClock && A.App.timedClock.stepIndex === 25 && B.App.timedClock && B.App.timedClock.stepIndex === 25;
      }, 'clients sync 25 moves', 6000);
      assert.strictEqual(A.App.draft.finished, false);
      assert.strictEqual(A.App.mode, 'timedpvp');
      assert.ok(!A.timerHidden(), 'timer visible on step 26 before timeout');
      // 池：step25 B 的回合，B 可点；A 禁用；双方都不点，等超时自动完成
      await waitFor(function () { return B.App._timedCanAct(); }, 'B can act step25', 2000);
      assert.strictEqual(A.poolEnabledNames().length, 0);
      // 等双方进入结果页
      await waitFor(function () {
        return A.document.getElementById('result-panel').hidden === false &&
          B.document.getElementById('result-panel').hidden === false &&
          A.App.draft && A.App.draft.finished && B.App.draft.finished;
      }, 'both clients on result page', 12000);
      // 状态清理：timer 隐藏、clock 清理、close 按钮隐藏、timedMatch 清理（结果页靠 timedSide）
      for (const cl of [A, B]) {
        const Ap = cl.App;
        assert.strictEqual(Ap.mode, 'timedpvp');
        assert.strictEqual(Ap.draft.finished, true);
        assert.strictEqual(Ap.draft.history.length, 26);
        assert.strictEqual(cl.timerHidden(), true, 'timer hidden on result page');
        assert.strictEqual(Ap.timedClock, null);
        assert.strictEqual(Ap.timedTimer, null);
        assert.strictEqual(Ap.timedTickTimer, null);
        assert.strictEqual(Ap.timedMatch, null);
        assert.strictEqual(Ap.timedPending, false);
        assert.strictEqual(cl.document.getElementById('btn-close-match').hidden, true);
        assert.strictEqual(cl.document.getElementById('draft-panel').hidden, true);
        assert.strictEqual(cl.document.getElementById('result-panel').hidden, false);
      }
      // 第 26 步是超时自动落子（draft.history 只存角色名；auto 标记看服务端 moves）
      const lastA = A.App.draft.history[25];
      const lastB = B.App.draft.history[25];
      assert.strictEqual(lastA.side, 'B');
      assert.strictEqual(lastA.name, picksList[0]);
      assert.strictEqual(lastB.name, picksList[0]);
      // 结算后日志仍标注第 26 步为超时自动
      assert.ok(/超时自动/.test(A.document.getElementById('draft-log').textContent), 'final auto step annotated in log');
      assert.ok(/超时自动/.test(B.document.getElementById('draft-log').textContent), 'final auto step annotated in log (B)');
      // 结果页文案：限时对局 + 执掌边
      assert.ok(/线上限时 BP 对局/.test(A.document.getElementById('result-sub').textContent), A.document.getElementById('result-sub').textContent);
      assert.ok(/你执掌 A 方/.test(A.document.getElementById('result-sub').textContent));
      assert.ok(/线上限时 BP 对局/.test(B.document.getElementById('result-sub').textContent), B.document.getElementById('result-sub').textContent);
      assert.ok(/你执掌 B 方/.test(B.document.getElementById('result-sub').textContent));
      // 双方都调用了 /api/timed/{id}/finish
      await waitFor(function () {
        return A.localEntries('POST', '/api/timed/' + roomId + '/finish').length >= 1 &&
          B.localEntries('POST', '/api/timed/' + roomId + '/finish').length >= 1;
      }, 'both clients posted finish', 4000);
      // 服务端 state：finished/winner/timer=null/moves 第26步带 auto/timeout
      const finalState = await waitFor(async function () {
        const r = await timedGet(s, roomId, 'ui7a-a');
        return r.status === 200 && r.data.finished && r.data.moves.length === 26 ? r.data : null;
      }, 'server finished state', 4000);
      assert.strictEqual(finalState.phase, 'finished');
      assert.strictEqual(finalState.timer, null);
      assert.strictEqual(finalState.moves[25].auto, true);
      assert.strictEqual(finalState.moves[25].timeout, true);
      assert.strictEqual(finalState.moves[25].step, 25);
      assert.strictEqual(finalState.moves[25].side, 'B');
      assert.strictEqual(finalState.moves[25].name, picksList[0]);
      const winnerSide = A.App.result.winnerSide;
      assert.strictEqual(B.App.result.winnerSide, winnerSide, 'both compute same winner');
      assert.strictEqual(finalState.winner, winnerSide, 'server winner mapped from finish');
      const winnerCid = finalState.sideOfA === winnerSide ? 'ui7a-a' : 'ui7a-b';
      const loserCid = winnerCid === 'ui7a-a' ? 'ui7a-b' : 'ui7a-a';
      await waitFor(function () {
        const u = readUsers(s);
        return u[winnerCid] && u[winnerCid].wins === 1 && u[loserCid] && u[loserCid].losses === 1;
      }, 'users.json win/loss recorded once', 4000);
      await sleep(150);
      const users = readUsers(s);
      assert.strictEqual(users[winnerCid].wins, 1, 'winner wins exactly once (both finish idempotent)');
      assert.strictEqual(users[winnerCid].losses || 0, 0);
      assert.strictEqual(users[loserCid].losses, 1, 'loser losses exactly once');
      assert.strictEqual(users[loserCid].wins || 0, 0);

      // 保存记录：mode/昵称/胜负与旧 online 一致体验
      A.document.getElementById('btn-save-record').click();
      const recs = A.App.storage.loadRecords();
      assert.strictEqual(recs.length, 1, 'record saved');
      const rec = recs[0];
      assert.strictEqual(rec.mode, 'timedpvp');
      assert.strictEqual(rec.playerA, '甲');
      assert.strictEqual(rec.playerB, '乙');
      assert.strictEqual(rec.humanSide, null);
      assert.strictEqual(rec.aiSide, null);
      assert.strictEqual(rec.winnerSide, winnerSide);
      assert.strictEqual(rec.history.length, 26);
      assert.strictEqual(rec.history[25].auto, true, 'saved history keeps auto marker');
      assert.strictEqual(rec.history[25].timeout, true, 'saved history keeps timeout marker');
      // BP 记录列表展示双方昵称
      A.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
      const listTxt = A.document.getElementById('records-list').textContent;
      assert.ok(listTxt.indexOf('甲 vs 乙') !== -1, 'record shows players: ' + listTxt.slice(0, 160));
      // 权重录入页记录选择器标注「线上限时BP」
      A.document.querySelector('#main-tabs .tab-btn[data-tab="weights"]').click();
      assert.ok(A.document.getElementById('trusted-record-picker').textContent.indexOf('线上限时BP') !== -1);
      // 再来一局：回到设置页并清理 timed 状态，旧 online 状态也为空
      A.document.getElementById('btn-new-game').click();
      assert.strictEqual(A.document.getElementById('setup-panel').hidden, false);
      assert.strictEqual(A.document.getElementById('result-panel').hidden, true);
      assert.strictEqual(A.App.mode, 'human');
      assert.strictEqual(A.App.timedMatch, null);
      // 再来一局后保存按钮与结果输入必须复位，保证下一局（含 online/timed）能够再次保存记录
      const saveBtn = A.document.getElementById('btn-save-record');
      assert.strictEqual(saveBtn.disabled, false, 'save button enabled after new game');
      assert.strictEqual(saveBtn.textContent, '保存 BP 记录', 'save button text reset after new game');
      assert.strictEqual(A.document.getElementById('manual-score-a').value, '');
      assert.strictEqual(A.document.getElementById('manual-score-b').value, '');
      assert.strictEqual(A.App.timedSide, null);
      assert.strictEqual(A.App.draft, null);
      assert.strictEqual(A.document.getElementById('btn-start').disabled, false);
      assert.strictEqual(A.document.getElementById('btn-start').textContent, '开始限时 PVP');
      assert.strictEqual(A.timerHidden(), true);
      // 再来一局后能重新匹配（旧房间已 finished 不会被复用）
      A.startTimed();
      await waitTimedWaiting(A, 'A new timed waiting after result');
      assert.notStrictEqual(A.App.timedMatch.id, roomId, 'new match creates a new room');
      A.document.getElementById('btn-cancel-timed-match').click();
      await waitFor(function () { return !A.App.timedMatch && A.document.getElementById('btn-start').disabled === false; }, 'A cancel new waiting', 4000);
      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally {
      closeAll(A, B);
    }
  });
});

// =====================================================================================
// 7b. 强制关闭对局 → 关闭方回设置页，对方 404 回设置页提示房间解散；confirm 取消无效
// =====================================================================================
test('UI⑦b：强制关闭对局（confirm 取消/确认）→关闭方回设置页；对方轮询 404 回设置页并提示房间解散', async function () {
  await usingServer({ turn: 4000, grace: 400, ttl: 20, worker: 0.03 }, async function (s) {
    let A = null, B = null;
    try {
      [A, B] = await startTimedPair(s, 'ui7b-a', '甲', 'ui7b-b', '乙');
      const roomId = A.App.timedMatch.id;
      await choosePrefs(A, B, 'first', 'second', true);
      assertClockForStep(A, 0, 1, 'A');
      // confirm 取消：不发请求、不清状态
      A.setConfirm(false);
      A.document.getElementById('btn-close-match').click();
      await sleep(120);
      assert.strictEqual(A.localEntries('POST', '/api/timed/' + roomId + '/close').length, 0, 'confirm cancel no close POST');
      assert.ok(A.App.timedMatch && A.App.draft && A.document.getElementById('draft-panel').hidden === false);
      // confirm 确认：关闭成功，回到设置页并清理全部 timed 状态
      A.setConfirm(true);
      A.document.getElementById('btn-close-match').click();
      await waitFor(function () {
        return A.document.getElementById('setup-panel').hidden === false &&
          A.document.getElementById('timed-status').textContent === '已关闭本局。' &&
          A.App.timedMatch === null && A.App.draft === null && A.App.timedClock === null &&
          A.App.mode === 'human' && A.timerHidden() &&
          A.document.getElementById('btn-start').disabled === false &&
          A.document.getElementById('btn-start').textContent === '开始限时 PVP' &&
          A.document.getElementById('btn-close-match').hidden === true;
      }, 'A force closed', 5000);
      assert.strictEqual(A.localEntries('POST', '/api/timed/' + roomId + '/close').length, 1);
      assert.strictEqual(A.App.timedTimer, null);
      assert.strictEqual(A.App.timedTickTimer, null);
      assert.strictEqual(A.App.timedSide, null);
      // 对方 B 轮询到 404 → 回设置页 + 房间解散提示 + 清理 timer
      await waitFor(function () {
        return B.document.getElementById('setup-panel').hidden === false &&
          /房间已解散/.test(B.document.getElementById('timed-status').textContent) &&
          B.App.timedMatch === null && B.App.draft === null && B.App.timedClock === null &&
          B.App.mode === 'human' && B.timerHidden() &&
          B.document.getElementById('btn-start').disabled === false &&
          B.document.getElementById('btn-start').textContent === '开始限时 PVP';
      }, 'B sees room dissolved 404', 6000);
      assert.strictEqual(B.App.timedTimer, null);
      assert.strictEqual(B.App.timedTickTimer, null);
      assert.strictEqual(B.document.getElementById('btn-close-match').hidden, true);
      await waitFor(async function () { return (await timedGet(s, roomId)).status === 404; }, 'server room closed', 3000);
      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally {
      closeAll(A, B);
    }
  });
});

// =====================================================================================
// 8. 刷新/重连剩余计时正确（同一 clientId 在 TTL 内重新加入同一房间）→ 掉线 TTL 清理回设置页
// =====================================================================================
test('UI⑧：刷新/重连同 clientId 复用原房间→剩余计时正确（非重置）；掉线超 TTL→对方 404 回设置页并清理', async function () {
  await usingServer({ turn: 5000, grace: 400, ttl: 1.0, worker: 0.04 }, async function (s) {
    let A = null, B = null, A2 = null;
    try {
      [A, B] = await startTimedPair(s, 'ui8-a', '甲', 'ui8-b', '乙');
      const roomId = A.App.timedMatch.id;
      await choosePrefs(A, B, 'first', 'second', true);
      assert.strictEqual(A.App.timedSide, 'A');
      // 让计时流逝一段后模拟 A 刷新页面（不取消/不关闭房间，只停止本地轮询/倒计时）
      await sleep(900);
      const savedProfile = A.window.localStorage.getItem('bp_profile');
      const savedTimed = A.window.localStorage.getItem('bp_timed_match');
      A.disconnect();
      await sleep(120);
      const gBefore = await timedGet(s, roomId, 'ui8-a');
      assert.strictEqual(gBefore.status, 200, 'room still alive within TTL');
      assert.strictEqual(gBefore.data.phase, 'playing');
      const remBeforeJoin = gBefore.data.timer.remainingMs;
      assert.ok(remBeforeJoin > 1000 && remBeforeJoin < 4500, 'room timer already running: ' + remBeforeJoin);
      // 新页面（同 clientId）重新点「开始限时 PVP」→ 服务端按 clientId 重连原房间
      A2 = createClient(s.base, { clientId: 'ui8-a', name: '甲', storage: { bp_profile: savedProfile, bp_timed_match: savedTimed } });
      A2.startTimed();
      await waitPlaying(A2, 'A2 reconnected playing', 8000);
      assert.strictEqual(A2.App.timedMatch.id, roomId, 'same room restored');
      assert.strictEqual(A2.App.timedSeat, 'A');
      assert.strictEqual(A2.App.timedSide, 'A');
      assert.strictEqual(A2.App.draft.history.length, 0);
      assert.strictEqual(A2.App.draft.history.length, B.App.draft.history.length);
      assert.strictEqual(A2.App.timedClock.stepIndex, 0);
      assert.strictEqual(A2.App.timedClock.seq, gBefore.data.timer.seq, 'reconnected timer is the same running timer');
      // 剩余时间与断线前同一截止时间一致（不是重置成满 5000）
      const remA2 = A2.App.timedClock.baseRemainingMs;
      assert.ok(remA2 < 5000 - 300, 'reconnect must not reset timer to full: ' + remA2);
      assert.ok(Math.abs(remA2 - remBeforeJoin) <= 1200, 'reconnect remaining close to server: ' + remA2 + ' vs ' + remBeforeJoin);
      assert.ok(remA2 > 500, 'remaining still positive: ' + remA2);
      assert.strictEqual(A2.timerHidden(), false);
      assert.ok(A2.timerText().indexOf('剩余') === 0);
      await waitFor(function () { return A2.App._timedCanAct(); }, 'A2 can act after reconnect', 2000);
      assert.ok(A2.poolEnabledNames().length > 0);
      // 重连后客户端功能正常：A2 落子，B 轮询同步
      const nm = A2.clickEnabledPool();
      await waitFor(function () { return A2.App.draft.history.length === 1 && B.App.draft.history.length === 1; }, 'A2 move synced to B', 5000);
      assert.strictEqual(B.App.draft.history[0].name, nm);
      assert.ok(B.App.timedClock.stepIndex === 1 && B.App.timedClock.seq > gBefore.data.timer.seq, 'B got new step timer');
      // A2 掉线（刷新后直接关闭页面，不再轮询）；B 继续轮询心跳，但 A 超过 TTL → 房间清理，B 轮询 404 回设置页
      A2.disconnect();
      A2 = null;
      await waitFor(function () {
        return B.document.getElementById('setup-panel').hidden === false &&
          /房间已解散/.test(B.document.getElementById('timed-status').textContent) &&
          B.App.timedMatch === null && B.App.draft === null && B.App.timedClock === null &&
          B.timerHidden() && B.App.timedTimer === null && B.App.timedTickTimer === null;
      }, 'B room cleaned by TTL -> 404 setup', 8000);
      assert.strictEqual(B.App.mode, 'human');
      assert.strictEqual(B.document.getElementById('btn-start').disabled, false);
      assert.strictEqual(B.document.getElementById('btn-start').textContent, '开始限时 PVP');
      await waitFor(async function () { return (await timedGet(s, roomId)).status === 404; }, 'room removed after TTL', 3000);
      // 再点开始：旧房间已清理，重新进入等待匹配
      B.startTimed();
      await waitTimedWaiting(B, 'B new waiting after cleanup');
      assert.notStrictEqual(B.App.timedMatch.id, roomId);
      assertNoOldOnline(B, 'B after timed cleanup');
      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally {
      closeAll(A, B, A2);
    }
  });
});


// =====================================================================================
// 9. 跨模式切换：计时对局中切到本地模式必须收尾旧限时房间/计时器/轮询，不能留幽灵房
// =====================================================================================
test('UI⑨：计时对局中切到 PVE 会关闭限时房间并清理计时器，对方回设置页；旧 PVP 状态不残留', async function () {
  await usingServer({ turn: 4000, grace: 400, ttl: 20, worker: 0.03 }, async function (s) {
    let A = null, B = null;
    try {
      [A, B] = await startTimedPair(s, 'ui9-a', '甲', 'ui9-b', '乙');
      const roomId = A.App.timedMatch.id;
      await choosePrefs(A, B, 'first', 'second', true);
      await waitFor(function () { return A.App.timedClock && B.App.timedClock; }, 'clocks ready', 4000);
      // 计时对局中 A 切换到 PVE（radio change 事件）
      A.setMode('human');
      const started = Date.now();
      await waitFor(function () {
        return A.App.mode === 'human' || !A.App.timedMatch;
      }, 'A mode switched/cleaned', 4000);
      // 本地开启 PVE 不应再留旧限时会话
      A.App.startGame('A', 'human');
      assert.strictEqual(A.App.mode, 'human');
      assert.strictEqual(A.App.timedMatch, null, 'timedMatch cleared after switch to PVE');
      assert.strictEqual(A.App.timedTimer, null, 'timed polling stopped');
      assert.strictEqual(A.App.timedTickTimer, null, 'timed tick stopped');
      assert.strictEqual(A.App.onlineTimer, null, 'no old online poll');
      assert.strictEqual(A.timerHidden(), true);
      await waitFor(async function () {
        const g = await timedGet(s, roomId, 'ui9-a');
        return g.status === 404;
      }, 'server timed room closed on cross-mode switch', 5000);
      await waitFor(function () {
        return B.App.timedMatch === null && B.document.getElementById('setup-panel').hidden === false;
      }, 'B returned to setup when room closed', 6000);
      assert.strictEqual(A.errors.length, 0, A.errors.join('\n'));
      assert.strictEqual(B.errors.length, 0, B.errors.join('\n'));
    } finally {
      closeAll(A, B);
    }
  });
});

async function main() {
  let passed = 0;
  const failures = [];
  const t0 = Date.now();
  for (const t of tests) {
    const start = Date.now();
    try {
      await t.fn();
      passed++;
      console.log('PASS  ' + t.name + ' (' + (Date.now() - start) + 'ms)');
    } catch (e) {
      failures.push({ name: t.name, error: e });
      console.log('FAIL  ' + t.name);
      console.log('      ' + (e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n      ') : String(e)));
    }
  }
  console.log('\n限时 PVP 客户端端到端测试：通过 ' + passed + '/' + tests.length + '，失败 ' + failures.length + '，用时 ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
  if (failures.length) process.exitCode = 1;
}

main().catch(function (e) { console.error(e); process.exit(1); });
