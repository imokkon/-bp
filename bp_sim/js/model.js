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
    this.teamCache = new Map();
    this.quickCache = new Map();
    this.currentTeamOverrides = {};
    this.teamBlacklist = new Set();
    this._buildIgnoreMap();
    this._buildValidTeams();
  }

  // 合法配队数据库：只有数据中查到的/配队偏好里的组合才允许作为有效队伍
  ScoreModel.prototype._buildValidTeams = function (teamOverrides) {
    if (teamOverrides === undefined) teamOverrides = this.currentTeamOverrides || {};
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
    // ----- 本期：矩阵第9期 / S2第四阶段 奇点扩张 -----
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

  // 本期通用强化：敌人受伤 +20%，受到共鸣解放伤害额外 +20%（对带共鸣解放标签的队伍给小幅加成近似）
  ScoreModel.prototype.genericBuffMultiplier = function (teamInfo) {
    const members = teamInfo.members;
    for (let i = 0; i < members.length; i++) {
      if (this.getWeight(members[i]).lib) return 1.05;
    }
    return 1.0;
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

  // 完整枚举：10 选 9 分三队（3/3/3，弃 1）+ 三队顺序，取接力总分最高
  ScoreModel.prototype.evaluateAssignment = function (picks) {
    if (!Array.isArray(picks) || picks.length !== 10) throw new Error('evaluateAssignment expects 10 picks');
    const n = 10;
    const tripleCache = new Map();
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
      const names = [picks[i], picks[j], picks[k]];
      tripleCache.set(i + '-' + j + '-' + k, this.teamPower(names));
    }
    function getTriple(i, j, k) {
      const idx = [i, j, k].sort(function (a, b) { return a - b; });
      return tripleCache.get(idx[0] + '-' + idx[1] + '-' + idx[2]);
    }

    let best = null;
    for (let bench = 0; bench < n; bench++) {
      const rem = [];
      for (let x = 0; x < n; x++) if (x !== bench) rem.push(x);
      // 固定 rem[0] 在队 1，枚举队 1 另两员
      const first = rem[0];
      const rest1 = rem.slice(1);
      for (let a = 0; a < rest1.length; a++) for (let b = a + 1; b < rest1.length; b++) {
        const t1 = [first, rest1[a], rest1[b]];
        const left = rest1.filter(function (_, idx) { return idx !== a && idx !== b; });
        const f2 = left[0];
        const rest2 = left.slice(1);
        for (let c = 0; c < rest2.length; c++) for (let d = c + 1; d < rest2.length; d++) {
          const t2 = [f2, rest2[c], rest2[d]];
          const t3 = rest2.filter(function (_, idx) { return idx !== c && idx !== d; }).map(function (x) { return x; });
          const teams = [t1, t2, t3].map(function (arr) {
            return getTriple(arr[0], arr[1], arr[2]);
          });
          for (let p = 0; p < 6; p++) {
            const order = PERMS_ORDER3[p];
            const ordered = [teams[order[0]], teams[order[1]], teams[order[2]]];
            const sim = this.simulateRelay(ordered);
            if (!best || sim.totalScore > best.totalScore + EPS) {
              best = {
                bench: picks[bench],
                teams: [t1.map(function (x) { return picks[x]; }), t2.map(function (x) { return picks[x]; }), t3.map(function (x) { return picks[x]; })],
                order: order.slice(),
                orderedTeams: [ordered[0].members, ordered[1].members, ordered[2].members],
                teamInfo: ordered,
                teamScores: sim.teamScores,
                totalScore: sim.totalScore,
                wavesCleared: sim.wavesCleared,
                finalWavePct: sim.finalWavePct
              };
            }
          }
        }
      }
    }
    return best;
  };

  // 手动组队评估：teamsOrdered = [[3人],[3人],[3人]]，bench = 1 人
  ScoreModel.prototype.evaluateManual = function (teamsOrdered, bench) {
    if (!Array.isArray(teamsOrdered) || teamsOrdered.length !== 3) return null;
    if (!bench) return null;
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
      bench: bench,
      orderedTeams: teamsOrdered.map(function (t) { return t.slice(); }),
      teamInfo: infos,
      teamScores: sim.teamScores,
      totalScore: sim.totalScore,
      wavesCleared: sim.wavesCleared,
      finalWavePct: sim.finalWavePct
    };
  };

  // 快速池评分（给 AI 搜索用）：在 10 人中枚举最多 3 支互不冲突的合法配队，取 6 种顺序下接力最高分
  ScoreModel.prototype.quickPoolScore = function (picks) {
    if (!Array.isArray(picks) || picks.length < 10) return 0;
    const p = picks.slice(0, 10);
    const key = p.slice().sort().join('|');
    if (this.quickCache.has(key)) return this.quickCache.get(key);
    const valid = [];
    for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) for (let k = j + 1; k < 10; k++) {
      const info = this.teamPower([p[i], p[j], p[k]]);
      // 低分/猎奇队伍仍保留在候选中（极端情况可能必须使用），其低 DPS 会在接力总分里自然体现
      if (info && info.valid) valid.push({ info: info, mask: (1 << i) | (1 << j) | (1 << k) });
    }
    let best = 0;
    const self = this;
    function bestOrder(arr) {
      const n = arr.length;
      if (n === 0) return 0;
      const perms = n === 1 ? [[0]] : (n === 2 ? [[0, 1], [1, 0]] : [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]);
      let bestPerm = 0;
      for (let pi = 0; pi < perms.length; pi++) {
        const ordered = perms[pi].map(function (x) { return arr[x]; });
        const sim = self.simulateRelay(ordered);
        if (sim.totalScore > bestPerm) bestPerm = sim.totalScore;
      }
      return bestPerm;
    }
    function dfs(start, usedMask, chosen) {
      if (chosen.length > 0) {
        const sc = bestOrder(chosen);
        if (sc > best) best = sc;
      }
      if (chosen.length === 3) return;
      for (let idx = start; idx < valid.length; idx++) {
        if (valid[idx].mask & usedMask) continue;
        chosen.push(valid[idx].info);
        dfs(idx + 1, usedMask | valid[idx].mask, chosen);
        chosen.pop();
      }
    }
    dfs(0, 0, []);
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
