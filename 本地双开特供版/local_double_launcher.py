#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""猫娘BP 模拟器 — 限时 PVP 本地双开特供版启动器

只监听 127.0.0.1：
  * 127.0.0.1:18290  本地限时 PVP 服务（/api/timed/* 等）
  * 127.0.0.1:18291  本地页面静态站点（同一 origin 打开两个窗口，分别带 ?local_player=1 / 2）
两个窗口共享同一个浏览器 localStorage，但特供版 app 用 URL 参数/sessionStorage 区分 clientId 与昵称，
所以可以像两台设备一样自动匹配并打「PVP（计时版）」，全程不访问外网/生产服务器。

用法：
  start_local_double.bat                 # 启动并自动尝试打开两个窗口
  python local_double_launcher.py --no-open
  stop_local_double.bat                  # 停止
"""
import argparse
import importlib.util
import json
import os
import platform
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
APP_DIR = BASE_DIR / 'app'
SERVER_PY = BASE_DIR / 'server' / 'team_scores_server.py'
DATA_DIR = BASE_DIR / 'data'
TMP_DIR = BASE_DIR / 'tmp'
RUN_DIR = BASE_DIR / 'run'
LOG_DIR = BASE_DIR / 'logs'
PID_FILE = RUN_DIR / 'local_double.pid'
INFO_FILE = RUN_DIR / 'local_double.json'
LOG_FILE = LOG_DIR / 'launcher.log'

APP_HTML = 'bp模拟.html'
API_PORT = 18290
STATIC_PORT = 18291
DEFAULT_TURN_MS = 60000
DEFAULT_GRACE_MS = 1000
DEFAULT_TTL_SEC = 180
DEFAULT_WORKER_MS = 50

_status_lock = threading.Lock()


def log(msg):
    line = '[%s] %s' % (time.strftime('%H:%M:%S'), msg)
    with _status_lock:
        try:
            print(line, flush=True)
        except Exception:
            pass
        try:
            LOG_DIR.mkdir(parents=True, exist_ok=True)
            with open(LOG_FILE, 'a', encoding='utf-8') as f:
                f.write(line + '\n')
        except Exception:
            pass


def env_number(name, default):
    raw = os.environ.get(name, '').strip()
    if not raw:
        return default
    try:
        return float(raw)
    except Exception:
        return default


def port_in_use(port):
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        s.settimeout(0.3)
        return s.connect_ex(('127.0.0.1', port)) == 0
    except Exception:
        return False
    finally:
        try:
            s.close()
        except Exception:
            pass


def wait_http_ok(url, timeout=8.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.0) as res:
                if res.status == 200:
                    return True
        except Exception:
            pass
        time.sleep(0.1)
    return False


class StaticHandler(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    app_root = str(APP_DIR)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=self.app_root, **kwargs)

    def do_GET(self):
        path_only = self.path.split('?', 1)[0]
        if path_only in ('/', '/index.html'):
            loc = '/' + urllib.parse.quote(APP_HTML)
            if '?' in self.path:
                loc += '?' + self.path.split('?', 1)[1]
            self.send_response(302)
            self.send_header('Location', loc)
            self.send_header('Content-Length', '0')
            self.end_headers()
            return
        super().do_GET()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Local-Double-Build', 'timed-pvp')
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


class StaticServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def load_server_module(turn_ms, grace_ms, ttl_sec):
    if not SERVER_PY.is_file():
        raise RuntimeError('缺少服务端副本: %s' % SERVER_PY)
    os.environ['BP_DATA_DIR'] = str(DATA_DIR)
    os.environ['BP_PORT'] = str(API_PORT)
    os.environ['TEMP'] = str(TMP_DIR)
    os.environ['TMP'] = str(TMP_DIR)
    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location('local_double_team_scores_server', str(SERVER_PY))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    mod.TIMED_TURN_MS = turn_ms
    mod.TIMED_GRACE_MS = grace_ms
    mod.TIMED_TTL_SEC = ttl_sec
    return mod


def _win_proc_cmdline(pid):
    try:
        out = subprocess.check_output(
            ['powershell', '-NoProfile', '-Command',
             "(Get-CimInstance Win32_Process -Filter 'ProcessId=%d').CommandLine" % pid],
            stderr=subprocess.DEVNULL, timeout=8)
        return out.decode('utf-8', 'ignore').strip()
    except Exception:
        return ''


def _listening_pids(ports):
    pids = set()
    try:
        out = subprocess.check_output(['netstat', '-ano'], stderr=subprocess.DEVNULL, timeout=8)
        text = out.decode('utf-8', 'ignore')
    except Exception:
        return pids
    for line in text.splitlines():
        parts = line.split()
        if len(parts) < 5:
            continue
        if parts[0].upper() != 'TCP' or parts[3].upper() != 'LISTENING':
            continue
        local = parts[1]
        for p in ports:
            if local.endswith(':%d' % p):
                try:
                    pids.add(int(parts[4]))
                except Exception:
                    pass
    return pids


def _kill_tree(pid):
    if platform.system() == 'Windows':
        subprocess.run(['taskkill', '/PID', str(pid), '/T', '/F'],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    else:
        try:
            os.kill(pid, signal.SIGTERM)
        except Exception:
            pass


def stop_servers():
    all_ports = (API_PORT, STATIC_PORT)
    candidates = set()
    if PID_FILE.exists():
        try:
            pid = int(PID_FILE.read_text(encoding='utf-8').strip())
            if pid > 0:
                if platform.system() == 'Windows':
                    cmdline = _win_proc_cmdline(pid)
                    if 'local_double_launcher' in cmdline:
                        candidates.add(pid)
                else:
                    candidates.add(pid)
        except Exception:
            pass
    for pid in _listening_pids(all_ports):
        if platform.system() == 'Windows':
            if 'local_double_launcher' in _win_proc_cmdline(pid):
                candidates.add(pid)
        else:
            candidates.add(pid)
    if not candidates:
        print('本地双开服务未在运行（端口 %s 未被本特供版占用）。' % ', '.join(str(p) for p in all_ports))
        for f in (PID_FILE, INFO_FILE):
            try:
                if f.exists():
                    f.unlink()
            except Exception:
                pass
        return 0
    for pid in sorted(candidates):
        print('正在停止本地双开服务 PID=%d ...' % pid)
        _kill_tree(pid)
    deadline = time.time() + 5
    while time.time() < deadline:
        if not any(port_in_use(p) for p in all_ports):
            break
        time.sleep(0.1)
    for f in (PID_FILE, INFO_FILE):
        try:
            if f.exists():
                f.unlink()
        except Exception:
            pass
    still = [p for p in all_ports if port_in_use(p)]
    if still:
        print('停止后端口仍被占用: %s' % ', '.join(str(p) for p in still))
        return 1
    print('本地双开服务已停止（端口 %s 已释放）。' % ', '.join(str(p) for p in all_ports))
    return 0


def open_two_windows(urls):
    """尽量打开两个独立浏览器窗口；找不到浏览器时回退默认浏览器打开 URL。"""
    exe = None
    candidates = []
    for env_name in ('ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA'):
        base = os.environ.get(env_name)
        if not base:
            continue
        candidates.extend([
            os.path.join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'),
            os.path.join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        ])
    for p in candidates:
        if os.path.isfile(p):
            exe = p
            break
    if not exe:
        exe = shutil.which('msedge') or shutil.which('chrome')
    if exe:
        for u in urls:
            try:
                subprocess.Popen([exe, '--new-window', u],
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                time.sleep(0.5)
            except Exception:
                webbrowser.open_new(u)
        return
    for u in urls:
        try:
            webbrowser.open_new(u)
        except Exception:
            pass
        time.sleep(0.4)


def parse_args(argv):
    ap = argparse.ArgumentParser(description='本地双开限时 PVP 特供版启动器')
    ap.add_argument('--turn-ms', type=float, default=None, help='每步限时毫秒，默认 60000')
    ap.add_argument('--grace-ms', type=float, default=None, help='手动宽限毫秒，默认 1000')
    ap.add_argument('--ttl-sec', type=float, default=None, help='掉线 TTL 秒，默认 180')
    ap.add_argument('--worker-ms', type=float, default=None, help='后台扫描间隔毫秒，默认 50')
    ap.add_argument('--open', action='store_true', help='启动后打开两个窗口')
    ap.add_argument('--no-open', action='store_true', help='不打开浏览器')
    ap.add_argument('--stop', action='store_true', help='停止已启动的本地双开服务')
    return ap.parse_args(argv)


def main(argv=None):
    args = parse_args(sys.argv[1:] if argv is None else argv)
    if args.stop:
        return stop_servers()
    for d in (DATA_DIR, TMP_DIR, RUN_DIR, LOG_DIR):
        d.mkdir(parents=True, exist_ok=True)
    if not (APP_DIR / APP_HTML).is_file():
        print('[ERROR] 缺少应用页面: %s' % (APP_DIR / APP_HTML))
        return 1

    turn_ms = args.turn_ms if args.turn_ms is not None else env_number('LOCAL_DOUBLE_TURN_MS', DEFAULT_TURN_MS)
    grace_ms = args.grace_ms if args.grace_ms is not None else env_number('LOCAL_DOUBLE_GRACE_MS', DEFAULT_GRACE_MS)
    ttl_sec = args.ttl_sec if args.ttl_sec is not None else env_number('LOCAL_DOUBLE_TTL_SEC', DEFAULT_TTL_SEC)
    worker_ms = args.worker_ms if args.worker_ms is not None else env_number('LOCAL_DOUBLE_WORKER_MS', DEFAULT_WORKER_MS)
    if turn_ms <= 0 or grace_ms < 0 or ttl_sec <= 0 or worker_ms <= 0:
        print('[ERROR] turn-ms/ttl-sec/worker-ms 必须为正数，grace-ms 不能为负数')
        return 1

    all_ports = (API_PORT, STATIC_PORT)
    busy = [p for p in all_ports if port_in_use(p)]
    if busy:
        print('[ERROR] 端口被占用: %s（请先运行 stop_local_double.bat 或关闭占用程序）' % ', '.join(str(p) for p in busy))
        return 1

    mod = load_server_module(turn_ms, grace_ms, ttl_sec)
    api_server = None
    static_server = None
    worker_stop = threading.Event()

    def timed_worker_loop():
        while not worker_stop.is_set():
            try:
                mod.timed_match_resolve()
            except Exception:
                pass
            time.sleep(worker_ms / 1000.0)

    base_ui = 'http://127.0.0.1:%d/%s' % (STATIC_PORT, urllib.parse.quote(APP_HTML))
    urls = [base_ui + '?local_player=1', base_ui + '?local_player=2']
    try:
        api_cls = getattr(mod, 'ThreadingHTTPServer', ThreadingHTTPServer)
        api_server = api_cls(('127.0.0.1', API_PORT), mod.H)
        threading.Thread(target=api_server.serve_forever, name='local-double-api', daemon=True).start()
        static_server = StaticServer(('127.0.0.1', STATIC_PORT), StaticHandler)
        threading.Thread(target=static_server.serve_forever, name='local-double-static', daemon=True).start()
        threading.Thread(target=timed_worker_loop, name='local-double-worker', daemon=True).start()

        PID_FILE.write_text(str(os.getpid()), encoding='utf-8')
        info = {
            'pid': os.getpid(),
            'apiPort': API_PORT,
            'staticPort': STATIC_PORT,
            'urls': urls,
            'dataDir': str(DATA_DIR),
            'tmpDir': str(TMP_DIR),
            'timedTurnMs': turn_ms,
            'timedGraceMs': grace_ms,
            'timedTtlSec': ttl_sec,
            'timedWorkerMs': worker_ms,
            'startedAt': time.strftime('%Y-%m-%d %H:%M:%S'),
        }
        INFO_FILE.write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding='utf-8')

        if not wait_http_ok('http://127.0.0.1:%d/health' % API_PORT):
            raise RuntimeError('本地服务健康检查失败')
        if not wait_http_ok(urls[0], timeout=5.0):
            raise RuntimeError('本地静态站点健康检查失败')

        log('本地双开限时 PVP 特供版已启动（PID=%d）' % os.getpid())
        log('本地服务 API : http://127.0.0.1:%d  (仅本机，数据目录 %s)' % (API_PORT, DATA_DIR))
        log('玩家 1 页面  : %s' % urls[0])
        log('玩家 2 页面  : %s' % urls[1])
        log('每步限时 %g ms / 宽限 %g ms / 掉线 TTL %g s' % (turn_ms, grace_ms, ttl_sec))
        log('使用方式：两个窗口都选「PVP（计时版）」→ 都点「开始限时 PVP」自动匹配即可；按 Ctrl+C 或运行 stop_local_double.bat 停止。')

        if args.open and not args.no_open:
            open_two_windows(urls)

        while True:
            time.sleep(0.5)
    except KeyboardInterrupt:
        log('收到 Ctrl+C，正在停止...')
        return 0
    except Exception as e:
        print('[ERROR] 启动失败: %s' % e)
        return 1
    finally:
        worker_stop.set()
        try:
            if static_server is not None:
                static_server.shutdown()
                static_server.server_close()
        except Exception:
            pass
        try:
            if api_server is not None:
                api_server.shutdown()
                api_server.server_close()
        except Exception:
            pass
        try:
            if PID_FILE.exists() and PID_FILE.read_text(encoding='utf-8').strip() == str(os.getpid()):
                PID_FILE.unlink()
        except Exception:
            pass
        try:
            if INFO_FILE.exists():
                INFO_FILE.unlink()
        except Exception:
            pass


if __name__ == '__main__':
    sys.exit(main())
