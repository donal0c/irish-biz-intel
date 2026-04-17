import { describe, expect, it } from "vitest";
import { geocodeCompany } from "../src/geocode.js";
import { buildCompany, createTestDb } from "./helpers.js";

describe("geocodeCompany", () => {
  it("geocodes a known address and caches it", async () => {
    const db = createTestDb({
      companies: [buildCompany(123456, { company_address_1: "30 HERBERT STREET", county: "Dublin" })],
    });

    let fetchCalls = 0;
    const fetchMock = async () => {
      fetchCalls += 1;
      return new Response(
        JSON.stringify([
          {
            lat: "53.3358633",
            lon: "-6.2453129",
            display_name: "30 Herbert Street, Dublin 2, Dublin, Ireland",
          },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const first = await geocodeCompany(
      db,
      123456,
      { company_address_1: "30 HERBERT STREET", county: "Dublin", eircode: undefined },
      fetchMock as typeof fetch,
    );
    const second = await geocodeCompany(
      db,
      123456,
      { company_address_1: "30 HERBERT STREET", county: "Dublin", eircode: undefined },
      fetchMock as typeof fetch,
    );

    expect(first).not.toBeNull();
    if (!first) {
      throw new Error("Expected geocode result");
    }
    expect(Math.abs(first.lat - 53.3358633)).toBeLessThan(0.001);
    expect(Math.abs(first.lng - -6.2453129)).toBeLessThan(0.001);
    expect(second?.lat).toBe(first?.lat);
    expect(fetchCalls).toBe(1);
    db.close();
  });

  it("returns null when geocoding fails", async () => {
    const db = createTestDb({
      companies: [buildCompany(999999, { company_address_1: "REGISTERED AGENT SERVICES", county: null })],
    });

    const fetchMock = async () =>
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });

    const result = await geocodeCompany(
      db,
      999999,
      { company_address_1: "REGISTERED AGENT SERVICES", county: undefined, eircode: undefined },
      fetchMock as typeof fetch,
    );

    expect(result).toBeNull();
    db.close();
  });
});
