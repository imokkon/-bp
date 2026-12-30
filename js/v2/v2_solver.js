/* 从零版 v2 PUCT 求解器（浏览器版，逻辑与 ai_lab/v2/solver.js 一致） */
(function (root) {
  'use strict';
  function createSolver(env, options) {
    const o = options || {};
    const E = env;
    const net = o.net || null;
    const defaultIterations = o.iterations || 128;
    const puctC = o.puctC || 1.5;
    const leafMode = o.leafMode || 'blend';
    const nnBlend = o.nnBlend == null ? 0.5 : o.nnBlend;
    const topKExpand = o.topKExpand || 0;
    const netCache = new Map();
    function termVal(a, b) { return E.aiTerminalPWinA ? E.aiTerminalPWinA(a, b) : E.terminalPWinA(a, b); }
    function leafVal(st) { return E.aiLeafWinProbA ? E.aiLeafWinProbA(st) : E.leafWinProbA(st); }

    function Node(parent, actionName, prior, actionIndex, rootState) {
      this.parent = parent;
      this.actionName = actionName;
      this.prior = prior || 0;
      this.actionIndex = actionIndex;
      this.children = null;
      this.expanded = false;
      this.N = 0;
      this.W = 0;
      this.Q = 0.5;
      this.vA = null;
      this.terminal = actionIndex >= E.ACTIONS.length;
      this.actSide = this.terminal ? null : E.ACTIONS[actionIndex].side;
      this._state = rootState || null;
      this._legal = null;
    }
    Node.prototype.getState = function () {
      if (!this._state) this._state = E.applyName(this.parent.getState(), this.actionName);
      return this._state;
    };
    Node.prototype.getLegal = function () {
      if (!this._legal) this._legal = E.legalMovesForAI(this.getState());
      return this._legal;
    };

    function predict(state) {
      const key = E.stateKey(state);
      let hit = netCache.get(key);
      if (hit) return hit;
      const pred = net.policyFor(state);
      if (netCache.size >= 50000) netCache.clear();
      netCache.set(key, pred);
      return pred;
    }

    function evaluateNode(node) {
      const state = node.getState();
      if (state.finished) {
        node.terminal = true;
        node.vA = termVal(state.picks.A, state.picks.B);
        node.expanded = true;
        return node.vA;
      }
      if (!net) { node.vA = leafVal(state); return node.vA; }
      const pred = predict(state);
      const exactA = leafVal(state);
      let valA;
      if (leafMode === 'nn') valA = pred.valueA;
      else if (leafMode === 'exact') valA = exactA;
      else valA = nnBlend * pred.valueA + (1 - nnBlend) * exactA;
      valA = Math.max(0, Math.min(1, valA));
      node.vA = valA;
      return valA;
    }

    function expand(node) {
      if (node.expanded) return;
      const state = node.getState();
      if (state.finished) {
        node.terminal = true;
        node.vA = termVal(state.picks.A, state.picks.B);
        node.expanded = true;
        node.children = [];
        return;
      }
      const legal = node.getLegal();
      node._legal = legal;
      if (!legal.length) {
        node.terminal = true;
        node.vA = leafVal(state);
        node.expanded = true;
        node.children = [];
        return;
      }
      let probs;
      if (net) probs = predict(state).probs;
      else probs = new Array(legal.length).fill(1 / legal.length);
      let items = legal.map(function (name, i) { return { name: name, prior: probs[i] || 0, order: i }; });
      // 选手经验软先验（只作为搜索先验，不覆盖精确叶子评分）：
      // - 后手（B）ban 阶段优先考虑 ban 爱弥斯（先手 A 不特殊处理）
      // - 选人阶段对「西格莉卡+仇远」「嘉贝莉娜+仇远+弗洛洛」「琳奈+莫宁」给搭档软加成
      try {
        const _act = state.getNextAction();
        if (_act) {
          const _side = _act.side;
          const _picks = state.picks[_side] || [];
          const _has = function (n) { return _picks.indexOf(n) !== -1; };
          for (let _i = 0; _i < items.length; _i++) {
            const _nm = items[_i].name;
            if (_act.action === 'ban' && _side === 'B' && _nm === '爱弥斯') {
              items[_i].prior = Math.max(items[_i].prior, 0.5);
            } else if (_act.action === 'pick') {
              if (_nm === '西格莉卡' && _has('仇远') && !_has('西格莉卡')) items[_i].prior *= 2.0;
              else if (_nm === '仇远' && _has('西格莉卡') && !_has('仇远')) items[_i].prior *= 2.0;
              else if (_nm === '弗洛洛' && _has('嘉贝莉娜') && _has('仇远') && !_has('弗洛洛')) items[_i].prior *= 2.0;
              else if (_nm === '莫宁' && _has('琳奈') && !_has('莫宁')) items[_i].prior *= 1.5;
              else if (_nm === '琳奈' && _has('莫宁') && !_has('琳奈')) items[_i].prior *= 1.5;
            }
          }
        }
      } catch (_e) {}
      if (topKExpand > 0 && items.length > topKExpand) {
        items.sort(function (a, b) { return (b.prior - a.prior) || (a.order - b.order); });
        items = items.slice(0, topKExpand);
        items.sort(function (a, b) { return a.order - b.order; });
      }
      const sum = items.reduce(function (s, x) { return s + x.prior; }, 0) || 1;
      node.children = items.map(function (it) {
        return new Node(node, it.name, it.prior / sum, node.actionIndex + 1, null);
      });
      node.expanded = true;
    }

    function selectChild(node) {
      const maximize = node.actSide === 'A';
      const sqrtN = Math.sqrt(node.N + 1);
      let best = null, bestScore = -Infinity;
      for (let i = 0; i < node.children.length; i++) {
        const ch = node.children[i];
        const qCur = maximize ? ch.Q : (1 - ch.Q);
        const u = puctC * ch.prior * sqrtN / (1 + ch.N);
        const score = qCur + u;
        if (score > bestScore) { bestScore = score; best = ch; }
      }
      return best;
    }

    function runIteration(rootNode) {
      let node = rootNode;
      while (!node.terminal && node.expanded) {
        const chosen = selectChild(node);
        if (!chosen) break;
        node = chosen;
      }
      let vA;
      if (node.terminal) {
        const st = node.getState();
        vA = termVal(st.picks.A, st.picks.B);
        node.vA = vA;
        node.expanded = true;
      } else if (!node.expanded) {
        vA = evaluateNode(node);
        expand(node);
      } else {
        vA = node.vA != null ? node.vA : evaluateNode(node);
      }
      if (!isFinite(vA)) vA = 0.5;
      let cur = node;
      while (cur) {
        cur.N++;
        cur.W += vA;
        cur.Q = cur.N ? cur.W / cur.N : 0.5;
        cur = cur.parent;
      }
      return vA;
    }

    function search(state, side, opts) {
      const oo = opts || {};
      if (state.finished) return null;
      const act = state.getNextAction();
      if (!act || act.side !== side) throw new Error('v2 solver wrong side');
      const iters = oo.iterations != null ? oo.iterations : defaultIterations;
      const t0 = Date.now();
      const maxTimeMs = oo.maxTimeMs != null ? oo.maxTimeMs : (o.maxTimeMs || 0);
      const rootNode = new Node(null, null, 1, state.actionIndex, state.clone());
      if (!rootNode.terminal) {
        expand(rootNode);
        rootNode.vA = evaluateNode(rootNode);
      }
      let done = 0;
      for (let k = 0; k < iters; k++) {
        if (maxTimeMs && Date.now() - t0 >= maxTimeMs) break;
        runIteration(rootNode);
        done++;
      }
      const children = rootNode.children || [];
      if (!children.length) {
        const legal = E.legalMovesForAI(state);
        return { name: legal[0], winProb: 0.5, aiSide: side, action: act.action, iterations: done, ms: Date.now() - t0, visited: [] };
      }
      const rootMax = side === 'A';
      const ranked = children.map(function (ch) {
        return { name: ch.actionName, prior: ch.prior, N: ch.N, Q_A: ch.Q, winProb: rootMax ? ch.Q : (1 - ch.Q) };
      });
      ranked.sort(function (a, b) {
        if (b.N !== a.N) return b.N - a.N;
        if (Math.abs(b.winProb - a.winProb) > 1e-12) return b.winProb - a.winProb;
        return 0;
      });
      const best = ranked[0];
      const rootQA = rootNode.N ? rootNode.W / rootNode.N : rootNode.vA;
      return {
        name: best.name, winProb: best.winProb, aiSide: side, action: act.action,
        iterations: done, ms: Date.now() - t0,
        rootValueA: rootQA, rootWinProb: side === 'A' ? rootQA : 1 - rootQA,
        rootVisits: rootNode.N,
        visited: ranked.slice(0, 8)
      };
    }
    return { search: search, chooseMove: search, env: E };
  }
  root.WuwaBPV2Solver = { createSolver: createSolver };
})(window);
