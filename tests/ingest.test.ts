import { describe, expect, it } from "vitest";
import { normalizeDate, parseCROCsvRow } from "../src/ingest.js";

describe("ingest helpers", () => {
  it("parses CRO CSV rows with normalization", () => {
    const row = {
      company_num: "279457",
      company_name: "COLBERT SERVICES LIMITED",
      company_status_code: "1157",
      company_status: "Normal ",
      company_type_code: "1119",
      company_type: "Private limited by shares",
      company_reg_date: "1998-01-29T00:00:00",
      last_ar_date: "",
      company_address_1: "30 HERBERT STREET",
      company_address_2: "DUBLIN 2",
      company_address_3: "",
      company_address_4: "DUBLIN, Ireland",
      comp_dissolved_date: "",
      nard: "",
      last_accounts_date: "",
      company_status_date: "2000-06-30T00:00:00",
      nace_v2_code: "",
      eircode: "",
      company_name_eff_date: "1998-01-29T00:00:00",
      company_type_eff_date: "1998-01-29T00:00:00",
      princ_object_code: "74.84",
    };

    const parsed = parseCROCsvRow(row);
    expect(parsed.company_num).toBe(279457);
    expect(parsed.company_status).toBe("Normal");
    expect(parsed.company_reg_date).toBe("1998-01-29");
    expect(parsed.last_ar_date).toBeNull();
    expect(parsed.nace_v2_code).toBeNull();
  });

  it("normalizes CRO timestamp fields", () => {
    expect(normalizeDate("1998-01-29T00:00:00")).toBe("1998-01-29");
    expect(normalizeDate("")).toBeNull();
  });

  it("strips trailing whitespace from company status", () => {
    const parsed = parseCROCsvRow({
      company_num: "1",
      company_name: "Test",
      company_status_code: "1157",
      company_status: "Normal ",
      company_type_code: "1119",
      company_type: "Private limited by shares",
      company_reg_date: "",
      last_ar_date: "",
      company_address_1: "",
      company_address_2: "",
      company_address_3: "",
      company_address_4: "",
      comp_dissolved_date: "",
      nard: "",
      last_accounts_date: "",
      company_status_date: "",
      nace_v2_code: "",
      eircode: "",
      company_name_eff_date: "",
      company_type_eff_date: "",
      princ_object_code: "",
    });

    expect(parsed.company_status).toBe("Normal");
  });
});
