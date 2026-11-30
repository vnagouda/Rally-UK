"""Rally animation scenes. One definition each, compiled to SMIL SVG, Lottie JSON and React Native data."""
import subprocess
from anim import *
from lib import SKIRT, RIBS, BAND, text_path, write, render, ROOT
from clay import PK, ASSETS, PREV, SRCDIR, os
from brand import NAME

AN = os.path.join(ASSETS, "animations")
SP = os.path.join(ASSETS, "splash")
RN = os.path.join(PK, "apps", "mobile", "src", "animations", "scenes")
TEST = os.path.join(ROOT, "out", "test", "anim")


def arc(cx, cy, r, a0, a1):
    """Cubic segments for a circular arc, angles in degrees (y down), any direction."""
    n = max(1, int(math.ceil(abs(a1 - a0) / 90.0)))
    segs = []
    for i in range(n):
        s0 = math.radians(a0 + (a1 - a0) * i / n)
        s1 = math.radians(a0 + (a1 - a0) * (i + 1) / n)
        k = 4 / 3.0 * math.tan((s1 - s0) / 4.0)
        p0 = (cx + r * math.cos(s0), cy + r * math.sin(s0))
        p3 = (cx + r * math.cos(s1), cy + r * math.sin(s1))
        segs.append(((p0[0] - k * r * math.sin(s0), p0[1] + k * r * math.cos(s0)),
                     (p3[0] + k * r * math.sin(s1), p3[1] - k * r * math.cos(s1)), p3))
    return segs


def line_to(p0, p1):
    return ((p0[0] + (p1[0] - p0[0]) / 3.0, p0[1] + (p1[1] - p0[1]) / 3.0), (p0[0] + 2 * (p1[0] - p0[0]) / 3.0, p0[1] + 2 * (p1[1] - p0[1]) / 3.0), p1)


def poly_arcs(parts):
    """parts: list of ('arc', cx, cy, r, a0, a1). Straight lines join consecutive arcs. Closed."""
    segs, start, cur = [], None, None
    for _, cx, cy, r, a0, a1 in parts:
        a = arc(cx, cy, r, a0, a1)
        p0 = (cx + r * math.cos(math.radians(a0)), cy + r * math.sin(math.radians(a0)))
        if start is None:
            start = p0
        else:
            segs.append(line_to(cur, p0))
        segs += a
        cur = a[-1][2]
    segs.append(line_to(cur, start))
    return [{"start": start, "segs": segs, "closed": True}]


def seg_line(x1, y1, x2, y2):
    return [{"start": (x1, y1), "segs": [line_to((x1, y1), (x2, y2))], "closed": False}]


# ------------------------------------------------------------------ kit
def shuttle(k=1.0, rot=0.0, pre_ty=6.0, flat=None):
    """Clay shuttle, cork at local +y. Returns shapes in layer coords."""
    def T(p):
        return tf(tf(p, ty=pre_ty), s=k, rot=rot)

    def pt(x, y):
        q = tf([{"start": (x, y + pre_ty), "segs": [], "closed": False}], s=k, rot=rot)
        return q[0]["start"]
    skirt = T(parse(SKIRT))
    cork = T(ellipse(0, 150, 90))
    if flat:
        return [S(skirt, flat[0]), S(cork, flat[1])]
    x0, y0, x1, y1 = bbox(skirt)
    out = [S(skirt, ("lin", x0, y0, x1, y1, [(0, "#FFFFFF", 1), (0.55, "#F3FBF9", 1), (1, "#C9E6E1", 1)])),
           S(skirt, ("lin", x0 + 0.3 * (x1 - x0), y0 + 0.2 * (y1 - y0), x1, y1, [(0, "#0B7F74", 0), (1, "#0B7F74", 0.26)]))]
    for r in RIBS:
        out.append(S(T(parse(r)), None, "#0B7F74", 8 * k, 0.2))
    out.append(S(T(parse(BAND)), None, "#FF6F59", 17 * k))
    out.append(S(T(ellipse(4, 104, 80, 26)), "#032B27", op=0.16))
    c = pt(-29, 110)
    out.append(S(cork, ("rad", c[0], c[1], 153 * k, [(0, "#FFB3A4", 1), (0.45, "#FF6F59", 1), (1, "#D9442F", 1)])))
    out.append(S(tf(tf(ellipse(0, 0, 30, 17), rot=-25, tx=-30, ty=112 + pre_ty), s=k, rot=rot), "#FFFFFF", op=0.5))
    return out


def tile(size=120, dark=False):
    h = size / 2.0
    p = rrect(-h, -h, size, size, size * 0.2246)
    c1, c2 = ("#124A44", "#04211E") if dark else ("#25C2B3", "#0A766C")
    return [S(p, ("lin", -h, -h, h, h, [(0, c1, 1), (1, c2, 1)])),
            S(p, ("rad", -h * 0.5, -h * 0.7, size * 0.9, [(0, "#FFFFFF", 0.28), (1, "#FFFFFF", 0)]))]


ICON_K = 1.2 * 120 / 1024.0


def icon_shuttle(dark=False):
    sh = shuttle(ICON_K, 38, pre_ty=81)
    if dark:
        x0, y0, x1, y1 = bbox(sh[0]["path"])
        sh[0] = S(sh[0]["path"], ("lin", x0, y0, x1, y1, [(0, "#EAF7F5", 1), (0.55, "#B9DCD7", 1), (1, "#7FB1AA", 1)]))
    return sh


def icon_arcs():
    def T(d):
        return tf(tf(parse(d), ty=81), s=ICON_K, rot=38)
    return [S(T("M -150 -292 Q 0 -342 150 -292"), None, "#FFFFFF", 15 * ICON_K, 0.55),
            S(T("M -92 -352 Q 0 -382 92 -352"), None, "#FFFFFF", 11 * ICON_K, 0.30)]


def glyphs(text, size, tracking=0.012):
    out, x = [], 0.0
    for ch in text:
        d, w, cap = text_path(ch, "display", size)
        out.append((parse(d), x, w))
        x += w + tracking * size
    return out, x - tracking * size, cap


def person(c, fg, r=46):
    s = clay_shapes(ellipse(0, 0, r), c, hl=0.45, sh=0.18)
    k = r / 46.0
    s.append(S(ellipse(0, -11 * k, 15 * k), fg))
    s.append(S(tf(parse("M -27 34 C -27 14 -14 8 0 8 C 14 8 27 14 27 34 C 16 41 -16 41 -27 34 Z"), s=k), fg))
    return s


def sparkle(q, c):
    k = q * 0.16
    return S(parse("M 0 %s Q %s %s %s 0 Q %s %s 0 %s Q %s %s %s 0 Q %s %s 0 %s Z" % (-q, k, -k, q, k, k, q, -k, k, -q, -k, -k, -q)), c)


def card_shapes(c="#0F9D8F"):
    s = clay_shapes(rrect(-84, -53, 168, 106, 18), c)
    s += [S(rrect(-66, -28, 35, 26, 6), "#FBF7F0"), S(rrect(-66, 18, 76, 10, 5), "#FFFFFF", op=0.75),
          S(rrect(18, 18, 32, 10, 5), "#FFFFFF", op=0.45), S(ellipse(46, -16, 13), "#FF6F59", op=0.95), S(ellipse(60, -16, 13), "#FFFFFF", op=0.55)]
    return s


# ------------------------------------------------------------------ scenes
def splash(dark=False):
    sc = Scene("splashDark" if dark else "splashLight", 400, 400, 1.66)
    cx = 200

    def tile_y(t):
        return 200 - 34 * io(seg(t, 0.70, 1.15))

    def air(t):
        return math.sin(math.pi * seg(t, 0.12, 0.62)) if 0.12 < t < 0.62 else 0.0

    def hop(t):
        if t < 0.12:
            return 0.0
        if t < 0.42:
            return -58 * out3(seg(t, 0.12, 0.42))
        if t < 0.62:
            return -58 * (1 - in2(seg(t, 0.42, 0.62)))
        return 0.0

    def sy(t):
        if t < 0.12:
            return 1 - 0.10 * io(seg(t, 0, 0.12))
        if t < 0.22:
            return lerp(0.90, 1.12, io(seg(t, 0.12, 0.22)))
        if t < 0.42:
            return lerp(1.12, 1.0, io(seg(t, 0.22, 0.42)))
        if t < 0.62:
            return lerp(1.0, 1.12, in2(seg(t, 0.42, 0.62)))
        tt = t - 0.62
        return 1 - 0.20 * math.exp(-6.0 * tt) * math.cos(12.0 * tt)

    def sx(t):
        return 1 + (1 - sy(t)) * 0.7

    def grow(t):
        return 1 + 0.14 * air(t)

    sc.add(Layer("tile", tile(120, dark), x=cx, y=tile_y))
    sc.add(Layer("shadow", soft_shadow(0, 0, 30, 9, 0.34), x=cx - 3, y=lambda t: tile_y(t) + 31,
                 sx=lambda t: 1 - 0.45 * air(t), sy=lambda t: 1 - 0.45 * air(t), op=lambda t: 1 - 0.5 * air(t)))
    sc.add(Layer("arcs", icon_arcs(), x=cx - 1.4, y=lambda t: tile_y(t) + 1.17,
                 op=lambda t: (1 - seg(t, 0, 0.1)) if t < 0.4 else seg(t, 0.72, 0.95)))
    sc.add(Layer("shuttle", icon_shuttle(dark), x=cx - 1.4, y=lambda t: tile_y(t) + 1.17 + hop(t),
                 sx=lambda t: sx(t) * grow(t), sy=lambda t: sy(t) * grow(t)))
    gl, W, cap = glyphs(NAME, 58)
    base = 166 + 60 + 26 + cap
    col = "#FFFFFF" if dark else "#06433D"
    for i, (p, gx, gw) in enumerate(gl):
        s0 = 0.82 + 0.06 * i
        sc.add(Layer("wordmark-%d" % i, [S(p, col)], x=cx - W / 2.0 + gx,
                     y=(lambda s0: lambda t: base + 14 * (1 - out3(seg(t, s0, s0 + 0.32))))(s0),
                     op=(lambda s0: lambda t: seg(t, s0, s0 + 0.2))(s0)))
    return sc


def icon_scene(dark=False, size=120):
    sc = Scene("icon", size, size, 0.1)
    h = size / 2.0
    sc.add(Layer("tile", tile(120, dark), x=h, y=h), Layer("shadow", soft_shadow(0, 0, 30, 9, 0.34), x=h - 3, y=h + 31),
           Layer("arcs", icon_arcs(), x=h - 1.4, y=h + 1.17), Layer("shuttle", icon_shuttle(dark), x=h - 1.4, y=h + 1.17))
    return sc


def ticket_shapes():
    out = poly_arcs([("arc", 80, -40, 20, -90, 0), ("arc", 100, 0, 15, -90, -270), ("arc", 80, 40, 20, 0, 90),
                     ("arc", -80, 40, 20, 90, 180), ("arc", -100, 0, 15, 90, -90), ("arc", -80, -40, 20, 180, 270)])
    s = clay_shapes(out, "#FFFFFF", hl=0, sh=0.12)
    s += [S(rrect(-78, -34, 88, 15, 7.5), "#0F9D8F"), S(rrect(-78, -8, 62, 11, 5.5), "#C5ECE7"), S(rrect(-78, 12, 76, 11, 5.5), "#C5ECE7")]
    for y in range(-44, 50, 11):
        s.append(S(ellipse(44, y, 2.2), "#5FD0C4"))
    s += [S(ellipse(72, 0, 13), "#E6F6F4"), S(ellipse(72, 0, 5.5), "#5FD0C4")]
    return s


def confetti(sc, ox, oy, t0, t1):
    import random
    rnd = random.Random(7)
    cols = ["#FF6F59", "#0F9D8F", "#5FD0C4", "#FF8A75", "#F0A63A"]
    for i in range(12):
        ang = math.radians(-90 + (i - 5.5) * 27 + rnd.uniform(-8, 8))
        dist = rnd.uniform(92, 138)
        c = cols[i % 5]
        if i % 3 == 0:
            shp = shuttle(0.085, 0, flat=("#FFFFFF", c))
            shp[0] = S(shp[0]["path"], lighten(c, 0.55))
        elif i % 3 == 1:
            shp = [S(ellipse(0, 0, 6), c)]
        else:
            shp = [S(rrect(-8, -3.5, 16, 7, 3.5), c)]
        spin = rnd.uniform(-240, 240)
        r0 = rnd.uniform(0, 360)

        def mk(ang=ang, dist=dist, spin=spin, r0=r0):
            def u(t):
                return seg(t, t0, t1)
            return dict(x=lambda t: ox + math.cos(ang) * dist * out3(u(t)),
                        y=lambda t: oy + math.sin(ang) * dist * out3(u(t)) + 46 * u(t) ** 2,
                        rot=lambda t: r0 + spin * u(t),
                        op=lambda t: 0.0 if t < t0 else 1 - seg(t, t1 - 0.3, t1),
                        sx=lambda t: 0.4 + 0.6 * out3(seg(t, t0, t0 + 0.15)), sy=lambda t: 0.4 + 0.6 * out3(seg(t, t0, t0 + 0.15)))
        sc.add(Layer("confetti-%d" % i, shp, **mk()))


def booking_confirmed():
    sc = Scene("bookingConfirmed", 300, 300, 1.6)
    pop = lambda t: spring(t - 0.05, 180, 12)
    sc.add(Layer("shadow", soft_shadow(0, 0, 96, 12, 0.2), x=150, y=238, sx=pop, sy=pop, op=lambda t: seg(t, 0.05, 0.2)))
    sc.add(Layer("ticket", ticket_shapes(), x=150, y=158, rot=lambda t: -6 - 10 * (1 - min(1, pop(t))), sx=lambda t: 1.06 * pop(t), sy=lambda t: 1.06 * pop(t),
                 op=lambda t: seg(t, 0.05, 0.14)))
    confetti(sc, 150, 150, 0.56, 1.45)
    bp = lambda t: spring(t - 0.38, 200, 13)
    sc.add(Layer("badge", clay_shapes(ellipse(0, 0, 33), "#FFFFFF", hl=0, sh=0.14) + [S(ellipse(0, 0, 33), None, "#FF6F59", 5)],
                 x=232, y=96, sx=bp, sy=bp, op=lambda t: seg(t, 0.38, 0.46)))
    sc.add(Layer("check", [S(parse("M -15 1 L -4 12 L 16 -11"), None, "#FF6F59", 8.5, draw=True)], x=232, y=96,
                 trim=lambda t: io(seg(t, 0.62, 0.95)), op=lambda t: 1.0 if t >= 0.62 else 0.0))
    return sc


def joined_game():
    sc = Scene("joinedGame", 300, 300, 1.4)
    def bump(t):
        tt = t - 0.42
        return math.exp(-7 * tt) * math.cos(13 * tt) if tt > 0 else 0.0
    sc.add(Layer("shadow", soft_shadow(0, 0, 110, 12, 0.2), x=150, y=232, sx=lambda t: 0.4 + 0.6 * out3(seg(t, 0, 0.42)), op=lambda t: seg(t, 0, 0.3)))
    sc.add(Layer("player-left", person("#0F9D8F", "#E6F6F4", 54), x=lambda t: lerp(-70, 108, out3(seg(t, 0, 0.42))) + 7 * bump(t), y=165,
                 sx=lambda t: 1 - 0.1 * bump(t), sy=lambda t: 1 + 0.07 * bump(t), rot=lambda t: 5 * bump(t)))
    sc.add(Layer("player-right", person("#FF6F59", "#FBF7F0", 54), x=lambda t: lerp(370, 192, out3(seg(t, 0, 0.42))) - 7 * bump(t), y=165,
                 sx=lambda t: 1 - 0.1 * bump(t), sy=lambda t: 1 + 0.07 * bump(t), rot=lambda t: -5 * bump(t)))
    def su(t):
        return io(seg(t, 0.5, 1.05))
    sc.add(Layer("shuttle", shuttle(0.1, 0), x=lambda t: lerp(96, 150, su(t)), y=lambda t: lerp(118, 74, su(t)) - 26 * math.sin(math.pi * su(t)),
                 rot=lambda t: lerp(-150, 0, su(t)), op=lambda t: seg(t, 0.48, 0.58),
                 sx=lambda t: 0.6 + 0.4 * out3(seg(t, 0.48, 0.7)), sy=lambda t: 0.6 + 0.4 * out3(seg(t, 0.48, 0.7))))
    for i, (x, y, q, c) in enumerate([(98, 78, 9, "#FF6F59"), (206, 84, 11, "#0F9D8F"), (150, 34, 7, "#5FD0C4")]):
        s0 = 1.0 + 0.07 * i
        sc.add(Layer("spark-%d" % i, [sparkle(q, c)], x=x, y=y, sx=(lambda s0: lambda t: spring(t - s0, 220, 12))(s0),
                     sy=(lambda s0: lambda t: spring(t - s0, 220, 12))(s0), op=(lambda s0: lambda t: seg(t, s0, s0 + 0.08))(s0)))
    return sc


def payment_success():
    sc = Scene("paymentSuccess", 300, 300, 1.2)
    pop = lambda t: spring(t, 190, 14)
    sc.add(Layer("shadow", soft_shadow(0, 0, 104, 12, 0.2), x=150, y=240, sx=pop, sy=pop, op=lambda t: seg(t, 0, 0.15)))
    def hit(t):
        tt = t - 0.5
        return math.exp(-8 * tt) * math.cos(14 * tt) if tt > 0 else 0.0
    sc.add(Layer("card", card_shapes(), x=150, y=lambda t: 160 + 5 * hit(t), rot=-6, sx=lambda t: 1.2 * pop(t), sy=lambda t: 1.2 * pop(t), op=lambda t: seg(t, 0, 0.08)))
    sx_, sy_ = 222, 104
    sc.add(Layer("ripple", [S(ellipse(0, 0, 34), None, "#16A34A", 5)], x=sx_, y=sy_, sx=lambda t: 1 + 1.3 * out3(seg(t, 0.5, 1.05)),
                 sy=lambda t: 1 + 1.3 * out3(seg(t, 0.5, 1.05)), op=lambda t: 0.0 if t < 0.5 else 0.55 * (1 - seg(t, 0.5, 1.05))))
    def drop(t):
        return in2(seg(t, 0.25, 0.5))
    sc.add(Layer("stamp", clay_shapes(ellipse(0, 0, 36), "#FFFFFF", hl=0, sh=0.14) + [S(ellipse(0, 0, 36), None, "#16A34A", 5.5)],
                 x=sx_, y=lambda t: sy_ - 56 * (1 - drop(t)), sx=lambda t: (1.3 - 0.3 * drop(t)) * (1 + 0.14 * hit(t)),
                 sy=lambda t: (1.3 - 0.3 * drop(t)) * (1 - 0.18 * hit(t)), op=lambda t: seg(t, 0.25, 0.33)))
    sc.add(Layer("check", [S(parse("M -16 1 L -5 13 L 17 -12"), None, "#16A34A", 9, draw=True)], x=sx_, y=sy_,
                 trim=lambda t: io(seg(t, 0.56, 0.88)), op=lambda t: 1.0 if t >= 0.56 else 0.0))
    return sc


def payment_failed():
    sc = Scene("paymentFailed", 300, 300, 1.2)
    pop = lambda t: spring(t, 190, 16)
    sc.add(Layer("shadow", soft_shadow(0, 0, 104, 12, 0.2), x=150, y=240, sx=pop, sy=pop, op=lambda t: seg(t, 0, 0.15)))
    def wob(t):
        u = seg(t, 0.3, 0.9)
        return 9 * math.sin(2 * math.pi * 1.5 * u) * (1 - u)
    sc.add(Layer("card", card_shapes(), x=150, y=160, rot=lambda t: -6 + wob(t), sx=lambda t: 1.2 * pop(t), sy=lambda t: 1.2 * pop(t), op=lambda t: seg(t, 0, 0.08)))
    bp = lambda t: spring(t - 0.55, 150, 15)
    cross = [S(seg_line(-12, -12, 12, 12), None, "#FFFFFF", 8), S(seg_line(12, -12, -12, 12), None, "#FFFFFF", 8)]
    sc.add(Layer("badge", clay_shapes(ellipse(0, 0, 35), "#FF6F59") + cross, x=224, y=104, sx=bp, sy=bp, op=lambda t: seg(t, 0.55, 0.65)))
    return sc


def loading():
    D = 1.2
    sc = Scene("loading", 300, 300, D, loop=True, rest=0.3)
    def racket(c):
        ring = ellipse(0, -30, 30, 38)
        return ([S(ring, "#FFFFFF", op=0.35)] + [S(seg_line(x, -30 - h, x, -30 + h), None, c, 2, 0.45) for x, h in ((-13, 33), (0, 37), (13, 33))]
                + [S(seg_line(-w, -30 + y, w, -30 + y), None, c, 2, 0.45) for y, w in ((-16, 26), (0, 29), (16, 26))]
                + [S(ring, None, c, 8), S(seg_line(0, 10, 0, 56), None, c, 7), S(rrect(-6.5, 46, 13, 34, 6.5), darken(c, 0.25))])
    def pulse(t, at):
        d = min(abs(t - at), abs(t - at - D), abs(t - at + D))
        return math.exp(-(d / 0.09) ** 2)
    sc.add(Layer("racket-left", racket("#0F9D8F"), x=62, y=178, rot=lambda t: -24 + 22 * pulse(t, 0)))
    sc.add(Layer("racket-right", racket("#FF6F59"), x=238, y=178, rot=lambda t: 24 - 22 * pulse(t, 0.6)))
    def tri(t):
        u = (t % D) / (D / 2.0)
        return u if u <= 1 else 2 - u
    def px(t):
        return lerp(96, 204, tri(t))
    def py(t):
        return 142 - 66 * 4 * tri(t) * (1 - tri(t))
    def prot(t):
        e = 0.004
        tm = (t % D)
        going_right = tm < D / 2.0 - 1e-9
        a, b = (tm + e, tm + 2 * e) if tm < e else (tm - e, tm + e)
        if abs(tm - D / 2.0) < e:
            a, b = tm + e, tm + 2 * e
        if abs(tm - D) < 1e-9:
            a, b = e, 2 * e
        ang = math.degrees(math.atan2(py(b) - py(a), px(b) - px(a)))
        return ang - 90
    sc.add(Layer("shadow", soft_shadow(0, 0, 20, 5, 0.22), x=px, y=262, sx=lambda t: 1 - 0.45 * 4 * tri(t) * (1 - tri(t)), op=lambda t: 1 - 0.5 * 4 * tri(t) * (1 - tri(t))))
    sc.add(Layer("shuttle", shuttle(0.105, 0), x=px, y=py, rot=prot))
    return sc


def unwrap(sc, name):
    """Keep rotation samples continuous so linear interpolation takes the short way round."""
    for L in sc.layers:
        if L.name == name and callable(L.tr["rot"]):
            f = L.tr["rot"]
            ts = sc.times()
            vals, prev = {}, None
            for t in ts:
                v = f(t)
                if prev is not None:
                    while v - prev > 180:
                        v -= 360
                    while v - prev < -180:
                        v += 360
                vals[round(t, 5)] = v
                prev = v
            L.tr["rot"] = (lambda vals, f: lambda t: vals.get(round(t, 5), f(t)))(vals, f)


def emit(sc, fname, bg=None, frames=8, dark_bg=None):
    os.makedirs(TEST, exist_ok=True)
    write(os.path.join(AN, fname + ".svg"), smil_svg(sc))
    write(os.path.join(AN, fname + ".static.svg"), frame_svg(sc, sc.rest))
    with open(os.path.join(AN, fname + ".lottie.json"), "w", encoding="ascii") as fh:
        json.dump(lottie(sc), fh, separators=(",", ":"))
    data = rn_data(sc)
    ts = ("// Generated by the Rally brand build. Do not edit by hand.\nimport type { ClayScene } from '../ClayPlayer';\n\n"
          "export const %s: ClayScene = %s;\n" % (sc.name, json.dumps(data, separators=(",", ":"))))
    write(os.path.join(RN, sc.name + ".ts"), ts)
    pngs = []
    for i in range(frames):
        t = sc.dur * i / float(frames - 1)
        p = os.path.join(TEST, "%s-%02d.svg" % (fname, i))
        write(p, frame_svg(sc, t, bg or "#F8FAFC"))
        render(p, p[:-4] + ".png", 300)
        pngs.append(p[:-4] + ".png")
    out = os.path.join(PREV, "anim-%s.png" % fname)
    subprocess.run(["montage"] + pngs + ["-tile", "%dx1" % frames, "-geometry", "+4+4", "-background", "#FFFFFF", out], check=True)
    return out


if __name__ == "__main__":
    strips = []
    for dark in (False, True):
        sc = splash(dark)
        strips.append(emit(sc, "splash-dark" if dark else "splash-light", "#032B27" if dark else "#FBF7F0", 10))
        ic = icon_scene(dark)
        p = os.path.join(SRCDIR, "splash", "splash-icon-%s.svg" % ("dark" if dark else "light"))
        write(p, frame_svg(ic, 0))
        render(p, os.path.join(SP, "splash-icon-%s.png" % ("dark" if dark else "light")), 1024)
        bgc = "#032B27" if dark else "#FBF7F0"
        full = ('<svg xmlns="http://www.w3.org/2000/svg" width="1284" height="2778" viewBox="0 0 1284 2778"><rect width="1284" height="2778" fill="%s"/>'
                '<g transform="translate(462 1209) scale(3)">%s</g></svg>' % (bgc, frame_svg(ic, 0, prefix="s").split(">", 1)[1].rsplit("</svg>", 1)[0]))
        p2 = os.path.join(SRCDIR, "splash", "splash-screen-%s.svg" % ("dark" if dark else "light"))
        write(p2, full)
        render(p2, os.path.join(SP, "splash-%s.png" % ("dark" if dark else "light")), 1284)
    for fn, name in ((booking_confirmed, "booking-confirmed"), (joined_game, "joined-game"), (payment_success, "payment-success"),
                     (payment_failed, "payment-failed"), (loading, "loading")):
        sc = fn()
        if name == "loading":
            unwrap(sc, "shuttle")
        strips.append(emit(sc, name, None, 9))
    subprocess.run(["convert"] + strips + ["-background", "#FFFFFF", "-append", os.path.join(PREV, "animations.png")], check=True)
    for s in strips:
        os.remove(s)
    print("anim done")
