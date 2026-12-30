/* 本地存储：BP 记录 + 权重覆盖（支持 localStorage 或内存后端，便于 Node 测试） */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.WuwaBP = root.WuwaBP || {};
    root.WuwaBP.Storage = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const KEY_RECORDS = 'wuwa_bp_records_v1';
  const KEY_OVERRIDES = 'wuwa_bp_weight_overrides_v1';
  const KEY_TEAM_SCORES = 'wuwa_bp_team_score_overrides_v1';
  const KEY_DELETED_TEAM_SCORES = 'wuwa_bp_deleted_team_scores_v1';
  const KEY_BLACKLIST = 'wuwa_bp_team_blacklist_v1';
  const KEY_DELETED_BLACKLIST = 'wuwa_bp_deleted_team_blacklist_v1';
  const KEY_REPORTS = 'wuwa_bp_team_reports_v1';
  const KEY_DELETED_RECORDS = 'wuwa_bp_deleted_records_v1';

  function MemoryBackend() {
    this.data = {};
  }
  MemoryBackend.prototype.getItem = function (k) {
    return Object.prototype.hasOwnProperty.call(this.data, k) ? this.data[k] : null;
  };
  MemoryBackend.prototype.setItem = function (k, v) { this.data[k] = String(v); };
  MemoryBackend.prototype.removeItem = function (k) { delete this.data[k]; };

  function isPlainObject(o) {
    return !!o && typeof o === 'object' && !Array.isArray(o);
  }
  function stringArray(v) {
    if (!Array.isArray(v)) return null;
    for (let i = 0; i < v.length; i++) if (typeof v[i] !== 'string') return null;
    return v.slice();
  }
  function numArr3(v) {
    if (!Array.isArray(v)) return null;
    const out = [];
    for (let i = 0; i < 3; i++) {
      const x = v[i];
      out.push((typeof x === 'number' && isFinite(x)) ? x : null);
    }
    return out;
  }
  function sanitizeRecord(r) {
    if (!isPlainObject(r)) return null;
    if (typeof r.id !== 'string' || !r.id.trim()) return null;
    if (!isPlainObject(r.picks)) return null;
    const picksA = stringArray(r.picks.A);
    const picksB = stringArray(r.picks.B);
    // 当前规则各选 9 名（旧版 10 选记录也允许导入兼容）
    if (!picksA || !picksB || (picksA.length !== 9 && picksA.length !== 10) || (picksB.length !== 9 && picksB.length !== 10)) return null;
    const bansA = (isPlainObject(r.bans) && stringArray(r.bans.A)) || [];
    const bansB = (isPlainObject(r.bans) && stringArray(r.bans.B)) || [];
    const scores = (isPlainObject(r.scores) && typeof r.scores.A === 'number' && isFinite(r.scores.A) &&
      typeof r.scores.B === 'number' && isFinite(r.scores.B)) ? { A: r.scores.A, B: r.scores.B } : { A: 0, B: 0 };
    const winnerSide = (r.winnerSide === 'A' || r.winnerSide === 'B') ? r.winnerSide : (scores.A >= scores.B ? 'A' : 'B');
    const createdAt = typeof r.createdAt === 'string' && r.createdAt ? r.createdAt : new Date().toISOString();
    return {
      id: r.id,
      createdAt: createdAt,
      updatedAt: (typeof r.updatedAt === 'string' && r.updatedAt) ? r.updatedAt : createdAt,
      mode: (r.mode === 'pvp' || r.mode === 'online' || r.mode === 'timedpvp') ? r.mode : 'human',
      playerA: typeof r.playerA === 'string' ? r.playerA : undefined,
      playerB: typeof r.playerB === 'string' ? r.playerB : undefined,
      humanSide: (r.humanSide === 'A' || r.humanSide === 'B') ? r.humanSide : null,
      aiSide: (r.aiSide === 'A' || r.aiSide === 'B') ? r.aiSide : null,
      bans: { A: bansA, B: bansB },
      picks: { A: picksA, B: picksB },
      history: Array.isArray(r.history) ? r.history.filter(isPlainObject) : [],
      scores: scores,
      winProbA: (typeof r.winProbA === 'number' && isFinite(r.winProbA)) ? r.winProbA : 0.5,
      winnerSide: winnerSide,
      assignmentA: isPlainObject(r.assignmentA) ? r.assignmentA : null,
      assignmentB: isPlainObject(r.assignmentB) ? r.assignmentB : null,
      trusted: !!r.trusted,
      name: typeof r.name === 'string' ? r.name.trim() : '',
      note: typeof r.note === 'string' ? r.note : '',
      manualScores: (isPlainObject(r.manualScores) && (typeof r.manualScores.A === 'number' || typeof r.manualScores.B === 'number'))
        ? { A: (typeof r.manualScores.A === 'number' && isFinite(r.manualScores.A)) ? r.manualScores.A : null,
            B: (typeof r.manualScores.B === 'number' && isFinite(r.manualScores.B)) ? r.manualScores.B : null }
        : null,
      teamManualScores: (isPlainObject(r.teamManualScores) && (numArr3(r.teamManualScores.A) || numArr3(r.teamManualScores.B)))
        ? { A: numArr3(r.teamManualScores.A) || [null, null, null], B: numArr3(r.teamManualScores.B) || [null, null, null] }
        : null,
      scoreUploadedAt: (typeof r.scoreUploadedAt === 'string' && r.scoreUploadedAt) ? r.scoreUploadedAt : null,
      uploadedTeamCount: (typeof r.uploadedTeamCount === 'number' && isFinite(r.uploadedTeamCount)) ? r.uploadedTeamCount : null
    };
  }

  function createStorage(backend) {
    if (!backend) {
      if (typeof localStorage !== 'undefined' && localStorage) backend = localStorage;
      else backend = new MemoryBackend();
    }

    function readJson(key, fallback) {
      try {
        const raw = backend.getItem(key);
        if (!raw) return fallback;
        return JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    }
    function writeJson(key, val) {
      backend.setItem(key, JSON.stringify(val));
    }

    return {
      _backend: backend,
      loadRecords: function () {
        const arr = readJson(KEY_RECORDS, []);
        return Array.isArray(arr) ? arr : [];
      },
      saveRecords: function (records) {
        writeJson(KEY_RECORDS, records);
      },
      addRecord: function (record) {
        const records = this.loadRecords();
        const rec = Object.assign({}, record);
        if (!rec.id) rec.id = 'rec_' + Date.now() + '_' + Math.floor(Math.random() * 1e6);
        if (!rec.createdAt) rec.createdAt = new Date().toISOString();
        if (!rec.updatedAt) rec.updatedAt = rec.createdAt;
        if (typeof rec.trusted !== 'boolean') rec.trusted = false;
        records.unshift(rec);
        this.saveRecords(records);
        const del = this.loadDeletedRecords();
        if (del[rec.id]) { delete del[rec.id]; this.saveDeletedRecords(del); }
        return rec;
      },
      updateRecord: function (id, patch) {
        const records = this.loadRecords();
        let updated = null;
        for (let i = 0; i < records.length; i++) {
          if (records[i].id === id) {
            records[i] = Object.assign({}, records[i], patch, { updatedAt: new Date().toISOString() });
            updated = records[i];
            break;
          }
        }
        this.saveRecords(records);
        return updated;
      },
      loadDeletedRecords: function () {
        const o = readJson(KEY_DELETED_RECORDS, {});
        return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
      },
      saveDeletedRecords: function (obj) {
        writeJson(KEY_DELETED_RECORDS, obj || {});
      },
      mergeRecords: function (remoteRecords, remoteDeleted) {
        const ts = function (r) {
          const t = Date.parse((r && (r.updatedAt || r.createdAt)) || '');
          return isFinite(t) ? t : 0;
        };
        const deleted = this.loadDeletedRecords();
        if (remoteDeleted && typeof remoteDeleted === 'object') {
          Object.keys(remoteDeleted).forEach(function (id) {
            const d = String(remoteDeleted[id] || '');
            if (d && (!deleted[id] || deleted[id] < d)) deleted[id] = d;
          });
        }
        let recs = this.loadRecords().filter(function (r) {
          const d = deleted[r.id];
          return !(d && (ts(r) <= Date.parse(d) || Date.parse(d) >= ts(r)));
        });
        // 更严格：tombstone 时间晚于记录更新时间则删除
        recs = recs.filter(function (r) {
          const d = deleted[r.id];
          if (!d) return true;
          const dt = Date.parse(d) || 0;
          return ts(r) > dt;
        });
        const byId = {};
        recs.forEach(function (r) { byId[r.id] = r; });
        let added = 0, updated = 0;
        const list = Array.isArray(remoteRecords) ? remoteRecords : [];
        for (let i = 0; i < list.length; i++) {
          const rec = sanitizeRecord(list[i]);
          if (!rec) continue;
          const d = deleted[rec.id];
          if (d && ts(rec) <= (Date.parse(d) || 0)) continue;
          const old = byId[rec.id];
          if (!old) { recs.push(rec); byId[rec.id] = rec; added++; }
          else if (ts(rec) > ts(old)) {
            const idx = recs.indexOf(old);
            if (idx !== -1) recs[idx] = rec;
            byId[rec.id] = rec;
            updated++;
          }
        }
        this.saveRecords(recs);
        this.saveDeletedRecords(deleted);
        return { added: added, updated: updated, deleted: 0, records: recs.length };
      },
      deleteRecord: function (id) {
        const records = this.loadRecords().filter(function (r) { return r.id !== id; });
        this.saveRecords(records);
        const del = this.loadDeletedRecords();
        del[id] = new Date().toISOString();
        this.saveDeletedRecords(del);
        return records.length;
      },
      loadOverrides: function () {
        const o = readJson(KEY_OVERRIDES, {});
        return (o && typeof o === 'object') ? o : {};
      },
      saveOverrides: function (overrides) {
        writeJson(KEY_OVERRIDES, overrides || {});
      },
      clearOverrides: function () {
        backend.removeItem(KEY_OVERRIDES);
      },
      loadTeamScoreOverrides: function () {
        const o = readJson(KEY_TEAM_SCORES, {});
        return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
      },
      saveTeamScoreOverrides: function (overrides) {
        writeJson(KEY_TEAM_SCORES, overrides || {});
      },
      clearTeamScoreOverrides: function () {
        backend.removeItem(KEY_TEAM_SCORES);
      },
      loadDeletedTeamScores: function () {
        const o = readJson(KEY_DELETED_TEAM_SCORES, {});
        return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
      },
      saveDeletedTeamScores: function (obj) {
        writeJson(KEY_DELETED_TEAM_SCORES, obj || {});
      },
      loadTeamBlacklist: function () {
        const o = readJson(KEY_BLACKLIST, {});
        return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
      },
      saveTeamBlacklist: function (obj) {
        writeJson(KEY_BLACKLIST, obj || {});
      },
      loadDeletedBlacklist: function () {
        const o = readJson(KEY_DELETED_BLACKLIST, {});
        return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
      },
      saveDeletedBlacklist: function (obj) {
        writeJson(KEY_DELETED_BLACKLIST, obj || {});
      },
      loadReports: function () {
        const arr = readJson(KEY_REPORTS, []);
        return Array.isArray(arr) ? arr : [];
      },
      saveReports: function (arr) {
        writeJson(KEY_REPORTS, arr || []);
      },
      addReport: function (report) {
        const reports = this.loadReports();
        const r = Object.assign({}, report);
        if (!r.id) r.id = 'rep_' + Date.now() + '_' + Math.floor(Math.random() * 1e6);
        if (!r.createdAt) r.createdAt = new Date().toISOString();
        reports.unshift(r);
        this.saveReports(reports);
        return r;
      },
      deleteReport: function (id) {
        const arr = this.loadReports().filter(function (r) { return r.id !== id; });
        this.saveReports(arr);
        return arr.length;
      },
      exportAll: function () {
        return JSON.stringify({
          version: 1,
          exportedAt: new Date().toISOString(),
          records: this.loadRecords(),
          weightOverrides: this.loadOverrides(),
          teamScoreOverrides: this.loadTeamScoreOverrides(),
          teamBlacklist: this.loadTeamBlacklist(),
          teamReports: this.loadReports()
        }, null, 2);
      },
      importAll: function (jsonText) {
        let obj;
        try {
          obj = JSON.parse(String(jsonText == null ? '' : jsonText));
        } catch (e) {
          throw new Error('JSON 解析失败：' + e.message);
        }
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('导入内容格式不正确');
        if (obj.records !== undefined && !Array.isArray(obj.records)) throw new Error('records 字段必须是数组');
        if (obj.weightOverrides !== undefined && (!obj.weightOverrides || typeof obj.weightOverrides !== 'object' || Array.isArray(obj.weightOverrides))) {
          throw new Error('weightOverrides 字段格式不正确');
        }
        if (obj.teamScoreOverrides !== undefined && (!obj.teamScoreOverrides || typeof obj.teamScoreOverrides !== 'object' || Array.isArray(obj.teamScoreOverrides))) {
          throw new Error('teamScoreOverrides 字段格式不正确');
        }
        const hasRecords = Array.isArray(obj.records);
        const hasOv = obj.weightOverrides && typeof obj.weightOverrides === 'object' && !Array.isArray(obj.weightOverrides);
        const hasTeamOv = obj.teamScoreOverrides && typeof obj.teamScoreOverrides === 'object' && !Array.isArray(obj.teamScoreOverrides);
        if (!hasRecords && !hasOv && !hasTeamOv) throw new Error('导入内容缺少 records 或 weightOverrides');

        let imported = 0, skipped = 0, duplicates = 0;
        if (hasRecords) {
          const existing = this.loadRecords();
          const seen = {};
          existing.forEach(function (r) { if (r && r.id) seen[r.id] = true; });
          obj.records.forEach(function (raw) {
            const rec = sanitizeRecord(raw);
            if (!rec) { skipped++; return; }
            if (seen[rec.id]) { duplicates++; return; }
            seen[rec.id] = true;
            existing.push(rec);
            imported++;
          });
          if (imported > 0) {
            this.saveRecords(existing);
            const del = this.loadDeletedRecords();
            Object.keys(seen).forEach(function (id) { if (del[id]) delete del[id]; });
            this.saveDeletedRecords(del);
          }
        }

        let weightsImported = false;
        if (hasOv) {
          const clean = {};
          for (const name in obj.weightOverrides) {
            const o = obj.weightOverrides[name];
            if (!o || typeof o !== 'object' || Array.isArray(o)) continue;
            const entry = {};
            if (typeof o.base === 'number' && isFinite(o.base)) entry.base = o.base;
            if (typeof o.f2 === 'number' && isFinite(o.f2)) entry.f2 = o.f2;
            if (typeof o.f3 === 'number' && isFinite(o.f3)) entry.f3 = o.f3;
            if (Object.keys(entry).length > 0) clean[name] = entry;
          }
          if (Object.keys(clean).length > 0 || Object.keys(obj.weightOverrides).length === 0) {
            this.saveOverrides(clean);
            weightsImported = true;
          }
        }
        let teamBlacklistImported = false;
        if (obj.teamBlacklist !== undefined) {
          if (!isPlainObject(obj.teamBlacklist)) throw new Error('teamBlacklist 字段格式不正确');
          const cleanBl = {};
          for (const k in obj.teamBlacklist) {
            const v = obj.teamBlacklist[k];
            if (v == null || typeof v !== 'object' || Array.isArray(v)) continue;
            cleanBl[k] = { reason: typeof v.reason === 'string' ? v.reason : 'reported', note: typeof v.note === 'string' ? v.note : '', updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : '' };
          }
          this.saveTeamBlacklist(cleanBl);
          teamBlacklistImported = true;
        }
        if (Array.isArray(obj.teamReports)) {
          const existing = this.loadReports();
          const seen = {};
          existing.forEach(function (r) { if (r && r.id) seen[r.id] = true; });
          obj.teamReports.forEach(function (r) {
            if (r && typeof r === 'object' && r.id && !seen[r.id]) { existing.push(r); seen[r.id] = true; }
          });
          this.saveReports(existing);
        }
        let teamScoresImported = false;
        if (hasTeamOv) {
          const cleanTeams = {};
          for (const k in obj.teamScoreOverrides) {
            const o = obj.teamScoreOverrides[k];
            if (!o || typeof o !== 'object' || Array.isArray(o)) continue;
            if (typeof o.dps !== 'number' || !isFinite(o.dps)) continue;
            cleanTeams[k] = { dps: o.dps, score: (typeof o.score === 'number' && isFinite(o.score)) ? o.score : null, source: typeof o.source === 'string' ? o.source : '', updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : '' };
          }
          if (Object.keys(cleanTeams).length > 0 || Object.keys(obj.teamScoreOverrides).length === 0) {
            this.saveTeamScoreOverrides(cleanTeams);
            teamScoresImported = true;
          }
        }
        return { imported: imported, skipped: skipped, duplicates: duplicates, weightsImported: weightsImported, teamScoresImported: teamScoresImported, teamBlacklistImported: teamBlacklistImported };
      }
    };
  }

  return { create: createStorage, MemoryBackend: MemoryBackend, KEY_RECORDS: KEY_RECORDS, KEY_OVERRIDES: KEY_OVERRIDES };
});
