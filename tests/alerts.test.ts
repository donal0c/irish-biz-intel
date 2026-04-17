import { afterEach, describe, expect, it } from "vitest";
import { formatDigest, getChangesByDate, getChangesByDateFiltered } from "../src/alerts.js";
import { buildDailyChange, createTestDb } from "./helpers.js";

describe("alerts", () => {
  const dbs: { close: () => void }[] = [];

  afterEach(() => {
    while (dbs.length) {
      dbs.pop()?.close();
    }
  });

  it("returns a structured daily change payload", () => {
    const db = createTestDb({
      changes: [
        buildDailyChange(679214, { company_name: "LINALA MANAGEMENT LIMITED", county: "Laois" }),
        buildDailyChange(679215, { change_type: "status_changed", new_value: "Liquidation" }),
        buildDailyChange(679216, { change_type: "dissolved", new_value: "Dissolved" }),
      ],
    });
    dbs.push(db);

    const changes = getChangesByDate(db, "2026-04-15");
    expect(typeof changes.summary.new_companies).toBe("number");
    expect(changes.summary.new_companies).toBeGreaterThanOrEqual(1);
    expect(changes.changes.every((change) => change.change_date === "2026-04-15")).toBe(true);
  });

  it("filters daily changes by county", () => {
    const db = createTestDb({
      changes: [
        buildDailyChange(1, { county: "Dublin" }),
        buildDailyChange(2, { county: "Kerry" }),
      ],
    });
    dbs.push(db);

    const filtered = getChangesByDateFiltered(db, {
      date: "2026-04-15",
      type: "new_company",
      county: "Dublin",
    });

    expect(filtered).toHaveLength(1);
    expect(filtered.every((change) => change.county === "Dublin")).toBe(true);
  });

  it("filters daily changes by NACE", () => {
    const db = createTestDb({
      changes: [
        buildDailyChange(679214, {
          company_name: "LINALA MANAGEMENT LIMITED",
          nace_v2_code: 7022,
        }),
        buildDailyChange(2, {
          company_name: "Something Else Limited",
          nace_v2_code: 6201,
        }),
      ],
    });
    dbs.push(db);

    const filtered = getChangesByDateFiltered(db, {
      date: "2026-04-15",
      type: "new_company",
      nace: 7022,
    });

    expect(filtered.some((change) => change.company_name === "LINALA MANAGEMENT LIMITED")).toBe(true);
  });

  it("formats a digest with all sections", () => {
    const changes = [
      buildDailyChange(1),
      buildDailyChange(2, { change_type: "status_changed", new_value: "Liquidation" }),
      buildDailyChange(3, { change_type: "dissolved", new_value: "Dissolved" }),
    ];

    const digest = formatDigest(changes, "2026-04-15");
    expect(digest.includes("New Companies:")).toBe(true);
    expect(digest.includes("Status Changes:")).toBe(true);
    expect(digest.includes("Dissolutions:")).toBe(true);
    expect(digest.includes("2026-04-15")).toBe(true);
  });

  it("returns an empty result for dates with no changes", () => {
    const db = createTestDb();
    dbs.push(db);

    const changes = getChangesByDate(db, "1900-01-01");
    expect(changes.summary.new_companies).toBe(0);
    expect(changes.changes).toHaveLength(0);
  });
});
