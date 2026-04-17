import type Database from "better-sqlite3";
import type { IndustryCount } from "./types.js";

function sanitizeLimit(limit: number | undefined, fallback: number): number {
  if (limit === undefined || Number.isNaN(limit)) {
    return fallback;
  }

  return Math.max(1, Math.min(100, Math.trunc(limit)));
}

export function getIndustryAnalytics(
  db: Database.Database,
  opts: {
    county?: string;
    status?: string;
    limit?: number;
  },
): IndustryCount[] {
  const limit = sanitizeLimit(opts.limit, 10);
  return db
    .prepare(
      `
        SELECT nace_v2_code, nace_description, COUNT(*) AS count
        FROM companies
        WHERE company_status = COALESCE(?, 'Normal')
          AND (? IS NULL OR county = ?)
          AND nace_v2_code IS NOT NULL
        GROUP BY nace_v2_code, nace_description
        ORDER BY count DESC, nace_v2_code ASC
        LIMIT ?
      `,
    )
    .all(opts.status ?? null, opts.county ?? null, opts.county ?? null, limit) as IndustryCount[];
}

export function getCountyAnalytics(
  db: Database.Database,
  opts: {
    nace?: number;
  } = {},
): Array<{ county: string; total: number; active: number; dissolved: number }> {
  return db
    .prepare(
      `
        SELECT county,
          COUNT(*) AS total,
          SUM(CASE WHEN company_status = 'Normal' THEN 1 ELSE 0 END) AS active,
          SUM(CASE WHEN company_status = 'Dissolved' THEN 1 ELSE 0 END) AS dissolved
        FROM companies
        WHERE county IS NOT NULL
          AND (? IS NULL OR nace_v2_code = ?)
        GROUP BY county
        ORDER BY total DESC, county ASC
      `,
    )
    .all(opts.nace ?? null, opts.nace ?? null) as Array<{
    county: string;
    total: number;
    active: number;
    dissolved: number;
  }>;
}

export function getNewCompanyTrend(
  db: Database.Database,
  opts: {
    days?: number;
  } = {},
): Array<{ reg_date: string; count: number }> {
  const days = Math.max(1, Math.min(365, Math.trunc(opts.days ?? 30)));
  return db
    .prepare(
      `
        SELECT DATE(company_reg_date) AS reg_date, COUNT(*) AS count
        FROM companies
        WHERE company_reg_date >= DATE('now', ?)
        GROUP BY DATE(company_reg_date)
        ORDER BY reg_date ASC
      `,
    )
    .all(`-${days} days`) as Array<{ reg_date: string; count: number }>;
}
