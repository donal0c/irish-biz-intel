# IrishBizIntel — API Deep Dive Research
*Researched: 2026-04-15*

---

## VERDICT UPFRONT

**Build it.** The data is real, live, free, and underutilised. The CRO Open Data Portal is a genuine CKAN API with 812,000+ company records updated daily. SQL queries work. No auth required for the open data portal. The main gap is **directors data** — it's not in the open data yet (it's in the paid Open Services API). Everything else is buildable from free sources today.

---

## 1. CRO Open Data Portal (`opendata.cro.ie`)

### Overview
- **URL:** https://opendata.cro.ie
- **Type:** CKAN (Comprehensive Knowledge Archive Network) — same platform as data.gov.ie
- **Auth:** None required for read/API access
- **License:** CC BY 4.0 — unrestricted commercial reuse with attribution
- **Launched:** May 12, 2025
- **Developer:** Derilinx (Irish open data consultancy) for CRO

### Available Datasets (as of April 2026)

Only **2 datasets** currently exist on the portal:

| Dataset | Resource ID | Records | Updated |
|---------|------------|---------|---------|
| Company Records | `3fef41bc-b8f4-4b10-8434-ce51c29b1bba` | **812,124** | Daily |
| Financial Statements 2022 | `508d4f8a-74a1-40c7-8b86-cdf0d54a4929` | 213,931 | Static |
| Financial Statements 2023 | `dd413039-f628-4931-9788-dfc38eaf6b99` | 121,387 | Static |

**⚠️ Gotcha:** Only 2 datasets. No directors dataset, no business names dataset, no insolvency dataset on the open portal yet. The company search says "including directors" but directors aren't exposed via the open portal — they're only in the paid Open Services API (services.cro.ie).

---

### 1a. Company Records — TESTED ✅

**Endpoint:**
```
GET https://opendata.cro.ie/api/3/action/datastore_search
  ?resource_id=3fef41bc-b8f4-4b10-8434-ce51c29b1bba
  &limit=<n>
  &offset=<n>
  &filters={"company_status":"Normal "}
  &sort=company_reg_date desc
```

**SQL endpoint (more powerful):**
```
GET https://opendata.cro.ie/api/3/action/datastore_search_sql
  ?sql=SELECT ... FROM "3fef41bc-b8f4-4b10-8434-ce51c29b1bba" WHERE ...
```

**Real response (3 records):**
```json
{
  "success": true,
  "result": {
    "total": 812124,
    "records": [
      {
        "_id": 1,
        "company_num": 279457,
        "company_name": "COLBERT SERVICES LIMITED",
        "company_status_code": 1158,
        "company_status": "Dissolved",
        "company_type_code": 1119,
        "company_type": "Private limited by shares",
        "company_reg_date": "1998-01-29T00:00:00",
        "last_ar_date": null,
        "company_address_1": "30 HERBERT STREET",
        "company_address_2": "DUBLIN 2",
        "company_address_3": null,
        "company_address_4": "DUBLIN, Ireland",
        "comp_dissolved_date": "2000-06-30T00:00:00",
        "nard": "2002-07-29T00:00:00",
        "last_accounts_date": null,
        "company_status_date": "2000-06-30T00:00:00",
        "nace_v2_code": null,
        "eircode": null,
        "company_name_eff_date": "1998-01-29T00:00:00",
        "company_type_eff_date": "1998-01-29T00:00:00",
        "princ_object_code": "74.84"
      }
    ]
  }
}
```

**All fields:**
| Field | Type | Description |
|-------|------|-------------|
| company_num | numeric | CRO company number |
| company_name | text | Company name |
| company_status | text | Normal, Dissolved, Liquidation, etc. |
| company_type | text | LTD, DAC, PLC, etc. |
| company_reg_date | timestamp | Incorporation date |
| last_ar_date | timestamp | Last annual return date |
| company_address_1-4 | text | Registered address |
| comp_dissolved_date | timestamp | Dissolution date if applicable |
| nard | timestamp | Next annual return date |
| last_accounts_date | timestamp | Last accounts filed |
| company_status_date | timestamp | When status last changed |
| nace_v2_code | numeric | Industry code (NACE v2) |
| eircode | text | Irish postcode |
| company_name_eff_date | timestamp | When name became effective |
| company_type_eff_date | timestamp | When type became effective |
| princ_object_code | text | Principal object/activity code |

**Company Status Breakdown (live data):**
```
Dissolved:              449,480
Normal (active):        325,674  ← main target
Dissolved-20 years:      17,652
Liquidation:              9,215
Strike Off Listed:        2,867
Ceased IRL:               2,619
Dissolved PostMerger:     1,983
Ceased:                   1,254
Normal (variant):           937
```

**New Companies in 2025+ (active only):** 34,845 — that's ~34k new Irish companies registered since Jan 2025. Today alone: 20+ new companies registered.

**Sample newly incorporated companies (April 14, 2026):**
```
LINALA MANAGEMENT LIMITED | Portlaoise, LAOIS | NACE: 7022 (Management consulting)
ORBITUS HR LIMITED | Tralee, KERRY | NACE: 7490 (Other professional)
BREAD NATION THE MILL LIMITED | Clondalkin, DUBLIN | NACE: 1061 (Grain milling)
GOUGHS COCKTAIL AND SPORTS BAR LIMITED | Dublin 4 | NACE: 5630 (Bars)
M LEEN SALADS LIMITED | Tralee, KERRY | NACE: 4719 (Retail)
```

**Data Quality:**
- Address formatting is inconsistent (uppercase vs mixed case)
- Eircode often null (not always filled)
- NACE codes often null for older companies
- company_address_4 format varies: "Dublin, DUBLIN, Ireland" vs "DUBLIN, Ireland"
- Data is as fresh as yesterday (last_modified: 2026-04-14)

**Rate limits:** Not documented. CKAN standard — likely generous. No auth required.

---

### 1b. Financial Statements — TESTED ✅

**Endpoint:**
```
GET https://opendata.cro.ie/api/3/action/datastore_search
  ?resource_id=508d4f8a-74a1-40c7-8b86-cdf0d54a4929  (2022)
  ?resource_id=dd413039-f628-4931-9788-dfc38eaf6b99  (2023)
```

**SQL endpoint:**
```
GET https://opendata.cro.ie/api/3/action/datastore_search_sql
  ?sql=SELECT ... FROM "dd413039-f628-4931-9788-dfc38eaf6b99" WHERE ...
```

**Real response (2 records, 2023 dataset):**
```json
{
  "total": 121387,
  "records": [
    {
      "_id": 1,
      "file_name": "125210782.pdf",
      "company_num": 247182,
      "company_name": "GUILFOYLE TRUCK SALES LIMITED",
      "submission_num": "SR1746845",
      "submission_rec_date": "2023-05-11T00:00:00",
      "submission_eff_date": "2023-05-09T00:00:00",
      "submission_reg_date": "2023-05-16T00:00:00",
      "submissions_accounts_to_date": "2023-04-30T00:00:00"
    }
  ]
}
```

**Fields:** file_name (PDF), company_num, company_name, submission dates, accounts_to_date

**⚠️ Critical Gotcha:** The financial statements dataset **only gives you metadata** (which company filed, when, the PDF filename). It does NOT give you the actual financial figures (revenue, profit, assets). The actual financial data is in PDF format. Parsing structured data from these PDFs would require OCR/extraction tooling.

**Coverage:** 213k statements for 2022, 121k for 2023 (filing is voluntary/partial). 2024+ not yet available.

---

### 1c. Bulk Download

**CSV download (daily snapshot):**
```
https://opendata.cro.ie/dataset/bf6f837d-0946-4c14-9a99-82cd6980c121/resource/3fef41bc-b8f4-4b10-8434-ce51c29b1bba/download/companies.csv.zip
```
Last modified: 2026-04-14. ~339KB compressed (all 812k records).

**Dissolution pivot (since April 2025):**
```
https://opendata.cro.ie/dataset/bf6f837d-0946-4c14-9a99-82cd6980c121/resource/2a3ea65e-0119-473f-8e8d-3d357931e8ed/download/pivot-table-of-dissolutions-since-april-2025.xlsx
```
3,291 dissolutions since April 2025. 

---

## 2. CRO Open Services API (`services.cro.ie`) — REQUIRES PAID AUTH ⚠️

This is a **separate, older API** distinct from the Open Data Portal. Used by accountants, developers, regulatory bodies.

**Base URL:** `https://services.cro.ie/cws/`
**Auth:** API key required in header. Contact: crosupportservices@cro.ie or support@cro-helpdesk.cloud.gov.ie

**Endpoints (from help page at services.cro.ie/cws/help):**

| Endpoint | Method | Description |
|----------|--------|-------------|
| `companies` | GET | Search companies & business names. Max 250 matches. Params: company_name, company_bus_ind (C/B/E), searchType (1=exact,2=starts,3=contains), address, skip, max |
| `company/{num}/{ind}` | GET | Get single company. ind=C or B |
| `company/{num}/{ind}/submissions` | GET | List documents/filings for a company |
| `companycount` | GET | Count of matches for search |
| `dissolvedCompany/{num}` | GET | Dissolved company details |
| `companiesISI` | GET | Search dissolved companies for ISI (Insolvency) |

**What this has that the Open Portal doesn't:**
- Director names and details
- Secretary names
- Individual submission/filing lookups
- Business names (sole traders)
- Real-time search with name matching

**How to get access:** Email crosupportservices@cro.ie. Likely free for legitimate use, but requires registration and API key management. The CRO says it's available to "developers and data professionals."

---

## 3. data.gov.ie CRO Datasets

The data.gov.ie portal **harvests** from opendata.cro.ie — same datasets, same resource IDs, slightly different metadata packaging.

```
GET https://data.gov.ie/api/3/action/package_search?q=CRO+companies&rows=10
```

Returns 2 results matching the CRO's 2 datasets. No additional data here beyond what's on opendata.cro.ie.

**eTenders procurement data** (bonus source):
- `contract-notices-published-on-etenders` — all government contract awards
- Quarterly CSVs available: `contracts-for-mini-competitions-and-standalone-awards-2024-q4` etc.
- **Use case:** Cross-reference company name with government contract wins → "ACME Ltd won €500k in public contracts in 2024"
- **Limitation:** No CKAN DataStore API for these — CSV download only

---

## 4. Additional Irish Business Data Sources

### CORE Portal (`core.cro.ie`)
- The public company search interface
- Behind Cloudflare — no public API
- Requires registration for document downloads (PDFs cost money per doc)
- Not useful for programmatic access

### IRIS / CRO Insolvency Register
- Referenced in CRO support docs ("National and EU institutions connected to the CRO's systems, such as the BRIS network and the Insolvency Register")
- The `companiesISI` endpoint on services.cro.ie searches dissolved companies for ISI
- No standalone public API found
- The CRO's own insolvency data comes through the main company status field (Liquidation, Strike Off Listed, Examinership)
- **Current count from live data:** Liquidation: 9,215 | Strike Off Listed: 2,867 | Examinership: 4

### Beneficial Ownership Register (`rbo.gov.ie`)
- Returns **403 Forbidden** — Cloudflare blocked, no public API
- Web UI only at this time
- **Verdict:** Not programmatically accessible

### eTenders (`etenders.gov.ie`)
- No REST API found
- Data available as quarterly CSV exports on data.gov.ie
- **Best approach:** Download CSVs, load into local DB, cross-reference by company name
- Contains: tender notices, contract awards, supplier names, values, buyer organisations

### Gazette / Official Notices
- gazette.ie redirects to lawsociety.ie/gazette (Law Society magazine — irrelevant)
- Irish official Gazette is **Iris Oifigiúil** at irishoifigiuil.ie
- Contains: company liquidation notices, strike-off notices, name changes
- No public API — HTML scraping only

### Revenue Commissioners
- No public company-level API
- Some aggregate statistics published as open data (sector breakdowns)
- Tax registration numbers (CHY numbers for charities) searchable on revenue.ie but no API

---

## 5. International Comparisons

### UK Companies House API
- **URL:** developer.company-information.service.gov.uk
- **Auth:** API key required (free, self-service registration)
- **Key endpoints:** `/company/{number}`, `/company/{number}/officers`, `/company/{number}/filing-history`, `/company/{number}/persons-with-significant-control`, `/search/companies`, streaming updates feed
- **What's popular:** Director/officer lookups, PSC (beneficial ownership), filing history, streaming new incorporations
- **What Ireland lacks vs UK:**
  - Real-time streaming of new incorporations (UK has this)
  - Directors exposed via free API (Ireland requires paid key)
  - PSC/beneficial ownership via API (Ireland's RBO is Cloudflare-blocked)
  - Structured financial data (both have PDF-only financials problem, UK has iXBRL structured data for larger companies)

### OpenCorporates
- **URL:** api.opencorporates.com
- **Auth:** API key required (free tier available for open data projects, paid for commercial)
- **Coverage:** 200+ jurisdictions, Ireland included
- **What they do:** Aggregate company data from registries worldwide, reconcile entities, provide unified API
- **Pricing:** Custom/enterprise pricing. Free tier = limited calls/day
- **Gotcha:** Requires valid API key even for public endpoints — anonymous calls return `"Invalid Api Token"`
- **Note:** They're likely pulling from the CRO open data portal now too. You'd be competing with them on Ireland-specific depth.

### B2B Products Built on Companies House Data (Feature Ideas)
- **DueDil:** Due diligence, company profiles, director networks, credit risk. ~£500-£2000/mo
- **Beauhurst:** UK startup tracking — funding rounds, growth signals, investor connections. ~£5000+/yr
- **Creditsafe:** Credit scoring, risk monitoring, 420M companies globally. Enterprise pricing ~$1000+/mo
- **Kyckr:** KYC/AML compliance, beneficial ownership. Enterprise pricing
- **CompaniesHouseBot (Twitter):** Free, tweets new incorporations — 100k+ followers. Pure open data signal

**Feature gap in Ireland:** None of these do Ireland-specific depth. Creditsafe covers Ireland but as part of global product, not tailored. No Irish-specific "new company" alert tool exists.

---

## 6. Enrichment APIs

### Nominatim (OpenStreetMap) — TESTED ✅ FREE
```
GET https://nominatim.openstreetmap.org/search
  ?q=30+Herbert+Street+Dublin+2
  &format=json
  &limit=1
```

**Real response:**
```json
{
  "place_id": 255306778,
  "lat": "53.3358633",
  "lon": "-6.2453129",
  "display_name": "Herbert Street, South Dock ED, Dublin, County Dublin, Leinster, D02 FK19, Éire / Ireland",
  "boundingbox": ["53.3350576", "53.3368213", "-6.2465076", "-6.2442278"]
}
```

**Quality:** Good for Dublin addresses. Rural addresses less reliable.
**Rate limit:** 1 request/second. No key required. Must set User-Agent header.
**Usage policy:** No bulk geocoding without permission. Can't geocode 800k companies in one shot — use only on-demand.

### Google Maps Geocoding
- Requires API key (paid above free tier)
- Free tier: 40,000 requests/month for geocoding
- Better quality than Nominatim especially for Irish addresses with Eircodes
- **Use Eircode directly** — Eircode → lat/lng is very accurate. CRO data has Eircode field (sometimes null)

### Eircode API (Preferred for Ireland)
- **URL:** https://api.eircode.ie
- Requires paid API key from Capita (the Eircode operator)
- ~€0.01-0.05 per lookup depending on volume
- Best source for exact address standardisation
- **Alternative:** Use free Nominatim with Eircode as query string — works reasonably well

### Overpass API (OpenStreetMap data)
- Good for: finding nearby businesses, POI density, area type (commercial/residential)
- Free, no key
- **Use case:** Given a company address, check if it's a real business location or a registered agent address

### LinkedIn Company Matching
- **No free public API** — all endpoints require OAuth and LinkedIn partnership
- LinkedIn's API is restricted: only official partners can access company data programmatically
- **Alternatives:** 
  - PhantomBuster (paid scraping)
  - Apollo.io (B2B enrichment, paid)
  - Hunter.io (email + company data, limited free tier)

### NACE Code Lookup
- Built-in to CRO data (`nace_v2_code`)
- Eurostat provides a free NACE classification API
- Use for: "show me all IT companies" (NACE 62xx), "show me all restaurants" (NACE 5610)

---

## 7. Summary: What IrishBizIntel Can Build TODAY

### Free, No Auth Required (Build Now)
| Feature | Source | Feasibility |
|---------|--------|-------------|
| New company alerts (daily) | CRO Open Data CKAN | ✅ Easy — query by date |
| Active company search | CRO Open Data CKAN | ✅ Easy — SQL full text |
| Company profile (basic) | CRO Open Data CKAN | ✅ All fields available |
| Industry analysis (NACE) | CRO Open Data CKAN | ✅ Easy aggregation |
| Geographic analysis | CRO Open Data + Nominatim | ✅ Good enough |
| Insolvency/dissolution tracking | CRO Open Data CKAN | ✅ Status field + dissolution date |
| Strike-off monitoring | CRO Open Data CKAN | ✅ company_status = "Strike Off Listed" |
| Financial statement filing history | CRO Financial Statements dataset | ✅ Metadata only (not numbers) |
| Procurement cross-reference | eTenders CSVs (data.gov.ie) | 🟡 Manual CSV load, no live API |

### Requires Paid/Auth API Key (Nice to Have)
| Feature | Source | Notes |
|---------|--------|-------|
| Director search | CRO Open Services API | Email CRO for key. Likely free or low cost. |
| Business names (sole traders) | CRO Open Services API | Same API key |
| Beneficial ownership | RBO (rbo.gov.ie) | Currently blocked. May open later. |
| Actual financial figures | PDF extraction from fin statements | Engineering effort, not API |

### Structural Gaps
1. **No directors in open data** — The biggest gap vs UK Companies House. Directors are only in the paid Services API.
2. **No streaming/webhook** — Must poll daily CSV or diff snapshots. No push notifications from CRO.
3. **Financial data is PDFs** — Structured numbers require PDF parsing (iXBRL not used for Irish SMEs).
4. **NACE codes often null** — Industry classification is missing for a significant proportion of records.
5. **Address quality** — Inconsistent formatting, Eircode often missing for older records.

---

## 8. Technical Architecture Recommendations

### Data Pipeline
1. **Daily job:** Download `companies.csv.zip` from CRO open portal
2. **Diff detection:** Compare with yesterday's snapshot → new companies, status changes, dissolutions
3. **Store in PostgreSQL:** Full-text search on company_name, spatial index on geocoded addresses
4. **Enrich on insert:** Geocode addresses via Nominatim (on-demand, cached), NACE description lookup
5. **Alerts engine:** Push to users who subscribed to county + industry filters

### API Stack
```
CRO CKAN API → daily ingest → local Postgres → IrishBizIntel API → frontend/Telegram bot
```

For director data: apply for CRO Open Services API key → augment company profiles on-demand.

### Cost to Run
- Data: Free (CRO open data)
- Hosting: ~€20-50/mo (small VPS, Postgres, Node.js)
- Nominatim: Free (self-hosted) or €0/mo if using OSM's servers with low volume
- No external API costs needed for MVP

---

## 9. Competitive Moat

**First-mover advantage is real:** As of April 2026, no significant Irish product built on this portal exists. The portal launched May 2025. Derilinx (who built it) is a consultancy, not a product company.

**What makes IrishBizIntel defensible:**
- Be the go-to Irish company intelligence tool before anyone else does
- Irish-specific UX (county filtering, NACE→plain English industry names)
- Telegram/email alerts for new company monitoring (no one has this for Ireland)
- Cross-reference with eTenders procurement data (who wins government money)
- Eventually: director network graphs (once Services API key obtained)

---

## Contacts & Resources
- CRO Open Data Portal: https://opendata.cro.ie
- CRO Open Services API help: https://services.cro.ie/cws/help
- CRO Support: support@cro-helpdesk.cloud.gov.ie | +353 1 631 5364
- data.gov.ie CRO datasets: https://data.gov.ie/dataset/companies
- eTenders procurement data: https://data.gov.ie/dataset/contract-notices-published-on-etenders
- NACE classification: https://ec.europa.eu/eurostat/web/nace-rev2
