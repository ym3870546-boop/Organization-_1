# AL BUNYAN — SECURITY ARCHITECTURE & REMEDIATION PLAN

**Status:** Phase 0 Security Architecture & Audit Findings  
**Scope:** Threat Model, Identity & Multi-Tenant Isolation, Remediation of Audited Vulnerabilities, Encryption, Auditability, API Hardening, and Disaster Recovery.

---

## 1. Audited Security Baseline & Findings (Current State)

### 1.1 Strengths to Preserve
- **Strict Firestore Security Rules (`firestore.rules`, `security_spec.md`):** Default-deny catch-all, verified-email requirement, exact field whitelisting (`hasAll`/`hasOnly`) blocking ghost fields, immutable `ownerId` and `createdAt`, immutable confirmed structural snapshots, and `900KB` chunk limits.
- **Structural API Cryptographic Token Verification (`src/modules/structural/routes/structural.routes.ts`):** Verifies Firebase JWT RS256 signatures against Google public x509 certificates (`aud`, `iss`, `exp`, `iat`, `email_verified`) and rejects non-admin `x-bunyan-structural-role: administrator` escalation with `403 ROLE_ESCALATION_DENIED`.
- **Loopback Desktop Bridge Hardening (`windows-agent/Bunyan.EtabsAgent/`):** Strict `127.0.0.1` loopback listener, Host header guard, secondary bearer token rotation, executable/macro extension blocking (`.exe`, `.xlsm`), and NoSQL operator rejection (`$where`, `__proto__`).

### 1.2 Critical & High-Priority Security Gaps Identified in Phase 0
| ID | Severity | Audited Finding & File | Target Remediation |
| :--- | :--- | :--- | :--- |
| **SEC-01** | **High** | **Client-Specified Role Header Trust (`structural.routes.ts:194-216`):** Non-admin authenticated users can specify any non-admin structural role via `x-bunyan-structural-role` (e.g., upgrading themselves from `readonly_reviewer` to `structural_engineer`). | Resolve user role strictly server-side from PostgreSQL `tenant_memberships` for `(tenant_id, user_id)`. Reject or ignore client-supplied role headers. |
| **SEC-02** | **High** | **Volatile In-Memory Ownership State (`structural.controller.ts:53-57`, `structural.repository.ts`):** When backend memory restarts, `repo.getProject(projectId)` returns `null`, bypassing prior ownership check (`if (!existing) return true;`) for that `projectId`. | Persist structural project ownership in PostgreSQL protected by RLS before processing any API request. |
| **SEC-03** | **High** | **Single-User `ownerId` Model & Hardcoded Admin Email (`firestore.rules:33`, `structural.routes.ts:17`):** Hardcoded `ym3870546@gmail.com` admin email and lack of multi-user organization isolation (`tenant_id`). | Replace hardcoded email admin check with Firebase Custom Claims / PostgreSQL `is_platform_admin` + `tenant_memberships` for company teams. |
| **SEC-04** | **Medium** | **Unauthenticated Local Workspace Exposure (`App.tsx:74-81`):** Bundled `seedData.ts` contains 56 project records loaded immediately in browser without sign-in, and `AccountsSettingsViews.tsx` allows switching to `admin` locally. | Separate an explicit anonymized Demo Mode from authenticated SaaS workspaces; production tenant data never ships in static JS bundles. |
| **SEC-05** | **Medium** | **Missing HTTP Hardening in `server.ts`:** No security headers (`helmet` / CSP), no rate limiting on auth/API endpoints, and unrestricted backup JSON ingestion (`BackupSyncModal.tsx`). | Add `helmet`, strict CORS origin allowlist (`APP_URL`), Express rate limiter, and strict Zod validation + size limits on all API/backup payloads. |
| **SEC-06** | **Medium** | **Firestore Rules Tests Not Executed Against Emulator:** `firestore.rules.test.ts` contains 12 adversarial test definitions, but `npm test` only runs static regex text checks (`phase1-security-api-and-rules.test.ts`). | Wire Firebase Emulator Suite into CI/CD to run all 12+ adversarial payloads live against `firestore.rules`. |

---

## 2. Target Multi-Tenant Security Architecture

### 2.1 Identity & Authentication Flow
1. **Firebase Auth as IdP:** Users authenticate via Email/Password (with mandatory `email_verified = true` + optional TOTP MFA for Finance Controllers/Owners) or Google Sign-In.
2. **Server-Side Verification (`firebase-admin` / Verified JWT):** Every `/api/v1/*` request validates the Bearer Firebase ID token, checks token revocation (`checkRevoked: true` for sensitive payments/approvals), and extracts `firebase_uid`.
3. **Tenant Context Resolution:** Caller passes `X-Tenant-Id` (or tenant slug route). Backend verifies active `tenant_memberships` record linking `(tenant_id, user_id)` and injects `app.current_tenant_id` into the PostgreSQL transaction.

### 2.2 Role-Based & Attribute-Based Access Control (RBAC + Approval Limits)
| Role (`org_role`) | View Financials & BI | Create PO / Claim | Post GL Journals | Approve Up to Limit | Modify CoA / Tax / Users | Delete Financial Records |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Owner (`owner`)** | All | Yes | Yes | Unlimited (Tracked in ODI) | Yes | **Never (Reversals Only)** |
| **Finance Controller** | All | Yes | Yes | Configured AED Cap | Yes (CoA/Periods) | **Never** |
| **Accountant** | All | Bills / IPCs | Draft / Standard | No (or Low Pet-Cash Cap) | No | **Never** |
| **Project Director** | Assigned / All Projects | VOs / POs | No | Project Cap | No | **Never** |
| **QS / Structural Engineer** | Project Budgets & Takeoff (No Corporate G&A/Payroll) | Claims / Takeoffs / ETABS | No | Technical Cert Only | No | **Never** |
| **Auditor / Viewer** | Read-Only (GL + Audit Logs) | No | No | No | No | **Never** |

**Segregation of Duties (SoD) Rule:** The user who creates a Purchase Order, Vendor Bill, or Payment Batch **cannot** be the sole approver of that same transaction (`requested_by_user_id <> approved_by_user_id` enforced in server service + SQL check).

---

## 3. Data Protection, Encryption & Storage Controls

- **Encryption in Transit:** TLS 1.3 enforced at Google Cloud Run load balancer; HTTP redirected to HTTPS; `Strict-Transport-Security` (HSTS) enabled. Local ETABS agent remains strictly bound to `127.0.0.1` loopback with rotated bearer tokens.
- **Encryption at Rest:** Cloud SQL PostgreSQL and GCS buckets encrypted with AES-256 via Google Cloud KMS (upgradable to Customer-Managed Encryption Keys — CMEK — for Enterprise tier).
- **Secrets Management:** `GEMINI_API_KEY`, DB credentials, ASP API keys, and payment gateway keys stored exclusively in **Google Secret Manager** and injected as server-side environment variables — zero secrets in Vite `VITE_*` client bundle.
- **GCS Document Security:** All drawings, tax invoices, and PINT AE XML files reside in private GCS buckets (`gs://bunyan-prod-docs/{tenant_id}/{project_id}/{uuid}`). Browser access uses time-limited (e.g., 5-minute) **V4 Signed URLs** generated only after verifying tenant membership & project permission. Uploaded files are magic-byte verified and scanned before preview.

---

## 4. API Security & Input Validation

1. **Strict Schema Validation (`zod`):** Every JSON body, query param, and path UUID validated strictly before touching business logic; unexpected keys rejected (`strict()`).
2. **Parameterized Queries Only:** All PostgreSQL queries executed through typed parameterized ORM/query builder (e.g., Drizzle ORM + `postgres`/`pg`), eliminating SQL injection.
3. **XSS & Safe Rendering:** Maintain React safe bindings everywhere (`html2canvas` / `ReportTemplate` render structured JSX only; zero raw `dangerouslySetInnerHTML`).
4. **Rate Limiting & Abuse Protection:**
   - Standard API: `120 req/min` per user/IP.
   - AI Advisor (`/api/v1/ai/query`): `20 req/min` + tenant daily token quota.
   - Auth/Invite/Token endpoints: strict burst throttling.
5. **Immutable Audit Logging (`immutable_audit_logs`):** PostgreSQL `BEFORE UPDATE OR DELETE` trigger raises an exception on any modification attempt, guaranteeing forensic tamper-resistance for financial approvals, journal postings, period locks, and tax submissions.

---

## 5. Backup, Recovery & Business Continuity Targets

| Target Metric | Policy Specification |
| :--- | :--- |
| **PostgreSQL Automated Backups** | Daily automated snapshots + continuous **Point-in-Time Recovery (PITR)** WAL archiving (35-day retention for Enterprise, 14-day default). |
| **Recovery Point Objective (RPO)** | **$\le 5$ minutes** via Cloud SQL PITR binary/WAL logs. |
| **Recovery Time Objective (RTO)** | **$\le 2$ hours** via automated Cloud Run multi-zone failover & Cloud SQL High Availability (regional standby). |
| **GCS Versioning & Tax Retention** | Object Versioning enabled + Bucket Lock (7-year retention) on statutory UAE Tax Invoices & PINT AE XML archives. |
| **Backup Verification** | Monthly automated restore drill into an isolated staging PostgreSQL instance verifying trial balance parity (`SUM(debit) == SUM(credit)`). |
