import { describe, expect, it } from "vitest";
import { getNACEDescription, loadNACECodes } from "../src/nace.js";

describe("nace lookups", () => {
  it("returns known NACE descriptions", () => {
    const nace = loadNACECodes();
    expect(nace["7022"]).toBe("Business and other management consultancy activities");
    expect(nace["6201"]).toBe("Computer programming activities");
    expect(nace["5630"]).toBe("Beverage serving activities");
  });

  it("returns undefined for unknown NACE codes", () => {
    expect(getNACEDescription(9999)).toBeUndefined();
  });

  it("loads a sizeable reference map", () => {
    expect(Object.keys(loadNACECodes()).length).toBeGreaterThan(50);
  });
});
