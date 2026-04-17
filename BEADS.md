# IrishBizIntel — Build Beads
*Version: 1.0 | Date: 2026-04-15*

Each bead is a self-contained build phase. Codex reads one bead at a time. Every bead is complete — objective, files, acceptance criteria, test requirements, validation commands, and full implementation notes with real API data.

---

## b1: Foundation
**Objective:** Set up the project skeleton — package.json, TypeScript config, type definitions, SQLite schema, NACE lookup table, county normalisation map, and fixture files. No runtime logic yet — just the structural foundation everything else builds on.

**Dependencies:** None

**Files to Create:**
- `package.json`
- `tsconfig.json`
- `src/types.ts` — all TypeScript interfaces
- `src/db.ts` — SQLite connection + schema migrations
- `src/nace.ts` — NACE lookup function
- `src/county.ts` — county extraction + normalisation
- `data/nace-codes.json` — NACE v2 code → description lookup (100+ entries)
- `data/counties.json` — Irish county list + normalisation aliases
- `fixtures/cro-sample.json` — 10 real CRO records
- `fixtures/cro-new-today.json` — 5 companies incorporated 2026-04-14
- `fixtures/nace-codes.json` — NACE subset for tests

---

### Types (src/types.ts)

Every field from the CRO API must be present. This is the canonical definition — no field omissions allowed.

```typescript
// Raw record from CRO CSV/API (before enrichment)
export interface CRORecord {
  _id?: number;
  company_num: number;
  company_name: string;
  company_status_code: number;
  company_status: string;
  company_type_code: number;
  company_type: string;
  company_reg_date: string | null;      // ISO timestamp from API e.g. "2026-04-14T00:00:00"
  last_ar_date: string | null;
  company_address_1: string | null;
  company_address_2: string | null;
  company_address_3: string | null;
  company_address_4: string | null;     // County/country line
  comp_dissolved_date: string | null;
  nard: string | null;                  // Next Annual Return Date
  last_accounts_date: string | null;
  company_status_date: string | null;
  nace_v2_code: number | null;
  eircode: string | null;
  company_name_eff_date: string | null;
  company_type_eff_date: string | null;
  princ_object_code: string | null;
}

// Enriched record stored in SQLite
export interface Company extends CRORecord {
  nace_description: string | null;    // From nace-codes.json lookup
  county: string | null;              // Normalised county name
  lat: number | null;
  lng: number | null;
  geocoded_at: string | null;
  first_seen_date: string;            // "YYYY-MM-DD"
  last_updated_date: string;          // "YYYY-MM-DD"
}

// A detected change between two daily snapshots
export interface DailyChange {
  id?: number;
  change_date: string;                // "YYYY-MM-DD"
  company_num: number;
  change_type: ChangeType;
  old_value: string | null;
  new_value: string | null;
  company_name: string;
  company_status: string;
  county: string | null;
  nace_v2_code: number | null;
  nace_description: string | null;
  company_reg_date: string | null;  // ISO date "YYYY-MM-DD", carried from companies record
}

export type ChangeType = 'new_company' | 'status_changed' | 'dissolved' | 'name_changed';

// Search query parameters
export interface SearchQuery {
  q?: string;
  status?: string;
  county?: string;
  nace?: number;
  from_date?: string;   // "YYYY-MM-DD"
  to_date?: string;     // "YYYY-MM-DD"
  limit: number;        // default 20, max 100
  offset: number;       // default 0
}

// Search result (subset of Company fields)
export interface SearchResult {
  company_num: number;
  company_name: string;
  company_status: string;
  company_type: string;
  company_reg_date: string | null;
  county: string | null;
  nace_v2_code: number | null;
  nace_description: string | null;
  company_address_1: string | null;
  company_address_4: string | null;
}

// Geocoding result
export interface GeocodeResult {
  lat: number;
  lng: number;
  display_name: string;
}

// NACE lookup map
export type NACEMap = Record<string, string>;

// Analytics response
export interface IndustryCount {
  nace_v2_code: number;
  nace_description: string | null;
  count: number;
}

export interface IngestResult {
  total_records: number;
  upserted: number;
  new_companies: number;
  status_changes: number;
  errors: number;
  date: string;
}
```

---

### SQLite Schema (src/db.ts)

The schema matches PLAN.md exactly. Migrations are idempotent (CREATE TABLE IF NOT EXISTS).

```typescript
// db.ts exports:
// - getDb(): Database — returns singleton better-sqlite3 instance
// - migrate(): void — runs all CREATE TABLE IF NOT EXISTS statements
// - DB_PATH: string — path to companies.db
```

**Schema (see PLAN.md §4 for full DDL):**
- `companies` — primary table, PKd on `company_num`
- `daily_changes` — change log, indexed on `change_date` and `county`
- `companies_fts` — FTS5 virtual table, content=companies

---

### County Normalisation (src/county.ts)

**Input format examples (all real from CRO data):**
```
"DUBLIN, Ireland"            → "Dublin"
"DUBLIN 2, Ireland"          → "Dublin"
"DUBLIN 4, Ireland"          → "Dublin"
"Cork, Cork, Ireland"        → "Cork"
"Tralee, KERRY, Ireland"     → "Kerry"
"LAOIS, Ireland"             → "Laois"
"CO. DUBLIN, Ireland"        → "Dublin"
"CO KERRY, Ireland"          → "Kerry"
null                         → null
```

**Function signature:**
```typescript
export function extractCounty(address4: string | null): string | null
```

**Algorithm:**
1. If null/empty → return null
2. Remove ", Ireland" suffix
3. Split by ","
4. Take last token, trim
5. Remove "CO." / "CO " prefix
6. Remove trailing postal district numbers (regex: `/\s+\d+$/`)
7. Title case (lowercase then capitalise first letter of each word)
8. Check against county aliases map → return canonical name

**data/counties.json format:**
```json
{
  "canonical": ["Carlow", "Cavan", "Clare", "Cork", "Donegal", "Dublin", "Galway",
    "Kerry", "Kildare", "Kilkenny", "Laois", "Leitrim", "Limerick", "Longford",
    "Louth", "Mayo", "Meath", "Monaghan", "Offaly", "Roscommon", "Sligo",
    "Tipperary", "Waterford", "Westmeath", "Wexford", "Wicklow"],
  "aliases": {
    "co. dublin": "Dublin",
    "co dublin": "Dublin",
    "co. cork": "Cork",
    "co cork": "Cork",
    "co. kerry": "Kerry",
    "co kerry": "Kerry",
    "co. galway": "Galway",
    "co. tipperary": "Tipperary",
    "co. wicklow": "Wicklow",
    "co. wexford": "Wexford",
    "co. waterford": "Waterford",
    "laois": "Laois",
    "laoighis": "Laois"
  }
}
```

---

### Acceptance Criteria (b1)

**AC-1.1: County extraction**
```typescript
// All must pass:
extractCounty("DUBLIN, Ireland")       === "Dublin"
extractCounty("DUBLIN 2, Ireland")     === "Dublin"
extractCounty("Cork, Cork, Ireland")   === "Cork"
extractCounty("Tralee, KERRY, Ireland") === "Kerry"
extractCounty("LAOIS, Ireland")        === "Laois"
extractCounty(null)                    === null
extractCounty("")                      === null
```

**AC-1.2: NACE lookup**
```typescript
const nace = loadNACECodes(); // from data/nace-codes.json
nace["7022"] === "Business and other management consultancy activities"
nace["6201"] === "Computer programming activities"
nace["5630"] === "Beverage serving activities"
nace["9999"] === undefined  // unknown code returns undefined
```

**AC-1.3: Type completeness**
- `CRORecord` must include ALL 21 fields from the real CRO API response (see api-deep-dive.md §1a)
- `Company` must extend `CRORecord` with 7 enriched fields

**AC-1.4: Schema migrations**
```bash
# Running migrate() twice must not error:
node -e "const {migrate} = require('./dist/db'); migrate(); migrate(); console.log('OK')"
# Expected: prints "OK" once without error
```

**AC-1.5: Fixtures valid**
- `fixtures/cro-sample.json` must contain exactly 10 records
- At least 1 record with `company_status: "Normal"`, 1 with `"Dissolved"`, 1 with `"Liquidation"`
- `fixtures/cro-new-today.json` must contain exactly 5 records, all with `company_reg_date` containing `"2026-04-14"`
  - Note: record 1 (company_num 679214, LINALA MANAGEMENT LIMITED) is the canonical test company — incorporated 2026-04-14, Portlaoise, NACE 7022 Management consulting
- `fixtures/nace-codes.json` must have `"7022"` → `"Business and other management consultancy activities"`

**AC-1.5b: Fixture shape enforcement**
Test (in `tests/ingest.test.ts` or a dedicated `tests/fixtures.test.ts`):
```typescript
import croSample from '../fixtures/cro-sample.json';
import croNewToday from '../fixtures/cro-new-today.json';
const REQUIRED_FIELDS: (keyof CRORecord)[] = [
  'company_num', 'company_name', 'company_status_code', 'company_status',
  'company_type_code', 'company_type',
  'company_reg_date', 'last_ar_date', 'company_address_1', 'company_address_2',
  'company_address_3', 'company_address_4', 'comp_dissolved_date', 'nard',
  'last_accounts_date', 'company_status_date', 'nace_v2_code', 'eircode',
  'company_name_eff_date', 'company_type_eff_date', 'princ_object_code'
];
for (const record of [...croSample, ...croNewToday]) {
  for (const field of REQUIRED_FIELDS) {
    expect(Object.prototype.hasOwnProperty.call(record, field)).toBe(true);
  }
}
```

---

### Test Requirements (b1)

File: `tests/county.test.ts`
- Test all 7 county extraction examples from AC-1.1
- Test at least 3 additional edge cases: empty string, all-uppercase county, county with trailing whitespace

File: `tests/nace.test.ts`
- Test known NACE code lookup returns expected string
- Test unknown NACE code returns undefined/null
- Test that `loadNACECodes()` returns an object with >50 keys

---

### Implementation Notes (b1)

**package.json dependencies:**
```json
{
  "dependencies": {
    "hono": "^4.0.0",
    "better-sqlite3": "^9.0.0",
    "@hono/node-server": "^1.0.0",
    "csv-parse": "^5.0.0",
    "unzipper": "^0.12.0"
  },
  "devDependencies": {
    "typescript": "^5.0.0",
    "tsx": "^4.0.0",
    "@types/node": "^20.0.0",
    "@types/better-sqlite3": "^7.6.0",
    "vitest": "^1.0.0"
  }
}
```

**NACE codes JSON must include (at minimum) all codes seen in CRO research data:**
7022, 7490, 6201, 6202, 6209, 5630, 5610, 4719, 1061, 6419, 6820, 4110, and the full NACE Rev 2 set for Section K (Financial), Section J (IT), Section C (Manufacturing), Section I (Hospitality), Section M (Professional).

---

## b2: Data Ingest Pipeline
**Objective:** Download the CRO CSV snapshot, parse it, upsert all records into SQLite, and produce a diff summary.

**Dependencies:** b1 complete (DB schema, types, nace.ts, county.ts exist)

**Files to Create:**
- `src/ingest.ts` — download, parse, upsert
- `src/diff.ts` — detect changes between snapshots
- `scripts/daily-ingest.sh` — wrapper script

---

### CRO Data Source

**Bulk CSV download URL:**
```
https://opendata.cro.ie/dataset/bf6f837d-0946-4c14-9a99-82cd6980c121/resource/3fef41bc-b8f4-4b10-8434-ce51c29b1bba/download/companies.csv.zip
```

**CSV column order (verified from real download):**
The CSV header matches the API field names. First row is header:
```
company_num,company_name,company_status_code,company_status,company_type_code,company_type,company_reg_date,last_ar_date,company_address_1,company_address_2,company_address_3,company_address_4,comp_dissolved_date,nard,last_accounts_date,company_status_date,nace_v2_code,eircode,company_name_eff_date,company_type_eff_date,princ_object_code
```

**Real sample rows:**
```csv
279457,COLBERT SERVICES LIMITED,1158,Dissolved,1119,Private limited by shares,1998-01-29T00:00:00,,30 HERBERT STREET,DUBLIN 2,,"DUBLIN, Ireland",2000-06-30T00:00:00,2002-07-29T00:00:00,,2000-06-30T00:00:00,,,1998-01-29T00:00:00,1998-01-29T00:00:00,74.84
```

> **Note:** CRO CSV uses quoted fields for addresses containing commas (e.g. `"DUBLIN, Ireland"`).

**Date parsing:**
- CRO dates are in format `"1998-01-29T00:00:00"`
- Store as ISO date strings: `"1998-01-29"` (strip time component)
- Empty string in CSV = null

---

### Ingest Pipeline (src/ingest.ts)

**Exported function:**
```typescript
export async function runIngest(date?: string): Promise<IngestResult>
// date defaults to today's date "YYYY-MM-DD"
// downloads CSV, parses, upserts, returns summary
```

**Steps:**
1. Download `companies.csv.zip` using `fetch()` with User-Agent header
2. Unzip to `data/snapshots/companies-{date}.csv` (use `unzipper` package (listed in package.json dependencies))
3. Parse CSV using `csv-parse` (streaming, not load-all-at-once)
4. For each row: parse fields, normalise dates, derive `county` and `nace_description`
5. UPSERT into `companies` table using `INSERT ... ON CONFLICT(company_num) DO UPDATE SET ...`
6. Track counts: total, upserted, new (not previously in DB)
7. Return `IngestResult`

**UPSERT SQL:**
```sql
INSERT INTO companies (
  company_num, company_name, company_status_code, company_status,
  company_type_code, company_type,
  company_reg_date, last_ar_date, company_address_1, company_address_2,
  company_address_3, company_address_4, comp_dissolved_date, nard,
  last_accounts_date, company_status_date, nace_v2_code, eircode,
  company_name_eff_date, company_type_eff_date, princ_object_code,
  nace_description, county, first_seen_date, last_updated_date
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 
  COALESCE((SELECT first_seen_date FROM companies WHERE company_num = ?), ?),
  ?
)
ON CONFLICT(company_num) DO UPDATE SET
  company_name = excluded.company_name,
  company_status = excluded.company_status,
  -- ... all fields except first_seen_date
  last_updated_date = excluded.last_updated_date
```

---

### Diff Detection (src/diff.ts)

**Purpose:** After an ingest, compare today's data against the previous snapshot to identify changes.

**Exported function:**
```typescript
export function detectChanges(
  previousSnapshot: Map<number, Company>,
  currentSnapshot: Map<number, Company>,
  date: string
): DailyChange[]
```

**Change types:**
| Type | Detection Logic |
|------|----------------|
| `new_company` | company_num exists in current but not previous |
| `status_changed` | company_num in both, `company_status` differs |
| `dissolved` | company_num in both, status changed TO "Dissolved" |
| `name_changed` | company_num in both, `company_name` differs |

**Note:** A dissolution is both a `status_changed` AND a `dissolved` event. Emit only `dissolved` when status changes to "Dissolved" (more specific). Emit `status_changed` for all other status changes.

**After diff:** Insert all `DailyChange` records into `daily_changes` table.

---

### scripts/daily-ingest.sh

```bash
#!/bin/bash
# Run daily via cron: 0 8 * * * /path/to/scripts/daily-ingest.sh
set -e
cd "$(dirname "$0")/.."
npx tsx src/ingest.ts
echo "Ingest complete: $(date)"
```

---

### Acceptance Criteria (b2)

**AC-2.1: Download and parse**
```bash
npx tsx src/ingest.ts
# Expected: exits 0, prints IngestResult JSON
# Expected: data/snapshots/companies-{today}.csv exists
# Expected: total_records = 812124 (± 1000 — daily variation)
```

**AC-2.2: Canonical test company present after ingest**
After ingest, the following SQL must return exactly 1 row:
```sql
SELECT * FROM companies WHERE company_name = 'LINALA MANAGEMENT LIMITED';
-- Expected: company_num present, county = 'Laois', nace_v2_code = 7022,
--           nace_description = 'Business and other management consultancy activities',
--           company_reg_date = '2026-04-14'
```

**AC-2.3: Status breakdown matches known live data (within 5%)**
```sql
SELECT company_status, COUNT(*) as cnt FROM companies GROUP BY company_status;
-- Expected values (from live API, April 2026):
-- Dissolved:           ~449,480
-- Normal:              ~325,674 (note: CRO API shows "Normal " with trailing space — strip it)
-- Dissolved-20 years:  ~17,652
-- Liquidation:         ~9,215
-- Strike Off Listed:   ~2,867
```

**AC-2.4: County extraction applied**
```sql
SELECT county, COUNT(*) FROM companies WHERE county = 'Dublin' AND company_status = 'Normal';
-- Expected: > 100,000 (Dublin is by far the largest county for active companies)
```

**AC-2.5: Diff detection**
Given two Maps where the second adds 5 new records and changes 2 statuses:
```typescript
const changes = detectChanges(prev, curr, "2026-04-15");
changes.filter(c => c.change_type === 'new_company').length === 5  // ✅
changes.filter(c => c.change_type === 'status_changed').length === 2  // ✅
```

**AC-2.6: Idempotent ingest**
Running ingest twice with the same source file must:
- Not double-count records
- Not create duplicate `daily_changes` entries — enforced by `UNIQUE(change_date, company_num, change_type)` constraint; all inserts into `daily_changes` must use `INSERT OR IGNORE` so re-runs skip duplicates silently
- Return same `total_records` count

---

### Test Requirements (b2)

File: `tests/ingest.test.ts`
- Test CSV parsing with 3 rows from `fixtures/cro-sample.json` (convert to CSV format for test)
- Test date normalisation: `"1998-01-29T00:00:00"` → `"1998-01-29"`, `""` → `null`
- Test that `company_status` trailing space is stripped: `"Normal "` → `"Normal"`

File: `tests/diff.test.ts`
- Test `detectChanges()` with fixtures: new companies correctly identified
- Test status change detection: old status "Normal", new status "Liquidation" → `status_changed`
- Test dissolution detection: old status "Normal", new status "Dissolved" → `dissolved` (not `status_changed`)
- Test no false positives: same data in prev and curr → 0 changes

---

### Implementation Notes (b2)

**Trailing space in company_status:** The CRO API returns `"Normal "` (with trailing space). The CSV export may also have this. ALWAYS `.trim()` the `company_status` field at parse time.

**Memory:** The full CSV is ~8-12MB uncompressed. Streaming parse is required — do NOT load the full file into memory before parsing.

**User-Agent for download:**
```
User-Agent: IrishBizIntel/1.0
```

**Date format:** CRO API dates are ISO timestamps with time: `"2026-04-14T00:00:00"`. Strip the time component to get `"2026-04-14"`. Empty strings in CSV should become `null` in DB.

---

## b3: Search & Query Layer
**Objective:** Implement full-text search, filtered queries, and single-company profile lookup via SQLite. No HTTP server yet — pure DB query functions.

**Dependencies:** b2 complete (DB populated with real data)

**Files to Create:**
- `src/search.ts` — search and profile query functions

---

### Search Functions (src/search.ts)

```typescript
export function searchCompanies(db: Database, query: SearchQuery): {
  total: number;
  results: SearchResult[];
}

export function getCompanyByNum(db: Database, companyNum: number): Company | null

export function getInsolvencyList(db: Database, opts: {
  county?: string;
  limit?: number;
  offset?: number;
}): { total: number; breakdown: Record<string, number>; records: SearchResult[] }
```

**FTS5 query construction:**
```sql
-- Full-text search (q parameter present):
SELECT c.*, rank
FROM companies_fts
JOIN companies c ON companies_fts.rowid = c.company_num
WHERE companies_fts MATCH ?
  AND (? IS NULL OR c.company_status = ?)
  AND (? IS NULL OR c.county = ?)
  AND (? IS NULL OR c.nace_v2_code = ?)
  AND (? IS NULL OR c.company_reg_date >= ?)
  AND (? IS NULL OR c.company_reg_date <= ?)
ORDER BY rank
LIMIT ? OFFSET ?
```

**Filter-only query (no FTS when q is absent):**
```sql
SELECT * FROM companies
WHERE (? IS NULL OR company_status = ?)
  AND (? IS NULL OR county = ?)
  AND (? IS NULL OR nace_v2_code = ?)
  AND (? IS NULL OR company_reg_date >= ?)
  AND (? IS NULL OR company_reg_date <= ?)
ORDER BY company_reg_date DESC
LIMIT ? OFFSET ?
```

**Insolvency statuses:**
```typescript
const INSOLVENCY_STATUSES = ['Liquidation', 'Strike Off Listed', 'Examinership', 'Ceased IRL', 'Ceased'];
```

---

### Acceptance Criteria (b3)

**AC-3.1: Search by name**
```typescript
const result = searchCompanies(db, { q: "LINALA", limit: 10, offset: 0 });
result.results[0].company_name === "LINALA MANAGEMENT LIMITED"  // ✅
result.results[0].county === "Laois"                            // ✅
result.results[0].nace_v2_code === 7022                         // ✅
```

**AC-3.2: Filter by county**
```typescript
const result = searchCompanies(db, { county: "Kerry", status: "Normal", limit: 20, offset: 0 });
result.total > 5000   // Kerry has thousands of active companies
result.results.every(r => r.county === "Kerry")  // ✅ no cross-county leakage
```

**AC-3.3: Company profile lookup**
```typescript
// company_num for LINALA MANAGEMENT LIMITED — from fixture cro-new-today.json
const company = getCompanyByNum(db, 679214);
company !== null                                   // ✅ company found
company.company_name === "LINALA MANAGEMENT LIMITED"  // ✅
company.county === "Laois"                         // ✅
company.nace_description === "Business and other management consultancy activities"  // ✅
```

**AC-3.4: Unknown company returns null**
```typescript
getCompanyByNum(db, 9999999) === null  // ✅
```

**AC-3.5: Insolvency list**
```typescript
const result = getInsolvencyList(db, { limit: 50 });
result.breakdown["Liquidation"] > 9000           // ✅ (9,215 in live data)
result.breakdown["Strike Off Listed"] > 2800     // ✅ (2,867 in live data)
```

**AC-3.6: Pagination**
```typescript
const page1 = searchCompanies(db, { status: "Normal", limit: 20, offset: 0 });
const page2 = searchCompanies(db, { status: "Normal", limit: 20, offset: 20 });
// No overlap between page1 and page2:
const nums1 = new Set(page1.results.map(r => r.company_num));
page2.results.every(r => !nums1.has(r.company_num))  // ✅
```

---

### Test Requirements (b3)

File: `tests/search.test.ts`
- All 6 acceptance criteria above as tests
- Test FTS special character handling: query with apostrophe (O'Brien) doesn't crash
- Test limit/offset boundary: `limit: 0` returns empty array, `offset: 999999` returns empty array
- Test NACE filter: only returns companies with matching `nace_v2_code`

---

## b4: Change Detection & Alerts
**Objective:** Implement the daily change detection pipeline — compare today's snapshot to yesterday's, store changes, and produce structured output (JSON digest). This is the foundation for alert notifications.

**Dependencies:** b2 complete, diff.ts implemented

**Files to Create:**
- `src/alerts.ts` — query daily_changes table, format digest
- `data/latest-diff.json` — written after each ingest (auto-generated, gitignored)

---

### Alerts Module (src/alerts.ts)

```typescript
export function getChangesByDate(db: Database, date: string): {
  date: string;
  summary: { new_companies: number; status_changed: number; dissolved: number };
  changes: DailyChange[];
}

export function getChangesByDateFiltered(db: Database, opts: {
  date: string;
  type?: ChangeType;
  county?: string;
  nace?: number;
  limit?: number;
}): DailyChange[]

export function formatDigest(changes: DailyChange[], date: string): string
// Returns a human-readable text summary for the day
```

**Digest format (formatDigest output):**
```
📊 IrishBizIntel Daily Digest — 2026-04-15

New Companies: 23
• LINALA MANAGEMENT LIMITED (Laois) — Management consulting
• ORBITUS HR LIMITED (Kerry) — Other professional activities
• BREAD NATION THE MILL LIMITED (Dublin) — Grain milling
[... 20 more]

Status Changes: 4
• EXAMPLE CORP → Liquidation

Dissolutions: 12
```

---

### Acceptance Criteria (b4)

**AC-4.1: Today's changes endpoint**
After ingest + diff on real data:
```typescript
const changes = getChangesByDate(db, "2026-04-15");
changes.summary.new_companies >= 1     // ✅ at least 1 new company
typeof changes.summary.new_companies === "number"  // ✅
changes.changes.every(c => c.change_date === "2026-04-15")  // ✅
```

**AC-4.2: Filter by county**
```typescript
const dublinNew = getChangesByDateFiltered(db, {
  date: "2026-04-15",
  type: "new_company",
  county: "Dublin"
});
dublinNew.every(c => c.county === "Dublin")  // ✅ no cross-county leakage
```

**AC-4.3: Filter by NACE**
```typescript
const consultingNew = getChangesByDateFiltered(db, {
  date: "2026-04-15",
  type: "new_company",
  nace: 7022
});
// If LINALA MANAGEMENT LIMITED was incorporated on 2026-04-14 (the fixture date) and ingest ran:
consultingNew.some(c => c.company_name === "LINALA MANAGEMENT LIMITED")  // ✅
```

**AC-4.4: Digest format**
```typescript
const changes = getChangesByDate(db, "2026-04-15");
const digest = formatDigest(changes.changes, "2026-04-15");
digest.includes("New Companies:")  // ✅
digest.includes("2026-04-15")     // ✅
```

**AC-4.5: Empty digest for date with no changes**
```typescript
const changes = getChangesByDate(db, "1900-01-01");  // date before any CRO data
changes.summary.new_companies === 0  // ✅
changes.changes.length === 0         // ✅
```

---

### Test Requirements (b4)

File: `tests/diff.test.ts` (extend from b2)
- Test `getChangesByDate()` returns correct structure
- Test `formatDigest()` includes all required sections
- Test filter by county returns only matching records
- Test filter by change_type works correctly

---

## b5: Server + UI
**Objective:** Hono HTTP server with all API endpoints, and a dark-theme single-page app for search and browse.

**Dependencies:** b3 and b4 complete

**Files to Create:**
- `src/server.ts` — Hono server + all routes
- `public/index.html` — dark-theme SPA

---

### API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check — returns `{ status: "ok", db_size: N }` |
| GET | `/search` | Company search |
| GET | `/company/:num` | Company profile |
| GET | `/changes/today` | Today's changes |
| GET | `/changes` | Changes by date (`?date=YYYY-MM-DD`) |
| GET | `/insolvency` | Insolvency list |
| POST | `/ingest` | Manual ingest trigger (local only) |

**Query parameters:**

`GET /search`
- `q` — search term (optional)
- `status` — "Normal", "Dissolved", etc. (optional)
- `county` — county name (optional)
- `nace` — NACE code integer (optional)
- `from_date` — ISO date (optional)
- `to_date` — ISO date (optional)
- `limit` — default 20, max 100
- `offset` — default 0

`GET /changes`
- `date` — ISO date, defaults to today
- `type` — change type filter (optional)
- `county` — county filter (optional)
- `nace` — NACE filter (optional)

> Analytics query parameters (`/analytics/industries`, `/analytics/counties`, `/analytics/trend`, `/geocode/:num`) are defined in b6.

---

### Server (src/server.ts)

```typescript
import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import { getDb } from './db.js'
import { searchCompanies, getCompanyByNum, getInsolvencyList } from './search.js'
import { getChangesByDate, getChangesByDateFiltered } from './alerts.js'

const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3003
const app = new Hono()

// CORS for local dev
app.use('*', async (c, next) => {
  await next()
  c.header('Access-Control-Allow-Origin', '*')
})

// ... routes
```

---

### UI (public/index.html)

**Design requirements:**
- Dark theme: `#0f1117` background, `#1a1d27` card background, `#e2e8f0` text
- Accent: `#3b82f6` (blue)
- Single file — no build step, no external JS frameworks
- Components:
  1. **Header** — logo + "IrishBizIntel" title + company count
  2. **Search bar** — text input + filters (status dropdown, county dropdown, NACE input)
  3. **Results panel** — company cards in a grid
  4. **Company card** — name, status badge, county, NACE description, incorporation date
  5. **Today's Changes sidebar** — count badges for new/dissolved/changed
  6. **Company modal** — full detail on click

**Status badge colours:**
- Normal → green `#22c55e`
- Dissolved → gray `#6b7280`
- Liquidation → red `#ef4444`
- Strike Off Listed → orange `#f97316`
- Examinership → yellow `#eab308`

---

### Acceptance Criteria (b5)

**AC-5.1: Health check**
```bash
curl http://localhost:3003/health
# Expected: {"status":"ok","db_size":812124}
```

**AC-5.2: Search API**
```bash
curl "http://localhost:3003/search?q=LINALA&limit=5"
# Expected: {"total":1,"results":[{"company_name":"LINALA MANAGEMENT LIMITED","county":"Laois",...}]}
```

**AC-5.3: Company profile**
```bash
curl "http://localhost:3003/company/679214"
# Expected: full Company object for LINALA MANAGEMENT LIMITED
# company_name === "LINALA MANAGEMENT LIMITED"
# county === "Laois"
# nace_v2_code === 7022
```

**AC-5.4: Today's changes**
```bash
curl "http://localhost:3003/changes/today"
# Expected: {"date":"<today>","summary":{"new_companies":N,...},"changes":[...]}
```

**AC-5.5: 404 for unknown company**
```bash
curl -w "%{http_code}" "http://localhost:3003/company/9999999"
# Expected: HTTP 404, body: {"error":"Company not found"}
```

**AC-5.6: UI loads in browser**
- Open `http://localhost:3003` — page loads with dark theme
- Search bar is visible and functional
- Typing "consulting" in search bar triggers API call and shows results

---

### Test Requirements (b5)

File: `tests/api.test.ts`
- Test `/health` returns 200
- Test `/search?q=LINALA` returns correct company
- Test `/company/679214` returns LINALA MANAGEMENT LIMITED
- Test `/company/9999999` returns 404
- Test `/search?county=Dublin&status=Normal` returns only Dublin Normal companies
- Test `/changes/today` returns correct structure

---

## b6: Analytics & Polish
**Objective:** Industry analytics endpoints, county stats, geocoding integration, and edge case handling throughout.

**Dependencies:** b5 complete

**Files to Create:**
- `src/geocode.ts` — Nominatim geocoding with rate limiting + DB caching
- Updates to `src/server.ts` — add analytics routes:
  - `GET /analytics/industries` — top industries by county
  - `GET /analytics/counties` — company counts by county
  - `GET /analytics/trend` — new companies trend (last 30 days)
  - `GET /geocode/:num` — geocode a single company by number

---

### Geocoding (src/geocode.ts)

```typescript
export async function geocodeCompany(
  db: Database,
  companyNum: number,
  address: { eircode?: string; company_address_1?: string; county?: string }
): Promise<GeocodeResult | null>
// companyNum is required to cache lat/lng/geocoded_at back to the companies row
// Returns null on failure — NEVER throws
// Respects 1 req/sec rate limit
// Caches result in companies table (lat, lng, geocoded_at)
```

**Nominatim request:**
```typescript
// Prefer Eircode (most accurate):
const query = address.eircode
  ? address.eircode
  : [address.company_address_1, address.county, "Ireland"]
      .filter(Boolean)
      .join(", ");

const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1&countrycodes=ie`;

const res = await fetch(url, {
  headers: { "User-Agent": "IrishBizIntel/1.0" }
});
```

**Rate limiting:** Use a module-level queue with 1100ms delay between requests. Never exceed 1 req/sec.

**Failure handling:**
- Empty results array → return null, do NOT retry immediately
- Network error → return null, log warning
- Parse error → return null, log error
- Always update `geocoded_at` even on failure (prevents repeated retries for same address)

**Batch geocoding endpoint (b6 adds):**
```
POST /geocode/batch?limit=100
```
Geocodes up to 100 companies that have `lat IS NULL AND geocoded_at IS NULL`. Rate-limited, runs in background.

---

### Analytics Queries

**Top industries by county:**
```sql
SELECT nace_v2_code, nace_description, COUNT(*) as count
FROM companies
WHERE company_status = COALESCE(?, 'Normal')
  AND (? IS NULL OR county = ?)
  AND nace_v2_code IS NOT NULL
GROUP BY nace_v2_code
ORDER BY count DESC
LIMIT ?
```

**Company counts by county:**
```sql
SELECT county, COUNT(*) as total,
  SUM(CASE WHEN company_status = 'Normal' THEN 1 ELSE 0 END) as active,
  SUM(CASE WHEN company_status = 'Dissolved' THEN 1 ELSE 0 END) as dissolved
FROM companies
WHERE county IS NOT NULL
  AND (? IS NULL OR nace_v2_code = ?)
GROUP BY county
ORDER BY total DESC
```

**New companies trend (last 30 days):**
```sql
SELECT DATE(company_reg_date) as reg_date, COUNT(*) as count
FROM companies
WHERE company_reg_date >= DATE('now', '-30 days')
GROUP BY reg_date
ORDER BY reg_date ASC
```

---

### Acceptance Criteria (b6)

**AC-6.1: Industry analytics**
```bash
curl "http://localhost:3003/analytics/industries?status=Normal&county=Dublin&limit=10"
# Expected: top 10 industries for active Dublin companies
# NACE 7022 (Management consulting) should be in top 10 for Dublin
# Response includes nace_description for each entry
```

**AC-6.2: County analytics**
```bash
curl "http://localhost:3003/analytics/counties"
# Expected: Dublin first (most companies), all 26 counties present
# Dublin active count > 100,000
```

**AC-6.3: Geocoding caches results**
```typescript
// First call — hits Nominatim
const addr = { eircode: undefined, company_address_1: "30 HERBERT STREET", county: "Dublin" };
const r1 = await geocodeCompany(db, 123456, addr);
// Second call — reads from DB (no network request)
const r2 = await geocodeCompany(db, 123456, addr);
r1?.lat === r2?.lat  // ✅ same result
```

**AC-6.4: Geocoding handles failure gracefully**
```typescript
// Address that Nominatim won't find:
const addr = { company_address_1: "REGISTERED AGENT SERVICES", county: undefined, eircode: undefined };
const result = await geocodeCompany(db, 999999, addr);
result === null  // ✅ returns null, does NOT throw
```

**AC-6.5: Known geocoding test**
```typescript
// 30 Herbert Street, Dublin 2 (from research — tested against Nominatim)
// Expected from real Nominatim response:
// lat: 53.3358633, lng: -6.2453129
// Tolerance: ±0.001 degrees
const result = await geocodeCompany(db, 123456, {
  company_address_1: "30 HERBERT STREET",
  county: "Dublin",
  eircode: undefined
});
Math.abs(result.lat - 53.3358633) < 0.001  // ✅
Math.abs(result.lng - -6.2453129) < 0.001  // ✅
```

---

### Test Requirements (b6)

File: `tests/geocode.test.ts`
- Test geocoding with known address (AC-6.5)
- Test geocoding failure returns null (AC-6.4)
- Test that results are cached in DB after first geocode
- Mock Nominatim responses for unit tests (don't hit live API in CI)

File: `tests/api.test.ts` (extend)
- Test `/analytics/industries` structure and types
- Test `/analytics/counties` — Dublin present, count > 100,000 active
- Test `/analytics/industries?county=Kerry` returns Kerry-specific data

---

## Validation Checklist (All Beads)

Before handing to Codex for build:

- [ ] Every acceptance criterion uses real data values from the CRO research
- [ ] All type definitions include every field from the API deep dive
- [ ] `company_status` trailing space trimming documented in b2
- [ ] LINALA MANAGEMENT LIMITED used as canonical test company in b3, b4, b5
- [ ] Geocoding failure-safe in b6 (never throws, always returns null on error)
- [ ] All SQL queries reference the correct table/column names from the schema
- [ ] Rate limit (1 req/sec) documented for Nominatim in b6
- [ ] `first_seen_date` preserved on upsert (never overwritten) in b2
- [ ] County extraction logic handles all 7 CRO address formats documented in PLAN.md

---

## Known Gotchas (From Research)

1. **`"Normal "` has a trailing space** in the CRO API. Strip it on ingest or all status=Normal filters will fail.
2. **NACE codes are often null** — ~40% of older companies have no NACE code. All NACE fields must accept null.
3. **Eircode often null** — geocoding fallback to address string is required.
4. **company_address_4 format varies** — county extraction must handle all variants documented in PLAN.md §7.
5. **Financial dataset has metadata only** — no actual revenue/profit figures, just PDF filenames.
6. **Directors not in open data** — do not reference director data anywhere in MVP.
7. **CSV streaming required** — 8-12MB CSV, do not buffer entire file.
8. **FTS5 content table sync** — after bulk upsert, the FTS5 virtual table may need a manual `INSERT INTO companies_fts(companies_fts) VALUES('rebuild')` trigger.
9. **Nominatim 1 req/sec** — enforce with sleep/queue, never burst.
10. **`company_num` from CSV may be numeric or string** — parse to integer explicitly.

---

## b7: UI Redesign — Make It Stunning

**Objective:** Completely redesign `public/index.html` to create a premium, screenshot-worthy company intelligence interface. The current UI is functional but needs to feel like a real product.

**Dependencies:** b6 complete (all features working)

**Model recommendation:** Use Claude Opus 4.7 or equivalent frontier model — this is a creative design task, not a logic task.

**Files to Modify:**
- `public/index.html` — complete rewrite of the single-page app

**DO NOT modify:** `src/server.ts`, `src/search.ts`, `src/analytics.ts`, or any backend code.

---

### Design Brief

**Vibe:** Crunchbase meets Bloomberg. Professional company intelligence tool. Dark, dense, data-rich.

**Required elements:**
1. **Search bar** — Large, prominent: "Search 812k Irish companies..." with instant results
2. **Company cards** — Each card shows: company name (bold), status badge (green=Normal, red=Dissolved, amber=Liquidation), registration date, county, industry (NACE description), company number
3. **Company detail view** — When clicking a company: full profile with all fields, timeline of key dates (incorporated, last AR, dissolution), address, industry
4. **Today's changes panel** — Sidebar or section showing: new companies today, status changes, dissolutions. With counts and expandable lists.
5. **Filter bar** — Status dropdown, county dropdown, industry dropdown, date range picker
6. **Analytics dashboard** — Top industries chart (horizontal bars), county breakdown, new companies trend (last 30 days sparkline)
7. **Insolvency tracker** — Dedicated view: companies in liquidation, strike-off, examinership with status badges
8. **Stats header** — "812,124 companies · 325,674 active · Last updated: today"

**Design rules:**
- No external CSS frameworks
- No external JS libraries (no Chart.js — use CSS for charts/bars)
- All CSS and JS embedded in the single HTML file
- Mobile-first responsive design
- Color palette: dark background (#0b1120), cards (#151f32), accent blue (#3b82f6), success green (#22c55e), danger red (#ef4444), warning amber (#f59e0b), text (#e2e8f0)

### API Endpoints (DO NOT CHANGE)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/search?q=...&status=...&county=...` | Company search |
| GET | `/company/:num` | Company profile |
| GET | `/changes/today` | Today's changes |
| GET | `/insolvency` | Insolvency list |
| GET | `/analytics/industries?county=Dublin&limit=10` | Top industries |
| GET | `/analytics/counties` | County breakdown |
| GET | `/analytics/trend` | New companies trend (30 days) |
| GET | `/health` | Status + counts |

### Acceptance Criteria

- `GET /` returns the redesigned HTML page
- Search returns results and renders company cards
- Clicking a company shows the detail view
- Today's changes panel shows real data
- Filter dropdowns work (status, county)
- Analytics bars render from real data
- All status badges show correct colors
- Page is responsive (375px mobile to 1440px desktop)
- No console errors
- No external network requests

### Validation Steps

```bash
# Start server (must have data ingested first)
npm start

# Open browser
open http://localhost:3003

# Search: "consulting" → should see company cards
# Click a company → should see detail view
# Check "Today's Changes" → should show real data
# Check analytics → should show industry bars
# Resize to mobile → verify responsive layout
```
