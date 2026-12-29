# Coco Levy Tracker data

Open data on Philippine coconuts and the coco levy trust fund. Figures are synced from the original source, checked, and served as static JSON. There is no server and no database.

```
PSA OpenSTAT ──> npm run sync ──> data/psa/       ┐
                                                  ├─> npm run build ──> public/v1/*.json
Hearings, laws, news ──> edited by hand ──> data/curated/ ┘
```

## Use it

Needs Node 22.18 or newer. It has no runtime dependencies.

```bash
npm install
npm run sync    # fetch from PSA, only if PSA has updated its tables
npm run check   # types, data checks, tests, then rebuild public/v1
npm run serve   # serve public/ on your computer
```

**Run `npm run sync` first.** The repo ships with 2025 only. The first sync fetches every year from 2010.

Options: `npm run sync -- --dry-run`, `--force`, `--allow-removals`, `--summary file.md`.

## API

Start at `/v1/index.json`, which lists every endpoint. Every figure has a `status`:

| Status | Meaning |
| --- | --- |
| `official` | From the responsible agency or the law |
| `reported` | From news or NGO reports, not confirmed by the agency |
| `calculated` | Worked out by this project from other figures |

A series row can have a `notComparable` list, such as `["bearingTrees"]`. Do not draw those measures as part of one line with other years. `/v1/notes.json` says why. For example, PSA counted Zamboanga City inside Zamboanga del Sur for 2023 and 2024 only, so the province seems to lose a quarter of its harvest in 2025. It did not.

We publish PSA's figures exactly as they are, even when we doubt them, and say so in the notes. One case is open: for 2025, the tree counts and planted areas for Davao del Sur and Zamboanga del Sur did not drop when PSA listed Davao City and Zamboanga City separately again, so both cities may be counted twice. PSA has not confirmed this.

## Host it

Upload `public/` to any static host. `public/_headers` turns on cross-site access and caching on Cloudflare Pages and Netlify. On other hosts, set `Access-Control-Allow-Origin: *` yourself.

## How syncing works

`.github/workflows/sync.yml` runs every Monday. If PSA has new or revised figures, it opens a pull request that lists the largest changes. Nothing is published until someone merges it.

Set this up once in the GitHub repo: **Settings > Actions > General > Allow GitHub Actions to create and approve pull requests**. GitHub pauses scheduled workflows in public repos after 60 days without activity.

The sync stops, and changes nothing, if:

- provinces do not add up to their region, or regions to the country
- PSA adds, renames or drops a place, table or column
- figures that we already hold disappear
- a value is not a number

## Edit the levy data

The trust fund figures have no machine-readable source, so they are kept by hand in `data/curated/`. Every figure needs a `source` id from `sources.json` and a `status`. `npm run validate` refuses it otherwise.

| File | Holds |
| --- | --- |
| `fund.json` | Trust fund balance and minimum yearly release |
| `programs.json` | Each program's share and reported use |
| `reports.json` | What the law says must be reported |
| `claims.json` | Figures that disagree with each other |
| `series-notes.json` | Years that cannot be compared directly |
| `sources.json` | Every source |

## Data credits

Coconut figures: Philippine Statistics Authority, OpenSTAT. Land areas are measured from boundaries by NAMRIA and PSA, through OCHA (CC BY-IGO).
