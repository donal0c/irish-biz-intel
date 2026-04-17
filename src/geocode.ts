import type Database from "better-sqlite3";
import type { GeocodeResult } from "./types.js";

type FetchLike = typeof fetch;

let geocodeQueue: Promise<void> = Promise.resolve();
let nextAvailableAt = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildQuery(address: {
  eircode?: string | null;
  company_address_1?: string | null;
  county?: string | null;
}): string | null {
  if (address.eircode) {
    return address.eircode;
  }

  const parts = [address.company_address_1, address.county, "Ireland"]
    .map((part) => part?.trim())
    .filter(Boolean);

  return parts.length ? parts.join(", ") : null;
}

async function runWithRateLimit<T>(task: () => Promise<T>): Promise<T> {
  let resolveGate: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    resolveGate = resolve;
  });

  const previous = geocodeQueue;
  geocodeQueue = geocodeQueue.then(() => gate);

  await previous;

  const waitTime = Math.max(0, nextAvailableAt - Date.now());
  if (waitTime > 0) {
    await sleep(waitTime);
  }

  nextAvailableAt = Date.now() + 1100;

  try {
    return await task();
  } finally {
    resolveGate();
  }
}

export async function geocodeCompany(
  db: Database.Database,
  companyNum: number,
  address: { eircode?: string | null; company_address_1?: string | null; county?: string | null },
  fetchImpl: FetchLike = fetch,
): Promise<GeocodeResult | null> {
  const existing = db
    .prepare("SELECT lat, lng, geocoded_at FROM companies WHERE company_num = ?")
    .get(companyNum) as { lat: number | null; lng: number | null; geocoded_at: string | null } | undefined;

  if (existing?.lat !== null && existing?.lat !== undefined && existing.lng !== null && existing.lng !== undefined) {
    return {
      lat: existing.lat,
      lng: existing.lng,
      display_name: buildQuery(address) ?? `Company ${companyNum}`,
    };
  }

  if (existing?.geocoded_at) {
    return null;
  }

  const query = buildQuery(address);
  if (!query) {
    const attemptedAt = new Date().toISOString();
    db.prepare("UPDATE companies SET geocoded_at = ? WHERE company_num = ?").run(attemptedAt, companyNum);
    return null;
  }

  const attemptedAt = new Date().toISOString();

  return runWithRateLimit(async () => {
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1&countrycodes=ie`;
      const response = await fetchImpl(url, {
        headers: { "User-Agent": "IrishBizIntel/1.0" },
      });

      if (!response.ok) {
        db.prepare("UPDATE companies SET geocoded_at = ? WHERE company_num = ?").run(attemptedAt, companyNum);
        return null;
      }

      const payload = (await response.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
      }>;

      if (!Array.isArray(payload) || payload.length === 0) {
        db.prepare("UPDATE companies SET geocoded_at = ? WHERE company_num = ?").run(attemptedAt, companyNum);
        return null;
      }

      const match = payload[0];
      const result = {
        lat: Number.parseFloat(match.lat),
        lng: Number.parseFloat(match.lon),
        display_name: match.display_name,
      };

      db.prepare(
        "UPDATE companies SET lat = ?, lng = ?, geocoded_at = ? WHERE company_num = ?",
      ).run(result.lat, result.lng, attemptedAt, companyNum);

      return result;
    } catch (error) {
      console.warn("Geocode lookup failed", error);
      db.prepare("UPDATE companies SET geocoded_at = ? WHERE company_num = ?").run(attemptedAt, companyNum);
      return null;
    }
  });
}

export async function geocodeBatch(
  db: Database.Database,
  limit = 100,
  fetchImpl: FetchLike = fetch,
): Promise<{ requested: number; geocoded: number }> {
  const rows = db
    .prepare(
      `
        SELECT company_num, eircode, company_address_1, county
        FROM companies
        WHERE lat IS NULL AND geocoded_at IS NULL
        LIMIT ?
      `,
    )
    .all(Math.max(1, Math.min(100, Math.trunc(limit)))) as Array<{
    company_num: number;
    eircode: string | null;
    company_address_1: string | null;
    county: string | null;
  }>;

  let geocoded = 0;
  for (const row of rows) {
    const result = await geocodeCompany(db, row.company_num, row, fetchImpl);
    if (result) {
      geocoded += 1;
    }
  }

  return { requested: rows.length, geocoded };
}
