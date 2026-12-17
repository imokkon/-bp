/* UI 控制器：只负责 DOM 渲染与事件，规则/模型/AI/存储分别在 rules.js / model.js / ai.js / storage.js */
(function () {
  'use strict';

  const W = window.WuwaBP;
  if (!W) throw new Error('WuwaBP modules failed to load');
  const Data = W.Data, Rules = W.Rules, ModelNS = W.Model, AINS = W.AI, StorageNS = W.Storage;
  const ELEMENT_ORDER = ['冷凝', '热熔', '导电', '气动', '衍射', '湮灭', '多属性'];

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function r1(v) { return Math.round(v * 10) / 10; }
  function r4(v) { return Math.round(v * 10000) / 10000; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function otherSide(s) { return s === 'A' ? 'B' : 'A'; }
  const AVATAR_BY_NAME = {};
  Data.RAW.roster.forEach(function (c) { AVATAR_BY_NAME[c.name] = c.avatar || ''; });
  function avatarImg(name, cls) {
    const src = AVATAR_BY_NAME[name];
    if (!src) return '';
    return '<img class="' + (cls || 'avatar-img') + '" src="' + esc(src) + '" alt="' + esc(name) + '" loading="lazy" />';
  }
  function memberChip(name) {
    return '<span class="member-chip">' + avatarImg(name, 'member-avatar') + '<span>' + esc(name) + '</span></span>';
  }
  function roleCategory(w) {
    if (!w) return '其他';
    if (w.is_main) return '主C';
    if (w.is_healer) return '奶妈';
    if (w.is_fast || w.is_amp) return '副C';
    return '其他';
  }

  // 角色名拼音音节表：用于模糊搜索（支持中文子串、拼音首字母、全拼与按顺序模糊匹配）
  const NAME_PINYIN = {
    '散华': ['san', 'hua'], '白芷': ['bai', 'zhi'], '凌阳': ['ling', 'yang'], '折枝': ['zhe', 'zhi'],
    '釉瑚': ['you', 'hu'], '珂莱塔': ['ke', 'lai', 'ta'], '绯雪': ['fei', 'xue'], '洛瑟菈': ['luo', 'se', 'la'],
    '穗穗': ['sui', 'sui'], '炽霞': ['chi', 'xia'], '安可': ['an', 'ke'], '莫特斐': ['mo', 'te', 'fei'],
    '长离': ['chang', 'li'], '布兰特': ['bu', 'lan', 'te'], '露帕': ['lu', 'pa'], '嘉贝莉娜': ['jia', 'bei', 'li', 'na'],
    '莫宁': ['mo', 'ning'], '爱弥斯': ['ai', 'mi', 'si'], '达妮娅': ['da', 'ni', 'ya'], '景燃': ['jing', 'ran'],
    '卡卡罗': ['ka', 'ka', 'luo'], '吟霖': ['yin', 'lin'], '渊武': ['yuan', 'wu'], '今汐': ['jin', 'xi'],
    '相里要': ['xiang', 'li', 'yao'], '奥古斯塔': ['ao', 'gu', 'si', 'ta'], '卜灵': ['bu', 'ling'], '丽贝卡': ['li', 'bei', 'ka'],
    '漂泊者': ['piao', 'bo', 'zhe'], '心': ['xin'], '锁暝': ['suo', 'ming'], '秧秧': ['yang', 'yang'],
    '秋水': ['qiu', 'shui'], '忌炎': ['ji', 'yan'], '鉴心': ['jian', 'xin'], '夏空': ['xia', 'kong'],
    '卡提希娅': ['ka', 'ti', 'xi', 'ya'], '尤诺': ['you', 'nuo'], '仇远': ['qiu', 'yuan'], '西格莉卡': ['xi', 'ge', 'li', 'ka'],
    '清宵': ['qing', 'xiao'], '维里奈': ['wei', 'li', 'nai'], '灯灯': ['deng', 'deng'], '守岸人': ['shou', 'an', 'ren'],
    '菲比': ['fei', 'bi'], '赞妮': ['zan', 'ni'], '千咲': ['qian', 'xiao'], '琳奈': ['lin', 'nai'],
    '陆·赫斯': ['lu', 'he', 'si'], '露西': ['lu', 'xi'], '莉莉': ['li', 'li'], '桃祈': ['tao', 'qi'],
    '丹瑾': ['dan', 'jin'], '椿': ['chun'], '洛可可': ['luo', 'ke', 'ke'], '坎特蕾拉': ['kan', 'te', 'lei', 'la'],
    '弗洛洛': ['fu', 'luo', 'luo'], '秧秧·玄翎': ['yang', 'yang', 'xuan', 'ling']
  };
  const SEARCH_INDEX = {};
  function searchIndexFor(name) {
    if (SEARCH_INDEX[name]) return SEARCH_INDEX[name];
    const syl = NAME_PINYIN[name];
    let pinyin = '', initials = '';
    if (syl) {
      pinyin = syl.join('');
      initials = syl.map(function (x) { return x.charAt(0); }).join('');
    } else {
      pinyin = String(name).toLowerCase();
      initials = pinyin;
    }
    const idx = { name: String(name).toLowerCase(), pinyin: pinyin, initials: initials };
    SEARCH_INDEX[name] = idx;
    return idx;
  }
  function normalizeSearchQuery(s) {
    return String(s == null ? '' : s).trim().toLowerCase().replace(/[·\s\-_]/g, '');
  }
  function isSubsequence(q, text) {
    if (!q) return true;
    let i = 0;
    for (let j = 0; j < text.length && i < q.length; j++) {
      if (text.charAt(j) === q.charAt(i)) i++;
    }
    return i === q.length;
  }
  function matchNameQuery(name, query) {
    const q = normalizeSearchQuery(query);
    if (!q) return true;
    const idx = searchIndexFor(name);
    if (idx.name.indexOf(q) !== -1) return true;
    if (idx.pinyin.indexOf(q) !== -1 || idx.initials.indexOf(q) !== -1) return true;
    // 模糊：按字符顺序匹配（如 "ams" / "爱斯" 可匹配 爱弥斯）
    if (isSubsequence(q, idx.initials) || isSubsequence(q, idx.pinyin) || isSubsequence(q, idx.name)) return true;
    return false;
  }

  function slimAssignment(a) {
    return {
      bench: a.bench,
      orderedTeams: a.orderedTeams.map(function (t) { return t.slice(); }),
      teamScores: a.teamScores.map(function (ts) {
        return { members: ts.team.members.slice(), main: ts.team.main, dps: r1(ts.team.dps), score: r1(ts.score), valid: ts.team.valid !== false, weak: !!ts.team.weak, source: ts.team.source || '' };
      }),
      totalScore: r1(a.totalScore),
      wavesCleared: a.wavesCleared,
      finalWavePct: Math.round(a.finalWavePct * 10) / 10
    };
  }

  const App = {
    storage: null,
    model: null,
    bot: null,
    mode: 'human',
    humanSide: 'A',
    aiSide: 'B',
    draft: null,
    result: null,
    pendingRecord: null,
    savedRecordId: null,
    currentTop5: [],
    top5Log: [],
    poolFilterRole: 'all',
    poolSearch: '',
    builders: null,
    manualResults: { A: null, B: null },

    _initialized: false,

    init: function () {
      if (this._initialized) return;
      this._initialized = true;
      let backend = null;
      try { backend = window.localStorage; } catch (e) { backend = null; }
      this.storage = StorageNS.create(backend);
      this.model = ModelNS.create();
      this.model.setOverrides(this.storage.loadOverrides());
      this.model.setTeamOverrides(this.storage.loadTeamScoreOverrides());
      this.model.setTeamBlacklist(this.storage.loadTeamBlacklist());
      this.bot = AINS.create(this.model);
      this.cloud = (W.Cloud && typeof W.Cloud.create === 'function') ? W.Cloud.create() : null;
      this._bind();
      this._renderWeightsStatus();
      this.renderRecords();
      this.renderWeights();
      this.renderScores();
      this.renderReports();
      this.showTab('draft');
      this.autoPullCloud();
      this.autoPullRecordsCloud();
    },

    _bind: function () {
      const self = this;
      document.querySelectorAll('#main-tabs .tab-btn').forEach(function (btn) {
        btn.addEventListener('click', function () { self.showTab(btn.dataset.tab); });
      });
      $('btn-start').addEventListener('click', function () {
        const modeSel = document.querySelector('input[name="play-mode"]:checked');
        const mode = modeSel ? modeSel.value : 'human';
        const sel = document.querySelector('input[name="human-side"]:checked');
        self.startGame(sel ? sel.value : 'A', mode);
      });
      document.querySelectorAll('input[name="play-mode"]').forEach(function (r) {
        r.addEventListener('change', function () {
          const val = document.querySelector('input[name="play-mode"]:checked').value;
          const isHuman = val === 'human';
          if ($('side-choice')) $('side-choice').style.display = isHuman ? '' : 'none';
          if ($('btn-start')) $('btn-start').textContent = isHuman ? '开始 BP' : (val === 'pvp' ? '开始双人 BP' : '开始 AI 对局');
        });
      });
      $('pool-filters').addEventListener('click', function (ev) {
        const btn = ev.target.closest ? ev.target.closest('.filter-btn') : null;
        if (!btn) return;
        self.poolFilterRole = btn.dataset.roleFilter || 'all';
        document.querySelectorAll('.filter-btn').forEach(function (b) { b.classList.toggle('active', b === btn); });
        self.renderDraft ? (self.draft && !self.draft.finished ? self._renderPool(self._isHumanTurn()) : null) : null;
      });
      $('pool-search').addEventListener('input', function (ev) {
        self.poolSearch = (ev.target.value || '').trim();
        if (self.draft && !self.draft.finished) self._renderPool(self._isHumanTurn());
      });
      $('btn-apply-team-scores').addEventListener('click', function () { self.applyTeamScoresText(); });
      $('file-team-scores').addEventListener('change', function (ev) { self.readTeamScoreFile(ev); });
      $('btn-download-team-csv').addEventListener('click', function () { self.downloadTeamCsv(); });
      $('btn-download-cloud-csv').addEventListener('click', function () { self.downloadCloudTeamCsv(); });
      $('btn-cloud-pull').addEventListener('click', function () { self.pullCloud(true); });
      $('btn-cloud-push').addEventListener('click', function () { self.pushCloud(); });
      $('team-table-groups').addEventListener('click', function (ev) {
        const head = ev.target.closest ? ev.target.closest('.team-main-head') : null;
        if (!head) return;
        const rows = head.parentElement.querySelector('.team-main-rows');
        if (rows) rows.hidden = !rows.hidden;
      });
      $('result-teams').addEventListener('input', function (ev) {
        const inp = ev.target.closest ? ev.target.closest('.team-score-input') : null;
        if (!inp) return;
        const side = inp.dataset.side, idx = parseInt(inp.dataset.tidx, 10);
        const st = self.builders && self.builders[side];
        if (!st) return;
        if (!st.scoreInputs) st.scoreInputs = ['', '', ''];
        st.scoreInputs[idx] = inp.value;
        self.syncManualResults();
        self.renderResultSummary();
        const scEl = document.querySelector('#builder-' + side + ' .builder-score');
        const mr = self.manualResults[side];
        if (scEl) scEl.textContent = mr ? (r1(mr.totalScore) + ' 分') : '未完成组队';
        const autoEl = inp.parentElement ? inp.parentElement.querySelector('.team-score-auto') : null;
        if (autoEl && st.autoScores) {
          const v = parseFloat(inp.value);
          inp.classList.toggle('auto-value', !(inp.value !== '' && isFinite(v) && v >= 0));
          autoEl.textContent = '模型自动 ' + r1(st.autoScores[idx]) + ' 分' + ((inp.value !== '' && isFinite(v) && v >= 0) ? ' · 已手动覆盖' : '（推理显示，可直接改）');
        }
      });
      $('result-teams').addEventListener('change', function (ev) {
        const inp = ev.target.closest ? ev.target.closest('.team-score-input') : null;
        if (!inp) return;
        const side = inp.dataset.side;
        self.syncManualResults();
        self.renderResultSummary();
        self.renderBuilder(side);
      });
      $('result-teams').addEventListener('click', function (ev) {
        const t = ev.target;
        const btnReport = t.closest ? t.closest('.btn-report-team') : null;
        if (btnReport && !btnReport.disabled) { self.openReportModal(btnReport.dataset.side, parseInt(btnReport.dataset.idx, 10)); return; }
        const btnAuto = t.closest ? t.closest('.btn-autofill') : null;
        if (btnAuto) { self.autoFillBuilder(btnAuto.dataset.side); return; }
        const chip = t.closest ? t.closest('.build-char') : null;
        if (chip) {
          const side = chip.dataset.side, name = chip.dataset.name;
          const st = self.builders[side];
          st.selected = (st.selected === name) ? null : name;
          self.renderBuilder(side);
          return;
        }
        const slot = t.closest ? t.closest('.team-slot') : null;
        if (slot && slot.dataset.side) {
          const side = slot.dataset.side; const st = self.builders[side];
          if (st.selected) {
            if (slot.dataset.bucket === 'team') self.moveChar(side, st.selected, 'team', parseInt(slot.dataset.tidx, 10), parseInt(slot.dataset.sidx, 10));
            else if (slot.dataset.bucket === 'bench') self.moveChar(side, st.selected, 'bench');
          }
          return;
        }
        const poolEl = t.closest ? t.closest('.build-pool') : null;
        if (poolEl && poolEl.dataset.side) {
          const side = poolEl.dataset.side;
          if (self.builders[side].selected) self.moveChar(side, self.builders[side].selected, 'pool');
        }
      });
      $('result-teams').addEventListener('dragstart', function (ev) {
        const chip = ev.target.closest ? ev.target.closest('.build-char') : null;
        if (!chip) return;
        try { ev.dataTransfer.setData('text/plain', JSON.stringify({ side: chip.dataset.side, name: chip.dataset.name })); } catch (e) {}
        chip.classList.add('dragging');
      });
      $('result-teams').addEventListener('dragend', function (ev) {
        const chip = ev.target.closest ? ev.target.closest('.build-char') : null;
        if (chip) chip.classList.remove('dragging');
        document.querySelectorAll('.team-slot.over, .build-pool.over').forEach(function (x) { x.classList.remove('over'); });
      });
      $('result-teams').addEventListener('dragover', function (ev) {
        const zone = ev.target.closest ? ev.target.closest('.team-slot, .build-pool') : null;
        if (!zone) return;
        ev.preventDefault();
        zone.classList.add('over');
      });
      $('result-teams').addEventListener('dragleave', function (ev) {
        const zone = ev.target.closest ? ev.target.closest('.team-slot, .build-pool') : null;
        if (zone) zone.classList.remove('over');
      });
      $('result-teams').addEventListener('drop', function (ev) {
        const zone = ev.target.closest ? ev.target.closest('.team-slot, .build-pool') : null;
        if (!zone) return;
        ev.preventDefault();
        zone.classList.remove('over');
        let payload = null;
        try { payload = JSON.parse(ev.dataTransfer.getData('text/plain')); } catch (e) { payload = null; }
        if (!payload) return;
        const side = payload.side, name = payload.name;
        if (zone.dataset.side !== side) return;
        if (zone.classList.contains('build-pool')) self.moveChar(side, name, 'pool');
        else if (zone.dataset.bucket === 'team') self.moveChar(side, name, 'team', parseInt(zone.dataset.tidx, 10), parseInt(zone.dataset.sidx, 10));
        else if (zone.dataset.bucket === 'bench') self.moveChar(side, name, 'bench');
      });
      $('btn-cancel-report').addEventListener('click', function () { self.closeReportModal(); });
      $('btn-submit-report').addEventListener('click', function () { self.submitReport(); });
      document.querySelectorAll('input[name="report-reason"]').forEach(function (r) {
        r.addEventListener('change', function () {
          const val = document.querySelector('input[name="report-reason"]:checked');
          if ($('report-score-fields')) $('report-score-fields').hidden = !(val && val.value === 'score');
        });
      });
      $('reports-list').addEventListener('click', function (ev) {
        const btn = ev.target.closest ? ev.target.closest('[data-del-report]') : null;
        if (!btn) return;
        self.storage.deleteReport(btn.getAttribute('data-del-report'));
        self.renderReports();
      });
      $('blacklist-list').addEventListener('click', function (ev) {
        const btn = ev.target.closest ? ev.target.closest('[data-unblacklist]') : null;
        if (!btn) return;
        const key = btn.getAttribute('data-unblacklist');
        const bl = self.storage.loadTeamBlacklist();
        delete bl[key];
        self.storage.saveTeamBlacklist(bl);
        self.model.setTeamBlacklist(bl);
        self.refreshResultAfterCorrection();
        self.renderReports();
        self.renderScores();
      });
      $('pool').addEventListener('click', function (ev) {
        const btn = ev.target.closest ? ev.target.closest('.char-btn') : null;
        if (!btn) return;
        self.humanMove(btn.dataset.name);
      });
      $('btn-undo-draft').addEventListener('click', function () { self.undoLastMove(); });
      $('btn-restart-draft').addEventListener('click', function () { self.restartDraft(); });
      $('btn-save-record').addEventListener('click', function () { self.saveCurrentRecord(); });
      $('btn-new-game').addEventListener('click', function () { self.showSetup(); });
      $('btn-export-records').addEventListener('click', function () { self.exportRecords(); });
      $('file-import-records').addEventListener('change', function (ev) { self.handleImportFile(ev); });
      $('btn-import-text').addEventListener('click', function () { self.handleImportText(); });
      $('btn-apply-trusted').addEventListener('click', function () { self.applyTrustedRecords(); });
      $('btn-reset-weights').addEventListener('click', function () { self.resetWeights(); });
      $('btn-save-manual-weights').addEventListener('click', function () { self.saveManualWeights(); });

      $('records-list').addEventListener('change', function (ev) {
        const t = ev.target;
        if (t.classList.contains('rec-trusted')) {
          self.storage.updateRecord(t.dataset.id, { trusted: !!t.checked });
          const item = t.closest ? t.closest('.record-item') : null;
          if (item) item.classList.toggle('trusted', !!t.checked);
          self.renderWeights();
          self.pushRecordsCloud();
        } else if (t.classList.contains('rec-note')) {
          self.storage.updateRecord(t.dataset.id, { note: t.value });
          self.pushRecordsCloud();
        }
      });
      $('records-list').addEventListener('click', function (ev) {
        const upBtn = ev.target.closest ? ev.target.closest('[data-upload-record]') : null;
        if (upBtn) { self.uploadRecordScores(upBtn.getAttribute('data-upload-record')); return; }
        const btn = ev.target.closest ? ev.target.closest('[data-del]') : null;
        if (!btn) return;
        if (btn.getAttribute('data-confirm') === '1') {
          self.storage.deleteRecord(btn.getAttribute('data-del'));
          self.renderRecords();
          self.renderWeights();
          self.pushRecordsCloud();
        } else {
          btn.setAttribute('data-confirm', '1');
          btn.textContent = '再点一次确认删除';
        }
      });
    },

    showTab: function (tab) {
      document.querySelectorAll('#main-tabs .tab-btn').forEach(function (b) {
        b.classList.toggle('active', b.dataset.tab === tab);
      });
      document.querySelectorAll('.tab-panel').forEach(function (p) {
        p.hidden = (p.id !== 'tab-' + tab);
      });
      if (tab === 'records') this.renderRecords();
      if (tab === 'weights') this.renderWeights();
      if (tab === 'scores') this.renderScores();
      if (tab === 'reports') this.renderReports();
    },

    showSetup: function () {
      $('setup-panel').hidden = false;
      $('draft-panel').hidden = true;
      $('result-panel').hidden = true;
      this.draft = null;
      this.result = null;
      this.pendingRecord = null;
      this.savedRecordId = null;
      this._renderWeightsStatus();
    },

    startGame: function (humanSide, mode) {
      this.mode = (mode === 'aivai' || mode === 'pvp') ? mode : 'human';
      this.humanSide = this.mode === 'human' ? (humanSide === 'B' ? 'B' : 'A') : null;
      this.aiSide = this.mode === 'human' ? otherSide(this.humanSide) : null;
      this.draft = new Rules.DraftState();
      this.result = null;
      this.pendingRecord = null;
      this.savedRecordId = null;
      this.currentTop5 = [];
      this.top5Log = [];
      this.builders = null;
      this.manualResults = { A: null, B: null };
      this.currentWinProbA = null;
      $('setup-panel').hidden = true;
      $('draft-panel').hidden = false;
      $('result-panel').hidden = true;
      $('record-note').value = '';
      if ($('manual-score-a')) $('manual-score-a').value = '';
      if ($('manual-score-b')) $('manual-score-b').value = '';
      $('save-status').textContent = '';
      const saveBtn = $('btn-save-record');
      saveBtn.disabled = false;
      saveBtn.textContent = '保存 BP 记录';
      this.advanceAI();
      if (this.draft.finished) this.finishGame();
      else this.renderDraft();
    },

    advanceAI: function () {
      if (this.mode === 'pvp') return;
      let guard = 0;
      while (this.draft && !this.draft.finished && guard < 40) {
        const act = this.draft.getNextAction();
        if (!act) break;
        if (this.mode === 'human' && act.side !== this.aiSide) break;
        const ranking = this.bot.rankMoves(this.draft, act.side, 5);
        const chosen = ranking[0].name;
        this.draft.apply(chosen);
        this._pushTop5(act, chosen, ranking);
        guard++;
      }
    },

    _pushTop5: function (act, chosen, ranking) {
      this.top5Log.push({
        actionIndex: act.actionIndex,
        stepNo: act.stepNo,
        round: act.round,
        side: act.side,
        action: act.action,
        chosen: chosen,
        top5: ranking.map(function (x) { return { name: x.name, winProb: r4(x.winProb) }; })
      });
    },

    humanMove: function (name) {
      if (this.mode === 'aivai') return false;
      if (!this.draft || this.draft.finished) return false;
      const act = this.draft.getNextAction();
      if (!act) return false;
      if (this.mode === 'human' && act.side !== this.humanSide) return false;
      if (!this.draft.isValidMove(name)) return false;
      const ranking = this.bot.rankMoves(this.draft, act.side, 5);
      this.draft.apply(name);
      this._pushTop5(act, name, ranking);
      this.advanceAI();
      if (this.draft.finished) this.finishGame();
      else this.renderDraft();
      return true;
    },

    _updateDraftSideButtons: function () {
      const undoBtn = $('btn-undo-draft');
      const restartBtn = $('btn-restart-draft');
      if (undoBtn) {
        const hasHist = !!(this.draft && this.draft.history && this.draft.history.length > 0);
        const canUndo = hasHist && this.mode !== 'aivai';
        undoBtn.disabled = !canUndo;
        undoBtn.title = this.mode === 'aivai' ? 'AI vs AI 自动对局不支持撤回，请使用重开' : (canUndo ? '撤回上一步（人机模式会同时撤回之后 AI 的应对）' : '当前没有可撤回的操作');
      }
      if (restartBtn) {
        restartBtn.disabled = !this.draft;
        restartBtn.title = '按当前模式和先后手重新开始本局 BP';
      }
    },

    undoLastMove: function () {
      if (!this.draft || this.mode === 'aivai') return false;
      const hist = this.draft.history.slice();
      if (!hist.length) return false;
      let keep = hist.length - 1;
      if (this.mode === 'human') {
        // 人机模式：撤回最近一次人类操作，以及其后 AI 的全部应对
        while (keep >= 0 && hist[keep].side !== this.humanSide) keep--;
        if (keep < 0) keep = hist.length - 1;
      }
      const remaining = hist.slice(0, keep);
      const nd = new Rules.DraftState();
      for (let i = 0; i < remaining.length; i++) nd.apply(remaining[i].name);
      this.draft = nd;
      const idx = nd.actionIndex;
      this.top5Log = (this.top5Log || []).filter(function (x) { return x.actionIndex < idx; });
      this.currentTop5 = [];
      this.result = null;
      this.pendingRecord = null;
      this.savedRecordId = null;
      this.builders = null;
      this.manualResults = { A: null, B: null };
      this.currentWinProbA = null;
      if ($('result-panel')) $('result-panel').hidden = true;
      if ($('draft-panel')) $('draft-panel').hidden = false;
      this.renderDraft();
      return true;
    },

    restartDraft: function () {
      if (!this.draft) return false;
      const side = this.mode === 'human' ? this.humanSide : 'A';
      this.startGame(side, this.mode);
      return true;
    },

    finishGame: function () {
      this.result = this.model.evaluateMatch(this.draft.picks.A, this.draft.picks.B);
      const msa = $('manual-score-a') ? parseFloat($('manual-score-a').value) : NaN;
      const msb = $('manual-score-b') ? parseFloat($('manual-score-b').value) : NaN;
      this.pendingRecord = {
        mode: this.mode,
        humanSide: this.humanSide,
        aiSide: this.aiSide,
        manualScores: { A: isFinite(msa) ? msa : null, B: isFinite(msb) ? msb : null },
        bans: { A: this.draft.bans.A.slice(), B: this.draft.bans.B.slice() },
        picks: { A: this.draft.picks.A.slice(), B: this.draft.picks.B.slice() },
        history: this.draft.history.map(function (h) { return Object.assign({}, h); }),
        aiTop5Log: this.top5Log.map(function (x) {
          return { actionIndex: x.actionIndex, stepNo: x.stepNo, side: x.side, action: x.action, chosen: x.chosen, top5: x.top5.map(function (y) { return Object.assign({}, y); }) };
        }),
        scores: { A: r1(this.result.A.totalScore), B: r1(this.result.B.totalScore) },
        winProbA: r4(this.result.winProbA),
        winnerSide: this.result.winnerSide,
        assignmentA: slimAssignment(this.result.A),
        assignmentB: slimAssignment(this.result.B),
        trusted: false,
        note: ''
      };
      this._renderLog();
      $('draft-panel').hidden = true;
      $('result-panel').hidden = false;
      this.initBuilders();
      this.renderResult();
    },

    estimateCurrentProbA: function () {
      if (this.result) return this.result.winProbA;
      if (!this.draft || this.draft.finished) return 0.5;
      const sim = this.draft.clone();
      this.bot.greedyComplete(sim);
      return this.model.quickWinProb(sim.picks.A, sim.picks.B);
    },

    renderDraft: function () {
      if (!this.draft) return;
      const act = this.draft.getNextAction();
      if (!act) return;
      const isHumanTurn = this.mode === 'pvp' ? true : (this.mode === 'human' && act.side === this.humanSide);
      const isBan = act.action === 'ban';
      const phaseCls = isBan ? 'phase-ban' : 'phase-pick';
      const sideCls = 'turn-' + act.side;
      ['status-card', 'draft-panel', 'pool-card'].forEach(function (id) {
        const el = $(id); if (!el) return;
        el.classList.remove('phase-ban', 'phase-pick', 'turn-A', 'turn-B');
        el.classList.add(phaseCls, sideCls);
      });
      const boardA = $('board-A'), boardB = $('board-B');
      if (boardA) {
        boardA.classList.remove('active-turn', 'phase-ban', 'phase-pick', 'turn-A', 'turn-B');
        boardA.classList.add(phaseCls, sideCls);
        if (act.side === 'A') boardA.classList.add('active-turn');
      }
      if (boardB) {
        boardB.classList.remove('active-turn', 'phase-ban', 'phase-pick', 'turn-A', 'turn-B');
        boardB.classList.add(phaseCls, sideCls);
        if (act.side === 'B') boardB.classList.add('active-turn');
      }
      const bansRowA = $('bans-A'), bansRowB = $('bans-B'), picksRowA = $('picks-A'), picksRowB = $('picks-B');
      [[bansRowA, 'A'], [bansRowB, 'B']].forEach(function (pair) {
        if (pair[0]) pair[0].classList.toggle('ban-row-active', isBan && act.side === pair[1]);
      });
      [[picksRowA, 'A'], [picksRowB, 'B']].forEach(function (pair) {
        if (pair[0]) pair[0].classList.toggle('pick-row-active', !isBan && act.side === pair[1]);
      });
      const banner = $('phase-banner');
      if (banner) {
        banner.classList.remove('ban', 'pick', 'side-A', 'side-B');
        banner.classList.add(isBan ? 'ban' : 'pick', 'side-' + act.side);
        banner.textContent = act.side + ' 方 · ' + (isBan ? '禁用阶段 BAN' : '选择阶段 PICK') +
          '（第' + act.round + '轮' + (act.remainingInStep > 1 ? ' · 还需选 ' + act.remainingInStep + ' 名' : '') + '）';
      }
      const phaseChip = $('pool-phase-chip');
      if (phaseChip) {
        phaseChip.textContent = act.side + ' 方 ' + (isBan ? 'BAN' : 'PICK');
        phaseChip.className = 'phase-chip ' + (isBan ? 'ban' : 'pick') + ' side-' + act.side;
      }
      $('status-step').textContent = '第 ' + act.stepNo + '/26 步 · 第' + act.round + '轮';
      $('status-action').textContent = act.side + ' · ' + act.action.toUpperCase() + ' ' + act.count +
        (act.count > 1 ? '（还需选择 ' + act.remainingInStep + ' 名）' : '');
      $('status-action').className = 'status-action ' + (isBan ? 'ban' : 'pick') + ' side-' + act.side;
      $('status-turn').textContent = this.mode === 'aivai' ? 'AI 对局（自动演示）' :
        (this.mode === 'pvp' ? ('双人 BP：轮到 ' + act.side + ' 方') :
          (isHumanTurn ? ('你的回合（' + this.humanSide + '）') : ('AI 回合（' + this.aiSide + '）')));
      $('status-turn').classList.toggle('human', isHumanTurn);
      const roleTxt = function (self, side) {
        if (self.mode === 'aivai') return 'AI';
        if (self.mode === 'pvp') return '玩家' + side;
        return self.humanSide === side ? '你' : 'AI';
      };
      $('side-a-role').textContent = roleTxt(this, 'A');
      $('side-b-role').textContent = roleTxt(this, 'B');

      const pA = this.estimateCurrentProbA();
      $('wp-fill-a').style.width = (pA * 100).toFixed(1) + '%';
      $('wp-label-a').textContent = 'A 胜率 ' + (pA * 100).toFixed(1) + '%';
      $('wp-label-b').textContent = 'B 胜率 ' + ((1 - pA) * 100).toFixed(1) + '%';

      this._renderBoard('A');
      this._renderBoard('B');
      this._renderPool(isHumanTurn);
      this._renderTop5(act);
      this._renderLog();
      this._updateDraftSideButtons();
    },

    _renderTop5: function (act) {
      let ranking = [];
      try { ranking = this.bot.rankMoves(this.draft, act.side, 5); } catch (e) { ranking = []; }
      this.currentTop5 = ranking;
      const hint = $('top5-hint');
      if (hint) hint.textContent = '当前行动方 ' + act.side + ' · ' + act.action.toUpperCase() + ' ' + act.count + ' · 按模型估算胜率排序';
      const el = $('ai-top5');
      if (!el) return;
      if (!ranking.length) { el.innerHTML = '<li class="muted">—</li>'; return; }
      el.innerHTML = ranking.map(function (x, i) {
        const wp = (x.winProb * 100).toFixed(1);
        return '<li class="top5-item' + (i === 0 ? ' top5-first' : '') + '">' +
          '<span class="top5-rank">' + (i + 1) + '</span>' +
          memberChip(x.name) +
          '<span class="top5-prob">' + wp + '%</span>' +
          '<span class="top5-bar"><span style="width:' + wp + '%"></span></span>' +
          '</li>';
      }).join('');
    },

    _renderBoard: function (side) {
      const bansEl = $('bans-' + side);
      const picksEl = $('picks-' + side);
      const bans = this.draft.bans[side];
      const picks = this.draft.picks[side];
      const act = this.draft.getNextAction();
      const activeBan = !!(act && act.side === side && act.action === 'ban');
      const activePick = !!(act && act.side === side && act.action === 'pick');
      let html = '';
      for (let i = 0; i < 4; i++) {
        const n = bans[i];
        html += n ? ('<span class="slot ban-slot filled ban-filled" title="禁用：' + esc(n) + '">' + avatarImg(n, 'slot-avatar ban-avatar') + '<span class="slot-name">' + esc(n) + '</span><span class="ban-x">✕</span></span>')
                  : '<span class="slot ban-slot' + (activeBan ? ' active-empty' : '') + '" title="禁用位 ' + (i + 1) + '">' + (activeBan ? '<span class="slot-empty-label">禁</span>' : '—') + '</span>';
      }
      bansEl.innerHTML = html;
      html = '';
      for (let i = 0; i < 9; i++) {
        const n = picks[i];
        html += n ? ('<span class="slot pick-slot filled" title="选择：' + esc(n) + '">' + avatarImg(n, 'slot-avatar pick-avatar') + '<span class="slot-name">' + esc(n) + '</span></span>')
                  : '<span class="slot pick-slot' + (activePick && i === picks.length ? ' active-empty' : '') + '" title="选择位 ' + (i + 1) + '">' + (activePick && i === picks.length ? '<span class="slot-empty-label">选</span>' : '—') + '</span>';
      }
      picksEl.innerHTML = html;
    },

    _isHumanTurn: function () {
      if (!this.draft || this.draft.finished) return false;
      const act = this.draft.getNextAction();
      if (!act) return false;
      if (this.mode === 'pvp') return true;
      return this.mode === 'human' && act.side === this.humanSide;
    },

    _renderPool: function (isHumanTurn) {
      const used = this.draft.used;
      const self = this;
      const roleOrder = ['主C', '副C', '奶妈', '其他'];
      const groups = {};
      const filtered = Data.RAW.roster.filter(function (c) {
        const w = App.model.getWeight(c.name);
        const cat = roleCategory(w);
        if (self.poolFilterRole !== 'all' && cat !== self.poolFilterRole) return false;
        if (self.poolSearch && !matchNameQuery(c.name, self.poolSearch)) return false;
        return true;
      });
      filtered.forEach(function (c) {
        const w = App.model.getWeight(c.name);
        const cat = roleCategory(w);
        if (!groups[cat]) groups[cat] = [];
        groups[cat].push(c);
      });
      let totalShown = 0;
      let html = '';
      roleOrder.forEach(function (cat) {
        const list = groups[cat] || [];
        if (!list.length) return;
        totalShown += list.length;
        html += '<div class="pool-group"><div class="pool-group-title">' + cat + ' <span>' + list.length + '</span></div><div class="pool">';
        list.sort(function (a, b) {
          if (a.rarity !== b.rarity) return (b.rarity || 0) - (a.rarity || 0);
          return a.name.localeCompare(b.name, 'zh');
        }).forEach(function (c) {
          const w = App.model.getWeight(c.name);
          const isUsed = used.has(c.name);
          let badges = '';
          if (w.is_main) badges += '<span class="role-badge role-main">主</span>';
          if (w.is_fast || w.is_amp) badges += '<span class="role-badge role-sup">辅</span>';
          if (w.is_healer) badges += '<span class="role-badge role-heal">奶</span>';
          if (w.shield) badges += '<span class="role-badge role-shield">盾</span>';
          if (w.unison) badges += '<span class="role-badge role-unison">奏</span>';
          if (w.negative || w.electro) badges += '<span class="role-badge role-neg">异</span>';
          html += '<button type="button" class="char-btn" data-name="' + esc(c.name) + '" data-cat="' + esc(cat) + '"' +
            (isUsed || !isHumanTurn ? ' disabled' : '') + ' title="' + esc(c.name + ' · ' + c.element + ' · ' + cat) + '">' +
            avatarImg(c.name, 'char-avatar') +
            '<span class="char-name">' + esc(c.name) + '</span></button>';
        });
        html += '</div></div>';
      });
      if (!html) html = '<div class="empty-tip">没有符合筛选条件的角色</div>';
      $('pool').innerHTML = html;
      if ($('pool-filter-count')) $('pool-filter-count').textContent = '显示 ' + totalShown + ' / ' + Data.RAW.roster.length + ' 名角色';
      const curAct = this.draft.getNextAction();
      const curIsBan = curAct && curAct.action === 'ban';
      const actWord = curIsBan ? '禁用（BAN）' : '选择（PICK）';
      if (this.mode === 'aivai') $('pool-hint').textContent = 'AI vs AI 自动模拟中（角色池仅供查看）';
      else if (this.mode === 'pvp') $('pool-hint').textContent = '双人 BP：轮到 ' + curAct.side + ' 方 ' + actWord + ' — 点击角色' + (curIsBan ? '将其禁用' : '将其选入');
      else $('pool-hint').textContent = isHumanTurn ? ('轮到你：' + actWord + ' — 点击角色' + (curIsBan ? '将其禁用' : '将其选入')) : ('等待 AI ' + (curIsBan ? '禁用' : '选择') + '…');
    },

    _renderLog: function () {
      const byIdx = {};
      for (let i = 0; i < this.top5Log.length; i++) byIdx[this.top5Log[i].actionIndex] = this.top5Log[i];
      const items = this.draft.history.map(function (h) {
        const clsSide = h.side === 'A' ? 'log-side-a' : 'log-side-b';
        const clsAct = h.action === 'ban' ? 'log-ban' : 'log-pick';
        const log = byIdx[h.actionIndex];
        let topTxt = '';
        if (log && log.top5 && log.top5.length) {
          topTxt = '<div class="log-top5">AI前五：' + log.top5.map(function (x, i) {
            return (i + 1) + '.' + esc(x.name) + ' ' + (x.winProb * 100).toFixed(1) + '%';
          }).join(' ｜ ') + '</div>';
        }
        return '<li><span class="' + clsSide + '">' + h.side + '</span> ' +
          '<span class="' + clsAct + '">' + h.action.toUpperCase() + '</span> ' + esc(h.name) + topTxt + '</li>';
      });
      $('draft-log').innerHTML = items.join('');
      const logCard = $('draft-log').parentElement;
      if (logCard) logCard.scrollTop = logCard.scrollHeight;
    },

    // ================= 手动组队（拖动/点击） =================
    initBuilders: function () {
      this.builders = {
        A: { pool: this.draft.picks.A.slice(), teams: [[], [], []], bench: [], selected: null, scoreInputs: ['', '', ''] },
        B: { pool: this.draft.picks.B.slice(), teams: [[], [], []], bench: [], selected: null, scoreInputs: ['', '', ''] }
      };
      this.manualResults = { A: null, B: null };
      this.currentWinProbA = null;
      if (this.mode === 'aivai') {
        this.autoFillBuilder('A', true);
        this.autoFillBuilder('B', true);
      }
      this.syncManualResults();
    },

    syncManualResults: function () {
      if (!this.builders) { this.manualResults = { A: null, B: null }; return; }
      const self = this;
      ['A', 'B'].forEach(function (side) {
        const st = self.builders[side];
        if (!st) { self.manualResults[side] = null; return; }
        const ready = st.pool.length === 0 && st.bench.length <= 1 && st.teams.every(function (t) { return t.length === 3; });
        const base = ready ? self.model.evaluateManual(st.teams, st.bench[0] || null) : null;
        if (!base) { st.autoScores = null; st.autoTotal = null; self.manualResults[side] = null; return; }
        const inputs = st.scoreInputs || ['', '', ''];
        st.autoScores = base.teamScores.map(function (ts) { return ts.score; });
        st.autoTotal = base.totalScore;
        // 每队右侧手动填写的分数会覆盖该队自动分并重新汇总总分
        let total = 0;
        base.teamScores.forEach(function (ts, i) {
          const raw = parseFloat(inputs[i]);
          const manual = isFinite(raw) && raw >= 0;
          ts.manual = manual;
          if (manual) ts.score = raw;
          total += ts.score;
        });
        base.totalScore = total;
        self.manualResults[side] = base;
      });
      const a = this.manualResults.A, b = this.manualResults.B;
      if (a && b) {
        this.currentWinProbA = this.model.winProb(a.totalScore, b.totalScore);
        if (this.pendingRecord) {
          this.pendingRecord.scores = { A: r1(a.totalScore), B: r1(b.totalScore) };
          this.pendingRecord.winProbA = r4(this.currentWinProbA);
          this.pendingRecord.winnerSide = this.currentWinProbA >= 0.5 ? 'A' : 'B';
          this.pendingRecord.assignmentA = slimAssignment(a);
          this.pendingRecord.assignmentB = slimAssignment(b);
          const numArr = function (arr) {
            return (arr || ['', '', '']).slice(0, 3).map(function (x) {
              const v = parseFloat(x); return (isFinite(v) && v >= 0) ? v : null;
            });
          };
          this.pendingRecord.teamManualScores = {
            A: numArr(self.builders.A.scoreInputs),
            B: numArr(self.builders.B.scoreInputs)
          };
        }
      } else {
        this.currentWinProbA = null;
      }
    },

    _chipHtml: function (side, name) {
      const st = this.builders[side];
      return '<span class="build-char' + (st.selected === name ? ' selected' : '') + '" draggable="true" data-side="' + side + '" data-name="' + esc(name) + '">' +
        avatarImg(name, '') + '<span>' + esc(name) + '</span></span>';
    },

    autoFillBuilder: function (side, silent) {
      if (!this.builders || !this.draft) return;
      const auto = this.model.evaluateAssignment(this.draft.picks[side]);
      const st = this.builders[side];
      st.pool = [];
      st.teams = auto.orderedTeams.map(function (t) { return t.slice(); });
      st.bench = auto.bench ? [auto.bench] : [];
      st.selected = null;
      st.scoreInputs = ['', '', ''];
      this.afterBuilderChange(side, silent);
    },

    moveChar: function (side, name, destBucket, destTIdx, destSIdx) {
      if (!this.builders || !this.builders[side]) return;
      const st = this.builders[side];
      const isDouble = this.model.isDoubleHealer(name);
      const removeOcc = function () {
        const pi = st.pool.indexOf(name);
        if (pi !== -1) { st.pool.splice(pi, 1); return { bucket: 'pool' }; }
        for (let t = 0; t < 3; t++) {
          const si = st.teams[t].indexOf(name);
          if (si !== -1) { st.teams[t].splice(si, 1); return { bucket: 'team', t: t, s: si }; }
        }
        const bi = st.bench.indexOf(name);
        if (bi !== -1) { st.bench.splice(bi, 1); return { bucket: 'bench' }; }
        return null;
      };
      const putBack = function (occ, src) {
        if (!occ) return;
        if (src && src.bucket === 'pool') { st.pool.push(occ); return; }
        if (src && src.bucket === 'team') {
          const a = st.teams[src.t];
          if (a.length < 3) a.splice(Math.min(src.s, a.length), 0, occ); else st.pool.push(occ);
          return;
        }
        if (src && src.bucket === 'bench') { if (st.bench.length === 0) st.bench.push(occ); else st.pool.push(occ); return; }
        st.pool.push(occ);
      };
      const countPlaced = function () {
        let n = 0;
        st.teams.forEach(function (a) { a.forEach(function (x) { if (x === name) n++; }); });
        st.bench.forEach(function (x) { if (x === name) n++; });
        return n;
      };
      if (destBucket === 'pool') {
        if (st.pool.indexOf(name) === -1) {
          const src = removeOcc();
          if (!src) return;
          st.pool.push(name);
        }
      } else if (destBucket === 'team') {
        const arr = st.teams[destTIdx];
        if (!arr) return;
        if (destSIdx === undefined || destSIdx === null) destSIdx = arr.length;
        const inDest = arr.indexOf(name);
        if (destSIdx < arr.length) {
          if (arr[destSIdx] === name) {
            // no-op
          } else if (inDest !== -1) {
            const occ = arr[destSIdx];
            arr[destSIdx] = name;
            arr[inDest] = occ;
          } else {
            const occ = arr[destSIdx];
            const src = removeOcc();
            if (!src) return;
            st.teams[destTIdx][destSIdx] = name;
            putBack(occ, src);
          }
        } else if (arr.length < 3) {
          const placed = countPlaced();
          const inPool = st.pool.indexOf(name) !== -1;
          if (isDouble && !inPool && inDest === -1 && placed === 1) {
            // 固定通奶复制到第二支队伍（原队伍保留）
            arr.push(name);
          } else if (inDest === -1) {
            const src = removeOcc();
            if (!src) return;
            st.teams[destTIdx].push(name);
          }
          // 已在同一队则不重复放
        }
      } else if (destBucket === 'bench') {
        if (st.bench.length === 0) {
          if (st.pool.indexOf(name) !== -1 || st.teams.some(function (a) { return a.indexOf(name) !== -1; })) {
            const src = removeOcc();
            if (!src) return;
            st.bench.push(name);
          }
        } else {
          const occ = st.bench[0];
          if (occ !== name) {
            const src = removeOcc();
            if (!src) return;
            st.bench[0] = name;
            putBack(occ, src);
          }
        }
      }
      st.selected = null;
      this.afterBuilderChange(side, false);
    },

    afterBuilderChange: function (side, silent) {
      this.syncManualResults();
      if (silent) return;
      this.renderBuilder(side);
      this.renderResultSummary();
    },

    renderBuilder: function (side) {
      const el = $('builder-' + side);
      if (!el || !this.builders || !this.draft) return;
      const st = this.builders[side];
      const mr = this.manualResults[side];
      const modeRole = this.mode === 'aivai' ? 'AI' : (this.mode === 'pvp' ? ('玩家' + side) : (this.humanSide === side ? '你' : 'AI'));
      const inputs = st.scoreInputs || ['', '', ''];
      let html = '<div class="builder-head">' +
        '<div><strong>' + side + ' · ' + modeRole + '</strong> <span class="muted">9 名已选角色：拖头像到下方队伍/替补（固定通奶白芷/维里奈/守岸人/卜灵/莫宁/穗穗可再拖到第二队复制上阵），或点击头像再点击目标位置</span></div>' +
        '<div><span class="builder-score">' + (mr ? (r1(mr.totalScore) + ' 分') : '未完成组队') + '</span> ' +
        '<button type="button" class="btn btn-autofill" data-side="' + side + '" style="padding:.2rem .5rem;font-size:.78rem;margin-left:.4rem">AI推荐一键填入</button></div></div>';
      // pool（待分配角色）
      html += '<div class="build-pool" data-side="' + side + '" data-bucket="pool">';
      if (st.pool.length === 0) html += '<span class="muted">已全部放入队伍/替补（可把队伍里的头像拖回这里）</span>';
      else st.pool.forEach(function (n) { html += this._chipHtml(side, n); }, this);
      html += '</div>';
      // 竖排的 T1/T2/T3/替补 行：每行 3 个大头像槽 + 右侧大号分数输入框
      html += '<div class="builder-teams">';
      for (let i = 0; i < 3; i++) {
        const team = st.teams[i];
        const info = mr ? mr.teamInfo[i] : (team.length === 3 ? this.model.teamPower(team) : null);
        const autoSc = st.autoScores ? st.autoScores[i] : null;
        const manualVal = inputs[i] == null ? '' : inputs[i];
        // 未手动填分时直接显示推理/自动分数（全队完成前先显示单队基准预估）
        const previewSc = (!mr && team.length === 3 && info && info.valid !== false)
          ? Math.round(info.dps * 10000 * this.model.k * 0.000834 * 120) : null;
        const shownAutoSc = autoSc != null ? Math.round(autoSc) : previewSc;
        const inputVal = manualVal !== '' ? manualVal : (shownAutoSc != null ? String(shownAutoSc) : '');
        let desc = '';
        if (team.length < 3) desc = '还需 ' + (3 - team.length) + ' 人';
        else if (info) {
          desc = info.valid === false ? '不合法组合（AI不可用）' : (info.weak ? '低于3500档 · ' : '') + 'DPS ' + r1(info.dps) + '万';
        }
        const manualOn = (function () { const v = parseFloat(manualVal); return isFinite(v) && v >= 0; })();
        html += '<div class="team-box tier-row tier-' + (i + 1) + '" data-tidx="' + i + '">' +
          '<div class="team-tier"><strong>T' + (i + 1) + '</strong><span class="team-tier-sub">' + (team.length === 3 ? '3/3' : team.length + '/3') + '</span></div>' +
          '<div class="team-core"><div class="team-slots">';
        for (let j = 0; j < 3; j++) {
          const n = team[j];
          html += '<div class="team-slot' + (n ? ' filled' : '') + '" data-side="' + side + '" data-bucket="team" data-tidx="' + i + '" data-sidx="' + j + '">' + (n ? this._chipHtml(side, n) : '<span class="slot-empty">空位</span>') + '</div>';
        }
        html += '</div><div class="team-meta"><span class="team-sub">' + esc(desc) + '</span>' +
          '<button type="button" class="btn btn-report-team" data-side="' + side + '" data-idx="' + i + '"' + (team.length < 3 ? ' disabled' : '') + ' style="padding:.15rem .4rem;font-size:.72rem">举报/矫正</button></div></div>' +
          '<div class="team-score-side"><label class="team-score-label" for="team-score-' + side + '-' + i + '">本队分数</label>' +
          '<input type="number" id="team-score-' + side + '-' + i + '" class="team-score-input' + (manualVal === '' && shownAutoSc != null ? ' auto-value' : '') + '" data-side="' + side + '" data-tidx="' + i + '" min="0" step="1" inputmode="numeric" placeholder="填分" value="' + esc(inputVal) + '" title="默认显示推理分数；手动修改会覆盖，清空后失焦恢复自动分" />' +
          '<div class="team-score-auto">' + (autoSc != null ? ('模型自动 ' + r1(autoSc) + ' 分' + (manualOn ? ' · 已手动覆盖' : '（推理显示，可直接改）')) : (previewSc != null ? ('单队基准约 ' + previewSc + ' 分（完成全队后按接力自动计算）') : '组满 3 人后自动计分')) + '</div></div></div>';
      }
      html += '<div class="team-box tier-row builder-bench">' +
        '<div class="team-tier team-tier-bench"><strong>替补</strong><span class="team-tier-sub">' + (st.bench.length ? '1/1' : '0/1') + '</span></div>' +
        '<div class="team-core"><div class="team-slots team-slots-bench">' +
        '<div class="team-slot' + (st.bench[0] ? ' filled' : '') + '" data-side="' + side + '" data-bucket="bench">' + (st.bench[0] ? this._chipHtml(side, st.bench[0]) : '<span class="slot-empty">可选</span>') + '</div>' +
        '</div></div><div class="team-score-side team-score-bench"><div class="bench-note">替补/未上场<br />可选，不计分</div></div></div>';
      html += '</div>';
      el.innerHTML = html;
    },

    renderBuilders: function () {
      this.renderBuilder('A');
      this.renderBuilder('B');
    },

    renderResultSummary: function () {
      if (!this.builders) return;
      const a = this.manualResults.A, b = this.manualResults.B;
      const complete = !!(a && b);
      const wp = complete ? this.currentWinProbA : null;
      $('result-sub').textContent = (this.mode === 'pvp' ? '双人 BP 对局' : (this.mode === 'aivai' ? 'AI vs AI 对局' : ('你执掌 ' + this.humanSide))) +
        (complete ? (' · 模型估算胜率 A ' + (wp * 100).toFixed(1) + '%') : ' · 请先完成双方组队');
      const sideCard = function (side) {
        const mr = this.manualResults[side];
        const role = (this.mode === 'aivai' ? 'AI' : (this.mode === 'pvp' ? ('玩家' + side) : (this.humanSide === side ? '你' : 'AI')));
        if (!mr) {
          const st = this.builders[side];
          const cnt = st.teams.map(function (t) { return t.length + '/3'; }).join(' · ');
          return '<div class="result-side"><div><strong>' + side + ' · ' + role + '</strong></div>' +
            '<div class="result-score">未完成组队</div><div class="muted">已分队：T1 ' + cnt.split(' · ')[0] + ' · T2 ' + cnt.split(' · ')[1] + ' · T3 ' + cnt.split(' · ')[2] + ' · 替补 ' + st.bench.length + '/1</div></div>';
        }
        const isWin = complete && wp >= 0.5 ? side === 'A' : (complete ? side === 'B' : false);
        return '<div class="result-side ' + (isWin ? 'winner' : '') + '">' +
          '<div><strong>' + side + ' · ' + role + '</strong>' + (isWin ? ' <span class="tag tag-a">胜</span>' : '') + '</div>' +
          '<div class="result-score">' + r1(mr.totalScore) + ' 分</div>' +
          '<div class="muted">清完轮次：' + mr.wavesCleared + ' 波 · 末波剩余 ' + mr.finalWavePct.toFixed(1) + '% · 替补：' + esc(mr.bench) + '</div></div>';
      }.bind(this);
      $('result-summary').innerHTML = sideCard('A') + sideCard('B');
    },

    renderResult: function () {
      if (!this.result || !this.pendingRecord) return;
      this.syncManualResults();
      const rec = this.pendingRecord;
      const bansA = (this.draft && this.draft.bans.A) || [];
      const bansB = (this.draft && this.draft.bans.B) || [];
      const banChip = function (n) {
        return '<span class="result-ban-chip">' + avatarImg(n, 'result-ban-avatar') + '<span class="result-ban-name">' + esc(n) + '</span><span class="ban-x">✕</span></span>';
      };
      const renderBanSide = function (label, list, side) {
        let inner = '';
        if (list.length) list.forEach(function (n) { inner += banChip(n); });
        else inner = '<span class="muted">—</span>';
        return '<div class="result-ban-side side-' + side + '"><strong>' + label + ' 禁用（' + list.length + '/4）：</strong><div class="result-ban-chips">' + inner + '</div></div>';
      };
      $('result-bans').innerHTML = '<div class="assign-block result-bans-inner" style="margin-bottom:.7rem">' +
        renderBanSide('A', bansA, 'A') + renderBanSide('B', bansB, 'B') + '</div>';
      this.renderResultSummary();
      this.renderBuilders();
      $('record-note').value = rec.note || '';
      const top5El = $('result-top5-list');
      if (top5El) {
        const logs = rec.aiTop5Log || [];
        top5El.innerHTML = logs.map(function (x) {
          return '<div class="rt5-line"><strong>第' + x.stepNo + '步 ' + x.side + ' ' + x.action.toUpperCase() +
            '（实际：' + esc(x.chosen) + '）</strong>：' +
            x.top5.map(function (y, i) { return (i + 1) + '.' + esc(y.name) + ' ' + (y.winProb * 100).toFixed(1) + '%'; }).join(' ｜ ') + '</div>';
        }).join('');
      }
    },

    saveCurrentRecord: function () {
      if (!this.pendingRecord) return null;
      if (this.savedRecordId) return this.savedRecordId;
      this.syncManualResults();
      if (!this.manualResults.A || !this.manualResults.B) {
        $('save-status').textContent = '请先完成双方组队：每方 3 支队伍各 3 人（固定通奶可复用进两队，此时另 1 人替补；普通分队无替补；可拖动头像或点「AI推荐一键填入」）。';
        return null;
      }
      const noteEl = $('record-note');
      this.pendingRecord.note = noteEl ? noteEl.value.trim() : '';
      const msa = $('manual-score-a') ? parseFloat($('manual-score-a').value) : NaN;
      const msb = $('manual-score-b') ? parseFloat($('manual-score-b').value) : NaN;
      this.pendingRecord.manualScores = { A: isFinite(msa) ? msa : null, B: isFinite(msb) ? msb : null };
      const saved = this.storage.addRecord(this.pendingRecord);
      this.savedRecordId = saved.id;
      const btn = $('btn-save-record');
      btn.disabled = true;
      btn.textContent = '已保存';
      $('save-status').textContent = '已保存到 BP 记录（ID: ' + saved.id + '）';
      this.renderRecords();
      this.renderWeights();
      this.pushRecordsCloud();
      return saved.id;
    },

    _setRecordsSyncStatus: function (text) {
      if (typeof document === 'undefined' || !document.getElementById) return;
      const el = $('records-sync-status');
      if (el) el.textContent = text;
    },

    autoPullRecordsCloud: function () {
      return this.pullRecordsCloud(false);
    },

    pullRecordsCloud: function (manual) {
      const self = this;
      if (!this.cloud) return Promise.resolve(0);
      if (manual) this._setRecordsSyncStatus('记录同步：正在拉取云端 BP 记录…');
      const hadLocal = this.storage.loadRecords().length > 0 || Object.keys(this.storage.loadDeletedRecords()).length > 0;
      return this.cloud.pullRecords().then(function (remote) {
        if (!self._alive()) return 0;
        const res = self.storage.mergeRecords(remote.records, remote.deleted);
        self.renderRecords();
        self.renderWeights();
        self._setRecordsSyncStatus('记录同步：已拉取云端 ' + remote.records.length + ' 条（新增 ' + res.added + ' / 更新 ' + res.updated + '）' + (new Date().toLocaleTimeString('zh-CN')));
        if (hadLocal) self.pushRecordsCloud();
        return remote.records.length;
      }).catch(function (e) {
        if (self._alive()) self._setRecordsSyncStatus('记录同步：拉取失败（' + (e && e.message ? e.message : '网络错误') + '），当前使用本地记录');
        return 0;
      });
    },

    pushRecordsCloud: function () {
      const self = this;
      if (!this.cloud) return Promise.resolve(0);
      const records = this.storage.loadRecords();
      const deleted = this.storage.loadDeletedRecords();
      return this.cloud.pushRecords(records, deleted).then(function (remote) {
        if (!self._alive()) return 0;
        const res = self.storage.mergeRecords(remote.records, remote.deleted);
        self.renderRecords();
        self.renderWeights();
        self._setRecordsSyncStatus('记录同步：已同步 ' + records.length + ' 条本地记录到服务器（服务器返回 ' + remote.records.length + ' 条）' + (new Date().toLocaleTimeString('zh-CN')));
        return records.length;
      }).catch(function (e) {
        if (self._alive()) self._setRecordsSyncStatus('记录同步：上传失败（' + (e && e.message ? e.message : '网络错误') + '），记录已保存在本地，下次再同步');
        return 0;
      });
    },

    _recordTeamScoresForUpload: function (rec) {
      const k = 10000 * this.model.k * 0.000834 * 120;
      const entries = [], missing = [], skipped = [];
      ['A', 'B'].forEach(function (side) {
        const asg = rec['assignment' + side];
        const teams = (asg && Array.isArray(asg.orderedTeams)) ? asg.orderedTeams : [];
        const manual = (rec.teamManualScores && Array.isArray(rec.teamManualScores[side])) ? rec.teamManualScores[side] : [];
        for (let i = 0; i < 3; i++) {
          const team = teams[i];
          if (!Array.isArray(team) || team.length !== 3) continue;
          const raw = manual[i];
          const score = (typeof raw === 'number' && isFinite(raw) && raw > 0) ? raw : null;
          if (score == null) { missing.push(side + ' T' + (i + 1) + ' ' + team.join('/')); continue; }
          const info = App.model.teamPower(team);
          if (!info || info.valid === false) { skipped.push(team.join('/') + '（不合法/已拉黑队伍）'); continue; }
          const dps = Math.round((score / k) * 1000) / 1000;
          if (!(dps > 0)) { skipped.push(team.join('/') + '（分数无效）'); continue; }
          entries.push({
            side: side, idx: i, members: team.slice(), key: team.slice().sort().join('|'),
            score: Math.round(score), dps: dps
          });
        }
      });
      return { entries: entries, missing: missing, skipped: skipped };
    },

    uploadRecordScores: function (recordId) {
      const status = $('record-upload-status');
      const records = this.storage.loadRecords();
      let rec = null;
      for (let i = 0; i < records.length; i++) if (records[i].id === recordId) { rec = records[i]; break; }
      if (!rec) { if (status) status.textContent = '找不到该 BP 记录。'; return null; }
      const pack = this._recordTeamScoresForUpload(rec);
      if (!pack.entries.length) {
        const msg = '该记录没有可上传的逐队实战分数' +
          (pack.missing.length ? ('（缺少：' + pack.missing.slice(0, 4).join('；') + (pack.missing.length > 4 ? ' …' : '') + '）') : '') +
          (pack.skipped.length ? ('；跳过：' + pack.skipped.join('；')) : '') +
          '。请在结算页右侧「本队分数」填写各队实际得分后保存记录再上传。';
        if (status) status.textContent = msg;
        return { uploaded: 0, overwritten: 0, skipped: pack.skipped, missing: pack.missing };
      }
      const overrides = this.storage.loadTeamScoreOverrides();
      const now = new Date().toISOString();
      const skipped = pack.skipped.slice();
      let uploaded = 0, overwritten = 0;
      const source = 'BP实测记录' + (rec.note ? (' · ' + rec.note) : '');
      for (let i = 0; i < pack.entries.length; i++) {
        const e = pack.entries[i];
        const existing = overrides[e.key];
        if (this._hasDiffScore(existing, e.dps)) {
          const ans = this.confirmOverwriteScore(e.members, existing, e.dps, e.score);
          if (!ans.ok) { skipped.push(e.members.join('/') + '（保留已录入 ' + ans.oldScore + ' 分）'); continue; }
          overwritten++;
        }
        overrides[e.key] = { dps: e.dps, score: e.score, source: source, updatedAt: now };
        uploaded++;
      }
      if (uploaded > 0) {
        this.storage.saveTeamScoreOverrides(overrides);
        this.model.setTeamOverrides(overrides);
        this.storage.updateRecord(recordId, { scoreUploadedAt: now, uploadedTeamCount: uploaded, trusted: true });
        this.renderScores();
        this.pushCloud();
        this.pushRecordsCloud();
        this.renderRecords();
        this.renderWeights();
      }
      if (status) {
        const parts = [];
        if (uploaded > 0) parts.push('已上传 ' + uploaded + ' 支队伍到服务器分数表' + (overwritten ? '（覆盖 ' + overwritten + ' 支）' : '') + '，该记录已标记为靠谱实测记录（权重学习率 ×3）');
        else parts.push('未上传任何队伍');
        if (pack.missing.length) parts.push('另有 ' + pack.missing.length + ' 支未填写逐队实战分数，未上传');
        if (skipped.length) parts.push('跳过 ' + skipped.length + ' 条：' + skipped.slice(0, 3).join('；') + (skipped.length > 3 ? ' …' : ''));
        status.textContent = parts.join('；') + '。';
      }
      return { uploaded: uploaded, overwritten: overwritten, skipped: skipped, missing: pack.missing };
    },

    renderRecords: function () {
      const records = this.storage.loadRecords();
      const list = $('records-list');
      if (!records.length) {
        list.innerHTML = '<div class="empty-tip">还没有保存的 BP 记录，先完成一局 BP 并点击「保存 BP 记录」。</div>';
        return;
      }
      const html = records.map(function (rec) {
        const date = new Date(rec.createdAt);
        const dateStr = isNaN(date.getTime()) ? rec.createdAt : date.toLocaleString('zh-CN');
        const picksA = (rec.picks && rec.picks.A || []).join('、');
        const picksB = (rec.picks && rec.picks.B || []).join('、');
        const bansA = (rec.bans && rec.bans.A || []).join('、');
        const bansB = (rec.bans && rec.bans.B || []).join('、');
        const ownerTxt = rec.mode === 'pvp' ? '双人 BP' : (rec.humanSide ? ('你执掌 ' + rec.humanSide) : 'AI vs AI');
        const winTxt = rec.mode === 'pvp' ? ('胜者 ' + rec.winnerSide) : (rec.humanSide ? (rec.winnerSide === rec.humanSide ? '你胜' : 'AI胜') : ('胜者 ' + rec.winnerSide));
        const ms = rec.manualScores && (rec.manualScores.A != null || rec.manualScores.B != null)
          ? (' · 实战 ' + (rec.manualScores.A != null ? rec.manualScores.A : '-') + ' : ' + (rec.manualScores.B != null ? rec.manualScores.B : '-') + ' (B)')
          : '';
        const uploadTxt = rec.scoreUploadedAt
          ? ('<span class="tag-uploaded">实测分数已上传' + (rec.uploadedTeamCount ? (' ' + rec.uploadedTeamCount + ' 支') : '') + ' · 权重学习率×3</span>')
          : '';
        return '<div class="record-item ' + (rec.trusted ? 'trusted' : '') + '" data-record="' + esc(rec.id) + '">' +
          '<div class="record-head">' +
          '<span class="record-title">' + esc(dateStr) + ' · ' + ownerTxt + ' · ' + winTxt + '</span>' +
          '<span class="record-meta">A ' + rec.scores.A + ' : ' + rec.scores.B + ' B · A胜率 ' + (rec.winProbA * 100).toFixed(1) + '%' + esc(ms) + uploadTxt + '</span>' +
          '</div>' +
          '<div class="record-body">' +
          '<div>A 禁：' + esc(bansA) + '<br/>A 选：' + esc(picksA) + '</div>' +
          '<div>B 禁：' + esc(bansB) + '<br/>B 选：' + esc(picksB) + '</div>' +
          '</div>' +
          '<div class="record-actions">' +
          '<label><input type="checkbox" class="rec-trusted" data-id="' + esc(rec.id) + '"' + (rec.trusted ? ' checked' : '') + ' /> 靠谱</label>' +
          '<button type="button" class="btn btn-upload-record-scores" data-upload-record="' + esc(rec.id) + '" title="把该记录中各队实战分数上传到服务器队伍分数 CSV">' + (rec.scoreUploadedAt ? '重新上传分数' : '上传分数') + '</button>' +
          '<input type="text" class="record-note-input rec-note" data-id="' + esc(rec.id) + '" placeholder="备注" value="' + esc(rec.note || '') + '" />' +
          '<button type="button" class="btn danger" data-del="' + esc(rec.id) + '">删除</button>' +
          '</div></div>';
      }).join('');
      list.innerHTML = html;
    },

    exportRecords: function () {
      const text = this.storage.exportAll();
      const textarea = $('import-textarea');
      const panel = $('import-panel');
      panel.hidden = false;
      textarea.value = text;
      $('import-status').textContent = '已生成导出内容（可直接复制）；也支持复制到其他设备后用导入。';
      try {
        const blob = new Blob([text], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'wuwa_bp_records_' + Date.now() + '.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      } catch (e) { /* 无下载能力的环境下保留文本域内容 */ }
    },

    handleImportText: function () {
      const text = $('import-textarea').value;
      try {
        const r = this.storage.importAll(text);
        this.model.setOverrides(this.storage.loadOverrides());
        this.model.setTeamOverrides(this.storage.loadTeamScoreOverrides());
        this.model.setTeamBlacklist(this.storage.loadTeamBlacklist());
        this.renderRecords();
        this.renderWeights();
        this.renderScores();
        this.renderReports();
        this.pushRecordsCloud();
        this._renderWeightsStatus();
        const skipInfo = (r.skipped + r.duplicates) > 0 ? ('，跳过 ' + r.skipped + ' 条无效 / ' + r.duplicates + ' 条重复记录') : '';
        $('import-status').textContent = '导入成功：新增 ' + r.imported + ' 条记录' + skipInfo +
          (r.weightsImported ? '，权重覆盖已同步' : '') + '。';
      } catch (e) {
        $('import-status').textContent = '导入失败：' + e.message;
      }
    },

    handleImportFile: function (ev) {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      const self = this;
      const reader = new FileReader();
      reader.onload = function () {
        $('import-textarea').value = String(reader.result || '');
        self.handleImportText();
      };
      reader.onerror = function () {
        $('import-status').textContent = '导入失败：文件读取错误';
      };
      reader.readAsText(file);
    },

    // ================= 队伍分数上传 =================
    parseTeamScoresText: function (text) {
      const out = [];
      const trimmed = String(text || '').trim();
      if (!trimmed) throw new Error('内容为空');
      const isJson = trimmed[0] === '[' || trimmed[0] === '{';
      const entries = [];
      if (isJson) {
        let obj = JSON.parse(trimmed);
        if (obj && !Array.isArray(obj) && Array.isArray(obj.teams)) obj = obj.teams;
        if (!Array.isArray(obj)) throw new Error('JSON 必须是数组或 {teams:[...]}');
        obj.forEach(function (x) {
          if (!x || typeof x !== 'object') return;
          let members = x.members || x.team || x.队员 || x['队伍'];
          if (typeof members === 'string') members = members.split(/[\/、,，\s]+/).filter(Boolean);
          if (!Array.isArray(members) || members.length !== 3) return;
          let val = (typeof x.score === 'number') ? x.score : (typeof x.dps === 'number' ? x.dps : (typeof x.分数 === 'number' ? x.分数 : null));
          if (val == null) return;
          entries.push({ members: members.map(String), val: val, source: String(x.source || x.来源 || '上传'), isScore: (typeof x.score === 'number' || typeof x.分数 === 'number') });
        });
      } else {
        const lines = trimmed.split(/\r?\n/);
        lines.forEach(function (line, idx) {
          line = line.trim();
          if (!line) return;
          if (idx === 0 && /队员|成员|team|members/i.test(line)) return;
          const parts = line.split(/[\t,，]+/).map(function (s) { return s.trim(); });
          if (parts.length < 2) return;
          const members = parts[0].split(/[\/、\s]+/).filter(Boolean);
          if (members.length !== 3) return;
          // 数值识别：>=100 视为结算分，否则视为万 DPS（表头含 DPS 也强制当作万 DPS）
          const headerIsDps = /dps|万/i.test(lines[0] || '');
          const val = parseFloat(parts[1]);
          if (!isFinite(val)) return;
          const isScore = headerIsDps ? false : (val >= 100);
          entries.push({ members: members, val: val, source: parts[2] || '上传', isScore: isScore });
        });
      }
      const k = 10000 * this.model.k * 0.000834 * 120; // score = dps_wan * k
      entries.forEach(function (e) {
        const canon = e.members.map(function (n) { return n.startsWith('漂泊者') ? '漂泊者' : (n === '主角' ? '漂泊者' : n); });
        const key = canon.slice().sort().join('|');
        const dps = e.isScore ? (e.val / k) : e.val;
        out.push({ members: canon.slice().sort(), key: key, rawVal: e.val, isScore: e.isScore, dps: Math.round(dps * 1000) / 1000, score: Math.round(dps * k), source: e.source });
      });
      return out;
    },

    _scoreFromDps: function (dps) {
      return Math.round(dps * 10000 * this.model.k * 0.000834 * 120);
    },

    _hasDiffScore: function (existing, dps) {
      return !!(existing && typeof existing.dps === 'number' && isFinite(existing.dps) && Math.abs(existing.dps - dps) > 0.0005);
    },

    _existingScoreOf: function (existing) {
      if (!existing) return 0;
      return (typeof existing.score === 'number' && isFinite(existing.score)) ? existing.score : this._scoreFromDps(existing.dps);
    },

    // 同一支队伍已被录入不同分数时询问是否覆盖
    confirmOverwriteScore: function (members, existing, dps, score) {
      const oldScore = this._existingScoreOf(existing);
      const newScore = (typeof score === 'number' && isFinite(score)) ? score : this._scoreFromDps(dps);
      const oldDps = Math.round(existing.dps * 100) / 100;
      const newDps = Math.round(dps * 100) / 100;
      const msg = '该队伍有人已录入 ' + oldScore + ' 分（' + oldDps + '万 DPS），是否覆盖为 ' + newScore + ' 分（' + newDps + '万 DPS）？\n队伍：' + members.join(' / ');
      if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
        return { ok: !!window.confirm(msg), msg: msg, oldScore: oldScore };
      }
      return { ok: true, msg: msg, oldScore: oldScore };
    },

    applyTeamScoresText: function () {
      const status = $('team-scores-status');
      let entries;
      try {
        entries = this.parseTeamScoresText($('team-scores-textarea').value);
      } catch (e) {
        status.textContent = '解析失败：' + e.message;
        return null;
      }
      if (!entries.length) { status.textContent = '没有解析到有效行（每行/每项需要 3 个角色名 + 分数或 DPS）'; return null; }
      const overrides = this.storage.loadTeamScoreOverrides();
      let applied = 0, overwritten = 0; const skipped = [];
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        if (!this.model.validTeams.has(e.key)) { skipped.push(e.members.join('/') + '（不在合法配队库/不符合定位规则）'); continue; }
        if (!(e.dps > 0) || !isFinite(e.dps)) { skipped.push(e.members.join('/') + '（数值无效）'); continue; }
        const existing = overrides[e.key];
        if (this._hasDiffScore(existing, e.dps)) {
          const ans = this.confirmOverwriteScore(e.members, existing, e.dps, e.score);
          if (!ans.ok) {
            skipped.push(e.members.join('/') + '（保留已录入 ' + ans.oldScore + ' 分）');
            continue;
          }
          overwritten++;
        }
        const srcTxt = '人工录入（可靠）' + (e.source ? (' · ' + e.source) : '');
        overrides[e.key] = { dps: e.dps, score: e.score, source: srcTxt, updatedAt: new Date().toISOString() };
        applied++;
      }
      this.model.setTeamOverrides(overrides);
      this.storage.saveTeamScoreOverrides(overrides);
      this._lastSharedDocText = '';
      this.renderScores();
      this._syncSharedDocTextarea(true);
      if (applied > 0) this.pushCloud();
      status.textContent = '已应用 ' + applied + ' 支队伍的分数' + (overwritten ? ('（其中覆盖已有录入 ' + overwritten + ' 支）') : '') + (skipped.length ? ('，跳过 ' + skipped.length + ' 条：' + skipped.slice(0, 4).join('；') + (skipped.length > 4 ? ' …' : '')) : '') + '。';
      return { applied: applied, skipped: skipped, overwritten: overwritten };
    },

    readTeamScoreFile: function (ev) {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      const self = this;
      const reader = new FileReader();
      reader.onload = function () {
        $('team-scores-textarea').value = String(reader.result || '');
        self.applyTeamScoresText();
      };
      reader.onerror = function () { $('team-scores-status').textContent = '文件读取失败'; };
      reader.readAsText(file);
    },

    // ================= 举报与矫正 =================
    openReportModal: function (side, idx) {
      const a = (this.manualResults && this.manualResults[side]) || (this.result && this.result[side]);
      if (!a) return;
      const info = a.teamInfo[idx];
      if (!info) return;
      this.reportTarget = { side: side, idx: idx, team: info.members.slice(), info: info };
      const curScore = Math.round(a.teamScores[idx].score);
      $('report-team-label').textContent = side + ' 方 T' + (idx + 1) + '：' + info.members.join(' / ') +
        '（当前 ' + r1(info.dps) + '万 DPS / 约 ' + curScore + ' 分）';
      document.querySelectorAll('input[name="report-reason"]').forEach(function (r) { r.checked = false; });
      $('report-score-fields').hidden = true;
      $('report-correct-score').value = '';
      $('report-correct-dps').value = '';
      $('report-note').value = '';
      $('report-status').textContent = '';
      $('report-modal').hidden = false;
    },

    closeReportModal: function () {
      $('report-modal').hidden = true;
      this.reportTarget = null;
    },

    submitReport: function () {
      const status = $('report-status');
      if (!this.reportTarget) { status.textContent = '没有待举报的队伍'; return; }
      const reasonEl = document.querySelector('input[name="report-reason"]:checked');
      if (!reasonEl) { status.textContent = '请先选择举报原因：队伍不可能 / 队伍很猎奇 / 队伍分数严重超标'; return; }
      const reason = reasonEl.value;
      const team = this.reportTarget.team;
      const key = team.slice().sort().join('|');
      const note = ($('report-note').value || '').trim();
      const now = new Date().toISOString();
      const report = { team: team.slice(), teamKey: key, side: this.reportTarget.side, idx: this.reportTarget.idx, reason: reason, note: note, mode: this.mode };
      if (reason === 'impossible') {
        const bl = this.storage.loadTeamBlacklist();
        bl[key] = { reason: 'impossible', note: note, updatedAt: now };
        this.storage.saveTeamBlacklist(bl);
        this.model.setTeamBlacklist(bl);
        report.action = 'blacklist';
      } else if (reason === 'weird') {
        // 队伍很猎奇：默认按 3000 分处理（低于 3500 分档会标记并降权，极端情况仍可选用）
        const dps = Math.round((3000 / (10000 * this.model.k * 0.000834 * 120)) * 1000) / 1000;
        const ov = this.storage.loadTeamScoreOverrides();
        if (this._hasDiffScore(ov[key], dps)) {
          const ans = this.confirmOverwriteScore(team, ov[key], dps, 3000);
          if (!ans.ok) { status.textContent = '已取消覆盖：保留该队伍已录入的 ' + ans.oldScore + ' 分'; return; }
        }
        ov[key] = { dps: dps, score: 3000, source: '举报矫正·猎奇默认3000' + (note ? (' · ' + note) : ''), updatedAt: now };
        this.storage.saveTeamScoreOverrides(ov);
        this.model.setTeamOverrides(ov);
        this.pushCloud();
        report.action = 'override_score_weird';
        report.correctedDps = ov[key].dps;
        report.correctedScore = 3000;
      } else if (reason === 'score') {
        const sVal = parseFloat($('report-correct-score').value);
        const dVal = parseFloat($('report-correct-dps').value);
        let dps = NaN, score = null;
        if (isFinite(sVal) && sVal > 0) {
          score = sVal;
          dps = sVal / (10000 * this.model.k * 0.000834 * 120);
        } else if (isFinite(dVal) && dVal > 0) {
          dps = dVal;
          score = Math.round(dVal * 10000 * this.model.k * 0.000834 * 120);
        } else {
          status.textContent = '请填写正确的分数或 DPS';
          return;
        }
        const ov = this.storage.loadTeamScoreOverrides();
        const newDps = Math.round(dps * 1000) / 1000;
        const newScore = Math.round(score);
        if (this._hasDiffScore(ov[key], newDps)) {
          const ans = this.confirmOverwriteScore(team, ov[key], newDps, newScore);
          if (!ans.ok) { status.textContent = '已取消覆盖：保留该队伍已录入的 ' + ans.oldScore + ' 分'; return; }
        }
        ov[key] = { dps: newDps, score: newScore, source: '举报矫正' + (note ? (' · ' + note) : ''), updatedAt: now };
        this.storage.saveTeamScoreOverrides(ov);
        this.model.setTeamOverrides(ov);
        this.pushCloud();
        report.action = 'override_score';
        report.correctedDps = ov[key].dps;
        report.correctedScore = ov[key].score;
      }
      this.storage.addReport(report);
      this.closeReportModal();
      this.refreshResultAfterCorrection();
      this.renderReports();
      this.renderScores();
      const st = $('save-status');
      const actionTxt = reason === 'impossible' ? '队伍不可能 → 已拉黑'
        : (reason === 'weird' ? ('队伍很猎奇 → 已默认按 3000 分（' + report.correctedDps + '万）处理')
          : ('分数超标 → 已改为 ' + report.correctedScore + ' 分 / ' + report.correctedDps + '万'));
      if (st) st.textContent = '已提交举报（' + actionTxt + '）';
    },

    refreshResultAfterCorrection: function () {
      if (!this.draft || !this.draft.finished) return;
      this.result = this.model.evaluateMatch(this.draft.picks.A, this.draft.picks.B);
      this.syncManualResults();
      if (this.pendingRecord && this.manualResults.A && this.manualResults.B) {
        if (this.savedRecordId) {
          this.storage.updateRecord(this.savedRecordId, {
            scores: this.pendingRecord.scores, winProbA: this.pendingRecord.winProbA,
            winnerSide: this.pendingRecord.winnerSide, assignmentA: this.pendingRecord.assignmentA,
            assignmentB: this.pendingRecord.assignmentB
          });
        }
      }
      if (!$('result-panel').hidden) this.renderResult();
    },

    renderReports: function () {
      const listEl = $('reports-list');
      const blEl = $('blacklist-list');
      if (!listEl || !blEl) return;
      const reports = this.storage.loadReports();
      if (!reports.length) {
        listEl.innerHTML = '<div class="empty-tip">还没有举报记录。在 BP 结算页每支队伍旁点击「举报/矫正」。</div>';
      } else {
        listEl.innerHTML = reports.map(function (r) {
          const d = new Date(r.createdAt);
          const ds = isNaN(d.getTime()) ? r.createdAt : d.toLocaleString('zh-CN');
          const reasonTxt = r.reason === 'impossible' ? '队伍不可能（已拉黑）'
            : (r.reason === 'weird' ? '队伍很猎奇（默认 3000 分）' : '队伍分数严重超标（已覆盖数值）');
          const corr = (r.reason === 'score' || r.reason === 'weird') ? (' → 改为 ' + r.correctedScore + ' 分 / ' + r.correctedDps + '万 DPS') : '';
          return '<div class="record-item"><div class="record-head"><span class="record-title">' + esc(ds) + ' · ' + esc(reasonTxt) + '</span>' +
            '<button type="button" class="btn danger" data-del-report="' + esc(r.id) + '" style="padding:.2rem .5rem;font-size:.78rem">删除记录</button></div>' +
            '<div class="record-body">队伍：' + esc((r.team || []).join(' / ')) + '（' + esc(r.side || '') + ' 方 T' + ((r.idx || 0) + 1) + '）' + esc(corr) + (r.note ? ('<br/>备注：' + esc(r.note)) : '') + '</div></div>';
        }).join('');
      }
      const bl = this.storage.loadTeamBlacklist();
      const keys = Object.keys(bl);
      if (!keys.length) {
        blEl.innerHTML = '<div class="empty-tip">暂无拉黑队伍。</div>';
      } else {
        blEl.innerHTML = '<table class="weight-table"><thead><tr><th>队伍</th><th>备注</th><th>时间</th><th>操作</th></tr></thead><tbody>' +
          keys.map(function (k) {
            const o = bl[k];
            return '<tr><td>' + esc(k.split('|').join(' / ')) + '</td><td>' + esc(o.note || '') + '</td><td>' + esc((o.updatedAt || '').replace('T', ' ').slice(0, 19)) + '</td><td><button type="button" class="btn" data-unblacklist="' + esc(k) + '" style="padding:.15rem .45rem;font-size:.76rem">移除拉黑</button></td></tr>';
          }).join('') + '</tbody></table>';
      }
    },

    buildSharedDocText: function (overrides) {
      const k = 10000 * this.model.k * 0.000834 * 120;
      const lines = ['队员,分数,来源'];
      Object.keys(overrides || {}).sort().forEach(function (key) {
        const o = overrides[key];
        const members = key.split('|').join('/');
        const score = (o && typeof o.score === 'number' && isFinite(o.score)) ? Math.round(o.score) : Math.round((o && o.dps ? o.dps : 0) * k);
        lines.push(members + ',' + score + ',' + String(o && o.source ? o.source : ''));
      });
      return lines.join('\n');
    },

    _syncSharedDocTextarea: function (force) {
      const ta = $('team-scores-textarea');
      if (!ta) return;
      const ov = this.storage.loadTeamScoreOverrides();
      const txt = this.buildSharedDocText(ov);
      if (force || !ta.value || ta.value === this._lastSharedDocText) {
        ta.value = txt;
      }
      this._lastSharedDocText = txt;
    },

    renderScores: function () {
      const el = $('team-scores-list');
      if (!el) return;
      const ov = this.storage.loadTeamScoreOverrides();
      const keys = Object.keys(ov);
      if (!keys.length) { el.innerHTML = '<div class="empty-tip">共享文档暂无人工/实测分数（当前使用内置/默认数据）。</div>'; this._syncSharedDocTextarea(false); this.renderTeamTable(); return; }
      let html = '<table class="weight-table"><thead><tr><th>队伍</th><th>DPS(万)</th><th>约合分数</th><th>来源</th><th>更新时间</th></tr></thead><tbody>';
      keys.forEach(function (key) {
        const o = ov[key];
        html += '<tr><td>' + esc(key.split('|').join(' / ')) + '</td><td>' + esc(o.dps) + '</td><td>' + esc(o.score != null ? o.score : Math.round(o.dps * 10000 * 0.57 * 0.000834 * 120)) + '</td><td>' + esc(o.source || '') + '</td><td>' + esc((o.updatedAt || '').replace('T', ' ').slice(0, 19)) + '</td></tr>';
      });
      html += '</tbody></table>';
      el.innerHTML = html;
      this._syncSharedDocTextarea(false);
      this.renderTeamTable();
    },

    // ================= 队伍分数总表（按主C分类）/ CSV下载 / 云同步 =================
    _sortedTeamEntries: function () {
      const arr = [];
      this.model.validTeams.forEach(function (e, k) { arr.push(e); });
      const groups = {};
      arr.forEach(function (e) {
        if (!groups[e.main]) groups[e.main] = { main: e.main, teams: [] };
        groups[e.main].teams.push(e);
      });
      const list = Object.keys(groups).map(function (m) { return groups[m]; });
      list.forEach(function (g) { g.teams.sort(function (a, b) { return b.dps - a.dps; }); g.best = g.teams[0].dps; });
      list.sort(function (a, b) { return (b.best - a.best) || a.main.localeCompare(b.main, 'zh'); });
      return list;
    },

    _teamSourceShort: function (e) {
      if (e.conf === 'manual') return '实测上传';
      if (e.conf === 'high') return '拉表';
      if (e.conf === 'title') return '视频标题';
      if (e.conf === 'default') return '默认4000';
      return '参考';
    },

    renderTeamTable: function () {
      const wrap = $('team-table-groups');
      const sumEl = $('team-table-summary');
      if (!wrap) return;
      const groups = this._sortedTeamEntries();
      let total = 0, weak = 0, measured = 0, dflt = 0;
      groups.forEach(function (g) { total += g.teams.length; g.teams.forEach(function (e) { if (e.weak) weak++; if (e.conf === 'default') dflt++; else measured++; }); });
      if (sumEl) sumEl.textContent = '共 ' + total + ' 支合法队伍 · 实测/参考 ' + measured + ' 支 · 默认4000分档 ' + dflt + ' 支 · 低于3500分档 ' + weak + ' 支（点击主C标题可折叠）';
      const k = 10000 * this.model.k * 0.000834 * 120;
      let html = '';
      groups.forEach(function (g) {
        html += '<div class="team-main-group"><div class="team-main-head">' + avatarImg(g.main, '') +
          '<span>' + esc(g.main) + '</span><span class="muted">' + g.teams.length + ' 支 · 最高 ' + r1(g.best) + '万</span></div><div class="team-main-rows">';
        g.teams.forEach(function (e) {
          const partners = e.members.filter(function (n) { return n !== e.main; });
          let chips = '';
          partners.forEach(function (n) { chips += memberChip(n); });
          const score = Math.round(e.dps * k);
          html += '<div class="team-row' + (e.weak ? ' weak-row' : '') + '">' +
            '<span class="tr-name">' + chips + '</span>' +
            '<span class="tr-src">' + esc(jsSourceShort(e)) + '</span>' +
            (e.weak ? '<span class="tag-weak">低于3500</span>' : '') +
            '<span class="tr-dps">' + r1(e.dps) + '万 · 约' + score + '分</span></div>';
        });
        html += '</div></div>';
      });
      function jsSourceShort(e) {
        if (e.conf === 'manual') return '实测上传';
        if (e.conf === 'high') return '拉表';
        if (e.conf === 'title') return '视频标题';
        if (e.conf === 'default') return '默认4000';
        return '参考';
      }
      wrap.innerHTML = html || '<div class="empty-tip">暂无队伍数据</div>';
    },

    buildTeamCsv: function () {
      const k = 10000 * this.model.k * 0.000834 * 120;
      const escCsv = function (v) { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? ('"' + s.replace(/"/g, '""') + '"') : s; };
      const lines = ['主C,队友1,队友2,队伍,约合分数,DPS(万),数据来源,来源类型,是否低于3500分档'];
      const groups = this._sortedTeamEntries();
      groups.forEach(function (g) {
        g.teams.forEach(function (e) {
          const partners = e.members.filter(function (n) { return n !== e.main; });
          lines.push([e.main, partners[0] || '', partners[1] || '', e.members.join('/'), Math.round(e.dps * k), r1(e.dps), e.source || '', appSourceShort(e), e.weak ? '是' : '否'].map(escCsv).join(','));
        });
      });
      function appSourceShort(e) {
        if (e.conf === 'manual') return '实测上传';
        if (e.conf === 'high') return '拉表';
        if (e.conf === 'title') return '视频标题';
        if (e.conf === 'default') return '默认4000';
        return '参考';
      }
      return lines.join('\n') + '\n';
    },

    downloadTeamCsv: function () {
      const csvText = this.buildTeamCsv();
      const blob = new Blob(['\uFEFF' + csvText], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'team_scores.csv';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      const st = $('team-scores-status');
      if (st) st.textContent = '已生成并下载 team_scores.csv（共 ' + csvText.split('\n').length + ' 行）';
    },

    _alive: function () {
      return typeof document !== 'undefined' && !!document && !!document.getElementById;
    },

    downloadCloudTeamCsv: function () {
      const status = $('team-scores-status');
      const self = this;
      if (!this.cloud) { if (status) status.textContent = '云同步未启用，无法下载服务器 CSV。'; return Promise.resolve(false); }
      if (status) status.textContent = '正在从服务器下载队伍分数 CSV…';
      return this.cloud.fetchTeamCsv().then(function (csvText) {
        if (!self._alive()) return false;
        const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'team_scores_server.csv';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        const lines = String(csvText || '').split(/\r?\n/).filter(function (l) { return l.trim(); });
        if (status) status.textContent = '已从服务器下载 team_scores_server.csv（服务器共 ' + Math.max(0, lines.length - 1) + ' 条队伍分数记录）';
        return true;
      }).catch(function (e) {
        if (status) status.textContent = '从服务器下载 CSV 失败：' + (e && e.message ? e.message : '网络错误');
        return false;
      });
    },

    _setCloudStatus: function (text) {
      if (!this._alive()) return;
      const el = $('cloud-status');
      if (el) el.textContent = text;
    },

    autoPullCloud: function () {
      return this.pullCloud(false);
    },

    pullCloud: function (manual) {
      const self = this;
      if (!this.cloud) { this._setCloudStatus('云同步：未启用（使用本地数据）'); return Promise.resolve(0); }
      if (manual) this._setCloudStatus('云同步：正在拉取云端 CSV…');
      return this.cloud.pull().then(function (remote) {
        if (!self._alive()) return 0;
        const local = self.storage.loadTeamScoreOverrides();
        const keys = Object.keys(remote);
        let updated = 0, keptLocal = 0, declined = 0;
        keys.forEach(function (k) {
          const r = remote[k];
          if (!r || typeof r.dps !== 'number') return;
          const l = local[k];
          const remoteNewer = !l || !l.updatedAt || !r.updatedAt || r.updatedAt >= l.updatedAt;
          if (!remoteNewer) { keptLocal++; return; }
          if (l && typeof l.dps === 'number' && Math.abs(l.dps - r.dps) > 0.0005) {
            const rScore = (typeof r.score === 'number' && isFinite(r.score)) ? r.score : self._scoreFromDps(r.dps);
            const lScore = self._existingScoreOf(l);
            const msg = '该队伍有人已录入 ' + rScore + ' 分（云端，' + (Math.round(r.dps * 100) / 100) + '万 DPS），是否覆盖本地当前 ' + lScore + ' 分（' + (Math.round(l.dps * 100) / 100) + '万 DPS）？\n队伍：' + (r.members || k.split('|')).join(' / ');
            const ok = (typeof window !== 'undefined' && typeof window.confirm === 'function') ? !!window.confirm(msg) : true;
            if (!ok) { keptLocal++; declined++; return; }
          }
          local[k] = { dps: r.dps, score: r.score, source: r.source || '云端', updatedAt: r.updatedAt || '' };
          updated++;
        });
        self.storage.saveTeamScoreOverrides(local);
        self.model.setTeamOverrides(local);
        self.renderScores();
        self._syncSharedDocTextarea(false);
        self._setCloudStatus('云同步：已拉取 ' + keys.length + ' 支队伍' + (declined ? ('（' + declined + ' 支冲突已保留本地分数）') : '') + '（' + new Date().toLocaleTimeString('zh-CN') + '）');
        return keys.length;
      }).catch(function (e) {
        if (self._alive()) self._setCloudStatus('云同步：拉取失败（' + (e && e.message ? e.message : '网络错误') + '），使用本地数据');
        return 0;
      });
    },

    pushCloud: function () {
      const self = this;
      if (!this.cloud) return Promise.resolve(0);
      const overrides = this.storage.loadTeamScoreOverrides();
      this._setCloudStatus('云同步：正在上传 ' + Object.keys(overrides).length + ' 支队伍…');
      return this.cloud.push(overrides).then(function (merged) {
        if (!self._alive()) return 0;
        const local = self.storage.loadTeamScoreOverrides();
        Object.keys(merged || {}).forEach(function (k) {
          const r = merged[k];
          if (!r || typeof r.dps !== 'number') return;
          const l = local[k];
          if (!l || !l.updatedAt || !r.updatedAt || r.updatedAt >= l.updatedAt) local[k] = { dps: r.dps, score: r.score, source: r.source || '云端', updatedAt: r.updatedAt || '' };
        });
        self.storage.saveTeamScoreOverrides(local);
        self.model.setTeamOverrides(local);
        self.renderScores();
        self._setCloudStatus('云同步：已上传 ' + Object.keys(overrides).length + ' 支队伍，云端共 ' + Object.keys(merged || {}).length + ' 支（' + new Date().toLocaleTimeString('zh-CN') + '）');
        return Object.keys(overrides).length;
      }).catch(function (e) {
        if (self._alive()) self._setCloudStatus('云同步：上传失败（' + (e && e.message ? e.message : '网络错误') + '），数据已保存在本地');
        return 0;
      });
    },

    _renderWeightsStatus: function () {
      const ov = this.storage.loadOverrides();
      const n = Object.keys(ov || {}).length;
      const txt = n ? ('当前权重：已覆盖 ' + n + ' 个角色（可在「权重录入」重置）') : '当前权重：默认权重';
      if ($('weights-status')) $('weights-status').textContent = txt;
    },

    renderWeights: function () {
      const records = this.storage.loadRecords();
      const picker = $('trusted-record-picker');
      if (!records.length) {
        picker.innerHTML = '<span class="muted">暂无 BP 记录，先在「BP 模拟」里保存一局。</span>';
      } else {
        picker.innerHTML = records.map(function (rec) {
          const d = new Date(rec.createdAt);
          const ds = isNaN(d.getTime()) ? rec.createdAt : d.toLocaleString('zh-CN');
          return '<label class="trusted-option"><input type="checkbox" class="trusted-pick" data-id="' + esc(rec.id) + '"' +
            (rec.trusted ? ' checked' : '') + ' /> ' + esc(ds) + ' · ' + esc(rec.mode === 'pvp' ? '双人BP' : (rec.humanSide ? ('你' + rec.humanSide) : 'AI vs AI')) + ' · ' +
            rec.scores.A + ':' + rec.scores.B + ' · 胜者 ' + esc(rec.winnerSide) +
            (rec.scoreUploadedAt ? ' <span class="tag-uploaded">实测 ×3 学习率</span>' : '') + '</label>';
        }).join('');
      }
      const rawW = Data.RAW.weights;
      let rows = '';
      Data.RAW.roster.forEach(function (c) {
        const w = App.model.getWeight(c.name);
        const r = rawW[c.name] || {};
        const changed = Math.abs((w.base || 0) - (r.base || 0)) > 1e-6 || Math.abs((w.f2 || 0) - (r.f2 || 0)) > 1e-6 || Math.abs((w.f3 || 0) - (r.f3 || 0)) > 1e-6;
        let role = '';
        if (w.is_main) role += '主';
        if (w.is_fast || w.is_amp) role += (role ? '/' : '') + '辅';
        if (w.is_healer) role += (role ? '/' : '') + '奶';
        if (w.shield) role += (role ? '/' : '') + '盾';
        if (w.unison) role += (role ? '/' : '') + '奏';
        rows += '<tr class="' + (changed ? 'changed' : '') + '" data-char="' + esc(c.name) + '">' +
          '<td>' + esc(c.name) + '</td><td>' + esc(c.element) + '</td><td>' + esc(role || '—') + '</td>' +
          '<td><input type="number" step="0.01" class="weight-input" data-name="' + esc(c.name) + '" data-field="base" value="' + (w.base) + '" /></td>' +
          '<td><input type="number" step="0.01" class="weight-input" data-name="' + esc(c.name) + '" data-field="f2" value="' + (w.f2) + '" /></td>' +
          '<td><input type="number" step="0.01" class="weight-input" data-name="' + esc(c.name) + '" data-field="f3" value="' + (w.f3) + '" /></td>' +
          '</tr>';
      });
      $('weight-table-body').innerHTML = rows;
      this._renderWeightsStatus();
    },

    _persistOverrides: function () {
      const overrides = {};
      const rawW = Data.RAW.weights;
      for (const name in this.model.weights) {
        const w = this.model.weights[name], r = rawW[name];
        if (!r) continue;
        if (Math.abs(w.base - r.base) > 1e-6 || Math.abs(w.f2 - r.f2) > 1e-6 || Math.abs(w.f3 - r.f3) > 1e-6) {
          overrides[name] = { base: Math.round(w.base * 1000) / 1000, f2: Math.round(w.f2 * 1000) / 1000, f3: Math.round(w.f3 * 1000) / 1000 };
        }
      }
      this.storage.saveOverrides(overrides);
      return Object.keys(overrides).length;
    },

    applyTrustedRecords: function () {
      const ids = [];
      document.querySelectorAll('.trusted-pick').forEach(function (cb) { if (cb.checked) ids.push(cb.dataset.id); });
      const status = $('weight-status');
      if (!ids.length) {
        status.textContent = '请先勾选至少一条靠谱 BP 记录。';
        return 0;
      }
      const lrRaw = parseFloat($('weight-lr').value);
      const lr = isFinite(lrRaw) ? clamp(lrRaw, 0.01, 1) : 0.1;
      const records = this.storage.loadRecords().filter(function (r) { return ids.indexOf(r.id) !== -1; });
      const changed = new Set();
      let processed = 0, actualCount = 0;
      const ACTUAL_LR_MULT = 3;
      for (let i = 0; i < records.length; i++) {
        const rec = records[i];
        if (!rec.picks || !rec.picks.A || !rec.picks.B) continue;
        const isActual = !!rec.scoreUploadedAt;
        // 实测记录（已上传服务器分数表）学习率 ×3，有效学习率上限 1
        const lrEff = isActual ? clamp(lr * ACTUAL_LR_MULT, 0.01, 1) : lr;
        if (isActual) actualCount++;
        let winner = rec.winnerSide || (rec.scores.A >= rec.scores.B ? 'A' : 'B');
        // 实测记录优先以逐队实战分数总和高者作为胜者
        if (isActual && rec.teamManualScores) {
          const aArr = rec.teamManualScores.A || [], bArr = rec.teamManualScores.B || [];
          const complete = function (arr) { return arr.length === 3 && arr.every(function (x) { return typeof x === 'number' && isFinite(x); }); };
          if (complete(aArr) && complete(bArr)) {
            const sa = aArr[0] + aArr[1] + aArr[2], sb = bArr[0] + bArr[1] + bArr[2];
            if (Math.abs(sa - sb) > 1e-9) winner = sa > sb ? 'A' : 'B';
          }
        }
        const loser = otherSide(winner);
        rec.picks[winner].forEach(function (n) {
          const w = App.model.weights[n]; if (!w) return;
          if (w.is_main) w.base = clamp(w.base * (1 + 0.5 * lrEff), 1.5, 16);
          else { w.f2 = clamp(w.f2 * (1 + 0.3 * lrEff), 0.75, 1.45); w.f3 = clamp(w.f3 * (1 + 0.3 * lrEff), 0.80, 1.45); }
          changed.add(n);
        });
        rec.picks[loser].forEach(function (n) {
          const w = App.model.weights[n]; if (!w) return;
          if (w.is_main) w.base = clamp(w.base * (1 - 0.1 * lrEff), 1.5, 16);
          else { w.f2 = clamp(w.f2 * (1 - 0.05 * lrEff), 0.75, 1.45); w.f3 = clamp(w.f3 * (1 - 0.05 * lrEff), 0.80, 1.45); }
          changed.add(n);
        });
        processed++;
      }
      this.model.clearCache();
      const nOv = this._persistOverrides();
      this.renderWeights();
      status.textContent = '已根据 ' + processed + ' 条记录调整 ' + changed.size + ' 个角色权重（基础学习率 ' + lr +
        (actualCount ? ('；其中 ' + actualCount + ' 条实测已上传记录按 ×' + ACTUAL_LR_MULT + ' 学习率加权') : '') +
        '），当前覆盖 ' + nOv + ' 个角色。';
      return { processed: processed, changed: changed.size, overrides: nOv, actualCount: actualCount };
    },

    saveManualWeights: function () {
      const inputs = document.querySelectorAll('.weight-input');
      let n = 0;
      inputs.forEach(function (inp) {
        const name = inp.dataset.name, field = inp.dataset.field;
        const w = App.model.weights[name]; if (!w) return;
        const v = parseFloat(inp.value);
        if (!isFinite(v)) return;
        if (field === 'base') w.base = clamp(v, 1.5, 16);
        else if (field === 'f2') w.f2 = clamp(v, 0.75, 1.45);
        else if (field === 'f3') w.f3 = clamp(v, 0.80, 1.45);
        n++;
      });
      this.model.clearCache();
      const nOv = this._persistOverrides();
      this.renderWeights();
      $('weight-status').textContent = '已保存手动权重（' + n + ' 个输入），当前覆盖 ' + nOv + ' 个角色。';
    },

    resetWeights: function () {
      this.storage.clearOverrides();
      this.model.resetWeights();
      this.renderWeights();
      $('weight-status').textContent = '已重置为默认权重。';
    }
  };

  window.BPApp = App;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { App.init(); });
  else App.init();
})();
