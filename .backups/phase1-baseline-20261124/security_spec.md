# Bunyan Core System — Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity Ownership**: Every `Project`, `GovernmentTransaction`, `DocumentManifest`, and `DocumentChunk` document MUST carry `ownerId == request.auth.uid` on creation, and `ownerId` is immutable on update.
2. **Verified Email Gate**: All standard mutations (`create`, `update`, `delete`) require `request.auth != null && request.auth.token.email_verified == true`.
3. **Self-Assigned Role Prevention**: Users registering a profile in `/users/{userId}` may only select `'engineer'` or `'accountant'`; setting `role: 'admin'` from the client is strictly forbidden unless already an admin.
4. **Relational Integrity**:
   - Creating a `GovernmentTransaction` or `DocumentManifest` requires `exists(/databases/$(database)/documents/projects/$(incoming().projectId))` and verifying the parent project's `ownerId == request.auth.uid` (or `isAdmin()`).
   - Creating a `DocumentChunk` requires `exists(/databases/$(database)/documents/document_manifests/$(incoming().manifestId))` and verifying the parent manifest's `ownerId == request.auth.uid` (or `isAdmin()`).
5. **Terminal State Locking**: Once a `Project` reaches `status == 'completed'` or a `GovernmentTransaction` reaches `status == 'approved'`, non-admin updates are rejected.
6. **PII Isolation & Query Enforcement**: `/users/{userId}` is readable only by the owning user or an admin; `list` on `/users` is restricted to admins. `allow list` on all user collections explicitly filters `resource.data.ownerId == request.auth.uid || isAdmin()`.
7. **Volumetric Bounds**: Every string field has strict `.size()` caps, IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and `DocumentChunk.data` is bounded to `<= 900000` bytes.
8. **Temporal Integrity**: `createdAt == request.time` on `create`, `createdAt == existing().createdAt` and `updatedAt == request.time` on `update`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Privilege Escalation**: `CREATE /users/u1` with `{ uid: "u1", role: "admin", ... }` -> **PERMISSION_DENIED**
2. **Role Tampering on Update**: `UPDATE /users/u1` changing `role` from `"engineer"` to `"admin"` -> **PERMISSION_DENIED**
3. **PII Cross-User Read**: User `u2` calls `GET /users/u1` -> **PERMISSION_DENIED**
4. **User Directory Scraping**: User `u2` calls `LIST /users` -> **PERMISSION_DENIED**
5. **Unverified Email Write**: User with `email_verified: false` attempts `CREATE /projects/p1` -> **PERMISSION_DENIED**
6. **ID Poisoning Attack**: `CREATE /projects/bad$id!with/slashes` -> **PERMISSION_DENIED**
7. **Shadow Ghost Field Injection**: `CREATE /projects/p1` with extra field `isAuditBypassed: true` -> **PERMISSION_DENIED**
8. **Cross-Tenant Project Hijack**: User `u2` creates `/projects/p2` with `ownerId: "u1"` -> **PERMISSION_DENIED**
9. **Orphaned Transaction Injection**: User `u1` creates `/government_transactions/t1` with non-existent `projectId: "missing-proj"` -> **PERMISSION_DENIED**
10. **Terminal State Bypass**: User `u1` updates a `'completed'` project or `'approved'` transaction -> **PERMISSION_DENIED**
11. **Client Timestamp Spoofing**: `CREATE /projects/p1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> **PERMISSION_DENIED**
12. **Chunk Denial-of-Wallet Overflow**: `CREATE /document_chunks/c1` with `data.size() > 900000` or missing parent `manifestId` -> **PERMISSION_DENIED**
