/* BP AI：对候选动作做一步搜索 + 贪心补完剩余禁选，评估最终胜率，选择最高胜率动作 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.WuwaBP = root.WuwaBP || {};
    root.WuwaBP.AI = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function BPBot(model, options) {
    this.model = model;
    this.options = options || {};
    this.topK = this.options.topK || 14;
    this._rankCache = new Map();
    this._rankEpoch = -1;
  }

  BPBot.prototype.opponent = function (side) { return side === 'A' ? 'B' : 'A'; };

  // 局面签名（用于缓存确定性结果）；顺序敏感，同一路径重复调用可命中
  BPBot.prototype._stateKey = function (state) {
    const used = state.used;
    let s = state.actionIndex + '|' + state.picks.A.join(',') + '|' + state.picks.B.join(',') + '|';
    const it = used.values();
    let r = it.next();
    while (!r.done) { s += r.value + ','; r = it.next(); }
    return s;
  };

  // 贪心补完：选人取己方优先级最高，禁人取对方优先级最高
  BPBot.prototype.greedyComplete = function (state) {
    let guard = 0;
    while (!state.finished && guard < 60) {
      guard++;
      const act = state.getNextAction();
      if (!act) break;
      const side = act.side;
      const opp = this.opponent(side);
      let legal = state.legalMoves();
      // 同一选手主角四形态共享 1 点体力：AI 己方已经选过主角形态后，不再浪费选位选第二个形态（人类仍可自由选）
      if (act.action === 'pick' && state.picks[side].some(function (n) { return this.model.isRover(n); }, this)) {
        const nonRover = legal.filter(function (n) { return !this.model.isRover(n); }, this);
        if (nonRover.length) legal = nonRover;
      }
      const pool = act.action === 'ban' ? state.picks[opp] : state.picks[side];
      const scores = this.model.pickPriorityBatch(pool, legal);
      let bestName = null, bestScore = -Infinity;
      for (let i = 0; i < legal.length; i++) {
        const sc = scores[i];
        if (sc > bestScore) { bestScore = sc; bestName = legal[i]; }
      }
      state.apply(bestName);
    }
    return state;
  };

  BPBot.prototype.candidateMoves = function (state) {
    const act = state.getNextAction();
    if (!act) return [];
    const aiSide = act.side;
    const opp = this.opponent(aiSide);
    let legal = state.legalMoves();
    if (act.action === 'pick' && state.picks[aiSide].some(function (n) { return this.model.isRover(n); }, this)) {
      const nonRover = legal.filter(function (n) { return !this.model.isRover(n); }, this);
      if (nonRover.length) legal = nonRover;
    }
    const pool = act.action === 'ban' ? state.picks[opp] : state.picks[aiSide];
    const prios = this.model.pickPriorityBatch(pool, legal);
    const scored = new Array(legal.length);
    for (let i = 0; i < legal.length; i++) {
      scored[i] = { name: legal[i], idx: i, prio: prios[i] };
    }
    scored.sort(function (a, b) { return (b.prio - a.prio) || (a.idx - b.idx); });
    const top = Math.min(this.topK, scored.length);
    const out = new Array(top);
    for (let i = 0; i < top; i++) out[i] = scored[i].name;
    return out;
  };

  // 返回当前局面下 AI 估算胜率最高的前 N 个候选动作（按胜率降序）
  BPBot.prototype.rankMoves = function (state, side, topN) {
    const act = state.getNextAction();
    if (!act) return [];
    if (act.side !== side) throw new Error('rankMoves called on ' + act.side + ' turn, requested ' + side);
    const n = topN || 5;
    const epoch = this.model._cacheEpoch || 0;
    if (this._rankEpoch !== epoch) { this._rankCache.clear(); this._rankEpoch = epoch; }
    const cacheKey = this._stateKey(state);
    const hit = this._rankCache.get(cacheKey);
    if (hit) return hit.slice(0, n);
    const candidates = this.candidateMoves(state);
    const scored = [];
    for (let i = 0; i < candidates.length; i++) {
      const name = candidates[i];
      const sim = state.clone();
      try { sim.apply(name); } catch (e) { continue; }
      this.greedyComplete(sim);
      const pA = this.model.quickWinProb(sim.picks.A, sim.picks.B);
      const winProb = side === 'A' ? pA : (1 - pA);
      scored.push({ name: name, winProb: winProb });
    }
    scored.sort(function (a, b) {
      if (Math.abs(b.winProb - a.winProb) > 1e-12) return b.winProb - a.winProb;
      return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
    });
    if (this._rankCache.size >= 128) this._rankCache.delete(this._rankCache.keys().next().value);
    this._rankCache.set(cacheKey, scored);
    // 前几步连续 BAN 时，多个高优先角色在贪心补完后会得出完全相同的胜率（都会在后续 BAN 中一起被禁掉）；
    // 若候选里存在足够多不同胜率，优先展示不同胜率的代表，避免“胜率前五选五个一模一样”。
    const distinct = [];
    for (let i = 0; i < scored.length; i++) {
      if (!distinct.some(function (x) { return Math.abs(x.winProb - scored[i].winProb) < 1e-9; })) distinct.push(scored[i]);
    }
    if (distinct.length >= n) return distinct.slice(0, n);
    return scored.slice(0, n);
  };

  // 返回 {name, winProb, aiSide, action, candidates, top5}
  BPBot.prototype.chooseMove = function (state, aiSide) {
    const act = state.getNextAction();
    if (!act) return null;
    if (act.side !== aiSide) throw new Error('chooseMove called on ' + act.side + ' turn, AI is ' + aiSide);
    const ranked = this.rankMoves(state, aiSide, Math.max(5, this.topK));
    if (!ranked.length) throw new Error('AI found no legal move');
    const best = ranked[0];
    return {
      name: best.name,
      winProb: best.winProb,
      aiSide: aiSide,
      action: act.action,
      candidates: ranked.length,
      top5: ranked.slice(0, 5)
    };
  };

  return { BPBot: BPBot, create: function (model, options) { return new BPBot(model, options); } };
});
