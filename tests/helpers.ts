import Database from "better-sqlite3";
import { applyMigrations } from "../src/db.js";
import type { Company, DailyChange } from "../src/types.js";

const COMPANY_INSERT_SQL = `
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
    @first_seen_date, @last_updated_date
  )
`;

const CHANGE_INSERT_SQL = `
  INSERT INTO daily_changes (
    change_date, company_num, change_type, old_value, new_value,
    company_name, company_status, county, nace_v2_code, nace_description, company_reg_date
  ) VALUES (
    @change_date, @company_num, @change_type, @old_value, @new_value,
    @company_name, @company_status, @county, @nace_v2_code, @nace_description, @company_reg_date
  )
`;

export function createTestDb(seed?: { companies?: Company[]; changes?: DailyChange[] }): Database.Database {
  const db = new Database(":memory:");
  applyMigrations(db);

  if (seed?.companies?.length) {
    const insertCompany = db.prepare(COMPANY_INSERT_SQL);
    const tx = db.transaction((companies: Company[]) => {
      for (const company of companies) {
        insertCompany.run(company);
      }
    });
    tx(seed.companies);
    db.prepare("INSERT INTO companies_fts(companies_fts) VALUES('rebuild')").run();
  }

  if (seed?.changes?.length) {
    const insertChange = db.prepare(CHANGE_INSERT_SQL);
    const tx = db.transaction((changes: DailyChange[]) => {
      for (const change of changes) {
        insertChange.run(change);
      }
    });
    tx(seed.changes);
  }

  return db;
}

export function buildCompany(
  companyNum: number,
  overrides: Partial<Company> = {},
): Company {
  return {
    company_num: companyNum,
    company_name: `Company ${companyNum}`,
    company_status_code: 1157,
    company_status: "Normal",
    company_type_code: 1119,
    company_type: "Private limited by shares",
    company_reg_date: "2026-04-14",
    last_ar_date: null,
    company_address_1: "10 Example Street",
    company_address_2: null,
    company_address_3: null,
    company_address_4: "DUBLIN, Ireland",
    comp_dissolved_date: null,
    nard: null,
    last_accounts_date: null,
    company_status_date: "2026-04-14",
    nace_v2_code: 7022,
    eircode: null,
    company_name_eff_date: "2026-04-14",
    company_type_eff_date: "2026-04-14",
    princ_object_code: null,
    nace_description: "Business and other management consultancy activities",
    county: "Dublin",
    lat: null,
    lng: null,
    geocoded_at: null,
    first_seen_date: "2026-04-15",
    last_updated_date: "2026-04-15",
    ...overrides,
  };
}

export function buildDailyChange(
  companyNum: number,
  overrides: Partial<DailyChange> = {},
): DailyChange {
  const company = buildCompany(companyNum);
  return {
    change_date: "2026-04-15",
    company_num: company.company_num,
    change_type: "new_company",
    old_value: null,
    new_value: company.company_name,
    company_name: company.company_name,
    company_status: company.company_status,
    county: company.county,
    nace_v2_code: company.nace_v2_code,
    nace_description: company.nace_description,
    company_reg_date: company.company_reg_date,
    ...overrides,
  };
}
