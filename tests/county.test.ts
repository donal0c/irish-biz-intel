import { describe, expect, it } from "vitest";
import { extractCounty } from "../src/county.js";

describe("extractCounty", () => {
  it("handles documented CRO address formats", () => {
    expect(extractCounty("DUBLIN, Ireland")).toBe("Dublin");
    expect(extractCounty("DUBLIN 2, Ireland")).toBe("Dublin");
    expect(extractCounty("Cork, Cork, Ireland")).toBe("Cork");
    expect(extractCounty("Tralee, KERRY, Ireland")).toBe("Kerry");
    expect(extractCounty("LAOIS, Ireland")).toBe("Laois");
    expect(extractCounty(null)).toBeNull();
    expect(extractCounty("")).toBeNull();
  });

  it("handles additional edge cases", () => {
    expect(extractCounty("CO. DUBLIN, Ireland")).toBe("Dublin");
    expect(extractCounty("CO KERRY, Ireland")).toBe("Kerry");
    expect(extractCounty("WICKLOW   ")).toBe("Wicklow");
  });
});
