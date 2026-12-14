import { z } from 'zod';
import type { BackupData } from '../types/bunyan';

export const MAX_BACKUP_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

const projectSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
    code: z.string().trim().min(1).max(64),
    name: z.string().trim().min(1).max(200),
    nameEn: z.string().trim().min(1).max(200),
    category: z.string().max(120),
    projectType: z.enum([
      'villa',
      'commercial_tower',
      'residential_complex',
      'warehouse',
      'infrastructure',
      'institutional',
    ]),
    status: z.enum(['permitting', 'under_construction', 'suspended', 'completed']),
    approvedBudget: z.number().finite().min(0).max(1e12),
    invoicedAmount: z.number().finite().min(0).max(1e12),
    paidAmount: z.number().finite().min(0).max(1e12),
    retentionPercentage: z.number().finite().min(0).max(100),
    actualProgress: z.number().finite().min(0).max(100),
    plannedProgress: z.number().finite().min(0).max(100),
  })
  .passthrough();

const transactionSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
    projectId: z.string().trim().min(1).max(128),
    authority: z.enum([
      'sharjah_municipality',
      'sewa',
      'szhp',
      'civil_defense',
      'planning_survey',
      'municipalities_affairs',
      'sharjah_housing',
    ]),
    transactionNumber: z.string().trim().min(1).max(80),
    serviceName: z.string().trim().min(1).max(200),
    status: z.enum(['approved', 'in_review', 'action_required', 'pending_inspection']),
  })
  .passthrough();

const rateItemSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
    unitRateAED: z.number().finite().min(0).max(1e9),
  })
  .passthrough();

export const backupDataSchema = z.object({
  version: z.string().trim().min(1).max(32),
  exportedAt: z.string().trim().min(1).max(64),
  projects: z.array(projectSchema).max(1000),
  transactions: z.array(transactionSchema).max(5000),
  rateLibrary: z.array(rateItemSchema).max(2000).optional(),
});

function containsPrototypePollutionKey(value: unknown, depth = 0): boolean {
  if (depth > 12 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => containsPrototypePollutionKey(item, depth + 1));
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return true;
    }
    if (containsPrototypePollutionKey((value as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

export function validateBackupJsonString(
  rawJson: string
): { ok: true; data: BackupData } | { ok: false; message: string } {
  if (rawJson.length > MAX_BACKUP_FILE_BYTES) {
    return { ok: false, message: 'Backup payload exceeds 25MB limit.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, message: 'Backup file does not contain valid JSON.' };
  }

  if (containsPrototypePollutionKey(parsed)) {
    return { ok: false, message: 'Backup payload contains prohibited prototype keys.' };
  }

  const result = backupDataSchema.safeParse(parsed);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    const pathLabel = firstIssue?.path?.join('.') || 'root';
    return {
      ok: false,
      message: `Backup schema validation failed at "${pathLabel}": ${firstIssue?.message || 'invalid structure'}`,
    };
  }

  return { ok: true, data: result.data as unknown as BackupData };
}
