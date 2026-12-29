# Dajia Food Price Search

## Rules for adding menus

1. Read the photo or `inbox/` JSON. Never guess unclear text; ask.
2. Reuse existing IDs. Put special wording in `menu_name`. Ask if unsure.
3. New dishes need 4 languages and existing tags. Ask before adding a tag.
4. Follow section 5, run both scripts, show the changes.
5. Do not commit until the owner approves.

## Data rules (section 5)

- Prices are positive numbers in NT$. Dates are `YYYY-MM-DD`.
- A price change adds a history line at the end. Never delete history.
- An unchanged price updates only `checked_date`. A typo is corrected in place.
- A dish with one size uses `regular`.
- Missing translation falls back: current language, `en`, `zh-TW`.
- Leave out market-price (時價) items until designed.
- Add `vegetarian` only when the restaurant confirms it.

## Scripts

```bash
node scripts/validate.js
node scripts/build-index.js
```

Run both after editing data. `data/index.json` is generated; never edit it by hand.

## Development rules

- Plain HTML, CSS and JavaScript (ES modules). No framework, server or database.
- Text data only. No menu photos. Link to Google Maps instead.
- Relative paths only (`./data/...`). File names are case-sensitive.
- Languages: `zh-TW` (default), `en`, `ja`, `ko`.
- Insert data with `textContent`, not `innerHTML`.
- Test locally with `python -m http.server`.
