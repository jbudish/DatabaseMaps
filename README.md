# DatabaseMaps

Live site: [https://jbudish.github.io/DatabaseMaps/](https://jbudish.github.io/DatabaseMaps/)

A public MapLibre map of multifamily properties, development projects, and sales in the Twin Cities area. The page has three views:

- **Properties** — clustered points with filters for type, submarket, city, property, year built, units, and owner (Condos / Coops are excluded by default).
- **Development** — properties that have a developer or development equity, colored by rent PSF.
- **Sales** — sales colored by price per unit, with filters for close date, price, buyer, seller, broker, and stage.

The map itself is a single `index.html` file. Boundary overlays (counties, cities, neighborhoods, submarkets) are static GeoJSON in `data/`. The property, sales, and company records are generated from Airtable and committed back to this repo.

## Data flow

1. Source of truth is the Airtable base used by the sync scripts (tables **Properties**, **Sales**, and **Companies**). The scripts only read those tables.
2. The GitHub Actions workflow **Sync Airtable data** (`.github/workflows/sync.yml`) runs on a schedule (written as hourly; GitHub often delays public-repo cron jobs by several hours) and can also be started by hand.
3. It runs `scripts/sync-properties.js`, `scripts/sync-sales.js`, and `scripts/sync-companies.js` with Node 24. Records without a numeric latitude and longitude are dropped from the map files.
4. If any of `data/properties.json`, `data/sales.json`, or `data/companies.json` changed, the workflow commits `Update synced data` and pushes to `main`.
5. GitHub Pages (legacy, from the `main` branch root) republishes the site.

A version badge in the corner of the map (`v19` at the time of this writing) is bumped when `index.html` changes, so you can tell a code deploy went out.

## Secrets

The workflow needs one repository Actions secret, by name:

- **`AIRTABLE_TOKEN`** — an Airtable personal access token (or equivalent) with `data.records:read` on the map's base.

Do not commit the token, paste it into issues, or print it in logs. GitHub masks it when the workflow refers to `${{ secrets.AIRTABLE_TOKEN }}`.

If a sync fails with `401` or `403`, the token is missing, expired, or lacks access. A repo admin should replace **`AIRTABLE_TOKEN`** under **Settings → Secrets and variables → Actions**. Do not change the secret name unless you also update the workflow and scripts.

## Run a sync by hand

GitHub does not always honor the hourly cron exactly. To pull fresh Airtable data now:

1. Open the repo on GitHub → **Actions** → **Sync Airtable data**.
2. Click **Run workflow**, leave the branch as `main`, and run it.

Or from a machine with `gh` authenticated and access to this repo:

```bash
gh workflow run "Sync Airtable data" --repo jbudish/DatabaseMaps
```

The workflow already has `workflow_dispatch`, so that command works without further changes. Wait for the run to finish. If data changed, a Pages deploy follows the `Update synced data` commit. If Airtable was unchanged, the run succeeds and makes no commit, which is normal.

## Troubleshooting

- **504 / 5xx / 429 during a sync.** The scripts retry those responses with backoff and honor a `Retry-After` header. A later scheduled or manual run will also retry. The live site keeps the previous data until a run commits new files.
- **401 / 403.** Rotate the **`AIRTABLE_TOKEN`** secret as described above.
- **Scheduled syncs stopped entirely.** GitHub can disable scheduled workflows on a public repo after 60 days with no repository activity. Check the Actions tab for a disabled banner and re-enable the workflow. Data-sync commits usually keep the repo active.
- **A field is blank on the map after an Airtable change.** The scripts request fields by exact name (for example `Year Built`, `$ Price/Unit`, `Latitude (from Property)`). Renaming a field in Airtable will silently store `null` or `""` until the matching script is updated.
- **Two syncs at once.** The workflow uses a concurrency group (`sync-airtable-data`) and will not cancel a run that is already in progress; the next run waits its turn. After a commit, the job rebases onto `main` before it pushes so a late push is less likely to be rejected.
- **The map tiles are only a watermark, or the geography looks wrong.** That was a CARTO CDN issue, fixed in v19 by switching to Esri basemaps. If the live badge is older than v19, the Pages deploy may not have updated; hard-refresh or check the latest Pages run.

## Local scripts

The sync scripts are meant to run in GitHub Actions. To syntax-check them locally:

```bash
node --check scripts/airtable.js
node --check scripts/sync-properties.js
node --check scripts/sync-sales.js
node --check scripts/sync-companies.js
```

Running a sync locally requires `AIRTABLE_TOKEN` in the environment and will overwrite `data/*.json`. Do not run that unless you intend to update the data files.
