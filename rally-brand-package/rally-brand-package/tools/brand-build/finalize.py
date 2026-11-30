"""Code generation, brand sheet, wiring files and README. ASCII only."""
import json
import re
import shutil
import subprocess
from clay import *
import ui
import illus
from brand import lockup, NAME, CLEAR, I as ICON_I

MOB = os.path.join(PK, "apps", "mobile")
SRC = os.path.join(MOB, "src")
T = TOKENS


# ------------------------------------------------------------------ Icon.tsx
def camel(k):
    return re.sub(r"-(\w)", lambda m: m.group(1).upper(), k)


def icon_component():
    data = {}
    for name, parts in ui.ICONS.items():
        els = []
        for p in parts:
            tag = re.match(r"<(\w+)", p).group(1)
            attrs = dict((camel(k), v) for k, v in re.findall(r'([\w-]+)="([^"]*)"', p))
            els.append([tag, attrs])
        data[name] = els
    ts = '''// Rally UI icons: 24 px grid, 2 px rounded stroke. Generated from assets/icons-ui/stroke.
import React from 'react';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

type El = [string, Record<string, string>];

const ICONS = %s as const satisfies Record<string, readonly (readonly [string, Record<string, string>])[]>;

export type IconName = keyof typeof ICONS;
export const iconNames = Object.keys(ICONS) as IconName[];

export type IconProps = { name: IconName; size?: number; color?: string; strokeWidth?: number; accessibilityLabel?: string };

export function Icon({ name, size = 24, color = '#1E293B', strokeWidth = 2, accessibilityLabel }: IconProps) {
  const els = ICONS[name] as unknown as El[];
  return (
    <Svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      accessible={accessibilityLabel !== undefined} accessibilityLabel={accessibilityLabel}
    >
      {els.map(([tag, attrs], i) => {
        if (tag === 'circle') {
          return <Circle key={i} {...attrs} />;
        }
        if (tag === 'rect') {
          return <Rect key={i} {...attrs} />;
        }
        if (tag === 'ellipse') {
          return <Ellipse key={i} {...attrs} />;
        }
        return <Path key={i} {...attrs} />;
      })}
    </Svg>
  );
}

export default Icon;
''' % json.dumps(data, indent=2)
    write(os.path.join(SRC, "components", "Icon.tsx"), ts)


# ------------------------------------------------------------------ assets/index.ts
def assets_index():
    for name in ui.FILLED:
        render(os.path.join(ui.UI, "filled", name + "-filled.svg"), os.path.join(ui.UI, "filled", name + "-filled.png"), 96)
    L = ["// Typed references to every bundled Rally asset. Generated; edit the build, not this file.",
         "import type { ImageSourcePropType } from 'react-native';", "import copyJson from './illustrations/copy.json';", ""]

    def block(name, folder, files, typ="ImageSourcePropType", key=lambda f: f.rsplit(".", 1)[0]):
        L.append("export const %s = {" % name)
        for f in sorted(files):
            L.append("  '%s': require('./%s/%s') as %s," % (key(f), folder, f, typ))
        L.append("} as const;")
        L.append("export type %sName = keyof typeof %s;" % (name[0].upper() + name[1:-1] if name.endswith("s") else name[0].upper() + name[1:], name))
        L.append("")

    def pngs(rel):
        return [f for f in os.listdir(os.path.join(ASSETS, rel)) if f.endswith(".png")]
    block("illustrations", "illustrations", pngs("illustrations"))
    block("badges", "icons-ui/badges", pngs("icons-ui/badges"))
    block("avatars", "icons-ui/avatars", pngs("icons-ui/avatars"))
    block("pins", "icons-ui/pins", pngs("icons-ui/pins"))
    block("tabIconsFilled", "icons-ui/filled", pngs("icons-ui/filled"))
    block("logos", "brand", pngs("brand"))
    lot = [f for f in os.listdir(os.path.join(ASSETS, "animations")) if f.endswith(".lottie.json")]
    block("lottie", "animations", lot, "object", key=lambda f: f.replace(".lottie.json", ""))
    L += ["export const court = require('./icons-ui/court/court-top-down.png') as ImageSourcePropType;",
          "export const splashIcon = {", "  light: require('./splash/splash-icon-light.png') as ImageSourcePropType,",
          "  dark: require('./splash/splash-icon-dark.png') as ImageSourcePropType,", "} as const;", "",
          "export type IllustrationCopy = { headline: string; body: string; button: string };",
          "export const illustrationCopy = copyJson as Record<IllustrationName, IllustrationCopy>;", ""]
    write(os.path.join(ASSETS, "index.ts"), "\n".join(L))


# ------------------------------------------------------------------ config files
def configs():
    shutil.copytree(os.path.join(ROOT, "code", "src"), SRC, dirs_exist_ok=True)
    app = {"expo": {
        "name": NAME, "slug": "rally", "scheme": "rally", "userInterfaceStyle": "automatic", "newArchEnabled": True,
        "icon": "./assets/icons/ios/icon-1024.png",
        "ios": {"bundleIdentifier": "com.example.rally", "supportsTablet": True,
                "icon": {"light": "./assets/icons/ios/icon-1024.png", "dark": "./assets/icons/ios/icon-1024-dark.png", "tinted": "./assets/icons/ios/icon-1024-tinted.png"}},
        "android": {"package": "com.example.rally",
                    "adaptiveIcon": {"foregroundImage": "./assets/icons/android/adaptive-foreground.png", "backgroundImage": "./assets/icons/android/adaptive-background.png",
                                     "monochromeImage": "./assets/icons/android/adaptive-monochrome.png", "backgroundColor": "#0F9D8F"}},
        "web": {"favicon": "./assets/icons/web/favicon.png", "bundler": "metro"},
        "plugins": [
            ["expo-splash-screen", {"image": "./assets/splash/splash-icon-light.png", "imageWidth": 120, "resizeMode": "contain", "backgroundColor": "#FBF7F0",
                                    "dark": {"image": "./assets/splash/splash-icon-dark.png", "backgroundColor": "#032B27"}}],
            ["expo-notifications", {"icon": "./assets/icons/android/notification-icon-96.png", "color": "#0F9D8F"}],
            ["expo-font", {"fonts": []}],
        ]}}
    with open(os.path.join(MOB, "app.brand.json"), "w", encoding="ascii") as fh:
        json.dump(app, fh, indent=2)
    write(os.path.join(MOB, "babel.config.js"), '''// babel-preset-expo already adds the Reanimated / worklets plugin when the package is installed.
// NativeWind needs its preset. If you ever add the Reanimated plugin by hand, it must be the last plugin.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }], 'nativewind/babel'],
  };
};
''')
    tw = '''// NativeWind / Tailwind theme for Rally. Mirrors src/theme/tokens.ts.
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.{js,jsx,ts,tsx}', './app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'media',
  theme: {
    extend: {
      colors: {
        teal: { 50: '#E6F6F4', 100: '#C5ECE7', 300: '#5FD0C4', 400: '#2FBFB0', 500: '#19B5A5', 600: '#0F9D8F', 700: '#0B7F74', 800: '#086B62', 900: '#06433D', 950: '#032B27' },
        coral: { 400: '#FF8A75', 500: '#FF6F59', 600: '#E85A45', 700: '#C94733' },
        slate: { 50: '#F8FAFC', 100: '#F1F5F9', 300: '#CBD5E1', 500: '#64748B', 700: '#334155', 900: '#1E293B' },
        cream: '#FBF7F0',
        success: '#16A34A',
        warning: '#D97706',
        danger: '#DC2626',
      },
      borderRadius: { card: '24px', button: '16px', chip: '999px', input: '14px', sheet: '28px' },
      fontFamily: { display: ['BarlowCondensed_700Bold'], body: ['Barlow_500Medium'], 'body-semi': ['Barlow_600SemiBold'] },
      fontSize: { hero: ['40px', '42px'], h1: ['32px', '36px'], h2: ['24px', '28px'], title: ['18px', '24px'], body: ['16px', '24px'], label: ['14px', '20px'], caption: ['12px', '16px'] },
      transitionDuration: { press: '120ms', fast: '180ms', base: '240ms', slow: '360ms' },
    },
  },
  plugins: [],
};
'''
    write(os.path.join(MOB, "tailwind.config.js"), tw)
    with open(os.path.join(ASSETS, "animations", "skeleton-shimmer.json"), "w", encoding="ascii") as fh:
        json.dump({"base": "#E6F6F4", "block": "#C5ECE7", "highlight": "#FFFFFF", "highlightOpacity": 0.7, "angleDeg": 20, "sweepMs": 1400,
                   "bandWidthFractionOfCard": 0.4, "easing": "ease-in-out (quad)", "cornerRadius": 24, "reducedMotion": "no sweep, static blocks",
                   "component": "src/components/SkeletonCard.tsx"}, fh, indent=2)


# ------------------------------------------------------------------ contrast
PAIRS = [("#1E293B", "#FBF7F0", "Body text on app background (slate900 on cream)"), ("#1E293B", "#FFFFFF", "Body text on cards (slate900 on white)"),
         ("#64748B", "#FFFFFF", "Muted text on cards (slate500 on white)"), ("#64748B", "#FBF7F0", "Muted text on background (slate500 on cream)"),
         ("#06433D", "#FBF7F0", "Wordmark on light (teal900 on cream)"), ("#FFFFFF", "#032B27", "Wordmark on dark (white on teal950)"),
         ("#FFFFFF", "#0B7F74", "Button label on primary (white on teal700)"), ("#FFFFFF", "#0F9D8F", "White on teal600"),
         ("#0B7F74", "#FFFFFF", "Link text (teal700 on white)"), ("#0F9D8F", "#FFFFFF", "Icons and large text (teal600 on white)"),
         ("#032B27", "#FF6F59", "Label on coral accent (teal950 on coral500)"), ("#FFFFFF", "#FF6F59", "White on coral500"),
         ("#DC2626", "#FFFFFF", "Error text (danger on white)"), ("#16A34A", "#FFFFFF", "Success (success on white)"),
         ("#D97706", "#FFFFFF", "Warning (warning on white)"), ("#F8FAFC", "#032B27", "Body text, dark mode (slate50 on teal950)"),
         ("#5FD0C4", "#032B27", "Link, dark mode (teal300 on teal950)"), ("#CBD5E1", "#032B27", "Muted text, dark mode (slate300 on teal950)")]


def grade(r):
    if r >= 7:
        return "AAA"
    if r >= 4.5:
        return "AA"
    if r >= 3:
        return "AA large text and icons only"
    return "Fail: decoration only, never text"


def ratios():
    out = [(lab, contrast(a, b)) for a, b, lab in PAIRS]
    for i, (c, lab) in enumerate(ui.LEVELS, 1):
        ink = ui.best_ink(c)
        out.append(("Level %d badge number (%s on %s)" % (i, ink, c), contrast(ink, c)))
    return out


# ------------------------------------------------------------------ brand sheet
def brand_sheet():
    W = 1600
    P = Doc(W, 100, "#FFFFFF")
    y = [0]

    def h(text, sub=None):
        y[0] += 70
        P.add(txt(text, "display", 60, "#06433D", 80, y[0] + 50))
        P.add('<rect x="80" y="%d" width="90" height="8" rx="4" fill="#FF6F59"/>' % (y[0] + 72))
        y[0] += 110
        if sub:
            p(sub)

    def p(text, x=80, size=27, color="#334155", font="body", gap=40):
        P.add(txt(text, font, size, color, x, y[0] + size))
        y[0] += gap

    # header
    k = P.uid("hd")
    P.d(k, '<linearGradient id="%s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#25C2B3"/><stop offset="1" stop-color="#0A766C"/></linearGradient>' % k)
    P.add('<rect width="%d" height="360" fill="url(#%s)"/>' % (W, k))
    g, lw, lh = lockup(P, "primary", "white")
    P.add(at(60, 40, g, 0.62), txt("Brand sheet v1.0", "bodysemi", 34, "#E6F6F4", 96, 300), at(1330, 190, o_shuttle(P, True), 0.5, 38))
    y[0] = 360

    h("Logo")
    g, lw, lh = lockup(P, "primary", "color-light")
    kk = 0.7
    P.add('<rect x="80" y="%d" width="%d" height="%d" rx="20" fill="#FBF7F0"/>' % (y[0], lw * kk, lh * kk))
    P.add(at(80, y[0], g, kk))
    c = CLEAR * kk
    P.add('<rect x="%s" y="%s" width="%s" height="%s" fill="none" stroke="#FF6F59" stroke-width="2" stroke-dasharray="8 8"/>' % (80 + c, y[0] + c, lw * kk - 2 * c, lh * kk - 2 * c))
    P.add(txt("x", "bodysemi", 26, "#E85A45", 80 + c / 2.0, y[0] + lh * kk / 2.0 + 8, "middle"), txt("x", "bodysemi", 26, "#E85A45", 80 + lw * kk / 2.0, y[0] + c / 2.0 + 8, "middle"))
    tx = 80 + lw * kk + 60
    for i, line in enumerate(["Clear space: x on every side, where x is the height of the", "shuttle cork inside the icon.",
                              "Minimum sizes: icon 24 px, horizontal lockup 80 px wide.", "Four colourways: colour on light, colour on dark,",
                              "all white, all teal900. Use the mono mark on photos.", "The wordmark sits in <g id=\"wordmark\"> in every SVG."]):
        P.add(txt(line, "body", 26, "#334155", tx, y[0] + 40 + i * 38))
    y[0] += lh * kk + 10

    h("Colour")
    rows = [[("teal50", T["teal50"]), ("teal100", T["teal100"]), ("teal300", T["teal300"]), ("teal400", T["teal400"]), ("teal500", T["teal500"]),
             ("teal600", T["teal600"]), ("teal700", T["teal700"]), ("teal800", T["teal800"]), ("teal900", T["teal900"]), ("teal950", T["teal950"])],
            [("coral400", T["coral400"]), ("coral500", T["coral500"]), ("coral600", T["coral600"]), ("coral700", T["coral700"]),
             ("success", T["success"]), ("warning", T["warning"]), ("danger", T["danger"]), ("cream", T["cream"])],
            [("slate900", T["slate900"]), ("slate700", T["slate700"]), ("slate500", T["slate500"]), ("slate300", T["slate300"]), ("slate100", T["slate100"]),
             ("slate50", T["slate50"])]]
    for row in rows:
        for i, (n, c) in enumerate(row):
            x = 80 + i * 146
            P.add('<rect x="%d" y="%d" width="130" height="92" rx="20" fill="%s" stroke="#CBD5E1" stroke-width="%s"/>' % (x, y[0], c, 1.5 if lum(c) > 0.8 else 0))
            P.add(txt(n, "bodysemi", 21, "#1E293B", x + 4, y[0] + 120), txt(c, "body", 19, "#64748B", x + 4, y[0] + 145))
        y[0] += 175
    p("Primary is teal600. Accent is coral500. Use teal700 behind small white text.", font="bodysemi", color="#06433D")

    h("Contrast (WCAG 2.1, measured)")
    for lab, r in ratios():
        gr = grade(r)
        col = "#16A34A" if r >= 4.5 else ("#D97706" if r >= 3 else "#DC2626")
        P.add('<circle cx="92" cy="%d" r="9" fill="%s"/>' % (y[0] + 17, col))
        P.add(txt(lab, "body", 24, "#334155", 116, y[0] + 26), txt("%.2f:1" % r, "bodysemi", 24, "#1E293B", 900, y[0] + 26), txt(gr, "body", 24, col if r < 4.5 else "#334155", 1030, y[0] + 26))
        y[0] += 36

    h("Typography")
    P.add(txt("Book a court in seconds", "display", 92, "#06433D", 80, y[0] + 80))
    y[0] += 110
    p("Barlow Condensed 700: hero 40/42, h1 32/36, h2 24/28. Headlines only, sentence case.", font="bodysemi", color="#1E293B")
    P.add(txt("Games that fit your level, split fairly.", "bodysemi", 44, "#1E293B", 80, y[0] + 46))
    y[0] += 70
    p("Barlow 600: titles 18/24 and labels 14/20.", font="bodysemi", color="#1E293B")
    P.add(txt("Pick a slot, pay your share and turn up to play.", "body", 36, "#334155", 80, y[0] + 38))
    y[0] += 60
    p("Barlow 500: body 16/24 and captions 12/16. All logo and artwork text is outlined to paths.", font="bodysemi", color="#1E293B")

    h("Claymorphism recipe")
    yy = y[0] + 20
    P.add('<rect x="80" y="%d" width="1440" height="300" rx="28" fill="#FBF7F0"/>' % y[0])
    P.add(clay(P, rr(130, yy + 30, 380, 200, 24), "#FFFFFF", ds=10, hl=0, sh=0.1), txt("Card  radius 24", "bodysemi", 26, "#1E293B", 160, yy + 140))
    P.add(clay(P, rr(580, yy + 70, 330, 110, 16), "#0B7F74", ds=9), txt("Button  radius 16", "bodysemi", 28, "#FFFFFF", 745, yy + 135, "middle"))
    P.add(clay(P, rr(980, yy + 90, 230, 70, 35), "#FF6F59", ds=7), txt("Chip  999", "bodysemi", 26, "#032B27", 1095, yy + 134, "middle"))
    P.add(at(1380, yy + 125, o_check(P, "#0F9D8F", 60)))
    y[0] += 330
    for line in ["Fill: linear gradient at about 135 degrees, base colour lightened 22 percent at top-left, darkened 16 percent at bottom-right.",
                 "Highlight: white radial sheen centred 28 percent across and 16 percent down, opacity 0.35 to 0.55, fading to zero.",
                 "Dark shadow: teal900 (#06433D) at 0.18 to 0.26 opacity, offset x 6 y 8, blur 16. Never pure black.",
                 "Light shadow: white at 0.9 opacity, offset x -5 y -5, blur 12 (0.06 opacity in dark mode).",
                 "Pressed: both shadows move inside the shape and the scale drops to 0.98 over 120 ms.",
                 "No outlines. Corners are always rounded: cards 24, buttons 16, chips 999, inputs 14."]:
        p(line, size=25, gap=37)

    h("Icons, badges and illustration")
    ix = 80
    for n in ("tab-home", "tab-search", "tab-games", "tab-bookings", "tab-profile", "court", "shuttlecock", "racket", "clock", "location-pin", "bell", "wallet"):
        P.add('<g transform="translate(%d %d) scale(3)" fill="none" stroke="#1E293B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">%s</g>' % (ix, y[0], "".join(ui.ICONS[n])))
        ix += 96
    y[0] += 100
    for i, (c, lab) in enumerate(ui.LEVELS, 1):
        ink = ui.best_ink(c)
        P.add(at(120 + (i - 1) * 110, y[0] + 50, at(-32, -32, clay(P, pth(ui.hexd(28)), c, ds=1.6, hl=0.45, sh=0.14).replace("<g", '<g transform="translate(32 31)"', 1) if False else
                                                   at(32, 31, clay(P, pth(ui.hexd(28)), c, ds=1.6, hl=0.45, sh=0.14)) + txt(str(i), "display", 34, ink, 32, 43, "middle")), 1.5))
    y[0] += 130
    for i, fn in enumerate((illus.s_booked, illus.s_no_courts, illus.s_join, illus.s_offline)):
        P.add(at(60 + i * 370, y[0], blob("#FFEDE9" if fn is illus.s_offline else "#E6F6F4") + "".join(fn(P)), 0.6))
    y[0] += 290
    for line in ["Icons: 24 px grid, 2 px stroke, round caps and joins, 2 px padding. Active tabs use the filled teal gradient set.",
                 "Level badges: rounded hexagon, one colour step per tier from teal100 to coral600, number colour chosen for contrast.",
                 "Illustrations: 600 x 450, one soft blob behind, two or three clay objects, no outlines, no faces, no text.",
                 "Error scenes sit on a warm blob (#FFEDE9); everything else sits on teal50. Coral marks the one thing to notice."]:
        p(line, size=25, gap=37)

    h("Motion")
    for line in ["Durations: press 120 ms, fast 180 ms, base 240 ms, slow 360 ms, shimmer sweep 1400 ms, splash 1667 ms plus 200 ms fade.",
                 "Easings: standard (0.2, 0, 0, 1), out (0.16, 1, 0.3, 1), in (0.7, 0, 0.84, 0), in-out (0.65, 0, 0.35, 1).",
                 "Springs: pop stiffness 180 damping 12; calm stiffness 150 damping 15; press stiffness 300 damping 22. Mass 1.",
                 "Squash and stretch stays within 20 percent. Success pops; failure wobbles once and settles. Nothing flashes.",
                 "Reduce motion: every animation shows its settled frame, with a plain fade and no movement."]:
        p(line, size=25, gap=37)

    h("Do and do not")
    items = [("Do: use the icon as supplied", "#16A34A", at(0, 0, o_icon_tile(P, 150))),
             ("Do not: stretch or squash", "#DC2626", '<g transform="scale(1.45 0.8) translate(0 18)">%s</g>' % o_icon_tile(P, 150)),
             ("Do not: recolour the tile", "#DC2626", '<rect width="150" height="150" rx="34" fill="#7C3AED"/>' + at(0, 0, o_mono(P, "#FFFFFF", 150))),
             ("Do not: add outlines or glows", "#DC2626", '<rect x="-5" y="-5" width="160" height="160" rx="38" fill="none" stroke="#000000" stroke-width="10"/>' + o_icon_tile(P, 150))]
    for i, (lab, col, art) in enumerate(items):
        x = 80 + i * 370
        P.add(at(x + 40, y[0] + 20, art), '<circle cx="%d" cy="%d" r="11" fill="%s"/>' % (x + 12, y[0] + 222, col), txt(lab, "bodysemi", 23, "#1E293B", x + 32, y[0] + 230))
    y[0] += 290
    P.h = int(y[0] + 40)
    P.body[0] = '<rect width="%d" height="%d" fill="#FFFFFF"/>' % (W, P.h)
    P.save(os.path.join(ASSETS, "brand", "brand-sheet.svg"), os.path.join(ASSETS, "brand", "brand-sheet.png"), W)
    return P.h


if __name__ == "__main__":
    configs()
    icon_component()
    assets_index()
    hh = brand_sheet()
    with open(os.path.join(ROOT, "out", "test", "ratios.json"), "w") as fh:
        json.dump([(a, round(b, 2), grade(b)) for a, b in ratios()], fh, indent=1)
    print("finalize done, sheet height", hh)
