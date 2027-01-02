# -*- coding: utf-8 -*-
"""
从 resources/icon.png（青柠绿圆角方块 + 白色音符）生成全平台图标。

产出：
  resources/android/mipmap-*/ic_launcher.png        方形图标（四角透明）
  resources/android/mipmap-*/ic_launcher_round.png  圆形图标
  resources/android/mipmap-*/ic_launcher_foreground.png  自适应图标前景（中心 66%）
  resources/android/mipmap-anydpi-v26/*.xml         自适应图标声明
  resources/android/values/ic_launcher_background.xml
  public/favicon.png / public/apple-touch-icon.png / public/favicon.ico
  resources/icon-512.png
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(r"E:\Doubao\music-repo")
SRC = ROOT / "resources" / "icon.png"

GREEN = (140, 198, 63)  # 青柠绿，自适应图标背景色

LAUNCHER_DP = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
FG_DP = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}


def load_square() -> Image.Image:
    """裁掉源图四周黑边，得到正方形绿底图标（RGBA）。"""
    im = Image.open(SRC).convert("RGBA")
    # 找非黑区域
    px = im.load()
    w, h = im.size
    minx, miny, maxx, maxy = w, h, 0, 0
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            r, g, b, a = px[x, y]
            if a > 20 and (r + g + b) > 90:
                if x < minx:
                    minx = x
                if x > maxx:
                    maxx = x
                if y < miny:
                    miny = y
                if y > maxy:
                    maxy = y
    if maxx <= minx or maxy <= miny:
        raise SystemExit("源图里没找到绿色区域")
    side = max(maxx - minx, maxy - miny) + 2
    cx, cy = (minx + maxx) // 2, (miny + maxy) // 2
    box = (cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2)
    im = im.crop(box).resize((1024, 1024), Image.LANCZOS)

    # 圆角外的黑底刷成透明：从四角往里做泛洪，只吃掉连通的暗区
    for corner in [(0, 0), (1023, 0), (0, 1023), (1023, 1023)]:
        ImageDraw.floodfill(im, corner, (0, 0, 0, 0), thresh=60)

    # 边缘残留的半透明暗像素也压掉，避免小尺寸发灰
    data = []
    for r, g, b, a in im.getdata():
        if a and (r + g + b) < 70:
            a = 0
        data.append((r, g, b, a))
    im.putdata(data)
    return im


def round_mask(size: int) -> Image.Image:
    m = Image.new("L", (size * 4, size * 4), 0)
    d = ImageDraw.Draw(m)
    d.ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    return m.resize((size, size), Image.LANCZOS)


def to_round(im: Image.Image) -> Image.Image:
    out = im.copy()
    out.putalpha(Image.composite(out.getchannel("A"), Image.new("L", im.size, 0), round_mask(im.size[0])))
    return out


def foreground(im: Image.Image) -> Image.Image:
    """自适应图标前景：内容缩到 66% 居中，四周透明。"""
    canvas = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    inner = int(1024 * 0.66)
    small = im.resize((inner, inner), Image.LANCZOS)
    off = (1024 - inner) // 2
    canvas.paste(small, (off, off), small)
    return canvas


def main():
    base = load_square()
    and_root = ROOT / "resources" / "android"
    for d, size in LAUNCHER_DP.items():
        dst = and_root / f"mipmap-{d}"
        dst.mkdir(parents=True, exist_ok=True)
        sq = base.resize((size, size), Image.LANCZOS)
        sq.save(dst / "ic_launcher.png", optimize=True)
        to_round(base).resize((size, size), Image.LANCZOS).save(dst / "ic_launcher_round.png", optimize=True)
        fg_size = FG_DP[d]
        foreground(base).resize((fg_size, fg_size), Image.LANCZOS).save(
            dst / "ic_launcher_foreground.png", optimize=True
        )
        print(f"mipmap-{d}: launcher {size}px, foreground {fg_size}px")

    # 自适应图标声明
    anydpi = and_root / "mipmap-anydpi-v26"
    anydpi.mkdir(parents=True, exist_ok=True)
    for name in ("ic_launcher", "ic_launcher_round"):
        (anydpi / f"{name}.xml").write_text(
            '<?xml version="1.0" encoding="utf-8"?>\n'
            '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
            '  <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
            '  <background android:drawable="@color/ic_launcher_background"/>\n'
            "</adaptive-icon>\n",
            encoding="utf-8",
        )
    values = and_root / "values"
    values.mkdir(parents=True, exist_ok=True)
    (values / "ic_launcher_background.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<resources>\n"
        f'  <color name="ic_launcher_background">#{GREEN[0]:02X}{GREEN[1]:02X}{GREEN[2]:02X}</color>\n'
        "</resources>\n",
        encoding="utf-8",
    )

    # 网页与 PWA
    pub = ROOT / "public"
    pub.mkdir(exist_ok=True)
    base.resize((64, 64), Image.LANCZOS).save(pub / "favicon.png", optimize=True)
    base.resize((180, 180), Image.LANCZOS).save(pub / "apple-touch-icon.png", optimize=True)
    base.save(
        pub / "favicon.ico",
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    base.resize((512, 512), Image.LANCZOS).save(ROOT / "resources" / "icon-512.png", optimize=True)
    print("web: favicon.png / apple-touch-icon.png / favicon.ico / icon-512.png 完成")


if __name__ == "__main__":
    main()
