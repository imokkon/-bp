/* UI 冒烟与端到端测试（jsdom）：真实点击 DOM 走完整人机 BP 流程 12 局 + 记录/权重/导入导出 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.join(__dirname, '..');

function createApp() {
  const html = fs.readFileSync(path.join(ROOT, 'bp模拟.html'), 'utf8')
    .replace(/<script src="[^"]+"><\/script>/g, ''); // 手动注入脚本，避免 file:// 资源加载问题
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', function (e) { errors.push('jsdomError: ' + e.message); });
  vc.on('error', function (msg) { errors.push('console.error: ' + msg); });
  const dom = new JSDOM(html, {
    url: 'http://localhost/bp_sim/bp模拟.html',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole: vc
  });
  const window = dom.window;
  window.addEventListener('error', function (ev) { errors.push('window.error: ' + (ev.message || ev.error)); });
  const scripts = ['data.js', 'rules.js', 'model.js', 'ai.js', 'storage.js', 'cloud.js', 'app.js'];
  scripts.forEach(function (f) {
    const code = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
    window.eval(code);
  });
  window.document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));
  assert.ok(window.BPApp, 'BPApp should be exposed');
  return { dom: dom, window: window, document: window.document, App: window.BPApp, errors: errors };
}

let passed = 0;
const tests = [];
function test(name, fn) { tests.push({ name: name, fn: fn }); }

function autoFillBuilders(ctx) {
  ['A', 'B'].forEach(function (side) {
    const btn = ctx.document.querySelector('#result-teams .btn-autofill[data-side="' + side + '"]');
    assert.ok(btn, 'autofill button should exist for ' + side);
    btn.click();
  });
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

test('初始化：默认界面与静态区块完整', () => {
  const ctx = createApp();
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  assert.strictEqual(ctx.document.getElementById('setup-panel').hidden, false);
  assert.strictEqual(ctx.document.getElementById('draft-panel').hidden, true);
  assert.strictEqual(ctx.document.querySelectorAll('#main-tabs .tab-btn').length, 6);
  // 猫娘bp图标：favicon 与页头图标都使用本地 猫娘.png（assets/catgirl1.png）
  const iconLink = ctx.document.querySelector('link[rel="icon"]');
  assert.ok(iconLink && iconLink.getAttribute('href') === 'assets/catgirl1.png');
  const brandIcon = ctx.document.querySelector('.brand-icon');
  assert.ok(brandIcon && brandIcon.getAttribute('src') === 'assets/catgirl1.png');
  assert.ok(fs.existsSync(path.join(ROOT, 'assets', 'catgirl1.png')) && fs.statSync(path.join(ROOT, 'assets', 'catgirl1.png')).size > 10000);
  assert.ok(ctx.document.querySelectorAll('#pool .char-btn').length === 0); // 未开局不渲染池
  // 切换所有 tab 无报错
  ['records', 'weights', 'scores', 'reports', 'help', 'draft'].forEach(function (tab) {
    const btn = ctx.document.querySelector('#main-tabs .tab-btn[data-tab="' + tab + '"]');
    btn.click();
    assert.ok(btn.classList.contains('active'));
  });
  ctx.dom.window.close();
});

test('人机对局 12 局完整流程：选先后手、点击选人、AI 自动应对、保存记录、标记靠谱', () => {
  const ctx = createApp();
  const App = ctx.App;
  const totalGames = 12;
  for (let g = 0; g < totalGames; g++) {
    const humanSide = g % 2 === 0 ? 'A' : 'B';
    // 通过真实界面选择先后手并开局
    const radio = ctx.document.querySelector('input[name="human-side"][value="' + humanSide + '"]');
    radio.checked = true;
    ctx.document.getElementById('btn-start').click();
    assert.strictEqual(App.humanSide, humanSide);
    assert.strictEqual(App.aiSide, humanSide === 'A' ? 'B' : 'A');
    assert.strictEqual(ctx.document.getElementById('setup-panel').hidden, true);
    assert.strictEqual(ctx.document.getElementById('draft-panel').hidden, false);

    let humanClicks = 0, guard = 0;
    while (!App.draft.finished && guard < 40) {
      guard++;
      const act = App.draft.getNextAction();
      assert.ok(act, 'action should exist while not finished');
      if (act.side === App.humanSide) {
        // 若当前轮到人类，界面应显示你的回合且池按钮可用
        assert.ok(ctx.document.getElementById('status-turn').textContent.indexOf('你的回合') !== -1);
        clickHumanAvailable(ctx, humanClicks + g);
        humanClicks++;
      } else {
        // 正常情况下 AI 应该在点击后同步完成自己的所有回合，不应该停在这里
        throw new Error('Stopped on AI turn: ' + JSON.stringify(act));
      }
    }
    assert.ok(App.draft.finished, 'draft should finish');
    autoFillBuilders(ctx);
    assert.strictEqual(App.draft.picks.A.length, 9);
    assert.strictEqual(App.draft.picks.B.length, 9);
    assert.strictEqual(App.draft.bans.A.length, 4);
    assert.strictEqual(App.draft.bans.B.length, 4);
    const all = App.draft.bans.A.concat(App.draft.bans.B, App.draft.picks.A, App.draft.picks.B);
    assert.strictEqual(new Set(all).size, 26, '26 unique used chars');
    // 人类实际点击次数 = 人类侧 ban4 + pick9 = 13（每次点击经过 AI 响应后到下一次）
    assert.strictEqual(humanClicks, 13, 'human should make 13 ban/pick clicks');
    // 结果面板
    assert.strictEqual(ctx.document.getElementById('result-panel').hidden, false);
    const summary = ctx.document.getElementById('result-summary').textContent;
    assert.ok(/分/.test(summary));
    const bansText = ctx.document.getElementById('result-bans').textContent;
    App.draft.bans.A.concat(App.draft.bans.B).forEach(function (n) { assert.ok(bansText.indexOf(n) !== -1, 'bans shown in result: ' + n); });
    assert.ok(ctx.document.querySelectorAll('#result-teams .build-char').length >= 18);
    assert.ok(isFinite(App.result.A.totalScore) && isFinite(App.result.B.totalScore));
    assert.ok(App.result.winProbA > 0 && App.result.winProbA < 1);
    // 保存记录
    const before = App.storage.loadRecords().length;
    ctx.document.getElementById('record-note').value = '自动测试第 ' + (g + 1) + ' 局';
    ctx.document.getElementById('btn-save-record').click();
    const after = App.storage.loadRecords().length;
    assert.strictEqual(after, before + 1);
    assert.strictEqual(ctx.document.getElementById('btn-save-record').disabled, true);
    const saved = App.storage.loadRecords()[0];
    assert.strictEqual(saved.note, '自动测试第 ' + (g + 1) + ' 局');
    assert.strictEqual(saved.humanSide, humanSide);
    assert.strictEqual(saved.picks.A.length, 9);
    assert.strictEqual(saved.picks.B.length, 9);
    assert.strictEqual(saved.history.length, 26);
    // 再次点击已禁用按钮不会重复保存
    ctx.document.getElementById('btn-save-record').click();
    assert.strictEqual(App.storage.loadRecords().length, after);
    // 通过「再来一局」回到初始面板
    ctx.document.getElementById('btn-new-game').click();
    assert.strictEqual(ctx.document.getElementById('setup-panel').hidden, false);
  }
  // 记录列表 DOM 与存储一致
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  assert.strictEqual(ctx.document.querySelectorAll('#records-list .record-item').length, totalGames);
  // 标记前 3 条靠谱并改备注
  const cbs = ctx.document.querySelectorAll('#records-list .rec-trusted');
  cbs[0].checked = true; cbs[0].dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  cbs[1].checked = true; cbs[1].dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  cbs[2].checked = true; cbs[2].dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  const trustedCount = App.storage.loadRecords().filter(r => r.trusted).length;
  assert.strictEqual(trustedCount, 3);
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  ctx.dom.window.close();
});

test('权重录入：靠谱 BP 微调、手动编辑、重置、持久化', () => {
  const ctx = createApp();
  const App = ctx.App;
  // 先制造 4 局记录并保存
  for (let g = 0; g < 4; g++) {
    ctx.document.querySelector('input[name="human-side"][value="' + (g % 2 ? 'B' : 'A') + '"]').checked = true;
    ctx.document.getElementById('btn-start').click();
    let guard = 0, clicks = 0;
    while (!App.draft.finished && guard < 40) {
      guard++;
      const act = App.draft.getNextAction();
      if (act.side === App.humanSide) { clickHumanAvailable(ctx, g + clicks); clicks++; }
      else throw new Error('unexpected AI stop');
    }
    autoFillBuilders(ctx);
    ctx.document.getElementById('btn-save-record').click();
    ctx.document.getElementById('btn-new-game').click();
  }
  // 切到权重页
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="weights"]').click();
  const pickerBoxes = ctx.document.querySelectorAll('.trusted-pick');
  assert.strictEqual(pickerBoxes.length, 4);
  // 勾选 2 条记录
  pickerBoxes[0].checked = true; pickerBoxes[1].checked = true;
  const before = JSON.stringify(App.model.weights);
  ctx.document.getElementById('btn-apply-trusted').click();
  const after = JSON.stringify(App.model.weights);
  assert.notStrictEqual(before, after, 'weights should change after applying trusted records');
  assert.ok(/已根据 2 条记录调整/.test(ctx.document.getElementById('weight-status').textContent));
  const ov = App.storage.loadOverrides();
  assert.ok(Object.keys(ov).length > 0);
  // 权重表 input 值应与 model 一致
  const firstInput = ctx.document.querySelector('.weight-input[data-name][data-field="base"]');
  assert.ok(firstInput);
  assert.ok(Math.abs(parseFloat(firstInput.value) - App.model.weights[firstInput.dataset.name].base) < 1e-6);
  // 手动修改一个角色并保存
  const targetName = firstInput.dataset.name;
  firstInput.value = '12.34';
  ctx.document.getElementById('btn-save-manual-weights').click();
  assert.ok(Math.abs(App.model.weights[targetName].base - 12.34) < 1e-6, 'manual weight should apply');
  assert.ok(ctx.storage === undefined || true);
  // 重置
  ctx.document.getElementById('btn-reset-weights').click();
  assert.strictEqual(App.model.weights[targetName].base, ctx.window.WuwaBP.Data.RAW.weights[targetName].base);
  assert.strictEqual(Object.keys(App.storage.loadOverrides()).length, 0);
  // 新建一局时 AI 不报错
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="draft"]').click();
  ctx.document.getElementById('btn-start').click();
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  ctx.dom.window.close();
});

test('导入导出：导出内容可在新实例中导入并还原记录与权重', () => {
  const ctx = createApp();
  const App = ctx.App;
  ctx.document.getElementById('btn-start').click();
  let guard = 0, clicks = 0;
  while (!App.draft.finished && guard < 40) {
    guard++;
    const act = App.draft.getNextAction();
    if (act.side === App.humanSide) { clickHumanAvailable(ctx, clicks); clicks++; }
  }
  autoFillBuilders(ctx);
  ctx.document.getElementById('btn-save-record').click();
  // 导出（写入文本域）
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  ctx.document.getElementById('btn-export-records').click();
  const exported = ctx.document.getElementById('import-textarea').value;
  assert.ok(exported.length > 50);
  // 修改权重并导出全部
  App.model.setOverrides({ '景燃': { base: 9.99 } });
  App.storage.saveOverrides({ '景燃': { base: 9.99, f2: 1, f3: 1 } });
  ctx.document.getElementById('btn-export-records').click();
  const exported2 = ctx.document.getElementById('import-textarea').value;
  // 在原实例中先删记录，再导入文本
  const rid = App.storage.loadRecords()[0].id;
  App.storage.deleteRecord(rid);
  assert.strictEqual(App.storage.loadRecords().length, 0);
  ctx.document.getElementById('import-textarea').value = exported2;
  ctx.document.getElementById('btn-import-text').click();
  assert.strictEqual(App.storage.loadRecords().length, 1);
  assert.ok(/导入成功/.test(ctx.document.getElementById('import-status').textContent));
  assert.ok(Math.abs(App.model.getWeight('景燃').base - 9.99) < 1e-6);
  // 重启新实例模拟换设备：localStorage 不共享，但用文本可导入
  const ctx2 = createApp();
  ctx2.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  ctx2.document.getElementById('import-textarea').value = exported2;
  ctx2.document.getElementById('btn-import-text').click();
  assert.strictEqual(ctx2.App.storage.loadRecords().length, 1);
  assert.ok(Math.abs(ctx2.App.model.getWeight('景燃').base - 9.99) < 1e-6);
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  assert.strictEqual(ctx2.errors.length, 0, ctx2.errors.join('\n'));
  ctx.dom.window.close();
  ctx2.dom.window.close();
});

test('边界情况：非人类回合/已用角色/重复点击无效操作不改变状态', () => {
  const ctx = createApp();
  const App = ctx.App;
  ctx.document.querySelector('input[name="human-side"][value="B"]').checked = true; // 人类 B，AI A 先动
  ctx.document.getElementById('btn-start').click();
  // AI 作为 A 应该已经完成第 1 步（A ban），当前应轮到人类 B 的第 2 步
  assert.strictEqual(App.draft.history.length, 1);
  assert.strictEqual(App.draft.history[0].side, 'A');
  // 人类非法点击已用角色
  const usedName = App.draft.history[0].name;
  assert.strictEqual(App.humanMove(usedName), false);
  assert.strictEqual(App.draft.history.length, 1);
  // 人类合法点击
  const legalName = App.draft.legalMoves()[0];
  assert.strictEqual(App.humanMove(legalName), true);
  // 现在若 AI 回合不应被人类接口抢占（通常 AI 已连续行动到人类回合）
  const act = App.draft.getNextAction();
  if (act && act.side !== App.humanSide) {
    assert.strictEqual(App.humanMove(App.draft.legalMoves()[0]), false);
  }
  // 不存在的角色
  assert.strictEqual(App.humanMove('不存在的角色'), false);
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  ctx.dom.window.close();
});

test('头像资源：58 名角色池与禁选板/结果面板均渲染本地头像，文件存在', () => {
  const ctx = createApp();
  const App = ctx.App;
  ctx.document.querySelector('input[name="human-side"][value="A"]').checked = true;
  ctx.document.getElementById('btn-start').click();
  const poolButtons = Array.from(ctx.document.querySelectorAll('#pool .char-btn'));
  assert.strictEqual(poolButtons.length, 58);
  let avatarCount = 0;
  poolButtons.forEach(function (btn) {
    const img = btn.querySelector('img.char-avatar');
    assert.ok(img, 'pool button should have avatar img: ' + btn.dataset.name);
    assert.ok(/^assets\/avatars\/\d+\.webp$/.test(img.getAttribute('src')), 'bad avatar src: ' + img.getAttribute('src'));
    const filePath = path.join(ROOT, img.getAttribute('src'));
    assert.ok(fs.existsSync(filePath) && fs.statSync(filePath).size > 2000, 'avatar file missing/empty: ' + filePath);
    avatarCount++;
  });
  assert.strictEqual(avatarCount, 58);
  // 走几步后禁选板应出现头像
  let clicks = 0, guard = 0;
  while (!App.draft.finished && guard < 40 && clicks < 4) {
    guard++;
    const act = App.draft.getNextAction();
    if (act.side === App.humanSide) { clickHumanAvailable(ctx, clicks); clicks++; }
    else throw new Error('unexpected AI stop');
  }
  const slotImgs = ctx.document.querySelectorAll('#boards .slot-avatar');
  assert.ok(slotImgs.length >= 2, 'board slots should show avatars, got ' + slotImgs.length);
  // 完成整局，结果面板分队成员应有头像
  guard = 0;
  while (!App.draft.finished && guard < 40) {
    guard++;
    const act = App.draft.getNextAction();
    if (act.side === App.humanSide) { clickHumanAvailable(ctx, clicks); clicks++; }
  }
  assert.ok(App.draft.finished);
  autoFillBuilders(ctx);
  const resultImgs = ctx.document.querySelectorAll('#result-teams .build-char img');
  assert.ok(resultImgs.length >= 18, 'result panel should show member avatars, got ' + resultImgs.length);
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  ctx.dom.window.close();
});

test('BP 阶段提示：BAN 红色框/大头像、PICK 绿色框/大头像、角色池阶段反馈与结算禁用大头像', () => {
  const ctx = createApp();
  const App = ctx.App;
  const doc = ctx.document;
  ctx.document.querySelector('input[name="human-side"][value="A"]').checked = true;
  doc.getElementById('btn-start').click();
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
      if (doc.getElementById('bans-A').querySelectorAll('.slot.ban-slot.filled img.slot-avatar.ban-avatar').length > 0) { filledBanSeen = true; assert.ok(doc.querySelector('#bans-A .ban-x')); }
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
    // 如果刚完成一次 BAN，下一步可能已经切回人类或切到 PICK
    if (App.draft.bans.A.length > 0 && !App.draft.finished) {
      const imgs = doc.querySelectorAll('#bans-A .slot.ban-slot.filled img.slot-avatar.ban-avatar');
      if (imgs.length > 0) filledBanSeen = true;
    }
  }
  assert.ok(App.draft.finished, 'draft should finish');
  assert.ok(sawBanPhase && sawPickPhase, 'should see both ban and pick phases');
  // 结算页禁用区：8 个大头像红框 + 角色名
  const chips = doc.querySelectorAll('#result-bans .result-ban-chip');
  assert.strictEqual(chips.length, 8, 'result should show 8 big ban avatars');
  assert.strictEqual(doc.querySelectorAll('#result-bans .result-ban-avatar').length, 8);
  const bansText = doc.getElementById('result-bans').textContent;
  App.draft.bans.A.concat(App.draft.bans.B).forEach(function (n) { assert.ok(bansText.indexOf(n) !== -1); });
  // 样式表确认：禁用栏红框 + 大头像规则存在
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  assert.ok(css.indexOf('.ban-row-active') !== -1 && /\.slot\.ban-slot \.slot-avatar[^}]*width:\s*64px/.test(css), 'big ban avatar CSS should exist');
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  ctx.dom.window.close();
});

test('撤回与重开：侧栏按钮、人机撤回最近人类决策及 AI 应对、双人撤回一步、重开重置、AI 对局禁用撤回', () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document;
  doc.querySelector('input[name="human-side"][value="A"]').checked = true;
  doc.getElementById('btn-start').click();
  // 按钮在右侧 AI 前五选侧栏内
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
  const afterFirstHist = App.draft.history.length;
  // 撤回：回到第一步之前（人类 BAN 与 AI 应对一起撤销）
  undoBtn.click();
  assert.strictEqual(App.draft.history.length, 0);
  assert.strictEqual(App.draft.actionIndex, 0);
  assert.strictEqual(App.draft.getNextAction().side, 'A');
  assert.strictEqual(App.draft.getNextAction().action, 'ban');
  assert.strictEqual(undoBtn.disabled, true);
  assert.ok(!App.draft.used.has(firstName), 'undone character should be usable again');
  assert.ok(doc.querySelector('#pool .char-btn[data-name="' + firstName + '"]:not([disabled])'), 'pool button should be enabled after undo');
  assert.strictEqual(App.top5Log.length, 0);
  // 连走两次人类操作，再撤回只撤到上一次人类回合之前
  clickHumanAvailable(ctx, 0);
  const btn2 = doc.querySelector('#pool .char-btn:not([disabled])');
  const secondName = btn2.dataset.name;
  btn2.click();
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
  // 双人 BP：撤回只撤一步，重开保持双人模式
  App.showSetup();
  const pvpRadio = doc.querySelector('input[name="play-mode"][value="pvp"]');
  pvpRadio.checked = true; pvpRadio.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  doc.getElementById('btn-start').click();
  assert.strictEqual(App.mode, 'pvp');
  doc.querySelector('#pool .char-btn:not([disabled])').click();
  doc.querySelector('#pool .char-btn:not([disabled])').click();
  assert.strictEqual(App.draft.history.length, 2);
  doc.getElementById('btn-undo-draft').click();
  assert.strictEqual(App.draft.history.length, 1);
  assert.strictEqual(App.draft.getNextAction().actionIndex, 1);
  doc.getElementById('btn-restart-draft').click();
  assert.strictEqual(App.mode, 'pvp');
  assert.strictEqual(App.draft.history.length, 0);
  // AI vs AI：自动完成，不支持撤回
  App.showSetup();
  const aiRadio = doc.querySelector('input[name="play-mode"][value="aivai"]');
  aiRadio.checked = true; aiRadio.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  doc.getElementById('btn-start').click();
  assert.strictEqual(App.draft.finished, true);
  assert.strictEqual(App.undoLastMove(), false, 'aivai should not allow undo');
  assert.strictEqual(App.draft.finished, true);
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  ctx.dom.window.close();
});

test('AI vs AI 模式：双方自动禁选、自动出结果并可保存记录', () => {
  const ctx = createApp();
  const App = ctx.App;
  const modeRadio = ctx.document.querySelector('input[name="play-mode"][value="aivai"]');
  assert.ok(modeRadio, 'AI vs AI mode radio should exist');
  modeRadio.checked = true;
  modeRadio.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  ctx.document.getElementById('btn-start').click();
  assert.strictEqual(App.mode, 'aivai');
  assert.strictEqual(App.humanSide, null);
  assert.strictEqual(App.draft.finished, true);
  assert.strictEqual(App.draft.history.length, 26);
  assert.strictEqual(App.draft.picks.A.length, 9);
  assert.strictEqual(App.draft.picks.B.length, 9);
  assert.strictEqual(App.draft.bans.A.length, 4);
  assert.strictEqual(ctx.document.getElementById('result-panel').hidden, false);
  assert.ok(ctx.document.getElementById('result-sub').textContent.indexOf('AI vs AI') !== -1);
  const bansText = ctx.document.getElementById('result-bans').textContent;
  App.draft.bans.A.concat(App.draft.bans.B).forEach(function (n) { assert.ok(bansText.indexOf(n) !== -1, 'bans should be shown: ' + n); });
  // 人类接口在 AI vs AI 模式下不可操作
  assert.strictEqual(App.humanMove(App.draft.legalMoves()[0]), false);
  // 保存记录
  ctx.document.getElementById('record-note').value = 'AI 对局记录';
  ctx.document.getElementById('btn-save-record').click();
  const rec = App.storage.loadRecords()[0];
  assert.ok(rec && rec.humanSide === null && rec.picks.A.length === 9 && rec.picks.B.length === 9);
  // 记录页正常显示
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  assert.ok(/AI vs AI/.test(ctx.document.getElementById('records-list').textContent));
  // 权重录入正常（胜者使用 record.winnerSide，不依赖 humanSide）
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="weights"]').click();
  assert.strictEqual(ctx.document.querySelectorAll('.trusted-pick').length, 1);
  ctx.document.querySelector('.trusted-pick').checked = true;
  ctx.document.getElementById('btn-apply-trusted').click();
  assert.ok(Object.keys(App.storage.loadOverrides()).length > 0);
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  ctx.dom.window.close();
});

test('导入导出 UI：下载触发、文件导入(FileReader)、非法内容提示、重复/坏记录、完整还原', async () => {
  const ctx = createApp();
  const App = ctx.App;
  // 先玩一局并保存，写备注 + 标靠谱
  ctx.document.querySelector('input[name="human-side"][value="A"]').checked = true;
  ctx.document.getElementById('btn-start').click();
  let guard = 0, clicks = 0;
  while (!App.draft.finished && guard < 40) {
    guard++;
    const act = App.draft.getNextAction();
    if (act.side === App.humanSide) { clickHumanAvailable(ctx, clicks); clicks++; }
    else throw new Error('unexpected AI stop');
  }
  autoFillBuilders(ctx);
  ctx.document.getElementById('record-note').value = '导出测试备注';
  ctx.document.getElementById('btn-save-record').click();
  // 标靠谱 + 手动改权重
  App.storage.updateRecord(App.storage.loadRecords()[0].id, { trusted: true });
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="weights"]').click();
  const inp = ctx.document.querySelector('.weight-input[data-field="base"]');
  const targetName = inp.dataset.name;
  inp.value = '9.87';
  ctx.document.getElementById('btn-save-manual-weights').click();
  // 导出：验证文本域内容 + 下载路径（stub Blob URL 与 a.click）
  let downloaded = 0;
  ctx.window.URL.createObjectURL = function () { return 'blob:mock'; };
  ctx.window.URL.revokeObjectURL = function () {};
  ctx.window.HTMLAnchorElement.prototype.click = function () { downloaded++; };
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  ctx.document.getElementById('btn-export-records').click();
  assert.strictEqual(downloaded, 1, 'download anchor should be clicked once');
  const exported = ctx.document.getElementById('import-textarea').value;
  const parsed = JSON.parse(exported);
  assert.strictEqual(parsed.records.length, 1);
  assert.strictEqual(parsed.records[0].note, '导出测试备注');
  assert.strictEqual(parsed.records[0].trusted, true);
  assert.ok(Math.abs(parsed.weightOverrides[targetName].base - 9.87) < 1e-6);
  // 非法 JSON 导入：提示错误，不改变记录/权重
  ctx.document.getElementById('import-textarea').value = '{bad json';
  ctx.document.getElementById('btn-import-text').click();
  assert.ok(/导入失败/.test(ctx.document.getElementById('import-status').textContent));
  assert.strictEqual(App.storage.loadRecords().length, 1);
  assert.ok(Math.abs(App.model.getWeight(targetName).base - 9.87) < 1e-6);
  // 非法结构
  ctx.document.getElementById('import-textarea').value = '[]';
  ctx.document.getElementById('btn-import-text').click();
  assert.ok(/导入失败/.test(ctx.document.getElementById('import-status').textContent));
  assert.strictEqual(App.storage.loadRecords().length, 1);
  // 重复导入：不新增
  ctx.document.getElementById('import-textarea').value = exported;
  ctx.document.getElementById('btn-import-text').click();
  assert.ok(/新增 0 条/.test(ctx.document.getElementById('import-status').textContent));
  assert.strictEqual(App.storage.loadRecords().length, 1);
  // 清空记录后通过文件输入导入（FileReader 异步）
  const rid = App.storage.loadRecords()[0].id;
  App.storage.deleteRecord(rid);
  App.renderRecords();
  const fileInput = ctx.document.getElementById('file-import-records');
  const file = new ctx.window.File([exported], 'bp_records.json', { type: 'application/json' });
  Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
  fileInput.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  await new Promise(function (resolve) { setTimeout(resolve, 80); });
  assert.strictEqual(App.storage.loadRecords().length, 1, 'file import should restore record');
  assert.ok(/导入成功/.test(ctx.document.getElementById('import-status').textContent));
  assert.strictEqual(App.storage.loadRecords()[0].note, '导出测试备注');
  assert.strictEqual(App.storage.loadRecords()[0].trusted, true);
  assert.ok(Math.abs(App.model.getWeight(targetName).base - 9.87) < 1e-6);
  // 新建实例导入同一份导出：记录、备注、靠谱、权重完整还原
  const ctx2 = createApp();
  ctx2.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  ctx2.document.getElementById('import-textarea').value = exported;
  ctx2.document.getElementById('btn-import-text').click();
  assert.strictEqual(ctx2.App.storage.loadRecords().length, 1);
  const rec2 = ctx2.App.storage.loadRecords()[0];
  assert.strictEqual(rec2.note, '导出测试备注');
  assert.strictEqual(rec2.trusted, true);
  assert.ok(Math.abs(ctx2.App.model.getWeight(targetName).base - 9.87) < 1e-6);
  // 记录 UI 显示备注与靠谱状态
  const noteInput = ctx2.document.querySelector('.rec-note');
  const trustedCb = ctx2.document.querySelector('.rec-trusted');
  assert.strictEqual(noteInput.value, '导出测试备注');
  assert.strictEqual(trustedCb.checked, true);
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  assert.strictEqual(ctx2.errors.length, 0, ctx2.errors.join('\n'));
  ctx.dom.window.close();
  ctx2.dom.window.close();
});

test('下一期矩阵数据、四增幅回路选择与固定通奶复制组队（9 选 3 队 + 可选替补）', () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document, win = ctx.window;
  // 下一期 BOSS/特性/四增幅回路已更新
  assert.deepStrictEqual(JSON.parse(JSON.stringify(App.model.waves.map(w => w.name))), ['无常凶鹭', '海维夏', '飞廉之猩', '天演溯心', '矩阵奇藏']);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(App.model.waves.map(w => w.resist_element))), ['湮灭', '衍射', '气动', '导电', null]);
  // 增幅回路不需要手动选择：每支队伍自动采用自身最优的回路
  assert.strictEqual(doc.getElementById('matrix-buff-select'), null, 'manual buff selector should be removed');
  assert.ok(!/规则：旧雨杯/.test(doc.getElementById('setup-panel').textContent), 'setup panel should not contain rule text');
  const echoTeam = App.model.teamPower(['西格莉卡', '仇远', '守岸人']);
  const dynTeam = App.model.teamPower(['爱弥斯', '达妮娅', '千咲']);
  const pojunTeam = App.model.teamPower(['丽贝卡', '千咲', '露西']);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(App.model.bestBuffFor(echoTeam))), { id: '45', mult: 1.15 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(App.model.bestBuffFor(dynTeam))), { id: '46', mult: 1.25 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(App.model.bestBuffFor(pojunTeam))), { id: '44', mult: 1.20 });
  assert.ok(/声骸技能伤害最终 \+65%/.test(doc.getElementById('tab-help').textContent), 'help should show base damage buff');
  assert.ok(/自动采用对自身加成最高的一个/.test(doc.getElementById('tab-help').textContent));
  assert.ok(/无常凶鹭/.test(doc.getElementById('tab-help').textContent) && /天演溯心/.test(doc.getElementById('tab-help').textContent));
  assert.ok(/4 禁 9 选/.test(doc.getElementById('tab-help').textContent));
  // 双人 BP 按 26 步新顺序选人：A=锁暝/散华/守岸人/西格莉卡/仇远/爱弥斯/达妮娅/千咲/莉莉，B 另一组 9 人
  const pvpRadio = doc.querySelector('input[name="play-mode"][value="pvp"]');
  pvpRadio.checked = true; pvpRadio.dispatchEvent(new win.Event('change', { bubbles: true }));
  doc.getElementById('btn-start').click();
  const picksPlan = {
    A: ['锁暝', '散华', '守岸人', '西格莉卡', '仇远', '爱弥斯', '达妮娅', '千咲', '莉莉'],
    B: ['心', '穗穗', '莫宁', '清宵', '琳奈', '卜灵', '景燃', '尤诺', '维里奈']
  };
  const banPlan = { A: ['丹瑾', '桃祈', '椿', '釉瑚'], B: ['灯灯', '珂莱塔', '露西', '莫特斐'] };
  const pi = { A: 0, B: 0 }, bi = { A: 0, B: 0 };
  let guard = 0;
  while (!App.draft.finished && guard < 60) {
    guard++;
    const act = App.draft.getNextAction();
    const nm = act.action === 'ban' ? banPlan[act.side][bi[act.side]++] : picksPlan[act.side][pi[act.side]++];
    assert.ok(App.humanMove(nm), 'planned move failed: ' + nm);
  }
  assert.strictEqual(App.draft.finished, true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(App.draft.picks.A)), picksPlan.A);
  assert.strictEqual(App.draft.bans.A.length, 4);
  // 手动把 A 方分成三队，其中固定通奶「守岸人」复制进第二支队伍
  const B = App.builders.A;
  assert.strictEqual(B.pool.length, 9);
  [['锁暝', 0, 0], ['散华', 0, 1], ['守岸人', 0, 2], ['爱弥斯', 1, 0], ['达妮娅', 1, 1], ['千咲', 1, 2], ['西格莉卡', 2, 0], ['仇远', 2, 1]].forEach(function (m) {
    App.moveChar('A', m[0], 'team', m[1], m[2]);
  });
  // 守岸人再放进 T3：固定通奶允许复制（T1 保留）
  App.moveChar('A', '守岸人', 'team', 2, 2);
  assert.ok(B.teams[0].indexOf('守岸人') !== -1 && B.teams[2].indexOf('守岸人') !== -1, 'fixed healer should be copied into second team');
  assert.strictEqual(B.pool.length, 1, 'one leftover pick should remain in pool before bench');
  // 未放替补时还不能完成（9 选里还剩 1 人）
  assert.strictEqual(App.manualResults.A, null);
  // 莉莉放进替补槽后完成
  App.moveChar('A', '莉莉', 'bench');
  assert.strictEqual(B.pool.length, 0);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(B.bench)), ['莉莉']);
  assert.ok(App.manualResults.A, 'duplicate fixed healer + bench should be a valid assignment');
  assert.strictEqual(App.manualResults.A.orderedTeams.length, 3);
  assert.strictEqual(App.manualResults.A.bench, '莉莉');
  const flatTeams = [].concat(B.teams[0], B.teams[1], B.teams[2]);
  assert.strictEqual(flatTeams.filter(x => x === '守岸人').length, 2);
  // 非固定通奶（千咲）不允许复制：尝试从 T2 复制到空位应变为移动/不产生 3 份
  // 先清掉 T2 的千咲并回收到 pool，再尝试复制到另一支有空位的队（把 T1 散华拖回 pool 腾空位）
  App.moveChar('A', '千咲', 'pool');
  assert.ok(B.pool.indexOf('千咲') !== -1);
  // 此时千咲不在任何队；放回 T2 后检查 evaluateManual 仍合法（千咲只出现一次）
  App.moveChar('A', '千咲', 'team', 1, 2);
  assert.ok(App.manualResults.A);
  assert.strictEqual([].concat(B.teams[0], B.teams[1], B.teams[2]).filter(x => x === '千咲').length, 1);
  // AI 一键填入在 9 选规则下也能完整完成（普通 3 队或通奶复用+替补）
  const autoBtn = doc.querySelector('#result-teams .btn-autofill[data-side="A"]');
  autoBtn.click();
  assert.strictEqual(App.builders.A.pool.length, 0);
  assert.ok(App.builders.A.bench.length <= 1);
  assert.ok(App.manualResults.A);
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  ctx.dom.window.close();
});

test('AI 胜率前五选：人机每步与 AI vs AI 全程都展示前五名及胜率，结果页可查看每步记录', () => {
  const ctx = createApp();
  const App = ctx.App;
  ctx.document.querySelector('input[name="human-side"][value="A"]').checked = true;
  ctx.document.getElementById('btn-start').click();
  // 布局：AI 前五选竖排放在角色池右侧（同一 play-row 内）
  const playRow = ctx.document.getElementById('play-row');
  assert.ok(playRow, 'play-row wrapper should exist');
  assert.ok(playRow.contains(ctx.document.getElementById('pool-card')), 'pool should be inside play-row');
  assert.ok(playRow.contains(ctx.document.getElementById('ai-top5-card')), 'top5 should be inside play-row');
  assert.strictEqual(ctx.document.getElementById('ai-top5-card').tagName, 'ASIDE');
  assert.strictEqual(ctx.document.getElementById('ai-top5-card').parentElement, playRow);
  const draftCss = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  assert.ok(/\.play-row\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+320px/.test(draftCss), 'pool and top5 should sit side-by-side');
  assert.ok(/\.top5-list\s*\{[^}]*flex-direction:\s*column/.test(draftCss), 'top5 list should be vertical');
  // 开局人类回合：面板直接显示 5 个候选
  let items = Array.from(ctx.document.querySelectorAll('#ai-top5 .top5-item'));
  assert.strictEqual(items.length, 5);
  items.forEach(function (li) {
    assert.ok(/\d+\.\d+%/.test(li.textContent), 'should show win prob: ' + li.textContent);
    assert.ok(li.querySelector('img.member-avatar'), 'should show avatar');
  });
  // 前五胜率降序
  const probs = items.map(function (li) { return parseFloat(li.querySelector('.top5-prob').textContent); });
  for (let i = 1; i < probs.length; i++) assert.ok(probs[i - 1] >= probs[i] - 1e-9);
  // 走完整局，日志里每一步（人+AI）都出现 AI前五
  let clicks = 0, guard = 0;
  while (!App.draft.finished && guard < 40) {
    guard++;
    const act = App.draft.getNextAction();
    if (act.side === App.humanSide) {
      // 人类回合面板也要展示最新前五
      assert.strictEqual(ctx.document.querySelectorAll('#ai-top5 .top5-item').length, 5);
      clickHumanAvailable(ctx, clicks); clicks++;
    } else throw new Error('unexpected AI stop');
  }
  const logText = ctx.document.getElementById('draft-log').textContent;
  const occurrences = (logText.match(/AI前五：/g) || []).length;
  assert.strictEqual(occurrences, 26, 'top5 should be logged for all 26 actions, got ' + occurrences);
  const resLines = ctx.document.querySelectorAll('#result-top5-list .rt5-line');
  assert.strictEqual(resLines.length, 26, 'result top5 list should have 26 steps, got ' + resLines.length);
  assert.ok(/\d+\.\d+%/.test(resLines[0].textContent));
  // AI vs AI：结果页同样展示 26 步前五
  ctx.document.getElementById('btn-new-game').click();
  const modeRadio = ctx.document.querySelector('input[name="play-mode"][value="aivai"]');
  modeRadio.checked = true;
  modeRadio.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  ctx.document.getElementById('btn-start').click();
  assert.strictEqual(App.draft.finished, true);
  const aiLines = ctx.document.querySelectorAll('#result-top5-list .rt5-line');
  assert.strictEqual(aiLines.length, 26);
  assert.ok(/AI前五：/.test(ctx.document.getElementById('draft-log').textContent));
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  ctx.dom.window.close();
});

test('双人 BP 模式：双方都由人选、无 AI 自动行动、可记录实战分数与保存记录', () => {
  const ctx = createApp();
  const App = ctx.App;
  const pvpRadio = ctx.document.querySelector('input[name="play-mode"][value="pvp"]');
  assert.ok(pvpRadio, 'pvp mode radio should exist');
  pvpRadio.checked = true;
  pvpRadio.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  assert.strictEqual(ctx.document.getElementById('side-choice').style.display, 'none');
  assert.strictEqual(ctx.document.getElementById('btn-start').textContent, '开始双人 BP');
  ctx.document.getElementById('btn-start').click();
  assert.strictEqual(App.mode, 'pvp');
  assert.strictEqual(App.humanSide, null);
  assert.strictEqual(App.aiSide, null);
  let clicks = 0, guard = 0;
  while (!App.draft.finished && guard < 40) {
    guard++;
    const before = App.draft.history.length;
    const act = App.draft.getNextAction();
    assert.ok(ctx.document.getElementById('status-turn').textContent.indexOf('双人 BP：轮到 ' + act.side + ' 方') !== -1);
    assert.strictEqual(ctx.document.querySelectorAll('#ai-top5 .top5-item').length, 5);
    assert.strictEqual(App.humanMove('不存在的角色'), false);
    clickHumanAvailable(ctx, clicks + guard * 3);
    // 每次点击只推进 1 个动作，不出现 AI 自动行动
    assert.strictEqual(App.draft.history.length, before + 1, 'pvp should advance exactly one action per click');
    clicks++;
  }
  assert.strictEqual(clicks, 26, 'pvp requires 26 manual actions');
  assert.strictEqual(App.draft.finished, true);
  assert.strictEqual(ctx.document.getElementById('result-panel').hidden, false);
  autoFillBuilders(ctx);
  assert.ok(ctx.document.getElementById('result-sub').textContent.indexOf('双人 BP') !== -1);
  assert.strictEqual(ctx.document.querySelectorAll('#result-top5-list .rt5-line').length, 26);
  // 填实战分数并保存
  ctx.document.getElementById('record-note').value = '双人测试';
  ctx.document.getElementById('manual-score-a').value = '5123';
  ctx.document.getElementById('manual-score-b').value = '4877';
  ctx.document.getElementById('btn-save-record').click();
  const rec = App.storage.loadRecords()[0];
  assert.strictEqual(rec.mode, 'pvp');
  assert.strictEqual(rec.humanSide, null);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(rec.manualScores)), { A: 5123, B: 4877 });
  assert.strictEqual(rec.note, '双人测试');
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  const recText = ctx.document.getElementById('records-list').textContent;
  assert.ok(recText.indexOf('双人 BP') !== -1 && recText.indexOf('实战 5123 : 4877') !== -1);
  // 双人 BP 记录导出/导入后 mode 与实战分数保留
  ctx.document.getElementById('btn-export-records').click();
  const exported = ctx.document.getElementById('import-textarea').value;
  const ctx2 = createApp();
  ctx2.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  ctx2.document.getElementById('import-textarea').value = exported;
  ctx2.document.getElementById('btn-import-text').click();
  const rec2 = ctx2.App.storage.loadRecords()[0];
  assert.strictEqual(rec2.mode, 'pvp');
  assert.strictEqual(rec2.note, '双人测试');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(rec2.manualScores)), { A: 5123, B: 4877 });
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  assert.strictEqual(ctx2.errors.length, 0, ctx2.errors.join('\n'));
  ctx.dom.window.close();
  ctx2.dom.window.close();
});

test('队伍分数上传：CSV/JSON/文件上传、分数与DPS自动识别、非法条目跳过、持久化/导入导出/清空', async () => {
  const ctx = createApp();
  const App = ctx.App;
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="scores"]').click();
  const ta = ctx.document.getElementById('team-scores-textarea');
  const status = ctx.document.getElementById('team-scores-status');
  // CSV：分数(>=100 视为结算分) + DPS + 非法组合跳过 + 非法数值行
  ta.value = '队员,分数,来源\n爱弥斯/琳奈/莫宁,5600,实测\n清宵/达妮娅/莫宁,9.5,实测万DPS\n景燃/守岸人/维里奈,3000,双奶非法\n不存在/甲乙/丙,5000,bad\n相里要/琳奈/守岸人,3000,低分';
  ctx.document.getElementById('btn-apply-team-scores').click();
  assert.ok(/已应用 3 支/.test(status.textContent), status.textContent);
  assert.ok(/跳过 2 条/.test(status.textContent), status.textContent);
  const em = App.model.teamPower(['爱弥斯', '琳奈', '莫宁']);
  assert.ok(Math.abs(em.dps - 5600 / (10000 * App.model.k * 0.000834 * 120)) < 0.01);
  assert.ok(/手动上传分数/.test(em.source));
  assert.ok(/人工录入（可靠）/.test(em.source), 'manual upload should be marked reliable: ' + em.source);
  assert.ok(Math.abs(App.model.teamPower(['清宵', '达妮娅', '莫宁']).dps - 9.5) < 1e-6);
  const weak1 = App.model.teamPower(['相里要', '琳奈', '守岸人']);
  assert.strictEqual(weak1.weak, true, '3000 score should be marked weak (<3500)');
  assert.strictEqual(App.model.teamPower(['景燃', '守岸人', '维里奈']).valid, false);
  const ov = App.storage.loadTeamScoreOverrides();
  assert.strictEqual(Object.keys(ov).length, 3);
  assert.ok(ctx.document.getElementById('team-scores-list').textContent.indexOf('爱弥斯 / 琳奈 / 莫宁') !== -1);
  // JSON 上传（DPS 字段）
  ta.value = JSON.stringify([{ members: ['心', '锁暝', '守岸人'], dps: 11.5, source: 'JSON实测' }, { members: ['秧秧·玄翎', '琳奈', '莉莉'], score: 5000, source: '非法队伍' }]);
  ctx.document.getElementById('btn-apply-team-scores').click();
  assert.ok(/已应用 1 支/.test(status.textContent) && /跳过 1 条/.test(status.textContent), status.textContent);
  assert.ok(Math.abs(App.model.teamPower(['心', '锁暝', '守岸人']).dps - 11.5) < 1e-6);
  // 非法 JSON 提示失败且不影响已有覆盖
  ta.value = '[{"members":';
  ctx.document.getElementById('btn-apply-team-scores').click();
  assert.ok(/解析失败/.test(status.textContent));
  assert.strictEqual(Object.keys(App.storage.loadTeamScoreOverrides()).length, 4);
  // 冲突覆盖提示：同一支队伍已被录入不同分数 -> 弹窗提示“该队伍有人已录入 xxxx 分，是否覆盖”
  let confirmMsgs = [];
  let confirmAnswer = true;
  ctx.window.confirm = function (msg) { confirmMsgs.push(msg); return confirmAnswer; };
  // 文件上传（FileReader 异步）
  const file = new ctx.window.File(['爱弥斯/琳奈/莫宁,9.9,文件实测\n'], 'scores.csv', { type: 'text/csv' });
  const finput = ctx.document.getElementById('file-team-scores');
  Object.defineProperty(finput, 'files', { value: [file], configurable: true });
  finput.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  await new Promise(function (resolve) { setTimeout(resolve, 80); });
  assert.strictEqual(confirmMsgs.length, 1, 'should prompt once for conflicting team');
  assert.ok(/该队伍有人已录入 5600 分/.test(confirmMsgs[0]), confirmMsgs[0]);
  assert.ok(/是否覆盖/.test(confirmMsgs[0]), confirmMsgs[0]);
  assert.ok(/爱弥斯/.test(confirmMsgs[0]), confirmMsgs[0]);
  assert.ok(Math.abs(App.model.teamPower(['爱弥斯', '琳奈', '莫宁']).dps - 9.9) < 1e-6);
  assert.ok(/覆盖已有录入 1 支/.test(status.textContent), status.textContent);
  // 拒绝覆盖：保留原分数
  confirmAnswer = false;
  ta.value = '爱弥斯/琳奈/莫宁,9.1,冲突拒绝\n清宵/达妮娅/莫宁,9.6,同批覆盖确认\n';
  ctx.document.getElementById('btn-apply-team-scores').click();
  assert.strictEqual(confirmMsgs.length, 3, 'should prompt for both conflicting teams');
  assert.ok(/该队伍有人已录入 \d+ 分（9\.9万 DPS）/.test(confirmMsgs[1]), confirmMsgs[1]);
  assert.ok(Math.abs(App.model.teamPower(['爱弥斯', '琳奈', '莫宁']).dps - 9.9) < 1e-6, 'declined overwrite should keep old score');
  assert.ok(/保留已录入 \d+ 分/.test(status.textContent), status.textContent);
  assert.ok(Math.abs(App.model.teamPower(['清宵', '达妮娅', '莫宁']).dps - 9.5) < 1e-6, 'second conflict also declined');
  confirmAnswer = true;
  ta.value = '爱弥斯/琳奈/莫宁,9.1,确认覆盖\n';
  ctx.document.getElementById('btn-apply-team-scores').click();
  assert.ok(Math.abs(App.model.teamPower(['爱弥斯', '琳奈', '莫宁']).dps - 9.1) < 1e-6, 'accepted overwrite should update score');
  // 恢复为 9.9 供后续导出断言
  ta.value = '爱弥斯/琳奈/莫宁,9.9,文件实测\n';
  ctx.document.getElementById('btn-apply-team-scores').click();
  assert.strictEqual(confirmMsgs.length, 5);
  assert.ok(Math.abs(App.model.teamPower(['爱弥斯', '琳奈', '莫宁']).dps - 9.9) < 1e-6);
  // 导出后在新实例导入，队伍分数覆盖还原
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  ctx.document.getElementById('btn-export-records').click();
  const exported = ctx.document.getElementById('import-textarea').value;
  const parsed = JSON.parse(exported);
  assert.ok(parsed.teamScoreOverrides && Object.keys(parsed.teamScoreOverrides).length >= 4);
  const ctx2 = createApp();
  ctx2.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  ctx2.document.getElementById('import-textarea').value = exported;
  ctx2.document.getElementById('btn-import-text').click();
  assert.ok(Math.abs(ctx2.App.model.teamPower(['爱弥斯', '琳奈', '莫宁']).dps - 9.9) < 1e-6);
  assert.ok(Math.abs(ctx2.App.model.teamPower(['心', '锁暝', '守岸人']).dps - 11.5) < 1e-6);
  // 清空按钮已移除（共享文档分数不允许在页面一键清空）
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="scores"]').click();
  assert.strictEqual(ctx.document.getElementById('btn-reset-team-scores'), null, 'clear scores button should be removed');
  assert.ok(/共享文档/.test(ctx.document.getElementById('tab-scores').textContent));
  assert.ok(/人工/.test(ctx.document.getElementById('tab-scores').textContent));
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  assert.strictEqual(ctx2.errors.length, 0, ctx2.errors.join('\n'));
  ctx.dom.window.close();
  ctx2.dom.window.close();
});

test('举报队伍：必须选择原因、队伍不可能拉黑/分数超标覆盖、记录展示、移除拉黑、导入导出', () => {
  const ctx = createApp();
  const App = ctx.App;
  // 用 AI vs AI 快速得到结果
  const modeRadio = ctx.document.querySelector('input[name="play-mode"][value="aivai"]');
  modeRadio.checked = true;
  modeRadio.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  ctx.document.getElementById('btn-start').click();
  assert.strictEqual(App.draft.finished, true);
  // 找一支合法队伍
  let target = null;
  ['A', 'B'].forEach(function (side) {
    for (let i = 0; i < 3 && !target; i++) {
      if (App.result[side].teamInfo[i].valid) target = { side: side, idx: i, team: App.result[side].teamInfo[i].members.slice(), key: App.result[side].teamInfo[i].members.slice().sort().join('|') };
    }
  });
  assert.ok(target, 'should have a valid team to report');
  // 打开举报弹窗
  const reportBtn = ctx.document.querySelector('#result-teams .btn-report-team[data-side="' + target.side + '"][data-idx="' + target.idx + '"]');
  assert.ok(reportBtn);
  reportBtn.click();
  assert.strictEqual(ctx.document.getElementById('report-modal').hidden, false);
  assert.ok(ctx.document.getElementById('report-team-label').textContent.indexOf(target.team[0]) !== -1);
  // 不选原因不能提交
  ctx.document.getElementById('btn-submit-report').click();
  assert.ok(/请先选择举报原因/.test(ctx.document.getElementById('report-status').textContent));
  assert.strictEqual(App.storage.loadReports().length, 0);
  // 取消关闭
  ctx.document.getElementById('btn-cancel-report').click();
  assert.strictEqual(ctx.document.getElementById('report-modal').hidden, true);
  // 举报：队伍不可能 -> 拉黑
  reportBtn.click();
  const rImp = ctx.document.querySelector('input[name="report-reason"][value="impossible"]');
  rImp.checked = true; rImp.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  ctx.document.getElementById('report-note').value = '实际吃不到加成';
  ctx.document.getElementById('btn-submit-report').click();
  assert.strictEqual(ctx.document.getElementById('report-modal').hidden, true);
  assert.ok(App.storage.loadTeamBlacklist()[target.key], 'team should be blacklisted');
  assert.strictEqual(App.model.teamPower(target.team).valid, false, 'blacklisted team should be invalid in model');
  const reports = App.storage.loadReports();
  assert.strictEqual(reports.length, 1);
  assert.strictEqual(reports[0].reason, 'impossible');
  assert.strictEqual(reports[0].note, '实际吃不到加成');
  assert.strictEqual(reports[0].action, 'blacklist');
  // 举报页展示
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="reports"]').click();
  const repText = ctx.document.getElementById('reports-list').textContent;
  assert.ok(repText.indexOf('队伍不可能') !== -1 && repText.indexOf(target.team[0]) !== -1);
  assert.ok(ctx.document.getElementById('blacklist-list').textContent.indexOf(target.key.split('|')[0]) !== -1);
  // 移除拉黑后恢复
  const unBl = ctx.document.querySelector('#blacklist-list [data-unblacklist]');
  assert.ok(unBl);
  unBl.click();
  assert.strictEqual(Object.keys(App.storage.loadTeamBlacklist()).length, 0);
  assert.strictEqual(App.model.teamPower(target.team).valid, true);
  // 再从结果页举报另一支队伍「分数严重超标」
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="draft"]').click();
  let reportBtn2 = null;
  Array.from(ctx.document.querySelectorAll('#result-teams .btn-report-team')).some(function (btn) {
    const s2 = btn.dataset.side, i2 = parseInt(btn.dataset.idx, 10);
    const inf = App.result[s2].teamInfo[i2];
    if (inf.valid && inf.members.slice().sort().join('|') !== target.key) { reportBtn2 = btn; return true; }
    return false;
  });
  assert.ok(reportBtn2, 'should find another valid team different from blacklisted one');
  reportBtn2.click();
  const rScore = ctx.document.querySelector('input[name="report-reason"][value="score"]');
  rScore.checked = true; rScore.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  assert.strictEqual(ctx.document.getElementById('report-score-fields').hidden, false);
  ctx.document.getElementById('btn-submit-report').click();
  assert.ok(/请填写正确的分数或 DPS/.test(ctx.document.getElementById('report-status').textContent));
  ctx.document.getElementById('report-correct-dps').value = '8.0';
  ctx.document.getElementById('btn-submit-report').click();
  const rep2 = App.storage.loadReports()[0];
  assert.strictEqual(rep2.reason, 'score');
  assert.strictEqual(rep2.correctedDps, 8);
  assert.ok(Math.abs(rep2.correctedScore - Math.round(8.0 * 10000 * App.model.k * 0.000834 * 120)) <= 1);
  const key2 = rep2.teamKey;
  assert.ok(App.storage.loadTeamScoreOverrides()[key2]);
  assert.ok(Math.abs(App.model.teamPower(rep2.team).dps - 8) < 1e-6);
  // 举报矫正覆盖提示：已有录入 8.0 万，改为 7.0 万时拒绝覆盖应保留 8.0
  let reportConfirmMsg = '';
  ctx.window.confirm = function (msg) { reportConfirmMsg = msg; return false; };
  const reportBtn2b = ctx.document.querySelector('#result-teams .btn-report-team[data-side="' + rep2.side + '"][data-idx="' + rep2.idx + '"]');
  assert.ok(reportBtn2b, 'report button should be re-rendered after correction');
  reportBtn2b.click();
  const rScoreAgain = ctx.document.querySelector('input[name="report-reason"][value="score"]');
  rScoreAgain.checked = true; rScoreAgain.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  ctx.document.getElementById('report-correct-dps').value = '7.0';
  ctx.document.getElementById('btn-submit-report').click();
  assert.ok(/该队伍有人已录入 .* 分/.test(reportConfirmMsg) && /是否覆盖/.test(reportConfirmMsg), reportConfirmMsg);
  assert.ok(/已取消覆盖/.test(ctx.document.getElementById('report-status').textContent));
  assert.ok(Math.abs(App.model.teamPower(rep2.team).dps - 8) < 1e-6, 'declined report overwrite must keep 8.0');
  assert.strictEqual(App.storage.loadReports().length, 2, 'declined report should not add report');
  ctx.document.getElementById('btn-cancel-report').click();
  // 举报「队伍很猎奇」→ 默认 3000 分（weak=true，降权保留候选）
  let weirdBtn = null;
  Array.from(ctx.document.querySelectorAll('#result-teams .btn-report-team')).some(function (btn) {
    const s3 = btn.dataset.side, i3 = parseInt(btn.dataset.idx, 10);
    const inf = App.result[s3].teamInfo[i3];
    const k3 = inf.members.slice().sort().join('|');
    if (!btn.disabled && inf.valid && k3 !== target.key && k3 !== key2) { weirdBtn = btn; return true; }
    return false;
  });
  assert.ok(weirdBtn, 'should find a third valid team for weird report');
  weirdBtn.click();
  const rWeird = ctx.document.querySelector('input[name="report-reason"][value="weird"]');
  assert.ok(rWeird, 'weird reason radio should exist');
  rWeird.checked = true; rWeird.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  assert.strictEqual(ctx.document.getElementById('report-score-fields').hidden, true);
  ctx.document.getElementById('btn-submit-report').click();
  const repW = App.storage.loadReports()[0];
  assert.strictEqual(repW.reason, 'weird');
  assert.strictEqual(repW.correctedScore, 3000);
  assert.strictEqual(repW.action, 'override_score_weird');
  const wTeam = App.model.teamPower(repW.team);
  assert.ok(Math.abs(wTeam.dps - 3000 / (10000 * App.model.k * 0.000834 * 120)) < 0.01);
  assert.strictEqual(wTeam.weak, true, 'weird team default 3000 should be weak (<3500)');
  assert.ok(/队伍很猎奇/.test(ctx.document.getElementById('save-status').textContent));
  // 导出 -> 新实例导入：黑名单、队伍分数覆盖、举报记录都还原
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  ctx.document.getElementById('btn-export-records').click();
  const exported = ctx.document.getElementById('import-textarea').value;
  const parsed = JSON.parse(exported);
  assert.strictEqual(parsed.teamReports.length, 3);
  // 先重新拉黑一条以便验证黑名单导出
  const bl = App.storage.loadTeamBlacklist(); bl[target.key] = { reason: 'impossible', note: 'x', updatedAt: '2026-01-01' }; App.storage.saveTeamBlacklist(bl);
  ctx.document.getElementById('btn-export-records').click();
  const exported2 = ctx.document.getElementById('import-textarea').value;
  const ctx2 = createApp();
  ctx2.document.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  ctx2.document.getElementById('import-textarea').value = exported2;
  ctx2.document.getElementById('btn-import-text').click();
  assert.ok(ctx2.App.storage.loadTeamBlacklist()[target.key]);
  assert.strictEqual(ctx2.App.model.teamPower(target.team).valid, false);
  assert.ok(Math.abs(ctx2.App.model.teamPower(rep2.team).dps - 8) < 1e-6);
  assert.strictEqual(ctx2.App.storage.loadReports().length, 3);
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  assert.strictEqual(ctx2.errors.length, 0, ctx2.errors.join('\n'));
  ctx.dom.window.close();
  ctx2.dom.window.close();
});

test('角色池按主C/副C/奶妈分类与搜索筛选 + 结算后可拖动/点击手动组队并填写分数', () => {
  const ctx = createApp();
  const App = ctx.App;
  ctx.document.querySelector('input[name="human-side"][value="A"]').checked = true;
  ctx.document.getElementById('btn-start').click();
  // 角色池筛选按钮
  const filterBtns = ctx.document.querySelectorAll('#pool-filters .filter-btn');
  assert.strictEqual(filterBtns.length, 4);
  assert.strictEqual(ctx.document.querySelectorAll('#pool .char-btn').length, 58);
  ['主C', '副C', '奶妈'].forEach(function (role) {
    const b = ctx.document.querySelector('#pool-filters .filter-btn[data-role-filter="' + role + '"]');
    b.click();
    const btns = Array.from(ctx.document.querySelectorAll('#pool .char-btn'));
    assert.ok(btns.length > 0, role + ' should have characters');
    btns.forEach(function (x) { assert.strictEqual(x.dataset.cat, role); });
  });
  ctx.document.querySelector('#pool-filters .filter-btn[data-role-filter="all"]').click();
  assert.strictEqual(ctx.document.querySelectorAll('#pool .char-btn').length, 58);
  // 搜索筛选
  const search = ctx.document.getElementById('pool-search');
  search.value = '心'; search.dispatchEvent(new ctx.window.Event('input', { bubbles: true }));
  // 角色卡不再显示下方标签，头像更大
  const firstCharBtn = ctx.document.querySelector('#pool .char-btn');
  assert.strictEqual(firstCharBtn.querySelector('.badges'), null, 'per-character role badges should be removed');
  assert.strictEqual(firstCharBtn.querySelector('.char-el'), null, 'per-character element label should be removed');
  assert.ok(firstCharBtn.querySelector('.char-name'), 'character name should stay');
  const poolCss = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  assert.ok(/\.char-avatar\s*\{[^}]*width:\s*82px/.test(poolCss), 'pool avatar should be enlarged');
  assert.ok(/input\[type="number"\]::-webkit-inner-spin-button/.test(poolCss) && /appearance:\s*textfield/.test(poolCss), 'number input spinner arrows should be hidden');
  const found = Array.from(ctx.document.querySelectorAll('#pool .char-btn')).map(function (x) { return x.dataset.name; });
  assert.ok(found.includes('心'));
  assert.ok(found.length < 58 && found.length > 0);
  search.value = '不存在的名字'; search.dispatchEvent(new ctx.window.Event('input', { bubbles: true }));
  assert.strictEqual(ctx.document.querySelectorAll('#pool .char-btn').length, 0);
  // 模糊搜索：拼音首字母 / 全拼 / 大小写 / 中文跳字
  function searchNames(q) {
    search.value = q; search.dispatchEvent(new ctx.window.Event('input', { bubbles: true }));
    return Array.from(ctx.document.querySelectorAll('#pool .char-btn')).map(function (x) { return x.dataset.name; });
  }
  let res = searchNames('ams');
  assert.ok(res.includes('爱弥斯'), 'initials ams should match 爱弥斯: ' + res.join(','));
  assert.ok(res.length < 58);
  assert.ok(searchNames('AMS').includes('爱弥斯'), 'uppercase initials should work');
  assert.ok(searchNames('suoming').includes('锁暝'), 'full pinyin suoming should match 锁暝');
  assert.ok(searchNames('sm').includes('锁暝'), 'initials sm should match 锁暝');
  assert.ok(searchNames('yyxl').includes('秧秧·玄翎'), 'initials yyxl should match 秧秧·玄翎');
  assert.ok(searchNames('爱斯').includes('爱弥斯'), 'fuzzy Chinese subsequence 爱斯 should match 爱弥斯');
  assert.ok(searchNames('lsl').includes('洛瑟菈'), 'initials lsl should match 洛瑟菈');
  assert.ok(/首字母/.test(ctx.document.getElementById('pool-search').placeholder));
  search.value = ''; search.dispatchEvent(new ctx.window.Event('input', { bubbles: true }));
  assert.strictEqual(ctx.document.querySelectorAll('#pool .char-btn').length, 58);
  // 完成 BP
  let guard = 0, clicks = 0;
  while (!App.draft.finished && guard < 40) {
    guard++;
    const act = App.draft.getNextAction();
    if (act.side === App.humanSide) { clickHumanAvailable(ctx, clicks); clicks++; }
    else throw new Error('unexpected AI stop');
  }
  assert.strictEqual(App.draft.finished, true);
  // 新页面：组队面板初始为空，9 个可拖动头像在待分配区
  assert.strictEqual(ctx.document.querySelectorAll('#builder-A .build-pool .build-char').length, 9);
  assert.strictEqual(ctx.document.querySelectorAll('#builder-B .build-pool .build-char').length, 9);
  assert.strictEqual(ctx.document.querySelectorAll('#builder-A .team-slot').length, 10); // 9 队位 + 1 替补位
  assert.ok(ctx.document.getElementById('result-summary').textContent.indexOf('未完成组队') !== -1);
  // 未组队时保存会被拦截
  ctx.document.getElementById('btn-save-record').click();
  assert.strictEqual(App.storage.loadRecords().length, 0);
  assert.ok(/请先完成双方组队/.test(ctx.document.getElementById('save-status').textContent));
  // 点击分配 A 方：9 人正好进 3 队（无重复分队无替补）
  const namesA = App.builders.A.pool.slice();
  const targets = [];
  for (let t = 0; t < 3; t++) for (let j = 0; j < 3; j++) targets.push([t, j]);
  for (let k = 0; k < 9; k++) {
    const chip = ctx.document.querySelector('#builder-A .build-pool .build-char[data-name="' + namesA[k] + '"]');
    assert.ok(chip, 'pool chip should exist: ' + namesA[k]);
    chip.click();
    const slot = ctx.document.querySelector('#builder-A .team-slot[data-side="A"][data-bucket="team"][data-tidx="' + targets[k][0] + '"][data-sidx="' + targets[k][1] + '"]');
    slot.click();
  }
  assert.strictEqual(App.builders.A.pool.length, 0);
  assert.strictEqual(App.builders.A.bench.length, 0);
  assert.ok(App.builders.A.teams.every(function (t) { return t.length === 3; }));
  assert.ok(App.manualResults.A, 'manual result should be computed for complete A');
  assert.ok(/\d+(\.\d+)? 分/.test(ctx.document.getElementById('result-summary').textContent));
  // 点击交换两个队伍成员
  const beforeT1 = App.builders.A.teams[0].slice(), beforeT2 = App.builders.A.teams[1].slice();
  ctx.document.querySelector('#builder-A .team-slot[data-tidx="0"][data-sidx="0"] .build-char').click();
  ctx.document.querySelector('#builder-A .team-slot[data-tidx="1"][data-sidx="0"]').click();
  assert.strictEqual(App.builders.A.teams[0][0], beforeT2[0]);
  assert.strictEqual(App.builders.A.teams[1][0], beforeT1[0]);
  // B 方一键填入 AI 推荐，双方完成后可保存并记录实战分数
  const autoB = ctx.document.querySelector('#result-teams .btn-autofill[data-side="B"]');
  autoB.click();
  assert.strictEqual(App.builders.B.pool.length, 0);
  assert.ok(App.builders.B.bench.length <= 1);
  assert.ok(App.manualResults.B);
  assert.ok(App.currentWinProbA != null && App.currentWinProbA > 0 && App.currentWinProbA < 1);
  // 分数输入框直接显示推理后的自动分数（不是空框只靠 placeholder）
  ['A', 'B'].forEach(function (side) {
    for (let i = 0; i < 3; i++) {
      const inp = ctx.document.querySelector('#builder-' + side + ' .team-score-input[data-tidx="' + i + '"]');
      assert.ok(inp && inp.value !== '', side + ' T' + (i + 1) + ' should directly show inferred score');
      assert.ok(Math.abs(parseFloat(inp.value) - Math.round(App.manualResults[side].teamScores[i].score)) <= 1, inp.value);
    }
  });
  // 榜单式竖排行：每方 3 个队伍行 + 1 个替补行；每队一行三个头像槽，右侧一个大号分数输入框
  ['A', 'B'].forEach(function (side) {
    const box = ctx.document.getElementById('builder-' + side);
    assert.strictEqual(box.querySelectorAll('.team-box.tier-row').length, 4, side + ' should have 3 teams + bench rows');
    const teamRows = box.querySelectorAll('.team-box.tier-row:not(.builder-bench)');
    assert.strictEqual(teamRows.length, 3);
    teamRows.forEach(function (row, ti) {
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
    });
    assert.strictEqual(box.querySelectorAll('.builder-bench .team-score-input').length, 0, 'bench has no score input');
    assert.ok(box.querySelector('.builder-bench .team-tier strong').textContent.indexOf('替补') !== -1);
  });
  // 队伍右侧分数输入框：手动改分覆盖自动分并更新总分/胜率/记录字段
  const scoreInpA0 = ctx.document.querySelector('#builder-A .team-score-input[data-side="A"][data-tidx="0"]');
  assert.ok(scoreInpA0);
  scoreInpA0.value = '6789';
  scoreInpA0.dispatchEvent(new ctx.window.Event('input', { bubbles: true }));
  const mrA = App.manualResults.A;
  assert.strictEqual(mrA.teamScores[0].score, 6789, 'manual team score should override team 0 score');
  const expectTotal = 6789 + mrA.teamScores[1].score + mrA.teamScores[2].score;
  assert.ok(Math.abs(mrA.totalScore - expectTotal) < 1e-6, 'total score should sum overridden team score');
  assert.ok(/已手动覆盖/.test(ctx.document.querySelector('#builder-A .team-score-auto').textContent));
  scoreInpA0.dispatchEvent(new ctx.window.Event('change', { bubbles: true }));
  const scoreInpA0b = ctx.document.querySelector('#builder-A .team-score-input[data-side="A"][data-tidx="0"]');
  assert.strictEqual(scoreInpA0b.value, '6789', 'manual score should persist after re-render');
  ctx.document.getElementById('manual-score-a').value = '5001';
  ctx.document.getElementById('manual-score-b').value = '4999';
  ctx.document.getElementById('btn-save-record').click();
  const rec = App.storage.loadRecords()[0];
  assert.ok(rec && typeof rec.scores.A === 'number' && rec.scores.A >= 0 && typeof rec.scores.B === 'number' && rec.scores.B >= 0);
  assert.ok(rec.winProbA >= 0 && rec.winProbA <= 1);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(rec.manualScores)), { A: 5001, B: 4999 });
  assert.deepStrictEqual(Array.from(rec.teamManualScores.A), [6789, null, null]);
  assert.ok(Math.abs(rec.scores.A - Math.round(expectTotal * 10) / 10) < 0.11);
  assert.strictEqual(rec.assignmentA.orderedTeams.length, 3);
  assert.strictEqual(rec.assignmentA.bench, null);
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  ctx.dom.window.close();
});

test('BP 记录上传实测分数、×3 高学习率、记录自动同步服务器、从服务器下载 CSV', async () => {
  const ctx = createApp();
  const App = ctx.App, doc = ctx.document, win = ctx.window;
  // 云 mock：team_scores CSV/上传 + BP 记录拉取/上传/删除
  let serverRecords = [], serverDeleted = {};
  let teamCsvPosts = [], recordPosts = [];
  const sampleCsv = 'key,members,dps,score,source,updatedAt\n甲|乙|丙,甲/乙/丙,8.5,4849,云端测试,2026-01-01T00:00:00.000Z\n';
  const fakeFetch = function (url, opts) {
    url = String(url);
    if (url.indexOf('/team_scores.csv') !== -1) return Promise.resolve({ ok: true, text: function () { return Promise.resolve(sampleCsv); } });
    if (url.indexOf('/api/team_scores') !== -1) {
      teamCsvPosts.push(opts && opts.body);
      return Promise.resolve({ ok: true, text: function () { return Promise.resolve(opts && opts.body || ''); } });
    }
    if (url.indexOf('/bp_records.json') !== -1) {
      return Promise.resolve({ ok: true, text: function () { return Promise.resolve(JSON.stringify({ records: serverRecords, deleted: serverDeleted })); } });
    }
    if (url.indexOf('/api/bp_records') !== -1) {
      const body = JSON.parse(opts && opts.body || '{}');
      recordPosts.push(body);
      serverRecords = (body.records || []).slice();
      serverDeleted = Object.assign({}, serverDeleted, body.deleted || {});
      return Promise.resolve({ ok: true, text: function () { return Promise.resolve(JSON.stringify({ records: serverRecords, deleted: serverDeleted })); } });
    }
    return Promise.reject(new Error('unexpected url: ' + url));
  };
  App.cloud = win.WuwaBP.Cloud.create({ baseUrl: 'http://mock', fetchFn: fakeFetch });
  // 双人 BP 快速跑完 26 步
  const pvpRadio = doc.querySelector('input[name="play-mode"][value="pvp"]');
  pvpRadio.checked = true; pvpRadio.dispatchEvent(new win.Event('change', { bubbles: true }));
  doc.getElementById('btn-start').click();
  // 选取两组可组成 3 支合法队的 9 人，并配 8 个 BAN 位（各 4 个）
  const picksPlan = {
    A: ['千咲', '秧秧·玄翎', '穗穗', '心', '莉莉', '锁暝', '清宵', '莫宁', '达妮娅'],
    B: ['卜灵', '尤诺', '景燃', '仇远', '守岸人', '西格莉卡', '漂泊者', '菲比', '赞妮']
  };
  const banPlan = { A: ['丹瑾', '桃祈', '椿', '釉瑚'], B: ['灯灯', '珂莱塔', '露西', '莫特斐'] };
  const pi = { A: 0, B: 0 }, bi = { A: 0, B: 0 };
  let guard = 0;
  while (!App.draft.finished && guard < 60) {
    guard++;
    const act = App.draft.getNextAction();
    const nm = act.action === 'ban' ? banPlan[act.side][bi[act.side]++] : picksPlan[act.side][pi[act.side]++];
    assert.ok(App.humanMove(nm), 'planned pvp move failed: ' + nm);
  }
  assert.strictEqual(App.draft.finished, true);
  autoFillBuilders(ctx);
  function setTeamScore(side, idx, val) {
    const inp = doc.querySelector('#builder-' + side + ' .team-score-input[data-tidx="' + idx + '"]');
    assert.ok(inp, 'score input missing');
    inp.value = String(val);
    inp.dispatchEvent(new win.Event('input', { bubbles: true }));
    inp.dispatchEvent(new win.Event('change', { bubbles: true }));
  }
  [6000, 5000, 4000].forEach(function (v, i) { setTeamScore('A', i, v); });
  [4500, 3500, 2500].forEach(function (v, i) { setTeamScore('B', i, v); });
  doc.getElementById('record-note').value = '实测测试局';
  doc.getElementById('btn-save-record').click();
  await new Promise(function (r) { setTimeout(r, 40); });
  const saved = App.storage.loadRecords()[0];
  assert.deepStrictEqual(Array.from(saved.teamManualScores.A), [6000, 5000, 4000]);
  assert.deepStrictEqual(Array.from(saved.teamManualScores.B), [4500, 3500, 2500]);
  assert.ok(recordPosts.length >= 1, 'saving a record should auto-upload records to server');
  // 从服务器下载全部队伍分数 CSV
  let dl = 0;
  win.URL.createObjectURL = function () { return 'blob:mock'; };
  win.URL.revokeObjectURL = function () {};
  win.HTMLAnchorElement.prototype.click = function () { dl++; };
  doc.querySelector('#main-tabs .tab-btn[data-tab="scores"]').click();
  doc.getElementById('btn-download-cloud-csv').click();
  await new Promise(function (r) { setTimeout(r, 30); });
  assert.strictEqual(dl, 1, 'server csv download should trigger anchor click');
  assert.ok(/已从服务器下载 team_scores_server\.csv/.test(doc.getElementById('team-scores-status').textContent), doc.getElementById('team-scores-status').textContent);
  assert.ok(/1 条/.test(doc.getElementById('team-scores-status').textContent));
  // BP 记录页：每条记录有上传分数按钮
  doc.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  const upBtn = doc.querySelector('#records-list [data-upload-record="' + saved.id + '"]');
  assert.ok(upBtn, 'each record should have upload score button');
  win.confirm = function () { return true; };
  const postCountBefore = recordPosts.length;
  upBtn.click();
  await new Promise(function (r) { setTimeout(r, 60); });
  const ov = App.storage.loadTeamScoreOverrides();
  assert.strictEqual(Object.keys(ov).length, 6, 'six actual team scores should be uploaded');
  const kfactor = 10000 * App.model.k * 0.000834 * 120;
  const tA0 = saved.assignmentA.orderedTeams[0];
  const keyA0 = tA0.slice().sort().join('|');
  assert.ok(ov[keyA0], 'uploaded team override missing');
  assert.strictEqual(ov[keyA0].score, 6000);
  assert.ok(Math.abs(ov[keyA0].dps - Math.round((6000 / kfactor) * 1000) / 1000) < 1e-6);
  assert.ok(/BP实测记录/.test(ov[keyA0].source), ov[keyA0].source);
  const savedAfter = App.storage.loadRecords().find(function (r) { return r.id === saved.id; });
  assert.strictEqual(savedAfter.trusted, true, 'uploaded actual record should be auto trusted');
  assert.ok(savedAfter.scoreUploadedAt, 'record should be marked uploaded');
  assert.strictEqual(savedAfter.uploadedTeamCount, 6);
  assert.ok(/已上传 6 支队伍/.test(doc.getElementById('record-upload-status').textContent), doc.getElementById('record-upload-status').textContent);
  assert.ok(/实测分数已上传/.test(doc.querySelector('#records-list [data-record="' + saved.id + '"]').textContent));
  assert.ok(teamCsvPosts.some(function (b) { return b && b.indexOf('BP实测记录') !== -1 && b.indexOf('6000') !== -1; }), 'team csv push should contain actual record score');
  assert.ok(recordPosts.length > postCountBefore, 'uploading record scores should also auto-sync records');
  // 学习率：已上传实测记录自动勾选，按 ×3 学习率（0.1→0.3）更新权重，且胜者以实际分数为准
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
  serverRecords = [remoteRec];
  const pulled = await App.pullRecordsCloud(true);
  assert.strictEqual(pulled, 1);
  assert.ok(App.storage.loadRecords().some(function (r) { return r.id === 'rec_remote_sync_1'; }), 'remote record should be merged locally');
  assert.ok(/已拉取云端 1 条/.test(doc.getElementById('records-sync-status').textContent), doc.getElementById('records-sync-status').textContent);
  await new Promise(function (r) { setTimeout(r, 50); });
  assert.ok(serverRecords.some(function (r) { return r.id === 'rec_remote_sync_1'; }), 'server should retain remote record');
  doc.querySelector('#main-tabs .tab-btn[data-tab="records"]').click();
  const delBtn = doc.querySelector('#records-list [data-record="rec_remote_sync_1"] [data-del]');
  assert.ok(delBtn);
  delBtn.click(); delBtn.click();
  await new Promise(function (r) { setTimeout(r, 50); });
  assert.ok(!App.storage.loadRecords().some(function (r) { return r.id === 'rec_remote_sync_1'; }));
  assert.ok(App.storage.loadDeletedRecords()['rec_remote_sync_1'], 'local tombstone should exist');
  assert.ok(serverDeleted['rec_remote_sync_1'], 'delete should sync tombstone to server');
  assert.ok(!serverRecords.some(function (r) { return r.id === 'rec_remote_sync_1'; }));
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  ctx.dom.window.close();
});

test('队伍分数总表：按主C分组展示、可下载 CSV；云同步可拉取/上传并优雅处理失败', async () => {
  const ctx = createApp();
  const App = ctx.App;
  ctx.document.querySelector('#main-tabs .tab-btn[data-tab="scores"]').click();
  // 表格按主C分组
  const groups = ctx.document.querySelectorAll('#team-table-groups .team-main-group');
  assert.ok(groups.length > 0, 'should have main C groups');
  assert.ok(/共 \d+ 支合法队伍/.test(ctx.document.getElementById('team-table-summary').textContent));
  const firstHead = groups[0].querySelector('.team-main-head');
  assert.ok(firstHead.querySelector('img'), 'main head should have avatar');
  const rows = ctx.document.querySelectorAll('#team-table-groups .team-row');
  assert.strictEqual(rows.length, App.model.validTeams.size);
  // CSV 生成与下载
  const csv = App.buildTeamCsv();
  assert.ok(csv.split('\n')[0].indexOf('主C,队友1,队友2') === 0);
  assert.strictEqual(csv.trim().split('\n').length, App.model.validTeams.size + 1);
  assert.ok(csv.indexOf('爱弥斯/琳奈/莫宁') !== -1);
  let dl = 0;
  ctx.window.URL.createObjectURL = function () { return 'blob:mock'; };
  ctx.window.URL.revokeObjectURL = function () {};
  ctx.window.HTMLAnchorElement.prototype.click = function () { dl++; };
  ctx.document.getElementById('btn-download-team-csv').click();
  assert.strictEqual(dl, 1);
  assert.ok(/已生成并下载 team_scores.csv/.test(ctx.document.getElementById('team-scores-status').textContent));
  // 云同步：拉取
  const pulledCsv = 'key,members,dps,score,source,updatedAt\n琳奈|爱弥斯|莫宁,爱弥斯/琳奈/莫宁,9.01,5140,云端实测,2026-01-02T00:00:00.000Z\n景燃|尤诺|守岸人,景燃/尤诺/守岸人,9.22,5260,云端实测,2026-01-02T00:00:00.000Z\n';
  let pushedBody = null;
  const fakeFetch = function (url, opts) {
    if (String(url).indexOf('/team_scores.csv') !== -1) return Promise.resolve({ ok: true, text: function () { return Promise.resolve(pulledCsv); } });
    if (String(url).indexOf('/api/team_scores') !== -1) { pushedBody = opts && opts.body; return Promise.resolve({ ok: true, text: function () { return Promise.resolve(pulledBodyCsv()); } }); }
    return Promise.reject(new Error('unexpected url'));
  };
  function pulledBodyCsv() {
    const ov = JSON.parse(JSON.stringify(App.storage.loadTeamScoreOverrides()));
    const lines = ['key,members,dps,score,source,updatedAt'];
    Object.keys(ov).forEach(function (k) { lines.push([k, k.split('|').join('/'), ov[k].dps, ov[k].score || '', ov[k].source || '', ov[k].updatedAt || ''].join(',')); });
    return lines.join('\n') + '\n';
  }
  App.cloud = ctx.window.WuwaBP.Cloud.create({ baseUrl: 'http://mock', fetchFn: fakeFetch });
  const n = await App.pullCloud(true);
  assert.strictEqual(n, 2);
  assert.ok(/已拉取 2 支队伍/.test(ctx.document.getElementById('cloud-status').textContent));
  assert.ok(Math.abs(App.model.teamPower(['爱弥斯', '琳奈', '莫宁']).dps - 9.01) < 1e-6);
  assert.ok(Math.abs(App.model.teamPower(['景燃', '尤诺', '守岸人']).dps - 9.22) < 1e-6);
  // 云端有人给同一支队伍填了不同分数 -> 提示是否覆盖本地
  let pullConfirmMsgs = [];
  let pullConfirmOk = false;
  ctx.window.confirm = function (msg) { pullConfirmMsgs.push(msg); return pullConfirmOk; };
  const pulledCsv2 = 'key,members,dps,score,source,updatedAt\n爱弥斯|琳奈|莫宁,爱弥斯/琳奈/莫宁,9.35,5334,云端更新,2026-01-03T00:00:00.000Z\n';
  App.cloud = ctx.window.WuwaBP.Cloud.create({ baseUrl: 'http://mock', fetchFn: function (url) {
    if (String(url).indexOf('/team_scores.csv') !== -1) return Promise.resolve({ ok: true, text: function () { return Promise.resolve(pulledCsv2); } });
    return Promise.reject(new Error('unexpected url'));
  } });
  await App.pullCloud(true);
  assert.strictEqual(pullConfirmMsgs.length, 1, 'should prompt on cloud conflict');
  assert.ok(/该队伍有人已录入 5334 分/.test(pullConfirmMsgs[0]) && /是否覆盖/.test(pullConfirmMsgs[0]), pullConfirmMsgs[0]);
  assert.ok(Math.abs(App.model.teamPower(['爱弥斯', '琳奈', '莫宁']).dps - 9.01) < 1e-6, 'declined cloud overwrite should keep local');
  pullConfirmOk = true;
  await App.pullCloud(true);
  assert.strictEqual(pullConfirmMsgs.length, 2);
  assert.ok(Math.abs(App.model.teamPower(['爱弥斯', '琳奈', '莫宁']).dps - 9.35) < 1e-6, 'accepted cloud overwrite should update');
  // 恢复 mock fetch 并修改分数后自动上传
  App.cloud = ctx.window.WuwaBP.Cloud.create({ baseUrl: 'http://mock', fetchFn: fakeFetch });
  // 修改分数后自动上传
  const ta = ctx.document.getElementById('team-scores-textarea');
  ta.value = '清宵/达妮娅/莫宁,9.88,上传测试';
  ctx.document.getElementById('btn-apply-team-scores').click();
  await new Promise(function (resolve) { setTimeout(resolve, 50); });
  assert.ok(pushedBody && pushedBody.indexOf('清宵') !== -1, 'auto push should send updated CSV');
  assert.ok(/已上传/.test(ctx.document.getElementById('cloud-status').textContent));
  // 拉取失败优雅处理，不影响本地数据
  App.cloud = ctx.window.WuwaBP.Cloud.create({ baseUrl: 'http://mock', fetchFn: function () { return Promise.reject(new Error('network down')); } });
  const nFail = await App.pullCloud(true);
  assert.strictEqual(nFail, 0);
  assert.ok(/拉取失败/.test(ctx.document.getElementById('cloud-status').textContent));
  assert.ok(Math.abs(App.model.teamPower(['清宵', '达妮娅', '莫宁']).dps - 9.88) < 1e-6);
  assert.strictEqual(ctx.errors.length, 0, ctx.errors.join('\n'));
  ctx.dom.window.close();
});

(async function run() {
  for (const t of tests) {
    try {
      await t.fn();
      passed++;
      console.log('PASS  ' + t.name);
    } catch (e) {
      console.error('FAIL  ' + t.name + '\n      ' + (e && e.stack ? e.stack : e));
      process.exitCode = 1;
    }
  }
  console.log('\nUI/端到端测试通过：' + passed + '/' + tests.length);
  if (process.exitCode) process.exit(process.exitCode);
})();
