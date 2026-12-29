/* 队伍强度 / 终焉矩阵 S2P3 奇点扩张接力计分 / 胜率模型（纯逻辑，无 DOM 依赖） */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory(require('./data.js'));
  } else {
    root.WuwaBP = root.WuwaBP || {};
    root.WuwaBP.Model = factory(root.WuwaBP.Data);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Data) {
  'use strict';

  const RAW = Data.RAW;
  const EPS = 1e-9;

  function deepCopy(obj) { return JSON.parse(JSON.stringify(obj)); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function sortedKey(arr) { return arr.slice().sort().join('|'); }
  const DEFAULT_WEIGHT = Object.freeze({ base: 4.0, f2: 1.0, f3: 1.0, element: '多属性' });
  // 三角色顺序：1/2/3 队的所有排列（避免每次调用重新分配）
  const ORDER_PERMS = [
    [[0]],
    [[0, 1], [1, 0]],
    [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]
  ];

  // 简化三人排列（3! = 6 种）
  const PERMS3 = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  const PERMS_ORDER3 = PERMS3;
  // 减抗/无视抗性的作用范围（按角色材料拆分）：team=全队减抗/无视；self=只对自身伤害生效
  const TEAM_RES_IGNORE = { '洛瑟菈': '冷凝', '露帕': '热熔', '菲比': '衍射' };
  const SELF_RES_IGNORE = { '穗穗': '湮灭', '千咲': '湮灭', '达妮娅': '热熔' };
  const HYBRID_MAIN_HEALERS = { '尤诺': true, '布兰特': true };

  function ScoreModel(rawData) {
    this.raw = rawData || RAW;
    this.weights = deepCopy(this.raw.weights);
    this.waves = this.raw.waves.slice();
    this.k = this.raw.k_template || 0.57;
    this.winProbK = (typeof this.raw.win_prob_k === 'number') ? this.raw.win_prob_k : 10;
    this.winProbClamp = 0.01;
    const rr = this.raw.res_rules || {};
    this.resNormal = (typeof rr.normal === 'number') ? rr.normal : 0.20;
    this.resHigh = (typeof rr.high === 'number') ? rr.high : 0.40;
    this.resIgnore = (typeof rr.ignore === 'number') ? rr.ignore : 0.85;
    this.currentBuff = this.raw.default_buff_id || '43';
    this.roleTagsByName = {};
    this._nameIdx = new Map();
    this.rosterMain = new Set();
    this.raw.roster.forEach(function (c, i) { if (c && c.name) { this.roleTagsByName[c.name] = c.role_tags || ''; this._nameIdx.set(c.name, i); if (c.is_main) this.rosterMain.add(c.name); } }, this);
    this._rosterSize = this._nameIdx.size;
    this.teamEnvProfiles = new Map();
    const tenv = this.raw.team_env || {};
    Object.keys(tenv).forEach(function (k) { this.teamEnvProfiles.set(k, tenv[k]); }, this);
    this.nextOnlySet = new Set(this.raw.next_only_supports || []);
    this.coreHealerSet = new Set();
    Object.keys(this.weights).forEach(function (n) { if (this.weights[n] && this.weights[n].is_2vigor) this.coreHealerSet.add(n); }, this);
    this.teamCache = new Map();
    this.quickCache = new Map();
    this.assignCache = new Map();
    this.pickCtxCache = new Map();
    this._cacheEpoch = 1;
    this.currentTeamOverrides = {};
    this.teamBlacklist = new Set();
    this._buildIgnoreMap();
    this._buildValidTeams();
  }

  // 队伍角色标签（用于特性判定，如 震谐/谐度）
  ScoreModel.prototype.teamRoleTags = function (teamInfo) {
    let out = '';
    const members = (teamInfo && teamInfo.members) || [];
    for (let i = 0; i < members.length; i++) out += (this.roleTagsByName[members[i]] || '') + '|';
    return out;
  };

  ScoreModel.prototype.setBuff = function (buffId) {
    if (this.raw.buffs && this.raw.buffs[buffId]) this.currentBuff = buffId;
    return this.currentBuff;
  };
  ScoreModel.prototype.getBuff = function () { return this.currentBuff; };

  // 合法配队数据库 + 人工上传覆盖：内置合法队伍优先查表；任意 3 人组合被人工上传分数后也作为有效队伍加入
  ScoreModel.prototype._buildValidTeams = function (teamOverrides) {
    if (teamOverrides === undefined) teamOverrides = this.currentTeamOverrides || {};
    if (!teamOverrides || typeof teamOverrides !== 'object') teamOverrides = {};
    this.validTeams = new Map();
    this.validTeamsByChar = new Map();
    this.charBestDpsCache = new Map();
    const minScore = (typeof this.raw.min_team_score === 'number') ? this.raw.min_team_score : 3500;
    const self = this;
    function dpsToScore(dps) { return dps * 10000 * self.k * 0.000834 * 120; }
    function hasValidDps(o) { return !!(o && typeof o.dps === 'number' && isFinite(o.dps) && o.dps > 0); }
    function addEntry(entry) {
      const key = sortedKey(entry.members);
      self.validTeams.set(key, entry);
      for (let j = 0; j < 3; j++) {
        const n = entry.members[j];
        if (!self.validTeamsByChar.has(n)) self.validTeamsByChar.set(n, []);
        self.validTeamsByChar.get(n).push(entry);
      }
    }
    const list = this.raw.valid_teams || [];
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!t || !Array.isArray(t.members) || t.members.length !== 3) continue;
      const key = sortedKey(t.members);
      const o = Object.prototype.hasOwnProperty.call(teamOverrides, key) ? teamOverrides[key] : null;
      const hasOverride = hasValidDps(o);
      // 被举报「队伍不可能」拉黑的队伍始终不参与模型（黑名单优先于上传分数）
      if (this.teamBlacklist && this.teamBlacklist.has(key)) continue;
      const entry = {
        members: t.members.slice(),
        dps: t.dps,
        main: t.main || t.members[0],
        source: t.source || '',
        conf: t.conf || 'normal',
        weak: !!t.weak,
        valid: true
      };
      if (hasOverride) {
        entry.dps = Math.round(Math.max(0.5, Math.min(40, o.dps)) * 1000) / 1000;
        entry.source = '手动上传分数' + (o.source ? (' · ' + o.source) : '');
        entry.conf = 'manual';
        entry.weak = dpsToScore(entry.dps) < minScore - 1e-6;
      }
      entry._dpsEff = entry.weak ? entry.dps * 0.6 : entry.dps;
      entry._profile = this.teamEnvProfiles.get(key) || null;
      // 默认 4000/3500 占位队不叠加本期角色强化（否则占位分被放大、明显超过拉表队）；只有非占位样本吃角色增益
      entry._roleBuff = (entry.conf === 'default') ? 1 : ((entry._profile && entry._profile.length >= 7) ? entry._profile[6] : 1);
      entry._pickDps = entry._dpsEff;
      entry._midx = [this._nameIdx.get(t.members[0]), this._nameIdx.get(t.members[1]), this._nameIdx.get(t.members[2])];
      addEntry(entry);
    }
    // 未收录/任意 3 人组合的人工上传覆盖：动态创建有效队伍（只接受 3 名已知且互不重复的角色）
    Object.keys(teamOverrides).forEach(function (key) {
      if (self.validTeams.has(key)) return;
      if (self.teamBlacklist && self.teamBlacklist.has(key)) return;
      const o = teamOverrides[key];
      if (!hasValidDps(o)) return;
      const members = String(key).split('|').map(function (s) { return s.trim(); }).filter(Boolean);
      if (members.length !== 3 || new Set(members).size !== 3) return;
      if (members.some(function (n) { return !self._nameIdx.has(n) || !self.weights[n]; })) return;
      const dps = Math.round(Math.max(0.5, Math.min(40, o.dps)) * 1000) / 1000;
      const main = self.chooseMain(members);
      const entry = {
        members: members,
        dps: dps,
        main: main,
        source: '手动上传分数' + (o.source ? (' · ' + o.source) : ''),
        conf: 'manual',
        weak: dpsToScore(dps) < minScore - 1e-6,
        valid: true
      };
      entry._dpsEff = entry.weak ? entry.dps * 0.6 : entry.dps;
      entry._profile = self.teamEnvProfiles.get(key) || null;
      entry._roleBuff = (entry._profile && entry._profile.length >= 7) ? entry._profile[6] : 1;
      entry._pickDps = entry._dpsEff;
      entry._midx = members.map(function (n) { return self._nameIdx.get(n); });
      addEntry(entry);
    });
    // 预计算每名角色参与的最高队伍 DPS（角色池排序/提示高频调用）
    const bestMap = this.charBestDpsCache;
    this.validTeamsByChar.forEach(function (arr, n) {
      let best = 0;
      for (let i = 0; i < arr.length; i++) if (arr[i].dps > best) best = arr[i].dps;
      bestMap.set(n, best);
    });
    // AI 候选排序也感知环境：用五波平均有效乘数（含最优 Buff/抗性/特性/角色强化/拐冲突）校正 _pickDps
    this.validTeams.forEach(function (entry) {
      try {
        const effs = self._ensureWaveDps(entry);
        const base = entry.dps * 10000 * self.k;
        let avg = 1;
        if (base > 0 && effs.length) {
          let sum = 0;
          for (let j = 0; j < effs.length; j++) sum += effs[j] / base;
          avg = sum / effs.length;
        }
        entry._pickDps = (entry.weak ? entry.dps * 0.6 : entry.dps) * avg * (entry.conf === 'default' ? 0.85 : 1);
      } catch (e) { entry._pickDps = entry._dpsEff; }
    });
  };

  // 应用/清除「队伍分数上传」覆盖
  ScoreModel.prototype.setTeamOverrides = function (teamOverrides) {
    this.currentTeamOverrides = teamOverrides || {};
    this._buildValidTeams();
    this.clearCache();
  };

  // 应用/清除「举报：队伍不可能」黑名单
  ScoreModel.prototype.setTeamBlacklist = function (blacklistObj) {
    const set = new Set();
    if (Array.isArray(blacklistObj)) blacklistObj.forEach(function (k) { set.add(k); });
    else if (blacklistObj && typeof blacklistObj === 'object') Object.keys(blacklistObj).forEach(function (k) { set.add(k); });
    this.teamBlacklist = set;
    this._buildValidTeams();
    this.clearCache();
  };

  ScoreModel.prototype._buildIgnoreMap = function () {
    // 从角色数据中整理「逆抗时无视/削减该元素抗性」的角色
    this.ignoreByElement = {};
    this._ignoreSetByElement = {};
    for (const name in this.weights) {
      const w = this.weights[name];
      if (w && w.res_element) {
        if (!this.ignoreByElement[w.res_element]) this.ignoreByElement[w.res_element] = [];
        this.ignoreByElement[w.res_element].push(name);
      }
    }
    for (const el in this.ignoreByElement) this._ignoreSetByElement[el] = new Set(this.ignoreByElement[el]);
  };

  ScoreModel.prototype.getWeight = function (name) {
    return this.weights[name] || DEFAULT_WEIGHT;
  };

  // 角色强度 = 该角色参与的最高队伍 DPS（用于「按强度排序」；0 表示已无任何合法队伍）
  ScoreModel.prototype.charBestDps = function (name) {
    const best = this.charBestDpsCache.get(name);
    return best === undefined ? 0 : best;
  };

  ScoreModel.prototype.setOverrides = function (overrides) {
    this.weights = deepCopy(this.raw.weights);
    if (overrides) {
      for (const name in overrides) {
        if (!this.weights[name]) continue;
        const o = overrides[name];
        if (typeof o.base === 'number' && isFinite(o.base)) this.weights[name].base = clamp(o.base, 1.5, 16);
        if (typeof o.f2 === 'number' && isFinite(o.f2)) this.weights[name].f2 = clamp(o.f2, 0.75, 1.45);
        if (typeof o.f3 === 'number' && isFinite(o.f3)) this.weights[name].f3 = clamp(o.f3, 0.80, 1.45);
      }
    }
    this.clearCache();
  };

  ScoreModel.prototype.resetWeights = function () {
    this.weights = deepCopy(this.raw.weights);
    this.clearCache();
  };

  ScoreModel.prototype.clearCache = function () {
    this.teamCache = new Map();
    this.quickCache = new Map();
    this.assignCache = new Map();
    this.pickCtxCache = new Map();
    this._cacheEpoch = (this._cacheEpoch || 1) + 1;
  };

  ScoreModel.prototype.mainScore = function (name) {
    const w = this.getWeight(name);
    return w.base * (w.is_main ? 1.35 : 0.65) + (w.is_main ? 1.5 : 0);
  };

  // 三人队强度：只允许合法配队数据库里的组合，直接使用查到的 DPS（万，0+1 标准面板口径）
  ScoreModel.prototype.teamPower = function (team) {
    if (!Array.isArray(team) || team.length !== 3) throw new Error('teamPower expects 3 members');
    const key = sortedKey(team);
    if (this.teamCache.has(key)) return this.teamCache.get(key);
    const entry = this.validTeams.get(key);
    if (entry) {
      const wm = this.getWeight(entry.main);
      const info = {
        dps: entry.dps,
        main: entry.main,
        mainElement: wm.element,
        members: entry.members.slice(),
        mainScore: this.mainScore(entry.main),
        valid: true,
        weak: !!entry.weak,
        source: entry.source,
        conf: entry.conf,
        _profile: entry._profile || null,
        _roleBuff: entry._roleBuff || 1
      };
      this.teamCache.set(key, info);
      return info;
    }
    // 主 C 判定：排除通用奶妈（2体力通奶等核心奶妈），优先 is_main/主力输出标签
    const main = this.chooseMain(team);
    // 被举报拉黑（队伍不可能）的队伍：仍然排除，不算可用队伍
    if (this.teamBlacklist && this.teamBlacklist.has(key)) {
      const info = {
        dps: 0,
        main: main,
        mainElement: this.getWeight(main).element,
        members: team.slice(),
        mainScore: this.mainScore(main),
        valid: false,
        weak: false,
        source: 'blacklisted',
        conf: 'none',
        _profile: null,
        _roleBuff: 1
      };
      this.teamCache.set(key, info);
      return info;
    }
    // 不在合法配队库里的组合：默认记 2500 分（弱队，AI 极端情况仍可选用）
    const defaultDps = 2500 / (10000 * this.k * 0.000834 * 120);
    const info = {
      dps: defaultDps,
      main: main,
      mainElement: this.getWeight(main).element,
      members: team.slice(),
      mainScore: this.mainScore(main),
      valid: true,
      weak: true,
      source: 'invalid',
      conf: 'none',
      _profile: null,
      _roleBuff: 1
    };
    this.teamCache.set(key, info);
    return info;
  };

  // 未收录/兜底主C：排除核心奶妈（2体力通奶）与纯治疗，只保留可主C角色
  ScoreModel.prototype.chooseMain = function (team) {
    const self = this;
    const canMain = function (n) {
      const w = self.getWeight(n);
      if (self.coreHealerSet.has(n)) return false;
      if (w.is_healer && !HYBRID_MAIN_HEALERS[n]) return false;
      return true;
    };
    let pool = team.filter(canMain);
    if (!pool.length) pool = team.filter(function (n) { return !self.coreHealerSet.has(n); });
    if (!pool.length) pool = team.slice();
    let main = pool[0], bestMs = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const n = pool[i], w = this.getWeight(n);
      let ms = this.mainScore(n);
      if (w.is_main) ms += 50;
      if (this.rosterMain.has(n)) ms += 20;
      if ((this.roleTagsByName[n] || '').indexOf('主力输出') !== -1) ms += 30;
      if (ms > bestMs) { bestMs = ms; main = n; }
    }
    return main;
  };

  // 保守输出核与伤害占比：单C只取主C 100%；双C按实测/估计占比（默认65/35）；核心奶妈不进入输出核
  ScoreModel.prototype.teamCoreShares = function (teamInfo) {
    if (teamInfo._cores) return teamInfo._cores;
    const members = teamInfo.members || [];
    const prof = teamInfo._profile;
    let cores = [];
    if (prof && prof.length >= 6 && members.length === 3) {
      const eligible = [];
      for (let i = 0; i < 3; i++) {
        const n = members[i], w = this.getWeight(n), sh = Number(prof[i]) || 0;
        if (this.coreHealerSet.has(n)) continue;
        if (w.is_healer && !HYBRID_MAIN_HEALERS[n] && sh < 0.30) continue;
        eligible.push({ name: n, share: sh, element: w.element || '' });
      }
      eligible.sort(function (a, b) { return b.share - a.share; });
      if (eligible.length) {
        cores.push({ name: eligible[0].name, share: eligible[0].share, element: eligible[0].element });
        // 保守：第二输出核必须实测占比≥20% 才计入；否则整队按单C主C元素算抗性
        if (eligible.length >= 2 && eligible[1].share >= 0.20) {
          cores.push({ name: eligible[1].name, share: eligible[1].share, element: eligible[1].element });
        }
      }
    }
    if (!cores.length) {
      const main = (teamInfo.main && this._canMainName(teamInfo.main)) ? teamInfo.main : this.chooseMain(members);
      cores = [{ name: main, share: 1, element: this.getWeight(main).element || '' }];
    }
    const total = cores.reduce(function (a, c) { return a + (c.share || 0); }, 0) || 1;
    cores.forEach(function (c) { c.share = (c.share || 0) / total; });
    teamInfo._cores = cores;
    return cores;
  };

  ScoreModel.prototype._canMainName = function (n) {
    const w = this.getWeight(n);
    if (this.coreHealerSet.has(n)) return false;
    if (w.is_healer && !HYBRID_MAIN_HEALERS[n]) return false;
    return true;
  };

  ScoreModel.prototype.hasResIgnore = function (teamNames, element, mainName) {
    for (let i = 0; i < teamNames.length; i++) {
      if (TEAM_RES_IGNORE[teamNames[i]] === element) return true;
    }
    if (mainName && SELF_RES_IGNORE[mainName] === element) return true;
    return false;
  };

  ScoreModel.prototype.resMultiplier = function (teamInfo, wave) {
    const resEl = wave.resist_element;
    if (!resEl) return 1.0;
    const members = teamInfo.members || [];
    // 天演溯心：同奏响应叠满2层悖谬后全属性抗性为0（相对20%基准=1.25）；保守要求响应同奏人数≥2
    if ((wave.name || '').indexOf('天演溯心') !== -1) {
      let un = 0;
      for (let i = 0; i < members.length; i++) if (this.getWeight(members[i]).unison) un++;
      if (un >= 2) return 1 / (1 - this.resNormal);
    }
    const cores = this.teamCoreShares(teamInfo);
    const highMult = (1 - this.resHigh) / (1 - this.resNormal);
    let total = 0;
    for (let ci = 0; ci < cores.length; ci++) {
      const c = cores[ci];
      let factor = 1;
      if (c.element && c.element === resEl) {
        let ignore = (SELF_RES_IGNORE[c.name] === resEl);
        if (!ignore) {
          for (let i = 0; i < members.length; i++) if (TEAM_RES_IGNORE[members[i]] === resEl) { ignore = true; break; }
        }
        factor = ignore ? this.resIgnore : highMult;
      }
      total += c.share * factor;
    }
    return total;
  };

  ScoreModel.prototype.traitMultiplier = function (teamInfo, wave) {
    const name = wave.name || '';
    const members = teamInfo.members;
    const tags = this.teamRoleTags(teamInfo);
    const hasFlag = function (self, flag) {
      for (let i = 0; i < members.length; i++) if (self.getWeight(members[i])[flag]) return true;
      return false;
    };
    // ----- 下一期：S3第一阶段 / cycle 10 奇点扩张 -----
    if (name.indexOf('无常凶鹭') !== -1) {
      // 共鸣者生命值>50%时受伤+10%（合法队伍均带治疗，近似默认生效）
      let healer = false;
      for (let i = 0; i < members.length; i++) if (this.getWeight(members[i]).is_healer) healer = true;
      return healer ? 1.10 : 1.0;
    }
    if (name.indexOf('海维夏') !== -1) {
      // 受到震谐伤害最终+100%，震谐·偏移被谐度破坏命中受伤+15%（近似折算，只作用于震谐伤害）
      if (tags.indexOf('震谐') !== -1) return 1.30;
      if (tags.indexOf('谐度') !== -1 || tags.indexOf('集谐') !== -1 || tags.indexOf('骇破') !== -1 || hasFlag(this, 'pojun')) return 1.15;
      return 1.0;
    }
    if (name.indexOf('天演溯心') !== -1) {
      // 响应同奏叠【悖谬】：每层受伤+15%，2层+30%（保守按响应同奏人数计算，不因单人主C直接算2层）
      let un = 0;
      for (let i = 0; i < members.length; i++) if (this.getWeight(members[i]).unison) un++;
      if (un >= 2) return 1.30;
      if (un >= 1) return 1.15;
      return 1.0;
    }
    // ----- 飞廉之猩（S3P1 B3；机制文本沿用 S2P4/thgl_matrix9） -----
    if (name.indexOf('飞廉之猩') !== -1) {
      // 受到伤害降低20%；被谐度破坏时受伤 +12.5% × 4 层（最高 +50%），同区相加：0.8 -> 1.3
      return (hasFlag(this, 'pojun') || tags.indexOf('谐度') !== -1 || tags.indexOf('集谐') !== -1 || tags.indexOf('骇破') !== -1) ? 1.30 : 0.80;
    }
    // ----- 上一期：矩阵第9期 / S2第四阶段 奇点扩张（兼容保留） -----
    if (name.indexOf('达妮娅') !== -1) {
      // 异常效应伤害 +25%；受到【霜结】后最终伤害 +30%（取较高档近似，避免重复叠乘）
      if (hasFlag(this, 'frost')) return 1.30;
      if (hasFlag(this, 'negative') || hasFlag(this, 'electro')) return 1.12;
      return 1.0;
    }
    if (name.indexOf('辛吉勒姆') !== -1) {
      // 基础受伤 -25%；声骸技能每层迷航 +10%，5层额外 +30%
      // 声骸特化队近似 5 层：1-0.25+0.5+0.3=1.55；普通队近似 3 层：1-0.25+0.3=1.05
      return hasFlag(this, 'echo') ? 1.55 : 1.05;
    }
    if (name.indexOf('无冠者') !== -1) {
      let unison = 0;
      for (let i = 0; i < members.length; i++) unison += (this.getWeight(members[i]).unison ? 1 : 0);
      if (this.getWeight(teamInfo.main).unison) return 1.30;
      if (unison > 0) return 1.15;
      return 1.0;
    }
    // ----- 上期 S2第三阶段环境兼容 -----
    if (name.indexOf('封庭械囿') !== -1) {
      let shields = 0;
      for (let i = 0; i < members.length; i++) shields += (this.getWeight(members[i]).shield ? 1 : 0);
      if (shields >= 2) return 1.40;
      if (shields === 1) return 1.15;
      return 1.0;
    }
    if (name.indexOf('天傀劫煞') !== -1) {
      let neg = false, elec = false;
      for (let i = 0; i < members.length; i++) {
        const w = this.getWeight(members[i]);
        if (w.negative) neg = true;
        if (w.electro) elec = true;
      }
      return (neg ? 1.20 : 1.0) * (elec ? 1.08 : 1.0);
    }
    return 1.0;
  };

  // 队伍伤害构成估算：优先用 raw.team_env 的实测/映射占比，缺省用定位原型（保守）
  ScoreModel.prototype.teamProfileStats = function (teamInfo) {
    if (teamInfo._profileStats) return teamInfo._profileStats;
    const members = teamInfo.members || [];
    const prof = teamInfo._profile;
    let shares = [0.75, 0.15, 0.10];
    let sSkill = 0.05, sEcho = 0.02, sPyro = 0;
    if (prof && prof.length >= 6) {
      shares = [Number(prof[0]) || 0, Number(prof[1]) || 0, Number(prof[2]) || 0];
      sSkill = Number(prof[3]) || 0;
      sEcho = Number(prof[4]) || 0;
      sPyro = Number(prof[5]) || 0;
    } else if (members.length) {
      const main = (teamInfo.main && this._canMainName(teamInfo.main)) ? teamInfo.main : this.chooseMain(members);
      shares = members.map(function (n) {
        const w = this.getWeight(n);
        if (n === main) return 0.75;
        return w.is_healer ? 0.05 : 0.15;
      }, this);
      const sum = shares.reduce(function (a, b) { return a + b; }, 0) || 1;
      shares = shares.map(function (x) { return x / sum; });
      const mainTags = this.roleTagsByName[main] || '';
      const allTags = this.teamRoleTags(teamInfo);
      sSkill = mainTags.indexOf('共鸣技能') !== -1 ? 0.55 : (allTags.indexOf('共鸣技能') !== -1 ? 0.10 : 0.05);
      sEcho = (mainTags.indexOf('声骸技能') !== -1 || this.getWeight(main).echo) ? 0.80 : (allTags.indexOf('声骸') !== -1 ? 0.15 : 0.02);
      sPyro = allTags.indexOf('聚爆') !== -1 ? 0.30 : 0;
    }
    let sUni = 0, sShield = 0;
    for (let i = 0; i < members.length; i++) {
      const w = this.getWeight(members[i]), sh = shares[i] || 0;
      if (w.unison) sUni += sh;
      if (w.shield) sShield += sh;
    }
    const out = { shares: shares, sSkill: sSkill, sEcho: sEcho, sPyro: sPyro, sUni: sUni, sShield: sShield };
    teamInfo._profileStats = out;
    return out;
  };

  // 增幅回路（每支队伍四选一，自动采用对自身加成最高的那个）
  // 采用保守公式（覆盖率 30s 类按 0.85、护盾 2s 按 0.10；依据见 ENVIRONMENT.md）：
  // 43 = 1.20 + 0.20*技能占比；44 = 震谐 1.255 / 其他谐度系 1.2125；
  // 45 = 1 + 0.65*声骸占比 + 0.2125*同奏成员占比 + 0.025*护盾成员占比；
  // 46 = 异常系 1.2125 + 0.80*聚爆占比（无异常体系则 1.0）。
  ScoreModel.prototype.buffMultiplier = function (teamInfo, buffId) {
    const members = teamInfo.members;
    const id = buffId || this.currentBuff || '43';
    const tags = this.teamRoleTags(teamInfo);
    const stats = this.teamProfileStats(teamInfo);
    const anyFlag = function (self, flag) {
      for (let i = 0; i < members.length; i++) if (self.getWeight(members[i])[flag]) return true;
      return false;
    };
    if (id === '43') return 1.20 + 0.20 * stats.sSkill;
    if (id === '44') {
      if (tags.indexOf('震谐') !== -1) return 1.255;
      if (tags.indexOf('谐度') !== -1 || tags.indexOf('集谐') !== -1 || tags.indexOf('骇破') !== -1 || anyFlag(this, 'pojun')) return 1.2125;
      return 1.0;
    }
    if (id === '45') {
      return 1 + 0.65 * stats.sEcho + 0.25 * 0.85 * stats.sUni + 0.25 * 0.10 * stats.sShield;
    }
    if (id === '46') {
      const hasAbnormal = /聚爆|霜渐|风蚀|电磁|光噪|虚湮/.test(tags) || anyFlag(this, 'negative') ||
        anyFlag(this, 'frost') || anyFlag(this, 'electro') || stats.sPyro > 0.005;
      return hasAbnormal ? (1.2125 + 0.80 * stats.sPyro) : 1.0;
    }
    return 1.0;
  };

  // 多个副C的「下一位登场角色」延奏拐同窗口只能生效一份：保守给双下一位拐阵容 0.88 折扣
  ScoreModel.prototype.synergyMultiplier = function (teamInfo) {
    const members = teamInfo.members || [];
    let main = teamInfo.main;
    if (!main || !this._canMainName(main)) main = this.chooseMain(members);
    let nextOnly = 0;
    for (let i = 0; i < members.length; i++) {
      const n = members[i];
      if (n !== main && this.nextOnlySet.has(n)) nextOnly++;
    }
    return nextOnly >= 2 ? 0.88 : 1.0;
  };

  ScoreModel.prototype.bestBuffFor = function (teamInfo) {
    const order = ['43', '46', '45', '44'];
    let bestId = '43', bestMult = -1;
    for (let i = 0; i < order.length; i++) {
      const m = this.buffMultiplier(teamInfo, order[i]);
      if (m > bestMult + 1e-12) { bestMult = m; bestId = order[i]; }
    }
    return { id: bestId, mult: bestMult };
  };

  // 每个队伍自动使用最优增幅回路
  ScoreModel.prototype.genericBuffMultiplier = function (teamInfo) {
    return this.bestBuffFor(teamInfo).mult;
  };

  // 每支队伍对每个 BOSS 的有效 DPS 只依赖队伍属性/权重/波次，按 teamInfo 缓存（随 clearCache epoch 失效）
  ScoreModel.prototype._ensureWaveDps = function (teamInfo) {
    const waves = this.waves;
    const n = waves.length;
    const cached = teamInfo._waveDps;
    if (cached && teamInfo._waveEpoch === this._cacheEpoch && cached.length === n) return cached;
    const arr = new Array(n);
    // 不合法/未收录兜底队（source:'invalid'）固定按 2500 分基准，不吃 Buff/抗性/特性乘数
    const invalidDefault = teamInfo.source === 'invalid';
    const extra = invalidDefault ? 1 : (this.genericBuffMultiplier(teamInfo) * (teamInfo._roleBuff || 1) * this.synergyMultiplier(teamInfo));
    const base = teamInfo.dps * 10000 * this.k * extra;
    for (let i = 0; i < n; i++) {
      const w = waves[i];
      arr[i] = invalidDefault ? base : base * this.resMultiplier(teamInfo, w) * this.traitMultiplier(teamInfo, w);
    }
    teamInfo._waveDps = arr;
    teamInfo._waveEpoch = this._cacheEpoch;
    return arr;
  };

  ScoreModel.prototype.teamWaveDps = function (teamInfo, wave) {
    const idx = this.waves.indexOf(wave);
    if (idx !== -1) return this._ensureWaveDps(teamInfo)[idx];
    if (teamInfo.source === 'invalid') return teamInfo.dps * 10000 * this.k;
    return teamInfo.dps * 10000 * this.k * this.genericBuffMultiplier(teamInfo) * (teamInfo._roleBuff || 1) * this.synergyMultiplier(teamInfo) * this.resMultiplier(teamInfo, wave) * this.traitMultiplier(teamInfo, wave);
  };

  // 仅计算接力总分（不构造 teamScores/末波信息，供搜索/枚举热路径使用；与 simulateRelay 数值完全一致）
  ScoreModel.prototype._relayTotalFast = function (infos, order) {
    const waves = this.waves;
    const nW = waves.length;
    const nT = order ? order.length : infos.length;
    let waveIdx = 0;
    let waveHp = nW ? waves[0].estimated_hp : 0;
    let total = 0;
    for (let ti = 0; ti < nT; ti++) {
      const t = infos[order ? order[ti] : ti];
      const effs = this._ensureWaveDps(t);
      let timeLeft = 120;
      let score = 0;
      while (timeLeft > EPS && waveIdx < nW) {
        const eff = effs[waveIdx];
        if (eff <= EPS) { timeLeft = 0; break; }
        const wave = waves[waveIdx];
        const ttk = waveHp / eff;
        if (ttk <= timeLeft) {
          score += waveHp * wave.damega_rate / 1e6 + (wave.kill_score || 0);
          timeLeft -= ttk;
          waveIdx++;
          if (waveIdx < nW) waveHp = waves[waveIdx].estimated_hp;
        } else {
          const dmg = eff * timeLeft;
          score += dmg * wave.damega_rate / 1e6;
          waveHp -= dmg;
          timeLeft = 0;
        }
      }
      total += score;
    }
    return total;
  };

  // 接力模拟：teamsOrdered = [teamPower, teamPower, teamPower]，每队 2 分钟从 R1 起点接力
  ScoreModel.prototype.simulateRelay = function (teamsOrdered) {
    const waves = this.waves;
    let waveIdx = 0;
    let waveHp = waves[0].estimated_hp;
    let total = 0;
    const teamScores = [];

    for (let ti = 0; ti < teamsOrdered.length; ti++) {
      const t = teamsOrdered[ti];
      const effs = this._ensureWaveDps(t);
      let timeLeft = 120;
      let score = 0;
      while (timeLeft > EPS && waveIdx < waves.length) {
        const wave = waves[waveIdx];
        const eff = effs[waveIdx];
        if (eff <= EPS) { timeLeft = 0; break; }
        const ttk = waveHp / eff;
        if (ttk <= timeLeft) {
          score += waveHp * wave.damega_rate / 1e6 + (wave.kill_score || 0);
          timeLeft -= ttk;
          waveIdx++;
          if (waveIdx < waves.length) waveHp = waves[waveIdx].estimated_hp;
        } else {
          const dmg = eff * timeLeft;
          score += dmg * wave.damega_rate / 1e6;
          waveHp -= dmg;
          timeLeft = 0;
        }
      }
      teamScores.push({ team: t, score: score });
      total += score;
    }
    return {
      teamScores: teamScores,
      totalScore: total,
      wavesCleared: waveIdx,
      finalWavePct: waveIdx < waves.length ? (waveHp / waves[waveIdx].estimated_hp * 100) : 0
    };
  };

  function choose2(n, k) {
    // 返回下标组合数组
    const out = [];
    function rec(start, cur) {
      if (cur.length === k) { out.push(cur.slice()); return; }
      for (let i = start; i < n; i++) { cur.push(i); rec(i + 1, cur); cur.pop(); }
    }
    rec(0, []);
    return out;
  }

  // 完整枚举：9 名分三队（3/3/3），2 体力奶妈可重复进两队（替补不固定）+ 三队顺序，取接力总分最高
  ScoreModel.prototype.evaluateAssignment = function (picks) {
    if (!Array.isArray(picks) || picks.length !== 9) throw new Error('evaluateAssignment expects 9 picks');
    const assignKey = picks.join('|');
    const cachedAssign = this.assignCache.get(assignKey);
    if (cachedAssign) return cachedAssign;
    const self = this;
    const n = 9;
    let best = null;

    function saveBest(infos, orderedTeams, order, bench) {
      const sim = self.simulateRelay(infos);
      if (!best || sim.totalScore > best.totalScore + EPS) {
        best = {
          bench: bench,
          teams: orderedTeams.map(function (t) { return t.slice(); }),
          order: order.slice(),
          orderedTeams: orderedTeams.map(function (t) { return t.slice(); }),
          teamInfo: infos,
          teamScores: sim.teamScores,
          totalScore: sim.totalScore,
          wavesCleared: sim.wavesCleared,
          finalWavePct: sim.finalWavePct
        };
      }
    }

    // 以「有序 index 三元组」缓存队伍信息（等价于 teamPower([picks[i],picks[j],picks[k]]) 的首次调用结果）
    const infoCache = new Array(729);
    function infoOf(i, j, k) {
      const slot = i * 81 + j * 9 + k;
      let inf = infoCache[slot];
      if (inf === undefined) {
        inf = self.teamPower([picks[i], picks[j], picks[k]]);
        infoCache[slot] = inf;
      }
      return inf;
    }

    const uniqueNames = new Set(picks).size === 9;
    if (uniqueNames) {
      function considerIdx(t1, t2, t3, bench) {
        const base = [infoOf(t1[0], t1[1], t1[2]), infoOf(t2[0], t2[1], t2[2]), infoOf(t3[0], t3[1], t3[2])];
        const ts = [t1, t2, t3];
        for (let p = 0; p < 6; p++) {
          const order = PERMS_ORDER3[p];
          const infos = [base[order[0]], base[order[1]], base[order[2]]];
          const total = self._relayTotalFast(infos);
          if (!best || total > best.totalScore + EPS) {
            const o0 = ts[order[0]], o1 = ts[order[1]], o2 = ts[order[2]];
            saveBest(infos, [
              [picks[o0[0]], picks[o0[1]], picks[o0[2]]],
              [picks[o1[0]], picks[o1[1]], picks[o1[2]]],
              [picks[o2[0]], picks[o2[1]], picks[o2[2]]]
            ], order, bench);
          }
        }
      }

      // 情况 0：不重复，9 名直接分三队
      for (let a = 1; a < n; a++) for (let b = a + 1; b < n; b++) {
        const t1 = [0, a, b];
        const leftIdx = [];
        for (let i = 1; i < n; i++) if (i !== a && i !== b) leftIdx.push(i);
        const f2 = leftIdx[0];
        const rest2 = leftIdx.slice(1);
        for (let c = 0; c < rest2.length; c++) for (let d = c + 1; d < rest2.length; d++) {
          const t2 = [f2, rest2[c], rest2[d]];
          const t3 = [];
          for (let r = 0; r < rest2.length; r++) if (r !== c && r !== d) t3.push(rest2[r]);
          considerIdx(t1, t2, t3, null);
        }
      }

      // 情况 1：重复一个 2 体力奶妈（该奶妈进两队，其余 7 名填 2+2+3，弃 1 名）
      const vigor2Idx = [];
      for (let i = 0; i < n; i++) if (self.getWeight(picks[i]).is_2vigor) vigor2Idx.push(i);
      for (let h = 0; h < vigor2Idx.length; h++) {
        const hi = vigor2Idx[h];
        const others = [];
        for (let i = 0; i < n; i++) if (i !== hi) others.push(i); // 8 名
        for (let bi = 0; bi < others.length; bi++) {
          const bench = picks[others[bi]];
          const rest = [];
          for (let i = 0; i < others.length; i++) if (i !== bi) rest.push(others[i]); // 7 名
          for (let a = 0; a < rest.length; a++) for (let b = a + 1; b < rest.length; b++) {
            const tA = [hi, rest[a], rest[b]];
            const left = [];
            for (let i = 0; i < rest.length; i++) if (i !== a && i !== b) left.push(rest[i]); // 5 名
            for (let c = 0; c < left.length; c++) for (let d = c + 1; d < left.length; d++) {
              const tB = [hi, left[c], left[d]];
              const tC = [];
              for (let i = 0; i < left.length; i++) if (i !== c && i !== d) tC.push(left[i]); // 3 名
              considerIdx(tA, tB, tC, bench);
            }
          }
        }
      }

      // 情况 2：重复两个 2 体力奶妈（各进两队，弃 2 名）
      for (let h1 = 0; h1 < vigor2Idx.length; h1++) for (let h2 = h1 + 1; h2 < vigor2Idx.length; h2++) {
        const H1i = vigor2Idx[h1], H2i = vigor2Idx[h2];
        const others = [];
        for (let i = 0; i < n; i++) if (i !== H1i && i !== H2i) others.push(i); // 7 名
        for (let b1 = 0; b1 < others.length; b1++) for (let b2 = b1 + 1; b2 < others.length; b2++) {
          const rest = [];
          for (let i = 0; i < others.length; i++) if (i !== b1 && i !== b2) rest.push(others[i]); // 5 名
          // 三队：队A = H1+H2+1名，队B = H1+2名，队C = H2+2名（H1、H2 各在两队）
          for (let x = 0; x < rest.length; x++) {
            const tA = [H1i, H2i, rest[x]];
            const left = [];
            for (let i = 0; i < rest.length; i++) if (i !== x) left.push(rest[i]); // 4 名
            for (let a = 0; a < left.length; a++) for (let b = a + 1; b < left.length; b++) {
              const tB = [H1i, left[a], left[b]];
              let u0 = -1, u1 = -1;
              for (let i = 0; i < left.length; i++) if (i !== a && i !== b) { if (u0 < 0) u0 = left[i]; else u1 = left[i]; }
              const tC = [H2i, u0, u1];
              considerIdx(tA, tB, tC, [picks[others[b1]], picks[others[b2]]]);
            }
          }
        }
      }
    } else {
      // 兜底：picks 有重复名时保持旧的按名枚举语义
      function considerNames(teams, bench) {
        for (let p = 0; p < 6; p++) {
          const order = PERMS_ORDER3[p];
          const ordered = [teams[order[0]], teams[order[1]], teams[order[2]]];
          const infos = [self.teamPower(ordered[0]), self.teamPower(ordered[1]), self.teamPower(ordered[2])];
          const total = self._relayTotalFast(infos);
          if (!best || total > best.totalScore + EPS) saveBest(infos, ordered, order, bench);
        }
      }
      const first = picks[0];
      for (let a = 1; a < n; a++) for (let b = a + 1; b < n; b++) {
        const t1 = [first, picks[a], picks[b]];
        const leftIdx = [];
        for (let i = 1; i < n; i++) if (i !== a && i !== b) leftIdx.push(i);
        const f2 = leftIdx[0];
        const rest2 = leftIdx.slice(1);
        for (let c = 0; c < rest2.length; c++) for (let d = c + 1; d < rest2.length; d++) {
          const t2 = [picks[f2], picks[rest2[c]], picks[rest2[d]]];
          const t3 = rest2.filter(function (_, idx) { return idx !== c && idx !== d; }).map(function (x) { return picks[x]; });
          considerNames([t1, t2, t3], null);
        }
      }
      const vigor2 = picks.filter(function (name) { return self.getWeight(name).is_2vigor; });
      for (let h = 0; h < vigor2.length; h++) {
        const H = vigor2[h];
        const others = picks.filter(function (name) { return name !== H; });
        for (let bi = 0; bi < others.length; bi++) {
          const bench = others[bi];
          const rest = others.filter(function (_, idx) { return idx !== bi; });
          for (let a = 0; a < rest.length; a++) for (let b = a + 1; b < rest.length; b++) {
            const tA = [H, rest[a], rest[b]];
            const left = rest.filter(function (_, idx) { return idx !== a && idx !== b; });
            for (let c = 0; c < left.length; c++) for (let d = c + 1; d < left.length; d++) {
              const tB = [H, left[c], left[d]];
              const tC = left.filter(function (_, idx) { return idx !== c && idx !== d; });
              considerNames([tA, tB, tC], bench);
            }
          }
        }
      }
      for (let h1 = 0; h1 < vigor2.length; h1++) for (let h2 = h1 + 1; h2 < vigor2.length; h2++) {
        const H1 = vigor2[h1], H2 = vigor2[h2];
        const others = picks.filter(function (name) { return name !== H1 && name !== H2; });
        for (let b1 = 0; b1 < others.length; b1++) for (let b2 = b1 + 1; b2 < others.length; b2++) {
          const rest = others.filter(function (_, idx) { return idx !== b1 && idx !== b2; });
          for (let x = 0; x < rest.length; x++) {
            const tA = [H1, H2, rest[x]];
            const left = rest.filter(function (_, idx) { return idx !== x; });
            for (let a = 0; a < left.length; a++) for (let b = a + 1; b < left.length; b++) {
              const tB = [H1, left[a], left[b]];
              const tC = [H2].concat(left.filter(function (_, idx) { return idx !== a && idx !== b; }));
              considerNames([tA, tB, tC], [others[b1], others[b2]]);
            }
          }
        }
      }
    }

    if (this.assignCache.size > 200) this.assignCache.clear();
    this.assignCache.set(assignKey, best);
    return best;
  };

  // 手动组队评估：teamsOrdered = [[3人],[3人],[3人]]（无固定替补）
  ScoreModel.prototype.evaluateManual = function (teamsOrdered) {
    if (!Array.isArray(teamsOrdered) || teamsOrdered.length !== 3) return null;
    const infos = [];
    for (let i = 0; i < 3; i++) {
      const t = teamsOrdered[i];
      if (!Array.isArray(t) || t.length !== 3) return null;
      const info = this.teamPower(t);
      if (!info) return null;
      infos.push(info);
    }
    const sim = this.simulateRelay(infos);
    return {
      bench: null,
      orderedTeams: teamsOrdered.map(function (t) { return t.slice(); }),
      teamInfo: infos,
      teamScores: sim.teamScores,
      totalScore: sim.totalScore,
      wavesCleared: sim.wavesCleared,
      finalWavePct: sim.finalWavePct
    };
  };

  // 快速池评分（给 AI 搜索用）：在 9 人中枚举最多 3 支队伍（2 体力奶妈可跨队重复），取最优顺序下接力最高分
  // 实现：拆成单队接力步骤，并记忆化「前两队」的中间状态（波次、剩余血量），避免对每个三队排列重复跑前两队；
  // 全部 84 个三元组都可用时，任意 1/2 队方案都能补成 3 队且总分单调不降，只需在第三层比较（结果数值与完整枚举一致）。
  ScoreModel.prototype.quickPoolScore = function (picks) {
    if (!Array.isArray(picks) || picks.length < 9) return 0;
    const p = picks.slice(0, 9);
    const key = p.slice().sort().join('|');
    if (this.quickCache.has(key)) return this.quickCache.get(key);
    const self = this;
    const waves = this.waves;
    const nW = waves.length;
    const wave0Hp = nW ? waves[0].estimated_hp : 0;
    // 每名角色的可使用次数上限（2 体力奶妈为 2，其余为 1）
    const limit = p.map(function (name) { return self.getWeight(name).is_2vigor ? 2 : 1; });
    const valid = [];
    for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) for (let k = j + 1; k < 9; k++) {
      const info = this.teamPower([p[i], p[j], p[k]]);
      if (info && info.valid) valid.push({ info: info, members: [i, j, k], effs: self._ensureWaveDps(info) });
    }
    const m = valid.length;
    if (m === 0) {
      if (this.quickCache.size > 5000) this.quickCache.clear();
      this.quickCache.set(key, 0);
      return 0;
    }

    // 复用固定大小数组（m <= 84）
    let sc = this._qpScratch;
    if (!sc) {
      sc = this._qpScratch = {
        soloScore: new Float64Array(84),
        endWave1: new Int16Array(84),
        endHp1: new Float64Array(84),
        pairDone: new Uint8Array(84 * 84),
        pairScore: new Float64Array(84 * 84),
        pairWave: new Int16Array(84 * 84),
        pairHp: new Float64Array(84 * 84)
      };
    }
    let outScore = 0, outWave = 0, outHp = 0;
    // 单支队伍从 (sWave, sHp) 开始接力 120 秒；结果写入 outScore/outWave/outHp
    function stepTeam(effs, sWave, sHp) {
      let waveIdx = sWave, waveHp = sHp, timeLeft = 120, score = 0;
      while (timeLeft > EPS && waveIdx < nW) {
        const eff = effs[waveIdx];
        if (eff <= EPS) { timeLeft = 0; break; }
        const wave = waves[waveIdx];
        const ttk = waveHp / eff;
        if (ttk <= timeLeft) {
          score += waveHp * wave.damega_rate / 1e6 + (wave.kill_score || 0);
          timeLeft -= ttk;
          waveIdx++;
          if (waveIdx < nW) waveHp = waves[waveIdx].estimated_hp;
        } else {
          const dmg = eff * timeLeft;
          score += dmg * wave.damega_rate / 1e6;
          waveHp -= dmg;
          timeLeft = 0;
        }
      }
      outScore = score; outWave = waveIdx; outHp = waveHp;
    }

    const soloScore = sc.soloScore, endWave1 = sc.endWave1, endHp1 = sc.endHp1;
    for (let t = 0; t < m; t++) {
      stepTeam(valid[t].effs, 0, wave0Hp);
      soloScore[t] = outScore; endWave1[t] = outWave; endHp1[t] = outHp;
    }
    const pairDone = sc.pairDone, pairScore = sc.pairScore, pairWave = sc.pairWave, pairHp = sc.pairHp;
    pairDone.fill(0, 0, m * m);
    function pairOf(a, b) {
      const slot = a * m + b;
      if (!pairDone[slot]) {
        stepTeam(valid[b].effs, endWave1[a], endHp1[a]);
        pairScore[slot] = soloScore[a] + outScore;
        pairWave[slot] = outWave;
        pairHp[slot] = outHp;
        pairDone[slot] = 1;
      }
      return slot;
    }
    function best2(a, b) {
      let bp = 0;
      let slot = pairOf(a, b);
      if (pairScore[slot] > bp) bp = pairScore[slot];
      slot = pairOf(b, a);
      if (pairScore[slot] > bp) bp = pairScore[slot];
      return bp;
    }
    const P3 = ORDER_PERMS[2];
    function best3(a, b, c) {
      let bp = 0;
      // 6 种排列；预先算好 3 个队的 index，避免每轮构造数组
      for (let pi = 0; pi < 6; pi++) {
        const o = P3[pi];
        const i0 = o[0] === 0 ? a : (o[0] === 1 ? b : c);
        const i1 = o[1] === 0 ? a : (o[1] === 1 ? b : c);
        const i2 = o[2] === 0 ? a : (o[2] === 1 ? b : c);
        const slot = pairOf(i0, i1);
        stepTeam(valid[i2].effs, pairWave[slot], pairHp[slot]);
        const total = pairScore[slot] + outScore;
        if (total > bp) bp = total;
      }
      return bp;
    }

    let best = 0;
    const allValid = m === 84;
    const usage = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const chosen = [0, 0, 0];
    function dfs(start, depth) {
      if (depth === 3) {
        const v = best3(chosen[0], chosen[1], chosen[2]);
        if (v > best) best = v;
        return;
      }
      if (depth > 0 && !allValid) {
        const v = depth === 1 ? soloScore[chosen[0]] : best2(chosen[0], chosen[1]);
        if (v > best) best = v;
      }
      for (let idx = start; idx < m; idx++) {
        const mem = valid[idx].members;
        const a = mem[0], b = mem[1], c = mem[2];
        if (usage[a] + 1 > limit[a] || usage[b] + 1 > limit[b] || usage[c] + 1 > limit[c]) continue;
        usage[a]++; usage[b]++; usage[c]++;
        chosen[depth] = idx;
        dfs(idx + 1, depth + 1);
        usage[a]--; usage[b]--; usage[c]--;
      }
    }
    dfs(0, 0);
    if (this.quickCache.size > 5000) this.quickCache.clear();
    this.quickCache.set(key, best);
    return best;
  };

  // 胜率公式：分差 / 总分 的相对优势 → logistic
  // P_A = 1 / (1 + exp(-k * (SA - SB) / (SA + SB)))，默认 k=10，输出夹在 1%~99%
  // 只用双方模拟总分，不使用任何角色前置权重；k 是单一全局斜率，可用真实胜负样本做 logistic 拟合。
  ScoreModel.prototype.winProb = function (scoreA, scoreB) {
    const sa = Number(scoreA), sb = Number(scoreB);
    if (!isFinite(sa) || !isFinite(sb) || (sa + sb) <= 0) return 0.5;
    const rel = (sa - sb) / (sa + sb);
    let p = 1 / (1 + Math.exp(-this.winProbK * rel));
    if (p < this.winProbClamp) p = this.winProbClamp;
    if (p > 1 - this.winProbClamp) p = 1 - this.winProbClamp;
    return p;
  };

  ScoreModel.prototype.quickWinProb = function (picksA, picksB) {
    const sa = this.quickPoolScore(picksA);
    const sb = this.quickPoolScore(picksB);
    return this.winProb(sa, sb);
  };

  ScoreModel.prototype.evaluateMatch = function (picksA, picksB) {
    const a = this.evaluateAssignment(picksA);
    const b = this.evaluateAssignment(picksB);
    const pA = this.winProb(a.totalScore, b.totalScore);
    return {
      A: a, B: b,
      winProbA: pA,
      winProbB: 1 - pA,
      winnerSide: pA >= 0.5 ? 'A' : 'B'
    };
  };

  // 贪心选人优先级：只围绕「合法配队数据库」评估——用真实队伍 DPS 加权，优先凑高 DPS 的合法队
  // 按「池子」缓存上下文（成员位掩码/mains/hasHealer）与每个角色的结果；AI 搜索里同一池子会对所有剩余角色反复调用
  ScoreModel.prototype._getPickCtx = function (pool) {
    const cache = this.pickCtxCache;
    const poolKey = pool.length ? pool.slice().sort().join('|') : '';
    let ctx = cache.get(poolKey);
    if (ctx) return ctx;
    const mask = new Uint8Array(this._rosterSize);
    const nameIdx = this._nameIdx;
    let mains = 0, hasHealer = false;
    let unknown = null;
    for (let i = 0; i < pool.length; i++) {
      const n = pool[i];
      const idx = nameIdx.get(n);
      if (idx !== undefined) mask[idx] = 1;
      else { if (!unknown) unknown = new Set(); unknown.add(n); }
      const w = this.getWeight(n);
      if (w.is_main) mains++;
      if (w.is_healer) hasHealer = true;
    }
    ctx = { mask: mask, mains: mains, hasHealer: hasHealer, unknown: unknown, scores: new Map() };
    if (cache.size >= 4096) cache.delete(cache.keys().next().value);
    cache.set(poolKey, ctx);
    return ctx;
  };

  ScoreModel.prototype._pickScore = function (ctx, name) {
    const cachedScore = ctx.scores.get(name);
    if (cachedScore !== undefined) return cachedScore;
    const list = this.validTeamsByChar.get(name) || [];
    let bestComplete = 0, bestPair = 0, count = 0;
    const ni = this._nameIdx.get(name);
    if (ni !== undefined && !ctx.unknown) {
      const mask = ctx.mask;
      for (let i = 0; i < list.length; i++) {
        const entry = list[i];
        // 低分/猎奇队伍不做硬排除，只降权参与优先级计算（极端情况仍可被选中）
        const dpsEff = entry._pickDps !== undefined ? entry._pickDps : (entry._dpsEff !== undefined ? entry._dpsEff : (entry.weak ? entry.dps * 0.6 : entry.dps));
        const mi = entry._midx;
        let inPool = 0;
        const i0 = mi[0], i1 = mi[1], i2 = mi[2];
        if (i0 !== undefined && (mask[i0] || i0 === ni)) inPool++;
        if (i1 !== undefined && (mask[i1] || i1 === ni)) inPool++;
        if (i2 !== undefined && (mask[i2] || i2 === ni)) inPool++;
        if (inPool === 3) { if (dpsEff > bestComplete) bestComplete = dpsEff; }
        else if (inPool === 2) { if (dpsEff > bestPair) bestPair = dpsEff; }
        count += (entry.conf === 'default' ? 0.2 : 1);
      }
    } else {
      const unk = ctx.unknown;
      const mask = ctx.mask;
      for (let i = 0; i < list.length; i++) {
        const entry = list[i];
        const dpsEff = entry._pickDps !== undefined ? entry._pickDps : (entry._dpsEff !== undefined ? entry._dpsEff : (entry.weak ? entry.dps * 0.6 : entry.dps));
        const m = entry.members;
        let inPool = 0;
        for (let j = 0; j < 3; j++) {
          const nm = m[j];
          if (nm === name) { inPool++; continue; }
          const idx = this._nameIdx.get(nm);
          if (idx !== undefined) { if (mask[idx]) inPool++; }
          else if (unk && unk.has(nm)) inPool++;
        }
        if (inPool === 3) { if (dpsEff > bestComplete) bestComplete = dpsEff; }
        else if (inPool === 2) { if (dpsEff > bestPair) bestPair = dpsEff; }
        count += (entry.conf === 'default' ? 0.2 : 1);
      }
    }
    let s = bestComplete * 10 + bestPair * 2.5 + count * 0.01;
    const w = this.getWeight(name);
    s += 0.02 * (w.base || 0);
    if (w.is_main && ctx.mains < 3) s += 0.4;
    if (w.is_healer && !ctx.hasHealer) s += 0.15;
    ctx.scores.set(name, s);
    return s;
  };

  ScoreModel.prototype.pickPriority = function (pool, name) {
    return this._pickScore(this._getPickCtx(pool), name);
  };

  // 批量计算同一池子下多个角色的优先级（顺序与 names 一致）
  ScoreModel.prototype.pickPriorityBatch = function (pool, names) {
    const ctx = this._getPickCtx(pool);
    const out = new Array(names.length);
    for (let i = 0; i < names.length; i++) out[i] = this._pickScore(ctx, names[i]);
    return out;
  };

  return {
    ScoreModel: ScoreModel,
    create: function (raw) { return new ScoreModel(raw); }
  };
});
