import { afterEach, describe, expect, it } from "vitest";
import { getCompanyByNum, getInsolvencyList, searchCompanies } from "../src/search.js";
import { buildCompany, createTestDb } from "./helpers.js";

describe("search query layer", () => {
  const dbs: { close: () => void }[] = [];

  afterEach(() => {
    while (dbs.length) {
      dbs.pop()?.close();
    }
  });

  it("searches by name", () => {
    const db = createTestDb({
      companies: [
        buildCompany(679214, {
          company_name: "LINALA MANAGEMENT LIMITED",
          county: "Laois",
          company_address_4: "LAOIS, Ireland",
        }),
      ],
    });
    dbs.push(db);

    const result = searchCompanies(db, { q: "LINALA", limit: 10, offset: 0 });
    expect(result.results[0]?.company_name).toBe("LINALA MANAGEMENT LIMITED");
    expect(result.results[0]?.county).toBe("Laois");
    expect(result.results[0]?.nace_v2_code).toBe(7022);
  });

  it("filters by county and status", () => {
    const companies = Array.from({ length: 6001 }, (_, index) =>
      buildCompany(index + 1, {
        county: "Kerry",
        company_address_4: "Tralee, KERRY, Ireland",
      }),
    );
    companies.push(buildCompany(7000, { county: "Dublin" }));

    const db = createTestDb({ companies });
    dbs.push(db);

    const result = searchCompanies(db, { county: "Kerry", status: "Normal", limit: 20, offset: 0 });
    expect(result.total).toBeGreaterThan(5000);
    expect(result.results.every((record) => record.county === "Kerry")).toBe(true);
  });

  it("looks up a company profile by number", () => {
    const db = createTestDb({
      companies: [
        buildCompany(679214, {
          company_name: "LINALA MANAGEMENT LIMITED",
          county: "Laois",
          company_address_4: "LAOIS, Ireland",
        }),
      ],
    });
    dbs.push(db);

    const company = getCompanyByNum(db, 679214);
    expect(company?.company_name).toBe("LINALA MANAGEMENT LIMITED");
    expect(company?.county).toBe("Laois");
    expect(company?.nace_description).toBe("Business and other management consultancy activities");
  });

  it("returns null for unknown companies", () => {
    const db = createTestDb();
    dbs.push(db);

    expect(getCompanyByNum(db, 9999999)).toBeNull();
  });

  it("returns insolvency records and a breakdown", () => {
    const companies = [
      ...Array.from({ length: 9001 }, (_, index) =>
        buildCompany(index + 1, { company_status: "Liquidation" }),
      ),
      ...Array.from({ length: 2801 }, (_, index) =>
        buildCompany(index + 10001, { company_status: "Strike Off Listed" }),
      ),
    ];

    const db = createTestDb({ companies });
    dbs.push(db);

    const result = getInsolvencyList(db, { limit: 50 });
    expect(result.breakdown["Liquidation"]).toBeGreaterThan(9000);
    expect(result.breakdown["Strike Off Listed"]).toBeGreaterThan(2800);
    expect(result.records).toHaveLength(50);
  });

  it("paginates without overlap", () => {
    const companies = Array.from({ length: 80 }, (_, index) =>
      buildCompany(index + 1, {
        company_reg_date: `2026-04-${String((index % 28) + 1).padStart(2, "0")}`,
      }),
    );
    const db = createTestDb({ companies });
    dbs.push(db);

    const page1 = searchCompanies(db, { status: "Normal", limit: 20, offset: 0 });
    const page2 = searchCompanies(db, { status: "Normal", limit: 20, offset: 20 });
    const seen = new Set(page1.results.map((record) => record.company_num));
    expect(page2.results.every((record) => !seen.has(record.company_num))).toBe(true);
  });

  it("handles apostrophes in FTS queries", () => {
    const db = createTestDb({
      companies: [buildCompany(1, { company_name: "O'Brien Analytics Limited" })],
    });
    dbs.push(db);

    const result = searchCompanies(db, { q: "O'Brien", limit: 10, offset: 0 });
    expect(result.total).toBe(1);
  });

  it("respects limit and offset boundaries", () => {
    const db = createTestDb({
      companies: Array.from({ length: 5 }, (_, index) => buildCompany(index + 1)),
    });
    dbs.push(db);

    expect(searchCompanies(db, { status: "Normal", limit: 0, offset: 0 }).results).toEqual([]);
    expect(searchCompanies(db, { status: "Normal", limit: 20, offset: 999999 }).results).toEqual([]);
  });

  it("filters by NACE code", () => {
    const db = createTestDb({
      companies: [
        buildCompany(1, { nace_v2_code: 7022 }),
        buildCompany(2, { nace_v2_code: 6201, nace_description: "Computer programming activities" }),
      ],
    });
    dbs.push(db);

    const result = searchCompanies(db, { nace: 6201, limit: 20, offset: 0 });
    expect(result.results).toHaveLength(1);
    expect(result.results[0]?.nace_v2_code).toBe(6201);
  });
});
