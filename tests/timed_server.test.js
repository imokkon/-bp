/* 限时 PVP 后端（/api/timed/*）端到端测试（真实本地 Python 服务，独立 TIMED_MATCHES/计时/后台 worker）
 * 运行：node tests/timed_server.test.js
 * 不访问生产服务器；所有服务器使用临时端口与 output/tmp 下的临时 BP_DATA_DIR，结束时自动清理。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const net = require('net');
const assert = require('assert');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SERVER_PY = path.join(ROOT, 'server', 'team_scores_server.py');
const TMP_ROOT = path.join(ROOT, 'output', 'tmp');
const nodeFetch = globalThis.fetch.bind(globalThis);
const Rules = require(path.join(ROOT, 'js', 'rules.js'));
const DRAFT_ACTIONS = Rules.DRAFT_ACTIONS;
const REMOVED = new Set(['凌阳', '釉瑚', '炽霞', '渊武', '秋水', '鉴心', '丹瑾']);
const ACTIVE_ROSTER = Rules.ROSTER_NAMES.filter(function (n) { return !REMOVED.has(n); });
const TOTAL_STEPS = DRAFT_ACTIONS.length; // 26

function sleep(ms) { return new Promise(function (r) { setTimeout(r, Math.max(0, ms)); }); }

async function waitFor(fn, label, timeout) {
  const deadline = Date.now() + (timeout || 6000);
  let lastErr = null;
  while (Date.now() < deadline) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) { lastErr = e; }
    await sleep(25);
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
  "spec = importlib.util.spec_from_file_location('team_scores_server_timed_under_test', server_py)",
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
  const dataDir = fs.mkdtempSync(path.join(TMP_ROOT, 'bp-timed-'));
  const turn = opts.turn === undefined ? 60000 : opts.turn;
  const grace = opts.grace === undefined ? 1000 : opts.grace;
  const ttl = opts.ttl === undefined ? 60 : opts.ttl;
  const worker = opts.worker === undefined ? 0.05 : opts.worker;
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
}

async function usingServer(opts, fn) {
  const s = await startServer(opts);
  try { return await fn(s); } finally { await s.stop(); }
}

async function httpJson(url, opts) {
  const o = Object.assign({}, opts || {});
  if (o.body !== undefined && typeof o.body !== 'string') {
    o.headers = Object.assign({ 'Content-Type': 'application/json' }, o.headers || {});
    o.body = JSON.stringify(o.body);
  }
  const res = await nodeFetch(url, o);
  const txt = await res.text();
  let data = null;
  try { data = JSON.parse(txt); } catch (e) {}
  return { status: res.status, ok: res.ok, data: data, text: txt };
}

function timedGet(s, mid, clientId, side) {
  let q = '';
  if (clientId) q += 'clientId=' + encodeURIComponent(clientId);
  if (side) q += (q ? '&' : '') + 'side=' + encodeURIComponent(side);
  return httpJson(s.base + '/api/timed/' + mid + (q ? ('?' + q) : ''));
}
function timedPost(s, mid, action, body) {
  return httpJson(s.base + '/api/timed/' + mid + '/' + action, { method: 'POST', body: body || {} });
}
function timedJoin(s, clientId, name) {
  return httpJson(s.base + '/api/timed/join', {
    method: 'POST', body: { clientId: clientId, name: name || clientId, avatar: '' }
  });
}
function timedCancel(s, body) {
  return httpJson(s.base + '/api/timed/cancel', { method: 'POST', body: body });
}

// 配对两个玩家并选边（A 先手 / B 后手 => 最终 sideOfA=A, sideOfB=B），返回 playing 房间
async function setupPlaying(s, cidA, cidB) {
  const a = await timedJoin(s, cidA, '甲');
  assert.strictEqual(a.status, 200, a.text);
  assert.strictEqual(a.data.seat, 'A');
  assert.strictEqual(a.data.phase, 'waiting');
  const b = await timedJoin(s, cidB, '乙');
  assert.strictEqual(b.status, 200, b.text);
  assert.strictEqual(b.data.seat, 'B');
  assert.strictEqual(b.data.id, a.data.id);
  assert.strictEqual(b.data.phase, 'picking');
  const mid = a.data.id;
  const pa = await timedPost(s, mid, 'pref', { seat: 'A', pref: 'first' });
  assert.strictEqual(pa.status, 200, pa.text);
  assert.strictEqual(pa.data.phase, 'picking');
  assert.strictEqual(pa.data.timer, null);
  const pb = await timedPost(s, mid, 'pref', { seat: 'B', pref: 'second' });
  assert.strictEqual(pb.status, 200, pb.text);
  assert.strictEqual(pb.data.phase, 'playing');
  assert.strictEqual(pb.data.sideOfA, 'A');
  assert.strictEqual(pb.data.sideOfB, 'B');
  return { mid: mid, cidA: cidA, cidB: cidB, playing: pb.data };
}

const tests = [];
function test(name, fn) { tests.push({ name: name, fn: fn }); }

// 1. 默认 60 秒：进入 playing 立即起表；同 side 连续两步各自独立满时长、seq 递增
test('① 匹配→选边→playing 立即出现 60s timer；同 side 连续两步各自独立计时', async function () {
  await usingServer({ turn: 60000, grace: 1000, ttl: 30, worker: 0.05 }, async function (s) {
    const a = await timedJoin(s, 't1a', '甲');
    assert.strictEqual(a.status, 200, a.text);
    const roomId = a.data.id;
    assert.strictEqual(a.data.seat, 'A');
    assert.strictEqual(a.data.side, 'A');
    assert.strictEqual(a.data.phase, 'waiting');
    assert.strictEqual(a.data.timer, null);
    // 同 clientId 重连等待房
    const a2 = await timedJoin(s, 't1a', '甲');
    assert.strictEqual(a2.status, 200, a2.text);
    assert.strictEqual(a2.data.id, roomId);
    assert.strictEqual(a2.data.seat, 'A');
    const b = await timedJoin(s, 't1b', '乙');
    assert.strictEqual(b.status, 200, b.text);
    assert.strictEqual(b.data.id, roomId);
    assert.strictEqual(b.data.seat, 'B');
    assert.strictEqual(b.data.phase, 'picking');
    assert.strictEqual(b.data.timer, null);
    // 选边阶段无 timer
    let g = await timedGet(s, roomId, 't1a');
    assert.strictEqual(g.status, 200);
    assert.strictEqual(g.data.phase, 'picking');
    assert.strictEqual(g.data.timer, null);
    assert.strictEqual(g.data.seat, 'A');
    assert.strictEqual(g.data.side, 'A');

    const pa = await timedPost(s, roomId, 'pref', { seat: 'A', pref: 'first' });
    assert.strictEqual(pa.status, 200, pa.text);
    assert.strictEqual(pa.data.timer, null);
    const pb = await timedPost(s, roomId, 'pref', { seat: 'B', pref: 'second' });
    assert.strictEqual(pb.status, 200, pb.text);
    assert.strictEqual(pb.data.phase, 'playing');
    assert.strictEqual(pb.data.sideOfA, 'A');
    assert.strictEqual(pb.data.sideOfB, 'B');
    assert.ok(pb.data.timer, 'playing 后应立即有 timer');
    assert.strictEqual(pb.data.timer.stepIndex, 0);
    assert.strictEqual(pb.data.timer.durationMs, 60000);
    assert.strictEqual(pb.data.timer.graceMs, 1000);
    assert.ok(pb.data.timer.seq >= 1);
    assert.ok(pb.data.timer.remainingMs <= 60000 && pb.data.timer.remainingMs >= 59000,
      'remainingMs≈60000, got ' + pb.data.timer.remainingMs);
    assert.strictEqual(pb.data.stepIndex, 0);

    // 打前 5 步（0..4），每步成功后 timer 都有新 seq / 满时长
    const used = new Set();
    let prevSeq = pb.data.timer.seq;
    for (let i = 0; i < 5; i++) {
      const side = DRAFT_ACTIONS[i].side;
      const name = ACTIVE_ROSTER[i];
      used.add(name);
      const r = await timedPost(s, roomId, 'move', { side: side, name: name });
      assert.strictEqual(r.status, 200, 'step ' + i + ': ' + r.text);
      assert.strictEqual(r.data.moves.length, i + 1);
      assert.ok(r.data.timer);
      assert.strictEqual(r.data.timer.stepIndex, i + 1);
      assert.ok(r.data.timer.seq > prevSeq, 'seq 应递增');
      assert.ok(r.data.timer.remainingMs >= 59000, '每步重置为满 60s, got ' + r.data.timer.remainingMs);
      prevSeq = r.data.timer.seq;
    }
    // 第 5、6 步都是 B 选，验证同 side 连续两步各自独立计时
    assert.strictEqual(DRAFT_ACTIONS[5].side, 'B');
    assert.strictEqual(DRAFT_ACTIONS[6].side, 'B');
    const beforeStep5 = await timedGet(s, roomId, 't1b');
    assert.strictEqual(beforeStep5.status, 200);
    const seqAtStep5 = beforeStep5.data.timer.seq;
    assert.strictEqual(beforeStep5.data.timer.stepIndex, 5);
    const m5 = await timedPost(s, roomId, 'move', { side: 'B', name: ACTIVE_ROSTER[5] });
    assert.strictEqual(m5.status, 200, m5.text);
    assert.strictEqual(m5.data.moves[5].side, 'B');
    assert.strictEqual(m5.data.timer.stepIndex, 6);
    assert.ok(m5.data.timer.seq > seqAtStep5);
    assert.ok(m5.data.timer.remainingMs >= 59000, 'step6 应拿完整 60s, got ' + m5.data.timer.remainingMs);
    const seqAtStep6 = m5.data.timer.seq;
    const m6 = await timedPost(s, roomId, 'move', { side: 'B', name: ACTIVE_ROSTER[6] });
    assert.strictEqual(m6.status, 200, m6.text);
    assert.strictEqual(m6.data.moves.length, 7);
    assert.strictEqual(m6.data.moves[6].side, 'B');
    assert.strictEqual(m6.data.timer.stepIndex, 7);
    assert.ok(m6.data.timer.seq > seqAtStep6);
    assert.ok(m6.data.timer.remainingMs >= 59000, 'step7 应拿完整 60s, got ' + m6.data.timer.remainingMs);
    assert.strictEqual(m6.data.timer.durationMs, 60000);
    // GET 也返回同样字段（含 seat/side/timer）
    const g2 = await timedGet(s, roomId, 't1b');
    assert.strictEqual(g2.status, 200);
    assert.strictEqual(g2.data.seat, 'B');
    assert.strictEqual(g2.data.side, 'B');
    assert.strictEqual(g2.data.timer.stepIndex, 7);
    assert.ok(g2.data.timer.remainingMs >= 58000);
  });
});

// 2. 无效操作不重置计时；宽限内接受；超宽限拒绝并触发超时自动落子（固定 monkeypatch 角色）
test('② 无效操作不重置计时；宽限内手动落子有效；超宽限被拒且自动随机落子带标记', async function () {
  await usingServer({ turn: 700, grace: 500, ttl: 30, worker: 0.03, picks: ['白芷'] }, async function (s) {
    const { mid } = await setupPlaying(s, 't2a', 't2b');
    let g = await timedGet(s, mid, 't2a');
    assert.strictEqual(g.status, 200);
    assert.ok(g.data.timer && g.data.timer.seq === 1 && g.data.timer.stepIndex === 0);
    const t0 = g.data.timer;

    // 错误 side 不重置计时
    await sleep(60);
    let r = await timedPost(s, mid, 'move', { side: 'B', name: '白芷' });
    assert.strictEqual(r.status, 400, r.text);
    g = await timedGet(s, mid, 't2a');
    assert.strictEqual(g.data.moves.length, 0);
    assert.strictEqual(g.data.timer.seq, t0.seq, '无效操作不得改变 timer.seq');
    assert.ok(g.data.timer.remainingMs <= t0.remainingMs - 20, '无效操作不得重置计时: ' + t0.remainingMs + ' -> ' + g.data.timer.remainingMs);
    const t1 = g.data.timer;

    // 非法角色名不重置计时
    await sleep(60);
    r = await timedPost(s, mid, 'move', { side: 'A', name: '不存在的角色' });
    assert.strictEqual(r.status, 400, r.text);
    g = await timedGet(s, mid, 't2a');
    assert.strictEqual(g.data.moves.length, 0);
    assert.strictEqual(g.data.timer.seq, t1.seq);
    assert.ok(g.data.timer.remainingMs <= t1.remainingMs - 20);

    // 手动落子成功：推进并重置满时长
    r = await timedPost(s, mid, 'move', { side: 'A', name: '散华' });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.moves.length, 1);
    assert.strictEqual(r.data.moves[0].name, '散华');
    assert.ok(!r.data.moves[0].auto);
    assert.strictEqual(r.data.timer.stepIndex, 1);
    assert.ok(r.data.timer.seq > t1.seq);
    assert.ok(r.data.timer.remainingMs > 300 && r.data.timer.remainingMs <= 700);
    const afterManual = r.data.timer;

    // 已用角色无效，不重置计时
    await sleep(60);
    r = await timedPost(s, mid, 'move', { side: 'B', name: '散华' });
    assert.strictEqual(r.status, 400, r.text);
    assert.ok(/已被禁选/.test(r.text), r.text);
    g = await timedGet(s, mid, 't2a');
    assert.strictEqual(g.data.moves.length, 1);
    assert.strictEqual(g.data.timer.seq, afterManual.seq);
    assert.ok(g.data.timer.remainingMs <= afterManual.remainingMs - 20);

    // 宽限内到达（deadline 之后、deadline+grace 之前）手动落子仍有效
    g = await timedGet(s, mid, 't2a');
    await sleep(g.data.timer.remainingMs + 150);
    r = await timedPost(s, mid, 'move', { side: 'B', name: '折枝' });
    assert.strictEqual(r.status, 200, '宽限内应接受: ' + r.text);
    assert.strictEqual(r.data.moves.length, 2);
    assert.strictEqual(r.data.moves[1].name, '折枝');
    assert.ok(!r.data.moves[1].auto);
    assert.strictEqual(r.data.timer.stepIndex, 2);
    assert.ok(r.data.timer.remainingMs > 300, '新一步应重新给满时长');

    // 超宽限后到达：拒绝并先让超时自动落子生效（固定 monkeypatch 返回 白芷）
    g = await timedGet(s, mid, 't2a');
    const seqBefore = g.data.timer.seq;
    await sleep(g.data.timer.remainingMs + 500 + 250);
    r = await timedPost(s, mid, 'move', { side: 'A', name: '白芷' });
    assert.strictEqual(r.status, 400, '超宽限手动落子应被拒: ' + r.text);
    assert.ok(/超时|下一步/.test(r.text), '错误信息应提示超时/已进入下一步: ' + r.text);
    g = await timedGet(s, mid, 't2a');
    assert.strictEqual(g.data.moves.length, 3, '应恰好自动落子一步，无重复/跳步');
    const autoMv = g.data.moves[2];
    assert.strictEqual(autoMv.step, 2);
    assert.strictEqual(autoMv.side, DRAFT_ACTIONS[2].side);
    assert.strictEqual(autoMv.action, DRAFT_ACTIONS[2].action);
    assert.strictEqual(autoMv.name, '白芷', '应使用 _timed_pick_random 返回的固定合法角色');
    assert.strictEqual(autoMv.auto, true);
    assert.strictEqual(autoMv.timeout, true);
    assert.strictEqual(g.data.timer.stepIndex, 3);
    assert.strictEqual(g.data.timer.seq, seqBefore + 1, '自动落子应产生新 seq');
    assert.ok(ACTIVE_ROSTER.indexOf(autoMv.name) >= 0 && !REMOVED.has(autoMv.name));
  });
});

// 3. 超时自动连续推进（含同 side 连续步）→ 第 26 步后 finished、timer=null、finish 映射胜负
test('③ 超时自动连续推进 26 步不重复/不跳步；结算映射胜负且幂等', async function () {
  await usingServer({ turn: 120, grace: 50, ttl: 30, worker: 0.02 }, async function (s) {
    const { mid, cidA, cidB } = await setupPlaying(s, 't3a', 't3b');
    let g = null;
    g = await waitFor(async function () {
      const r = await timedGet(s, mid, cidA);
      if (r.status === 200 && r.data.finished) return r;
      return null;
    }, 'auto play to finish', 15000);
    assert.strictEqual(g.data.phase, 'finished');
    assert.strictEqual(g.data.finished, true);
    assert.strictEqual(g.data.moves.length, TOTAL_STEPS);
    assert.strictEqual(g.data.timer, null, '结束后 timer 必须为 null');
    assert.strictEqual(g.data.stepIndex, TOTAL_STEPS);
    const seen = new Set();
    for (let i = 0; i < TOTAL_STEPS; i++) {
      const mv = g.data.moves[i];
      assert.strictEqual(mv.step, i, 'step 不应跳步/重复 @' + i);
      assert.strictEqual(mv.side, DRAFT_ACTIONS[i].side, 'side 不符 @' + i);
      assert.strictEqual(mv.action, DRAFT_ACTIONS[i].action, 'action 不符 @' + i);
      assert.strictEqual(mv.auto, true);
      assert.strictEqual(mv.timeout, true);
      assert.ok(Rules.ROSTER_NAMES.indexOf(mv.name) >= 0, '自动角色必须在名册内: ' + mv.name);
      assert.ok(!REMOVED.has(mv.name), '自动选择应排除 data.js removed 角色: ' + mv.name);
      assert.ok(ACTIVE_ROSTER.indexOf(mv.name) >= 0);
      assert.ok(!seen.has(mv.name), '已用角色不得重复: ' + mv.name);
      seen.add(mv.name);
    }
    assert.strictEqual(g.data.used.length, TOTAL_STEPS);
    // 结束后再等一会也不应再推进
    await sleep(250);
    const after = await timedGet(s, mid, cidA);
    assert.strictEqual(after.status, 200);
    assert.strictEqual(after.data.moves.length, TOTAL_STEPS);
    assert.strictEqual(after.data.timer, null);

    // 结算：B 胜（sideOfB=B -> clientB 胜，clientA 负）
    let r = await timedPost(s, mid, 'finish', { winner: 'B' });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.winner, 'B');
    assert.strictEqual(r.data.finished, true);
    assert.strictEqual(r.data.timer, null);
    // 同一胜方幂等
    r = await timedPost(s, mid, 'finish', { winner: 'B' });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.winner, 'B');
    // 不同胜方拒绝
    r = await timedPost(s, mid, 'finish', { winner: 'A' });
    assert.strictEqual(r.status, 400, r.text);
    assert.ok(/已结算/.test(r.text), r.text);

    const users = JSON.parse(fs.readFileSync(path.join(s.dataDir, 'users.json'), 'utf8'));
    assert.strictEqual(users[cidB].wins, 1, '胜方 +1 wins');
    assert.strictEqual(users[cidB].losses, 0);
    assert.strictEqual(users[cidA].wins, 0);
    assert.strictEqual(users[cidA].losses, 1, '负方 +1 losses');
  });
});

// 4. 撤回/重开：新 60s timer、seq 递增、旧 timer 不再自动落子；超时自动落子不可被撤回/重开抹掉
test('④ 撤回/重开重置计时且旧 timer 作废；超时自动落子不可撤回/重开', async function () {
  await usingServer({ turn: 900, grace: 100, ttl: 30, worker: 0.03, picks: ['长离'] }, async function (s) {
    const { mid } = await setupPlaying(s, 't4a', 't4b');
    let r = await timedPost(s, mid, 'move', { side: 'A', name: '散华' });
    assert.strictEqual(r.status, 200, r.text);
    r = await timedPost(s, mid, 'move', { side: 'B', name: '白芷' });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.moves.length, 2);
    assert.strictEqual(r.data.timer.seq, 3);
    // 等 500ms 后撤回 A：A 的最后一手在第 0 步，连同 B 的一起撤回
    await sleep(500);
    r = await timedPost(s, mid, 'undo', { side: 'A' });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.phase, 'playing');
    assert.strictEqual(r.data.moves.length, 0);
    assert.strictEqual(r.data.used.length, 0);
    assert.strictEqual(r.data.timer.stepIndex, 0);
    assert.strictEqual(r.data.timer.seq, 4, '撤回应新建 timer 并使旧 seq 作废');
    assert.ok(r.data.timer.remainingMs >= 750, '撤回后应给完整 900ms: ' + r.data.timer.remainingMs);
    const undoSeq = r.data.timer.seq;

    // 旧 timer(seq3) 的到期点早于新 timer：在旧 timer 若仍有效必已触发、而新 timer 尚未到期时检查
    await sleep(Math.max(0, r.data.timer.remainingMs - 150));
    let g = await timedGet(s, mid, 't4a');
    assert.strictEqual(g.status, 200);
    assert.strictEqual(g.data.moves.length, 0, '旧 timer 不得再自动落子');
    assert.strictEqual(g.data.timer.seq, undoSeq);
    assert.ok(g.data.timer.remainingMs > 0, '此时新 timer 应尚未到期');

    // 新 timer 到期后恰好自动落子一步
    g = await waitFor(async function () {
      const x = await timedGet(s, mid, 't4a');
      return (x.status === 200 && x.data.moves.length === 1) ? x : null;
    }, 'undo 后新 timer 自动落子', 2500);
    assert.strictEqual(g.data.moves[0].step, 0);
    assert.strictEqual(g.data.moves[0].side, 'A');
    assert.strictEqual(g.data.moves[0].name, '长离');
    assert.strictEqual(g.data.moves[0].auto, true);
    assert.strictEqual(g.data.moves[0].timeout, true);
    assert.strictEqual(g.data.timer.stepIndex, 1);
    assert.ok(g.data.timer.seq > undoSeq);
    const autoSeq = g.data.timer.seq;
    // 超时自动落子后：不允许撤回（把自动手抹掉）也不允许重开
    r = await timedPost(s, mid, 'undo', { side: 'A' });
    assert.strictEqual(r.status, 400, r.text);
    assert.ok(r.text.indexOf('超时自动落子不可撤回') !== -1, r.text);
    r = await timedPost(s, mid, 'restart', { side: 'A' });
    assert.strictEqual(r.status, 400, r.text);
    assert.ok(r.text.indexOf('已有超时自动落子，无法重开') !== -1, r.text);
    g = await timedGet(s, mid, 't4a');
    assert.strictEqual(g.data.moves.length, 1, '被拒绝的撤回/重开不得改动对局');
    assert.strictEqual(g.data.moves[0].auto, true);
    assert.strictEqual(g.data.timer.seq, autoSeq);

    // 另开一局验证正常重开：无自动落子时可以重开，回到第 0 步新满时长计时
    const r2 = await setupPlaying(s, 't4r1', 't4r2');
    let rr = await timedPost(s, r2.mid, 'move', { side: 'A', name: '散华' });
    assert.strictEqual(rr.status, 200, rr.text);
    const beforeRestartSeq = rr.data.timer.seq;
    rr = await timedPost(s, r2.mid, 'restart', { side: 'A' });
    assert.strictEqual(rr.status, 200, rr.text);
    assert.strictEqual(rr.data.moves.length, 0);
    assert.strictEqual(rr.data.used.length, 0);
    assert.strictEqual(rr.data.timer.stepIndex, 0);
    assert.strictEqual(rr.data.timer.seq, beforeRestartSeq + 1, '重开应新建 timer');
    assert.ok(rr.data.timer.remainingMs >= 750, '重开应回到第 0 步给完整 900ms: ' + rr.data.timer.remainingMs);
    const restartSeq = rr.data.timer.seq;
    await sleep(Math.max(0, rr.data.timer.remainingMs - 120));
    g = await timedGet(s, r2.mid, 't4r1');
    assert.strictEqual(g.data.moves.length, 0, '重开前的旧 timer 不得自动落子');
    assert.strictEqual(g.data.timer.seq, restartSeq);
    g = await waitFor(async function () {
      const x = await timedGet(s, r2.mid, 't4r1');
      return (x.status === 200 && x.data.moves.length === 1) ? x : null;
    }, '重开后新 timer 自动落子', 2500);
    assert.strictEqual(g.data.moves[0].auto, true);
    assert.strictEqual(g.data.timer.stepIndex, 1);
  });
});

// 5. 取消/关闭/掉线 TTL 清理；选边无 timer；未完成 26 步不能 finish
test('⑤ 取消/关闭/掉线 TTL；选边阶段无 timer；未满 26 步不能结算', async function () {
  await usingServer({ turn: 60000, grace: 1000, ttl: 1.0, worker: 0.03 }, async function (s) {
    // 取消等待房：非参与者拒绝，参与者成功
    let r = await timedJoin(s, 'cA', '甲');
    assert.strictEqual(r.status, 200, r.text);
    const waitId = r.data.id;
    assert.strictEqual(r.data.timer, null);
    let c = await timedCancel(s, { id: waitId, clientId: 'someone-else' });
    assert.strictEqual(c.status, 200);
    assert.strictEqual(c.data.cancelled, false);
    assert.strictEqual((await timedGet(s, waitId, 'cA')).status, 200);
    c = await timedCancel(s, { id: waitId, clientId: 'cA' });
    assert.strictEqual(c.status, 200);
    assert.strictEqual(c.data.cancelled, true);
    assert.strictEqual((await timedGet(s, waitId, 'cA')).status, 404);
    // 只带 clientId 取消等待房
    r = await timedJoin(s, 'cA2', '甲2');
    const waitId2 = r.data.id;
    c = await timedCancel(s, { clientId: 'cA2' });
    assert.strictEqual(c.data.cancelled, true);
    assert.strictEqual((await timedGet(s, waitId2, 'cA2')).status, 404);

    // 选边阶段无 timer；playing 后取消不受理；未完成 26 步不能 finish；强制关闭
    const { mid } = await setupPlaying(s, 'pA', 'pB');
    r = await timedPost(s, mid, 'finish', { winner: 'A' });
    assert.strictEqual(r.status, 400, '0 步不能结算');
    assert.ok(/尚未结束|无法结算/.test(r.text), r.text);
    r = await timedPost(s, mid, 'move', { side: 'A', name: '散华' });
    assert.strictEqual(r.status, 200, r.text);
    r = await timedPost(s, mid, 'finish', { winner: 'A' });
    assert.strictEqual(r.status, 400, '1 步不能结算');
    assert.ok(/尚未结束|无法结算/.test(r.text), r.text);
    c = await timedCancel(s, { id: mid, clientId: 'pA' });
    assert.strictEqual(c.status, 200);
    assert.strictEqual(c.data.cancelled, false, 'playing 阶段不受理取消');
    r = await timedPost(s, mid, 'close', {});
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.closed, true);
    assert.strictEqual((await timedGet(s, mid, 'pA')).status, 404, '关闭后房间移除');

    // 掉线 TTL：已开局房间与等待房间，双方都不再心跳 -> 被清理
    const ttlRoom = await setupPlaying(s, 'ttlA', 'ttlB');
    const ttw = await timedJoin(s, 'ttlW', '等待者');
    assert.strictEqual(ttw.status, 200);
    const ttlWaitId = ttw.data.id;
    await sleep(1500); // > TIMED_TTL_SEC(1.0) + worker 扫描
    assert.strictEqual((await timedGet(s, ttlRoom.mid, 'ttlA')).status, 404, '掉线对局应被 TTL 清理');
    assert.strictEqual((await timedGet(s, ttlWaitId, 'ttlW')).status, 404, '掉线等待房应被 TTL 清理');
  });
});

// 6. 旧 /api/match/* 回归 + 与 /api/timed/* 互不影响
test('⑥ 旧 /api/match/* 回归与隔离', async function () {
  await usingServer({ turn: 60000, grace: 1000, ttl: 30, worker: 0.05 }, async function (s) {
    const oldPost = function (p, body) { return httpJson(s.base + p, { method: 'POST', body: body }); };
    let r = await oldPost('/api/match/join', { clientId: 'oldA', name: '旧甲', avatar: '' });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.seat, 'A');
    const oldId = r.data.id;
    assert.ok(!('timer' in r.data), '旧接口不应被加入 timer 字段');
    r = await oldPost('/api/match/join', { clientId: 'oldB', name: '旧乙', avatar: '' });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.id, oldId);
    assert.strictEqual(r.data.seat, 'B');
    assert.strictEqual(r.data.phase, 'picking');
    r = await oldPost('/api/match/' + oldId + '/pref', { seat: 'A', pref: 'first' });
    assert.strictEqual(r.status, 200, r.text);
    r = await oldPost('/api/match/' + oldId + '/pref', { seat: 'B', pref: 'second' });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.phase, 'playing');
    assert.strictEqual(r.data.sideOfA, 'A');
    assert.strictEqual(r.data.sideOfB, 'B');
    assert.ok(!('timer' in r.data));
    r = await oldPost('/api/match/' + oldId + '/move', { side: 'A', name: '散华' });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.moves.length, 1);
    r = await httpJson(s.base + '/api/match/' + oldId + '?clientId=oldA');
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.data.phase, 'playing');
    assert.strictEqual(r.data.moves.length, 1);
    assert.ok(!('timer' in r.data));

    // 同时创建限时房间，不影响旧房间
    const t = await timedJoin(s, 'newT', '限时');
    assert.strictEqual(t.status, 200, t.text);
    assert.notStrictEqual(t.data.id, oldId);
    const oldAgain = await httpJson(s.base + '/api/match/' + oldId + '?clientId=oldA');
    assert.strictEqual(oldAgain.status, 200);
    assert.strictEqual(oldAgain.data.moves.length, 1);
    const timedAgain = await timedGet(s, t.data.id, 'newT');
    assert.strictEqual(timedAgain.status, 200);
    assert.ok(timedAgain.data.timer === null && timedAgain.data.phase === 'waiting');

    // 未知路径行为
    assert.strictEqual((await httpJson(s.base + '/api/match/does-not-exist')).status, 404);
    assert.strictEqual((await httpJson(s.base + '/api/timed/does-not-exist')).status, 404);
    assert.strictEqual((await httpJson(s.base + '/api/timed/foo/bar', { method: 'POST', body: {} })).status, 404);
    assert.strictEqual((await httpJson(s.base + '/api/timed/foo/unknown', { method: 'POST', body: {} })).status, 404);
  });
});


// 7. 回归：超时自动落子不能刷新掉线心跳；宽限期卡点撤回/重开被拒绝；同 side 迟到缺 stepIndex 被拒绝
test('⑦ 掉线 TTL 不被超时自动落子刷新（B1 回归）', async function () {
  await usingServer({ turn: 120, grace: 30, ttl: 0.5, worker: 0.02, picks: ['长离'] }, async function (s) {
    const { mid } = await setupPlaying(s, 'ttlA', 'ttlB');
    // 双方都不再轮询心跳；自动落子会推进但绝不能刷新 lastSeen
    await sleep(1300);
    const g = await timedGet(s, mid);
    assert.strictEqual(g.status, 404, '自动落子不应阻止 TTL 清理掉线房间');
  });
});

test('⑧ 宽限期内撤回/重开不可用；同 side 连续步迟到缺 stepIndex 被拒绝（B3/B4 回归）', async function () {
  await usingServer({ turn: 500, grace: 300, ttl: 30, worker: 0.01, picks: ['长离'] }, async function (s) {
    const { mid } = await setupPlaying(s, 'grA', 'grB');
    let r = await timedPost(s, mid, 'move', { side: 'A', name: '散华', stepIndex: 0 });
    assert.strictEqual(r.status, 200, r.text);
    const g = await timedGet(s, mid, 'grA');
    await sleep(g.data.timer.remainingMs + 80); // 过 deadline 但仍在 grace 内
    r = await timedPost(s, mid, 'undo', { side: 'A' });
    assert.strictEqual(r.status, 400, r.text);
    assert.ok(/已超时/.test(r.text), r.text);
    r = await timedPost(s, mid, 'restart', { side: 'A' });
    assert.strictEqual(r.status, 400, r.text);
    assert.ok(/已超时/.test(r.text), r.text);
    const still = await timedGet(s, mid, 'grA');
    assert.strictEqual(still.status, 200);
    assert.strictEqual(still.data.moves.length, 1, '宽限期卡点撤回/重开不得清空对局');
  });

  await usingServer({ turn: 220, grace: 40, ttl: 30, worker: 0.02, picks: ['长离'] }, async function (s) {
    const { mid } = await setupPlaying(s, 's2a', 's2b');
    const used = [];
    for (let i = 0; i <= 4; i++) {
      const act = DRAFT_ACTIONS[i];
      const nm = ACTIVE_ROSTER.filter(function (n) { return used.indexOf(n) < 0 && n !== '折枝' && n !== '长离'; })[i];
      used.push(nm);
      const rr = await timedPost(s, mid, 'move', { side: act.side, name: nm, stepIndex: i });
      assert.strictEqual(rr.status, 200, rr.text);
    }
    // 第 5 步 B pick 超时自动落子 -> 第 6 步仍是 B pick（同 side）
    const st = await waitFor(async function () {
      const x = await timedGet(s, mid, 's2a');
      return (x.status === 200 && x.data.moves.length === 6) ? x : null;
    }, 'step5 auto applied', 4000);
    assert.strictEqual(DRAFT_ACTIONS[5].side, 'B');
    assert.strictEqual(DRAFT_ACTIONS[6].side, 'B');
    assert.strictEqual(st.data.timer.stepIndex, 6);
    // 不带 stepIndex 的迟到请求（想补第 5 步）必须被拒绝，不能 slipped 成第 6 步
    let r = await timedPost(s, mid, 'move', { side: 'B', name: '折枝' });
    assert.strictEqual(r.status, 400, r.text);
    assert.ok(/缺少 stepIndex/.test(r.text), r.text);
    r = await timedPost(s, mid, 'move', { side: 'B', name: '折枝', stepIndex: 5 });
    assert.strictEqual(r.status, 400, r.text);
    assert.ok(/已进入下一步/.test(r.text), r.text);
    const g2 = await timedGet(s, mid, 's2a');
    assert.strictEqual(g2.data.moves.length, 6, '被拒后不得多落一步');
  });
});

async function main() {
  const only = process.argv[2];
  let passed = 0;
  let total = 0;
  for (const t of tests) {
    if (only && t.name.indexOf(only) === -1) continue;
    total++;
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
  console.log('\n限时 PVP 测试：通过 ' + passed + '/' + total);
}

main().catch(function (e) {
  console.error(e && e.stack || e);
  process.exit(1);
});
