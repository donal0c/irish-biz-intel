# IrishBizIntel — Product Plan
*Version: 1.0 | Date: 2026-04-15*

---

## 1. Product Definition

**IrishBizIntel** is a local intelligence tool for Ireland's company register. It ingests the Companies Registration Office (CRO) open data daily, detects changes, and surfaces actionable signals — new companies, insolvencies, industry trends — via a dark-themed search UI and structured JSON API.

**Primary use cases:**
- Monitor when new companies form in a specific county or industry
- Research any of Ireland's 812k registered companies
- Track insolvency / strike-off activity
- Analyse which industries are growing or declining by region

**Target audience (v1):** Developers, researchers, business journalists, sales prospectors with Irish focus

**Not a product** (yet): no billing, no user accounts, no hosted deployment

---

## 2. Data Sources

| Source | URL | Auth | Refresh |
|--------|-----|------|---------|
| CRO Company Records | `https://opendata.cro.ie/api/3/action/datastore_search` | None | Daily |
| CRO Bulk CSV | `https://opendata.cro.ie/dataset/bf6f837d-0946-4c14-9a99-82cd6980c121/resource/3fef41bc-b8f4-4b10-8434-ce51c29b1bba/download/companies.csv.zip` | None | Daily |
| Nominatim Geocoding | `https://nominatim.openstreetmap.org/search` | None | On-demand |
| NACE Lookup | Built-in JSON (`data/nace-codes.json`) | N/A | Static |

**CRO resource ID (primary):** `3fef41bc-b8f4-4b10-8434-ce51c29b1bba`

---

## 3. Architecture

```
┌─────────────────────────────────────────────────────┐
│                  Daily Ingest Job                    │
│                                                      │
│  1. Download companies.csv.zip from CRO              │
│  2. Unzip → companies.csv                            │
│  3. Parse CSV → typed records                        │
│  4. UPSERT into SQLite companies table               │
│  5. Diff against yesterday → daily_changes table     │
│  6. Emit change summary JSON → data/latest-diff.json │
└─────────────────────────┬───────────────────────────┘
                          │
                          ▼
           ┌──────────────────────────┐
           │       SQLite DB          │
           │  companies               │
           │  daily_changes           │
           │  companies_fts (FTS5)    │
           └──────────┬───────────────┘
                      │
          ┌───────────▼───────────┐
          │    Hono HTTP Server   │
          │    (localhost:3003)   │
          │                       │
          │  GET /search          │
          │  GET /company/:num    │
          │  GET /changes/today   │
          │  GET /analytics       │
          │  GET /insolvency      │
          └───────────┬───────────┘
                      │
          ┌───────────▼───────────┐
          │  Dark-theme SPA        │
          │  (public/index.html)  │
          │                       │
          │  Search bar + filters │
          │  Company cards        │
          │  Analytics panel      │
          └───────────────────────┘
```

---

## 4. SQLite Schema

### Table: `companies`
```sql
CREATE TABLE companies (
  company_num       INTEGER PRIMARY KEY,
  company_name      TEXT NOT NULL,
  company_status_code INTEGER,      -- Raw numeric status code from CRO CSV
  company_status    TEXT,           -- "Normal", "Dissolved", "Liquidation", "Strike Off Listed", etc.
  company_type_code INTEGER,        -- Raw numeric type code from CRO CSV
  company_type      TEXT,           -- "Private limited by shares", "DAC", "PLC", etc.
  company_reg_date  TEXT,           -- ISO date string "YYYY-MM-DD"
  last_ar_date      TEXT,           -- ISO date string or NULL
  company_address_1 TEXT,
  company_address_2 TEXT,
  company_address_3 TEXT,
  company_address_4 TEXT,           -- county/country line e.g. "DUBLIN, Ireland"
  comp_dissolved_date TEXT,         -- ISO date or NULL
  nard              TEXT,           -- Next annual return date, ISO or NULL
  last_accounts_date TEXT,
  company_status_date TEXT,
  nace_v2_code      INTEGER,        -- NACE v2 numeric code, nullable
  eircode           TEXT,           -- Irish postcode, nullable
  company_name_eff_date TEXT,
  company_type_eff_date TEXT,
  princ_object_code TEXT,
  -- Enriched fields
  nace_description  TEXT,           -- Human-readable NACE label, derived at ingest
  county            TEXT,           -- Extracted from address_4, normalised
  lat               REAL,           -- Geocoded latitude, nullable
  lng               REAL,           -- Geocoded longitude, nullable
  geocoded_at       TEXT,           -- ISO timestamp of geocoding
  -- Ingest metadata
  first_seen_date   TEXT,           -- Date this record first appeared in our DB
  last_updated_date TEXT            -- Date this record was last changed
);
```

### Table: `daily_changes`
```sql
CREATE TABLE daily_changes (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  change_date    TEXT NOT NULL,     -- "YYYY-MM-DD"
  company_num    INTEGER NOT NULL,
  change_type    TEXT NOT NULL,     -- "new_company" | "status_changed" | "dissolved" | "name_changed"
  old_value      TEXT,              -- previous value (for status_changed)
  new_value      TEXT,              -- new value
  company_name   TEXT,
  company_status TEXT,
  county         TEXT,
  nace_v2_code   INTEGER,
  nace_description TEXT,
  company_reg_date TEXT,            -- ISO date "YYYY-MM-DD", carried from companies record
  UNIQUE(change_date, company_num, change_type)
);

CREATE INDEX idx_daily_changes_date ON daily_changes(change_date);
CREATE INDEX idx_daily_changes_type ON daily_changes(change_type, change_date);
CREATE INDEX idx_daily_changes_county ON daily_changes(county, change_date);
```

### FTS5 Virtual Table: `companies_fts`
```sql
CREATE VIRTUAL TABLE companies_fts USING fts5(
  company_name,
  company_address_1,
  company_address_2,
  company_address_4,
  nace_description,
  county,
  content=companies,
  content_rowid=company_num
);
```

---

## 5. Feature Specification

### Feature 1: Company Search
**What:** Full-text search across 812k companies with filters for status, county, NACE code, date range.

**CRO API equivalent (used during ingest/validation):**
```
GET https://opendata.cro.ie/api/3/action/datastore_search_sql
  ?sql=SELECT * FROM "3fef41bc-b8f4-4b10-8434-ce51c29b1bba"
    WHERE to_tsvector(company_name) @@ plainto_tsquery('consulting')
    AND company_status = 'Normal '
    LIMIT 20
```

> **⚠️ Note:** The query above uses PostgreSQL full-text syntax (`to_tsvector`, `plainto_tsquery`, `@@`). This runs on the **remote CKAN API**, NOT in local SQLite. Local SQLite search uses **FTS5** (`companies_fts MATCH ?`). Do not use PostgreSQL syntax in local queries.

**Local API:**
```
GET /search?q=consulting&status=Normal&county=Dublin&nace=7022&limit=20&offset=0
```

**Response:**
```json
{
  "total": 847,
  "results": [
    {
      "company_num": 123456,
      "company_name": "ACME CONSULTING LIMITED",
      "company_status": "Normal",
      "company_type": "Private limited by shares",
      "company_reg_date": "2022-03-15",
      "county": "Dublin",
      "nace_v2_code": 7022,
      "nace_description": "Business and other management consultancy activities",
      "company_address_1": "10 Baggot Street",
      "company_address_4": "DUBLIN 2, Ireland"
    }
  ]
}
```

---

### Feature 2: Company Profile
**What:** Full detail view of a single company.

**Local API:**
```
GET /company/679214
```

**Response:**
```json
{
  "company_num": 679214,
  "company_name": "LINALA MANAGEMENT LIMITED",
  "company_status": "Normal",
  "company_type": "Private limited by shares",
  "company_reg_date": "2026-04-14",
  "company_address_1": "C/O LISTON & COMPANY",
  "company_address_2": "JAMES FINTAN LALOR AVENUE",
  "company_address_3": "PORTLAOISE",
  "company_address_4": "LAOIS, Ireland",
  "county": "Laois",
  "nace_v2_code": 7022,
  "nace_description": "Business and other management consultancy activities",
  "eircode": null,
  "lat": 53.0348,
  "lng": -7.2994,
  "comp_dissolved_date": null,
  "nard": null,
  "last_accounts_date": null,
  "company_status_date": "2026-04-14",
  "first_seen_date": "2026-04-15",
  "last_updated_date": "2026-04-15"
}
```

**Canonical test company:** LINALA MANAGEMENT LIMITED — incorporated 2026-04-14, Portlaoise, NACE 7022

---

### Feature 3: Today's Changes (Alerts Feed)
**What:** New incorporations, status changes, and dissolutions detected in today's daily diff.

**Local API:**
```
GET /changes/today
GET /changes/today?type=new_company&county=Dublin
GET /changes?date=2026-04-14&type=new_company
```

**Response:**
```json
{
  "date": "2026-04-15",
  "summary": {
    "new_companies": 23,
    "status_changed": 4,
    "dissolved": 12
  },
  "changes": [
    {
      "change_type": "new_company",
      "company_num": 679214,
      "company_name": "LINALA MANAGEMENT LIMITED",
      "county": "Laois",
      "nace_v2_code": 7022,
      "nace_description": "Business and other management consultancy activities",
      "company_reg_date": "2026-04-14"
    }
  ]
}
```

---

### Feature 4: Industry Analytics
**What:** NACE breakdown of active companies, top industries by county.

**Local API:**
```
GET /analytics/industries?county=Dublin&status=Normal&limit=20
GET /analytics/counties?nace=7022
GET /analytics/trend?period=30d
```

**Response:**
```json
{
  "county": "Dublin",
  "status": "Normal",
  "total_active": 154832,
  "top_industries": [
    { "nace_v2_code": 7022, "nace_description": "Business and other management consultancy", "count": 8421 },
    { "nace_v2_code": 6201, "nace_description": "Computer programming activities", "count": 7230 },
    { "nace_v2_code": 6419, "nace_description": "Other monetary intermediation", "count": 4512 }
  ]
}
```

---

### Feature 5: Insolvency Tracker
**What:** Companies currently in Liquidation, Strike Off Listed, or Examinership.

**Local API:**
```
GET /insolvency?county=Cork&limit=50
```

**Response:**
```json
{
  "total": 12086,
  "breakdown": {
    "Liquidation": 9215,
    "Strike Off Listed": 2867,
    "Examinership": 4
  },
  "records": [...]
}
```

---

### Feature 6: Geocoding (On-Demand)
**What:** For any company with an address, attempt geocoding via Nominatim. Cache in DB.

**Nominatim endpoint:**
```
GET https://nominatim.openstreetmap.org/search
  ?q=<address_string>
  &format=json
  &limit=1
  &countrycodes=ie
Headers: User-Agent: IrishBizIntel/1.0
```

**Logic:**
1. If `lat`/`lng` already populated → skip (cached)
2. If Eircode present → use Eircode as query string (most accurate)
3. Else → concatenate address_1 + county + "Ireland" as query
4. Rate limit: 1 req/sec (sleep 1100ms between requests)
5. If Nominatim returns no results → set `lat=NULL`, `lng=NULL`, log failure
6. **Never fail a company insert because geocoding failed** — geocoding is best-effort

---

## 6. NACE Code Mapping Strategy

### Problem
Many companies have `nace_v2_code` set but no human-readable label. NACE v2 has ~1000 codes. We need a lookup table.

### Solution
Build `data/nace-codes.json` — a static map of `{ "7022": "Business and other management consultancy activities", ... }`.

**Sources:**
- Eurostat NACE Rev. 2 classification: https://ec.europa.eu/eurostat/web/nace-rev2
- We include the ~150 most common codes seen in CRO data, plus all 4-digit NACE codes from the research data

### Key codes seen in CRO data (from research):
| Code | Description |
|------|-------------|
| 7022 | Business and other management consultancy activities |
| 7490 | Other professional, scientific and technical activities n.e.c. |
| 6201 | Computer programming activities |
| 6202 | Computer consultancy activities |
| 6209 | Other information technology and computer service activities |
| 5630 | Beverage serving activities |
| 5610 | Restaurants and mobile food service activities |
| 4719 | Other retail sale in non-specialised stores |
| 1061 | Grain milling |
| 6419 | Other monetary intermediation |
| 6820 | Rental and operating of own or leased real estate |
| 4110 | Development of building projects |

### At Ingest
```typescript
const naceMap = loadNaceCodes(); // from data/nace-codes.json
const description = naceMap[String(record.nace_v2_code)] ?? null;
```

---

## 7. County Extraction Logic

The CRO `company_address_4` field is inconsistent:
- `"DUBLIN, Ireland"` → Dublin
- `"DUBLIN 2, Ireland"` → Dublin
- `"Cork, Cork, Ireland"` → Cork
- `"Tralee, KERRY, Ireland"` → Kerry
- `"LAOIS, Ireland"` → Laois
- `null` → null

**Algorithm (normalise):**
1. Split on `,`
2. Take last non-"Ireland" token
3. Strip postal district numbers (e.g. "DUBLIN 2" → "Dublin", "DUBLIN 4" → "Dublin")
4. Title case
5. Map known variants: `"CO. DUBLIN"` → `"Dublin"`, `"CO KERRY"` → `"Kerry"` etc.
6. Fallback: null

---

## 8. Tech Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Database | SQLite (better-sqlite3) | Zero setup for POC. Handles 812k records easily. FTS5 built-in. |
| Server | Hono | Lightweight, TypeScript-first, excellent performance |
| CSV parsing | csv-parse | Battle-tested, streaming support |
| Geocoding | Nominatim (free) | Zero cost, good for Irish addresses, no key required |
| Geocoding rate | On-demand, 1/sec | Nominatim policy. Cache in DB after first hit. |
| NACE lookup | Static JSON | Eurostat codes are stable. No API needed. |
| Change detection | CSV diff | CRO has no webhooks. Compare today's CSV to yesterday's. |
| UI | Vanilla HTML/CSS/JS | No framework dependencies. Dark theme. Single file. |
| Runtime | Node.js (tsx) | Fast startup for POC |

---

## 9. Out of Scope (MVP)

| Feature | Why Excluded |
|---------|-------------|
| Directors / officers | Requires paid CRO Open Services API key |
| Beneficial ownership (RBO) | rbo.gov.ie is Cloudflare-blocked, no API |
| Actual financial figures | PDFs only — requires OCR extraction |
| Company filing history | Requires CRO Open Services API |
| Business names (sole traders) | Not in open data portal |
| Deployment / hosting | Local POC only |
| User accounts / auth | No auth required for local tool |
| Email / Telegram alerts | Nice-to-have post-MVP |
| eTenders procurement cross-ref | CSV-only, no live API — post-MVP add-on |

---

## 10. Data Volume Estimates

| Entity | Count |
|--------|-------|
| Total companies in DB | 812,124 |
| Active (Normal) companies | 325,674 |
| Dissolved | 449,480 |
| Liquidation | 9,215 |
| Strike Off Listed | 2,867 |
| New companies per day (approx) | ~20-50 |
| CSV download size (compressed) | ~339KB |
| CSV uncompressed (estimated) | ~8-12MB |
| SQLite DB size (estimated) | ~150-200MB with FTS index |

---

## 11. File Structure

```
irish-biz-intel/
├── PLAN.md
├── BEADS.md
├── AGENTS.md
├── README.md
├── package.json
├── tsconfig.json
├── data/
│   ├── nace-codes.json          # NACE v2 code → description lookup
│   └── counties.json            # Irish county list + normalisation map
├── fixtures/
│   ├── cro-sample.json          # 10 real CRO records (mix of statuses)
│   ├── cro-new-today.json       # 5 companies incorporated 2026-04-14
│   └── nace-codes.json          # NACE subset fixture for tests
├── src/
│   ├── types.ts                 # All TypeScript interfaces
│   ├── db.ts                    # SQLite connection + migrations
│   ├── ingest.ts                # CSV download, parse, upsert
│   ├── diff.ts                  # Change detection between snapshots
│   ├── geocode.ts               # Nominatim geocoding
│   ├── nace.ts                  # NACE code lookup
│   ├── county.ts                # County extraction / normalisation
│   └── server.ts                # Hono server + all routes
├── public/
│   └── index.html               # Dark-theme SPA
├── scripts/
│   └── daily-ingest.sh          # Cron-friendly ingest runner
├── tests/
│   ├── ingest.test.ts
│   ├── diff.test.ts
│   ├── county.test.ts
│   ├── geocode.test.ts
│   └── api.test.ts
└── data/
    ├── companies.db             # SQLite database (gitignored)
    └── snapshots/               # Daily CSV snapshots (gitignored)
        └── companies-YYYY-MM-DD.csv
```
