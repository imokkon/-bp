/* 云端队伍分数 CSV 同步：启动自动拉取 + 修改后自动上传 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else { root.WuwaBP = root.WuwaBP || {}; root.WuwaBP.Cloud = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const DEFAULT_BASE = 'http://your.server.example:18080';
  function csvEscape(v) {
    var s = String(v == null ? '' : v);
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function parseCsvLine(line) {
    var out = [], cur = '', inQ = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (inQ) {
        if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else inQ = false; }
        else cur += ch;
      } else if (ch === '"') inQ = true;
      else if (ch === ',') { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  }
  function overridesToCsv(overrides, deleted) {
    const lines = ['key,members,dps,score,source,updatedAt'];
    Object.keys(overrides || {}).forEach(function (k) {
      const o = overrides[k] || {};
      lines.push([csvEscape(k), csvEscape(k.split('|').join('/')), o.dps, o.score == null ? '' : o.score, csvEscape(o.source || ''), csvEscape(o.updatedAt || '')].join(','));
    });
    // 墓碑：已删除的队伍用 dps = -1 标记
    Object.keys(deleted || {}).forEach(function (k) {
      lines.push([csvEscape(k), csvEscape(k.split('|').join('/')), -1, '', csvEscape('删除'), csvEscape(deleted[k] || '')].join(','));
    });
    return lines.join('\n') + '\n';
  }
  function parseCloudCsv(text) {
    const out = {};
    const lines = String(text || '').split(/\r?\n/).filter(function (l) { return l.trim(); });
    if (!lines.length) return out;
    const header = parseCsvLine(lines[0]).map(function (x) { return x.trim().toLowerCase(); });
    const iKey = header.indexOf('key'), iMem = header.indexOf('members'), iDps = header.indexOf('dps'), iScore = header.indexOf('score'), iSrc = header.indexOf('source'), iUpd = header.indexOf('updatedat');
    if (iKey === -1 || iDps === -1) return out;
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      let key = (cols[iKey] || '').trim();
      // 统一按成员名排序生成 key（与本地覆盖表一致，避免顺序不同导致匹配失败）
      const memRaw = iMem !== -1 ? (cols[iMem] || '') : '';
      if (memRaw) {
        const parts = memRaw.split('/').map(function (x) { return x.trim(); }).filter(Boolean);
        if (parts.length === 3) key = parts.sort().join('|');
      } else if (key.indexOf('|') !== -1) {
        key = key.split('|').map(function (x) { return x.trim(); }).sort().join('|');
      }
      const dps = parseFloat(cols[iDps]);
      if (!key || !isFinite(dps) || dps <= 0) continue;
      out[key] = {
        dps: Math.round(dps * 1000) / 1000,
        score: (iScore !== -1 && cols[iScore] !== '' && isFinite(parseFloat(cols[iScore]))) ? Math.round(parseFloat(cols[iScore])) : null,
        source: iSrc !== -1 ? (cols[iSrc] || '') : '',
        updatedAt: iUpd !== -1 ? (cols[iUpd] || '') : ''
      };
    }
    return out;
  }
  function create(options) {
    options = options || {};
    const base = (options.baseUrl || DEFAULT_BASE).replace(/\/+$/, '');
    function fetchWithTimeout(url, opts, ms) {
      const fetchFn = (options.fetchFn || (typeof fetch !== 'undefined' ? fetch : null));
      if (!fetchFn) return Promise.reject(new Error('fetch unavailable'));
      const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 5000) : null;
      const o = Object.assign({}, opts || {});
      if (ctrl) o.signal = ctrl.signal;
      return fetchFn(url, o).finally(function () { if (timer) clearTimeout(timer); });
    }
    return {
      baseUrl: base,
      csvUrl: base + '/team_scores.csv',
      apiUrl: base + '/api/team_scores',
      overridesToCsv: overridesToCsv,
      parseCloudCsv: parseCloudCsv,
      pull: function () {
        return fetchWithTimeout(this.csvUrl + '?t=' + Date.now(), { method: 'GET', cache: 'no-store' }, 5000)
          .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
          .then(function (text) { return parseCloudCsv(text); });
      },
      fetchTeamCsv: function () {
        const url = base + '/team_scores.csv?t=' + Date.now();
        return fetchWithTimeout(url, { method: 'GET', cache: 'no-store' }).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.text();
        });
      },
      pullRecords: function () {
        const url = base + '/bp_records.json?t=' + Date.now();
        return fetchWithTimeout(url, { method: 'GET', cache: 'no-store' }).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.text();
        }).then(function (txt) {
          let o = null;
          try { o = JSON.parse(txt || '{}'); } catch (e) { throw new Error('云端 BP 记录不是合法 JSON'); }
          return {
            records: Array.isArray(o && o.records) ? o.records : [],
            deleted: (o && o.deleted && typeof o.deleted === 'object' && !Array.isArray(o.deleted)) ? o.deleted : {}
          };
        });
      },
      pushRecords: function (records, deleted) {
        const url = base + '/api/bp_records';
        const body = JSON.stringify({ records: Array.isArray(records) ? records : [], deleted: (deleted && typeof deleted === 'object') ? deleted : {} });
        return fetchWithTimeout(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body }).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.text();
        }).then(function (txt) {
          let o = null;
          try { o = JSON.parse(txt || '{}'); } catch (e) { throw new Error('云端 BP 记录返回不是合法 JSON'); }
          return {
            records: Array.isArray(o && o.records) ? o.records : [],
            deleted: (o && o.deleted && typeof o.deleted === 'object' && !Array.isArray(o.deleted)) ? o.deleted : {}
          };
        });
      },
      pullBlacklist: function () {
        const url = base + '/team_blacklist.json?t=' + Date.now();
        return fetchWithTimeout(url, { method: 'GET', cache: 'no-store' }).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.text();
        }).then(function (txt) {
          let o = null;
          try { o = JSON.parse(txt || '{}'); } catch (e) { throw new Error('云端黑名单不是合法 JSON'); }
          return {
            blacklist: (o && o.blacklist && typeof o.blacklist === 'object' && !Array.isArray(o.blacklist)) ? o.blacklist : {},
            deleted: (o && o.deleted && typeof o.deleted === 'object' && !Array.isArray(o.deleted)) ? o.deleted : {}
          };
        });
      },
      pushBlacklist: function (blacklist, deleted) {
        const url = base + '/api/team_blacklist';
        const body = JSON.stringify({
          blacklist: (blacklist && typeof blacklist === 'object') ? blacklist : {},
          deleted: (deleted && typeof deleted === 'object') ? deleted : {}
        });
        return fetchWithTimeout(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body }).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.text();
        }).then(function (txt) {
          let o = null;
          try { o = JSON.parse(txt || '{}'); } catch (e) { throw new Error('云端黑名单返回不是合法 JSON'); }
          return {
            blacklist: (o && o.blacklist && typeof o.blacklist === 'object' && !Array.isArray(o.blacklist)) ? o.blacklist : {},
            deleted: (o && o.deleted && typeof o.deleted === 'object' && !Array.isArray(o.deleted)) ? o.deleted : {}
          };
        });
      },
      push: function (overrides, deleted) {
        const csv = overridesToCsv(overrides, deleted);
        return fetchWithTimeout(this.apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/csv; charset=utf-8' },
          body: csv
        }, 6000).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.text();
        }).then(function (text) { return parseCloudCsv(text); });
      }
    };
  }
  return { create: create, overridesToCsv: overridesToCsv, parseCloudCsv: parseCloudCsv, DEFAULT_BASE: DEFAULT_BASE };
});
