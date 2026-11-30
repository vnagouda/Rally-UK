"""Writes BRAND-README.md and copies the build scripts into the package. ASCII only."""
import shutil
from clay import *

tree = open(os.path.join(ROOT, "out", "test", "tree.txt")).read()
rat = open(os.path.join(ROOT, "out", "test", "ratios.md")).read()
tools = os.path.join(PK, "tools", "brand-build")
os.makedirs(tools, exist_ok=True)
for f in ("lib.py", "clay.py", "build_icons.py", "illus.py", "ui.py", "brand.py", "anim.py", "scenes.py", "marketing.py", "finalize.py", "verify.py", "readme.py"):
    shutil.copy(os.path.join(ROOT, f), os.path.join(tools, f))

md = """# Rally brand and asset package

Everything here was drawn as vector first and rendered to PNG from the SVG. Text in artwork is outlined, so no file needs a font installed.
"Rally" is a placeholder name: see "If the name changes" at the end.

## 1. Icon concept: A, the clay shuttle

Three concepts are compared in `previews/icon-concepts.png`.

- A, clay shuttlecock on a teal gradient (chosen). It is the only one that still reads as badminton at 29 px and 16 px, the coral cork gives one clear focal point, and the silhouette survives being flattened to one colour for Android themed icons, the notification icon and the iOS tinted icon.
- B, inverse palette with court lines. The court lines turn to noise below 48 px and a coral tile makes coral unusable as the in-app accent.
- C, R monogram on cream. Clean, but it says nothing about the sport and it dies the day the name changes.

Small-size proof is in `previews/icon-small-sizes.png` (120, 48, 29 and 16 px on light and dark).

## 2. What is in the package

```
%s
```

`FILES.txt` lists every file. `previews/` holds a contact sheet for each group.

## 3. Getting the files into your project

The folder `apps/mobile` in this package mirrors `apps/mobile` in your monorepo. Copy it over your project and let it merge.
If you downloaded the files one by one into a single folder, put `arrange.bat` in that folder and run it: it rebuilds the folder tree (every file name in the package is unique for this reason).

## 4. Install

Run from `apps/mobile`:

```
npx expo install react-native-svg react-native-reanimated react-native-worklets lottie-react-native expo-splash-screen expo-notifications expo-font
npx expo install @expo-google-fonts/barlow @expo-google-fonts/barlow-condensed
npm install nativewind tailwindcss
```

`npx expo install` picks the versions that match your Expo SDK. `react-native-worklets` is only needed with Reanimated 4; on Reanimated 3 leave it out.
`babel.config.js` is included. `babel-preset-expo` adds the Reanimated plugin for you; if you ever add it by hand it must be the last plugin.

## 5. Wiring

1. Merge `apps/mobile/app.brand.json` into your `app.json`. It sets `icon`, `ios.icon` (light, dark, tinted), `android.adaptiveIcon` (foreground, background, monochrome, backgroundColor), the `expo-splash-screen` plugin (image, imageWidth 120, resizeMode contain, backgroundColor, dark variant), the `expo-notifications` plugin (icon and colour) and the web favicon. Change `com.example.rally` to your real bundle id and package name.
2. Load fonts once at the root: `useFonts({ BarlowCondensed_700Bold, Barlow_500Medium, Barlow_600SemiBold })`.
3. Render `<AnimatedSplash ready={fontsLoaded} onFinish={() => setSplashDone(true)} />` above your app root. It keeps the native splash up until its own first frame is drawn, then hides it.
4. Use `ClaySurface` for every raised surface: `<ClaySurface variant="card">`, `variant="button" onPress={...}`, `variant="chip"`, `variant="pressed"`, `variant="flat"`.
5. Animations: `import { BookingConfirmedAnimation, JoinedGameAnimation, PaymentSuccessAnimation, PaymentFailedAnimation, LoadingAnimation } from './src/animations'`. Each takes `size` and `onFinish`. The same animations exist as Lottie JSON and animated SVG in `assets/animations` for the web and the admin portal.
6. Assets: `import { illustrations, illustrationCopy, badges, avatars, pins, logos, lottie, court } from './assets'`. UI icons: `<Icon name="tab-home" size={24} color="#1E293B" />`.
7. `tailwind.config.js` carries the same tokens for NativeWind (`bg-teal-600`, `rounded-card`, `font-display`).

The legacy full-screen splash images (`splash-light.png`, `splash-dark.png`, 1284 x 2778) are included for the old `splash.image` key; the plugin config above is the one to use.

## 6. Test checklist (no Mac needed)

Expo Go, iPhone and Android:
- [ ] `npx expo start`, scan the QR code on both phones.
- [ ] Animated splash plays, wordmark rises letter by letter, fades into the app.
- [ ] Turn on Reduce Motion (iOS: Settings, Accessibility, Motion. Android: Settings, Accessibility, Remove animations). Splash and all animations show a still frame.
- [ ] ClaySurface card, button and chip show two shadows on both phones; the button dips when pressed.
- [ ] Booking confirmed, joined game, payment success, payment failed and loading animations play at 240 dp.
- [ ] Switch the phone to dark mode: splash and surfaces follow.
- [ ] Illustrations, level badges, avatars and icons are sharp.

Only visible in a real build (`eas build -p android --profile preview`, `eas build -p ios --profile preview`), because Expo Go uses its own icon and splash:
- [ ] Home screen icon on both phones.
- [ ] Android: adaptive icon under different launcher shapes; themed icon on Android 13+ (enable themed icons in wallpaper settings).
- [ ] iOS 18+: dark and tinted icon (long-press the home screen, Edit, Customise).
- [ ] Native splash shows the icon tile on cream (light) or deep teal (dark), then hands over to the animated splash with no jump.
- [ ] Android notification icon is the white shuttle silhouette, tinted teal.
An iOS build installs on your iPhone through TestFlight or an ad hoc profile and needs a paid Apple Developer account.

## 7. Decisions I made

- Icon: concept A, with scalloped feather tips added so it reads as a shuttlecock rather than a fan at small sizes.
- Splash: the native splash is the 120 dp icon tile, not a bare logo, and the animated splash starts from that exact frame. So the shuttle hops up out of the tile and drops back with the squash-and-stretch bounce, instead of entering from off screen; an off-screen entrance would need a different first frame and would flash at hand-over. 120 dp keeps the tile inside the Android 12 splash circle. The full-screen PNGs use a 360 px tile (120 pt at 3x).
- Springs (stiffness 180, damping 12, mass 1) are sampled at 30 fps into keyframes, and the same samples drive the animated SVG, the Lottie file and the React Native player. That is why the React Native components play scene data through `ClayPlayer` instead of calling `withSpring` directly: all three formats stay identical.
- Animations use gradients only, no blur filters, because Lottie and react-native-svg do not render SVG filters. Static icons and illustrations do use soft blur shadows.
- White text on teal600 measures 3.37:1, which fails AA for body-size text. Primary buttons therefore use teal700 (4.88:1); teal600 stays the brand colour for large text, icons and fills. Coral surfaces take teal950 text (5.56:1), never white (2.74:1).
- Muted grey text (slate500) is for white cards only; on the cream background it measures 4.46:1, so use slate700 there. `tokens.ts` has `textMutedOnBackground` for this.
- Skill level colours run teal100, teal300, teal500, teal700, teal900, coral500, coral600. The tier names in `tokens.ts` (Beginner to Elite) are mine; rename them to match your level descriptors.
- UI icons ship as SVG files and as an `Icon.tsx` component, because Metro cannot import SVG files without an extra transformer.
- Avatars and people in illustrations are abstract shapes with no faces or skin tones.
- Three colours sit outside your token list: gold #F0A63A (coin, warning triangle, confetti), the warm error blob #FFEDE9, and the purple used once in the brand sheet as a "do not recolour" example.
- Placeholders that only you can fill: bundle id `com.example.rally`, the poster short URL `rally.example/your-club` and the blank QR area on the posters (`<g id="qr-area">`). The store screenshot frames have a blank screen area by design; `marketing/store-screenshots/frames.json` gives the exact rectangle to drop each screenshot into.
- Poster PDFs are RGB. A print shop may ask for CMYK; an office printer will not.
- What I could and could not test: every SVG and PNG was rendered and inspected; the animated SVGs were played in Chromium and the Lottie files in lottie-web; the TypeScript compiles in strict mode against React Native 0.81, Reanimated 4.1 and react-native-svg 15. None of the React Native code has run on a phone, so treat the first Expo Go run as its real test.

## 8. Contrast ratios (WCAG 2.1, computed from the hex values)

%s

## 9. If the name changes

Not affected: app icons, favicons, notification icon, illustrations, UI icons, badges, pins, avatars, court, and the booking, joined, payment and loading animations.

Must be redone:
- Every logo file in `assets/brand` (the wordmark is the group `<g id="wordmark">` in each SVG) and `brand-sheet`.
- The animated splash: `splash-light` and `splash-dark` in `assets/animations` and `src/animations/scenes/splashLight.ts` and `splashDark.ts` (the letters are separate layers).
- Marketing: Play feature graphic, social images, email header and footer, posters.
- `app.brand.json` (`name`, `slug`, `scheme`) and the accessibility label in `AnimatedSplash.tsx`.

The quickest way is to regenerate: the build scripts are in `tools/brand-build`. Change `NAME` in `brand.py` and run the scripts in this order: `build_icons, illus, ui, brand, scenes, marketing, finalize, readme, verify`. They need Python 3 with fontTools, `rsvg-convert`, ImageMagick and the Barlow fonts from the `@fontsource/barlow` and `@fontsource/barlow-condensed` npm packages in `fonts/`. Claude Code can run them for you in a Linux container.
""" % (tree, rat)
write(os.path.join(PK, "BRAND-README.md"), md)
print("readme done")
