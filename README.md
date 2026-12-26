# IrishBizIntel

**What changed on Ireland’s company register overnight?**

IrishBizIntel compares daily snapshots of the Companies Registration Office register. Search by company, county or industry, then look for new incorporations, status changes and dissolutions. The April 2026 snapshot contained 812,124 companies.

## What It Does

- **Search** any of Ireland's 812k registered companies by name, county, industry (NACE), or status
- **Daily alerts** — new incorporations, status changes, and dissolutions detected from daily CRO snapshots
- **Company profiles** — address, status, industry, incorporation date, with geocoded map location
- **Insolvency tracker** — monitor liquidations, strike-offs, and examinerships
- **Industry analytics** — NACE code breakdowns and county-level stats

## Data Source

All data comes from the [CRO Open Data Portal](https://opendata.cro.ie) — a free, publicly available dataset of all registered Irish companies. Updated daily. No auth required. Licensed CC BY 4.0.

- **Resource ID:** `3fef41bc-b8f4-4b10-8434-ce51c29b1bba`
- **Records:** 812,124 companies (as of April 2026)
- **Updated:** Daily

## Requirements

- Node.js v18+
- npm

## Installation

```bash
git clone https://github.com/donal0c/irish-biz-intel.git
cd irish-biz-intel
npm install
```

## Usage

### 1. Run the daily ingest

Downloads the CRO CSV snapshot, loads it into SQLite, and detects changes.

```bash
npx tsx src/ingest.ts
```

First run takes ~30 seconds. Subsequent runs are faster (upsert, not full reload).

The database is saved to `data/companies.db`.

### 2. Start the server

```bash
npx tsx src/server.ts
# Server running at http://localhost:3003
```

Open [http://localhost:3003](http://localhost:3003) in your browser.

### 3. Set up daily ingest (optional)

Add to crontab for daily updates:

```bash
crontab -e
# Add:
0 8 * * * /bin/bash /path/to/irish-biz-intel/scripts/daily-ingest.sh
```

## API Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /health` | Health check |
| `GET /search?q=&county=&status=&nace=` | Search companies |
| `GET /company/:num` | Company profile |
| `GET /changes/today` | Today's new companies + status changes |
| `GET /changes?date=YYYY-MM-DD` | Changes for a specific date |
| `GET /insolvency` | Companies in liquidation/strike-off |
| `GET /analytics/industries` | Top industries (by county optionally) |
| `GET /analytics/counties` | Company counts by county |

## Example Queries

```bash
# Search for consulting companies in Kerry
curl "http://localhost:3003/search?county=Kerry&nace=7022"

# New companies today
curl "http://localhost:3003/changes/today?type=new_company"

# Companies currently in liquidation in Cork
curl "http://localhost:3003/insolvency?county=Cork"

# Top 10 industries in Dublin (active companies)
curl "http://localhost:3003/analytics/industries?county=Dublin&limit=10"
```

## Tech Stack

| Component | Technology |
|-----------|------------|
| Database | SQLite via better-sqlite3 |
| Full-text search | SQLite FTS5 |
| Server | Hono |
| Geocoding | Nominatim (OpenStreetMap) |
| Language | TypeScript (tsx) |
| Tests | Vitest |

## Data Notes

- **NACE codes** — industry codes are null for many older companies (especially pre-2010)
- **Addresses** — formatting is inconsistent in the CRO source data
- **Geocoding** — on-demand via Nominatim, cached in DB. Rate-limited to 1 req/sec per OSM policy.
- **Directors** — NOT included. Director data requires a paid CRO API key.
- **Financial figures** — NOT included. Only filing metadata is in the open dataset.
- **Status values** — CRO uses: Normal, Dissolved, Liquidation, Strike Off Listed, Examinership, Ceased, Dissolved-20 years, Dissolved PostMerger

## Status Counts (April 2026)

| Status | Count |
|--------|-------|
| Normal (Active) | 325,674 |
| Dissolved | 449,480 |
| Dissolved-20 years | 17,652 |
| Liquidation | 9,215 |
| Strike Off Listed | 2,867 |
| Ceased IRL | 2,619 |
| Other | ~3,000+ |

## Attribution

Data: [Companies Registration Office Ireland](https://opendata.cro.ie) — CC BY 4.0
Geocoding: [OpenStreetMap Nominatim](https://nominatim.openstreetmap.org) — ODbL
NACE codes: [Eurostat NACE Rev. 2](https://ec.europa.eu/eurostat/web/nace-rev2)
