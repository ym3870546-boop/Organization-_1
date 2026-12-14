/**
 * Payload-First Security TDD Spec for Bunyan Core System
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
    name: 'Role Tampering on Profile Update',
    collection: 'users/user-eng',
    operation: 'update',
    auth: { uid: 'user-eng', email: 'eng@example.com', email_verified: true },
    payload: { role: 'admin' },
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
    name: 'Unverified Email Project Creation',
    collection: 'projects/proj-unverified',
    operation: 'create',
    auth: { uid: 'user-unverified', email: 'spoof@example.com', email_verified: false },
    payload: { id: 'proj-unverified', ownerId: 'user-unverified', code: 'BNY-X' },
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
    name: 'Shadow Ghost Field Injection',
    collection: 'projects/proj-shadow',
    operation: 'create',
    auth: { uid: 'user-eng', email: 'eng@example.com', email_verified: true },
    payload: {
      id: 'proj-shadow',
      ownerId: 'user-eng',
      code: 'BNY-2026-999',
      isAuditBypassed: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Cross-Tenant OwnerId Spoofing',
    collection: 'projects/proj-hijack',
    operation: 'create',
    auth: { uid: 'user-attacker', email: 'attacker@example.com', email_verified: true },
    payload: {
      id: 'proj-hijack',
      ownerId: 'user-victim',
      code: 'BNY-2026-998',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Orphaned Government Transaction Write',
    collection: 'government_transactions/tx-orphan',
    operation: 'create',
    auth: { uid: 'user-eng', email: 'eng@example.com', email_verified: true },
    payload: {
      id: 'tx-orphan',
      ownerId: 'user-eng',
      projectId: 'non-existent-project',
      authority: 'sharjah_municipality',
      transactionNumber: 'SHJ-000',
      serviceName: 'Building Permit',
      status: 'in_review',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Terminal State Locking Bypass',
    collection: 'government_transactions/tx-approved',
    operation: 'update',
    auth: { uid: 'user-eng', email: 'eng@example.com', email_verified: true },
    payload: { status: 'in_review' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Client Timestamp Spoofing',
    collection: 'projects/proj-time-spoof',
    operation: 'create',
    auth: { uid: 'user-eng', email: 'eng@example.com', email_verified: true },
    payload: {
      id: 'proj-time-spoof',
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
