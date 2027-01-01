# -*- coding: utf-8 -*-
"""青柠音乐 飞牛 fpk 打包：同步前端产物 → 生成工程 → 签名打包 → 归档旧包。

前置：E:\\Doubao\\music-repo 已用 vite 构建出 dist。
用法：python build_fpk.py
"""
import hashlib
import os
import shutil
import subprocess
import sys

ROOT = r"C:\Users\17338\Desktop\应用\青柠音乐"
SRC_DIST = r"E:\Doubao\music-repo\dist"
SRC_SERVER = os.path.join(ROOT, "app_src", "server.py")
IPTV = r"C:\Users\17338\Desktop\应用\IPTV采集检测工具"
FNPACK = os.path.join(IPTV, "tools", "fnpack.exe")
CERT_DIR = os.path.join(os.environ.get("APPDATA", ""), "fnpack", "certificates")
DEV_KEY = os.path.join(CERT_DIR, "developer.key")
DEV_CRT = os.path.join(CERT_DIR, "developer.crt")

VERSION = "1.0.0"
APPNAME = "qingningmusic"
PORT = 18761

DESC = ("网页版音乐播放器：聚合网易云、QQ、酷狗、酷我、咪咕五个平台的搜索与三平台排行榜，"
        "内置播放队列、歌词滚动、睡眠定时和五套主题，手机电脑浏览器打开即用。")

CHANGELOG = ("1.0.0 首个版本。支持五个平台一起搜歌，一边听一边看歌词；"
             "内置网易云、酷狗、QQ 三个平台的排行榜；"
             "带播放队列、收藏、播放记录、上次播放位置续播；"
             "可以设定时暂停（15/30/45/60/90 分钟或播完这首），五套主题随时切换；"
             "所有数据只存在你本机，不联网上传。")

ARCHS = [("x86", "x86_64", "x86"), ("arm", "aarch64", "arm")]


def manifest(arch, platform):
    lines = [
        "appname               = %s" % APPNAME,
        "micro_app             = true",
        "version               = %s" % VERSION,
        "display_name          = 青柠音乐",
        "desc                  = %s" % DESC,
        "changelog             = %s" % CHANGELOG,
        "arch                  = %s" % arch,
        "platform              = %s" % platform,
        "source                = thirdparty",
        "os_min_version        = 1.1.31",
        "maintainer            = 青柠音乐",
        "maintainer_url        = https://github.com/zzgpy1/qingning-music",
        "distributor           = 青柠音乐",
        "distributor_url       = https://github.com/zzgpy1/qingning-music",
        "desktop_uidir         = ui",
        "desktop_applaunchname = qingningmusic.main",
        "service_port          = %d" % PORT,
        "checkport             = false",
        "",
    ]
    return "\n".join(lines)


def sync_app():
    """把 dist + server.py 同步进 pkg/app/qingningmusic/src。"""
    dst = os.path.join(ROOT, "pkg", "app", APPNAME, "src")
    web = os.path.join(dst, "web")
    if os.path.isdir(web):
        shutil.rmtree(web)
    if not os.path.isfile(os.path.join(SRC_DIST, "index.html")):
        sys.exit("dist 里没有 index.html，先在 music-repo 里跑 vite build")
    shutil.copytree(SRC_DIST, web)
    shutil.copy2(SRC_SERVER, os.path.join(dst, "server.py"))
    n = len(os.listdir(os.path.join(web, "assets")))
    size = sum(os.path.getsize(os.path.join(dp, f))
               for dp, _, fs in os.walk(web) for f in fs)
    print("同步前端：%d 个静态文件，%.2f MB（assets %d 个）" % (
        sum(len(fs) for _, _, fs in os.walk(web)), size / 1048576.0, n))


def build(tag, arch, platform):
    proj = os.path.join(ROOT, "work", "proj_%s" % tag)
    if os.path.isdir(proj):
        shutil.rmtree(proj)
    os.makedirs(proj)
    shutil.copytree(os.path.join(ROOT, "pkg", "app"), os.path.join(proj, "app"))
    for d in ("cmd", "config", "wizard"):
        shutil.copytree(os.path.join(ROOT, "pkg", d), os.path.join(proj, d))
    for f in ("ICON.PNG", "ICON_256.PNG", "LICENSE"):
        src = os.path.join(ROOT, "pkg", f)
        if os.path.exists(src):
            shutil.copy2(src, os.path.join(proj, f))
    with open(os.path.join(proj, "manifest"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write(manifest(arch, platform))

    for f in (DEV_KEY, DEV_CRT):
        if not os.path.exists(f):
            raise SystemExit("缺少签名材料：%s" % f)
    print("== build %s (%s) ==" % (tag, arch))
    res = subprocess.run([FNPACK, "build", "-d", proj, "--key", DEV_KEY, "--cert", DEV_CRT],
                         cwd=ROOT, capture_output=True, text=True,
                         encoding="utf-8", errors="replace")
    print((res.stdout or "").strip())
    if res.returncode != 0:
        print((res.stderr or "").strip())
        raise SystemExit("fnpack build 失败：%s" % tag)

    fpk = os.path.join(ROOT, "%s.fpk" % APPNAME)
    if not os.path.exists(fpk):
        for f in os.listdir(proj):
            if f.endswith(".fpk"):
                fpk = os.path.join(proj, f)
                break
    if not os.path.exists(fpk):
        raise SystemExit("未找到生成的 fpk：%s" % tag)

    check = subprocess.run(["tar", "-tf", fpk], capture_output=True, text=True,
                           encoding="utf-8", errors="replace")
    for need in ("META-INF/signature.json", "META-INF/checksums.json", "META-INF/developer.crt"):
        if need not in (check.stdout or ""):
            raise SystemExit("签名校验失败：%s 缺少 %s" % (tag, need))
    print("signed ok: %s" % tag)

    out_dir = os.path.join(ROOT, "work", "out")
    os.makedirs(out_dir, exist_ok=True)
    target = os.path.join(out_dir, "%s_%s_%s.fpk" % (APPNAME, VERSION, tag))
    shutil.copy2(fpk, target)
    print("fpk: %s  %.1f KB" % (target, os.path.getsize(target) / 1024.0))
    return target


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    sync_app()
    outs = [(tag, build(tag, arch, platform)) for tag, arch, platform in ARCHS]

    archive = os.path.join(ROOT, "旧包归档")
    os.makedirs(archive, exist_ok=True)
    for f in os.listdir(ROOT):
        fp = os.path.join(ROOT, f)
        if os.path.isfile(fp) and (f.endswith(".fpk") or f.startswith("SHA256SUMS")):
            shutil.move(fp, os.path.join(archive, f))
    lines = []
    for tag, path in outs:
        name = os.path.basename(path)
        shutil.copy2(path, os.path.join(ROOT, name))
        lines.append("%s  %s" % (sha256(path), name))
    with open(os.path.join(ROOT, "SHA256SUMS.txt"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
