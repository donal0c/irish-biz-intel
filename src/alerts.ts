import type Database from "better-sqlite3";
import type { ChangeType, DailyChange } from "./types.js";

function mapDailyChange(row: DailyChange): DailyChange {
  return row;
}

export function getChangesByDate(
  db: Database.Database,
  date: string,
): {
  date: string;
  summary: { new_companies: number; status_changed: number; dissolved: number };
  changes: DailyChange[];
} {
  const changes = db
    .prepare(
      `
        SELECT *
        FROM daily_changes
        WHERE change_date = ?
        ORDER BY
          CASE change_type
            WHEN 'new_company' THEN 1
            WHEN 'status_changed' THEN 2
            WHEN 'dissolved' THEN 3
            WHEN 'name_changed' THEN 4
            ELSE 5
          END,
          company_name ASC
      `,
    )
    .all(date) as DailyChange[];

  return {
    date,
    summary: {
      new_companies: changes.filter((change) => change.change_type === "new_company").length,
      status_changed: changes.filter((change) => change.change_type === "status_changed").length,
      dissolved: changes.filter((change) => change.change_type === "dissolved").length,
    },
    changes: changes.map(mapDailyChange),
  };
}

export function getChangesByDateFiltered(
  db: Database.Database,
  opts: {
    date: string;
    type?: ChangeType;
    county?: string;
    nace?: number;
    limit?: number;
  },
): DailyChange[] {
  const limit = Math.max(0, Math.min(200, Math.trunc(opts.limit ?? 100)));
  if (limit === 0) {
    return [];
  }

  const changes = db
    .prepare(
      `
        SELECT *
        FROM daily_changes
        WHERE change_date = ?
          AND (? IS NULL OR change_type = ?)
          AND (? IS NULL OR county = ?)
          AND (? IS NULL OR nace_v2_code = ?)
        ORDER BY company_name ASC
        LIMIT ?
      `,
    )
    .all(
      opts.date,
      opts.type ?? null,
      opts.type ?? null,
      opts.county ?? null,
      opts.county ?? null,
      opts.nace ?? null,
      opts.nace ?? null,
      limit,
    ) as DailyChange[];

  return changes.map(mapDailyChange);
}

function formatSection(title: string, changes: DailyChange[], formatter: (change: DailyChange) => string): string {
  if (changes.length === 0) {
    return `${title}: 0`;
  }

  return [title + `: ${changes.length}`, ...changes.map((change) => `• ${formatter(change)}`)].join("\n");
}

export function formatDigest(changes: DailyChange[], date: string): string {
  const newCompanies = changes.filter((change) => change.change_type === "new_company");
  const statusChanged = changes.filter((change) => change.change_type === "status_changed");
  const dissolved = changes.filter((change) => change.change_type === "dissolved");

  return [
    `IrishBizIntel Daily Digest - ${date}`,
    "",
    formatSection(
      "New Companies",
      newCompanies,
      (change) =>
        `${change.company_name} (${change.county ?? "Unknown"}) - ${change.nace_description ?? "Unknown industry"}`,
    ),
    "",
    formatSection(
      "Status Changes",
      statusChanged,
      (change) => `${change.company_name} -> ${change.new_value ?? change.company_status}`,
    ),
    "",
    formatSection("Dissolutions", dissolved, (change) => `${change.company_name} (${change.county ?? "Unknown"})`),
  ].join("\n");
}
