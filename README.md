# jopiggy_food

Dajia Food Price Search — a free, phone-first static website for searching dishes in 大甲 and comparing owner-checked menu prices. Plain HTML, CSS and JavaScript (ES modules), deployed to GitHub Pages.

Live site: <https://numb2too.github.io/jopiggy_food/>

## Features

- Search dish names in `zh-TW` (default), `en`, `ja` and `ko`, including aliases, menu-specific names and tags
- Filter by category, sort by latest price (cheapest first), and see price history
- Optionally show unavailable items after available results
- Table scene: order slip opens search, chopstick holder picks a random dish, teacup changes language
- Links to Google Maps; no menu photos

## Local development

```bash
python -m http.server
```

Then open <http://localhost:8000/>.

## Data scripts

```bash
node scripts/validate.js
node scripts/build-index.js
```

`data/index.json` is generated from `data/restaurants/` by `scripts/build-index.js`. Never edit it by hand.

Restaurant data lives in `data/restaurants/r001.json`, etc. See `CLAUDE.md` for the rules for adding menus.

## Deployment

Pushing to `main` runs validation, rebuilds `data/index.json`, and deploys the site to GitHub Pages via `.github/workflows/deploy.yml`.
