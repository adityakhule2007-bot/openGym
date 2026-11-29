# Prompt: openGym + Nutrition (Vercel / v0)

Paste everything below the line into v0 (or any coding agent). Last verified against `main`, 2026-11-29.

---

Act as a lazy senior developer: efficient, not careless. The best code is code never written.

Before writing code, stop at the first step that works:
1. Does this need to exist at all?
2. Is there already something in this codebase to reuse?
3. Does the standard library cover it?
4. Does a native platform feature cover it?
5. Does an already-installed dependency cover it?
6. Can it be one line?
7. Only then, write the minimum that works.

Understand the problem and read the code it touches before changing anything. Fix root causes once, in the shared function (check every caller). No unrequested abstractions, no new dependencies, no boilerplate, prefer deleting over adding. Where you take a deliberate shortcut with a known limit, add a `ponytail:` comment naming the limit and the upgrade path. Follow https://github.com/emilkowalski/skills for UI feel, motion and stacking.

## Where everything is (one repo)

| What | Link |
|---|---|
| Repo (public, branch `main`) | https://github.com/adityakhule2007-bot/openGym |
| Vercel app source | https://github.com/adityakhule2007-bot/openGym/tree/main/nutrition-web (Next.js 16, pnpm; Vercel **Root Directory = `nutrition-web`**) |
| Live Vercel app | https://open-gym-liquid-glass.vercel.app |
| Android app (openGym + Nutrition) | https://github.com/adityakhule2007-bot/openGym/releases/tag/apk-latest (debug build, rebuilt on every push to `main`) |
| APK build logs | https://github.com/adityakhule2007-bot/openGym/actions/workflows/apk.yml |
| Open nutrition library | https://www.opennutrition.app and https://world.openfoodfacts.org |

The Android app is the React/Vite app in `frontend/` (do not edit it unless asked). The Vercel app is the separate Next.js app in `nutrition-web/`. They use different storage keys: Android `opengym:nutrition:v1`, web `opengym:liquid-glass:v2`. Never rename a key and never change the Diet backup JSON shape, because export then import must still round-trip. A debug APK needs the old version uninstalled first.

## What is already done (do not redo)

In the Android app (`frontend/`), verified by 553 test files / 6,627 tests passing and real-browser checks at 320, 360 and 412 px: tab order Diary, Trends, NeuroFuel, Fuel, Nutrients, Fuel Meet; Sleep Average card; Bodyweight and Log a Session removed; stacked liquid-glass Coaching Tips (`NutritionTips.jsx`, `.ng-stack` in `nutrition.css`); live wave background (`components/LiveWave.jsx`); Add and Meet buttons inside the frame; the 40,000-food library bundled and cached for offline (`public/sw.js`, `views/NutritionFoodSheet.jsx`, `lib/nutrition/retryable.js`). Use these as the reference implementation and port, do not reinvent.

## What the Vercel app still lacks (`nutrition-web/`)

- Tab order is Diary, NeuroFuel, Fuel, Trends, Nutrients, Meet.
- Trends has no Sleep Average and still has a "Bodyweight trend" section (`TrendsTab.tsx`).
- Fuel still has a manual workout-logging form (`FuelTab.tsx`).
- No stacked glass Coaching Tips.
- Only 51 built-in foods (`lib/nutrition/foods-db.ts`).
- No service worker, no manifest: it does not work offline and cannot be installed.
- Food search needs the network for Open Food Facts via `app/api/openfoodfacts/route.ts`.
- `next.config.mjs` sets `typescript.ignoreBuildErrors: true`. `tsc --noEmit` is clean today (0 errors).

## Work, in this order

**1. Parity and bugs**
1. Reorder tabs to: `Diary` → `Trends` → `Neuro` → `Fuel` → `Nutrients` → `Fuel Meet`.
2. Trends: add an "Avg sleep" card (reuse the existing metric card and sleep data) and remove the Bodyweight section with no dead code or layout gap.
3. Fuel: remove the manual workout-logging form. Post-workout targets must still work. Smallest option: one "Training today?" toggle with default sets/minutes. If that is not obviously right, stop and ask.
4. Coaching Tips: stacked, overlapping liquid-glass cards, top card readable, tap sends it to the back, transform/opacity only. Port the pattern from `frontend/src/views/NutritionTips.jsx` and `.ng-stack`.
5. Layout: check every tab and sheet at 320, 360 and 412 px for anything wider than the screen. Known cause: a bare `1fr` grid column cannot shrink below its content (date/time inputs pushed the Meet card off screen). Use `minmax(0, 1fr)` and `min-width: 0`. Chart edge labels must be anchored inward (first `start`, last `end`).

**2. Offline with the open library built in**
1. Copy `frontend/public/nutrition/` into `nutrition-web/public/nutrition/`: `foods-core.json` (612 foods), `foods-more.json` (39,937 foods, 7.4 MB, rows decoded by `foodFromRow` in `frontend/src/lib/nutrition/engine.js`) and the licence files. Search order: custom, built-in, core, more. Show at most 40 results.
2. Load them with `frontend/src/lib/nutrition/retryable.js` (a failed load must not be remembered), and treat a non-2xx response as an error, not as data. If the library fails to load, show a Retry message, never "Nothing found".
3. PWA with no new dependency: `app/manifest.ts`, 192 and 512 px icons made from `public/icon.svg`, and a hand-written `public/sw.js` modelled on `frontend/public/sw.js`. Cache-first for `/_next/static/*`, network-first with a short timeout and cache fallback for pages, precache `/` plus the two food files at install (best effort: a failed food file must not fail the install), never cache `/api/*`. Register it only in production on https.
4. Offline Open Food Facts: when offline, say so and show previously saved results instead of an error.
5. Licence: show "OpenNutrition" with a link to https://www.opennutrition.app and "(c) Open Food Facts contributors" on every screen that shows this data. Keep the licence files shipped.
6. Set `ignoreBuildErrors: false` once `tsc --noEmit` is clean.

## Do not

- Add dependencies (no next-pwa, no workbox).
- Rename storage keys or change the backup format.
- Add exercise images or media.
- Rewrite whole files; make incremental edits.
- Chase unrelated failures unless your change touched them.

## Model workflow and budget ($5 total)

- **Groq 4.7**: research, analysis, planning and the final review. Inspect `TrendsTab.tsx`, `FuelTab.tsx`, `NutritionApp.tsx`, `FoodSheet.tsx`, `store.tsx`, `foods-db.ts` and `globals.css` only. Produce a short plan with file paths and which lazy step (1 to 7) applies to each item.
- **Claude Sonnet 5.5**: implementation. Pass it the plan and only the files it needs.
- If the platform cannot route between models, switch models by hand and carry the same plan across. If Groq is not offered, Sonnet does the inspection too.
- No repeated full-repo analysis, no regenerating unchanged files, no model call for simple CSS. Fix critical bugs before cosmetics. Escalate to Sonnet rather than retrying a cheaper model.

## Definition of done (never claim a fix works without checking it)

1. `pnpm install && pnpm build` and `npx tsc --noEmit` both pass.
2. At 320, 360 and 412 px nothing on any tab or sheet extends past the screen.
3. Offline test on the deployed https URL: open it online once and wait a few seconds, then go offline (airplane mode) and reload. The app opens, adding a food and searching "paneer" returns results from the bundled library, and no "library didn't load" message appears.
4. The app is installable (Lighthouse PWA check).
5. Export a backup before and import it after: the data matches.

Report what changed per file, what you verified and how, and anything you decided not to do.
