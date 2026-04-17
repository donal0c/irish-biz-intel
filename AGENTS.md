# IrishBizIntel — Build Agent Instructions (AGENTS.md)
*For Codex / Claude Code*

---

## What You Are Building

**IrishBizIntel** — A local tool for Ireland's company register. 812k companies. Daily ingest from the CRO open data portal. Search, analytics, and change detection via a Hono API + dark-theme SPA.

**No code exists yet.** You are building from scratch following BEADS.md.

---

## Rules

1. **Read PLAN.md first.** It defines the schema, architecture, and feature specs.
2. **Build beads in order.** b1 → b2 → b3 → b4 → b5 → b6. Each bead depends on the previous.
3. **Run tests after each bead.** `npx vitest run` must pass before moving to the next bead.
4. **No source code exists yet.** The `src/`, `tests/`, `data/`, `fixtures/`, and `public/` directories are empty. Create everything.
5. **No frameworks other than what's in package.json.** Hono, better-sqlite3, csv-parse, tsx, vitest.
6. **Do NOT create placeholder stubs.** Every function must be implemented, not stubbed.
7. **Do NOT create source code for features outside the bead you are on.**

---

## Start Here

```bash
# Verify Node and npm work
node --version  # should be v18+ 
npm --version

# Install dependencies after creating package.json
cd ~/workspace/vibes/projects/irish-biz-intel
npm install

# After b2 — run actual ingest to populate DB:
npx tsx src/ingest.ts

# Run tests
npx vitest run

# Start server (after b5)
npx tsx src/server.ts
```

---

## Key Facts

- **CRO resource ID:** `3fef41bc-b8f4-4b10-8434-ce51c29b1bba`
- **CSV download:** `https://opendata.cro.ie/dataset/bf6f837d-0946-4c14-9a99-82cd6980c121/resource/3fef41bc-b8f4-4b10-8434-ce51c29b1bba/download/companies.csv.zip`
- **Server port:** 3003 (env: `PORT`)
- **SQLite DB path:** `data/companies.db` (relative to project root)
- **Snapshots dir:** `data/snapshots/`
- **Canonical test company:** LINALA MANAGEMENT LIMITED, company_num from fixture `fixtures/cro-new-today.json`

---

## Gotchas (Read These Before Writing Code)

1. `company_status` in CRO data has a **trailing space** — always `.trim()` on parse
2. `nace_v2_code` is **nullable** for many records — all code handling NACE must handle null
3. Dates from CRO are `"YYYY-MM-DDTHH:MM:SS"` format — strip time component, store as `"YYYY-MM-DD"`
4. CSV must be **streamed** — do not buffer 12MB file in memory
5. Nominatim rate limit: **1 request per second** — enforce with delay queue
6. FTS5 virtual table: after bulk upsert, run `INSERT INTO companies_fts(companies_fts) VALUES('rebuild')` to sync
7. `first_seen_date` must be preserved on upsert — use `COALESCE((SELECT first_seen_date FROM companies WHERE company_num = ?), ?)`
8. `company_num` in CSV may come as a string — cast to integer explicitly

---

## After Each Bead

After completing a bead, create a handoff file:
```
handoff/b<N>-handoff.md
```

Include:
- What worked well
- Any deviations from BEADS.md (and why)
- Bugs found and how fixed
- API issues encountered (encoding, timing, etc.)
- Recommended improvements for next bead
- Quality self-assessment 1-10

---

## File Locations

```
~/workspace/vibes/projects/irish-biz-intel/
├── PLAN.md          ← Architecture + schema (read this)
├── BEADS.md         ← Build phases (your work queue)
├── AGENTS.md        ← This file
├── README.md        ← User-facing docs
├── package.json     ← Create this in b1
├── tsconfig.json    ← Create this in b1
├── src/             ← TypeScript source (create in each bead)
├── tests/           ← Test files (create in each bead)
├── data/            ← Runtime data (DB + snapshots) — gitignore DB
├── fixtures/        ← Test fixtures (already created)
└── public/          ← Static files (index.html in b5)
```

---

## TypeScript Config

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "esModuleInterop": true,
    "strict": true,
    "outDir": "dist",
    "rootDir": "src",
    "resolveJsonModule": true
  }
}
```

---

## Do Not

- Do not create a `.env` file with secrets — there are no secrets in this project
- Do not use Postgres — SQLite only
- Do not implement director search — not in MVP
- Do not implement financial figures extraction — PDFs only, out of scope
- Do not implement user accounts or auth
- Do not geocode all 812k companies at once — on-demand only

## Landing the Plane (Session Completion)

**When ending a work session**, you MUST complete ALL steps below. Work is NOT complete until `git push` succeeds.

**MANDATORY WORKFLOW:**

1. **File issues for remaining work** - Create issues for anything that needs follow-up
2. **Run quality gates** (if code changed) - Tests, linters, builds
3. **Update issue status** - Close finished work, update in-progress items
4. **PUSH TO REMOTE** - This is MANDATORY:
   ```bash
   git pull --rebase
   bd sync
   git push
   git status  # MUST show "up to date with origin"
   ```
5. **Clean up** - Clear stashes, prune remote branches
6. **Verify** - All changes committed AND pushed
7. **Hand off** - Provide context for next session

**CRITICAL RULES:**
- Work is NOT complete until `git push` succeeds
- NEVER stop before pushing - that leaves work stranded locally
- NEVER say "ready to push when you are" - YOU must push
- If push fails, resolve and retry until it succeeds

## Bead Workflow (MANDATORY)

When you start working on a bead:
```bash
bd update <bead-id> --status in_progress
```

When you FINISH a bead (all acceptance criteria met, tests passing):
```bash
bd close <bead-id>
bd sync
git add -A && git commit -m "close: <bead-id> — <bead title>"
```

**You MUST close the bead before moving to the next one.** Work is not complete until `bd close` has run.

To see available work:
```bash
bd list          # shows open beads
bd show <id>     # shows bead detail
```
