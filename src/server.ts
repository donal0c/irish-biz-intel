import fs from "node:fs";
import path from "node:path";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import type Database from "better-sqlite3";
import { applyMigrations, getDb } from "./db.js";
import { getChangesByDate, getChangesByDateFiltered } from "./alerts.js";
import { getCountyAnalytics, getIndustryAnalytics, getNewCompanyTrend } from "./analytics.js";
import { geocodeBatch, geocodeCompany } from "./geocode.js";
import { runIngest } from "./ingest.js";
import { getCompanyByNum, getInsolvencyList, searchCompanies } from "./search.js";

const PORT = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : 3003;
const INDEX_PATH = path.resolve("public", "index.html");

function parseInteger(value: string | undefined, fallback?: number): number | undefined {
  if (value === undefined || value === "") {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createApp(db: Database.Database = getDb()): Hono {
  applyMigrations(db);
  const app = new Hono();

  app.use("*", async (c, next) => {
    await next();
    c.header("Access-Control-Allow-Origin", "*");
    c.header("Access-Control-Allow-Headers", "Content-Type");
    c.header("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  });

  app.options("*", (c) => c.body(null, 204));

  app.get("/", (c) => c.html(fs.readFileSync(INDEX_PATH, "utf8")));

  app.get("/health", (c) => {
    const row = db.prepare("SELECT COUNT(*) AS total FROM companies").get() as { total: number } | undefined;
    return c.json({ status: "ok", db_size: row?.total ?? 0 });
  });

  app.get("/search", (c) => {
    const query = c.req.query();
    const result = searchCompanies(db, {
      q: query.q,
      status: query.status,
      county: query.county,
      nace: parseInteger(query.nace),
      from_date: query.from_date,
      to_date: query.to_date,
      limit: parseInteger(query.limit, 20) ?? 20,
      offset: parseInteger(query.offset, 0) ?? 0,
    });

    return c.json(result);
  });

  app.get("/company/:num", (c) => {
    const companyNum = Number.parseInt(c.req.param("num"), 10);
    if (Number.isNaN(companyNum)) {
      return c.json({ error: "Invalid company number" }, 400);
    }

    const company = getCompanyByNum(db, companyNum);
    if (!company) {
      return c.json({ error: "Company not found" }, 404);
    }

    return c.json(company);
  });

  app.get("/changes/today", (c) => {
    const query = c.req.query();
    const date = todayIsoDate();
    if (query.type || query.county || query.nace) {
      const changes = getChangesByDateFiltered(db, {
        date,
        type: query.type as Parameters<typeof getChangesByDateFiltered>[1]["type"],
        county: query.county,
        nace: parseInteger(query.nace),
        limit: parseInteger(query.limit, 100),
      });
      return c.json({ ...getChangesByDate(db, date), changes });
    }

    return c.json(getChangesByDate(db, date));
  });

  app.get("/changes", (c) => {
    const query = c.req.query();
    const date = query.date ?? todayIsoDate();
    if (query.type || query.county || query.nace) {
      const changes = getChangesByDateFiltered(db, {
        date,
        type: query.type as Parameters<typeof getChangesByDateFiltered>[1]["type"],
        county: query.county,
        nace: parseInteger(query.nace),
        limit: parseInteger(query.limit, 100),
      });
      return c.json({ ...getChangesByDate(db, date), changes });
    }

    return c.json(getChangesByDate(db, date));
  });

  app.get("/insolvency", (c) => {
    const query = c.req.query();
    return c.json(
      getInsolvencyList(db, {
        county: query.county,
        limit: parseInteger(query.limit, 50),
        offset: parseInteger(query.offset, 0),
      }),
    );
  });

  app.get("/analytics/industries", (c) => {
    const query = c.req.query();
    return c.json(
      getIndustryAnalytics(db, {
        county: query.county,
        status: query.status,
        limit: parseInteger(query.limit, 10),
      }),
    );
  });

  app.get("/analytics/counties", (c) => {
    const query = c.req.query();
    return c.json(getCountyAnalytics(db, { nace: parseInteger(query.nace) }));
  });

  app.get("/analytics/trend", (c) => {
    const query = c.req.query();
    return c.json(getNewCompanyTrend(db, { days: parseInteger(query.days, 30) }));
  });

  app.get("/geocode/:num", async (c) => {
    const companyNum = Number.parseInt(c.req.param("num"), 10);
    if (Number.isNaN(companyNum)) {
      return c.json({ error: "Invalid company number" }, 400);
    }

    const company = getCompanyByNum(db, companyNum);
    if (!company) {
      return c.json({ error: "Company not found" }, 404);
    }

    const result = await geocodeCompany(db, companyNum, {
      eircode: company.eircode,
      company_address_1: company.company_address_1,
      county: company.county,
    });

    if (!result) {
      return c.json({ error: "Unable to geocode company" }, 404);
    }

    return c.json(result);
  });

  app.post("/geocode/batch", async (c) => {
    const query = c.req.query();
    const result = await geocodeBatch(db, parseInteger(query.limit, 100) ?? 100);
    return c.json({ status: "ok", ...result });
  });

  app.post("/ingest", async (c) => {
    const result = await runIngest();
    return c.json(result);
  });

  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = createApp();
  serve(
    {
      fetch: app.fetch,
      port: PORT,
    },
    (info) => {
      console.log(`Server running at http://localhost:${info.port}`);
    },
  );
}
