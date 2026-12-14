import { z } from 'zod';
import { formatDecimal4, MonetaryPrecisionError, parseDecimal4 } from '../utils/money.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function normalizeDecimalField(val: string, ctx: z.RefinementCtx): string {
  try {
    const scaled = parseDecimal4(val);
    if (scaled < 0n) {
      ctx.addIssue({ code: 'custom', message: 'Monetary amount cannot be negative.' });
      return z.NEVER;
    }
    return formatDecimal4(scaled);
  } catch (err) {
    ctx.addIssue({
      code: 'custom',
      message: err instanceof MonetaryPrecisionError ? err.message : 'Invalid decimal amount.',
    });
    return z.NEVER;
  }
}

export const decimalNonNegSchema = z
  .string({ message: 'Monetary amount must be provided as a decimal string.' })
  .transform(normalizeDecimalField);

export const uuidSchema = z.string().trim().regex(UUID_RE, 'Must be a valid UUID.');

export const createAccountSchema = z.object({
  accountCode: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z_-]{3,20}$/, 'Account code must be 3–20 alphanumeric/dash characters.'),
  nameAr: z.string().trim().min(1).max(200),
  nameEn: z.string().trim().min(1).max(200),
  accountType: z.enum(['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'COGS', 'OPEX', 'FINANCE_TAX']),
  normalBalance: z.enum(['DEBIT', 'CREDIT']),
  parentAccountId: uuidSchema.nullable().optional(),
  isControl: z.boolean().optional().default(false),
});

export const updateAccountSchema = z
  .object({
    nameAr: z.string().trim().min(1).max(200).optional(),
    nameEn: z.string().trim().min(1).max(200).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one updatable account field must be provided.',
  });

export const createPeriodSchema = z
  .object({
    periodCode: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}$/, 'Period code must follow YYYY-MM format.'),
    nameAr: z.string().trim().min(1).max(120),
    nameEn: z.string().trim().min(1).max(120),
    startDate: z.string().trim().regex(ISO_DATE_RE, 'startDate must be YYYY-MM-DD.'),
    endDate: z.string().trim().regex(ISO_DATE_RE, 'endDate must be YYYY-MM-DD.'),
  })
  .refine((data) => data.startDate <= data.endDate, {
    message: 'startDate must be on or before endDate.',
  });

export const closePeriodSchema = z.object({
  targetStatus: z.enum(['SOFT_CLOSED', 'LOCKED']),
  reason: z.string().trim().min(3).max(300).optional().default('Period close'),
});

export const journalLineInputSchema = z
  .object({
    accountId: uuidSchema,
    debitAed: decimalNonNegSchema,
    creditAed: decimalNonNegSchema,
    description: z.string().trim().max(400).optional().default(''),
    projectRef: z.string().trim().max(128).nullable().optional(),
  })
  .superRefine((line, ctx) => {
    const debit = parseDecimal4(line.debitAed);
    const credit = parseDecimal4(line.creditAed);
    if ((debit > 0n && credit > 0n) || (debit === 0n && credit === 0n)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Each journal line must have either a positive debitAed or a positive creditAed, never both or zero.',
      });
    }
  });

export const createJournalSchema = z.object({
  entryDate: z.string().trim().regex(ISO_DATE_RE, 'entryDate must be YYYY-MM-DD.'),
  entryType: z.enum(['STANDARD', 'ADJUSTMENT', 'OPENING']).optional().default('STANDARD'),
  sourceModule: z.string().trim().min(2).max(64).optional().default('MANUAL'),
  sourceType: z.string().trim().min(2).max(64),
  sourceId: z.string().trim().min(1).max(128),
  referenceNo: z.string().trim().min(1).max(128),
  idempotencyKey: z.string().trim().min(1).max(128).nullable().optional(),
  description: z.string().trim().min(1).max(500),
  lines: z.array(journalLineInputSchema).min(2, 'At least 2 journal lines are required.').max(200),
});

export const updateDraftJournalSchema = z.object({
  entryDate: z.string().trim().regex(ISO_DATE_RE, 'entryDate must be YYYY-MM-DD.'),
  entryType: z.enum(['STANDARD', 'ADJUSTMENT', 'OPENING']).optional(),
  referenceNo: z.string().trim().min(1).max(128),
  description: z.string().trim().min(1).max(500),
  lines: z.array(journalLineInputSchema).min(2, 'At least 2 journal lines are required.').max(200),
});

export const postJournalSchema = z.object({
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
});

export const reverseJournalSchema = z.object({
  reversalDate: z.string().trim().regex(ISO_DATE_RE, 'reversalDate must be YYYY-MM-DD.'),
  reason: z.string().trim().min(3).max(400),
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
});
