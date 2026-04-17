import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import unzipper from "unzipper";
import { parse } from "csv-parse";
import type Database from "better-sqlite3";
import { getDb, migrate } from "./db.js";
import { getChangesByDate } from "./alerts.js";
import { extractCounty } from "./county.js";
import { detectChanges } from "./diff.js";
import { getNACEDescription } from "./nace.js";
import type { CRORecord, Company, DailyChange, IngestResult } from "./types.js";

export const CRO_CSV_ZIP_URL =
  "https://opendata.cro.ie/dataset/bf6f837d-0946-4c14-9a99-82cd6980c121/resource/3fef41bc-b8f4-4b10-8434-ce51c29b1bba/download/companies.csv.zip";

const SNAPSHOT_DIR = path.resolve("data", "snapshots");
const INSERT_CHANGE_SQL = `
  INSERT OR IGNORE INTO daily_changes (
    change_date, company_num, change_type, old_value, new_value,
    company_name, company_status, county, nace_v2_code, nace_description, company_reg_date
  ) VALUES (
    @change_date, @company_num, @change_type, @old_value, @new_value,
    @company_name, @company_status, @county, @nace_v2_code, @nace_description, @company_reg_date
  )
`;

const UPSERT_COMPANY_SQL = `
  INSERT INTO companies (
    company_num, company_name, company_status_code, company_status,
    company_type_code, company_type, company_reg_date, last_ar_date,
    company_address_1, company_address_2, company_address_3, company_address_4,
    comp_dissolved_date, nard, last_accounts_date, company_status_date,
    nace_v2_code, eircode, company_name_eff_date, company_type_eff_date,
    princ_object_code, nace_description, county, lat, lng, geocoded_at,
    first_seen_date, last_updated_date
  ) VALUES (
    @company_num, @company_name, @company_status_code, @company_status,
    @company_type_code, @company_type, @company_reg_date, @last_ar_date,
    @company_address_1, @company_address_2, @company_address_3, @company_address_4,
    @comp_dissolved_date, @nard, @last_accounts_date, @company_status_date,
    @nace_v2_code, @eircode, @company_name_eff_date, @company_type_eff_date,
    @princ_object_code, @nace_description, @county, @lat, @lng, @geocoded_at,
    COALESCE((SELECT first_seen_date FROM companies WHERE company_num = @first_seen_lookup_num), @first_seen_date),
    @last_updated_date
  )
  ON CONFLICT(company_num) DO UPDATE SET
    company_name = excluded.company_name,
    company_status_code = excluded.company_status_code,
    company_status = excluded.company_status,
    company_type_code = excluded.company_type_code,
    company_type = excluded.company_type,
    company_reg_date = excluded.company_reg_date,
    last_ar_date = excluded.last_ar_date,
    company_address_1 = excluded.company_address_1,
    company_address_2 = excluded.company_address_2,
    company_address_3 = excluded.company_address_3,
    company_address_4 = excluded.company_address_4,
    comp_dissolved_date = excluded.comp_dissolved_date,
    nard = excluded.nard,
    last_accounts_date = excluded.last_accounts_date,
    company_status_date = excluded.company_status_date,
    nace_v2_code = excluded.nace_v2_code,
    eircode = excluded.eircode,
    company_name_eff_date = excluded.company_name_eff_date,
    company_type_eff_date = excluded.company_type_eff_date,
    princ_object_code = excluded.princ_object_code,
    nace_description = excluded.nace_description,
    county = excluded.county,
    lat = COALESCE(companies.lat, excluded.lat),
    lng = COALESCE(companies.lng, excluded.lng),
    geocoded_at = COALESCE(companies.geocoded_at, excluded.geocoded_at),
    last_updated_date = excluded.last_updated_date
`;

type CsvRow = Record<string, string>;

function normalizeText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function normalizeDate(value: string | null | undefined): string | null {
  const text = normalizeText(value);
  return text ? text.slice(0, 10) : null;
}

function normalizeInteger(value: string | null | undefined): number | null {
  const text = normalizeText(value);
  if (!text) {
    return null;
  }

  const parsed = Number.parseInt(text, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

function normalizeFloatString(value: string | null | undefined): string | null {
  const text = normalizeText(value);
  return text ? text : null;
}

export function parseCROCsvRow(row: CsvRow): CRORecord {
  return {
    company_num: Number.parseInt(row.company_num, 10),
    company_name: (row.company_name ?? "").trim(),
    company_status_code: Number.parseInt(row.company_status_code, 10),
    company_status: (row.company_status ?? "").trim(),
    company_type_code: Number.parseInt(row.company_type_code, 10),
    company_type: (row.company_type ?? "").trim(),
    company_reg_date: normalizeDate(row.company_reg_date),
    last_ar_date: normalizeDate(row.last_ar_date),
    company_address_1: normalizeText(row.company_address_1),
    company_address_2: normalizeText(row.company_address_2),
    company_address_3: normalizeText(row.company_address_3),
    company_address_4: normalizeText(row.company_address_4),
    comp_dissolved_date: normalizeDate(row.comp_dissolved_date),
    nard: normalizeDate(row.nard),
    last_accounts_date: normalizeDate(row.last_accounts_date),
    company_status_date: normalizeDate(row.company_status_date),
    nace_v2_code: normalizeInteger(row.nace_v2_code),
    eircode: normalizeText(row.eircode),
    company_name_eff_date: normalizeDate(row.company_name_eff_date),
    company_type_eff_date: normalizeDate(row.company_type_eff_date),
    princ_object_code: normalizeFloatString(row.princ_object_code),
  };
}

function enrichRecord(record: CRORecord, ingestDate: string): Company {
  return {
    ...record,
    nace_description: getNACEDescription(record.nace_v2_code) ?? null,
    county: extractCounty(record.company_address_4),
    lat: null,
    lng: null,
    geocoded_at: null,
    first_seen_date: ingestDate,
    last_updated_date: ingestDate,
  };
}

function getSnapshotPath(date: string): string {
  return path.join(SNAPSHOT_DIR, `companies-${date}.csv`);
}

async function downloadSnapshot(date: string): Promise<string> {
  fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
  const outputPath = getSnapshotPath(date);

  if (fs.existsSync(outputPath)) {
    return outputPath;
  }

  const response = await fetch(CRO_CSV_ZIP_URL, {
    headers: { "User-Agent": "IrishBizIntel/1.0" },
  });

  if (!response.ok || !response.body) {
    throw new Error(`Failed to download CRO snapshot: ${response.status} ${response.statusText}`);
  }

  await pipeline(
    Readable.fromWeb(response.body as unknown as Parameters<typeof Readable.fromWeb>[0]),
    unzipper.ParseOne(/\.csv$/),
    fs.createWriteStream(outputPath),
  );

  return outputPath;
}

function loadCompanyMap(db: Database.Database): Map<number, Company> {
  const rows = db.prepare("SELECT * FROM companies").all() as Company[];
  return new Map(rows.map((company) => [company.company_num, company]));
}

function insertChanges(db: Database.Database, changes: DailyChange[]): void {
  if (changes.length === 0) {
    return;
  }

  const insert = db.prepare(INSERT_CHANGE_SQL);
  const transaction = db.transaction((records: DailyChange[]) => {
    for (const record of records) {
      insert.run(record);
    }
  });

  transaction(changes);
}

function rebuildFts(db: Database.Database): void {
  db.prepare("INSERT INTO companies_fts(companies_fts) VALUES('rebuild')").run();
}

function writeLatestDiff(db: Database.Database, date: string): void {
  const payload = getChangesByDate(db, date);
  fs.writeFileSync(path.resolve("data", "latest-diff.json"), JSON.stringify(payload, null, 2));
}

export async function runIngest(date = new Date().toISOString().slice(0, 10)): Promise<IngestResult> {
  migrate();
  const db = getDb();
  const previousSnapshot = loadCompanyMap(db);
  const snapshotPath = await downloadSnapshot(date);
  const parser = parse({
    columns: true,
    bom: true,
    skip_empty_lines: true,
    relax_column_count: false,
    trim: false,
  });

  const upsert = db.prepare(UPSERT_COMPANY_SQL);
  const upsertTransaction = db.transaction((companies: Company[]) => {
    for (const company of companies) {
      upsert.run({
        ...company,
        first_seen_lookup_num: company.company_num,
      });
    }
  });

  const batch: Company[] = [];
  const currentSnapshot = new Map<number, Company>();
  let errors = 0;

  const flushBatch = (): void => {
    if (batch.length === 0) {
      return;
    }

    upsertTransaction(batch.splice(0, batch.length));
  };

  const inputStream = fs.createReadStream(snapshotPath);
  inputStream.pipe(parser);

  for await (const row of parser as AsyncIterable<CsvRow>) {
    try {
      const company = enrichRecord(parseCROCsvRow(row), date);
      currentSnapshot.set(company.company_num, company);

      batch.push(company);

      if (batch.length >= 500) {
        flushBatch();
      }
    } catch (error) {
      errors += 1;
      console.warn("Failed to parse CRO row", error);
    }
  }

  inputStream.destroy();
  flushBatch();
  rebuildFts(db);

  const changes = detectChanges(previousSnapshot, currentSnapshot, date);
  insertChanges(db, changes);
  writeLatestDiff(db, date);

  const uniqueCompanies = currentSnapshot.size;
  const newCompanies = changes.filter((change) => change.change_type === "new_company").length;

  return {
    total_records: uniqueCompanies,
    upserted: uniqueCompanies,
    new_companies: newCompanies,
    status_changes: changes.filter((change) => change.change_type === "status_changed").length,
    errors,
    date,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runIngest()
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
