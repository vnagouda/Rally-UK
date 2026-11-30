"""Checks, small-size previews, README, file list and the arrange script. ASCII only."""
import json
import re
import subprocess
from clay import *
from finalize import ratios, grade

ICON = os.path.join(ASSETS, "icons")
problems = []


def ident(p):
    o = subprocess.run(["identify", "-format", "%w %h %[channels]", p], capture_output=True, text=True).stdout.split()
    return int(o[0]), int(o[1]), o[2]


def expect(rel, w, h, alpha):
    p = os.path.join(PK, rel)
    if not os.path.exists(p):
        problems.append("missing " + rel)
        return
    W, H, ch = ident(p)
    has_alpha = "a" in ch.lower().replace("gray", "")
    if (W, H) != (w, h):
        problems.append("%s is %dx%d, expected %dx%d" % (rel, W, H, w, h))
    if alpha is not None and has_alpha != alpha:
        problems.append("%s alpha=%s expected %s (%s)" % (rel, has_alpha, alpha, ch))


A = "apps/mobile/assets/"
for rel, w, h, al in [
    (A + "icons/ios/icon-1024.png", 1024, 1024, False), (A + "icons/ios/icon-1024-dark.png", 1024, 1024, False),
    (A + "icons/ios/icon-1024-tinted.png", 1024, 1024, False), (A + "icons/ios/apple-touch-icon-180.png", 180, 180, False),
    (A + "icons/android/adaptive-foreground.png", 1024, 1024, True), (A + "icons/android/adaptive-background.png", 1024, 1024, False),
    (A + "icons/android/adaptive-monochrome.png", 1024, 1024, True), (A + "icons/android/notification-icon-96.png", 96, 96, True),
    (A + "icons/store/app-store-icon-1024.png", 1024, 1024, False), (A + "icons/store/play-store-icon-512.png", 512, 512, False),
    (A + "icons/store/play-feature-graphic-1024x500.png", 1024, 500, False),
    (A + "splash/splash-light.png", 1284, 2778, None), (A + "splash/splash-dark.png", 1284, 2778, None),
    (A + "splash/splash-icon-light.png", 1024, 1024, True), (A + "splash/splash-icon-dark.png", 1024, 1024, True),
    ("marketing/social/og-share-1200x630.png", 1200, 630, False), ("marketing/social/banner-1500x500.png", 1500, 500, False),
    ("marketing/social/post-square-1080.png", 1080, 1080, False), ("marketing/social/story-1080x1920.png", 1080, 1920, False),
    ("marketing/in-app/push-banner-512.png", 512, 512, False), ("marketing/email/email-header-600x200.png", 1200, 400, False),
    ("marketing/store-screenshots/iphone-6.9/iphone-6.9-frame-1-book-a-court.png", 1290, 2796, False),
    ("marketing/store-screenshots/iphone-6.5/iphone-6.5-frame-1-book-a-court.png", 1242, 2688, False),
    ("marketing/store-screenshots/ipad-13/ipad-13-frame-1-book-a-court.png", 2064, 2752, False),
    ("marketing/store-screenshots/android-phone/android-phone-frame-1-book-a-court.png", 1080, 1920, False)]:
    expect(rel, w, h, al)

# adaptive foreground must sit inside the 66 percent safe zone
o = subprocess.run(["convert", os.path.join(ICON, "android/adaptive-foreground.png"), "-alpha", "extract", "-threshold", "35%", "-trim", "-format", "%w %h %X %Y", "info:"],
                   capture_output=True, text=True).stdout.replace("+", " ").split()
w, h, x, y = [int(v) for v in o[:4]]
safe0, safe1 = 1024 * 0.17, 1024 * 0.83
if x < safe0 or y < safe0 or x + w > safe1 or y + h > safe1:
    problems.append("adaptive foreground artwork %s outside safe zone" % o)
print("adaptive foreground bbox", x, y, x + w, y + h, "safe", int(safe0), int(safe1))

# notification icon must be pure white
o = subprocess.run(["convert", os.path.join(ICON, "android/notification-icon-96.png"), "-alpha", "off", "-format", "%[fx:minima]", "info:"], capture_output=True, text=True).stdout
print("notification icon min channel value (1 means pure white):", o)

# remove duplicate source, then text checks
dup = os.path.join(SRCDIR, "icons", "favicon.svg")
if os.path.exists(dup):
    os.remove(dup)
names, n_files = {}, 0
for root, _, files in os.walk(PK):
    for f in files:
        p = os.path.join(root, f)
        rel = os.path.relpath(p, PK)
        if f in ("FILES.txt", "arrange.bat", "BRAND-README.md"):
            continue
        n_files += 1
        names.setdefault(f, []).append(rel)
        if f.rsplit(".", 1)[-1] in ("svg", "ts", "tsx", "json", "js", "md", "txt", "bat"):
            data = open(p, "rb").read()
            try:
                data.decode("ascii")
            except UnicodeDecodeError:
                problems.append("non-ASCII in " + rel)
            txt_ = data.decode("ascii", "replace")
            if re.search(r"TODO|lorem ipsum", txt_, re.I):
                problems.append("placeholder text in " + rel)
            if f.endswith(".svg") and re.search(r"<image|<foreignObject|<text|font-family", txt_):
                problems.append("raster, text or font dependency in " + rel)
            if f.endswith(".json"):
                try:
                    json.loads(txt_)
                except ValueError as e:
                    problems.append("bad JSON %s: %s" % (rel, e))
for f, rels in names.items():
    if len(rels) > 1:
        problems.append("duplicate file name %s: %s" % (f, rels))

# small-size preview
def cell(src, size, bgc):
    return ["(", src, "-resize", "%dx%d" % (size, size), "-background", bgc, "-gravity", "center", "-extent", "%dx130" % max(size + 40, 70), ")"]
row = []
for bgc in ("#FFFFFF", "#1E293B"):
    r = []
    for s in (120, 48, 29, 16):
        r += cell(os.path.join(ICON, "ios/icon-1024.png"), s, bgc)
    for s in (120, 48, 29):
        r += cell(os.path.join(ICON, "ios/icon-1024-dark.png"), s, bgc)
    for s in (48, 24):
        r += cell(os.path.join(ICON, "android/notification-icon-96.png"), s, "#334155")
    for s in (48, 32, 16):
        r += cell(os.path.join(ICON, "web/favicon-%d.png" % (48 if s == 48 else s)), s, bgc)
    out = os.path.join(ROOT, "out", "test", "small-%s.png" % bgc[1:])
    subprocess.run(["convert"] + r + ["+append", out], check=True)
    row.append(out)
subprocess.run(["convert"] + row + ["-append", os.path.join(PREV, "icon-small-sizes.png")], check=True)

# file list + arrange script
rels = sorted(os.path.relpath(os.path.join(r, f), PK) for r, _, fs in os.walk(PK) for f in fs if f not in ("FILES.txt", "arrange.bat"))
if "BRAND-README.md" not in rels:
    rels.append("BRAND-README.md")
write(os.path.join(PK, "FILES.txt"), "\n".join(sorted(rels)) + "\n")
bat = ["@echo off", "rem Sorts the downloaded Rally brand files into their folders.", "rem Put this script in the folder that holds all the downloaded files, then run it.", "setlocal"]
for r in sorted(rels):
    d, f = os.path.split(r)
    if not d:
        continue
    dw = d.replace("/", "\\")
    bat.append('if exist "%s" ( if not exist "%s" mkdir "%s" ) & if exist "%s" move /Y "%s" "%s\\" >nul' % (f, dw, dw, f, f, dw))
bat += ["echo Done. Copy the apps folder over your project, merging with the existing apps folder.", "endlocal", ""]
write(os.path.join(PK, "arrange.bat"), "\r\n".join(bat))

# folder summary
tree = {}
for r in rels:
    d = os.path.dirname(r) or "."
    tree[d] = tree.get(d, 0) + 1
summary = "\n".join("%-62s %3d files" % (d + "/", n) for d, n in sorted(tree.items()))
write(os.path.join(ROOT, "out", "test", "tree.txt"), summary)
write(os.path.join(ROOT, "out", "test", "ratios.md"), "\n".join("- %s: %.2f:1, %s" % (a, b, grade(b)) for a, b in ratios()))
print("files:", len(rels))
print("PROBLEMS:", len(problems))
for p in problems[:40]:
    print("  ", p)
