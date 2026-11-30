"""Clay drawing kit for the Rally brand package. ASCII only."""
import math
from lib import *

PK = os.path.join(ROOT, "out", "rally-brand-package")
ASSETS = os.path.join(PK, "apps", "mobile", "assets")
SRCDIR = os.path.join(PK, "svg-source")
PREV = os.path.join(PK, "previews")
INK = "#032B27"


def hex2rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def rgb2hex(r):
    return "#%02X%02X%02X" % tuple(max(0, min(255, int(round(v)))) for v in r)


def mix(a, b, t):
    A, B = hex2rgb(a), hex2rgb(b)
    return rgb2hex([A[i] + (B[i] - A[i]) * t for i in range(3)])


def lighten(c, t):
    return mix(c, "#FFFFFF", t)


def darken(c, t):
    return mix(c, INK, t)


def lum(c):
    def f(v):
        v = v / 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = hex2rgb(c)
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def contrast(a, b):
    la, lb = lum(a), lum(b)
    if la < lb:
        la, lb = lb, la
    return (la + 0.05) / (lb + 0.05)


class Doc:
    def __init__(self, w, h, bg=None):
        self.w, self.h = w, h
        self.defs = {}
        self.body = []
        self.n = 0
        if bg:
            self.body.append('<rect width="%s" height="%s" fill="%s"/>' % (w, h, bg))
        self.d("hl", '<radialGradient id="hl" cx="0.28" cy="0.16" r="0.8">'
                     '<stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.95"/>'
                     '<stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>')
        self.d("shd", '<linearGradient id="shd" x1="0.25" y1="0.15" x2="0.9" y2="1">'
                      '<stop offset="0%" stop-color="#06433D" stop-opacity="0"/>'
                      '<stop offset="100%" stop-color="#06433D" stop-opacity="0.9"/></linearGradient>')

    def d(self, key, xml):
        self.defs.setdefault(key, xml)
        return key

    def uid(self, p="u"):
        self.n += 1
        return "%s%d" % (p, self.n)

    def grad(self, color, a=0.22, b=0.16):
        k = "g%s_%d_%d" % (color[1:], int(a * 100), int(b * 100))
        return self.d(k, '<linearGradient id="%s" x1="0.1" y1="0" x2="0.9" y2="1">'
                         '<stop offset="0%%" stop-color="%s"/><stop offset="50%%" stop-color="%s"/>'
                         '<stop offset="100%%" stop-color="%s"/></linearGradient>'
                      % (k, lighten(color, a), color, darken(color, b)))

    def ds(self, size, op=0.26, color="#06433D"):
        k = "ds%d_%d_%s" % (int(size * 10), int(op * 100), color[1:])
        return self.d(k, '<filter id="%s" x="-60%%" y="-60%%" width="220%%" height="240%%">'
                         '<feGaussianBlur in="SourceAlpha" stdDeviation="%s"/>'
                         '<feOffset dx="%s" dy="%s" result="b"/>'
                         '<feFlood flood-color="%s" flood-opacity="%s"/>'
                         '<feComposite in2="b" operator="in"/>'
                         '<feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
                      % (k, size, round(size * 0.4, 2), round(size * 1.3, 2), color, op))

    def blur(self, size):
        k = "bl%d" % int(size * 10)
        return self.d(k, '<filter id="%s" x="-60%%" y="-60%%" width="220%%" height="220%%">'
                         '<feGaussianBlur stdDeviation="%s"/></filter>' % (k, size))

    def add(self, *x):
        self.body.extend(x)

    def svg(self):
        return svg_wrap(self.w, self.h, "".join(self.body), "".join(self.defs.values()))

    def save(self, svg_path, png=None, w=None, opaque=False):
        write(svg_path, self.svg())
        if png:
            render(svg_path, png, w or self.w)
            if opaque:
                import subprocess
                subprocess.run(["convert", png, "-background", "#000000", "-alpha", "off", png], check=True)


def clay(doc, fmt, color, ds=7, hl=0.55, sh=0.22, stroke=False, a=0.22, b=0.16, op=0.26):
    """fmt is an element string with one %s where paint attributes go."""
    def at(p):
        return 'fill="%s"%s' % (p, ' stroke="%s"' % p if stroke else "")
    base = fmt % at("url(#%s)" % doc.grad(color, a, b))
    out = '<g filter="url(#%s)">%s</g>' % (doc.ds(ds, op), base) if ds else base
    if hl:
        out += '<g opacity="%s">%s</g>' % (hl, fmt % at("url(#hl)"))
    if sh:
        out += '<g opacity="%s">%s</g>' % (sh, fmt % at("url(#shd)"))
    return out


def at(x, y, body, s=1, r=0):
    t = "translate(%s %s)" % (x, y)
    if r:
        t += " rotate(%s)" % r
    if s != 1:
        t += " scale(%s)" % s
    return '<g transform="%s">%s</g>' % (t, body)


def rr(x, y, w, h, r):
    return '<rect x="%s" y="%s" width="%s" height="%s" rx="%s" %%s/>' % (x, y, w, h, r)


def circ(cx, cy, r):
    return '<circle cx="%s" cy="%s" r="%s" %%s/>' % (cx, cy, r)


def pth(d, extra=""):
    return '<path d="%s" %%s %s/>' % (d, extra)


def line(x1, y1, x2, y2, c, w, op=1):
    return ('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="%s" stroke-linecap="round" opacity="%s"/>'
            % (x1, y1, x2, y2, c, w, op))


def stroke(d, c, w, op=1, extra=""):
    return ('<path d="%s" fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" '
            'stroke-linejoin="round" opacity="%s" %s/>' % (d, c, w, op, extra))


# ------------------------------------------------------------------ objects
def o_shuttle(doc, trail=False, mode="light"):
    p = "sh" + mode[0]
    doc.d("shuttle" + p, shuttle_defs(p, mode))
    return '<g transform="translate(0 -6)">%s</g>' % shuttle_local(p, trail, True)


def o_icon_tile(doc, size=1024, rx=230, dark=False):
    k = "tile" + ("d" if dark else "l")
    c1, c2 = ("#124A44", "#04211E") if dark else ("#25C2B3", "#0A766C")
    doc.d(k + "bg", bg_gradient(k + "bg", c1, c2))
    doc.d(k + "s", shuttle_defs(k, "dark" if dark else "light"))
    body = ('<rect width="1024" height="1024" rx="%s" fill="url(#%sbg)"/>'
            '<rect width="1024" height="1024" rx="%s" fill="url(#%sbgglow)"/>%s'
            % (rx, k, rx, k, shuttle_placed(k)))
    return '<g transform="scale(%s)">%s</g>' % (size / 1024.0, body)


def o_mono(doc, color, size=1024):
    """Flat shuttle silhouette fitted to a size x size box."""
    p = doc.uid("mono")
    m, body = shuttle_mono(color, cx=512, cy=512, scale=1.55, p=p)
    doc.d(p, m)
    return '<g transform="scale(%s)">%s</g>' % (size / 1024.0, body)


def o_racket(doc, c="#FF6F59", grip="#086B62"):
    ring = pth("M -70 -60 a 70 86 0 1 0 140 0 a 70 86 0 1 0 -140 0 Z "
               "M -55 -60 a 55 71 0 1 1 110 0 a 55 71 0 1 1 -110 0 Z", 'fill-rule="evenodd"')
    s = ['<ellipse cx="0" cy="-60" rx="56" ry="72" fill="#FFFFFF" opacity="0.45"/>']
    for x in (-36, -18, 0, 18, 36):
        hh = 71 * math.sqrt(1 - (x / 55.0) ** 2)
        s.append(line(x, round(-60 - hh, 1), x, round(-60 + hh, 1), "#FFFFFF", 3, 0.9))
    for y in (-48, -24, 0, 24, 48):
        hw = 55 * math.sqrt(1 - (y / 71.0) ** 2)
        s.append(line(round(-hw, 1), -60 + y, round(hw, 1), -60 + y, "#FFFFFF", 3, 0.9))
    s.append(clay(doc, rr(-6, 22, 12, 76, 6), "#CBD5E1", ds=3))
    s.append(clay(doc, ring, c, ds=6))
    s.append(clay(doc, rr(-13, 92, 26, 84, 12), grip, ds=5))
    return "".join(s)


def o_court(doc, w=240, h=150, c="#19B5A5"):
    x, y = -w / 2.0, -h / 2.0
    s = [clay(doc, rr(x, y, w, h, 24), c, ds=9, hl=0.4)]
    i = 16
    L = "#FFFFFF"
    s.append('<rect x="%s" y="%s" width="%s" height="%s" rx="6" fill="none" stroke="%s" stroke-width="4" opacity="0.9"/>'
             % (x + i, y + i, w - 2 * i, h - 2 * i, L))
    s.append(line(0, y + i, 0, -y - i, L, 6, 1))
    for sx in (-1, 1):
        s.append(line(sx * w * 0.14, y + i, sx * w * 0.14, -y - i, L, 3.5, 0.9))
        s.append(line(sx * w * 0.14, 0, sx * (w / 2.0 - i), 0, L, 3.5, 0.9))
    return "".join(s)


def o_calendar(doc, mark=True):
    s = [clay(doc, rr(-80, -72, 160, 152, 26), "#FFFFFF", ds=9, hl=0, sh=0.12)]
    s.append(clay(doc, pth("M -80 -46 a 26 26 0 0 1 26 -26 h 108 a 26 26 0 0 1 26 26 v 22 h -160 Z"),
                  "#FF6F59", ds=0, hl=0.35, sh=0.15))
    for x in (-40, 40):
        s.append(clay(doc, rr(x - 7, -88, 14, 34, 7), "#086B62", ds=2))
    k = 0
    for r in range(3):
        for c in range(4):
            col = "#C5ECE7"
            if mark and (r, c) == (1, 2):
                col = "#0F9D8F"
            s.append('<rect x="%s" y="%s" width="24" height="20" rx="7" fill="%s"/>' % (-62 + c * 33, -8 + r * 28, col))
            k += 1
    return "".join(s)


def o_ticket(doc, c="#FFFFFF"):
    d = ("M -110 -45 a 20 20 0 0 1 20 -20 h 180 a 20 20 0 0 1 20 20 v 25 a 20 20 0 0 0 0 40 v 25 "
         "a 20 20 0 0 1 -20 20 h -180 a 20 20 0 0 1 -20 -20 v -25 a 20 20 0 0 0 0 -40 Z")
    s = [clay(doc, pth(d), c, ds=9, hl=0, sh=0.12)]
    s.append('<line x1="48" y1="-50" x2="48" y2="50" stroke="#5FD0C4" stroke-width="4" stroke-dasharray="2 11" stroke-linecap="round"/>')
    s.append('<rect x="-84" y="-36" width="96" height="16" rx="8" fill="#0F9D8F"/>')
    s.append('<rect x="-84" y="-8" width="70" height="12" rx="6" fill="#C5ECE7"/>')
    s.append('<rect x="-84" y="14" width="84" height="12" rx="6" fill="#C5ECE7"/>')
    s.append(at(57, -22, o_mono(doc, "#FF6F59", 44)))
    return "".join(s)


def o_card(doc, c="#0F9D8F"):
    s = [clay(doc, rr(-105, -66, 210, 132, 22), c, ds=9)]
    s.append(clay(doc, rr(-82, -34, 44, 32, 8), "#FBF7F0", ds=2, hl=0))
    s.append('<rect x="-82" y="22" width="96" height="12" rx="6" fill="#FFFFFF" opacity="0.75"/>')
    s.append('<rect x="24" y="22" width="40" height="12" rx="6" fill="#FFFFFF" opacity="0.45"/>')
    s.append('<circle cx="58" cy="-20" r="16" fill="#FF6F59" opacity="0.95"/><circle cx="76" cy="-20" r="16" fill="#FFFFFF" opacity="0.55"/>')
    return "".join(s)


def o_phone(doc, inner=""):
    s = [clay(doc, rr(-66, -122, 132, 244, 30), "#1E293B", ds=10, hl=0.3, sh=0.1)]
    s.append('<rect x="-56" y="-110" width="112" height="220" rx="20" fill="#E6F6F4"/>')
    s.append('<rect x="-16" y="-104" width="32" height="8" rx="4" fill="#1E293B"/>')
    s.append(inner)
    return "".join(s)


def o_cloud(doc, c="#FFFFFF"):
    d = "M -70 40 h 130 a 44 44 0 0 0 6 -87 a 62 62 0 0 0 -118 -12 a 51 51 0 0 0 -18 99 Z"
    return clay(doc, pth(d), c, ds=9, hl=0, sh=0.14)


def o_pin(doc, c="#FF6F59", dot="#FFFFFF"):
    d = "M 0 92 C -22 52 -62 22 -62 -28 a 62 62 0 1 1 124 0 C 62 22 22 52 0 92 Z"
    return clay(doc, pth(d), c, ds=8) + clay(doc, circ(0, -28, 24), dot, ds=2, hl=0)


def o_bell(doc, c="#FF6F59"):
    s = [clay(doc, circ(0, 52, 15), "#086B62", ds=3)]
    s.append(clay(doc, circ(0, -78, 10), c, ds=2))
    s.append(clay(doc, pth("M -62 42 C -42 20 -46 -8 -46 -30 a 46 46 0 0 1 92 0 C 46 -8 42 20 62 42 "
                           "a 6 6 0 0 1 -4 10 h -116 a 6 6 0 0 1 -4 -10 Z"), c, ds=8))
    return "".join(s)


def o_magnifier(doc, c="#0F9D8F"):
    s = ['<g transform="translate(-14 -14) rotate(45)">%s</g>' % clay(doc, rr(56, -13, 78, 26, 13), "#086B62", ds=5)]
    s.append('<circle cx="-14" cy="-14" r="48" fill="#FFFFFF" opacity="0.55"/>')
    s.append(stroke("M -44 -22 a 32 32 0 0 1 22 -22", "#FFFFFF", 7, 0.9))
    ring = pth("M -78 -14 a 64 64 0 1 0 128 0 a 64 64 0 1 0 -128 0 Z M -60 -14 a 46 46 0 1 1 92 0 a 46 46 0 1 1 -92 0 Z",
               'fill-rule="evenodd"')
    s.append(clay(doc, ring, c, ds=7))
    return "".join(s)


def o_clock(doc, c="#0F9D8F", r=70):
    k = r / 70.0
    s = [clay(doc, circ(0, 0, r), c, ds=8)]
    s.append(clay(doc, circ(0, 0, 54 * k), "#FFFFFF", ds=0, hl=0, sh=0.1))
    s.append(line(0, 0, 0, -32 * k, "#1E293B", 9 * k))
    s.append(line(0, 0, 24 * k, 14 * k, "#1E293B", 9 * k))
    s.append('<circle cx="0" cy="0" r="%s" fill="#FF6F59"/>' % (8 * k))
    return "".join(s)


def star_d(R=70, r=31, n=5):
    pts = []
    for i in range(n * 2):
        a = -math.pi / 2 + i * math.pi / n
        q = R if i % 2 == 0 else r
        pts.append("%.1f %.1f" % (q * math.cos(a), q * math.sin(a)))
    return "M " + " L ".join(pts) + " Z"


def round_poly(pts, r):
    """Closed polygon with rounded corners (quadratic) as a path string."""
    n = len(pts)
    out = []
    for i in range(n):
        p0, p, p1 = pts[i - 1], pts[i], pts[(i + 1) % n]
        def toward(a, b):
            dx, dy = b[0] - a[0], b[1] - a[1]
            L = math.hypot(dx, dy)
            k = min(r, L / 2.0) / L
            return (a[0] + dx * k, a[1] + dy * k)
        a, b = toward(p, p0), toward(p, p1)
        out.append("%s %.2f %.2f Q %.2f %.2f %.2f %.2f" % ("M" if i == 0 else "L", a[0], a[1], p[0], p[1], b[0], b[1]))
    return " ".join(out) + " Z"


def star_pts(R=70, r=31, n=5):
    return [((R if i % 2 == 0 else r) * math.cos(-math.pi / 2 + i * math.pi / n),
             (R if i % 2 == 0 else r) * math.sin(-math.pi / 2 + i * math.pi / n)) for i in range(n * 2)]


def star_round(R=70, k=0.52, rad=None):
    return round_poly(star_pts(R, R * k), rad if rad is not None else R * 0.16)


def o_star(doc, c="#FF6F59", R=70):
    return clay(doc, pth(star_round(R)), c, ds=6, sh=0.08)


def o_lock(doc, c="#FF6F59"):
    s = [stroke("M -30 -8 v -28 a 30 30 0 0 1 60 0 v 28", "#64748B", 17)]
    s.append(stroke("M -30 -8 v -28 a 30 30 0 0 1 60 0 v 28", "#CBD5E1", 9))
    s.append(clay(doc, rr(-54, -12, 108, 88, 22), c, ds=7))
    s.append('<circle cx="0" cy="26" r="11" fill="#FFFFFF"/><rect x="-5" y="28" width="10" height="24" rx="5" fill="#FFFFFF"/>')
    return "".join(s)


def o_coin(doc, c="#F0A63A", r=56):
    s = [clay(doc, circ(0, 0, r), c, ds=7)]
    s.append('<circle cx="0" cy="0" r="%s" fill="none" stroke="#FFFFFF" stroke-width="5" opacity="0.6"/>' % (r * 0.72))
    s.append('<path d="%s" fill="#FFFFFF" opacity="0.95"/>' % sparkle_d(r * 0.42))
    return "".join(s)


def sparkle_d(q=20):
    k = q * 0.16
    return ("M 0 %s Q %s %s %s 0 Q %s %s 0 %s Q %s %s %s 0 Q %s %s 0 %s Z"
            % (-q, k, -k, q, k, k, q, -k, k, -q, -k, -k, -q))


def o_sparkle(c="#FF6F59", q=20, op=1):
    return '<path d="%s" fill="%s" opacity="%s"/>' % (sparkle_d(q), c, op)


def o_check(doc, c="#0F9D8F", r=64, mark="#FFFFFF"):
    k = r / 64.0
    return clay(doc, circ(0, 0, r), c, ds=8) + stroke("M %s %s L %s %s L %s %s" % (-28 * k, 2 * k, -8 * k, 22 * k, 30 * k, -20 * k), mark, 15 * k)


def o_cross(doc, c="#FF6F59", r=64):
    k = r / 64.0
    return (clay(doc, circ(0, 0, r), c, ds=8) + line(-22 * k, -22 * k, 22 * k, 22 * k, "#FFFFFF", 15 * k)
            + line(22 * k, -22 * k, -22 * k, 22 * k, "#FFFFFF", 15 * k))


def o_plus(doc, c="#0F9D8F", r=40):
    k = r / 40.0
    return (clay(doc, circ(0, 0, r), c, ds=5) + line(-17 * k, 0, 17 * k, 0, "#FFFFFF", 10 * k)
            + line(0, -17 * k, 0, 17 * k, "#FFFFFF", 10 * k))


BODY_D = "M -64 72 C -64 12 -32 -6 0 -6 C 32 -6 64 12 64 72 a 12 12 0 0 1 -12 12 h -104 a 12 12 0 0 1 -12 -12 Z"


def o_person(doc, c="#0F9D8F", head=None):
    head = head or lighten(c, 0.45)
    return clay(doc, pth(BODY_D), c, ds=7) + clay(doc, circ(0, -52, 36), head, ds=5)


def o_ghost_person():
    return ('<path d="%s" fill="#FFFFFF" fill-opacity="0.6" stroke="#5FD0C4" stroke-width="5" stroke-dasharray="12 10" stroke-linecap="round"/>'
            '<circle cx="0" cy="-52" r="36" fill="#FFFFFF" fill-opacity="0.6" stroke="#5FD0C4" stroke-width="5" stroke-dasharray="12 10" stroke-linecap="round"/>'
            % BODY_D)


def o_wifi(c="#0F9D8F", slash=None):
    s = [stroke("M -70 -14 a 99 99 0 0 1 140 0", c, 15), stroke("M -46 14 a 65 65 0 0 1 92 0", c, 15),
         stroke("M -22 40 a 31 31 0 0 1 44 0", c, 15), '<circle cx="0" cy="66" r="11" fill="%s"/>' % c]
    if slash:
        s.append(line(-62, -62, 62, 84, "#FFFFFF", 26))
        s.append(line(-62, -62, 62, 84, slash, 13))
    return "".join(s)


def o_bubble(doc, c="#FFFFFF"):
    d = "M -70 -50 h 140 a 24 24 0 0 1 24 24 v 52 a 24 24 0 0 1 -24 24 h -78 l -34 30 v -30 h -28 a 24 24 0 0 1 -24 -24 v -52 a 24 24 0 0 1 24 -24 Z"
    return clay(doc, pth(d, 'stroke-linejoin="round"'), c, ds=7, hl=0, sh=0.12)


def o_warning(doc, c="#F0A63A"):
    s = [clay(doc, pth(round_poly([(0, -78), (86, 68), (-86, 68)], 22)), c, ds=7, sh=0.06)]
    s.append(line(0, -22, 0, 18, "#1E293B", 13))
    s.append('<circle cx="0" cy="42" r="8" fill="#1E293B"/>')
    return "".join(s)


def o_map(doc, w=230, h=170):
    x, y = -w / 2.0, -h / 2.0
    cid = doc.uid("mc")
    doc.d(cid, '<clipPath id="%s"><rect x="%s" y="%s" width="%s" height="%s" rx="26"/></clipPath>' % (cid, x, y, w, h))
    s = [clay(doc, rr(x, y, w, h, 26), "#FBF7F0", ds=9, hl=0, sh=0.1)]
    inner = ['<path d="M %s %s q 60 -30 90 10 t 70 20 v 60 h -160 Z" fill="#C5ECE7"/>' % (x, y + h * 0.55),
             '<circle cx="%s" cy="%s" r="34" fill="#C5ECE7"/>' % (x + w * 0.78, y + h * 0.22),
             stroke("M %s %s L %s %s" % (x, y + h * 0.3, x + w, y + h * 0.62), "#FFFFFF", 16),
             stroke("M %s %s L %s %s" % (x + w * 0.38, y, x + w * 0.56, y + h), "#FFFFFF", 14),
             stroke("M %s %s Q %s %s %s %s" % (x + w * 0.1, y + h, x + w * 0.2, y + h * 0.5, x, y + h * 0.1), "#5FD0C4", 9, 0.7)]
    s.append('<g clip-path="url(#%s)">%s</g>' % (cid, "".join(inner)))
    return "".join(s)


def o_refresh(c="#0F9D8F", r=40, w=11):
    a = "M %s 0 A %s %s 0 1 1 %s %s" % (r, r, r, round(r * math.cos(math.radians(-60)), 1), round(r * math.sin(math.radians(-60)), 1))
    hx, hy = r * math.cos(math.radians(-60)), r * math.sin(math.radians(-60))
    head = "M %.1f %.1f l 16 -20 l 6 26 Z" % (hx - 8, hy + 2)
    return stroke(a, c, w) + '<path d="%s" fill="%s" stroke="%s" stroke-width="5" stroke-linejoin="round"/>' % (head, c, c)


def o_net(doc, w=200, h=70):
    s = []
    for i in range(1, 10):
        x = -w / 2.0 + i * w / 10.0
        s.append(line(x, -h / 2.0, x, h / 2.0, "#CBD5E1", 3))
    for j in range(1, 4):
        y = -h / 2.0 + j * h / 4.0
        s.append(line(-w / 2.0, y, w / 2.0, y, "#CBD5E1", 3))
    s.append(clay(doc, rr(-w / 2.0 - 4, -h / 2.0 - 6, w + 8, 12, 6), "#FFFFFF", ds=3, hl=0))
    for sx in (-1, 1):
        s.append(clay(doc, rr(sx * (w / 2.0) - 7, -h / 2.0 - 12, 14, h + 60, 7), "#086B62", ds=4))
    return "".join(s)


def blob(c="#E6F6F4", cx=300, cy=232, k=1.0):
    d = ("M -210 10 C -220 -90 -130 -170 -20 -165 C 90 -175 215 -120 220 -10 C 232 95 150 170 30 168 "
         "C -90 180 -200 120 -210 10 Z")
    return '<path d="%s" fill="%s" transform="translate(%s %s) scale(%s)"/>' % (d, c, cx, cy, k)


def ground(cx, cy, rx, ry=None, op=0.16):
    ry = ry or rx * 0.16
    return '<ellipse cx="%s" cy="%s" rx="%s" ry="%s" fill="#06433D" opacity="%s"/>' % (cx, cy, rx, ry, op)


def txt(text, font, size, color, x=0, y=0, anchor="start", tracking=0.0, op=1, label=None):
    d, w, cap = text_path(text, font, size, tracking)
    dx = {"start": 0, "middle": -w / 2.0, "end": -w}[anchor]
    lab = ' id="%s"' % label if label else ""
    return '<path%s d="%s" fill="%s" opacity="%s" transform="translate(%.2f %.2f)"/>' % (lab, d, color, op, x + dx, y)


def txt_w(text, font, size, tracking=0.0):
    return text_path(text, font, size, tracking)[1]


def sheet(paths, out, cols=4, cell=300, bg="#F1F5F9", pad=16):
    """Contact sheet of PNG files."""
    import subprocess
    os.makedirs(os.path.dirname(out), exist_ok=True)
    cmd = ["montage"] + paths + ["-tile", "%dx" % cols, "-geometry", "%dx%d+%d+%d" % (cell, cell, pad, pad),
                                  "-background", bg, out]
    subprocess.run(cmd, check=True)
