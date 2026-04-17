import { describe, expect, it } from "vitest";
import { detectChanges } from "../src/diff.js";
import type { Company } from "../src/types.js";

function buildCompany(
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
    company_address_1: null,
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

describe("detectChanges", () => {
  it("identifies new companies", () => {
    const previous = new Map<number, Company>([[1, buildCompany(1)]]);
    const current = new Map<number, Company>([
      [1, buildCompany(1)],
      [2, buildCompany(2)],
      [3, buildCompany(3)],
    ]);

    const changes = detectChanges(previous, current, "2026-04-15");
    expect(changes.filter((change) => change.change_type === "new_company")).toHaveLength(2);
  });

  it("captures status changes that are not dissolutions", () => {
    const previous = new Map<number, Company>([[1, buildCompany(1)]]);
    const current = new Map<number, Company>([
      [1, buildCompany(1, { company_status: "Liquidation" })],
    ]);

    const changes = detectChanges(previous, current, "2026-04-15");
    expect(changes).toHaveLength(1);
    expect(changes[0]?.change_type).toBe("status_changed");
  });

  it("emits dissolved instead of status_changed for dissolutions", () => {
    const previous = new Map<number, Company>([[1, buildCompany(1)]]);
    const current = new Map<number, Company>([
      [1, buildCompany(1, { company_status: "Dissolved" })],
    ]);

    const changes = detectChanges(previous, current, "2026-04-15");
    expect(changes).toHaveLength(1);
    expect(changes[0]?.change_type).toBe("dissolved");
  });

  it("does not emit false positives for identical snapshots", () => {
    const snapshot = new Map<number, Company>([
      [1, buildCompany(1)],
      [2, buildCompany(2)],
    ]);

    expect(detectChanges(snapshot, snapshot, "2026-04-15")).toHaveLength(0);
  });
});
