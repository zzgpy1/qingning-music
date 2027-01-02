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

VERSION = "1.2.2"
APPNAME = "qingningmusic"
PORT = 18761

DESC = ("网页版音乐播放器：聚合网易云、QQ、酷狗、酷我、咪咕五个平台的搜索与三平台排行榜，"
        "内置播放队列、歌词滚动、睡眠定时和五套主题，手机电脑浏览器打开即用。")

CHANGELOG = ("1.2.2 修好多歌点了没声音的问题：取链时不再只看接口是否返回成功，"
             "而是抓回前 1KB 认音频格式，认出是加密文件或错误页的一律换下一条，"
             "不会再出现「加载失败」；QQ、咪咕这两个没有可用音源的平台，"
             "改成按歌名加歌手去网易云、酷我、酷狗找同款，界面会标明正在放哪个平台的同款；"
             "播放失败时改说人话，连着几首放不出来会停下来提示，不再一路狂跳。")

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
