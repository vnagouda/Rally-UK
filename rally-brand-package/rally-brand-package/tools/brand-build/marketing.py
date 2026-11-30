"""Store and marketing assets. ASCII only."""
import json
import subprocess
from clay import *
from brand import NAME

MK = os.path.join(PK, "marketing")
MS = os.path.join(SRCDIR, "marketing")
TAG = "Book. Play. Repeat."


def bg(doc, w, h, c1, c2, glow=True):
    k = doc.uid("bg")
    doc.d(k, '<linearGradient id="%s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient>'
             '<radialGradient id="%sg" cx="0.2" cy="0.1" r="0.9"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.26"/>'
             '<stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>' % (k, c1, c2, k))
    s = '<rect width="%s" height="%s" fill="url(#%s)"/>' % (w, h, k)
    if glow:
        s += '<rect width="%s" height="%s" fill="url(#%sg)"/>' % (w, h, k)
    return s


def big_shuttle(doc, x, y, s, rot=38, trail=True):
    return at(x, y, o_shuttle(doc, trail), s, rot)


def lock_white(doc, x, y, h, anchor="start", col="#FFFFFF"):
    """Mono shuttle + wordmark, height h, baseline-aligned block."""
    S = h * 0.98
    ww = txt_w(NAME, "display", S, 0.012)
    cap = text_path(NAME, "display", S)[2]
    W = h + h * 0.1 + ww
    x0 = {"start": x, "middle": x - W / 2.0, "end": x - W}[anchor]
    return at(x0, y, o_mono(doc, col, h)) + '<g id="wordmark">%s</g>' % txt(NAME, "display", S, col, x0 + h * 1.1, y + h / 2.0 + cap / 2.0, "start", 0.012)


SCHEMES = [("#25C2B3", "#0A766C", "#FFFFFF", "#E6F6F4"), ("#FBF7F0", "#F1E9DA", "#06433D", "#0B7F74"), ("#FF8A75", "#E85A45", "#032B27", "#032B27"),
           ("#0B5F57", "#032B27", "#FFFFFF", "#5FD0C4"), ("#E6F6F4", "#C5ECE7", "#06433D", "#0B7F74"), ("#19B5A5", "#086B62", "#FFFFFF", "#E6F6F4")]
HEADS = [("Book a court", "in seconds", "book-a-court"), ("Games that fit", "your level", "games-your-level"), ("Split the cost,", "not the hassle", "split-the-cost"),
         ("Know who you", "are playing with", "know-your-players"), ("Every club,", "one app", "every-club"), ("Your bookings,", "sorted", "your-bookings")]
SIZES = [("iphone-6.9", 1290, 2796), ("iphone-6.5", 1242, 2688), ("ipad-13", 2064, 2752), ("android-phone", 1080, 1920)]


def screenshots():
    manifest = {}
    prev = []
    for key, W, H in SIZES:
        pad = key.startswith("ipad")
        for i, ((l1, l2, slug), (c1, c2, ink, sub)) in enumerate(zip(HEADS, SCHEMES), 1):
            d = Doc(W, H)
            d.add(bg(d, W, H, c1, c2))
            fs = W * (0.085 if pad else 0.128)
            top = H * (0.085 if pad else 0.075)
            d.add(txt(l1, "display", fs, ink, W / 2.0, top + fs * 0.74, "middle", 0.005), txt(l2, "display", fs, ink, W / 2.0, top + fs * 1.78, "middle", 0.005))
            fw = W * (0.6 if pad else 0.8)
            fx = (W - fw) / 2.0
            fy = top + fs * 2.45
            fh = H - fy + 200
            r = fw * 0.115
            b = fw * 0.028
            d.add(at(W * (0.9 if i % 2 else 0.1), fy + (40 if pad else 10), o_shuttle(d, True), W / 2600.0, 38 if i % 2 else -38))
            d.add(clay(d, rr(fx, fy, fw, fh, r), "#FFFFFF", ds=W / 50.0, hl=0, sh=0.06, op=0.3))
            sx, sy, sw, sh = fx + b, fy + b, fw - 2 * b, H - (fy + b)
            d.add('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%.1f" fill="#F8FAFC"/>' % (sx, sy, sw, fh, r - b))
            d.add(at(W * (0.07 if i % 2 else 0.93), fy - fs * 0.2, o_sparkle(sub, W * 0.022, 0.9)), at(W * (0.12 if i % 2 else 0.88), H * 0.6, o_sparkle(sub, W * 0.014, 0.7)))
            name = "%s-frame-%d-%s" % (key, i, slug)
            svg = os.path.join(MS, "store-screenshots", key, name + ".svg")
            png = os.path.join(MK, "store-screenshots", key, name + ".png")
            d.save(svg, png, W, opaque=True)
            manifest.setdefault(key, {"width": W, "height": H, "frames": {}})["frames"][name] = {
                "screen": {"x": round(sx), "y": round(sy), "width": round(sw), "height": round(sh), "cornerRadius": round(r - b)}, "headline": l1 + " " + l2}
            if key == "iphone-6.9":
                prev.append(png)
    with open(os.path.join(MK, "store-screenshots", "frames.json"), "w", encoding="ascii") as fh:
        json.dump(manifest, fh, indent=2)
    subprocess.run(["montage"] + prev + ["-tile", "6x1", "-geometry", "258x559+8+8", "-background", "#FFFFFF", os.path.join(PREV, "store-screenshots.png")], check=True)


def hero(W, H, name, folder, scale=1.0, layout="wide", opaque=True, png_w=None):
    d = Doc(W, H)
    d.add(bg(d, W, H, "#25C2B3", "#0A766C"))
    if layout == "wide":
        lh = H * 0.24
        d.add(lock_white(d, W * 0.07, H * 0.5 - lh * 0.95, lh))
        d.add(txt(TAG, "bodysemi", H * 0.085, "#E6F6F4", W * 0.07, H * 0.5 + lh * 0.72))
        d.add(big_shuttle(d, W * 0.78, H * 0.52, H / 620.0))
    else:
        lh = W * 0.15
        d.add(big_shuttle(d, W * 0.5, H * 0.4, W / 900.0))
        d.add(lock_white(d, W / 2.0, H * 0.68, lh, "middle"))
        d.add(txt(TAG, "bodysemi", W * 0.055, "#E6F6F4", W / 2.0, H * 0.68 + lh * 1.55, "middle"))
    for (x, y, q) in ((0.04, 0.12, 0.02), (0.96, 0.9, 0.016), (0.55, 0.1, 0.012)):
        d.add(at(W * x, H * y, o_sparkle("#FFFFFF", max(W, H) * q, 0.55)))
    png = os.path.join(folder, name + ".png")
    d.save(os.path.join(MS, name + ".svg"), png, png_w or W, opaque=opaque)
    return png


def poster(name, wmm, hmm):
    W, H = wmm * 10, hmm * 10
    d = Doc(W, H)
    d.add(bg(d, W, H, "#25C2B3", "#0A766C"))
    d.add(big_shuttle(d, W * 0.5, H * 0.245, W / 1900.0))
    hs = W * 0.175
    for i, word in enumerate(TAG.split()):
        d.add(txt(word, "display", hs, "#FFFFFF", W / 2.0, H * 0.435 + i * hs * 0.88, "middle", 0.005))
    cw, ch = W * 0.84, H * 0.2
    cx, cy = (W - cw) / 2.0, H * 0.745
    d.add(clay(d, rr(cx, cy, cw, ch, W * 0.045), "#FFFFFF", ds=W / 90.0, hl=0, sh=0.05))
    q = ch * 0.78
    qx, qy = cx + ch * 0.11, cy + ch * 0.11
    d.add('<g id="qr-area"><rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%.1f" fill="#F1F5F9" stroke="#5FD0C4" stroke-width="%.1f" stroke-dasharray="%.1f %.1f"/>%s%s</g>'
          % (qx, qy, q, q, W * 0.015, W * 0.004, W * 0.012, W * 0.012,
             txt("QR CODE", "bodysemi", q * 0.12, "#64748B", qx + q / 2.0, qy + q / 2.0, "middle", 0.08),
             txt("place here", "body", q * 0.085, "#64748B", qx + q / 2.0, qy + q / 2.0 + q * 0.13, "middle")))
    tx = qx + q + ch * 0.14
    avail = cx + cw - ch * 0.12 - tx

    def fit(text, font, want):
        return min(want, avail / txt_w(text, font, 1.0))
    d.add(txt("Scan to book a court", "display", fit("Scan to book a court", "display", ch * 0.24), "#06433D", tx, cy + ch * 0.38))
    d.add(txt("and join games at this club.", "body", fit("and join games at this club.", "body", ch * 0.12), "#334155", tx, cy + ch * 0.56))
    d.add('<g id="short-url">%s</g>' % txt("rally.example/your-club", "bodysemi", fit("rally.example/your-club", "bodysemi", ch * 0.12), "#0B7F74", tx, cy + ch * 0.8))
    d.add(lock_white(d, W / 2.0, H * 0.04, W * 0.085, "middle"))
    svg = d.svg().replace('width="%d" height="%d"' % (W, H), 'width="%dmm" height="%dmm"' % (wmm, hmm), 1)
    p = os.path.join(MK, "print", name + ".svg")
    write(p, svg)
    subprocess.run(["rsvg-convert", "-f", "pdf", "-o", p[:-4] + ".pdf", p], check=True)
    render(p, os.path.join(PREV, name + ".png"), 700)
    return os.path.join(PREV, name + ".png")


def build():
    screenshots()
    hero(1024, 500, "play-feature-graphic-1024x500", os.path.join(ASSETS, "icons", "store"))
    soc = os.path.join(MK, "social")
    pv = [hero(1200, 630, "og-share-1200x630", soc), hero(1500, 500, "banner-1500x500", soc),
          hero(1080, 1080, "post-square-1080", soc, layout="tall"), hero(1080, 1920, "story-1080x1920", soc, layout="tall")]
    em = os.path.join(MK, "email")
    pv.append(hero(600, 200, "email-header-600x200", em, png_w=1200))
    d = Doc(240, 80)
    d.add(at(8, 14, o_icon_tile(d, 52)), '<g id="wordmark">%s</g>' % txt(NAME, "display", 52, "#06433D", 72, 58, "start", 0.012))
    d.save(os.path.join(MS, "email-footer-logo.svg"), os.path.join(em, "email-footer-logo.png"), 480)
    d = Doc(512, 512)
    d.add(bg(d, 512, 512, "#E6F6F4", "#C5ECE7", False), ground(256, 420, 120, 16, 0.14), at(250, 250, o_bell(d), 1.5, -10), at(388, 150, o_shuttle(d), 0.3, 40),
          at(110, 130, o_sparkle("#FF6F59", 20)), at(420, 380, o_sparkle("#0F9D8F", 16)))
    d.save(os.path.join(MS, "push-banner-512.svg"), os.path.join(MK, "in-app", "push-banner-512.png"), 512, opaque=True)
    pv.append(os.path.join(MK, "in-app", "push-banner-512.png"))
    posters = [poster("poster-a5", 148, 210), poster("poster-a4", 210, 297)]
    subprocess.run(["montage"] + pv + posters + ["-tile", "4x", "-geometry", "460x460+8+8", "-background", "#FFFFFF", os.path.join(PREV, "marketing.png")], check=True)
    print("marketing done")


if __name__ == "__main__":
    build()
