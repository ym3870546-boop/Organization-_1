# Bunyan Core System — Security Specification (Phase 0 + Structural Phase 1)

## 1. Data Invariants
1. **Identity Ownership**: Every `Project`, `GovernmentTransaction`, `DocumentManifest`, `DocumentChunk`, and all 10 `structural*` documents MUST carry `ownerId == request.auth.uid` on creation, and `ownerId` is immutable on update.
2. **Verified Email Gate**: All standard mutations (`create`, `update`, `delete`) require `request.auth != null && request.auth.token.email_verified == true`.
3. **Self-Assigned Role Prevention**: Users registering a profile in `/users/{userId}` may only select `'engineer'` or `'accountant'` (and optional `'structuralRole'` excluding `'administrator'`); setting `role: 'admin'` or `structuralRole: 'administrator'` from the client is strictly forbidden unless already an admin.
4. **Relational Integrity**:
   - Creating a `GovernmentTransaction`, `DocumentManifest`, or `StructuralProject` requires `exists(/databases/$(database)/documents/projects/$(parentProjectId))` and verifying the parent project's `ownerId == request.auth.uid` (or `isAdmin()`).
   - Creating a `DocumentChunk` requires `exists(/databases/$(database)/documents/document_manifests/$(incoming().manifestId))` and verifying the parent manifest's `ownerId == request.auth.uid` (or `isAdmin()`).
   - Creating a `StructuralModel`, `StructuralImport`, or `StructuralRevision` requires `exists(/databases/$(database)/documents/structuralProjects/$(incoming().projectId))` and owner/admin verification.
   - Creating `structuralElements`, `structuralMaterials`, `structuralSections`, `structuralResults`, `structuralValidations`, or `structuralReports` requires `exists(/databases/$(database)/documents/structuralRevisions/$(incoming().revisionId))` and owner/admin verification.
5. **Terminal State & Snapshot Immutability**: Once a `Project` reaches `status == 'completed'`, a `GovernmentTransaction` reaches `status == 'approved'`, or a `StructuralImport` reaches `CONFIRMED` / `CANCELLED`, non-admin updates are rejected. Confirmed `structuralRevisions`, `structuralElements`, `structuralMaterials`, `structuralSections`, `structuralResults`, `structuralValidations`, and `structuralReports` forbid client `update` (`allow update: if false;`).
6. **PII Isolation & Query Enforcement**: `/users/{userId}` is readable only by the owning user or an admin; `list` on `/users` is restricted to admins. `allow list` on all user collections explicitly filters `resource.data.ownerId == request.auth.uid || isBootstrappedAdmin()`.
7. **Volumetric Bounds**: Every string field has strict `.size()` caps, IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and `DocumentChunk.data` is bounded to `<= 900000` bytes.
8. **Temporal Integrity**: `createdAt == request.time` on `create`, `createdAt == existing().createdAt` and `updatedAt == request.time` on `update`.

## 2. The "Dirty Dozen" Adversarial Payloads (Core + Structural Phase 1)
1. **Self-Privilege Escalation**: `CREATE /users/u1` with `{ uid: "u1", role: "admin", ... }` -> **PERMISSION_DENIED**
2. **Role Tampering on Update**: `UPDATE /users/u1` changing `role` or `structuralRole` to `'admin'` / `'administrator'` -> **PERMISSION_DENIED**
3. **PII Cross-User Read**: User `u2` calls `GET /users/u1` -> **PERMISSION_DENIED**
4. **User Directory Scraping**: User `u2` calls `LIST /users` -> **PERMISSION_DENIED**
5. **Unverified Email Write**: User with `email_verified: false` attempts `CREATE /projects/p1` or `CREATE /structuralProjects/sp1` -> **PERMISSION_DENIED**
6. **ID Poisoning Attack**: `CREATE /projects/bad$id!with/slashes` -> **PERMISSION_DENIED**
7. **Shadow Ghost Field Injection**: `CREATE /projects/p1` or `CREATE /structuralRevisions/r1` with extra field `isAuditBypassed: true` -> **PERMISSION_DENIED**
8. **Cross-Tenant Ownership Spoofing**: User `u2` creates `/structuralProjects/sp2` with `ownerId: "u1"` -> **PERMISSION_DENIED**
9. **Orphaned Structural Revision Injection**: User `u1` creates `/structuralRevisions/rev-orphan` referencing non-existent `projectId: "missing-proj"` -> **PERMISSION_DENIED**
10. **Terminal State / Immutable Snapshot Bypass**: User `u1` attempts `UPDATE /structuralRevisions/rev-1` or reverts `CONFIRMED` `structuralImports` -> **PERMISSION_DENIED**
11. **Client Timestamp Spoofing**: `CREATE /structuralProjects/sp1` with `createdAt: "2019-01-01T00:00:00Z"` instead of `request.time` -> **PERMISSION_DENIED**
12. **Chunk Denial-of-Wallet Overflow**: `CREATE /document_chunks/c1` with `data.size() > 900000` or missing parent `manifestId` -> **PERMISSION_DENIED**
