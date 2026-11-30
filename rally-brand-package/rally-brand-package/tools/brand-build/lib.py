"""Shared helpers for the Rally brand asset build. ASCII only."""
import os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

ROOT = os.path.dirname(os.path.abspath(__file__))
FONT_DIR = os.path.join(ROOT, "fonts", "node_modules", "@fontsource")

TOKENS = {
    "teal50": "#E6F6F4", "teal100": "#C5ECE7", "teal300": "#5FD0C4", "teal400": "#2FBFB0",
    "teal500": "#19B5A5", "teal600": "#0F9D8F", "teal700": "#0B7F74", "teal800": "#086B62",
    "teal900": "#06433D", "teal950": "#032B27",
    "coral300": "#FFA797", "coral400": "#FF8A75", "coral500": "#FF6F59", "coral600": "#E85A45",
    "coral700": "#C94733",
    "slate900": "#1E293B", "slate700": "#334155", "slate500": "#64748B", "slate300": "#CBD5E1",
    "slate100": "#F1F5F9", "slate50": "#F8FAFC", "cream": "#FBF7F0",
    "success": "#16A34A", "warning": "#D97706", "danger": "#DC2626",
}
T = TOKENS

_fonts = {}


def _font(name):
    if name not in _fonts:
        fam, weight = {
            "display": ("barlow-condensed", "700"),
            "displaysemi": ("barlow-condensed", "600"),
            "body": ("barlow", "500"),
            "bodysemi": ("barlow", "600"),
        }[name]
        path = os.path.join(FONT_DIR, fam, "files", "%s-latin-%s-normal.woff" % (fam, weight))
        _fonts[name] = TTFont(path)
    return _fonts[name]


def text_path(text, font="display", size=100, tracking=0.0):
    """Return (svg path d string, advance width, cap height) with text outlined.
    Origin is the baseline-left. y axis flipped for SVG."""
    f = _font(font)
    gs = f.getGlyphSet()
    cmap = f.getBestCmap()
    upm = f["head"].unitsPerEm
    sc = size / upm
    x = 0.0
    parts = []
    for ch in text:
        gname = cmap.get(ord(ch))
        if gname is None:
            continue
        pen = SVGPathPen(gs)
        tp = TransformPen(pen, (sc, 0, 0, -sc, x, 0))
        gs[gname].draw(tp)
        parts.append(pen.getCommands())
        x += gs[gname].width * sc + tracking * size
    cap = getattr(f["OS/2"], "sCapHeight", 0.7 * upm) * sc
    return " ".join(parts), x - tracking * size, cap


def svg_wrap(w, h, body, defs="", extra=""):
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d"%s>'
            '<defs>%s</defs>%s</svg>' % (w, h, w, h, extra, defs, body))


# ---------------------------------------------------------------- shuttlecock
SKIRT = ("M -62 95 C -90 20 -170 -90 -205 -200 Q -165 -246 -112 -224 Q -78 -264 -38 -238 "
         "Q 0 -274 38 -238 Q 78 -264 112 -224 Q 165 -246 205 -200 "
         "C 170 -90 90 20 62 95 Z")
RIBS = [
    "M -30 95 C -40 20 -80 -100 -112 -222",
    "M -10 95 C -14 20 -28 -110 -38 -236",
    "M 10 95 C 14 20 28 -110 38 -236",
    "M 30 95 C 40 20 80 -100 112 -222",
]
BAND = "M -178 -140 Q 0 -190 178 -140"


def shuttle_defs(p="s", mode="light"):
    """Gradient and filter defs for the clay shuttle. mode: light | dark."""
    if mode == "dark":
        sk = [("0", "#EAF7F5"), ("55", "#B9DCD7"), ("100", "#7FB1AA")]
    else:
        sk = [("0", "#FFFFFF"), ("55", "#F3FBF9"), ("100", "#C9E6E1")]
    stops = "".join('<stop offset="%s%%" stop-color="%s"/>' % s for s in sk)
    return (
        '<linearGradient id="%(p)sskirt" x1="0.1" y1="0" x2="0.9" y2="1">%(stops)s</linearGradient>'
        '<radialGradient id="%(p)scork" cx="0.34" cy="0.28" r="0.85">'
        '<stop offset="0%%" stop-color="#FFB3A4"/><stop offset="45%%" stop-color="#FF6F59"/>'
        '<stop offset="100%%" stop-color="#D9442F"/></radialGradient>'
        '<radialGradient id="%(p)shl" cx="0.28" cy="0.18" r="0.7">'
        '<stop offset="0%%" stop-color="#FFFFFF" stop-opacity="0.95"/>'
        '<stop offset="100%%" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>'
        '<linearGradient id="%(p)ssh" x1="0.3" y1="0.2" x2="0.9" y2="1">'
        '<stop offset="0%%" stop-color="#0B7F74" stop-opacity="0"/>'
        '<stop offset="100%%" stop-color="#0B7F74" stop-opacity="0.28"/></linearGradient>'
        '<filter id="%(p)sdrop" x="-40%%" y="-40%%" width="180%%" height="190%%">'
        '<feGaussianBlur in="SourceAlpha" stdDeviation="16"/>'
        '<feOffset dx="6" dy="22" result="b"/>'
        '<feFlood flood-color="#032B27" flood-opacity="0.40"/>'
        '<feComposite in2="b" operator="in"/>'
        '<feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
        '<linearGradient id="%(p)srim" x1="0" y1="0" x2="1" y2="1">'
        '<stop offset="0%%" stop-color="#FFFFFF" stop-opacity="1"/>'
        '<stop offset="55%%" stop-color="#FFFFFF" stop-opacity="0.15"/>'
        '<stop offset="100%%" stop-color="#0B7F74" stop-opacity="0.35"/></linearGradient>'
        '<filter id="%(p)sblur"><feGaussianBlur stdDeviation="9"/></filter>'
        '<filter id="%(p)sblur2"><feGaussianBlur stdDeviation="14"/></filter>'
    ) % {"p": p, "stops": stops}


def shuttle_local(p="s", trail=True, shadow=True):
    """Clay shuttlecock in local coordinates: cork at +y, feathers flare to -y."""
    g = []
    if trail:
        g.append('<path d="M -150 -292 Q 0 -342 150 -292" fill="none" stroke="#FFFFFF" '
                 'stroke-opacity="0.55" stroke-width="15" stroke-linecap="round"/>')
        g.append('<path d="M -92 -352 Q 0 -382 92 -352" fill="none" stroke="#FFFFFF" '
                 'stroke-opacity="0.30" stroke-width="11" stroke-linecap="round"/>')
    inner = []
    inner.append('<path d="%s" fill="url(#%sskirt)"/>' % (SKIRT, p))
    inner.append('<path d="%s" fill="url(#%ssh)"/>' % (SKIRT, p))
    for r in RIBS:
        inner.append('<path d="%s" fill="none" stroke="#0B7F74" stroke-opacity="0.20" '
                     'stroke-width="8" stroke-linecap="round"/>' % r)
    inner.append('<path d="%s" fill="none" stroke="#FF6F59" stroke-width="17" stroke-linecap="round"/>' % BAND)
    inner.append('<path d="%s" fill="url(#%shl)" opacity="0.8"/>' % (SKIRT, p))
    inner.append('<path d="%s" fill="none" stroke="url(#%srim)" stroke-width="7" stroke-linejoin="round"/>' % (SKIRT, p))
    inner.append('<ellipse cx="6" cy="100" rx="86" ry="34" fill="#032B27" opacity="0.38" filter="url(#%sblur2)"/>' % p)
    inner.append('<circle cx="0" cy="150" r="90" fill="url(#%scork)"/>' % p)
    inner.append('<ellipse cx="-30" cy="112" rx="34" ry="20" fill="#FFFFFF" opacity="0.65" '
                 'filter="url(#%sblur)" transform="rotate(-25 -30 112)"/>' % p)
    body = "".join(inner)
    if shadow:
        g.append('<g filter="url(#%sdrop)">%s</g>' % (p, body))
    else:
        g.append(body)
    return "".join(g)


def shuttle_placed(p="s", cx=500, cy=522, scale=1.2, rot=38, trail=True, shadow=True):
    cyl = -81 if trail else -6
    return ('<g transform="translate(%s %s) rotate(%s) scale(%s) translate(0 %s)">%s</g>'
            % (cx, cy, rot, scale, -cyl, shuttle_local(p, trail, shadow)))


def shuttle_mono(color="#000000", cx=512, cy=512, scale=1.0, rot=38, p="m", cutouts=True):
    """Flat silhouette with rib cut-outs (alpha-friendly). No trail."""
    m = ('<mask id="%smask" maskUnits="userSpaceOnUse" x="-400" y="-400" width="800" height="800">'
         '<rect x="-400" y="-400" width="800" height="800" fill="#000"/>'
         '<path d="%s" fill="#fff"/><circle cx="0" cy="150" r="90" fill="#fff"/>' % (p, SKIRT))
    if cutouts:
        for r in RIBS[1:3]:
            m += '<path d="%s" fill="none" stroke="#000" stroke-width="12" stroke-linecap="round"/>' % r
        m += '<path d="M -80 100 Q 0 120 80 100" fill="none" stroke="#000" stroke-width="12" stroke-linecap="round"/>'
    m += '</mask>'
    body = ('<g transform="translate(%s %s) rotate(%s) scale(%s) translate(0 6)">'
            '<rect x="-400" y="-400" width="800" height="800" fill="%s" mask="url(#%smask)"/></g>'
            % (cx, cy, rot, scale, color, p))
    return m, body


def bg_gradient(i="bg", c1="#25C2B3", c2="#0A766C"):
    return ('<linearGradient id="%s" x1="0" y1="0" x2="1" y2="1">'
            '<stop offset="0%%" stop-color="%s"/><stop offset="100%%" stop-color="%s"/></linearGradient>'
            '<radialGradient id="%sglow" cx="0.25" cy="0.15" r="0.9">'
            '<stop offset="0%%" stop-color="#FFFFFF" stop-opacity="0.28"/>'
            '<stop offset="100%%" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>' % (i, c1, c2, i))


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="ascii") as fh:
        fh.write(text)


def render(svg_path, png_path, w, h=None, bg=None):
    import subprocess
    os.makedirs(os.path.dirname(png_path), exist_ok=True)
    cmd = ["rsvg-convert", "-w", str(w)]
    if h:
        cmd += ["-h", str(h)]
    if bg:
        cmd += ["-b", bg]
    cmd += ["-o", png_path, svg_path]
    subprocess.run(cmd, check=True)
