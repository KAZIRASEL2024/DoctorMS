# Security & Production-Readiness

This document records the security posture, accepted risks, and the pre-production
checklist for the DoctorMS (Mir Health) platform. Keep it current as the stack evolves.

## 1. Active Security Controls

### JWT authentication hardening
- **Short-lived access tokens (60 minutes)** — rotated through `POST /api/v1/auth/refresh`.
- **Refresh-token rotation** — every refresh revokes the old refresh token and issues a new
  access + refresh pair, so a captured refresh token is single-use.
- **Redis-backed JTI blocklist** — `POST /api/v1/auth/logout` stores the token `jti` in Redis
  for its remaining lifetime; revoked tokens are rejected on `/auth/me` and `/auth/refresh`.
- **Header-only tokens** — the `?token=` query string is no longer accepted, preventing leakage
  into access logs, browser history, and `Referer` headers.
- **Password policy** — 8–128 chars, requiring ≥1 letter, ≥1 digit, ≥1 special character.

### Runtime & infrastructure
- **Non-root containers** — backend and frontend images run as non-root users (`appuser` / `nextjs`).
- **Strict CORS** — explicit `allow_headers` (`Authorization`, `Content-Type`, `X-Clinic-ID`, `Accept`);
  production does not emit the permissive RFC-1918 dev regex.
- **Production secret enforcement** — `ENVIRONMENT=production` refuses to boot with a default or
  <32-char `SECRET_KEY`.
- **Redis graceful degradation** — if Redis is unreachable (or bound to a closed event loop) every
  cache/blocklist operation degrades to a safe no-op so the app keeps running.
- **Multi-tenant isolation** — every read/write is scoped by `clinic_id`; RBAC guards 7 portals.

## 2. Accepted Risk — Next.js 14 → Next.js 16 Major Upgrade

`npm audit` reports **1 critical + 1 high** advisory in `next` (and its bundled `postcss`).
These are **only** remediable by upgrading to `next@16.5.0`, which is a **breaking major**
and is intentionally **not** applied while the platform is pinned to Next.js 14.

- **Status:** Accepted risk (tracked).
- **Compensating controls (edge / WAF header mitigations):**
  - Terminate TLS and enforce a strict Content-Security-Policy at the reverse proxy / CDN.
  - Add `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and
    `X-Frame-Options: DENY` at the edge.
  - Disable/avoid the Image Optimizer `remotePatterns` surface and restrict `next/image` to
    known-good domains.
  - Rate-limit and front the app with a WAF; keep `next dev` off any public interface.
- **Target upgrade window:** schedule the Next 16 migration in the next minor release train,
  with a dedicated regression pass across all 7 portals and the CI `frontend-ci` build gate.

## 3. Pre-Production Checklist

- [ ] **Rotate all secrets** — `SECRET_KEY`, `POSTGRES_PASSWORD`, `SSLCZ_STORE_PASS`; ensure
      `SECRET_KEY` is ≥32 chars and non-default. Never reuse the dev `.env`.
- [ ] **Disable debug surfaces** — set `DEBUG=false`, `ENVIRONMENT=production`; confirm `/docs`,
      `/redoc`, and `/openapi.json` are disabled or access-restricted at the edge.
- [ ] **Database backup & rollback** — take a full `pg_dump` **before** running
      `alembic upgrade head`; verify the down-migration path on a staging restore.
- [ ] **Migrations** — run `alembic heads` (CI gate) and apply upgrades during a maintenance window.
- [ ] **TLS & headers** — enforce HTTPS, HSTS, and the edge security headers above.
- [ ] **Dependency audit** — review `npm audit` / `pip` advisories; confirm accepted risks are
      documented here with an owner and target window.
- [ ] **Secrets hygiene** — confirm `.env`, `*.db`, `.idea/` are gitignored and untracked.
- [ ] **CI green** — both `backend-ci` and `frontend-ci` pass on the release commit.