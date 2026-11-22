# AtlasOSINT V2

A local OSINT workspace for **domains, email addresses, and usernames**. Collect permitted public information, keep evidence, explore connections, and compare manual rescans. The existing black/crimson glass UI, supplied globe artwork, cursor effects, graph, timeline, findings, export, and deletion are preserved.

## Start with Docker Desktop

You need **Docker Desktop running with Linux containers** and Git. You do not need Node.js or a Windows PostgreSQL installation for the normal demo.

```powershell
git clone https://github.com/aadilalisaiyed/OSINT-Dashboard.git
cd OSINT-Dashboard
Copy-Item .env.example .env
```

Before the first start, choose a local database password in `.env`: use at least 16 URL-safe letters, digits, or underscores. The example value is a local demonstration default, not a production secret. Then:

```powershell
docker compose up --build -d
```

Open **http://127.0.0.1:5173**. Allow several minutes for the first image/dependency download. PostgreSQL initializes automatically, then Prisma applies the committed migrations before the API becomes healthy. Nginx serves the built frontend; Vite is not used as a production server.

For an existing copy, open PowerShell in `D:\Aadil Programming\Projects\OSINT Dashboard`, copy `.env.example` only if `.env` does not already exist, then run the same Compose command. Stop any earlier `npm run dev` terminal with Ctrl+C if it occupies port 5173. Use `127.0.0.1` consistently: that is the configured browser origin.

## Stop, restart, and inspect logs

```powershell
docker compose ps
docker compose logs --tail=100 backend
docker compose logs --tail=100 frontend
docker compose logs --tail=100 postgres
docker compose down
docker compose up -d
```

Normal `down` preserves the named `atlasosint_postgres_data` volume. Do **not** add `-v` during normal shutdown. Changing `.env` does not rotate the password already stored in an initialized PostgreSQL volume; keep its original password or deliberately rotate it in PostgreSQL.

**Destructive reset: permanently deletes all Docker investigations and database contents.** Only run this when you intentionally want an empty demo:

```powershell
docker compose down -v
docker compose up --build -d
```

Docker uses its own database volume. Any earlier Windows PostgreSQL database and `backend/.env` remain separate, untouched, and are not automatically imported. No old migration or application table is removed.

## OSINT modules

DNS record types are **one module**. Certificate and passive subdomain discovery are **one module**.

| Module                            | Targets              | Capability and boundaries                                                                                                                                                                     |
| --------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DNS Intelligence                  | Domain, email domain | Native A, AAAA, MX, NS, TXT, CNAME, SOA. Missing records remain distinct from failed queries.                                                                                                 |
| Certificate Transparency          | Domain               | crt.sh certificate references and hostnames; bounded Cert Spotter evaluation fallback. Historical data does not prove an active host.                                                         |
| Domain Registration               | Domain               | IANA RDAP bootstrap selects the registry; registrar, dates, status, nameservers. No private registrant contact data. Use the registered root domain for best results.                         |
| GitHub Public API                 | Username             | Exact public profile, name, biography, repository/follower counts. Identity remains unverified.                                                                                               |
| GitLab Public API                 | Username             | Exact documented public username query and permitted metadata. Provider restrictions remain visible; optional authorized token supported.                                                     |
| Email Domain Security             | Domain, email domain | SPF, DMARC, MX, and null-MX interpretation. No DKIM selector guessing. Missing configuration is informational; mailbox existence and account registration stay unknown.                       |
| URLhaus (conditional)             | Domain, email domain | Authorized Auth-Key required. Stores matched indicator, report reference, classification/status/date. Never fetches or stores malware payload URLs. Reports do not verify current compromise. |
| Authorized Exposure (unavailable) | Domain, email        | No ownership-verified provider/account is configured. Disclosed in capabilities; no fake adapter or breach data.                                                                              |

The first six are independently implemented core modules. URLhaus is a seventh adapter requiring a key; exposure is not counted. Actual source outcomes are recorded per scan. See [verification](docs/verification.md) for live results.

Cert Spotter permits limited unauthenticated personal/evaluation queries. The fallback fetches one page, caps observations, labels partial coverage, caches for ten minutes, and makes at most one new request every six minutes per process. It is not an unlimited production integration. Providers may time out, rate-limit, redact data, or fail; no restrictions are bypassed and no evidence is invented.

## Configuration

The root `.env` configures Compose and is ignored by Git. Containers do not read the earlier Windows `backend/.env`.

| Variable                          | Meaning                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------ |
| `POSTGRES_PASSWORD`               | Required local Docker database password; choose before first start             |
| `ENABLE_GITHUB` / `ENABLE_GITLAB` | `true` by default; `false` skips that provider                                 |
| `GITLAB_TOKEN`                    | Optional authorized token if needed; never sent to the browser                 |
| `URLHAUS_AUTH_KEY`                | Optional authorized abuse.ch query key; blank means not enabled                |
| `OSINT_USER_AGENT`                | Application identity; configure an appropriate contact for your own deployment |

Compose supplies `DATABASE_URL`, internal binding, and frontend origin. Only `127.0.0.1:5173` is published. Backend and PostgreSQL have no normal host ports. Never commit `.env`, credentials, or database files.

## Architecture and source layout

```text
Browser -> 127.0.0.1:5173 -> Nginx production React build
                              /api -> Express -> Prisma -> PostgreSQL volume
                                        |
                                        +-> bounded public-source adapters
```

React/TypeScript, Vite 7, Tailwind 4, Lucide, React Router, Cytoscape, and Recharts are retained. Backend: Node 22, Express, Prisma **6.19**, PostgreSQL **15**, Zod. No Redis, extra application service, ML, or LLM is introduced. Vitest and Zod received targeted security upgrades; Prisma's major version and migration history are preserved.

- `frontend/src/pages`: existing routes and necessary module/comparison displays.
- `frontend/src/components`: shared UI, graph, artwork overlay, cursor effects.
- `backend/src/app.ts`: REST API, validation boundaries, consistent errors.
- `backend/src/services/investigations.ts`: bounded runner, persistence, outcomes, comparisons.
- `backend/src/osint/sources.ts`: DNS, crt.sh, GitHub, module selection.
- `rdap.ts`, `gitlab.ts`, `emailSecurity.ts`, `threat.ts`, `certificateFallback.ts`: focused adapters/parsers.
- `http.ts`: provider allowlists or IANA-selected RDAP, public-IP validation, pinned TLS, deadlines, size limits, no redirects.
- `processing.ts`: normalization, stable fingerprints, evidence-based correlation, comparison, classification.
- `backend/prisma/migrations`: original migration plus one additive V2 migration.
- `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, `docker-compose.yml`, `.dockerignore`: reproducible deployment.

## Evidence and rescan rules

Entities are unique per investigation/type/normalized identifier. Observations retain source, scan, collection time, original event time when available, and non-sensitive metadata. Duplicates are removed within a scan, while another scan retains new evidence. Metadata key order does not create false changes. Explicit rules support DNS resolution, subdomain suffixes, exact certificate hostnames, public profile matches, and matched provider-reported indicators. Username matches never establish common ownership.

Findings remain **Informational**; confidence and severity are separate. Public DNS, a certificate, a missing mail policy, or a historical report is not automatically a vulnerability or confirmed incident.

Each module compares against its latest prior **complete** result in a finished (`completed` or `partial`) scan. Failed, disabled, or partial source results are not complete baselines. Evidence is marked `baseline`, `new`, `changed`, `unchanged`, or `not_compared`; prior-evidence references and scan summaries are retained. A timeout never deletes old evidence or declares an entity gone. There is no disappearance detection or scheduler.

Source lifecycle and outcome are separate: queued/running/completed/partial/failed plus completed, empty, disabled, unavailable, or failed outcomes. Other successful sources remain useful when one provider fails. Disabled conditional modules do not make an otherwise successful scan fail.

All ten tables remain: Investigation, ScanRun, SourceExecution, Entity, Observation, Relationship, RelationshipEvidence, Finding, FindingEvidence, TimelineEvent. V2 adds source outcome/baseline/summary and observation change/prior-evidence/new-entity fields. Existing records are preserved.

## Routes and API

Browser routes remain `/`, `/dashboard`, `/investigations`, `/investigations/new`, `/investigations/:id`, with URL-preserved Overview, Graph, Timeline, Findings, and Evidence tabs. Nginx handles refreshes.

Existing `/api` endpoints remain: health, capabilities, dashboard/summary, investigation create/list/detail/delete, and `:id/scan`, status, entities, observations, graph, timeline, findings, export. Responses add module descriptions, outcomes, and comparisons. Creation still accepts:

```json
{ "targetType": "domain", "target": "example.com", "authorized": true }
```

Pagination and evidence source/type/verification/search filters remain. UUID/target validation, 16 KB requests, rate limits, safe links/errors, and provenance are retained. The HTTP request returns 202 promptly. Two investigations and two adapters per investigation run concurrently; DNS subqueries inside the DNS module are sequential. External responses are capped at 2 MB; adapter deadlines are at most 35 seconds. Returned IP addresses are never followed with HTTP.

## Demo checklist

1. Start Compose; verify three healthy services.
2. Open Dashboard, then New Investigation.
3. Use an authorized domain or the public `example.com` example for a low-volume demonstration.
4. Confirm scope and start collection. Basic DNS needs no API credentials.
5. Inspect source outcomes and actual DNS/mail/registration observations.
6. Open Graph; select a node/connection and inspect evidence.
7. View Timeline, Findings, Evidence, and original versus collection times.
8. Rescan; wait for completion and inspect Changes and scan history.
9. Export JSON if needed.

Providers may fail during a demo; outcomes remain explicit. Fixtures stay in the separate test-only entry point (`backend/tests/fixture-server.ts`), are labeled test data, and cannot be activated by the normal production API. There are no image investigations, mailbox verification, account-recovery probes, or credential dumps.

## Tests (optional development workflow)

For source tests, install Node 22.12+ and run `npm ci` and `npm run db:generate`. Docker supplies the test database; the optional override publishes a loopback test-only port:

```powershell
docker compose -f docker-compose.yml -f docker-compose.test.yml up -d postgres
# Create once; do not recreate if it already exists.
docker compose exec postgres createdb -U atlas atlasosint_test
$env:TEST_DATABASE_URL='postgresql://atlas:YOUR_LOCAL_PASSWORD@127.0.0.1:55433/atlasosint_test?schema=public'
$env:DATABASE_URL=$env:TEST_DATABASE_URL
npm run db:migrate
Remove-Item Env:DATABASE_URL
npm run typecheck
npm run build
npm test
npm run test:e2e
```

Never point tests at valuable records. Providers are mocked or replaced by labeled fixtures. Playwright uses installed Edge, headless, and separate ports 5174/8001. Without Edge, install Chromium with `npx playwright install chromium` and remove `channel: 'msedge'` from its configuration. After tests, `docker compose up -d` restores normal ports and preserves the volume. Do not reconfigure PostgreSQL during a test run.

## Extend and understand the limits

Add a typed `SourceAdapter`, bounded permitted queries, provenance, and honest outcomes. Register it in `sourcesFor` and `capabilities`. Extend the HTTP allowlist only for documented providers; RDAP bases must come from IANA. Add parser/adapter tests for valid, empty, malformed, failed, and limited responses. Correlation must remain evidence-based; classification rules must be explicit.

This is **local single-user software without authentication**. Docker does not make it safe for public hosting. Authentication, user/data isolation, deployment hardening, and remaining dependency-advisory remediation are required before external deployment.

Jobs are in-process, not durable: shutdown loses active work and restart marks it interrupted. One backend process only. Rescans are manual. Provider limits/redaction apply. No universal email-registration lookup, identity attribution, broad social scraping, private exposure integration, credential harvesting, DKIM guessing, ML, or continuous monitoring is claimed. Very large complete investigation histories still need additional pagination/retention controls.

See [V2 verification](docs/verification.md), [historical V1 verification](docs/verification-v1.md), and [asset provenance](docs/assets.md).
