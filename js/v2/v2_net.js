/* 从零版 v2 神经网络推理（浏览器版，与 ai_lab/v2/net_infer.js 一致） */
(function (root) {
  'use strict';
  function sigmoid(x) { return 1 / (1 + Math.exp(-x)); }
  function silu(x) { return x / (1 + Math.exp(-x)); }

  function loadWeights(w) {
    if (!w || w.format !== 'wuwa_v2_mlp_v1') throw new Error('v2 weights format mismatch');
    function arr(a) { return a instanceof Float64Array ? a : Float64Array.from(a); }
    return {
      format: w.format, nChar: w.n_char, featDim: w.feat_dim,
      blocks: w.blocks.map(function (b) {
        return {
          in: b.in, out: b.out, weight: arr(b.weight), bias: arr(b.bias),
          lnWeight: b.ln_weight ? arr(b.ln_weight) : null,
          lnBias: b.ln_bias ? arr(b.ln_bias) : null,
          eps: b.eps || 1e-5
        };
      }),
      policyWeight: arr(w.policy_weight), policyBias: arr(w.policy_bias),
      valueWeight: arr(w.value_weight), valueBias: arr(w.value_bias),
      metrics: w.metrics || null,
      _h: w.blocks.map(function (b) { return new Float64Array(b.out); })
    };
  }

  function forward(model, x) {
    let h = x;
    for (let bi = 0; bi < model.blocks.length; bi++) {
      const b = model.blocks[bi];
      const out = b.out, inp = b.in;
      let y = model._h[bi];
      if (!y || y.length !== out) { y = new Float64Array(out); model._h[bi] = y; }
      const w = b.weight, bias = b.bias;
      for (let o = 0; o < out; o++) {
        let s = bias[o];
        const off = o * inp;
        for (let i = 0; i < inp; i++) s += w[off + i] * h[i];
        y[o] = s;
      }
      if (b.lnWeight) {
        let mean = 0;
        for (let o = 0; o < out; o++) mean += y[o];
        mean /= out;
        let vary = 0;
        for (let o = 0; o < out; o++) { const d = y[o] - mean; vary += d * d; }
        vary /= out;
        const inv = 1 / Math.sqrt(vary + b.eps);
        for (let o = 0; o < out; o++) y[o] = (y[o] - mean) * inv * b.lnWeight[o] + b.lnBias[o];
      }
      for (let o = 0; o < out; o++) y[o] = silu(y[o]);
      h = y;
    }
    const d = h.length;
    const logits = new Float64Array(model.nChar);
    for (let o = 0; o < model.nChar; o++) {
      let s = model.policyBias[o];
      const off = o * d;
      for (let i = 0; i < d; i++) s += model.policyWeight[off + i] * h[i];
      logits[o] = s;
    }
    let vs = model.valueBias[0];
    for (let i = 0; i < d; i++) vs += model.valueWeight[i] * h[i];
    return { logits: logits, valueA: sigmoid(vs) };
  }

  function createNet(env, weights, options) {
    const model = loadWeights(weights);
    if (model.nChar !== env.N) throw new Error('v2 nChar mismatch');
    if (model.featDim !== env.FEAT_DIM) throw new Error('v2 featDim mismatch');
    const opts = options || {};
    const cache = new Map();
    const cacheSize = opts.cacheSize || 40000;
    function predictState(state) {
      const key = env.stateKey(state);
      const hit = cache.get(key);
      if (hit) return hit;
      const x = env.encodeState(state);
      const pred = forward(model, x);
      if (cache.size >= cacheSize) cache.clear();
      cache.set(key, pred);
      return pred;
    }
    function policyFor(state) {
      const pred = predictState(state);
      const legal = env.legalMovesForAI(state);
      const probs = new Float64Array(legal.length);
      let mx = -Infinity;
      const idxs = [];
      for (let i = 0; i < legal.length; i++) {
        const idx = env.NAME_IDX.get(legal[i]);
        idxs.push(idx);
        if (pred.logits[idx] > mx) mx = pred.logits[idx];
      }
      let sum = 0;
      for (let i = 0; i < legal.length; i++) {
        const v = Math.exp(pred.logits[idxs[i]] - mx);
        probs[i] = v; sum += v;
      }
      const denom = sum || 1;
      for (let i = 0; i < legal.length; i++) probs[i] /= denom;
      return { legal: legal, probs: probs, valueA: pred.valueA };
    }
    return { model: model, forward: function (x) { return forward(model, x); }, predict: function (x) { return forward(model, x); }, predictState: predictState, policyFor: policyFor, clearCache: function () { cache.clear(); } };
  }
  root.WuwaBPV2Net = { loadWeights: loadWeights, forward: forward, createNet: createNet };
})(window);
