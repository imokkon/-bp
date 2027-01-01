/* UI 控制器：只负责 DOM 渲染与事件，规则/模型/AI/存储分别在 rules.js / model.js / ai.js / storage.js */
(function () {
  'use strict';

  const W = window.WuwaBP;
  if (!W) throw new Error('WuwaBP modules failed to load');
  const Data = W.Data, Rules = W.Rules, ModelNS = W.Model, AINS = W.AI, StorageNS = W.Storage;
  const DEFAULT_CLOUD = (W.Cloud && W.Cloud.DEFAULT_BASE) || '';
  const ELEMENT_ORDER = ['冷凝', '热熔', '导电', '气动', '衍射', '湮灭', '多属性'];
  // 当前版本号（版本检测用，发布新版本时同步更新 version.json）
  const APP_VERSION = '0.30';
  const INTERNAL_TEST_BUILD = false; // 正式版：开启更新检查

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
  // 禁选槽位数（从 data.js DRAFT_STEPS 推导：每方各禁 4 选 9，共 26 步）
  const BAN_SLOTS = (Data.DRAFT_STEPS || []).filter(function (s) { return s.action === 'ban' && s.side === 'A'; }).reduce(function (n, s) { return n + (s.count || 1); }, 0);
  const PICK_SLOTS = (Data.DRAFT_STEPS || []).filter(function (s) { return s.action === 'pick' && s.side === 'A'; }).reduce(function (n, s) { return n + (s.count || 1); }, 0);
  const TOTAL_STEPS = (Data.DRAFT_STEPS || []).length;
  // PVE 训练计时：每步 60 秒倒计时，超时只显示已超时时间，不做任何处罚/自动落子
  const PVE_TURN_MS = 60000;
  function avatarImg(name, cls) {
    const src = AVATAR_BY_NAME[name];
    if (!src) return '';
    return '<img class="' + (cls || 'avatar-img') + '" src="' + esc(src) + '" alt="' + esc(name) + '" loading="lazy" />';
  }
  function memberChip(name) {
    return '<span class="member-chip">' + avatarImg(name, 'member-avatar') + '<span>' + esc(name) + '</span></span>';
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
    '漂泊者': ['piao', 'bo', 'zhe'], '漂泊者·导电': ['piao', 'bo', 'zhe', 'dian', 'dao'],
    '漂泊者·气动': ['piao', 'bo', 'zhe', 'qi', 'dong'], '漂泊者·衍射': ['piao', 'bo', 'zhe', 'yan', 'she'],
    '漂泊者·湮灭': ['piao', 'bo', 'zhe', 'yan', 'mie'], '心': ['xin'], '锁暝': ['suo', 'ming'], '秧秧': ['yang', 'yang'],
    '秋水': ['qiu', 'shui'], '忌炎': ['ji', 'yan'], '鉴心': ['jian', 'xin'], '夏空': ['xia', 'kong'],
    '卡提希娅': ['ka', 'ti', 'xi', 'ya'], '尤诺': ['you', 'nuo'], '仇远': ['qiu', 'yuan'], '西格莉卡': ['xi', 'ge', 'li', 'ka'],
    '清宵': ['qing', 'xiao'], '维里奈': ['wei', 'li', 'nai'], '灯灯': ['deng', 'deng'], '守岸人': ['shou', 'an', 'ren'],
    '菲比': ['fei', 'bi'], '赞妮': ['zan', 'ni'], '千咲': ['qian', 'xiao'], '琳奈': ['lin', 'nai'],
    '陆·赫斯': ['lu', 'he', 'si'], '露西': ['lu', 'xi'], '莉莉': ['li', 'li'], '桃祈': ['tao', 'qi'],
    '丹瑾': ['dan', 'jin'], '椿': ['chun'], '洛可可': ['luo', 'ke', 'ke'], '坎特蕾拉': ['kan', 'te', 'lei', 'la'],
    '弗洛洛': ['fu', 'luo', 'luo'], '秧秧·玄翎': ['yang', 'yang', 'xuan', 'ling'], '安娜': ['an', 'na']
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
    poolSearch: '',
    expandedRecords: {},    // BP 记录展开状态：id -> true
    teamSearch: '',
    teamFilter: 'all',
    builders: null,
    manualResults: { A: null, B: null },
    manualPicks: [],
    manualPoolExpanded: false,
    manualTeamSearch: '',
    manualTeamExpanded: Object.create(null),
    _avatarData: '',
    onlineMatch: null,
    onlineSeat: null,
    onlineSide: null,
    onlineTimer: null,
    onlineApplied: 0,
    _optimisticPending: false,
    _onlineEpoch: 0,        // 匹配/轮询会话代次：取消或重新匹配后，过期响应一律丢弃
    _cancelPending: null,   // 最近一次取消请求的 Promise，重新匹配前先等它落地，避免取消/加入乱序
    // ---- 限时 PVP（/api/timed/*）独立状态：与旧 online PVP 完全隔离 ----
    timedMatch: null,
    timedSeat: null,
    timedSide: null,
    timedTimer: null,       // 轮询 setTimeout id
    timedTickTimer: null,   // 本地 100ms 倒计时渲染 interval id
    timedClock: null,       // { seq, stepIndex, durationMs, graceMs, baseRemainingMs, baseAt, expired }
    timedSeq: 0,            // 最近一次接受的服务器 timer.seq（用于丢弃过期响应）
    timedEpoch: 0,          // 限时会话代次：取消/重置/重新匹配后过期响应一律丢弃
    timedApplied: 0,
    timedPending: false,    // 落子/撤回/重开/resync 在途时禁用角色池
    _timedStarted: false,
    _timedFinishing: false,
    _timedPolling: false,
    _timedJoining: false,
    _timedCancelPending: null,
    _timedResyncToken: 0,
    _timedSessionKey: '',
    _timedMoveFlags: null,  // 结算清理后仍保留 moves 的 auto/timeout 标记用于日志展示
    // ---- PVE 训练计时（仅人机模式，纯计时无处罚） ----
    pveTimer: null,         // 本地计时渲染 interval id
    pveClock: null,         // { actionIndex, durationMs, startedAt }

    _initialized: false,

    init: function () {
      if (this._initialized) return;
      this._initialized = true;
      let backend = null;
      try { backend = window.localStorage; } catch (e) { backend = null; }
      this.storage = StorageNS.create(backend);
      this.model = ModelNS.create();
      this.model.setOverrides(this.storage.loadOverrides());
      const localTeamOverrides = this.storage.loadTeamScoreOverrides();
      const deletedScores = (typeof this.storage.loadDeletedTeamScores === 'function') ? this.storage.loadDeletedTeamScores() : {};
      const mergedTeamOverrides = Object.assign({}, localTeamOverrides || {});
      const defaultTeamOverrides = window.WuwaBPDefaultOverrides || {};
      let addedDefaults = 0;
      Object.keys(defaultTeamOverrides).forEach(function (k) {
        if (!mergedTeamOverrides[k] && !(deletedScores && deletedScores[k])) { mergedTeamOverrides[k] = defaultTeamOverrides[k]; addedDefaults++; }
      });
      if (addedDefaults > 0) this.storage.saveTeamScoreOverrides(mergedTeamOverrides);
      this.model.setTeamOverrides(mergedTeamOverrides);
      this.model.setTeamBlacklist(this.storage.loadTeamBlacklist());
      this.bot = AINS.create(this.model);
      // 从零版 v2 神经网络 + PUCT 求解器（加载成功则优先使用；失败自动回退旧 AI）
      const V2AI = W.WuwaBPV2AI || window.WuwaBPV2AI;
      if (V2AI && typeof V2AI.canCreate === 'function' && V2AI.canCreate()) {
        try { this.bot = V2AI.create(this.model); } catch (e) { this.bot = AINS.create(this.model); }
      }
      this.cloud = (W.Cloud && typeof W.Cloud.create === 'function') ? W.Cloud.create() : null;
      this._bind();
      this._renderWeightsStatus();
      this._loadProfileUI();
      this.showTab('draft');
      this.autoPullCloud();
      this.autoPullRecordsCloud();
      this.autoPullBlacklistCloud();
      if (!INTERNAL_TEST_BUILD) this.checkUpdate();
      // 自动重连已按用户要求移除（刷新后不再自动回到原对局，避免「正在重连中」卡住）
    },

    _compareVersion: function (a, b) {
      const pa = String(a || '').split('.').map(function (x) { const n = parseInt(x, 10); return isFinite(n) ? n : 0; });
      const pb = String(b || '').split('.').map(function (x) { const n = parseInt(x, 10); return isFinite(n) ? n : 0; });
      const len = Math.max(pa.length, pb.length);
      for (let i = 0; i < len; i++) {
        const x = pa[i] || 0, y = pb[i] || 0;
        if (x !== y) return x > y ? 1 : -1;
      }
      return 0;
    },

    _fetchTimeout: function (url, opts, ms) {
      const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 8000);
      const o = Object.assign({}, opts || {});
      if (ctrl) o.signal = ctrl.signal;
      return fetch(url, o).finally(function () { clearTimeout(timer); });
    },

    // 打开时自动检测是否有新版本（从服务器拉取最新 version.json 对比）
    checkUpdate: function () {
      if (INTERNAL_TEST_BUILD) return; // 内测版不检查更新
      const self = this;
      const base = this.cloud ? this.cloud.baseUrl : DEFAULT_CLOUD;
      const url = base + '/version.json?t=' + Date.now();
      if (typeof fetch !== 'function') return;
      fetch(url, { cache: 'no-store' }).then(function (res) {
        if (!res.ok) return null;
        return res.json();
      }).then(function (data) {
        if (!data || typeof data.version !== 'string') return;
        self._serverNote = (data.note && String(data.note).trim()) || '';  // 服务器可随时改的公告，更新横幅/报错时展示
        if (self._compareVersion(data.version, APP_VERSION) > 0) self._showUpdateBanner(data.version);
      }).catch(function () { /* 网络失败静默忽略 */ });
    },

    _showUpdateBanner: function (latestVersion) {
      if (INTERNAL_TEST_BUILD) return; // 内测版不显示更新横幅
      if ($('update-banner')) return;
      const el = document.createElement('div');
      el.id = 'update-banner';
      const note = this._serverNote ? ('<div class="update-note">' + esc(this._serverNote) + '</div>') : '';
      el.innerHTML = '<span>发现新版本 <strong>v' + esc(latestVersion) + '</strong>（当前 v' + esc(APP_VERSION) + '）</span>' +
        '<button type="button" class="update-btn" id="btn-do-update" title="选 E 盘或 D 盘上安装 bp 模拟器的目录">更新</button>' +
        '<button type="button" class="update-btn" id="btn-manual-download" title="直接下载安装包，手动解压覆盖到安装目录">手动下载 bp.zip</button>' +
        '<button type="button" class="update-close" onclick="this.parentNode.remove()" title="关闭">✕</button>' + note;
      document.body.insertBefore(el, document.body.firstChild);
      $('btn-do-update').addEventListener('click', function () { App.doUpdate(); });
      $('btn-manual-download').addEventListener('click', function () { App._manualDownload(); });
    },

    // 一键更新：从服务器下载 bp.zip，选安装目录后自动解压覆盖（必须全部文件校验成功才算完成，完成自动刷新）
    doUpdate: function () {
      const self = this;
      const base = this.cloud ? this.cloud.baseUrl : DEFAULT_CLOUD;
      const btn = $('btn-do-update');
      if (btn) { btn.textContent = '下载中…'; btn.disabled = true; }
      (async function () {
        const dirHandle = await self._getUpdateDirHandle();
        const res = await self._fetchTimeout(base + '/update/manifest.json?t=' + Date.now(), { cache: 'no-store' }, 8000);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const man = await res.json();
        const files = (man && Array.isArray(man.files)) ? man.files : [];
        if (!files.length) throw new Error('更新清单为空');
        const ts = Date.now();
        const CONCURRENCY = 12;
        const results = new Array(files.length);
        let failures = 0;
        let next = 0;
        async function worker() {
          while (true) {
            const i = next++;
            if (i >= files.length) break;
            const name = files[i];
            try {
              const r = await self._fetchTimeout(base + '/update/' + encodeURIComponent(name) + '?t=' + ts, { cache: 'no-store' }, 8000);
              if (!r.ok) throw new Error('HTTP ' + r.status);
              const buf = await r.arrayBuffer();
              if (man.sha256 && man.sha256[name] && typeof crypto !== 'undefined' && crypto.subtle) {
                const digest = await crypto.subtle.digest('SHA-256', buf);
                const hex = Array.from(new Uint8Array(digest)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
                if (hex !== String(man.sha256[name]).toLowerCase()) throw new Error('校验失败');
              }
              results[i] = { name: name, data: new Uint8Array(buf) };
            } catch (e) { failures++; }
          }
        }
        await Promise.all(Array.from({ length: Math.min(CONCURRENCY, files.length) }, worker));
        if (failures > 0) throw new Error('有 ' + failures + ' 个文件下载/校验失败（如开着代理/加速器，请把更新服务器地址加入直连规则或暂时关闭代理后重试）');
        const dirs = new Set();
        results.forEach(function (item) {
          const parts = item.name.split(/[\\/]/).filter(Boolean);
          for (let k = 1; k < parts.length; k++) dirs.add(parts.slice(0, k).join('/'));
        });
        for (const d of dirs) {
          const parts = d.split('/');
          let h = dirHandle;
          for (const p of parts) h = await h.getDirectoryHandle(p, { create: true });
        }
        let n = 0, wnext = 0;
        async function wworker() {
          while (true) {
            const i = wnext++;
            if (i >= results.length) break;
            const item = results[i];
            const parts = item.name.split(/[\\/]/).filter(Boolean);
            let h = dirHandle;
            for (let k = 0; k < parts.length - 1; k++) h = await h.getDirectoryHandle(parts[k], { create: true });
            const fh = await h.getFileHandle(parts[parts.length - 1], { create: true });
            const w = await fh.createWritable();
            await w.write(item.data);
            await w.close();
            n++;
          }
        }
        await Promise.all(Array.from({ length: 8 }, wworker));
        if (n !== files.length) throw new Error('写入文件数量不匹配（' + n + '/' + files.length + '）');
        if (btn) { btn.textContent = '更新完成，正在刷新…'; btn.disabled = true; }
        setTimeout(function () { try { location.reload(); } catch (e) {} }, 120);
      })().catch(function (e) {
        if (btn) { btn.textContent = '更新'; btn.disabled = false; }
        const note = self._serverNote ? ('\n\n' + self._serverNote) : '';
        const notFound = e && (e.name === 'NotFoundError' || (e.message || '').indexOf('could not be found') >= 0);
        if (notFound) {
          // 记住的安装目录已失效（目录被改名/移动了）→ 清掉句柄，下次重新选目录
          self._openUpdateDb().then(function (db) {
            const tx = db.transaction('handles', 'readwrite');
            tx.objectStore('handles').delete('dir');
          }).catch(function () {});
          alert('安装目录已失效（可能被改名或移动了）。请再点一次「更新」重新选择目录，或点「手动下载 bp.zip」覆盖。' + note);
          return;
        }
        if (e && e.name !== 'AbortError' && e.name !== 'NotAllowedError') alert('更新失败：' + e.message + note);
      });
    },

    // 手动下载安装包：直接拉服务器 /bp.zip 触发浏览器下载（自动更新失败时的兜底）
    _manualDownload: function () {
      const base = this.cloud ? this.cloud.baseUrl : DEFAULT_CLOUD;
      const a = document.createElement('a');
      a.href = base + '/bp.zip?t=' + Date.now();
      a.download = '猫娘bp.zip';
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    },

    // 当前网页所在目录（从 file:// URL 解析，用于提示/默认）
    _appDir: function () {
      const href = window.location.href;
      const m = href.match(/^file:\/\/\/?(.*\/)[^\/]*$/i);
      if (!m) return null;
      try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
    },

    _openUpdateDb: function () {
      const self = this;
      if (self._updateDb) return Promise.resolve(self._updateDb);
      return new Promise(function (resolve, reject) {
        if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
        const req = indexedDB.open('bp-update-dir', 1);
        req.onupgradeneeded = function () { req.result.createObjectStore('handles'); };
        req.onsuccess = function () { self._updateDb = req.result; resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    },

    _saveUpdateDirHandle: function (h) {
      const dir = this._appDir();
      return this._openUpdateDb().then(function (db) {
        return new Promise(function (resolve, reject) {
          const tx = db.transaction('handles', 'readwrite');
          tx.objectStore('handles').put({ handle: h, dir: dir }, 'dir');
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { reject(tx.error); };
        });
      });
    },

    _loadUpdateDirHandle: function () {
      const curDir = this._appDir();
      return this._openUpdateDb().then(function (db) {
        return new Promise(function (resolve) {
          const req = db.transaction('handles').objectStore('handles').get('dir');
          req.onsuccess = function () {
            const v = req.result || null;
            if (!v) { resolve(null); return; }
            if (v.handle) {
              if (v.dir && curDir && v.dir !== curDir) { resolve(null); return; }
              resolve(v.handle);
            } else {
              resolve(v);
            }
          };
          req.onerror = function () { resolve(null); };
        });
      }).catch(function () { return null; });
    },

    // 获取更新目标目录：优先复用已记住的目录（自动），否则让用户选一次
    _getUpdateDirHandle: async function () {
      const hint = this._appDir();
      let handle = await this._loadUpdateDirHandle();
      if (handle && handle.queryPermission) {
        let perm = await handle.queryPermission({ mode: 'readwrite' });
        if (perm !== 'granted') {
          try { perm = await handle.requestPermission({ mode: 'readwrite' }); } catch (e) { perm = 'denied'; }
        }
        if (perm !== 'granted') handle = null;
      }
      if (!handle) {
        if (typeof window.showDirectoryPicker !== 'function') throw new Error('当前浏览器不支持自动更新，请手动下载 bp.zip 解压覆盖');
        handle = await window.showDirectoryPicker({ id: 'bp-install', mode: 'readwrite' });
        this._saveUpdateDirHandle(handle).catch(function () {});
      }
      return handle;
    },

    _bind: function () {
      const self = this;
      document.querySelectorAll('#main-tabs .tab-btn').forEach(function (btn) {
        btn.addEventListener('click', function () { self.showTab(btn.dataset.tab); });
      });
      $('btn-login').addEventListener('click', function () { self._openLoginModal(); });
      $('btn-cancel-profile').addEventListener('click', function () { self._closeLoginModal(); });
      $('btn-save-profile').addEventListener('click', function () {
        const prof = self._saveProfileFromUI();
        self._closeLoginModal();
        const st = $('profile-status');
        if (st) st.textContent = '已保存' + (prof.name ? ('（' + prof.name + '）') : '');
      });
      $('avatar-picker').addEventListener('click', function () { $('avatar-file').click(); });
      $('avatar-file').addEventListener('change', function (ev) {
        if (ev.target.files && ev.target.files[0]) self._handleAvatarFile(ev.target.files[0]);
        ev.target.value = '';
      });
      $('btn-start').addEventListener('click', function () {
        const modeSel = document.querySelector('input[name="play-mode"]:checked');
        const mode = modeSel ? modeSel.value : 'human';
        if (mode === 'online') { self.joinOnlineMatch(); return; }
        if (mode === 'timedpvp') { self.startTimedPvp(); return; }
        const sel = document.querySelector('input[name="human-side"]:checked');
        self.startGame(sel ? sel.value : 'A', mode);
      });
      $('btn-cancel-match').addEventListener('click', function () { self.cancelMatchmaking(); });
      if ($('btn-cancel-timed-match')) $('btn-cancel-timed-match').addEventListener('click', function () { self.cancelTimedMatchmaking(); });
      $('btn-close-match').addEventListener('click', function () { self.forceCloseMatch(); });
      $('btn-pick-first').addEventListener('click', function () { self.chooseSidePref('first'); });
      $('btn-pick-second').addEventListener('click', function () { self.chooseSidePref('second'); });
      $('btn-side-cancel').addEventListener('click', function () { self.cancelMatchmaking(); });
      document.querySelectorAll('input[name="play-mode"]').forEach(function (r) {
        r.addEventListener('change', function () {
          const val = document.querySelector('input[name="play-mode"]:checked').value;
          // 跨模式切换：无论当前是否已进入对局，都先收尾另一套会话（等待/选边/playing 都对）
          if (val !== 'online' && (self.onlineMatch || self.onlineTimer)) {
            self.cancelMatchmaking();
          }
          if (val !== 'timedpvp' && (self.timedMatch || self._timedJoining || self.timedTimer || self.timedClock)) {
            self.cancelTimedMatchmaking();
          }
          if (val !== 'human') self._clearPveClock();
          self._syncModeUI(val);
        });
      });
      // 页面从后台切回：立即按本地时钟刷新倒计时，并触发一次轮询用服务器 remainingMs 校正
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) return;
        if (self.timedMatch) {
          self._renderTimedTimer();
          self._pollTimedMatch();
        }
        if (self.pveClock) self._renderPveTimer();
      });
      $('pool-search').addEventListener('input', function (ev) {
        self.poolSearch = (ev.target.value || '').trim();
        if (self.draft && !self.draft.finished) self._renderPool(self._isHumanTurn());
      });
      $('btn-download-preset-csv').addEventListener('click', function () { self.downloadPresetCsv(); });
      $('btn-download-raw-csv').addEventListener('click', function () { self.downloadRawTeamCsv(); });
      $('btn-refresh-cloud').addEventListener('click', function () { self.refreshCloud(); });
      $('team-search').addEventListener('input', function (ev) {
        self.teamSearch = (ev.target.value || '').trim();
        self.renderTeamTable();
      });
      document.querySelectorAll('[data-team-filter]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          self.teamFilter = btn.getAttribute('data-team-filter') || 'all';
          document.querySelectorAll('[data-team-filter]').forEach(function (b) { b.classList.toggle('active', b === btn); });
          self.renderTeamTable();
        });
      });
      $('btn-expand-teams').addEventListener('click', function () {
        document.querySelectorAll('#team-table-groups .team-main-rows').forEach(function (r) { r.hidden = false; });
      });
      $('btn-batch-weird').addEventListener('click', function () { self.batchMarkWeird(); });
      $('team-table-groups').addEventListener('change', function (ev) {
        if (ev.target && ev.target.classList && ev.target.classList.contains('team-select')) self._updateWeirdCount();
      });
      if ($('manual-team-search')) $('manual-team-search').addEventListener('input', function (ev) {
        self.manualTeamSearch = (ev.target.value || '').trim();
        self.renderManualTeamList();
      });
      if ($('btn-manual-expand-all')) $('btn-manual-expand-all').addEventListener('click', function () {
        const mains = self._manualGroupMains || [];
        mains.forEach(function (main) { self.manualTeamExpanded[main] = true; });
        self.renderManualTeamList();
      });
      if ($('btn-manual-collapse-all')) $('btn-manual-collapse-all').addEventListener('click', function () {
        const mains = self._manualGroupMains || [];
        mains.forEach(function (main) { self.manualTeamExpanded[main] = false; });
        self.renderManualTeamList();
      });
      if ($('team-manual-list')) $('team-manual-list').addEventListener('click', function (ev) {
        const head = ev.target.closest ? ev.target.closest('.manual-main-head') : null;
        if (head) {
          const main = head.dataset ? head.dataset.main : '';
          if (main) {
            const hasQ = !!normalizeSearchQuery(self.manualTeamSearch || '');
            const cur = self.manualTeamExpanded[main] !== undefined ? !!self.manualTeamExpanded[main] : hasQ;
            self._applyManualGroupExpanded(main, head, !cur);
          }
          return;
        }
        const upBtn = ev.target.closest ? ev.target.closest('.btn-upload-single') : null;
        if (upBtn) {
          const input = upBtn.parentElement ? upBtn.parentElement.querySelector('.team-row-score') : null;
          self.uploadSingleTeamScore(upBtn.getAttribute('data-key'), input ? input.value : '');
          return;
        }
        const delBtn = ev.target.closest ? ev.target.closest('.btn-delete-manual') : null;
        if (delBtn) self.deleteTeamScore(delBtn.getAttribute('data-key'));
      });
      if ($('team-manual-list')) $('team-manual-list').addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          const head = ev.target.closest ? ev.target.closest('.manual-main-head') : null;
          if (head && head.dataset && head.dataset.main) {
            ev.preventDefault();
            const main = head.dataset.main;
            const hasQ = !!normalizeSearchQuery(self.manualTeamSearch || '');
            const cur = self.manualTeamExpanded[main] !== undefined ? !!self.manualTeamExpanded[main] : hasQ;
            self._applyManualGroupExpanded(main, head, !cur);
            return;
          }
        }
        if (ev.key !== 'Enter') return;
        const inp = ev.target.closest ? ev.target.closest('.team-row-score') : null;
        if (!inp) return;
        ev.preventDefault();
        self.uploadSingleTeamScore(inp.getAttribute('data-key'), inp.value);
      });
      $('btn-manual-add-team').addEventListener('click', function () { self.submitManualTeam(); });
      $('manual-team-score').addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); self.submitManualTeam(); }
      });
      $('btn-manual-pool-toggle').addEventListener('click', function () {
        self.manualPoolExpanded = !self.manualPoolExpanded;
        self.renderManualTeamPool();
      });
      $('manual-team-pool').addEventListener('click', function (ev) {
        const btn = ev.target.closest ? ev.target.closest('.manual-pool-char') : null;
        if (!btn) return;
        self.manualPickChar(btn.dataset.name);
      });
      ['manual-slot-1', 'manual-slot-2', 'manual-slot-3'].forEach(function (id) {
        $(id).addEventListener('click', function () {
          const name = this.dataset.name;
          if (name) self.manualUnpickChar(name);
        });
      });
      $('team-table-groups').addEventListener('click', function (ev) {
        const head = ev.target.closest ? ev.target.closest('.team-main-head') : null;
        if (head) {
          const rows = head.parentElement.querySelector('.team-main-rows');
          if (rows) rows.hidden = !rows.hidden;
          return;
        }
        const upBtn = ev.target.closest ? ev.target.closest('.btn-upload-single') : null;
        if (upBtn) {
          const input = upBtn.parentElement ? upBtn.parentElement.querySelector('.team-row-score') : null;
          self.uploadSingleTeamScore(upBtn.getAttribute('data-key'), input ? input.value : '');
          return;
        }
        const weirdBtn = ev.target.closest ? ev.target.closest('.btn-weird-team') : null;
        if (weirdBtn) {
          const key = weirdBtn.getAttribute('data-key');
          const entry = self.model.validTeams.get(key);
          const members = entry ? entry.members.join(' / ') : key.split('|').join(' / ');
          if (typeof window.confirm === 'function' && window.confirm('确定将该队伍标记为猎奇并删除吗？\n队伍：' + members + '\n删除后从预设表移除，AI 不再使用。')) {
            self.markWeirdTeam(key);
          }
        }
      });
      $('team-table-groups').addEventListener('keydown', function (ev) {
        if (ev.key !== 'Enter') return;
        const inp = ev.target.closest ? ev.target.closest('.team-row-score') : null;
        if (!inp) return;
        ev.preventDefault();
        self.uploadSingleTeamScore(inp.getAttribute('data-key'), inp.value);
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
          autoEl.textContent = '模型自动 ' + r1(st.autoScores[idx]) + ' 分' + ((isFinite(v) && v >= 0) ? ' · 已手动覆盖' : '');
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
        const deleted = self.storage.loadDeletedBlacklist();
        deleted[key] = new Date().toISOString();
        self.storage.saveDeletedBlacklist(deleted);
        self.model.setTeamBlacklist(bl);
        self.refreshResultAfterCorrection();
        self.renderReports();
        self.renderScores();
        self.pushBlacklistCloud();
      });
      $('btn-export-blacklist').addEventListener('click', function () { self.exportBlacklist(); });
      $('pool').addEventListener('click', function (ev) {
        const btn = ev.target.closest ? ev.target.closest('.char-btn') : null;
        if (!btn) return;
        self.humanMove(btn.dataset.name);
      });
      $('btn-undo-draft').addEventListener('click', function () { self.undoLastMove(); });
      $('btn-restart-draft').addEventListener('click', function () { self.restartDraft(); });
      $('btn-save-record').addEventListener('click', function () { self.saveCurrentRecord(); });
      $('btn-upload-current-scores').addEventListener('click', function () { self.uploadCurrentScores(); });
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
        } else if (t.classList.contains('rec-name')) {
          const v = String(t.value || '').trim();
          t.value = v;
          self.storage.updateRecord(t.dataset.id, { name: v });
          const item = t.closest ? t.closest('.record-item') : null;
          const nameEl = item ? item.querySelector('.record-title-name') : null;
          let fallback = t.dataset.fallback || '';
          if (!v) {
            fallback = self._fallbackRecordName(t.dataset.id);
            t.dataset.fallback = fallback;
            t.placeholder = fallback;
          }
          if (nameEl) nameEl.textContent = v || fallback;
          self.pushRecordsCloud();
        }
      });
      $('records-list').addEventListener('click', function (ev) {
        const toggleBtn = ev.target.closest ? ev.target.closest('[data-toggle-record]') : null;
        if (toggleBtn) { self.toggleRecordDetail(toggleBtn.getAttribute('data-toggle-record')); return; }
        if (!ev.target.closest || !ev.target.closest('button, input, label, a, select, textarea')) {
          const hit = ev.target.closest('.record-head, .record-body');
          if (hit) {
            const item = hit.closest('.record-item');
            if (item) { self.toggleRecordDetail(item.getAttribute('data-record')); return; }
          }
        }
        const upBtn = ev.target.closest ? ev.target.closest('[data-upload-record]') : null;
        if (upBtn) { self.uploadRecordScores(upBtn.getAttribute('data-upload-record')); return; }
        const btn = ev.target.closest ? ev.target.closest('[data-del]') : null;
        if (!btn) return;
        if (btn.getAttribute('data-confirm') === '1') {
          const delId = btn.getAttribute('data-del');
          self.storage.deleteRecord(delId);
          if (self.expandedRecords) delete self.expandedRecords[delId];
          self.renderRecords();
          self.renderWeights();
          self.pushRecordsCloud();
        } else {
          btn.setAttribute('data-confirm', '1');
          btn.textContent = '再点一次确认删除';
        }
      });
      $('records-list').addEventListener('keydown', function (ev) {
        if (ev.key !== 'Enter' && ev.key !== ' ') return;
        const head = ev.target.closest ? ev.target.closest('.record-head') : null;
        if (!head || (ev.target.closest && ev.target.closest('button, input, label, a'))) return;
        ev.preventDefault();
        const item = head.closest('.record-item');
        if (item) self.toggleRecordDetail(item.getAttribute('data-record'));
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
      if (tab === 'scores') { this.renderScores(); this.renderManualTeamPool(); this.renderManualTeamSlots(); }
      if (tab === 'reports') this.renderReports();
    },

    _resetOnlineState: function (statusText) {
      this._onlineEpoch = (this._onlineEpoch || 0) + 1;
      this._stopOnlinePolling();
      this._clearOnlineSession();
      this.onlineMatch = null;
      this.onlineSeat = null;
      this.onlineSide = null;
      this.onlineApplied = 0;
      this._optimisticPending = false;
      this._gapPending = false;
      this._cancelPending = null;
      this._closeSidePick();
      const sr = $('side-result'); if (sr) { sr.hidden = true; sr.textContent = ''; }
      this._renderOpponentPanel(null);
      const cancel = $('btn-cancel-match');
      if (cancel) cancel.hidden = true;
      const closeBtn = $('btn-close-match');
      if (closeBtn) closeBtn.hidden = true;
      const sel = document.querySelector('input[name="play-mode"]:checked');
      this._syncModeUI(sel ? sel.value : 'human');
      if (typeof statusText === 'string') {
        const status = $('online-status');
        if (status) status.textContent = statusText;
      }
    },

    // ================= 模式入口（human=PVE / pvp=练习模式 / online=PVP / timedpvp=PVP 计时版） =================
    _modeStartText: function (val) {
      if (val === 'pvp') return '开始双人 BP';
      if (val === 'online') return '开始线上对战';
      if (val === 'timedpvp') return '开始限时 PVP';
      return '开始 BP';
    },

    _syncModeUI: function (val) {
      val = (val === 'pvp' || val === 'online' || val === 'timedpvp') ? val : 'human';
      if ($('side-choice')) $('side-choice').style.display = val === 'human' ? '' : 'none';
      if ($('online-choice')) $('online-choice').hidden = val !== 'online';
      if ($('timed-choice')) $('timed-choice').hidden = val !== 'timedpvp';
      if ($('btn-start')) {
        const timedBusy = !!(this.timedMatch && this.mode !== 'timedpvp');
        if (!timedBusy) {
          if (!this.onlineMatch || this.mode === 'online') $('btn-start').disabled = false;
          $('btn-start').textContent = this._modeStartText(val);
        }
      }
      return val;
    },

    _resetSaveUi: function () {
      const saveBtn = $('btn-save-record');
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '保存 BP 记录'; }
      if ($('manual-score-a')) $('manual-score-a').value = '';
      if ($('manual-score-b')) $('manual-score-b').value = '';
      if ($('record-note')) $('record-note').value = '';
      if ($('record-name')) $('record-name').value = '';
    },

    showSetup: function () {
      this._clearPveClock();
      this._resetOnlineState('');
      this._resetTimedState('');
      this._resetSaveUi();
      this.mode = 'human';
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
      this._clearPveClock();
      // 跨模式开启本地对局前，先完整收尾旧 PVP / 旧限时会话（含 playing 房间关闭）
      if (this.onlineMatch || this.onlineTimer) this.cancelMatchmaking();
      if (this.timedMatch || this._timedJoining || this.timedTimer || this.timedClock) this.cancelTimedMatchmaking();
      this._closeSidePick();
      const sr0 = $('side-result'); if (sr0) { sr0.hidden = true; sr0.textContent = ''; }
      this.mode = (mode === 'pvp') ? 'pvp' : 'human';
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
      if ($('record-name')) $('record-name').value = '';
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
      if (this.mode !== 'human') return;
      let guard = 0;
      while (this.draft && !this.draft.finished && guard < 40) {
        const act = this.draft.getNextAction();
        if (!act) break;
        if (act.side !== this.aiSide) break;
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
      if (!this.draft || this.draft.finished) return false;
      if (this.mode === 'online') return this.onlineMove(name);
      if (this.mode === 'timedpvp') return this.timedMove(name);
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

    // ================= 线上双人 BP（自动匹配 + 选边 + 轮询） =================
    _onlineApi: function (path, opts) {
      const base = this.cloud ? this.cloud.baseUrl : DEFAULT_CLOUD;
      const o = Object.assign({ method: 'GET', headers: {} }, opts || {});
      if (o.body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(o.body); }
      const sep = path.indexOf('?') >= 0 ? '&' : '?';
      return fetch(base + path + sep + 't=' + Date.now(), o).then(function (res) {
        return res.text().then(function (txt) {
          let d = null;
          try { d = JSON.parse(txt); } catch (e) { d = null; }
          if (!res.ok) {
            const err = new Error((d && d.error) || txt || ('HTTP ' + res.status));
            err.status = res.status;
            throw err;
          }
          return d;
        });
      });
    },

    _onlinePrefName: function (pref) {
      return pref === 'first' ? '先手' : (pref === 'second' ? '后手' : '');
    },

    _closeSidePick: function () {
      const modal = $('side-pick-modal');
      if (modal) modal.hidden = true;
    },

    _openSidePick: function (m) {
      const modal = $('side-pick-modal');
      if (!modal) return;
      const isTimed = !this.onlineMatch && (this.mode === 'timedpvp' || !!this.timedMatch);
      if (m) {
        if (isTimed) {
          this.timedMatch = m;
          if (m.seat) this.timedSeat = m.seat;
        } else {
          this.onlineMatch = m;
          if (m.seat) this.onlineSeat = m.seat;
        }
      }
      const cur = isTimed ? (this.timedMatch || m || {}) : (this.onlineMatch || m || {});
      const seat = isTimed ? (this.timedSeat || cur.seat) : (this.onlineSeat || cur.seat);
      const myPref = seat === 'A' ? cur.prefA : cur.prefB;
      const bf = $('btn-pick-first'), bs = $('btn-pick-second'), st = $('side-pick-status');
      if (bf) { bf.disabled = !!myPref; bf.classList.toggle('selected', myPref === 'first'); }
      if (bs) { bs.disabled = !!myPref; bs.classList.toggle('selected', myPref === 'second'); }
      if (st) {
        if (myPref) st.textContent = '你已选择' + this._onlinePrefName(myPref) + '，等待对方选边…';
        else st.textContent = '请选择先手或后手（选择相同则各掷 1~100 骰子，点数大的后手）';
      }
      const cancel = $('btn-side-cancel');
      if (cancel) { cancel.hidden = false; cancel.disabled = false; }
      modal.hidden = false;
    },

    _renderSideResult: function (m) {
      const el = $('side-result');
      if (!el) return;
      const isTimed = !this.onlineMatch && (this.mode === 'timedpvp' || !!this.timedMatch);
      if ((this.mode !== 'online' && !isTimed) || !m || !m.sideOfA || !m.sideOfB) {
        el.hidden = true; el.textContent = ''; return;
      }
      const seat = isTimed ? (this.timedSeat || m.seat || 'A') : (this.onlineSeat || m.seat || 'A');
      const myPref = seat === 'A' ? m.prefA : m.prefB;
      const oppPref = seat === 'A' ? m.prefB : m.prefA;
      const mySide = seat === 'A' ? m.sideOfA : m.sideOfB;
      let txt = '选边结果：';
      if (myPref && oppPref) {
        const same = myPref === oppPref;
        txt += '你选' + this._onlinePrefName(myPref) + '，对方选' + this._onlinePrefName(oppPref);
        if (same && m.diceA != null && m.diceB != null) {
          const myDice = seat === 'A' ? m.diceA : m.diceB;
          const oppDice = seat === 'A' ? m.diceB : m.diceA;
          txt += ' → 掷骰子：你 ' + myDice + ' / 对方 ' + oppDice;
        } else {
          txt += ' → 直接分边';
        }
        txt += ' → 你' + (mySide === 'A' ? '先手（A）' : '后手（B）');
      } else if (myPref) {
        txt += '你选' + this._onlinePrefName(myPref) + '，等待对方选边…';
      } else {
        txt = '等待选边结果…';
      }
      el.textContent = txt;
      el.hidden = false;
    },

    chooseSidePref: function (pref) {
      const self = this;
      if (this.timedMatch && !this.onlineMatch) { this._chooseTimedSidePref(pref); return; }
      if (!this.onlineMatch || !this.onlineMatch.id) return;
      const seat = this.onlineSeat || this.onlineMatch.seat;
      if (!seat) return;
      const bf = $('btn-pick-first'), bs = $('btn-pick-second'), st = $('side-pick-status');
      const cancel = $('btn-side-cancel');
      if (bf) bf.disabled = true;
      if (bs) bs.disabled = true;
      if (cancel) cancel.disabled = true;
      if (st) st.textContent = '正在提交选边…';
      const epoch = this._onlineEpoch || 0;
      const mid = this.onlineMatch.id;
      this._onlineApi('/api/match/' + mid + '/pref', { method: 'POST', body: { seat: seat, pref: pref } }).then(function (m) {
        if (!self.onlineMatch || self._onlineEpoch !== epoch || !m) return;
        self.onlineMatch = m;
        if (m.seat) self.onlineSeat = m.seat;
        if (m.side) self.onlineSide = m.side;
        self._saveOnlineSession(m.id, self.onlineSeat, self.onlineSide);
        if (cancel) cancel.disabled = false;
        if (m.phase === 'playing' || m.phase === 'finished' || (m.sideOfA && m.sideOfB)) {
          self._closeSidePick();
          self._renderSideResult(m);
          if (self.mode !== 'online' || !self.draft || self.onlineSide !== m.side) self._beginOnlineGame(m);
        } else {
          self._openSidePick(m);
          if (st) st.textContent = '等待对方选边…';
        }
      }).catch(function (e) {
        if (!self.onlineMatch) return;
        if (st) st.textContent = '提交选边失败：' + e.message;
        if (bf && bs) {
          const cur = self.onlineSeat === 'A' ? self.onlineMatch.prefA : self.onlineMatch.prefB;
          if (!cur) { bf.disabled = false; bs.disabled = false; }
        }
        if (cancel) cancel.disabled = false;
      });
    },

    joinOnlineMatch: function () {
      this._clearPveClock();
      const self = this;
      const status = $('online-status');
      const btn = $('btn-start');
      if (this.onlineMatch) { if (status) status.textContent = '你已经在匹配/对局中了。'; return; }
      if (this.timedMatch || this._timedJoining || this.timedTimer || this.timedClock) this.cancelTimedMatchmaking();
      if (btn) { btn.disabled = true; btn.textContent = '匹配中…'; }
      const prof = this._saveProfileFromUI();
      const epoch = this._onlineEpoch = (this._onlineEpoch || 0) + 1;
      const pending = this._cancelPending;
      this._cancelPending = null;
      // 等上一次取消请求落地（最多 1.5s，避免网络慢时一直卡在匹配中），防止取消晚于本次加入到达服务器
      new Promise(function (resolve) {
        let done = false;
        const fin = function () { if (done) return; done = true; resolve(); };
        const timer = setTimeout(fin, 1500);
        if (pending && typeof pending.then === 'function') {
          pending.then(function () { clearTimeout(timer); fin(); }, function () { clearTimeout(timer); fin(); });
        } else { clearTimeout(timer); fin(); }
      }).then(function () {
        if (self._onlineEpoch !== epoch) return null; // 等待期间又被取消/新一轮匹配取代
        return self._onlineApi('/api/match/join', { method: 'POST', body: { clientId: self._clientId(), name: prof.name, avatar: prof.avatar } });
      }).then(function (m) {
        if (!m || self._onlineEpoch !== epoch) return; // 丢弃过期响应（期间已取消）
        self.onlineMatch = m;
        self.onlineSeat = m.seat || 'A';
        self.onlineSide = m.side || null;
        self.onlineApplied = 0;
        self._saveOnlineSession(m.id, self.onlineSeat, self.onlineSide);
        const phase = m.phase || (!m.players || !m.players.B ? 'waiting' : (m.sideOfA ? 'playing' : 'picking'));
        if (phase === 'waiting' || !m.players || !m.players.B) {
          if (status) status.textContent = '正在寻找对手中…（你已进入房间，等待对方加入）';
          const cancel = $('btn-cancel-match');
          if (cancel) cancel.hidden = false;
          self._startOnlinePolling();
        } else if (phase === 'picking') {
          if (status) status.textContent = '双方已匹配，请选择先手/后手。';
          self._openSidePick(m);
          self._startOnlinePolling();
        } else {
          if (status) status.textContent = '已匹配，进入对局。';
          self._beginOnlineGame(m);
        }
      }).catch(function (e) {
        if (self._onlineEpoch !== epoch) return;
        if (btn) { btn.disabled = false; btn.textContent = '开始线上对战'; }
        if (status) status.textContent = '加入失败：' + e.message;
      });
    },

    // 每台设备/浏览器的唯一标识（localStorage 持久化），用于防止自己和自己对战 + 账号身份
    _clientId: function () {
      let id = null;
      try { id = localStorage.getItem('bp_client_id'); } catch (e) {}
      if (!id) {
        id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
        try { localStorage.setItem('bp_client_id', id); } catch (e) {}
      }
      return id;
    },

    // ---- 用户资料（昵称/头像），localStorage 持久化，版本更新不丢 ----
    _profile: function () {
      let p = null;
      try { p = JSON.parse(localStorage.getItem('bp_profile')); } catch (e) {}
      if (!p || typeof p !== 'object') p = {};
      return { name: p.name || '', avatar: p.avatar || '' };
    },
    _saveProfile: function (p) {
      try { localStorage.setItem('bp_profile', JSON.stringify({ name: p.name || '', avatar: p.avatar || '' })); } catch (e) {}
    },
    _saveProfileFromUI: function () {
      const name = ($('profile-name') && $('profile-name').value || '').trim();
      const avatar = this._avatarData || this._profile().avatar || '';
      const p = { name: name, avatar: avatar };
      this._saveProfile(p);
      this._refreshLoginUI();
      return p;
    },
    _loadProfileUI: function () {
      const p = this._profile();
      this._avatarData = p.avatar || '';
      if ($('profile-name')) $('profile-name').value = p.name;
      this._refreshLoginUI();
    },
    _refreshLoginUI: function () {
      const p = this._profile();
      const src = p.avatar || 'assets/catgirl1.png';
      if ($('login-avatar')) $('login-avatar').src = src;
      if ($('avatar-preview')) $('avatar-preview').src = this._avatarData || 'assets/catgirl1.png';
      if ($('login-name')) $('login-name').textContent = p.name || '未登录';
    },
    _openLoginModal: function () {
      const p = this._profile();
      this._avatarData = p.avatar || '';
      if ($('profile-name')) $('profile-name').value = p.name;
      if ($('avatar-preview')) $('avatar-preview').src = p.avatar || 'assets/catgirl1.png';
      if ($('profile-status')) $('profile-status').textContent = '';
      if ($('login-modal')) $('login-modal').hidden = false;
    },
    _closeLoginModal: function () {
      if ($('login-modal')) $('login-modal').hidden = true;
    },
    _handleAvatarFile: function (file) {
      const self = this;
      if (!file || !file.type || file.type.indexOf('image/') !== 0) return;
      const reader = new FileReader();
      reader.onload = function (e) {
        const img = new Image();
        img.onload = function () {
          const size = 128;
          const canvas = document.createElement('canvas');
          canvas.width = size; canvas.height = size;
          const ctx = canvas.getContext('2d');
          const scale = Math.max(size / img.width, size / img.height);
          const w = img.width * scale, h = img.height * scale;
          ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
          self._avatarData = canvas.toDataURL('image/png');
          if ($('avatar-preview')) $('avatar-preview').src = self._avatarData;
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    },
    _renderOpponentPanel: function (profile) {
      const el = $('opponent-panel');
      if (!el) return;
      if (!profile) { el.hidden = true; el.innerHTML = ''; return; }
      const total = (profile.wins || 0) + (profile.losses || 0);
      const rate = total ? Math.round((profile.wins || 0) * 100 / total) : 0;
      const src = profile.avatar || 'assets/catgirl1.png';
      el.hidden = false;
      el.innerHTML = '<span class="opp-label">对手</span>' +
        '<img class="opp-avatar" src="' + esc(src) + '" alt="" />' +
        '<span class="opp-name">' + esc(profile.name || '玩家') + '</span>' +
        '<span class="opp-stat">' + (profile.wins || 0) + ' 胜 ' + (profile.losses || 0) + ' 负 · 胜率 ' + rate + '%</span>';
    },
    _saveOnlineSession: function (id, seat, side) {
      try { localStorage.setItem('bp_online_match', JSON.stringify({ id: id, seat: seat, side: side, clientId: this._clientId() })); } catch (e) {}
    },
    _clearOnlineSession: function () {
      try { localStorage.removeItem('bp_online_match'); } catch (e) {}
    },
    // 刷新/关闭标签页后重连：localStorage 记住了房间号 + side，用 clientId 向服务器确认并恢复
    _tryReconnectOnline: function () {
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem('bp_online_match')); } catch (e) {}
      if (!saved || !saved.id) return;
      this._onlineEpoch = (this._onlineEpoch || 0) + 1;
      this.onlineMatch = { id: saved.id };
      this.onlineSeat = saved.seat || null;
      this.onlineSide = saved.side || null;
      this.onlineApplied = 0;
      const status = $('online-status');
      if (status) status.textContent = '正在重连对局…';
      this._startOnlinePolling();
    },
    cancelMatchmaking: function () {
      if (this.timedMatch && !this.onlineMatch) { this.cancelTimedMatchmaking(); return; }
      const roomId = this.onlineMatch && this.onlineMatch.id;
      // 会话代次 +1：让所有在途的加入/轮询回调失效，否则旧轮询响应回来会把 onlineMatch 写回，
      // 之后再点「开始线上对战」会命中「你已经在匹配/对局中了」而无任何反应
      this._onlineEpoch = (this._onlineEpoch || 0) + 1;
      this._stopOnlinePolling();
      this._clearOnlineSession();
      this.onlineMatch = null;
      this.onlineSeat = null;
      this.onlineSide = null;
      this.onlineApplied = 0;
      this._optimisticPending = false;
      this._gapPending = false;
      this._closeSidePick();
      const sr = $('side-result'); if (sr) { sr.hidden = true; sr.textContent = ''; }
      const btn = $('btn-start');
      if (btn) { btn.disabled = false; btn.textContent = '开始线上对战'; }
      const cancel = $('btn-cancel-match');
      if (cancel) cancel.hidden = true;
      const status = $('online-status');
      if (status) status.textContent = '已取消匹配。';
      // 通知服务器移除仍在等待的房间，避免「幽灵房间」把后来加入的玩家匹配进来
      if (roomId) {
        const self = this;
        this._cancelPending = this._onlineApi('/api/match/cancel', { method: 'POST', body: { id: roomId, clientId: this._clientId() } })
          .then(function (res) {
            if (res && res.cancelled === false) {
              // 对手恰好已加入：强制解散该房间，避免对手卡在幽灵房间
              const st = $('online-status');
              if (st) st.textContent = '取消时对手已加入，已解散并关闭该房间。';
              return self._onlineApi('/api/match/' + roomId + '/close', { method: 'POST' }).catch(function () {});
            }
          })
          .catch(function () { /* 取消失败不影响本地退出队列；服务器房间会按掉线 TTL 自动清理 */ });
      }
    },
    forceCloseMatch: function () {
      if (this.timedMatch && !this.onlineMatch) { this.forceCloseTimedMatch(); return; }
      const self = this;
      if (!this.onlineMatch) return;
      if (!window.confirm('确定要强制关闭本局吗？双方都会退出。')) return;
      const mid = this.onlineMatch.id;
      this._onlineApi('/api/match/' + mid + '/close', { method: 'POST' }).then(function () {
        self.showSetup();
        const status = $('online-status');
        if (status) status.textContent = '已关闭本局。';
      }).catch(function (e) {
        const msg = '关闭失败：' + e.message;
        const status = $('online-status');
        if (status) status.textContent = msg;
        const st = $('save-status');
        if (st) st.textContent = msg;
      });
    },

    _beginOnlineGame: function (match) {
      if (this.timedMatch || this.timedTimer || this._timedJoining) this.cancelTimedMatchmaking();
      if (match) {
        this.onlineMatch = match;
        if (match.seat) this.onlineSeat = match.seat;
        if (match.side) this.onlineSide = match.side;
      }
      this._closeSidePick();
      this.mode = 'online';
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
      const closeBtn = $('btn-close-match');
      if (closeBtn) closeBtn.hidden = false;
      this._resetSaveUi();
      if ($('save-status')) $('save-status').textContent = '';
      const opp = (this.onlineSeat === 'A' ? this.onlineMatch.profileB : this.onlineMatch.profileA);
      this._renderOpponentPanel(opp);
      this._renderSideResult(this.onlineMatch);
      this.renderDraft();
      this._startOnlinePolling();
    },

    _startOnlinePolling: function () {
      const self = this;
      if (this.onlineTimer) clearInterval(this.onlineTimer);
      this.onlineTimer = setInterval(function () { self._pollOnlineMatch(); }, 1200);
      this._pollOnlineMatch();
    },

    _stopOnlinePolling: function () {
      if (this.onlineTimer) { clearInterval(this.onlineTimer); this.onlineTimer = null; }
    },

    // 以服务器 moves 为准同步本地 draft：撤回/重开（数量变少）或最后一手变了就整体重建，否则只追加
    _rebuildDraftFrom: function (m) {
      this.draft = new Rules.DraftState();
      this.onlineApplied = 0;
      const moves = (m && m.moves) || [];
      while (this.onlineApplied < moves.length) {
        this.draft.apply(moves[this.onlineApplied].name);
        this.onlineApplied++;
      }
    },
    _resyncOnlineDraft: function (m) {
      // 有未确认的乐观落子在途：别用旧服务器状态覆盖本地（等 POST 回来再对齐）
      if (this._optimisticPending) { this.onlineMatch = m; return; }
      const serverCount = m.moves.length;
      if (serverCount < this.onlineApplied) {
        // 本地比服务器多子：先容忍一轮（过期轮询快照下一轮会自愈），下一轮仍少子才重建（真撤回/重开/被拒）
        if (!this._gapPending) {
          this._gapPending = true;
          this.onlineMatch = m;
          return;
        }
        this._gapPending = false;
        this._rebuildDraftFrom(m);
        return;
      }
      this._gapPending = false;
      const lastRemote = serverCount ? m.moves[serverCount - 1].name : null;
      const lastLocal = this.draft.history.length ? this.draft.history[this.draft.history.length - 1].name : null;
      const replaced = serverCount === this.onlineApplied && lastRemote && lastLocal && lastRemote !== lastLocal;
      if (replaced) {
        this._rebuildDraftFrom(m);
      }
      while (this.onlineApplied < serverCount) {
        this.draft.apply(m.moves[this.onlineApplied].name);
        this.onlineApplied++;
      }
    },

    _pollOnlineMatch: function () {
      const self = this;
      if (!this.onlineMatch) return;
      const epoch = this._onlineEpoch || 0;
      const matchId = this.onlineMatch.id;
      const q = '?clientId=' + encodeURIComponent(this._clientId()) + '&side=' + (this.onlineSide || 'A');
      this._onlineApi('/api/match/' + matchId + q).then(function (m) {
        if (self._onlineEpoch !== epoch) return; // 已取消/已关闭/已开始新一轮匹配：丢弃过期轮询
        self.onlineMatch = m;
        if (m.seat) self.onlineSeat = m.seat;
        if (m.side) self.onlineSide = m.side;  // 服务器确认最终游戏 side（选边结束后才有）
        const opp = (self.onlineSeat || m.seat) === 'A' ? m.profileB : m.profileA;
        self._renderOpponentPanel(opp);
        const phase = m.phase || (!m.players || !m.players.B ? 'waiting' : (m.sideOfA ? 'playing' : 'picking'));
        if (phase === 'waiting' || !m.players || !m.players.B) {
          const status = $('online-status');
          if (status) status.textContent = '正在寻找对手中…（已进入房间，等待对方加入）';
          const cancel = $('btn-cancel-match');
          if (cancel) cancel.hidden = false;
          return;
        }
        if (phase === 'picking') {
          self._openSidePick(m);
          return;
        }
        self._closeSidePick();
        self._renderSideResult(m);
        if (self.mode !== 'online' || !self.draft || !self.onlineSide) { self._beginOnlineGame(m); return; }
        self._resyncOnlineDraft(m);
        if (m.finished || self.draft.finished) { self._stopOnlinePolling(); self.finishGame(); return; }
        self.renderDraft();
      }).catch(function (e) {
        if (self._onlineEpoch !== epoch) return;
        if (e && (e.status === 404 || (e.message && e.message.indexOf('404') >= 0))) {
          const wasOnline = self.mode === 'online';
          if (wasOnline) {
            self.showSetup();
            self._resetOnlineState('房间已解散（对方离开了）。');
          } else {
            self._resetOnlineState('房间已解散（对方离开了）。');
          }
        }
      });
    },

    onlineMove: function (name) {
      const self = this;
      if (!this.onlineMatch) return false;
      const act = this.draft.getNextAction();
      if (!act || act.side !== this.onlineSide) return false;
      if (!this.draft.isValidMove(name)) return false;
      // 乐观更新：本地立即生效（消除网络延迟的卡顿），后台同步服务器
      this.draft.apply(name);
      this.onlineApplied++;
      this._optimisticPending = true;
      this.renderDraft();
      this._onlineApi('/api/match/' + this.onlineMatch.id + '/move', { method: 'POST', body: { side: this.onlineSide, name: name } }).then(function (m) {
        self.onlineMatch = m;
        self._optimisticPending = false;
        if (self.onlineApplied !== m.moves.length) self._rebuildDraftFrom(m);  // 以服务器为准对齐
        if (m.finished || self.draft.finished) { self._stopOnlinePolling(); self.finishGame(); }
        else self.renderDraft();
      }).catch(function (e) {
        self._optimisticPending = false;
        // 服务器没接受：回滚到服务器状态
        self._rebuildDraftFrom(self.onlineMatch || { moves: [] });
        self.renderDraft();
        self._pollOnlineMatch();
        const st = $('save-status');
        if (st) st.textContent = '落子失败：' + e.message;
      });
      return true;
    },

    // ================= 限时 PVP（PVP 计时版：/api/timed/*，与旧 online 完全隔离） =================
    // 关键约定：
    //  - 服务器 moves 是唯一权威；本地 draft 在成功响应/轮询/resync 时按 moves 对齐（失败回滚）。
    //  - 倒计时只用服务器返回的相对 remainingMs 建立本地基准（performance.now()），不依赖服务器/本机时钟差；
    //    同一 timer.seq 的轮询只校正剩余时间，不重置满时长；新 seq（落子/撤回/重开/自动落子）才换新基准。
    //  - 客户端绝不本地判超时落子或判负；到 0 只禁用角色池并等待服务器 auto 落子。
    _timedNow: function () {
      return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    },

    _timedRemainingMs: function () {
      if (!this.timedClock) return 0;
      const elapsed = this._timedNow() - this.timedClock.baseAt;
      return Math.max(0, this.timedClock.baseRemainingMs - elapsed);
    },

    _timedApi: function (path, opts) {
      const base = this.cloud ? this.cloud.baseUrl : DEFAULT_CLOUD;
      const o = Object.assign({ method: 'GET', headers: {} }, opts || {});
      if (o.body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(o.body); }
      const sep = path.indexOf('?') >= 0 ? '&' : '?';
      return fetch(base + path + sep + 't=' + Date.now(), o).then(function (res) {
        return res.text().then(function (txt) {
          let d = null;
          try { d = JSON.parse(txt); } catch (e) { d = null; }
          if (!res.ok) {
            const err = new Error((d && d.error) || txt || ('HTTP ' + res.status));
            err.status = res.status;
            throw err;
          }
          return d;
        });
      });
    },

    _deriveTimedSide: function (m) {
      const seat = this.timedSeat || (m && m.seat) || null;
      if (m && seat === 'A' && m.sideOfA) return m.sideOfA;
      if (m && seat === 'B' && m.sideOfB) return m.sideOfB;
      if (m && m.side) return m.side;
      return this.timedSide || seat;
    },

    _saveTimedSession: function (id, seat, side) {
      if (!id) return;
      const key = id + '|' + (seat || '') + '|' + (side || '');
      if (this._timedSessionKey === key) return;
      this._timedSessionKey = key;
      try { localStorage.setItem('bp_timed_match', JSON.stringify({ id: id, seat: seat || null, side: side || null, clientId: this._clientId() })); } catch (e) {}
    },

    _clearTimedSession: function () {
      this._timedSessionKey = '';
      try { localStorage.removeItem('bp_timed_match'); } catch (e) {}
    },

    // 入口：选中 timedpvp 点「开始限时 PVP」→ /api/timed/join（同 clientId 重连由服务端判定）
    startTimedPvp: function () {
      this._clearPveClock();
      const self = this;
      const status = $('timed-status');
      const btn = $('btn-start');
      const cancel = $('btn-cancel-timed-match');
      if (this.timedMatch) { if (status) status.textContent = '你已经在匹配/对局中了。'; return; }
      if (this.onlineMatch || this.onlineTimer) this.cancelMatchmaking();
      if (btn) { btn.disabled = true; btn.textContent = '匹配中…'; }
      if (cancel) cancel.hidden = true;
      const prof = this._saveProfileFromUI();
      const epoch = this.timedEpoch = (this.timedEpoch || 0) + 1;
      const pending = this._timedCancelPending;
      this._timedCancelPending = null;
      this._timedJoining = true;
      // 与旧 online 一致：等上一次取消请求落地再 join，避免取消/加入乱序
      new Promise(function (resolve) {
        let done = false;
        const fin = function () { if (done) return; done = true; resolve(); };
        const timer = setTimeout(fin, 1500);
        if (pending && typeof pending.then === 'function') {
          pending.then(function () { clearTimeout(timer); fin(); }, function () { clearTimeout(timer); fin(); });
        } else { clearTimeout(timer); fin(); }
      }).then(function () {
        if (self.timedEpoch !== epoch) return null;
        return self._timedApi('/api/timed/join', { method: 'POST', body: { clientId: self._clientId(), name: prof.name, avatar: prof.avatar } });
      }).then(function (m) {
        if (!m || self.timedEpoch !== epoch) {
          // join 在取消之后才返回：清理本次旧请求产生的房间；但若它其实是当前新房间/新 join 正在复用，不要误取消
          const curId = self.timedMatch && self.timedMatch.id;
          if (m && m.id && !self._timedJoining && !(curId && curId === m.id)) {
            self._timedApi('/api/timed/cancel', { method: 'POST', body: { id: m.id, clientId: self._clientId() } }).catch(function () {});
          }
          return;
        }
        self._applyTimedJoinResult(m);
      }).catch(function (e) {
        if (self.timedEpoch !== epoch) return;
        self._timedJoining = false;
        if (btn) { btn.disabled = false; btn.textContent = '开始限时 PVP'; }
        if (cancel) cancel.hidden = true;
        if (status) status.textContent = '加入失败：' + String((e && e.message) || e).replace(/^error:\s*/, '');
      });
    },

    _applyTimedJoinResult: function (m) {
      this._timedJoining = false;
      this.timedMatch = m;
      this.timedSeat = m.seat || 'A';
      const side = this._deriveTimedSide(m);
      if (side) this.timedSide = side;
      this._timedStarted = false;
      this._timedFinishing = false;
      this.timedPending = false;
      this.timedApplied = 0;
      this._saveTimedSession(m.id, this.timedSeat, this.timedSide);
      const phase = m.phase || (!m.players || !m.players.B ? 'waiting' : (m.sideOfA ? 'playing' : 'picking'));
      const status = $('timed-status');
      const cancel = $('btn-cancel-timed-match');
      if (phase === 'waiting' || !m.players || !m.players.B) {
        if (status) status.textContent = '正在寻找对手中…（你已进入房间，等待对方加入）';
        if (cancel) cancel.hidden = false;
        this._clearTimedClock();
        this._scheduleTimedPoll();
      } else if (phase === 'picking') {
        if (status) status.textContent = '双方已匹配，请选择先手/后手。';
        if (cancel) cancel.hidden = true;
        this._clearTimedClock();
        this._openSidePick(m);
        this._scheduleTimedPoll();
      } else {
        if (status) status.textContent = '已匹配，进入对局。';
        if (cancel) cancel.hidden = true;
        this._beginTimedGame(m);
      }
    },

    _chooseTimedSidePref: function (pref) {
      const self = this;
      if (!this.timedMatch || !this.timedMatch.id) return;
      const seat = this.timedSeat || this.timedMatch.seat;
      if (!seat) return;
      const bf = $('btn-pick-first'), bs = $('btn-pick-second'), st = $('side-pick-status');
      const cancel = $('btn-side-cancel');
      if (bf) bf.disabled = true;
      if (bs) bs.disabled = true;
      if (cancel) cancel.disabled = true;
      if (st) st.textContent = '正在提交选边…';
      const epoch = this.timedEpoch || 0;
      const mid = this.timedMatch.id;
      this._timedApi('/api/timed/' + mid + '/pref', { method: 'POST', body: { seat: seat, pref: pref } }).then(function (m) {
        if (self.timedEpoch !== epoch || !self.timedMatch || self.timedMatch.id !== mid || !m) return;
        if (cancel) cancel.disabled = false;
        if (self._timedStateIsStale(m)) { self._scheduleTimedPoll(); return; }
        self._applyTimedState(m);
        self._scheduleTimedPoll();
      }).catch(function (e) {
        if (self.timedEpoch !== epoch || !self.timedMatch || self.timedMatch.id !== mid) return;
        if (cancel) cancel.disabled = false;
        if (st) st.textContent = '提交选边失败：' + String((e && e.message) || e).replace(/^error:\s*/, '');
        const cur = self.timedSeat === 'A' ? self.timedMatch.prefA : self.timedMatch.prefB;
        if (!cur) {
          const bf2 = $('btn-pick-first'), bs2 = $('btn-pick-second');
          if (bf2) bf2.disabled = false;
          if (bs2) bs2.disabled = false;
        }
      });
    },

    _beginTimedGame: function (m) {
      if (this.onlineMatch || this.onlineTimer) this.cancelMatchmaking();
      if (m) {
        this.timedMatch = m;
        if (m.seat) this.timedSeat = m.seat;
        const side = this._deriveTimedSide(m);
        if (side) this.timedSide = side;
      }
      this._closeSidePick();
      this.mode = 'timedpvp';
      this._timedStarted = true;
      this._timedFinishing = false;
      this.timedPending = false;
      this._timedPolling = false;
      this._timedMoveFlags = null;
      this.draft = new Rules.DraftState();
      this.timedApplied = 0;
      this._syncTimedDraft(this.timedMatch || { moves: [] });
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
      const closeBtn = $('btn-close-match');
      if (closeBtn) closeBtn.hidden = false;
      const cancel = $('btn-cancel-timed-match');
      if (cancel) cancel.hidden = true;
      this._resetSaveUi();
      if ($('save-status')) $('save-status').textContent = '';
      const opp = this.timedSeat === 'A' ? (this.timedMatch && this.timedMatch.profileB) : (this.timedMatch && this.timedMatch.profileA);
      this._renderOpponentPanel(opp);
      this._renderSideResult(this.timedMatch);
      this._saveTimedSession(this.timedMatch && this.timedMatch.id, this.timedSeat, this.timedSide);
      this._acceptTimedTimer(this.timedMatch, (this.timedMatch && this.timedMatch.phase) || 'playing');
      if (this.timedMatch && (this.timedMatch.finished || this.draft.finished)) { this._maybeFinishTimed(); return; }
      this.renderDraft();
      this._scheduleTimedPoll();
    },

    // 以服务器 moves 为准对齐本地 draft（追加/重建；数量变少或同名步不同则整体重建）
    _syncTimedDraft: function (m) {
      const moves = (m && m.moves) || [];
      const hist = (this.draft && this.draft.history) || [];
      let same = hist.length === moves.length;
      if (same) {
        for (let i = 0; i < moves.length; i++) {
          if (!hist[i] || hist[i].name !== moves[i].name) { same = false; break; }
        }
      }
      if (!same) {
        this.draft = new Rules.DraftState();
        for (let i = 0; i < moves.length; i++) this.draft.apply(moves[i].name);
      }
      this.timedApplied = this.draft.history.length;
    },

    // 只接受服务器 timer：新 seq/stepIndex 建立新基准；同 seq 只校正 remainingMs（不重置满时长）
    _acceptTimedTimer: function (m, phase) {
      phase = phase || (m && m.phase) || '';
      const playing = !!(m && phase === 'playing' && !m.finished);
      if (!playing) { this._clearTimedClock(); return; }
      const t = m.timer;
      if (!t) return;
      const c = this.timedClock;
      const fresh = !c || c.seq !== t.seq || c.stepIndex !== t.stepIndex;
      if (t.seq > (this.timedSeq || 0)) this.timedSeq = t.seq;
      const now = this._timedNow();
      const serverRem = Math.max(0, Number(t.remainingMs) || 0);
      if (fresh) {
        this.timedClock = {
          seq: t.seq,
          stepIndex: t.stepIndex,
          durationMs: t.durationMs || 60000,
          graceMs: t.graceMs != null ? t.graceMs : 1000,
          baseRemainingMs: serverRem,
          baseAt: now,
          expired: false
        };
      } else {
        // 同 seq 只用服务器值校正，且不得让延迟到达的旧快照把已归零的倒计时“复活”
        const localRem = this._timedRemainingMs();
        const use = Math.min(localRem, serverRem);
        c.durationMs = t.durationMs || c.durationMs;
        c.graceMs = t.graceMs != null ? t.graceMs : c.graceMs;
        c.baseRemainingMs = use;
        c.baseAt = now;
        if (use <= 0) c.expired = true;
      }
      this._ensureTimedTick();
      this._renderTimedTimer();
    },

    _clearTimedClock: function () {
      this._stopTimedTick();
      this.timedClock = null;
      this._renderTimedTimer();
    },

    _ensureTimedTick: function () {
      const self = this;
      if (this.timedTickTimer) return;
      this.timedTickTimer = setInterval(function () { self._renderTimedTimer(); }, 100);
    },

    _stopTimedTick: function () {
      if (this.timedTickTimer) { clearInterval(this.timedTickTimer); this.timedTickTimer = null; }
    },

    _onTimedExpired: function () {
      // 到 0：只禁用角色池并提示，绝不本地落子/判负；等服务器 auto 落子经轮询推进
      const btns = this._poolButtons || [];
      for (let i = 0; i < btns.length; i++) { try { btns[i].btn.disabled = true; } catch (e) {} }
      const all = document.querySelectorAll('#pool .char-btn');
      for (let i = 0; i < all.length; i++) { try { all[i].disabled = true; } catch (e) {} }
      const hint = $('pool-hint');
      if (hint) hint.textContent = '时间到，等待自动落子…';
      const turn = $('status-turn');
      if (turn) turn.textContent = '时间到，等待自动落子…';
      this._updateDraftSideButtons();
    },

    _renderTimedTimer: function () {
      const el = $('timed-timer');
      if (!el) return;
      const clock = this.timedClock;
      const show = this.mode === 'timedpvp' && !!this.draft && !this.draft.finished && !!this.timedMatch &&
        !this.timedMatch.finished && !!clock && this.timedMatch.phase === 'playing';
      if (!show) {
        if (!el.hidden) el.hidden = true;
        el.classList.remove('warn', 'danger', 'expired');
        el.removeAttribute('data-remaining-ms');
        el.removeAttribute('data-seq');
        el.removeAttribute('data-urgent');
        return;
      }
      const remaining = this._timedRemainingMs();
      const sec = Math.ceil(remaining / 1000);
      const expired = remaining <= 0;
      const urgent = remaining <= 5000;
      const txt = expired ? '时间到，等待自动落子…' : ('剩余 ' + sec + ' 秒');
      const textEl = $('timed-timer-text');
      if (textEl) { if (textEl.textContent !== txt) textEl.textContent = txt; }
      else if (el.textContent !== txt) el.textContent = txt;
      el.hidden = false;
      el.classList.toggle('warn', urgent);
      el.classList.toggle('danger', urgent);
      el.classList.toggle('expired', expired);
      el.setAttribute('data-remaining-ms', String(Math.round(remaining)));
      el.setAttribute('data-seq', String(clock.seq));
      if (urgent) el.setAttribute('data-urgent', '1'); else el.removeAttribute('data-urgent');
      if (expired && !clock.expired) {
        clock.expired = true;
        this._onTimedExpired();
      }
    },

    // ================= PVE 训练计时（每步 60 秒倒计时，仅计时，超时不处罚） =================
    _pveNow: function () {
      return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    },

    _pveRemainingMs: function () {
      const c = this.pveClock;
      if (!c) return 0;
      return c.durationMs - (this._pveNow() - c.startedAt);
    },

    _ensurePveTick: function () {
      const self = this;
      if (this.pveTimer) return;
      this.pveTimer = setInterval(function () { self._renderPveTimer(); }, 100);
    },

    _stopPveTick: function () {
      if (this.pveTimer) { clearInterval(this.pveTimer); this.pveTimer = null; }
    },

    _startPveClock: function (actionIndex) {
      this._stopPveTick();
      this.pveClock = { actionIndex: actionIndex, durationMs: PVE_TURN_MS, startedAt: this._pveNow() };
      this._ensurePveTick();
      this._renderPveTimer();
    },

    _clearPveClock: function () {
      this._stopPveTick();
      this.pveClock = null;
      this._renderPveTimer();
    },

    // 每次渲染只对齐当前人类行动步：同一 actionIndex 不重置计时；新人类回合才开始新 60 秒
    _syncPveTimer: function (act) {
      if (this.mode !== 'human' || !this.draft || this.draft.finished || !act || act.side !== this.humanSide) {
        if (this.pveClock || this.pveTimer) this._clearPveClock();
        else this._renderPveTimer();
        return;
      }
      if (!this.pveClock || this.pveClock.actionIndex !== act.actionIndex) {
        this._startPveClock(act.actionIndex);
      } else {
        this._renderPveTimer();
      }
    },

    _renderPveTimer: function () {
      const el = $('pve-timer');
      if (!el) return;
      const clock = this.pveClock;
      const act = (this.draft && !this.draft.finished) ? this.draft.getNextAction() : null;
      const show = this.mode === 'human' && !!clock && !!act && act.side === this.humanSide && clock.actionIndex === act.actionIndex;
      if (!show) {
        if (!el.hidden) el.hidden = true;
        el.classList.remove('warn', 'danger', 'expired');
        el.removeAttribute('data-remaining-ms');
        el.removeAttribute('data-overtime-ms');
        el.removeAttribute('data-step-index');
        el.removeAttribute('data-urgent');
        return;
      }
      const remaining = this._pveRemainingMs();
      const overtime = remaining <= 0;
      const urgent = !overtime && remaining <= 5000;
      const txt = overtime
        ? ('超时 +' + Math.floor(-remaining / 1000) + ' 秒（仅计时）')
        : ('剩余 ' + Math.ceil(remaining / 1000) + ' 秒');
      const textEl = $('pve-timer-text');
      if (textEl) { if (textEl.textContent !== txt) textEl.textContent = txt; }
      else if (el.textContent !== txt) el.textContent = txt;
      el.hidden = false;
      el.classList.toggle('warn', urgent);
      el.classList.toggle('danger', urgent);
      el.classList.toggle('expired', overtime);
      el.setAttribute('data-remaining-ms', String(Math.round(Math.max(0, remaining))));
      el.setAttribute('data-overtime-ms', String(Math.round(Math.max(0, -remaining))));
      el.setAttribute('data-step-index', String(clock.actionIndex));
      if (urgent) el.setAttribute('data-urgent', '1'); else el.removeAttribute('data-urgent');
      // 超时只改显示，不禁用角色池、不自动选人、不判负
    },

    _timedCanAct: function () {
      if (this.mode !== 'timedpvp' || !this.timedMatch || !this.draft || this.draft.finished) return false;
      if (this.timedPending) return false;
      const act = this.draft.getNextAction();
      if (!act) return false;
      if (act.side !== this.timedSide) return false;
      if (this.timedMatch.phase && this.timedMatch.phase !== 'playing') return false;
      if (this.timedMatch.finished) return false;
      const clock = this.timedClock;
      if (!clock || clock.stepIndex !== act.actionIndex) return false;
      if (this.timedMatch.moves && this.timedMatch.moves.length !== this.draft.history.length) return false;
      return this._timedRemainingMs() > 0;
    },

    // 丢弃过期/旧的轮询快照（旧 seq、旧步数、已进入 playing 后返回的 picking 等）
    _timedStateIsStale: function (m) {
      if (!m) return true;
      const cur = this.timedMatch;
      if (!cur) return false;
      const curPhase = cur.phase || '';
      const incPhase = m.phase || '';
      if ((curPhase === 'playing' || curPhase === 'finished') && (incPhase === 'waiting' || incPhase === 'picking')) return true;
      const curSeq = Math.max(this.timedSeq || 0, this.timedClock ? this.timedClock.seq : 0);
      const incSeq = m.timer ? m.timer.seq : 0;
      if (curSeq && incSeq && incSeq < curSeq) return true;
      if (curSeq && !incSeq && incPhase === 'playing' && !m.finished) return true;
      if (incPhase === 'playing' || incPhase === 'finished') {
        const curMoves = this.draft ? this.draft.history.length : (this.timedApplied || 0);
        if (Array.isArray(m.moves) && m.moves.length < curMoves && !(incSeq && incSeq > curSeq)) return true;
      }
      return false;
    },

    // 核心状态应用（来自 join/poll/pref/move/undo/restart/resync 的服务器 state）
    _applyTimedState: function (m) {
      if (!m) return;
      const oldMoves = (this.timedMatch && this.timedMatch.moves) || [];
      this.timedMatch = m;
      if (m.seat) this.timedSeat = m.seat;
      const side = this._deriveTimedSide(m);
      if (side) this.timedSide = side;
      this._saveTimedSession(m.id, this.timedSeat, this.timedSide);
      const phase = m.phase || (!m.players || !m.players.B ? 'waiting' : (m.sideOfA ? 'playing' : 'picking'));
      const status = $('timed-status');
      const cancel = $('btn-cancel-timed-match');
      if (phase === 'waiting') {
        if (status) status.textContent = '正在寻找对手中…（你已进入房间，等待对方加入）';
        if (cancel) cancel.hidden = false;
        this._clearTimedClock();
        this._scheduleTimedPoll();
        return;
      }
      if (phase === 'picking') {
        if (status) status.textContent = '双方已匹配，请选择先手/后手。';
        if (cancel) cancel.hidden = true;
        this._clearTimedClock();
        this._openSidePick(m);
        this._scheduleTimedPoll();
        return;
      }
      // playing / finished
      if (cancel) cancel.hidden = true;
      this._closeSidePick();
      const opp = this.timedSeat === 'A' ? m.profileB : m.profileA;
      this._renderOpponentPanel(opp);
      if (!this._timedStarted || this.mode !== 'timedpvp' || !this.draft) {
        this._beginTimedGame(m);
        return;
      }
      this._renderSideResult(m);
      this._syncTimedDraft(m);
      // 新增的超时自动落子：日志/状态提示可辨认
      const newMoves = m.moves || [];
      if (newMoves.length > oldMoves.length) {
        let sawAuto = false;
        for (let i = oldMoves.length; i < newMoves.length; i++) {
          if (newMoves[i] && (newMoves[i].auto || newMoves[i].timeout)) sawAuto = true;
        }
        if (sawAuto) {
          const st = $('save-status');
          if (st) st.textContent = '上一步已超时，系统已自动随机落子（超时自动）。';
        }
      }
      this._acceptTimedTimer(m, phase);
      if (m.finished || this.draft.finished) { this._maybeFinishTimed(); return; }
      this.renderDraft();
      this._scheduleTimedPoll();
    },

    _scheduleTimedPoll: function () {
      const self = this;
      if (this.timedTimer) { clearTimeout(this.timedTimer); this.timedTimer = null; }
      if (!this.timedMatch || this._timedPolling) return;
      const phase = this.timedMatch.phase || '';
      const delay = (this.mode === 'timedpvp' || phase === 'playing') ? 320 : 650;
      this.timedTimer = setTimeout(function () {
        self.timedTimer = null;
        self._pollTimedMatch();
      }, delay);
    },

    _stopTimedPolling: function () {
      if (this.timedTimer) { clearTimeout(this.timedTimer); this.timedTimer = null; }
    },

    _pollTimedMatch: function () {
      const self = this;
      if (!this.timedMatch) return;
      if (this.timedTimer) { clearTimeout(this.timedTimer); this.timedTimer = null; }
      if (this._timedPolling) return;
      const epoch = this.timedEpoch || 0;
      const matchId = this.timedMatch.id;
      const side = this.timedSide || this.timedSeat || '';
      const q = '?clientId=' + encodeURIComponent(this._clientId()) + (side ? ('&side=' + encodeURIComponent(side)) : '');
      this._timedPolling = true;
      this._timedApi('/api/timed/' + matchId + q).then(function (m) {
        if (self.timedEpoch !== epoch || !self.timedMatch || self.timedMatch.id !== matchId) return;
        if (self._timedStateIsStale(m)) return;
        self._applyTimedState(m);
      }).catch(function (e) {
        if (self.timedEpoch !== epoch || !self.timedMatch || self.timedMatch.id !== matchId) return;
        const status = e && e.status;
        if (status === 404 || /not found|404/i.test((e && e.message) || '')) {
          self._handleTimedRoomGone();
        }
      }).finally(function () {
        if (self.timedEpoch === epoch) self._timedPolling = false;
        if (self.timedEpoch === epoch && self.timedMatch && self.timedMatch.id === matchId && !self._timedFinishing) {
          self._scheduleTimedPoll();
        }
      });
    },

    _handleTimedRoomGone: function () {
      this.showSetup();
      const st = $('timed-status');
      if (st) st.textContent = '房间已解散（对方离开了）。';
    },

    _maybeFinishTimed: function () {
      if (this._timedFinishing) return;
      this._timedFinishing = true;
      this._stopTimedPolling();
      this._stopTimedTick();
      this.finishGame();
    },

    timedFinish: function (winnerSide) {
      if (!this.timedMatch || !this.timedMatch.id) return Promise.resolve(null);
      return this._timedApi('/api/timed/' + this.timedMatch.id + '/finish', { method: 'POST', body: { winner: winnerSide } });
    },

    timedMove: function (name) {
      const self = this;
      if (!this.timedMatch || !this.draft || this.draft.finished) return false;
      if (this.timedPending) return false;
      if (!this._timedCanAct()) return false;
      const act = this.draft.getNextAction();
      if (!act) return false;
      if (!this.draft.isValidMove(name)) return false;
      const stepIndex = act.actionIndex;
      // 乐观更新（仅本地视觉）；服务器响应/轮询/失败 resync 均以服务器 moves 为准
      this.draft.apply(name);
      this.timedApplied = this.draft.history.length;
      this.timedPending = true;
      this.renderDraft();
      const epoch = this.timedEpoch || 0;
      const mid = this.timedMatch.id;
      const side = this.timedSide;
      this._timedApi('/api/timed/' + mid + '/move', { method: 'POST', body: { side: side, name: name, stepIndex: stepIndex } }).then(function (m) {
        if (self.timedEpoch !== epoch || !self.timedMatch || self.timedMatch.id !== mid) return;
        self.timedPending = false;
        // 响应可能被更晚的轮询（如后续步超时自动落子）超越：旧 state 不得覆盖新 state
        if (self._timedStateIsStale(m)) {
          self.renderDraft();
          self._scheduleTimedPoll();
          return;
        }
        self._applyTimedState(m);
      }).catch(function (e) {
        if (self.timedEpoch !== epoch || !self.timedMatch || self.timedMatch.id !== mid) return;
        const msg = String((e && e.message) || e || '落子失败').replace(/^error:\s*/, '');
        // 回滚本地乐观落子到最近确认的服务器状态（timedMatch 从不写入乐观落子）
        self._syncTimedDraft(self.timedMatch);
        self.renderDraft();
        const st = $('save-status');
        if (st) {
          if (/已超时/.test(msg)) st.textContent = msg;
          else if (/下一步|计时器已失效/.test(msg)) st.textContent = '已超时，系统已自动落子（' + msg + '）';
          else st.textContent = '落子失败：' + msg;
        }
        self._resyncTimedAfterFailure(epoch, mid);
      });
      return true;
    },

    _resyncTimedAfterFailure: function (epoch, mid) {
      const self = this;
      const token = this._timedResyncToken = (this._timedResyncToken || 0) + 1;
      this.timedPending = true;
      const side = this.timedSide || this.timedSeat || '';
      const q = '?clientId=' + encodeURIComponent(this._clientId()) + (side ? ('&side=' + encodeURIComponent(side)) : '');
      this._timedApi('/api/timed/' + mid + q).then(function (m) {
        if (self.timedEpoch !== epoch || self._timedResyncToken !== token) return;
        if (!self.timedMatch || self.timedMatch.id !== mid) { self.timedPending = false; return; }
        self.timedPending = false;
        if (!m) return;
        // 本请求在失败之后发起，直接以服务器最新 state 为准（强制接受，允许回滚乐观落子）
        self._applyTimedState(m);
      }).catch(function (e) {
        if (self.timedEpoch !== epoch || self._timedResyncToken !== token) return;
        if (!self.timedMatch || self.timedMatch.id !== mid) return;
        const status = e && e.status;
        if (status === 404 || /not found|404/i.test((e && e.message) || '')) {
          self.timedPending = false;
          self._handleTimedRoomGone();
          return;
        }
        self.timedPending = false;
        self._syncTimedDraft(self.timedMatch);
        self.renderDraft();
        self._scheduleTimedPoll();
      });
    },

    timedUndo: function () {
      const self = this;
      if (this.mode !== 'timedpvp' || !this.timedMatch || !this.draft || this.draft.finished) return false;
      if (this.timedPending) return false;
      if (this.timedClock && (this.timedClock.expired || this._timedRemainingMs() <= 0)) {
        const st = $('save-status'); if (st) st.textContent = '时间到，等待系统自动落子，无法撤回';
        return false;
      }
      const epoch = this.timedEpoch || 0;
      const mid = this.timedMatch.id;
      const side = this.timedSide;
      this.timedPending = true;
      // 不主动重置旧计时；成功响应的 state 带新 seq 接管，旧 timer 自然作废
      this._timedApi('/api/timed/' + mid + '/undo', { method: 'POST', body: { side: side } }).then(function (m) {
        if (self.timedEpoch !== epoch || !self.timedMatch || self.timedMatch.id !== mid) return;
        self.timedPending = false;
        if (self._timedStateIsStale(m)) {
          self.renderDraft();
          self._scheduleTimedPoll();
          return;
        }
        self._applyTimedState(m);
      }).catch(function (e) {
        if (self.timedEpoch !== epoch || !self.timedMatch || self.timedMatch.id !== mid) return;
        const msg = String((e && e.message) || e || '撤回失败').replace(/^error:\s*/, '');
        const st = $('save-status');
        if (st) st.textContent = '撤回失败：' + msg;
        self._resyncTimedAfterFailure(epoch, mid);
      });
      return true;
    },

    timedRestart: function () {
      const self = this;
      if (this.mode !== 'timedpvp' || !this.timedMatch || !this.draft) return false;
      if (this.timedPending) return false;
      if (this.timedClock && (this.timedClock.expired || this._timedRemainingMs() <= 0)) {
        const st = $('save-status'); if (st) st.textContent = '时间到，等待系统自动落子，无法重开';
        return false;
      }
      if (typeof window.confirm === 'function' && !window.confirm('确定要重开吗？当前对局的禁选都会被清空。')) return false;
      const epoch = this.timedEpoch || 0;
      const mid = this.timedMatch.id;
      const side = this.timedSide;
      this.timedPending = true;
      this._timedApi('/api/timed/' + mid + '/restart', { method: 'POST', body: { side: side } }).then(function (m) {
        if (self.timedEpoch !== epoch || !self.timedMatch || self.timedMatch.id !== mid) return;
        self.timedPending = false;
        if (self._timedStateIsStale(m)) {
          self.renderDraft();
          self._scheduleTimedPoll();
          return;
        }
        self._applyTimedState(m);
      }).catch(function (e) {
        if (self.timedEpoch !== epoch || !self.timedMatch || self.timedMatch.id !== mid) return;
        const msg = String((e && e.message) || e || '重开失败').replace(/^error:\s*/, '');
        const st = $('save-status');
        if (st) st.textContent = '重开失败：' + msg;
        self._resyncTimedAfterFailure(epoch, mid);
      });
      return true;
    },

    forceCloseTimedMatch: function () {
      const self = this;
      if (!this.timedMatch) return;
      if (!window.confirm('确定要强制关闭本局吗？双方都会退出。')) return;
      const mid = this.timedMatch.id;
      this._timedApi('/api/timed/' + mid + '/close', { method: 'POST', body: {} }).then(function () {
        self.showSetup();
        const status = $('timed-status');
        if (status) status.textContent = '已关闭本局。';
      }).catch(function (e) {
        const msg = '关闭失败：' + String((e && e.message) || e).replace(/^error:\s*/, '');
        const status = $('timed-status');
        if (status) status.textContent = msg;
        const st = $('save-status');
        if (st) st.textContent = msg;
      });
    },

    cancelTimedMatchmaking: function () {
      const roomId = this.timedMatch && this.timedMatch.id;
      const clientId = this._clientId();
      this._resetTimedState('已取消匹配。');
      // 通知服务器移除仍在等待/选边的房间；join 在途（无 roomId）时按 clientId 兜底清理
      const self = this;
      this._timedCancelPending = this._timedApi('/api/timed/cancel', { method: 'POST', body: roomId ? { id: roomId, clientId: clientId } : { clientId: clientId } })
        .then(function (res) {
          if (roomId && res && res.cancelled === false) {
            // 对手恰好已加入/已开局：强制解散，避免对手卡在幽灵房间（与旧 online 取消竞态一致）
            return self._timedApi('/api/timed/' + roomId + '/close', { method: 'POST', body: {} }).catch(function () {});
          }
        })
        .catch(function () { /* 取消失败不影响本地退出；服务器会按掉线 TTL 清理 */ });
    },

    _resetTimedState: function (statusText) {
      this.timedEpoch = (this.timedEpoch || 0) + 1;
      this._stopTimedPolling();
      this._timedPolling = false;
      this._stopTimedTick();
      this.timedClock = null;
      this.timedSeq = 0;
      this._clearTimedSession();
      this.timedMatch = null;
      this.timedSeat = null;
      this.timedSide = null;
      this.timedApplied = 0;
      this.timedPending = false;
      this._timedStarted = false;
      this._timedFinishing = false;
      this._timedJoining = false;
      this._timedCancelPending = null;
      this._timedResyncToken = (this._timedResyncToken || 0) + 1;
      this._timedMoveFlags = null;
      this._closeSidePick();
      const sr = $('side-result'); if (sr) { sr.hidden = true; sr.textContent = ''; }
      this._renderOpponentPanel(null);
      const cancel = $('btn-cancel-timed-match');
      if (cancel) cancel.hidden = true;
      const closeBtn = $('btn-close-match');
      if (closeBtn) closeBtn.hidden = true;
      this._renderTimedTimer();
      const sel = document.querySelector('input[name="play-mode"]:checked');
      this._syncModeUI(sel ? sel.value : 'human');
      const status = $('timed-status');
      if (status) status.textContent = (typeof statusText === 'string' && statusText !== '') ? statusText : '每步 60 秒限时，超时自动随机禁选。';
    },

    _updateDraftSideButtons: function () {
      const undoBtn = $('btn-undo-draft');
      const restartBtn = $('btn-restart-draft');
      let timedLocked = false;
      if (this.mode === 'timedpvp') {
        if (this.timedClock && (this.timedClock.expired || this._timedRemainingMs() <= 0)) timedLocked = true;
        if (this.timedMatch && (this.timedMatch.moves || []).some(function (m) { return m.auto || m.timeout; })) timedLocked = true;
      }
      if (undoBtn) {
        const hasHist = !!(this.draft && this.draft.history && this.draft.history.length > 0);
        let canUndo = hasHist;
        if ((this.mode === 'online' || this.mode === 'timedpvp') && hasHist) {
          // 线上/限时：只要自己落过子就能撤回（即使现在轮到对方）；限时到 0 或已出现超时自动落子则锁定
          const self = this;
          const mySide = this.mode === 'timedpvp' ? this.timedSide : this.onlineSide;
          canUndo = this.draft.history.some(function (h) { return h.side === mySide; });
        }
        if (timedLocked) canUndo = false;
        undoBtn.disabled = !canUndo;
        undoBtn.title = canUndo ? '撤回上一步' : (timedLocked ? '时间到或已出现超时自动落子，无法撤回' : '当前没有可撤回的操作');
      }
      if (restartBtn) {
        restartBtn.disabled = !this.draft || timedLocked;
        restartBtn.title = timedLocked ? '时间到或已出现超时自动落子，无法重开' : '按当前模式和先后手重新开始本局 BP';
      }
    },

    undoLastMove: function () {
      if (!this.draft) return false;
      if (this.mode === 'timedpvp') return this.timedUndo();
      if (this.mode === 'online') {
        const self = this;
        this._onlineApi('/api/match/' + this.onlineMatch.id + '/undo', { method: 'POST', body: { side: this.onlineSide } }).then(function (m) {
          self.onlineMatch = m;
          self.draft = new Rules.DraftState();
          self.onlineApplied = 0;
          while (self.onlineApplied < m.moves.length) {
            self.draft.apply(m.moves[self.onlineApplied].name);
            self.onlineApplied++;
          }
          self.renderDraft();
        }).catch(function (e) {
          const st = $('save-status');
          if (st) st.textContent = '撤回失败：' + e.message;
        });
        return true;
      }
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
      if (this.mode === 'timedpvp') return this.timedRestart();
      // PvP/线上重开会清空双方禁选，加 2 级确认
      if (this.mode === 'online' || this.mode === 'pvp') {
        if (typeof window.confirm === 'function' && !window.confirm('确定要重开吗？当前对局的禁选都会被清空。')) return false;
      }
      if (this.mode === 'online') {
        const self = this;
        this._onlineApi('/api/match/' + this.onlineMatch.id + '/restart', { method: 'POST' }).then(function (m) {
          self.onlineMatch = m;
          self.draft = new Rules.DraftState();
          self.onlineApplied = 0;
          while (self.onlineApplied < m.moves.length) {
            self.draft.apply(m.moves[self.onlineApplied].name);
            self.onlineApplied++;
          }
          self.renderDraft();
        }).catch(function (e) {
          const st = $('save-status');
          if (st) st.textContent = '重开失败：' + e.message;
        });
        return true;
      }
      const side = this.mode === 'human' ? this.humanSide : 'A';
      this.startGame(side, this.mode);
      return true;
    },

    finishGame: function () {
      this._clearPveClock();
      this.result = this.model.evaluateMatch(this.draft.picks.A, this.draft.picks.B);
      // 线上模式：上报胜负，累计胜场/负场
      const wasOnline = this.mode === 'online';
      const om = this.onlineMatch;
      const myOnlineSide = this.onlineSide;
      const myOnlineSeat = this.onlineSeat;
      const wasTimed = this.mode === 'timedpvp';
      const tm = this.timedMatch;
      const myTimedSide = this.timedSide;
      const myTimedSeat = this.timedSeat;
      const finishResultRef = this.result;
      if (wasOnline && om) {
        const self = this;
        this._onlineApi('/api/match/' + om.id + '/finish', { method: 'POST', body: { winner: this.result.winnerSide } }).then(function (m) {
          if (!self.result || self.result !== finishResultRef || self.mode !== 'online') return;
          const opp = myOnlineSeat === 'A' ? m.profileB : m.profileA;
          self._renderOpponentPanel(opp);
        }).catch(function () {});
      }
      if (wasTimed && tm) {
        const self = this;
        this.timedFinish(this.result.winnerSide).then(function (m) {
          if (!m) return;
          if (!self.result || self.result !== finishResultRef || self.mode !== 'timedpvp') return;
          const opp = myTimedSeat === 'A' ? m.profileB : m.profileA;
          self._renderOpponentPanel(opp);
        }).catch(function () {});
      }
      const msa = $('manual-score-a') ? parseFloat($('manual-score-a').value) : NaN;
      const msb = $('manual-score-b') ? parseFloat($('manual-score-b').value) : NaN;
      this.pendingRecord = {
        mode: this.mode,
        humanSide: (wasOnline || wasTimed) ? null : this.humanSide,
        aiSide: (wasOnline || wasTimed) ? null : this.aiSide,
        manualScores: { A: isFinite(msa) ? msa : null, B: isFinite(msb) ? msb : null },
        bans: { A: this.draft.bans.A.slice(), B: this.draft.bans.B.slice() },
        picks: { A: this.draft.picks.A.slice(), B: this.draft.picks.B.slice() },
        history: this.draft.history.map(function (h, idx) {
          const out = Object.assign({}, h);
          if (wasTimed && tm && Array.isArray(tm.moves) && tm.moves[idx]) {
            if (tm.moves[idx].auto) out.auto = true;
            if (tm.moves[idx].timeout) out.timeout = true;
          }
          return out;
        }),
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
      // 记录双方昵称（线上对战用；本地模式用「玩家A/B」或「你/AI」）
      if (wasOnline && om) {
        const sideAIsSeatA = (om.sideOfA !== 'B');
        const profA = sideAIsSeatA ? om.profileA : om.profileB;
        const profB = sideAIsSeatA ? om.profileB : om.profileA;
        this.pendingRecord.playerA = (profA && profA.name) || '玩家A';
        this.pendingRecord.playerB = (profB && profB.name) || '玩家B';
        this._resetOnlineState('');
        this.onlineSide = myOnlineSide; // 结果页显示“你执掌 X 方”；点再来一局时由 showSetup 清掉
      }
      if (wasTimed && tm) {
        const timedMovesForLog = Array.isArray(tm.moves) ? tm.moves.slice() : null;
        const sideAIsSeatA = (tm.sideOfA !== 'B');
        const profA = sideAIsSeatA ? tm.profileA : tm.profileB;
        const profB = sideAIsSeatA ? tm.profileB : tm.profileA;
        this.pendingRecord.playerA = (profA && profA.name) || '玩家A';
        this.pendingRecord.playerB = (profB && profB.name) || '玩家B';
        this._resetTimedState('');
        this.timedSide = myTimedSide; // 结果页显示“你执掌 X 方”；点再来一局时由 showSetup 清掉
        this._timedMoveFlags = timedMovesForLog; // 结算后日志仍能看出哪些步是超时自动
      }
      if (!wasOnline && !wasTimed) {
        const profName = this._profile().name || '你';
        if (this.mode === 'human') {
          this.pendingRecord.playerA = this.humanSide === 'A' ? profName : 'AI';
          this.pendingRecord.playerB = this.humanSide === 'B' ? profName : 'AI';
        } else if (this.mode === 'pvp') {
          this.pendingRecord.playerA = '玩家A';
          this.pendingRecord.playerB = '玩家B';
        }
      }
      this._autoNameAtFinish = this._autoRecordName(this.pendingRecord, false);
      this.pendingRecord.name = this._autoNameAtFinish;
      if ($('record-name')) $('record-name').value = this._autoNameAtFinish;
      this._renderLog();
      $('draft-panel').hidden = true;
      $('result-panel').hidden = false;
      this.initBuilders();
      this.renderResult();
    },

    estimateCurrentProbA: function () {
      if (this.result) return this.result.winProbA;
      if (!this.draft || this.draft.finished) return 0.5;
      // 同一局面重复渲染（轮询/重绘）时复用估算结果；模型变更（epoch）后失效
      const ep = this.model._cacheEpoch || 0;
      const key = (this.bot && this.bot._stateKey) ? this.bot._stateKey(this.draft)
        : (this.draft.actionIndex + '|' + this.draft.picks.A.join(',') + '|' + this.draft.picks.B.join(',') + '|' + this.draft.history.length);
      if (this._probCache && this._probCache.epoch === ep && this._probCache.key === key) return this._probCache.val;
      const sim = this.draft.clone();
      this.bot.greedyComplete(sim);
      const val = this.model.quickWinProb(sim.picks.A, sim.picks.B);
      this._probCache = { epoch: ep, key: key, val: val };
      return val;
    },

    renderDraft: function () {
      if (!this.draft) return;
      const act = this.draft.getNextAction();
      if (!act) return;
      const isHumanTurn = this._isHumanTurn();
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
      $('status-step').textContent = '第 ' + act.stepNo + '/' + TOTAL_STEPS + ' 步 · 第' + act.round + '轮';
      $('status-action').textContent = act.side + ' · ' + act.action.toUpperCase() + ' ' + act.count +
        (act.count > 1 ? '（还需选择 ' + act.remainingInStep + ' 名）' : '');
      $('status-action').className = 'status-action ' + (isBan ? 'ban' : 'pick') + ' side-' + act.side;
      $('status-turn').textContent = this.mode === 'pvp' ? ('双人 BP：轮到 ' + act.side + ' 方') :
        (this.mode === 'online' ? (isHumanTurn ? ('你的回合（' + this.onlineSide + ' 方）') : ('等待对方（' + act.side + ' 方）')) :
          (this.mode === 'timedpvp' ? (isHumanTurn ? ('你的回合（' + this.timedSide + ' 方）') :
            ((this.timedClock && this._timedRemainingMs() <= 0) ? '时间到，等待自动落子…' : ('等待对方（' + act.side + ' 方）'))) :
            (isHumanTurn ? ('你的回合（' + this.humanSide + '）') : ('AI 回合（' + this.aiSide + '）'))));
      $('status-turn').classList.toggle('human', isHumanTurn);
      const roleTxt = function (self, side) {
        if (self.mode === 'pvp') return '玩家' + side;
        if (self.mode === 'online') return self.onlineSide === side ? ('你（' + side + '）') : ('对方（' + side + '）');
        if (self.mode === 'timedpvp') return self.timedSide === side ? ('你（' + side + '）') : ('对方（' + side + '）');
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
      this._renderLog();
      this._updateDraftSideButtons();
      this._renderTimedTimer();
      this._syncPveTimer(act);
      // AI 前五排名耗时大（同步会卡 ~0.5-1s），延后异步渲染，让棋盘/角色池先即时更新
      const selfR = this;
      setTimeout(function () { try { selfR._renderTop5(act); } catch (e) {} }, 0);
    },

    _renderTop5: function (act) {
      let ranking = [];
      try { ranking = this.bot.rankMoves(this.draft, act.side, 5); } catch (e) { ranking = []; }
      this.currentTop5 = ranking;
      const hint = $('top5-hint');
      if (hint) hint.textContent = '当前行动方 ' + act.side + ' · ' + act.action.toUpperCase() + ' ' + act.count;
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
      for (let i = 0; i < BAN_SLOTS; i++) {
        const n = bans[i];
        html += n ? ('<span class="slot ban-slot filled ban-filled" title="禁用：' + esc(n) + '">' + avatarImg(n, 'slot-avatar ban-avatar') + '<span class="slot-name">' + esc(n) + '</span><span class="ban-x">✕</span></span>')
                  : '<span class="slot ban-slot' + (activeBan ? ' active-empty' : '') + '" title="禁用位 ' + (i + 1) + '">' + (activeBan ? '<span class="slot-empty-label">禁</span>' : '—') + '</span>';
      }
      bansEl.innerHTML = html;
      html = '';
      for (let i = 0; i < PICK_SLOTS; i++) {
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
      if (this.mode === 'online') return act.side === this.onlineSide;
      if (this.mode === 'timedpvp') return this._timedCanAct();
      return this.mode === 'human' && act.side === this.humanSide;
    },

    // 角色池排序缓存：按「最高队 DPS」降序 + 安娜置顶 + 拼音名排序（随 model 缓存代次失效）
    _orderedRoster: function () {
      const ep = this.model ? (this.model._cacheEpoch || 0) : 0;
      if (this._rosterOrderCache && this._rosterOrderEpoch === ep) return this._rosterOrderCache;
      const list = Data.RAW.roster.filter(function (c) { return !c.removed; });
      const dpsMap = {};
      for (let i = 0; i < list.length; i++) dpsMap[list[i].name] = this.model.charBestDps(list[i].name);
      list.sort(function (a, b) {
        if (a.name === '安娜') return -1;
        if (b.name === '安娜') return 1;
        const sa = dpsMap[a.name], sb = dpsMap[b.name];
        if (sa !== sb) return sb - sa;
        return a.name.localeCompare(b.name, 'zh');
      });
      const data = { list: list, dpsMap: dpsMap };
      this._rosterOrderCache = data;
      this._rosterOrderEpoch = ep;
      return data;
    },

    _renderPool: function (isHumanTurn) {
      const used = this.draft.used;
      const self = this;
      const ordered = this._orderedRoster();
      const dpsMap = ordered.dpsMap;
      const filtered = this.poolSearch
        ? ordered.list.filter(function (c) { return matchNameQuery(c.name, self.poolSearch); })
        : ordered.list;
      // 对战池不折叠：禁选时最强的先被禁选，折叠会让人选不到剩下的角色
      const visible = filtered;
      const poolEl = $('pool');
      const renderKey = (this.poolSearch || '') + '|' + (this.model ? (this.model._cacheEpoch || 0) : 0);
      // 同一角色池（筛选/排序未变）只更新按钮 disabled/listen 状态，不重建 innerHTML（避免每次落子都重解析 50+ 按钮）
      if (this._poolRenderKey === renderKey && this._poolEl === poolEl && this._poolButtons && this._poolButtons.length === visible.length) {
        const btns = this._poolButtons;
        for (let i = 0; i < btns.length; i++) {
          const b = btns[i];
          const dis = used.has(b.name) || !isHumanTurn;
          if (b.btn.disabled !== dis) b.btn.disabled = dis;
          if (b.btn.classList.contains('listen')) b.btn.classList.remove('listen');
        }
      } else {
        let html = '<div class="pool">';
        for (let i = 0; i < visible.length; i++) {
          const c = visible[i];
          const isUsed = used.has(c.name);
          html += '<button type="button" class="char-btn" data-name="' + esc(c.name) + '"' +
            (isUsed || !isHumanTurn ? ' disabled' : '') + ' title="' + esc(c.name + ' · ' + c.element + ' · 最高队 ' + dpsMap[c.name].toFixed(2) + '万') + '">' +
            avatarImg(c.name, 'char-avatar') +
            '<span class="char-name">' + esc(c.name) + '</span></button>';
        }
        html += '</div>';
        if (!visible.length) html = '<div class="empty-tip">没有符合筛选条件的角色</div>';
        poolEl.innerHTML = html;
        const nodes = poolEl.querySelectorAll('.char-btn');
        const btns = new Array(nodes.length);
        for (let i = 0; i < nodes.length; i++) btns[i] = { btn: nodes[i], name: nodes[i].getAttribute('data-name') };
        this._poolButtons = btns;
        this._poolRenderKey = renderKey;
        this._poolEl = poolEl;
      }
      // 听牌高亮：异步计算再加粉色框（pickPriority 对全角色跑一遍很耗时，不能阻塞池子即时渲染）
      if (isHumanTurn && this.draft && !this.draft.finished) {
        const curAct = this.draft.getNextAction();
        if (curAct) {
          const opp = curAct.side === 'A' ? 'B' : 'A';
          const picks = curAct.action === 'ban' ? this.draft.picks[opp] : this.draft.picks[curAct.side];
          const poolEl = $('pool');
          setTimeout(function () {
            try {
              const avail = filtered.filter(function (c) { return !used.has(c.name); });
              const names = avail.map(function (c) { return c.name; });
              const prios = App.model.pickPriorityBatch(picks, names);
              const scored = names.map(function (n, idx) { return { name: n, prio: prios[idx] }; });
              scored.sort(function (a, b) { return b.prio - a.prio; });
              scored.slice(0, 5).forEach(function (x) {
                const btn = poolEl.querySelector('.char-btn[data-name="' + x.name + '"]');
                if (btn) btn.classList.add('listen');
              });
            } catch (e) {}
          }, 0);
        }
      }
      if ($('pool-filter-count')) $('pool-filter-count').textContent = '显示 ' + visible.length + ' / ' + filtered.length + ' 名角色';
      const curAct = this.draft.getNextAction();
      const curIsBan = curAct && curAct.action === 'ban';
      const actWord = curIsBan ? '禁用（BAN）' : '选择（PICK）';
      if (this.mode === 'pvp') $('pool-hint').textContent = '双人 BP：轮到 ' + curAct.side + ' 方 ' + actWord + ' — 点击角色' + (curIsBan ? '将其禁用' : '将其选入');
      else if (this.mode === 'online') $('pool-hint').textContent = isHumanTurn ? ('轮到你（' + this.onlineSide + ' 方）：' + actWord + ' — 点击角色' + (curIsBan ? '将其禁用' : '将其选入')) : ('等待对方（' + curAct.side + ' 方）' + (curIsBan ? '禁用' : '选择') + '…');
      else if (this.mode === 'timedpvp') {
        const timedExpired = !!(this.timedClock && this._timedRemainingMs() <= 0);
        $('pool-hint').textContent = timedExpired ? '时间到，等待自动落子…' :
          (isHumanTurn ? ('轮到你（' + this.timedSide + ' 方）：' + actWord + ' — 点击角色' + (curIsBan ? '将其禁用' : '将其选入')) : ('等待对方（' + curAct.side + ' 方）' + (curIsBan ? '禁用' : '选择') + '…'));
      }
      else $('pool-hint').textContent = isHumanTurn ? ('轮到你：' + actWord + ' — 点击角色' + (curIsBan ? '将其禁用' : '将其选入')) : ('等待 AI ' + (curIsBan ? '禁用' : '选择') + '…');
    },

    _renderLog: function () {
      const byIdx = {};
      for (let i = 0; i < this.top5Log.length; i++) byIdx[this.top5Log[i].actionIndex] = this.top5Log[i];
      const timedMoves = (this.mode === 'timedpvp' && this.timedMatch && Array.isArray(this.timedMatch.moves)) ? this.timedMatch.moves
        : ((this.mode === 'timedpvp' && Array.isArray(this._timedMoveFlags)) ? this._timedMoveFlags : null);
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
        let autoTxt = '';
        const tm = timedMoves ? timedMoves[h.actionIndex] : null;
        if (tm && (tm.auto || tm.timeout)) autoTxt = ' <span class="log-timeout">（超时自动）</span>';
        return '<li><span class="' + clsSide + '">' + h.side + '</span> ' +
          '<span class="' + clsAct + '">' + h.action.toUpperCase() + '</span> ' + esc(h.name) + autoTxt + topTxt + '</li>';
      });
      $('draft-log').innerHTML = items.join('');
      const logCard = $('draft-log').parentElement;
      if (logCard) logCard.scrollTop = logCard.scrollHeight;
    },

    // ================= 手动组队（拖动/点击） =================
    initBuilders: function () {
      const self = this;
      function buildPool(picks) {
        const pool = [];
        picks.forEach(function (n) {
          pool.push(n);
          if (self.model.getWeight(n).is_2vigor) pool.push(n); // 2 体力奶妈给两个头像
        });
        return pool;
      }
      this.builders = {
        A: { pool: buildPool(this.draft.picks.A), teams: [[], [], []], bench: [], selected: null, scoreInputs: ['', '', ''], hint: '' },
        B: { pool: buildPool(this.draft.picks.B), teams: [[], [], []], bench: [], selected: null, scoreInputs: ['', '', ''], hint: '' }
      };
      this.manualResults = { A: null, B: null };
      this.currentWinProbA = null;
      // 默认先 AI 一键自动分配（包括人工选角模式），可再手动调整
      this.autoFillBuilder('A', true);
      this.autoFillBuilder('B', true);
      this.syncManualResults();
    },

    syncManualResults: function () {
      if (!this.builders) { this.manualResults = { A: null, B: null }; return; }
      const self = this;
      ['A', 'B'].forEach(function (side) {
        const st = self.builders[side];
        if (!st) { self.manualResults[side] = null; return; }
        const ready = st.teams.every(function (t) { return t.length === 3; });
        const base = ready ? self.model.evaluateManual(st.teams) : null;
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
      const self = this;
      const roverLocked = self.model.isRover(name) && st.teams.some(function (t) {
        return t.some(function (n) { return n !== name && self.model.isRover(n); });
      });
      return '<span class="build-char' + (st.selected === name ? ' selected' : '') + (roverLocked ? ' rover-locked' : '') +
        '" draggable="true" data-side="' + side + '" data-name="' + esc(name) + '"' +
        (roverLocked ? ' title="主角四形态共享 1 点体力，每方只能上场 1 个形态"' : '') +
        (roverLocked ? ' style="opacity:.5"' : '') + '>' +
        avatarImg(name, '') + '<span>' + esc(name) + '</span></span>';
    },

    autoFillBuilder: function (side, silent) {
      if (!this.builders || !this.draft) return;
      const self = this;
      const auto = this.model.evaluateAssignment(this.draft.picks[side]);
      const st = this.builders[side];
      st.teams = auto.orderedTeams.map(function (t) { return t.slice(); });
      st.bench = Array.isArray(auto.bench) ? auto.bench.slice() : (auto.bench ? [auto.bench] : []);
      // 池中剩余头像 = 每个角色总头像数（2体力奶妈为2）减去已在队伍中的数量（即替补/未用头像）
      const usedCount = {};
      st.teams.forEach(function (t) { t.forEach(function (n) { usedCount[n] = (usedCount[n] || 0) + 1; }); });
      const pool = [];
      this.draft.picks[side].forEach(function (n) {
        const total = self.model.getWeight(n).is_2vigor ? 2 : 1;
        const used = usedCount[n] || 0;
        for (let c = used; c < total; c++) pool.push(n);
      });
      st.pool = pool;
      st.selected = null;
      st.scoreInputs = ['', '', ''];
      const roverPicks = this.draft.picks[side].filter(function (n) { return self.model.isRover(n); });
      if (auto.partial) {
        st.hint = roverPicks.length > 1
          ? '主角四形态共享 1 点体力：每方最多上场 1 个形态；已选多个形态且缺少 2 体力奶妈补位，无法凑满三队。'
          : '当前选角无法凑满三队（可能有队伍被拉黑）。';
      } else {
        st.hint = '';
      }
      this.afterBuilderChange(side, silent);
    },

    moveChar: function (side, name, destBucket, destTIdx, destSIdx) {
      if (!this.builders || !this.builders[side]) return;
      const st = this.builders[side];
      const self = this;
      const snapshot = { teams: st.teams.map(function (t) { return t.slice(); }), pool: st.pool.slice(), bench: st.bench.slice() };
      // find source
      let src = null;
      const pi = st.pool.indexOf(name);
      if (pi !== -1) { src = { bucket: 'pool' }; st.pool.splice(pi, 1); }
      else {
        for (let ti = 0; ti < 3 && !src; ti++) {
          const si = st.teams[ti].indexOf(name);
          if (si !== -1) { src = { bucket: 'team', t: ti, s: si }; st.teams[ti].splice(si, 1); }
        }
        if (!src) {
          const bi = st.bench.indexOf(name);
          if (bi !== -1) { src = { bucket: 'bench' }; st.bench.splice(bi, 1); }
        }
      }
      if (!src) return;
      const putBack = function (occupant) {
        if (src.bucket === 'pool') st.pool.push(occupant);
        else if (src.bucket === 'team') { if (st.teams[src.t].length < 3) st.teams[src.t].splice(Math.min(src.s, st.teams[src.t].length), 0, occupant); else st.pool.push(occupant); }
        else { if (st.bench.length === 0) st.bench.push(occupant); else st.pool.push(occupant); }
      };
      if (destBucket === 'pool') {
        st.pool.push(name);
      } else if (destBucket === 'team') {
        const arr = st.teams[destTIdx];
        if (destSIdx === undefined || destSIdx === null) {
          if (arr.length < 3) arr.push(name); else { putBack(name); }
        } else if (destSIdx < arr.length) {
          const occ = arr[destSIdx];
          arr[destSIdx] = name;
          putBack(occ);
        } else if (destSIdx === arr.length && arr.length < 3) {
          arr.push(name);
        } else {
          putBack(name);
        }
      } else if (destBucket === 'bench') {
        if (st.bench.length === 0) st.bench.push(name);
        else { const occ = st.bench[0]; st.bench[0] = name; putBack(occ); }
      }
      // 主角四形态共享 1 点体力：三支队伍里最多只能出现 1 个主角形态
      let roverCount = 0;
      st.teams.forEach(function (t) { t.forEach(function (n) { if (self.model.isRover(n)) roverCount++; }); });
      if (roverCount > 1) {
        st.teams = snapshot.teams;
        st.pool = snapshot.pool;
        st.bench = snapshot.bench;
        st.hint = '主角四形态共享 1 点体力：每方最多只能上场 1 个主角形态。';
        st.selected = null;
        this.afterBuilderChange(side, false);
        return;
      }
      st.hint = '';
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
      const modeRole = this.mode === 'pvp' ? ('玩家' + side) : ((this.mode === 'online' || this.mode === 'timedpvp') ? (((this.mode === 'timedpvp' ? this.timedSide : this.onlineSide) === side) ? '你' : '对方') : (this.humanSide === side ? '你' : 'AI'));
      const inputs = st.scoreInputs || ['', '', ''];
      let html = '<div class="builder-head">' +
        '<div><strong>' + side + ' · ' + modeRole + '</strong> <span class="muted">9 名已选角色：把头像拖到下方队伍，或点击头像再点击目标位置</span></div>' +
        '<div><span class="builder-score">' + (mr ? (r1(mr.totalScore) + ' 分') : '未完成组队') + '</span> ' +
        '<button type="button" class="btn btn-autofill" data-side="' + side + '" style="padding:.2rem .5rem;font-size:.78rem;margin-left:.4rem">AI推荐一键填入</button></div></div>';
      if (st.hint) html += '<div class="builder-hint muted" style="color:#d08a3a;font-size:.8rem;margin:.25rem 0 .35rem">' + esc(st.hint) + '</div>';
      // pool（待分配角色）
      html += '<div class="build-pool" data-side="' + side + '" data-bucket="pool">';
      if (st.pool.length === 0) html += '<span class="muted">已全部放入队伍（可把队伍里的头像拖回这里）</span>';
      else st.pool.forEach(function (n) { html += this._chipHtml(side, n); }, this);
      html += '</div>';
      // 竖排的 T1/T2/T3 行：每行 3 个大头像槽 + 右侧大号分数输入框
      html += '<div class="builder-teams">';
      for (let i = 0; i < 3; i++) {
        const team = st.teams[i];
        const info = mr ? mr.teamInfo[i] : (team.length === 3 ? this.model.teamPower(team) : null);
        const autoSc = st.autoScores ? st.autoScores[i] : null;
        const manualVal = inputs[i] == null ? '' : inputs[i];
        let desc = '';
        if (team.length < 3) desc = '还需 ' + (3 - team.length) + ' 人';
        else if (info) {
          desc = info.valid === false ? '不合法组合（已拉黑）' : (info.source === 'invalid' ? '未收录组合 · 兜底3000分' : (info.weak ? '低于3500档 · ' : '') + 'DPS ' + r1(info.dps) + '万');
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
          '<input type="number" id="team-score-' + side + '-' + i + '" class="team-score-input" data-side="' + side + '" data-tidx="' + i + '" min="0" step="1" inputmode="numeric" placeholder="' + (autoSc != null ? Math.round(autoSc) : '填分') + '" value="' + esc(manualVal) + '" />' +
          '<div class="team-score-auto">' + (autoSc != null ? ('模型自动 ' + r1(autoSc) + ' 分' + (manualOn ? ' · 已手动覆盖' : '')) : '组满 3 人后自动计分') + '</div></div></div>';
      }
      if (st.pool && st.pool.length) {
        html += '<div class="builder-bench-note">替补（未上场）：' + st.pool.map(function (n) { return memberChip(n); }).join('') + '</div>';
      }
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
      $('result-sub').textContent = (this.mode === 'pvp' ? '双人 BP 对局' : (this.mode === 'online' ? ('线上双人 BP 对局（你执掌 ' + this.onlineSide + ' 方）') :
        (this.mode === 'timedpvp' ? ('线上限时 BP 对局（你执掌 ' + this.timedSide + ' 方）') : ('你执掌 ' + this.humanSide)))) +
        (complete ? (' · 模型估算胜率 A ' + (wp * 100).toFixed(1) + '%') : ' · 请先完成双方组队');
      const sideCard = function (side) {
        const mr = this.manualResults[side];
        const role = (this.mode === 'pvp' ? ('玩家' + side) : ((this.mode === 'online' || this.mode === 'timedpvp') ? (((this.mode === 'timedpvp' ? this.timedSide : this.onlineSide) === side) ? '你' : '对方') : (this.humanSide === side ? '你' : 'AI')));
        if (!mr) {
          const st = this.builders[side];
          const cnt = st.teams.map(function (t) { return t.length + '/3'; }).join(' · ');
          return '<div class="result-side"><div><strong>' + side + ' · ' + role + '</strong></div>' +
            '<div class="result-score">未完成组队</div><div class="muted">已分队：T1 ' + cnt.split(' · ')[0] + ' · T2 ' + cnt.split(' · ')[1] + ' · T3 ' + cnt.split(' · ')[2] + '</div></div>';
        }
        const isWin = complete && wp >= 0.5 ? side === 'A' : (complete ? side === 'B' : false);
        return '<div class="result-side ' + (isWin ? 'winner' : '') + '">' +
          '<div><strong>' + side + ' · ' + role + '</strong>' + (isWin ? ' <span class="tag tag-a">胜</span>' : '') + '</div>' +
          '<div class="result-score">' + r1(mr.totalScore) + ' 分</div>' +
          '<div class="muted">清完轮次：' + mr.wavesCleared + ' 波 · 末波剩余 ' + mr.finalWavePct.toFixed(1) + '%</div></div>';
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
        return '<div class="result-ban-side side-' + side + '"><strong>' + label + ' 禁用（' + list.length + '/' + BAN_SLOTS + '）：</strong><div class="result-ban-chips">' + inner + '</div></div>';
      };
      $('result-bans').innerHTML = '<div class="assign-block result-bans-inner" style="margin-bottom:.7rem">' +
        renderBanSide('A', bansA, 'A') + renderBanSide('B', bansB, 'B') + '</div>';
      this.renderResultSummary();
      this.renderBuilders();
      $('record-note').value = rec.note || '';
      if ($('record-name') && !$('record-name').value) $('record-name').value = this._autoRecordName(rec, false);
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

    uploadCurrentScores: function () {
      const status = $('save-status');
      this.syncManualResults();
      if (!this.manualResults.A || !this.manualResults.B) {
        if (status) status.textContent = '请先完成双方组队（每方 3 支队伍各 3 人）再上传分数。';
        return null;
      }
      const k = 10000 * this.model.k * 0.000834 * 120;
      const overrides = this.storage.loadTeamScoreOverrides();
      const now = new Date().toISOString();
      const self = this;
      let uploaded = 0, overwritten = 0; const skipped = [];
      ['A', 'B'].forEach(function (side) {
        const st = self.builders[side];
        const mr = self.manualResults[side];
        for (let i = 0; i < 3; i++) {
          const team = st.teams[i];
          if (!team || team.length !== 3) continue;
          const score = Math.round(mr.teamScores[i].score);
          const dps = Math.round((score / k) * 1000) / 1000;
          if (!(dps > 0) || !(score > 0)) { skipped.push(team.join('/') + '（分数无效）'); continue; }
          const key = team.slice().sort().join('|');
          const existing = overrides[key];
          if (self._hasDiffScore(existing, dps)) {
            const ans = self.confirmOverwriteScore(team, existing, dps, score);
            if (!ans.ok) { skipped.push(team.join('/') + '（保留已录入 ' + ans.oldScore + ' 分）'); continue; }
            overwritten++;
          }
          overrides[key] = { dps: dps, score: score, source: '人工录入', updatedAt: now, measured: true };
          uploaded++;
        }
      });
      this.storage.saveTeamScoreOverrides(overrides);
      this.model.setTeamOverrides(overrides);
      this.renderScores();
      if (uploaded > 0) this.pushCloud();
      if (status) status.textContent = '已上传 ' + uploaded + ' 支队伍到「人工队分数」' + (overwritten ? '（覆盖 ' + overwritten + ' 支）' : '') + (skipped.length ? '，跳过 ' + skipped.length + ' 条：' + skipped.slice(0, 3).join('；') : '') + '。';
      return { uploaded: uploaded, overwritten: overwritten, skipped: skipped };
    },

    _recordPlayerNames: function (rec) {
      if (rec.mode === 'online' || rec.mode === 'timedpvp') return [rec.playerA || '玩家A', rec.playerB || '玩家B'];
      if (rec.mode === 'human') {
        const prof = (this._profile && this._profile().name) || '你';
        if (rec.playerA || rec.playerB) return [rec.playerA || (rec.humanSide === 'B' ? 'AI' : prof), rec.playerB || (rec.humanSide === 'A' ? 'AI' : prof)];
        return rec.humanSide === 'B' ? ['AI', prof] : [prof, 'AI'];
      }
      if (rec.mode === 'pvp') return [rec.playerA || '玩家A', rec.playerB || '玩家B'];
      return [rec.playerA || '玩家A', rec.playerB || '玩家B'];
    },

    _recordNumberState: function () {
      const records = this.storage.loadRecords();
      let maxNameNum = 0;
      records.forEach(function (r) {
        const m = String((r && r.name) || '').match(/^\s*(\d+)\s*·\s*/);
        if (m) maxNameNum = Math.max(maxNameNum, parseInt(m[1], 10) || 0);
      });
      let seq = 0;
      try { seq = parseInt(localStorage.getItem('wuwa_bp_record_seq_v1') || '0', 10) || 0; } catch (e) { seq = 0; }
      return { maxNameNum: maxNameNum, seq: seq, count: records.length };
    },

    _nextRecordNumber: function () {
      const st = this._recordNumberState();
      return Math.max(st.seq, st.maxNameNum, st.count) + 1;
    },

    _allocRecordNumber: function () {
      const num = this._nextRecordNumber();
      try { localStorage.setItem('wuwa_bp_record_seq_v1', String(num)); } catch (e) {}
      return num;
    },

    _recordAutoName: function (rec, num) {
      const names = this._recordPlayerNames(rec);
      return (num != null ? num : this._nextRecordNumber()) + ' · ' + names[0] + ' vs ' + names[1];
    },

    _autoRecordName: function (rec, allocate) {
      if (allocate) return this._recordAutoName(rec, this._allocRecordNumber());
      return this._recordAutoName(rec);
    },

    _fallbackRecordName: function (recId) {
      const records = this.storage.loadRecords();
      const target = records.find(function (r) { return r.id === recId; });
      if (!target) return '';
      if (target.name) return target.name;
      const usedNos = new Set();
      records.forEach(function (r) { const m = String((r && r.name) || '').match(/^\s*(\d+)\s*·\s*/); if (m) usedNos.add(parseInt(m[1], 10)); });
      const asc = records.slice().sort(function (a, b) { return String(a.createdAt || '').localeCompare(String(b.createdAt || '')); });
      let nextFree = 1;
      for (let i = 0; i < asc.length; i++) {
        const r = asc[i];
        if (r.name) continue;
        while (usedNos.has(nextFree)) nextFree++;
        if (r.id === recId) {
          const nm = this._recordPlayerNames(r);
          return nextFree + ' · ' + nm[0] + ' vs ' + nm[1];
        }
        usedNos.add(nextFree); nextFree++;
      }
      const nm2 = this._recordPlayerNames(target);
      return (asc.length + 1) + ' · ' + nm2[0] + ' vs ' + nm2[1];
    },

    saveCurrentRecord: function () {
      if (!this.pendingRecord) return null;
      if (this.savedRecordId) return this.savedRecordId;
      this.syncManualResults();
      if (!this.manualResults.A || !this.manualResults.B) {
        $('save-status').textContent = '请先完成双方组队：每方 3 支队伍各 3 人（可拖动头像或点「AI推荐一键填入」）。';
        return null;
      }
      const noteEl = $('record-note');
      const nameEl = $('record-name');
      this.pendingRecord.note = noteEl ? noteEl.value.trim() : '';
      const typedName = nameEl ? nameEl.value.trim() : '';
      const allocNo = this._allocRecordNumber();
      const isAuto = (!typedName || typedName === this._autoNameAtFinish || typedName === this.pendingRecord.name);
      this.pendingRecord.name = isAuto ? this._recordAutoName(this.pendingRecord, allocNo) : typedName;
      const msa = $('manual-score-a') ? parseFloat($('manual-score-a').value) : NaN;
      const msb = $('manual-score-b') ? parseFloat($('manual-score-b').value) : NaN;
      this.pendingRecord.manualScores = { A: isFinite(msa) ? msa : null, B: isFinite(msb) ? msb : null };
      const saved = this.storage.addRecord(this.pendingRecord);
      this.savedRecordId = saved.id;
      if ($('record-name')) $('record-name').value = saved.name;
      const btn = $('btn-save-record');
      btn.disabled = true;
      btn.textContent = '已保存';
      $('save-status').textContent = '已保存到 BP 记录「' + saved.name + '」（ID: ' + saved.id + '）';
      this.renderRecords();
      this.renderWeights();
      this.pushRecordsCloud();
      // 自动上传实测分数：只要填了实战分/组队分就同步到「人工队分数」表
      if (isFinite(msa) || isFinite(msb)) {
        this.uploadCurrentScores();
      }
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
        const ae = (typeof document !== 'undefined') ? document.activeElement : null;
        const editing = !!(ae && ae.closest && ae.closest('#records-list input'));
        if (!editing || res.added || res.updated || res.deleted) self.renderRecords();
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
        overrides[e.key] = { dps: e.dps, score: e.score, source: source, updatedAt: now, measured: true };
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

    _recordSideLabel: function (rec, side) {
      if (rec.mode === 'pvp') return '玩家' + side;
      if (rec.mode === 'online' || rec.mode === 'timedpvp') return side === 'A' ? (rec.playerA || '玩家A') : (rec.playerB || '玩家B');
      if (rec.humanSide) return rec.humanSide === side ? '你' : 'AI';
      return side;
    },

    _recordAssignmentForDisplay: function (rec, side) {
      const saved = rec['assignment' + side];
      if (saved && Array.isArray(saved.orderedTeams) && saved.orderedTeams.length === 3) return saved;
      const picks = (rec.picks && Array.isArray(rec.picks[side])) ? rec.picks[side] : [];
      if (picks.length === 9) {
        try {
          const ev = this.model.evaluateAssignment(picks);
          return {
            orderedTeams: ev.orderedTeams.map(function (t) { return t.slice(); }),
            teamScores: ev.teamScores.map(function (ts) {
              return {
                members: ts.team.members.slice(), main: ts.team.main, dps: r1(ts.team.dps), score: r1(ts.score),
                valid: ts.team.valid !== false, weak: !!ts.team.weak, source: ts.team.source || ''
              };
            }),
            totalScore: r1(ev.totalScore), wavesCleared: ev.wavesCleared, finalWavePct: Math.round(ev.finalWavePct * 10) / 10
          };
        } catch (e) { /* fall back to chunked picks */ }
      }
      const teams = [[], [], []];
      picks.forEach(function (n, i) { if (i < 9) teams[Math.floor(i / 3)].push(n); });
      return {
        orderedTeams: teams,
        teamScores: teams.map(function (t) { return { members: t, score: null, dps: null, main: null, valid: true, weak: false, source: '' }; }),
        totalScore: (rec.scores && rec.scores[side] != null) ? rec.scores[side] : null,
        wavesCleared: null, finalWavePct: null
      };
    },

    _recordOrderSteps: function (rec) {
      let hist = Array.isArray(rec.history) ? rec.history.filter(function (h) {
        return h && h.name && (h.side === 'A' || h.side === 'B') && (h.action === 'ban' || h.action === 'pick');
      }) : [];
      if (hist.length) {
        hist = hist.slice();
        if (hist.every(function (h) { return typeof h.actionIndex === 'number'; })) {
          hist.sort(function (a, b) { return a.actionIndex - b.actionIndex; });
        }
        return hist;
      }
      // 旧记录没有 history：按当前 26 步规则顺序 + 双方 bans/picks 数组回退重建
      const actions = (Rules && Array.isArray(Rules.DRAFT_ACTIONS)) ? Rules.DRAFT_ACTIONS : [];
      const cursor = { A: { ban: 0, pick: 0 }, B: { ban: 0, pick: 0 } };
      const out = [];
      actions.forEach(function (a) {
        const arr = a.action === 'ban' ? ((rec.bans && rec.bans[a.side]) || []) : ((rec.picks && rec.picks[a.side]) || []);
        const idx = cursor[a.side][a.action]++;
        if (arr[idx]) out.push({ actionIndex: a.actionIndex, stepNo: a.stepNo, side: a.side, action: a.action, name: arr[idx] });
      });
      return out;
    },

    _renderRecordDetail: function (rec) {
      const self = this;
      const bansA = (rec.bans && rec.bans.A) || [];
      const bansB = (rec.bans && rec.bans.B) || [];
      const picksA = (rec.picks && rec.picks.A) || [];
      const picksB = (rec.picks && rec.picks.B) || [];
      const renderBoard = function (side, bans, picks) {
        const isWinner = rec.winnerSide === side;
        const total = (rec.scores && rec.scores[side] != null) ? rec.scores[side] : null;
        let banHtml = '';
        for (let i = 0; i < BAN_SLOTS; i++) {
          const n = bans[i];
          banHtml += n
            ? ('<span class="slot ban-slot filled ban-filled" title="禁用：' + esc(n) + '">' + avatarImg(n, 'slot-avatar ban-avatar') + '<span class="slot-name">' + esc(n) + '</span><span class="ban-x">✕</span></span>')
            : '<span class="slot ban-slot" title="禁用位 ' + (i + 1) + '">—</span>';
        }
        let pickHtml = '';
        for (let i = 0; i < PICK_SLOTS; i++) {
          const n = picks[i];
          pickHtml += n
            ? ('<span class="slot pick-slot filled" title="选择：' + esc(n) + '">' + avatarImg(n, 'slot-avatar pick-avatar') + '<span class="slot-name">' + esc(n) + '</span></span>')
            : '<span class="slot pick-slot" title="选择位 ' + (i + 1) + '">—</span>';
        }
        return '<div class="card side-board record-bp-board" data-side="' + side + '">' +
          '<div class="board-head"><h3>' + esc(side + ' · ' + self._recordSideLabel(rec, side)) +
          (side === 'A' ? ' <span class="tag tag-a">先手</span>' : ' <span class="tag tag-b">后手</span>') +
          (isWinner ? ' <span class="tag tag-' + side.toLowerCase() + '">胜</span>' : '') + '</h3>' +
          '<span class="record-detail-total">' + (total != null ? r1(total) + ' 分' : '—') + '</span></div>' +
          '<div class="slot-row-label">BAN（' + BAN_SLOTS + '）</div>' +
          '<div class="slot-row record-slot-row">' + banHtml + '</div>' +
          '<div class="slot-row-label">PICK（' + PICK_SLOTS + '）</div>' +
          '<div class="slot-row picks-row record-slot-row">' + pickHtml + '</div>' +
          '</div>';
      };
      const steps = this._recordOrderSteps(rec);
      const orderHtml = steps.length ? steps.map(function (st, idx) {
        const actCls = st.action === 'ban' ? 'ban' : 'pick';
        const actLabel = st.action === 'ban' ? '禁' : '选';
        const auto = (st.auto || st.timeout) ? '<span class="record-order-auto">自动</span>' : '';
        return '<div class="record-order-step ' + actCls + '" title="第' + (idx + 1) + '步 ' + st.side + ' ' + actLabel + ' ' + esc(st.name) + '">' +
          '<span class="record-order-no">' + (idx + 1) + '</span>' +
          '<span class="record-order-side side-' + st.side + '">' + st.side + '</span>' +
          '<span class="record-order-act ' + actCls + '">' + actLabel + '</span>' +
          avatarImg(st.name, 'record-order-avatar') +
          '<span class="record-order-name">' + esc(st.name) + '</span>' + auto +
          '</div>';
      }).join('') : '<span class="muted">该记录没有禁选顺序数据</span>';
      const renderSide = function (side) {
        const asg = self._recordAssignmentForDisplay(rec, side);
        const teams = Array.isArray(asg.orderedTeams) ? asg.orderedTeams : [];
        const tScores = Array.isArray(asg.teamScores) ? asg.teamScores : [];
        const manualArr = (rec.teamManualScores && Array.isArray(rec.teamManualScores[side])) ? rec.teamManualScores[side] : [];
        const total = (rec.scores && rec.scores[side] != null) ? rec.scores[side] : (asg.totalScore != null ? asg.totalScore : null);
        const isWinner = rec.winnerSide === side;
        let teamHtml = '';
        for (let i = 0; i < 3; i++) {
          const info = tScores[i] || {};
          const members = (Array.isArray(teams[i]) && teams[i].length) ? teams[i] : ((info.members && info.members.length) ? info.members : []);
          const manualVal = manualArr[i];
          const hasManual = typeof manualVal === 'number' && isFinite(manualVal) && manualVal > 0;
          const score = (info.score != null && isFinite(info.score)) ? info.score : (hasManual ? manualVal : null);
          const chips = members.map(function (n) {
            return '<span class="record-team-member">' + avatarImg(n, 'record-team-avatar') + '<span class="nm">' + esc(n) + '</span></span>';
          }).join('');
          let sub = '';
          if (hasManual) sub = '实测 ' + esc(manualVal);
          else if (info.dps != null && isFinite(info.dps)) sub = 'DPS ' + r1(info.dps) + '万';
          if (info.source) sub += (sub ? ' · ' : '') + esc(info.source);
          teamHtml += '<div class="record-team-row tier-' + (i + 1) + '">' +
            '<div class="record-team-tier"><strong>T' + (i + 1) + '</strong></div>' +
            '<div class="record-team-members">' + (chips || '<span class="muted">无记录</span>') + '</div>' +
            '<div class="record-team-score">' + (score != null ? (r1(score) + ' 分') : '未记录分数') + (sub ? '<small>' + sub + '</small>' : '') + '</div>' +
            '</div>';
        }
        const extra = [];
        if (asg.wavesCleared != null) extra.push('清完轮次：' + asg.wavesCleared + ' 波');
        if (asg.finalWavePct != null && isFinite(Number(asg.finalWavePct))) extra.push('末波剩余：' + Number(asg.finalWavePct).toFixed(1) + '%');
        return '<div class="record-detail-side' + (isWinner ? ' winner' : '') + '">' +
          '<div class="record-detail-head"><div><strong>' + esc(side + ' · ' + self._recordSideLabel(rec, side)) + '</strong>' +
          (isWinner ? ' <span class="tag tag-' + side.toLowerCase() + '">胜</span>' : '') + '</div>' +
          '<span class="record-detail-total">' + (total != null ? r1(total) + ' 分' : '—') + '</span></div>' +
          '<div class="record-detail-teams">' + teamHtml + '</div>' +
          (extra.length ? '<div class="record-detail-meta">' + esc(extra.join(' · ')) + '</div>' : '') +
          '</div>';
      };
      const meta = [];
      if (rec.note) meta.push('备注：' + rec.note);
      if (rec.scoreUploadedAt) meta.push('实测分数已上传' + (rec.uploadedTeamCount ? (' ' + rec.uploadedTeamCount + ' 支') : '') + ' · 权重学习率×3');
      if (rec.trusted) meta.push('已标记靠谱');
      const open = !!(this.expandedRecords && this.expandedRecords[rec.id]);
      return '<div class="record-detail"' + (open ? '' : ' hidden') + '>' +
        '<div class="record-section-title"><strong>BP 界面</strong><span class="muted">双方 BAN / PICK 按各自选取顺序排列</span></div>' +
        '<div class="boards record-bp-boards">' + renderBoard('A', bansA, picksA) + renderBoard('B', bansB, picksB) + '</div>' +
        '<div class="record-section-title"><strong>禁选顺序（' + steps.length + ' 步）</strong><span class="muted">按实际 BP 时间顺序 1 → ' + steps.length + '</span></div>' +
        '<div class="record-order-grid">' + orderHtml + '</div>' +
        '<details class="record-teams-details"><summary>三队阵容与分数</summary>' +
        '<div class="record-detail-grid">' + renderSide('A') + renderSide('B') + '</div></details>' +
        (meta.length ? '<div class="record-detail-meta">' + esc(meta.join(' · ')) + '</div>' : '') +
        '</div>';
    },

    toggleRecordDetail: function (id) {
      if (!this.expandedRecords) this.expandedRecords = {};
      const open = !this.expandedRecords[id];
      if (open) this.expandedRecords[id] = true; else delete this.expandedRecords[id];
      const items = document.querySelectorAll('#records-list .record-item');
      for (let i = 0; i < items.length; i++) {
        if (items[i].getAttribute('data-record') !== String(id)) continue;
        items[i].classList.toggle('expanded', open);
        const detail = items[i].querySelector('.record-detail');
        if (detail) detail.hidden = !open;
        const btn = items[i].querySelector('[data-toggle-record]');
        if (btn) { btn.setAttribute('aria-expanded', open ? 'true' : 'false'); btn.textContent = open ? '收起阵容' : '展开阵容'; }
        const head = items[i].querySelector('.record-head');
        if (head) {
          head.setAttribute('aria-expanded', open ? 'true' : 'false');
          const hint = head.querySelector('.record-expand-hint');
          if (hint) hint.textContent = open ? '▴' : '▾';
        }
      }
      return open;
    },

    renderRecords: function () {
      const records = this.storage.loadRecords();
      const list = $('records-list');
      if (!records.length) {
        list.innerHTML = '<div class="empty-tip">还没有保存的 BP 记录，先完成一局 BP 并点击「保存 BP 记录」。</div>';
        return;
      }
      const self = this;
      const asc = records.slice().sort(function (a, b) { return String(a.createdAt || '').localeCompare(String(b.createdAt || '')); });
      const usedNos = new Set();
      records.forEach(function (r) { const m = String((r && r.name) || '').match(/^\s*(\d+)\s*·\s*/); if (m) usedNos.add(parseInt(m[1], 10)); });
      const fallbackNo = {};
      let nextFree = 1;
      asc.forEach(function (r) {
        if (r.name) return;
        while (usedNos.has(nextFree)) nextFree++;
        fallbackNo[r.id] = nextFree; usedNos.add(nextFree); nextFree++;
      });
      function displayName(rec) {
        if (rec.name) return rec.name;
        const nm = self._recordPlayerNames(rec);
        return (fallbackNo[rec.id] || 1) + ' · ' + nm[0] + ' vs ' + nm[1];
      }
      const html = records.map(function (rec) {
        const date = new Date(rec.createdAt);
        const dateStr = isNaN(date.getTime()) ? rec.createdAt : date.toLocaleString('zh-CN');
        const picksA = (rec.picks && rec.picks.A || []).join('、');
        const picksB = (rec.picks && rec.picks.B || []).join('、');
        const bansA = (rec.bans && rec.bans.A || []).join('、');
        const bansB = (rec.bans && rec.bans.B || []).join('、');
        let ownerTxt, winTxt;
        if (rec.mode === 'online' || rec.mode === 'timedpvp') {
          ownerTxt = esc(rec.playerA || '玩家A') + ' vs ' + esc(rec.playerB || '玩家B');
          winTxt = '胜者 ' + (rec.winnerSide === 'A' ? esc(rec.playerA || '玩家A') : esc(rec.playerB || '玩家B'));
        } else if (rec.mode === 'pvp') {
          ownerTxt = '双人 BP';
          winTxt = '胜者 ' + rec.winnerSide;
        } else {
          ownerTxt = rec.humanSide ? ('你执掌 ' + rec.humanSide) : '对局';
          winTxt = rec.humanSide ? (rec.winnerSide === rec.humanSide ? '你胜' : 'AI胜') : ('胜者 ' + rec.winnerSide);
        }
        const ms = rec.manualScores && (rec.manualScores.A != null || rec.manualScores.B != null)
          ? (' · 实战 ' + (rec.manualScores.A != null ? rec.manualScores.A : '-') + ' : ' + (rec.manualScores.B != null ? rec.manualScores.B : '-') + ' (B)')
          : '';
        const uploadTxt = rec.scoreUploadedAt
          ? ('<span class="tag-uploaded">实测分数已上传' + (rec.uploadedTeamCount ? (' ' + rec.uploadedTeamCount + ' 支') : '') + ' · 权重学习率×3</span>')
          : '';
        const open = !!(self.expandedRecords && self.expandedRecords[rec.id]);
        return '<div class="record-item' + (rec.trusted ? ' trusted' : '') + (open ? ' expanded' : '') + '" data-record="' + esc(rec.id) + '">' +
          '<div class="record-head" role="button" tabindex="0" aria-expanded="' + (open ? 'true' : 'false') + '" title="点击展开/收起选好的阵容">' +
          '<span class="record-title"><span class="record-title-name">' + esc(displayName(rec)) + '</span> · ' + esc(dateStr) + ' · ' + ownerTxt + ' · ' + winTxt + ' <span class="record-expand-hint">' + (open ? '▴' : '▾') + '</span></span>' +
          '<span class="record-meta">A ' + rec.scores.A + ' : ' + rec.scores.B + ' B · A胜率 ' + (rec.winProbA * 100).toFixed(1) + '%' + esc(ms) + uploadTxt + '</span>' +
          '</div>' +
          '<div class="record-body">' +
          '<div>A 禁：' + esc(bansA) + '<br/>A 选：' + esc(picksA) + '</div>' +
          '<div>B 禁：' + esc(bansB) + '<br/>B 选：' + esc(picksB) + '</div>' +
          '</div>' +
          self._renderRecordDetail(rec) +
          '<div class="record-actions">' +
          '<button type="button" class="btn record-toggle" data-toggle-record="' + esc(rec.id) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' + (open ? '收起阵容' : '展开阵容') + '</button>' +
          '<label><input type="checkbox" class="rec-trusted" data-id="' + esc(rec.id) + '"' + (rec.trusted ? ' checked' : '') + ' /> 靠谱</label>' +
          '<button type="button" class="btn btn-upload-record-scores" data-upload-record="' + esc(rec.id) + '" title="把该记录中各队实战分数上传到服务器队伍分数 CSV">' + (rec.scoreUploadedAt ? '重新上传分数' : '上传分数') + '</button>' +
          '<input type="text" class="record-note-input rec-name" data-id="' + esc(rec.id) + '" placeholder="' + esc(displayName(rec)) + '" title="编辑记录名称（留空显示默认名）" data-fallback="' + esc(displayName(rec)) + '" value="' + esc(rec.name || '') + '" />' +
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

    uploadSingleTeamScore: function (key, rawVal) {
      const status = $('team-scores-status');
      if (!key) { if (status) status.textContent = '缺少队伍标识，无法上传。'; return null; }
      const val = parseFloat(rawVal);
      if (!isFinite(val) || val <= 0) { if (status) status.textContent = '请输入有效的分数（结算分≥100，或 0+1 万 DPS<100）。'; return null; }
      const members = this._teamMembersForKey(key);
      if (!members || members.length !== 3 || new Set(members).size !== 3) { if (status) status.textContent = '队伍成员信息异常，无法上传。'; return null; }
      if (!members.every(function (n) { return Object.prototype.hasOwnProperty.call(this.model.weights, n); }, this)) {
        if (status) status.textContent = '请选择 3 名游戏内存在的不同角色后再上传。';
        return null;
      }
      const k = 10000 * this.model.k * 0.000834 * 120;
      const isScore = val >= 100;
      const dps = isScore ? (val / k) : val;
      const score = Math.round(dps * k);
      const dpsRounded = Math.round(dps * 1000) / 1000;
      if (!isFinite(dpsRounded) || dpsRounded <= 0 || !isFinite(score) || score <= 0) {
        if (status) status.textContent = '数值过小：换算后分数为 0，请输入有效的分数（结算分≥100，或 0+1 万 DPS≥0.001）。';
        return null;
      }
      if (dpsRounded > 40) {
        if (status) status.textContent = '数值过大：0+1 万 DPS 不能超过 40 万，请检查输入。';
        return null;
      }
      const overrides = this.storage.loadTeamScoreOverrides();
      const existing = overrides[key];
      if (this._hasDiffScore(existing, dpsRounded)) {
        const ans = this.confirmOverwriteScore(members, existing, dpsRounded, score);
        if (!ans.ok) { if (status) status.textContent = '已取消：保留该队伍已录入的 ' + ans.oldScore + ' 分。'; return null; }
      }
      const now = new Date().toISOString();
      overrides[key] = { dps: dpsRounded, score: score, source: '人工录入', updatedAt: now, measured: true };
      this.storage.saveTeamScoreOverrides(overrides);
      this.model.setTeamOverrides(overrides);
      const entryForExpand = this.model.validTeams.get(key);
      const mainForExpand = entryForExpand && entryForExpand.main ? entryForExpand.main : members[0];
      if (mainForExpand && this.manualTeamExpanded[mainForExpand] === undefined) this.manualTeamExpanded[mainForExpand] = true;
      this.renderScores();
      this.pushCloud();
      if (status) status.textContent = '已上传 ' + members.join(' / ') + ' → ' + score + ' 分（' + dpsRounded + '万 DPS），已同步云端。';
      return { key: key, members: members.slice(), score: score, dps: dpsRounded };
    },

    // 「上传单队分数」：按强度排序的头像网格（默认收起，可展开全部）
    renderManualTeamPool: function () {
      const el = $('manual-team-pool');
      if (!el) return;
      const self = this;
      const ordered = this._orderedRoster();
      const list = ordered.list;
      const dpsMap = ordered.dpsMap;
      const showAll = this.manualPoolExpanded;
      const visible = showAll ? list : list.slice(0, 22);
      let html = '';
      visible.forEach(function (c) {
        const picked = self.manualPicks.indexOf(c.name) !== -1;
        html += '<button type="button" class="char-btn manual-pool-char' + (picked ? ' picked' : '') + '" data-name="' + esc(c.name) + '" title="' + esc(c.name + ' · 最高队 ' + dpsMap[c.name].toFixed(2) + '万') + '">' +
          avatarImg(c.name, 'char-avatar') +
          '<span class="char-name">' + esc(c.name) + '</span></button>';
      });
      el.innerHTML = html;
      const toggle = $('btn-manual-pool-toggle');
      if (toggle) toggle.textContent = showAll ? '收起' : ('展开全部（' + list.length + '）');
    },

    // 3 个槽位（显示已选队员头像）
    renderManualTeamSlots: function () {
      for (let i = 0; i < 3; i++) {
        const slot = $('manual-slot-' + (i + 1));
        if (!slot) continue;
        const name = this.manualPicks[i] || '';
        if (name) {
          slot.innerHTML = avatarImg(name, 'manual-slot-avatar') + '<span class="char-name">' + esc(name) + '</span>';
          slot.classList.add('filled');
          slot.dataset.name = name;
        } else {
          slot.innerHTML = '<span class="manual-slot-ph">队员' + (i + 1) + '</span>';
          slot.classList.remove('filled');
          slot.removeAttribute('data-name');
        }
      }
    },

    manualPickChar: function (name) {
      const i = this.manualPicks.indexOf(name);
      if (i !== -1) {
        // 再点一下：取消选中
        this.manualPicks.splice(i, 1);
      } else {
        if (this.manualPicks.length >= 3) {
          const status = $('manual-add-status');
          if (status) status.textContent = '已选满 3 名队员，先点掉一个再选。';
          return;
        }
        this.manualPicks.push(name);
      }
      this.renderManualTeamPool();
      this.renderManualTeamSlots();
    },

    manualUnpickChar: function (name) {
      const i = this.manualPicks.indexOf(name);
      if (i === -1) return;
      this.manualPicks.splice(i, 1);
      this.renderManualTeamPool();
      this.renderManualTeamSlots();
    },

    // 自由录入单支队伍分数（3 个槽位 + 分数/DPS）
    submitManualTeam: function () {
      const status = $('manual-add-status') || $('team-scores-status');
      const scoreInput = $('manual-team-score');
      const rawScore = (scoreInput && scoreInput.value || '').trim();
      const picks = this.manualPicks;
      if (picks.length < 3 || !rawScore) { if (status) status.textContent = '请先点选 3 名队员，再填分数/DPS。'; return; }
      const key = picks.slice().sort().join('|');
      const res = this.uploadSingleTeamScore(key, rawScore);
      if (res) {
        if (status) status.textContent = '已上传 ' + res.members.join(' / ') + ' → ' + res.score + ' 分（' + res.dps + '万 DPS），已同步云端。';
        // 上传后保留已选角色，只清空分数框
        if (scoreInput) scoreInput.value = '';
      } else {
        const ts = $('team-scores-status');
        if (status && ts) status.textContent = ts.textContent;
      }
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
        this.pushBlacklistCloud();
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

    _teamMembersForKey: function (key) {
      const e = this.model.validTeams.get(key);
      if (e && Array.isArray(e.members)) return e.members.slice();
      return key.split('|').map(function (s) { return s.trim(); }).filter(Boolean);
    },

    _applyManualGroupExpanded: function (main, head, expanded) {
      const val = !!expanded;
      this.manualTeamExpanded[main] = val;
      if (!head) return;
      const group = head.parentElement;
      const rows = group ? group.querySelector('.manual-main-rows') : null;
      if (rows) rows.hidden = !val;
      head.setAttribute('aria-expanded', val ? 'true' : 'false');
      const caret = head.querySelector('.manual-caret');
      if (caret) caret.textContent = val ? '▾' : '▸';
    },

    renderScores: function () {
      this.renderManualTeamList();
      this.renderTeamTable();
    },

    renderManualTeamList: function () {
      const el = $('team-manual-list');
      if (!el) return;
      const sumEl = $('manual-team-summary');
      const self = this;
      const ov = this.storage.loadTeamScoreOverrides();
      const keys = Object.keys(ov || {}).filter(function (key) {
        const o = ov[key];
        return !!key && !!o && typeof o === 'object' && !Array.isArray(o);
      });
      if (!keys.length) {
        el.innerHTML = '<div class="empty-tip">还没有人工录入的队伍。在下方「预测分数表」里找到队伍填分点「上传」，或点「上传 team_scores.csv」导入。</div>';
        if (sumEl) sumEl.textContent = '共 0 支人工队伍';
        this._manualGroupMains = [];
        return;
      }
      const k = 10000 * this.model.k * 0.000834 * 120;
      const qRaw = (this.manualTeamSearch || '').trim();
      const hasQ = !!normalizeSearchQuery(qRaw);
      // 按主C分组
      const groups = Object.create(null);
      const blacklistNow = (this.storage.loadTeamBlacklist && this.storage.loadTeamBlacklist()) || {};
      keys.forEach(function (key) {
        const o = ov[key];
        const sorted = key.split('|').map(function (s) { return s.trim(); }).filter(Boolean).sort().join('|');
        const entry = self.model.validTeams.get(key) || self.model.validTeams.get(sorted);
        let main = entry ? entry.main : null;
        const members = (entry && Array.isArray(entry.members)) ? entry.members.slice() : self._teamMembersForKey(key);
        if (!main) main = members[0] || '';
        if (!main) return;
        if (!groups[main]) groups[main] = [];
        groups[main].push({ key: key, sortedKey: sorted, o: o, members: members, main: main, invalid: !entry });
      });
      const mainList = Object.keys(groups).sort(function (a, b) { return a.localeCompare(b, 'zh'); });
      self._manualGroupMains = mainList;
      let html = '<div class="manual-team-list">';
      let totalShown = 0, shownGroups = 0;
      mainList.forEach(function (main) {
        const allItems = groups[main];
        const items = hasQ ? allItems.filter(function (it) {
          return it.main === main && it.members.some(function (n) { return matchNameQuery(n, qRaw); });
        }) : allItems;
        if (!items.length) return;
        totalShown += items.length;
        shownGroups++;
        const expanded = self.manualTeamExpanded[main] !== undefined ? !!self.manualTeamExpanded[main] : hasQ;
        html += '<div class="manual-team-group">' +
          '<div class="manual-main-head" data-main="' + esc(main) + '" role="button" tabindex="0" aria-expanded="' + (expanded ? 'true' : 'false') + '">' +
            '<span class="manual-caret" aria-hidden="true">' + (expanded ? '▾' : '▸') + '</span>' +
            avatarImg(main, '') + '<span>' + esc(main) + '</span>' +
            '<span class="muted">' + items.length + ' 支' + (hasQ ? (' / 共 ' + allItems.length + ' 支') : '') + '</span>' +
          '</div>' +
          '<div class="manual-main-rows"' + (expanded ? '' : ' hidden') + '>';
        items.forEach(function (it) {
          const key = it.key, o = it.o, members = it.members;
          const partners = members.filter(function (n) { return n !== main; });
          let chips = '';
          partners.forEach(function (n) { chips += memberChip(n); });
          const score = (typeof o.score === 'number' && isFinite(o.score)) ? o.score : Math.round((Number(o.dps) || 0) * k);
          const isBlacklisted = !!(blacklistNow[key] || (it.sortedKey && blacklistNow[it.sortedKey]));
          const metaTxt = it.invalid ? (isBlacklisted ? ('已被拉黑 · 不参与模型（' + r1(o.dps) + '万）') : ('成员信息异常 · 无法应用（' + r1(o.dps) + '万）')) : (r1(o.dps) + '万 · ' + (o.source || '人工录入'));
          html += '<div class="team-row manual-row" data-key="' + esc(key) + '">' +
            '<span class="tr-name">' + chips + '</span>' +
            '<span class="tr-score">' + score + ' 分</span>' +
            '<span class="tr-meta" title="' + esc(metaTxt) + '">' + esc(metaTxt) + '</span>' +
            '<div class="tr-upload">' +
              '<input type="number" class="team-row-score" data-key="' + esc(key) + '" min="0" step="1" inputmode="numeric" placeholder="' + score + '" title="改分数后点「更新」" />' +
              '<button type="button" class="btn btn-upload-single" data-key="' + esc(key) + '">更新</button>' +
              '<button type="button" class="btn danger btn-delete-manual" data-key="' + esc(key) + '">删除</button>' +
            '</div>' +
          '</div>';
        });
        html += '</div></div>';
      });
      html += '</div>';
      el.innerHTML = totalShown ? html : '<div class="empty-tip">没有匹配的人工队伍</div>';
      if (sumEl) {
        let txt = '共 ' + keys.length + ' 支人工队伍';
        if (hasQ) txt += ' · 显示 ' + totalShown + ' 支（' + shownGroups + ' 个角色）· 匹配「' + qRaw + '」';
        txt += ' · 点击角色标题展开/折叠';
        sumEl.textContent = txt;
      }
    },

    deleteTeamScore: function (key) {
      const overrides = this.storage.loadTeamScoreOverrides();
      if (!overrides[key]) {
        const status = $('team-scores-status');
        if (status) status.textContent = '该队伍在服务器上没有人工分数，无需删除。';
        return;
      }
      delete overrides[key];
      this.storage.saveTeamScoreOverrides(overrides);
      const deleted = this.storage.loadDeletedTeamScores();
      deleted[key] = new Date().toISOString();
      this.storage.saveDeletedTeamScores(deleted);
      this.model.setTeamOverrides(overrides);
      this.renderScores();
      this.pushCloud();
      const status = $('team-scores-status');
      if (status) status.textContent = '已删除该队伍的人工分数（已同步云端），恢复预设值。';
    },

    // 标记为猎奇并删除（加入黑名单，从预设表移除，AI 不再使用）
    markWeirdTeam: function (key) {
      const bl = this.storage.loadTeamBlacklist();
      bl[key] = { reason: '猎奇', note: '预设猎奇队伍，手动删除', updatedAt: new Date().toISOString() };
      this.storage.saveTeamBlacklist(bl);
      this.model.setTeamBlacklist(bl);
      this.pushBlacklistCloud();
      this.renderScores();
      this.renderReports();
      const status = $('team-scores-status');
      if (status) status.textContent = '已将该队伍标记为猎奇并删除（从预设表移除，AI 不再使用）。';
    },

    // 导出黑名单为 JSON（交给开发者永久删除）
    exportBlacklist: function () {
      const bl = this.storage.loadTeamBlacklist();
      const keys = Object.keys(bl);
      if (!keys.length) {
        const status = $('team-scores-status');
        if (status) status.textContent = '黑名单为空，没有要导出的队伍。';
        return;
      }
      const data = keys.map(function (k) {
        return { key: k, members: k.split('|'), reason: (bl[k] && bl[k].reason) || '' };
      });
      const json = JSON.stringify({ exportedAt: new Date().toISOString(), count: keys.length, blacklist: data }, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'blacklist.json';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      const status = $('team-scores-status');
      if (status) status.textContent = '已导出黑名单（' + keys.length + ' 支）为 blacklist.json，请保存后把文件路径告诉开发者永久删除。';
    },

    _updateWeirdCount: function () {
      const n = document.querySelectorAll('#team-table-groups .team-select:checked').length;
      const el = $('weird-count');
      if (el) el.textContent = n;
    },

    // 批量把勾选的队伍标记为猎奇并删除
    batchMarkWeird: function () {
      const checked = document.querySelectorAll('#team-table-groups .team-select:checked');
      const keys = [];
      checked.forEach(function (cb) { keys.push(cb.getAttribute('data-key')); });
      if (!keys.length) {
        const status = $('team-scores-status');
        if (status) status.textContent = '请先勾选要删除的队伍（队伍前的复选框）。';
        return;
      }
      const self = this;
      const names = keys.map(function (k) { const e = self.model.validTeams.get(k); return e ? e.members.join('/') : k.split('|').join('/'); });
      if (!(typeof window.confirm === 'function' && window.confirm('确定把下面 ' + keys.length + ' 支队伍标记为猎奇并删除吗？\n\n' + names.join('\n') + '\n\n删除后从预设表移除，AI 不再使用。'))) return;
      const bl = this.storage.loadTeamBlacklist();
      const now = new Date().toISOString();
      keys.forEach(function (k) { bl[k] = { reason: '猎奇', note: '预设猎奇队伍，手动删除', updatedAt: now }; });
      this.storage.saveTeamBlacklist(bl);
      this.model.setTeamBlacklist(bl);
      this.pushBlacklistCloud();
      this.renderScores();
      this.renderReports();
      this._updateWeirdCount();
      const status = $('team-scores-status');
      if (status) status.textContent = '已批量标记 ' + keys.length + ' 支队伍为猎奇并删除（从预设表移除）。';
    },

    // ================= 预设分数表（按主C分组，搜索/折叠/单队转录为人工录入） =================
    _sortedTeamEntries: function () {
      const arr = [];
      this.model.validTeams.forEach(function (e, k) { arr.push(e); });
      const groups = {};
      arr.forEach(function (e) {
        if (!groups[e.main]) groups[e.main] = { main: e.main, teams: [] };
        groups[e.main].teams.push(e);
      });
      const list = Object.keys(groups).map(function (m) { return groups[m]; });
      const kSort = 10000 * this.model.k * 0.000834 * 120;
      const scoreOf = function (e) { return (e._predictedScore != null) ? e._predictedScore : e.dps * kSort; };
      list.forEach(function (g) {
        g.teams.sort(function (a, b) { return scoreOf(b) - scoreOf(a); });
        g.best = scoreOf(g.teams[0]);
      });
      list.sort(function (a, b) { return (b.best - a.best) || a.main.localeCompare(b.main, 'zh'); });
      return list;
    },

    renderTeamTable: function () {
      const wrap = $('team-table-groups');
      const sumEl = $('team-table-summary');
      if (!wrap) return;
      const q = (this.teamSearch || '').trim();
      const onlyManual = this.teamFilter === 'manual';
      const groups = this._sortedTeamEntries();
      const k = 10000 * this.model.k * 0.000834 * 120;
      let totalShown = 0, manualShown = 0;
      let html = '';
      groups.forEach(function (g) {
        const teams = g.teams.filter(function (e) {
          if (onlyManual && e.conf !== 'manual') return false;
          if (q) return e.members.some(function (n) { return matchNameQuery(n, q); });
          return true;
        });
        if (!teams.length) return;
        totalShown += teams.length;
        teams.forEach(function (e) { if (e.conf === 'manual') manualShown++; });
        const collapsed = !q && !onlyManual;
        html += '<div class="team-main-group"><div class="team-main-head">' + avatarImg(g.main, '') +
          '<span>' + esc(g.main) + '</span><span class="muted">' + teams.length + ' 支</span></div>' +
          '<div class="team-main-rows"' + (collapsed ? ' hidden' : '') + '>';
        teams.forEach(function (e) {
          const partners = e.members.filter(function (n) { return n !== e.main; });
          let chips = '';
          partners.forEach(function (n) { chips += memberChip(n); });
          const score = Math.round((e._predictedScore != null) ? e._predictedScore : e.dps * k);
          const key = e.members.slice().sort().join('|');
          const isManual = e.conf === 'manual';
          html += '<div class="team-row' + (e.weak ? ' weak-row' : '') + (isManual ? ' manual-row' : '') + '" data-key="' + esc(key) + '">' +
            '<input type="checkbox" class="team-select" data-key="' + esc(key) + '" title="勾选以批量标记猎奇" />' +
            '<span class="tr-name">' + chips + '</span>' +
            '<span class="tr-score">' + score + ' 分</span>' +
            '<span class="tr-meta" title="' + esc(e.source || jsSourceShort(e)) + '">' + r1(e._predictedScore != null ? e._predictedScore / k : e.dps) + '万 · ' + esc(jsSourceShort(e)) +
              (isManual ? ' · 人工录入' : '') + (e.weak ? ' · 低于3500' : '') + '</span>' +
            '<div class="tr-upload">' +
              '<input type="number" class="team-row-score" data-key="' + esc(key) + '" min="0" step="1" inputmode="numeric" placeholder="' + score + '" title="输入新分数后点「上传」转录为人工录入" />' +
              '<button type="button" class="btn btn-upload-single" data-key="' + esc(key) + '">上传</button>' +
              '<button type="button" class="btn danger btn-weird-team" data-key="' + esc(key) + '" title="标记为猎奇并删除（从预设表移除，AI 不再使用）">猎奇</button>' +
            '</div>' +
          '</div>';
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
      if (sumEl) {
        let txt = '显示 ' + totalShown + ' 支队伍';
        if (onlyManual) txt += '（仅人工录入 ' + manualShown + ' 支）';
        else if (manualShown > 0) txt += '（其中人工录入 ' + manualShown + ' 支）';
        if (q) txt += ' · 匹配「' + q + '」';
        txt += ' · 点击主C标题展开/折叠';
        sumEl.textContent = txt;
      }
      wrap.innerHTML = html || '<div class="empty-tip">没有匹配的队伍</div>';
    },

    _alive: function () {
      return typeof document !== 'undefined' && !!document && !!document.getElementById;
    },

    // 下载版本号：每次下载 +0.01（v0.01 / v0.02 …），存 localStorage
    _bumpDownloadVersion: function () {
      let n = 0;
      try { n = parseInt((typeof localStorage !== 'undefined' && localStorage) ? (localStorage.getItem('wuwa_bp_manual_dl_ver') || '0') : '0', 10) || 0; } catch (e) { n = 0; }
      n += 1;
      try { if (typeof localStorage !== 'undefined' && localStorage) localStorage.setItem('wuwa_bp_manual_dl_ver', String(n)); } catch (e) {}
      return 'v' + (n / 100).toFixed(2);
    },

    // 下载预测分数（内置/参考的 545 支队伍总表）
    downloadPresetCsv: function () {
      const status = $('team-scores-status');
      const k = 10000 * this.model.k * 0.000834 * 120;
      const escCsv = function (v) { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? ('"' + s.replace(/"/g, '""') + '"') : s; };
      const lines = ['主C,队友1,队友2,队伍,约合分数,DPS(万),数据来源,来源类型,是否低于3500分档'];
      const groups = this._sortedTeamEntries();
      groups.forEach(function (g) {
        g.teams.forEach(function (e) {
          const partners = e.members.filter(function (n) { return n !== e.main; });
          const srcType = e.conf === 'manual' ? '人工录入' : (e.conf === 'high' ? '拉表' : (e.conf === 'title' ? '视频标题' : (e.conf === 'default' ? '默认4000' : '参考')));
          const sc = (e._predictedScore != null) ? e._predictedScore : e.dps * k;
          lines.push([e.main, partners[0] || '', partners[1] || '', e.members.join('/'), Math.round(sc), r1(sc / k), e.source || '', srcType, e.weak ? '是' : '否'].map(escCsv).join(','));
        });
      });
      const csvText = lines.join('\n') + '\n';
      const version = this._bumpDownloadVersion();
      const blob = new Blob(['﻿' + csvText], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = '预测分数_' + version + '.csv';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      if (status) status.textContent = '已下载预测分数 ' + version + '（共 ' + (lines.length - 1) + ' 支队伍）';
      return lines.length - 1;
    },

    // 下载人工录入分数（key,members,dps,score,source,updatedAt 格式，与服务端一致，带版本号）
    downloadRawTeamCsv: function () {
      const status = $('team-scores-status');
      const overrides = this.storage.loadTeamScoreOverrides();
      let csvText = 'key,members,dps,score,source,updatedAt\n';
      if (this.cloud && typeof this.cloud.overridesToCsv === 'function') csvText = this.cloud.overridesToCsv(overrides);
      else if (W.Cloud && typeof W.Cloud.overridesToCsv === 'function') csvText = W.Cloud.overridesToCsv(overrides);
      const version = this._bumpDownloadVersion();
      const blob = new Blob(['﻿' + csvText], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = '人工录入分数_' + version + '.csv';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      if (status) status.textContent = '已下载人工录入分数 ' + version + '（' + Object.keys(overrides).length + ' 支队伍，请保存到 分数表留档 文件夹）';
      return Object.keys(overrides).length;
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
          local[k] = { dps: r.dps, score: r.score, source: r.source || '人工录入（云端）', updatedAt: r.updatedAt || '' };
          updated++;
        });
        self.storage.saveTeamScoreOverrides(local);
        self.model.setTeamOverrides(local);
        self.renderScores();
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
      const deleted = this.storage.loadDeletedTeamScores();
      const delCount = Object.keys(deleted).length;
      this._setCloudStatus('云同步：正在上传 ' + Object.keys(overrides).length + ' 支队伍' + (delCount ? ('、删除 ' + delCount + ' 支') : '') + '…');
      return this.cloud.push(overrides, deleted).then(function (merged) {
        if (!self._alive()) return 0;
        const local = self.storage.loadTeamScoreOverrides();
        Object.keys(merged || {}).forEach(function (k) {
          const r = merged[k];
          if (!r || typeof r.dps !== 'number') return;
          const l = local[k];
          if (!l || !l.updatedAt || !r.updatedAt || r.updatedAt >= l.updatedAt) local[k] = { dps: r.dps, score: r.score, source: r.source || '人工录入（云端）', updatedAt: r.updatedAt || '' };
        });
        self.storage.saveTeamScoreOverrides(local);
        // 墓碑已由服务端应用，清除本地删除记录
        self.storage.saveDeletedTeamScores({});
        self.model.setTeamOverrides(local);
        self.renderScores();
        self._setCloudStatus('云同步：已上传 ' + Object.keys(overrides).length + ' 支队伍' + (delCount ? ('、删除 ' + delCount + ' 支') : '') + '，云端共 ' + Object.keys(merged || {}).length + ' 支（' + new Date().toLocaleTimeString('zh-CN') + '）');
        return Object.keys(overrides).length;
      }).catch(function (e) {
        if (self._alive()) self._setCloudStatus('云同步：上传失败（' + (e && e.message ? e.message : '网络错误') + '），数据已保存在本地');
        return 0;
      });
    },

    // 刷新：先拉取云端，再把本地（含删除墓碑）同步上去
    refreshCloud: function () {
      const self = this;
      if (!this.cloud) { this._setCloudStatus('云同步：未启用（使用本地数据）'); return Promise.resolve(0); }
      return this.pullCloud(false).then(function () {
        return self.pushCloud();
      });
    },

    // ================= 黑名单云同步（举报「不可能」/「猎奇」/移除 都同步） =================
    autoPullBlacklistCloud: function () {
      return this.pullBlacklistCloud();
    },

    pullBlacklistCloud: function () {
      const self = this;
      if (!this.cloud) return Promise.resolve(0);
      return this.cloud.pullBlacklist().then(function (remote) {
        if (!self._alive()) return 0;
        const local = self.storage.loadTeamBlacklist();
        const deleted = self.storage.loadDeletedBlacklist();
        let changed = 0;
        Object.keys(remote.deleted || {}).forEach(function (k) {
          const ts = remote.deleted[k];
          const entry = local[k];
          if (entry && entry.updatedAt && ts < entry.updatedAt) return;
          if (local[k]) { delete local[k]; changed++; }
          if (!deleted[k] || deleted[k] < ts) deleted[k] = ts;
        });
        Object.keys(remote.blacklist || {}).forEach(function (k) {
          const r = remote.blacklist[k];
          const rTs = (r && r.updatedAt) || '';
          if (!rTs) return;
          if (deleted[k] && rTs <= deleted[k]) return;
          const l = local[k];
          if (!l || rTs >= (l.updatedAt || '')) { local[k] = r; changed++; }
        });
        self.storage.saveTeamBlacklist(local);
        self.storage.saveDeletedBlacklist(deleted);
        self.model.setTeamBlacklist(local);
        self.renderScores();
        self.renderReports();
        return changed;
      }).catch(function () { return 0; });
    },

    pushBlacklistCloud: function () {
      const self = this;
      if (!this.cloud) return Promise.resolve(0);
      const bl = this.storage.loadTeamBlacklist();
      const deleted = this.storage.loadDeletedBlacklist();
      return this.cloud.pushBlacklist(bl, deleted).then(function (merged) {
        if (!self._alive()) return 0;
        self.storage.saveTeamBlacklist(merged.blacklist || {});
        self.storage.saveDeletedBlacklist(merged.deleted || {});
        self.model.setTeamBlacklist(merged.blacklist || {});
        self.renderScores();
        self.renderReports();
        return Object.keys(bl).length;
      }).catch(function () { return 0; });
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
            (rec.trusted ? ' checked' : '') + ' /> ' + esc(ds) + ' · ' + esc(rec.mode === 'online' ? '线上BP' : (rec.mode === 'timedpvp' ? '线上限时BP' : (rec.mode === 'pvp' ? '双人BP' : (rec.humanSide ? ('你' + rec.humanSide) : '对局')))) + ' · ' +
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
