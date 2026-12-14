# AL BUNYAN — Phase 1A Structural Migration & Rollback Plan

**Phase:** 1A — Structural Data Safety & Database Migration Architecture  
**Constraint:** Preserve `InMemoryStructuralRepository` and all existing Phase 1 structural behavior during Phase 1A; prepare and document deterministic migration to PostgreSQL for Phase 1B.

---

## 1. Existing Structural Data Locations & Synchronization Behavior

| Layer | Current Storage Mechanism | Files | Persistence & Risk Profile |
| :--- | :--- | :--- | :--- |
| **Node.js Backend Memory** | `InMemoryStructuralRepository` (`Map` collections for projects, import jobs, revisions, snapshots, reports) | `src/modules/structural/repositories/structural.repository.ts`, `structural.controller.ts` | **Volatile (`SEC-02`)**: cleared on every server restart or Cloud Run scale-to-zero / new instance spin-up. |
| **Client Browser Cloud Sync** | Direct client Firestore SDK writes (`structuralProjects`, `structuralModels`, `structuralImports`, `structuralRevisions`, `structuralElements`, `structuralMaterials`, `structuralSections`, `structuralResults`, `structuralValidations`, `structuralReports`) | `src/services/structuralFirestoreSync.ts`, `src/components/structural/StructuralWorkspace.tsx` | Persistent per `ownerId`, bound to single-user `ownerId` rather than `tenant_id` (`SEC-03`), and disconnected from backend `InMemoryStructuralRepository` across restarts. |
| **Local Workspace Cache** | React component state (`snapshotsByRev`, `revisionsByProject`, `jobsByProject`, `reportsByProject`) | `src/components/structural/StructuralWorkspace.tsx` | Ephemeral browser tab state hydrated from backend API + Firestore. |
| **Windows C# ETABS Agent** | Localhost read-only COM OAPI bridge (`http://127.0.0.1:52020`) | `windows-agent/Bunyan.EtabsAgent/*` | Stateless bridge; **not modified** in Phase 1A. |

---

## 2. Restart & Recovery Risks (`SEC-02`)

1. **Orphaned Preview Jobs:** An import preview job created in `InMemoryStructuralRepository` (`PREVIEW_READY`) is lost if the Node process restarts before confirmation (`POST /imports/:jobId/confirm`), returning `404` or losing provenance tracking.
2. **Duplicate Source Hash Bypass After Restart:** `findRevisionBySourceHash(projectId, sourceHash)` returns `null` after backend restart unless hydrated from persistent storage, allowing duplicate imports to create conflicting revision numbers (`REV-001` collisions).
3. **Cold-Start Ownership Claim Risk:** While Phase 1A strengthened `checkProjectOwnership` to inspect orphaned `importJobs` and enforce `X-Tenant-Id` membership when PostgreSQL is configured, true cold-start cross-instance ownership durability requires persisting `structural_projects` and `structural_import_jobs` in PostgreSQL (`tenant_id` + RLS).

---

## 3. Target PostgreSQL Mapping (`InMemoryStructuralRepository` → PostgreSQL in Phase 1B)

| `IStructuralRepository` Entity | Target PostgreSQL Table (Phase 1B Migration `0002`) | Ownership & Isolation Column | Key Mapping Rules |
| :--- | :--- | :--- | :--- |
| `StructuralProject` | `structural_projects` | `tenant_id UUID NOT NULL REFERENCES tenants(id)` | Link `bunyan_project_id`, `owner_user_id`, unique `(tenant_id, project_code)` |
| `StructuralImportJob` | `structural_import_jobs` | `tenant_id UUID NOT NULL REFERENCES tenants(id)` | Store `status`, `source_kind`, `source_hash`, `initiated_by_user_id`, `created_at` |
| `StructuralModelRevision` | `structural_revisions` | `tenant_id UUID NOT NULL REFERENCES tenants(id)` | Immutable (`BEFORE UPDATE OR DELETE` trigger), unique `(structural_project_id, revision_number)` |
| `StructuralNormalizedSnapshot` | `structural_snapshots` (+ normalized child tables/JSONB) | `tenant_id UUID NOT NULL REFERENCES tenants(id)` | Preserves raw original units + SI normalized values + provenance tags (`SOURCE_VERIFIED`, `DERIVED`, `UNVERIFIED`, `MISSING`, `FAILED`) |
| `StructuralReport` | `structural_reports` | `tenant_id UUID NOT NULL REFERENCES tenants(id)` | Immutable report linked 1:1 to `revision_id` |

All Phase 1B structural tables will enforce `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` using `app_current_tenant_id()`.

---

## 4. Compatibility & Cutover Strategy (Zero Breaking Changes)

1. **Phase 1A (Current):** `IStructuralRepository` interface and `InMemoryStructuralRepository` remain active so existing structural workflows and all 17 structural tests continue passing without disruption.
2. **Phase 1B Dual-Write Bridge:** Introduce `PostgresStructuralRepository implements IStructuralRepository` (backed by `withTenantContext`), paired with an async compatibility wrapper or `DualWriteStructuralRepository` that reads/writes PostgreSQL when `isDatabaseConfigured()` is true and mirrors Firestore read-models safely during transition.
3. **Firestore Backfill:** Run an idempotent backfill script mapping existing Firestore `ownerId` documents → personal/company `tenant_id` via `users.firebase_uid` + `tenant_memberships`, verifying row counts and `sourceHash` SHA-256 parity before switching default repository binding.

---

## 5. Migration & Rollback Strategy

### 5.1 Versioned SQL Rollback (`src/db/migrator.ts`)
- Every SQL migration (`0001_phase1a_foundation.sql`) has an explicit paired rollback file (`0001_phase1a_foundation.down.sql`) and SHA-256 checksum recorded in `schema_migrations`.
- `runMigrationsUp` refuses to run if an applied migration's checksum has drifted, preventing silent schema skew.
- `rollbackMigration(executor, version)` runs inside a single `BEGIN ... COMMIT` transaction, dropping policies, triggers, tables, and helper functions in reverse dependency order and removing the version entry from `schema_migrations`.

### 5.2 Required Pre-Cutover Rollback & Recovery Tests
1. **Verified in Phase 1A (`database-rls-and-migration.test.ts`):**
   - Clean `0001` up → down → up round-trip without orphaned policies/triggers.
   - Verified `DatabaseUnavailableError` (`503`) handling when PostgreSQL is unreachable.
2. **Required in Phase 1B (Before Production Switchover):**
   - `PostgresStructuralRepository` round-trip parity test comparing `InMemoryStructuralRepository` outputs against PostgreSQL across restart simulation (destroy repository instance, re-query PostgreSQL, confirm revision numbers and `sourceHash` duplicate detection survive restart).
   - Dual-write failure rollback test confirming failed PostgreSQL transaction rolls back cleanly without marking `StructuralImportJob` as `CONFIRMED`.
   - Backup snapshot verification (`pg_dump` before migration) + PITR restore drill on staging Cloud SQL.
