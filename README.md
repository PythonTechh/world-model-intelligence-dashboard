# World Model Intelligence Dashboard

A fully static, client-side intelligence dashboard mapping the global **world models company
landscape** — every company from the audit workbook (117 records) plus editor-tracked supplementary
entries, with relevance tiers, evidence confidence, technology categories, geography, market
signals, venture scouting and personal watchlists.

Built with Next.js (App Router), React, TypeScript, Tailwind CSS, Recharts and Lucide.
Deploys to **GitHub Pages** with zero backend: no database, no API routes, no authentication
server, no server-side rendering.

## Features

- **Overview** — KPI cards (companies tracked, world-model companies, countries, high-confidence
  records, funding disclosure rate, median founding year) plus classification, evidence-confidence,
  founding-year and technology-category charts.
- **Company database** — full-text search across names, areas, products, markets and geography;
  simultaneous filters (tier, confidence, technology category, region, country, founding-year range,
  funding-disclosed-only); sorting on five keys; pagination; per-row watchlist starring.
- **Company profiles** — full research record, source links, verification notes and a
  **technical qualification framework** score (0–100) computed from documentation and verification
  quality, with a per-check breakdown.
- **Technology exploration** — deterministic keyword taxonomy over the workbook's primary areas,
  with drill-down lists and one-click filtering of the database.
- **Geographic intelligence** — country and region distributions normalised from original HQ text,
  with unresolved entries preserved verbatim (never guessed).
- **Venture scouting** — multiple watchlists and private research notes, exportable/importable as
  JSON, plus CSV export of any filtered company set.
- **Methodology** — tier definitions, external sources, workbook notes and the hosting/privacy model.

All calculations derive at runtime from static JSON files in `public/data/` — there is no embedded
or duplicated dataset in the code.

## Tech stack

| Layer      | Choice                                        |
| ---------- | --------------------------------------------- |
| Framework  | Next.js 15 (App Router, `output: 'export'`)   |
| UI         | React 19 + TypeScript (strict)                |
| Styling    | Tailwind CSS v4                               |
| Charts     | Recharts                                      |
| Icons      | Lucide React                                  |
| Data       | Static JSON files under `public/data/`        |
| Persistence| Browser localStorage (watchlists, notes, prefs) |
| CI/CD      | GitHub Actions → GitHub Pages                 |

## Repository layout

```
├── .github/workflows/deploy.yml     # Pages build & deploy workflow
├── scripts/import_workbook.py       # Reproducible Excel → JSON importer (workbook kept locally, not committed)
├── public/data/                     # Generated JSON datasets (committed)
├── src/
│   ├── app/                         # App Router shell (single-page dashboard)
│   ├── components/                  # Views, company profile, UI primitives
│   └── lib/                         # Data context, analysis, storage, types
└── next.config.ts                   # Static export + base path configuration
```

## Local development

Requires Node 20+ and Python 3 with `openpyxl` (only for re-importing the workbook).

```bash
npm install
npm run dev          # http://localhost:3000
```

The dashboard loads `/data/*.json` from `public/` at runtime; no additional services are needed.

## Updating the Excel dataset

The source `.xlsx` workbook is **not committed** to this repository — keep your local copy
anywhere you like (the JSON datasets in `public/data/` are committed, so the site works
without it). To update the data:

1. Run the importer against your local workbook (next section).
2. Review the regenerated JSON and commit only the changed files in `public/data/`.

The importer preserves the workbook's original classifications, confidence ratings, source URLs and
research text verbatim. Companies or resources you track beyond the workbook (like ifm.ai or
world-models.io) live in the `SUPPLEMENTARY_COMPANIES` / `SUPPLEMENTARY_SOURCES` lists in the
importer, so they survive every regeneration. It also repairs a known quirk where eight rows have a
one-cell column shift (the "Output / Representation" cell is missing and later columns moved left);
all original text is kept and documented. It never fabricates missing values — unknowns stay `null`
and placeholders remain visible in the UI as "not documented".

## Regenerating the JSON data

```bash
pip install openpyxl
python scripts/import_workbook.py path/to/world_models_company_landscape_with_founding_years.xlsx
```

(`npm run import:data` expects the workbook at the importer's default location — pass the
path explicitly if you keep it elsewhere.)

This regenerates:

- `public/data/companies.json` — all workbook records plus editor-tracked supplementary companies
- `public/data/technology-categories.json` — taxonomy assignment plus per-category aggregates
- `public/data/geography.json` — normalised country/region aggregates and unresolved HQ entries
- `public/data/research-sources.json` — tier definitions, external sources, methodology notes

Only four fields are derived (by deterministic rules or a documented per-record review): normalised
countries/region, numeric founding year, technology category, and a `world_model_focus` flag — a
company-by-company review of whether the record is genuinely a world-model company (builds world
models, world simulation or spatial foundation models) or an adjacent functional player. Workbook
Core-tier records are world-model companies by the workbook's own definition; every other record
carries the review reasoning in `world_model_note`, and non-world-model companies never sit in the
"Core World Models" category. Regeneration is reproducible: `generated_at` reflects the newest
verification date inside the data, not the clock.

## Running the static build

```bash
npm run build        # next build with output:'export' → ./out
npm run typecheck    # strict TypeScript check
```

Preview the export locally (any static file server works):

```bash
cd out && python -m http.server 8000
# open http://localhost:8000
```

### Configuring the repository name / base path

GitHub Pages project sites are served under `https://<user>.github.io/<repository-name>/`, so all
asset, link and JSON-fetch paths must be prefixed with the repository name. This project reads it
from the `NEXT_PUBLIC_BASE_PATH` environment variable at build time:

```bash
# local simulation of a project-site build
NEXT_PUBLIC_BASE_PATH=/your-repo-name npm run build
```

- No component hardcodes a repository name; `next.config.ts` and the data layer both read the env
  var (`assetPrefix`/`basePath` for assets and links, inlined `NEXT_PUBLIC_BASE_PATH` for JSON
  fetches).
- User/org sites (`<user>.github.io` repositories) need no prefix — leave the variable unset.

## GitHub Pages deployment

1. **Push the project to GitHub**

   ```bash
   git init
   git add .
   git commit -m "World Model Intelligence dashboard with GitHub Pages deployment"
   git branch -M main
   git remote add origin https://github.com/<your-user>/<your-repo>.git
   git push -u origin main
   ```

2. **Enable GitHub Pages via Actions**

   Repository → **Settings** → **Pages** → **Build and deployment** → **Source**:
   select **GitHub Actions**.

3. **Deploy**

   The included workflow (`.github/workflows/deploy.yml`) triggers on every push to `main`
   (and supports manual `workflow_dispatch` runs). It:

   - checks out the code and sets up Node 22 with npm caching
   - runs `actions/configure-pages` (which supplies the correct base path)
   - installs dependencies with `npm ci`
   - builds the static export with `NEXT_PUBLIC_BASE_PATH` set from the Pages configuration
   - uploads `out/` via `actions/upload-pages-artifact`
   - publishes it with `actions/deploy-pages` into the `github-pages` environment

   Watch progress under the repository's **Actions** tab. When the *Deploy to GitHub Pages* run
   finishes, the site is live at:

   `https://<your-user>.github.io/<your-repo>/`

   If a deployment appears stale, hard-refresh (Ctrl+F5); static assets are content-hashed so new
   builds replace old ones atomically.

## Known limitations of static hosting

- **No backend.** Everything runs in the browser. Adding a real database, API routes, server
  actions or authentication requires hosting the app (or a companion service) elsewhere. The data
  layer is isolated in `src/lib/dashboard-context.tsx`, so swapping static JSON for an API later is
  a contained change.
- **Browser-local persistence.** Watchlists, notes and preferences are stored in localStorage on
  the current device and browser only. They do **not** sync across users, devices or browsers, and
  clearing site data deletes them. Use *Scouting → Export annotations* for backups and
  *Import annotations* to restore. There is intentionally no fake cloud login or multi-user mode.
- **Single-page navigation.** The dashboard uses hash-based routes (`#/companies`,
  `#/company/42`) so refresh and deep links always resolve to `index.html` on GitHub Pages — no
  404s on nested "pages".
- **Snapshot data.** The dataset reflects the workbook's last verification date; figures are
  research starting points, not live market data or investment advice.
