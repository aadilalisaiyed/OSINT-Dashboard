# AtlasOSINT threat model

**30 December 2026** · Review of `07d9e18` · Default local Docker Compose deployment

AtlasOSINT is a single-user investigation workspace. Keep it on a trusted workstation.
The API has no user identity or ownership checks. The running backend also connects
as a PostgreSQL superuser. These **High** risks warrant separate access controls for
the API and database. Neither finding establishes a compromise.

## System, assets and threat actors

The React client submits an authorized domain, email or username. Express queues
collection in the API process. Adapters query public sources. Prisma persists evidence
and scan history in PostgreSQL. The browser polls for changes and displays tables,
timelines and a Cytoscape graph. Operators can rescan, export JSON or delete a case.

Protect the confidentiality of targets, profile metadata, search history, exports,
provider tokens and database credentials. Preserve evidence provenance, timestamps,
comparison results and investigation availability. Provider quotas are also finite.

Threat actors include another local user or process, a malicious website, a dishonest
operator, a party controlling public records, a compromised provider, and anyone with
access to container configuration or backups. Accidental exports and deletion matter
even on a trusted host. Internet access to the API is outside the default deployment.

## Architecture and trust boundaries

```mermaid
flowchart TB
    browser["Operator browser · React"]
    file["Local JSON download"]
    browser -->|Export| file
    subgraph stack["Compose application bridge"]
        proxy["Nginx on 8080"]
        api["Express API on 8000"]
        jobs["In-process queue and adapters"]
        orm["Prisma client"]
        db[("PostgreSQL 15")]
        volume[("Persistent volume")]
        proxy <-->|API requests and responses| api
        api <-->|Scan tasks and results| jobs
        api <--> orm
        jobs <--> orm
        orm <-->|Database role| db
        db <--> volume
    end
    dns["External DNS resolvers"]
    providers["External APIs and registries"]
    browser <-->|Loopback HTTP on 5173| proxy
    jobs <-->|DNS| dns
    jobs <-->|HTTPS| providers
```

1. **Browser to host.** Only Nginx publishes a host port, on `127.0.0.1:5173`.
   It serves static assets and proxies `/api/` with the incoming Host header.
   A downloaded file leaves application control.
   See `docker-compose.yml:46-67` and `frontend/nginx.conf:16-33`.
2. **Proxy to API.** Express listens on all container interfaces in container mode
   and loopback otherwise. All three services share a bridge. A process on that
   network is a separate trust concern from a browser.
   See `backend/src/server.ts:5-10` and `docker-compose.yml:3-45`.
3. **Application to database.** API routes and background jobs share one client.
   The named volume retains data between restarts. Migration and runtime share
   credentials. See `backend/src/db.ts:1-2`, `backend/Dockerfile:13-23` and
   `docker-compose.yml:3-10,22-31`.
4. **Adapters to providers.** Queries reveal investigation interests. Domains go to
   DNS, mail checks, crt.sh with Cert Spotter fallback, IANA-selected RDAP and
   optional URLhaus. For email, DNS, mail checks and URLhaus use only the domain.
   The full email remains in the case. Username lookups use GitHub and GitLab.
   See `backend/src/osint/sources.ts:15-27,76-95,239-243`,
   `backend/src/osint/emailSecurity.ts:43-70` and `backend/src/osint/threat.ts:62-76`.

## API attack surface

Routes below are relative to `/api`. Line numbers refer to `backend/src/app.ts`.

| Routes | Data or operation | Lines |
| --- | --- | --- |
| `GET /health`, `/capabilities`, `/dashboard/summary` | Database health, available modules, global counts and recent targets | 59–87 |
| `GET /investigations`, `POST /investigations` | List cases or create a case and queue collection | 88–109 |
| `GET /investigations/:id`, `POST /investigations/:id/scan` | Full case history or rescan | 110–130 |
| `GET /investigations/:id/` plus `status`, `entities`, `observations`, `graph`, `timeline` or `findings` | Progress, filterable evidence and derived results | 131–245 |
| `GET /investigations/:id/export`, `DELETE /investigations/:id` | JSON attachment or cascading deletion | 246–276 |

## STRIDE risk assessment

The [STRIDE categories][stride] group threats by consequence. Ratings estimate
residual risk with current controls. **Medium likelihood** means a plausible local or
provider event. **Low** requires an additional failure or unusual
access. **High impact** means broad disclosure, irreversible case loss or database
control. **Medium** covers limited exposure, misleading evidence or disruption. A
medium-likelihood, high-impact event rates High. Two medium ratings or low likelihood
with high impact rate Medium. Low likelihood with medium impact rates Low.

| ID | STRIDE category and scenario | Likelihood | Impact | Severity |
| --- | --- | --- | --- | --- |
| R1 | Spoofing / information disclosure — a reachable client acts as the operator and reads or exports cases | Medium | High | **High** |
| R2 | Tampering — a local client deletes another operator's evidence and history | Medium | High | **High** |
| R3 | Elevation of privilege — backend compromise gives database-wide authority | Medium | High | **High** |
| R4 | Repudiation — an operator disputes a scan, export or deletion without attributable records | Medium | Medium | Medium |
| R5 | Information disclosure — targets, provider credentials or exports escape through operational access | Low | High | Medium |
| R6 | Tampering — inaccurate or manipulated public data changes investigation conclusions | Medium | Medium | Medium |
| R7 | Denial of service — repeated scans or large histories exhaust shared capacity | Medium | Medium | Medium |
| R8 | Information disclosure — a destination validation failure permits unintended server requests | Low | High | Medium |
| R9 | Tampering — untrusted text becomes active browser content after a rendering regression | Low | Medium | Low |
| R10 | Tampering / disclosure — future unsafe SQL construction exposes stored evidence | Low | High | Medium |

R1–R3 reflect confirmed access and privilege conditions. R4–R10 describe potential
outcomes. No exploit, data loss or credential disclosure was demonstrated. R3 rates
the risk once an actor has backend access. A normal API request alone does not
grant arbitrary SQL execution.

## Control review and residual risks

Backend paths below are relative to `backend/src/` unless otherwise stated.

### R1, R2 and R4 · Identity and case ownership

- **Confirmed.** Helmet, a local hostname allowlist, exact matching of a supplied
  Origin and single-origin CORS protect the HTTP boundary. Requests without Origin
  can proceed. These checks establish no caller identity. The UI checkbox and
  `authorized: true` record a scope assertion. The schema has no case owner and
  lookup uses the case UUID alone. Rescans reuse the stored target.
  See `app.ts:19-34,88-130`, `validation.ts:34-40`,
  `services/investigations.ts:50-60,80-114`, `backend/prisma/schema.prisma:25-40`
  and `frontend/src/pages/NewInvestigation.tsx:69-99`.
- **Export and deletion.** Export includes full detail, source outcomes, evidence,
  findings and timeline. The UI offers a download and deletion dialog. The API
  rejects deletion while queued or running, then deletes by ID. Dependent evidence
  cascades. No separate server confirmation, actor-bound audit or undo was found.
  Deletion cannot recall downloads. See `app.ts:246-276`,
  `services/investigations.ts:16-23,85-97`, `backend/prisma/schema.prisma:42-60,91-100,120-177`
  and `frontend/src/pages/Investigation.tsx:154-168,233-249`.

### R3 and R5 · Runtime authority, secrets and privacy

- **Verified runtime role.** The backend uses the same role as database initialization.
  A read-only query through Prisma in the running backend returned `atlas` and
  `rolsuper = true`. This [PostgreSQL privilege][pg] bypasses ordinary permission
  checks. Repeat the check per deployment, especially after role or volume changes.

  ```sql
  SELECT current_user, rolsuper FROM pg_roles WHERE rolname = current_user;
  ```

- **Containers.** API and frontend run as non-root users with all capabilities
  dropped and no-new-privileges. PostgreSQL has no published port. Compose defines
  no service CPU or memory ceilings. The backend image runs migrations at startup.
  See `docker-compose.yml:3-65`, `backend/Dockerfile:13-23` and `frontend/Dockerfile:10-16`.
- **Secrets.** Real environment files are excluded by `.gitignore:3-5` and
  `.dockerignore:3-5`. Compose injects credentials into the backend environment.
  GitLab and URLhaus use request headers. Capabilities expose enablement flags.
  Privileged inspection, copied environment files or verbose logging remain risks.
  See `config.ts:3-15`, `osint/gitlab.ts:44-60`, `osint/threat.ts:62-76` and
  `osint/capabilities.ts:39-63`.
- **Retention.** Stored targets, public biographies and source failure messages can be
  sensitive. Source errors are truncated and persisted even though generic API
  errors hide internal details. Nginx access logs can include request paths and
  search terms. See `osint/sources.ts:209-234`, `services/investigations.ts:462-480`,
  `app.ts:158-180,308-326` and `frontend/nginx.conf:8`.

### R6 and R8 · Provider integrity and SSRF

- HTTPS requests use named providers or an HTTPS RDAP base selected from IANA
  bootstrap data. The transport rejects credentials and non-default ports, checks
  resolved addresses against blocked networks, pins a checked address, rejects
  redirects and bounds response size to 2 MB. DNS record collection uses a separate
  resolver. Trust in bootstrap data, IP classification and network policy remains.
  See `osint/http.ts:6-35,51-114,118-149` and `osint/rdap.ts:5-35,90-106`.
- RDAP checks domain identity and omits registrant contacts. Certificate parsing
  limits scope and records. Username matches remain unverified. URLhaus retains
  report references and treats them as historical. A valid response can still be
  stale or misleading. See `osint/rdap.ts:32-88`, `osint/sources.ts:100-157,201-234`,
  `osint/gitlab.ts:5-40` and `osint/threat.ts:15-54`.

### R7, R9 and R10 · Resource limits and untrusted input

- **Availability.** JSON bodies are capped at 16 KB. IP-based limits allow 240 API
  requests and 10 scan starts per minute. The queue checks for ten active plus
  pending scans, runs two scans at once and limits each to two source workers with
  deadlines. Proxy clients may share one IP bucket. Admission precedes asynchronous
  work and full-detail reads and exports grow with history.
  See `app.ts:34-53,103-107,124-129`, `services/investigations.ts:16-49,106-135,387-400,488`
  and `frontend/nginx.conf:21-31`.
- **Validation and SQL injection.** Zod enforces a strict create body, target types,
  lengths, UUIDs and pagination. Domain normalization rejects IP literals, URL
  components and selected special suffixes. Observation filters use bounded fields
  and Prisma query objects. The only raw query found in backend source is a constant
  health check. See `validation.ts:13-66` and `app.ts:59-63,158-191`.
- **XSS.** React renders metadata as text. Graph labels are data. Source links require
  HTTPS and reject embedded credentials and non-default ports. They use
  `noopener noreferrer` but do not restrict hosts to known providers. Nginx sets
  framing, referrer and MIME headers without a static-page CSP.
  See `frontend/src/pages/Investigation.tsx:582-603,727-728`,
  `frontend/src/components/GraphViewer.tsx:27-51` and `frontend/nginx.conf:21-24`.

## Prioritized remediation roadmap

| Priority | Action and acceptance check |
| --- | --- |
| **P0 · Now** | Keep loopback publication. Separate migration and application roles. Verify `rolsuper = false` for the runtime role, restrict it to required data operations and rerun migrations and API tests separately. |
| **P0 · Before sharing** | Authenticate callers and [authorize every operation][auth] by workspace and case. Test anonymous and cross-owner denial for lists, detail, rescan, export and deletion. Keep Host and Origin checks. |
| **P1 · Evidence handling** | Minimize export fields, set `Cache-Control: no-store`, require fresh confirmation for deletion and record actor, case, action, time and result outside cascading rows. Define retention and test recovery. |
| **P1 · Infrastructure** | Rotate and scope provider credentials, restrict secret access, redact logs and stored errors, separate database traffic and [restrict egress][ssrf]. Add resource limits and test queue admission, shared proxy quotas and large exports. |
| **P2 · Regression coverage** | Add hostile text rendering, link destination, provider address and malformed response fixtures. Keep Prisma queries parameterized. Test a static-page CSP and review locked dependencies before upgrades. |

Even with these changes, public records can be wrong, third parties can observe
queries, and downloaded copies require independent handling.

## Verification evidence

- A read-only check in the running Compose backend confirmed the role above.
  `docker compose config --quiet` passed. No live case was exported or deleted.
- A clean copy with lockfile dependencies, disposable PostgreSQL 15 and fixture
  providers passed **55 backend and 5 frontend Vitest tests** and both TypeScript
  checks. Tests cover validation, origins, provider parsing, address filtering,
  export headers and deletion cascades. See `backend/tests/api.test.ts:54-75,118-143`,
  `backend/tests/engine.test.ts:75-79,122-134` and `backend/tests/modules.test.ts:55-125`.
- All three Playwright workflows passed with fixture data on desktop, tablet and
  mobile viewports, including JSON download and deletion. The scratch copy used an
  alternate fixture API port to avoid a local conflict. See `e2e/workflow.spec.ts:69-88`.
- These checks do not establish production network isolation, provider accuracy or
  resistance to every SSRF, XSS or SQL injection path.

[pg]: https://www.postgresql.org/docs/15/role-attributes.html
[auth]: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
[ssrf]: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
[stride]: https://learn.microsoft.com/en-us/azure/security/develop/threat-modeling-tool-threats
