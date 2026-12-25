# Findlore

Our shared map of places to try in Bangalore: cafés, restaurants, activities, strolls, sights and day trips.

It's a plain website, with no framework, no build step and no account anywhere. Every file here is yours to read and change.

## What's in here

| File | What it does |
| --- | --- |
| `index.html` | The page's skeleton: the screens, buttons and boxes. |
| `styles.css` | The look. All colours are at the top, under `:root`, so you can change the whole palette in one place. |
| `app.js` | The behaviour: filters, the map, place details, adding places, fixing locations, export and import. |
| `places.json` | The list of places. Edit it by hand or replace it with an export from the app. |
| `icons.js` | The handful of icons the app uses (from Tabler Icons, MIT licence). |
| `maplibre-gl.js`, `maplibre-gl.css` | MapLibre, the open-source map library, kept here so the app doesn't depend on anyone's CDN. |
| `favicon.svg` | The little pin in the browser tab. |

## How data works

- The app reads `places.json` when it opens.
- Changes you make in the app (notes, visited, new places, fixed pins) are saved **in that browser only**.
- To share changes, open **Settings → Download places**, then replace `places.json` in this repository with the downloaded file. After that, everyone who opens the site sees the update.
- Your partner can export too and send you the file, and you can bring it in with **Settings → Load a file**.

## Locations

- Places from the original list have an **approximate pin** at the centre of their area. Approximate pins have a dashed border.
- **Settings → Find exact pins** looks each place up in OpenStreetMap's free search (Photon), about one per second, and keeps a pin only when the name matches nearby. Download your places afterwards to save the exact pins into `places.json`.
- To fix any single place, open it, tap **Fix location**, and paste its Google Maps link or tap the spot on the map.
- **Directions** always searches Google Maps by name and area, so it works even when a pin is approximate.

## Running it on your computer

Browsers don't load `places.json` from a file opened by double-clicking, so start a tiny local server in this folder:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Putting it online

**GitHub Pages:** in the repository, go to Settings → Pages, set Source to "Deploy from a branch", pick `main` and `/ (root)`, then save. After a minute the site is live at `https://<your-username>.github.io/findlore/`. On GitHub's free plan the repository has to be public.

You can also drag this folder onto Netlify or Cloudflare Pages. Both work with private repositories on their free plans.

## Credits

Map data © OpenStreetMap contributors · map tiles by OpenFreeMap · place search by Photon (Komoot) · map library MapLibre GL JS (BSD-3-Clause) · icons by Tabler Icons (MIT).
