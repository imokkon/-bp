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
  }

  BPBot.prototype.opponent = function (side) { return side === 'A' ? 'B' : 'A'; };

  // 贪心补完：选人取己方优先级最高，禁人取对方优先级最高
  BPBot.prototype.greedyComplete = function (state) {
    let guard = 0;
    while (!state.finished && guard < 60) {
      guard++;
      const act = state.getNextAction();
      if (!act) break;
      const side = act.side;
      const opp = this.opponent(side);
      const legal = state.legalMoves();
      let bestName = null, bestScore = -Infinity;
      for (let i = 0; i < legal.length; i++) {
        const name = legal[i];
        let sc;
        if (act.action === 'ban') {
          sc = this.model.pickPriority(state.picks[opp], name);
        } else {
          sc = this.model.pickPriority(state.picks[side], name);
        }
        if (sc > bestScore) { bestScore = sc; bestName = name; }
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
    const legal = state.legalMoves();
    const scored = legal.map(function (name, idx) {
      const pool = act.action === 'ban' ? state.picks[opp] : state.picks[aiSide];
      return { name: name, idx: idx, prio: this.model.pickPriority(pool, name) };
    }, this);
    scored.sort(function (a, b) { return (b.prio - a.prio) || (a.idx - b.idx); });
    return scored.slice(0, Math.min(this.topK, scored.length)).map(function (x) { return x.name; });
  };

  // 返回当前局面下 AI 估算胜率最高的前 N 个候选动作（按胜率降序）
  BPBot.prototype.rankMoves = function (state, side, topN) {
    const act = state.getNextAction();
    if (!act) return [];
    if (act.side !== side) throw new Error('rankMoves called on ' + act.side + ' turn, requested ' + side);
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
    return scored.slice(0, topN || 5);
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
