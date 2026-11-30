"""Tiny animation compiler: one scene model, three outputs (SMIL SVG, Lottie JSON, React Native data).
Filter-free clay look (gradients only) so it renders the same in all three. ASCII only."""
import json
import math
import re
from clay import hex2rgb, lighten, darken, INK

FPS = 30


# ------------------------------------------------------------------ geometry
def parse(d):
    """SVG path (M L H V C Q Z, abs or rel) -> list of subpaths {start, segs[(c1,c2,p)], closed}."""
    toks = re.findall(r"[MLHVCQZmlhvcqz]|-?\d*\.?\d+(?:e-?\d+)?", d)
    out, cur, i, cmd = [], None, 0, None
    x = y = 0.0

    def num():
        nonlocal i
        v = float(toks[i])
        i += 1
        return v

    while i < len(toks):
        if re.match(r"[A-Za-z]", toks[i]):
            cmd = toks[i]
            i += 1
            if cmd in "Zz":
                cur["closed"] = True
                x, y = cur["start"]
                continue
        rel = cmd.islower()
        c = cmd.upper()
        if c == "M":
            nx, ny = num(), num()
            if rel:
                nx, ny = x + nx, y + ny
            cur = {"start": (nx, ny), "segs": [], "closed": False}
            out.append(cur)
            x, y = nx, ny
            cmd = "l" if rel else "L"
        elif c in "LHV":
            if c == "L":
                nx, ny = num(), num()
                if rel:
                    nx, ny = x + nx, y + ny
            elif c == "H":
                nx = num() + (x if rel else 0)
                ny = y
            else:
                ny = num() + (y if rel else 0)
                nx = x
            cur["segs"].append(((x + (nx - x) / 3.0, y + (ny - y) / 3.0), (x + 2 * (nx - x) / 3.0, y + 2 * (ny - y) / 3.0), (nx, ny)))
            x, y = nx, ny
        elif c == "C":
            v = [num() for _ in range(6)]
            if rel:
                v = [v[k] + (x if k % 2 == 0 else y) for k in range(6)]
            cur["segs"].append(((v[0], v[1]), (v[2], v[3]), (v[4], v[5])))
            x, y = v[4], v[5]
        elif c == "Q":
            v = [num() for _ in range(4)]
            if rel:
                v = [v[k] + (x if k % 2 == 0 else y) for k in range(4)]
            c1 = (x + 2 / 3.0 * (v[0] - x), y + 2 / 3.0 * (v[1] - y))
            c2 = (v[2] + 2 / 3.0 * (v[0] - v[2]), v[3] + 2 / 3.0 * (v[1] - v[3]))
            cur["segs"].append((c1, c2, (v[2], v[3])))
            x, y = v[2], v[3]
    return out


K = 0.5522847498


def ellipse(cx, cy, rx, ry=None):
    ry = rx if ry is None else ry
    kx, ky = rx * K, ry * K
    return [{"start": (cx + rx, cy), "closed": True, "segs": [
        ((cx + rx, cy + ky), (cx + kx, cy + ry), (cx, cy + ry)),
        ((cx - kx, cy + ry), (cx - rx, cy + ky), (cx - rx, cy)),
        ((cx - rx, cy - ky), (cx - kx, cy - ry), (cx, cy - ry)),
        ((cx + kx, cy - ry), (cx + rx, cy - ky), (cx + rx, cy))]}]


def rrect(x, y, w, h, r):
    k = r * (1 - K)
    d = ("M %s %s L %s %s C %s %s %s %s %s %s L %s %s C %s %s %s %s %s %s L %s %s C %s %s %s %s %s %s L %s %s C %s %s %s %s %s %s Z" % (
        x + r, y, x + w - r, y, x + w - k, y, x + w, y + k, x + w, y + r,
        x + w, y + h - r, x + w, y + h - k, x + w - k, y + h, x + w - r, y + h,
        x + r, y + h, x + k, y + h, x, y + h - k, x, y + h - r,
        x, y + r, x, y + k, x + k, y, x + r, y))
    return parse(d)


def tf(path, s=1.0, rot=0.0, tx=0.0, ty=0.0, sx=None, sy=None):
    sx = s if sx is None else sx
    sy = s if sy is None else sy
    a = math.radians(rot)
    ca, sa = math.cos(a), math.sin(a)

    def f(p):
        px, py = p[0] * sx, p[1] * sy
        return (px * ca - py * sa + tx, px * sa + py * ca + ty)
    return [{"start": f(sp["start"]), "closed": sp["closed"], "segs": [(f(a1), f(b1), f(c1)) for a1, b1, c1 in sp["segs"]]} for sp in path]


def r2(v):
    v = round(v, 4) if 0 < abs(v) < 1 else round(v, 2)
    return int(v) if v == int(v) else v


def to_d(path):
    o = []
    for sp in path:
        o.append("M%s %s" % (r2(sp["start"][0]), r2(sp["start"][1])))
        for c1, c2, p in sp["segs"]:
            o.append("C%s %s %s %s %s %s" % (r2(c1[0]), r2(c1[1]), r2(c2[0]), r2(c2[1]), r2(p[0]), r2(p[1])))
        if sp["closed"]:
            o.append("Z")
    return "".join(o)


def bbox(path):
    xs, ys = [], []
    for sp in path:
        pts = [sp["start"]] + [q for seg in sp["segs"] for q in seg]
        xs += [p[0] for p in pts]
        ys += [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def length(path):
    L = 0.0
    for sp in path:
        p0 = sp["start"]
        for c1, c2, p3 in sp["segs"]:
            prev = p0
            for i in range(1, 21):
                t = i / 20.0
                m = 1 - t
                q = (m ** 3 * p0[0] + 3 * m * m * t * c1[0] + 3 * m * t * t * c2[0] + t ** 3 * p3[0],
                     m ** 3 * p0[1] + 3 * m * m * t * c1[1] + 3 * m * t * t * c2[1] + t ** 3 * p3[1])
                L += math.hypot(q[0] - prev[0], q[1] - prev[1])
                prev = q
            p0 = p3
    return L


# ------------------------------------------------------------------ shapes
def S(path, fill=None, stroke=None, sw=0, op=1.0, draw=False):
    return {"path": path, "fill": fill, "stroke": stroke, "sw": sw, "op": op, "draw": draw}


def lin_clay(path, color, a=0.22, b=0.16):
    x0, y0, x1, y1 = bbox(path)
    w = x1 - x0
    return ("lin", x0 + 0.1 * w, y0, x0 + 0.9 * w, y1, [(0, lighten(color, a), 1), (0.5, color, 1), (1, darken(color, b), 1)])


def clay_shapes(path, color, hl=0.5, sh=0.2, a=0.22, b=0.16):
    x0, y0, x1, y1 = bbox(path)
    w, h = x1 - x0, y1 - y0
    out = [S(path, lin_clay(path, color, a, b))]
    if hl:
        out.append(S(path, ("rad", x0 + 0.28 * w, y0 + 0.16 * h, 0.8 * max(w, h), [(0, "#FFFFFF", 0.95 * hl), (1, "#FFFFFF", 0)])))
    if sh:
        out.append(S(path, ("lin", x0 + 0.25 * w, y0 + 0.15 * h, x0 + 0.9 * w, y1, [(0, "#06433D", 0), (1, "#06433D", 0.9 * sh)])))
    return out


def soft_shadow(cx, cy, rx, ry, op=0.2):
    return [S(ellipse(cx, cy, rx * k, ry * k), "#06433D", op=op / 3.0) for k in (1.0, 0.8, 0.6)]


# ------------------------------------------------------------------ easing
def clamp(v, a=0.0, b=1.0):
    return max(a, min(b, v))


def seg(t, a, b):
    return clamp((t - a) / float(b - a))


def out3(u):
    return 1 - (1 - u) ** 3


def in3(u):
    return u ** 3


def in2(u):
    return u * u


def io(u):
    return u * u * (3 - 2 * u)


def spring(t, stiffness=180.0, damping=12.0, mass=1.0):
    """Unit step response of a damped spring, 0 -> 1 with overshoot. t in seconds from start."""
    if t <= 0:
        return 0.0
    w0 = math.sqrt(stiffness / mass)
    z = damping / (2 * math.sqrt(stiffness * mass))
    if z >= 1:
        return 1 - math.exp(-w0 * t) * (1 + w0 * t)
    wd = w0 * math.sqrt(1 - z * z)
    return 1 - math.exp(-z * w0 * t) * (math.cos(wd * t) + (z * w0 / wd) * math.sin(wd * t))


def lerp(a, b, u):
    return a + (b - a) * u


class Layer:
    def __init__(self, name, shapes, x=0, y=0, sx=1, sy=1, rot=0, op=1, trim=None):
        self.name, self.shapes = name, shapes
        self.tr = {"x": x, "y": y, "sx": sx, "sy": sy, "rot": rot, "op": op, "trim": trim}

    def at(self, t):
        o = {}
        for k, v in self.tr.items():
            o[k] = None if v is None else (v(t) if callable(v) else v)
        o["op"] = clamp(o["op"])
        return o

    def half(self):
        b = 1.0
        for s in self.shapes:
            x0, y0, x1, y1 = bbox(s["path"])
            b = max(b, abs(x0) + s["sw"], abs(x1) + s["sw"], abs(y0) + s["sw"], abs(y1) + s["sw"])
        return math.ceil(b + 2)


class Scene:
    def __init__(self, name, w, h, dur, loop=False, rest=None):
        dur = round(dur * FPS) / float(FPS)
        self.name, self.w, self.h, self.dur, self.loop = name, w, h, dur, loop
        self.rest = dur if rest is None else rest
        self.layers = []

    def add(self, *layers):
        self.layers.extend(layers)

    def n(self):
        return int(round(self.dur * FPS)) + 1

    def times(self):
        return [i / float(FPS) for i in range(self.n())]


# ------------------------------------------------------------------ SVG output
class _Grads:
    def __init__(self, prefix):
        self.p, self.items, self.map = prefix, [], {}

    def paint(self, fill):
        if fill is None:
            return "none"
        if isinstance(fill, str):
            return fill
        key = json.dumps(fill)
        if key not in self.map:
            gid = "%s%d" % (self.p, len(self.map))
            stops = "".join('<stop offset="%s" stop-color="%s"%s/>' % (r2(o), c, "" if a == 1 else ' stop-opacity="%s"' % r2(a)) for o, c, a in fill[-1])
            if fill[0] == "lin":
                self.items.append('<linearGradient id="%s" gradientUnits="userSpaceOnUse" x1="%s" y1="%s" x2="%s" y2="%s">%s</linearGradient>'
                                  % (gid, r2(fill[1]), r2(fill[2]), r2(fill[3]), r2(fill[4]), stops))
            else:
                self.items.append('<radialGradient id="%s" gradientUnits="userSpaceOnUse" cx="%s" cy="%s" r="%s">%s</radialGradient>'
                                  % (gid, r2(fill[1]), r2(fill[2]), r2(fill[3]), stops))
            self.map[key] = gid
        return "url(#%s)" % self.map[key]


def _shape_svg(s, g, trim=None, anim=""):
    a = ['d="%s"' % to_d(s["path"]), 'fill="%s"' % g.paint(s["fill"])]
    if s["stroke"]:
        a.append('stroke="%s" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round"' % (g.paint(s["stroke"]), r2(s["sw"])))
    if s["op"] != 1:
        a.append('opacity="%s"' % r2(s["op"]))
    if s["draw"]:
        L = length(s["path"]) + 1
        a.append('stroke-dasharray="%s %s"' % (r2(L), r2(L)))
        if trim is not None:
            a.append('stroke-dashoffset="%s"' % r2(L * (1 - trim)))
        if anim:
            return "<path %s>%s</path>" % (" ".join(a), anim)
    return "<path %s/>" % " ".join(a)


def frame_svg(scene, t, bg=None, prefix=None):
    g = _Grads(prefix or (scene.name + "S"))
    body = []
    for L in scene.layers:
        v = L.at(t)
        if v["op"] <= 0.001:
            continue
        inner = "".join(_shape_svg(s, g, v["trim"] if s["draw"] else None) for s in L.shapes)
        body.append('<g transform="translate(%s %s) rotate(%s) scale(%s %s)" opacity="%s">%s</g>'
                    % (r2(v["x"]), r2(v["y"]), r2(v["rot"]), round(v["sx"], 4), round(v["sy"], 4), r2(v["op"]), inner))
    bgr = '<rect width="%s" height="%s" fill="%s"/>' % (scene.w, scene.h, bg) if bg else ""
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="%s" height="%s" viewBox="0 0 %s %s"><defs>%s</defs>%s%s</svg>'
            % (scene.w, scene.h, scene.w, scene.h, "".join(g.items), bgr, "".join(body)))


def _simplify(ts, vals, eps):
    """Drop samples that sit on the straight line between their kept neighbours."""
    n = len(ts)
    keep = [0]
    i = 0
    while i < n - 1:
        j = n - 1
        while j > i + 1:
            ok = True
            for k in range(i + 1, j):
                u = (ts[k] - ts[i]) / (ts[j] - ts[i])
                for a, b, c in zip(vals[i], vals[j], vals[k]):
                    if abs(a + (b - a) * u - c) > eps:
                        ok = False
                        break
                if not ok:
                    break
            if ok:
                break
            j -= 1
        keep.append(j)
        i = j
    return keep


def _track(scene, layer, keys):
    ts = scene.times()
    vals = [[layer.at(t)[k] for k in keys] for t in ts]
    if all(max(abs(v[i] - vals[0][i]) for v in vals) < 1e-4 for i in range(len(keys))):
        return None, vals[0]
    return (ts, vals), vals[0]


def smil_svg(scene, bg=None):
    g = _Grads(scene.name + "A")
    rep = "indefinite" if scene.loop else "1"
    dur = scene.dur
    body = []

    def anim(kind, tr, fmt, eps):
        ts, vals = tr
        keep = _simplify(ts, vals, eps)
        kt = ";".join("%s" % r2(min(1.0, round(ts[i] / dur, 4))) for i in keep)
        vs = ";".join(fmt(vals[i]) for i in keep)
        common = 'dur="%ss" repeatCount="%s" fill="freeze" calcMode="linear" keyTimes="%s" values="%s"' % (r2(dur), rep, kt, vs)
        if kind == "opacity":
            return '<animate attributeName="opacity" %s/>' % common
        return '<animateTransform attributeName="transform" type="%s" %s/>' % (kind, common)

    for L in scene.layers:
        pos, p0 = _track(scene, L, ["x", "y"])
        rot, r0 = _track(scene, L, ["rot"])
        scl, s0 = _track(scene, L, ["sx", "sy"])
        opa, o0 = _track(scene, L, ["op"])
        tri = None
        if L.tr["trim"] is not None:
            tri, t0 = _track(scene, L, ["trim"])
        shapes = []
        for s in L.shapes:
            if s["draw"] and tri:
                ts, vals = tri
                keep = _simplify(ts, vals, 0.004)
                kt = ";".join("%s" % r2(min(1.0, round(ts[i] / dur, 4))) for i in keep)
                L_ = length(s["path"]) + 1
                an = ('<animate attributeName="stroke-dashoffset" dur="%ss" repeatCount="%s" fill="freeze" keyTimes="%s" values="%s"/>'
                      % (r2(dur), rep, kt, ";".join("%s" % r2(L_ * (1 - vals[i][0])) for i in keep)))
                shapes.append(_shape_svg(s, g, vals[0][0], an))
            else:
                shapes.append(_shape_svg(s, g, L.at(0)["trim"] if s["draw"] else None))
        inner = "".join(shapes)
        o = '<g opacity="%s">%s%s</g>' % (r2(o0[0]), anim("opacity", opa, lambda v: "%s" % r2(v[0]), 0.004) if opa else "", inner)
        o = '<g transform="scale(%s %s)">%s%s</g>' % (round(s0[0], 4), round(s0[1], 4),
                                                     anim("scale", scl, lambda v: "%s %s" % (round(v[0], 4), round(v[1], 4)), 0.002) if scl else "", o)
        o = '<g transform="rotate(%s)">%s%s</g>' % (r2(r0[0]), anim("rotate", rot, lambda v: "%s" % r2(v[0]), 0.1) if rot else "", o)
        o = '<g transform="translate(%s %s)">%s%s</g>' % (r2(p0[0]), r2(p0[1]),
                                                         anim("translate", pos, lambda v: "%s %s" % (r2(v[0]), r2(v[1])), 0.08) if pos else "", o)
        body.append(o)
    bgr = '<rect width="%s" height="%s" fill="%s"/>' % (scene.w, scene.h, bg) if bg else ""
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="%s" height="%s" viewBox="0 0 %s %s"><defs>%s</defs>%s%s</svg>'
            % (scene.w, scene.h, scene.w, scene.h, "".join(g.items), bgr, "".join(body)))


# ------------------------------------------------------------------ Lottie output
def _col(c):
    r, g, b = hex2rgb(c)
    return [round(r / 255.0, 4), round(g / 255.0, 4), round(b / 255.0, 4)]


def _st(v):
    return {"a": 0, "k": v}


def _kf(scene, tr, conv, eps, spatial=False):
    ts, vals = tr
    keep = _simplify(ts, vals, eps)
    ks = []
    for n, i in enumerate(keep):
        k = {"t": int(round(ts[i] * FPS)), "s": conv(vals[i])}
        if n < len(keep) - 1:
            if spatial:
                k["i"] = {"x": 0.667, "y": 0.667}
                k["o"] = {"x": 0.333, "y": 0.333}
                k["to"] = [0, 0, 0]
                k["ti"] = [0, 0, 0]
            else:
                m = len(k["s"])
                k["i"] = {"x": [0.667] * m, "y": [0.667] * m}
                k["o"] = {"x": [0.333] * m, "y": [0.333] * m}
        ks.append(k)
    return {"a": 1, "k": ks}


def _lottie_paint(fill, op, stroke=False, sw=0):
    if isinstance(fill, str):
        o = {"ty": "st" if stroke else "fl", "c": _st(_col(fill) + [1]), "o": _st(round(op * 100, 1))}
    else:
        stops = fill[-1]
        k = []
        for off, c, a in stops:
            k += [round(off, 3)] + _col(c)
        if any(a != 1 for _, _, a in stops):
            for off, c, a in stops:
                k += [round(off, 3), round(a, 3)]
        o = {"ty": "gs" if stroke else "gf", "o": _st(round(op * 100, 1)), "g": {"p": len(stops), "k": _st(k)}}
        if fill[0] == "lin":
            o.update({"t": 1, "s": _st([r2(fill[1]), r2(fill[2])]), "e": _st([r2(fill[3]), r2(fill[4])])})
        else:
            o.update({"t": 2, "s": _st([r2(fill[1]), r2(fill[2])]), "e": _st([r2(fill[1] + fill[3]), r2(fill[2])]), "h": _st(0), "a": _st(0)})
    if stroke:
        o.update({"w": _st(r2(sw)), "lc": 2, "lj": 2})
    else:
        o["r"] = 1
    return o


def lottie(scene):
    frames = scene.n() - 1
    layers = []
    for idx, L in enumerate(reversed(scene.layers)):
        pos, p0 = _track(scene, L, ["x", "y"])
        rot, r0 = _track(scene, L, ["rot"])
        scl, s0 = _track(scene, L, ["sx", "sy"])
        opa, o0 = _track(scene, L, ["op"])
        ks = {
            "o": _kf(scene, opa, lambda v: [round(v[0] * 100, 1)], 0.004) if opa else _st(round(o0[0] * 100, 1)),
            "r": _kf(scene, rot, lambda v: [r2(v[0])], 0.1) if rot else _st(r2(r0[0])),
            "p": _kf(scene, pos, lambda v: [r2(v[0]), r2(v[1]), 0], 0.08, True) if pos else _st([r2(p0[0]), r2(p0[1]), 0]),
            "a": _st([0, 0, 0]),
            "s": _kf(scene, scl, lambda v: [round(v[0] * 100, 2), round(v[1] * 100, 2), 100], 0.002) if scl else _st([round(s0[0] * 100, 2), round(s0[1] * 100, 2), 100]),
        }
        tri = None
        if L.tr["trim"] is not None:
            tri, t0 = _track(scene, L, ["trim"])
        groups = []
        for sn, s in enumerate(reversed(L.shapes)):
            it = []
            for sp in s["path"]:
                v = [[r2(sp["start"][0]), r2(sp["start"][1])]]
                ii, oo = [], []
                prev = sp["start"]
                pts = [sp["start"]]
                c1s, c2s = [], []
                for c1, c2, p in sp["segs"]:
                    c1s.append(c1)
                    c2s.append(c2)
                    pts.append(p)
                closed = sp["closed"]
                if closed and len(pts) > 1 and abs(pts[-1][0] - pts[0][0]) < 1e-6 and abs(pts[-1][1] - pts[0][1]) < 1e-6:
                    nv = len(pts) - 1
                    verts = pts[:-1]
                    outs = [c1s[k] for k in range(nv)]
                    ins = [c2s[k - 1] for k in range(nv)]
                else:
                    nv = len(pts)
                    verts = pts
                    outs = [c1s[k] if k < len(c1s) else pts[k] for k in range(nv)]
                    ins = [c2s[k - 1] if k > 0 else pts[k] for k in range(nv)]
                it.append({"ty": "sh", "ks": _st({
                    "i": [[r2(ins[k][0] - verts[k][0]), r2(ins[k][1] - verts[k][1])] for k in range(nv)],
                    "o": [[r2(outs[k][0] - verts[k][0]), r2(outs[k][1] - verts[k][1])] for k in range(nv)],
                    "v": [[r2(verts[k][0]), r2(verts[k][1])] for k in range(nv)], "c": closed})})
            if s["draw"]:
                it.append({"ty": "tm", "s": _st(0), "e": _kf(scene, tri, lambda v: [round(v[0] * 100, 1)], 0.004) if tri else _st(100), "o": _st(0), "m": 1})
            if s["stroke"]:
                it.append(_lottie_paint(s["stroke"], s["op"], True, s["sw"]))
            if s["fill"]:
                it.append(_lottie_paint(s["fill"], s["op"]))
            it.append({"ty": "tr", "p": _st([0, 0]), "a": _st([0, 0]), "s": _st([100, 100]), "r": _st(0), "o": _st(100), "sk": _st(0), "sa": _st(0)})
            groups.append({"ty": "gr", "nm": "s%d" % sn, "it": it})
        layers.append({"ddd": 0, "ind": idx + 1, "ty": 4, "nm": L.name, "sr": 1, "ks": ks, "ao": 0, "shapes": groups,
                       "ip": 0, "op": frames + 1, "st": 0, "bm": 0})
    return {"v": "5.7.4", "fr": FPS, "ip": 0, "op": frames + 1, "w": scene.w, "h": scene.h, "nm": scene.name, "ddd": 0, "assets": [], "layers": layers}


# ------------------------------------------------------------------ React Native data
def rn_data(scene):
    ts = scene.times()
    gid = [0]

    def paint(f):
        if f is None or isinstance(f, str):
            return f
        gid[0] += 1
        o = {"id": "%s_g%d" % (scene.name, gid[0]), "t": f[0], "stops": [{"o": r2(a), "c": c, "a": r2(al)} for a, c, al in f[-1]]}
        if f[0] == "lin":
            o.update({"x1": r2(f[1]), "y1": r2(f[2]), "x2": r2(f[3]), "y2": r2(f[4])})
        else:
            o.update({"cx": r2(f[1]), "cy": r2(f[2]), "r": r2(f[3])})
        return o

    layers = []
    rest_i = min(len(ts) - 1, int(round(scene.rest * FPS)))
    for L in scene.layers:
        tracks = {}
        for k in ("x", "y", "sx", "sy", "rot", "op", "trim"):
            if L.tr[k] is None:
                continue
            vals = [round(L.at(t)[k], 3) for t in ts]
            tracks[k] = vals[0] if max(vals) - min(vals) < 1e-4 else vals
        shapes = []
        for s in L.shapes:
            o = {"d": to_d(s["path"])}
            if s["fill"]:
                o["fill"] = paint(s["fill"])
            if s["stroke"]:
                o["stroke"] = paint(s["stroke"])
                o["sw"] = r2(s["sw"])
            if s["op"] != 1:
                o["op"] = r2(s["op"])
            if s["draw"]:
                o["len"] = r2(length(s["path"]) + 1)
            shapes.append(o)
        layers.append({"name": L.name, "b": L.half(), "shapes": shapes, "tracks": tracks})
    return {"name": scene.name, "w": scene.w, "h": scene.h, "duration": int(round(scene.dur * 1000)), "loop": scene.loop,
            "frames": len(ts), "rest": rest_i, "layers": layers}
