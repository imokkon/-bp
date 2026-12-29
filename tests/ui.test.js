/* UI 冒烟与端到端测试（jsdom）：
 * 真实点击 DOM 走完整 BP 流程 / 记录 / 权重 / 导入导出 / 人工队分数 / 举报黑名单 / 云端同步 / 线上双人 BP。
 * 测试内所有网络请求都被离线 mock 拦截，不会连接或污染真实服务器。 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const API_HOST = require(path.join(ROOT, 'js', 'cloud.js')).DEFAULT_BASE;

function tick(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms == null ? 0 : ms); });
}

function mockResponse(body, status) {
  const code = status == null ? 200 : status;
  const isStr = typeof body === 'string';
  const text = isStr ? body : JSON.stringify(body == null ? {} : body);
  return Promise.resolve({
    ok: code >= 200 && code < 300,
    status: code,
    text: function () { return Promise.resolve(text); },
    json: function () { return Promise.resolve(isStr ? JSON.parse(text) : body); }
  });
}

const openCtxs = [];

function createApp() {
  const html = fs.readFileSync(path.join(ROOT, 'bp模拟.html'), 'utf8')
    .replace(/<script src="[^"]+"><\/script>/g, ''); // 手动注入脚本，避免 file:// 资源加载问题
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
  const networkCalls = [];
  // 默认全局 fetch 离线拦截：启动时的自动云拉取 / 版本检测都会立即失败并被应用优雅处理
  window.fetch = function (url) {
    networkCalls.push(String(url));
    return Promise.reject(new Error('测试离线拦截：' + url));
  };
  window.addEventListener('error', function (ev) { errors.push('window.error: ' + (ev.message || ev.error)); });
  const scripts = ['data.js', 'rules.js', 'model.js', 'ai.js', 'storage.js', 'cloud.js', 'app.js'];
  scripts.forEach(function (f) {
    window.eval(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'));
  });
  window.document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));
  assert.ok(window.BPApp, 'BPApp should be exposed');
  const ctx = {
    dom: dom, window: window, document: window.document,
    App: window.BPApp, errors: errors, networkCalls: networkCalls
  };
  openCtxs.push(ctx);
  return ctx;
}

function cleanupApps() {
  while (openCtxs.length) {
    const ctx = openCtxs.pop();
    try { if (ctx.App && ctx.App._stopOnlinePolling) ctx.App._stopOnlinePolling(); } catch (e) {}
    try { ctx.dom.window.close(); } catch (e) {}
  }
}

function assertNoErrors(ctx) {
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
}

let passed = 0;
const tests = [];
function test(name, fn) { tests.push({ name: name, fn: fn }); }

function setMode(ctx, mode) {
  const radio = ctx.document.querySelector('input[name="play-mode"][value="' + mode + '"]');
  assert.ok(radio, 'play mode radio should exist: ' + mode);
  radio.checked = true;
  radio.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
}

function startHuman(ctx, side) {
  ctx.document.querySelector('input[name="human-side"][value="' + side + '"]').checked = true;
  ctx.document.getElementById('btn-start').click();
}

function clickHumanAvailable(ctx, stepIndex) {
  // 点击一个当前可用的角色按钮（轮换不同位置，保证路径多样）
  const buttons = Array.from(ctx.document.querySelectorAll('#pool .char-btn:not([disabled])'));
  assert.ok(buttons.length > 0, 'human turn should have available pool buttons');
  const idx = (stepIndex * 7 + 3) % buttons.length;
  const btn = buttons[idx];
  const name = btn.dataset.name;
  btn.click();
  return name;
}

function playHumanToEnd(ctx, seed) {
  let clicks = 0, guard = 0;
  while (!ctx.App.draft.finished && guard < 40) {
    guard++;
    const act = ctx.App.draft.getNextAction();
    assert.ok(act, 'action should exist while not finished');
    if (act.side !== ctx.App.humanSide) {
      throw new Error('Stopped on AI turn: ' + JSON.stringify(act));
    }
    clickHumanAvailable(ctx, clicks + (seed || 0));
    clicks++;
  }
  assert.ok(ctx.App.draft.finished, 'draft should finish');
  return clicks;
}

function autoFillBuilders(ctx) {
  ['A', 'B'].forEach(function (side) {
    const btn = ctx.document.querySelector('#result-teams .btn-autofill[data-side="' + side + '"]');
    assert.ok(btn, 'autofill button should exist for ' + side);
    btn.click();
  });
}

// 双人 BP 计划：两组 9 选（含 2 体力奶妈）+ 8 禁，组成的 6 支队伍均为合法配队库队伍
const PICKS_PLAN = {
  A: ['千咲', '秧秧·玄翎', '穗穗', '心', '莉莉', '锁暝', '清宵', '莫宁', '达妮娅'],
  B: ['卜灵', '尤诺', '景燃', '仇远', '守岸人', '西格莉卡', '漂泊者', '菲比', '赞妮']
};
const BAN_PLAN = {
  A: ['丹瑾', '桃祈', '椿', '散华'],
  B: ['灯灯', '釉瑚', '珂莱塔', '折枝']
};

function activeLegalMoves(ctx) {
  // 规则合法且当前角色池可见（排除已删除角色）的候选角色名
  const poolNames = new Set(Array.from(ctx.document.querySelectorAll('#pool .char-btn')).map(function (b) { return b.dataset.name; }));
  return ctx.App.draft.legalMoves().filter(function (n) { return poolNames.has(n); });
}

function playPlannedPvp(ctx) {
  setMode(ctx, 'pvp');
  ctx.document.getElementById('btn-start').click();
  const pi = { A: 0, B: 0 }, bi = { A: 0, B: 0 };
  let guard = 0;
  while (!ctx.App.draft.finished && guard < 60) {
    guard++;
    const act = ctx.App.draft.getNextAction();
    assert.ok(act, 'pvp action should exist');
    const nm = act.action === 'ban' ? BAN_PLAN[act.side][bi[act.side]++] : PICKS_PLAN[act.side][pi[act.side]++];
    assert.ok(nm, 'missing planned move for ' + act.side + ' ' + act.action);
    assert.strictEqual(ctx.App.humanMove(nm), true, 'planned pvp move rejected: ' + nm);
  }
  assert.strictEqual(ctx.App.draft.finished, true, 'planned pvp should finish');
}

// 快速完成一局练习模式（26 步全手动，无 AI 等待），用于需要一条可保存记录的测试
function playQuickPvp(ctx) {
  setMode(ctx, 'pvp');
  ctx.document.getElementById('btn-start').click();
  assert.strictEqual(ctx.App.mode, 'pvp');
  let guard = 0;
  while (!ctx.App.draft.finished && guard < 40) {
    guard++;
    const nm = ctx.App.draft.legalMoves()[0];
    assert.ok(nm, 'quick pvp legal move should exist');
    assert.strictEqual(ctx.App.humanMove(nm), true, 'quick pvp move rejected: ' + nm);
  }
  assert.strictEqual(ctx.App.draft.finished, true, 'quick pvp should finish');
}

function setTeamScore(ctx, side, idx, val) {
  const inp = ctx.document.querySelector('#builder-' + side + ' .team-score-input[data-tidx="' + idx + '"]');
  assert.ok(inp, 'team score input missing: ' + side + ' T' + (idx + 1));
  inp.value = String(val);
  inp.dispatchEvent(new ctx.window.Event('input', { bubbles: true }));
  inp.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
}

function stubDownloads(ctx) {
  const downloads = [];
  ctx.window.URL.createObjectURL = function () { return 'blob:mock'; };
  ctx.window.URL.revokeObjectURL = function () {};
  ctx.window.HTMLAnchorElement.prototype.click = function () { downloads.push(this.download || ''); };
  return downloads;
}

function installCloudMock(ctx) {
  const state = {
    records: [], deleted: {},
    teamCsv: 'key,members,dps,score,source,updatedAt\n',
    blacklist: {}, blDeleted: {},
    calls: [], teamPosts: [], recordPosts: [], blPosts: []
  };
  function handler(url, opts) {
    url = String(url);
    const method = (opts && opts.method) || 'GET';
    state.calls.push({ url: url, method: method });
    if (url.indexOf('/team_scores.csv') !== -1) return mockResponse(state.teamCsv);
    if (url.indexOf('/api/team_scores') !== -1) {
      state.teamPosts.push(opts && opts.body);
      state.teamCsv = (opts && opts.body) || state.teamCsv;
      return mockResponse(state.teamCsv);
    }
    if (url.indexOf('/bp_records.json') !== -1) {
      return mockResponse({ records: state.records, deleted: state.deleted });
    }
    if (url.indexOf('/api/bp_records') !== -1) {
      const body = JSON.parse((opts && opts.body) || '{}');
      state.recordPosts.push(body);
      state.records = body.records || [];
      state.deleted = Object.assign({}, state.deleted, body.deleted || {});
      return mockResponse({ records: state.records, deleted: state.deleted });
    }
    if (url.indexOf('/team_blacklist.json') !== -1) {
      return mockResponse({ blacklist: state.blacklist, deleted: state.blDeleted });
    }
    if (url.indexOf('/api/team_blacklist') !== -1) {
      const body = JSON.parse((opts && opts.body) || '{}');
      state.blPosts.push(body);
      state.blacklist = body.blacklist || {};
      state.blDeleted = Object.assign({}, state.blDeleted, body.deleted || {});
      return mockResponse({ blacklist: state.blacklist, deleted: state.blDeleted });
    }
    return Promise.reject(new Error('unexpected cloud url: ' + url));
  }
  ctx.App.cloud = ctx.window.WuwaBP.Cloud.create({ baseUrl: 'http://mock', fetchFn: handler });
  return state;
}

function makeOnlineServer(id, side, bothJoined) {
  return {
    id: id,
    side: side,
    seat: side,
    phase: bothJoined ? 'playing' : 'waiting',
    prefA: bothJoined ? 'first' : null,
    prefB: bothJoined ? 'second' : null,
    diceA: null, diceB: null,
    sideOfA: bothJoined ? 'A' : null,
    sideOfB: bothJoined ? 'B' : null,
    players: { A: true, B: !!bothJoined },
    moves: [], used: [],
    finished: false, winner: null,
    profileA: { name: '甲', avatar: '', wins: 3, losses: 1 },
    profileB: { name: bothJoined ? '乙' : '玩家', avatar: '', wins: 1, losses: 2 }
  };
}

function installOnlineMock(ctx, state) {
  const calls = [];
  ctx.window.fetch = function (url, opts) {
    url = String(url);
    calls.push(url);
    if (url.indexOf('/api/match/join') !== -1) {
      if (state.joinError) return mockResponse({ error: '服务器繁忙' }, 500);
      return mockResponse(state.server);
    }
    if (url.indexOf('/api/match/cancel') !== -1) return mockResponse({ ok: true });
    const m = url.match(/\/api\/match\/([^\/?]+)(?:\/([a-z]+))?/);
    if (m) {
      const id = m[1], act = m[2];
      if (state.deletedIds && state.deletedIds[id]) return mockResponse({ error: '对局不存在' }, 404);
      if (act === 'move') {
        const b = JSON.parse((opts && opts.body) || '{}');
        state.server.moves.push({ step: state.server.moves.length, side: b.side, name: b.name });
        state.server.used.push(b.name);
        if (state.server.moves.length >= 26) state.server.finished = true;
        return mockResponse(state.server);
      }
      if (act === 'undo') {
        const b = JSON.parse((opts && opts.body) || '{}');
        let idx = state.server.moves.length - 1;
        while (idx >= 0 && state.server.moves[idx].side !== b.side) idx--;
        if (idx >= 0) state.server.moves = state.server.moves.slice(0, idx);
        state.server.used = state.server.moves.map(function (x) { return x.name; });
        return mockResponse(state.server);
      }
      if (act === 'restart') {
        state.server.moves = []; state.server.used = []; state.server.finished = false;
        return mockResponse(state.server);
      }
      if (act === 'close') return mockResponse({ ok: true });
      if (act === 'finish') {
        const b = JSON.parse((opts && opts.body) || '{}');
        state.server.finished = true; state.server.winner = b.winner;
        state.finishCalls = (state.finishCalls || 0) + 1;
        return mockResponse(state.server);
      }
      if (!act) return mockResponse(state.server);
    }
    return Promise.reject(new Error('unexpected online url: ' + url));
  };
  return calls;
}

test('初始化：默认界面、4 种模式、6 个标签页、共享文档/人工队分数文本与静态区块完整', async () => {
  const ctx = createApp();
  const doc = ctx.document, App = ctx.App;
  assertNoErrors(ctx);
  // 版本文件与前端版本一致
  const versionFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'));
  assert.strictEqual(versionFile.version, '0.24');
  // 启动时的自动云拉取/版本检测走离线 mock，被拦截且不影响界面
  assert.ok(ctx.networkCalls.some(function (u) { return u.indexOf('/team_scores.csv') !== -1; }), 'cloud pull should be attempted at init');
  assert.ok(ctx.networkCalls.some(function (u) { return u.indexOf('/version.json') !== -1; }), 'update check should be attempted at init');
  assert.strictEqual(ctx.networkCalls.every(function (u) { return u.indexOf(API_HOST) === 0; }), true, 'all init requests should target cloud base and be intercepted');
  assert.strictEqual(doc.getElementById('update-banner'), null, 'no update banner when version check fails');
  // 默认面板
  assert.strictEqual(doc.getElementById('setup-panel').hidden, false);
  assert.strictEqual(doc.getElementById('draft-panel').hidden, true);
  assert.strictEqual(doc.getElementById('result-panel').hidden, true);
  assert.strictEqual(doc.querySelectorAll('#main-tabs .tab-btn').length, 6);
  const activeTab = doc.querySelector('#main-tabs .tab-btn.active');
  assert.ok(activeTab && activeTab.dataset.tab === 'draft');
  // 猫娘杯图标：favicon 与页头图标都使用本地 猫娘.png（assets/catgirl1.png）
  const iconLink = doc.querySelector('link[rel="icon"]');
  assert.ok(iconLink && iconLink.getAttribute('href') === 'assets/catgirl1.png');
  const brandIcon = doc.querySelector('.brand-icon');
  assert.ok(brandIcon && brandIcon.getAttribute('src') === 'assets/catgirl1.png');
  const iconFile = path.join(ROOT, 'assets', 'catgirl1.png');
  assert.ok(fs.existsSync(iconFile) && fs.statSync(iconFile).size > 10000);
  // 4 种模式与默认侧栏（PVE / 练习模式 / PVP / PVP 计时版，不含 aivai）
  const modeValues = Array.from(doc.querySelectorAll('input[name="play-mode"]')).map(function (r) { return r.value; });
  assert.deepStrictEqual(modeValues, ['human', 'pvp', 'online', 'timedpvp']);
  assert.strictEqual(doc.querySelector('input[name="play-mode"][value="aivai"]'), null, 'aivai mode should be removed');
  const modeCards = Array.from(doc.querySelectorAll('#mode-choice .radio-card')).map(function (c) { return c.textContent; });
  assert.ok(/PVE/.test(modeCards[0]) && /练习模式/.test(modeCards[1]) && /PVP/.test(modeCards[2]) && /PVP（计时版）/.test(modeCards[3]), modeCards.join(' | '));
  assert.ok(/60 秒/.test(modeCards[3]) && /超时自动随机/.test(modeCards[3]), 'timedpvp card should state 60s limit and auto-random');
  assert.strictEqual(doc.querySelector('input[name="play-mode"][value="human"]').checked, true);
  assert.notStrictEqual(doc.getElementById('side-choice').style.display, 'none');
  assert.strictEqual(doc.getElementById('online-choice').hidden, true);
  assert.strictEqual(doc.getElementById('timed-choice').hidden, true);
  assert.strictEqual(doc.getElementById('btn-cancel-match').hidden, true);
  assert.strictEqual(doc.getElementById('btn-start').textContent, '开始 BP');
  // 未开局不渲染角色池
  assert.strictEqual(doc.querySelectorAll('#pool .char-btn').length, 0);
  assert.strictEqual(App.model.validTeams.size > 300, true, 'preset valid teams should be loaded');
  // 所有 tab 可切换且显示对应面板
  ['records', 'weights', 'scores', 'reports', 'help', 'draft'].forEach(function (tab) {
    const btn = doc.querySelector('#main-tabs .tab-btn[data-tab="' + tab + '"]');
    btn.click();
    assert.ok(btn.classList.contains('active'));
    assert.strictEqual(doc.getElementById('tab-' + tab).hidden, false);
  });
  // 规则/说明文本（4 禁 9 选、26 步蛇形、BOSS 与环境说明）
  const helpText = doc.getElementById('tab-help').textContent;
  assert.ok(/各禁 4 名、各选 9 名/.test(helpText), 'help should state 4 bans / 9 picks');
  assert.ok(/PVE/.test(helpText) && /练习模式/.test(helpText) && /PVP（计时版）/.test(helpText), 'help should list the 4 new modes');
  assert.ok(!/AI vs AI|aivai/i.test(helpText), 'help should not mention removed AI vs AI mode');
  assert.ok(/26 步/.test(helpText));
  assert.ok(/飞廉之猩/.test(helpText) && /矩阵奇藏/.test(helpText));
  assert.ok(doc.getElementById('tab-help').querySelectorAll('table.help-table tbody tr').length >= 5);
  // 共享文档/人工队分数页文案与空状态
  const scoresText = doc.getElementById('tab-scores').textContent;
  assert.ok(/人工队分数/.test(scoresText) && /实测队伍（绝对可信）/.test(scoresText));
  assert.ok(/上传单队分数/.test(scoresText) && /预测分数表/.test(scoresText));
  assert.ok(/分数 ≥100 按结算分/.test(scoresText));
  assert.strictEqual(doc.getElementById('btn-reset-team-scores'), null, 'clear-all button should be removed');
  assert.strictEqual(doc.getElementById('team-scores-textarea'), null, 'old textarea upload UI should be removed');
  assert.ok(/还没有人工录入的队伍/.test(doc.getElementById('team-manual-list').textContent));
  // 记录/举报初始空状态
  assert.ok(/还没有保存的 BP 记录/.test(doc.getElementById('records-list').textContent));
  assert.ok(/还没有举报记录/.test(doc.getElementById('reports-list').textContent));
  assert.ok(/暂无拉黑队伍/.test(doc.getElementById('blacklist-list').textContent));
  // 人工队分数页：默认收起 22 个头像、展开全部 52 个
  doc.querySelector('#main-tabs .tab-btn[data-tab="scores"]').click();
  assert.strictEqual(doc.querySelectorAll('#manual-team-pool .manual-pool-char').length, 22);
  assert.ok(/展开全部（\d+）/.test(doc.getElementById('btn-manual-pool-toggle').textContent));
  doc.getElementById('btn-manual-pool-toggle').click();
  const activeCount = App.model.raw.roster.filter(function (c) { return !c.removed; }).length;
  assert.strictEqual(doc.querySelectorAll('#manual-team-pool .manual-pool-char').length, activeCount);
  assert.strictEqual(doc.getElementById('btn-manual-pool-toggle').textContent, '收起');
  // 权重表包含全部角色
  doc.querySelector('#main-tabs .tab-btn[data-tab="weights"]').click();
  assert.strictEqual(doc.querySelectorAll('#weight-table-body tr').length, App.model.raw.roster.length);
  assertNoErrors(ctx);
});

test('人机对局 12 局完整流程：选先后手、点击选人、AI 自动应对、自动组队、保存记录、标记靠谱', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  const totalGames = 12;
  for (let g = 0; g < totalGames; g++) {
    const humanSide = g % 2 === 0 ? 'A' : 'B';
    startHuman(ctx, humanSide);
    assert.strictEqual(App.humanSide, humanSide);
    assert.strictEqual(App.aiSide, humanSide === 'A' ? 'B' : 'A');
    assert.strictEqual(doc.getElementById('setup-panel').hidden, true);
    assert.strictEqual(doc.getElementById('draft-panel').hidden, false);

    let humanClicks = 0, guard = 0;
    while (!App.draft.finished && guard < 40) {
      guard++;
      const act = App.draft.getNextAction();
      assert.ok(act, 'action should exist while not finished');
      if (act.side === App.humanSide) {
        assert.ok(doc.getElementById('status-turn').textContent.indexOf('你的回合') !== -1);
        clickHumanAvailable(ctx, humanClicks + g);
        humanClicks++;
      } else {
        throw new Error('Stopped on AI turn: ' + JSON.stringify(act));
      }
    }
    assert.ok(App.draft.finished, 'draft should finish');
    // 显式点击「AI推荐一键填入」按钮，验证按钮可用并保持双方组队完整
    autoFillBuilders(ctx);
    assert.strictEqual(App.draft.picks.A.length, 9);
    assert.strictEqual(App.draft.picks.B.length, 9);
    assert.strictEqual(App.draft.bans.A.length, 4);
    assert.strictEqual(App.draft.bans.B.length, 4);
    const all = App.draft.bans.A.concat(App.draft.bans.B, App.draft.picks.A, App.draft.picks.B);
    assert.strictEqual(new Set(all).size, 26, '26 unique used chars');
    assert.strictEqual(humanClicks, 13, 'human should make 13 ban/pick clicks');
    // 结果面板
    assert.strictEqual(doc.getElementById('result-panel').hidden, false);
    assert.ok(/分/.test(doc.getElementById('result-summary').textContent));
    const bansText = doc.getElementById('result-bans').textContent;
    App.draft.bans.A.concat(App.draft.bans.B).forEach(function (n) {
      assert.ok(bansText.indexOf(n) !== -1, 'bans shown in result: ' + n);
    });
    assert.strictEqual(doc.querySelectorAll('#result-bans .result-ban-chip').length, 8);
    // 默认自动组队：双方各有 3 支队伍 × 3 人（+ 2 体力奶妈重复头像），至少 18 个角色块
    assert.ok(doc.querySelectorAll('#result-teams .build-char').length >= 18);
    ['A', 'B'].forEach(function (side) {
      assert.ok(App.builders[side].teams.every(function (t) { return t.length === 3; }), side + ' should be auto-filled');
      assert.strictEqual(doc.querySelectorAll('#builder-' + side + ' .team-slot .build-char').length, 9);
      assert.strictEqual(doc.querySelectorAll('#builder-' + side + ' .team-box.tier-row').length, 3);
      assert.ok(doc.querySelectorAll('#builder-' + side + ' .team-score-input').length === 3);
    });
    assert.ok(isFinite(App.result.A.totalScore) && isFinite(App.result.B.totalScore));
    assert.ok(App.result.winProbA > 0 && App.result.winProbA < 1);
    // 保存记录
    const before = App.storage.loadRecords().length;
    doc.getElementById('record-note').value = '自动测试第 ' + (g + 1) + ' 局';
    doc.getElementById('btn-save-record').click();
    const after = App.storage.loadRecords().length;
    assert.strictEqual(after, before + 1);
    assert.strictEqual(doc.getElementById('btn-save-record').disabled, true);
    const saved = App.storage.loadRecords()[0];
    assert.strictEqual(saved.note, '自动测试第 ' + (g + 1) + ' 局');
    assert.strictEqual(saved.humanSide, humanSide);
    assert.strictEqual(saved.picks.A.length, 9);
    assert.strictEqual(saved.picks.B.length, 9);
    assert.strictEqual(saved.bans.A.length, 4);
    assert.strictEqual(saved.history.length, 26);
    assert.strictEqual(saved.assignmentA.orderedTeams.length, 3);
    // 再次点击已禁用按钮不会重复保存
    doc.getElementById('btn-save-record').click();
    assert.strictEqual(App.storage.loadRecords().length, after);
    // 通过「再来一局」回到初始面板
    doc.getElementById('btn-new-game').click();
    assert.strictEqual(doc.getElementById('setup-panel').hidden, false);
    assert.strictEqual(doc.getElementById('result-panel').hidden, true);
  }
  // 记录列表 DOM 与存储一致
  doc.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  assert.strictEqual(doc.querySelectorAll('#records-list .record-item').length, totalGames);
  // 标记前 3 条靠谱
  const cbs = doc.querySelectorAll('#records-list .rec-trusted');
  assert.strictEqual(cbs.length, totalGames);
  for (let i = 0; i < 3; i++) {
    cbs[i].checked = true;
    cbs[i].dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  }
  const trustedCount = App.storage.loadRecords().filter(function (r) { return r.trusted; }).length;
  assert.strictEqual(trustedCount, 3);
  assertNoErrors(ctx);
});

test('权重录入：靠谱 BP 微调、手动编辑、重置、持久化', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  // 先制造 4 局记录并保存
  for (let g = 0; g < 4; g++) {
    startHuman(ctx, g % 2 ? 'B' : 'A');
    playHumanToEnd(ctx, g);
    doc.getElementById('btn-save-record').click();
    doc.getElementById('btn-new-game').click();
  }
  // 切到权重页
  doc.querySelector('#main-tabs .tab-btn[data-tab="weights"]').click();
  const pickerBoxes = doc.querySelectorAll('.trusted-pick');
  assert.strictEqual(pickerBoxes.length, 4);
  // 勾选 2 条记录
  pickerBoxes[0].checked = true; pickerBoxes[1].checked = true;
  const before = JSON.stringify(App.model.weights);
  doc.getElementById('btn-apply-trusted').click();
  const after = JSON.stringify(App.model.weights);
  assert.notStrictEqual(before, after, 'weights should change after applying trusted records');
  assert.ok(/已根据 2 条记录调整/.test(doc.getElementById('weight-status').textContent));
  const ov = App.storage.loadOverrides();
  assert.ok(Object.keys(ov).length > 0);
  // 权重表 input 值应与 model 一致
  const firstInput = doc.querySelector('.weight-input[data-name][data-field="base"]');
  assert.ok(firstInput);
  assert.ok(Math.abs(parseFloat(firstInput.value) - App.model.weights[firstInput.dataset.name].base) < 1e-6);
  // 手动修改一个角色并保存
  const targetName = firstInput.dataset.name;
  firstInput.value = '12.34';
  doc.getElementById('btn-save-manual-weights').click();
  assert.ok(Math.abs(App.model.weights[targetName].base - 12.34) < 1e-6, 'manual weight should apply');
  assert.ok(Math.abs(App.storage.loadOverrides()[targetName].base - 12.34) < 1e-6, 'manual weight should persist');
  assert.ok(/已保存手动权重/.test(doc.getElementById('weight-status').textContent));
  // 重置
  doc.getElementById('btn-reset-weights').click();
  assert.strictEqual(App.model.weights[targetName].base, ctx.window.WuwaBP.Data.RAW.weights[targetName].base);
  assert.strictEqual(Object.keys(App.storage.loadOverrides()).length, 0);
  assert.ok(/已重置为默认权重/.test(doc.getElementById('weight-status').textContent));
  // 新建一局时 AI 不报错
  doc.querySelector('#main-tabs .tab-btn[data-tab="draft"]').click();
  startHuman(ctx, 'A');
  playHumanToEnd(ctx, 0);
  assertNoErrors(ctx);
});

test('导入导出（文本）：记录、权重、人工队分数、黑名单、举报在新实例完整还原', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  playQuickPvp(ctx);
  doc.getElementById('record-note').value = '文本导出测试';
  doc.getElementById('btn-save-record').click();
  assert.strictEqual(App.storage.loadRecords().length, 1);
  // 写入权重、人工队分数、黑名单、举报（取合法库里的两支不同队伍）
  const entries = Array.from(App.model.validTeams.values());
  assert.ok(entries.length > 2);
  const teamKeep = entries[0].members.slice();
  const teamBan = entries[1].members.slice();
  const keyKeep = teamKeep.slice().sort().join('|');
  const keyBan = teamBan.slice().sort().join('|');
  App.model.setOverrides({ '景燃': { base: 9.99 } });
  App.storage.saveOverrides({ '景燃': { base: 9.99, f2: 1, f3: 1 } });
  App.storage.saveTeamScoreOverrides({ [keyKeep]: { dps: 9.9, score: 5648, source: '导入测试', updatedAt: '2026-02-01T00:00:00.000Z' } });
  App.storage.saveTeamBlacklist({ [keyBan]: { reason: 'impossible', note: '导入拉黑', updatedAt: '2026-02-01T00:00:00.000Z' } });
  App.storage.addReport({ team: teamBan, teamKey: keyBan, side: 'A', idx: 0, reason: 'impossible', note: '导入举报', action: 'blacklist' });
  // 导出（写入文本域）
  doc.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  doc.getElementById('btn-export-records').click();
  const exported = doc.getElementById('import-textarea').value;
  assert.ok(exported.length > 100);
  const parsed = JSON.parse(exported);
  assert.strictEqual(parsed.records.length, 1);
  assert.ok(parsed.weightOverrides['景燃']);
  assert.ok(parsed.teamScoreOverrides[keyKeep]);
  assert.ok(parsed.teamBlacklist[keyBan]);
  assert.strictEqual(parsed.teamReports.length, 1);
  // 在原实例中先删记录，再导入文本
  const rid = App.storage.loadRecords()[0].id;
  App.storage.deleteRecord(rid);
  assert.strictEqual(App.storage.loadRecords().length, 0);
  doc.getElementById('import-textarea').value = exported;
  doc.getElementById('btn-import-text').click();
  assert.ok(/导入成功：新增 1 条记录/.test(doc.getElementById('import-status').textContent), doc.getElementById('import-status').textContent);
  assert.strictEqual(App.storage.loadRecords().length, 1);
  assert.ok(Math.abs(App.model.getWeight('景燃').base - 9.99) < 1e-6);
  // 重启新实例模拟换设备：用文本可完整导入
  const ctx2 = createApp();
  const App2 = ctx2.App, doc2 = ctx2.document;
  doc2.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  doc2.getElementById('import-textarea').value = exported;
  doc2.getElementById('btn-import-text').click();
  assert.strictEqual(App2.storage.loadRecords().length, 1);
  assert.strictEqual(App2.storage.loadRecords()[0].note, '文本导出测试');
  assert.ok(Math.abs(App2.model.getWeight('景燃').base - 9.99) < 1e-6);
  assert.ok(Math.abs(App2.model.teamPower(teamKeep).dps - 9.9) < 1e-6, 'team score override should restore');
  assert.strictEqual(App2.model.teamPower(teamBan).valid, false, 'blacklist should restore');
  doc2.querySelector('#main-tabs .tab-btn[data-tab="reports"]').click();
  assert.strictEqual(doc2.querySelectorAll('#reports-list .record-item').length, 1);
  assert.ok(doc2.getElementById('reports-list').textContent.indexOf('导入举报') !== -1);
  assert.ok(doc2.getElementById('blacklist-list').textContent.indexOf(teamBan.join(' / ')) !== -1);
  assertNoErrors(ctx);
  assertNoErrors(ctx2);
});

test('边界情况：非人类回合/已用角色/重复点击无效操作不改变状态', async () => {
  const ctx = createApp();
  const App = ctx.App;
  startHuman(ctx, 'B'); // 人类 B，AI A 先动
  // AI 作为 A 应该已经完成第 1 步（A ban），当前应轮到人类 B
  assert.strictEqual(App.draft.history.length, 1);
  assert.strictEqual(App.draft.history[0].side, 'A');
  const usedName = App.draft.history[0].name;
  assert.strictEqual(App.humanMove(usedName), false);
  assert.strictEqual(App.draft.history.length, 1);
  const legalName = App.draft.legalMoves()[0];
  assert.strictEqual(App.humanMove(legalName), true);
  const act = App.draft.getNextAction();
  if (act && act.side !== App.humanSide) {
    assert.strictEqual(App.humanMove(App.draft.legalMoves()[0]), false);
  }
  assert.strictEqual(App.humanMove('不存在的角色'), false);
  assertNoErrors(ctx);
});

test('头像资源：角色池 52 人、禁选板与结果组队均渲染本地头像，文件存在', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  startHuman(ctx, 'A');
  const activeCount = App.model.raw.roster.filter(function (c) { return !c.removed; }).length;
  assert.strictEqual(activeCount, 52);
  const poolButtons = Array.from(doc.querySelectorAll('#pool .char-btn'));
  assert.strictEqual(poolButtons.length, 52);
  poolButtons.forEach(function (btn) {
    const img = btn.querySelector('img.char-avatar');
    assert.ok(img, 'pool button should have avatar img: ' + btn.dataset.name);
    assert.ok(/^assets\/avatars\/\d+\.webp$/.test(img.getAttribute('src')), 'bad avatar src: ' + img.getAttribute('src'));
    const filePath = path.join(ROOT, img.getAttribute('src'));
    assert.ok(fs.existsSync(filePath) && fs.statSync(filePath).size > 2000, 'avatar file missing/empty: ' + filePath);
  });
  // 走 4 步后禁选板应出现头像
  let clicks = 0, guard = 0;
  while (!App.draft.finished && guard < 40 && clicks < 4) {
    guard++;
    const act = App.draft.getNextAction();
    if (act.side === App.humanSide) { clickHumanAvailable(ctx, clicks); clicks++; }
    else throw new Error('unexpected AI stop');
  }
  const slotImgs = doc.querySelectorAll('#boards .slot-avatar');
  assert.ok(slotImgs.length >= 2, 'board slots should show avatars, got ' + slotImgs.length);
  // 完成整局，结果面板组队成员应有头像
  guard = 0;
  while (!App.draft.finished && guard < 40) {
    guard++;
    const act = App.draft.getNextAction();
    if (act.side === App.humanSide) { clickHumanAvailable(ctx, clicks); clicks++; }
  }
  assert.ok(App.draft.finished);
  autoFillBuilders(ctx);
  const resultImgs = doc.querySelectorAll('#result-teams .build-char img');
  assert.ok(resultImgs.length >= 18, 'result panel should show member avatars, got ' + resultImgs.length);
  resultImgs.forEach(function (img) {
    const src = img.getAttribute('src');
    assert.ok(/^assets\/avatars\/\d+\.webp$/.test(src), 'result avatar src invalid: ' + src);
    assert.ok(fs.existsSync(path.join(ROOT, src)), 'result avatar file missing: ' + src);
  });
  assertNoErrors(ctx);
});

test('BP 阶段提示：BAN 红色框/大头像、PICK 绿色框、棋盘 BAN(4)/PICK(9) 标签与角色池反馈', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  startHuman(ctx, 'A');
  // 0.08 棋盘标签：4 禁 9 选
  ['A', 'B'].forEach(function (side) {
    const labels = Array.from(doc.querySelectorAll('#board-' + side + ' .slot-row-label')).map(function (el) { return el.textContent; });
    assert.deepStrictEqual(labels, ['BAN（4）', 'PICK（9）'], side + ' board labels should be BAN(4)/PICK(9)');
    assert.strictEqual(doc.querySelectorAll('#bans-' + side + ' .slot.ban-slot').length, 4);
    assert.strictEqual(doc.querySelectorAll('#picks-' + side + ' .slot.pick-slot').length, 9);
  });
  let clicks = 0, guard = 0, sawBanPhase = false, sawPickPhase = false, filledBanSeen = false;
  while (!App.draft.finished && guard < 60) {
    guard++;
    const act = App.draft.getNextAction();
    if (!act) break;
    assert.ok(act.side === App.humanSide, 'should always be human turn in this loop');
    if (act.action === 'ban') {
      sawBanPhase = true;
      assert.ok(doc.getElementById('phase-banner').classList.contains('ban'), 'phase banner should be red BAN');
      assert.ok(/禁用阶段 BAN/.test(doc.getElementById('phase-banner').textContent), doc.getElementById('phase-banner').textContent);
      assert.ok(/A 方/.test(doc.getElementById('phase-banner').textContent));
      assert.ok(doc.getElementById('status-card').classList.contains('phase-ban'));
      assert.ok(doc.getElementById('pool-card').classList.contains('phase-ban'));
      assert.ok(doc.getElementById('board-A').classList.contains('active-turn'));
      assert.ok(doc.getElementById('board-A').classList.contains('phase-ban'));
      assert.ok(doc.getElementById('bans-A').classList.contains('ban-row-active'), 'active BAN row should have red frame class');
      assert.ok(!doc.getElementById('bans-B').classList.contains('ban-row-active'));
      assert.ok(/禁用/.test(doc.getElementById('pool-hint').textContent));
      const banSlots = doc.querySelectorAll('#bans-A .slot.ban-slot');
      assert.strictEqual(banSlots.length, 4);
      assert.ok(doc.getElementById('bans-A').querySelectorAll('.slot.ban-slot.filled img.slot-avatar.ban-avatar').length >= 1 || App.draft.bans.A.length === 0);
      if (doc.getElementById('bans-A').querySelectorAll('.slot.ban-slot.filled img.slot-avatar.ban-avatar').length > 0) {
        filledBanSeen = true;
        assert.ok(doc.querySelector('#bans-A .ban-x'));
      }
    } else {
      sawPickPhase = true;
      assert.strictEqual(act.action, 'pick');
      assert.ok(doc.getElementById('phase-banner').classList.contains('pick'), 'phase banner should be green PICK');
      assert.ok(/选择阶段 PICK/.test(doc.getElementById('phase-banner').textContent));
      assert.ok(doc.getElementById('status-card').classList.contains('phase-pick'));
      assert.ok(doc.getElementById('pool-card').classList.contains('phase-pick'));
      assert.ok(doc.getElementById('board-A').classList.contains('active-turn'));
      assert.ok(doc.getElementById('board-A').classList.contains('phase-pick'));
      assert.ok(doc.getElementById('picks-A').classList.contains('pick-row-active'));
      assert.ok(/选择/.test(doc.getElementById('pool-hint').textContent));
      assert.ok(!doc.getElementById('status-action').classList.contains('ban'));
    }
    clickHumanAvailable(ctx, clicks);
    clicks++;
    if (App.draft.bans.A.length > 0 && !App.draft.finished) {
      const imgs = doc.querySelectorAll('#bans-A .slot.ban-slot.filled img.slot-avatar.ban-avatar');
      if (imgs.length > 0) filledBanSeen = true;
    }
  }
  assert.ok(App.draft.finished, 'draft should finish');
  assert.ok(sawBanPhase && sawPickPhase, 'should see both ban and pick phases');
  assert.ok(filledBanSeen, 'should see filled ban avatar');
  // 结算页禁用区：8 个大头像红框 + 角色名
  const chips = doc.querySelectorAll('#result-bans .result-ban-chip');
  assert.strictEqual(chips.length, 8, 'result should show 8 big ban avatars');
  assert.strictEqual(doc.querySelectorAll('#result-bans .result-ban-avatar').length, 8);
  const bansText = doc.getElementById('result-bans').textContent;
  App.draft.bans.A.concat(App.draft.bans.B).forEach(function (n) { assert.ok(bansText.indexOf(n) !== -1); });
  // 样式表确认：禁用栏红框 + 大头像规则存在
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  assert.ok(css.indexOf('.ban-row-active') !== -1 && /\.slot\.ban-slot \.slot-avatar[^}]*width:\s*64px/.test(css), 'big ban avatar CSS should exist');
  assertNoErrors(ctx);
});

test('撤回与重开：人机撤回、双人撤回一步、重开确认', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document, win = ctx.window;
  startHuman(ctx, 'A');
  const aside = doc.getElementById('ai-top5-card');
  const undoBtn = doc.getElementById('btn-undo-draft');
  const restartBtn = doc.getElementById('btn-restart-draft');
  assert.ok(aside && aside.contains(undoBtn) && aside.contains(restartBtn), 'undo/restart buttons should sit in sidebar');
  assert.strictEqual(undoBtn.disabled, true, 'undo disabled at start');
  assert.strictEqual(restartBtn.disabled, false);
  // 第一次人类 BAN，AI 应随后行动
  const firstBtn = doc.querySelector('#pool .char-btn:not([disabled])');
  const firstName = firstBtn.dataset.name;
  firstBtn.click();
  assert.ok(App.draft.history.length >= 1);
  assert.strictEqual(undoBtn.disabled, false);
  // 撤回：回到第一步之前（人类 BAN 与 AI 应对一起撤销）
  undoBtn.click();
  assert.strictEqual(App.draft.history.length, 0);
  assert.strictEqual(App.draft.actionIndex, 0);
  assert.strictEqual(App.draft.getNextAction().side, 'A');
  assert.strictEqual(App.draft.getNextAction().action, 'ban');
  assert.strictEqual(undoBtn.disabled, true);
  assert.ok(!App.draft.used.has(firstName), 'undone character should be usable again');
  assert.ok(doc.querySelector('#pool .char-btn[data-name="' + firstName + '"]:not([disabled])'));
  assert.strictEqual(App.top5Log.length, 0);
  // 连走两次人类操作，再撤回只撤到上一次人类回合之前
  clickHumanAvailable(ctx, 0);
  const secondBtn = doc.querySelector('#pool .char-btn:not([disabled])');
  const secondName = secondBtn.dataset.name;
  secondBtn.click();
  const hist2 = App.draft.history.length;
  assert.ok(hist2 >= 2);
  assert.strictEqual(App.top5Log.length, hist2);
  undoBtn.click();
  assert.ok(App.draft.history.length < hist2 && App.draft.history.length >= 1);
  assert.strictEqual(App.draft.getNextAction().side, 'A', 'should return to human turn');
  assert.ok(!App.draft.used.has(secondName), 'second human action should be undone');
  assert.strictEqual(App.top5Log.length, App.draft.history.length, 'top5 log trimmed with undo');
  // 重开：同一模式和先后手从第 1 步重新开始
  restartBtn.click();
  assert.strictEqual(App.draft.history.length, 0);
  assert.strictEqual(App.mode, 'human');
  assert.strictEqual(App.humanSide, 'A');
  assert.strictEqual(App.draft.getNextAction().actionIndex, 0);
  assert.strictEqual(App.top5Log.length, 0);
  assert.strictEqual(doc.getElementById('draft-panel').hidden, false);
  assert.strictEqual(doc.getElementById('result-panel').hidden, true);
  assert.strictEqual(undoBtn.disabled, true);
  // 双人 BP：撤回只撤一步；重开需确认（取消则不重置）
  App.showSetup();
  setMode(ctx, 'pvp');
  doc.getElementById('btn-start').click();
  assert.strictEqual(App.mode, 'pvp');
  doc.querySelector('#pool .char-btn:not([disabled])').click();
  doc.querySelector('#pool .char-btn:not([disabled])').click();
  assert.strictEqual(App.draft.history.length, 2);
  doc.getElementById('btn-undo-draft').click();
  assert.strictEqual(App.draft.history.length, 1);
  assert.strictEqual(App.draft.getNextAction().actionIndex, 1);
  const confirms = [];
  let confirmAnswer = false;
  win.confirm = function (msg) { confirms.push(msg); return confirmAnswer; };
  doc.getElementById('btn-restart-draft').click();
  assert.strictEqual(confirms.length, 1, 'pvp restart should ask confirm');
  assert.ok(/确定要重开吗/.test(confirms[0]), confirms[0]);
  assert.strictEqual(App.draft.history.length, 1, 'declined restart keeps draft');
  confirmAnswer = true;
  doc.getElementById('btn-restart-draft').click();
  assert.strictEqual(confirms.length, 2);
  assert.strictEqual(App.mode, 'pvp');
  assert.strictEqual(App.draft.history.length, 0);
  // 切回 PVE 再开局：仍是人机模式
  App.showSetup();
  setMode(ctx, 'human');
  doc.getElementById('btn-start').click();
  assert.strictEqual(App.mode, 'human');
  assert.strictEqual(App.humanSide, 'A');
  assertNoErrors(ctx);
});

test('模式入口：PVE / 练习模式 / PVP / PVP（计时版）切换文案与 timedpvp 独立入口', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  // PVE 默认：侧栏选边可见
  assert.strictEqual(doc.getElementById('btn-start').textContent, '开始 BP');
  assert.notStrictEqual(doc.getElementById('side-choice').style.display, 'none');
  assert.strictEqual(doc.getElementById('online-choice').hidden, true);
  assert.strictEqual(doc.getElementById('timed-choice').hidden, true);
  // 练习模式：隐藏选边，显示双人按钮文案
  setMode(ctx, 'pvp');
  assert.strictEqual(doc.getElementById('side-choice').style.display, 'none');
  assert.strictEqual(doc.getElementById('online-choice').hidden, true);
  assert.strictEqual(doc.getElementById('timed-choice').hidden, true);
  assert.strictEqual(doc.getElementById('btn-start').textContent, '开始双人 BP');
  // PVP：显示线上匹配提示，旧按钮文案不变
  setMode(ctx, 'online');
  assert.strictEqual(doc.getElementById('side-choice').style.display, 'none');
  assert.strictEqual(doc.getElementById('online-choice').hidden, false);
  assert.strictEqual(doc.getElementById('timed-choice').hidden, true);
  assert.strictEqual(doc.getElementById('btn-start').textContent, '开始线上对战');
  // PVP（计时版）：显示限时区与按钮文案；点击走独立 /api/timed/join，不进入旧 PVP 流程
  const callsBefore = ctx.networkCalls.length;
  setMode(ctx, 'timedpvp');
  assert.strictEqual(doc.getElementById('side-choice').style.display, 'none');
  assert.strictEqual(doc.getElementById('online-choice').hidden, true);
  assert.strictEqual(doc.getElementById('timed-choice').hidden, false);
  assert.strictEqual(doc.getElementById('btn-start').textContent, '开始限时 PVP');
  assert.strictEqual(doc.getElementById('btn-start').disabled, false);
  assert.ok(doc.getElementById('timed-status').textContent.length > 0);
  assert.strictEqual(doc.getElementById('timed-timer').hidden, true, 'timed timer hidden outside playing');
  doc.getElementById('btn-start').click();
  await tick(20);
  assert.strictEqual(App.mode, 'human', 'timedpvp offline join failure should not enter a draft game');
  assert.strictEqual(App.draft, null);
  assert.strictEqual(App.onlineMatch, null);
  assert.strictEqual(App.timedMatch, null);
  assert.strictEqual(doc.getElementById('setup-panel').hidden, false);
  assert.strictEqual(doc.getElementById('draft-panel').hidden, true);
  assert.ok(/加入失败/.test(doc.getElementById('timed-status').textContent), doc.getElementById('timed-status').textContent);
  const newCalls = ctx.networkCalls.slice(callsBefore);
  assert.strictEqual(newCalls.length, 1, 'timedpvp should trigger exactly one limited-match join request');
  assert.ok(newCalls[0].indexOf('/api/timed/join') !== -1, newCalls[0]);
  assert.ok(newCalls[0].indexOf('/api/match/') === -1, 'timedpvp must not touch old /api/match');
  assert.strictEqual(doc.getElementById('btn-start').disabled, false);
  assert.strictEqual(doc.getElementById('btn-start').textContent, '开始限时 PVP');
  assert.strictEqual(doc.getElementById('timed-timer').hidden, true);
  // 切回 PVE 恢复正常
  setMode(ctx, 'human');
  assert.strictEqual(doc.getElementById('btn-start').textContent, '开始 BP');
  assert.strictEqual(doc.getElementById('side-choice').style.display, '');
  assert.strictEqual(doc.getElementById('online-choice').hidden, true);
  assert.strictEqual(doc.getElementById('timed-choice').hidden, true);
  assertNoErrors(ctx);
});

test('PVE 训练计时器：每步 60 秒倒计时，超时仅显示不处罚且不自动落子', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  assert.strictEqual(doc.getElementById('pve-timer').hidden, true, 'PVE timer hidden before game');
  assert.strictEqual(App.pveClock, null);
  // 我方先手：开局进入我方 BAN，训练计时启动
  startHuman(ctx, 'A');
  assert.strictEqual(App.mode, 'human');
  assert.ok(App.pveClock && App.pveClock.actionIndex === 0, 'PVE clock should start at actionIndex 0');
  assert.strictEqual(App.pveClock.durationMs, 60000);
  assert.strictEqual(doc.getElementById('pve-timer').hidden, false);
  assert.strictEqual(doc.getElementById('pve-timer').getAttribute('data-step-index'), '0');
  assert.ok(/剩余 (60|59|58) 秒/.test(doc.getElementById('pve-timer-text').textContent), doc.getElementById('pve-timer-text').textContent);
  // 同一局面重复渲染不重置当前步计时
  const started0 = App.pveClock.startedAt;
  App.renderDraft();
  assert.strictEqual(App.pveClock.startedAt, started0, 're-render same step must not reset timer');
  // 最后 5 秒进入提醒态
  App.pveClock.startedAt = App._pveNow() - 56000;
  App._renderPveTimer();
  assert.strictEqual(doc.getElementById('pve-timer').classList.contains('warn'), true);
  // 模拟超时 65 秒：只显示超时，不自动落子、不锁池、不判负
  const histBefore = App.draft.history.length;
  App.pveClock.startedAt = App._pveNow() - 65000;
  App._renderPveTimer();
  const timerEl = doc.getElementById('pve-timer');
  assert.strictEqual(timerEl.classList.contains('expired'), true);
  assert.ok(/超时 \+5 秒（仅计时）/.test(doc.getElementById('pve-timer-text').textContent), doc.getElementById('pve-timer-text').textContent);
  assert.ok(/仅计时|不处罚/.test(timerEl.getAttribute('title') || '') || /仅计时/.test(doc.getElementById('pve-timer-text').textContent));
  assert.strictEqual(App.draft.history.length, histBefore, 'overtime must not auto move');
  assert.strictEqual(App._isHumanTurn(), true);
  assert.ok(doc.querySelectorAll('#pool .char-btn:not([disabled])').length > 0, 'pool must stay enabled after overtime');
  // 超时后仍可正常选人；进入下一步人类回合时重新获得 60 秒
  clickHumanAvailable(ctx, 0);
  assert.ok(App.draft.history.length > histBefore, 'human move should work after overtime');
  if (!App.draft.finished) {
    const nextAct = App.draft.getNextAction();
    assert.strictEqual(App.mode, 'human');
    if (nextAct.side === App.humanSide) {
      assert.strictEqual(App.pveClock.actionIndex, nextAct.actionIndex, 'new human action gets new clock');
      assert.ok(App._pveRemainingMs() > 55000, 'new human turn resets ~60s: ' + App._pveRemainingMs());
    }
  }
  // 切到练习模式：不显示训练计时
  App.showSetup();
  assert.strictEqual(App.pveClock, null);
  assert.strictEqual(doc.getElementById('pve-timer').hidden, true);
  setMode(ctx, 'pvp');
  doc.getElementById('btn-start').click();
  assert.strictEqual(doc.getElementById('pve-timer').hidden, true);
  assert.strictEqual(App.pveClock, null);
  // 我方后手：AI 先手结束后才在 B 回合启动计时
  App.showSetup();
  setMode(ctx, 'human');
  startHuman(ctx, 'B');
  assert.strictEqual(App.draft.getNextAction().side, 'B');
  assert.ok(App.pveClock && App.pveClock.actionIndex === App.draft.getNextAction().actionIndex, 'clock starts on first human turn as B');
  // 重开重置为完整 60 秒
  App.pveClock.startedAt = App._pveNow() - 40000;
  App.restartDraft();
  assert.ok(App.pveClock && App._pveRemainingMs() > 55000, 'restart resets clock');
  // 打完清空并隐藏计时
  playHumanToEnd(ctx, 1);
  assert.strictEqual(App.draft.finished, true);
  assert.strictEqual(App.pveClock, null);
  assert.strictEqual(doc.getElementById('pve-timer').hidden, true);
  assertNoErrors(ctx);
});

test('导入导出 UI：下载触发、文件导入(FileReader)、非法内容提示、重复导入与完整还原', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  playQuickPvp(ctx);
  doc.getElementById('record-note').value = '导出测试备注';
  doc.getElementById('btn-save-record').click();
  assert.strictEqual(App.storage.loadRecords().length, 1);
  // 标靠谱 + 手动改权重
  App.storage.updateRecord(App.storage.loadRecords()[0].id, { trusted: true });
  doc.querySelector('#main-tabs .tab-btn[data-tab="weights"]').click();
  const inp = doc.querySelector('.weight-input[data-field="base"]');
  const targetName = inp.dataset.name;
  inp.value = '9.87';
  doc.getElementById('btn-save-manual-weights').click();
  // 导出：验证文本域内容 + 下载路径（stub Blob URL 与 a.click）
  const downloads = stubDownloads(ctx);
  doc.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  doc.getElementById('btn-export-records').click();
  assert.strictEqual(downloads.length, 1, 'download anchor should be clicked once');
  assert.ok(/^wuwa_bp_records_\d+\.json$/.test(downloads[0]), downloads[0]);
  const exported = doc.getElementById('import-textarea').value;
  const parsed = JSON.parse(exported);
  assert.strictEqual(parsed.records.length, 1);
  assert.strictEqual(parsed.records[0].note, '导出测试备注');
  assert.strictEqual(parsed.records[0].trusted, true);
  assert.strictEqual(parsed.records[0].picks.A.length, 9);
  assert.ok(Math.abs(parsed.weightOverrides[targetName].base - 9.87) < 1e-6);
  // 非法 JSON 导入：提示错误，不改变记录/权重
  doc.getElementById('import-textarea').value = '{bad json';
  doc.getElementById('btn-import-text').click();
  assert.ok(/导入失败/.test(doc.getElementById('import-status').textContent));
  assert.strictEqual(App.storage.loadRecords().length, 1);
  assert.ok(Math.abs(App.model.getWeight(targetName).base - 9.87) < 1e-6);
  // 非法结构
  doc.getElementById('import-textarea').value = '[]';
  doc.getElementById('btn-import-text').click();
  assert.ok(/导入失败/.test(doc.getElementById('import-status').textContent));
  assert.strictEqual(App.storage.loadRecords().length, 1);
  // 重复导入：不新增
  doc.getElementById('import-textarea').value = exported;
  doc.getElementById('btn-import-text').click();
  assert.ok(/新增 0 条/.test(doc.getElementById('import-status').textContent), doc.getElementById('import-status').textContent);
  assert.ok(/1 条重复记录/.test(doc.getElementById('import-status').textContent));
  assert.strictEqual(App.storage.loadRecords().length, 1);
  // 清空记录后通过文件输入导入（FileReader 异步）
  App.storage.deleteRecord(App.storage.loadRecords()[0].id);
  App.renderRecords();
  const fileInput = doc.getElementById('file-import-records');
  const file = new ctx.window.File([exported], 'bp_records.json', { type: 'application/json' });
  Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
  fileInput.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  await tick(100);
  assert.strictEqual(App.storage.loadRecords().length, 1, 'file import should restore record');
  assert.ok(/导入成功/.test(doc.getElementById('import-status').textContent));
  assert.strictEqual(App.storage.loadRecords()[0].note, '导出测试备注');
  assert.strictEqual(App.storage.loadRecords()[0].trusted, true);
  assert.ok(Math.abs(App.model.getWeight(targetName).base - 9.87) < 1e-6);
  // 新建实例导入同一份导出：记录、备注、靠谱、权重完整还原
  const ctx2 = createApp();
  const App2 = ctx2.App, doc2 = ctx2.document;
  doc2.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  doc2.getElementById('import-textarea').value = exported;
  doc2.getElementById('btn-import-text').click();
  assert.strictEqual(App2.storage.loadRecords().length, 1);
  const rec2 = App2.storage.loadRecords()[0];
  assert.strictEqual(rec2.note, '导出测试备注');
  assert.strictEqual(rec2.trusted, true);
  assert.ok(Math.abs(App2.model.getWeight(targetName).base - 9.87) < 1e-6);
  assert.strictEqual(doc2.querySelector('.rec-note').value, '导出测试备注');
  assert.strictEqual(doc2.querySelector('.rec-trusted').checked, true);
  assertNoErrors(ctx);
  assertNoErrors(ctx2);
});

test('AI 胜率前五选：人机每步都展示前五名及胜率，结果页可查看每步记录', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  startHuman(ctx, 'A');
  // 布局：AI 前五选竖排放在角色池右侧（同一 play-row 内）
  const playRow = doc.getElementById('play-row');
  assert.ok(playRow, 'play-row wrapper should exist');
  assert.ok(playRow.contains(doc.getElementById('pool-card')), 'pool should be inside play-row');
  assert.ok(playRow.contains(doc.getElementById('ai-top5-card')), 'top5 should be inside play-row');
  assert.strictEqual(doc.getElementById('ai-top5-card').tagName, 'ASIDE');
  assert.strictEqual(doc.getElementById('ai-top5-card').parentElement, playRow);
  const draftCss = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  assert.ok(/\.play-row\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+320px/.test(draftCss), 'pool and top5 should sit side-by-side');
  assert.ok(/\.top5-list\s*\{[^}]*flex-direction:\s*column/.test(draftCss), 'top5 list should be vertical');
  // 前五选异步渲染（setTimeout 0）：等一拍再检查
  await tick(20);
  function top5Items() { return Array.from(doc.querySelectorAll('#ai-top5 .top5-item')); }
  assert.strictEqual(top5Items().length, 5, 'human turn should render 5 top picks');
  top5Items().forEach(function (li) {
    assert.ok(/\d+\.\d+%/.test(li.textContent), 'should show win prob: ' + li.textContent);
    assert.ok(li.querySelector('img.member-avatar'), 'should show avatar');
  });
  const probs = top5Items().map(function (li) { return parseFloat(li.querySelector('.top5-prob').textContent); });
  for (let i = 1; i < probs.length; i++) assert.ok(probs[i - 1] >= probs[i] - 1e-9);
  // 走完整局，每步人类回合都展示 5 个候选
  let clicks = 0, guard = 0;
  while (!App.draft.finished && guard < 40) {
    guard++;
    const act = App.draft.getNextAction();
    if (act.side === App.humanSide) {
      await tick(20);
      assert.strictEqual(top5Items().length, 5, 'each human turn should show 5 candidates');
      clickHumanAvailable(ctx, clicks);
      clicks++;
    } else throw new Error('unexpected AI stop');
  }
  assert.ok(App.draft.finished);
  await tick(20);
  const logText = doc.getElementById('draft-log').textContent;
  const occurrences = (logText.match(/AI前五：/g) || []).length;
  assert.strictEqual(occurrences, 26, 'top5 should be logged for all 26 actions, got ' + occurrences);
  const resLines = doc.querySelectorAll('#result-top5-list .rt5-line');
  assert.strictEqual(resLines.length, 26, 'result top5 list should have 26 steps, got ' + resLines.length);
  assert.ok(/\d+\.\d+%/.test(resLines[0].textContent));
  assertNoErrors(ctx);
});

test('双人 BP 模式：双方都由人选、无 AI 自动行动、可记录实战分数与保存记录、导入导出', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  setMode(ctx, 'pvp');
  assert.strictEqual(doc.getElementById('side-choice').style.display, 'none');
  assert.strictEqual(doc.getElementById('btn-start').textContent, '开始双人 BP');
  doc.getElementById('btn-start').click();
  assert.strictEqual(App.mode, 'pvp');
  assert.strictEqual(App.humanSide, null);
  assert.strictEqual(App.aiSide, null);
  let clicks = 0, guard = 0;
  while (!App.draft.finished && guard < 40) {
    guard++;
    const before = App.draft.history.length;
    const act = App.draft.getNextAction();
    assert.ok(doc.getElementById('status-turn').textContent.indexOf('双人 BP：轮到 ' + act.side + ' 方') !== -1);
    await tick(10);
    assert.strictEqual(doc.querySelectorAll('#ai-top5 .top5-item').length, 5);
    assert.strictEqual(App.humanMove('不存在的角色'), false);
    clickHumanAvailable(ctx, clicks + guard * 3);
    // 每次点击只推进 1 个动作，不出现 AI 自动行动
    assert.strictEqual(App.draft.history.length, before + 1, 'pvp should advance exactly one action per click');
    clicks++;
  }
  assert.strictEqual(clicks, 26, 'pvp requires 26 manual actions');
  assert.strictEqual(App.draft.finished, true);
  assert.strictEqual(doc.getElementById('result-panel').hidden, false);
  await tick(10);
  assert.ok(doc.getElementById('result-sub').textContent.indexOf('双人 BP') !== -1);
  assert.strictEqual(doc.querySelectorAll('#result-top5-list .rt5-line').length, 26);
  // 默认自动组队完整，填实战分数并保存
  doc.getElementById('record-note').value = '双人测试';
  doc.getElementById('manual-score-a').value = '5123';
  doc.getElementById('manual-score-b').value = '4877';
  doc.getElementById('btn-save-record').click();
  const rec = App.storage.loadRecords()[0];
  assert.strictEqual(rec.mode, 'pvp');
  assert.strictEqual(rec.humanSide, null);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(rec.manualScores)), { A: 5123, B: 4877 });
  assert.strictEqual(rec.note, '双人测试');
  doc.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  const recText = doc.getElementById('records-list').textContent;
  assert.ok(recText.indexOf('双人 BP') !== -1 && recText.indexOf('实战 5123 : 4877') !== -1, recText.slice(0, 300));
  // 双人 BP 记录导出/导入后 mode 与实战分数保留
  doc.getElementById('btn-export-records').click();
  const exported = doc.getElementById('import-textarea').value;
  const ctx2 = createApp();
  ctx2.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  ctx2.document.getElementById('import-textarea').value = exported;
  ctx2.document.getElementById('btn-import-text').click();
  const rec2 = ctx2.App.storage.loadRecords()[0];
  assert.strictEqual(rec2.mode, 'pvp');
  assert.strictEqual(rec2.note, '双人测试');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(rec2.manualScores)), { A: 5123, B: 4877 });
  assertNoErrors(ctx);
  assertNoErrors(ctx2);
});

test('BP 记录点开查看 BP 界面与禁选顺序：A/B 面板、26 步顺序、三队分数、旧记录兼容与交互不误触', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  playPlannedPvp(ctx);
  setTeamScore(ctx, 'A', 0, 5555);
  doc.getElementById('record-note').value = '阵容详情测试';
  doc.getElementById('btn-save-record').click();
  const saved = App.storage.loadRecords()[0];
  doc.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  let item = doc.querySelector('#records-list .record-item[data-record="' + saved.id + '"]');
  assert.ok(item, 'saved record should render');
  let detail = item.querySelector('.record-detail');
  assert.ok(detail, 'record detail container should exist');
  assert.strictEqual(detail.hidden, true, 'record detail should start collapsed');
  assert.strictEqual(item.querySelector('[data-toggle-record]').textContent, '展开阵容');
  assert.strictEqual(item.querySelector('.record-head').getAttribute('aria-expanded'), 'false');
  // 点击记录标题/卡片可展开
  item.querySelector('.record-head').click();
  assert.strictEqual(detail.hidden, false, 'clicking record head should expand detail');
  assert.strictEqual(item.classList.contains('expanded'), true);
  assert.strictEqual(item.querySelector('[data-toggle-record]').textContent, '收起阵容');
  assert.strictEqual(item.querySelector('.record-head').getAttribute('aria-expanded'), 'true');
  // BP 界面展开：A/B 两个 side-board，各 4 个 BAN 槽 + 9 个 PICK 槽，复用主 BP 棋盘样式
  assert.strictEqual(item.querySelectorAll('.record-detail .record-bp-board').length, 2, 'A/B BP boards');
  assert.strictEqual(item.querySelectorAll('.record-detail .record-bp-board .slot.ban-slot.filled.ban-filled').length, 8, '8 filled BAN slots');
  assert.strictEqual(item.querySelectorAll('.record-detail .record-bp-board .slot.pick-slot.filled').length, 18, '18 filled PICK slots');
  assert.strictEqual(item.querySelectorAll('.record-detail .record-bp-board[data-side="A"] .slot.pick-slot.filled').length, 9);
  assert.strictEqual(item.querySelectorAll('.record-detail .record-bp-board[data-side="B"] .slot.pick-slot.filled').length, 9);
  // 按时间顺序的 26 步禁选顺序（方便看跨边选取先后）
  const orderSteps = item.querySelectorAll('.record-detail .record-order-grid .record-order-step');
  assert.strictEqual(orderSteps.length, 26, '26 chronological steps');
  assert.strictEqual(orderSteps.length, saved.history.length);
  saved.history.forEach(function (h, idx) {
    const txt = orderSteps[idx].textContent;
    assert.ok(txt.indexOf(String(idx + 1)) === 0 || txt[0] === String(idx + 1), 'step number ' + (idx + 1) + ': ' + txt);
    assert.ok(txt.indexOf(h.side) !== -1, 'side ' + h.side + ' at step ' + (idx + 1) + ': ' + txt);
    assert.ok(txt.indexOf(h.action === 'ban' ? '禁' : '选') !== -1, 'action at step ' + (idx + 1) + ': ' + txt);
    assert.ok(txt.indexOf(h.name) !== -1, 'name ' + h.name + ' at step ' + (idx + 1) + ': ' + txt);
    assert.strictEqual(orderSteps[idx].classList.contains(h.action), true);
  });
  assert.ok(orderSteps[0].textContent.indexOf(saved.history[0].name) !== -1, 'step1 name');
  assert.ok(orderSteps[25].textContent.indexOf(saved.history[25].name) !== -1, 'step26 name');
  // 选好的阵容（放在可展开的三队阵容区）：双方 3 队 × 3 人 = 18 个角色块，6 行队伍
  assert.strictEqual(item.querySelectorAll('.record-detail .record-detail-side').length, 2);
  assert.strictEqual(item.querySelectorAll('.record-detail .record-team-row').length, 6, '3 teams per side');
  assert.strictEqual(item.querySelectorAll('.record-detail .record-team-member').length, 18, '18 picked members shown');
  assert.strictEqual(item.querySelectorAll('.record-detail .record-team-avatar').length, 18, 'avatars shown');
  assert.ok(item.querySelector('.record-teams-details'), 'team details collapsible section exists');
  saved.picks.A.concat(saved.picks.B).forEach(function (n) { assert.ok(detail.textContent.indexOf(n) !== -1, 'pick missing in detail: ' + n); });
  saved.bans.A.concat(saved.bans.B).forEach(function (n) { assert.ok(detail.textContent.indexOf(n) !== -1, 'ban missing in detail: ' + n); });
  // 手动队伍分数与备注展示
  assert.ok(/实测 5555/.test(detail.textContent), 'manual team score should show: ' + detail.textContent.slice(0, 300));
  assert.ok(/5555 分/.test(detail.textContent), 'manual score should show in team score column');
  assert.ok(detail.textContent.indexOf('阵容详情测试') !== -1, 'note should show in detail meta');
  assert.ok(/score|A \d|B \d/.test(item.textContent) || item.textContent.indexOf('A胜率') !== -1);
  // 勾选靠谱等交互不应误触展开/收起
  const cb = item.querySelector('.rec-trusted');
  cb.checked = true;
  cb.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  assert.strictEqual(item.querySelector('.record-detail').hidden, false, 'checkbox interaction must not collapse detail');
  // 重新渲染记录列表后展开状态保持
  App.renderRecords();
  item = doc.querySelector('#records-list .record-item[data-record="' + saved.id + '"]');
  assert.strictEqual(item.querySelector('.record-detail').hidden, false, 'expanded state should persist across render');
  // 点击记录正文可收起
  item.querySelector('.record-body').click();
  assert.strictEqual(item.querySelector('.record-detail').hidden, true, 'clicking record body should collapse');
  // 展开按钮可再次展开；上传按钮不应误触收起
  item.querySelector('[data-toggle-record]').click();
  assert.strictEqual(item.querySelector('.record-detail').hidden, false);
  const uploadBtn = item.querySelector('[data-upload-record]');
  uploadBtn.click();
  item = doc.querySelector('#records-list .record-item[data-record="' + saved.id + '"]');
  assert.strictEqual(item.querySelector('.record-detail').hidden, false, 'upload button must not toggle detail');
  assert.ok(/已上传/.test(doc.getElementById('record-upload-status').textContent));
  // 键盘 Enter 切换
  const head = item.querySelector('.record-head');
  head.dispatchEvent(new ctx.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.strictEqual(item.querySelector('.record-detail').hidden, true, 'keyboard Enter should toggle detail');
  // 旧记录没有 assignmentA/B 时也能点开（自动回退当前模型/选人分组）
  const legacy = JSON.parse(JSON.stringify(saved));
  legacy.id = 'rec_legacy_no_assign';
  legacy.note = '旧记录无 assignment';
  legacy.teamManualScores = null;
  legacy.manualScores = null;
  delete legacy.assignmentA;
  delete legacy.assignmentB;
  legacy.history = [];
  legacy.mode = 'human';
  legacy.humanSide = 'A';
  legacy.aiSide = 'B';
  legacy.playerA = undefined;
  legacy.playerB = undefined;
  legacy.scoreUploadedAt = null;
  legacy.uploadedTeamCount = null;
  App.storage.addRecord(legacy);
  App.renderRecords();
  const legacyItem = doc.querySelector('#records-list .record-item[data-record="rec_legacy_no_assign"]');
  assert.ok(legacyItem, 'legacy record should render');
  legacyItem.querySelector('.record-head').click();
  const legacyDetail = legacyItem.querySelector('.record-detail');
  assert.strictEqual(legacyDetail.hidden, false);
  assert.strictEqual(legacyDetail.querySelectorAll('.record-team-row').length, 6, 'legacy fallback shows 6 teams');
  assert.strictEqual(legacyDetail.querySelectorAll('.record-team-member').length, 18, 'legacy fallback shows 18 members');
  assert.strictEqual(legacyDetail.querySelectorAll('.record-bp-board .slot.pick-slot.filled').length, 18, 'legacy fallback BP boards filled');
  assert.strictEqual(legacyDetail.querySelectorAll('.record-order-step').length, 26, 'legacy history rebuilt as 26 ordered steps');
  assertNoErrors(ctx);
});

test('共享文档/人工队分数列表与预测分数表：分组折叠、搜索筛选、下载 CSV、上传后人工录入展示', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  doc.querySelector('#main-tabs .tab-btn[data-tab="scores"]').click();
  // 预测分数表按主C分组展示
  const total = App.model.validTeams.size;
  const groups = doc.querySelectorAll('#team-table-groups .team-main-group');
  assert.ok(groups.length > 0, 'should have main C groups');
  assert.strictEqual(doc.querySelectorAll('#team-table-groups .team-row').length, total);
  assert.ok(doc.getElementById('team-table-summary').textContent.indexOf('显示 ' + total + ' 支队伍') !== -1);
  const firstHead = groups[0].querySelector('.team-main-head');
  assert.ok(firstHead.querySelector('img'), 'main head should have avatar');
  // 默认折叠；点击主C标题可展开/折叠；「展开全部」全部展开
  const allRowsBoxes = Array.from(doc.querySelectorAll('#team-table-groups .team-main-rows'));
  assert.ok(allRowsBoxes.every(function (r) { return r.hidden; }), 'groups collapsed by default');
  firstHead.click();
  assert.strictEqual(allRowsBoxes[0].hidden, false, 'clicking main head should expand');
  firstHead.click();
  assert.strictEqual(allRowsBoxes[0].hidden, true);
  doc.getElementById('btn-expand-teams').click();
  assert.ok(Array.from(doc.querySelectorAll('#team-table-groups .team-main-rows')).every(function (r) { return !r.hidden; }), 'expand all should show all rows');
  // 搜索过滤
  const search = doc.getElementById('team-search');
  search.value = '爱弥斯';
  search.dispatchEvent(new ctx.window.Event('input', { bubbles: true }));
  const searchRows = doc.querySelectorAll('#team-table-groups .team-row');
  assert.ok(searchRows.length > 0 && searchRows.length < total, 'search should filter rows');
  assert.ok(/匹配「爱弥斯」/.test(doc.getElementById('team-table-summary').textContent));
  search.value = '';
  search.dispatchEvent(new ctx.window.Event('input', { bubbles: true }));
  assert.strictEqual(doc.querySelectorAll('#team-table-groups .team-row').length, total);
  // 仅人工录入筛选（尚未上传时为空）
  doc.querySelector('[data-team-filter="manual"]').click();
  assert.strictEqual(doc.querySelectorAll('#team-table-groups .team-row').length, 0);
  assert.ok(/仅人工录入 0 支/.test(doc.getElementById('team-table-summary').textContent));
  assert.ok(/没有匹配的队伍/.test(doc.getElementById('team-table-groups').textContent));
  doc.querySelector('[data-team-filter="all"]').click();
  // 通过 UI 上传一支队伍的人工分数
  const emTeam = ['爱弥斯', '琳奈', '莫宁'];
  doc.getElementById('btn-manual-pool-toggle').click();
  emTeam.forEach(function (n) {
    const btn = doc.querySelector('#manual-team-pool .manual-pool-char[data-name="' + n + '"]');
    assert.ok(btn, 'manual pool char should exist: ' + n);
    btn.click();
  });
  doc.getElementById('manual-team-score').value = '5200';
  doc.getElementById('btn-manual-add-team').click();
  assert.ok(/5200 分/.test(doc.getElementById('manual-add-status').textContent), doc.getElementById('manual-add-status').textContent);
  // 共享文档人工队分数列表
  const manualRows = doc.querySelectorAll('#team-manual-list .manual-row');
  assert.strictEqual(manualRows.length, 1);
  assert.ok(manualRows[0].textContent.indexOf('5200 分') !== -1);
  assert.ok(manualRows[0].textContent.indexOf('人工录入') !== -1);
  assert.ok(doc.querySelectorAll('#team-manual-list .manual-main-head').length >= 1);
  assert.ok(doc.getElementById('team-manual-list').textContent.indexOf('1 支') !== -1);
  assert.ok(/其中人工录入 1 支/.test(doc.getElementById('team-table-summary').textContent));
  doc.querySelector('[data-team-filter="manual"]').click();
  assert.strictEqual(doc.querySelectorAll('#team-table-groups .team-row').length, 1);
  assert.ok(/仅人工录入 1 支/.test(doc.getElementById('team-table-summary').textContent));
  doc.querySelector('[data-team-filter="all"]').click();
  // 下载预测分数 / 人工录入分数 CSV（带 v0.01/v0.02 递增版本号）
  const downloads = stubDownloads(ctx);
  doc.getElementById('btn-download-preset-csv').click();
  assert.strictEqual(downloads[0], '预测分数_v0.01.csv');
  assert.ok(/已下载预测分数 v0\.01（共 \d+ 支队伍）/.test(doc.getElementById('team-scores-status').textContent), doc.getElementById('team-scores-status').textContent);
  doc.getElementById('btn-download-raw-csv').click();
  assert.strictEqual(downloads[1], '人工录入分数_v0.02.csv');
  assert.ok(/已下载人工录入分数 v0\.02（1 支队伍/.test(doc.getElementById('team-scores-status').textContent), doc.getElementById('team-scores-status').textContent);
  assert.strictEqual(ctx.window.localStorage.getItem('wuwa_bp_manual_dl_ver'), '2');
  const rawCsv = ctx.window.WuwaBP.Cloud.overridesToCsv(App.storage.loadTeamScoreOverrides());
  assert.ok(rawCsv.split('\n')[0].indexOf('key,members,dps,score,source,updatedAt') === 0);
  assert.ok(rawCsv.indexOf('5200') !== -1 && rawCsv.indexOf('爱弥斯') !== -1);
  assert.strictEqual(downloads.length, 2);
  assertNoErrors(ctx);
});

test('单队自由上传 submitManualTeam：槽位选人、校验、分数/DPS 识别、覆盖确认、行内更新与删除', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document, win = ctx.window;
  doc.querySelector('#main-tabs .tab-btn[data-tab="scores"]').click();
  const k = 10000 * App.model.k * 0.000834 * 120;
  // 人工队分数池：默认收起 22 个、按强度排序（安娜在最前）、可展开/收起
  const poolCount = doc.querySelectorAll('#manual-team-pool .manual-pool-char').length;
  assert.strictEqual(poolCount, 22);
  assert.strictEqual(doc.querySelector('#manual-team-pool .manual-pool-char').dataset.name, '安娜');
  doc.getElementById('btn-manual-pool-toggle').click();
  const activeCount = App.model.raw.roster.filter(function (c) { return !c.removed; }).length;
  assert.strictEqual(doc.querySelectorAll('#manual-team-pool .manual-pool-char').length, activeCount);
  doc.getElementById('btn-manual-pool-toggle').click();
  assert.strictEqual(doc.querySelectorAll('#manual-team-pool .manual-pool-char').length, 22);
  doc.getElementById('btn-manual-pool-toggle').click(); // 展开供选人
  function pick(name) {
    const btn = doc.querySelector('#manual-team-pool .manual-pool-char[data-name="' + name + '"]');
    assert.ok(btn, 'manual pool char missing: ' + name);
    btn.click();
  }
  // 校验：未选满 3 人或未填分数
  doc.getElementById('btn-manual-add-team').click();
  assert.ok(/请先点选 3 名队员，再填分数\/DPS/.test(doc.getElementById('manual-add-status').textContent));
  const team1 = ['爱弥斯', '琳奈', '莫宁'];
  const key1 = team1.slice().sort().join('|');
  assert.ok(App.model.validTeams.has(key1), 'test team should be preset valid team');
  pick(team1[0]); pick(team1[1]);
  doc.getElementById('manual-team-score').value = '5200';
  doc.getElementById('btn-manual-add-team').click();
  assert.ok(/请先点选 3 名队员/.test(doc.getElementById('manual-add-status').textContent));
  // 点槽位可取消已选角色，再重新点选（按点击顺序填入空槽）
  doc.getElementById('manual-slot-1').click();
  assert.deepStrictEqual(Array.from(App.manualPicks), [team1[1]]);
  pick(team1[0]);
  assert.deepStrictEqual(Array.from(App.manualPicks), [team1[1], team1[0]]);
  assert.strictEqual(doc.getElementById('manual-slot-2').dataset.name, team1[0]);
  pick(team1[2]);
  assert.strictEqual(App.manualPicks.length, 3);
  assert.strictEqual(doc.getElementById('manual-slot-3').dataset.name, team1[2]);
  assert.deepStrictEqual(Array.from(App.manualPicks).slice().sort(), team1.slice().sort());
  // 提交结算分 5200
  doc.getElementById('manual-team-score').value = '5200';
  doc.getElementById('btn-manual-add-team').click();
  const ov = App.storage.loadTeamScoreOverrides();
  assert.ok(ov[key1], 'override should be saved');
  assert.strictEqual(ov[key1].score, 5200);
  const expDps1 = Math.round((5200 / k) * 1000) / 1000;
  assert.ok(Math.abs(ov[key1].dps - expDps1) < 1e-9);
  assert.strictEqual(ov[key1].source, '人工录入');
  assert.ok(Math.abs(App.model.teamPower(team1).dps - expDps1) < 1e-9, 'model should pick up uploaded team score');
  assert.ok(/已上传 爱弥斯 \/ 琳奈 \/ 莫宁 → 5200 分/.test(doc.getElementById('manual-add-status').textContent), doc.getElementById('manual-add-status').textContent);
  assert.ok(/已同步云端/.test(doc.getElementById('manual-add-status').textContent));
  assert.strictEqual(doc.getElementById('manual-team-score').value, '', 'score input should clear after upload');
  assert.deepStrictEqual(Array.from(App.manualPicks).slice().sort(), team1.slice().sort(), 'picked members stay selected after upload');
  // 同队改为 9.5 万 DPS（<100 按 DPS）→ 覆盖确认：先取消保留 5200，再确认覆盖
  let confirmMsgs = [];
  let confirmAnswer = false;
  win.confirm = function (msg) { confirmMsgs.push(msg); return confirmAnswer; };
  doc.getElementById('manual-team-score').value = '9.5';
  doc.getElementById('btn-manual-add-team').click();
  assert.strictEqual(confirmMsgs.length, 1);
  assert.ok(/该队伍有人已录入 5200 分/.test(confirmMsgs[0]) && /是否覆盖为 5419 分/.test(confirmMsgs[0]), confirmMsgs[0]);
  assert.ok(/已取消：保留该队伍已录入的 5200 分/.test(doc.getElementById('manual-add-status').textContent), doc.getElementById('manual-add-status').textContent);
  assert.strictEqual(App.storage.loadTeamScoreOverrides()[key1].score, 5200);
  assert.strictEqual(doc.getElementById('manual-team-score').value, '9.5', 'declined upload keeps input');
  confirmAnswer = true;
  doc.getElementById('btn-manual-add-team').click();
  assert.strictEqual(confirmMsgs.length, 2);
  const ov2 = App.storage.loadTeamScoreOverrides();
  assert.ok(Math.abs(ov2[key1].dps - 9.5) < 1e-9);
  assert.strictEqual(ov2[key1].score, Math.round(9.5 * k));
  assert.ok(/已上传 爱弥斯 \/ 琳奈 \/ 莫宁 → 5419 分/.test(doc.getElementById('manual-add-status').textContent), doc.getElementById('manual-add-status').textContent);
  // 任意 3 人队伍（包括未收录的安可/锁暝组合）都可以上传并生效
  const freeKey = '安可|散华|锁暝';
  const freeMembers = ['安可', '散华', '锁暝'];
  assert.ok(!App.model.validTeams.has(freeKey), 'sample free team should not be in preset database');
  const freeInfoBefore = App.model.teamPower(freeMembers);
  assert.strictEqual(freeInfoBefore.source, 'invalid');
  assert.ok(Math.abs(freeInfoBefore.dps - 2500 / k) < 0.001);
  const freeRes = App.uploadSingleTeamScore(freeKey, '5200');
  assert.ok(freeRes && freeRes.score === 5200, 'unlisted team upload should succeed');
  const freeDps = Math.round((5200 / k) * 1000) / 1000;
  const freeOv = App.storage.loadTeamScoreOverrides();
  assert.ok(freeOv[freeKey], 'free team override should be saved');
  assert.ok(Math.abs(freeOv[freeKey].dps - freeDps) < 1e-9);
  assert.strictEqual(freeOv[freeKey].source, '人工录入');
  const freeInfo = App.model.teamPower(freeMembers);
  assert.strictEqual(freeInfo.valid, true);
  assert.strictEqual(freeInfo.source, '手动上传分数 · 人工录入');
  assert.ok(Math.abs(freeInfo.dps - freeDps) < 1e-9, 'model should use uploaded dps for unlisted team');
  assert.ok(isFinite(App.model.teamWaveDps(freeInfo, App.model.waves[0])));
  App.renderScores();
  const freeRow = doc.querySelector('#team-manual-list .manual-row[data-key="' + freeKey + '"]');
  assert.ok(freeRow, 'unlisted uploaded team row should render');
  assert.ok(/5200 分/.test(freeRow.textContent), freeRow.textContent);
  assert.ok(!/上传分已忽略/.test(freeRow.textContent), freeRow.textContent);
  // 记录/结算页上传也允许任意队伍（_recordTeamScoresForUpload 不再跳过未收录队伍）
  const freePack = App._recordTeamScoresForUpload({
    assignmentA: { orderedTeams: [freeMembers, ['爱弥斯', '琳奈', '莫宁'], ['景燃', '尤诺', '守岸人']] },
    teamManualScores: { A: [4500, null, null] }
  });
  assert.ok(freePack.entries.some(function (e) { return e.key === freeKey && e.score === 4500; }), 'record upload should include unlisted team');
  assert.ok(!freePack.skipped.some(function (s) { return s.indexOf('不合法') !== -1; }));
  // 清理自由上传覆盖，后续仍能验证未上传的未收录队伍默认 2500
  const cleanedOv = App.storage.loadTeamScoreOverrides();
  delete cleanedOv[freeKey];
  delete cleanedOv['卜灵|爱弥斯|莫特斐'];
  App.storage.saveTeamScoreOverrides(cleanedOv);
  App.model.setTeamOverrides(cleanedOv);
  App.renderScores();
  // 行内更新按钮：改成 6000 分
  let row = doc.querySelector('#team-manual-list .manual-row[data-key="' + key1 + '"]');
  assert.ok(row, 'manual team row should exist');
  row.querySelector('.team-row-score').value = '6000';
  row.querySelector('.btn-upload-single').click();
  assert.strictEqual(confirmMsgs.length, 3);
  assert.ok(/是否覆盖为 6000 分/.test(confirmMsgs[2]), confirmMsgs[2]);
  assert.strictEqual(App.storage.loadTeamScoreOverrides()[key1].score, 6000);
  assert.ok(/已上传 爱弥斯 \/ 琳奈 \/ 莫宁 → 6000 分/.test(doc.getElementById('team-scores-status').textContent), doc.getElementById('team-scores-status').textContent);
  row = doc.querySelector('#team-manual-list .manual-row[data-key="' + key1 + '"]');
  assert.ok(row.textContent.indexOf('6000 分') !== -1);
  // 选第二支合法队伍（主C 不同）并上传 4800，列表出现两个主C分组
  for (let i = 0; i < 3; i++) {
    const slot = doc.getElementById('manual-slot-1');
    if (slot.dataset.name) slot.click();
  }
  assert.strictEqual(App.manualPicks.length, 0);
  const entries = Array.from(App.model.validTeams.values());
  const entry1 = entries.filter(function (e) { return e.members.slice().sort().join('|') === key1; })[0];
  const entry2 = entries.filter(function (e) { return e.main !== entry1.main && e.members.indexOf('爱弥斯') === -1; })[0];
  assert.ok(entry2, 'should find second preset team with different main');
  const team2 = entry2.members.slice();
  const key2 = team2.slice().sort().join('|');
  team2.forEach(pick);
  doc.getElementById('manual-team-score').value = '4800';
  doc.getElementById('btn-manual-add-team').click();
  assert.strictEqual(doc.querySelectorAll('#team-manual-list .manual-row').length, 2);
  assert.strictEqual(Object.keys(App.storage.loadTeamScoreOverrides()).length, 2);
  const mainHeads = doc.querySelectorAll('#team-manual-list .manual-main-head');
  assert.strictEqual(mainHeads.length, 2, 'two different mains should produce two groups');
  // 删除第二支队：恢复预设分数并写删除墓碑
  const rawDps2 = entry2.dps;
  const delBtn = doc.querySelector('#team-manual-list .manual-row[data-key="' + key2 + '"] .btn-delete-manual');
  assert.ok(delBtn);
  delBtn.click();
  assert.ok(!App.storage.loadTeamScoreOverrides()[key2], 'override should be deleted');
  assert.ok(App.storage.loadDeletedTeamScores()[key2], 'delete tombstone should be recorded');
  assert.ok(Math.abs(App.model.teamPower(team2).dps - rawDps2) < 1e-9, 'deleted team should revert to preset dps');
  assert.ok(/已删除该队伍的人工分数/.test(doc.getElementById('team-scores-status').textContent));
  assert.strictEqual(doc.querySelectorAll('#team-manual-list .manual-row').length, 1);
  // 不在合法配队库里的队伍默认 2500 分弱队（valid=true, weak=true, source=invalid）
  const namesActive = App.model.raw.roster.filter(function (c) { return !c.removed; }).map(function (c) { return c.name; });
  let invalidTrio = null;
  outer:
  for (let i = 0; i < 10 && !invalidTrio; i++) {
    for (let j = i + 1; j < 12 && !invalidTrio; j++) {
      for (let k2 = j + 1; k2 < 14 && !invalidTrio; k2++) {
        const t = [namesActive[i], namesActive[j], namesActive[k2]];
        if (!App.model.validTeams.has(t.slice().sort().join('|'))) { invalidTrio = t; break outer; }
      }
    }
  }
  assert.ok(invalidTrio, 'should find a non-preset trio');
  const invInfo = App.model.teamPower(invalidTrio);
  assert.strictEqual(invInfo.valid, true, 'invalid default team should still be valid=true');
  assert.strictEqual(invInfo.weak, true, 'invalid default team should be weak');
  assert.strictEqual(invInfo.source, 'invalid');
  assert.ok(Math.abs(invInfo.dps - 2500 / k) < 0.001, 'invalid default team should be 2500 score');
  assertNoErrors(ctx);
});

test('举报与矫正：必须选原因、不可能拉黑、分数超标覆盖、猎奇默认 3000、黑名单云同步与导入导出', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document, win = ctx.window;
  const cloud = installCloudMock(ctx);
  playPlannedPvp(ctx);
  // 计划选人组成的 6 支队伍均为合法配队库队伍，且已自动组队
  const teamA0 = App.builders.A.teams[0].slice();
  const teamA1 = App.builders.A.teams[1].slice();
  const teamA2 = App.builders.A.teams[2].slice();
  const keys = [teamA0, teamA1, teamA2].map(function (t) { return t.slice().sort().join('|'); });
  assert.strictEqual(new Set(keys).size, 3);
  [teamA0, teamA1, teamA2].forEach(function (t) { assert.ok(App.model.validTeams.has(t.slice().sort().join('|')), 'planned team should be preset: ' + t.join('/')); });
  // 打开举报弹窗：不选原因不能提交
  const reportBtn0 = doc.querySelector('#result-teams .btn-report-team[data-side="A"][data-idx="0"]');
  assert.ok(reportBtn0 && !reportBtn0.disabled);
  reportBtn0.click();
  assert.strictEqual(doc.getElementById('report-modal').hidden, false);
  assert.ok(doc.getElementById('report-team-label').textContent.indexOf(teamA0[0]) !== -1);
  doc.getElementById('btn-submit-report').click();
  assert.ok(/请先选择举报原因/.test(doc.getElementById('report-status').textContent));
  assert.strictEqual(App.storage.loadReports().length, 0);
  // 取消关闭
  doc.getElementById('btn-cancel-report').click();
  assert.strictEqual(doc.getElementById('report-modal').hidden, true);
  // 举报「队伍不可能」→ 拉黑 + 同步云端黑名单
  reportBtn0.click();
  const rImp = doc.querySelector('input[name="report-reason"][value="impossible"]');
  rImp.checked = true; rImp.dispatchEvent(new win.Event('change', { bubbles: true }));
  doc.getElementById('report-note').value = '实际吃不到加成';
  doc.getElementById('btn-submit-report').click();
  await tick(30);
  assert.strictEqual(doc.getElementById('report-modal').hidden, true);
  assert.ok(App.storage.loadTeamBlacklist()[keys[0]], 'team should be blacklisted');
  assert.strictEqual(App.model.teamPower(teamA0).valid, false, 'blacklisted team should be invalid in model');
  assert.ok(cloud.blPosts.length >= 1 && Object.keys(cloud.blacklist).indexOf(keys[0]) !== -1, 'blacklist should sync to cloud');
  const reports = App.storage.loadReports();
  assert.strictEqual(reports.length, 1);
  assert.strictEqual(reports[0].reason, 'impossible');
  assert.strictEqual(reports[0].note, '实际吃不到加成');
  assert.strictEqual(reports[0].action, 'blacklist');
  // 举报页展示
  doc.querySelector('#main-tabs .tab-btn[data-tab="reports"]').click();
  const repText = doc.getElementById('reports-list').textContent;
  assert.ok(repText.indexOf('队伍不可能') !== -1 && repText.indexOf(teamA0[0]) !== -1);
  assert.ok(doc.getElementById('blacklist-list').textContent.indexOf(keys[0].split('|')[0]) !== -1);
  // 移除拉黑后恢复，并同步云端删除墓碑
  const unBl = doc.querySelector('#blacklist-list [data-unblacklist]');
  assert.ok(unBl);
  unBl.click();
  await tick(30);
  assert.strictEqual(Object.keys(App.storage.loadTeamBlacklist()).length, 0);
  assert.strictEqual(App.model.teamPower(teamA0).valid, true);
  assert.ok(cloud.blDeleted[keys[0]], 'unblacklist tombstone should sync to cloud');
  // 黑名单为空时导出提示
  doc.getElementById('btn-export-blacklist').click();
  assert.ok(/黑名单为空/.test(doc.getElementById('team-scores-status').textContent), doc.getElementById('team-scores-status').textContent);
  // 回到结算页举报 A 方 T2「分数严重超标」
  doc.querySelector('#main-tabs .tab-btn[data-tab="draft"]').click();
  const reportBtn1 = doc.querySelector('#result-teams .btn-report-team[data-side="A"][data-idx="1"]');
  reportBtn1.click();
  const rScore = doc.querySelector('input[name="report-reason"][value="score"]');
  rScore.checked = true; rScore.dispatchEvent(new win.Event('change', { bubbles: true }));
  assert.strictEqual(doc.getElementById('report-score-fields').hidden, false);
  doc.getElementById('btn-submit-report').click();
  assert.ok(/请填写正确的分数或 DPS/.test(doc.getElementById('report-status').textContent));
  doc.getElementById('report-correct-dps').value = '8.0';
  doc.getElementById('btn-submit-report').click();
  await tick(30);
  const rep2 = App.storage.loadReports()[0];
  assert.strictEqual(rep2.reason, 'score');
  assert.strictEqual(rep2.correctedDps, 8);
  const kFactor = 10000 * App.model.k * 0.000834 * 120;
  assert.ok(Math.abs(rep2.correctedScore - Math.round(8.0 * kFactor)) <= 1);
  const key2 = rep2.teamKey;
  assert.ok(App.storage.loadTeamScoreOverrides()[key2]);
  assert.ok(Math.abs(App.model.teamPower(teamA1).dps - 8) < 1e-6);
  // 举报矫正覆盖提示：已有 8.0 万，改为 7.0 万时拒绝覆盖应保留 8.0
  let reportConfirmMsg = '';
  win.confirm = function (msg) { reportConfirmMsg = msg; return false; };
  const reportBtn1b = doc.querySelector('#result-teams .btn-report-team[data-side="A"][data-idx="1"]');
  assert.ok(reportBtn1b, 'report button should be re-rendered after correction');
  reportBtn1b.click();
  const rScoreAgain = doc.querySelector('input[name="report-reason"][value="score"]');
  rScoreAgain.checked = true; rScoreAgain.dispatchEvent(new win.Event('change', { bubbles: true }));
  doc.getElementById('report-correct-dps').value = '7.0';
  doc.getElementById('btn-submit-report').click();
  assert.ok(/该队伍有人已录入 .* 分/.test(reportConfirmMsg) && /是否覆盖/.test(reportConfirmMsg), reportConfirmMsg);
  assert.ok(/已取消覆盖/.test(doc.getElementById('report-status').textContent));
  assert.ok(Math.abs(App.model.teamPower(teamA1).dps - 8) < 1e-6, 'declined report overwrite must keep 8.0');
  assert.strictEqual(App.storage.loadReports().length, 2, 'declined report should not add report');
  doc.getElementById('btn-cancel-report').click();
  // 举报 A 方 T3「队伍很猎奇」→ 默认 3000 分（weak=true）
  const reportBtn2 = doc.querySelector('#result-teams .btn-report-team[data-side="A"][data-idx="2"]');
  assert.ok(reportBtn2 && !reportBtn2.disabled);
  reportBtn2.click();
  const rWeird = doc.querySelector('input[name="report-reason"][value="weird"]');
  assert.ok(rWeird, 'weird reason radio should exist');
  rWeird.checked = true; rWeird.dispatchEvent(new win.Event('change', { bubbles: true }));
  assert.strictEqual(doc.getElementById('report-score-fields').hidden, true);
  doc.getElementById('btn-submit-report').click();
  await tick(30);
  const repW = App.storage.loadReports()[0];
  assert.strictEqual(repW.reason, 'weird');
  assert.strictEqual(repW.correctedScore, 3000);
  assert.strictEqual(repW.action, 'override_score_weird');
  const wTeam = App.model.teamPower(teamA2);
  assert.ok(Math.abs(wTeam.dps - 3000 / kFactor) < 0.01);
  assert.strictEqual(wTeam.weak, true, 'weird team default 3000 should be weak (<3500)');
  assert.ok(/队伍很猎奇/.test(doc.getElementById('save-status').textContent), doc.getElementById('save-status').textContent);
  // 举报列表显示 3 条
  doc.querySelector('#main-tabs .tab-btn[data-tab="reports"]').click();
  assert.strictEqual(doc.querySelectorAll('#reports-list .record-item').length, 3);
  // 黑名单为空时导出不产生下载
  const downloads = stubDownloads(ctx);
  doc.getElementById('btn-export-blacklist').click();
  assert.strictEqual(downloads.length, 0, 'blacklist empty -> no download');
  // 重新拉黑 A 方 T1 以便验证导出/导入
  const bl = App.storage.loadTeamBlacklist();
  bl[keys[0]] = { reason: 'impossible', note: 'x', updatedAt: '2026-01-01T00:00:00.000Z' };
  App.storage.saveTeamBlacklist(bl);
  App.model.setTeamBlacklist(bl);
  App.renderReports();
  doc.getElementById('btn-export-blacklist').click();
  assert.strictEqual(downloads[0], 'blacklist.json');
  assert.ok(/已导出黑名单（1 支）/.test(doc.getElementById('team-scores-status').textContent));
  // 导出 -> 新实例导入：黑名单、队伍分数覆盖、举报记录都还原
  doc.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  doc.getElementById('btn-export-records').click();
  const exported = doc.getElementById('import-textarea').value;
  const parsed = JSON.parse(exported);
  assert.strictEqual(parsed.teamReports.length, 3);
  const ctx2 = createApp();
  ctx2.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  ctx2.document.getElementById('import-textarea').value = exported;
  ctx2.document.getElementById('btn-import-text').click();
  assert.ok(ctx2.App.storage.loadTeamBlacklist()[keys[0]]);
  assert.strictEqual(ctx2.App.model.teamPower(teamA0).valid, false);
  assert.ok(Math.abs(ctx2.App.model.teamPower(teamA1).dps - 8) < 1e-6);
  assert.ok(Math.abs(ctx2.App.model.teamPower(teamA2).dps - 3000 / kFactor) < 0.01);
  assert.strictEqual(ctx2.App.storage.loadReports().length, 3);
  assertNoErrors(ctx);
  assertNoErrors(ctx2);
});

test('角色池模糊搜索 + 结算后手动组队：2 体力奶妈复用、点击交换/拖拽、分数覆盖与保存记录', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  setMode(ctx, 'pvp');
  doc.getElementById('btn-start').click();
  const activeCount = App.model.raw.roster.filter(function (c) { return !c.removed; }).length;
  assert.strictEqual(doc.querySelectorAll('#pool .char-btn').length, activeCount);
  assert.strictEqual(activeCount, 52);
  // 角色池搜索（中文名 / 拼音首字母 / 全拼 / 大小写 / 跳字），不再有角色定位筛选按钮
  assert.strictEqual(doc.querySelectorAll('#pool-filters .filter-btn').length, 0, 'role filter buttons removed');
  const search = doc.getElementById('pool-search');
  function searchNames(q) {
    search.value = q;
    search.dispatchEvent(new ctx.window.Event('input', { bubbles: true }));
    return Array.from(doc.querySelectorAll('#pool .char-btn')).map(function (x) { return x.dataset.name; });
  }
  const found = searchNames('心');
  assert.ok(found.includes('心'));
  assert.ok(found.length < activeCount && found.length > 0);
  const firstCharBtn = doc.querySelector('#pool .char-btn');
  assert.strictEqual(firstCharBtn.querySelector('.badges'), null, 'per-character role badges should be removed');
  assert.strictEqual(firstCharBtn.querySelector('.char-el'), null, 'per-character element label should be removed');
  assert.ok(firstCharBtn.querySelector('.char-name'), 'character name should stay');
  const poolCss = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  assert.ok(/\.char-avatar\s*\{[^}]*width:\s*82px/.test(poolCss), 'pool avatar should be enlarged');
  assert.ok(/input\[type="number"\]::-webkit-inner-spin-button/.test(poolCss) && /appearance:\s*textfield/.test(poolCss), 'number input spinner arrows should be hidden');
  const res = searchNames('ams');
  assert.ok(res.includes('爱弥斯'), 'initials ams should match 爱弥斯: ' + res.join(','));
  assert.ok(res.length < activeCount);
  assert.ok(searchNames('AMS').includes('爱弥斯'), 'uppercase initials should work');
  assert.ok(searchNames('suoming').includes('锁暝'), 'full pinyin suoming should match 锁暝');
  assert.ok(searchNames('sm').includes('锁暝'), 'initials sm should match 锁暝');
  assert.ok(searchNames('yyxl').includes('秧秧·玄翎'), 'initials yyxl should match 秧秧·玄翎');
  assert.ok(searchNames('爱斯').includes('爱弥斯'), 'fuzzy Chinese subsequence 爱斯 should match 爱弥斯');
  assert.ok(searchNames('lsl').includes('洛瑟菈'), 'initials lsl should match 洛瑟菈');
  assert.ok(/首字母/.test(doc.getElementById('pool-search').placeholder));
  assert.deepStrictEqual(searchNames('不存在的名字'), []);
  search.value = '';
  search.dispatchEvent(new ctx.window.Event('input', { bubbles: true }));
  assert.strictEqual(doc.querySelectorAll('#pool .char-btn').length, 52);
  assert.ok(/显示 52 \/ 52 名角色/.test(doc.getElementById('pool-filter-count').textContent), doc.getElementById('pool-filter-count').textContent);
  // 用计划选人完成双人 BP（含 2 体力奶妈 穗穗/莫宁/卜灵/守岸人）
  const pi = { A: 0, B: 0 }, bi = { A: 0, B: 0 };
  let guard = 0;
  while (!App.draft.finished && guard < 60) {
    guard++;
    const act = App.draft.getNextAction();
    const nm = act.action === 'ban' ? BAN_PLAN[act.side][bi[act.side]++] : PICKS_PLAN[act.side][pi[act.side]++];
    assert.ok(App.humanMove(nm), 'planned move failed: ' + nm);
  }
  assert.strictEqual(App.draft.finished, true);
  // 默认已自动填写双方组队：3 支队伍 × 3 人，待分配区保留 2 体力奶妈的第二个头像
  ['A', 'B'].forEach(function (side) {
    assert.strictEqual(App.builders[side].teams.length, 3);
    assert.ok(App.builders[side].teams.every(function (t) { return t.length === 3; }));
  });
  function occurrences(side, name) {
    let n = 0;
    App.builders[side].teams.forEach(function (t) { t.forEach(function (x) { if (x === name) n++; }); });
    App.builders[side].pool.forEach(function (x) { if (x === name) n++; });
    return n;
  }
  // 2 体力奶妈可出现两次（进队 + 剩余头像在池中，可复用/替补）；普通角色只出现一次
  ['穗穗', '莫宁'].forEach(function (n) { assert.strictEqual(occurrences('A', n), 2, n + ' should be reusable twice for A'); });
  ['卜灵', '守岸人'].forEach(function (n) { assert.strictEqual(occurrences('B', n), 2, n + ' should be reusable twice for B'); });
  assert.strictEqual(occurrences('A', '千咲'), 1);
  assert.strictEqual(occurrences('A', '清宵'), 1);
  assert.strictEqual(App.builders.A.pool.length, 2);
  assert.strictEqual(App.builders.B.pool.length, 2);
  ['A', 'B'].forEach(function (side) {
    const box = doc.getElementById('builder-' + side);
    assert.strictEqual(box.querySelectorAll('.team-box.tier-row').length, 3, side + ' should have 3 team rows');
    assert.strictEqual(box.querySelectorAll('.team-slot').length, 9);
    assert.strictEqual(box.querySelectorAll('.team-slot .build-char').length, 9);
    assert.strictEqual(box.querySelectorAll('.build-pool .build-char').length, 2);
    assert.strictEqual(box.querySelectorAll('.team-score-input').length, 3);
    assert.ok(box.querySelector('.builder-bench-note') && /替补（未上场）/.test(box.querySelector('.builder-bench-note').textContent));
    for (let ti = 0; ti < 3; ti++) {
      const row = box.querySelector('.team-box.tier-row[data-tidx="' + ti + '"]');
      assert.ok(row.querySelector('.team-tier strong').textContent.indexOf('T' + (ti + 1)) === 0);
      const slots = row.querySelectorAll('.team-slots .team-slot');
      assert.strictEqual(slots.length, 3, 'one row should hold exactly 3 avatar slots');
      slots.forEach(function (sl) {
        assert.ok(sl.querySelector('.build-char'), 'filled slot should have draggable char');
        assert.ok(sl.querySelector('.build-char img'), 'filled slot should show avatar');
      });
      const inp = row.querySelector('.team-score-side .team-score-input');
      assert.ok(inp, 'score input should sit right of the team row');
      assert.strictEqual(inp.dataset.side, side);
      assert.strictEqual(inp.dataset.tidx, String(ti));
      assert.ok(/^\d+$/.test(inp.placeholder), 'placeholder should show inferred score');
      assert.ok(/模型自动 \d+(\.\d+)? 分/.test(row.querySelector('.team-score-auto').textContent));
    }
  });
  assert.ok(/\d+(\.\d+)? 分/.test(doc.getElementById('result-summary').textContent));
  // 点击交换两个队伍成员
  const beforeT0 = App.builders.A.teams[0].slice(), beforeT1 = App.builders.A.teams[1].slice();
  assert.notStrictEqual(beforeT0[0], beforeT1[0]);
  doc.querySelector('#builder-A .team-slot[data-tidx="0"][data-sidx="0"] .build-char').click();
  doc.querySelector('#builder-A .team-slot[data-tidx="1"][data-sidx="0"]').click();
  assert.strictEqual(App.builders.A.teams[0][0], beforeT1[0]);
  assert.strictEqual(App.builders.A.teams[1][0], beforeT0[0]);
  // 拖拽：把 T1 首位拖回待分配区 -> A 未完成组队；再点击头像+点空槽放回
  const movedName = beforeT1[0];
  const chip = doc.querySelector('#builder-A .team-slot[data-tidx="0"][data-sidx="0"] .build-char');
  assert.ok(chip);
  let dtData = '';
  const dt = { setData: function (k, v) { dtData = v; }, getData: function () { return dtData; } };
  const dragEv = new ctx.window.Event('dragstart', { bubbles: true });
  Object.defineProperty(dragEv, 'dataTransfer', { value: dt });
  chip.dispatchEvent(dragEv);
  const poolEl = doc.querySelector('#builder-A .build-pool');
  const dropEv = new ctx.window.Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(dropEv, 'dataTransfer', { value: dt });
  poolEl.dispatchEvent(dropEv);
  assert.ok(App.builders.A.pool.indexOf(movedName) !== -1, 'dragged char should return to pool');
  assert.strictEqual(App.builders.A.teams[0].length, 2);
  assert.strictEqual(App.manualResults.A, null, 'incomplete A should have no manual result');
  assert.ok(/请先完成双方组队/.test(doc.getElementById('result-sub').textContent));
  // 点击待分配区头像，再点 T1 的空槽（第 3 个槽）
  const poolChip = doc.querySelector('#builder-A .build-pool .build-char[data-name="' + movedName + '"]');
  assert.ok(poolChip);
  poolChip.click();
  const emptySlot = doc.querySelector('#builder-A .team-slot[data-tidx="0"][data-sidx="2"]');
  assert.ok(emptySlot);
  emptySlot.click();
  assert.strictEqual(App.builders.A.teams[0].length, 3);
  assert.ok(App.manualResults.A, 'A should be complete again');
  assert.strictEqual(App.builders.A.pool.length, 2);
  // 「AI推荐一键填入」恢复最佳分队
  doc.querySelector('#result-teams .btn-autofill[data-side="A"]').click();
  assert.ok(App.manualResults.A && App.manualResults.B);
  // 队伍右侧分数输入框：手动改分覆盖自动分并更新总分/胜率/记录字段
  const scoreInpA0 = doc.querySelector('#builder-A .team-score-input[data-side="A"][data-tidx="0"]');
  assert.ok(scoreInpA0);
  scoreInpA0.value = '6789';
  scoreInpA0.dispatchEvent(new ctx.window.Event('input', { bubbles: true }));
  const mrA = App.manualResults.A;
  assert.strictEqual(mrA.teamScores[0].score, 6789, 'manual team score should override team 0 score');
  const expectTotal = 6789 + mrA.teamScores[1].score + mrA.teamScores[2].score;
  assert.ok(Math.abs(mrA.totalScore - expectTotal) < 1e-6, 'total score should sum overridden team score');
  assert.ok(/已手动覆盖/.test(doc.querySelector('#builder-A .team-score-auto').textContent));
  scoreInpA0.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  const scoreInpA0b = doc.querySelector('#builder-A .team-score-input[data-side="A"][data-tidx="0"]');
  assert.strictEqual(scoreInpA0b.value, '6789', 'manual score should persist after re-render');
  doc.getElementById('manual-score-a').value = '5001';
  doc.getElementById('manual-score-b').value = '4999';
  doc.getElementById('btn-save-record').click();
  const rec = App.storage.loadRecords()[0];
  assert.ok(rec && typeof rec.scores.A === 'number' && rec.scores.A >= 0 && typeof rec.scores.B === 'number' && rec.scores.B >= 0);
  assert.ok(rec.winProbA >= 0 && rec.winProbA <= 1);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(rec.manualScores)), { A: 5001, B: 4999 });
  assert.deepStrictEqual(Array.from(rec.teamManualScores.A), [6789, null, null]);
  assert.ok(Math.abs(rec.scores.A - Math.round(expectTotal * 10) / 10) < 0.11);
  assert.strictEqual(rec.assignmentA.orderedTeams.length, 3);
  assert.strictEqual(rec.assignmentA.bench, null, 'no fixed bench under new 9-pick rules');
  assert.deepStrictEqual(rec.assignmentA.orderedTeams, App.builders.A.teams.map(function (t) { return t.slice(); }));
  assertNoErrors(ctx);
});

test('BP 记录上传实测分数、×3 高学习率、记录自动同步服务器与删除墓碑（云 mock）', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  playPlannedPvp(ctx);
  const cloud = installCloudMock(ctx);
  [6000, 5000, 4000].forEach(function (v, i) { setTeamScore(ctx, 'A', i, v); });
  [4500, 3500, 2500].forEach(function (v, i) { setTeamScore(ctx, 'B', i, v); });
  doc.getElementById('record-note').value = '实测测试局';
  doc.getElementById('btn-save-record').click();
  await tick(60);
  const saved = App.storage.loadRecords()[0];
  assert.deepStrictEqual(Array.from(saved.teamManualScores.A), [6000, 5000, 4000]);
  assert.deepStrictEqual(Array.from(saved.teamManualScores.B), [4500, 3500, 2500]);
  assert.ok(cloud.recordPosts.length >= 1, 'saving a record should auto-upload records to server');
  assert.strictEqual(cloud.records.length, 1);
  assert.strictEqual(cloud.records[0].note, '实测测试局');
  assert.ok(/已同步 1 条本地记录/.test(doc.getElementById('records-sync-status').textContent), doc.getElementById('records-sync-status').textContent);
  // 记录页：每条记录有上传分数按钮
  doc.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  const upBtn = doc.querySelector('#records-list [data-upload-record="' + saved.id + '"]');
  assert.ok(upBtn, 'each record should have upload score button');
  const postCountBefore = cloud.recordPosts.length;
  upBtn.click();
  await tick(80);
  const ov = App.storage.loadTeamScoreOverrides();
  assert.strictEqual(Object.keys(ov).length, 6, 'six actual team scores should be uploaded');
  const kfactor = 10000 * App.model.k * 0.000834 * 120;
  const tA0 = saved.assignmentA.orderedTeams[0];
  const keyA0 = tA0.slice().sort().join('|');
  assert.ok(ov[keyA0], 'uploaded team override missing');
  assert.strictEqual(ov[keyA0].score, 6000);
  assert.ok(Math.abs(ov[keyA0].dps - Math.round((6000 / kfactor) * 1000) / 1000) < 1e-6);
  assert.ok(/BP实测记录/.test(ov[keyA0].source), ov[keyA0].source);
  assert.ok(/实测测试局/.test(ov[keyA0].source), ov[keyA0].source);
  const savedAfter = App.storage.loadRecords().find(function (r) { return r.id === saved.id; });
  assert.strictEqual(savedAfter.trusted, true, 'uploaded actual record should be auto trusted');
  assert.ok(savedAfter.scoreUploadedAt, 'record should be marked uploaded');
  assert.strictEqual(savedAfter.uploadedTeamCount, 6);
  assert.ok(/已上传 6 支队伍/.test(doc.getElementById('record-upload-status').textContent), doc.getElementById('record-upload-status').textContent);
  assert.ok(/实测分数已上传/.test(doc.querySelector('#records-list [data-record="' + saved.id + '"]').textContent));
  assert.ok(cloud.teamPosts.some(function (b) { return b && b.indexOf('BP实测记录') !== -1 && b.indexOf('6000') !== -1; }), 'team csv push should contain actual record score');
  assert.ok(cloud.recordPosts.length > postCountBefore, 'uploading record scores should also auto-sync records');
  assert.strictEqual(cloud.records.find(function (r) { return r.id === saved.id; }).trusted, true);
  // 学习率：已上传实测记录自动勾选，按 ×3 学习率（0.1→0.3）更新权重，且胜者以实际分数总和为准
  doc.querySelector('#main-tabs .tab-btn[data-tab="weights"]').click();
  const pickerTxt = doc.getElementById('trusted-record-picker').textContent;
  assert.ok(/实测 ×3 学习率/.test(pickerTxt), pickerTxt);
  const pick = doc.querySelector('.trusted-pick[data-id="' + saved.id + '"]');
  assert.ok(pick && pick.checked, 'actual uploaded record should be checked in weight picker');
  doc.getElementById('weight-lr').value = '0.1';
  const winMain = saved.picks.A.find(function (n) { return App.model.getWeight(n).is_main; });
  const loseMain = saved.picks.B.find(function (n) { return App.model.getWeight(n).is_main; });
  assert.ok(winMain && loseMain, 'should find main characters');
  const beforeWin = App.model.getWeight(winMain).base;
  const beforeLose = App.model.getWeight(loseMain).base;
  doc.getElementById('btn-apply-trusted').click();
  const afterWin = App.model.getWeight(winMain).base;
  const afterLose = App.model.getWeight(loseMain).base;
  assert.ok(Math.abs(afterWin - Math.max(1.5, Math.min(16, beforeWin * 1.15))) < 1e-6, 'actual record winner main should get 0.5*0.3 boost: ' + beforeWin + '->' + afterWin);
  assert.ok(Math.abs(afterLose - Math.max(1.5, Math.min(16, beforeLose * 0.97))) < 1e-6, 'actual record loser main should get 0.1*0.3 decay: ' + beforeLose + '->' + afterLose);
  assert.ok(/实测已上传记录按 ×3/.test(doc.getElementById('weight-status').textContent), doc.getElementById('weight-status').textContent);
  // 没有逐队分数的记录点击上传会提示且不改覆盖表
  const noScoreRec = JSON.parse(JSON.stringify(saved));
  noScoreRec.id = 'rec_nomanual_scores';
  noScoreRec.teamManualScores = null;
  noScoreRec.scoreUploadedAt = null;
  noScoreRec.uploadedTeamCount = null;
  noScoreRec.createdAt = noScoreRec.updatedAt = '2026-12-16T00:00:00.000Z';
  App.storage.addRecord(noScoreRec);
  doc.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  const beforeOv = Object.keys(App.storage.loadTeamScoreOverrides()).length;
  doc.querySelector('#records-list [data-upload-record="rec_nomanual_scores"]').click();
  assert.ok(/没有可上传的逐队实战分数/.test(doc.getElementById('record-upload-status').textContent), doc.getElementById('record-upload-status').textContent);
  assert.strictEqual(Object.keys(App.storage.loadTeamScoreOverrides()).length, beforeOv);
  // 自动拉取服务器记录并合并；删除后自动上传墓碑
  const remoteRec = JSON.parse(JSON.stringify(saved));
  remoteRec.id = 'rec_remote_sync_1';
  remoteRec.note = '云端其他设备记录';
  remoteRec.trusted = true;
  remoteRec.createdAt = remoteRec.updatedAt = '2026-12-01T00:00:00.000Z';
  remoteRec.scoreUploadedAt = null;
  remoteRec.uploadedTeamCount = null;
  remoteRec.teamManualScores = null;
  cloud.records = [remoteRec];
  const pulled = await App.pullRecordsCloud(true);
  assert.strictEqual(pulled, 1);
  assert.ok(App.storage.loadRecords().some(function (r) { return r.id === 'rec_remote_sync_1'; }), 'remote record should be merged locally');
  assert.ok(/已拉取云端 1 条/.test(doc.getElementById('records-sync-status').textContent), doc.getElementById('records-sync-status').textContent);
  await tick(60);
  assert.ok(cloud.records.some(function (r) { return r.id === 'rec_remote_sync_1'; }), 'server should retain remote record');
  doc.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  const delBtn = doc.querySelector('#records-list [data-record="rec_remote_sync_1"] [data-del]');
  assert.ok(delBtn);
  delBtn.click();
  assert.ok(/再点一次确认删除/.test(delBtn.textContent));
  delBtn.click();
  await tick(80);
  assert.ok(!App.storage.loadRecords().some(function (r) { return r.id === 'rec_remote_sync_1'; }));
  assert.ok(App.storage.loadDeletedRecords()['rec_remote_sync_1'], 'local tombstone should exist');
  assert.ok(cloud.deleted['rec_remote_sync_1'], 'delete should sync tombstone to server');
  assert.ok(!cloud.records.some(function (r) { return r.id === 'rec_remote_sync_1'; }));
  assertNoErrors(ctx);
});

test('队伍分数云同步：刷新拉取/冲突确认/上传/失败优雅处理/黑名单拉取墓碑', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document, win = ctx.window;
  doc.querySelector('#main-tabs .tab-btn[data-tab="scores"]').click();
  const cloud = installCloudMock(ctx);
  const teamEm = ['爱弥斯', '琳奈', '莫宁'];
  const teamJY = ['景燃', '尤诺', '守岸人'];
  const keyEm = teamEm.slice().sort().join('|');
  cloud.teamCsv = 'key,members,dps,score,source,updatedAt\n' +
    '爱弥斯|琳奈|莫宁,爱弥斯/琳奈/莫宁,9.01,5140,云端实测,2026-01-02T00:00:00.000Z\n' +
    '景燃|尤诺|守岸人,景燃/尤诺/守岸人,9.22,5260,云端实测,2026-01-02T00:00:00.000Z\n';
  // 点击「刷新」：先拉取云端，再上传本地
  doc.getElementById('btn-refresh-cloud').click();
  await tick(100);
  assert.ok(Math.abs(App.model.teamPower(teamEm).dps - 9.01) < 1e-6);
  assert.ok(Math.abs(App.model.teamPower(teamJY).dps - 9.22) < 1e-6);
  assert.ok(cloud.calls.some(function (c) { return c.url.indexOf('/team_scores.csv') !== -1 && c.method === 'GET'; }));
  assert.ok(cloud.calls.some(function (c) { return c.url.indexOf('/api/team_scores') !== -1 && c.method === 'POST'; }));
  assert.ok(/已上传 2 支队伍/.test(doc.getElementById('cloud-status').textContent), doc.getElementById('cloud-status').textContent);
  // 云端有人给同一支队伍填了不同分数 -> 提示是否覆盖本地
  let pullConfirmMsgs = [];
  let pullConfirmOk = false;
  win.confirm = function (msg) { pullConfirmMsgs.push(msg); return pullConfirmOk; };
  cloud.teamCsv = 'key,members,dps,score,source,updatedAt\n' +
    '爱弥斯|琳奈|莫宁,爱弥斯/琳奈/莫宁,9.35,5334,云端更新,2026-01-03T00:00:00.000Z\n';
  await App.pullCloud(true);
  assert.strictEqual(pullConfirmMsgs.length, 1, 'should prompt on cloud conflict');
  assert.ok(/该队伍有人已录入 5334 分/.test(pullConfirmMsgs[0]) && /是否覆盖/.test(pullConfirmMsgs[0]), pullConfirmMsgs[0]);
  assert.ok(Math.abs(App.model.teamPower(teamEm).dps - 9.01) < 1e-6, 'declined cloud overwrite should keep local');
  assert.ok(/1 支冲突已保留本地分数/.test(doc.getElementById('cloud-status').textContent), doc.getElementById('cloud-status').textContent);
  pullConfirmOk = true;
  await App.pullCloud(true);
  assert.strictEqual(pullConfirmMsgs.length, 2);
  assert.ok(Math.abs(App.model.teamPower(teamEm).dps - 9.35) < 1e-6, 'accepted cloud overwrite should update');
  // 本地单队上传后自动推送到云端
  win.confirm = function () { return true; };
  doc.getElementById('btn-manual-pool-toggle').click();
  const teamQx = ['清宵', '达妮娅', '莫宁'];
  teamQx.forEach(function (n) {
    doc.querySelector('#manual-team-pool .manual-pool-char[data-name="' + n + '"]').click();
  });
  doc.getElementById('manual-team-score').value = '9.88';
  doc.getElementById('btn-manual-add-team').click();
  await tick(80);
  assert.ok(cloud.teamPosts.length >= 1 && cloud.teamPosts[cloud.teamPosts.length - 1].indexOf('清宵') !== -1, 'auto push should send updated CSV');
  assert.ok(/已上传/.test(doc.getElementById('cloud-status').textContent), doc.getElementById('cloud-status').textContent);
  assert.ok(Math.abs(App.model.teamPower(teamQx).dps - 9.88) < 1e-6);
  // 拉取/上传失败优雅处理，不影响本地数据
  App.cloud = win.WuwaBP.Cloud.create({ baseUrl: 'http://mock', fetchFn: function () { return Promise.reject(new Error('network down')); } });
  const nFail = await App.pullCloud(true);
  assert.strictEqual(nFail, 0);
  assert.ok(/拉取失败/.test(doc.getElementById('cloud-status').textContent), doc.getElementById('cloud-status').textContent);
  await App.pushCloud();
  assert.ok(/上传失败/.test(doc.getElementById('cloud-status').textContent), doc.getElementById('cloud-status').textContent);
  assert.ok(Math.abs(App.model.teamPower(teamQx).dps - 9.88) < 1e-6);
  // 黑名单云端拉取：新增黑名单 -> 无效；云端墓碑 -> 恢复
  cloud.blacklist = {}; cloud.blDeleted = {};
  App.cloud = win.WuwaBP.Cloud.create({ baseUrl: 'http://mock', fetchFn: function (url) {
    url = String(url);
    if (url.indexOf('/team_blacklist.json') !== -1) return mockResponse({ blacklist: cloud.blacklist, deleted: cloud.blDeleted });
    return Promise.reject(new Error('unexpected url: ' + url));
  } });
  cloud.blacklist[keyEm] = { reason: 'impossible', note: '云端拉黑', updatedAt: '2026-01-05T00:00:00.000Z' };
  await App.pullBlacklistCloud();
  assert.ok(App.storage.loadTeamBlacklist()[keyEm]);
  assert.strictEqual(App.model.teamPower(teamEm).valid, false);
  cloud.blDeleted[keyEm] = '2026-01-06T00:00:00.000Z';
  await App.pullBlacklistCloud();
  assert.ok(!App.storage.loadTeamBlacklist()[keyEm]);
  assert.strictEqual(App.model.teamPower(teamEm).valid, true);
  assertNoErrors(ctx);
});

test('线上匹配与关闭对局 UI（无网络 mock）：等待/取消/失败提示、对手面板、落子/撤回/重开/关闭、房间解散 404', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document, win = ctx.window;
  setMode(ctx, 'online');
  assert.strictEqual(doc.getElementById('online-choice').hidden, false);
  assert.strictEqual(doc.getElementById('side-choice').style.display, 'none');
  assert.strictEqual(doc.getElementById('btn-start').textContent, '开始线上对战');
  const state = { server: makeOnlineServer('mwait', 'A', false), deletedIds: {}, joinError: false };
  const calls = installOnlineMock(ctx, state);
  // 加入失败提示
  state.joinError = true;
  doc.getElementById('btn-start').click();
  await tick(40);
  assert.ok(/加入失败：服务器繁忙/.test(doc.getElementById('online-status').textContent), doc.getElementById('online-status').textContent);
  assert.strictEqual(doc.getElementById('btn-start').disabled, false);
  assert.strictEqual(doc.getElementById('btn-start').textContent, '开始线上对战');
  assert.strictEqual(App.onlineMatch, null);
  // A 方加入：等待对手 + 显示取消匹配
  state.joinError = false;
  state.server = makeOnlineServer('mwait', 'A', false);
  doc.getElementById('btn-start').click();
  await tick(60);
  assert.ok(App.onlineMatch && App.onlineMatch.id === 'mwait');
  assert.strictEqual(App.onlineSide, 'A');
  assert.ok(/正在寻找对手中/.test(doc.getElementById('online-status').textContent), doc.getElementById('online-status').textContent);
  assert.strictEqual(doc.getElementById('btn-cancel-match').hidden, false);
  assert.strictEqual(doc.getElementById('btn-start').disabled, true);
  assert.strictEqual(doc.getElementById('btn-start').textContent, '匹配中…');
  assert.ok(App.onlineTimer, 'polling timer should be active while waiting');
  // 取消匹配
  doc.getElementById('btn-cancel-match').click();
  await tick(50);
  assert.strictEqual(App.onlineMatch, null);
  assert.strictEqual(App.onlineSide, null);
  assert.strictEqual(App.onlineTimer, null);
  assert.strictEqual(doc.getElementById('online-status').textContent, '已取消匹配。');
  assert.strictEqual(doc.getElementById('btn-start').disabled, false);
  assert.strictEqual(doc.getElementById('btn-start').textContent, '开始线上对战');
  assert.strictEqual(doc.getElementById('btn-cancel-match').hidden, true);
  // B 方加入已匹配房间：进入对局面板 + 对手信息
  const confirms = [];
  win.confirm = function (msg) { confirms.push(msg); return true; };
  state.server = makeOnlineServer('mplay', 'B', true);
  doc.getElementById('btn-start').click();
  await tick(70);
  assert.strictEqual(App.mode, 'online');
  assert.strictEqual(App.onlineSide, 'B');
  assert.strictEqual(doc.getElementById('setup-panel').hidden, true);
  assert.strictEqual(doc.getElementById('draft-panel').hidden, false);
  assert.strictEqual(doc.getElementById('btn-close-match').hidden, false);
  assert.ok(doc.getElementById('status-turn').textContent.indexOf('等待对方（A 方）') !== -1, doc.getElementById('status-turn').textContent);
  const oppText = doc.getElementById('opponent-panel').textContent;
  assert.strictEqual(doc.getElementById('opponent-panel').hidden, false);
  assert.ok(oppText.indexOf('甲') !== -1 && oppText.indexOf('3 胜 1 负') !== -1, oppText);
  assert.strictEqual(Array.from(doc.querySelectorAll('#pool .char-btn')).every(function (b) { return b.disabled; }), true, 'pool disabled when not my turn');
  assert.strictEqual(App.humanMove(App.draft.legalMoves()[0]), false, 'cannot move on opponent turn');
  assert.ok(App.onlineTimer);
  App._stopOnlinePolling(); // 手动驱动轮询，避免 1.2s 定时器干扰测试时序
  // 对手（A）落子 -> 轮到我
  let oppMove = activeLegalMoves(ctx)[0];
  state.server.moves.push({ step: 0, side: 'A', name: oppMove });
  state.server.used.push(oppMove);
  App._pollOnlineMatch();
  await tick(30);
  assert.strictEqual(App.draft.history.length, 1);
  assert.ok(doc.getElementById('status-turn').textContent.indexOf('你的回合（B 方）') !== -1, doc.getElementById('status-turn').textContent);
  const myBtn = doc.querySelector('#pool .char-btn:not([disabled])');
  assert.ok(myBtn, 'pool enabled on my turn');
  const myMoveName = myBtn.dataset.name;
  myBtn.click(); // 乐观更新：本地立即落子
  assert.strictEqual(App.draft.history.length, 2, 'optimistic local apply should be immediate');
  await tick(30);
  assert.strictEqual(state.server.moves.length, 2);
  assert.strictEqual(state.server.moves[1].name, myMoveName);
  assert.ok(doc.getElementById('status-turn').textContent.indexOf('等待对方（A 方）') !== -1);
  // 对手第二手
  oppMove = activeLegalMoves(ctx)[0];
  state.server.moves.push({ step: 2, side: 'A', name: oppMove });
  state.server.used.push(oppMove);
  App._pollOnlineMatch();
  await tick(30);
  assert.strictEqual(App.draft.history.length, 3);
  // 撤回：撤回到自己最后一手之前（对手后续一手一并去掉）
  assert.strictEqual(doc.getElementById('btn-undo-draft').disabled, false);
  doc.getElementById('btn-undo-draft').click();
  await tick(30);
  assert.strictEqual(state.server.moves.length, 1);
  assert.strictEqual(App.draft.history.length, 1);
  assert.ok(doc.getElementById('status-turn').textContent.indexOf('你的回合（B 方）') !== -1);
  assert.strictEqual(doc.getElementById('btn-undo-draft').disabled, true, 'no own move left to undo');
  // 重开（需确认）
  doc.getElementById('btn-restart-draft').click();
  await tick(30);
  assert.ok(confirms.some(function (m) { return /确定要重开吗/.test(m); }));
  assert.strictEqual(state.server.moves.length, 0);
  assert.strictEqual(App.draft.history.length, 0);
  // 关闭对局（需确认）→ 回到设置面板
  doc.getElementById('btn-close-match').click();
  await tick(50);
  assert.ok(confirms.some(function (m) { return /强制关闭本局/.test(m); }));
  assert.strictEqual(App.mode, 'human');
  assert.strictEqual(App.onlineMatch, null);
  assert.strictEqual(App.onlineSide, null);
  assert.strictEqual(App.onlineTimer, null);
  assert.strictEqual(doc.getElementById('setup-panel').hidden, false);
  assert.strictEqual(doc.getElementById('draft-panel').hidden, true);
  assert.strictEqual(doc.getElementById('result-panel').hidden, true);
  assert.strictEqual(doc.getElementById('btn-close-match').hidden, true);
  assert.strictEqual(doc.getElementById('online-status').textContent, '已关闭本局。');
  assert.strictEqual(doc.getElementById('btn-start').disabled, false);
  assert.strictEqual(doc.getElementById('btn-start').textContent, '开始线上对战');
  assert.ok(calls.some(function (u) { return u.indexOf('/close') !== -1; }));
  // 对方强制关闭后本端轮询收到 404：停止轮询、清空会话并提示房间已解散
  state.server = makeOnlineServer('m404', 'B', true);
  state.deletedIds = {};
  doc.getElementById('btn-start').click();
  await tick(70);
  assert.ok(App.onlineMatch && App.onlineMatch.id === 'm404');
  App._stopOnlinePolling();
  state.deletedIds = { m404: true };
  App._pollOnlineMatch();
  await tick(40);
  assert.strictEqual(App.onlineMatch, null);
  assert.strictEqual(App.onlineSide, null);
  assert.strictEqual(App.onlineTimer, null);
  assert.ok(/房间已解散/.test(doc.getElementById('online-status').textContent), doc.getElementById('online-status').textContent);
  assert.strictEqual(doc.getElementById('btn-start').disabled, false);
  assert.strictEqual(doc.getElementById('btn-start').textContent, '开始线上对战');
  assertNoErrors(ctx);
});

test('线上完整对局（无网络 mock）：26 步同步、结算、保存记录并导出导入保留线上模式与昵称', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  setMode(ctx, 'online');
  const state = { server: makeOnlineServer('mfull', 'B', true), deletedIds: {} };
  const calls = installOnlineMock(ctx, state);
  doc.getElementById('btn-start').click();
  await tick(70);
  assert.strictEqual(App.mode, 'online');
  assert.strictEqual(App.onlineSide, 'B');
  assert.ok(App.onlineTimer, 'polling should start');
  App._stopOnlinePolling(); // 手动驱动轮询，保证测试确定性
  let steps = 0, moves = 0;
  while (!App.draft.finished && steps < 60) {
    steps++;
    const act = App.draft.getNextAction();
    assert.ok(act, 'online next action should exist');
    if (act.side === App.onlineSide) {
      const nm = activeLegalMoves(ctx)[0];
      const btn = doc.querySelector('#pool .char-btn[data-name="' + nm + '"]');
      assert.ok(btn && !btn.disabled, 'my online turn button should be enabled: ' + nm);
      btn.click();
      moves++;
      await tick(25);
    } else {
      const nm = activeLegalMoves(ctx)[0];
      state.server.moves.push({ step: state.server.moves.length, side: act.side, name: nm });
      state.server.used.push(nm);
      if (state.server.moves.length >= 26) state.server.finished = true;
      App._pollOnlineMatch();
      await tick(25);
    }
  }
  assert.strictEqual(App.draft.finished, true, 'online draft should finish');
  await tick(80);
  assert.strictEqual(steps, 26);
  assert.strictEqual(moves, 13, 'B side should make 13 moves');
  assert.strictEqual(state.server.moves.length, 26);
  assert.strictEqual(state.server.finished, true);
  assert.ok(calls.some(function (u) { return u.indexOf('/api/match/join') !== -1; }));
  assert.ok(calls.some(function (u) { return u.indexOf('/move') !== -1; }));
  assert.ok(calls.some(function (u) { return u.indexOf('/finish') !== -1; }), 'finish endpoint should be called');
  assert.ok(calls.every(function (u) { return u.indexOf(API_HOST) === 0; }), 'all online requests go through mocked fetch');
  // 结果面板
  assert.strictEqual(doc.getElementById('result-panel').hidden, false);
  assert.strictEqual(doc.getElementById('draft-panel').hidden, true);
  assert.ok(doc.getElementById('result-sub').textContent.indexOf('线上双人 BP 对局') !== -1, doc.getElementById('result-sub').textContent);
  assert.ok(doc.getElementById('opponent-panel').textContent.indexOf('甲') !== -1);
  assert.ok(doc.querySelectorAll('#result-teams .build-char').length >= 18);
  // 保存记录：保留线上模式与双方昵称
  doc.getElementById('record-note').value = '线上实测';
  doc.getElementById('btn-save-record').click();
  const rec = App.storage.loadRecords()[0];
  assert.strictEqual(rec.mode, 'online');
  assert.strictEqual(rec.playerA, '甲');
  assert.strictEqual(rec.playerB, '乙');
  assert.strictEqual(rec.picks.A.length, 9);
  assert.strictEqual(rec.picks.B.length, 9);
  assert.strictEqual(rec.history.length, 26);
  assert.strictEqual(rec.note, '线上实测');
  doc.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  const recText = doc.getElementById('records-list').textContent;
  assert.ok(recText.indexOf('甲 vs 乙') !== -1, recText.slice(0, 200));
  assert.ok(/胜者 (甲|乙)/.test(recText));
  // 导出 -> 新实例导入：线上模式、昵称等记录字段不丢失
  doc.getElementById('btn-export-records').click();
  const exported = doc.getElementById('import-textarea').value;
  const ctx2 = createApp();
  ctx2.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  ctx2.document.getElementById('import-textarea').value = exported;
  ctx2.document.getElementById('btn-import-text').click();
  const rec2 = ctx2.App.storage.loadRecords()[0];
  assert.strictEqual(rec2.mode, 'online');
  assert.strictEqual(rec2.playerA, '甲');
  assert.strictEqual(rec2.playerB, '乙');
  assert.strictEqual(rec2.note, '线上实测');
  assert.ok(ctx2.document.getElementById('records-list').textContent.indexOf('甲 vs 乙') !== -1);
  assertNoErrors(ctx);
  assertNoErrors(ctx2);
});

(async function run() {
  const startedAt = Date.now();
  for (const t of tests) {
    try {
      await t.fn();
      passed++;
      console.log('PASS  ' + t.name);
    } catch (e) {
      console.error('FAIL  ' + t.name + '\n      ' + (e && e.stack ? e.stack : e));
      process.exitCode = 1;
    } finally {
      cleanupApps();
    }
  }
  const secs = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log('\nUI/端到端测试通过：' + passed + '/' + tests.length + '，耗时 ' + secs + 's');
  process.exit(process.exitCode || 0);
})();
