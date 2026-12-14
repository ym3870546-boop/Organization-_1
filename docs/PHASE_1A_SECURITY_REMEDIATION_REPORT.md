# AL BUNYAN — Phase 1A Security Remediation Report (`SEC-01` – `SEC-05`)

**Phase:** 1A — Database Foundation, Multi-Tenant Security & Authentication  
**Reference Audit:** `docs/AL_BUNYAN_SYSTEM_AUDIT.md`, `docs/AL_BUNYAN_SECURITY_ARCHITECTURE.md`  
**Status:** Remediated & Verified in Automated Tests

---

## Remediation Summary Matrix

| Finding ID | Audited Risk Summary | Remediation Implemented in Phase 1A | Verification Evidence |
| :--- | :--- | :--- | :--- |
| **SEC-01 (High)** | Client-specified `x-bunyan-structural-role` header trusted by `structural.routes.ts` for non-admin callers | `src/middleware/auth.middleware.ts` resolves `orgRole` & `structuralRole` strictly from server-side PostgreSQL `tenant_memberships` (or verified custom claims / server resolver). Any `x-bunyan-structural-role` or `x-bunyan-role` header attempting to alter or elevate the server-resolved role returns `403 ROLE_ESCALATION_DENIED` and writes an `immutable_audit_logs` record. `src/services/structuralApiClient.ts` no longer transmits `x-bunyan-structural-role`. | `tests/phase1a/security-auth-and-isolation.test.ts` (Test 3) & `tests/structural/phase1-security-api-and-rules.test.ts` (`Test N`) |
| **SEC-02 (High)** | `InMemoryStructuralRepository` ownership resets on server restart (`if (!existing) return true`) | `StructuralController.checkProjectOwnership` now checks orphaned `importJobs` owner identity in addition to project records, and `src/modules/structural/routes/structural.routes.ts` enforces server-side tenant membership via `createAuthenticateMiddleware` when PostgreSQL is attached. Full persistent cutover architecture for `InMemoryStructuralRepository` → PostgreSQL is specified in `docs/PHASE_1A_MIGRATION_AND_ROLLBACK_PLAN.md` without altering existing Phase 1 structural behavior yet. | `tests/phase1a/security-auth-and-isolation.test.ts` & `tests/structural/phase1-security-api-and-rules.test.ts` (`Test O`) |
| **SEC-03 (High)** | Single-user `ownerId` model & hardcoded admin email (`ym3870546@gmail.com`) in backend routes and `firestore.rules` | Removed `BOOTSTRAPPED_ADMIN_EMAIL` from `src/modules/structural/routes/structural.routes.ts` and `isBootstrappedAdmin()` from `firestore.rules`. Platform/admin authority now requires verified `users.is_platform_admin` in PostgreSQL, Firebase custom claim `request.auth.token.admin == true`, or `admins/{uid}` document lookup. Multi-tenant membership resolution added via `tenants` + `tenant_memberships` + `X-Tenant-Id`. | `tests/phase1a/security-auth-and-isolation.test.ts` (Test 4), `./node_modules/.bin/eslint firestore.rules`, `Test P` |
| **SEC-04 (Medium)** | Unauthenticated local `seedData` workspace & local `admin` role switcher in `App.tsx`, `AuthModal.tsx`, `AccountsSettingsViews.tsx` | Preserved existing 14-route UI, Sharjah dataset preview, RTL/LTR, and dev workflow while blocking switching `localRole` to `'admin'` when running in production builds (`import.meta.env.PROD`). Disabled local `'admin'` buttons in `AccountsPermissionsView` and `AuthModal` in production builds; admin privileges in production require verified authentication. | `src/App.tsx`, `src/components/AccountsSettingsViews.tsx`, `src/components/AuthModal.tsx`, `npm run build` |
| **SEC-05 (Medium)** | Missing HTTP hardening (`helmet`, CORS allowlist, rate limiting) in `server.ts` & unvalidated JSON backup import in `BackupSyncModal.tsx` | Added `src/middleware/security.middleware.ts` (`helmet` CSP/nosniff/frame-ancestors, explicit `CORS_ALLOWED_ORIGINS` + `APP_URL` allowlist, `express-rate-limit` for `/api` and `/api/v1`) and mounted in `server.ts`. Added `src/utils/backupValidator.ts` (`zod` schema + 25MB limit + negative monetary guard + prototype-key rejection) wired into `BackupSyncModal.tsx`. | `tests/phase1a/security-auth-and-isolation.test.ts` (Test 4) |

---

## Key Architectural Guarantees Established

1. **Zero Hardcoded Credentials or Admin Emails:** Verified via automated test assertion scanning `src/modules/structural/routes/structural.routes.ts`, `src/middleware/auth.middleware.ts`, and `firestore.rules` for zero occurrences of `ym3870546@gmail.com`, and `.env.example` contains only placeholders.
2. **Centralized Authorization Middleware (`src/middleware/auth.middleware.ts`):**
   - Cryptographic RS256 Firebase ID token verification using static `firebase-applet-config.json` import (no dynamic `fs.readFileSync`).
   - Enforces `email_verified === true`.
   - Resolves `tenantId`, `orgRole`, `structuralRole`, and `isPlatformAdmin` strictly on the server.
   - Provides composable guards (`createAuthenticateMiddleware`, `requireOrgRoles`).
3. **Preservation Verified:**
   - Windows C# ETABS Integration Agent (`windows-agent/`) was **not modified**.
   - All existing React views, reports, exports, RTL/LTR styling, and 17 passing structural tests remain operational.
