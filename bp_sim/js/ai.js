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
    this.topK = this.options.topK || 8;
  }

  BPBot.prototype.opponent = function (side) { return side === 'A' ? 'B' : 'A'; };

  // 队伍规划：在可用角色（已选 + 当前可选）中，找最多 3 支互不冲突的合法队伍，
  // 且必须把己方已选角色全部包含在这 3 支队伍里（保证 9 选最终能组出 3 支合法队）。
  BPBot.prototype._planFor = function (pool, legal) {
    const self = this, model = this.model;
    const avail = new Set(legal);
    pool.forEach(function (n) { avail.add(n); });
    const poolSet = new Set(pool);
    const sorted = model.getSortedTeams();
    const fillGreedy = function (chosen, used) {
      const out = chosen.slice();
      const u = new Set(used);
      if (out.length < 3) {
        for (let i = 0; i < sorted.length && out.length < 3; i++) {
          const t = sorted[i];
          let ok = true;
          for (let j = 0; j < 3; j++) {
            const m = t.members[j];
            if (u.has(m) || !avail.has(m)) { ok = false; break; }
          }
          if (!ok) continue;
          out.push(t);
          for (let j = 0; j < 3; j++) u.add(t.members[j]);
        }
      }
      return out;
    };
    if (!poolSet.size) return fillGreedy([], new Set());
    // 只收集包含已选角色的合法候选队（并过滤到当前可用角色），比全量扫描 545 队更快
    const candMap = new Map();
    pool.forEach(function (m) {
      const list = model.validTeamsByChar.get(m) || [];
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        let ok = true;
        for (let j = 0; j < 3; j++) if (!avail.has(t.members[j])) { ok = false; break; }
        if (!ok) continue;
        const key = t.members.slice().sort().join('|');
        if (!candMap.has(key)) {
          candMap.set(key, { members: t.members.slice(), dps: t.weak ? t.dps * 0.6 : t.dps });
        }
      }
    });
    const cand = Array.from(candMap.values()).sort(function (a, b) { return b.dps - a.dps; });
    const byMem = {};
    cand.forEach(function (t) {
      for (let i = 0; i < 3; i++) {
        const m = t.members[i];
        if (poolSet.has(m)) { if (!byMem[m]) byMem[m] = []; byMem[m].push(t); }
      }
    });
    let best = null, bestVal = -1;
    const rec = function (chosen, used) {
      if (chosen.length > 3) return;
      if (chosen.length === 3) {
        // 已选满 3 队，检查是否覆盖所有已选角色
        let covered = true;
        for (let i = 0; i < pool.length; i++) if (!used.has(pool[i])) { covered = false; break; }
        if (covered) {
          let val = 0;
          for (let i = 0; i < chosen.length; i++) val += chosen[i].dps;
          if (val > bestVal + 1e-12) { bestVal = val; best = chosen; }
        }
        return;
      }
      let target = null, opts = null, minOpts = Infinity;
      for (let i = 0; i < pool.length; i++) {
        const m = pool[i];
        if (used.has(m)) continue;
        const list = byMem[m] || [];
        const okList = [];
        for (let j = 0; j < list.length; j++) {
          const t = list[j];
          let ok = true;
          for (let x = 0; x < 3; x++) if (used.has(t.members[x])) { ok = false; break; }
          if (ok) okList.push(t);
        }
        if (okList.length < minOpts) { minOpts = okList.length; target = m; opts = okList; }
        if (minOpts === 0) break;
      }
      if (target === null) {
        let val = 0;
        for (let i = 0; i < chosen.length; i++) val += chosen[i].dps;
        const filled = fillGreedy(chosen, used);
        for (let i = chosen.length; i < filled.length; i++) val += filled[i].dps;
        if (val > bestVal + 1e-12) { bestVal = val; best = filled; }
        return;
      }
      if (!opts || !opts.length) return;
      // 每层最多尝试 DPS 最高的 5 支候选队，避免回溯爆炸（只影响规划最优性，不影响合法性）
      opts.sort(function (a, b) { return b.dps - a.dps; });
      const lim = Math.min(opts.length, 5);
      for (let i = 0; i < lim; i++) {
        const t = opts[i];
        const nu = new Set(used);
        for (let x = 0; x < 3; x++) nu.add(t.members[x]);
        rec(chosen.concat([t]), nu);
      }
    };
    rec([], new Set());
    return best || [];
  };

  BPBot.prototype._planLegalTargets = function (pool, legal) {
    const legalSet = new Set(legal);
    const poolSet = new Set(pool);
    const plan = this._planFor(pool, legal).slice().sort(function (a, b) { return b.dps - a.dps; });
    const out = [];
    for (let i = 0; i < plan.length; i++) {
      const mem = plan[i].members;
      for (let j = 0; j < Math.min(3, mem.length); j++) {
        const n = mem[j];
        if (legalSet.has(n) && !poolSet.has(n) && out.indexOf(n) === -1) out.push(n);
      }
    }
    return out;
  };

  // 贪心补完：人/禁都优先围绕「能让己方 9 选最终组出 3 支合法队」的规划选人
  // 缓存双方当前规划，只有规划成员被对方拿走/禁用时才重新规划，避免每一步重复回溯。
  BPBot.prototype.greedyComplete = function (state) {
    let guard = 0;
    const plans = { A: null, B: null };
    const planValid = function (side, legalSet) {
      const pl = plans[side];
      if (!pl || !pl.length) return false;
      const picked = new Set(state.picks[side]);
      for (let i = 0; i < pl.length; i++) {
        for (let j = 0; j < 3; j++) {
          const n = pl[i].members[j];
          if (!picked.has(n) && !legalSet.has(n)) return false;
        }
      }
      return true;
    };
    const ensurePlan = function (self, side, legal) {
      const legalSet = new Set(legal);
      if (planValid(side, legalSet)) return;
      plans[side] = self._planFor(state.picks[side], legal);
    };
    while (!state.finished && guard < 60) {
      guard++;
      const act = state.getNextAction();
      if (!act) break;
      const side = act.side;
      const opp = this.opponent(side);
      const legal = state.legalMoves();
      const legalSet = new Set(legal);
      const targetSide = act.action === 'ban' ? opp : side;
      ensurePlan(this, targetSide, legal);
      const pl = (plans[targetSide] || []).slice().sort(function (a, b) { return b.dps - a.dps; });
      const picked = new Set(state.picks[targetSide]);
      let chosen = null;
      for (let i = 0; i < pl.length && !chosen; i++) {
        for (let j = 0; j < 3; j++) {
          const n = pl[i].members[j];
          if (legalSet.has(n) && !picked.has(n)) { chosen = n; break; }
        }
      }
      if (!chosen) chosen = this._fallbackBestMove(legal, act.action === 'ban' ? state.picks[opp] : state.picks[side]);
      state.apply(chosen);
    }
    return state;
  };

  BPBot.prototype._fallbackBestMove = function (legal, pool) {
    let bestName = null, bestScore = -Infinity;
    for (let i = 0; i < legal.length; i++) {
      const name = legal[i];
      const sc = this.model.pickPriority(pool, name);
      if (sc > bestScore) { bestScore = sc; bestName = name; }
    }
    return bestName;
  };

  BPBot.prototype.candidateMoves = function (state) {
    const act = state.getNextAction();
    if (!act) return [];
    const aiSide = act.side;
    const opp = this.opponent(aiSide);
    const legal = state.legalMoves();
    const legalSet = new Set(legal);
    const pool = act.action === 'ban' ? state.picks[opp] : state.picks[aiSide];
    const planTargets = this._planLegalTargets(pool, legal);
    const scored = legal.map(function (name, idx) {
      return { name: name, idx: idx, prio: this.model.pickPriority(pool, name) };
    }, this);
    scored.sort(function (a, b) { return (b.prio - a.prio) || (a.idx - b.idx); });
    const out = [];
    const seen = new Set();
    for (let i = 0; i < planTargets.length; i++) {
      const n = planTargets[i];
      if (legalSet.has(n) && !seen.has(n)) { out.push(n); seen.add(n); }
    }
    const limit = Math.max(this.topK, planTargets.length);
    for (let i = 0; i < scored.length && out.length < limit; i++) {
      const n = scored[i].name;
      if (!seen.has(n)) { out.push(n); seen.add(n); }
    }
    return out;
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
