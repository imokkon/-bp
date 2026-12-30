/* 猫娘杯单局禁选规则引擎（纯逻辑，无 DOM 依赖） */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory(require('./data.js'));
  } else {
    root.WuwaBP = root.WuwaBP || {};
    root.WuwaBP.Rules = factory(root.WuwaBP.Data);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Data) {
  'use strict';

  // 把官方步骤展开成 26 个单人决策（每步 1 禁或 1 选；各禁 4 选 9）
  const DRAFT_ACTIONS = [];
  Data.DRAFT_STEPS.forEach(function (step, stepIndex) {
    for (let k = 0; k < step.count; k++) {
      DRAFT_ACTIONS.push({
        stepIndex: stepIndex,
        stepNo: stepIndex + 1,
        side: step.side,
        action: step.action,
        round: step.round,
        count: step.count,
        subIndex: k
      });
    }
  });

  const ROSTER_NAMES = Data.RAW.roster.map(function (c) { return c.name; });
  const ROSTER_BY_NAME = {};
  Data.RAW.roster.forEach(function (c) { ROSTER_BY_NAME[c.name] = c; });

  function DraftState() {
    this.actionIndex = 0;
    this.bans = { A: [], B: [] };
    this.picks = { A: [], B: [] };
    this.used = new Set();
    this.history = [];
    this.finished = false;
  }

  DraftState.prototype.getNextAction = function () {
    if (this.finished || this.actionIndex >= DRAFT_ACTIONS.length) return null;
    const base = DRAFT_ACTIONS[this.actionIndex];
    return {
      actionIndex: this.actionIndex,
      stepIndex: base.stepIndex,
      stepNo: base.stepNo,
      side: base.side,
      action: base.action,
      round: base.round,
      count: base.count,
      subIndex: base.subIndex,
      remainingInStep: base.count - base.subIndex,
      stepActionCount: base.count
    };
  };

  DraftState.prototype.isValidMove = function (name) {
    if (this.finished) return false;
    if (!Object.prototype.hasOwnProperty.call(ROSTER_BY_NAME, name)) return false;
    // 内测版修复：removed:true 的已下架角色（凌阳等 7 人）不在可选池，AI/贪心补完/末尾兜底也不得选到
    if (ROSTER_BY_NAME[name].removed) return false;
    return !this.used.has(name);
  };

  DraftState.prototype.legalMoves = function () {
    const used = this.used;
    return ROSTER_NAMES.filter(function (n) { return !ROSTER_BY_NAME[n].removed && !used.has(n); });
  };

  DraftState.prototype.apply = function (name) {
    const act = this.getNextAction();
    if (!act) throw new Error('Draft is already finished');
    if (!this.isValidMove(name)) throw new Error('Illegal pick/ban: ' + name);

    if (act.action === 'ban') this.bans[act.side].push(name);
    else this.picks[act.side].push(name);

    this.used.add(name);
    this.history.push({
      actionIndex: act.actionIndex,
      stepNo: act.stepNo,
      round: act.round,
      side: act.side,
      action: act.action,
      name: name
    });
    this.actionIndex++;
    if (this.actionIndex >= DRAFT_ACTIONS.length) this.finished = true;
    return { action: act, name: name, finished: this.finished };
  };

  DraftState.prototype.remainingActionsFor = function (side, action) {
    let n = 0;
    for (let i = this.actionIndex; i < DRAFT_ACTIONS.length; i++) {
      const a = DRAFT_ACTIONS[i];
      if (a.side === side && (!action || a.action === action)) n++;
    }
    return n;
  };

  DraftState.prototype.clone = function () {
    const s = new DraftState();
    s.actionIndex = this.actionIndex;
    s.bans = { A: this.bans.A.slice(), B: this.bans.B.slice() };
    s.picks = { A: this.picks.A.slice(), B: this.picks.B.slice() };
    s.used = new Set(this.used);
    s.history = this.history.map(function (h) { return Object.assign({}, h); });
    s.finished = this.finished;
    return s;
  };

  DraftState.prototype.toJSON = function () {
    return {
      actionIndex: this.actionIndex,
      bans: { A: this.bans.A.slice(), B: this.bans.B.slice() },
      picks: { A: this.picks.A.slice(), B: this.picks.B.slice() },
      history: this.history.map(function (h) { return Object.assign({}, h); }),
      finished: this.finished
    };
  };

  DraftState.fromJSON = function (obj) {
    const s = new DraftState();
    s.actionIndex = obj.actionIndex || 0;
    s.bans = { A: (obj.bans && obj.bans.A) ? obj.bans.A.slice() : [], B: (obj.bans && obj.bans.B) ? obj.bans.B.slice() : [] };
    s.picks = { A: (obj.picks && obj.picks.A) ? obj.picks.A.slice() : [], B: (obj.picks && obj.picks.B) ? obj.picks.B.slice() : [] };
    s.history = (obj.history || []).map(function (h) { return Object.assign({}, h); });
    s.used = new Set();
    s.bans.A.concat(s.bans.B, s.picks.A, s.picks.B).forEach(function (n) { s.used.add(n); });
    s.finished = !!obj.finished || s.actionIndex >= DRAFT_ACTIONS.length;
    return s;
  };

  return {
    DRAFT_ACTIONS: DRAFT_ACTIONS,
    ROSTER_NAMES: ROSTER_NAMES,
    ROSTER_BY_NAME: ROSTER_BY_NAME,
    DraftState: DraftState
  };
});
