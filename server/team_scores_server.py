#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""猫娘杯 BP 模拟器 — 云端队伍分数 CSV 同步服务（仅标准库）
GET  /health            -> ok
GET  /team_scores.csv   -> 当前 CSV（CORS: *）
POST /api/team_scores   -> 请求体为 CSV（key,members,dps,score,source,updatedAt）；与现有数据按 key 合并（新 updatedAt 优先），返回合并后 CSV
"""
import os, csv, io, time, json, uuid, threading, secrets, zipfile, hashlib
from urllib.parse import unquote, parse_qs
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DATA_DIR = os.environ.get('BP_DATA_DIR', '/opt/your_app/data')  # 生产部署请通过环境变量指定
CSV_PATH = os.path.join(DATA_DIR, 'team_scores.csv')
# 人工队分数滚动备份目录：每次内容变化留一份时间戳快照，保留最近 N 份（默认 200，可用环境变量调整）
TEAM_SCORES_BACKUP_DIR = os.path.join(DATA_DIR, 'backups', 'team_scores')
try:
    TEAM_SCORES_BACKUP_KEEP = max(1, int(os.environ.get('BP_TEAM_SCORES_BACKUP_KEEP', '200') or '200'))
except Exception:
    TEAM_SCORES_BACKUP_KEEP = 200
RECORDS_PATH = os.path.join(DATA_DIR, 'bp_records.json')
BLACKLIST_PATH = os.path.join(DATA_DIR, 'team_blacklist.json')
ZIP_PATH = os.path.join(os.path.dirname(DATA_DIR), 'bp.zip')
VERSION_PATH = os.path.join(os.path.dirname(DATA_DIR), 'version.json')

# 更新包文件缓存：读取 bp.zip 内所有文件，供逐个文件下载（避免大文件跨域 fetch 被浏览器拦截）
# 缓存按 bp.zip 的 (mtime_ns, size, ino) 失效：上传新 zip 后无需重启服务即可生效
_zip_entries = None
_zip_cache_meta = None
_zip_manifest = None
_zip_lock = threading.Lock()


def _zip_stat_key():
    try:
        st = os.stat(ZIP_PATH)
        return (st.st_mtime_ns, st.st_size, st.st_ino)
    except OSError:
        return None


def get_zip_entries():
    global _zip_entries, _zip_cache_meta, _zip_manifest
    key = _zip_stat_key()
    with _zip_lock:
        if _zip_entries is not None and key == _zip_cache_meta:
            return _zip_entries
        entries = {}
        if key is not None:
            try:
                with zipfile.ZipFile(ZIP_PATH) as z:
                    for n in z.namelist():
                        norm = n.replace('\\', '/')
                        if norm.endswith('/'):
                            continue  # 跳过目录条目，否则客户端会把它当文件覆盖目录
                        entries[norm] = z.read(n)
            except Exception:
                # 上传中途的半个 zip：保留旧缓存并下次重试，不要缓存坏数据
                return _zip_entries if _zip_entries is not None else {}
        _zip_entries = entries
        _zip_cache_meta = key
        _zip_manifest = {
            'files': list(entries.keys()),
            'sizes': {n: len(b) for n, b in entries.items()},
            'sha256': {n: hashlib.sha256(b).hexdigest() for n, b in entries.items()},
        }
        return _zip_entries


def get_update_manifest():
    get_zip_entries()  # bp.zip 变化时自动刷新缓存
    with _zip_lock:
        man = _zip_manifest or {'files': [], 'sizes': {}, 'sha256': {}}
        out = {  # 拷贝一份，避免序列化时与刷缓存竞争
            'files': list(man.get('files') or []),
            'sizes': dict(man.get('sizes') or {}),
            'sha256': dict(man.get('sha256') or {}),
        }
    try:
        with open(VERSION_PATH, encoding='utf-8') as f:
            v = json.load(f)
        if isinstance(v, dict) and isinstance(v.get('version'), str):
            out['version'] = v['version']
    except Exception:
        pass
    return out

# ---------- 线上双人 BP 对战（自动匹配 + 轮询） ----------
MATCHES = {}
MATCH_LOCK = threading.Lock()
# 数据文件（users / records / blacklist / team_scores）读-改-写互斥锁（ThreadingHTTPServer 多线程并发）
DATA_LOCK = threading.RLock()
# 与 js/data.js 的 DRAFT_STEPS 保持一致（新版 26 步蛇形：A禁/B禁/A禁/B禁 → A选/B选/B选/A选/A选/B选/B选/A选/A选/B选 → B禁/A禁/A禁/B禁 → B选/A选/A选/B选/B选/A选/A选/B选）
DRAFT_STEPS = [
    ('A', 'ban'), ('B', 'ban'), ('A', 'ban'), ('B', 'ban'),
    ('A', 'pick'), ('B', 'pick'), ('B', 'pick'), ('A', 'pick'), ('A', 'pick'), ('B', 'pick'), ('B', 'pick'), ('A', 'pick'), ('A', 'pick'), ('B', 'pick'),
    ('B', 'ban'), ('A', 'ban'), ('A', 'ban'), ('B', 'ban'),
    ('B', 'pick'), ('A', 'pick'), ('A', 'pick'), ('B', 'pick'), ('B', 'pick'), ('A', 'pick'), ('A', 'pick'), ('B', 'pick'),
]
MATCH_TTL_SEC = 60  # 60 秒没心跳才判定掉线（给刷新/断线重连留时间）
USERS_PATH = os.path.join(DATA_DIR, 'users.json')
# 角色名白名单（与 js/data.js 的 RAW.roster 保持一致；防止非法角色名写入对局导致双方重建 draft 时抛错卡死）
ROSTER_NAMES = {
    '散华', '白芷', '凌阳', '折枝', '釉瑚', '珂莱塔', '绯雪', '洛瑟菈', '穗穗', '炽霞',
    '安可', '莫特斐', '长离', '布兰特', '露帕', '嘉贝莉娜', '莫宁', '爱弥斯', '达妮娅', '景燃',
    '卡卡罗', '吟霖', '渊武', '今汐', '相里要', '奥古斯塔', '卜灵', '丽贝卡', '漂泊者·导电', '漂泊者·气动', '漂泊者·衍射', '漂泊者·湮灭', '心',
    '锁暝', '秧秧', '秋水', '忌炎', '鉴心', '夏空', '卡提希娅', '尤诺', '仇远', '西格莉卡',
    '清宵', '维里奈', '灯灯', '守岸人', '菲比', '赞妮', '千咲', '琳奈', '陆·赫斯', '露西',
    '莉莉', '桃祈', '丹瑾', '椿', '洛可可', '坎特蕾拉', '弗洛洛', '秧秧·玄翎', '安娜',
}


def _now_ms():
    return int(time.time() * 1000)


def load_users():
    with DATA_LOCK:
        if os.path.exists(USERS_PATH):
            try:
                with open(USERS_PATH, encoding='utf-8') as f:
                    return json.load(f)
            except Exception:
                pass
        return {}


def save_users(users):
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp = USERS_PATH + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(users, f, ensure_ascii=False)
    os.replace(tmp, USERS_PATH)


def get_user(cid):
    if not cid:
        return {'name': '玩家', 'avatar': '', 'wins': 0, 'losses': 0}
    users = load_users()
    u = users.get(cid)
    if not u:
        return {'name': '玩家', 'avatar': '', 'wins': 0, 'losses': 0}
    u.setdefault('wins', 0)
    u.setdefault('losses', 0)
    u.setdefault('name', '玩家')
    u.setdefault('avatar', '')
    return u


def update_user(cid, name, avatar):
    if not cid:
        return get_user(cid)
    with DATA_LOCK:
        users = load_users()
        u = users.get(cid) or {'name': '玩家', 'avatar': '', 'wins': 0, 'losses': 0}
        u.setdefault('wins', 0)
        u.setdefault('losses', 0)
        if name:
            u['name'] = name[:20]
        if avatar:
            u['avatar'] = avatar
        users[cid] = u
        save_users(users)
        return u


def record_result(winner_cid, loser_cid):
    with DATA_LOCK:
        users = load_users()
        def inc(cid, field):
            if not cid:
                return
            u = users.get(cid) or {'name': '玩家', 'avatar': '', 'wins': 0, 'losses': 0}
            u.setdefault('wins', 0)
            u.setdefault('losses', 0)
            u[field] = u[field] + 1
            users[cid] = u
        inc(winner_cid, 'wins')
        inc(loser_cid, 'losses')
        save_users(users)


def _match_phase(m):
    ph = m.get('phase')
    if ph in ('waiting', 'picking', 'playing', 'finished'):
        return ph
    if not m.get('players', {}).get('B'):
        return 'waiting'
    if m.get('finished'):
        return 'finished'
    if m.get('sideOfA'):
        return 'playing'
    return 'picking'


def _seat_for_side(m, side):
    if m.get('sideOfA') == side:
        return 'A'
    if m.get('sideOfB') == side:
        return 'B'
    return None


def match_public(m, viewer_client_id=None):
    phase = _match_phase(m)
    out = {
        'id': m['id'],
        'phase': phase,
        'players': m['players'], 'moves': m['moves'], 'used': m['used'],
        'finished': m['finished'], 'winner': m['winner'],
        'createdAt': m['createdAt'], 'updatedAt': m['updatedAt'],
        'stepIndex': len(m['moves']),
        'profileA': get_user(m.get('clientA')),
        'profileB': get_user(m.get('clientB')),
        'prefA': m.get('prefA'), 'prefB': m.get('prefB'),
        'diceA': m.get('diceA'), 'diceB': m.get('diceB'),
        'sideOfA': m.get('sideOfA'), 'sideOfB': m.get('sideOfB'),
    }
    # 查看者的座位与最终游戏 side（选边结束后 side 才确定）
    if viewer_client_id:
        if m.get('clientA') == viewer_client_id:
            out['seat'] = 'A'
            out['side'] = m.get('sideOfA') or 'A'
        elif m.get('clientB') == viewer_client_id:
            out['seat'] = 'B'
            out['side'] = m.get('sideOfB') or 'B'
    return out


def _touch_side(m, side):
    now = _now_ms()
    if side == 'A':
        m['lastSeenA'] = now
    elif side == 'B':
        m['lastSeenB'] = now


def _touch_game_side(m, side):
    seat = _seat_for_side(m, side)
    if seat:
        _touch_side(m, seat)


def _cleanup_matches():
    now = _now_ms()
    with MATCH_LOCK:
        dead = []
        for k, m in MATCHES.items():
            if not m['players']['B']:
                # 等 B 加入：A 掉线就清
                if now - m.get('lastSeenA', m['updatedAt']) > MATCH_TTL_SEC * 1000:
                    dead.append(k)
            else:
                # 已开始：任一方掉线就清
                if now - m.get('lastSeenA', 0) > MATCH_TTL_SEC * 1000 or now - m.get('lastSeenB', 0) > MATCH_TTL_SEC * 1000:
                    dead.append(k)
        for k in dead:
            MATCHES.pop(k, None)


def match_join(client_id='', name='', avatar=''):
    """自动匹配 / 断线重连：该 clientId 若已在进行中的对局里则直接重连返回原房间，否则匹配或新建。"""
    client_id = (client_id or '').strip()
    if client_id:
        update_user(client_id, name, avatar)
    _cleanup_matches()
    with MATCH_LOCK:
        # 重连：同 clientId 已在某个未结束对局里（刷新/断线后点「开始线上对战」即可回到原房间）
        if client_id:
            for m in MATCHES.values():
                if m.get('finished'):
                    continue
                if m.get('clientA') == client_id:
                    _touch_side(m, 'A')
                    return m, 'A'
                if m.get('clientB') == client_id:
                    _touch_side(m, 'B')
                    return m, 'B'
        # 正常自动匹配
        waiting = next((m for m in MATCHES.values() if not m['players']['B'] and not m['finished']), None)
        if waiting:
            if client_id and client_id == waiting.get('clientA'):
                raise ValueError('不能和自己对战')
            waiting['players']['B'] = True
            waiting['clientB'] = client_id
            waiting['phase'] = 'picking'
            waiting['prefA'] = None
            waiting['prefB'] = None
            waiting['diceA'] = None
            waiting['diceB'] = None
            waiting['sideOfA'] = None
            waiting['sideOfB'] = None
            waiting['updatedAt'] = _now_ms()
            _touch_side(waiting, 'B')
            return waiting, 'B'
        mid = uuid.uuid4().hex[:12]
        m = {
            'id': mid,
            'players': {'A': True, 'B': False},
            'clientA': client_id,
            'clientB': None,
            'moves': [], 'used': [],
            'finished': False, 'winner': None,
            'phase': 'waiting',
            'prefA': None, 'prefB': None, 'diceA': None, 'diceB': None,
            'sideOfA': None, 'sideOfB': None,
            'createdAt': _now_ms(), 'updatedAt': _now_ms(), 'lastSeenA': _now_ms(), 'lastSeenB': 0,
        }
        MATCHES[mid] = m
        return m, 'A'


def match_pref(mid, seat, pref):
    """选边：双方都进房后进入 picking；两个 pref 到齐结算最终 side（相同则掷骰子，大的后手=B）。"""
    seat = (seat or '').strip().upper()
    pref = (pref or '').strip().lower()
    if seat not in ('A', 'B'):
        raise ValueError('seat 必须是 A 或 B')
    if pref not in ('first', 'second'):
        raise ValueError('pref 必须是 first 或 second')
    with MATCH_LOCK:
        m = MATCHES.get(mid)
        if not m:
            raise ValueError('对局不存在')
        if not m['players'].get('B'):
            raise ValueError('对手尚未加入，无法选边')
        phase = _match_phase(m)
        key = 'pref' + seat
        if phase in ('playing', 'finished'):
            if m.get(key) == pref:
                return m  # 幂等重复提交
            raise ValueError('选边已结束，无法修改')
        if phase != 'picking':
            raise ValueError('当前不在选边阶段')
        if m.get(key) and m.get(key) != pref:
            raise ValueError('已提交选边，不能修改')
        m[key] = pref
        _touch_side(m, seat)
        m['updatedAt'] = _now_ms()
        if m.get('prefA') and m.get('prefB'):
            pa, pb = m.get('prefA'), m.get('prefB')
            if pa != pb:
                m['sideOfA'] = 'A' if pa == 'first' else 'B'
                m['sideOfB'] = 'A' if pb == 'first' else 'B'
            else:
                # 平局自动重掷，直到点数不同；大的后手（side B），小的先手（side A）
                while True:
                    da = secrets.randbelow(100) + 1
                    db = secrets.randbelow(100) + 1
                    if da != db:
                        break
                m['diceA'] = da
                m['diceB'] = db
                if da > db:
                    m['sideOfA'] = 'B'
                    m['sideOfB'] = 'A'
                else:
                    m['sideOfA'] = 'A'
                    m['sideOfB'] = 'B'
            m['phase'] = 'playing'
            m['updatedAt'] = _now_ms()
    return m


def match_move(mid, side, name):
    name = (name or '').strip()
    with MATCH_LOCK:
        m = MATCHES.get(mid)
        if not m:
            raise ValueError('对局不存在')
        if m['finished']:
            raise ValueError('对局已结束')
        phase = _match_phase(m)
        if phase == 'picking':
            raise ValueError('选边尚未完成')
        if phase != 'playing':
            raise ValueError('当前不在禁选阶段')
        if side not in ('A', 'B'):
            raise ValueError('side 必须是 A 或 B')
        idx = len(m['moves'])
        if idx >= len(DRAFT_STEPS):
            raise ValueError('对局已结束')
        exp_side, exp_action = DRAFT_STEPS[idx]
        if side != exp_side:
            raise ValueError('还没轮到你')
        if not name:
            raise ValueError('角色名为空')
        if not isinstance(name, str) or name not in ROSTER_NAMES:
            raise ValueError('角色不存在')
        if name in m['used']:
            raise ValueError('该角色已被禁选')
        m['moves'].append({'step': idx, 'side': side, 'action': exp_action, 'name': name})
        m['used'].append(name)
        _touch_game_side(m, side)
        m['updatedAt'] = _now_ms()
        if len(m['moves']) >= len(DRAFT_STEPS):
            m['finished'] = True
            m['phase'] = 'finished'
    return m


def match_undo(mid, side):
    """撤回：撤回到自己最后一手之前（若对手已抢下下一手，一并撤回对手那一手，给「选完立刻后悔」留空间）。"""
    with MATCH_LOCK:
        m = MATCHES.get(mid)
        if not m:
            raise ValueError('对局不存在')
        if m.get('scored'):
            raise ValueError('对局已结算，无法撤回')
        if _match_phase(m) == 'picking':
            raise ValueError('选边阶段无法撤回')
        if not m['moves']:
            raise ValueError('没有可撤回的')
        # 找到自己最后一手的位置
        idx = -1
        for i in range(len(m['moves']) - 1, -1, -1):
            if m['moves'][i]['side'] == side:
                idx = i
                break
        if idx < 0:
            raise ValueError('你还没有落子，无法撤回')
        m['moves'] = m['moves'][:idx]
        m['used'] = [mv['name'] for mv in m['moves']]
        m['finished'] = False
        m['winner'] = None
        m['phase'] = 'playing'
        m['updatedAt'] = _now_ms()
        _touch_game_side(m, side)
    return m


def match_restart(mid, side):
    """重开：清空已下的所有禁选，回到第一步。"""
    with MATCH_LOCK:
        m = MATCHES.get(mid)
        if not m:
            raise ValueError('对局不存在')
        if m.get('scored'):
            raise ValueError('对局已结算，无法重开')
        if _match_phase(m) == 'picking':
            raise ValueError('选边阶段无法重开')
        m['moves'] = []
        m['used'] = []
        m['finished'] = False
        m['winner'] = None
        m['phase'] = 'playing'
        m['updatedAt'] = _now_ms()
        _touch_game_side(m, side)
    return m


def match_finish(mid, winner_side):
    """对局结束：记录胜负，给双方累计胜场/负场。重复上报同一胜方幂等返回 200，不同胜方拒绝。"""
    if winner_side not in ('A', 'B'):
        raise ValueError('winner 必须是 A 或 B')
    with MATCH_LOCK:
        m = MATCHES.get(mid)
        if not m:
            raise ValueError('对局不存在')
        if not m['players'].get('B'):
            raise ValueError('对手尚未加入，无法结算')
        if len(m['moves']) < len(DRAFT_STEPS):
            raise ValueError('对局尚未结束，无法结算')
        if m.get('scored'):
            if m.get('winner') == winner_side:
                return m  # 幂等：双方几乎同时点结算 / 轮询重复触发，直接返回已结算结果，不重复记分
            raise ValueError('已结算过')
        m['finished'] = True
        m['winner'] = winner_side
        m['scored'] = True
        m['phase'] = 'finished'
        wa = m.get('clientA')
        wb = m.get('clientB')
        side_a = m.get('sideOfA')
        side_b = m.get('sideOfB')
    win_cid = wa if side_a == winner_side else (wb if side_b == winner_side else None)
    lose_cid = wb if win_cid == wa else wa
    if win_cid:
        record_result(win_cid, lose_cid)
    return m


def match_close(mid):
    """强制关闭对局：任一方都可发起，直接移除该房间，另一方轮询会收到 404 提示房间已解散。"""
    with MATCH_LOCK:
        return MATCHES.pop(mid, None)


def match_cancel(mid=None, client_id=None):
    """离开匹配队列：移除仍在等待（无 B 方、未结束）的房间；重复调用安全，已匹配的对局不受影响。
    带 mid 时校验房间归属（clientId 必须是 A 方）；只带 clientId 时移除该 clientId 的所有等待房间。"""
    mid = (mid or '').strip()
    client_id = (client_id or '').strip()
    with MATCH_LOCK:
        if mid:
            m = MATCHES.get(mid)
            if not m:
                return False
            if m.get('finished') or _match_phase(m) in ('playing', 'finished'):
                return False
            if client_id and client_id not in (m.get('clientA'), m.get('clientB')):
                return False
            MATCHES.pop(mid, None)
            return True
        if not client_id:
            return False
        removed = False
        targets = [k for k, m in MATCHES.items()
                   if not m.get('finished') and _match_phase(m) in ('waiting', 'picking')
                   and client_id in (m.get('clientA'), m.get('clientB'))]
        for k in targets:
            MATCHES.pop(k, None)
            removed = True
        return removed


# ---------- 限时 PVP 对战（与上面 /api/match/* 完全隔离，独立状态/锁/计时） ----------
TIMED_MATCHES = {}
TIMED_LOCK = threading.Lock()
TIMED_TURN_MS = 60000  # 每步固定 60 秒
TIMED_GRACE_MS = 1000  # 手动落子宽限：deadline + grace 内到达仍有效；自动落子在其后触发
TIMED_TTL_SEC = 180  # 心跳掉线清理（monotonic 计时；需大于单步 60s+宽限，保证掉线方先触发自动落子）
# data.js 中 removed 的 7 人：手动落子仍走 ROSTER_NAMES 既有校验，超时自动选择只从可用角色中挑
TIMED_REMOVED_NAMES = {'凌阳', '釉瑚', '炽霞', '渊武', '秋水', '鉴心', '丹瑾'}
TIMED_ACTIVE_ROSTER = tuple(sorted(ROSTER_NAMES - TIMED_REMOVED_NAMES))


def _timed_phase(m):
    ph = m.get('phase')
    if ph in ('waiting', 'picking', 'playing', 'finished'):
        return ph
    if not m.get('players', {}).get('B'):
        return 'waiting'
    if m.get('finished'):
        return 'finished'
    if m.get('sideOfA'):
        return 'playing'
    return 'picking'


def _timed_touch_side(m, seat, now=None):
    if now is None:
        now = time.monotonic()
    if seat == 'A':
        m['lastSeenA'] = now
    elif seat == 'B':
        m['lastSeenB'] = now


def _timed_touch_game_side(m, side, now=None):
    seat = _seat_for_side(m, side)
    if seat:
        _timed_touch_side(m, seat, now)


def _timed_pick_random(legal):
    """超时自动动作的随机选择（独立函数便于测试 monkeypatch）。"""
    return secrets.choice(legal)


def _timed_new_timer(m, now):
    """为当前步创建全新的计时器（seq 递增，旧计时器立即作废）。"""
    m['timerSeq'] = int(m.get('timerSeq') or 0) + 1
    m['timer'] = {
        'seq': m['timerSeq'],
        'stepIndex': len(m['moves']),
        'deadline': now + TIMED_TURN_MS / 1000.0,
        'durationMs': TIMED_TURN_MS,
        'graceMs': TIMED_GRACE_MS,
    }


def _timed_timer_public(t, now):
    if not t:
        return None
    rem = (t['deadline'] - now) * 1000.0
    remaining = int(round(rem))
    if remaining < 0:
        remaining = 0
    return {
        'seq': t['seq'],
        'stepIndex': t['stepIndex'],
        'durationMs': t.get('durationMs', TIMED_TURN_MS),
        'remainingMs': remaining,
        'graceMs': t.get('graceMs', TIMED_GRACE_MS),
    }


def _timed_public_locked(m, viewer_client_id=None, now=None):
    if now is None:
        now = time.monotonic()
    phase = _timed_phase(m)
    t = m.get('timer')
    # 已结束/未在 playing 时不暴露计时器
    timer = _timed_timer_public(t, now) if (phase == 'playing' and not m.get('finished') and t) else None
    out = {
        'id': m['id'],
        'phase': phase,
        'players': m['players'], 'moves': m['moves'], 'used': m['used'],
        'finished': m['finished'], 'winner': m['winner'],
        'createdAt': m['createdAt'], 'updatedAt': m['updatedAt'],
        'stepIndex': len(m['moves']),
        'profileA': get_user(m.get('clientA')),
        'profileB': get_user(m.get('clientB')),
        'prefA': m.get('prefA'), 'prefB': m.get('prefB'),
        'diceA': m.get('diceA'), 'diceB': m.get('diceB'),
        'sideOfA': m.get('sideOfA'), 'sideOfB': m.get('sideOfB'),
        'timer': timer,
    }
    if viewer_client_id:
        if m.get('clientA') == viewer_client_id:
            out['seat'] = 'A'
            out['side'] = m.get('sideOfA') or 'A'
        elif m.get('clientB') == viewer_client_id:
            out['seat'] = 'B'
            out['side'] = m.get('sideOfB') or 'B'
    return out


def timed_public(m, viewer_client_id=None):
    with TIMED_LOCK:
        return _timed_public_locked(m, viewer_client_id)


def _timed_legal_for_auto(m):
    used = set(m.get('used') or [])
    return [n for n in TIMED_ACTIVE_ROSTER if n not in used]


def _timed_apply_auto_move_locked(m, expected_seq, now):
    """执行一步超时自动落子。仅当计时器 seq 仍匹配（未被撤回/重开/新步作废）时生效。"""
    t = m.get('timer')
    if not t or t.get('seq') != expected_seq:
        return False
    if m.get('finished') or _timed_phase(m) != 'playing':
        return False
    idx = len(m['moves'])
    if t.get('stepIndex') != idx or idx >= len(DRAFT_STEPS):
        m['timer'] = None
        return False
    side, action = DRAFT_STEPS[idx]
    legal = _timed_legal_for_auto(m)
    if not legal:
        m['timer'] = None
        return False
    name = _timed_pick_random(legal)
    if not isinstance(name, str) or name not in TIMED_ACTIVE_ROSTER or name in m['used']:
        # 防御：monkeypatch/异常返回值不合法时退化为首个可用合法角色
        name = legal[0]
    m['moves'].append({
        'step': idx, 'side': side, 'action': action, 'name': name,
        'auto': True, 'timeout': True,
    })
    m['used'].append(name)
    m['updatedAt'] = _now_ms()
    if len(m['moves']) >= len(DRAFT_STEPS):
        m['finished'] = True
        m['phase'] = 'finished'
        m['timer'] = None
    else:
        _timed_new_timer(m, now)
    # 注意：超时自动落子不代表该玩家在线，绝不能刷新 lastSeen（否则 TTL 掉线清理永远不生效）
    return True


def _timed_apply_due_locked(m, now):
    """把已超过 deadline + grace 的当前步自动落子（可能连续推进多步，但每步都会新建完整计时）。"""
    changed = False
    for _ in range(len(DRAFT_STEPS) + 1):
        t = m.get('timer')
        if not t or m.get('finished') or _timed_phase(m) != 'playing':
            break
        if now <= t['deadline'] + t.get('graceMs', TIMED_GRACE_MS) / 1000.0:
            break
        if not _timed_apply_auto_move_locked(m, t['seq'], now):
            break
        changed = True
    return changed


def _timed_cleanup_locked(now):
    dead = []
    ttl = TIMED_TTL_SEC
    for k, m in TIMED_MATCHES.items():
        if not m['players'].get('B'):
            if now - m.get('lastSeenA', now) > ttl:
                dead.append(k)
        else:
            if now - m.get('lastSeenA', 0) > ttl or now - m.get('lastSeenB', 0) > ttl:
                dead.append(k)
    for k in dead:
        TIMED_MATCHES.pop(k, None)
    return dead


def timed_match_resolve():
    """后台 worker：清理掉线房间 + 推进所有到期自动落子。"""
    with TIMED_LOCK:
        now = time.monotonic()
        dead = _timed_cleanup_locked(now)
        for m in list(TIMED_MATCHES.values()):
            try:
                _timed_apply_due_locked(m, now)
            except Exception:
                pass
        return dead


def timed_join(client_id='', name='', avatar=''):
    """自动匹配 / 断线重连（限时房间）。"""
    client_id = (client_id or '').strip()
    if client_id:
        update_user(client_id, name, avatar)
    timed_match_resolve()
    with TIMED_LOCK:
        now = time.monotonic()
        if client_id:
            for m in TIMED_MATCHES.values():
                if m.get('finished'):
                    continue
                if m.get('clientA') == client_id:
                    _timed_touch_side(m, 'A', now)
                    return m, 'A'
                if m.get('clientB') == client_id:
                    _timed_touch_side(m, 'B', now)
                    return m, 'B'
        waiting = next((m for m in TIMED_MATCHES.values() if not m['players']['B'] and not m['finished']), None)
        if waiting:
            if client_id and client_id == waiting.get('clientA'):
                raise ValueError('不能和自己对战')
            waiting['players']['B'] = True
            waiting['clientB'] = client_id
            waiting['phase'] = 'picking'
            waiting['prefA'] = None
            waiting['prefB'] = None
            waiting['diceA'] = None
            waiting['diceB'] = None
            waiting['sideOfA'] = None
            waiting['sideOfB'] = None
            waiting['updatedAt'] = _now_ms()
            _timed_touch_side(waiting, 'B', now)
            return waiting, 'B'
        mid = uuid.uuid4().hex[:12]
        now_ms = _now_ms()
        m = {
            'id': mid,
            'players': {'A': True, 'B': False},
            'clientA': client_id,
            'clientB': None,
            'moves': [], 'used': [],
            'finished': False, 'winner': None,
            'phase': 'waiting',
            'prefA': None, 'prefB': None, 'diceA': None, 'diceB': None,
            'sideOfA': None, 'sideOfB': None,
            'createdAt': now_ms, 'updatedAt': now_ms,
            'lastSeenA': now, 'lastSeenB': 0,
            'timer': None, 'timerSeq': 0, 'scored': False,
        }
        TIMED_MATCHES[mid] = m
        return m, 'A'


def timed_get(mid, side='', client_id=''):
    """轮询 + 心跳；返回 public state（含相对剩余时间）。房间不存在返回 None。"""
    with TIMED_LOCK:
        m = TIMED_MATCHES.get(mid)
        if not m:
            return None
        now = time.monotonic()
        cid = (client_id or '').strip()
        side = (side or '').strip().upper()
        if cid:
            if m.get('clientA') == cid:
                side = 'A'
            elif m.get('clientB') == cid:
                side = 'B'
        _timed_touch_side(m, side, now)
        _timed_apply_due_locked(m, now)
        return _timed_public_locked(m, cid or None, now)


def timed_pref(mid, seat, pref):
    seat = (seat or '').strip().upper()
    pref = (pref or '').strip().lower()
    if seat not in ('A', 'B'):
        raise ValueError('seat 必须是 A 或 B')
    if pref not in ('first', 'second'):
        raise ValueError('pref 必须是 first 或 second')
    with TIMED_LOCK:
        m = TIMED_MATCHES.get(mid)
        if not m:
            raise ValueError('对局不存在')
        if not m['players'].get('B'):
            raise ValueError('对手尚未加入，无法选边')
        phase = _timed_phase(m)
        key = 'pref' + seat
        if phase in ('playing', 'finished'):
            if m.get(key) == pref:
                return m
            raise ValueError('选边已结束，无法修改')
        if phase != 'picking':
            raise ValueError('当前不在选边阶段')
        if m.get(key) and m.get(key) != pref:
            raise ValueError('已提交选边，不能修改')
        now = time.monotonic()
        m[key] = pref
        _timed_touch_side(m, seat, now)
        m['updatedAt'] = _now_ms()
        if m.get('prefA') and m.get('prefB'):
            pa, pb = m.get('prefA'), m.get('prefB')
            if pa != pb:
                m['sideOfA'] = 'A' if pa == 'first' else 'B'
                m['sideOfB'] = 'A' if pb == 'first' else 'B'
            else:
                while True:
                    da = secrets.randbelow(100) + 1
                    db = secrets.randbelow(100) + 1
                    if da != db:
                        break
                m['diceA'] = da
                m['diceB'] = db
                if da > db:
                    m['sideOfA'] = 'B'
                    m['sideOfB'] = 'A'
                else:
                    m['sideOfA'] = 'A'
                    m['sideOfB'] = 'B'
            m['phase'] = 'playing'
            m['finished'] = False
            m['winner'] = None
            m['updatedAt'] = _now_ms()
            _timed_new_timer(m, now)  # 进入 playing 立即为第 0 步起表
    return m


def timed_move(mid, side, name, step_index=None):
    name = name.strip() if isinstance(name, str) else name
    with TIMED_LOCK:
        m = TIMED_MATCHES.get(mid)
        if not m:
            raise ValueError('对局不存在')
        if m['finished']:
            last = m['moves'][-1] if m['moves'] else None
            if last and last.get('auto'):
                raise ValueError('已超时，系统已自动落子并进入下一步，对局已结束，请刷新')
            raise ValueError('对局已结束')
        phase = _timed_phase(m)
        if phase == 'picking':
            raise ValueError('选边尚未完成')
        if phase != 'playing':
            raise ValueError('当前不在禁选阶段')
        if side not in ('A', 'B'):
            raise ValueError('side 必须是 A 或 B')
        now = time.monotonic()
        # 先让超时自动落子生效；若本次请求触发了自动落子，则拒绝该过期手动请求
        if _timed_apply_due_locked(m, now):
            if m['finished']:
                raise ValueError('已超时，系统已自动落子并进入下一步，对局已结束，请刷新')
            raise ValueError('已超时，系统已自动落子并进入下一步，请刷新')
        idx = len(m['moves'])
        if idx >= len(DRAFT_STEPS):
            raise ValueError('对局已结束')
        exp_side, exp_action = DRAFT_STEPS[idx]
        if side != exp_side:
            raise ValueError('还没轮到你（若已超时系统会自动落子并进入下一步，请刷新）')
        if step_index is not None:
            try:
                si = int(step_index)
            except Exception:
                si = -1
            if si != idx:
                raise ValueError('对局已进入下一步，请刷新')
        elif (idx > 0 and DRAFT_STEPS[idx - 1][0] == side and m['moves'] and m['moves'][-1].get('auto')):
            # 同一方连续两步且上一步是超时自动落子时，不带 stepIndex 的迟到请求无法区分是上一步还是当前步，强制拒绝
            raise ValueError('缺少 stepIndex，请刷新后重试')
        if not name:
            raise ValueError('角色名为空')
        if not isinstance(name, str) or name not in ROSTER_NAMES:
            raise ValueError('角色不存在')
        if name in m['used']:
            if any(mv.get('timeout') and mv.get('name') == name for mv in m['moves']):
                raise ValueError('已超时，系统已自动落子并进入下一步，请刷新')
            raise ValueError('该角色已被禁选')
        t = m.get('timer')
        if not t or t.get('stepIndex') != idx:
            raise ValueError('计时器已失效，请刷新')
        # 此时 now <= deadline + grace（否则上面 _timed_apply_due_locked 已处理）
        m['moves'].append({'step': idx, 'side': side, 'action': exp_action, 'name': name})
        m['used'].append(name)
        _timed_touch_game_side(m, side, now)
        m['updatedAt'] = _now_ms()
        if len(m['moves']) >= len(DRAFT_STEPS):
            m['finished'] = True
            m['phase'] = 'finished'
            m['timer'] = None
        else:
            _timed_new_timer(m, now)
    return m


def timed_undo(mid, side):
    with TIMED_LOCK:
        m = TIMED_MATCHES.get(mid)
        if not m:
            raise ValueError('对局不存在')
        if m.get('scored'):
            raise ValueError('对局已结算，无法撤回')
        if _timed_phase(m) == 'picking':
            raise ValueError('选边阶段无法撤回')
        if not m['moves']:
            raise ValueError('没有可撤回的')
        now = time.monotonic()
        # 卡点撤回不能逃掉超时：先结算已到期的自动落子，再执行撤回
        _timed_apply_due_locked(m, now)
        t = m.get('timer')
        if t and now > t['deadline']:
            raise ValueError('已超时，等待系统自动落子，无法撤回')
        idx = -1
        for i in range(len(m['moves']) - 1, -1, -1):
            if m['moves'][i]['side'] == side:
                idx = i
                break
        if idx < 0:
            raise ValueError('你还没有落子，无法撤回')
        # 超时自动落子不可通过撤回抹掉（否则选手可等到超时自动随机后再撤回重选）
        if any(mv.get('auto') or mv.get('timeout') for mv in m['moves'][idx:]):
            raise ValueError('超时自动落子不可撤回')
        m['moves'] = m['moves'][:idx]
        m['used'] = [mv['name'] for mv in m['moves']]
        m['finished'] = False
        m['winner'] = None
        m['phase'] = 'playing'
        m['updatedAt'] = _now_ms()
        _timed_touch_game_side(m, side, now)
        _timed_new_timer(m, now)  # 回到的当前步给完整 60 秒（新 seq 作废旧 timer）
    return m


def timed_restart(mid, side):
    with TIMED_LOCK:
        m = TIMED_MATCHES.get(mid)
        if not m:
            raise ValueError('对局不存在')
        if m.get('scored'):
            raise ValueError('对局已结算，无法重开')
        if _timed_phase(m) == 'picking':
            raise ValueError('选边阶段无法重开')
        now = time.monotonic()
        _timed_apply_due_locked(m, now)
        t = m.get('timer')
        if t and now > t['deadline']:
            raise ValueError('已超时，等待系统自动落子，无法重开')
        if any(mv.get('auto') or mv.get('timeout') for mv in m['moves']):
            raise ValueError('已有超时自动落子，无法重开')
        m['moves'] = []
        m['used'] = []
        m['finished'] = False
        m['winner'] = None
        m['phase'] = 'playing'
        m['updatedAt'] = _now_ms()
        _timed_touch_game_side(m, side, now)
        _timed_new_timer(m, now)
    return m


def timed_finish(mid, winner_side):
    if winner_side not in ('A', 'B'):
        raise ValueError('winner 必须是 A 或 B')
    with TIMED_LOCK:
        m = TIMED_MATCHES.get(mid)
        if not m:
            raise ValueError('对局不存在')
        if not m['players'].get('B'):
            raise ValueError('对手尚未加入，无法结算')
        now = time.monotonic()
        _timed_apply_due_locked(m, now)
        if len(m['moves']) < len(DRAFT_STEPS):
            raise ValueError('对局尚未结束，无法结算')
        if m.get('scored'):
            if m.get('winner') == winner_side:
                return m
            raise ValueError('已结算过')
        m['finished'] = True
        m['winner'] = winner_side
        m['scored'] = True
        m['phase'] = 'finished'
        m['timer'] = None
        m['updatedAt'] = _now_ms()
        wa = m.get('clientA')
        wb = m.get('clientB')
        side_a = m.get('sideOfA')
        side_b = m.get('sideOfB')
    win_cid = wa if side_a == winner_side else (wb if side_b == winner_side else None)
    lose_cid = wb if win_cid == wa else wa
    if win_cid:
        record_result(win_cid, lose_cid)
    return m


def timed_close(mid):
    with TIMED_LOCK:
        return TIMED_MATCHES.pop(mid, None)


def timed_cancel(mid=None, client_id=None):
    mid = (mid or '').strip()
    client_id = (client_id or '').strip()
    with TIMED_LOCK:
        if mid:
            m = TIMED_MATCHES.get(mid)
            if not m:
                return False
            if m.get('finished') or _timed_phase(m) in ('playing', 'finished'):
                return False
            if client_id and client_id not in (m.get('clientA'), m.get('clientB')):
                return False
            TIMED_MATCHES.pop(mid, None)
            return True
        if not client_id:
            return False
        removed = False
        targets = [k for k, m in TIMED_MATCHES.items()
                   if not m.get('finished') and _timed_phase(m) in ('waiting', 'picking')
                   and client_id in (m.get('clientA'), m.get('clientB'))]
        for k in targets:
            TIMED_MATCHES.pop(k, None)
            removed = True
        return removed


PORT = int(os.environ.get('BP_PORT', '18080'))
HEADER = ['key', 'members', 'dps', 'score', 'source', 'updatedAt']

def load_rows():
    rows = {}
    with DATA_LOCK:
        if os.path.exists(CSV_PATH):
            try:
                with open(CSV_PATH, encoding='utf-8-sig', newline='') as f:
                    for r in csv.DictReader(f):
                        k = (r.get('key') or '').strip()
                        try: dps = float(r.get('dps') or '')
                        except Exception: continue
                        if k and dps > 0:
                            rows[k] = {'key': k, 'members': r.get('members') or k.replace('|','/'), 'dps': dps,
                                       'score': r.get('score') or '', 'source': r.get('source') or '', 'updatedAt': r.get('updatedAt') or ''}
            except Exception:
                pass
    return rows

def _backup_team_scores_bytes(raw):
    """把一份 team_scores.csv 原始字节写入滚动备份目录；与最新备份内容相同时跳过。返回备份路径或 None。"""
    try:
        if not raw:
            return None
        os.makedirs(TEAM_SCORES_BACKUP_DIR, exist_ok=True)
        files = sorted(f for f in os.listdir(TEAM_SCORES_BACKUP_DIR)
                       if f.startswith('team_scores_') and f.endswith('.csv'))
        if files:
            latest = os.path.join(TEAM_SCORES_BACKUP_DIR, files[-1])
            try:
                with open(latest, 'rb') as f:
                    if f.read() == raw:
                        return latest
            except Exception:
                pass
        now = time.time()
        stamp = time.strftime('%Y%m%d_%H%M%S', time.localtime(now)) + '_%03d' % int((now % 1) * 1000)
        path = os.path.join(TEAM_SCORES_BACKUP_DIR, 'team_scores_' + stamp + '.csv')
        n = 1
        while os.path.exists(path):
            path = os.path.join(TEAM_SCORES_BACKUP_DIR, 'team_scores_' + stamp + '_' + str(n) + '.csv')
            n += 1
        tmp = path + '.tmp'
        with open(tmp, 'wb') as f:
            f.write(raw)
        os.replace(tmp, path)
        files = sorted(f for f in os.listdir(TEAM_SCORES_BACKUP_DIR)
                       if f.startswith('team_scores_') and f.endswith('.csv'))
        for old in files[:max(0, len(files) - TEAM_SCORES_BACKUP_KEEP)]:
            try:
                os.remove(os.path.join(TEAM_SCORES_BACKUP_DIR, old))
            except OSError:
                pass
        return path
    except Exception as e:
        print('[backup] team_scores backup failed: %s' % e, flush=True)
        return None


def backup_team_scores_now():
    """把当前 team_scores.csv 立即备份一份（启动时/手动调用）；不抛异常。"""
    try:
        if os.path.exists(CSV_PATH):
            with open(CSV_PATH, 'rb') as f:
                return _backup_team_scores_bytes(f.read())
    except Exception as e:
        print('[backup] team_scores startup backup failed: %s' % e, flush=True)
    return None


def save_rows(rows):
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp = CSV_PATH + '.tmp'
    with open(tmp, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, fieldnames=HEADER)
        w.writeheader()
        for k in sorted(rows): w.writerow(rows[k])
    os.replace(tmp, CSV_PATH)
    try:
        with open(CSV_PATH, 'rb') as f:
            _backup_team_scores_bytes(f.read())
    except Exception as e:
        print('[backup] team_scores backup after save failed: %s' % e, flush=True)

def load_records():
    with DATA_LOCK:
        if os.path.exists(RECORDS_PATH):
            try:
                with open(RECORDS_PATH, encoding='utf-8') as f:
                    o = json.load(f)
                if isinstance(o, dict):
                    recs = o.get('records') if isinstance(o.get('records'), list) else []
                    deleted = o.get('deleted') if isinstance(o.get('deleted'), dict) else {}
                    return {'records': recs, 'deleted': deleted}
            except Exception:
                pass
        return {'records': [], 'deleted': {}}

def save_records(obj):
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp = RECORDS_PATH + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False)
    os.replace(tmp, RECORDS_PATH)

def rec_ts(rec):
    return str((rec or {}).get('updatedAt') or (rec or {}).get('createdAt') or '')

def merge_records(payload):
    with DATA_LOCK:
        cur = load_records()
        deleted = dict(cur.get('deleted') or {})
        if isinstance(payload.get('deleted'), dict):
            for k, v in payload['deleted'].items():
                v = str(v or '')
                if v and (k not in deleted or deleted[k] < v):
                    deleted[k] = v
        by_id = {}
        for r in cur.get('records') or []:
            if isinstance(r, dict) and r.get('id'):
                by_id[r['id']] = r
        incoming = payload.get('records') if isinstance(payload.get('records'), list) else []
        for r in incoming:
            if not isinstance(r, dict) or not r.get('id'):
                continue
            rid = r['id']
            ts_rec = rec_ts(r)
            if rid in deleted and ts_rec and ts_rec <= deleted[rid]:
                continue
            if rid in deleted and (not ts_rec or ts_rec > deleted[rid]):
                deleted.pop(rid, None)
            old = by_id.get(rid)
            if not old or rec_ts(r) >= rec_ts(old):
                by_id[rid] = r
        # remove records covered by tombstones
        out_records = []
        for rid, r in by_id.items():
            if rid in deleted:
                ts_rec = rec_ts(r)
                if ts_rec and ts_rec > deleted[rid]:
                    deleted.pop(rid, None)
                else:
                    continue
            out_records.append(r)
        out_records.sort(key=lambda r: rec_ts(r), reverse=True)
        result = {'records': out_records, 'deleted': deleted}
        save_records(result)
        return result

def load_blacklist():
    with DATA_LOCK:
        if os.path.exists(BLACKLIST_PATH):
            try:
                with open(BLACKLIST_PATH, encoding='utf-8') as f:
                    o = json.load(f)
                if isinstance(o, dict):
                    bl = o.get('blacklist') if isinstance(o.get('blacklist'), dict) else {}
                    deleted = o.get('deleted') if isinstance(o.get('deleted'), dict) else {}
                    return {'blacklist': bl, 'deleted': deleted}
            except Exception:
                pass
        return {'blacklist': {}, 'deleted': {}}

def save_blacklist(obj):
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp = BLACKLIST_PATH + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False)
    os.replace(tmp, BLACKLIST_PATH)

def bl_ts(entry):
    return str((entry or {}).get('updatedAt') or '')

def merge_blacklist(payload):
    with DATA_LOCK:
        cur = load_blacklist()
        bl = dict(cur.get('blacklist') or {})
        deleted = dict(cur.get('deleted') or {})
        # 1) 合并删除墓碑（较新优先）
        if isinstance(payload.get('deleted'), dict):
            for k, v in payload['deleted'].items():
                v = str(v or '')
                if v and (k not in deleted or deleted[k] < v):
                    deleted[k] = v
        # 2) 合并活跃黑名单条目
        incoming = payload.get('blacklist') if isinstance(payload.get('blacklist'), dict) else {}
        for k, entry in incoming.items():
            if not isinstance(entry, dict):
                continue
            ts = bl_ts(entry)
            if k in deleted and (not ts or ts <= deleted[k]):
                continue
            if k in deleted and ts > deleted[k]:
                deleted.pop(k, None)
            old = bl.get(k)
            if not old or ts >= bl_ts(old):
                bl[k] = entry
        # 3) 用墓碑清掉已覆盖的条目
        for k in list(bl.keys()):
            if k in deleted:
                ts = bl_ts(bl[k])
                if ts and ts > deleted[k]:
                    deleted.pop(k, None)
                else:
                    bl.pop(k, None)
        result = {'blacklist': bl, 'deleted': deleted}
        save_blacklist(result)
        return result

def rows_to_bytes(rows):
    s = io.StringIO()
    w = csv.DictWriter(s, fieldnames=HEADER)
    w.writeheader()
    for k in sorted(rows): w.writerow(rows[k])
    return s.getvalue().encode('utf-8-sig')

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
    def _send(self, code, body, ctype='text/plain; charset=utf-8', extra_headers=None):
        self.send_response(code); self._cors(); self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.end_headers(); self.wfile.write(body)
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()
    def do_GET(self):
        path = self.path.split('?')[0]
        if path == '/health': self._send(200, b'ok')
        elif path == '/team_scores.csv': self._send(200, rows_to_bytes(load_rows()), 'text/csv; charset=utf-8')
        elif path == '/bp_records.json':
            obj = load_records()
            self._send(200, json.dumps(obj, ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8')
        elif path == '/team_blacklist.json':
            obj = load_blacklist()
            self._send(200, json.dumps(obj, ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8')
        elif path == '/bp.zip':
            if os.path.exists(ZIP_PATH):
                with open(ZIP_PATH, 'rb') as f:
                    data = f.read()
                self._send(200, data, 'application/zip', {'Content-Disposition': 'attachment; filename="maoniangbp.zip"'})
            else:
                self._send(404, b'not found')
        elif path == '/version.json':
            if os.path.exists(VERSION_PATH):
                with open(VERSION_PATH, 'rb') as f:
                    data = f.read()
                self._send(200, data, 'application/json; charset=utf-8')
            else:
                self._send(404, b'not found')
        elif path == '/update/manifest.json':
            man = get_update_manifest()
            self._send(200, json.dumps(man, ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8')
        elif path.startswith('/update/'):
            name = unquote(path[len('/update/'):])
            entries = get_zip_entries()
            if name in entries:
                ext = os.path.splitext(name)[1].lower()
                ctype = {
                    '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
                    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
                    '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
                    '.txt': 'text/plain; charset=utf-8',
                }.get(ext, 'application/octet-stream')
                self._send(200, entries[name], ctype)
            else:
                self._send(404, b'not found')
        elif path.startswith('/api/match/'):
            mid = path[len('/api/match/'):]
            qs = parse_qs(self.path.split('?', 1)[1]) if '?' in self.path else {}
            side = (qs.get('side') or [''])[0]
            cid = (qs.get('clientId') or [''])[0]
            with MATCH_LOCK:
                m = MATCHES.get(mid)
                if m:
                    # 用 clientId 定位自己这一边（重连时客户端可能记不清 side）
                    if cid:
                        if m.get('clientA') == cid:
                            side = 'A'
                        elif m.get('clientB') == cid:
                            side = 'B'
                    _touch_side(m, side)  # 轮询即心跳，刷新掉线计时
            if m:
                self._send(200, json.dumps(match_public(m, cid or None), ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8')
            else:
                self._send(404, b'not found')
        elif path.startswith('/api/timed/'):
            mid = path[len('/api/timed/'):]
            if not mid or '/' in mid:
                self._send(404, b'not found')
                return
            qs = parse_qs(self.path.split('?', 1)[1]) if '?' in self.path else {}
            side = (qs.get('side') or [''])[0]
            cid = (qs.get('clientId') or [''])[0]
            pub = timed_get(mid, side, cid)
            if pub is not None:
                self._send(200, json.dumps(pub, ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8')
            else:
                self._send(404, b'not found')
        else: self._send(404, b'not found')
    def do_POST(self):
        path = self.path.split('?')[0]
        if path.startswith('/api/timed/'):
            self._handle_timed_post(path)
            return
        if path == '/api/match/join':
            try:
                n = int(self.headers.get('Content-Length') or '0')
                text = self.rfile.read(n).decode('utf-8-sig', 'ignore')
                payload = json.loads(text or '{}')
                if not isinstance(payload, dict): payload = {}
                m, seat = match_join(payload.get('clientId'), payload.get('name'), payload.get('avatar'))
                out = match_public(m, payload.get('clientId'))
                out['seat'] = seat
                if not out.get('side'):
                    out['side'] = seat
                self._send(200, json.dumps(out, ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8')
            except Exception as e:
                self._send(400, ('error: ' + str(e)).encode('utf-8'))
            return
        if path == '/api/match/cancel':
            try:
                n = int(self.headers.get('Content-Length') or '0')
                text = self.rfile.read(n).decode('utf-8-sig', 'ignore')
                payload = json.loads(text or '{}')
                if not isinstance(payload, dict): payload = {}
                cancelled = match_cancel(payload.get('id'), payload.get('clientId'))
                self._send(200, json.dumps({'cancelled': bool(cancelled)}, ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8')
            except Exception as e:
                self._send(400, ('error: ' + str(e)).encode('utf-8'))
            return
        if path.startswith('/api/match/') and path.endswith('/pref'):
            mid = path[len('/api/match/'):-len('/pref')]
            try:
                n = int(self.headers.get('Content-Length') or '0')
                text = self.rfile.read(n).decode('utf-8-sig', 'ignore')
                payload = json.loads(text or '{}')
                if not isinstance(payload, dict): raise ValueError('payload must be object')
                m = match_pref(mid, payload.get('seat'), payload.get('pref'))
                self._send(200, json.dumps(match_public(m), ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8')
            except Exception as e:
                self._send(400, ('error: ' + str(e)).encode('utf-8'))
            return
        if path.startswith('/api/match/') and path.endswith('/move'):
            mid = path[len('/api/match/'):-len('/move')]
            try:
                n = int(self.headers.get('Content-Length') or '0')
                text = self.rfile.read(n).decode('utf-8-sig', 'ignore')
                payload = json.loads(text or '{}')
                if not isinstance(payload, dict): raise ValueError('payload must be object')
                m = match_move(mid, payload.get('side'), payload.get('name'))
                self._send(200, json.dumps(match_public(m), ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8')
            except Exception as e:
                self._send(400, ('error: ' + str(e)).encode('utf-8'))
            return
        if path.startswith('/api/match/') and path.endswith('/undo'):
            mid = path[len('/api/match/'):-len('/undo')]
            try:
                n = int(self.headers.get('Content-Length') or '0')
                text = self.rfile.read(n).decode('utf-8-sig', 'ignore')
                payload = json.loads(text or '{}')
                if not isinstance(payload, dict): raise ValueError('payload must be object')
                m = match_undo(mid, payload.get('side'))
                self._send(200, json.dumps(match_public(m), ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8')
            except Exception as e:
                self._send(400, ('error: ' + str(e)).encode('utf-8'))
            return
        if path.startswith('/api/match/') and path.endswith('/restart'):
            mid = path[len('/api/match/'):-len('/restart')]
            try:
                n = int(self.headers.get('Content-Length') or '0')
                text = self.rfile.read(n).decode('utf-8-sig', 'ignore')
                payload = json.loads(text or '{}')
                if not isinstance(payload, dict): payload = {}
                m = match_restart(mid, payload.get('side'))
                self._send(200, json.dumps(match_public(m), ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8')
            except Exception as e:
                self._send(400, ('error: ' + str(e)).encode('utf-8'))
            return
        if path.startswith('/api/match/') and path.endswith('/finish'):
            mid = path[len('/api/match/'):-len('/finish')]
            try:
                n = int(self.headers.get('Content-Length') or '0')
                text = self.rfile.read(n).decode('utf-8-sig', 'ignore')
                payload = json.loads(text or '{}')
                if not isinstance(payload, dict): payload = {}
                m = match_finish(mid, payload.get('winner'))
                self._send(200, json.dumps(match_public(m), ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8')
            except Exception as e:
                self._send(400, ('error: ' + str(e)).encode('utf-8'))
            return
        if path.startswith('/api/match/') and path.endswith('/close'):
            mid = path[len('/api/match/'):-len('/close')]
            try:
                n = int(self.headers.get('Content-Length') or '0')
                text = self.rfile.read(n).decode('utf-8-sig', 'ignore')
                payload = json.loads(text or '{}')
                if not isinstance(payload, dict): payload = {}
                match_close(mid)
                self._send(200, json.dumps({'closed': True}, ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8')
            except Exception as e:
                self._send(400, ('error: ' + str(e)).encode('utf-8'))
            return
        if path == '/api/team_blacklist':
            try:
                n = int(self.headers.get('Content-Length') or '0')
                text = self.rfile.read(n).decode('utf-8-sig', 'ignore')
                payload = json.loads(text or '{}')
                if not isinstance(payload, dict): raise ValueError('payload must be object')
                merged = merge_blacklist(payload)
                self._send(200, json.dumps(merged, ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8')
            except Exception as e:
                self._send(400, ('error: ' + str(e)).encode('utf-8'))
            return
        if path == '/api/bp_records':
            try:
                n = int(self.headers.get('Content-Length') or '0')
                text = self.rfile.read(n).decode('utf-8-sig', 'ignore')
                payload = json.loads(text or '{}')
                if not isinstance(payload, dict): raise ValueError('payload must be object')
                merged = merge_records(payload)
                self._send(200, json.dumps(merged, ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8')
            except Exception as e:
                self._send(400, ('error: ' + str(e)).encode('utf-8'))
            return
        if path != '/api/team_scores':
            # 未知 POST 路径也要把请求体读完，否则 HTTP/1.1 keep-alive 下残留的 body 会被当成下一个请求行（导致 501 / 连接错乱）
            try:
                n = int(self.headers.get('Content-Length') or '0')
                if n > 0:
                    self.rfile.read(n)
            except Exception:
                pass
            return self._send(404, b'not found')
        try:
            n = int(self.headers.get('Content-Length') or '0')
            text = self.rfile.read(n).decode('utf-8-sig', 'ignore')
            with DATA_LOCK:
                rows = load_rows()
                changed = 0
                for r in csv.DictReader(io.StringIO(text)):
                    k = (r.get('key') or '').strip()
                    try: dps = float(r.get('dps') or '')
                    except Exception: continue
                    if not k: continue
                    upd = r.get('updatedAt') or ''
                    if dps < 0:  # 墓碑：dps 为负表示删除该队伍
                        old = rows.get(k)
                        if old and (not old.get('updatedAt') or not upd or upd >= old['updatedAt']):
                            del rows[k]
                            changed += 1
                        continue
                    if dps <= 0: continue
                    old = rows.get(k)
                    if old and old.get('updatedAt') and upd and old['updatedAt'] > upd: continue
                    rows[k] = {'key': k, 'members': r.get('members') or k.replace('|','/'), 'dps': dps,
                               'score': r.get('score') or '', 'source': r.get('source') or '', 'updatedAt': upd}
                    changed += 1
                save_rows(rows)
                snapshot = rows_to_bytes(rows)
            self._send(200, snapshot, 'text/csv; charset=utf-8')
        except Exception as e:
            self._send(500, ('error: ' + str(e)).encode('utf-8'))
    def _timed_read_json(self):
        n = int(self.headers.get('Content-Length') or '0')
        text = self.rfile.read(n).decode('utf-8-sig', 'ignore')
        payload = json.loads(text or '{}')
        if not isinstance(payload, dict):
            raise ValueError('payload must be object')
        return payload

    def _handle_timed_post(self, path):
        json_ctype = 'application/json; charset=utf-8'
        def send_json(obj):
            self._send(200, json.dumps(obj, ensure_ascii=False).encode('utf-8'), json_ctype)
        if path == '/api/timed/join':
            try:
                payload = self._timed_read_json()
                m, seat = timed_join(payload.get('clientId'), payload.get('name'), payload.get('avatar'))
                out = timed_public(m, payload.get('clientId'))
                out['seat'] = seat
                if not out.get('side'):
                    out['side'] = seat
                send_json(out)
            except Exception as e:
                self._send(400, ('error: ' + str(e)).encode('utf-8'))
            return
        if path == '/api/timed/cancel':
            try:
                payload = self._timed_read_json()
                cancelled = timed_cancel(payload.get('id'), payload.get('clientId'))
                send_json({'cancelled': bool(cancelled)})
            except Exception as e:
                self._send(400, ('error: ' + str(e)).encode('utf-8'))
            return
        action = None
        for suffix in ('/pref', '/move', '/undo', '/restart', '/finish', '/close'):
            if path.endswith(suffix):
                action = suffix[1:]
                mid = path[len('/api/timed/'):-len(suffix)]
                break
        if action is None or not mid or '/' in mid:
            # 与现有未知 POST 路径一致：先读完 body 再 404，避免 keep-alive 残留
            try:
                n = int(self.headers.get('Content-Length') or '0')
                if n > 0:
                    self.rfile.read(n)
            except Exception:
                pass
            self._send(404, b'not found')
            return
        try:
            payload = self._timed_read_json()
            if action == 'pref':
                m = timed_pref(mid, payload.get('seat'), payload.get('pref'))
                send_json(timed_public(m))
            elif action == 'move':
                m = timed_move(mid, payload.get('side'), payload.get('name'), payload.get('stepIndex'))
                send_json(timed_public(m))
            elif action == 'undo':
                m = timed_undo(mid, payload.get('side'))
                send_json(timed_public(m))
            elif action == 'restart':
                m = timed_restart(mid, payload.get('side'))
                send_json(timed_public(m))
            elif action == 'finish':
                m = timed_finish(mid, payload.get('winner'))
                send_json(timed_public(m))
            elif action == 'close':
                timed_close(mid)
                send_json({'closed': True})
        except Exception as e:
            self._send(400, ('error: ' + str(e)).encode('utf-8'))
    def log_message(self, *a): pass

if __name__ == '__main__':
    os.makedirs(DATA_DIR, exist_ok=True)
    backup_team_scores_now()

    def _cleanup_loop():
        while True:
            try:
                _cleanup_matches()
            except Exception:
                pass
            time.sleep(10)

    threading.Thread(target=_cleanup_loop, daemon=True).start()

    def _timed_worker_loop():
        while True:
            try:
                timed_match_resolve()
            except Exception:
                pass
            time.sleep(0.05)  # 50~100ms 扫描，兜底超时自动落子 + 掉线清理

    threading.Thread(target=_timed_worker_loop, daemon=True).start()
    print('serving on 0.0.0.0:%d, data=%s' % (PORT, CSV_PATH))

    class BPServer(ThreadingHTTPServer):
        daemon_threads = True
        request_queue_size = 128  # 默认 5 在并发连接（如多人同时匹配）时会 ECONNREFUSED

    BPServer(('0.0.0.0', PORT), H).serve_forever()
