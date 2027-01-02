# -*- coding: utf-8 -*-
"""青柠音乐 Web 服务（fpk 内置）：
  - 托管 dist 静态文件，路由回退到 index.html（SPA）
  - /api/fetch?url=...  只代理音乐平台白名单域名，供前端跨域兜底
  - /api/health         健康检查，供 cmd/main 判断是否就绪
"""
import json
import os
import posixpath
import socketserver
import sys
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(ROOT, "web")
PORT = int(os.environ.get("QN_PORT") or os.environ.get("PORT") or 18761)
DATA_DIR = os.environ.get("QN_DATA") or ROOT

MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".txt": "text/plain; charset=utf-8",
    ".map": "application/json; charset=utf-8",
}

# 只代理音乐平台域名，不做开放代理
ALLOW_HOSTS = [
    "music.163.com",
    "music.126.net",
    "kugou.com",
    "kgimg.com",
    "qq.com",
    "gtimg.cn",
    "kuwo.cn",
    "migu.cn",
    "yy.kxwa.top",
    "bilibili.com",
    "bilivideo.com",
    # 内置「六源合一」音源插件的解析服务（插件内部会逐条尝试这些链路）
    "haitangw.cc",
    "haitangw.net",
    "nianxinxz.com",
    "nxinxz.com",
    "zddyr.top",
    "github.io",
    "buguyy.top",
    "wwwweb.top",
    "oiapi.net",
    "cenguigui.cn",
    "yinyueku.cn",
    "vkeys.cn",
    "aa.cab",
    "flac.music.hi.cn",
    # 汽水音乐（抖音系）与通用音频 CDN
    "traesite.cn",
    "gdstudio.xyz",
    "douyinvod.com",
    "douyin.com",
    "douyinpic.com",
    "snssdk.com",
    "bytedance.com",
    "pstatp.com",
    "zjcdn.com",
    "bytecdn.cn",
    "126.net",
]

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/120.0 Safari/537.36")


def host_allowed(host):
    host = (host or "").lower()
    return any(host == h or host.endswith("." + h) for h in ALLOW_HOSTS)


def parse_headers(val):
    """前端把要转发的请求头以 JSON 串放在 h 参数里。"""
    if not val:
        return None
    try:
        obj = json.loads(val[0])
    except Exception:
        return None
    return obj if isinstance(obj, dict) else None


class Handler(BaseHTTPRequestHandler):
    server_version = "QingningMusic/1.0"

    def log_message(self, fmt, *args):  # 精简日志
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    # ---------- 工具 ----------
    def _send(self, code, body, ctype="text/plain; charset=utf-8", extra=None):
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, obj, code=200):
        self._send(code, json.dumps(obj, ensure_ascii=False), "application/json; charset=utf-8")

    def _proxy(self, target, headers=None, body=None, method="GET"):
        try:
            parsed = urllib.parse.urlsplit(target)
        except Exception:
            self._send(400, "bad url")
            return
        if parsed.scheme not in ("http", "https") or not host_allowed(parsed.hostname):
            self._send(403, "host not allowed")
            return

        hdrs = {"Accept": "*/*"}
        ua = None
        for k, v in (headers or {}).items():
            if not isinstance(k, str) or not isinstance(v, str):
                continue
            kl = k.lower()
            if kl == "user-agent":
                ua = v
                continue
            if kl in ("host", "content-length", "connection", "accept-encoding"):
                continue
            hdrs[k] = v
        hdrs["User-Agent"] = ua or UA

        req = urllib.request.Request(target, data=body, headers=hdrs, method=method)
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                raw = r.read()
                ctype = r.headers.get("Content-Type") or "application/octet-stream"
                extra = {"Cache-Control": "no-store"}
                if "text" in ctype or "json" in ctype:
                    extra["Content-Type"] = ctype + ("; charset=utf-8" if "charset" not in ctype else "")
                self._send(r.status, raw, ctype, extra)
        except urllib.error.HTTPError as e:
            self._send(e.code, "upstream error %s" % e.code)
        except Exception as e:
            self._send(502, "proxy error: %s" % e)

    # ---------- 路由 ----------
    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET,HEAD,POST,OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.end_headers()

    def do_HEAD(self):
        self.do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlsplit(self.path)
        pathname = urllib.parse.unquote(parsed.path)
        if pathname != "/api/fetch":
            self._send(404, "not found")
            return
        qs = urllib.parse.parse_qs(parsed.query)
        target = (qs.get("url") or [""])[0]
        if not target:
            self._send(400, "missing url")
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except Exception:
            length = 0
        body = self.rfile.read(length) if length > 0 else b""
        self._proxy(target, headers=parse_headers(qs.get("h")), body=body, method="POST")

    def do_GET(self):
        parsed = urllib.parse.urlsplit(self.path)
        pathname = urllib.parse.unquote(parsed.path)

        if pathname == "/api/health":
            self._json({"ok": True, "app": "qingningmusic", "web": os.path.isdir(WEB)})
            return
        if pathname == "/api/fetch":
            qs = urllib.parse.parse_qs(parsed.query)
            target = (qs.get("url") or [""])[0]
            if not target:
                self._send(400, "missing url")
                return
            self._proxy(target, headers=parse_headers(qs.get("h")))
            return

        rel = posixpath.normpath(pathname.lstrip("/"))
        if rel in (".", ""):
            rel = "index.html"
        full = os.path.abspath(os.path.join(WEB, rel))
        if not full.startswith(os.path.abspath(WEB)):
            self._send(403, "forbidden")
            return
        if not os.path.isfile(full):
            full = os.path.join(WEB, "index.html")
        if not os.path.isfile(full):
            self._send(404, "not found: web/index.html 缺失，安装不完整")
            return
        try:
            with open(full, "rb") as fh:
                buf = fh.read()
        except Exception as e:
            self._send(500, "read error: %s" % e)
            return
        ext = os.path.splitext(full)[1].lower()
        ctype = MIME.get(ext, "application/octet-stream")
        cache = "no-cache" if ext in (".html", "") else "public, max-age=86400"
        self._send(200, buf, ctype, {"Cache-Control": cache})


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    srv = Server(("0.0.0.0", PORT), Handler)
    print("青柠音乐 Web 服务已启动：0.0.0.0:%d，静态目录 %s" % (PORT, WEB), flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()


if __name__ == "__main__":
    main()
