# Implementation and verification record

## User artwork and hover-interaction update

The supplied 1672 × 941 PNG is now served unchanged from `frontend/public/assets/atlas-intelligence-background.png` behind the landing hero. The generated SVG globe was removed to avoid duplicate globes. A glass intelligence card, reticles, and a slow scan remain above the supplied artwork. Mobile cropping places the artwork below the main copy so the text stays readable.

Added a soft cursor aura, pointer-position spotlights within glass cards, red hover lighting on controls, and a masked conic-gradient highlight that travels around hovered card borders. Tracking runs at most once per animation frame and is disabled for coarse pointers and reduced motion. All overlays ignore pointer input.

The full production build and five frontend tests passed. Browser checks confirmed the background asset loaded successfully, no horizontal overflow, and the HUD remained within the viewport at widths 390, 754, 820, 1024, and 1440 pixels. Separate interaction checks verified cursor visibility, card spotlight activation/cleanup, a changing border-angle value, and the reduced-motion fallback, with no uncaught browser errors. All three final desktop, tablet, and mobile end-to-end workflows passed (57.2 seconds total). No backend collection or persistence behavior changed.

Verified on **21 November 2026**, Asia/Calcutta. This is a local PERN application, with separate development and test PostgreSQL databases. The production workspace contains no fixture investigations.

## Delivered functionality

Implemented: cinematic responsive landing page; live dashboard and paginated history; domain, email-domain, and configured username forms; asynchronous scans; per-source outcomes; PostgreSQL persistence; normalized entities; evidence-backed correlations and classifications; Cytoscape graph and keyboard inspector; Recharts distribution; chronological timeline; finding reasoning; searchable/filterable/paginated evidence; historical timestamps; rescan history; JSON download; confirmed cascading deletion; custom not-found and error states.

Implemented safeguards: explicit target scope confirmation, strict validation, loopback-only HTTP binding, origin/host restrictions, request and queue limits, fixed HTTPS provider allowlist, checked/pinned public provider IPs, no redirects, bounded response size, deadlines, no arbitrary URL fetching, and restart reconciliation of interrupted scans. No login screen or authentication is claimed.

## Actual automated results

| Command / check                                 | Actual result                                                                                                                                                           |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm install --no-audit --no-fund`              | Dependencies installed; exact resolutions saved in `package-lock.json`                                                                                                  |
| `npm run db:generate`                           | Prisma Client 6.19 generated successfully                                                                                                                               |
| `prisma migrate diff --from-empty ... --script` | Initial PostgreSQL migration generated and included in source                                                                                                           |
| `npm run db:migrate`                            | Migration applied successfully to development and dedicated test databases                                                                                              |
| `npm run typecheck`                             | Both workspaces passed                                                                                                                                                  |
| `npm run build` (final code)                    | Backend TypeScript and frontend TypeScript/Vite passed                                                                                                                  |
| `npm test -w backend`                           | **36 passed**: 29 engine/security cases + 7 API/database scenarios                                                                                                      |
| `npm test -w frontend`                          | **5 passed**                                                                                                                                                            |
| `npm run test:e2e`                              | **3 passed**, one complete workflow at each viewport                                                                                                                    |
| Compiled local production smoke check           | SPA HTML returned 200 for `/`, `/dashboard`, `/investigations/new`, and an investigation route; database health returned connected; unknown API returned structured 404 |

Playwright used installed Microsoft Edge, headless, at desktop **1440 × 1000**, tablet **820 × 1180**, and mobile **390 × 664**. The mobile project uses iPhone 13 emulation settings (device scale factor 3), so PNG pixel dimensions are larger than CSS dimensions. Checks verified no horizontal page overflow at the landing and workspace routes, and no uncaught browser errors. Tables intentionally scroll inside their own containers.

Each browser workflow opened the landing/dashboard, submitted an authorized fixture investigation, waited for source completion, opened the graph, used zoom/fit and entity/relationship inspection, viewed timeline/findings/evidence, searched evidence, refreshed the URL-preserved tab, downloaded JSON, rescanned, confirmed retained history, and deleted the investigation. Fixture evidence is visibly labeled **“Fixture DNS — test data only”**, with `fixture: true` metadata. It is injected through a separate test-only server; the normal API never imports that server.

API scenarios verify persistence, scan conflict rejection, partial results, all-failed results, actual progress, canonical entity reuse, evidence preservation on rescan, cross-investigation isolation, cascade deletion, restart interruption, and certificate-to-exact-hostname links. External providers are mocked or replaced by fixtures in the automated suite.

Earlier checks exposed a domain/path parsing issue and the native DNS module's distinct SOA return shape. Both were fixed. Final checks have no known failures. Cosmetic Node warnings about color-output environment variables do not affect results.

## Real source connectivity checks

Separate, manual smoke checks called the real adapters without inserting evidence into the live workspace. Domain queries used `example.com`. The GitHub check used the provider's documented `octocat` example account and enabled that adapter only inside the smoke-check process.

| Source                               | Actual outcome                                                     |
| ------------------------------------ | ------------------------------------------------------------------ |
| Native DNS A                         | 2 observations returned                                            |
| Native DNS AAAA                      | 2 observations returned                                            |
| Native DNS MX                        | 1 observation returned                                             |
| Native DNS NS                        | 2 observations returned                                            |
| Native DNS TXT                       | 2 observations returned                                            |
| Native DNS CNAME                     | Successful query, 0 observations                                   |
| Native DNS SOA                       | 1 observation returned                                             |
| crt.sh certificate transparency JSON | **Unavailable / request failure or timeout** from this environment |
| GitHub public user API               | 1 unverified public-profile reference returned                     |

These counts describe that specific smoke-check execution, not seeded application metrics. A missing DNS answer is not evidence of target/account absence. No certificate evidence was invented after the crt.sh failure. CT parsing, hostname scope, historical timestamps, and relationship persistence were tested with explicit fixtures. Live CT end-to-end functionality remains unverified.

GitHub is disabled by default in `.env.example`; enable `ENABLE_GITHUB=true` to use it. Public-profile identity is always unverified. Email collection only describes the domain, not the mailbox.

## Routes and tables

Browser routes: `/`, `/dashboard`, `/investigations`, `/investigations/new`, `/investigations/:id`, plus `?tab=Overview|Graph|Timeline|Findings|Evidence`. Unknown browser routes show a custom not-found page. The README lists all REST endpoints and their inputs.

Tables: **Investigation, ScanRun, SourceExecution, Entity, Observation, Relationship, RelationshipEvidence, Finding, FindingEvidence, TimelineEvent**. The initial migration is committed under `backend/prisma/migrations`. Prisma's own `_prisma_migrations` tracks applied migrations.

## Remaining limitations and unimplemented scope

- Local single-user access only; no authentication, ownership verification, multi-user isolation, or public hosting. The checkbox is scope confirmation, not proof of ownership.
- In-process scans are not durable. Stop/restart loses active work; startup marks it interrupted. One Node instance only; no background worker service, retry queue, or scheduled scans.
- crt.sh may be unavailable, slow, return malformed data, or exceed caps. Passive subdomain discovery depends on this source. The UI records failures/partial results rather than fabricating records.
- GitHub is the sole optional username provider, subject to its API availability and unauthenticated limits. API 404s remain unavailable rather than proof of identity/account absence.
- All implemented finding classifications are Informational. No vulnerability detection, risk scoring, attribution, breach lookup, or advisory feed is claimed.
- No WHOIS/RDAP adapter, brute-force enumeration, broad profile scraping, private mailbox access, account-recovery checks, external LLM, or deployment infrastructure is included.
- Full investigation detail/export currently loads the complete retained history. Evidence listing and investigation history have pagination; very large retained histories need additional detail/timeline pagination and retention controls.
- Graph inspection supports keyboard selection through a native dropdown. Large graphs use a basic concentric layout and may become crowded near collection limits.
- Validation and real persistence are tested; these checks are not a penetration test or production security certification.

The download contains source and documentation, not database files, credentials, `node_modules`, or generated build directories. Follow README setup commands to install it. Screenshots with fixture labels demonstrate the tested UI only.

## Glassmorphism and technical-effects revision

Applied the supplied visual reference more consistently across the interface: shared translucent charcoal panels, frosted navigation/sidebar, reflective top edges, crimson corner light, hover illumination, technical corner brackets, brighter evidence graph accents, and a subtle background grid. Original globe artwork now includes a slow scan sweep, an orbital highlight, and pulsing node rings. Tables retain opaque surfaces for readability.

Rebuilt the complete application successfully. The five frontend tests and all three desktop/tablet/mobile Playwright workflows passed after this revision. Backend behavior was unchanged; the earlier 36 passing backend tests remain the backend verification record.

A separate browser inspection confirmed the actual computed capability-card surface was `rgba(17, 18, 24, 0.62)` with `blur(20px) saturate(1.45)`, and investigation panels used the same real backdrop filter. Checks confirmed the floating intelligence card remained visible without horizontal page overflow at widths 390, 754, 820, 1024, and 1440 pixels. Under `prefers-reduced-motion: reduce`, all added decorative animation names computed to `none`. Updated screenshots are included in the outputs. No new dependencies, source integrations, or data collection behaviors were introduced.
