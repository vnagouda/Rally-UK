"""UI icons, badges, pins, court and avatars. ASCII only."""
from clay import *

UI = os.path.join(ASSETS, "icons-ui")

ICONS = {
    "tab-home": ['<path d="M3 10.5 12 3l9 7.5"/>', '<path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>'],
    "tab-search": ['<circle cx="11" cy="11" r="7"/>', '<path d="M20 20l-3.9-3.9"/>'],
    "tab-games": ['<circle cx="9" cy="8" r="3.5"/>', '<path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/>',
                  '<path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/>', '<path d="M18 14.3c2.2.8 3.5 2.8 3.5 5.7"/>'],
    "tab-bookings": ['<rect x="3" y="5" width="18" height="16" rx="3"/>', '<path d="M3 10h18"/>', '<path d="M8 3v4"/>',
                     '<path d="M16 3v4"/>', '<path d="M9 15.5l2 2 4-4"/>'],
    "tab-profile": ['<circle cx="12" cy="8" r="4"/>', '<path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'],
    "court": ['<rect x="3" y="5" width="18" height="14" rx="2"/>', '<path d="M12 5v14"/>', '<path d="M7.5 5v14"/>',
              '<path d="M16.5 5v14"/>', '<path d="M3 12h4.5"/>', '<path d="M16.5 12H21"/>'],
    "shuttlecock": ['<path d="M9.6 16.6 6 5.5c1.6-1.3 3.7-2 6-2s4.4.7 6 2l-3.6 11.1"/>', '<path d="M12 3.5v12.5"/>',
                    '<path d="M7.4 10c3 .9 6.2.9 9.2 0"/>', '<circle cx="12" cy="18.5" r="2.5"/>'],
    "racket": ['<ellipse cx="14.5" cy="8.5" rx="5" ry="6.5" transform="rotate(40 14.5 8.5)"/>', '<path d="M10.6 13.2 3.5 21"/>',
               '<path d="M13.2 3.2v10.6M16 2.4v12.2M10.2 6.8h8.6M9.8 10.2h9.4" stroke-width="1.1" transform="rotate(40 14.5 8.5)"/>'],
    "clock": ['<circle cx="12" cy="12" r="9"/>', '<path d="M12 7v5l3 2"/>'],
    "location-pin": ['<path d="M12 21.5s7-6.2 7-11.5a7 7 0 1 0-14 0c0 5.3 7 11.5 7 11.5z"/>', '<circle cx="12" cy="10" r="2.5"/>'],
    "filter": ['<path d="M4 6h16"/>', '<path d="M7 12h10"/>', '<path d="M10 18h4"/>'],
    "share": ['<path d="M12 15V3"/>', '<path d="M8 7l4-4 4 4"/>', '<path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>'],
    "calendar": ['<rect x="3" y="5" width="18" height="16" rx="3"/>', '<path d="M3 10h18"/>', '<path d="M8 3v4"/>', '<path d="M16 3v4"/>'],
    "wallet": ['<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H17a2 2 0 0 1 2 2v1"/>',
               '<path d="M3 7.5v10A2.5 2.5 0 0 0 5.5 20H19a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2H5.5A2.5 2.5 0 0 1 3 7.5"/>',
               '<path d="M16.5 14h.01"/>'],
    "bell": ['<path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15z"/>', '<path d="M10 21.5h4"/>'],
    "star": ['<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/>'],
    "chat": ['<path d="M4 4.5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z"/>'],
    "check": ['<path d="M5 12.5l4.5 4.5L19 7.5"/>'],
    "close": ['<path d="M6 6l12 12"/>', '<path d="M18 6 6 18"/>'],
    "chevron-left": ['<path d="M15 5l-7 7 7 7"/>'],
    "chevron-right": ['<path d="M9 5l7 7-7 7"/>'],
    "chevron-up": ['<path d="M5 15l7-7 7 7"/>'],
    "chevron-down": ['<path d="M5 9l7 7 7-7"/>'],
    "info": ['<circle cx="12" cy="12" r="9"/>', '<path d="M12 11v5.5"/>', '<path d="M12 7.6h.01"/>'],
    "warning": ['<path d="M12 3.5l9.5 16.5h-19z"/>', '<path d="M12 10v4.5"/>', '<path d="M12 17.2h.01"/>'],
}

FILLED = {
    "tab-home": '<path d="M12 2.6l9.4 7.8a1 1 0 0 1 .35.77V20a1.5 1.5 0 0 1-1.5 1.5H15v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5H3.75A1.5 1.5 0 0 1 2.25 20v-8.83a1 1 0 0 1 .35-.77z" fill="url(#f)"/>',
    "tab-search": '<path d="M20.5 20.5l-4-4" stroke="url(#f)" stroke-width="3.2" stroke-linecap="round"/><circle cx="11" cy="11" r="8.2" fill="url(#f)"/><circle cx="11" cy="11" r="4.4" fill="#FFFFFF" opacity="0.35"/>',
    "tab-games": '<circle cx="17" cy="8.4" r="3.3" fill="#FF6F59"/><path d="M15.2 21.3h6.2a.8.8 0 0 0 .8-.8c0-3.4-2.4-5.9-5.6-6.2 1 1.6 1.5 3.5 1.5 5.6 0 .9-1.3 1.4-2.9 1.4z" fill="#FF6F59"/><circle cx="9" cy="7.8" r="4.2" fill="url(#f)"/><path d="M1.8 20.5c0-4 3.2-6.8 7.2-6.8s7.2 2.8 7.2 6.8a.8.8 0 0 1-.8.8H2.6a.8.8 0 0 1-.8-.8z" fill="url(#f)"/>',
    "tab-bookings": '<rect x="2.5" y="4.5" width="19" height="17" rx="4" fill="url(#f)"/><rect x="7" y="2" width="2.4" height="5.5" rx="1.2" fill="#FF6F59"/><rect x="14.6" y="2" width="2.4" height="5.5" rx="1.2" fill="#FF6F59"/><path d="M8.3 14l2.6 2.6 4.8-4.9" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    "tab-profile": '<circle cx="12" cy="7.8" r="4.8" fill="url(#f)"/><path d="M3.2 20.6c0-4.6 3.9-7.4 8.8-7.4s8.8 2.8 8.8 7.4a.9.9 0 0 1-.9.9H4.1a.9.9 0 0 1-.9-.9z" fill="url(#f)"/>',
}


def build_icons():
    pngs = []
    for name, parts in ICONS.items():
        svg = ('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" '
               'stroke="#1E293B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">%s</svg>' % "".join(parts))
        p = os.path.join(UI, "stroke", name + ".svg")
        write(p, svg)
        png = os.path.join(ROOT, "out", "test", "ui", name + ".png")
        render(p, png, 96)
        pngs.append(png)
    for name, body in FILLED.items():
        svg = ('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><defs>'
               '<linearGradient id="f" x1="3" y1="2" x2="21" y2="22" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#2FBFB0"/>'
               '<stop offset="1" stop-color="#0B7F74"/></linearGradient></defs>%s</svg>' % body)
        p = os.path.join(UI, "filled", name + "-filled.svg")
        write(p, svg)
        png = os.path.join(ROOT, "out", "test", "ui", name + "-filled.png")
        render(p, png, 96)
        pngs.append(png)
    sheet(pngs, os.path.join(PREV, "icons-ui.png"), cols=10, cell=96, bg="#FFFFFF", pad=14)


def hexd(R=26):
    return round_poly([(R * math.cos(math.radians(a)), R * math.sin(math.radians(a))) for a in range(-90, 270, 60)], R * 0.28)


LEVELS = [("#C5ECE7", "Beginner"), ("#5FD0C4", "Improver"), ("#19B5A5", "Casual"), ("#0B7F74", "Intermediate"),
          ("#06433D", "Advanced"), ("#FF6F59", "County"), ("#E85A45", "Elite")]


def best_ink(bg):
    opts = ["#FFFFFF", "#032B27"]
    return max(opts, key=lambda c: contrast(c, bg))


def build_badges():
    pngs = []
    ratios = []
    for i, (c, lab) in enumerate(LEVELS, 1):
        d = Doc(64, 64)
        ink = best_ink(c)
        ratios.append(("Level %d number %s on %s" % (i, ink, c), contrast(ink, c)))
        d.add(at(32, 31, clay(d, pth(hexd(28)), c, ds=1.6, hl=0.45, sh=0.14)))
        d.add(txt(str(i), "display", 34, ink, 32, 43, "middle"))
        p = os.path.join(UI, "badges", "level-%d.svg" % i)
        png = os.path.join(UI, "badges", "level-%d.png" % i)
        d.save(p, png, 256)
        pngs.append(png)
    shield = "M 0 -27 C 10 -21 19 -20 23 -20 Q 25 -20 25 -17 C 25 4 19 19 0 28 C -19 19 -25 4 -25 -17 Q -25 -20 -23 -20 C -19 -20 -10 -21 0 -27 Z"
    rel = [("reliability-new", "#CBD5E1", at(0, 0, o_sparkle("#334155", 11))),
           ("reliability-reliable", "#19B5A5", stroke("M -9 1 L -3 7 L 9 -6", "#FFFFFF", 5)),
           ("reliability-very-reliable", "#FF6F59", '<path d="%s" fill="#FFFFFF"/>' % star_round(13, 0.52, 2))]
    for name, c, mark in rel:
        d = Doc(64, 64)
        d.add(at(32, 32, clay(d, pth(shield), c, ds=1.6, hl=0.45, sh=0.14) + mark))
        png = os.path.join(UI, "badges", name + ".png")
        d.save(os.path.join(UI, "badges", name + ".svg"), png, 256)
        pngs.append(png)
    sheet(pngs, os.path.join(PREV, "badges.png"), cols=10, cell=128, bg="#FFFFFF", pad=10)
    return ratios


def build_pins():
    pngs = []
    d = Doc(64, 80)
    d.add(at(32, 34, o_pin(d, "#0F9D8F", "#0F9D8F"), 0.42), at(18, 8, o_mono(d, "#FFFFFF", 28)))
    d.save(os.path.join(UI, "pins", "pin-club.svg"), os.path.join(UI, "pins", "pin-club.png"), 192)
    d = Doc(80, 100)
    d.add('<ellipse cx="40" cy="92" rx="14" ry="4" fill="#06433D" opacity="0.25"/>')
    d.add(at(40, 42, o_pin(d, "#FF6F59", "#FF6F59"), 0.55), at(22, 8.5, o_mono(d, "#FFFFFF", 36)))
    d.save(os.path.join(UI, "pins", "pin-club-selected.svg"), os.path.join(UI, "pins", "pin-club-selected.png"), 240)
    d = Doc(48, 48)
    d.add('<circle cx="24" cy="24" r="22" fill="#19B5A5" opacity="0.2"/>')
    d.add(at(24, 24, clay(d, circ(0, 0, 11), "#FFFFFF", ds=1.5, hl=0, sh=0) + '<circle cx="0" cy="0" r="7.5" fill="#0F9D8F"/>'))
    d.save(os.path.join(UI, "pins", "user-location-dot.svg"), os.path.join(UI, "pins", "user-location-dot.png"), 144)
    for n in ("pin-club", "pin-club-selected", "user-location-dot"):
        pngs.append(os.path.join(UI, "pins", n + ".png"))
    return pngs


def build_court():
    # real proportions: 6.10 m x 13.40 m, drawn at 100 px per metre with a 60 px surround
    W, H, m = 610, 1340, 60
    d = Doc(W + 2 * m, H + 2 * m)
    d.add(clay(d, rr(8, 8, W + 2 * m - 16, H + 2 * m - 24, 44), "#19B5A5", ds=5, hl=0.3, sh=0.18))
    L = 'stroke="#FFFFFF" stroke-width="8" stroke-linecap="square" fill="none"'
    g = ['<rect x="0" y="0" width="%d" height="%d" %s/>' % (W, H, L)]
    for x in (46, W - 46):
        g.append('<line x1="%d" y1="0" x2="%d" y2="%d" %s/>' % (x, x, H, L))
    for y in (76, H - 76, 670 - 198, 670 + 198):
        g.append('<line x1="0" y1="%d" x2="%d" y2="%d" %s/>' % (y, W, y, L))
    g.append('<line x1="305" y1="0" x2="305" y2="%d" %s/>' % (670 - 198, L))
    g.append('<line x1="305" y1="%d" x2="305" y2="%d" %s/>' % (670 + 198, H, L))
    g.append('<line x1="-24" y1="670" x2="%d" y2="670" stroke="#FBF7F0" stroke-width="12" stroke-linecap="round" stroke-dasharray="2 20"/>' % (W + 24))
    g.append('<line x1="-24" y1="670" x2="%d" y2="670" stroke="#06433D" stroke-width="4" opacity="0.35"/>' % (W + 24))
    d.add(at(m, m - 4, "".join(g)))
    png = os.path.join(UI, "court", "court-top-down.png")
    d.save(os.path.join(UI, "court", "court-top-down.svg"), png, 730)
    return png


def build_avatars():
    combos = [("#0F9D8F", "#E6F6F4"), ("#FF6F59", "#FBF7F0"), ("#06433D", "#5FD0C4"), ("#C5ECE7", "#0B7F74"),
              ("#FBF7F0", "#FF6F59"), ("#1E293B", "#FF8A75"), ("#5FD0C4", "#06433D"), ("#FF8A75", "#06433D")]
    pngs = []

    def base(bg):
        d = Doc(128, 128)
        cid = d.d("cl", '<clipPath id="cl"><circle cx="64" cy="64" r="60"/></clipPath>')
        d.add(at(64, 64, clay(d, circ(0, 0, 60), bg, ds=0, hl=0.4, sh=0.16)))
        return d

    k = 0
    for bg, fg in combos:
        k += 1
        d = base(bg)
        body = '<circle cx="64" cy="52" r="22" fill="%s"/><path d="M 20 126 C 20 92 40 80 64 80 C 88 80 108 92 108 126 Z" fill="%s"/>' % (fg, fg)
        if k % 2 == 0:
            body += stroke("M 43 46 Q 64 36 85 46", bg, 6)
        d.add('<g clip-path="url(#cl)">%s</g>' % body)
        png = os.path.join(UI, "avatars", "avatar-%02d.png" % k)
        d.save(os.path.join(UI, "avatars", "avatar-%02d.svg" % k), png, 256)
        pngs.append(png)
    glyphs = [("#0F9D8F", lambda d: at(26, 26, o_mono(d, "#FFFFFF", 76))),
              ("#FF6F59", lambda d: at(64, 66, '<path d="%s" fill="#FFFFFF"/>' % star_round(40, 0.52, 6))),
              ("#06433D", lambda d: at(64, 64, o_sparkle("#5FD0C4", 40))),
              ("#FBF7F0", lambda d: at(26, 26, o_mono(d, "#0F9D8F", 76)))]
    for bg, fn in glyphs:
        k += 1
        d = base(bg)
        d.add(fn(d))
        png = os.path.join(UI, "avatars", "avatar-%02d.png" % k)
        d.save(os.path.join(UI, "avatars", "avatar-%02d.svg" % k), png, 256)
        pngs.append(png)
    d = base("#0F9D8F")
    d.add('<g id="monogram">%s</g>' % txt("VN", "display", 58, "#FFFFFF", 64, 84, "middle", 0.02))
    png = os.path.join(UI, "avatars", "avatar-monogram-template.png")
    d.save(os.path.join(UI, "avatars", "avatar-monogram-template.svg"), png, 256)
    pngs.append(png)
    return pngs


if __name__ == "__main__":
    build_icons()
    ratios = build_badges()
    pins = build_pins()
    court = build_court()
    av = build_avatars()
    sheet(av + pins, os.path.join(PREV, "avatars-pins.png"), cols=8, cell=150, bg="#FFFFFF", pad=8)
    import json
    json.dump(ratios, open(os.path.join(ROOT, "out", "test", "badge_ratios.json"), "w"))
    for r in ratios:
        print("%s  %.2f" % r)
    print("ui done")
