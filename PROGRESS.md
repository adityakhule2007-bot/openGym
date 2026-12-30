# Open Gym x Macro Glass — Polish Progress (`polish/liquid-glass-v2`)

Branch: `polish/liquid-glass-v2` (branched from `feat/macro-glass-improvements` at `ce7015be`).
Do NOT merge into `main` until tested and approved.

## Root Causes Diagnosed
- **P0.1 Edge lines inset on Full tier only:** `glass.css` applied `border: 1px solid rgba(255,255,255,.24); filter: url(#lg-refract-card);` on `html[data-glass="1"][data-glass-tier="full"] .card::after` (and `.ng-sheet::after`, `.og-msheet::after`). `feImage` stretched a fixed 96×96 displacement map across arbitrary aspect ratios and `feDisplacementMap` pulled the 1px border inward inside the bezel band (even with chromatic aberration off). `Lite` did not match `[data-glass-tier="full"]`, so Lite had no lines.
- **P0.2 Muscle sheet overlap:** `.og-msheet-scrim` (`position: fixed`) rendered inside `<div className="card ng-anatomy">`, trapping it in `.card`'s stacking context (`.card > *` has `z-index: 1` and cards carry CSS animations), so sibling cards ("Fuel status", "Needs the most recovery", "Hamstrings") painted over the sheet. Body scroll was also unlocked.
- **P0.3 Cropped & nearly black zoomed muscle diagram:** `InteractiveMuscleMap.jsx` lacked `.bodymap` (which defines `--bm-base`), leaving ready/mixed muscles transparent/black. Also `body-paths.js` uses `vb: "0 95 727 1280"` / `"718 95 727 1280"`, so `stroke-width: 9` and `stroke-width: 44` invisible hit target were underscaled, and inline zoom scale was capped too aggressively inside the card viewport.
- **P0.4 Blown-out pixelated SDF droplets:** `LiveWave.jsx` used `precision mediump float`, unguarded `normalize(grad)` (NaN at saddle points/centers -> white blowout), non-premultiplied alpha output, unclamped specular rim, and 0.65× render scale.

## Status
### Done
- **P0.1:** Single shared full-screen WebGL SDF shader canvas (`LiquidGlassCanvas.jsx` + `lib/webgl-glass.js`) with C¹ convex bevel normals, Fresnel edge glow, scroll/tilt-responsive specular highlight, rim-only chromatic aberration (off by default), complete button shapes, dense sheet/modal tint, and interactive `GlassLabCard` (Thickness, Bevel width, Refraction, Highlight, Scope: This card only / All cards). Removed broken `.card::after` SVG displacement lines.
- **P0.2:** Portaled muscle detail sheet to `document.body`, added `z-index: 220` + dense scrim (`rgba(0,0,0,.64)`), locked background scroll while open.
- **P0.3:** Fixed tip stack peeking (opaque top card, hidden accent & text on non-top cards), raised `.ng-fab` to `calc(108px + var(--sab))`, increased `.ng` bottom padding to `calc(184px + var(--sab))`, increased `#app` top/bottom safe-area padding (`calc(var(--sat) + var(--conn) + 14px)` / `calc(114px + var(--sab))`), added `.bodymap` class + explicit fatigue colors + scaled hit target (`strokeWidth="120"`) + gentler inline zoom cap.
- **P0.4:** Replaced SDF droplets shader with `highp float`, safe normal guards (no NaNs), full DPR render resolution, smooth AA, and low brightness over true `#000000`.
- **P1.5:** Home screen: removed "At the gym" check-in card, placed live Nutrition entry card (kcal + P/C/F in macro colours) directly above Daily Brief, removed Copilot recommendations from NeuroFuel.
- **P1.6:** Daily Brief JSON/paste powerlifting goals importer with copyable template, validation, preview, Replace vs Add conflict prompt, date browser, and daily-reset completion state (separate from AI Coach).
- **P1.7:** Floating rounded glass bottom bar (`#tabbar.og-float-bar`) with side/bottom margins, sliding active indicator, and integrated Start button.
- **P1.8:** Swipe navigation hook (`lib/use-tab-swipe.js`) wired into Nutrition tabs and Stats muscle sections; removed visible Front/Flip button from muscle diagram in favour of horizontal swipe (does not trigger tab swipe; keeps screen-reader-only flip button).
- **P2.9:** Global macro colour tokens (`#FF6B6B` Protein, `#38BDF8` Carbs, `#FBBF24` Fats, neutral white Calorie ring) across rings, charts, meals, and Home card.
- **P2.10:** Nutrition Diary hierarchy cleanup (single calorie & macro summary without duplicated P/C/F line, then Meals, Water, Tips).
- **P2.11:** Refined layered stacked meal card with meal name, time, total calories, smooth grid-row expand/collapse, and single-line `P · C · F` summary in macro colours.
- **P2.12:** Unified Workout action button grid styles (consistent height, radius, destructive style, disabled states).
- **P3.13:** Directional tab slide transitions, Settings Animations control (`Full` / `Reduced` / `Off` + live preview), respects `prefers-reduced-motion`.
- **P3.14:** Distinct subtle haptics module (`lib/haptics-v2.js`) with Settings strength control (`Off` / `Light` / `Medium` / `Strong`), safe degradation.
- **P3.15:** Wide soft layered silk ribbons + 4 pure-black AMOLED shader backgrounds (Deep aurora, Ember, Emerald nebula, Liquid metal) + preview tiles + custom wallpaper WebGL texture refraction.

### Known / Honest Limits
- **Physical Android device testing not run directly in this sandbox:** Automated checks cover unit tests, zero-blur CSS assertions, and full Vite production build; physical device tilt (`deviceorientation`), Android WebView gesture feel, vibration motor tuning, and real camera/video wallpaper playback should be verified using the preview APK (`apk-liquid-glass-v2`).
- **Before/after phone screenshots:** No screenshots were attached to the prompt, and this environment did not run a headless Android emulator.
- **Workout screen buttons:** Shared grid/button styles added; full JSX refactor of `Workout.jsx` secondary action sheet left minimal to preserve all 20+ existing Workout unit tests.
