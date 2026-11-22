# AtlasOSINT V2 — delivery verification

Verified on 22 November 2026 on Windows using Docker Desktop Linux containers, Node 22.20 and headless Microsoft Edge. Results describe checks actually performed; providers can change availability. Historical V1 verification is retained in docs/verification-v1.md.

## Changes and preservation

V2 adds Docker Compose deployment, RDAP, GitLab, mail-security analysis, conditional URLhaus integration, explicit source outcomes and manual-rescan comparisons. Certificate transparency now has a bounded Cert Spotter fallback that clearly reports partial coverage.

The existing React/TypeScript/Express/PostgreSQL stack, Prisma 6.19, all ten tables, original migration, REST endpoints, validation, bounded runner, provenance, normalization, correlation, graph, timeline, findings, export, deletion and existing tests remain. The crimson glass UI, supplied globe artwork, cursor glow and hover effects are preserved. Only username, email and domain investigations are offered.

## Implemented modules and separate live checks

Six independently useful core modules returned real public data. Automated tests mock providers rather than depend on live services.

| Module | Implementation | Observed live result |
| --- | --- | --- |
| DNS Intelligence | Native DNS; seven record types grouped as one module | example.com: 10 observations |
| Certificate Transparency | crt.sh JSON; limited Cert Spotter fallback | Certificate references and hostnames returned. An earlier real Docker scan used the fallback after crt.sh failed and correctly reported partial coverage; later primary scans completed. |
| Domain Registration | IANA bootstrap selects an HTTPS RDAP registry | example.com: public registrar, status, dates and nameservers; final Docker scan stored 7 observations |
| GitHub Public API | Exact public profile query | octocat: public profile returned, identity unverified |
| GitLab Public API | Documented exact username query | gitlab: public profile returned without a token, identity unverified |
| Email Domain Security | SPF, DMARC and MX; explicit null-MX handling | example.com: 3 configuration observations |
| URLhaus, conditional | Authenticated adapter implemented and mock-tested | No live query: no authorized Auth-Key supplied; correctly disabled and excluded from the six live modules |
| Authorized Exposure, unavailable | Capability disclosed; no adapter counted | No ownership-verified exposure account/provider supplied |

Historical certificates do not prove active infrastructure. Cert Spotter evaluation fallback uses one page, bounded observations, a ten-minute cache and at most one new request per six minutes per process. Provider limits may be stricter. Username matches do not prove common ownership. Email data does not establish mailbox existence or website registrations. Threat reports do not establish current compromise. No raw breach records, credentials, malware payload URLs or private registrant contacts are collected.

Provider interfaces: [IANA RDAP bootstrap](https://data.iana.org/rdap/dns.json), [GitHub users](https://docs.github.com/en/rest/users/users#get-a-user), [GitLab users](https://docs.gitlab.com/api/users/), [Cert Spotter](https://sslmate.com/help/reference/ct_search_api), [URLhaus](https://urlhaus.abuse.ch/api/) and [crt.sh](https://crt.sh/). Terms and availability remain provider-controlled.

## Database changes and comparison rules

The original 202611210001_initial migration is unchanged. Additive migration 202611220001_source_outcomes_and_changes adds SourceExecution outcome, baselineScanId and changeSummary; Observation changeStatus, previousObservationId and isNewEntity. No tables or historical evidence are deleted.

Both committed migrations ran successfully in Docker and in the isolated test database. Startup uses prisma migrate deploy, with no automatic reset, seed or db push.

Each source compares against its latest prior complete result from a finished scan. Partial, failed and disabled sources are excluded as complete baselines. Stable fingerprints ignore metadata key order. Volatile RDAP database-refresh timestamps are excluded. Baseline, new, changed, unchanged and not-compared evidence states are retained. A source timeout never declares previous evidence gone. There is no disappearance detector or scheduler.

## Docker files and architecture

Created backend/Dockerfile, frontend/Dockerfile, frontend/nginx.conf, docker-compose.yml, .dockerignore, root .env.example and optional docker-compose.test.yml.

The Node 22 backend image generates Prisma Client, builds TypeScript, retains migration runtime dependencies and runs unprivileged. Nginx serves the production React build, proxies /api, resolves recreated backend containers and handles React route refreshes. PostgreSQL 15 uses the named atlasosint_postgres_data volume. Health checks order startup.

Only 127.0.0.1:5173 is published normally; backend and database have no host ports. The optional test override exposes PostgreSQL on loopback 55433 for tests. The private Compose bridge retains outbound access for public-source queries.

## Exact startup commands

Start Docker Desktop with Linux containers, then:

```powershell
cd "D:\Aadil Programming\Projects\OSINT Dashboard"
if (!(Test-Path .env)) { Copy-Item .env.example .env }
docker compose up --build -d
```

For a fresh volume, choose a URL-safe local database password in .env before first startup. For an existing volume, retain its configured password. Open http://127.0.0.1:5173. Docker setup needs no manual Windows PostgreSQL installation, npm ci or separate migration command.

```powershell
docker compose ps
docker compose logs --tail=100 backend
docker compose down
docker compose up -d
```

Normal shutdown preserves data. Only intentional destructive reset uses docker compose down -v. Existing Windows PostgreSQL data and backend/.env are separate, preserved and not automatically imported into Docker. See README for fresh clone, environment values, extension instructions and the demo checklist.

## Executed tests and actual outcomes

| Check | Result |
| --- | --- |
| TypeScript checks | Both workspaces passed |
| Backend and frontend production builds | Passed |
| Prisma generation and committed migrations | Passed; subsequent startup reports no pending migrations |
| Backend tests | 55 passed: 29 engine, 10 API integration, 16 module tests |
| Frontend tests | 5 passed |
| Playwright fixture workflows | 3 passed: desktop, tablet and mobile |
| Docker Compose build | Backend and frontend images built |
| Docker startup | PostgreSQL, backend and frontend healthy |
| Actual Docker browser workflow | Real example.com investigation; source results, all five tabs, graph, export, rescan and comparison passed; zero browser page errors |
| Persistence | Normal down then up -d --wait retained the same 4 scans, 124 entities and 547 observations |
| Routing | Health API 200; direct investigation route refresh 200; unknown API route 404 |
| Normal host ports | Only loopback frontend 5173 published |

The final real-domain rescan reported 0 new entities, 7 new observations, 0 changed and 162 unchanged observations across four comparable sources. These are collected results, not fixed demo statistics. URLhaus correctly reported disabled.

Mocked tests separately exercise changed observations, failed-rescan evidence preservation, empty/disabled outcomes, timeouts, malformed and scope-mismatched provider responses, deduplication, null MX and transport failures, and safe threat metadata. Fixtures remain in the test-only entry point and cannot be injected through the production API.

Screenshots capture the real Docker overview, graph and comparison separately from fixture-based responsive screenshots. Containers were left running for the local demonstration.

## Limitations and public-deployment work

The local demo is ready and runtime-verified. Public deployment is not ready: there is no authentication or user isolation. Keep the loopback binding. Public hosting requires authentication, authorization, user/data isolation, operational hardening and dependency remediation.

The final lockfile audit reports 4 high, 0 critical and 0 moderate advisories in the retained Prisma CLI chain: prisma, @prisma/config, effect and deepmerge-ts. Targeted Vitest and Zod security upgrades removed other reported issues. npm's suggested remaining fix requires a Prisma major upgrade, which was not forced because the brief prioritizes Prisma compatibility. These advisories remain unresolved.

Jobs run in one backend process with bounded concurrency. Active work is not durable across shutdown; startup marks interrupted runs. Rescans are manual. Provider outages, redaction, rate limits, partial fallback coverage and credentials apply. Very large complete histories need additional pagination and retention controls. No image OSINT, Redis, ML, LLM, intrusive account enumeration, broad social-platform scraping, credential collection or continuous monitoring was added.
