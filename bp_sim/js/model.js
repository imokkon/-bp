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

  // 简化三人排列（3! = 6 种）
  const PERMS3 = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  const PERMS_ORDER3 = PERMS3;

  function ScoreModel(rawData) {
    this.raw = rawData || RAW;
    this.weights = deepCopy(this.raw.weights);
    this.waves = this.raw.waves.slice();
    this.k = this.raw.k_template || 0.57;
    this.winProbK = (typeof this.raw.win_prob_k === 'number') ? this.raw.win_prob_k : 10;
    this.winProbClamp = 0.01;
    this.resNormal = 0.20;
    this.resHigh = 0.60;
    this.currentBuff = this.raw.default_buff_id || '43';
    this.doubleHealers = new Set(this.raw.double_healer_names || ['白芷', '维里奈', '守岸人', '卜灵', '莫宁', '穗穗']);
    this.roleTagsByName = {};
    this.raw.roster.forEach(function (c) { if (c && c.name) this.roleTagsByName[c.name] = c.role_tags || ''; }, this);
    this.teamCache = new Map();
    this.quickCache = new Map();
    this.currentTeamOverrides = {};
    this.teamBlacklist = new Set();
    this._buildIgnoreMap();
    this._buildValidTeams();
  }

  ScoreModel.prototype.setBuff = function (buffId) {
    if (this.raw.buffs && this.raw.buffs[buffId]) this.currentBuff = buffId;
    this.clearCache();
    return this.currentBuff;
  };

  ScoreModel.prototype.getBuff = function () { return this.currentBuff; };

  ScoreModel.prototype.teamRoleTags = function (teamInfo) {
    let out = '';
    const members = (teamInfo && teamInfo.members) || [];
    for (let i = 0; i < members.length; i++) out += (this.roleTagsByName[members[i]] || '') + '|';
    return out;
  };

  // 合法配队数据库：只有数据中查到的/配队偏好里的组合才允许作为有效队伍
  ScoreModel.prototype._buildValidTeams = function (teamOverrides) {
    if (teamOverrides === undefined) teamOverrides = this.currentTeamOverrides || {};
    this._sortedTeamsCache = null;
    this.validTeams = new Map();
    this.validTeamsByChar = new Map();
    const minScore = (typeof this.raw.min_team_score === 'number') ? this.raw.min_team_score : 3500;
    const self = this;
    function dpsToScore(dps) { return dps * 10000 * self.k * 0.000834 * 120; }
    const list = this.raw.valid_teams || [];
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!t || !Array.isArray(t.members) || t.members.length !== 3) continue;
      const key = sortedKey(t.members);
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
      if (teamOverrides && Object.prototype.hasOwnProperty.call(teamOverrides, key)) {
        const o = teamOverrides[key];
        if (o && typeof o.dps === 'number' && isFinite(o.dps) && o.dps > 0) {
          entry.dps = Math.round(Math.max(0.5, Math.min(40, o.dps)) * 1000) / 1000;
          entry.source = '手动上传分数' + (o.source ? (' · ' + o.source) : '');
          entry.conf = 'manual';
          entry.weak = dpsToScore(entry.dps) < minScore - 1e-6;
        }
      }
      this.validTeams.set(key, entry);
      for (let j = 0; j < 3; j++) {
        const n = t.members[j];
        if (!this.validTeamsByChar.has(n)) this.validTeamsByChar.set(n, []);
        this.validTeamsByChar.get(n).push(entry);
      }
    }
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

  ScoreModel.prototype.getSortedTeams = function () {
    if (this._sortedTeamsCache) return this._sortedTeamsCache;
    const arr = [];
    this.validTeams.forEach(function (t) {
      arr.push({ members: t.members.slice(), dps: t.weak ? t.dps * 0.6 : t.dps });
    });
    arr.sort(function (a, b) { return b.dps - a.dps; });
    this._sortedTeamsCache = arr;
    return arr;
  };

  ScoreModel.prototype._buildIgnoreMap = function () {
    // 从角色数据中整理「逆抗时无视/削减该元素抗性」的角色
    this.ignoreByElement = {};
    for (const name in this.weights) {
      const w = this.weights[name];
      if (w && w.res_element) {
        if (!this.ignoreByElement[w.res_element]) this.ignoreByElement[w.res_element] = [];
        this.ignoreByElement[w.res_element].push(name);
      }
    }
  };

  ScoreModel.prototype.getWeight = function (name) {
    return this.weights[name] || { base: 4.0, f2: 1.0, f3: 1.0, element: '多属性' };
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
        conf: entry.conf
      };
      this.teamCache.set(key, info);
      return info;
    }
    // 不在合法配队库里的组合：没有 DPS 数据，记 0 分（AI 会避免）
    let main = team[0], bestMs = -Infinity;
    for (let i = 0; i < 3; i++) {
      const ms = this.mainScore(team[i]);
      if (ms > bestMs) { bestMs = ms; main = team[i]; }
    }
    // 未收录或不符合定位规则（双奶妈/同定位重复/千咲非效应队等）的组合：不计入 AI 可用队伍
    const info = {
      dps: 0,
      main: main,
      mainElement: this.getWeight(main).element,
      members: team.slice(),
      mainScore: this.mainScore(main),
      valid: false,
      weak: false,
      source: 'invalid',
      conf: 'none'
    };
    this.teamCache.set(key, info);
    return info;
  };

  ScoreModel.prototype.hasResIgnore = function (teamNames, element, mainName) {
    const list = this.ignoreByElement[element] || [];
    for (let i = 0; i < teamNames.length; i++) {
      const n = teamNames[i];
      if (list.indexOf(n) === -1) continue;
      // 达妮娅的无视热熔仅作用于自身伤害；若她是主 C 才按全队近似计入
      if (n === '达妮娅' && mainName !== '达妮娅') continue;
      return true;
    }
    return false;
  };

  ScoreModel.prototype.resMultiplier = function (teamInfo, wave) {
    const resEl = wave.resist_element;
    if (!resEl) return 1.0;
    // 天演溯心：同奏叠满2层悖谬后全属性抗性为0（相对拉表20%抗性近似 1/0.8=1.25）
    if ((wave.name || '').indexOf('天演溯心') !== -1) {
      let un = 0;
      for (let i = 0; i < teamInfo.members.length; i++) if (this.getWeight(teamInfo.members[i]).unison) un++;
      if (un >= 2 || this.getWeight(teamInfo.main).unison) return 1.25;
    }
    const el = teamInfo.mainElement;
    if (!el || el === '多属性' || el !== resEl) return 1.0;
    if (this.hasResIgnore(teamInfo.members, resEl, teamInfo.main)) return 0.85;
    // 默认：拉表口径 20% 抗性；逆抗 60% => (1-0.6)/(1-0.2)=0.5
    return (1 - this.resHigh) / (1 - this.resNormal);
  };

  ScoreModel.prototype.traitMultiplier = function (teamInfo, wave) {
    const name = wave.name || '';
    const members = teamInfo.members;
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
      // 受到震谐伤害最终+100%，震谐·偏移被谐度破坏命中受伤+15%
      const tags = this.teamRoleTags(teamInfo);
      if (tags.indexOf('震谐') !== -1) return 1.30;
      if (tags.indexOf('谐度') !== -1 || hasFlag(this, 'pojun')) return 1.15;
      return 1.0;
    }
    if (name.indexOf('天演溯心') !== -1) {
      // 响应同奏叠【悖谬】：每层受伤+15%，2层+30%
      let un = 0;
      for (let i = 0; i < members.length; i++) if (this.getWeight(members[i]).unison) un++;
      if (un >= 2 || this.getWeight(teamInfo.main).unison) return 1.30;
      if (un >= 1) return 1.15;
      return 1.0;
    }
    // ----- 上一期：矩阵第9期 / S2第四阶段 奇点扩张（兼容保留） -----
    if (name.indexOf('飞廉之猩') !== -1) {
      // 受到伤害降低20%；被谐度破坏时受伤 +12.5% × 4 层（最高 +50%），同区相加：0.8 -> 1.3
      return hasFlag(this, 'pojun') ? 1.30 : 0.80;
    }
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

  // 增幅回路（每支队伍四选一，自动采用对自身加成最高的那个）
  // 43 通用强化（共鸣技能+20%）、44 谐度破坏强化、45 基础伤害强化（护盾/声骸/同奏）、46 异常效应强化（聚爆+80%）
  ScoreModel.prototype.buffMultiplier = function (teamInfo, buffId) {
    const members = teamInfo.members;
    const id = buffId || this.currentBuff || '43';
    const tags = this.teamRoleTags(teamInfo);
    const anyFlag = function (self, flag) {
      for (let i = 0; i < members.length; i++) if (self.getWeight(members[i])[flag]) return true;
      return false;
    };
    if (id === '43') return tags.indexOf('共鸣技能') !== -1 ? 1.05 : 1.0;
    if (id === '44') return (tags.indexOf('谐度') !== -1 || tags.indexOf('震谐') !== -1 || anyFlag(this, 'pojun')) ? 1.20 : 1.0;
    if (id === '45') {
      if (tags.indexOf('声骸') !== -1 || anyFlag(this, 'echo')) return 1.15;
      if (anyFlag(this, 'shield') || anyFlag(this, 'unison')) return 1.08;
      return 1.0;
    }
    if (id === '46') {
      if (tags.indexOf('聚爆') !== -1) return 1.25;
      if (anyFlag(this, 'negative') || anyFlag(this, 'frost') || anyFlag(this, 'electro')) return 1.10;
      return 1.0;
    }
    return 1.0;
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

  ScoreModel.prototype.teamWaveDps = function (teamInfo, wave) {
    return teamInfo.dps * 10000 * this.k * this.genericBuffMultiplier(teamInfo) * this.resMultiplier(teamInfo, wave) * this.traitMultiplier(teamInfo, wave);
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
      let timeLeft = 120;
      let score = 0;
      while (timeLeft > EPS && waveIdx < waves.length) {
        const wave = waves[waveIdx];
        const eff = this.teamWaveDps(t, wave);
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

  ScoreModel.prototype.isDoubleHealer = function (name) {
    return this.doubleHealers.has(name);
  };

  // 枚举 9 选的分队组合：
  // 1) 普通：9 个不同角色分成 3 队（3/3/3，无替补）
  // 2) 固定通奶（白芷/维里奈/守岸人/卜灵/莫宁/穗穗）可重复上阵：同一通奶进 2 队，1 人替补
  ScoreModel.prototype._enumerateAssignmentCombos = function (picks) {
    const n = picks.length;
    const valid = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
      const info = this.teamPower([picks[i], picks[j], picks[k]]);
      if (info && info.valid) valid.push({ info: info, mask: (1 << i) | (1 << j) | (1 << k) });
    }
    const combos = [];
    const seen = new Set();
    const self = this;
    function addCombo(t1, t2, t3, bench) {
      const teamInfos = [t1.info, t2.info, t3.info];
      const key = teamInfos.map(function (t) { return t.members.slice().sort().join('|'); }).sort().join('||') + '#' + (bench || '');
      if (seen.has(key)) return;
      seen.add(key);
      combos.push({ teamInfos: teamInfos, bench: bench || null });
    }
    // 普通 3 队互不冲突
    const m = valid.length;
    for (let a = 0; a < m; a++) {
      for (let b = a + 1; b < m; b++) {
        if (valid[a].mask & valid[b].mask) continue;
        const ab = valid[a].mask | valid[b].mask;
        for (let c = b + 1; c < m; c++) {
          if (valid[c].mask & ab) continue;
          if (n === 9) {
            // 9 个下标全部覆盖
            let cnt = 0;
            for (let x = 0; x < n; x++) if (ab & (1 << x)) cnt++;
            // ab has 6 distinct; +3 = 9 if disjoint
            addCombo(valid[a], valid[b], valid[c], null);
          } else {
            addCombo(valid[a], valid[b], valid[c], null);
          }
        }
      }
    }
    // 通奶复用：同一固定通奶进 2 队，另 1 人为替补，其余 7 个不同角色组成第 3 队
    if (n === 9) {
      for (let hi = 0; hi < n; hi++) {
        if (!self.isDoubleHealer(picks[hi])) continue;
        const hbit = 1 << hi;
        const withH = valid.filter(function (t) { return t.mask & hbit; });
        for (let a = 0; a < withH.length; a++) {
          for (let b = a + 1; b < withH.length; b++) {
            if ((withH[a].mask & withH[b].mask) !== hbit) continue; // 两队只共享这名通奶
            const union2 = withH[a].mask | withH[b].mask;
            for (let c = 0; c < m; c++) {
              const t3 = valid[c];
              if (t3.mask & union2) continue;
              const union = union2 | t3.mask;
              let cnt = 0, leftover = -1;
              for (let x = 0; x < n; x++) {
                if (union & (1 << x)) cnt++; else leftover = x;
              }
              if (cnt !== n - 1 || leftover === -1) continue;
              addCombo(withH[a], withH[b], t3, picks[leftover]);
            }
          }
        }
      }
    }
    return combos;
  };

  // 完整枚举：9 选分三队（3/3/3，固定通奶可进两队，可能 1 替补）+ 三队顺序，取接力总分最高
  ScoreModel.prototype.evaluateAssignment = function (picks) {
    if (!Array.isArray(picks) || picks.length !== 9) throw new Error('evaluateAssignment expects 9 picks');
    const combos = this._enumerateAssignmentCombos(picks);
    const self = this;
    let best = null;
    function consider(teamInfos, bench) {
      for (let p = 0; p < 6; p++) {
        const order = PERMS_ORDER3[p];
        const ordered = [teamInfos[order[0]], teamInfos[order[1]], teamInfos[order[2]]];
        const sim = self.simulateRelay(ordered);
        if (!best || sim.totalScore > best.totalScore + EPS) {
          best = {
            bench: bench || null,
            teams: teamInfos.map(function (t) { return t.members.slice(); }),
            order: order.slice(),
            orderedTeams: [ordered[0].members.slice(), ordered[1].members.slice(), ordered[2].members.slice()],
            teamInfo: ordered,
            teamScores: sim.teamScores,
            totalScore: sim.totalScore,
            wavesCleared: sim.wavesCleared,
            finalWavePct: sim.finalWavePct
          };
        }
      }
    }
    for (let i = 0; i < combos.length; i++) consider(combos[i].teamInfos, combos[i].bench);
    if (!best) {
      // 兜底：没有任何合法三队组合时，按顺序 3/3/3 给出 0 分结果
      const fallback = [this.teamPower(picks.slice(0, 3)), this.teamPower(picks.slice(3, 6)), this.teamPower(picks.slice(6, 9))];
      consider(fallback, null);
    }
    return best;
  };

  // 手动组队评估：teamsOrdered = [[3人],[3人],[3人]]，bench 可选（固定通奶复用时有 1 人替补）
  ScoreModel.prototype.evaluateManual = function (teamsOrdered, bench) {
    if (!Array.isArray(teamsOrdered) || teamsOrdered.length !== 3) return null;
    const benchName = (typeof bench === 'string' && bench) ? bench : null;
    const counts = {};
    const infos = [];
    for (let i = 0; i < 3; i++) {
      const t = teamsOrdered[i];
      if (!Array.isArray(t) || t.length !== 3) return null;
      for (let j = 0; j < 3; j++) {
        if (typeof t[j] !== 'string' || !t[j]) return null;
        counts[t[j]] = (counts[t[j]] || 0) + 1;
      }
      const info = this.teamPower(t);
      if (!info) return null;
      infos.push(info);
    }
    for (const name in counts) {
      if (counts[name] > 2) return null;
      if (counts[name] === 2 && !this.isDoubleHealer(name)) return null;
    }
    if (benchName && counts[benchName]) return null; // 替补必须是未上场的角色
    const distinct = new Set(Object.keys(counts));
    if (benchName) distinct.add(benchName);
    if (distinct.size !== 9) return null;
    const sim = this.simulateRelay(infos);
    return {
      bench: benchName,
      orderedTeams: teamsOrdered.map(function (t) { return t.slice(); }),
      teamInfo: infos,
      teamScores: sim.teamScores,
      totalScore: sim.totalScore,
      wavesCleared: sim.wavesCleared,
      finalWavePct: sim.finalWavePct
    };
  };

  // 快速池评分（给 AI 搜索用）：在 9 人中枚举合法三队组合（含固定通奶复用），取 6 种顺序下接力最高分
  ScoreModel.prototype.quickPoolScore = function (picks) {
    if (!Array.isArray(picks) || picks.length < 9) return 0;
    const p = picks.slice(0, 9);
    const key = p.slice().sort().join('|');
    if (this.quickCache.has(key)) return this.quickCache.get(key);
    const combos = this._enumerateAssignmentCombos(p);
    const self = this;
    let best = 0;
    for (let ci = 0; ci < combos.length; ci++) {
      const arr = combos[ci].teamInfos;
      for (let pi = 0; pi < 6; pi++) {
        const order = PERMS_ORDER3[pi];
        const ordered = [arr[order[0]], arr[order[1]], arr[order[2]]];
        const sim = self.simulateRelay(ordered);
        if (sim.totalScore > best) best = sim.totalScore;
      }
    }
    // 兜底：9 选凑不齐 3 支白名单队伍时不要直接判 0（否则胜率会全部饱和到 99%），
    // 用能凑出的合法队基准分 + 缺失队伍按低分档 3500 分/队估算，保持分数平滑。
    if (!combos.length) {
      const teams = [];
      for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) for (let k = j + 1; k < 9; k++) {
        const info = this.teamPower([p[i], p[j], p[k]]);
        if (info && info.valid) {
          const dps = info.weak ? info.dps * 0.6 : info.dps;
          teams.push({ mask: (1 << i) | (1 << j) | (1 << k), score: dps * 10000 * this.k * 0.000834 * 120 });
        }
      }
      let bestSum = 0, bestCount = 0;
      function dfs(start, used, count, sum) {
        if (sum > bestSum || (Math.abs(sum - bestSum) < 1e-9 && count > bestCount)) { bestSum = sum; bestCount = count; }
        if (count === 3) return;
        for (let x = start; x < teams.length; x++) {
          if (teams[x].mask & used) continue;
          dfs(x + 1, used | teams[x].mask, count + 1, sum + teams[x].score);
        }
      }
      if (teams.length) dfs(0, 0, 0, 0);
      const missing = Math.max(0, 3 - bestCount);
      best = bestSum + missing * 3500;
    }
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
  ScoreModel.prototype.pickPriority = function (pool, name) {
    const poolSet = new Set(pool);
    poolSet.add(name);
    const list = this.validTeamsByChar.get(name) || [];
    let bestComplete = 0, bestPair = 0, count = 0;
    for (let i = 0; i < list.length; i++) {
      const entry = list[i];
      // 低分/猎奇队伍不做硬排除，只降权参与优先级计算（极端情况仍可被选中）
      const dpsEff = entry.weak ? entry.dps * 0.6 : entry.dps;
      let inPool = 0;
      for (let j = 0; j < 3; j++) if (poolSet.has(entry.members[j])) inPool++;
      if (inPool === 3) { if (dpsEff > bestComplete) bestComplete = dpsEff; }
      else if (inPool === 2) { if (dpsEff > bestPair) bestPair = dpsEff; }
      count++;
    }
    let s = bestComplete * 10 + bestPair * 2.5 + count * 0.01;
    const w = this.getWeight(name);
    s += 0.02 * (w.base || 0);
    const mains = pool.filter(function (n) { return this.getWeight(n).is_main; }, this).length;
    if (w.is_main && mains < 3) s += 0.4;
    const hasHealer = pool.some(function (n) { return this.getWeight(n).is_healer; }, this);
    if (w.is_healer && !hasHealer) s += 0.15;
    return s;
  };

  return {
    ScoreModel: ScoreModel,
    create: function (raw) { return new ScoreModel(raw); }
  };
});
