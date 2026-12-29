# Coco Levy Tracker data

A project of [BetterGov.ph](https://bettergov.ph).

Open data on Philippine coconuts and the coco levy trust fund. Figures are synced from the original source, checked, and served as static JSON. It includes a data explorer. There is no server and no database.

```
PSA OpenSTAT ──> npm run sync ──> data/psa/       ┐
                                                  ├─> npm run build ──> public/v1/*.json
Hearings, laws, news ──> edited by hand ──> data/curated/ ┘
```

## Use it

Needs Node 22.18 or newer. The syncer and API builder use no packages. Only the data explorer does (React and two fonts).

```bash
npm install
npm run sync    # fetch from PSA, only if PSA has updated its tables
npm run check   # types, data checks, tests, then rebuild public/v1 and dist/
npm run dev     # work on the data explorer, at /explore/
npm run serve   # serve the finished site from dist/
```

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

## Landing page

The site's home page is `web/index.html`. Its text is plain HTML. The map, tables and farmer check are drawn from the JSON files, so new PSA figures show up without editing the page. The fund figures are written in the text, and a test fails if they stop matching `data/curated/fund.json`. `public/map.json` holds the simplified province shapes. Each has a `treeAt` position inside it, used for the coconut trees on the 10 biggest places. Zooming in fills a place with trees, packed by its trees per km² (`web/src/forest.ts`). A few are moved apart by hand where provinces are close together.

## The industry page

`/industry/` explains who depends on coconuts, what is made from them, who buys them, and what exports and farmers earn. Exports and farm prices come from PSA through `npm run sync` (`src/sync/exports.ts`). The sentences that compare years are worked out from the data, so they stay right when PSA adds a year.

PSA uses its own country codes, not the international ones. `data/countries.json` turns each PSA country name into its everyday name and international code. A new country still shows in the table without it, but not on the map. `public/world.json` holds the country shapes, from Natural Earth.

## Data explorer

A separate static page at `/explore/`, in `web/`. It has graphs, a year by year table, and the levy money by year and region. It reads the same JSON files as everyone else. The page address holds every choice, so any view can be shared, such as `/explore/?measure=bearingTrees&places=quezon,cebu`. The graphs never join years that were counted differently.

## Host it on Cloudflare

Cloudflare serves the files in `dist/` itself. A small Worker (`worker/`) runs only for `/mcp`, the address AI apps connect to. `wrangler.jsonc` holds the settings.

1. In the Cloudflare dashboard, open Workers & Pages, create an application, and import this GitHub repository.
2. Use the name `coco-levy-tracker`, so it matches `wrangler.jsonc`.
3. Set the build command to `npm run check` and the deploy command to `npx wrangler deploy`.
4. Save and deploy.

After that, every merge to `main` goes live, including the weekly data updates. If a check fails, the old version stays up. Other branches get a preview address.

To use a proper domain, fill in `routes` in `wrangler.jsonc`. The domain must be in the same Cloudflare account.

```
npm run preview:cloudflare   # run it the way Cloudflare does, after npm run check
```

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
| `budgets.json` | Planned money by region, for the programs where we found it |
| `yearly.json` | Levy money by year. Leave an amount out until a source gives it |
| `authority.json` | Money for the Philippine Coconut Authority by year. Its reports are scanned pages, so the figures were read by eye. Its site asks visitors to confirm they are human, so the capture script cannot check them |
| `documents.json` | Links to the Philippine Coconut Authority's own reports, shown at `/documents/`. Leave out files with people's names, such as lists of beneficiaries |
| `facilities.json` | Facilities the levy paid for, and where. Only ones a source confirms |
| `people.json` | Farmers, livelihoods and poverty, for the industry page |
| `products.json` | What is made from each part of the coconut |
| `series-notes.json` | Years that cannot be compared directly |
| `sources.json` | Every source |

## Hugging Face

`npm run dataset` writes the data as CSV tables to `dataset/`, with a description in `dataset/README.md`. Upload that folder as a dataset. The tables are rebuilt each time, so they are not kept in Git.

## API

Static JSON files under `/v1/`. The documentation is on the site at `/api/`, and `/v1/openapi.json` describes every file. Both are made from `src/build/openapi.ts`, and a test checks every published file against it, so a new field must be described before the tests pass.

## MCP server

Lets an AI app such as Claude look up the figures and their sources. It only reads. People can connect to `/mcp` on the live site, or keep a copy on their own computer.

```
npm run mcp         # run it from this folder
npm run mcp:build   # make dist/downloads/coco-levy-mcp.mjs and coco-levy-tracker.mcpb
```

The built files hold a copy of the data and need no install. Set `COCO_LEVY_SITE` to the address of the live site to read newer figures from there. If the site cannot be reached, it uses its own copy. Raise `version` in `mcp/manifest.json` for each release.

| Tool | Answers |
| --- | --- |
| `find_places` | What places are there, and which region are they in? |
| `get_coconut_history` | How has a place changed, year by year? |
| `rank_places` | Which places have the most or least? |
| `compare_years` | Which places rose or fell most? |
| `get_levy_money` | What is in the fund, who gets it, what was used and built? |

## Capture levy data

```
npm run capture                      # check sources, look for news, save to data/
npm run capture -- --dry-run         # only report
npm run capture -- --saved my-pages  # also read pages you saved yourself
npm run update                       # PSA sync, then this, then rebuild the API
```

It runs every Monday and does three things:

1. **Checks our figures.** It opens every source and looks for our number near the words it belongs to. New figures are covered without writing code. It never changes a figure, because a wrong match would put a false number on the site.
2. **Checks every link.** Broken links and missing figures open a GitHub issue, which closes itself once they are fixed.
3. **Looks for news.** It reads PhilMech's quarterly newsletters and headlines, and saves new coconut facilities to `data/inbox.json` in a pull request. To publish one, check it, copy it into `facilities.json`, and add its source. To hide one, set its `status` to `ignored`.

Some sites refuse scripts, and the script does not work around that. Open the page yourself, save it as `<source id>.html` or `.pdf` in a folder, and use `--saved`.

## Data credits

Coconut figures: Philippine Statistics Authority, OpenSTAT. Land areas are measured from boundaries by NAMRIA and PSA, through OCHA (CC BY-IGO).
