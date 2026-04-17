import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { serve } from "@hono/node-server";

const dbPath = path.resolve("output", "playwright", "irish-biz-intel-e2e.db");
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
if (fs.existsSync(dbPath)) {
  fs.rmSync(dbPath);
}

process.env.DB_PATH = dbPath;
process.env.PORT = "3100";

const { applyMigrations } = await import("../../src/db.js");
const { createApp } = await import("../../src/server.js");

const db = new Database(dbPath);
applyMigrations(db);

const insertCompany = db.prepare(`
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
`);

const insertChange = db.prepare(`
  INSERT INTO daily_changes (
    change_date, company_num, change_type, old_value, new_value,
    company_name, company_status, county, nace_v2_code, nace_description, company_reg_date
  ) VALUES (
    @change_date, @company_num, @change_type, @old_value, @new_value,
    @company_name, @company_status, @county, @nace_v2_code, @nace_description, @company_reg_date
  )
`);

function company(company_num: number, overrides: Record<string, unknown> = {}) {
  return {
    company_num,
    company_name: `Company ${company_num}`,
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

const companies = [
  company(679214, {
    company_name: "LINALA MANAGEMENT LIMITED",
    company_address_1: "C/O LISTON & COMPANY",
    company_address_2: "JAMES FINTAN LALOR AVENUE",
    company_address_3: "PORTLAOISE",
    company_address_4: "LAOIS, Ireland",
    county: "Laois",
  }),
  company(679215, {
    company_name: "ORBITUS HR LIMITED",
    company_address_1: "24 DENNY STREET",
    company_address_2: "TRALEE",
    company_address_4: "Tralee, KERRY, Ireland",
    county: "Kerry",
    nace_v2_code: 7490,
    nace_description: "Other professional, scientific and technical activities n.e.c.",
  }),
  company(679216, {
    company_name: "BREAD NATION THE MILL LIMITED",
    company_address_1: "CLONDALKIN INDUSTRIAL ESTATE",
    company_address_2: "CLONDALKIN",
    company_address_4: "DUBLIN 22, Ireland",
    nace_v2_code: 1061,
    nace_description: "Grain milling",
  }),
  company(700001, {
    company_name: "DUBLIN RECOVERY ADVISORS LIMITED",
    company_status: "Liquidation",
    company_status_code: 1162,
  }),
  company(700002, {
    company_name: "KERRY HOSPITALITY HOLDINGS LIMITED",
    county: "Kerry",
    company_address_4: "Tralee, KERRY, Ireland",
    nace_v2_code: 5630,
    nace_description: "Beverage serving activities",
  }),
  company(700003, {
    company_name: "O'Brien Digital Works Limited",
    nace_v2_code: 6201,
    nace_description: "Computer programming activities",
  }),
  company(700004, {
    company_name: "DOCKLANDS PROPERTY IRELAND LIMITED",
    company_status: "Strike Off Listed",
    company_status_code: 1160,
    nace_v2_code: 6820,
    nace_description: "Real estate activities on a fee or contract basis",
  }),
  company(700005, {
    company_name: "MAYO GRID ENERGY LIMITED",
    county: "Mayo",
    company_address_4: "CO MAYO, Ireland",
    nace_v2_code: 3511,
    nace_description: "Production of electricity",
  }),
];

for (const row of companies) {
  insertCompany.run(row);
}

for (const change of [
  {
    change_date: new Date().toISOString().slice(0, 10),
    company_num: 679214,
    change_type: "new_company",
    old_value: null,
    new_value: "LINALA MANAGEMENT LIMITED",
    company_name: "LINALA MANAGEMENT LIMITED",
    company_status: "Normal",
    county: "Laois",
    nace_v2_code: 7022,
    nace_description: "Business and other management consultancy activities",
    company_reg_date: "2026-04-14",
  },
  {
    change_date: new Date().toISOString().slice(0, 10),
    company_num: 700001,
    change_type: "status_changed",
    old_value: "Normal",
    new_value: "Liquidation",
    company_name: "DUBLIN RECOVERY ADVISORS LIMITED",
    company_status: "Liquidation",
    county: "Dublin",
    nace_v2_code: 7022,
    nace_description: "Business and other management consultancy activities",
    company_reg_date: "2026-04-14",
  },
  {
    change_date: new Date().toISOString().slice(0, 10),
    company_num: 700004,
    change_type: "dissolved",
    old_value: "Normal",
    new_value: "Dissolved",
    company_name: "DOCKLANDS PROPERTY IRELAND LIMITED",
    company_status: "Strike Off Listed",
    county: "Dublin",
    nace_v2_code: 6820,
    nace_description: "Real estate activities on a fee or contract basis",
    company_reg_date: "2026-04-14",
  },
]) {
  insertChange.run(change);
}

db.prepare("INSERT INTO companies_fts(companies_fts) VALUES('rebuild')").run();

const app = createApp(db);
serve(
  {
    fetch: app.fetch,
    port: 3100,
  },
  (info) => {
    console.log(`Playwright fixture server running at http://127.0.0.1:${info.port}`);
  },
);
