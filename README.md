# PMP web console

The browser console for the Property Management Platform ([pmp-backend](https://github.com/shahnawazmemon-hue/pmp-backend)):
portfolio, leases, vendor bills and reports for property managers and their staff, and owner statements for owners.

React 19 and TypeScript, built with Vite. TanStack Query for server data, React Router for pages,
sign-in with Keycloak through OpenID Connect (authorization code with PKCE, `react-oidc-context`).

## Run it

Needs Node 22 (`.nvmrc`).

```bash
npm install
npm run dev:lan      # API and Keycloak on the LAN cluster (.env.lan)
npm run dev          # API on this Mac (./gradlew bootRun) and the local Keycloak (.env)
```

Open http://localhost:5173 and sign in as `landlord1` / `landlord1`. Keycloak accepts the console only
at that port (and at the cluster's address), which is why the dev server refuses to start on another.

The console calls the API on its own origin (`/v1/...`); the dev server forwards those calls to
`PMP_API`, so there is no CORS to configure, the same as in production where one host serves both.

```bash
npm test             # Vitest + Testing Library
npm run typecheck
npm run build        # dist/
```

## What is in it

| Page | Who | Backed by |
|---|---|---|
| Dashboard | staff | occupancy, money owed, bills to approve, this month's net |
| Portfolio | staff | the rent roll as of today, grouped by property, filtered by status or text |
| Property | staff, owners | details, units with occupancy, owners (managers edit shares) |
| Leases | staff | every lease by status: active, drafts, ended |
| Lease | staff | people, rent, deposit, what is owed, charges, payments |
| Maintenance | staff | requests by status, urgency and dispatch deadline (late ones in red) |
| Request | staff (managers assign) | what was reported with its photos (staff add more), every work order (automatic emergency offers marked, lapsed ones kept), the rating of a done job (managers rate one nobody rated), and matching vendors to assign with a quote |
| Vendors | staff | trades, licence and insurance dates (lapsed in red), rating, whether they use the app |
| Vendor bills | staff (managers act) | approve, reject with a reason, pay through the app, record a payment made another way, cancel a payout |
| Reports | staff; members see their owner statement | rent roll, delinquency, income and expenses, owner statement, each as CSV or PDF |

Someone in several organizations picks one at the top; it is sent as `X-Org-Id` with every request
and remembered in the browser. What a person can do is decided by the API; the console only hides
buttons that would be refused.

## Configuration

| Setting | Development (`.env`, `.env.lan`) | Container (environment) |
|---|---|---|
| Keycloak realm URL | `VITE_OIDC_AUTHORITY` | `PMP_OIDC_AUTHORITY` |
| Keycloak client | `VITE_OIDC_CLIENT_ID` (`pmp-web`) | `PMP_OIDC_CLIENT_ID` |
| API prefix | (same origin, proxied to `PMP_API`) | `PMP_API_BASE` (empty: same origin) |
| Photo and document links | (same origin) | `PMP_FILES_ORIGIN` (empty: same origin), allowed in the security policy |
| Object store behind `/pmp-documents/` | (not proxied) | `PMP_FILES_UPSTREAM` (e.g. `http://192.168.68.63:8333`; empty: off), `PMP_FILES_BUCKET` |

The container writes these to `/config.json` at start-up, so one image serves every environment.

## Container

```bash
docker build -t pmp-web .
docker run --rm -p 8080:8080 -e PMP_OIDC_AUTHORITY=http://192.168.68.71:8180/realms/pmp pmp-web
```

nginx (unprivileged, port 8080) serves the built files with a strict Content-Security-Policy: the page
talks only to its own origin and to Keycloak. Hashed assets are cached for a year; `index.html` and
`/config.json` never are. `/healthz` answers for probes.

## Deployment

On every push to `main`, CI type-checks, tests and builds; publishes the image to
`ghcr.io/shahnawazmemon-hue/pmp-web` (Intel and ARM, SBOM and provenance, scanned with Trivy) and signs
it with cosign; then commits its digest to `deploy/helm/pmp-web/values-lan.yaml`. Argo CD (set up by
pmp-backend, `deploy/argocd/apps/pmp-web.yaml`) sees the change and rolls it out on the LAN cluster.

The console and the API share one address, https://192.168.68.63 (plain HTTP is redirected; the
certificate comes from the LAN's private CA, set up by pmp-backend's `deploy/lan/tls.sh`): the API's Ingress claims `/v1`,
`/dev` and `/actuator`, this chart's claims everything else. Pods run as an unprivileged user with a
read-only file system; settings come from the chart's `config` values.

```bash
kubectl -n pmp get deploy,pods -l app.kubernetes.io/name=pmp-web
```

### Without GitHub Actions

`deploy/ship.sh check` builds and tests a branch on the Mac; on main, `deploy/ship.sh deploy` also
publishes the image and points the LAN cluster at it, as CI would (see pmp-backend's
`deploy/k8s/README.md`, "Without GitHub Actions").

## Not done yet

- Screens that create or change properties, units, leases, vendors, members and invitations.
- A generated API client from the backend's OpenAPI description.
