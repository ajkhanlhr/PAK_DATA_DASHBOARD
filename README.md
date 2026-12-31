# PAK_DATA_DASHBOARD

PAK_ECO_BD: an interactive dashboard of Pakistan's economy, built on public data. It covers growth, sectors, industry, trade, fiscal and monetary policy, prices and debt, with analysis for government, business, researchers and the general public.

A plain website: no server, and no account needed to read it.

## Put it online with GitHub Pages
1. Open **Settings, Pages** and set **Source** to **GitHub Actions**.
2. Open **Actions, Update data and publish, Run workflow** once. The address appears there when it finishes.

## Netlify instead
Connect the repository, leave the build command empty and set the publish folder to `.`. Netlify republishes whenever the weekly job saves new figures. The job's GitHub Pages steps can then be deleted.

## Updates
Every Tuesday morning, Pakistan time, `scripts/refresh.py` fetches World Bank, IMF and Pakistan Bureau of Statistics figures. If a source fails, the old figures stay and the run shows a warning. GitHub pauses scheduled jobs in a public repository after 60 days without activity, and sends an email with a button to restart them.

`FILES_TO_FETCH.md` lists what needs a person. Each table in `data/` is a CSV that can be edited on GitHub. The sentences on Home are in `home_reading.csv` and `home_advice.csv`. The `when` column decides which one shows, so the wording follows the figures.

## Sources
The Sources tab lists every publisher. World Bank data is under CC BY 4.0. IMF data is free to reuse for non-commercial purposes with credit. Pakistan Bureau of Statistics allows reuse with credit. No Zameen.com, Pakistan Stock Exchange or Karandaaz portal data is included.

Charts use [D3](https://d3js.org) (ISC licence).
