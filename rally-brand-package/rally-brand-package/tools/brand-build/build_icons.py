from lib import *
import subprocess, shutil

PK = os.path.join(ROOT, "out", "rally-brand-package")
A = os.path.join(PK, "apps", "mobile", "assets")
SRC = os.path.join(PK, "svg-source", "icons")


def opaque(png):
    subprocess.run(["convert", png, "-background", "#000000", "-alpha", "off", png], check=True)


def full_icon(name, bg1, bg2, mode="light", mono=False, black=False):
    defs = bg_gradient("bg", bg1, bg2)
    if mono:
        m, body = shuttle_mono("#FFFFFF", cx=504, cy=520, scale=1.25)
        defs += m
        art = body
        bgrect = '<rect width="1024" height="1024" fill="#000000"/>'
    else:
        defs += shuttle_defs("a", mode)
        art = shuttle_placed("a")
        bgrect = '<rect width="1024" height="1024" fill="url(#bg)"/><rect width="1024" height="1024" fill="url(#bgglow)"/>'
    svg = svg_wrap(1024, 1024, bgrect + art, defs)
    write(os.path.join(SRC, name + ".svg"), svg)
    return os.path.join(SRC, name + ".svg")


# ---------------- iOS (full bleed square, no alpha, no pre-rounded corners)
s = full_icon("icon-ios-light", "#25C2B3", "#0A766C")
render(s, os.path.join(A, "icons/ios/icon-1024.png"), 1024); opaque(os.path.join(A, "icons/ios/icon-1024.png"))
s = full_icon("icon-ios-dark", "#124A44", "#04211E", mode="dark")
render(s, os.path.join(A, "icons/ios/icon-1024-dark.png"), 1024); opaque(os.path.join(A, "icons/ios/icon-1024-dark.png"))
s = full_icon("icon-ios-tinted", "#000000", "#000000", mono=True)
render(s, os.path.join(A, "icons/ios/icon-1024-tinted.png"), 1024); opaque(os.path.join(A, "icons/ios/icon-1024-tinted.png"))
render(os.path.join(SRC, "icon-ios-light.svg"), os.path.join(A, "icons/ios/apple-touch-icon-180.png"), 180)
opaque(os.path.join(A, "icons/ios/apple-touch-icon-180.png"))

# ---------------- Android adaptive
defs = shuttle_defs("f", "light")
fg = svg_wrap(1024, 1024, shuttle_placed("f", cx=512, cy=512, scale=0.98), defs)
write(os.path.join(SRC, "android-adaptive-foreground.svg"), fg)
render(os.path.join(SRC, "android-adaptive-foreground.svg"), os.path.join(A, "icons/android/adaptive-foreground.png"), 1024)

bgd = bg_gradient("bg", "#25C2B3", "#0A766C")
bgs = svg_wrap(1024, 1024, '<rect width="1024" height="1024" fill="url(#bg)"/><rect width="1024" height="1024" fill="url(#bgglow)"/>', bgd)
write(os.path.join(SRC, "android-adaptive-background.svg"), bgs)
render(os.path.join(SRC, "android-adaptive-background.svg"), os.path.join(A, "icons/android/adaptive-background.png"), 1024)
opaque(os.path.join(A, "icons/android/adaptive-background.png"))

m, body = shuttle_mono("#000000", cx=512, cy=512, scale=1.12)
mono = svg_wrap(1024, 1024, body, m)
write(os.path.join(SRC, "android-adaptive-monochrome.svg"), mono)
render(os.path.join(SRC, "android-adaptive-monochrome.svg"), os.path.join(A, "icons/android/adaptive-monochrome.png"), 1024)

m, body = shuttle_mono("#FFFFFF", cx=512, cy=512, scale=1.55, p="n")
note = svg_wrap(1024, 1024, body, m)
write(os.path.join(SRC, "android-notification-icon.svg"), note)
render(os.path.join(SRC, "android-notification-icon.svg"), os.path.join(A, "icons/android/notification-icon-96.png"), 96)

# preview of how Android masks crop the adaptive icon (circle, squircle, rounded square)
prev = ['<rect width="1500" height="520" fill="#F1F5F9"/>']
dd = shuttle_defs("pv", "light") + bg_gradient("pbg", "#25C2B3", "#0A766C")
for i, (shape, label) in enumerate([("circle", "Circle"), ("squircle", "Squircle"), ("rounded", "Rounded square")]):
    x0 = 60 + i * 480
    if shape == "circle":
        clip = '<circle cx="256" cy="256" r="256"/>'
    elif shape == "squircle":
        clip = '<rect width="512" height="512" rx="190"/>'
    else:
        clip = '<rect width="512" height="512" rx="110"/>'
    dd += '<clipPath id="c%d">%s</clipPath>' % (i, clip)
    prev.append('<g transform="translate(%d 4) scale(0.92)"><g clip-path="url(#c%d)"><g transform="scale(0.5)">'
                '<rect width="1024" height="1024" fill="url(#pbg)"/><rect width="1024" height="1024" fill="url(#pbgglow)"/>%s'
                '</g></g></g>' % (x0, i, shuttle_placed("pv", cx=512, cy=512, scale=0.98)))
write(os.path.join(SRC, "android-mask-preview.svg"), svg_wrap(1500, 520, "".join(prev), dd))
render(os.path.join(SRC, "android-mask-preview.svg"), os.path.join(PK, "previews/android-mask-shapes.png"), 1500)

# ---------------- Stores
render(os.path.join(SRC, "icon-ios-light.svg"), os.path.join(A, "icons/store/play-store-icon-512.png"), 512)
opaque(os.path.join(A, "icons/store/play-store-icon-512.png"))
shutil.copy(os.path.join(A, "icons/ios/icon-1024.png"), os.path.join(A, "icons/store/app-store-icon-1024.png"))

# ---------------- Web favicon (rounded square, simplified)
fd = bg_gradient("bg", "#25C2B3", "#0A766C") + shuttle_defs("w", "light")
fav = svg_wrap(1024, 1024, '<rect width="1024" height="1024" rx="230" fill="url(#bg)"/>'
               '<rect width="1024" height="1024" rx="230" fill="url(#bgglow)"/>' + shuttle_placed("w", cx=504, cy=520, scale=1.3, trail=False), fd)
write(os.path.join(SRC, "favicon.svg"), fav)
for n in (16, 32, 48, 64, 192, 512):
    render(os.path.join(SRC, "favicon.svg"), os.path.join(A, "icons/web/favicon-%d.png" % n), n)
shutil.copy(os.path.join(A, "icons/web/favicon-48.png"), os.path.join(A, "icons/web/favicon.png"))
shutil.copy(os.path.join(SRC, "favicon.svg"), os.path.join(A, "icons/web/favicon.svg"))
subprocess.run(["convert", os.path.join(A, "icons/web/favicon-16.png"), os.path.join(A, "icons/web/favicon-32.png"),
                os.path.join(A, "icons/web/favicon-48.png"), os.path.join(A, "icons/web/favicon.ico")], check=True)

# ---------------- Concepts
def rounded(svgbody, defs, idx, label):
    return svgbody

cdefs = ""
# A
cdefs += bg_gradient("bgA", "#25C2B3", "#0A766C") + shuttle_defs("ca", "light")
A_art = ('<g clip-path="url(#clipA)"><rect width="1024" height="1024" fill="url(#bgA)"/>'
         '<rect width="1024" height="1024" fill="url(#bgAglow)"/>' + shuttle_placed("ca") + '</g>')
# B (coral, teal cork, court lines)
cdefs += bg_gradient("bgB", "#FF8F7B", "#E0503B")
dB = shuttle_defs("cb").replace("#FFB3A4", "#7FE0D5").replace("#FF6F59", "#0F9D8F").replace("#D9442F", "#075F57")
cdefs += dB
courtlines = ('<g fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="10">'
              '<rect x="130" y="130" width="764" height="764" rx="24"/><line x1="130" y1="512" x2="894" y2="512"/>'
              '<line x1="512" y1="130" x2="512" y2="320"/><line x1="512" y1="704" x2="512" y2="894"/>'
              '<line x1="130" y1="320" x2="894" y2="320"/><line x1="130" y1="704" x2="894" y2="704"/></g>')
sB = shuttle_placed("cb").replace('stroke="#FF6F59"', 'stroke="#0F9D8F"')
B_art = ('<g clip-path="url(#clipA)"><rect width="1024" height="1024" fill="url(#bgB)"/>'
         '<rect width="1024" height="1024" fill="url(#bgBglow)"/>' + courtlines + sB + '</g>')
# C (R monogram)
pR, wR, cR = text_path("R", "display", 820, 0)
cdefs += ('<linearGradient id="rg" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0%" stop-color="#3FD0C2"/>'
          '<stop offset="55%" stop-color="#0F9D8F"/><stop offset="100%" stop-color="#086B62"/></linearGradient>'
          '<radialGradient id="rc" cx="0.34" cy="0.28" r="0.85"><stop offset="0%" stop-color="#FFB3A4"/>'
          '<stop offset="45%" stop-color="#FF6F59"/><stop offset="100%" stop-color="#D9442F"/></radialGradient>'
          '<filter id="rd" x="-30%" y="-30%" width="170%" height="170%"><feGaussianBlur in="SourceAlpha" stdDeviation="14"/>'
          '<feOffset dx="4" dy="18" result="b"/><feFlood flood-color="#032B27" flood-opacity="0.35"/>'
          '<feComposite in2="b" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>')
rx = 512 - wR / 2 - 30
C_art = ('<g clip-path="url(#clipA)"><rect width="1024" height="1024" fill="#FBF7F0"/>'
         '<g filter="url(#rd)"><path d="%s" transform="translate(%f 770)" fill="url(#rg)"/>'
         '<circle cx="%f" cy="262" r="62" fill="url(#rc)"/></g></g>' % (pR, rx, rx + wR + 20))
cdefs += '<clipPath id="clipA"><rect width="1024" height="1024" rx="230"/></clipPath>'

sheet = ['<rect width="3300" height="1240" fill="#F1F5F9"/>']
labels = [("A  Clay shuttle (recommended)", A_art), ("B  Court lines, inverse palette", B_art), ("C  R monogram", C_art)]
for i, (lab, art) in enumerate(labels):
    x = 90 + i * 1070
    sheet.append('<g transform="translate(%d 110) scale(0.9)">%s</g>' % (x, art))
    lp, lw, _ = text_path(lab, "bodysemi", 44, 0)
    sheet.append('<path d="%s" transform="translate(%d 1120)" fill="#1E293B"/>' % (lp, x))
write(os.path.join(SRC, "icon-concepts.svg"), svg_wrap(3300, 1240, "".join(sheet), cdefs))
render(os.path.join(SRC, "icon-concepts.svg"), os.path.join(PK, "previews/icon-concepts.png"), 1650)
print("icons done")
