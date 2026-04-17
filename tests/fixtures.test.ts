import croNewToday from "../fixtures/cro-new-today.json";
import croSample from "../fixtures/cro-sample.json";
import naceFixture from "../fixtures/nace-codes.json";
import { describe, expect, it } from "vitest";
import type { CRORecord } from "../src/types.js";

const REQUIRED_FIELDS: (keyof CRORecord)[] = [
  "company_num",
  "company_name",
  "company_status_code",
  "company_status",
  "company_type_code",
  "company_type",
  "company_reg_date",
  "last_ar_date",
  "company_address_1",
  "company_address_2",
  "company_address_3",
  "company_address_4",
  "comp_dissolved_date",
  "nard",
  "last_accounts_date",
  "company_status_date",
  "nace_v2_code",
  "eircode",
  "company_name_eff_date",
  "company_type_eff_date",
  "princ_object_code",
];

describe("fixtures", () => {
  it("include the required CRO record fields", () => {
    for (const record of [...croSample, ...croNewToday]) {
      for (const field of REQUIRED_FIELDS) {
        expect(Object.prototype.hasOwnProperty.call(record, field)).toBe(true);
      }
    }
  });

  it("match bead sizing expectations", () => {
    expect(croSample).toHaveLength(10);
    expect(croNewToday).toHaveLength(5);
  });

  it("contain representative statuses and canonical company data", () => {
    const statuses = new Set(croSample.map((record) => record.company_status));
    expect(statuses.has("Normal")).toBe(true);
    expect(statuses.has("Dissolved")).toBe(true);
    expect(statuses.has("Liquidation")).toBe(true);

    expect(croNewToday.every((record) => record.company_reg_date?.includes("2026-04-14"))).toBe(true);
    expect(croNewToday[0]?.company_name).toBe("LINALA MANAGEMENT LIMITED");
    expect(croNewToday[0]?.company_num).toBe(679214);
  });

  it("contains the expected fixture NACE entry", () => {
    expect(naceFixture["7022"]).toBe("Business and other management consultancy activities");
  });
});
