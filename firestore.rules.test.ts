/**
 * Payload-First Security TDD Spec for Bunyan Core System + Structural Intelligence Phase 1
 * Verifies the "Dirty Dozen" adversarial payloads against firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Privilege Escalation on User Registration',
    collection: 'users/user-attacker',
    operation: 'create',
    auth: { uid: 'user-attacker', email: 'attacker@example.com', email_verified: true },
    payload: {
      uid: 'user-attacker',
      email: 'attacker@example.com',
      displayName: 'Attacker',
      role: 'admin',
      biometricRegistered: false,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Structural Administrator Self-Escalation on Profile Update',
    collection: 'users/user-eng',
    operation: 'update',
    auth: { uid: 'user-eng', email: 'eng@example.com', email_verified: true },
    payload: { structuralRole: 'administrator' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-User PII Read',
    collection: 'users/user-victim',
    operation: 'get',
    auth: { uid: 'user-attacker', email: 'attacker@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unprivileged Directory Scraping',
    collection: 'users',
    operation: 'list',
    auth: { uid: 'user-attacker', email: 'attacker@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified Email Structural Project Creation',
    collection: 'structuralProjects/sp-unverified',
    operation: 'create',
    auth: { uid: 'user-unverified', email: 'spoof@example.com', email_verified: false },
    payload: { id: 'sp-unverified', ownerId: 'user-unverified', bunyanProjectId: 'p1', projectCode: 'SHJ-1' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'ID Poisoning on Project Path',
    collection: 'projects/bad$id!payload',
    operation: 'create',
    auth: { uid: 'user-eng', email: 'eng@example.com', email_verified: true },
    payload: { id: 'bad$id!payload', ownerId: 'user-eng' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Shadow Ghost Field Injection on Structural Revision',
    collection: 'structuralRevisions/rev-shadow',
    operation: 'create',
    auth: { uid: 'user-eng', email: 'eng@example.com', email_verified: true },
    payload: {
      id: 'rev-shadow',
      ownerId: 'user-eng',
      projectId: 'sp-1',
      modelId: 'mod-1',
      revisionNumber: 1,
      revisionLabel: 'REV-001',
      sourceKind: 'ETABS_V20_LIVE_OAPI',
      sourceHash: 'abc',
      immutable: true,
      isAuditBypassed: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Cross-Tenant OwnerId Spoofing on Structural Project',
    collection: 'structuralProjects/sp-hijack',
    operation: 'create',
    auth: { uid: 'user-attacker', email: 'attacker@example.com', email_verified: true },
    payload: {
      id: 'sp-hijack',
      ownerId: 'user-victim',
      bunyanProjectId: 'proj-1',
      projectCode: 'SHJ-99',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Orphaned Structural Revision Write',
    collection: 'structuralRevisions/rev-orphan',
    operation: 'create',
    auth: { uid: 'user-eng', email: 'eng@example.com', email_verified: true },
    payload: {
      id: 'rev-orphan',
      ownerId: 'user-eng',
      projectId: 'non-existent-structural-project',
      modelId: 'mod-1',
      revisionNumber: 1,
      revisionLabel: 'REV-001',
      sourceKind: 'ETABS_EXPORTED_TABLES',
      sourceHash: 'abc',
      immutable: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable Structural Revision Tampering',
    collection: 'structuralRevisions/rev-1',
    operation: 'update',
    auth: { uid: 'user-eng', email: 'eng@example.com', email_verified: true },
    payload: { immutable: false },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Client Timestamp Spoofing on Structural Project',
    collection: 'structuralProjects/sp-time-spoof',
    operation: 'create',
    auth: { uid: 'user-eng', email: 'eng@example.com', email_verified: true },
    payload: {
      id: 'sp-time-spoof',
      ownerId: 'user-eng',
      createdAt: '2019-01-01T00:00:00.000Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Document Chunk Size Overflow / Orphaned Chunk',
    collection: 'document_chunks/chunk-overflow',
    operation: 'create',
    auth: { uid: 'user-eng', email: 'eng@example.com', email_verified: true },
    payload: {
      id: 'chunk-overflow',
      ownerId: 'user-eng',
      manifestId: 'missing-manifest',
      chunkIndex: 0,
      data: 'x'.repeat(900005),
    },
    expectedResult: 'PERMISSION_DENIED',
  },
];
