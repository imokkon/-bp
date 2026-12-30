/* v3 精确晚局求解器（由 ai_lab/v3/solver_worker/lib.js 移植到浏览器，参数化 env） */
(function (root) {
  root.WuwaBPV3Exact = {
    create: function (E) {
      'use strict';
      const N = E.N; // 55
const ACTIONS = E.ACTIONS;
const ACTIVE = E.ACTIVE;
const NAME_IDX = E.NAME_IDX;
const IS_ROVER = E.ACTIVE.map(function (n) { return E.model.isRover(n) ? 1 : 0; });
const ROVER_IDX = [];
for (let i = 0; i < N; i++) if (IS_ROVER[i]) ROVER_IDX.push(i);
const IS_HEALER = E.STATIC.map(function (s) { return s.is_healer; });
const IS_MAIN = E.STATIC.map(function (s) { return s.is_main; });
const EL_IDX = E.STATIC.map(function (s) { return s.elementIdx; });
const STRENGTH_FEAT = E.STATIC.map(function (s) { return Math.min(2, (s.bestDps || 0) / 10); });
const IS_2VIGOR = E.ACTIVE.map(function (n) { return E.model.getWeight(n).is_2vigor ? 1 : 0; });

const PA_OFF = E.STATUS_OFF.pickA, PB_OFF = E.STATUS_OFF.pickB;
const BA_OFF = E.STATUS_OFF.banA, BB_OFF = E.STATUS_OFF.banB;
const ST_OFF = E.GLOBAL_OFF - N, GL_OFF = E.GLOBAL_OFF;

function bit(i) { return i < 32 ? (1 << i) : (1 << (i - 32)); }
function hasLo(lo, i) { return i < 32 ? ((lo >>> i) & 1) : 0; }
function hasHi(hi, i) { return i >= 32 ? ((hi >>> (i - 32)) & 1) : 0; }
function hasBit(lo, hi, i) { return i < 32 ? ((lo >>> i) & 1) : ((hi >>> (i - 32)) & 1); }

// 精确计数用
function comb(n, k) {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = r * (n - k + i) / i;
  return r;
}

/* ---------------- FastState ---------------- */
function FastState() {
  this.k = 0;
  this.usedLo = 0; this.usedHi = 0;
  this.paLo = 0; this.paHi = 0;
  this.pbLo = 0; this.pbHi = 0;
  this.baLo = 0; this.baHi = 0;
  this.bbLo = 0; this.bbHi = 0;
  this.picksA = [];
  this.picksB = [];
  this.bansA = [];
  this.bansB = [];
}
FastState.prototype.clone = function () {
  const s = new FastState();
  s.k = this.k;
  s.usedLo = this.usedLo; s.usedHi = this.usedHi;
  s.paLo = this.paLo; s.paHi = this.paHi;
  s.pbLo = this.pbLo; s.pbHi = this.pbHi;
  s.baLo = this.baLo; s.baHi = this.baHi;
  s.bbLo = this.bbLo; s.bbHi = this.bbHi;
  s.picksA = this.picksA.slice();
  s.picksB = this.picksB.slice();
  s.bansA = this.bansA.slice();
  s.bansB = this.bansB.slice();
  return s;
};
FastState.prototype.apply = function (idx) {
  const k = this.k;
  const act = ACTIONS[k];
  if (!act) throw new Error('finished');
  if (hasBit(this.usedLo, this.usedHi, idx)) throw new Error('used ' + idx);
  if (idx < 32) this.usedLo = (this.usedLo | (1 << idx)) >>> 0;
  else this.usedHi = (this.usedHi | (1 << (idx - 32))) >>> 0;
  const side = act.side;
  if (act.action === 'ban') {
    if (side === 'A') {
      if (idx < 32) this.baLo = (this.baLo | (1 << idx)) >>> 0; else this.baHi = (this.baHi | (1 << (idx - 32))) >>> 0;
      this.bansA.push(idx);
    } else {
      if (idx < 32) this.bbLo = (this.bbLo | (1 << idx)) >>> 0; else this.bbHi = (this.bbHi | (1 << (idx - 32))) >>> 0;
      this.bansB.push(idx);
    }
  } else {
    if (side === 'A') {
      if (idx < 32) this.paLo = (this.paLo | (1 << idx)) >>> 0; else this.paHi = (this.paHi | (1 << (idx - 32))) >>> 0;
      this.picksA.push(idx);
    } else {
      if (idx < 32) this.pbLo = (this.pbLo | (1 << idx)) >>> 0; else this.pbHi = (this.pbHi | (1 << (idx - 32))) >>> 0;
      this.picksB.push(idx);
    }
  }
  this.k = k + 1;
  return this;
};
FastState.prototype.undo = function () {
  const k = this.k - 1;
  const act = ACTIONS[k];
  this.k = k;
  let idx, arr;
  if (act.action === 'ban') {
    if (act.side === 'A') { arr = this.bansA; idx = arr.pop(); if (idx < 32) this.baLo = (this.baLo & ~(1 << idx)) >>> 0; else this.baHi = (this.baHi & ~(1 << (idx - 32))) >>> 0; }
    else { arr = this.bansB; idx = arr.pop(); if (idx < 32) this.bbLo = (this.bbLo & ~(1 << idx)) >>> 0; else this.bbHi = (this.bbHi & ~(1 << (idx - 32))) >>> 0; }
  } else {
    if (act.side === 'A') { arr = this.picksA; idx = arr.pop(); if (idx < 32) this.paLo = (this.paLo & ~(1 << idx)) >>> 0; else this.paHi = (this.paHi & ~(1 << (idx - 32))) >>> 0; }
    else { arr = this.picksB; idx = arr.pop(); if (idx < 32) this.pbLo = (this.pbLo & ~(1 << idx)) >>> 0; else this.pbHi = (this.pbHi & ~(1 << (idx - 32))) >>> 0; }
  }
  if (idx < 32) this.usedLo = (this.usedLo & ~(1 << idx)) >>> 0; else this.usedHi = (this.usedHi & ~(1 << (idx - 32))) >>> 0;
  return this;
};
FastState.prototype.sideHasRover = function (side) {
  const lo = side === 'A' ? this.paLo : this.pbLo;
  const hi = side === 'A' ? this.paHi : this.pbHi;
  for (let r = 0; r < ROVER_IDX.length; r++) if (hasBit(lo, hi, ROVER_IDX[r])) return true;
  return false;
};
// 与 env.legalMovesForAI 同序（ACTIVE 顺序）
FastState.prototype.legalIdx = function () {
  const k = this.k;
  if (k >= 26) return [];
  const act = ACTIONS[k];
  const blockRover = act.action === 'pick' && this.sideHasRover(act.side);
  const out = [];
  const uLo = this.usedLo, uHi = this.usedHi;
  for (let i = 0; i < N; i++) {
    if (hasBit(uLo, uHi, i)) continue;
    if (blockRover && IS_ROVER[i]) continue;
    out.push(i);
  }
  return out;
};
FastState.prototype.toDraft = function () {
  const d = new E.Rules.DraftState();
  d.actionIndex = this.k;
  for (let i = 0; i < this.bansA.length; i++) d.bans.A.push(ACTIVE[this.bansA[i]]);
  for (let i = 0; i < this.bansB.length; i++) d.bans.B.push(ACTIVE[this.bansB[i]]);
  for (let i = 0; i < this.picksA.length; i++) d.picks.A.push(ACTIVE[this.picksA[i]]);
  for (let i = 0; i < this.picksB.length; i++) d.picks.B.push(ACTIVE[this.picksB[i]]);
  const names = [].concat(d.bans.A, d.bans.B, d.picks.A, d.picks.B);
  for (let i = 0; i < names.length; i++) d.used.add(names[i]);
  d.finished = this.k >= 26;
  d.history = [];
  return d;
};
function fromDraft(d) {
  const s = new FastState();
  if (d.actionIndex != null) s.k = d.actionIndex;
  else {
    // 从 history 或 counts 推断
    s.k = d.bans.A.length + d.bans.B.length + d.picks.A.length + d.picks.B.length;
  }
  for (let i = 0; i < d.bans.A.length; i++) { const idx = NAME_IDX.get(d.bans.A[i]); if (idx != null) { if (idx < 32) s.baLo = (s.baLo | (1 << idx)) >>> 0; else s.baHi = (s.baHi | (1 << (idx - 32))) >>> 0; s.bansA.push(idx); } }
  for (let i = 0; i < d.bans.B.length; i++) { const idx = NAME_IDX.get(d.bans.B[i]); if (idx != null) { if (idx < 32) s.bbLo = (s.bbLo | (1 << idx)) >>> 0; else s.bbHi = (s.bbHi | (1 << (idx - 32))) >>> 0; s.bansB.push(idx); } }
  for (let i = 0; i < d.picks.A.length; i++) { const idx = NAME_IDX.get(d.picks.A[i]); if (idx != null) { if (idx < 32) s.paLo = (s.paLo | (1 << idx)) >>> 0; else s.paHi = (s.paHi | (1 << (idx - 32))) >>> 0; s.picksA.push(idx); } }
  for (let i = 0; i < d.picks.B.length; i++) { const idx = NAME_IDX.get(d.picks.B[i]); if (idx != null) { if (idx < 32) s.pbLo = (s.pbLo | (1 << idx)) >>> 0; else s.pbHi = (s.pbHi | (1 << (idx - 32))) >>> 0; s.picksB.push(idx); } }
  s.usedLo = (s.baLo | s.bbLo | s.paLo | s.pbLo) >>> 0;
  s.usedHi = (s.baHi | s.bbHi | s.paHi | s.pbHi) >>> 0;
  s.k = Math.max(s.k, d.bans.A.length + d.bans.B.length + d.picks.A.length + d.picks.B.length);
  return s;
}

// 规范键：忽略禁人方归属、忽略同侧选人/禁人顺序；值只依赖 (k, picksA, picksB, used)
function canonicalKey(s) {
  return s.k + '|' + (s.paLo >>> 0).toString(36) + '.' + (s.paHi >>> 0).toString(36) +
    '|' + (s.pbLo >>> 0).toString(36) + '.' + (s.pbHi >>> 0).toString(36) +
    '|' + (s.usedLo >>> 0).toString(36) + '.' + (s.usedHi >>> 0).toString(36);
}
function fullKey(s) {
  return s.k + '|' + (s.paLo >>> 0).toString(36) + '.' + (s.paHi >>> 0).toString(36) +
    '|' + (s.pbLo >>> 0).toString(36) + '.' + (s.pbHi >>> 0).toString(36) +
    '|' + (s.baLo >>> 0).toString(36) + '.' + (s.baHi >>> 0).toString(36) +
    '|' + (s.bbLo >>> 0).toString(36) + '.' + (s.bbHi >>> 0).toString(36);
}
function terminalPairKey(picksAIdx, picksBIdx) {
  let aLo = 0, aHi = 0, bLo = 0, bHi = 0;
  for (let i = 0; i < picksAIdx.length; i++) { const x = picksAIdx[i]; if (x < 32) aLo = (aLo | (1 << x)) >>> 0; else aHi = (aHi | (1 << (x - 32))) >>> 0; }
  for (let i = 0; i < picksBIdx.length; i++) { const x = picksBIdx[i]; if (x < 32) bLo = (bLo | (1 << x)) >>> 0; else bHi = (bHi | (1 << (x - 32))) >>> 0; }
  return (aLo >>> 0).toString(36) + '.' + (aHi >>> 0).toString(36) + '#' + (bLo >>> 0).toString(36) + '.' + (bHi >>> 0).toString(36);
}

// 快速特征编码（与 env.encodeState 数值完全一致）
function fastEncode(s, out) {
  const x = out || new Float64Array(E.FEAT_DIM);
  x.fill(0);
  let healA = 0, healB = 0, mainA = 0, mainB = 0, roverA = 0, roverB = 0;
  const elA = [0, 0, 0, 0, 0, 0, 0], elB = [0, 0, 0, 0, 0, 0, 0];
  const uLo = s.usedLo, uHi = s.usedHi;
  const paLo = s.paLo, paHi = s.paHi, pbLo = s.pbLo, pbHi = s.pbHi;
  const baLo = s.baLo, baHi = s.baHi, bbLo = s.bbLo, bbHi = s.bbHi;
  for (let i = 0; i < N; i++) {
    const isPA = hasBit(paLo, paHi, i), isPB = hasBit(pbLo, pbHi, i);
    if (isPA) {
      x[PA_OFF + i] = 1;
      healA += IS_HEALER[i]; mainA += IS_MAIN[i]; roverA += IS_ROVER[i]; elA[EL_IDX[i]]++;
    } else if (isPB) {
      x[PB_OFF + i] = 1;
      healB += IS_HEALER[i]; mainB += IS_MAIN[i]; roverB += IS_ROVER[i]; elB[EL_IDX[i]]++;
    } else if (hasBit(baLo, baHi, i)) x[BA_OFF + i] = 1;
    else if (hasBit(bbLo, bbHi, i)) x[BB_OFF + i] = 1;
    else x[E.STATUS_OFF.unused + i] = 1;
    x[ST_OFF + i] = STRENGTH_FEAT[i];
  }
  const act = s.k < 26 ? ACTIONS[s.k] : null;
  let g = GL_OFF;
  x[g++] = (s.k < 26 ? s.k : 25) / 25;
  x[g++] = act && act.side === 'A' ? 1 : 0;
  x[g++] = act && act.action === 'ban' ? 1 : 0;
  x[g++] = (act ? act.round : 2) / 2;
  x[g++] = s.picksA.length / 9;
  x[g++] = s.picksB.length / 9;
  x[g++] = s.bansA.length / 4;
  x[g++] = s.bansB.length / 4;
  x[g++] = (N - s.k) / N;
  x[g++] = healA / 3; x[g++] = healB / 3;
  x[g++] = mainA / 3; x[g++] = mainB / 3;
  x[g++] = roverA; x[g++] = roverB;
  for (let e = 0; e < 7; e++) x[g++] = elA[e] / 3;
  for (let e = 0; e < 7; e++) x[g++] = elB[e] / 3;
  return x;
}

/* ---------------- 终局评估 + 缓存 ---------------- */
// 搜索用 penaltyModel（与 ai_lab/v2 solver 一致：未收录兜底队 ×0.5）；默认启用
const PM = E.penaltyModel || E.model;
// 扩大 quickCache 有效容量（quickPoolScore 内部在 >5000 时调用 clear()；用懒清理包装提高跨局面复用）
function BigCache(softLimit) {
  return new (class extends Map {
    clear() { if (this.size > softLimit) super.clear(); }
  })();
}
try { PM.quickCache = BigCache(120000); if (E.model !== PM) E.model.quickCache = BigCache(120000); } catch (e) { /* ignore */ }
let termModel = PM;
// ===== 快速精确团队分配求值（与 PenaltyModel/ScoreModel.quickPoolScore 数值等价，复用三队配置表） =====
const N3 = N * N * N;
let fastModel = null;
let fastTripleFlag = null; // 0 unknown / 1 invalid / 2 valid
let fastTripleEff = null;  // key * nW + w
let fastSideCache = null;
let nWaves = 0;
let waveHP = null, waveRate = null, waveKill = null;
function _initFastModel() {
  if (fastModel === termModel && fastTripleFlag) return;
  fastModel = termModel;
  const waves = fastModel.waves;
  nWaves = waves.length;
  waveHP = new Float64Array(nWaves); waveRate = new Float64Array(nWaves); waveKill = new Float64Array(nWaves);
  for (let i = 0; i < nWaves; i++) { waveHP[i] = waves[i].estimated_hp; waveRate[i] = waves[i].damega_rate; waveKill[i] = waves[i].kill_score || 0; }
  fastTripleFlag = new Uint8Array(N3);
  fastTripleEff = new Float64Array(N3 * nWaves);
  fastSideCache = new Map();
}
// 复用的 pair 记忆化 scratch（m<=84）
const FSC = {
  soloScore: new Float64Array(84),
  endWave1: new Int16Array(84),
  endHp1: new Float64Array(84),
  pairDone: new Uint8Array(84 * 84),
  pairScore: new Float64Array(84 * 84),
  pairWave: new Int16Array(84 * 84),
  pairHp: new Float64Array(84 * 84),
  usage: new Int32Array(9),
  chosen: new Int32Array(3),
  triEffOff: new Int32Array(84),
  triI: new Uint8Array(84), triJ: new Uint8Array(84), triK: new Uint8Array(84)
};
const EPS_FAST = 1e-9;
const P3_FAST = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
let _stOutScore = 0, _stOutWave = 0, _stOutHp = 0;
function _stepTeamFast(effOff, sWave, sHp) {
  let waveIdx = sWave, waveHp = sHp, timeLeft = 120, score = 0;
  while (timeLeft > EPS_FAST && waveIdx < nWaves) {
    const eff = fastTripleEff[effOff + waveIdx];
    if (eff <= EPS_FAST) { timeLeft = 0; break; }
    const ttk = waveHp / eff;
    if (ttk <= timeLeft) {
      score += waveHp * waveRate[waveIdx] / 1e6 + waveKill[waveIdx];
      timeLeft -= ttk;
      waveIdx++;
      if (waveIdx < nWaves) waveHp = waveHP[waveIdx];
    } else {
      const dmg = eff * timeLeft;
      score += dmg * waveRate[waveIdx] / 1e6;
      waveHp -= dmg;
      timeLeft = 0;
    }
  }
  _stOutScore = score; _stOutWave = waveIdx; _stOutHp = waveHp;
}
function _tripleFlagGet(a, b, c) {
  // a<b<c indices
  const key = (a * N + b) * N + c;
  let fl = fastTripleFlag[key];
  if (fl === 0) {
    const info = fastModel.teamPower([ACTIVE[a], ACTIVE[b], ACTIVE[c]]);
    if (info && info.valid) {
      const effs = fastModel._ensureWaveDps(info);
      const off = key * nWaves;
      for (let w = 0; w < nWaves; w++) fastTripleEff[off + w] = effs[w];
      fastTripleFlag[key] = 2;
      fl = 2;
    } else {
      fastTripleFlag[key] = 1;
      fl = 1;
    }
  }
  return fl === 2 ? (a * N + b) * N + c : -1;
}
function fastPoolScore(picksIdx) {
  _initFastModel();
  // side cache key：9 人集合位掩码（忽略顺序）
  let kLo = 0, kHi = 0;
  for (let i = 0; i < 9; i++) { const x = picksIdx[i]; if (x < 32) kLo = (kLo | (1 << x)) >>> 0; else kHi = (kHi | (1 << (x - 32))) >>> 0; }
  const sideKey = kLo.toString(36) + '.' + kHi.toString(36);
  const cached = fastSideCache.get(sideKey);
  if (cached !== undefined) return cached;
  const p = picksIdx;
  const sc = FSC;
  const limit = sc.limits || (sc.limits = new Int8Array(9));
  const rover = sc.rovers || (sc.rovers = new Int8Array(9));
  let roverInPool = 0;
  for (let i = 0; i < 9; i++) {
    limit[i] = IS_2VIGOR[p[i]] ? 2 : 1;
    rover[i] = IS_ROVER[p[i]] ? 1 : 0;
    roverInPool += rover[i];
  }
  // 生成有效三元组（与 quickPoolScore 相同顺序 i<j<k）
  let m = 0;
  const triI = sc.triI, triJ = sc.triJ, triK = sc.triK, triEffOff = sc.triEffOff;
  for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) for (let k = j + 1; k < 9; k++) {
    const rc = rover[i] + rover[j] + rover[k];
    if (rc > 1) continue;
    // 按角色 index 排序得到三元组 key（角色全局唯一下标，a<b<c）
    let a = p[i], b = p[j], c = p[k];
    if (a > b) { const t = a; a = b; b = t; }
    if (b > c) { const t = b; b = c; c = t; }
    if (a > b) { const t = a; a = b; b = t; }
    const off = _tripleFlagGet(a, b, c);
    if (off < 0) continue;
    triI[m] = i; triJ[m] = j; triK[m] = k; triEffOff[m] = off * nWaves;
    m++;
  }
  if (m === 0) {
    if (fastSideCache.size > 250000) fastSideCache.clear();
    fastSideCache.set(sideKey, 0);
    return 0;
  }
  const soloScore = sc.soloScore, endWave1 = sc.endWave1, endHp1 = sc.endHp1;
  for (let t = 0; t < m; t++) {
    _stepTeamFast(triEffOff[t], 0, waveHP[0]);
    soloScore[t] = _stOutScore; endWave1[t] = _stOutWave; endHp1[t] = _stOutHp;
  }
  const pairDone = sc.pairDone, pairScore = sc.pairScore, pairWave = sc.pairWave, pairHp = sc.pairHp;
  pairDone.fill(0, 0, m * m);
  function pairOf(a, b) {
    const slot = a * m + b;
    if (!pairDone[slot]) {
      _stepTeamFast(triEffOff[b], endWave1[a], endHp1[a]);
      pairScore[slot] = soloScore[a] + _stOutScore;
      pairWave[slot] = _stOutWave;
      pairHp[slot] = _stOutHp;
      pairDone[slot] = 1;
    }
    return slot;
  }
  function best2(a, b) {
    let bp = 0;
    let slot = pairOf(a, b); if (pairScore[slot] > bp) bp = pairScore[slot];
    slot = pairOf(b, a); if (pairScore[slot] > bp) bp = pairScore[slot];
    return bp;
  }
  function best3(a, b, c) {
    let bp = 0;
    for (let pi = 0; pi < 6; pi++) {
      const o = P3_FAST[pi];
      const i0 = o[0] === 0 ? a : (o[0] === 1 ? b : c);
      const i1 = o[1] === 0 ? a : (o[1] === 1 ? b : c);
      const i2 = o[2] === 0 ? a : (o[2] === 1 ? b : c);
      const slot = pairOf(i0, i1);
      _stepTeamFast(triEffOff[i2], pairWave[slot], pairHp[slot]);
      const total = pairScore[slot] + _stOutScore;
      if (total > bp) bp = total;
    }
    return bp;
  }
  let best = 0;
  const allValid = m === 84;
  const usage = sc.usage, chosen = sc.chosen;
  for (let x = 0; x < 9; x++) usage[x] = 0;
  function dfs(start, depth, roverUsed) {
    if (depth === 3) {
      const v = best3(chosen[0], chosen[1], chosen[2]);
      if (v > best) best = v;
      return;
    }
    if (depth > 0 && (!allValid || roverInPool > 1)) {
      const v = depth === 1 ? soloScore[chosen[0]] : best2(chosen[0], chosen[1]);
      if (v > best) best = v;
    }
    for (let idx = start; idx < m; idx++) {
      const a = triI[idx], b = triJ[idx], c = triK[idx];
      if (usage[a] + 1 > limit[a] || usage[b] + 1 > limit[b] || usage[c] + 1 > limit[c]) continue;
      const rc = rover[a] + rover[b] + rover[c];
      if (rc > 0 && roverUsed + rc > 1) continue;
      usage[a]++; usage[b]++; usage[c]++;
      chosen[depth] = idx;
      dfs(idx + 1, depth + 1, roverUsed + rc);
      usage[a]--; usage[b]--; usage[c]--;
    }
  }
  dfs(0, 0, 0);
  if (fastSideCache.size > 250000) fastSideCache.clear();
  fastSideCache.set(sideKey, best);
  return best;
}
const termCache = new Map(); // pairKey -> pA
let termComputes = 0, termCacheHits = 0;
const penaltyCloneCache = new Map();
function setTerminalModel(mode) {
  if (mode === 'std' || mode === 'model' || mode === 'ui') termModel = E.model;
  else if (mode === 'penalty' || mode === 'pm') termModel = PM;
  else if (typeof mode === 'string' && mode.indexOf('penalty:') === 0 && typeof E.model.createPenaltyClone === 'function') {
    const scale = parseFloat(mode.slice(8));
    if (!isFinite(scale) || scale < 0 || scale > 1) throw new Error('bad penalty scale ' + mode);
    const key = String(scale);
    let cl = penaltyCloneCache.get(key);
    if (!cl) {
      cl = E.model.createPenaltyClone({ invalidScale: scale, defaultScale: 1 });
      try { cl.quickCache = BigCache(120000); } catch (e) { /* ignore */ }
      penaltyCloneCache.set(key, cl);
    }
    termModel = cl;
  } else if (mode && typeof mode.quickWinProb === 'function') termModel = mode;
  else throw new Error('unknown terminal model ' + mode);
  termCache.clear(); termComputes = 0; termCacheHits = 0;
  fastModel = null; fastTripleFlag = null; fastTripleEff = null; fastSideCache = null;
}
function getTerminalModel() { return termModel === E.model ? 'std' : (termModel === PM ? 'penalty' : 'custom'); }
function terminalValOriginal(s) {
  const namesA = new Array(s.picksA.length), namesB = new Array(s.picksB.length);
  for (let i = 0; i < namesA.length; i++) namesA[i] = ACTIVE[s.picksA[i]];
  for (let i = 0; i < namesB.length; i++) namesB[i] = ACTIVE[s.picksB[i]];
  return termModel.quickWinProb(namesA, namesB);
}
function terminalVal(s) {
  const key = terminalPairKey(s.picksA, s.picksB);
  const hit = termCache.get(key);
  if (hit !== undefined) { termCacheHits++; return hit; }
  const v = terminalValOriginal(s);
  termComputes++;
  if (termCache.size >= 300000) termCache.clear();
  termCache.set(key, v);
  return v;
}
// 标准（非 penalty）终局，供对照
function terminalValUI(s) {
  const namesA = s.picksA.map(function (i) { return ACTIVE[i]; });
  const namesB = s.picksB.map(function (i) { return ACTIVE[i]; });
  return E.model.quickWinProb(namesA, namesB);
}

// 与 env.greedyComplete 完全一致，但作用在 FastState 上
function greedyCompleteFast(s) {
  while (s.k < 26) {
    const k = s.k;
    const act = ACTIONS[k];
    const side = act.side, opp = side === 'A' ? 'B' : 'A';
    const legal = s.legalIdx();
    if (!legal.length) throw new Error('no legal');
    const selfPicks = side === 'A' ? s.picksA : s.picksB;
    const oppPicks = opp === 'A' ? s.picksA : s.picksB;
    const poolIdx = act.action === 'ban' ? oppPicks : selfPicks;
    const pool = poolIdx.map(function (i) { return ACTIVE[i]; });
    const names = legal.map(function (i) { return ACTIVE[i]; });
    const prios = E.model.pickPriorityBatch(pool, names);
    let best = 0;
    for (let i = 1; i < legal.length; i++) if (prios[i] > prios[best]) best = i;
    s.apply(legal[best]);
  }
  return s;
}
function leafRolloutVal(s) {
  const sim = s.clone();
  greedyCompleteFast(sim);
  return terminalVal(sim);
}

/* ---------------- Root exact 1-ply ---------------- */
// 对所有合法根动作做「贪心补完 + 终局精确评估」，返回排序后的动作列表
function rootExact1Ply(s, opts) {
  const o = opts || {};
  const side = ACTIONS[s.k].side;
  const legal = s.legalIdx();
  const t0 = Date.now();
  const ranked = [];
  for (let i = 0; i < legal.length; i++) {
    const idx = legal[i];
    const child = s.clone();
    child.apply(idx);
    greedyCompleteFast(child);
    const vA = terminalVal(child);
    ranked.push({ idx: idx, name: ACTIVE[idx], valueA: vA, winProb: side === 'A' ? vA : 1 - vA });
  }
  // 稳定排序：winProb 降序，平局按 ACTIVE 顺序（idx 升序）
  ranked.sort(function (a, b) { if (Math.abs(b.winProb - a.winProb) > 1e-12) return b.winProb - a.winProb; return a.idx - b.idx; });
  const ms = Date.now() - t0;
  return {
    side: side, legalCount: legal.length, ranked: ranked,
    best: ranked[0] || null, ms: ms
  };
}

/* ---------------- 简单 Greedy 根策略（=BPBot 全合法动作） ---------------- */
function chooseExact1Ply(s) {
  const r = rootExact1Ply(s);
  return { name: r.best.name, winProb: r.best.winProb, ms: r.ms, root: r };
}

/* ---------------- Alpha-Beta 深搜 ---------------- */
function AlphaBetaSolver(options) {
  const o = options || {};
  this.net = o.net || null;
  this.maxDepth = o.maxDepth != null ? o.maxDepth : 3;
  this.leafBudget = o.leafBudget != null ? o.leafBudget : 4000; // 每层确定性叶子评估预算
  this.maxNodes = o.maxNodes != null ? o.maxNodes : 200000;
  this.leafMode = o.leafMode || 'rollout'; // rollout | nn | blend
  this.nnBlend = o.nnBlend == null ? 0.5 : o.nnBlend;
  this.maxTimeMs = o.maxTimeMs || 0;
  this.rootOrder = o.rootOrder || 'exact1ply'; // exact1ply | nn
  this.usePVS = !!o.usePVS;
  this._priorCache = new Map();
  this._encBuf = new Float64Array(E.FEAT_DIM);
}
AlphaBetaSolver.prototype._prior = function (s) {
  if (!this.net) return null;
  const key = fullKey(s);
  let p = this._priorCache.get(key);
  if (p) return p;
  const x = fastEncode(s, this._encBuf);
  const pred = this.net.forward(x);
  const legal = s.legalIdx();
  const prios = new Float64Array(N);
  const logits = [];
  let mx = -Infinity;
  for (let i = 0; i < legal.length; i++) { const l = pred.logits[legal[i]]; logits.push(l); if (l > mx) mx = l; }
  let sum = 0;
  for (let i = 0; i < legal.length; i++) { const e = Math.exp(logits[i] - mx); prios[legal[i]] = e; sum += e; }
  for (let i = 0; i < legal.length; i++) prios[legal[i]] /= (sum || 1);
  p = { valueA: pred.valueA, prios: prios };
  if (this._priorCache.size >= 100000) this._priorCache.clear();
  this._priorCache.set(key, p);
  return p;
};
AlphaBetaSolver.prototype._leafVal = function (s) {
  // 计数在调用方
  if (s.k >= 26) return terminalVal(s);
  if (this.leafMode === 'nn' && this.net) return this._prior(s).valueA;
  const roll = leafRolloutVal(s);
  if (this.leafMode === 'blend' && this.net) {
    const v = this.nnBlend * this._prior(s).valueA + (1 - this.nnBlend) * roll;
    return Math.max(0, Math.min(1, v));
  }
  return roll;
};
AlphaBetaSolver.prototype.search = function (s, side) {
  const act = ACTIONS[s.k];
  if (!act || act.side !== side) throw new Error('wrong side');
  const t0 = Date.now();
  const self = this;
  const root = s.clone();
  const stats = { depthResults: [], nodes: 0, leaves: 0, cutoffs: 0, ttHits: 0, aborted: false, ms: 0 };
  const tt = new Map();
  // 根动作排序：先用 exact 1-ply（所有合法动作）或 NN
  let rootOrderList;
  let exact1 = null;
  if (this.rootOrder === 'exact1ply') {
    exact1 = rootExact1Ply(root);
    rootOrderList = exact1.ranked.map(function (r) { return r.idx; });
  } else {
    rootOrderList = root.legalIdx();
  }
  const sideMax = side === 'A';
  // 根动作排序方向：side 视角高分在前；exact1ply.ranked 已按 side 视角降序
  let bestOverall = { idx: rootOrderList[0], valA: null, depth: 0 };
  // 若 d=1 完成，用 exact1 作为基础结果
  if (exact1) {
    bestOverall = { idx: exact1.best.idx, valA: exact1.best.valueA, depth: 1 };
    stats.nodes = exact1.legalCount; stats.leaves = exact1.legalCount;
    stats.depthResults.push({ depth: 1, completed: true, bestIdx: exact1.best.idx, bestName: exact1.best.name, valueA: exact1.best.valueA, nodes: exact1.legalCount, leaves: exact1.legalCount, cutoffs: 0, ttHits: 0, ms: exact1.ms, source: 'rootExact1Ply' });
  }

  let prevRootBest = rootOrderList[0];
  for (let d = 2; d <= this.maxDepth; d++) {
    stats.nodes = 0; stats.leaves = 0; stats.cutoffs = 0; stats.ttHits = 0; stats.aborted = false;
    const dT0 = Date.now();
    let rootBestIdx = -1, rootBestVal = sideMax ? -Infinity : Infinity;
    // 根节点内联处理，便于按 side 顺序与记录
    let alpha = -Infinity, beta = Infinity;
    const legal = root.legalIdx();
    let order = legal.slice();
    if (d === 2) {
      // 用 exact 1-ply 顺序（已按 side 视角）或 NN prior
      if (exact1) {
        const ordMap = new Map(); exact1.ranked.forEach(function (r, i) { ordMap.set(r.idx, i); });
        order.sort(function (a, b) { return (ordMap.get(a) - ordMap.get(b)); });
      } else {
        const pr = this._prior(root); if (pr) order.sort(function (a, b) { return pr.prios[b] - pr.prios[a] || a - b; });
      }
    } else {
      // 后续深度：上一轮根最优优先，其余保持 exact 顺序
      const idx = order.indexOf(prevRootBest); if (idx > 0) { order.splice(idx, 1); order.unshift(prevRootBest); }
    }
    for (let oi = 0; oi < order.length; oi++) {
      if (stats.aborted || (this.maxTimeMs && Date.now() - t0 >= this.maxTimeMs)) { stats.aborted = true; break; }
      const idx = order[oi];
      root.apply(idx);
      const v = self._ab(root, d - 1, alpha, beta, stats, tt, t0);
      root.undo();
      if (stats.aborted) break;
      if (sideMax) {
        if (v > rootBestVal) { rootBestVal = v; rootBestIdx = idx; }
        if (v > alpha) alpha = v;
      } else {
        if (v < rootBestVal) { rootBestVal = v; rootBestIdx = idx; }
        if (v < beta) beta = v;
      }
    }
    const ms = Date.now() - dT0;
    if (!stats.aborted && rootBestIdx >= 0) {
      stats.depthResults.push({ depth: d, completed: true, bestIdx: rootBestIdx, bestName: ACTIVE[rootBestIdx], valueA: rootBestVal, nodes: stats.nodes, leaves: stats.leaves, cutoffs: stats.cutoffs, ttHits: stats.ttHits, ms: ms, ttSize: tt.size });
      bestOverall = { idx: rootBestIdx, valA: rootBestVal, depth: d };
      prevRootBest = rootBestIdx;
    } else {
      stats.depthResults.push({ depth: d, completed: false, bestIdx: null, nodes: stats.nodes, leaves: stats.leaves, cutoffs: stats.cutoffs, ttHits: stats.ttHits, ms: ms, ttSize: tt.size });
      break;
    }
  }
  const winProb = sideMax ? bestOverall.valA : 1 - bestOverall.valA;
  return {
    name: ACTIVE[bestOverall.idx], idx: bestOverall.idx, winProb: winProb, valueA: bestOverall.valA,
    depthCompleted: bestOverall.depth, stats: stats, rootExact: exact1,
    ms: Date.now() - t0, aiSide: side
  };
};
AlphaBetaSolver.prototype._ab = function (s, depth, alpha, beta, stats, tt, t0) {
  stats.nodes++;
  if (this.maxTimeMs && (stats.nodes & 63) === 0 && Date.now() - t0 >= this.maxTimeMs) stats.aborted = true;
  if (stats.aborted) return 0.5;
  if (s.k >= 26) {
    stats.leaves++;
    return terminalVal(s);
  }
  if (stats.leaves >= this.leafBudget || stats.nodes >= this.maxNodes) { stats.aborted = true; return 0.5; }
  const key = canonicalKey(s);
  const origAlpha = alpha, origBeta = beta;
  let ttMove = -1;
  const e = tt.get(key);
  if (e) {
    if (e.depth >= depth) {
      stats.ttHits++;
      if (e.flag === 0) return e.value;
      if (e.flag === 1 && e.value >= beta) return e.value;
      if (e.flag === 2 && e.value <= alpha) return e.value;
    }
    ttMove = e.best;
  }
  if (depth <= 0) {
    stats.leaves++;
    const v = this._leafVal(s);
    tt.set(key, { depth: 0, value: v, flag: 0, best: -1 });
    return v;
  }
  const legal = s.legalIdx();
  if (!legal.length) { stats.leaves++; const v = this._leafVal(s); tt.set(key, { depth: depth, value: v, flag: 0, best: -1 }); return v; }
  // move ordering
  let order = legal;
  const pr = this.net ? this._prior(s) : null;
  if (pr) {
    order = legal.slice().sort(function (a, b) { return (pr.prios[b] - pr.prios[a]) || (a - b); });
  }
  if (ttMove >= 0) {
    const p = order.indexOf(ttMove);
    if (p > 0) { order.splice(p, 1); order.unshift(ttMove); }
  }
  const maximize = ACTIONS[s.k].side === 'A';
  let bestMove = order[0];
  let value;
  if (maximize) {
    value = -Infinity;
    for (let i = 0; i < order.length; i++) {
      s.apply(order[i]);
      let v;
      if (!this.usePVS || i === 0) {
        v = this._ab(s, depth - 1, alpha, beta, stats, tt, t0);
      } else {
        v = this._ab(s, depth - 1, alpha, alpha + 1e-9, stats, tt, t0);
        if (!stats.aborted && v > alpha + 1e-9 && v < beta) {
          v = this._ab(s, depth - 1, alpha, beta, stats, tt, t0);
        }
      }
      s.undo();
      if (stats.aborted) return 0.5;
      if (v > value) { value = v; bestMove = order[i]; }
      if (value > alpha) alpha = value;
      if (alpha >= beta) { stats.cutoffs++; break; }
    }
  } else {
    value = Infinity;
    for (let i = 0; i < order.length; i++) {
      s.apply(order[i]);
      let v;
      if (!this.usePVS || i === 0) {
        v = this._ab(s, depth - 1, alpha, beta, stats, tt, t0);
      } else {
        v = this._ab(s, depth - 1, beta - 1e-9, beta, stats, tt, t0);
        if (!stats.aborted && v < beta - 1e-9 && v > alpha) {
          v = this._ab(s, depth - 1, alpha, beta, stats, tt, t0);
        }
      }
      s.undo();
      if (stats.aborted) return 0.5;
      if (v < value) { value = v; bestMove = order[i]; }
      if (value < beta) beta = value;
      if (alpha >= beta) { stats.cutoffs++; break; }
    }
  }
  let flag;
  if (value <= origAlpha) flag = 2; // UPPER
  else if (value >= origBeta) flag = 1; // LOWER
  else flag = 0; // EXACT
  // 若此前有更深表项则保留更深
  const old = tt.get(key);
  if (!old || old.depth <= depth) tt.set(key, { depth: depth, value: value, flag: flag, best: bestMove });
  return value;
};

/* ---------------- Fast PUCT（支持根节点 exact 播种/候选截断/终局精确） ---------------- */
function PuctNode(parent, actionIdx, prior, actionIndex, state) {
  this.parent = parent;
  this.actionIdx = actionIdx;
  this.actionName = actionIdx >= 0 ? ACTIVE[actionIdx] : null;
  this.prior = prior || 0;
  this.actionIndex = actionIndex;
  this.children = null;
  this.expanded = false;
  this.N = 0; this.W = 0; this.Q = 0.5;
  this.vA = null;
  this.terminal = actionIndex >= 26;
  this.actSide = this.terminal ? null : ACTIONS[actionIndex].side;
  this._state = state || null;
  this._legal = null;
  this.exactA = null;
}
PuctNode.prototype.getState = function () {
  if (!this._state) {
    const st = this.parent.getState().clone();
    st.apply(this.actionIdx);
    this._state = st;
  }
  return this._state;
};

function FastPuctSolver(options) {
  const o = options || {};
  this.net = o.net || null;
  this.iterations = o.iterations || 128;
  this.puctC = o.puctC || 1.5;
  this.leafMode = o.leafMode || 'blend';
  this.nnBlend = o.nnBlend == null ? 0.5 : o.nnBlend;
  this.maxTimeMs = o.maxTimeMs || 0;
  this.rootExactSeed = o.rootExactSeed || 0; // 根动作初始伪访问次数（值=exact 1-ply）
  this.rootTopK = o.rootTopK || 0; // >0 时仅保留前 K 个根动作做 PUCT
  this.rootTopKBy = o.rootTopKBy || 'exact'; // exact | nn | union
  this.exactTerminal = o.exactTerminal !== false; // 终局用 terminalVal（默认）
  this.chooseBy = o.chooseBy || 'visits'; // visits | q | qmin | exact_rerank
  this.minVisits = o.minVisits || 0;
  this.lateExactRemaining = o.lateExactRemaining || 0; // >0 时：叶子剩余 <=N 动作时用精确 minimax 值替代近似叶子
  this.lateExactLeafBudget = o.lateExactLeafBudget || 500000;
  this._exactLeafCache = new Map();
  this._priorCache = new Map();
  this._encBuf = new Float64Array(E.FEAT_DIM);
}
FastPuctSolver.prototype._prior = function (s) {
  if (!this.net) return null;
  const key = fullKey(s);
  let p = this._priorCache.get(key);
  if (p) return p;
  const pred = this.net.forward(fastEncode(s, this._encBuf));
  const legal = s.legalIdx();
  const probs = new Array(legal.length);
  let mx = -Infinity; const ls = [];
  for (let i = 0; i < legal.length; i++) { const l = pred.logits[legal[i]]; ls.push(l); if (l > mx) mx = l; }
  let sum = 0;
  for (let i = 0; i < legal.length; i++) { const v = Math.exp(ls[i] - mx); probs[i] = v; sum += v; }
  for (let i = 0; i < legal.length; i++) probs[i] /= (sum || 1);
  p = { legal: legal, probs: probs, valueA: pred.valueA };
  if (this._priorCache.size >= 100000) this._priorCache.clear();
  this._priorCache.set(key, p);
  return p;
};
FastPuctSolver.prototype._evaluateLeaf = function (node) {
  const st = node.getState();
  if (st.k >= 26) { node.terminal = true; node.vA = terminalVal(st); node.expanded = true; return node.vA; }
  if (this.lateExactRemaining > 0 && (26 - st.k) <= this.lateExactRemaining) {
    const key = canonicalKey(st);
    let v = this._exactLeafCache.get(key);
    if (v === undefined) {
      const rem = 26 - st.k;
      const ab = new AlphaBetaSolver({
        net: this.net, maxDepth: rem, leafBudget: this.lateExactLeafBudget, maxNodes: 2000000,
        leafMode: 'nn', rootOrder: 'exact1ply'
      });
      const r = ab.search(st, ACTIONS[st.k].side);
      v = r.valueA;
      if (this._exactLeafCache.size >= 50000) this._exactLeafCache.clear();
      this._exactLeafCache.set(key, v);
    }
    node.vA = v;
    return v;
  }
  if (!this.net) { node.vA = leafRolloutVal(st); return node.vA; }
  const pr = this._prior(st);
  const exact = leafRolloutVal(st);
  let val;
  if (this.leafMode === 'nn') val = pr.valueA;
  else if (this.leafMode === 'exact') val = exact;
  else val = this.nnBlend * pr.valueA + (1 - this.nnBlend) * exact;
  val = Math.max(0, Math.min(1, val));
  node.vA = val; node._nnValue = pr.valueA; node._exactValue = exact;
  return val;
};
FastPuctSolver.prototype._expandNode = function (node, restrictList) {
  if (node.expanded) return;
  const st = node.getState();
  if (st.k >= 26) { node.terminal = true; node.vA = terminalVal(st); node.expanded = true; node.children = []; return; }
  let legal = st.legalIdx();
  if (restrictList) legal = restrictList;
  let probs;
  if (this.net) {
    const pr = this._prior(st);
    probs = new Array(legal.length);
    // prior 对齐到 legal 子集
    const m = new Map();
    for (let i = 0; i < pr.legal.length; i++) m.set(pr.legal[i], pr.probs[i]);
    for (let i = 0; i < legal.length; i++) probs[i] = m.get(legal[i]) || 0;
  } else probs = new Array(legal.length).fill(1 / legal.length);
  const sum = probs.reduce(function (a, b) { return a + b; }, 0) || 1;
  node.children = legal.map(function (idx, i) { return new PuctNode(node, idx, probs[i] / sum, node.actionIndex + 1, null); });
  node.expanded = true;
};
FastPuctSolver.prototype._selectChild = function (node) {
  const maximize = node.actSide === 'A';
  const sqrtN = Math.sqrt(node.N + 1);
  let best = null, bestScore = -Infinity;
  for (let i = 0; i < node.children.length; i++) {
    const ch = node.children[i];
    const q = maximize ? ch.Q : (1 - ch.Q);
    const u = this.puctC * ch.prior * sqrtN / (1 + ch.N);
    const score = q + u;
    if (score > bestScore) { bestScore = score; best = ch; }
  }
  return best;
};
FastPuctSolver.prototype.search = function (state, side, opts) {
  const o = opts || {};
  const iters = o.iterations != null ? o.iterations : this.iterations;
  const t0 = Date.now();
  const rootState = (state instanceof FastState) ? state.clone() : fromDraft(state);
  const root = new PuctNode(null, -1, 1, rootState.k, rootState.clone());
  // 根节点 exact 1-ply / NN 先验
  const needExact = this.rootExactSeed > 0 || this.chooseBy === 'exact_rerank' ||
    (this.rootTopK > 0 && (this.rootTopKBy === 'exact' || this.rootTopKBy === 'union'));
  let exact = null;
  if (needExact) exact = rootExact1Ply(rootState);
  let restrict = null;
  if (this.rootTopK > 0) {
    const K = this.rootTopK;
    if (this.rootTopKBy === 'nn') {
      const pr = this.net ? this._prior(rootState) : null;
      if (pr) {
        const inorder = pr.legal.map(function (c, i) { return { c: c, p: pr.probs[i] }; })
          .sort(function (a, b) { return (b.p - a.p) || (a.c - b.c); })
          .map(function (x) { return x.c; });
        restrict = inorder.slice(0, Math.min(K, inorder.length));
      }
    } else if (this.rootTopKBy === 'union' && exact) {
      const pr = this.net ? this._prior(rootState) : null;
      const half = Math.ceil(K / 2);
      const picked = [];
      const seen = new Set();
      for (let i = 0; i < exact.ranked.length && picked.length < half; i++) { const idx = exact.ranked[i].idx; if (!seen.has(idx)) { seen.add(idx); picked.push(idx); } }
      if (pr) {
        const inorder = pr.legal.map(function (c, i) { return { c: c, p: pr.probs[i] }; })
          .sort(function (a, b) { return (b.p - a.p) || (a.c - b.c); })
          .map(function (x) { return x.c; });
        for (let i = 0; i < inorder.length && picked.length < K; i++) { const idx = inorder[i]; if (!seen.has(idx)) { seen.add(idx); picked.push(idx); } }
      }
      for (let i = 0; i < exact.ranked.length && picked.length < K; i++) { const idx = exact.ranked[i].idx; if (!seen.has(idx)) { seen.add(idx); picked.push(idx); } }
      restrict = picked;
    } else if (exact) {
      restrict = exact.ranked.slice(0, Math.min(K, exact.ranked.length)).map(function (r) { return r.idx; });
    }
  }
  this._expandNode(root, restrict);
  root.vA = this._evaluateLeaf(root);
  // seed
  let seedCopies = 0;
  if (this.rootExactSeed > 0 && exact) {
    const exMap = new Map(); exact.ranked.forEach(function (r) { exMap.set(r.idx, r); });
    for (let i = 0; i < root.children.length; i++) {
      const ch = root.children[i];
      const r = exMap.get(ch.actionIdx);
      if (r) {
        ch.N += this.rootExactSeed;
        ch.W += r.valueA * this.rootExactSeed;
        ch.Q = ch.W / ch.N;
        ch.exactA = r.valueA;
        seedCopies += this.rootExactSeed;
        // 备份到根（根 N/W 也增加）
      }
    }
    // 根 N 与子节点 N 保持加和一致（sqrt(N+1) 探索尺度）；根 Q 不用于选择
    root.N += seedCopies; root.W += seedCopies * root.vA;
  }
  const maxTimeMs = o.maxTimeMs != null ? o.maxTimeMs : this.maxTimeMs;
  let done = 0;
  for (let k = 0; k < iters; k++) {
    if (maxTimeMs && Date.now() - t0 >= maxTimeMs) break;
    let node = root;
    while (!node.terminal && node.expanded) {
      const ch = this._selectChild(node);
      if (!ch) break;
      node = ch;
    }
    let vA;
    if (node.terminal) {
      const st = node.getState();
      vA = terminalVal(st); node.vA = vA; node.expanded = true;
    } else if (!node.expanded) {
      vA = this._evaluateLeaf(node);
      this._expandNode(node);
    } else {
      vA = node.vA != null ? node.vA : this._evaluateLeaf(node);
    }
    if (!isFinite(vA)) vA = 0.5;
    let cur = node;
    while (cur) {
      cur.N++; cur.W += vA; cur.Q = cur.N ? cur.W / cur.N : 0.5;
      cur = cur.parent;
    }
    done++;
  }
  const children = root.children || [];
  // 输出排序：访问次数，或 Q，或 exact rerank
  const rootMax = side === 'A';
  const exMap = new Map();
  if (exact) exact.ranked.forEach(function (r) { exMap.set(r.idx, r); });
  const ranked = children.map(function (ch) {
    const qCur = rootMax ? ch.Q : (1 - ch.Q);
    const ex = exMap.get(ch.actionIdx);
    return {
      name: ch.actionName, idx: ch.actionIdx, prior: ch.prior, N: ch.N, Q_A: ch.Q,
      winProb: qCur, exactWinProb: ex ? ex.winProb : null, exactA: ex ? ex.valueA : null
    };
  });
  if (this.chooseBy === 'q') {
    ranked.sort(function (a, b) { if (b.N > 0 !== a.N > 0) return (b.N > 0 ? 1 : 0) - (a.N > 0 ? 1 : 0); if (Math.abs(b.winProb - a.winProb) > 1e-12) return b.winProb - a.winProb; return b.N - a.N; });
  } else if (this.chooseBy === 'qmin') {
    const mv = this.minVisits || 1;
    const qualified = ranked.filter(function (x) { return x.N >= mv; });
    const pool = qualified.length ? qualified : ranked;
    pool.sort(function (a, b) { if (Math.abs(b.winProb - a.winProb) > 1e-12) return b.winProb - a.winProb; return (b.N - a.N) || (a.idx - b.idx); });
    ranked.length = 0;
    for (let qi = 0; qi < pool.length; qi++) ranked.push(pool[qi]);
  } else if (this.chooseBy === 'exact_rerank') {
    ranked.sort(function (a, b) { return (b.exactWinProb - a.exactWinProb) || (b.N - a.N); });
  } else {
    ranked.sort(function (a, b) { if (b.N !== a.N) return b.N - a.N; if (Math.abs(b.winProb - a.winProb) > 1e-12) return b.winProb - a.winProb; return 0; });
  }
  const best = ranked[0];
  const rootQA = root.N ? root.W / root.N : (root.vA != null ? root.vA : 0.5);
  return {
    name: best.name, winProb: best.winProb, aiSide: side, action: ACTIONS[rootState.k] ? ACTIONS[rootState.k].action : null,
    iterations: done, ms: Date.now() - t0, rootVisits: root.N, rootValueA: rootQA, rootWinProb: side === 'A' ? rootQA : 1 - rootQA,
    visited: ranked.slice(0, 8), allRanked: ranked, exact: exact
  };
};
FastPuctSolver.prototype.chooseMove = FastPuctSolver.prototype.search;

/* ---------------- 工具：从 env 状态/随机前缀 ---------------- */
function randomPrefix(rng, maxLen) {
  const state = E.newDraft();
  const len = Math.floor(rng() * (maxLen + 1));
  for (let i = 0; i < len && !state.finished; i++) {
    const legal = state.legalMoves();
    state.apply(legal[Math.floor(rng() * legal.length)]);
  }
  return state;
}
      return {
        setTerminalModel: setTerminalModel, terminalVal: terminalVal, terminalValUI: terminalValUI,
        fromDraft: fromDraft, FastState: FastState, canonicalKey: canonicalKey, fullKey: fullKey,
        AlphaBetaSolver: AlphaBetaSolver, fastEncode: fastEncode, greedyCompleteFast: greedyCompleteFast,
        rootExact1Ply: rootExact1Ply
      };
    }
  };
})(window);
