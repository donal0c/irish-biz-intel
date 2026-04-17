import type Database from "better-sqlite3";
import type { Company, SearchQuery, SearchResult } from "./types.js";

const INSOLVENCY_STATUSES = [
  "Liquidation",
  "Strike Off Listed",
  "Examinership",
  "Ceased IRL",
  "Ceased",
] as const;

function sanitizeLimit(limit: number | undefined, fallback = 20): number {
  if (limit === undefined || Number.isNaN(limit)) {
    return fallback;
  }

  return Math.max(0, Math.min(100, Math.trunc(limit)));
}

function sanitizeOffset(offset: number | undefined): number {
  if (offset === undefined || Number.isNaN(offset)) {
    return 0;
  }

  return Math.max(0, Math.trunc(offset));
}

function toFtsQuery(query: string): string {
  const trimmed = query.trim().replace(/"/g, '""');
  return `"${trimmed}"`;
}

function countQuery(db: Database.Database, sql: string, params: unknown[]): number {
  const row = db.prepare(sql).get(...params) as { total: number } | undefined;
  return row?.total ?? 0;
}

export function searchCompanies(
  db: Database.Database,
  query: SearchQuery,
): { total: number; results: SearchResult[] } {
  const limit = sanitizeLimit(query.limit);
  const offset = sanitizeOffset(query.offset);
  const hasTextQuery = Boolean(query.q?.trim());

  if (limit === 0) {
    return { total: 0, results: [] };
  }

  if (hasTextQuery) {
    const match = toFtsQuery(query.q!);
    const filterParams = [
      match,
      query.status ?? null,
      query.status ?? null,
      query.county ?? null,
      query.county ?? null,
      query.nace ?? null,
      query.nace ?? null,
      query.from_date ?? null,
      query.from_date ?? null,
      query.to_date ?? null,
      query.to_date ?? null,
    ];

    const total = countQuery(
      db,
      `
        SELECT COUNT(*) AS total
        FROM companies_fts
        JOIN companies c ON companies_fts.rowid = c.company_num
        WHERE companies_fts MATCH ?
          AND (? IS NULL OR c.company_status = ?)
          AND (? IS NULL OR c.county = ?)
          AND (? IS NULL OR c.nace_v2_code = ?)
          AND (? IS NULL OR c.company_reg_date >= ?)
          AND (? IS NULL OR c.company_reg_date <= ?)
      `,
      filterParams,
    );

    const results = db
      .prepare(
        `
          SELECT
            c.company_num,
            c.company_name,
            c.company_status,
            c.company_type,
            c.company_reg_date,
            c.county,
            c.nace_v2_code,
            c.nace_description,
            c.company_address_1,
            c.company_address_4,
            bm25(companies_fts) AS rank
          FROM companies_fts
          JOIN companies c ON companies_fts.rowid = c.company_num
          WHERE companies_fts MATCH ?
            AND (? IS NULL OR c.company_status = ?)
            AND (? IS NULL OR c.county = ?)
            AND (? IS NULL OR c.nace_v2_code = ?)
            AND (? IS NULL OR c.company_reg_date >= ?)
            AND (? IS NULL OR c.company_reg_date <= ?)
          ORDER BY rank, c.company_name ASC
          LIMIT ? OFFSET ?
        `,
      )
      .all(...filterParams, limit, offset) as SearchResult[];

    return { total, results };
  }

  const filterParams = [
    query.status ?? null,
    query.status ?? null,
    query.county ?? null,
    query.county ?? null,
    query.nace ?? null,
    query.nace ?? null,
    query.from_date ?? null,
    query.from_date ?? null,
    query.to_date ?? null,
    query.to_date ?? null,
  ];

  const total = countQuery(
    db,
    `
      SELECT COUNT(*) AS total
      FROM companies
      WHERE (? IS NULL OR company_status = ?)
        AND (? IS NULL OR county = ?)
        AND (? IS NULL OR nace_v2_code = ?)
        AND (? IS NULL OR company_reg_date >= ?)
        AND (? IS NULL OR company_reg_date <= ?)
    `,
    filterParams,
  );

  const results = db
    .prepare(
      `
        SELECT
          company_num,
          company_name,
          company_status,
          company_type,
          company_reg_date,
          county,
          nace_v2_code,
          nace_description,
          company_address_1,
          company_address_4
        FROM companies
        WHERE (? IS NULL OR company_status = ?)
          AND (? IS NULL OR county = ?)
          AND (? IS NULL OR nace_v2_code = ?)
          AND (? IS NULL OR company_reg_date >= ?)
          AND (? IS NULL OR company_reg_date <= ?)
        ORDER BY company_reg_date DESC, company_name ASC
        LIMIT ? OFFSET ?
      `,
    )
    .all(...filterParams, limit, offset) as SearchResult[];

  return { total, results };
}

export function getCompanyByNum(db: Database.Database, companyNum: number): Company | null {
  const result = db
    .prepare("SELECT * FROM companies WHERE company_num = ?")
    .get(companyNum) as Company | undefined;

  return result ?? null;
}

export function getInsolvencyList(
  db: Database.Database,
  opts: {
    county?: string;
    limit?: number;
    offset?: number;
  },
): { total: number; breakdown: Record<string, number>; records: SearchResult[] } {
  const limit = sanitizeLimit(opts.limit, 50);
  const offset = sanitizeOffset(opts.offset);
  const statusPlaceholders = INSOLVENCY_STATUSES.map(() => "?").join(", ");
  const sharedParams: unknown[] = [...INSOLVENCY_STATUSES, opts.county ?? null, opts.county ?? null];

  const total = countQuery(
    db,
    `
      SELECT COUNT(*) AS total
      FROM companies
      WHERE company_status IN (${statusPlaceholders})
        AND (? IS NULL OR county = ?)
    `,
    sharedParams,
  );

  const breakdownRows = db
    .prepare(
      `
        SELECT company_status, COUNT(*) AS count
        FROM companies
        WHERE company_status IN (${statusPlaceholders})
          AND (? IS NULL OR county = ?)
        GROUP BY company_status
      `,
    )
    .all(...sharedParams) as { company_status: string; count: number }[];

  const records = db
    .prepare(
      `
        SELECT
          company_num,
          company_name,
          company_status,
          company_type,
          company_reg_date,
          county,
          nace_v2_code,
          nace_description,
          company_address_1,
          company_address_4
        FROM companies
        WHERE company_status IN (${statusPlaceholders})
          AND (? IS NULL OR county = ?)
        ORDER BY company_status ASC, company_name ASC
        LIMIT ? OFFSET ?
      `,
    )
    .all(...sharedParams, limit, offset) as SearchResult[];

  return {
    total,
    breakdown: Object.fromEntries(breakdownRows.map((row) => [row.company_status, row.count])),
    records,
  };
}
