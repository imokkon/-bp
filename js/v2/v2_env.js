/* 从零版 v2 环境/特征（浏览器版，与 ai_lab/v2/env.js 特征逐位一致；使用 app 传入的 model） */
(function (root) {
  'use strict';
  const W = root.WuwaBP;
  if (!W) throw new Error('WuwaBP modules missing');
  const Data = W.Data, Rules = W.Rules;
  const RAW = Data.RAW;
  const ACTIVE = RAW.roster.filter(function (c) { return !c.removed; }).map(function (c) { return c.name; });
  const N = ACTIVE.length;
  const NAME_IDX = new Map(ACTIVE.map(function (n, i) { return [n, i]; }));
  const ELEMENTS = ['冷凝', '热熔', '导电', '气动', '衍射', '湮灭', '多属性'];
  const EL_IDX = new Map(ELEMENTS.map(function (e, i) { return [e, i]; }));
  const ACTIONS = Rules.DRAFT_ACTIONS;
  const STATUS_OFF = { unused: 0, banA: N, banB: 2 * N, pickA: 3 * N, pickB: 4 * N };
  const STRENGTH_OFF = 5 * N;
  const GLOBAL_OFF = STRENGTH_OFF + N;
  const GLOBAL_DIM = 9 + 6 + 14;
  const FEAT_DIM = GLOBAL_OFF + GLOBAL_DIM; // 359

  function create(model) {
    // 静态队伍强度通道使用无实测覆盖的基础模型，避免云端异步拉取覆盖前后特征漂移
    const baseModel = (W.Model && typeof W.Model.create === 'function') ? W.Model.create() : model;
    const STATIC = ACTIVE.map(function (name) {
      const c = RAW.roster.find(function (x) { return x.name === name; }) || {};
      const w = model.getWeight(name) || {};
      const el = w.element || c.element || '多属性';
      return {
        name: name, idx: NAME_IDX.get(name), element: el,
        elementIdx: EL_IDX.has(el) ? EL_IDX.get(el) : 6,
        is_main: w.is_main ? 1 : 0, is_healer: w.is_healer ? 1 : 0,
        is_fast: (c.is_fast_switch || w.is_fast) ? 1 : 0,
        is_rover: model.isRover(name) ? 1 : 0, is_2vigor: w.is_2vigor ? 1 : 0,
        bestDps: baseModel.charBestDps(name) || 0
      };
    });
    function newDraft() { return new Rules.DraftState(); }
    function stateKey(state) {
      return state.actionIndex + '|' +
        state.bans.A.slice().sort().join(',') + '|' + state.bans.B.slice().sort().join(',') + '|' +
        state.picks.A.slice().sort().join(',') + '|' + state.picks.B.slice().sort().join(',');
    }
    function terminalPWinA(a, b) { return model.quickWinProb(a, b); }
    function legalMovesForAI(state) {
      const legal = state.legalMoves();
      const act = state.finished ? null : state.getNextAction();
      if (act && act.action === 'pick' && state.picks[act.side].some(function (n) { return model.isRover(n); })) {
        const filtered = legal.filter(function (n) { return !model.isRover(n); });
        if (filtered.length) return filtered;
      }
      return legal;
    }
    function greedyComplete(state) {
      let guard = 0;
      while (!state.finished && guard < 40) {
        guard++;
        const act = state.getNextAction();
        if (!act) break;
        const side = act.side, opp = side === 'A' ? 'B' : 'A';
        const legal = legalMovesForAI(state);
        if (!legal.length) throw new Error('no legal moves');
        const pool = act.action === 'ban' ? state.picks[opp] : state.picks[side];
        const prios = model.pickPriorityBatch(pool, legal);
        let best = 0;
        for (let i = 1; i < legal.length; i++) if (prios[i] > prios[best]) best = i;
        state.apply(legal[best]);
      }
      return state;
    }
    function leafWinProbA(state) {
      if (state.finished) return terminalPWinA(state.picks.A, state.picks.B);
      const sim = state.clone();
      greedyComplete(sim);
      return terminalPWinA(sim.picks.A, sim.picks.B);
    }

    // AI 专用评分副本：未收录兜底队在搜索中按 0.5 权值处理（界面 3000 分不变）；随 model epoch/overrides 重建
    let penaltyModel = null, penaltyVersion = '';
    function getPenaltyModel() {
      const v = (model._cacheEpoch || 0) + '|' + ((typeof model.getBuff === 'function') ? model.getBuff() : '');
      if (!penaltyModel || penaltyVersion !== v) {
        try { penaltyModel = (typeof model.createPenaltyClone === 'function') ? model.createPenaltyClone({ invalidScale: 0.5, defaultScale: 1 }) : model; }
        catch (e) { penaltyModel = model; }
        penaltyVersion = v;
      }
      return penaltyModel;
    }
    function aiTerminalPWinA(a, b) { return getPenaltyModel().quickWinProb(a, b); }
    function aiLeafWinProbA(state) {
      if (state.finished) return aiTerminalPWinA(state.picks.A, state.picks.B);
      const sim = state.clone();
      greedyComplete(sim);
      return aiTerminalPWinA(sim.picks.A, sim.picks.B);
    }
    function encodeState(state) {
      const x = new Float64Array(FEAT_DIM);
      const pickA = new Set(state.picks.A), pickB = new Set(state.picks.B);
      const banA = new Set(state.bans.A), banB = new Set(state.bans.B);
      for (let i = 0; i < N; i++) {
        const n = ACTIVE[i];
        if (pickA.has(n)) x[STATUS_OFF.pickA + i] = 1;
        else if (pickB.has(n)) x[STATUS_OFF.pickB + i] = 1;
        else if (banA.has(n)) x[STATUS_OFF.banA + i] = 1;
        else if (banB.has(n)) x[STATUS_OFF.banB + i] = 1;
        else x[STATUS_OFF.unused + i] = 1;
        x[STRENGTH_OFF + i] = Math.min(2, (STATIC[i].bestDps || 0) / 10);
      }
      const act = state.finished ? null : state.getNextAction();
      let g = GLOBAL_OFF;
      x[g++] = (act ? act.actionIndex : 25) / 25;
      x[g++] = act && act.side === 'A' ? 1 : 0;
      x[g++] = act && act.action === 'ban' ? 1 : 0;
      x[g++] = (act ? act.round : 2) / 2;
      x[g++] = state.picks.A.length / 9;
      x[g++] = state.picks.B.length / 9;
      x[g++] = state.bans.A.length / 4;
      x[g++] = state.bans.B.length / 4;
      x[g++] = (N - state.used.size) / N;
      const stats = { A: { heal: 0, main: 0, rover: 0 }, B: { heal: 0, main: 0, rover: 0 } };
      for (let si = 0; si < 2; si++) {
        const side = si === 0 ? 'A' : 'B';
        for (const n of state.picks[side]) {
          const i = NAME_IDX.get(n);
          if (i === undefined) continue;
          const s = STATIC[i];
          stats[side].heal += s.is_healer; stats[side].main += s.is_main; stats[side].rover += s.is_rover;
        }
      }
      x[g++] = stats.A.heal / 3; x[g++] = stats.B.heal / 3;
      x[g++] = stats.A.main / 3; x[g++] = stats.B.main / 3;
      x[g++] = stats.A.rover / 1; x[g++] = stats.B.rover / 1;
      const elA = new Array(ELEMENTS.length).fill(0), elB = new Array(ELEMENTS.length).fill(0);
      for (const n of state.picks.A) { const i = NAME_IDX.get(n); if (i !== undefined) elA[STATIC[i].elementIdx]++; }
      for (const n of state.picks.B) { const i = NAME_IDX.get(n); if (i !== undefined) elB[STATIC[i].elementIdx]++; }
      for (let e = 0; e < ELEMENTS.length; e++) x[g++] = elA[e] / 3;
      for (let e = 0; e < ELEMENTS.length; e++) x[g++] = elB[e] / 3;
      return x;
    }
    function legalIndices(state) {
      const out = [];
      for (const n of legalMovesForAI(state)) {
        const i = NAME_IDX.get(n);
        if (i !== undefined) out.push(i);
      }
      return out;
    }
    function applyName(state, name) {
      const sim = state.clone(); sim.apply(name); return sim;
    }
    return {
      model: model, ACTIVE: ACTIVE, N: N, NAME_IDX: NAME_IDX, ELEMENTS: ELEMENTS, ACTIONS: ACTIONS,
      FEAT_DIM: FEAT_DIM, STATE_KEY: 'v2', newDraft: newDraft, stateKey: stateKey,
      terminalPWinA: terminalPWinA, legalMovesForAI: legalMovesForAI, greedyComplete: greedyComplete,
      leafWinProbA: leafWinProbA, aiTerminalPWinA: aiTerminalPWinA, aiLeafWinProbA: aiLeafWinProbA,
      encodeState: encodeState, legalIndices: legalIndices, applyName: applyName
    };
  }
  root.WuwaBPV2Env = { create: create };
})(window);
