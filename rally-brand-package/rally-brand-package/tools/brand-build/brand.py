"""Logo lockups. ASCII only. The wordmark lives in <g id="wordmark"> in every file so it can be swapped."""
from clay import *

BR = os.path.join(ASSETS, "brand")
NAME = "Rally"
I = 256
CLEAR = 54  # cork height at this icon size: the clear-space unit


def mark(doc, variant, size=I):
    if variant == "color-light":
        return o_icon_tile(doc, size)
    if variant == "color-dark":
        return o_icon_tile(doc, size)
    col = "#FFFFFF" if variant == "white" else "#06433D"
    return o_mono(doc, col, size)


def ink(variant):
    return {"color-light": "#06433D", "color-dark": "#FFFFFF", "white": "#FFFFFF", "teal900": "#06433D"}[variant]


def wordmark(size, color, x, y, anchor="start"):
    return '<g id="wordmark">%s</g>' % txt(NAME, "display", size, color, x, y, anchor, 0.012)


def lockup(doc, kind, variant):
    c = CLEAR
    if kind == "primary":
        S = 250
        ww = txt_w(NAME, "display", S, 0.012)
        cap = text_path(NAME, "display", S)[2]
        gap = 64 if variant.startswith("color") else 30
        W, H = c + I + gap + ww + c, I + 2 * c
        g = at(c, c, mark(doc, variant)) + wordmark(S, ink(variant), c + I + gap, c + I / 2.0 + cap / 2.0)
    elif kind == "stacked":
        S = 190
        ww = txt_w(NAME, "display", S, 0.012)
        cap = text_path(NAME, "display", S)[2]
        W = max(I, ww) + 2 * c
        H = c + I + 44 + cap + c
        g = at(W / 2.0 - I / 2.0, c, mark(doc, variant)) + wordmark(S, ink(variant), W / 2.0, c + I + 44 + cap, "middle")
    elif kind == "wordmark":
        S = 250
        ww = txt_w(NAME, "display", S, 0.012)
        cap = text_path(NAME, "display", S)[2]
        W, H = ww + 2 * c, cap + 2 * c
        g = wordmark(S, ink(variant), c, c + cap)
    else:
        W, H = I + 2 * c, I + 2 * c
        g = at(c, c, mark(doc, variant))
    return g, int(round(W)), int(round(H))


BG = {"color-light": "#FBF7F0", "color-dark": "#032B27", "white": "#0F9D8F", "teal900": "#E6F6F4"}


def build():
    cells = []
    for kind in ("primary", "stacked", "wordmark", "icon"):
        for variant in ("color-light", "color-dark", "white", "teal900"):
            tmp = Doc(10, 10)
            g, W, H = lockup(tmp, kind, variant)
            d = Doc(W, H)
            g, W, H = lockup(d, kind, variant)
            d.add(g)
            name = "logo-%s-%s" % (kind, variant)
            d.save(os.path.join(BR, name + ".svg"), os.path.join(BR, name + ".png"), W * 2)
            cells.append((kind, variant, W, H))
    # admin and powered-by
    for variant in ("color-light", "color-dark"):
        tmp = Doc(10, 10)
        g, W, H = lockup(tmp, "primary", variant)
        tw = txt_w("ADMIN", "bodysemi", 64, 0.1)
        d = Doc(W + tw + 110, H)
        g, W, H = lockup(d, "primary", variant)
        chipc, tc = ("#C5ECE7", "#06433D") if variant == "color-light" else ("#0B7F74", "#FFFFFF")
        d.add(g, '<rect x="%s" y="%s" width="%s" height="104" rx="52" fill="%s"/>' % (W - 20, H / 2.0 - 52, tw + 84, chipc),
              txt("ADMIN", "bodysemi", 64, tc, W + 22, H / 2.0 + 23, "start", 0.1))
        n = "logo-admin-%s" % variant
        d.save(os.path.join(BR, n + ".svg"), os.path.join(BR, n + ".png"), d.w)
    for variant, col, sub in (("neutral", "#1E293B", "#64748B"), ("white", "#FFFFFF", "#FFFFFF")):
        pw = txt_w("Powered by", "body", 76)
        ww = txt_w(NAME, "display", 150, 0.012)
        W, H = int(40 + pw + 36 + 120 + 14 + ww + 40), 200
        d = Doc(W, H)
        d.add(txt("Powered by", "body", 76, sub, 40, 126, op=0.9 if variant == "white" else 1), at(40 + pw + 36, 40, o_mono(d, col, 120)),
              '<g id="wordmark">%s</g>' % txt(NAME, "display", 150, col, 40 + pw + 36 + 120 + 14, 153, "start", 0.012))
        n = "powered-by-%s" % variant
        d.save(os.path.join(BR, n + ".svg"), os.path.join(BR, n + ".png"), W)
    # preview sheet
    P = Doc(2600, 1900, "#FFFFFF")
    y = 40
    for kind in ("primary", "stacked", "wordmark", "icon"):
        x = 40
        rowh = 0
        for variant in ("color-light", "color-dark", "white", "teal900"):
            g, W, H = lockup(P, kind, variant)
            k = 0.62
            P.add('<rect x="%s" y="%s" width="610" height="%s" rx="28" fill="%s"/>' % (x, y, H * k + 60, BG[variant]))
            P.add(at(x + 305 - W * k / 2.0, y + 30, g, k))
            x += 640
            rowh = max(rowh, H * k + 60)
        y += rowh + 30
    P.h = int(y + 10)
    P.body[0] = '<rect width="2600" height="%d" fill="#FFFFFF"/>' % P.h
    P.save(os.path.join(SRCDIR, "previews", "logos.svg"), os.path.join(PREV, "logos.png"), 1500)
    print("brand done")


if __name__ == "__main__":
    build()
