import { describe, expect, it } from "vitest";
import { createApp } from "../src/server.js";
import { buildCompany, buildDailyChange, createTestDb } from "./helpers.js";

async function readJson(response: Response) {
  return response.json();
}

describe("api routes", () => {
  it("/health returns 200", async () => {
    const db = createTestDb({ companies: [buildCompany(1)] });
    const app = createApp(db);
    const response = await app.request("http://localhost/health");
    const payload = await readJson(response);

    expect(response.status).toBe(200);
    expect(payload.status).toBe("ok");
    expect(payload.db_size).toBe(1);
    db.close();
  });

  it("/search returns the expected company", async () => {
    const db = createTestDb({
      companies: [buildCompany(679214, { company_name: "LINALA MANAGEMENT LIMITED", county: "Laois" })],
    });
    const app = createApp(db);
    const response = await app.request("http://localhost/search?q=LINALA&limit=5");
    const payload = await readJson(response);

    expect(response.status).toBe(200);
    expect(payload.results[0].company_name).toBe("LINALA MANAGEMENT LIMITED");
    db.close();
  });

  it("/company/:num returns a company profile", async () => {
    const db = createTestDb({
      companies: [buildCompany(679214, { company_name: "LINALA MANAGEMENT LIMITED", county: "Laois" })],
    });
    const app = createApp(db);
    const response = await app.request("http://localhost/company/679214");
    const payload = await readJson(response);

    expect(response.status).toBe(200);
    expect(payload.company_name).toBe("LINALA MANAGEMENT LIMITED");
    db.close();
  });

  it("/company/:num returns 404 for unknown companies", async () => {
    const db = createTestDb();
    const app = createApp(db);
    const response = await app.request("http://localhost/company/9999999");
    const payload = await readJson(response);

    expect(response.status).toBe(404);
    expect(payload.error).toBe("Company not found");
    db.close();
  });

  it("/search filters by county and status", async () => {
    const db = createTestDb({
      companies: [
        buildCompany(1, { county: "Dublin", company_status: "Normal" }),
        buildCompany(2, { county: "Kerry", company_status: "Normal" }),
        buildCompany(3, { county: "Dublin", company_status: "Dissolved" }),
      ],
    });
    const app = createApp(db);
    const response = await app.request("http://localhost/search?county=Dublin&status=Normal");
    const payload = await readJson(response);

    expect(response.status).toBe(200);
    expect(payload.results).toHaveLength(1);
    expect(payload.results[0].county).toBe("Dublin");
    expect(payload.results[0].company_status).toBe("Normal");
    db.close();
  });

  it("/changes/today returns the expected structure", async () => {
    const db = createTestDb({
      changes: [buildDailyChange(1, { change_date: new Date().toISOString().slice(0, 10) })],
    });
    const app = createApp(db);
    const response = await app.request("http://localhost/changes/today");
    const payload = await readJson(response);

    expect(response.status).toBe(200);
    expect(typeof payload.summary.new_companies).toBe("number");
    expect(Array.isArray(payload.changes)).toBe(true);
    db.close();
  });
});
