# AtlasOSINT

Source repository: [aadilalisaiyed/OSINT-Dashboard](https://github.com/aadilalisaiyed/OSINT-Dashboard).

AtlasOSINT is a local, single-user workspace for permitted public-source research. Start with a domain, an email domain, or a public username; keep source observations in PostgreSQL and explore evidence-backed relationships, findings, and scan history.

The obsidian/crimson interface follows the supplied reference, with user-supplied crimson globe artwork, sharp panels, locally bundled Inter and JetBrains Mono fonts, responsive navigation, and reduced-motion support. Landing-page illustrations are explicitly labeled. The real workspace starts empty and is never seeded with fabricated intelligence.

The reference-inspired glass treatment now extends across navigation, capability/feature/workflow cards, investigation summaries, forms, and preview panels. `frontend/src/effects.css` defines reusable translucent surfaces, 20px backdrop blur (12px on mobile), reflected highlights, crimson corner illumination, and technical corner marks. Background light fields remain visible through panels, while dense tables stay opaque. The supplied background image sits beneath a subtle scan sweep and technical HUD details; the scan stops when reduced motion is requested. Browsers without backdrop-filter support receive an opaque fallback.

## What is implemented

Pointer interactions use a soft red cursor aura, a local spotlight on hovered glass cards, and a thin red highlight that travels around their borders. `CursorEffects.tsx` updates CSS variables at most once per animation frame, without rerendering React on pointer movement. `cursor-effects.css` keeps overlays non-interactive so links and buttons remain usable. Touch devices skip cursor tracking, and reduced-motion settings disable the cursor and border animations.

- Landing page, dashboard, paginated investigation archive, and validated investigation creation.
- Domain DNS collection (A, AAAA, MX, NS, TXT, CNAME, SOA) through Node's native resolver.
- crt.sh JSON adapter for historical certificates and passive subdomains, with timeouts, response limits, and honest source failure reporting.
- Email syntax validation and domain DNS/MX intelligence. This does **not** test mailbox existence.
- Optional GitHub public-profile API lookup. Matches remain unverified; username matching never establishes identity. Enable it explicitly in configuration.
- Persistent investigations, scan executions, source outcomes, canonical entities, source observations, evidence-backed relationships, informational findings, and timeline events.
- Rescans preserve old evidence. Conflicting concurrent scans are rejected.
- Interactive Cytoscape graph with pan, zoom, fit, reset, node/edge selection, and evidence inspection.
- Recharts entity distribution; chronological timeline; findings with classification reasoning; searchable, filterable, paginated evidence with original timestamps and metadata.
- JSON export and confirmed deletion with cascading database cleanup.
- Bounded asynchronous collection, restart recovery, input validation, rate limiting, origin/host checks, and fixed-provider HTTP requests with public-IP validation and pinned connections.

## Stack and prerequisites

Use **Node.js 22.12 or later**, npm, and **PostgreSQL 15 or later**. No Docker or external account is required for DNS. Outbound DNS and HTTPS are needed for live collection.

| Component                            | Responsibility                                                |
| ------------------------------------ | ------------------------------------------------------------- |
| React 19 + TypeScript + Vite 7       | Typed, component-based frontend and local tooling             |
| Tailwind CSS 4 + theme CSS           | Utility support and a shared visual system                    |
| React Router 7 + Lucide React        | Navigation and interface icons                                |
| Express 4 + TypeScript               | REST API and local production file serving                    |
| PostgreSQL + Prisma 6.19             | Relational evidence storage and committed migrations          |
| Zod                                  | Configuration, identifiers, pagination, and filter validation |
| Native DNS/HTTPS                     | Bounded public-source adapters without shell tools            |
| Cytoscape + Recharts                 | Interactive relationship graph and distribution chart         |
| Vitest + Supertest + Testing Library | Isolated engine, API/database, and UI tests                   |
| Playwright                           | End-to-end fixture workflow and responsive checks             |

The lockfile records exact resolved versions. Prisma is deliberately pinned to 6.19 to use its documented schema-based configuration; do not upgrade only the CLI or only the client.

## Install and configure

Run all commands from this repository root unless stated otherwise.

```sh
npm ci
```

Copy `backend/.env.example` to `backend/.env`:

```powershell
Copy-Item backend/.env.example backend/.env
```

Create a PostgreSQL database using your local PostgreSQL administrator account. This command prompts for the password if needed:

```sh
createdb -h 127.0.0.1 -U postgres atlasosint
```

Edit `backend/.env` to match your local database credentials:

```dotenv
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/atlasosint?schema=public"
PORT=8000
NODE_ENV=development
FRONTEND_ORIGIN=http://127.0.0.1:5173
ENABLE_GITHUB=false
OSINT_USER_AGENT=AtlasOSINT-local/1.0
```

Percent-encode special characters in the database password. Do not commit this file. `ENABLE_GITHUB=true` enables the documented public-profile API without an API token. Review provider rules and configure a suitable contact-bearing user agent before wider use. No breach/exposure or account-recovery service is integrated.

Generate the client and apply the committed migration:

```sh
npm run db:generate
npm run db:migrate
npm run dev
```

Open **http://127.0.0.1:5173**. The API listens on **http://127.0.0.1:8000**, and Vite proxies `/api` to it. Use `127.0.0.1` consistently: `localhost` is a different browser origin. Both servers bind to loopback. The dashboard shows an error if the database/API is unavailable rather than displaying mock statistics.

The existing development instance in this workspace uses an isolated PostgreSQL cluster under ignored `work/pgdata`, port 55432. That is a machine-local verification setup, excluded from the downloadable source; use your own normal PostgreSQL configuration when installing the source elsewhere.

## Build and run locally

```sh
npm run typecheck
npm run build
```

To run the compiled app on one local origin, set `NODE_ENV=production` and `FRONTEND_ORIGIN=http://127.0.0.1:8000` in `backend/.env`, then:

```sh
npm start
```

Express serves `frontend/dist` and the REST API together. SPA routes fall back to `index.html`; unknown `/api/` routes return JSON 404s. Keep the loopback binding. This mode does not add authentication or authorize a public deployment.

## Routes

| Browser route                                                | Purpose                                                   |
| ------------------------------------------------------------ | --------------------------------------------------------- |
| `/`                                                          | Product introduction and illustrative preview             |
| `/dashboard`                                                 | Live database totals and recent investigations            |
| `/investigations`                                            | Paginated investigation history                           |
| `/investigations/new`                                        | Target selection, scope confirmation, source availability |
| `/investigations/:id`                                        | Investigation workspace                                   |
| `?tab=Overview`, `Graph`, `Timeline`, `Findings`, `Evidence` | Persistent workspace views                                |
| `?tab=Evidence&evidence=:observationId`                      | Linked evidence detail                                    |
| Other routes                                                 | Custom not-found screen                                   |

## Architecture and investigation flow

```text
React form -> native fetch -> Express route -> validation
  -> investigation service -> queued ScanRun + SourceExecution records
  -> bounded in-process runner -> public-source adapters
  -> normalization -> deduplication -> explicit correlation -> classification
  -> Prisma transaction -> PostgreSQL
  -> React polling -> overview / graph / timeline / findings / evidence
```

`frontend/src/pages` contains page components; `components` contains shared layout, UI, original vector artwork, and graph handling. `api.ts` centralizes HTTP error handling. `types.ts` describes the returned records.

`backend/src/app.ts` defines REST routes and security middleware. `validation.ts` validates targets; `services/investigations.ts` coordinates persistence and collection. `osint/sources.ts` contains native DNS, certificate parsing, and public-profile adapters. `osint/http.ts` restricts provider connections. `osint/processing.ts` contains the small deterministic normalization/correlation/classification rules. `db.ts` creates the Prisma client. `server.ts` reconciles interrupted jobs before listening.

The route functions stay small and call ordinary service functions. There is no extra repository layer, worker infrastructure, or global frontend store.

## Evidence model and count rules

| Table                | What it stores                                                          |
| -------------------- | ----------------------------------------------------------------------- |
| Investigation        | User-supplied identifier, target type, overall status                   |
| ScanRun              | One execution; rescans create additional runs                           |
| SourceExecution      | One provider/record-type outcome in a scan                              |
| Entity               | Canonical `(investigation, type, normalizedValue)` identity             |
| Observation          | Per-scan/source evidence with provenance, collection time, raw metadata |
| Relationship         | Explicit connection between two entities in the same investigation      |
| RelationshipEvidence | Links each graph edge to supporting observations                        |
| Finding              | One informational classification per entity/category                    |
| FindingEvidence      | Links each classification to its supporting observations                |
| TimelineEvent        | Creation, scan, source, observation, finding, and completion events     |

The dashboard totals count persisted rows. Entity, relationship, and finding counts in a workspace are unique across its scan history. Observations are deduplicated by a source/type/value/entity/metadata fingerprint **within a scan**; another scan retains its new evidence. Different sources are preserved even when they report the same entity. Deleting an investigation cascades through its records.

DNS `resolves_to`, `observed_at`, passive `subdomain_of`, certificate references, and `possible_profile_match` are the supported rules. A DNS lookup that returns a private IP may be recorded as data; the application never follows that address with an HTTP request. Certificate inclusion is historical. Public profile matches are explicitly unverified.

All implemented finding rules produce **Informational** severity. Category depends on observation/entity type. Confidence describes evidence reliability, not severity. Ordinary public DNS, certificates, and subdomains are not classified as vulnerabilities. Collection timestamps and original certificate-log timestamps remain separate.

## REST API

All endpoints use `/api`. Errors have `{ "error": { "code": "...", "message": "..." } }` format. IDs must be UUIDs. Unknown IDs return 404. Scan requests return 202; validation returns 400; a conflicting scan/deletion returns 409; rate/queue limits return 429.

| Method and route                       | Response / behavior                                             |
| -------------------------------------- | --------------------------------------------------------------- |
| `GET /health`                          | API and database readiness                                      |
| `GET /capabilities`                    | Implemented sources, GitHub enablement, scope limits            |
| `GET /dashboard/summary`               | Row counts and latest eight investigations                      |
| `POST /investigations`                 | Persist and queue a validated investigation                     |
| `GET /investigations?page=1&limit=25`  | Paginated records and total                                     |
| `GET /investigations/:id`              | Investigation, scans, evidence, relationships, events, findings |
| `POST /investigations/:id/scan`        | Queue a new scan while preserving history                       |
| `GET /investigations/:id/status`       | Real overall status, scan ID, source progress/outcomes          |
| `GET /investigations/:id/entities`     | Canonical entities                                              |
| `GET /investigations/:id/observations` | Paginated evidence                                              |
| `GET /investigations/:id/graph`        | Cytoscape-compatible nodes and evidence-backed edges            |
| `GET /investigations/:id/timeline`     | Chronological events                                            |
| `GET /investigations/:id/findings`     | Classifications with evidence associations                      |
| `GET /investigations/:id/export`       | Downloadable JSON with all records and references               |
| `DELETE /investigations/:id`           | Cascade deletion; 204 on success                                |

Creation body:

```json
{ "targetType": "domain", "target": "example.com", "authorized": true }
```

Evidence filters: `page`, `limit` (1–100), `source`, `type`, `verificationStatus` (`observed`, `historical`, `unverified`), and case-insensitive `search`. Timeline filtering is done in the UI. The detail endpoint intentionally returns the complete local investigation; very large scan histories will need further pagination in a future version.

## Execution and security boundaries

- Two active investigations, at most two sources per scan (four collection calls globally), and at most ten active/queued scans.
- DNS resolver: one try and a 4-second timeout; each source has a 15-second runner deadline. HTTPS has an additional 12-second socket timeout.
- Per-source outcomes are persisted. No DNS data is distinct from a transport failure; unavailable sources never generate evidence of absence.
- CT processing is bounded to 500 provider rows / approximately 500 observations and a 2 MB response; truncated results carry a partial warning. DNS results are capped at 100 per record type.
- HTTPS can only reach fixed `crt.sh` and `api.github.com` hosts, using a checked public address pinned to the connection with normal TLS hostname verification. Redirects are rejected. Arbitrary target URLs are never fetched.
- Request bodies are capped at 16 KB. Basic rate limits allow 240 API requests and ten scan submissions per minute per local client.
- Origin and host checks accompany loopback binding to reduce cross-origin requests and DNS rebinding against the local service. Prisma parameterizes queries. Helmet adds response headers. No database keys are included in the browser bundle.
- No authentication is included. The authorization checkbox records the user's scope confirmation; it does not prove target ownership. All local callers share a single workspace. Do not expose this service publicly or run it as a multi-user server.

The runner is intentionally **not durable**. Jobs stop when the process stops. On restart, stale queued/running scans and sources become `interrupted`, and the user can rescan. Only one Node process is supported. There are no automatic provider retries or scheduled scans. Deletion is blocked while a scan runs.

## Run tests

Tests never call live OSINT providers. Engine tests mock DNS or parse fixed records; API tests inject explicit fixture sources. The test-only server is a separate entry point and cannot be enabled through the production server or a browser request.

Create a dedicated test database, migrate it, and set `TEST_DATABASE_URL`. Example for PowerShell (adjust credentials and port):

```powershell
createdb -h 127.0.0.1 -U postgres atlasosint_test
$env:TEST_DATABASE_URL='postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/atlasosint_test?schema=public'
$env:DATABASE_URL=$env:TEST_DATABASE_URL
npm run db:migrate
Remove-Item Env:DATABASE_URL
npm test
npm run test:e2e
```

The frontend unit tests can be run independently with `npm test -w frontend`. Backend tests require the migrated test database. API tests clean up only the IDs they create, rather than clearing the database. Never point `TEST_DATABASE_URL` at a database with valuable records; restart-recovery tests intentionally modify stale scan statuses.

Playwright uses installed Microsoft Edge in headless mode. If Edge is unavailable, install Chromium with `npx playwright install chromium` and remove `channel: 'msedge'` from `playwright.config.ts`. The test servers use loopback ports **8001** and **5174**, leaving the real app on 8000/5173. Test data includes an explicit `fixture` marker and source labels. Screenshots are written under `outputs/`; failure traces and reports stay ignored.

Tests cover target validation, normalization, deduplication, relationships, informational classification, provider restrictions/failures, PostgreSQL persistence, scan conflicts/status transitions, evidence links, rescan history, isolation, cascade deletion, and interrupted jobs. UI tests cover form switching/validation, loading, errors, empty state, results, and tabs. Playwright exercises the complete workflow at desktop, tablet, and mobile sizes, checks page overflow and uncaught browser errors, and tests export, rescan, and confirmed deletion.

## Add a source

1. Confirm a permitted, documented public endpoint and the exact capability it supports.
2. Implement a `SourceAdapter` in `backend/src/osint`, returning typed observations and an optional truncation warning. Keep provenance and original event timestamps.
3. For a new HTTP provider, explicitly extend the fixed allowlist in `osint/http.ts` after reviewing its destination and limits. Never pass a user-supplied URL to a generic fetch function.
4. Register the adapter in `sourcesFor`. Limit input, response size, concurrency, and duration.
5. Use only evidence-supported relationship types; extend the classifier with a documented rule if necessary. Do not infer identity from shared usernames.
6. Add fixture-based tests for valid, empty, malformed, unavailable, and truncated responses. Update capabilities and UI scope descriptions.

## Verification and known limitations

See `docs/verification.md` for the actual checks and live source outcomes from this implementation session. The crt.sh adapter is implemented and parsing is tested, but live connectivity was unavailable during verification. No CT evidence is fabricated. Native DNS returned real records, and the GitHub API returned the documented example account. GitHub remains opt-in in the normal app.

No WHOIS/RDAP, breach databases, broad social-profile scraping, brute-force enumeration, identity attribution, authentication, external hosting, scheduled scans, or production worker queue is implemented. Profile API 404/permission errors are recorded as unavailable rather than concluding a person/account does not exist. There are no known failing automated checks in the delivered state; external provider availability remains a runtime limitation.

Future work may include stronger authentication/ownership controls, durable worker execution (for example Redis/BullMQ), verified additional sources, pagination of entire histories, scheduled scans, and deployment hardening. None of these services is required or included in version 1.

## Reference documentation

- [Vite guide](https://vite.dev/guide/)
- [Tailwind CSS with Vite](https://tailwindcss.com/docs/installation/using-vite)
- [React Router declarative installation](https://reactrouter.com/start/declarative/installation)
- [Prisma 6 migrations](https://www.prisma.io/docs/orm/v6/prisma-migrate/getting-started)
- [Node DNS resolver](https://nodejs.org/api/dns.html)
- [GitHub public user API](https://docs.github.com/en/rest/users/users#get-a-user)

The original SVG logo is included in the source. The user-supplied landing background is stored at `frontend/public/assets/atlas-intelligence-background.png`; see `docs/assets.md`. Fonts are bundled through Fontsource under their respective open font licenses; see the installed packages' license files. Interface icons use Lucide.
