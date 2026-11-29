# nutrition-web

The Open Gym nutrition tracker as a Next.js web app (food diary, macro rings, trends, custom
foods, barcode lookup through Open Food Facts, liquid glass look). It is the app that was
deployed on Vercel as `open-gym-liquid-glass`, moved into this repo so everything lives in one
place. The Vite version that ships inside the Android app is in `../frontend`.

## Run it

```bash
cd nutrition-web
pnpm install
pnpm dev        # http://localhost:3000
pnpm build      # production build
```

## Deploy on Vercel

Import this repo in Vercel and set **Root Directory** to `nutrition-web`. Framework preset
Next.js, no environment variables needed.

## Where things are

- `app/` pages, layout, global styles, `api/openfoodfacts` proxy route
- `components/nutrition/` the tabs (Diary, Fuel, NeuroFuel, Trends, Nutrients, Goals), food sheet
- `lib/nutrition/` engine, food database, store, barcode helper, accent colours
- `public/liquid-glass/refraction.js` the glass refraction effect
