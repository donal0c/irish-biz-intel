import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const configuredDbPath = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : null;

export const DB_PATH = configuredDbPath ?? path.join(projectRoot, "data", "companies.db");

let dbInstance: Database.Database | null = null;

const MIGRATIONS_SQL = `
  CREATE TABLE IF NOT EXISTS companies (
    company_num INTEGER PRIMARY KEY,
    company_name TEXT NOT NULL,
    company_status_code INTEGER,
    company_status TEXT,
    company_type_code INTEGER,
    company_type TEXT,
    company_reg_date TEXT,
    last_ar_date TEXT,
    company_address_1 TEXT,
    company_address_2 TEXT,
    company_address_3 TEXT,
    company_address_4 TEXT,
    comp_dissolved_date TEXT,
    nard TEXT,
    last_accounts_date TEXT,
    company_status_date TEXT,
    nace_v2_code INTEGER,
    eircode TEXT,
    company_name_eff_date TEXT,
    company_type_eff_date TEXT,
    princ_object_code TEXT,
    nace_description TEXT,
    county TEXT,
    lat REAL,
    lng REAL,
    geocoded_at TEXT,
    first_seen_date TEXT,
    last_updated_date TEXT
  );

  CREATE TABLE IF NOT EXISTS daily_changes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    change_date TEXT NOT NULL,
    company_num INTEGER NOT NULL,
    change_type TEXT NOT NULL,
    old_value TEXT,
    new_value TEXT,
    company_name TEXT,
    company_status TEXT,
    county TEXT,
    nace_v2_code INTEGER,
    nace_description TEXT,
    company_reg_date TEXT,
    UNIQUE(change_date, company_num, change_type)
  );

  CREATE INDEX IF NOT EXISTS idx_daily_changes_date
    ON daily_changes(change_date);

  CREATE INDEX IF NOT EXISTS idx_daily_changes_type
    ON daily_changes(change_type, change_date);

  CREATE INDEX IF NOT EXISTS idx_daily_changes_county
    ON daily_changes(county, change_date);

  CREATE VIRTUAL TABLE IF NOT EXISTS companies_fts USING fts5(
    company_name,
    company_address_1,
    company_address_2,
    company_address_4,
    nace_description,
    county,
    content=companies,
    content_rowid=company_num
  );
`;

function ensureDataDirectories(): void {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.mkdirSync(path.join(projectRoot, "data", "snapshots"), { recursive: true });
  fs.mkdirSync(path.join(projectRoot, "handoff"), { recursive: true });
}

export function getDb(): Database.Database {
  if (dbInstance) {
    return dbInstance;
  }

  ensureDataDirectories();
  dbInstance = new Database(DB_PATH);
  dbInstance.pragma("journal_mode = WAL");
  dbInstance.pragma("foreign_keys = ON");
  return dbInstance;
}

export function migrate(): void {
  const db = getDb();
  applyMigrations(db);
}

export function applyMigrations(db: Database.Database): void {
  db.exec(MIGRATIONS_SQL);
}
