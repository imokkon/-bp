/* 从零版 v2 AI 适配器：对 app.js 暴露 rankMoves / chooseMove / greedyComplete / _stateKey */
(function (root) {
  'use strict';
  const DEFAULT_ITERATIONS = 128;

  function canCreate() {
    return !!(root.WuwaBPV2Env && root.WuwaBPV2Net && root.WuwaBPV2Solver &&
      root.WuwaBPV2Weights && root.WuwaBPV2Weights.format === 'wuwa_v2_mlp_v1');
  }

  function create(model) {
    if (!canCreate()) throw new Error('v2 AI modules/weights not loaded');
    const env = root.WuwaBPV2Env.create(model);
    const net = root.WuwaBPV2Net.createNet(env, root.WuwaBPV2Weights, { cacheSize: 40000 });
    const solver = root.WuwaBPV2Solver.createSolver(env, {
      net: net,
      iterations: DEFAULT_ITERATIONS,
      leafMode: 'blend',
      nnBlend: 0.5,
      puctC: 1.5
    });
    const rankCache = new Map();
    let lastEpoch = null;
    let lastBuff = null;
    let fallbackBot = null;
    function getFallback() {
      if (!fallbackBot && root.WuwaBP && root.WuwaBP.AI && typeof root.WuwaBP.AI.create === 'function') {
        try { fallbackBot = root.WuwaBP.AI.create(model); } catch (e) { fallbackBot = null; }
      }
      return fallbackBot;
    }

    function versionKey() {
      const ep = model._cacheEpoch || 0;
      const buff = (typeof model.getBuff === 'function') ? model.getBuff() : '';
      if (ep !== lastEpoch || buff !== lastBuff) {
        rankCache.clear();
        net.clearCache();
        lastEpoch = ep;
        lastBuff = buff;
      }
      return ep + '|' + buff;
    }

    function rankMoves(state, side, topN) {
      if (!state || state.finished) return [];
      const n = topN || 5;
      const key = versionKey() + '|' + env.stateKey(state) + '|' + side;
      const hit = rankCache.get(key);
      if (hit) return hit.slice(0, n);
      try {
        const res = solver.chooseMove(state, side);
        let list = (res && res.visited ? res.visited : []).filter(function (x) { return x && x.name; }).map(function (x) {
          return { name: x.name, winProb: x.winProb };
        });
        if (!list.length && res && res.name) list = [{ name: res.name, winProb: res.winProb != null ? res.winProb : 0.5 }];
        if (!list.length) {
          const legal = env.legalMovesForAI(state);
          list = legal.slice(0, Math.max(n, 1)).map(function (name) { return { name: name, winProb: 0.5 }; });
        }
        if (rankCache.size >= 512) rankCache.clear();
        rankCache.set(key, list);
        return list.slice(0, n);
      } catch (e) {
        const fb = getFallback();
        if (fb) return fb.rankMoves(state, side, topN);
        throw e;
      }
    }

    function chooseMove(state, side, opts) {
      try {
        versionKey();
        return solver.chooseMove(state, side, opts);
      } catch (e) {
        const fb = getFallback();
        if (fb) return fb.chooseMove(state, side);
        throw e;
      }
    }

    return {
      rankMoves: rankMoves,
      chooseMove: chooseMove,
      greedyComplete: function (state) {
        try { return env.greedyComplete(state); }
        catch (e) { const fb = getFallback(); if (fb) return fb.greedyComplete(state); throw e; }
      },
      _stateKey: function (state) { return env.stateKey(state); },
      env: env,
      net: net,
      solver: solver
    };
  }

  root.WuwaBPV2AI = { canCreate: canCreate, create: create, DEFAULT_ITERATIONS: DEFAULT_ITERATIONS };
})(window);
