import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { withDbClient, type DbExecutor } from '../pool.ts';
import { assertValidUuid, withTenantContext } from '../tenantContext.ts';

export type OrgRole = 'owner' | 'admin' | 'project_manager' | 'engineer' | 'accountant' | 'viewer';
export type StructuralRole =
  | 'structural_engineer'
  | 'project_engineer'
  | 'project_manager'
  | 'administrator'
  | 'readonly_reviewer';

export interface DbUserRecord {
  id: string;
  firebaseUid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  isPlatformAdmin: boolean;
  status: 'active' | 'disabled';
}

export interface DbTenantMembershipRecord {
  membershipId: string;
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  tenantNameAr: string | null;
  countryCode: string;
  currencyCode: string;
  userId: string;
  firebaseUid: string;
  email: string;
  displayName: string;
  orgRole: OrgRole;
  structuralRole: StructuralRole;
  approvalLimitAed: string;
  membershipStatus: 'active' | 'invited' | 'suspended';
  isPlatformAdmin: boolean;
}

export interface AuditLogInput {
  tenantId: string;
  actorUserId?: string;
  actorFirebaseUid?: string;
  action: string;
  entityType: string;
  entityId: string;
  requestId?: string;
  payload?: Record<string, unknown>;
  enforceAppRole?: boolean;
}

export async function findUserByFirebaseUid(
  executorOrPool: DbExecutor | Pool,
  firebaseUid: string,
  enforceAppRole = false
): Promise<DbUserRecord | null> {
  return withDbClient(executorOrPool, async (client) => {
    try {
      await client.query('BEGIN');
      if (enforceAppRole) {
        await client.query('SET LOCAL ROLE bunyan_app');
      }
      await client.query("SELECT set_config('app.current_firebase_uid', $1, true)", [firebaseUid]);
      const res = await client.query<{
        id: string;
        firebase_uid: string;
        email: string;
        display_name: string;
        email_verified: boolean;
        is_platform_admin: boolean;
        status: 'active' | 'disabled';
      }>(
        `SELECT id, firebase_uid, email, display_name, email_verified, is_platform_admin, status
         FROM users
         WHERE firebase_uid = $1
         LIMIT 1`,
        [firebaseUid]
      );
      await client.query('COMMIT');
      const row = res.rows[0];
      if (!row) return null;
      return {
        id: row.id,
        firebaseUid: row.firebase_uid,
        email: row.email,
        displayName: row.display_name,
        emailVerified: row.email_verified,
        isPlatformAdmin: row.is_platform_admin,
        status: row.status,
      };
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // ignore
      }
      throw err;
    }
  });
}

export async function findMembershipForTenantByFirebaseUid(
  executorOrPool: DbExecutor | Pool,
  args: {
    tenantId: string;
    firebaseUid: string;
    enforceAppRole?: boolean;
  }
): Promise<DbTenantMembershipRecord | null> {
  const safeTenantId = assertValidUuid(args.tenantId, 'tenantId');
  return withTenantContext(
    executorOrPool,
    {
      tenantId: safeTenantId,
      enforceAppRole: args.enforceAppRole,
    },
    async (tx) => {
      await tx.query("SELECT set_config('app.current_firebase_uid', $1, true)", [args.firebaseUid]);
      const res = await tx.query<{
        membership_id: string;
        tenant_id: string;
        tenant_slug: string;
        tenant_name: string;
        tenant_name_ar: string | null;
        country_code: string;
        currency_code: string;
        user_id: string;
        firebase_uid: string;
        email: string;
        display_name: string;
        org_role: OrgRole;
        structural_role: StructuralRole;
        approval_limit_aed: string;
        membership_status: 'active' | 'invited' | 'suspended';
        is_platform_admin: boolean;
      }>(
        `SELECT
           tm.id AS membership_id,
           t.id AS tenant_id,
           t.slug AS tenant_slug,
           t.name AS tenant_name,
           t.name_ar AS tenant_name_ar,
           t.country_code,
           t.currency_code,
           u.id AS user_id,
           u.firebase_uid,
           u.email,
           u.display_name,
           tm.org_role,
           tm.structural_role,
           tm.approval_limit_aed::text AS approval_limit_aed,
           tm.status AS membership_status,
           u.is_platform_admin
         FROM tenant_memberships tm
         JOIN tenants t ON t.id = tm.tenant_id
         JOIN users u ON u.id = tm.user_id
         WHERE tm.tenant_id = $1
           AND u.firebase_uid = $2
           AND tm.status = 'active'
           AND t.status = 'active'
           AND u.status = 'active'
         LIMIT 1`,
        [safeTenantId, args.firebaseUid]
      );

      const row = res.rows[0];
      if (!row) return null;
      return {
        membershipId: row.membership_id,
        tenantId: row.tenant_id,
        tenantSlug: row.tenant_slug,
        tenantName: row.tenant_name,
        tenantNameAr: row.tenant_name_ar,
        countryCode: row.country_code,
        currencyCode: row.currency_code,
        userId: row.user_id,
        firebaseUid: row.firebase_uid,
        email: row.email,
        displayName: row.display_name,
        orgRole: row.org_role,
        structuralRole: row.structural_role,
        approvalLimitAed: row.approval_limit_aed,
        membershipStatus: row.membership_status,
        isPlatformAdmin: row.is_platform_admin,
      };
    }
  );
}

export async function listCurrentTenantMembers(
  executorOrPool: DbExecutor | Pool,
  args: {
    tenantId: string;
    userId: string;
    isPlatformAdmin?: boolean;
    enforceAppRole?: boolean;
  }
): Promise<DbTenantMembershipRecord[]> {
  return withTenantContext(
    executorOrPool,
    {
      tenantId: args.tenantId,
      userId: args.userId,
      isPlatformAdmin: args.isPlatformAdmin,
      enforceAppRole: args.enforceAppRole,
    },
    async (tx) => {
      const res = await tx.query<{
        membership_id: string;
        tenant_id: string;
        tenant_slug: string;
        tenant_name: string;
        tenant_name_ar: string | null;
        country_code: string;
        currency_code: string;
        user_id: string;
        firebase_uid: string;
        email: string;
        display_name: string;
        org_role: OrgRole;
        structural_role: StructuralRole;
        approval_limit_aed: string;
        membership_status: 'active' | 'invited' | 'suspended';
        is_platform_admin: boolean;
      }>(
        `SELECT
           tm.id AS membership_id,
           t.id AS tenant_id,
           t.slug AS tenant_slug,
           t.name AS tenant_name,
           t.name_ar AS tenant_name_ar,
           t.country_code,
           t.currency_code,
           u.id AS user_id,
           u.firebase_uid,
           u.email,
           u.display_name,
           tm.org_role,
           tm.structural_role,
           tm.approval_limit_aed::text AS approval_limit_aed,
           tm.status AS membership_status,
           u.is_platform_admin
         FROM tenant_memberships tm
         JOIN tenants t ON t.id = tm.tenant_id
         JOIN users u ON u.id = tm.user_id
         ORDER BY tm.created_at ASC`
      );

      return res.rows.map((row) => ({
        membershipId: row.membership_id,
        tenantId: row.tenant_id,
        tenantSlug: row.tenant_slug,
        tenantName: row.tenant_name,
        tenantNameAr: row.tenant_name_ar,
        countryCode: row.country_code,
        currencyCode: row.currency_code,
        userId: row.user_id,
        firebaseUid: row.firebase_uid,
        email: row.email,
        displayName: row.display_name,
        orgRole: row.org_role,
        structuralRole: row.structural_role,
        approvalLimitAed: row.approval_limit_aed,
        membershipStatus: row.membership_status,
        isPlatformAdmin: row.is_platform_admin,
      }));
    }
  );
}

export async function appendImmutableAuditLog(
  executorOrPool: DbExecutor | Pool,
  input: AuditLogInput
): Promise<{ id: string; payloadSha256: string }> {
  const payload = input.payload ?? {};
  const canonicalJson = JSON.stringify(payload);
  const payloadSha256 = crypto.createHash('sha256').update(canonicalJson, 'utf8').digest('hex');

  return withTenantContext(
    executorOrPool,
    {
      tenantId: input.tenantId,
      userId: input.actorUserId,
      enforceAppRole: input.enforceAppRole,
    },
    async (tx) => {
      const res = await tx.query<{ id: string }>(
        `INSERT INTO immutable_audit_logs (
           tenant_id,
           actor_user_id,
           actor_firebase_uid,
           action,
           entity_type,
           entity_id,
           request_id,
           payload,
           payload_sha256
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
         RETURNING id`,
        [
          assertValidUuid(input.tenantId, 'tenantId'),
          input.actorUserId ? assertValidUuid(input.actorUserId, 'actorUserId') : null,
          input.actorFirebaseUid || null,
          input.action,
          input.entityType,
          input.entityId,
          input.requestId || null,
          canonicalJson,
          payloadSha256,
        ]
      );
      return { id: res.rows[0].id, payloadSha256 };
    }
  );
}
